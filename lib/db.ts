// Acesso ao Postgres com SQL explícito.
//
// - Produção (Vercel): Neon via @neondatabase/serverless (Pool com WebSocket, que suporta
//   transações interativas — necessário para pg_advisory_xact_lock e SELECT ... FOR UPDATE).
// - Desenvolvimento e testes: PGlite (o próprio Postgres compilado para WASM), em memória ou
//   persistido em disco. Mesmo dialeto, mesmo SQL, mesmas travas.
//
// Escolhemos SQL explícito em vez de ORM para que as garantias de idempotência
// (UNIQUE, ON CONFLICT, travas) fiquem visíveis para quem revisar o código.

import { SCHEMA_SQL } from './schema';
import { config } from './config';

export type Linha = Record<string, unknown>;

export interface Consulta {
  query<T extends Linha = Linha>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface Db extends Consulta {
  /** Executa fn numa transação. Erros fazem ROLLBACK. */
  tx<T>(fn: (q: Consulta) => Promise<T>): Promise<T>;
  fechar(): Promise<void>;
  readonly tipo: 'neon' | 'pglite';
  readonly efemero: boolean;
}

async function criarPglite(dir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  // O PGlite não cria as pastas do caminho (no Windows isso falhava com ENOENT em .data\pglite).
  if (dir) (await import('node:fs')).mkdirSync(dir, { recursive: true });
  const pg = dir ? new PGlite(dir) : new PGlite();
  await pg.waitReady;
  const consulta = (alvo: { query: typeof pg.query }): Consulta => ({
    async query<T extends Linha>(sql: string, params: unknown[] = []) {
      const r = await alvo.query<T>(sql, params as never[]);
      return r.rows;
    },
  });
  return {
    ...consulta(pg),
    tipo: 'pglite',
    efemero: !dir,
    tx: (fn) => pg.transaction((t) => fn(consulta(t as unknown as { query: typeof pg.query }))),
    fechar: () => pg.close(),
  };
}

async function criarNeon(url: string): Promise<Db> {
  const { Pool } = await import('@neondatabase/serverless');
  const pool = new Pool({ connectionString: url });
  return {
    tipo: 'neon',
    efemero: false,
    async query<T extends Linha>(sql: string, params: unknown[] = []) {
      const r = await pool.query(sql, params);
      return r.rows as T[];
    },
    async tx(fn) {
      const cliente = await pool.connect();
      try {
        await cliente.query('BEGIN');
        const resultado = await fn({
          async query<T extends Linha>(sql: string, params: unknown[] = []) {
            const r = await cliente.query(sql, params);
            return r.rows as T[];
          },
        });
        await cliente.query('COMMIT');
        return resultado;
      } catch (e) {
        await cliente.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        cliente.release();
      }
    },
    fechar: () => pool.end(),
  };
}

export async function abrirDb(opcoes: { url?: string; dir?: string } = {}): Promise<Db> {
  const db = opcoes.url ? await criarNeon(opcoes.url) : await criarPglite(opcoes.dir);
  for (const comando of SCHEMA_SQL.split(/;\s*\n/).map((s) => s.trim()).filter(Boolean)) {
    await db.query(comando);
  }
  return db;
}

// Uma instância por processo (sobrevive ao hot reload do Next em dev).
const g = globalThis as unknown as { __glinaDb?: Promise<Db> };

export function db(): Promise<Db> {
  if (!g.__glinaDb) {
    g.__glinaDb = abrirDb({ url: config.databaseUrl, dir: config.databaseUrl ? undefined : config.pgliteDir }).catch(
      (e) => {
        g.__glinaDb = undefined;
        throw e;
      },
    );
  }
  return g.__glinaDb;
}

/** Usado pelos testes para injetar um banco isolado. */
export function definirDbParaTestes(instancia: Db | undefined) {
  g.__glinaDb = instancia ? Promise.resolve(instancia) : undefined;
}

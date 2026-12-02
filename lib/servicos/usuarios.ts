import type { Consulta } from '../db';
import { enderecoDaConta } from '../conta';
import { novoId } from '../autenticacao';

export type Usuario = {
  id: string;
  credencial_id: string;
  chave_publica: string;
  tipo_assinante: 'passkey' | 'local';
  endereco: string;
  kyc_aprovado: boolean;
  criado_em: Date;
};

/**
 * Registra a passkey recém-criada (ou a chave local). Idempotente por credencial.
 * A chave pública fica no servidor: é o que permite verificar cada autorização.
 */
export async function registrarUsuario(
  q: Consulta,
  p: { credencialId: string; chavePublica: string; tipo: 'passkey' | 'local' },
): Promise<Usuario> {
  const existente = await q.query<Usuario>('SELECT * FROM usuarios WHERE credencial_id = $1', [p.credencialId]);
  if (existente[0]) return existente[0];
  const endereco = await enderecoDaConta(p.credencialId, p.chavePublica, p.tipo);
  const r = await q.query<Usuario>(
    `INSERT INTO usuarios (id, credencial_id, chave_publica, tipo_assinante, endereco)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (credencial_id) DO UPDATE SET credencial_id = EXCLUDED.credencial_id
     RETURNING *`,
    [novoId('usr_'), p.credencialId, p.chavePublica, p.tipo, endereco],
  );
  return r[0];
}

export async function buscarUsuario(q: Consulta, id: string | null): Promise<Usuario | null> {
  if (!id) return null;
  const r = await q.query<Usuario>('SELECT * FROM usuarios WHERE id = $1', [id]);
  return r[0] ?? null;
}

export async function buscarUsuarioPorCredencial(q: Consulta, credencialId: string): Promise<Usuario | null> {
  const r = await q.query<Usuario>('SELECT * FROM usuarios WHERE credencial_id = $1', [credencialId]);
  return r[0] ?? null;
}

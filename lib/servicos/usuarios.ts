import type { Consulta } from '../db';
import { enderecoDaConta } from '../conta';
import { novoId } from '../autenticacao';
import { EMAIL_DE_TESTE } from '../emailDeTeste';

export type Usuario = {
  id: string;
  credencial_id: string;
  chave_publica: string;
  tipo_assinante: 'passkey' | 'local';
  endereco: string;
  kyc_aprovado: boolean;
  /** Quando a pessoa autorizou o Pix por biometria no banco (consentimento único do Open Finance, simulado). */
  banco_conectado_em: Date | null;
  /** Só no acesso de teste por e-mail (fictício). A assinatura continua sendo de uma chave. */
  email: string | null;
  /** Sessões emitidas antes disso não valem (troca de chave pela recuperação). */
  sessoes_validas_desde: Date | null;
  criado_em: Date;
};

/** "Conectar seu banco": registra o consentimento único. Idempotente. */
export async function conectarBanco(q: Consulta, usuarioId: string) {
  await q.query('UPDATE usuarios SET banco_conectado_em = COALESCE(banco_conectado_em, now()) WHERE id = $1', [usuarioId]);
}

/** Acesso de teste: qualquer e-mail válido, inventado ou não. Nada é enviado. Regra em lib/emailDeTeste.ts. */
export { EMAIL_DE_TESTE };

/**
 * Registra a passkey recém-criada (ou a chave local). Idempotente por credencial.
 * A chave pública fica no servidor: é o que permite verificar cada autorização.
 */
export async function registrarUsuario(
  q: Consulta,
  p: { credencialId: string; chavePublica: string; tipo: 'passkey' | 'local'; email?: string | null },
): Promise<Usuario> {
  const existente = await q.query<Usuario>('SELECT * FROM usuarios WHERE credencial_id = $1', [p.credencialId]);
  if (existente[0]) return existente[0];
  const endereco = await enderecoDaConta(p.credencialId, p.chavePublica, p.tipo);
  const r = await q.query<Usuario>(
    `INSERT INTO usuarios (id, credencial_id, chave_publica, tipo_assinante, endereco, email)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (credencial_id) DO UPDATE SET credencial_id = EXCLUDED.credencial_id
     RETURNING *`,
    [novoId('usr_'), p.credencialId, p.chavePublica, p.tipo, endereco, p.email ?? null],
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

/**
 * Chave pública que deve conferir uma assinatura deste usuário. A conta pode ter mais de uma chave
 * (segundo aparelho): a assinatura diz qual credencial assinou, e só vale se ela for uma dona ativa.
 */
export async function chaveDaCredencial(q: Consulta, usuario: Usuario, credencialId?: string | null): Promise<string> {
  if (!credencialId || credencialId === usuario.credencial_id) return usuario.chave_publica;
  const r = await q.query<{ chave_publica: string }>(
    'SELECT chave_publica FROM donos_conta WHERE usuario_id = $1 AND credencial_id = $2 AND ativo AND chave_publica IS NOT NULL',
    [usuario.id, credencialId],
  );
  return r[0]?.chave_publica ?? usuario.chave_publica;
}

/** Quem é dono desta credencial: a chave principal ou um aparelho extra ativo. */
export async function buscarUsuarioPorQualquerCredencial(q: Consulta, credencialId: string): Promise<Usuario | null> {
  const principal = await buscarUsuarioPorCredencial(q, credencialId);
  if (principal) return principal;
  const r = await q.query<Usuario>(
    'SELECT u.* FROM donos_conta d JOIN usuarios u ON u.id = d.usuario_id WHERE d.credencial_id = $1 AND d.ativo LIMIT 1',
    [credencialId],
  );
  return r[0] ?? null;
}

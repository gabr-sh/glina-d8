// Esquema do banco. Idempotente (IF NOT EXISTS): é aplicado na primeira conexão de cada processo.
// As restrições UNIQUE são a primeira linha de defesa da idempotência; o contrato é a última.

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS usuarios (
  id TEXT PRIMARY KEY,
  credencial_id TEXT UNIQUE NOT NULL,
  chave_publica TEXT NOT NULL,
  tipo_assinante TEXT NOT NULL DEFAULT 'passkey',
  endereco TEXT NOT NULL,
  nome TEXT,
  kyc_aprovado BOOLEAN NOT NULL DEFAULT TRUE,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS desafios (
  id TEXT PRIMARY KEY,
  usuario_id TEXT,
  finalidade TEXT NOT NULL,
  referencia TEXT,
  desafio TEXT NOT NULL,
  expira_em TIMESTAMPTZ NOT NULL,
  usado_em TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS pedidos (
  id TEXT PRIMARY KEY,
  codigo TEXT UNIQUE NOT NULL,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  sessao_demo TEXT,
  estado TEXT NOT NULL,
  valor_centavos INTEGER NOT NULL,
  cotas_micro BIGINT NOT NULL,
  parametros JSONB NOT NULL,
  texto_consentimento TEXT NOT NULL,
  consentimento JSONB,
  txid TEXT UNIQUE,
  pix_copia_cola TEXT,
  cobranca_expira_em TIMESTAMPTZ,
  end_to_end_id TEXT UNIQUE,
  pago_em TIMESTAMPTZ,
  pagamento_id_rede TEXT UNIQUE,
  emissao_tx TEXT,
  emissao_iniciada_em TIMESTAMPTZ,
  tentativas_emissao INTEGER NOT NULL DEFAULT 0,
  rede TEXT NOT NULL,
  erro TEXT,
  devolucao TEXT,
  inicio_jornada_cliente TIMESTAMPTZ,
  concluido_em TIMESTAMPTZ,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS pedidos_sessao_idx ON pedidos (sessao_demo, criado_em DESC);

CREATE INDEX IF NOT EXISTS pedidos_usuario_idx ON pedidos (usuario_id, criado_em DESC);

CREATE TABLE IF NOT EXISTS pagamentos_pix (
  end_to_end_id TEXT PRIMARY KEY,
  txid TEXT NOT NULL,
  valor_centavos INTEGER NOT NULL,
  horario TIMESTAMPTZ NOT NULL,
  resultado TEXT NOT NULL,
  recebido_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS entregas_webhook (
  id BIGSERIAL PRIMARY KEY,
  sessao_demo TEXT,
  txid TEXT,
  end_to_end_id TEXT,
  resultado TEXT NOT NULL,
  status_http INTEGER NOT NULL,
  detalhe TEXT,
  recebido_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS eventos (
  id BIGSERIAL PRIMARY KEY,
  pedido_id TEXT,
  resgate_id TEXT,
  sessao_demo TEXT,
  tipo TEXT NOT NULL,
  de_estado TEXT,
  para_estado TEXT,
  detalhe JSONB,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS eventos_sessao_idx ON eventos (sessao_demo, id DESC);

CREATE TABLE IF NOT EXISTS rede_simulada_emissoes (
  pagamento_id TEXT PRIMARY KEY,
  tx_hash TEXT UNIQUE NOT NULL,
  para TEXT NOT NULL,
  quantidade BIGINT NOT NULL,
  valor_cota_centavos INTEGER NOT NULL,
  bloco BIGSERIAL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rede_simulada_resgates (
  resgate_id TEXT PRIMARY KEY,
  tx_hash TEXT UNIQUE NOT NULL,
  cotista TEXT NOT NULL,
  quantidade BIGINT NOT NULL,
  valor_cota_centavos INTEGER NOT NULL,
  bloco BIGSERIAL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS resgates (
  id TEXT PRIMARY KEY,
  codigo TEXT UNIQUE NOT NULL,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  sessao_demo TEXT,
  estado TEXT NOT NULL,
  cotas_micro BIGINT NOT NULL,
  valor_cota_centavos INTEGER NOT NULL,
  valor_estimado_centavos INTEGER NOT NULL,
  texto_autorizacao TEXT NOT NULL,
  resgate_id_rede TEXT UNIQUE NOT NULL,
  autorizacao JSONB,
  tx_hash TEXT,
  rede TEXT NOT NULL,
  erro TEXT,
  pago_em TIMESTAMPTZ,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS custodia_pagamentos (
  resgate_id_rede TEXT PRIMARY KEY,
  resgate_id TEXT NOT NULL,
  valor_centavos INTEGER NOT NULL,
  end_to_end_id TEXT NOT NULL,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS custodia_auditoria (
  id BIGSERIAL PRIMARY KEY,
  resgate_id TEXT NOT NULL,
  verificacao TEXT NOT NULL,
  aprovado BOOLEAN NOT NULL,
  detalhe TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS caos (
  sessao TEXT PRIMARY KEY,
  config JSONB NOT NULL,
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS banco_conectado_em TIMESTAMPTZ;
-- Acesso de teste por e-mail (fictício): só rótulo; quem assina é a chave guardada no navegador.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS email TEXT;
`;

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

-- Glina Settlement: o dinheiro do Pix fica segregado até a emissão ser comprovada e finalizada.
-- saldo: SEGREGADO (Pix conferido) → AGUARDANDO_FINALIZACAO (cotas emitidas) → LIBERADO_AO_EMISSOR
--        ou DEVOLVIDO (emissão definitivamente impossível). termos_liquidacao: termos congelados
--        e as duas atestações (compliance + pagamento), reaproveitados em toda nova tentativa.
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS saldo TEXT;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS saldo_atualizado_em TIMESTAMPTZ;
ALTER TABLE pedidos ADD COLUMN IF NOT EXISTS termos_liquidacao JSONB;
ALTER TABLE rede_simulada_emissoes ADD COLUMN IF NOT EXISTS pedido_id_rede TEXT UNIQUE;

-- Devolução rastreada: pedir não é devolver. Uma devolução por Pix original (idempotente),
-- nunca acima do valor recebido, com o próprio identificador e o estado confirmado pelo PSP.
CREATE TABLE IF NOT EXISTS devolucoes (
  id TEXT PRIMARY KEY,
  end_to_end_original TEXT UNIQUE NOT NULL,
  pedido_id TEXT,
  sessao_demo TEXT,
  valor_centavos INTEGER NOT NULL CHECK (valor_centavos > 0),
  valor_original_centavos INTEGER NOT NULL,
  motivo TEXT NOT NULL,
  estado TEXT NOT NULL,
  solicitada_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  enviada_em TIMESTAMPTZ,
  concluida_em TIMESTAMPTZ,
  CHECK (valor_centavos <= valor_original_centavos)
);

-- Glina Recovery: segundo aparelho, guardiões e pedidos de recuperação (espelho do que vai à rede).
CREATE TABLE IF NOT EXISTS donos_conta (
  id TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  endereco_conta TEXT NOT NULL,
  indice INTEGER NOT NULL,
  tipo TEXT NOT NULL,
  dono TEXT NOT NULL,
  credencial_id TEXT,
  rotulo TEXT NOT NULL,
  ativo BOOLEAN NOT NULL DEFAULT true,
  tx_hash TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  removido_em TIMESTAMPTZ,
  UNIQUE (endereco_conta, indice)
);

CREATE TABLE IF NOT EXISTS recuperacao_config (
  endereco_conta TEXT PRIMARY KEY,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  guardioes JSONB NOT NULL,
  quorum INTEGER NOT NULL,
  espera_segundos INTEGER NOT NULL,
  tx_hash TEXT,
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS recuperacoes (
  id TEXT PRIMARY KEY,
  endereco_conta TEXT NOT NULL,
  usuario_id TEXT NOT NULL REFERENCES usuarios(id),
  sessao_demo TEXT,
  estado TEXT NOT NULL,
  novo_dono TEXT NOT NULL,
  nova_credencial_id TEXT NOT NULL,
  nova_chave_publica TEXT NOT NULL,
  novo_tipo TEXT NOT NULL,
  indice_antigo INTEGER NOT NULL,
  dono_antigo TEXT NOT NULL,
  nonce INTEGER NOT NULL,
  aprovacoes JSONB NOT NULL DEFAULT '[]',
  executavel_em TIMESTAMPTZ,
  tx_hashes JSONB NOT NULL DEFAULT '[]',
  criado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  atualizado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);
-- Aprovações por pedido (como no contrato): vários pedidos podem aguardar aprovações ao mesmo tempo,
-- mas só um por conta fica na espera ou executando. O índice antigo (um pedido aberto por vez) sai.
CREATE UNIQUE INDEX IF NOT EXISTS recuperacoes_em_espera_idx ON recuperacoes (endereco_conta) WHERE estado IN ('EM_ESPERA', 'EXECUTANDO');
DROP INDEX IF EXISTS recuperacoes_ativa_idx;
ALTER TABLE donos_conta ADD COLUMN IF NOT EXISTS chave_publica TEXT;
ALTER TABLE recuperacao_config ADD COLUMN IF NOT EXISTS nonce INTEGER NOT NULL DEFAULT 1;
ALTER TABLE recuperacoes ADD COLUMN IF NOT EXISTS identidade_verificada_em TIMESTAMPTZ;
-- Ensaio do palco (só na rede simulada): espera curta de teste, marcada como teste na tela.
ALTER TABLE recuperacoes ADD COLUMN IF NOT EXISTS espera_teste_segundos INTEGER;
-- Execução que falha na rede: novas tentativas com intervalo crescente (nunca a cada consulta).
ALTER TABLE recuperacoes ADD COLUMN IF NOT EXISTS tentativas INTEGER NOT NULL DEFAULT 0;
ALTER TABLE recuperacoes ADD COLUMN IF NOT EXISTS proxima_tentativa_em TIMESTAMPTZ;
-- Recuperação segura (v13): pedidos novos nascem com a aprovação do kit de emergência ('kit');
-- os abertos antes dela terminam pelo caminho antigo ('v1').
ALTER TABLE recuperacoes ADD COLUMN IF NOT EXISTS fluxo TEXT NOT NULL DEFAULT 'v1';
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS sessoes_validas_desde TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS donos_conta_credencial_idx ON donos_conta (credencial_id) WHERE ativo;
`;

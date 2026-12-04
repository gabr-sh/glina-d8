// Resgate: o momento em que a tecnologia aparece DE PROPÓSITO.
// O investidor lê em português o que está autorizando e assina com a própria biometria.
// Depois, a custódia simulada só libera o dinheiro depois de validar, de forma determinística,
// o registro público do pedido de resgate — e grava cada verificação numa trilha de auditoria.

import { randomBytes } from 'node:crypto';
import type { Hex } from 'viem';
import type { Ctx } from './contexto';
import { ErroNegocio } from './contexto';
import { chaveDaCredencial, type Usuario } from './usuarios';
import { criarDesafio, consumirDesafio, verificarAssinatura, novoId, type AssinaturaCliente } from '../autenticacao';
import { registrarEvento, type EstadoResgate } from '../estados';
import { formatarCotas, formatarReais, valorResgateCentavos, MICRO, CENARIOS, type Parametros } from '../dinheiro';
import { idDeRede, ErroRedeIndisponivel } from '../rede';
import { gerarEndToEndId } from '../pix';
import { config } from '../config';
import { contaEmRecuperacao } from './recuperacao';

export type Resgate = {
  id: string;
  codigo: string;
  usuario_id: string;
  sessao_demo: string | null;
  estado: EstadoResgate;
  cotas_micro: string | number;
  valor_cota_centavos: number;
  valor_estimado_centavos: number;
  texto_autorizacao: string;
  resgate_id_rede: string;
  autorizacao: unknown;
  tx_hash: string | null;
  rede: string;
  erro: string | null;
  pago_em: Date | null;
  criado_em: Date;
};

/** Posição do investidor: cotas registradas, comprometidas em resgates e fim da carência. */
export async function posicao(ctx: Ctx, usuario: Usuario) {
  const [compras] = await ctx.db.query<{ total: string | null; ultima: Date | null; parametros: Parametros | null }>(
    `SELECT COALESCE(SUM(cotas_micro), 0)::text AS total, MAX(concluido_em) AS ultima,
            (SELECT parametros FROM pedidos WHERE usuario_id = $1 AND estado = 'CONCLUIDO' ORDER BY concluido_em DESC LIMIT 1) AS parametros
     FROM pedidos WHERE usuario_id = $1 AND estado = 'CONCLUIDO'`,
    [usuario.id],
  );
  const [resgatado] = await ctx.db.query<{ total: string | null }>(
    `SELECT COALESCE(SUM(cotas_micro), 0)::text AS total FROM resgates
     WHERE usuario_id = $1 AND estado IN ('AUTORIZADO', 'VERIFICANDO', 'PAGO')`,
    [usuario.id],
  );
  const cotasMicro = Number(compras.total ?? 0) - Number(resgatado.total ?? 0);
  const liberadoEm = compras.ultima ? new Date(new Date(compras.ultima).getTime() + config.carenciaSegundos * 1000) : null;
  const valorCota = await ctx.rede.valorCotaCentavos().catch(() => 1000);
  const parametros = compras.parametros ?? CENARIOS['catalogo-d2'];
  return {
    cotasMicro,
    valorCotaCentavosUsd: valorCota,
    valorEstimadoCentavos: valorResgateCentavos(cotasMicro, valorCota, parametros),
    liberadoEm,
    carenciaSegundos: config.carenciaSegundos,
    parametros,
  };
}

export function textoAutorizacaoResgate(codigo: string, cotasMicro: number, valorCentavos: number) {
  return (
    `Eu autorizo o resgate de ${formatarCotas(cotasMicro)} cotas do Fundo Global Glina (demonstração). ` +
    `Essas cotas deixarão de ser minhas e o valor estimado de ${formatarReais(valorCentavos)} ` +
    `será enviado por Pix para a conta de onde saiu o pagamento. ` +
    `Só eu posso dar esta ordem: a Glina não consegue resgatar por mim. Pedido ${codigo}.`
  );
}

export async function iniciarResgate(ctx: Ctx, p: { usuario: Usuario; cotasMicro: number; sessao: string | null }) {
  if (await contaEmRecuperacao(ctx.db, p.usuario.endereco)) {
    throw new ErroNegocio('Há uma recuperação de acesso em andamento: as cotas ficam bloqueadas até ela terminar ou ser cancelada.', 409, 'em_recuperacao');
  }
  const pos = await posicao(ctx, p.usuario);
  if (!Number.isInteger(p.cotasMicro) || p.cotasMicro <= 0) throw new ErroNegocio('Escolha quantas cotas quer resgatar.', 422);
  if (p.cotasMicro > pos.cotasMicro) throw new ErroNegocio('Você não tem essa quantidade de cotas.', 422);
  if (pos.liberadoEm && pos.liberadoEm > new Date()) {
    throw new ErroNegocio('Ainda no período de carência.', 409, 'carencia');
  }
  const id = novoId('rsg_');
  const codigo = 'RS-' + randomBytes(4).toString('hex').toUpperCase();
  const valorEstimado = valorResgateCentavos(p.cotasMicro, pos.valorCotaCentavosUsd, pos.parametros);
  const texto = textoAutorizacaoResgate(codigo, p.cotasMicro, valorEstimado);
  const resgateIdRede = idDeRede(id);
  const usarRedeReal = ctx.rede.nome === 'base-sepolia';

  return ctx.db.tx(async (q) => {
    await q.query(
      `INSERT INTO resgates (id, codigo, usuario_id, sessao_demo, estado, cotas_micro, valor_cota_centavos,
                             valor_estimado_centavos, texto_autorizacao, resgate_id_rede, rede)
       VALUES ($1, $2, $3, $4, 'AGUARDANDO_AUTORIZACAO', $5, $6, $7, $8, $9, $10)`,
      [id, codigo, p.usuario.id, p.sessao, p.cotasMicro, pos.valorCotaCentavosUsd, valorEstimado, texto, resgateIdRede, ctx.rede.nome],
    );
    await registrarEvento(q, { resgateId: id, sessao: p.sessao, tipo: 'resgate_iniciado', para: 'AGUARDANDO_AUTORIZACAO', detalhe: { codigo, cotas: p.cotasMicro } });
    const desafio = await criarDesafio(q, 'resgate', texto, p.usuario.id, id);
    return {
      id,
      codigo,
      texto,
      valorEstimadoCentavos: valorEstimado,
      cotasMicro: p.cotasMicro,
      desafio,
      // Na rede real, a autorização É a operação assinada pela passkey na conta do investidor.
      operacao: usarRedeReal
        ? { contrato: config.cotaGlinaAddress, resgateId: resgateIdRede, quantidade: String(p.cotasMicro) }
        : null,
    };
  });
}

async function carregar(ctx: Ctx, id: string, usuario: Usuario) {
  const r = (await ctx.db.query<Resgate>('SELECT * FROM resgates WHERE id = $1', [id]))[0];
  if (!r || r.usuario_id !== usuario.id) throw new ErroNegocio('Resgate não encontrado.', 404);
  return r;
}

/** Rede simulada: a assinatura (Face ID) sobre o texto vale como a ordem do cotista. */
export async function autorizarResgate(
  ctx: Ctx,
  p: { usuario: Usuario; resgateId: string; desafioId: string; assinatura: AssinaturaCliente; origem?: string },
) {
  const r = await carregar(ctx, p.resgateId, p.usuario);
  if (r.estado !== 'AGUARDANDO_AUTORIZACAO') return r;
  const desafio = await consumirDesafio(ctx.db, p.desafioId, 'resgate', r.id);
  if (!desafio) throw new ErroNegocio('A autorização expirou. Tente de novo.', 409);
  if (!(await verificarAssinatura(desafio.desafio as Hex, await chaveDaCredencial(ctx.db, p.usuario, p.assinatura.credencialId), p.assinatura, p.origem))) {
    throw new ErroNegocio('Não conseguimos confirmar que foi você.', 401, 'assinatura_invalida');
  }
  if (!ctx.rede.registrarResgateSimulado) throw new ErroNegocio('Nesta rede, o resgate é assinado na própria conta.', 400);
  const txHash = await ctx.rede.registrarResgateSimulado({
    resgateId: r.resgate_id_rede as Hex,
    cotista: p.usuario.endereco,
    quantidade: BigInt(r.cotas_micro),
  });
  await mudarEstado(ctx, r, 'AGUARDANDO_AUTORIZACAO', 'AUTORIZADO', { tx_hash: txHash, autorizacao: JSON.stringify({ ...p.assinatura, desafio: desafio.desafio }) });
  ctx.agendar(() => verificarECustodiar(ctx, r.id));
  return { ...r, estado: 'AUTORIZADO' as const, tx_hash: txHash };
}

/** Rede real: a conta do investidor já enviou solicitarResgate; recebemos o hash para validar. */
export async function confirmarResgateEnviado(ctx: Ctx, p: { usuario: Usuario; resgateId: string; txHash: string }) {
  const r = await carregar(ctx, p.resgateId, p.usuario);
  if (r.estado !== 'AGUARDANDO_AUTORIZACAO') return r;
  await mudarEstado(ctx, r, 'AGUARDANDO_AUTORIZACAO', 'AUTORIZADO', { tx_hash: p.txHash });
  ctx.agendar(() => verificarECustodiar(ctx, r.id));
  return { ...r, estado: 'AUTORIZADO' as const, tx_hash: p.txHash };
}

async function mudarEstado(ctx: Ctx, r: Resgate, de: EstadoResgate, para: EstadoResgate, campos: Record<string, unknown> = {}) {
  const chaves = Object.keys(campos);
  const ok = await ctx.db.query(
    `UPDATE resgates SET estado = $3, atualizado_em = now()${chaves.map((k, i) => `, ${k} = $${i + 4}`).join('')}
     WHERE id = $1 AND estado = $2 RETURNING id`,
    [r.id, de, para, ...chaves.map((k) => campos[k])],
  );
  if (ok.length) await registrarEvento(ctx.db, { resgateId: r.id, sessao: r.sessao_demo, tipo: 'transicao', de, para });
  return ok.length > 0;
}

/** Depois disso sem terminar, considera-se que a conferência anterior parou (processo encerrado). */
const CONFERENCIA_PARADA_SEGUNDOS = 10;

/**
 * Reivindica a conferência de forma atômica. AUTORIZADO → VERIFICANDO só acontece uma vez; um
 * resgate já em VERIFICANDO só é retomado se a conferência anterior parou há mais de 10 s.
 */
async function reivindicarConferencia(ctx: Ctx, r: Resgate) {
  if (r.estado === 'AUTORIZADO') return mudarEstado(ctx, r, 'AUTORIZADO', 'VERIFICANDO');
  const retomada = await ctx.db.query(
    `UPDATE resgates SET atualizado_em = now()
     WHERE id = $1 AND estado = 'VERIFICANDO' AND atualizado_em < now() - interval '${CONFERENCIA_PARADA_SEGUNDOS} seconds'
     RETURNING id`,
    [r.id],
  );
  return retomada.length > 0;
}

/**
 * Verificador da custódia (simulada). Determinístico: mesmas entradas → mesma decisão.
 * Só libera o Pix de volta se TODAS as verificações passarem, e só uma vez por resgate.
 */
export async function verificarECustodiar(ctx: Ctx, resgateId: string) {
  const r = (await ctx.db.query<Resgate>('SELECT * FROM resgates WHERE id = $1', [resgateId]))[0];
  if (!r || !['AUTORIZADO', 'VERIFICANDO'].includes(r.estado)) return r?.estado;
  // Uma conferência por vez: só segue quem conseguir "reivindicar" o resgate. As consultas da tela
  // chegam a cada segundo; sem isso, cada uma rodava as 6 verificações de novo e duplicava a trilha.
  if (!(await reivindicarConferencia(ctx, r))) return r.estado;
  const usuario = (await ctx.db.query<Usuario>('SELECT * FROM usuarios WHERE id = $1', [r.usuario_id]))[0];

  const auditar = (verificacao: string, aprovado: boolean, detalhe: string) =>
    ctx.db.query('INSERT INTO custodia_auditoria (resgate_id, verificacao, aprovado, detalhe) VALUES ($1, $2, $3, $4)', [r.id, verificacao, aprovado, detalhe]);

  let evento;
  try {
    evento = await ctx.rede.buscarResgate(r.resgate_id_rede as Hex, r.tx_hash);
  } catch (e) {
    if (e instanceof ErroRedeIndisponivel) {
      await auditar('registro_publico_encontrado', false, 'rede indisponível: nova tentativa em alguns segundos');
      // Libera a reivindicação para a próxima consulta tentar de novo em ~2 s.
      await ctx.db.query(`UPDATE resgates SET atualizado_em = now() - interval '${CONFERENCIA_PARADA_SEGUNDOS - 2} seconds' WHERE id = $1`, [r.id]);
      return 'VERIFICANDO';
    }
    throw e;
  }

  const valorCotaVigente = await ctx.rede.valorCotaCentavos();
  const verificacoes: Array<[string, boolean, string]> = [
    ['registro_publico_encontrado', !!evento, evento ? `pedido de resgate registrado (${evento.txHash.slice(0, 10)}…)` : 'nenhum registro com este identificador'],
    ['assinado_pelo_cotista_certo', !!evento && evento.cotista.toLowerCase() === usuario.endereco.toLowerCase(), `esperado ${usuario.endereco}, registro ${evento?.cotista ?? '—'}`],
    ['cotista_elegivel', usuario.kyc_aprovado, usuario.kyc_aprovado ? 'cadastro aprovado' : 'cadastro não aprovado'],
    ['quantidade_confere', !!evento && evento.quantidade === BigInt(r.cotas_micro), `pedido ${r.cotas_micro}, registro ${evento?.quantidade ?? '—'}`],
    ['valor_da_cota_vigente', !!evento && evento.valorCotaCentavos === valorCotaVigente, `registro ${evento?.valorCotaCentavos ?? '—'}, vigente ${valorCotaVigente}`],
  ];
  for (const [nome, ok, detalhe] of verificacoes) await auditar(nome, ok, detalhe);

  if (verificacoes.some(([, ok]) => !ok)) {
    await mudarEstado(ctx, r, 'VERIFICANDO', 'RECUSADO', { erro: verificacoes.filter(([, ok]) => !ok).map(([n]) => n).join(', ') });
    return 'RECUSADO';
  }

  // Ordem de pagamento idempotente: a chave é o identificador do resgate no registro público.
  const valor = valorResgateCentavos(Number(r.cotas_micro), valorCotaVigente, CENARIOS['catalogo-d2']);
  const e2e = gerarEndToEndId();
  const pago = await ctx.db.query(
    `INSERT INTO custodia_pagamentos (resgate_id_rede, resgate_id, valor_centavos, end_to_end_id)
     VALUES ($1, $2, $3, $4) ON CONFLICT (resgate_id_rede) DO NOTHING RETURNING end_to_end_id`,
    [r.resgate_id_rede, r.id, r.valor_estimado_centavos || valor, e2e],
  );
  // Se outra verificação do mesmo resgate já liberou o Pix, esta tentativa é bloqueada pela chave única.
  // Isso é a garantia funcionando (pagamento liberado uma única vez), então a verificação é aprovada.
  await auditar(
    'ordem_de_pagamento_unica',
    true,
    pago.length ? `Pix de volta ${e2e}` : 'tentativa repetida bloqueada: o Pix deste resgate já tinha sido liberado',
  );
  await mudarEstado(ctx, { ...r, estado: 'VERIFICANDO' }, 'VERIFICANDO', 'PAGO', { pago_em: new Date() });
  return 'PAGO';
}

export async function visaoResgate(ctx: Ctx, id: string, usuario: Usuario) {
  const r = await carregar(ctx, id, usuario);
  if (['AUTORIZADO', 'VERIFICANDO'].includes(r.estado)) ctx.agendar(() => verificarECustodiar(ctx, r.id));
  const auditoria = await ctx.db.query<{ verificacao: string; aprovado: boolean; detalhe: string; criado_em: Date }>(
    'SELECT verificacao, aprovado, detalhe, criado_em FROM custodia_auditoria WHERE resgate_id = $1 ORDER BY id',
    [id],
  );
  return {
    id: r.id,
    codigo: r.codigo,
    estado: r.estado,
    cotasMicro: Number(r.cotas_micro),
    valorEstimadoCentavos: r.valor_estimado_centavos,
    texto: r.texto_autorizacao,
    pagoEm: r.pago_em,
    erro: r.erro,
    detalhes: { transacao: r.tx_hash, linkTransacao: r.tx_hash ? ctx.rede.linkTransacao(r.tx_hash) : null, auditoria },
  };
}

export const cotasInteiras = (n: number) => Math.round(n * MICRO);

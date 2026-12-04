import { randomBytes } from 'node:crypto';
import type { Consulta } from '../db';
import type { Ctx } from './contexto';
import { ErroNegocio } from './contexto';
import { chaveDaCredencial, type Usuario } from './usuarios';
import { calcularPrevia, CENARIOS, ErroValor, formatarCotas, formatarReais, textoDuracao, type Parametros, type Previa } from '../dinheiro';
import { criarDesafio, consumirDesafio, verificarAssinatura, novoId, type AssinaturaCliente } from '../autenticacao';
import { transicionarPedido, registrarEvento, type EstadoPedido, MENSAGEM_ESTADO, ESTADOS_FINAIS } from '../estados';
import { gerarTxid, copiaEColaDemo, montarCobranca } from '../pix';
import { idDeRede } from '../rede';
import { lerCaos } from '../caos';
import { config } from '../config';

/** Falha de teste "cobrança vencida": curta o bastante para quem avalia ver o desfecho sem esperar. */
export const SEGUNDOS_COBRANCA_CURTA = 8;

export type Pedido = {
  id: string;
  codigo: string;
  usuario_id: string;
  sessao_demo: string | null;
  estado: EstadoPedido;
  valor_centavos: number;
  cotas_micro: string | number;
  parametros: Parametros;
  texto_consentimento: string;
  consentimento: unknown;
  txid: string | null;
  pix_copia_cola: string | null;
  cobranca_expira_em: Date | null;
  end_to_end_id: string | null;
  pago_em: Date | null;
  pagamento_id_rede: string | null;
  emissao_tx: string | null;
  emissao_iniciada_em: Date | null;
  tentativas_emissao: number;
  rede: string;
  erro: string | null;
  devolucao: string | null;
  /** Glina Settlement: onde está o dinheiro (SEGREGADO, AGUARDANDO_FINALIZACAO, LIBERADO_AO_EMISSOR, EM_DEVOLUCAO, DEVOLVIDO). */
  saldo: string | null;
  saldo_atualizado_em: Date | null;
  termos_liquidacao: unknown;
  inicio_jornada_cliente: Date | null;
  concluido_em: Date | null;
  criado_em: Date;
  atualizado_em: Date;
};

const codigoHumano = () =>
  'GL-' + Array.from(randomBytes(5), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');

/**
 * O texto exato que a pessoa lê e assina. A carência faz parte dele: é uma condição da compra,
 * então precisa estar no que foi autorizado, não só na tela.
 */
export function textoConsentimento(codigo: string, previa: Previa, carenciaSegundos = config.carenciaSegundos) {
  return (
    `Eu autorizo a compra de ${formatarCotas(previa.cotasMicro)} cotas do Fundo Global Glina (demonstração) ` +
    `por ${formatarReais(previa.valorCentavos)}, pagos via Pix. ` +
    `As cotas ficarão registradas em meu nome e só eu poderei pedir o resgate, ` +
    `a partir de 30 dias depois da compra (nesta demonstração, ${textoDuracao(carenciaSegundos)}). ` +
    `Pedido ${codigo}.`
  );
}

export async function buscarPedido(q: Consulta, id: string): Promise<Pedido | null> {
  const r = await q.query<Pedido>('SELECT * FROM pedidos WHERE id = $1', [id]);
  return r[0] ?? null;
}

/** Passo 1: valor escolhido → prévia, texto em português e desafio para a assinatura. */
export async function criarPedido(
  ctx: Ctx,
  p: { usuario: Usuario; valorCentavos: number; sessao: string | null; inicioJornada: string | null },
) {
  const caos = await lerCaos(ctx.db, p.sessao);
  let previa: Previa;
  try {
    previa = calcularPrevia(p.valorCentavos, CENARIOS[caos.cenario]);
  } catch (e) {
    if (e instanceof ErroValor) throw new ErroNegocio(e.message, 422, 'valor_invalido');
    throw e;
  }
  const id = novoId('ped_');
  const codigo = codigoHumano();
  const texto = textoConsentimento(codigo, previa);
  const inicio = p.inicioJornada && !Number.isNaN(Date.parse(p.inicioJornada)) ? new Date(p.inicioJornada) : null;

  return ctx.db.tx(async (q) => {
    await q.query(
      `INSERT INTO pedidos (id, codigo, usuario_id, sessao_demo, estado, valor_centavos, cotas_micro, parametros,
                            texto_consentimento, rede, inicio_jornada_cliente)
       VALUES ($1, $2, $3, $4, 'AGUARDANDO_CONSENTIMENTO', $5, $6, $7, $8, $9, $10)`,
      [id, codigo, p.usuario.id, p.sessao, previa.valorCentavos, previa.cotasMicro, JSON.stringify(previa.parametros), texto, ctx.rede.nome, inicio],
    );
    await registrarEvento(q, { pedidoId: id, sessao: p.sessao, tipo: 'pedido_criado', para: 'AGUARDANDO_CONSENTIMENTO', detalhe: { codigo, valor: previa.valorCentavos } });
    const desafio = await criarDesafio(q, 'consentimento', texto, p.usuario.id, id);
    return { id, codigo, previa, texto, desafio };
  });
}

/**
 * Passo 2: a assinatura (Face ID) sobre o texto exato é verificada no servidor;
 * KYC fictício; cobrança Pix gerada. Idempotente: repetir devolve a mesma cobrança.
 */
export async function confirmarConsentimento(
  ctx: Ctx,
  p: { usuario: Usuario; pedidoId: string; desafioId: string; assinatura: AssinaturaCliente; origem?: string },
) {
  const caos = await lerCaos(ctx.db, (await buscarPedido(ctx.db, p.pedidoId))?.sessao_demo);
  const resultado = await ctx.db.tx(async (q) => {
    const r = await q.query<Pedido>('SELECT * FROM pedidos WHERE id = $1 FOR UPDATE', [p.pedidoId]);
    const pedido = r[0];
    if (!pedido || pedido.usuario_id !== p.usuario.id) throw new ErroNegocio('Pedido não encontrado.', 404, 'nao_encontrado');
    if (pedido.estado !== 'AGUARDANDO_CONSENTIMENTO') return pedido; // já confirmado: devolve o mesmo

    const desafio = await consumirDesafio(q, p.desafioId, 'consentimento', p.pedidoId);
    if (!desafio) throw new ErroNegocio('A confirmação expirou. Toque em confirmar de novo.', 409, 'desafio_expirado');
    const ok = await verificarAssinatura(desafio.desafio as `0x${string}`, await chaveDaCredencial(ctx.db, p.usuario, p.assinatura.credencialId), p.assinatura, p.origem);
    // Recusada: o desafio fica consumido (não serve para uma segunda tentativa) e o evento é gravado
    // fora desta transação, que termina aqui sem erro; se fosse gravado aqui dentro e depois o erro
    // desfizesse a transação, a recusa sumiria do registro.
    if (!ok) return { recusada: true as const, pedido };
    await registrarEvento(q, { pedidoId: pedido.id, sessao: pedido.sessao_demo, tipo: 'consentimento_verificado', detalhe: { tipo: p.assinatura.tipo } });

    if (!p.usuario.kyc_aprovado) {
      await transicionarPedido(q, pedido.id, 'AGUARDANDO_CONSENTIMENTO', 'RECUSADO', { erro: 'kyc' });
      throw new ErroNegocio('Cadastro não aprovado.', 403, 'kyc');
    }
    await registrarEvento(q, { pedidoId: pedido.id, sessao: pedido.sessao_demo, tipo: 'kyc_ficticio_aprovado' });

    const txid = gerarTxid();
    const expiracao = caos.banco.cobrancaCurta ? SEGUNDOS_COBRANCA_CURTA : config.expiracaoCobrancaSegundos;
    const cobranca = montarCobranca(txid, pedido.valor_centavos, expiracao, pedido.codigo);
    await transicionarPedido(
      q,
      pedido.id,
      'AGUARDANDO_CONSENTIMENTO',
      'AGUARDANDO_PAGAMENTO',
      {
        consentimento: JSON.stringify({ ...p.assinatura, desafio: desafio.desafio, verificadoEm: new Date().toISOString() }),
        txid,
        pix_copia_cola: copiaEColaDemo(txid, pedido.valor_centavos),
        cobranca_expira_em: new Date(Date.now() + expiracao * 1000),
        pagamento_id_rede: idDeRede(txid),
      },
      { cobranca },
    );
    return (await q.query<Pedido>('SELECT * FROM pedidos WHERE id = $1', [pedido.id]))[0];
  });
  if ('recusada' in resultado) {
    await registrarEvento(ctx.db, { pedidoId: resultado.pedido.id, sessao: resultado.pedido.sessao_demo, tipo: 'assinatura_recusada' });
    throw new ErroNegocio('Não conseguimos confirmar que foi você. Tente de novo.', 401, 'assinatura_invalida');
  }
  return resultado;
}

/**
 * "Desistir (nada foi cobrado)": encerra a cobrança na hora, em vez de deixá-la viva até vencer.
 * Se um Pix chegar depois, o webhook trata como pagamento após o vencimento e devolve.
 */
export async function desistirDoPix(ctx: Ctx, p: { usuario: Usuario; pedidoId: string }) {
  const pedido = await buscarPedido(ctx.db, p.pedidoId);
  if (!pedido || pedido.usuario_id !== p.usuario.id) throw new ErroNegocio('Pedido não encontrado.', 404, 'nao_encontrado');
  if (pedido.estado === 'AGUARDANDO_PAGAMENTO') {
    await transicionarPedido(ctx.db, pedido.id, 'AGUARDANDO_PAGAMENTO', 'EXPIRADO', { erro: 'desistiu' }, { motivo: 'a pessoa desistiu antes de pagar' });
  }
  return (await buscarPedido(ctx.db, pedido.id))!;
}

/** Pix ainda aberto deste investidor (para o Início oferecer "continuar pagamento"). */
export async function pixPendente(ctx: Ctx, usuario: Usuario) {
  const r = await ctx.db.query<Pedido>(
    `SELECT * FROM pedidos WHERE usuario_id = $1 AND estado = 'AGUARDANDO_PAGAMENTO' ORDER BY criado_em DESC LIMIT 1`,
    [usuario.id],
  );
  const pedido = r[0];
  if (!pedido) return null;
  if (await expirarSeVencido(ctx.db, pedido)) return null;
  return pedido;
}

/** Expira cobranças vencidas (chamado na consulta de status e no webhook). */
export async function expirarSeVencido(q: Consulta, pedido: Pedido) {
  if (pedido.estado === 'AGUARDANDO_PAGAMENTO' && pedido.cobranca_expira_em && new Date(pedido.cobranca_expira_em) < new Date()) {
    await transicionarPedido(q, pedido.id, 'AGUARDANDO_PAGAMENTO', 'EXPIRADO', { erro: 'cobranca_vencida' });
    return true;
  }
  return false;
}

export function precisaProcessarEmissao(pedido: Pedido) {
  if (pedido.estado === 'PAGO') return true;
  if (pedido.estado === 'EMISSAO_PENDENTE') return Date.now() - new Date(pedido.atualizado_em).getTime() > 2500;
  if (pedido.estado === 'EMITINDO' && pedido.emissao_iniciada_em) {
    return Date.now() - new Date(pedido.emissao_iniciada_em).getTime() > 45_000;
  }
  return false;
}

/** O que a tela do investidor recebe. Sem jargão fora de `detalhes`. */
export function visaoPedido(pedido: Pedido, linkTransacao: (tx: string) => string) {
  const cotas = Number(pedido.cotas_micro);
  const fim = pedido.concluido_em ? new Date(pedido.concluido_em).getTime() : null;
  const inicio = pedido.inicio_jornada_cliente ? new Date(pedido.inicio_jornada_cliente).getTime() : new Date(pedido.criado_em).getTime();
  return {
    id: pedido.id,
    codigo: pedido.codigo,
    estado: pedido.estado,
    final: ESTADOS_FINAIS.includes(pedido.estado),
    mensagem: MENSAGEM_ESTADO[pedido.estado],
    valorCentavos: pedido.valor_centavos,
    cotasMicro: cotas,
    texto: pedido.texto_consentimento,
    pix: pedido.txid
      ? {
          txid: pedido.txid,
          copiaECola: pedido.pix_copia_cola,
          expiraEm: pedido.cobranca_expira_em,
        }
      : null,
    pagoEm: pedido.pago_em,
    concluidoEm: pedido.concluido_em,
    inicioJornada: pedido.inicio_jornada_cliente,
    duracaoJornadaMs: fim ? fim - inicio : null,
    devolucao: pedido.devolucao,
    detalhes: {
      rede: pedido.rede === 'base-sepolia' ? 'Base Sepolia (rede de teste)' : 'Rede simulada',
      pagamentoId: pedido.pagamento_id_rede,
      endToEndId: pedido.end_to_end_id,
      transacao: pedido.emissao_tx,
      linkTransacao: pedido.emissao_tx && pedido.estado === 'CONCLUIDO' ? linkTransacao(pedido.emissao_tx) : null,
      tentativas: pedido.tentativas_emissao,
      erro: pedido.erro,
      parametros: pedido.parametros,
    },
  };
}
export type VisaoPedido = ReturnType<typeof visaoPedido>;

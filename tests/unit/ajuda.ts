import { privateKeyToAccount, generatePrivateKey } from 'viem/accounts';
import type { Hex } from 'viem';
import { abrirDb, type Db } from '@/lib/db';
import { RedeSimulada, type Rede } from '@/lib/rede';
import type { Ctx } from '@/lib/servicos/contexto';
import { registrarUsuario, type Usuario } from '@/lib/servicos/usuarios';
import { criarPedido, confirmarConsentimento } from '@/lib/servicos/pedidos';
import { receberWebhookPix } from '@/lib/servicos/webhook';
import { pagarCobranca, type Entrega } from '@/lib/servicos/banco-ficticio';
import { salvarCaos, CAOS_PADRAO, type ConfigCaos } from '@/lib/caos';
import type { AssinaturaCliente } from '@/lib/autenticacao';

export type CtxTeste = Ctx & { pendentes: Promise<unknown>[]; drenar: () => Promise<void> };

export async function novoCtx(opcoes: { dir?: string; rede?: (db: Db) => Rede } = {}): Promise<CtxTeste> {
  const db = await abrirDb({ dir: opcoes.dir });
  const pendentes: Promise<unknown>[] = [];
  const ctx: CtxTeste = {
    db,
    rede: opcoes.rede ? opcoes.rede(db) : new RedeSimulada(db, 0),
    agendar: (fn) => {
      pendentes.push(fn());
    },
    pendentes,
    drenar: async () => {
      while (pendentes.length) await Promise.all(pendentes.splice(0));
    },
  };
  return ctx;
}

/** Investidor com assinante local (mesmo caminho de verificação do servidor, sem navegador). */
export async function novoInvestidor(ctx: Ctx) {
  const conta = privateKeyToAccount(generatePrivateKey());
  const usuario = await registrarUsuario(ctx.db, { credencialId: 'local-' + conta.address, chavePublica: conta.address, tipo: 'local' });
  const assinar = async (desafio: string): Promise<AssinaturaCliente> => ({
    tipo: 'local',
    assinatura: await conta.sign({ hash: desafio as Hex }),
  });
  return { usuario, conta, assinar };
}

export async function definirCaos(ctx: Ctx, sessao: string, mudar: (c: ConfigCaos) => void) {
  const c: ConfigCaos = structuredClone(CAOS_PADRAO);
  mudar(c);
  await salvarCaos(ctx.db, sessao, c);
}

/** Leva um pedido até a cobrança ativa. */
export async function pedidoComCobranca(ctx: Ctx, inv: { usuario: Usuario; assinar: (d: string) => Promise<AssinaturaCliente> }, valorCentavos = 100_000, sessao: string | null = null) {
  const criado = await criarPedido(ctx, { usuario: inv.usuario, valorCentavos, sessao, inicioJornada: new Date().toISOString() });
  const pedido = await confirmarConsentimento(ctx, {
    usuario: inv.usuario,
    pedidoId: criado.id,
    desafioId: criado.desafio.id,
    assinatura: await inv.assinar(criado.desafio.desafio),
  });
  return { criado, pedido };
}

/** Entrega in-process (sem HTTP), mesma função que a rota chama. */
export const entregaDireta =
  (ctx: Ctx): Entrega =>
  async (corpo, assinatura) => {
    const r = await receberWebhookPix(ctx, corpo, assinatura);
    return { status: r.status, corpo: r.corpo };
  };

export async function estado(ctx: Ctx, pedidoId: string) {
  return (await ctx.db.query<{ estado: string }>('SELECT estado FROM pedidos WHERE id = $1', [pedidoId]))[0].estado;
}

export async function emissoesNaRede(ctx: Ctx, pagamentoId: string) {
  return Number((await ctx.db.query<{ n: string }>('SELECT COUNT(*)::text n FROM rede_simulada_emissoes WHERE pagamento_id = $1', [pagamentoId]))[0].n);
}

export { pagarCobranca };

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { keccak256, toHex, encodeFunctionData, getAddress } from "viem";

const CARENCIA = 120n; // 2 minutos (demo)
const VALOR_COTA = 1000n; // US$ 10,00
const id = (s: string) => keccak256(toHex(s));
const UMA_COTA = 1_000_000n;

async function montar() {
  const { viem, networkHelpers } = await network.create();
  const [admin, emissor, compliance, regulador, investidor, intruso] = await viem.getWalletClients();
  const cota = await viem.deployContract("CotaGlina", [admin.account.address, CARENCIA, VALOR_COTA]);
  await cota.write.grantRole([await cota.read.EMISSOR_ROLE(), emissor.account.address]);
  await cota.write.grantRole([await cota.read.COMPLIANCE_ROLE(), compliance.account.address]);
  await cota.write.grantRole([await cota.read.REGULADOR_ROLE(), regulador.account.address]);
  await cota.write.grantRole([await cota.read.COMPLIANCE_ROLE(), emissor.account.address]);
  const como = (w: typeof admin) => viem.getContractAt("CotaGlina", cota.address, { client: { wallet: w } });
  return { viem, networkHelpers, cota, admin, emissor, compliance, regulador, investidor, intruso, como };
}

describe("CotaGlina", () => {
  it("emite cotas para um pagamento confirmado", async () => {
    const { cota, como, compliance, emissor, investidor } = await montar();
    await (await como(compliance)).write.aprovarConta([investidor.account.address]);
    await (await como(emissor)).write.emitir([id("DEMO-PAG-001"), investidor.account.address, 10n * UMA_COTA]);
    assert.equal(await cota.read.balanceOf([investidor.account.address]), 10n * UMA_COTA);
    assert.equal(await cota.read.pagamentoProcessado([id("DEMO-PAG-001")]), true);
  });

  it("webhook repetido: o mesmo pagamento nunca emite duas vezes", async () => {
    const { viem, cota, como, compliance, emissor, investidor } = await montar();
    await (await como(compliance)).write.aprovarConta([investidor.account.address]);
    const e = await como(emissor);
    await e.write.emitir([id("DEMO-PAG-001"), investidor.account.address, 10n * UMA_COTA]);
    await viem.assertions.revertWithCustomErrorWithArgs(
      e.write.emitir([id("DEMO-PAG-001"), investidor.account.address, 10n * UMA_COTA]),
      cota,
      "PagamentoJaProcessado",
      [id("DEMO-PAG-001")],
    );
    assert.equal(await cota.read.balanceOf([investidor.account.address]), 10n * UMA_COTA);
  });

  it("aprova a conta e emite numa única transação (multicall)", async () => {
    const { cota, como, emissor, investidor } = await montar();
    const abi = cota.abi;
    const chamadas = [
      encodeFunctionData({ abi, functionName: "aprovarConta", args: [investidor.account.address] }),
      encodeFunctionData({
        abi,
        functionName: "emitir",
        args: [id("DEMO-PAG-002"), investidor.account.address, 5n * UMA_COTA],
      }),
    ];
    await (await como(emissor)).write.multicall([chamadas]);
    assert.equal(await cota.read.aprovado([investidor.account.address]), true);
    assert.equal(await cota.read.balanceOf([investidor.account.address]), 5n * UMA_COTA);
  });

  it("recusa emissão para conta não aprovada e para quem não é emissor", async () => {
    const { viem, cota, como, emissor, intruso, investidor } = await montar();
    await viem.assertions.revertWithCustomError(
      (await como(emissor)).write.emitir([id("X"), investidor.account.address, UMA_COTA]),
      cota,
      "ContaNaoAprovada",
    );
    await viem.assertions.revertWithCustomError(
      (await como(intruso)).write.emitir([id("Y"), intruso.account.address, UMA_COTA]),
      cota,
      "AccessControlUnauthorizedAccount",
    );
  });

  it("resgate: só depois da carência, só pelo próprio cotista, uma vez por pedido", async () => {
    const { viem, networkHelpers, cota, como, compliance, emissor, investidor, intruso } = await montar();
    await (await como(compliance)).write.aprovarConta([investidor.account.address]);
    await (await como(emissor)).write.emitir([id("PAG"), investidor.account.address, 10n * UMA_COTA]);
    const inv = await como(investidor);

    await viem.assertions.revertWithCustomError(inv.write.solicitarResgate([id("R1"), UMA_COTA]), cota, "EmCarencia");

    await networkHelpers.time.increase(Number(CARENCIA) + 1);
    await viem.assertions.emit(inv.write.solicitarResgate([id("R1"), 4n * UMA_COTA]), cota, "ResgateSolicitado");
    assert.equal(await cota.read.balanceOf([investidor.account.address]), 6n * UMA_COTA);

    await viem.assertions.revertWithCustomError(
      inv.write.solicitarResgate([id("R1"), UMA_COTA]),
      cota,
      "ResgateJaRegistrado",
    );

    // Ninguém além do cotista resgata as cotas dele.
    await viem.assertions.revertWithCustomError(
      (await como(intruso)).write.solicitarResgate([id("R2"), UMA_COTA]),
      cota,
      "ContaNaoAprovada",
    );
    const eventos = await cota.getEvents.ResgateSolicitado();
    assert.equal(eventos.length, 1);
    assert.equal(getAddress(eventos[0].args.cotista!), getAddress(investidor.account.address));
    assert.equal(eventos[0].args.valorCotaCentavos, VALOR_COTA);
  });

  it("cotas só circulam entre contas aprovadas", async () => {
    const { viem, cota, como, compliance, emissor, investidor, intruso } = await montar();
    await (await como(compliance)).write.aprovarConta([investidor.account.address]);
    await (await como(emissor)).write.emitir([id("PAG"), investidor.account.address, UMA_COTA]);
    await viem.assertions.revertWithCustomError(
      (await como(investidor)).write.transfer([intruso.account.address, UMA_COTA]),
      cota,
      "ContaNaoAprovada",
    );
  });

  it("intervenção regulatória exige motivo público e bloqueia emissão", async () => {
    const { viem, cota, como, regulador, compliance, emissor, investidor, intruso } = await montar();
    const reg = await como(regulador);
    await viem.assertions.revertWithCustomError(reg.write.pausarPorOrdemRegulatoria([""]), cota, "MotivoObrigatorio");
    await viem.assertions.revertWithCustomError(
      (await como(intruso)).write.pausarPorOrdemRegulatoria(["quero"]),
      cota,
      "AccessControlUnauthorizedAccount",
    );
    await viem.assertions.emitWithArgs(
      reg.write.pausarPorOrdemRegulatoria(["Oficio DEMO 123/2026"]),
      cota,
      "IntervencaoRegulatoria",
      [getAddress(regulador.account.address), true, "Oficio DEMO 123/2026"],
    );
    await (await como(compliance)).write.aprovarConta([investidor.account.address]);
    await viem.assertions.revertWithCustomError(
      (await como(emissor)).write.emitir([id("P"), investidor.account.address, UMA_COTA]),
      cota,
      "EnforcedPause",
    );
  });

  it("emissões concorrentes do mesmo pagamento no mesmo bloco: apenas uma passa", async () => {
    const { viem, networkHelpers, cota, como, compliance, emissor, investidor } = await montar();
    await (await como(compliance)).write.aprovarConta([investidor.account.address]);
    const e = await como(emissor);
    const testClient = await viem.getTestClient();
    await testClient.setAutomine(false);
    const h1 = await e.write.emitir([id("CONC"), investidor.account.address, UMA_COTA], { gas: 300_000n });
    const h2 = await e.write.emitir([id("CONC"), investidor.account.address, UMA_COTA], { gas: 300_000n });
    await networkHelpers.mine();
    await testClient.setAutomine(true);
    const pub = await viem.getPublicClient();
    const r1 = await pub.getTransactionReceipt({ hash: h1 });
    const r2 = await pub.getTransactionReceipt({ hash: h2 });
    assert.deepEqual([r1.status, r2.status].sort(), ["reverted", "success"]);
    assert.equal(await cota.read.balanceOf([investidor.account.address]), UMA_COTA);
  });
});

// ───────────────────────── Glina Settlement (versão 2) ─────────────────────────

const TIPOS_LIQUIDACAO = {
  Liquidacao: [
    { name: "pedidoId", type: "bytes32" },
    { name: "investidor", type: "address" },
    { name: "quantidade", type: "uint256" },
    { name: "valorCotaCentavos", type: "uint256" },
    { name: "pagamentoRef", type: "bytes32" },
    { name: "expiracao", type: "uint64" },
  ],
} as const;

async function montarLiquidacao() {
  const base = await montar();
  const [, , , , , , atestador] = await base.viem.getWalletClients();
  await base.cota.write.grantRole([await base.cota.read.PAGAMENTO_ATESTADOR_ROLE(), atestador.account.address]);
  const pub = await base.viem.getPublicClient();
  const dominio = { name: "CotaGlina", version: "2", chainId: await pub.getChainId(), verifyingContract: base.cota.address } as const;
  const agora = BigInt((await pub.getBlock()).timestamp);
  const termos = (o: Partial<Liquidacao> = {}): Liquidacao => ({
    pedidoId: id("PEDIDO-1"),
    investidor: base.investidor.account.address,
    quantidade: 3n * UMA_COTA,
    valorCotaCentavos: VALOR_COTA,
    pagamentoRef: id("E2E-PIX-1"),
    expiracao: agora + 600n,
    ...o,
  });
  const assinar = (w: typeof base.admin, l: Liquidacao) =>
    w.signTypedData({ account: w.account, domain: dominio, types: TIPOS_LIQUIDACAO, primaryType: "Liquidacao", message: l });
  const assinaturas = async (l: Liquidacao) => [await assinar(base.compliance, l), await assinar(atestador, l)] as const;
  return { ...base, atestador, termos, assinar, assinaturas };
}
type Liquidacao = {
  pedidoId: `0x${string}`;
  investidor: `0x${string}`;
  quantidade: bigint;
  valorCotaCentavos: bigint;
  pagamentoRef: `0x${string}`;
  expiracao: bigint;
};

describe("CotaGlina · liquidação atômica (Glina Settlement)", () => {
  it("aprova a conta e emite na MESMA transação, com atestação de compliance e de pagamento", async () => {
    const { viem, cota, como, emissor, investidor, termos, assinaturas } = await montarLiquidacao();
    const l = termos();
    const [c, p] = await assinaturas(l);
    assert.equal(await cota.read.aprovado([investidor.account.address]), false);
    const tx = (await como(emissor)).write.liquidarPedido([l, c, p]);
    await viem.assertions.emit(tx, cota, "PedidoLiquidado");
    assert.equal(await cota.read.aprovado([investidor.account.address]), true);
    assert.equal(await cota.read.balanceOf([investidor.account.address]), 3n * UMA_COTA);
    assert.equal(await cota.read.pedidoLiquidado([l.pedidoId]), true);
    // A reconciliação do servidor continua funcionando: o pagamento fica marcado como processado.
    assert.equal(await cota.read.pagamentoProcessado([l.pagamentoRef]), true);
    assert.equal(await cota.read.versao(), 2);
  });

  it("um mesmo pedido ou um mesmo pagamento nunca produzem duas emissões", async () => {
    const { viem, cota, como, emissor, investidor, termos, assinaturas } = await montarLiquidacao();
    const e = await como(emissor);
    const l = termos();
    await e.write.liquidarPedido([l, ...(await assinaturas(l))]);
    await viem.assertions.revertWithCustomError(e.write.liquidarPedido([l, ...(await assinaturas(l))]), cota, "PedidoJaLiquidado");
    const outroPedidoMesmoPix = termos({ pedidoId: id("PEDIDO-2") });
    await viem.assertions.revertWithCustomError(
      e.write.liquidarPedido([outroPedidoMesmoPix, ...(await assinaturas(outroPedidoMesmoPix))]),
      cota,
      "PagamentoJaProcessado",
    );
    assert.equal(await cota.read.balanceOf([investidor.account.address]), 3n * UMA_COTA);
  });

  it("o servidor (emissor) sozinho não inventa pagamento nem aprovação", async () => {
    const { viem, cota, como, emissor, investidor, termos, assinar, atestador, compliance } = await montarLiquidacao();
    const e = await como(emissor);
    const l = termos();
    // Emissor assinando no lugar do atestador de pagamento: recusado.
    await viem.assertions.revertWithCustomError(
      e.write.liquidarPedido([l, await assinar(compliance, l), await assinar(emissor, l)]),
      cota,
      "AtestacaoInvalida",
    );
    // Sem compliance: recusado.
    await viem.assertions.revertWithCustomError(
      e.write.liquidarPedido([l, await assinar(atestador, l), await assinar(atestador, l)]),
      cota,
      "AtestacaoInvalida",
    );
    // Uma única chave com os dois papéis não pode assinar pelos dois.
    await cota.write.grantRole([await cota.read.PAGAMENTO_ATESTADOR_ROLE(), compliance.account.address]);
    await viem.assertions.revertWithCustomError(
      e.write.liquidarPedido([l, await assinar(compliance, l), await assinar(compliance, l)]),
      cota,
      "AtestadoresIguais",
    );
    // Nada aconteceu: nem aprovação, nem cotas (tudo ou nada).
    assert.equal(await cota.read.aprovado([investidor.account.address]), false);
    assert.equal(await cota.read.balanceOf([investidor.account.address]), 0n);
  });

  it("termos alterados depois da assinatura, autorização vencida ou preço diferente: nada é emitido", async () => {
    const { viem, networkHelpers, cota, como, emissor, investidor, termos, assinaturas } = await montarLiquidacao();
    const e = await como(emissor);
    const l = termos();
    const [c, p] = await assinaturas(l);
    // Mais cotas do que o assinado: as assinaturas deixam de bater.
    await viem.assertions.revertWithCustomError(
      e.write.liquidarPedido([{ ...l, quantidade: l.quantidade * 2n }, c, p]),
      cota,
      "AtestacaoInvalida",
    );
    const precoErrado = termos({ valorCotaCentavos: VALOR_COTA + 1n });
    await viem.assertions.revertWithCustomError(
      e.write.liquidarPedido([precoErrado, ...(await assinaturas(precoErrado))]),
      cota,
      "PrecoDivergente",
    );
    await networkHelpers.time.increase(601);
    await viem.assertions.revertWithCustomError(e.write.liquidarPedido([l, c, p]), cota, "AutorizacaoExpirada");
    assert.equal(await cota.read.balanceOf([investidor.account.address]), 0n);
  });

  it("só o emissor envia a liquidação (o atestador não emite sozinho)", async () => {
    const { viem, cota, como, atestador, termos, assinaturas } = await montarLiquidacao();
    const l = termos();
    await viem.assertions.revertWithCustomError(
      (await como(atestador)).write.liquidarPedido([l, ...(await assinaturas(l))]),
      cota,
      "AccessControlUnauthorizedAccount",
    );
  });
});

describe("CotaGlina · RecoveryLock", () => {
  it("conta em recuperação: as cotas não saem (nem transferência, nem resgate); só RECUPERACAO_ROLE liga", async () => {
    const { viem, networkHelpers, cota, como, compliance, emissor, investidor, intruso, admin } = await montar();
    await (await como(compliance)).write.aprovarConta([investidor.account.address]);
    await (await como(compliance)).write.aprovarConta([intruso.account.address]);
    await (await como(emissor)).write.emitir([id("PAG"), investidor.account.address, 5n * UMA_COTA]);
    await networkHelpers.time.increase(Number(CARENCIA) + 1);

    await viem.assertions.revertWithCustomError(
      (await como(intruso)).write.definirBloqueioPorRecuperacao([investidor.account.address, true]),
      cota,
      "AccessControlUnauthorizedAccount",
    );
    await cota.write.grantRole([await cota.read.RECUPERACAO_ROLE(), admin.account.address]);
    await cota.write.definirBloqueioPorRecuperacao([investidor.account.address, true]);

    const inv = await como(investidor);
    await viem.assertions.revertWithCustomError(inv.write.transfer([intruso.account.address, UMA_COTA]), cota, "ContaEmRecuperacao");
    await viem.assertions.revertWithCustomError(inv.write.solicitarResgate([id("R"), UMA_COTA]), cota, "ContaEmRecuperacao");
    // Receber continua possível (uma compra em andamento não se perde).
    await (await como(emissor)).write.emitir([id("PAG-2"), investidor.account.address, UMA_COTA]);

    await cota.write.definirBloqueioPorRecuperacao([investidor.account.address, false]);
    await networkHelpers.time.increase(Number(CARENCIA) + 1); // a compra nova reiniciou a carência
    await inv.write.solicitarResgate([id("R"), UMA_COTA]);
    assert.equal(await cota.read.balanceOf([investidor.account.address]), 5n * UMA_COTA);
  });
});

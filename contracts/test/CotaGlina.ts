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

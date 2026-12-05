// Glina Recovery: cada teste corresponde a uma linha da tabela "Testes que exigiria antes de
// considerar as soluÃ§Ãµes entregues" (docs/glina-recovery-settlement.md).
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { encodeAbiParameters, encodeFunctionData, keccak256, toHex, getAddress, type Hex, type Address } from "viem";

const ESPERA = 72n * 3600n; // 72 horas
const UMA_COTA = 1_000_000n;
const id = (s: string) => keccak256(toHex(s));
const donoEndereco = (a: Address) => encodeAbiParameters([{ type: "address" }], [a]);
const donoPasskey = (x: Hex, y: Hex) => encodeAbiParameters([{ type: "bytes32" }, { type: "bytes32" }], [x, y]);
const NOVA_PASSKEY = donoPasskey(id("x-nova"), id("y-nova"));

const TIPOS = {
  Recuperacao: [
    { name: "conta", type: "address" },
    { name: "novoDono", type: "bytes" },
    { name: "indiceAntigo", type: "uint256" },
    { name: "donoAntigo", type: "bytes" },
    { name: "nonce", type: "uint256" },
  ],
} as const;

async function montar() {
  const { viem, networkHelpers } = await network.create();
  const [admin, emissor, celular, reserva, guardiaoA, guardiaoB, glina, intruso] = await viem.getWalletClients();
  const cota = await viem.deployContract("CotaGlina", [admin.account.address, 0n, 1000n]);
  const controller = await viem.deployContract("GlinaRecoveryController", [cota.address, ESPERA]);
  await cota.write.grantRole([await cota.read.EMISSOR_ROLE(), emissor.account.address]);
  await cota.write.grantRole([await cota.read.COMPLIANCE_ROLE(), emissor.account.address]);
  await cota.write.grantRole([await cota.read.RECUPERACAO_ROLE(), controller.address]);

  // Conta do investidor: o "celular" (chave principal) Ã© o dono no Ã­ndice 0.
  const conta = await viem.deployContract("ContaCoinbaseDeTeste", [[donoEndereco(celular.account.address)]]);
  const contaComo = (w: typeof admin) => viem.getContractAt("ContaCoinbaseDeTeste", conta.address, { client: { wallet: w } });
  const ctrlComo = (w: typeof admin) => viem.getContractAt("GlinaRecoveryController", controller.address, { client: { wallet: w } });

  // Uma chamada feita PELA conta (como a operaÃ§Ã£o assinada pela passkey).
  const pelaConta = async (dono: typeof admin, alvo: Address, data: Hex) => (await contaComo(dono)).write.execute([alvo, 0n, data]);

  // O investidor compra cotas.
  const emis = await viem.getContractAt("CotaGlina", cota.address, { client: { wallet: emissor } });
  await emis.write.aprovarConta([conta.address]);
  await emis.write.emitir([id("PIX-1"), conta.address, 10n * UMA_COTA]);

  // Ativa a recuperaÃ§Ã£o: instala o controller como dono e escolhe 3 guardiÃµes, quÃ³rum 2.
  const ativarRecuperacao = async () => {
    await pelaConta(celular, conta.address, encodeFunctionData({ abi: conta.abi, functionName: "addOwnerAddress", args: [controller.address] }));
    await pelaConta(
      celular,
      controller.address,
      encodeFunctionData({
        abi: controller.abi,
        functionName: "configurar",
        args: [[guardiaoA.account.address, guardiaoB.account.address, glina.account.address], 2],
      }),
    );
  };

  const pub = await viem.getPublicClient();
  const dominio = { name: "GlinaRecoveryController", version: "1", chainId: await pub.getChainId(), verifyingContract: controller.address } as const;
  const assinarRecuperacao = async (g: typeof admin, novoDono: Hex, indiceAntigo: bigint, donoAntigo: Hex, nonce?: bigint) =>
    g.signTypedData({
      account: g.account,
      domain: dominio,
      types: TIPOS,
      primaryType: "Recuperacao",
      message: { conta: conta.address, novoDono, indiceAntigo, donoAntigo, nonce: nonce ?? (await controller.read.nonce([conta.address])) },
    });
  const DONO_ANTIGO = donoEndereco(celular.account.address);
  const aprovar = async (g: typeof admin, novoDono = NOVA_PASSKEY, indice = 0n, donoAntigo: Hex = DONO_ANTIGO, assinatura?: Hex) =>
    (await ctrlComo(intruso)).write.aprovarRecuperacao([
      conta.address,
      novoDono,
      indice,
      donoAntigo,
      g.account.address,
      assinatura ?? (await assinarRecuperacao(g, novoDono, indice, donoAntigo)),
    ]); // retransmitido por qualquer um (aqui, atÃ© pelo "intruso"): a autoridade estÃ¡ na assinatura

  return {
    viem,
    networkHelpers,
    cota,
    controller,
    conta,
    contaComo,
    ctrlComo,
    pelaConta,
    ativarRecuperacao,
    assinarRecuperacao,
    aprovar,
    DONO_ANTIGO,
    celular,
    reserva,
    guardiaoA,
    guardiaoB,
    glina,
    intruso,
  };
}

async function montarAbi() {
  const { viem } = await network.create();
  const cota = await viem.deployContract("CotaGlina", ["0x0000000000000000000000000000000000000001", 0n, 1n]);
  return viem.deployContract("GlinaRecoveryController", [cota.address, 1n]);
}

describe("Glina Recovery", () => {
  it("perder o celular principal: a chave reserva (2Âº dono) continua funcionando", async () => {
    const { viem, cota, conta, pelaConta, celular, reserva, intruso } = await montar();
    await pelaConta(celular, conta.address, encodeFunctionData({ abi: conta.abi, functionName: "addOwnerAddress", args: [reserva.account.address] }));
    // Sem o celular, a reserva remove a chave perdida e segue operando a mesma conta.
    await pelaConta(
      reserva,
      conta.address,
      encodeFunctionData({ abi: conta.abi, functionName: "removeOwnerAtIndex", args: [0n, donoEndereco(celular.account.address)] }),
    );
    assert.equal(await conta.read.isOwnerAddress([celular.account.address]), false);
    await viem.assertions.revertWithCustomError(
      pelaConta(celular, cota.address, encodeFunctionData({ abi: cota.abi, functionName: "transfer", args: [intruso.account.address, 1n] })),
      conta,
      "Unauthorized",
    );
    assert.equal(await cota.read.balanceOf([conta.address]), 10n * UMA_COTA);
  });

  it("perder TODAS as chaves: 2 de 3 guardiÃµes + 72 h devolvem a MESMA conta, com as mesmas cotas", async () => {
    const { viem, networkHelpers, cota, controller, conta, ativarRecuperacao, aprovar, guardiaoA, glina, celular, intruso } = await montar();
    await ativarRecuperacao();
    await aprovar(guardiaoA);
    await viem.assertions.emit(aprovar(glina), controller, "RecuperacaoEmEspera");
    await networkHelpers.time.increase(Number(ESPERA));
    await viem.assertions.emit((await viem.getContractAt("GlinaRecoveryController", controller.address, { client: { wallet: intruso } })).write.executar([conta.address]), controller, "RecuperacaoConcluida");

    assert.equal(await conta.read.isOwnerPublicKey([id("x-nova"), id("y-nova")]), true);
    assert.equal(await conta.read.isOwnerAddress([celular.account.address]), false);
    assert.equal(await conta.read.isOwnerAddress([controller.address]), true, "o controller continua instalado para o futuro");
    assert.equal(await cota.read.balanceOf([conta.address]), 10n * UMA_COTA);
    assert.equal(await cota.read.emRecuperacao([conta.address]), false);
  });

  it("apenas um guardiÃ£o aprovou: nada acontece", async () => {
    const { viem, networkHelpers, cota, controller, conta, ativarRecuperacao, aprovar, guardiaoA } = await montar();
    await ativarRecuperacao();
    await aprovar(guardiaoA);
    await networkHelpers.time.increase(Number(ESPERA) * 2);
    await viem.assertions.revertWithCustomError(controller.write.executar([conta.address]), controller, "SemPedido");
    assert.equal(await cota.read.emRecuperacao([conta.address]), false);
  });

  it("guardiÃµes nÃ£o movimentam cotas (nÃ£o sÃ£o donos, e o controller nÃ£o tem funÃ§Ã£o para isso)", async () => {
    const { viem, cota, conta, pelaConta, ativarRecuperacao, guardiaoA, glina, intruso } = await montar();
    await ativarRecuperacao();
    for (const g of [guardiaoA, glina]) {
      await viem.assertions.revertWithCustomError(
        pelaConta(g, cota.address, encodeFunctionData({ abi: cota.abi, functionName: "transfer", args: [intruso.account.address, 1n] })),
        conta,
        "Unauthorized",
      );
    }
    const funcoes = (await montarAbi()).abi
      .filter((f) => f.type === "function" && f.stateMutability !== "view" && f.stateMutability !== "pure")
      .map((f) => (f as { name: string }).name)
      .sort();
    assert.deepEqual(funcoes, ["aprovarRecuperacao", "cancelar", "cancelarPorGuardiao", "configurar", "executar"]);
  });

  it("tentar executar antes das 72 h: recusado; durante a espera as cotas ficam bloqueadas", async () => {
    const { viem, networkHelpers, cota, controller, conta, pelaConta, ativarRecuperacao, aprovar, guardiaoA, glina, celular } = await montar();
    await ativarRecuperacao();
    await aprovar(guardiaoA);
    await aprovar(glina);
    assert.equal(await cota.read.emRecuperacao([conta.address]), true);
    await viem.assertions.revertWithCustomError(controller.write.executar([conta.address]), controller, "AindaEmEspera");
    // RecoveryLock: nem o resgate sai durante a espera.
    await viem.assertions.revertWithCustomError(
      pelaConta(celular, cota.address, encodeFunctionData({ abi: cota.abi, functionName: "solicitarResgate", args: [id("R"), UMA_COTA] })),
      cota,
      "ContaEmRecuperacao",
    );
    await networkHelpers.time.increase(Number(ESPERA) - 10);
    await viem.assertions.revertWithCustomError(controller.write.executar([conta.address]), controller, "AindaEmEspera");
  });

  it("o investidor (com algum acesso) cancela durante a espera; as cotas sÃ£o desbloqueadas", async () => {
    const { viem, cota, controller, conta, pelaConta, ativarRecuperacao, aprovar, guardiaoA, glina, celular } = await montar();
    await ativarRecuperacao();
    await aprovar(guardiaoA);
    await aprovar(glina);
    await viem.assertions.emit(
      pelaConta(celular, controller.address, encodeFunctionData({ abi: controller.abi, functionName: "cancelar" })),
      controller,
      "RecuperacaoCancelada",
    );
    assert.equal(await cota.read.emRecuperacao([conta.address]), false);
    assert.equal(await conta.read.isOwnerAddress([celular.account.address]), true);
  });

  it("o quÃ³rum de guardiÃµes tambÃ©m cancela um pedido fraudulento", async () => {
    const { viem, cota, controller, conta, ativarRecuperacao, aprovar, guardiaoA, guardiaoB, glina } = await montar();
    await ativarRecuperacao();
    await aprovar(guardiaoA);
    await aprovar(glina);
    const pub = await viem.getPublicClient();
    const dominio = { name: "GlinaRecoveryController", version: "1", chainId: await pub.getChainId(), verifyingContract: controller.address } as const;
    const nonce = await controller.read.nonce([conta.address]);
    for (const g of [guardiaoB, glina]) {
      const assinatura = await g.signTypedData({
        account: g.account,
        domain: dominio,
        types: { Cancelamento: [{ name: "conta", type: "address" }, { name: "nonce", type: "uint256" }] },
        primaryType: "Cancelamento",
        message: { conta: conta.address, nonce },
      });
      await controller.write.cancelarPorGuardiao([conta.address, g.account.address, assinatura]);
    }
    assert.equal((await controller.read.pedido([conta.address])).digest, `0x${"0".repeat(64)}`);
    assert.equal(await cota.read.emRecuperacao([conta.address]), false);
  });

  it("reutilizar uma assinatura antiga: recusado (nonce muda a cada pedido)", async () => {
    const { viem, controller, conta, pelaConta, ativarRecuperacao, aprovar, assinarRecuperacao, guardiaoA, celular, DONO_ANTIGO } = await montar();
    await ativarRecuperacao();
    const antiga = await assinarRecuperacao(guardiaoA, NOVA_PASSKEY, 0n, DONO_ANTIGO);
    await aprovar(guardiaoA, NOVA_PASSKEY, 0n, DONO_ANTIGO, antiga);
    await pelaConta(celular, controller.address, encodeFunctionData({ abi: controller.abi, functionName: "cancelar" }));
    await viem.assertions.revertWithCustomError(aprovar(guardiaoA, NOVA_PASSKEY, 0n, DONO_ANTIGO, antiga), controller, "AssinaturaInvalida");
  });

  it("um guardiÃ£o nÃ£o altera os dados da operaÃ§Ã£o depois de assinada", async () => {
    const { viem, controller, conta, ativarRecuperacao, aprovar, assinarRecuperacao, guardiaoA, glina, intruso, DONO_ANTIGO } = await montar();
    await ativarRecuperacao();
    const doIntruso = donoEndereco(intruso.account.address);
    // Assinou a passkey nova, mas alguÃ©m tenta usar a assinatura para colocar outra chave: invÃ¡lida.
    const assinada = await assinarRecuperacao(guardiaoA, NOVA_PASSKEY, 0n, DONO_ANTIGO);
    await viem.assertions.revertWithCustomError(aprovar(guardiaoA, doIntruso, 0n, DONO_ANTIGO, assinada), controller, "AssinaturaInvalida");
    // Uma troca diferente vira OUTRO pedido, com as aprovaÃ§Ãµes dele: nÃ£o aproveita a do primeiro.
    await aprovar(guardiaoA);
    await aprovar(glina, doIntruso);
    assert.equal((await controller.read.pedido([conta.address])).digest, `0x${"0".repeat(64)}`, "nenhum dos dois chegou ao quÃ³rum");
    await viem.assertions.revertWithCustomError(aprovar(guardiaoA), controller, "JaAprovou");
  });

  it("guardiÃ£o sozinho abre pedido falso: os outros dois aprovam o legÃ­timo e ele executa", async () => {
    const { viem, networkHelpers, cota, controller, conta, ativarRecuperacao, aprovar, guardiaoA, guardiaoB, glina, intruso, celular } = await montar();
    await ativarRecuperacao();
    // Um guardiÃ£o mal-intencionado aprova um pedido que coloca a chave do intruso. Sozinho, nÃ£o chega a 2.
    const doIntruso = donoEndereco(intruso.account.address);
    await aprovar(glina, doIntruso);
    assert.equal((await controller.read.pedido([conta.address])).digest, `0x${"0".repeat(64)}`);
    // Os outros dois aprovam o pedido legÃ­timo: ele chega ao quÃ³rum e vira o ativo, mesmo com o falso aberto.
    await aprovar(guardiaoA);
    await viem.assertions.emit(aprovar(guardiaoB), controller, "RecuperacaoEmEspera");
    assert.equal(await cota.read.emRecuperacao([conta.address]), true);
    // Na espera, o pedido falso nÃ£o avanÃ§a mais (nem com outro guardiÃ£o).
    await viem.assertions.revertWithCustomError(aprovar(guardiaoA, doIntruso), controller, "RecuperacaoEmAndamento");
    await networkHelpers.time.increase(Number(ESPERA));
    await controller.write.executar([conta.address]);
    assert.equal(await conta.read.isOwnerPublicKey([id("x-nova"), id("y-nova")]), true);
    assert.equal(await conta.read.isOwnerAddress([intruso.account.address]), false);
    assert.equal(await conta.read.isOwnerAddress([celular.account.address]), false);
  });

  it("chegar ao quÃ³rum invalida os outros pedidos (o nonce sobe), e as aprovaÃ§Ãµes ficam contadas por pedido", async () => {
    const { controller, conta, ativarRecuperacao, aprovar, assinarRecuperacao, guardiaoA, glina, intruso, DONO_ANTIGO } = await montar();
    await ativarRecuperacao();
    const nonceAntes = await controller.read.nonce([conta.address]);
    const doIntruso = donoEndereco(intruso.account.address);
    const falsa = await assinarRecuperacao(glina, doIntruso, 0n, DONO_ANTIGO);
    await aprovar(glina, doIntruso, 0n, DONO_ANTIGO, falsa);
    const digestFalso = await controller.read.hashRecuperacao([conta.address, doIntruso, 0n, DONO_ANTIGO]);
    assert.equal(await controller.read.aprovacoesDoPedido([conta.address, digestFalso]), 4, "sÃ³ o bit da Glina (3Âº guardiÃ£o)");
    await aprovar(guardiaoA);
    await aprovar(glina);
    assert.equal(await controller.read.nonce([conta.address]), nonceAntes + 1n);
  });

  it("o dono cancela antes do quÃ³rum: as aprovaÃ§Ãµes pendentes deixam de valer", async () => {
    const { viem, cota, controller, conta, pelaConta, ativarRecuperacao, aprovar, guardiaoA, glina, celular } = await montar();
    await ativarRecuperacao();
    await aprovar(guardiaoA);
    await viem.assertions.emit(
      pelaConta(celular, controller.address, encodeFunctionData({ abi: controller.abi, functionName: "cancelar" })),
      controller,
      "RecuperacaoCancelada",
    );
    // A aprovaÃ§Ã£o do guardiÃ£o A foi para o nonce antigo: a da Glina, agora, Ã© de outro pedido e nÃ£o soma.
    await aprovar(glina);
    assert.equal((await controller.read.pedido([conta.address])).digest, `0x${"0".repeat(64)}`);
    assert.equal(await cota.read.emRecuperacao([conta.address]), false);
  });

  it("adicionar a chave nova e remover a antiga Ã© uma operaÃ§Ã£o atÃ´mica (Ã­ndice errado: nada muda)", async () => {
    const { viem, networkHelpers, controller, conta, ativarRecuperacao, aprovar, guardiaoA, glina, celular } = await montar();
    await ativarRecuperacao();
    // Pedido apontando um dono que nÃ£o estÃ¡ no Ã­ndice 0 (dados errados).
    const errado = donoEndereco(glina.account.address);
    await aprovar(guardiaoA, NOVA_PASSKEY, 0n, errado);
    await aprovar(glina, NOVA_PASSKEY, 0n, errado);
    await networkHelpers.time.increase(Number(ESPERA));
    await viem.assertions.revertWithCustomError(controller.write.executar([conta.address]), conta, "WrongOwnerAtIndex");
    // Nem a chave nova entrou, nem a antiga saiu.
    assert.equal(await conta.read.isOwnerPublicKey([id("x-nova"), id("y-nova")]), false);
    assert.equal(await conta.read.isOwnerAddress([celular.account.address]), true);
  });

  it("sÃ³ a prÃ³pria conta configura os guardiÃµes, e sÃ³ com o controller instalado e quÃ³rum â‰¥ 2", async () => {
    const { viem, controller, conta, pelaConta, ctrlComo, celular, guardiaoA, glina, intruso } = await montar();
    const configurar = (q: number) =>
      pelaConta(celular, controller.address, encodeFunctionData({ abi: controller.abi, functionName: "configurar", args: [[guardiaoA.account.address, glina.account.address], q] }));
    await viem.assertions.revertWithCustomError(configurar(2), controller, "ControladorNaoInstalado");
    await pelaConta(celular, conta.address, encodeFunctionData({ abi: conta.abi, functionName: "addOwnerAddress", args: [controller.address] }));
    await viem.assertions.revertWithCustomError(configurar(1), controller, "ConfiguracaoInvalida");
    await configurar(2);
    // Um estranho chamando direto configura sÃ³ a "conta" dele (que nÃ£o tem o controller): recusado.
    await viem.assertions.revertWithCustomError(
      (await ctrlComo(intruso)).write.configurar([[intruso.account.address, glina.account.address], 2]),
      controller,
      "ControladorNaoInstalado",
    );
    assert.deepEqual(
      (await controller.read.guardioes([conta.address])).map((g) => getAddress(g)),
      [getAddress(guardiaoA.account.address), getAddress(glina.account.address)],
    );
  });
});


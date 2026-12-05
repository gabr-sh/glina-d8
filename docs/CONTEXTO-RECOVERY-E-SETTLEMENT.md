# Contexto: "Perdi o celular" (Glina Recovery) e "Liquidação atômica" (Glina Settlement)

Este documento explica como as duas arquiteturas foram implementadas: as peças, o fluxo de ponta a ponta, os estados, o que é real e o que é simulado. O resumo de desenho e o roteiro de publicação estão em [glina-recovery-settlement.md](glina-recovery-settlement.md). Aqui o foco é o funcionamento, com o caminho até o código.

**Em uma frase cada:**

- **Recovery:** quem perde todas as chaves recupera a mesma conta, com as mesmas cotas. O kit de emergência do investidor abre o pedido e a Verificação Glina confirma (duas partes independentes, e uma delas é sempre o investidor), há uma espera com as cotas bloqueadas, e ninguém, nem a Glina, ganha poder de mover o dinheiro.
- **Settlement:** o Pix recebido fica separado e só vira receita da Glina depois que as cotas estão comprovadamente entregues. Se a entrega falhar, o Pix volta por uma devolução rastreada.

---

## 1. Peças comuns

| Camada | Onde | Papel |
| --- | --- | --- |
| Contratos (Solidity, Hardhat) | `contracts/contracts/` | `CotaGlina.sol` (token das cotas, liquidação v2, bloqueio por recuperação) e `GlinaRecoveryController.sol` (guardiões) |
| Adaptador de rede | `lib/rede/` | Fala com a Base Sepolia **ou** com a "rede simulada", que é um espelho das regras do contrato gravado no Postgres |
| Serviços do servidor | `lib/servicos/` | Regras de negócio: `liquidacao.ts`, `emissao.ts`, `recuperacao.ts`, `resgates.ts` |
| Estados e eventos | `lib/estados.ts` | Transições permitidas e o registro de eventos que alimenta o diagrama ao vivo |
| App do investidor | `components/jornada/`, `app/app/` | Telas: jornada de compra, Proteção, Recuperação |
| Página de auditoria | `components/auditoria/` | Raio-x ao vivo, "Tente quebrar", ensaio com dois celulares |

**Modo de rede (`MODO_REDE`):**

- **`simulada` (o padrão da demonstração):** as tabelas `rede_simulada_*`, `donos_conta`, `recuperacao_config` e `recuperacoes` reproduzem as mesmas verificações dos contratos: nonce, assinaturas, papéis, um pedido por vez.
- **`base-sepolia`:** o servidor envia as transações de verdade. Os contratos v2 ainda **não estão publicados** na Base Sepolia; veja a seção 5.

---

## 2. Glina Recovery ("Perdi o celular")

### 2.1 Três camadas de proteção

1. **Passkey sincronizada.** É o caso mais comum. Celular novo com a mesma conta Apple ou Google: basta entrar. Não envolve código da Glina, porque é o próprio iCloud Keychain ou o Gerenciador de senhas do Google.
2. **Segundo aparelho.** Outra chave é cadastrada como dona da **mesma conta** (`addOwnerPublicKey` ou `addOwnerAddress`). Perder uma das chaves não é problema.
3. **Emergência.** Para quem perdeu tudo. O kit de emergência (uma folha com QR, impressa ou em PDF) abre o pedido e a Verificação Glina confirma a troca da chave perdida por uma nova. Há espera obrigatória e cancelamento possível.

### 2.2 Os guardiões

| | Guardião | Quem guarda a chave | Na demonstração |
| --- | --- | --- | --- |
| A | Kit de emergência | o investidor, numa folha com QR (impressa ou em PDF), com PIN opcional | gerado no navegador; o servidor só conhece o endereço. **É o kit que abre o pedido** |
| B | Pessoa de confiança | alguém escolhido pelo investidor | só na rede simulada, e o botão que a simula só vale no ensaio do palco. Na rede real ela não entra até ser convidada |
| C | Verificação Glina | a Glina | só assina depois de `verificarIdentidade` (simulada; no produto: prova de vida com documento), e só num pedido que já tem a aprovação do kit |

Toda recuperação precisa de duas partes independentes, e uma delas é sempre o investidor (o kit). A Glina sozinha nunca abre nem aprova um pedido. Na rede real, sem pessoa de confiança convidada, os guardiões são A + C (2 de 2); na simulada, A + B + C (2 de 3).

**O kit** (`lib/cliente/kit.ts`) é um link para `/app/recuperar` com a chave depois do `#kit=` (essa parte nunca vai ao servidor). Na tela, vira um QR e um botão "Imprimir ou salvar em PDF"; nenhum código legível aparece. Com PIN de 6 números, a chave vai cifrada (AES-GCM, chave derivada do PIN por PBKDF2 com 210 mil rodadas). Gerar um kit novo troca o guardião A: o anterior deixa de valer. O kit antigo em `.txt` ainda é aceito em "Perdi meu celular" até o investidor gerar o novo.

### 2.3 O contrato `GlinaRecoveryController`

- **Instalação.**
  - A conta do investidor (Coinbase Smart Wallet) adiciona o controlador como **dono por endereço**.
  - Na mesma operação, a conta chama `configurar(guardioes, quorum)`, e só ela pode fazer isso.
  - Cada `configurar` incrementa o `nonce` da conta, o que invalida assinaturas antigas.
- **Aprovação.**
  - `aprovarRecuperacao(conta, novoDono, indiceAntigo, donoAntigo, guardiao, assinatura)` recebe uma assinatura **EIP-712** `Recuperacao(conta, novoDono, indiceAntigo, donoAntigo, nonce)`.
  - A assinatura é conferida com `SignatureChecker`, que aceita tanto uma carteira comum quanto um contrato (ERC-1271).
  - Qualquer pessoa pode retransmitir a assinatura; na demonstração, quem retransmite e paga a taxa é o servidor.
  - **Aprovações por pedido:** cada digest tem as suas (`aprovacoesDoPedido(conta, digest)`), um bit por guardião; aprovar duas vezes o mesmo pedido reverte com `JaAprovou`. Vários pedidos podem receber aprovações ao mesmo tempo, então um guardião sozinho não trava a recuperação abrindo um pedido falso.
  - Com um pedido já na espera, nenhuma aprovação nova é aceita (`RecuperacaoEmAndamento`).
- **Quórum atingido.**
  - O primeiro pedido a chegar ao quórum vira o pedido ativo (`pedido(conta)`) e o **nonce sobe**, o que invalida as assinaturas de todos os outros.
  - `executavelEm = agora + espera`.
  - O controlador liga o **RecoveryLock** no CotaGlina (`definirBloqueioPorRecuperacao(conta, true)`).
  - A partir daí, qualquer movimentação das cotas da conta reverte com `ContaEmRecuperacao`, verificado em `_update` do `CotaGlina`.
- **Cancelamento.**
  - `cancelar()`: chamado pela própria conta, ou seja, por qualquer chave que ainda funcione. Funciona também antes do quórum: o nonce sobe e as aprovações pendentes deixam de valer.
  - `cancelarPorGuardiao`: quórum de guardiões, para o pedido na espera.
  - Os dois apagam o pedido ativo, incrementam o nonce e desligam o bloqueio.
- **Execução.**
  - `executar(conta)` só funciona depois da espera; antes, reverte com `AindaEmEspera`.
  - Na **mesma transação**: `addOwner…(novoDono)`, depois `removeOwnerAtIndex(indiceAntigo, donoAntigo)`, depois desliga o bloqueio.
  - A conta confere que `donoAntigo` está mesmo nesse índice; se não estiver, a transação inteira reverte.
- **O que o controlador não sabe fazer.** Não tem função de transferir, resgatar ou fazer chamada arbitrária, e o código é imutável.

### 2.4 O servidor (`lib/servicos/recuperacao.ts`)

**Toda mudança na conta é autorizada pela própria conta, em dois passos:**

1. **`prepararMudanca`** monta o texto em português.
   - Exemplo: "Eu ativo a recuperação de emergência da minha conta Glina (…)".
   - Cria um desafio para esse texto.
   - Na rede real, também devolve as chamadas que a conta vai assinar: `addOwnerPublicKey`, `addOwnerAddress(controlador)` + `configurar`, ou `cancelar`.
2. **`confirmarMudanca`** recebe a prova de que a conta autorizou.
   - Na rede simulada: a assinatura da passkey sobre o desafio.
   - Na rede real: o hash da transação, conferido em seguida no contrato (`conferirNaRede`).
   - Depois aplica a mudança com uma trava por conta (`pg_advisory_xact_lock`).

Os tipos de mudança são `dispositivo` (outro aparelho), `ativar` (guardiões, quórum 2) e `cancelar`.

**O pedido de recuperação (tabela `recuperacoes`):**

```
AGUARDANDO_APROVACOES ──(2 de 3 aprovações)──► EM_ESPERA ──(espera venceu)──► EXECUTANDO ──► CONCLUIDA
          │                                         │
          └──────────── cancelar (qualquer chave da conta) ────────────────────────────────► CANCELADA
```

**As funções que movem o pedido:**

- **`prepararRecuperacao`** (rota `POST /api/recuperacao/preparar`).
  - Recebe o **endereço do kit** e a chave nova criada neste aparelho. A conta é achada pelo kit (não por e-mail, que não é único).
  - Kit desconhecido e kit substituído recebem a mesma resposta, para não revelar quem é cliente.
  - Devolve os termos exatos (conta, chave nova, índice e valor da chave antiga, nonce vigente), o domínio EIP-712 e um desafio de uso único.
- **`iniciarRecuperacao`** (rota `POST /api/recuperacao`).
  - Exige a **assinatura do kit** (EIP-712) sobre os termos e a **prova de posse** da chave nova (assinatura do desafio, conferida com `verificarAssinatura`). Sem o kit, não há pedido.
  - Na rede real, retransmite a aprovação do kit ao controlador.
  - O pedido nasce com uma aprovação (`emergencia`) e grava `recuperacao_solicitada`, `guardiao_aprovou` e `aviso_enviado_ao_titular`.
  - Recusa um segundo pedido em andamento. Pedidos abertos antes desta versão (`fluxo = 'v1'`) terminam pelo caminho antigo.
- **`verificarIdentidade`.** Só vale para pedido com a aprovação do kit. Marca a identidade conferida (simulada) e chama `aprovar('glina')`.
- **`aprovarPelaPessoaDeConfianca`.** Só dentro do ensaio do palco (rede simulada); fora dele, responde 409. Chama `aprovar('confianca')`.
- **`aprovar`.**
  - Assina como guardião (EIP-712).
  - Na rede real, retransmite ao controlador.
  - Na simulada, confere nonce e assinante com as mesmas regras.
  - Ao chegar a 2, passa para `EM_ESPERA` com `executavel_em` e grava os eventos `recuperacao_em_espera` (com `cotasBloqueadas: true`) e `aviso_enviado_ao_titular` (envio simulado; no produto, e-mail e push com "Não fui eu").
- **`avancarRecuperacao`.**
  - Roda nas consultas de status.
  - Só quem consegue passar o pedido de `EM_ESPERA` para `EXECUTANDO` segue, então há uma execução por vez.
  - Na rede real, chama `executar`.
  - Depois, numa transação: desativa a chave antiga em `donos_conta`, insere a nova e troca a credencial do usuário.
  - Faz `sessoes_validas_desde = now()`: **o aparelho perdido perde até a sessão aberta**. Também incrementa o nonce.

**Durante a espera, o resgate é recusado:** `resgates.ts` chama `contaEmRecuperacao`. É o equivalente ao RecoveryLock na rede simulada.

**Tempos de espera:**

| Onde | Espera |
| --- | --- |
| Produto | 72 h |
| Demonstração (`RECUPERACAO_ESPERA_SEGUNDOS`) | 120 s |
| Ensaio do palco (`ESPERA_DO_ENSAIO_SEGUNDOS`, só na rede simulada) | 10 s |
| Testes e2e | 6 s |

### 2.5 Telas e rotas

**Telas:**

| Tela | Arquivo | O que faz |
| --- | --- | --- |
| `/app/acesso` "E se eu perder o celular?" | `app/app/acesso/page.tsx`, `PerdaDoCelular.tsx`, `components/jornada/Protecao.tsx` | Explica as três camadas, lista as chaves, cadastra outro aparelho, ativa a recuperação, baixa o kit e mostra o alerta "Não fui eu · Cancelar" |
| `/app/recuperar` "Perdi meu celular" | `components/jornada/Recuperacao.tsx` | Cria a chave nova, mostra os guardiões, a contagem da espera e "Ver minhas cotas"; também tem o atalho "Perdi meu celular" na primeira tela do app |
| `/app/cotas` (Início) | `MinhasCotas.tsx` | Alerta enquanto há um pedido aberto contra a conta |

**Rotas:** `GET /api/protecao`, `POST /api/protecao/preparar`, `POST /api/protecao/confirmar`, `POST /api/recuperacao/preparar`, `POST /api/recuperacao`, `GET /api/recuperacao/[id]`, `POST /api/recuperacao/[id]/verificar-identidade` e `POST /api/recuperacao/[id]/pessoa-de-confianca`. O `GET /api/config` diz se a recuperação está disponível: "Perdi meu celular" pergunta isso antes de criar qualquer chave.

**Eventos que aparecem no raio-x:** `dono_adicionado`, `recuperacao_ativada`, `recuperacao_solicitada`, `aviso_enviado_ao_titular`, `identidade_verificada`, `guardiao_aprovou`, `recuperacao_em_espera`, `recuperacao_cancelada` e `recuperacao_concluida`.

### 2.6 O ensaio com dois celulares (página de auditoria)

O ensaio fica em `components/auditoria/EnsaioRecuperacao.tsx`.

- **Isolamento dos aparelhos.**
  - Dois iframes do app de verdade, cada um com a própria sessão e as próprias chaves (`lib/cliente/aparelho.ts`).
  - O nome da janela vira um prefixo de armazenamento e o cabeçalho `x-glina-aparelho`, que por sua vez define um cookie de sessão próprio.
- **Como o ensaio age.** Ele só "toca" nos botões do app, os mesmos de uma pessoa, e espera a resposta. O que muda é o que o servidor decide.

**Passos:**

1. **Celular antigo compra cotas.** O piloto automático faz a jornada com e-mail de teste.
2. **Cria o kit.** Vai em `/app/acesso`, toca em "Criar meu kit" e recebe a folha com o QR.
3. **"Perde" o celular.** O iframe antigo fica de lado, mas continua com a sessão aberta.
4. **Celular novo abre o kit.** O ensaio entrega o link do QR direto (sem câmera); o celular novo cria a chave nova e o kit confirma o pedido.
5. **A Glina confere.** A Verificação Glina (identidade simulada) confirma: kit + Glina.
6. **Espera de 10 s com as cotas bloqueadas.**
   - O celular antigo mostra o alerta.
   - O botão "simular golpe" faz o antigo **cancelar**; o resultado é `CANCELADA`, nada muda e as cotas são liberadas.
7. **Troca da chave.** A nova entra e a antiga sai.
8. **Celular novo entra.** Vê as mesmas cotas. O antigo, recarregado, pede para entrar: perdeu a sessão.

No fim, o ensaio mostra um resumo do que o servidor registrou: conta, quem aprovou, a espera, as cotas antes e depois.

### 2.7 Limites conhecidos

- **Chave normal comprometida.** Antes de a recuperação terminar, ela continua com os poderes normais da conta. Fechar isso exige uma conta com atraso para **toda** troca de dono.
- **Verificação de identidade simulada.** Na demonstração, um botão faz a conferência. Por isso, quem tiver o kit consegue recuperar a conta depois da espera (que o dono pode cancelar). No produto, é a prova de vida com documento, e ela nunca basta sozinha.
- **PIN de 6 números.** Quem tiver a folha consegue testar o milhão de combinações fora do sistema; as 210 mil rodadas do PBKDF2 só encarecem. Mesmo assim, o kit sozinho não move nada.
- **Pessoa de confiança.** O convite por link (a conta Glina de um familiar como guardião B, aprovando com o rosto via ERC-1271) ainda não existe. Na demonstração, ela é uma chave do servidor, só no ensaio e só na rede simulada.
- **Contratos sem prova na conta real.** Os testes de contrato usam uma réplica mínima da conta multi-dono (`contracts/contracts/teste/ContaCoinbaseDeTeste.sol`). Falta a prova com a Coinbase Smart Wallet real, o bundler e o patrocínio.
- **Aprovações por pedido ainda sem a rede real.** O contrato conta as aprovações por pedido e a rede simulada segue a mesma regra (o primeiro a chegar ao quórum vale; os outros pedidos da conta caem). A prova na Base Sepolia vem com a publicação do v2.

---

## 3. Glina Settlement (liquidação atômica)

### 3.1 O problema e a resposta

O Pix (sistema bancário) e a Base (rede) são sistemas diferentes: **não existe transação atômica entre os dois**. A resposta tem três partes:

1. **Atomicidade dentro da rede.** `liquidarPedido` aprova a conta e emite as cotas numa transação só, e só com duas atestações independentes.
2. **Saldo segregado.** O dinheiro do Pix fica fora do caixa da Glina até a entrega estar num bloco finalizado.
3. **Compensação rastreada.** Se a entrega falhar de vez, há uma devolução por Pix original, com identificador próprio, que só conta como feita quando o PSP confirma.

### 3.2 O contrato `CotaGlina.liquidarPedido` (v2)

**Termos assinados (EIP-712, domínio `CotaGlina` v2):**

```
Liquidacao(bytes32 pedidoId, address investidor, uint256 quantidade,
           uint256 valorCotaCentavos, bytes32 pagamentoRef, uint64 expiracao)
```

**O contrato recusa, nesta ordem:**

| Erro | Situação |
| --- | --- |
| `PedidoJaLiquidado` | pedido repetido |
| `PagamentoJaProcessado` | pagamento repetido |
| `AutorizacaoExpirada` | autorização vencida |
| `QuantidadeInvalida` | quantidade ou investidor inválidos |
| `PrecoDivergente` | preço diferente do vigente |
| `AtestacaoInvalida` | assinatura de compliance sem `COMPLIANCE_ROLE`, ou de pagamento sem `PAGAMENTO_ATESTADOR_ROLE` |
| `AtestadoresIguais` | as duas assinaturas vêm da mesma chave |

Passando tudo, marca o pedido como liquidado, aprova a conta, registra o pagamento, inicia a carência e emite (`_mint`). Tudo junto: ou acontece inteiro, ou nada acontece.

Quem chama é o servidor, com `EMISSOR_ROLE`. Mas ele **não consegue inventar uma emissão válida**, porque precisa das duas assinaturas sobre os termos exatos.

### 3.3 O servidor

**`lib/servicos/liquidacao.ts`, função `prepararLiquidacao`:**

- **Compliance** só assina com o cadastro (KYC fictício) aprovado.
- **Atestador de pagamento** só assina se o Pix está em `pagamentos_pix` como `processado`, com o mesmo txid, o mesmo EndToEndId e o **valor exato** do pedido.
- Os termos e as duas assinaturas são **congelados** em `pedidos.termos_liquidacao` e reaproveitados em toda nova tentativa. Só são renovados se estiverem perto de vencer (validade de 15 min).
- Uma resposta desconhecida da rede nunca vira uma emissão nova com outros termos.
- Grava o evento `liquidacao_atestada`.
- Devolve `null` quando a rede não aceita a v2 (contrato v1 publicado, ou chaves ausentes). Nesse caso, a emissão segue o caminho antigo, que também é idempotente.
- Na rede simulada, as chaves de compliance e atestador são chaves de demonstração (`CHAVES_DEMO`). Na real, vêm de `COMPLIANCE_PRIVATE_KEY` e `ATESTADOR_PRIVATE_KEY`, e precisam ser diferentes.

**`lib/servicos/emissao.ts`, função `processarEmissao`, na ordem:**

1. **Reivindica a emissão** (compare-and-set de `PAGO`/`EMISSAO_PENDENTE` para `EMITINDO`). Só um processo segue.
2. **Reconcilia primeiro.** Se a rede já tem a emissão deste pagamento, conclui sem emitir de novo.
3. **Prepara a liquidação atestada** (acima).
4. **Emite** e salva o hash da transação **antes** de esperar a confirmação (outbox). Assim, um processo que morre não causa emissão em dobro.
5. **Desfechos:**

| Desfecho | O que acontece |
| --- | --- |
| Sucesso | `CONCLUIDO` e saldo `AGUARDANDO_FINALIZACAO` |
| Rejeição definitiva (`ErroTransacaoRejeitada`) | `FALHA_EMISSAO` + **devolução solicitada**, na mesma transação do banco |
| Atestação recusada | evento `atestacao_recusada`; o dinheiro continua segregado (nunca vira sucesso) |
| Rede fora ou resposta desconhecida | `EMISSAO_PENDENTE`; a próxima consulta reconcilia e tenta de novo |

**`avancarLiquidacao`**, que roda nas consultas de status:

- **Devolução:** `SOLICITADA` → `PENDENTE` (enviada ao PSP) → `CONCLUIDA` (PSP confirmou, simulado em `DEVOLUCAO_SIMULADA_SEGUNDOS`, 4 s). Então o saldo passa a `DEVOLVIDO`.
- **Repasse:** com o pedido `CONCLUIDO` e o bloco da emissão finalizado (na simulada, depois de `FINALIZACAO_SIMULADA_SEGUNDOS`, 6 s), o saldo passa a `LIBERADO_AO_EMISSOR`.
- **Garantias da devolução** (`solicitarDevolucao`): uma por Pix original (`ON CONFLICT (end_to_end_original) DO NOTHING`), nunca acima do valor recebido, com identificador próprio (`D…`).

**Rede simulada (`lib/rede/index.ts`, `conferirLiquidacao`):** aplica as mesmas regras do contrato.

- Os termos precisam bater com a emissão.
- Confere quantidade, validade, preço, quem assinou cada papel, assinantes diferentes, pedido e pagamento não repetidos.
- Qualquer violação lança `ErroTransacaoRejeitada`, como o contrato reverteria.

### 3.4 Máquinas de estado

**Pedido:**

```
AGUARDANDO_PAGAMENTO ─► PAGO ─► EMITINDO ─┬─► CONCLUIDO
                                         ├─► EMISSAO_PENDENTE ─► EMITINDO …   (rede fora / resposta perdida)
                                         └─► FALHA_EMISSAO                    (rejeição definitiva → devolução)
```

**Dinheiro (`pedidos.saldo`):**

```
PAGO (webhook autêntico) ─► SEGREGADO
CONCLUIDO ───────────────► AGUARDANDO_FINALIZACAO ─(bloco final)─► LIBERADO_AO_EMISSOR
FALHA_EMISSAO ───────────► EM_DEVOLUCAO ─(PSP confirma)──────────► DEVOLVIDO
```

**Eventos que aparecem no raio-x:** `liquidacao_atestada`, `termos_adulterados`, `emissao_enviada`, `atestacao_recusada`, `devolucao_solicitada`, `devolucao_enviada_ao_psp`, `devolucao_concluida` e `repasse_liberado`.

### 3.5 A prova ao vivo ("Tente quebrar → Liquidação atômica")

- A alavanca de caos `rede.adulterarTermos` (em `lib/caos.ts`) simula alguém dobrando a quantidade **depois** das duas atestações, no caminho até a rede (veja `emissao.ts`).
- As assinaturas não valem para os termos novos, então a rede recusa a liquidação **inteira** (`AtestacaoInvalida`).
- Nada é emitido, o pedido vai para `FALHA_EMISSAO` e o Pix volta pela devolução rastreada.
- No app, a tela mostra "Não conseguimos registrar. Devolvemos o Pix."
- No painel, o cronômetro para com o motivo, e a falha é desligada sozinha no fim da reprodução.
- O teste `tests/e2e/tente-quebrar.spec.ts` confere no registro do servidor:
  - presentes: `liquidacao_atestada`, `devolucao_solicitada`, `FALHA_EMISSAO`;
  - ausente: nenhum `CONCLUIDO`.

### 3.6 Limites conhecidos

- **PSP simulado.** Um PSP real precisa oferecer conta segregada e API de devolução, que hoje são estados no banco.
- **Atomicidade só dentro da rede.** Entre Pix e rede, a proteção é compensatória (segregação + devolução), não uma transação única. É o limite físico de dois sistemas diferentes.
- **Contrato v2 não publicado.** Enquanto não estiver na Base Sepolia, a rede real usa o caminho v1 (multicall idempotente), sem as duas atestações.

---

## 4. Onde cada coisa está provada

| | Contrato (Hardhat) | Servidor (Vitest, rede simulada) | Navegador (Playwright) |
| --- | --- | --- | --- |
| Recovery | `contracts/test/GlinaRecovery.ts` (11 testes) | `tests/unit/recuperacao.test.ts` (7) | `tests/e2e/recuperacao.spec.ts` (fluxo completo) e `tente-quebrar.spec.ts` (ensaio com dois celulares) |
| Settlement | `contracts/test/CotaGlina.ts` (14 testes, incluindo a liquidação v2 e o RecoveryLock) | `tests/unit/liquidacao.test.ts` (9) | `tente-quebrar.spec.ts` (liquidação atômica ao vivo) e a jornada de compra |

---

## 5. O que falta para a rede real

1. Publicar `CotaGlina` v2 e `GlinaRecoveryController` na Base Sepolia. O passo a passo está em [glina-recovery-settlement.md](glina-recovery-settlement.md#publicar-base-sepolia).
2. Configurar na Vercel as chaves de compliance, atestador e guardiões, além dos endereços dos contratos.
3. Liberar no CDP Paymaster as funções novas: `solicitarResgate`, `configurar`, `cancelar` e as chamadas da conta para ela mesma.
4. Provar com a Coinbase Smart Wallet v1.1 real, que hoje é coberta só pela réplica de teste.

---

## 6. Mapa de arquivos

```
contracts/contracts/GlinaRecoveryController.sol   guardiões, quórum, espera, troca atômica de chave
contracts/contracts/CotaGlina.sol                 liquidarPedido (v2), RecoveryLock, carência, resgate
lib/rede/recuperacao.ts · abi-recuperacao.ts      assinatura EIP-712 de guardião, leitura e envio ao controlador
lib/rede/liquidacao.ts                            termos e atestações EIP-712 (compliance e pagamento)
lib/rede/index.ts                                 rede simulada (mesmas regras) e rede real
lib/servicos/recuperacao.ts                       mudanças autorizadas pela conta, pedido, aprovações, execução
lib/servicos/liquidacao.ts                        atestações, devolução rastreada, repasse
lib/servicos/emissao.ts                           reivindica → reconcilia → atesta → emite (outbox) → desfecho
lib/servicos/resgates.ts                          recusa resgate durante a recuperação
lib/cliente/aparelho.ts                           dois aparelhos isolados no mesmo navegador (ensaio)
components/jornada/Protecao.tsx · Recuperacao.tsx telas do app
components/auditoria/EnsaioRecuperacao.tsx        ensaio ao vivo com dois celulares
components/auditoria/falhas.ts                    roteiros do "Tente quebrar" (inclui "atomica" e "perda-celular")
```

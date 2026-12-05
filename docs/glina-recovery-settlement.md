# Glina Recovery e Glina Settlement

Dois princípios guiam esta parte da arquitetura:

- **Recuperar sem confiscar autoridade.** Perder o aparelho não significa perder o patrimônio, e ninguém além do investidor ganha poder de mover as cotas.
- **Liquidar sem antecipar a confiança.** Um Pix recebido ainda não é uma operação concluída. O dinheiro só é liberado depois que a entrega das cotas está comprovada.

| Papel | Pode | Não pode |
| --- | --- | --- |
| Investidor | tudo com as próprias cotas | — |
| Guardiões | aprovar, em quórum, a troca de uma chave perdida | transferir, resgatar ou executar qualquer outra chamada |
| Servidor (backend) | coordenar, pagar taxas, retransmitir assinaturas | inventar uma emissão válida (o contrato exige duas atestações) |
| Compliance / atestador | atestar elegibilidade / pagamento de termos exatos | emitir sozinho; usar a mesma chave para os dois papéis |
| PSP | guardar o dinheiro segregado e devolver | liberar ao emissor antes da entrega comprovada |
| Contrato | decidir se os requisitos foram cumpridos | — |

Nenhuma falha de comunicação é tratada automaticamente como sucesso ou como fracasso: a resposta desconhecida é reconciliada com os mesmos termos antes de qualquer nova ação.

---

## Glina Recovery

### Três camadas

1. **Passkey sincronizada** (iCloud / Google). Num celular novo com a mesma conta Apple ou Google, basta entrar.
2. **Segundo aparelho.** Uma segunda chave é cadastrada como dona da mesma conta (`addOwnerPublicKey`). A operação é autorizada pela chave atual. Com duas chaves, perder uma não é problema.
3. **Emergência.** Para quem perdeu todas as chaves. Os guardiões, em quórum de 2 de 3, aprovam a troca da chave perdida por uma nova. Há uma espera obrigatória antes da troca.

### Guardiões

| | Guardião | Quem guarda | Na demonstração |
| --- | --- | --- | --- |
| A | Kit de emergência | o investidor (folha com QR, impressa ou em PDF, PIN opcional) | gerado no navegador; o servidor só vê o endereço. **É o kit que abre o pedido** |
| B | Pessoa de confiança | alguém que o investidor escolhe | só na rede simulada, simulada por botão e só no ensaio do palco |
| C | Verificação Glina | a Glina, depois de conferir a identidade de novo | conferência simulada por botão; só vale num pedido aberto pelo kit |

Toda recuperação precisa de duas partes independentes, e uma delas é sempre o investidor. A Glina sozinha nunca abre nem aprova um pedido. Na rede real, sem pessoa de confiança convidada, os guardiões são A + C (2 de 2).

### O contrato: `GlinaRecoveryController`

O arquivo é [contracts/contracts/GlinaRecoveryController.sol](../contracts/contracts/GlinaRecoveryController.sol).

- A conta do investidor (Coinbase Smart Wallet v1.1) cadastra o controlador como **dono por endereço**. Na mesma operação, ela chama `configurar(guardioes, quorum)`. Só a própria conta configura.
- O controlador só sabe fazer uma coisa: `executar` chama `addOwnerAddress` ou `addOwnerPublicKey` com a chave nova e, em seguida, `removeOwnerAtIndex` com a chave antiga. As duas chamadas acontecem na **mesma transação**. Não há função de transferência nem de chamada arbitrária, e o código é imutável.
- Os guardiões aprovam com uma assinatura EIP-712 `Recuperacao(conta, novoDono, indiceAntigo, donoAntigo, nonce)`. A assinatura pode vir de uma carteira comum ou de outro contrato (ERC-1271, via `SignatureChecker`). Ela fica presa a esses dados, e o nonce muda a cada configuração, cancelamento ou execução. Qualquer pessoa pode retransmitir; aqui, o servidor retransmite e paga a taxa.
- Quando o quórum é atingido, começa a espera: **72 h no produto, 2 min na demonstração**. O controlador liga o **RecoveryLock** no CotaGlina (`definirBloqueioPorRecuperacao`), e as cotas da conta não se movem: `ContaEmRecuperacao`.
- O pedido pode ser cancelado de dois jeitos. A própria conta chama `cancelar()`, o que vale para qualquer chave que ainda funcione. Ou o quórum de guardiões chama `cancelarPorGuardiao`.
- **Limite conhecido.** Uma chave normal comprometida continua com os poderes normais da conta antes de a recuperação terminar. Impedir isso exige uma conta com política de atraso para toda troca de dono.

### No servidor e no app

- Serviço: [lib/servicos/recuperacao.ts](../lib/servicos/recuperacao.ts).
  - **Rede real:** retransmite as aprovações e a execução ao controlador.
  - **Rede simulada:** espelha as mesmas regras no banco. As tabelas são `donos_conta`, `recuperacao_config` e `recuperacoes`. São as mesmas regras do contrato: nonce, assinatura do guardião configurado, um pedido por vez e RecoveryLock.
- Toda mudança na conta é autorizada por uma chave da própria conta. Isso vale para outro aparelho, ativar a recuperação e cancelar.
  - **Rede real:** é uma operação da conta assinada pela passkey ([lib/cliente/conta-na-rede.ts](../lib/cliente/conta-na-rede.ts)).
  - **Rede simulada:** é a assinatura do texto em português que a pessoa leu.
- Depois da troca, o servidor faz três coisas:
  - A conta passa a entrar com a chave nova. O endereço continua o mesmo, e as cotas também.
  - As sessões antigas deixam de valer (`sessoes_validas_desde`). O aparelho perdido perde até a sessão aberta.
- Telas:
  - "E se eu perder o celular?" (`/app/acesso`): três cartões curtos, as chaves da conta, outro aparelho, o kit de emergência (QR para imprimir ou salvar em PDF, PIN opcional, "Gerar o kit novo") e o alerta com "Não fui eu · Cancelar".
  - "Perdi meu celular" (`/app/recuperar`): pergunta antes se a recuperação está disponível; abre o kit (pelo link do QR, pelo PIN ou pelo arquivo antigo), cria a chave nova com prova de posse, mostra a Verificação Glina, a contagem da espera e o acesso restaurado.
  - A tela inicial (`/app/cotas`) mostra um alerta enquanto há um pedido de recuperação aberto.
- Rotas: `GET /api/protecao`, `POST /api/protecao/preparar`, `POST /api/protecao/confirmar`, `POST /api/recuperacao`, `GET /api/recuperacao/[id]`, `POST /api/recuperacao/[id]/verificar-identidade` e `POST /api/recuperacao/[id]/pessoa-de-confianca`.

---

## Glina Settlement

```
PAGO ─────────────► saldo SEGREGADO          (no PSP, fora do caixa da Glina)
liquidarPedido ───► saldo AGUARDANDO_FINALIZACAO (cotas emitidas; o bloco ainda pode mudar)
bloco final ──────► saldo LIBERADO_AO_EMISSOR (repasse)
falha definitiva ─► devolução SOLICITADA → PENDENTE (no PSP) → CONCLUIDA ⇒ saldo DEVOLVIDO
```

- **Atômico dentro da rede.** `CotaGlina.liquidarPedido(Liquidacao, assinaturaCompliance, assinaturaPagamento)` aprova a conta e emite as cotas numa transação só.
  - Os termos assinados (EIP-712, domínio `CotaGlina` v2) são: pedido, investidor, quantidade, valor da cota, referência do pagamento e validade.
  - O contrato exige a assinatura de quem tem `COMPLIANCE_ROLE` e a de quem tem `PAGAMENTO_ATESTADOR_ROLE`, de **chaves diferentes**.
  - O contrato recusa pedido repetido, pagamento repetido, autorização vencida e preço divergente.
- **Atestações no servidor** ([lib/servicos/liquidacao.ts](../lib/servicos/liquidacao.ts)):
  - A compliance só assina com o cadastro aprovado.
  - O atestador de pagamento só assina se o Pix estiver no livro de pagamentos conferidos, com o mesmo txid, o mesmo EndToEndId e o valor exato.
  - Toda nova tentativa reusa os **mesmos termos**. Uma resposta desconhecida nunca vira uma emissão nova.
- **Entre Pix e rede não existe atomicidade distribuída.** A proteção é compensatória:
  - saldo segregado;
  - repasse só depois de a emissão estar num bloco finalizado;
  - devolução rastreada: uma por Pix original, nunca acima do valor recebido, com identificador próprio. Ela só conta como concluída quando o PSP confirma.
- **Compatível com o contrato v1.** O servidor lê `versao()`. Enquanto o v1 estiver publicado, ou sem as chaves de compliance e atestador, a emissão segue o caminho antigo (multicall), que continua idempotente.

---

## Na página de auditoria ("Tente quebrar", seção Por dentro)

- **Perdi o celular · ensaio com dois aparelhos.** Um quadro por cima da página mostra dois celulares emulados lado a lado, cada um com a própria sessão e a própria chave ([lib/cliente/aparelho.ts](../lib/cliente/aparelho.ts): nome da janela → armazenamento separado + cabeçalho `x-glina-aparelho` → cookie de sessão próprio). O ensaio toca nos botões do app de verdade:
  1. o celular antigo compra cotas e ativa a recuperação;
  2. o celular novo usa "Perdi meu celular" (já na primeira tela do app);
  3. os guardiões aprovam;
  4. durante a espera, o antigo vê o alerta com as cotas bloqueadas, e há um botão para simular o golpe e cancelar;
  5. o novo entra com as mesmas cotas e o antigo perde a sessão.
- **Liquidação atômica · ao vivo.** A alavanca `rede.adulterarTermos` dobra a quantidade depois das duas atestações. A rede recusa a liquidação inteira (`AtestacaoInvalida`), nada é emitido e o Pix volta pela devolução rastreada.
- **Assinatura adulterada · ao vivo.** O piloto do celular emulado assina o texto com um caractere trocado. O servidor recusa, grava `assinatura_recusada` e não gera cobrança.
  - Correção: antes, esse evento era gravado dentro da transação desfeita pelo erro, e a recusa não ficava no registro.
- **Animação de apoio.** O que esta publicação não consegue provar ao vivo (sem o contrato v2 na rede, por exemplo) toca o roteiro no diagrama. A tela diz que é "animação (não é o servidor)".
  - O placar informa `capacidades` (`liquidacaoAtomica`, `recuperacao`), e o painel decide entre ao vivo e animação.

## O que está provado e o que falta

| | Contrato (Hardhat) | Servidor (rede simulada) | Navegador (e2e) | Base Sepolia |
| --- | --- | --- | --- | --- |
| Recovery | 11 testes (tabela da proposta) + 1 do RecoveryLock | 6 testes | fluxo completo | **falta publicar** |
| Settlement | 5 testes | 8 testes | jornada de compra | **falta publicar** |

- Os testes de contrato usam uma réplica mínima da conta multi-dono da Coinbase ([contracts/contracts/teste/ContaCoinbaseDeTeste.sol](../contracts/contracts/teste/ContaCoinbaseDeTeste.sol)). A prova com a **Coinbase Smart Wallet v1.1 real**, o bundler e as regras do patrocínio só acontece depois da publicação.
- O PSP é simulado. Um PSP real precisa oferecer conta segregada e uma API de devolução, que hoje são estados no banco.

## Publicar (Base Sepolia)

```bash
cd contracts
node scripts/gerar-chaves.mjs     # compliance, atestador, guardião Glina, guardião de confiança (demo)
npx hardhat keystore set BASE_SEPOLIA_RPC_URL
npx hardhat keystore set PUBLICADOR_PRIVATE_KEY
EMISSOR_ADDRESS=0x… COMPLIANCE_ADDRESS=0x… ATESTADOR_ADDRESS=0x… npm run deploy:base-sepolia
```

O script imprime as variáveis da Vercel e a allowlist do patrocínio. Depois:

1. **Vercel:** ajuste as variáveis e faça um "Redeploy".
   - `COTA_GLINA_ADDRESS`
   - `COTA_GLINA_BLOCO_INICIAL`
   - `RECOVERY_CONTROLLER_ADDRESS`
   - `RECUPERACAO_ESPERA_SEGUNDOS`
   - `COMPLIANCE_PRIVATE_KEY`
   - `ATESTADOR_PRIVATE_KEY`
   - `GUARDIAO_GLINA_PRIVATE_KEY`
   - `GUARDIAO_CONFIANCA_DEMO_PRIVATE_KEY`
2. **CDP Paymaster:**
   - libere `solicitarResgate` no CotaGlina novo;
   - libere `configurar` e `cancelar` no controlador;
   - libere as chamadas da conta para ela mesma (`addOwnerPublicKey`, `addOwnerAddress`). Como cada investidor tem um endereço, isso pode exigir liberar por função ou desligar a allowlist na rede de teste.
3. **ETH de teste:** o emissor precisa de saldo, porque paga as aprovações dos guardiões e a troca da chave.

O contrato novo começa com o livro vazio. As cotas de demonstração emitidas no v1 continuam no v1.

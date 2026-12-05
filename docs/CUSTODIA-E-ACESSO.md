# Custódia, controle e perda de acesso

## Quem controla o quê

| Ação | Quem pode | Como é garantido |
|---|---|---|
| Comprar (autorizar o débito) | O investidor | Face ID sobre o texto exato do pedido, verificado no servidor |
| Emitir cotas | Emissor (servidor Glina) | Papel `EMISSOR_ROLE`; só para pagamento confirmado e nunca duas vezes |
| Resgatar | **Somente o investidor** | `solicitarResgate` usa `msg.sender`: só a conta inteligente do cotista, assinada pela passkey dele |
| Mover cotas de alguém | Ninguém | Não existe função para isso no contrato |
| Pausar o fundo | Regulador (`REGULADOR_ROLE`) | Exige motivo; o evento `IntervencaoRegulatoria` fica público |

**Pergunta provável da banca: "A Glina pode intervir?"** Só por ordem regulatória, pausando o fundo inteiro — e isso fica registrado publicamente, com o motivo. Ela não consegue resgatar nem transferir as cotas de ninguém.

## Ponte com o dinheiro fora da rede (custódia simulada)

O verificador (`lib/servicos/resgates.ts › verificarECustodiar`) é determinístico e só libera o Pix de volta se **todas** as verificações passarem; cada uma é gravada em `custodia_auditoria`:

1. `registro_publico_encontrado` — o evento `ResgateSolicitado` existe e foi confirmado;
2. `assinado_pelo_cotista_certo` — `cotista` do evento = conta do investidor;
3. `cotista_elegivel` — cadastro (KYC fictício) aprovado;
4. `quantidade_confere` — quantidade do evento = pedido;
5. `valor_da_cota_vigente` — valor da cota no evento = valor vigente;
6. `ordem_de_pagamento_unica` — `resgate_id_rede` é chave primária de `custodia_pagamentos`: rodar de novo não paga de novo.

## O que é atômico (e o que não é)

Pix e rede **não compartilham uma transação**. Delimitamos assim:

| Fronteira | Atômico? | Como |
|---|---|---|
| Registrar o Pix + mudar o pedido para `PAGO` | Sim | Mesma transação Postgres, com trava por `txid` |
| Aprovar a conta + emitir as cotas | Sim | Uma transação na rede (`multicall`) |
| Pix confirmado ↔ cotas emitidas | **Não** | Reconciliação: hash salvo antes de esperar; a próxima tentativa consulta `pagamentoProcessado` antes de emitir; o contrato recusa duplicata |
| Resgate na rede ↔ Pix de volta | **Não** | A custódia só paga depois de ler o evento confirmado; pagamento único por chave primária |
| Falha definitiva da emissão | — | Devolução simulada do Pix e estado `FALHA_EMISSAO`; nunca sucesso silencioso |

Liquidação atômica de verdade entre Pix e cotas exigiria o dinheiro também na rede (ex.: real digital/stablecoin). O que existe é o **Glina Settlement**: dentro da rede, aprovação e emissão acontecem juntas e só com duas atestações independentes; fora dela, o Pix fica segregado até a entrega e volta por devolução rastreada se a entrega falhar. Detalhes em [`CONTEXTO-RECOVERY-E-SETTLEMENT.md`](CONTEXTO-RECOVERY-E-SETTLEMENT.md#3-glina-settlement-liquidação-atômica).

## Perda de acesso

A passkey **autentica a pessoa**; ela é a dona da conta inteligente. No iPhone, fica no Chaves do iCloud:

- **Trocou de iPhone:** mesma conta Apple → "Já tenho acesso · Entrar" → a passkey sincronizada assina um desafio do servidor → mesma conta, mesmas cotas.
- **Perdeu o iPhone:** quem achar não autoriza nada sem o rosto/digital; bloqueie pelo Buscar.
- **Perdeu também a conta Apple:** **Glina Recovery**. Guardiões (chave de emergência, pessoa de confiança e Verificação Glina) aprovam, 2 de 3, a troca da chave perdida por uma nova na mesma conta. Há espera com as cotas bloqueadas, qualquer chave da conta cancela, e o controlador nunca pode resgatar. Telas `/app/acesso` e `/app/recuperar`; detalhes em [`CONTEXTO-RECOVERY-E-SETTLEMENT.md`](CONTEXTO-RECOVERY-E-SETTLEMENT.md#2-glina-recovery-perdi-o-celular). Funciona completo na rede simulada; na Base Sepolia, depende de publicar os contratos v2.

O **modo sem biometria** (chave guardada no navegador) existe só para avaliação em computadores sem leitor; é rotulado como demonstração e não é recomendado para valores reais.

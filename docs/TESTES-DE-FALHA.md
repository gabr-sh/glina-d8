# Testes de falha

Cada linha corresponde a um item do enunciado ou do guia oficial ("Como testar sua solução"). Todos rodam no CI.

| Caso | O que acontece | Estado final | Teste automatizado | No painel de caos |
|---|---|---|---|---|
| Webhook repetido (mesmo `endToEndId`) | Segunda entrega devolve o estado já registrado, sem emitir | `CONCLUIDO`, 1 emissão | `jornada-e-falhas` › exemplo do guia | Webhook duplicado |
| Duas confirmações simultâneas | Uma é processada, a outra vira "repetido" | 1 emissão, 1 recibo | › duas confirmações simultâneas | Webhook duplicado |
| 10 entregas + 10 emissões em paralelo | Trava por cobrança + reivindicação atômica | 1 emissão | › dez entregas simultâneas… | — |
| Repetir depois de reiniciar o servidor | Banco é a fonte da verdade (nada em memória) | 1 emissão | › repete o webhook depois de reiniciar | — |
| Webhook fora de ordem | Reenvio chega antes do original; a chave é o `endToEndId`, não a ordem | 1 emissão | › webhook fora de ordem | Fora de ordem |
| Webhook falso (assinatura inválida) | HTTP 401, nada muda | `AGUARDANDO_PAGAMENTO` | › webhook falso; e2e › webhook forjado → 401 | Webhook forjado |
| Pagamento vencido | Pix tardio registrado e devolvido | `EXPIRADO` | › pagamento vencido | Cobrança vence em 20 s |
| Valor incorreto | Devolução simulada, nenhuma cota | `VALOR_DIVERGENTE` | › valor incorreto; e2e › valor divergente | Valor divergente |
| Pagamento não confirmado | Banco recusa; nenhum webhook; app nunca mostra sucesso | `AGUARDANDO_PAGAMENTO` → `EXPIRADO` | › pagamento não confirmado; e2e › pagamento recusado | Pagamento recusado |
| Segundo Pix para cobrança já paga | Registrado como extra e devolvido | `CONCLUIDO`, 1 emissão | › segundo Pix… | — |
| Cobrança desconhecida | Registrada, sem efeito | — | › cobrança desconhecida | — |
| Rede indisponível | Nada é enviado; fica pendente; retoma sozinho | `EMISSAO_PENDENTE` → `EMITINDO` → `CONCLUIDO` | › rede indisponível; e2e › rede indisponível | Rede indisponível |
| Emissão enviada e a rede caiu antes da resposta | Hash já salvo; próxima tentativa **reconcilia** em vez de reemitir | `CONCLUIDO` via `reconciliacao` | › emissão enviada e a rede caiu… | Queda após o envio |
| Transação rejeitada | Falha explícita + devolução simulada | `FALHA_EMISSAO` | › transação rejeitada | Transação rejeitada |
| Assinatura de outra pessoa (compra ou resgate) | Recusada no servidor | — | › assinatura de outra pessoa…; `resgate` › assinatura de outra pessoa | — |
| Assinatura feita em outro site | Origem não confere | — | `dinheiro-pix-assinatura` › phishing | — |
| Resgate registrado por outra conta | Custódia recusa, não paga | `RECUSADO` | `resgate` › registro público feito por outra conta | — |
| Rodar a custódia duas vezes | Pagamento único (`resgate_id_rede` PK) | 1 pagamento | `resgate` › cotista assina… paga uma vez | — |
| Contrato: mesmo pagamento duas vezes / no mesmo bloco | `PagamentoJaProcessado` | 1 emissão | `contracts/test/CotaGlina.ts` | — |

## Como rodar

```bash
npm test                 # backend (Vitest + Postgres PGlite)
npm run test:contrato    # Hardhat
npm run build && npm run test:e2e   # navegador (Playwright, Face ID virtual)
```

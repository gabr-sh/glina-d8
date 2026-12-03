# Pix simulado

**Referência:** especificação pública da API Pix do Banco Central — [github.com/bacen/pix-api](https://github.com/bacen/pix-api), versão 2.x, consultada em 01/12/2026 (recursos `cob` e callback de webhook `POST {webhookUrl}/pix`). Nada aqui acessa o arranjo Pix. Em produção, o recebimento iria para um PSP e a confirmação por biometria para um iniciador de pagamento autorizado pelo Banco Central; ver [Caminho para produção](ARQUITETURA.md#caminho-para-produção).

## Cobrança (`lib/pix.ts › montarCobranca`)

```json
{
  "txid": "DEMOq8Zk3…",              // 26–35 alfanuméricos
  "calendario": { "criacao": "2026-12-01T12:00:00Z", "expiracao": 600 },
  "status": "ATIVA",
  "valor": { "original": "1000.00" },
  "chave": "DEMO-SEM-CHAVE-REAL",
  "solicitacaoPagador": "Glina DEMO · pedido GL-7F3K2"
}
```

O QR e o "copia e cola" são **propositalmente inválidos** como BR Code: `DEMONSTRACAO-SEM-VALOR|GLINA-HACKLAB|txid=…|valor=…|NAO-E-UM-PIX-REAL`.

## Webhook (`lib/servicos/webhook.ts`)

Corpo no formato do callback da API Pix:

```json
{ "pix": [ { "endToEndId": "E99999999202612011200ABCDEFGHIJK", "txid": "DEMO…", "valor": "1000.00", "horario": "2026-12-01T12:00:05Z" } ] }
```

`endToEndId`: `E` + ISPB fictício `99999999` + `AAAAMMDDHHmm` + 11 caracteres (32 no total). Devoluções simuladas usam o prefixo `D`.

### Autenticação explícita

O PSP real autentica por mTLS. No simulador a autenticação é explícita e testável:

```
x-pix-assinatura: t=<unix>,v1=<hex(HMAC-SHA256(PIX_WEBHOOK_SECRET, "<t>.<corpo bruto>"))>
```

- assinatura ausente, malformada ou que não confere → **401**;
- carimbo fora da janela de 5 minutos → **401** (impede reenvio de mensagem capturada);
- comparação em tempo constante (`timingSafeEqual`).

### Resultados possíveis (por item de `pix[]`)

| Resultado | Quando |
|---|---|
| `processado` | primeira vez, cobrança ativa, valor certo, no prazo → `PAGO` e emissão agendada |
| `repetido` | `endToEndId` já visto (inclusive após reiniciar o servidor) → devolve o estado atual |
| `vencido` | cobrança expirada → registrada e devolvida |
| `valor_divergente` | valor ≠ cobrança → `VALOR_DIVERGENTE`, devolução |
| `pagamento_extra` | outro `endToEndId` para cobrança já paga → devolvido |
| `cobranca_desconhecida` | `txid` inexistente |
| `formato_invalido` | campos ausentes ou valor fora do formato `0.00` |

Toda entrega (inclusive as recusadas) fica em `entregas_webhook`, visível no painel.

## Banco Fictício (`lib/servicos/banco-ficticio.ts`)

Ao tocar em "Pagar agora", o banco monta o evento, assina e o entrega **por HTTP real** a `/api/webhooks/pix`. As falhas do painel de caos são aplicadas aqui (duplicar, fora de ordem, forjar, valor errado, recusar). Se a chamada ao próprio domínio for bloqueada (ex.: proteção de prévia da Vercel), a entrega acontece no mesmo processo, pelo mesmo código.

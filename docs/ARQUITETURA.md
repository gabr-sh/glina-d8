# Arquitetura e decisões

Um único app Next.js 16 (TypeScript) na Vercel: telas, rotas de API, banco fictício e painel. Um contrato Solidity na Base Sepolia. Postgres (Neon em produção, PGlite em desenvolvimento e testes).

## Componentes

```mermaid
flowchart LR
  subgraph Celular
    J[Jornada /app] -->|passkey Face ID| WA[(Chaves do iCloud)]
  end
  subgraph Vercel["App Next.js (Vercel)"]
    API[Rotas de API] --> SRV[Serviços de domínio<br/>pedidos · webhook · emissão · resgates · custódia]
    SRV --> DB[(Postgres<br/>Neon / PGlite)]
    SRV --> REDE{{Adaptador de rede<br/>simulada ou Base Sepolia}}
    BF[Banco Fictício<br/>/api/banco/pagar] -->|webhook HTTP + HMAC| WH[/api/webhooks/pix/]
    WH --> SRV
    PALCO[Palco / painel ao vivo] --> API
  end
  J --> API
  REDE -->|multicall aprovarConta+emitir| C[CotaGlina.sol]
  J -->|resgate: operação da conta<br/>assinada pela passkey| BUN[/api/bundler → CDP/]
  BUN --> C
```

## Máquina de estados do pedido

```mermaid
stateDiagram-v2
  [*] --> AGUARDANDO_CONSENTIMENTO: valor escolhido
  AGUARDANDO_CONSENTIMENTO --> AGUARDANDO_PAGAMENTO: Face ID sobre o texto + KYC fictício
  AGUARDANDO_CONSENTIMENTO --> RECUSADO
  AGUARDANDO_PAGAMENTO --> PAGO: webhook autenticado, valor certo, no prazo
  AGUARDANDO_PAGAMENTO --> EXPIRADO: venceu
  AGUARDANDO_PAGAMENTO --> VALOR_DIVERGENTE: devolução simulada
  PAGO --> EMITINDO: reivindicação atômica
  EMITINDO --> CONCLUIDO: rede confirmou
  EMITINDO --> EMISSAO_PENDENTE: rede indisponível / resposta perdida
  EMISSAO_PENDENTE --> EMITINDO: nova tentativa (reconcilia antes)
  EMITINDO --> FALHA_EMISSAO: rejeitada → devolução simulada
  CONCLUIDO --> [*]
```

Cobrança, confirmação, emissão e recibo são estados separados. A tela de sucesso só existe a partir de `CONCLUIDO`, que só existe depois de a rede confirmar. Toda transição é *compare-and-set* (`UPDATE … WHERE estado = $de`) e gera um evento na trilha de auditoria (`eventos`).

## Decisões (e por quê)

| Decisão | Motivo |
|---|---|
| **Passkey como dona de conta inteligente Coinbase v1.1** (viem `toCoinbaseSmartAccount`), no nosso domínio | Sem pop-up de terceiro, sem frase de recuperação. Validado num iPhone real no Bloco 1: 7,7 s do toque à confirmação. |
| **Assinatura única na compra**, verificada no servidor | O desafio é `SHA-256(texto em português ‖ nonce do servidor)`, de uso único e com validade. Prova que *aquele* texto foi aprovado. A origem é conferida (anti-phishing). |
| **A compra não exige transação do investidor** | A emissão vai para o endereço da conta dele (que existe antes de ser implantada). O investidor só assina na rede quando decide resgatar. |
| **Aprovação + emissão numa transação** (`multicall`) e **papéis separados** no contrato | Compliance e emissão são funções distintas; o servidor recebe os dois papéis na demo, mas o contrato permite separá-los. |
| **Webhook responde já; emissão roda com `after()`** | O PSP não espera a rede. Se o processo morrer, a consulta de status (ou o painel) agenda a retomada. |
| **Idempotência em camadas** | `endToEndId` PK → trava por `txid` → reivindicação atômica → hash salvo antes de esperar (outbox) → contrato recusa `pagamentoId` repetido. Qualquer camada sozinha já impede a duplicação. |
| **SQL explícito em vez de ORM** | As garantias (UNIQUE, ON CONFLICT, travas, CAS) ficam visíveis na revisão. Mesmo SQL no Neon e no PGlite. |
| **Adaptadores trocáveis de rede** | A rede simulada espelha o contrato (PK = `PagamentoJaProcessado`); o caos decora qualquer adaptador sem forjar resultado. CI roda sem chaves. |
| **Carência configurável** | Texto do produto: 30 dias. Demo: 2 minutos, avisado na tela. |
| **Domínio fixo + tela "Abrir no Safari"** | Passkeys são presas ao domínio; navegadores embutidos (Instagram) bloqueiam a criação. |

## Segurança

- Nenhuma chave no repositório. `CDP_RPC_URL`, `EMISSOR_PRIVATE_KEY`, segredos de webhook e sessão só em variáveis da Vercel. O repasse `/api/bundler` aceita apenas métodos `eth_*`/`pm_*`.
- Sessão em cookie `httpOnly` assinado (HMAC). Chave pública da passkey no servidor; a privada nunca sai do aparelho.
- Webhook: HMAC-SHA256 com carimbo de tempo e janela de 5 minutos; comparação em tempo constante.
- Contrato: `AccessControl`, `Pausable` com motivo obrigatório e público, circulação só entre contas aprovadas.

## Fora do escopo (por prazo)

Guardiões de recuperação, limite diário, comprovante compartilhável, liquidação atômica Pix↔cota e regras de concentração/jurisdição no contrato. Ver [`CUSTODIA-E-ACESSO.md`](CUSTODIA-E-ACESSO.md).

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
  REDE -->|v2: liquidarPedido com 2 atestações<br/>v1: multicall aprovarConta+emitir| C[CotaGlina.sol]
  J -->|perdi o celular: 2 de 3 guardiões + espera| REC[GlinaRecoveryController.sol]
  REC -->|RecoveryLock durante a espera| C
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
  EMITINDO --> EMITINDO: retomada, se ficou parado mais de 45 s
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
| **Aprovação + emissão numa transação** e **papéis separados** no contrato | v2: `liquidarPedido` só emite com duas atestações EIP-712 de chaves diferentes (compliance e pagamento), sobre os termos exatos. v1 (publicado hoje): `multicall` idempotente. O servidor detecta a versão por `versao()`. |
| **Saldo segregado + devolução rastreada** (Glina Settlement) | Pix e rede não compartilham transação. O Pix fica separado até a entrega estar em bloco final; se a emissão falhar de vez, volta por uma devolução única por Pix original. |
| **Recuperação por guardiões, 2 de 3, com espera** (Glina Recovery) | Quem perde todas as chaves recupera a mesma conta. A Glina sozinha não chega ao quórum, as cotas ficam bloqueadas na espera e qualquer chave da conta cancela. O controlador não sabe transferir nem resgatar. |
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

## Caminho para produção

Hoje o pagamento é simulado por um serviço nosso, como o edital pede. Em produção, ele seria trocado por dois serviços contratados, sem mudar o resto do sistema.

**Recebimento do Pix (PSP).** A cobrança e o aviso de pagamento já seguem a API Pix do Banco Central (`cob` e webhook `POST /pix` com `endToEndId`). Trocar o banco fictício por um PSP real muda o endereço e as credenciais, não o formato.

**Pix por biometria (iniciador de pagamento).** Para a pessoa não sair do app, a Glina contrataria um iniciador de pagamento autorizado pelo Banco Central (por exemplo Belvo, Pluggy ou Iniciador) que ofereça a Jornada Sem Redirecionamento do Open Finance. Na primeira compra, a pessoa vai uma vez ao app do banco para autorizar; nas seguintes, confirma só com a biometria do celular. A Jornada Sem Redirecionamento é obrigatória para os bancos do Pix desde 2 de janeiro de 2026 ([Finsiders Brasil](https://finsidersbrasil.com.br/pagamentos/pagamento-por-pix-via-open-finance-entra-em-nova-fase-vai-pegar)), então os 60 segundos não dependem de algo que ainda vá existir. A tela "Conectar à Glina" e a confirmação no banco de teste simulam exatamente esse fluxo (`components/jornada/BancoFicticio.tsx`, `POST /api/banco/conectar`). Com escala, a Glina poderia se tornar ela mesma iniciadora; hoje, contratar um iniciador já autorizado é o caminho rápido.

**O que não muda.** A proteção contra emissão duplicada é a mesma: o `endToEndId` como chave única, a trava por cobrança e a recusa do pagamento repetido no contrato. Um Pix extra para a mesma cobrança continua sendo devolvido.

**Outras peças simuladas.** O cadastro (hoje toda conta é aprovada) passaria a um fornecedor de verificação de identidade. A custódia simulada viraria a conta do custodiante, com o mesmo verificador de eventos do contrato. A rede de teste daria lugar à rede principal, com o contrato auditado.

## Fora do escopo (por prazo)

Limite diário, comprovante compartilhável e regras de concentração/jurisdição no contrato. Guardiões de recuperação e liquidação atômica foram implementados depois; o funcionamento está em [`CONTEXTO-RECOVERY-E-SETTLEMENT.md`](CONTEXTO-RECOVERY-E-SETTLEMENT.md). Os contratos v2 ainda não estão publicados na Base Sepolia: até lá, a produção usa o v1 e as duas aparecem como animação no "Tente quebrar".

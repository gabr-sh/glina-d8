# Do Pix à cota em 60 segundos

> **A engrenagem é nossa. O volante é seu.**
> Hacklab Glina 2026 · Desafio 08 · nível difícil

**Demo:** https://glina-d8.vercel.app — abra no computador, aponte a câmera do celular para o QR e faça a jornada. A tela do computador mostra, ao vivo, o banco fictício, a máquina de estados e o painel de caos.
**Vídeo (jornada cronometrada + pitch):** _link em breve_ · Dados, pagamentos e cotas **fictícios**, rede de teste.

> **Primeira vez aqui, ou não é da área de cripto?** Leia antes o [guia sem jargão](docs/ENTENDA-O-PROJETO.md) (5 minutos): ele explica cota, registro público, passkey, webhook e idempotência com analogias do dia a dia.

---

## O problema, numa frase

Para a cota ser de verdade do investidor, ele precisa controlar uma conta e assinar. Mas a pessoa de 55 anos, com iPhone, que nunca usou cripto, desiste no primeiro "guarde estas 12 palavras".

## A nossa resposta: fricção assimétrica

**Invisível quando ajuda. Visível quando importa.**

| Compra: a tecnologia some | Resgate: a decisão aparece de propósito |
|---|---|
| Entra com o rosto (passkey). Sem senha, sem lista de palavras. | A Lina interrompe e explica, em português, o que está sendo autorizado. |
| A passkey é dona de uma **conta inteligente** que já tem endereço antes de existir na rede. | Só a conta do investidor consegue pedir o resgate: a Glina não tem como fazer por ele. |
| **Uma** confirmação com Face ID sobre o texto exato do pedido, verificada no servidor. | A taxa de rede é patrocinada; a assinatura é dele. |
| Pix → webhook autenticado e **idempotente** → aprovação + emissão numa transação. | A **custódia** só paga depois de validar o registro público, item por item, com trilha de auditoria. |
| Recibo com cronômetro e link para conferir no registro público. | Carência visível ("faltam 1 min 32 s"); intervenção só por ordem regulatória, sempre pública. |

## O que dá para testar agora

1. **A jornada no próprio celular** (QR na página inicial): rosto ou digital → valor (a partir de R$ 500) → prévia de custos → confirmação → Pix no banco de teste, que simula o Pix por biometria do Open Finance → recibo. Medimos do primeiro toque até o recibo.
2. **"Tente quebrar", dentro de "Por dentro"**: a prova de que o sistema se defende.
   - Escolha uma falha: webhook duplicado, fora de ordem ou forjado, valor divergente, pagamento recusado, cobrança vencendo em 20 s, rede indisponível, queda depois do envio ou transação rejeitada.
   - Toque em **Simular falha ao vivo**: a falha é ligada de verdade no servidor, só na sua sessão, e o celular emulado compra sozinho pelo app real (só os toques são automáticos). Prefere tocar você? Ligue **Ligar a falha e fazer eu mesmo**.
   - Veja o diagrama acender com o que o servidor registrou, e abra **Ver dados crus** para conferir o JSON.
   - Em **Nível difícil** ficam "Perdi o celular" (ensaio com dois celulares) e "Liquidação atômica". Nesta publicação, sem os contratos v2 na rede, os dois aparecem como animação; rodando local, são ao vivo.
3. **O resgate**: no *Início*, depois da carência (2 min na demo; 30 dias no texto do produto).
4. **Perdi o celular**: em *E se eu perder o celular?*, toque em **Criar meu kit** (QR para imprimir ou salvar em PDF, PIN opcional). Num celular novo, a câmera lê o QR, o kit abre o pedido, a Verificação Glina confirma e, depois da espera, a chave nova entra: mesma conta, mesmas cotas.
5. **O exemplo do guia, à risca**: ligue "Exemplo do guia" no painel → R$ 100 viram 10 cotas; repetir o evento não emite mais 10.

Sem Face ID no computador? Na página inicial, a seção **"Por dentro"** abre o app num celular emulado, ao lado do diagrama ao vivo. Lá, toque em **"Testar com e-mail"**: qualquer e-mail serve (pode ser inventado, nada é enviado) e o mesmo e-mail volta à mesma conta neste navegador. A tela explica por que o padrão é o rosto ou a digital.

## Garantias, cada uma com teste

| Exigência | Como garantimos | Onde está o teste |
|---|---|---|
| O mesmo pagamento nunca emite duas vezes | Cinco camadas: o identificador do Pix é único no banco, trava por cobrança, uma emissão por pedido e **o contrato recusa o mesmo pagamento** | `tests/unit/jornada-e-falhas.test.ts`, `contracts/test/CotaGlina.ts` |
| Duas confirmações simultâneas / 10 em rajada | Uma emissão, um recibo lógico | "duas confirmações simultâneas…", "dez entregas simultâneas…" |
| Repetir depois de reiniciar o servidor | Nada depende de memória: o banco é a fonte da verdade | "repete o webhook depois de reiniciar o servidor" |
| Rede caiu depois do envio | Hash salvo antes da confirmação (outbox) → reconcilia antes de tentar de novo | "emissão enviada e a rede caiu…" |
| Webhook falso, vencido, valor incorreto, rede indisponível, transação rejeitada | Cada caso tem estado próprio; **nenhum vira sucesso silencioso** | `docs/TESTES-DE-FALHA.md` |
| Sem termos técnicos | Linter anti-jargão no build + teste de navegador que lê o texto renderizado | `scripts/linter-jargao.mjs`, `tests/e2e/jornada.spec.ts` |
| Mensagem em português antes de qualquer assinatura | O desafio assinado é `SHA-256(texto exibido ‖ número único do servidor)` | `lib/autenticacao.ts` |
| Perder o celular não é perder as cotas, e a Glina nunca recupera sozinha | O kit de emergência abre o pedido e a Glina só confirma; espera com as cotas bloqueadas, que o dono pode cancelar; a chave nova entra e a perdida sai na mesma transação | `tests/unit/recuperacao.test.ts`, `contracts/test/GlinaRecovery.ts`, `tests/e2e/recuperacao.spec.ts` |
| Pix recebido só vira receita com as cotas entregues | Duas confirmações independentes (cadastro e pagamento) numa transação só; o dinheiro fica separado e volta, rastreado, se a entrega falhar | `tests/unit/liquidacao.test.ts`, `contracts/test/CotaGlina.ts` |

Resultado atual: **25 testes de contrato, 73 de backend e 23 de navegador passando** (CI em `.github/workflows/ci.yml`).

## Arquitetura em 30 segundos

A compra, do toque ao recibo: o Face ID autoriza o texto exato, o banco avisa que o Pix caiu, o servidor grava o pagamento uma única vez e só então registra as cotas na rede. O recibo aparece quando a rede confirma, nunca antes.

```mermaid
sequenceDiagram
    autonumber
    actor P as Investidor (iPhone)
    participant A as App Glina (Next.js)
    participant DB as Postgres
    participant B as Banco Fictício (PSP)
    participant R as Rede (CotaGlina)
    P->>A: Face ID cria a passkey (dona da conta inteligente)
    P->>A: valor → prévia → confirma o texto com Face ID
    A->>A: verifica a assinatura sobre o texto exato
    A->>DB: pedido AGUARDANDO_PAGAMENTO + cobrança (txid)
    P->>B: paga o Pix
    B->>A: webhook assinado (HMAC) com endToEndId
    A->>DB: endToEndId único + trava por txid → PAGO
    A-->>B: 200 imediato
    A->>R: (after) reconcilia → multicall(aprovarConta, emitir)
    R-->>A: confirmado → CONCLUIDO
    A->>P: recibo + cronômetro + link do registro público
```

Detalhes: [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).

## Perdi o celular em 30 segundos

O caso mais comum (trocar de iPhone com a mesma conta Apple) não precisa de nada: a passkey vem junto pelo iCloud. Este fluxo é para o pior caso, quando a pessoa perde o celular **e** a conta Apple ou Google. A regra é simples: **duas partes independentes, e uma delas é sempre o investidor**. O kit de emergência abre o pedido; a Glina só confirma. Ninguém, nem a Glina, consegue mover as cotas.

```mermaid
sequenceDiagram
    autonumber
    actor A as Celular antigo
    actor N as Celular novo
    participant App as App Glina (Next.js)
    participant DB as Postgres
    participant C as Controlador de recuperação
    participant R as Rede (CotaGlina)
    Note over A,App: Antes, com o celular na mão
    A->>App: Criar meu kit (autorizado pela chave do próprio celular)
    App->>C: guardiões da conta: kit + Verificação Glina
    App-->>A: folha com QR, impressa ou em PDF (a Glina não guarda cópia)
    Note over N,App: Perdeu o celular e a conta Apple ou Google
    N->>N: a câmera lê o QR e abre o kit (pede o PIN, se houver)
    N->>App: chave nova + kit assina os termos exatos + prova de que a chave nova funciona
    App->>DB: pedido AGUARDANDO_APROVACOES (1 aprovação: o kit)
    App-->>A: aviso ao titular: Não fui eu cancela
    N->>App: Verificação Glina confere a identidade
    App->>C: 2ª aprovação, quórum atingido
    C->>R: RecoveryLock: cotas bloqueadas durante a espera
    Note over C: espera obrigatória (72 h no produto, 2 min na demo)
    alt o dono ainda tem o celular antigo e não foi ele
        A->>C: cancelar: nada muda e as cotas são liberadas
    else a espera terminou
        App->>C: executar
        C->>C: a chave nova entra e a perdida sai, na mesma transação
        C->>R: cotas desbloqueadas
        App-->>N: acesso restaurado: mesma conta, mesmas cotas
        App-->>A: a sessão do celular perdido deixa de valer
    end
```

| Quem | Pode | Não pode |
|---|---|---|
| Kit de emergência (do investidor) | abrir o pedido de recuperação | trocar a chave sozinho |
| Verificação Glina | confirmar um pedido que o kit abriu | abrir pedido ou recuperar sozinha |
| Qualquer chave que ainda funcione | cancelar durante a espera | — |
| Controlador de recuperação | trocar uma chave por outra | transferir, resgatar ou fazer qualquer outra chamada |

Detalhes: [`docs/CONTEXTO-RECOVERY-E-SETTLEMENT.md`](docs/CONTEXTO-RECOVERY-E-SETTLEMENT.md).

## Rodando localmente

```bash
npm install
npm run dev            # http://localhost:3000  (banco PGlite em .data/, rede simulada)
npm run verificar      # lint + anti-jargão + tipos + backend + contrato
npm run build && npm run test:e2e   # navegador com Face ID virtual
```

Sem nenhuma chave, tudo roda: banco Postgres embutido (PGlite) e **rede simulada** que espelha as regras do contrato. Com as variáveis de [`docs/IMPLANTACAO.md`](docs/IMPLANTACAO.md), o mesmo código usa Neon e a **Base Sepolia**.

## Mapa do repositório

```
app/                 páginas e rotas de API (Next.js 16)
  app/               jornada do investidor (compra, minhas cotas, perda de acesso)
  api/webhooks/pix   webhook Pix · api/banco/pagar  banco fictício · api/painel  painel e caos
components/          Lina, jornada, palco (página do projeto)
lib/                 domínio: estados, pix, dinheiro, autenticação, rede, serviços
contracts/           CotaGlina.sol + testes Hardhat + script de publicação
tests/unit|e2e       Vitest (PGlite real) e Playwright (autenticador virtual)
docs/                arquitetura, falhas, Pix, custódia, medição, usabilidade, IA
```

## Documentação

- [Entenda o projeto (sem jargão, para quem chegou agora)](docs/ENTENDA-O-PROJETO.md)
- [Plano de excelência e status](docs/PLANO-DE-EXCELENCIA.md)
- [Arquitetura e decisões](docs/ARQUITETURA.md)
- [Testes de falha (matriz completa)](docs/TESTES-DE-FALHA.md)
- [Pix simulado e autenticação do webhook](docs/PIX-SIMULADO.md)
- [Custódia, perda de acesso e o que é atômico](docs/CUSTODIA-E-ACESSO.md)
- [Perdi o celular e liquidação atômica: como funcionam](docs/CONTEXTO-RECOVERY-E-SETTLEMENT.md) · [desenho e publicação](docs/glina-recovery-settlement.md)
- [Como medimos os 60 segundos](docs/MEDICAO-60S.md)
- [Estudo de usabilidade (protocolo e resultados)](docs/ESTUDO-DE-USABILIDADE.md)
- [Implantação (Vercel, Neon, Base Sepolia, CDP)](docs/IMPLANTACAO.md)
- [Roteiro do vídeo pitch](docs/video/ROTEIRO-VIDEO.md) · [mockup da apresentação](docs/video/apresentacao.html)
- [Declaração de uso de IA](docs/USO-DE-IA.md)

## Componentes de terceiros e licenças

| Componente | Para que usamos | Licença |
|---|---|---|
| Next.js 16 e React 19 | aplicação web e rotas de API | MIT |
| viem e ox | conta inteligente, verificação da assinatura da passkey, chamadas à rede de teste | MIT |
| PGlite | Postgres embutido (testes e modo local, sem chaves) | Apache-2.0 |
| @neondatabase/serverless | Postgres em produção (Neon) | MIT |
| qrcode | QR do Pix simulado | MIT |
| Tailwind CSS 4 | estilos | MIT |
| Poppins, Newsreader e Saira (pacotes Fontsource) | fontes, servidas pelo próprio app (o build não depende do Google Fonts) | OFL-1.1 |
| OpenZeppelin Contracts 5 (`ERC20`, `AccessControl`, `Pausable`, `Multicall`) | base do contrato `CotaGlina` | MIT |
| Hardhat 3, Vitest, Playwright, ESLint, TypeScript | testes, checagens e build | MIT / Apache-2.0 |
| Lina (kit oficial do Hacklab Glina) | mascote nas telas; poses convertidas para WebP sem mudar proporções nem cores | uso livre previsto no edital |

Serviços externos, usados sem copiar código: Vercel (hospedagem), Neon (banco), Coinbase Developer Platform (envio de operações e gás patrocinado na Base Sepolia), o contrato de conta inteligente da Coinbase (v1.1) já publicado na rede de teste e o YouTube em modo sem cookies (vídeos do estudo no palco). A lista completa de dependências, com versão e licença de cada uma, está em `package-lock.json` e `contracts/package-lock.json`.

## Limites honestos

- **Pix e rede não compartilham uma transação.** O que é atômico está delimitado em [`docs/CUSTODIA-E-ACESSO.md`](docs/CUSTODIA-E-ACESSO.md); o resto é reconciliado.
- **Recuperação sem a conta Apple** (kit de emergência + Verificação Glina) e **liquidação atômica** estão implementadas e testadas na rede simulada, mas os contratos v2 ainda não estão publicados na Base Sepolia. Nessa publicação, "Perdi meu celular" avisa que ainda não está disponível, e o painel mostra a animação. Detalhes em [`docs/CONTEXTO-RECOVERY-E-SETTLEMENT.md`](docs/CONTEXTO-RECOVERY-E-SETTLEMENT.md).
- **Verificação de identidade simulada** na recuperação: na demonstração, um botão; no produto, prova de vida com documento. O limite diário ficou fora do escopo.
- KYC, banco, PSP e custódia são **simulados**. O QR Pix é propositalmente inválido.
- **Acesso por e-mail é só para teste.** Nada é enviado ao endereço e a chave que assina fica no navegador. Por isso o mesmo e-mail em outro aparelho vira outra conta: o servidor nunca guarda a chave privada. No produto, o padrão continua sendo o rosto ou a digital.
- **Pagamento simulado.** Os 60 s medidos usam o Pix por biometria (Jornada Sem Redirecionamento do Open Finance), simulado pelo nosso banco de teste. O caminho para produção (PSP + iniciador de pagamento autorizado) está em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md#caminho-para-produção).

## Equipe

**Equipe Supernova:** Gabriel Borges e Pedro Miranda · Hacklab Glina 2026.

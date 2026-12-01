# Plano de excelência — D-8

*Atualizado em 01/12/2026. Entrega: sexta, 04/12, até as 20h (prazo oficial 23h59).*

A nota soma cinco critérios de 0 a 20. **Relevância ou Validação abaixo de 12 elimina.** O desempate começa por Impacto. Este plano liga cada critério a evidências concretas no produto, e lista o que falta, com responsável.

## 1. Estratégia por critério

| Critério | O que a banca precisa ver | Evidência no projeto | Status |
|---|---|---|---|
| **Relevância** (corte 12) | Resolve exatamente o enunciado, no nível difícil | Passkey + conta inteligente + gás patrocinado; webhook idempotente; emissão em rede de teste; mensagem em português; recibo; falhas testadas; custódia verificada | ✅ código · ⏳ contrato na Base Sepolia |
| **Validação** (corte 12) | Prova de que funciona e de que pessoas reais conseguem usar | 51 testes automatizados no CI; placar ao vivo (mediana, p90, % ≤ 60 s, duplicadas = 0); painel de caos operável pela banca; **estudo com 5 pessoas da persona** | ✅ testes · ⏳ estudo (qua/qui) |
| **Impacto** (1º desempate) | Por que isso muda o negócio da Glina | Remove o abandono do 1º passo; o mesmo motor serve a qualquer ativo tokenizado; custódia verificável reduz risco operacional | ⏳ números do estudo no pitch |
| **Criatividade** | Algo que ninguém mais fez | Fricção assimétrica como princípio; a banca faz a jornada no próprio celular enquanto o telão mostra o "por trás"; painel "Tente quebrar"; linter que reprova jargão | ✅ |
| **Apresentação** | Clareza em 3 minutos | Vídeo com cronômetro na tela; roteiro em `ROTEIRO-PITCH.md`; README com tabela de garantias | ⏳ gravação (sex) |

## 2. O que já está pronto (branch `feat/jornada-completa`)

- **Contrato `CotaGlina`** (Solidity 0.8.28, OpenZeppelin 5): idempotência por `pagamentoId`, papéis separados, multicall, carência, resgate só pelo cotista, pausa regulatória com motivo público. 8 testes, incluindo duas emissões concorrentes no mesmo bloco.
- **Backend**: máquina de estados explícita, webhook com HMAC e janela de tempo, `endToEndId` único, trava por cobrança, reivindicação atômica, outbox do hash, reconciliação, devolução simulada, custódia com 6 verificações e pagamento único. 33 testes com Postgres real (PGlite).
- **Front**: jornada mobile-first para a persona (fonte grande, botões de 60 px, uma decisão por tela), Lina, recibo público, "registro público" da rede simulada, tela "Abrir no Safari", modo sem biometria, página "E se eu perder o celular?".
- **Palco**: QR com sessão, máquina de estados ao vivo, webhooks recebidos, painel de caos, linha do tempo, placar geral.
- **Qualidade**: linter anti-jargão no `build`; 10 testes de navegador com autenticador virtual (WebAuthn real); CI no GitHub Actions.

## 3. O que falta — por pessoa e por dia

### Gabriel (dono do repositório e da Vercel)
- [ ] **Hoje:** revisar e fazer merge do PR `feat/jornada-completa` com **"Create a merge commit"**.
- [ ] **Hoje:** Vercel → Marketplace → **Neon** (1 clique; cria `DATABASE_URL`). Sem isso, a produção roda com banco em memória por instância.
- [ ] **Hoje:** definir `PIX_WEBHOOK_SECRET` e `SESSAO_SECRET` na Vercel (valores aleatórios).
- [ ] **Hoje/qua:** publicar o contrato (`docs/IMPLANTACAO.md` §3), definir `COTA_GLINA_ADDRESS`, `COTA_GLINA_BLOCO_INICIAL`, `EMISSOR_PRIVATE_KEY`; adicionar o contrato à allowlist do CDP Paymaster (função `solicitarResgate`).
- [ ] **Qua:** aumentar o limite global de gás no CDP para ~US$ 10.
- [ ] **Qua:** colocar os PNGs oficiais da Lina em `public/lina/` (`ola`, `explicando`, `pensando`, `comemorando`, `alerta`, `prancheta`).
- [ ] **Qui:** reproduzir no iPhone a primeira compra do zero (o erro da 1ª tentativa de 00:30 do Bloco 1) já com o app novo.

### Parceiro(a)
- [ ] **Qua (noite):** rodada 1 do estudo com 2 pessoas (protocolo em `ESTUDO-DE-USABILIDADE.md`); anotar travas.
- [ ] **Qui:** corrigir as travas encontradas; **rodada 2** com 3 pessoas na versão final.
- [ ] **Sex:** consolidar números (conclusão sem ajuda, mediana, p90, erros, palavras não entendidas) no doc e no pitch.

### Os dois
- [ ] **Sex manhã:** gravar o vídeo (roteiro pronto), com cronômetro visível e a jornada real no iPhone.
- [ ] **Sex até 20h:** checklist eliminatório (abaixo) e envio com selo "Projeto enviado".

## 4. Checklist eliminatório (conferir na sexta)

- [ ] Demo abre no navegador **sem download, instalação ou cadastro** (testar em aba anônima, no iPhone e num PC sem Windows Hello).
- [ ] Todos os links públicos: demo, repositório, vídeo (pode ser não listado, **nunca privado**).
- [ ] Repositório **público**, depois de conferir que não há chave: `git log -p | grep -iE "private|secret|cdp|0x[0-9a-f]{64}"`.
- [ ] Documentação técnica (este diretório + README).
- [ ] Declaração de uso de IA (`USO-DE-IA.md`).
- [ ] Vídeo ≤ 3 min.
- [ ] Selo "Projeto enviado" na plataforma.

## 5. Riscos e planos B

| Risco | Plano B já implementado |
|---|---|
| Rede de teste lenta ou fora no dia | `MODO_REDE=simulada` (mesmas regras do contrato); o placar e o recibo deixam claro qual rede está em uso |
| CDP Paymaster sem saldo/allowlist | Pimlico como bundler alternativo (trocar `CDP_RPC_URL`); a compra não depende do paymaster, só o resgate |
| Avaliador sem Face ID | Fluxo pelo celular via QR; modo sem biometria rotulado |
| Avaliador abre pelo Instagram | Tela "Abrir no Safari" com instrução e botão de copiar |
| Banco em memória na Vercel | Neon via Marketplace (1 clique); o app avisa no placar quando está efêmero |

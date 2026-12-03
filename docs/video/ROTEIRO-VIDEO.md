# Vídeo pitch: especificações e roteiro

O mockup visual deste roteiro está em [`apresentacao.html`](apresentacao.html): abra o arquivo no navegador, use as setas para passar as cenas, **N** para ver a fala e **G** para a visão geral. Cada cena já tem o espaço do print. Basta salvar a imagem em `docs/video/prints/` com o nome indicado e ela aparece sozinha.

## 1. O que é exigido (enunciado, guia e regulamento)

| Exigência | Fonte | Como cumprimos |
|---|---|---|
| **Até 3 minutos** | Regulamento | Meta de 2:50, com 10 s de folga. Passou de 3:00, corta. |
| **Link público** (pode ser não listado, nunca privado) | Checklist eliminatório | YouTube **não listado**. Teste o link numa aba anônima antes de enviar. |
| **Jornada cronometrada em vídeo** | Enunciado | Cena 4 em **tempo real, sem cortes**, com o cronômetro do app e o do palco visíveis. |
| **Início e fim da medição definidos**, para o vídeo ser verificável | Guia | Falar e escrever na tela: "começa no toque em *Criar meu acesso* e termina quando a rede confirma" (a abertura e os slides ficam fora) (ver `docs/MEDICAO-60S.md`). |
| Mostrar **onde a tecnologia fica invisível e onde há decisão consciente** (assinar um resgate) | Enunciado | Cena 4 (invisível) contra cena 7 (resgate consciente). É a "fricção assimétrica". |
| Recibo com o que foi pago, quantas cotas e **onde conferir** | Enunciado | Cenas 5 e 6: recibo e registro público na Base Sepolia. |
| Testes de falha (não confirmado, rede indisponível, webhook repetido) | Enunciado | Cena 6 (painel "Tente quebrar"); o resto fica no repositório. |
| Nunca mostrar frase de recuperação, gás nem "blockchain" **nas telas do usuário** | Enunciado | A narração também evita esses termos, exceto na cena do problema, onde eles aparecem riscados. |

**Não é exigido:** aparecer em vídeo, ter mais de uma pessoa falando, ter legenda ou usar inglês.

**Recomendo assim:**
- **Voz:** uma pessoa narra o vídeo inteiro (fica mais claro).
- **Rosto:** é opcional. Se quiserem, apareçam só na abertura (cerca de 5 s) e no fim, numa janela pequena no canto. Isso passa confiança sem gastar tempo.
- **Legendas embutidas:** a banca pode assistir sem som. O CapCut gera legendas automáticas em português, mas revise palavra por palavra.
- **Pessoas do estudo:** só aparecem com a autorização assinada (modelo em `ESTUDO-DE-USABILIDADE.md`). Prefira mostrar só a tela e as mãos, sem nome.

## 2. Formato técnico

- **Resolução:** 1920×1080 (16:9), 30 fps, em MP4.
- **Montagem da cena da jornada:** à esquerda, o iPhone em pé, gravado pela gravação de tela nativa do iOS; à direita, o palco no computador, gravado com OBS ou com Win+Alt+R. Os dois clipes são sincronizados por um "clap", que é tocar "Criar meu acesso com Face ID" no momento em que o palco já está gravando.
- **Edição:** CapCut (grátis) ou DaVinci Resolve. As cartelas de texto saem do próprio `apresentacao.html` em tela cheia (F11), com print ou gravação.
- **Áudio:** fone com microfone, num cômodo silencioso. Gravem a narração **depois**, por cima da edição. É mais fácil acertar o tempo assim.
- **Ritmo da fala:** o roteiro abaixo tem cerca de 380 palavras, o que dá uns 2:40 em ritmo calmo.

## 3. Roteiro cena a cena

**Legenda:** ⏱ = tempo da cena · 🎥 = imagem · 🗣 = fala · 📝 = texto na tela · 📸 = print necessário

### Cena 1: Gancho (0:00–0:12)
- 🎥 Cartela escura com a pergunta. Se quiserem, rosto de quem fala no canto.
- 🗣 "Como fazer alguém de 55 anos, que nunca usou cripto, investir no exterior com Pix e receber a cota em menos de um minuto?"
- 📝 "Do Pix à cota em 60 segundos"

### Cena 2: O problema (0:12–0:24)
- 🎥 Cartela com "12 palavras secretas", "taxa de gás" e "carteira MetaMask" sendo riscadas, uma por uma.
- 🗣 "Para a cota ser dela de verdade, ela precisa controlar uma conta. Mas hoje isso significa guardar doze palavras, pagar gás e instalar carteira. É aí que ela desiste."

### Cena 3: A ideia (0:24–0:34)
- 🎥 Cartela com o slogan.
- 🗣 "Nossa resposta é a fricção assimétrica: a engrenagem é nossa, o volante é seu. A tecnologia fica invisível quando ajuda e aparece quando importa."

### Cena 4: Jornada cronometrada, sem cortes (0:34–1:14)
- 🎥 Tela dividida: iPhone à esquerda e palco à direita, com o cronômetro grande na tela.
- 📝 "Tempo real · sem cortes · começa no toque e termina na confirmação da rede"
- 🗣 Fala curta, acompanhando a ação:
  - "Três telas de boas-vindas explicam o essencial. O cronômetro começa agora: toco em Criar meu acesso e o rosto cria meu acesso. Não tem senha nem palavra secreta."
  - "Escolho mil reais e vejo exatamente quanto vou receber, com o câmbio e as taxas."
  - "Antes de assinar, leio em português o que estou autorizando e confirmo com o rosto."
  - "Pago o Pix…" (à direita, o webhook chega e os estados mudam) "…e pronto."
- 📸 `04a-inicio.png`, `04b-valor.png`, `04c-confirmar.png`, `04d-pix.png`, `04e-palco.png`

### Cena 5: Recibo (1:14–1:26)
- 🎥 Zoom no recibo, que mostra a duração.
- 🗣 "**XX segundos.** O recibo diz o que paguei, quantas cotas recebi e onde conferir. Esse registro é público e qualquer pessoa pode verificar."
- 🎥 Toque em "Conferir registro", que abre a página pública da transação.
- 📸 `05a-recibo.png`, `05b-registro.png`

### Cena 6: Tente quebrar (1:26–1:52)
- 🎥 Palco com o painel "Tente quebrar". A gravação pode ser acelerada em 2×, com o selo "acelerado".
- 🗣 "A banca pode tentar quebrar. Mando o mesmo pagamento duas vezes: o sistema emite uma vez só. Derrubo a rede: o app avisa que o dinheiro está protegido e termina sozinho quando ela volta. Nenhuma falha vira sucesso silencioso."
- 📸 `06a-caos.png`, `06b-duplicado.png`, `06c-rede-caiu.png`

### Cena 7: Resgate, a decisão consciente (1:52–2:20)
- 🎥 iPhone em Minhas cotas → Resgatar. A Lina interrompe, aparece o texto em português e o Face ID, e depois o checklist da custódia.
- 📝 "Carência de 2 min na demo (30 dias no produto real) · corte"
- 🗣 "No resgate é o contrário: a tecnologia aparece de propósito. A Lina explica o que estou autorizando. Só eu posso resgatar; nem a Glina consegue. E o dinheiro só sai depois que a custódia confere o registro público, em seis verificações."
- 📸 `07a-lina.png`, `07b-texto-resgate.png`, `07c-custodia.png`

### Cena 8: Validação (2:20–2:38)
- 🎥 Números grandes na tela (cartela) e depois o placar ao vivo.
- 🗣 "Testamos com cinco pessoas do perfil: **X de 5** concluíram sem ajuda, com mediana de **Y segundos**. Onde elas travaram, mudamos. Por trás disso há 51 testes automatizados e zero emissões duplicadas."
- 📸 `08a-placar.png`. Se houver autorização, `08b-estudo.png` (só tela e mãos).

### Cena 9: Impacto e convite (2:38–2:50)
- 🎥 Cartela com o QR e o link.
- 🗣 "O mesmo motor serve para qualquer ativo da Glina. Aponte a câmera e faça você mesmo: do Pix à cota em menos de 60 segundos."
- 📝 `glina-d8.vercel.app` · QR

## 4. Lista de prints (para o vídeo e para a apresentação final)

Salve em `docs/video/prints/`, em PNG. Para os prints do iPhone, use botão lateral + volume. Para os do computador, use Win+Shift+S.

| Arquivo | O que capturar |
|---|---|
| `04a-inicio.png` | iPhone: abertura (logo da Glina e "Experimentar agora") e o slide 1 com a Lina |
| `04b-valor.png` | iPhone: valor de R$ 1.000 com a prévia de custos |
| `04c-confirmar.png` | iPhone: texto em português antes do Face ID |
| `04d-pix.png` | iPhone: cobrança Pix (QR de demonstração) |
| `04e-palco.png` | Computador: palco durante a jornada (estados + banco fictício) |
| `05a-recibo.png` | iPhone: recibo com a duração em destaque |
| `05b-registro.png` | iPhone ou computador: página pública do registro |
| `06a-caos.png` | Computador: painel "Tente quebrar" |
| `06b-duplicado.png` | Computador: webhook duplicado → uma emissão só |
| `06c-rede-caiu.png` | iPhone: mensagem de "dinheiro protegido" com a rede fora |
| `07a-lina.png` | iPhone: a Lina interrompendo o resgate |
| `07b-texto-resgate.png` | iPhone: texto do resgate antes do Face ID |
| `07c-custodia.png` | iPhone ou computador: checklist da custódia |
| `08a-placar.png` | Computador: placar (mediana, p90, % ≤ 60 s, duplicadas = 0) |
| `08b-estudo.png` | Opcional: foto do teste com uma pessoa (só com autorização) |

## 5. Checklist da gravação

- [ ] Produção com Neon e contrato publicado (`/api/config` mostrando `base-sepolia`).
- [ ] Painel de caos **desligado** antes da jornada principal.
- [ ] iPhone em **aba anônima** (primeira compra do zero), Não Perturbe ligado, brilho alto, Wi-Fi estável.
- [ ] Nenhuma chave, `.env` ou URL do CDP aparecendo na tela do computador (feche o VS Code e o terminal).
- [ ] Ensaiar 3 vezes e usar a melhor tomada **real**. Não acelerar nem cortar a cena 4.
- [ ] Trocar **XX**, **X** e **Y** pelos números reais (recibo e estudo). Se o resultado não for bom, dizer a verdade.
- [ ] Exportar, conferir que tem **≤ 3:00**, subir no YouTube como **não listado** e testar o link em aba anônima.
- [ ] Colocar o link do vídeo no README e no formulário de envio.

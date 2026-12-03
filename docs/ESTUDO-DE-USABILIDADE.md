# Estudo de usabilidade

**Objetivo:** mostrar que pessoas do perfil da persona (≈55 anos, iPhone, nunca usaram cripto) completam a compra sozinhas em menos de 60 s e entendem o que têm e quem controla.

## Protocolo (igual para todos)

1. Registrar o perfil de forma anônima: `P1, 57 anos, iPhone 13, nunca usou cripto`.
2. Colher **autorização escrita de uso de imagem e voz** (LGPD) — modelo abaixo.
3. Abrir `https://glina-d8.vercel.app/app` no Safari do celular da pessoa (ou do time).
4. Tarefa, sempre com as mesmas palavras: **"Você tem R$ 1.000 para investir no exterior por este app. Pode começar."**
5. Não ajudar. Pedir que pense em voz alta. Gravar a tela.
6. Se travar por **mais de 30 s**, anotar o ponto exato e só então ajudar (conta como "com ajuda").
7. Depois: **"Agora resgate metade."** (com a carência de 2 min, conversar enquanto espera.)
8. Perguntas finais:
   - "O que você tem agora?"
   - "Quem pode mexer nas suas cotas?"
   - "Teve alguma palavra que você não entendeu?"

Rodada 1 (quarta, 2 pessoas): protótipo. Rodada 2 (quinta, 3 pessoas): versão final, depois de corrigir as travas da rodada 1.

## Planilha de resultados

| Pessoa | Rodada | Perfil | Concluiu sem ajuda? | Tempo da compra (s) | Onde travou | Entendeu "o que tem"? | Entendeu "quem controla"? | Palavras não entendidas | Resgate ok? |
|---|---|---|---|---|---|---|---|---|---|
| P1 | 1 | | | | | | | | |
| P2 | 1 | | | | | | | | |
| P3 | 2 | | | | | | | | |
| P4 | 2 | | | | | | | | |
| P5 | 2 | | | | | | | | |

## Resumo (preencher na sexta)

- Taxa de conclusão sem ajuda: _x/5_
- Tempo da compra: mediana _x_ s · p90 _x_ s
- Erros e fracassos (relatar abertamente): _…_
- O que mudou entre as rodadas: _…_

## Publicar no palco ("Testado com pessoas")

A página do projeto tem uma seção que mostra cada participante: o vídeo da jornada, o perfil, o resultado e as respostas às três perguntas, com o link para o recibo daquela compra. Ela fica escondida enquanto não houver participantes.

1. **Gravação.** No iPhone da pessoa, gravação de tela com o microfone ligado (Central de Controle → tocar e segurar o botão de gravar → Microfone → Iniciar Gravação), começando antes de abrir o link. Em paralelo, um segundo celular filma por cima do ombro (mãos e tela, sem rosto).
2. **Edição.** A gravação de tela é a imagem principal; as mãos ficam numa janela no canto. Sincronize pelo primeiro toque, corte pausas longas e acelere as esperas com o aviso "trecho acelerado". O cronômetro do app continua mostrando o tempo real. Duração final: 30 a 60 s.
3. **Hospedagem.** YouTube "não listado" (o edital aceita; nunca "privado").
4. **Dados.** Copie o modelo de `data/estudo.exemplo.json` para `data/estudo.json`, um bloco por pessoa: código (P1, P2…), primeiro nome só com autorização, idade, celular, perfil, rodada, tempo da compra (o do recibo), se terminou sem ajuda, onde travou e o que mudou depois, as três respostas entre aspas, o link do vídeo e o identificador do pedido (`ped_…`, que aparece no endereço do recibo). Mostre também quem travou: um estudo em que todos acertam tudo parece encenado.
   Os aprendizados gerais vão em `insights` (título, o que observamos, o que mudamos e em quem): aparecem em cards na seção "Testado com pessoas" da página de auditoria. O vídeo pode ser link do YouTube ou um arquivo `.mp4` em `public/`. Enquanto faltar conteúdo, a página mostra espaços marcados "a preencher".

## Modelo de autorização (LGPD)

> Eu, ____________________, autorizo a equipe do projeto "Do Pix à cota em 60 segundos" (Hacklab Glina 2026) a gravar a tela do celular, minhas mãos e minha voz durante este teste e a publicar trechos no vídeo de apresentação, na página do projeto e na documentação. ( ) Podem usar meu primeiro nome. ( ) Prefiro aparecer só como "P1, P2…". Meu rosto não será publicado. Posso retirar esta autorização a qualquer momento.
> Data: ___/___/2026 · Assinatura: ____________________

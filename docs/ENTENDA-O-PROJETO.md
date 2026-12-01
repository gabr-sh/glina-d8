# Entenda o projeto (sem jargão)

Guia curto para quem entrou agora no time e não é da área de cripto. Leia em 5 minutos.

> ⚠️ **Não mostre esta página às pessoas do estudo de usabilidade.** Elas precisam usar o app sem nenhuma explicação prévia. É isso que o teste mede.

## 1. A competição

O **Hacklab Glina 2026** é um hackathon online organizado pela **Glina**, uma empresa de tecnologia para **investimentos internacionais**, com apoio do Insper e da USP.

- O time escolhe um desafio e entrega uma solução funcionando em poucos dias.
- O prazo final é **sexta, 04/12, às 23h59**. Nossa meta interna é enviar até as 20h.
- O 1º lugar ganha **R$ 15.000**.
- **Nota:** 5 critérios valendo de 0 a 20 cada (Impacto, Criatividade, Validação, Relevância e Apresentação), somando até 100.
- **Eliminação:** quem tirar menos de 12 em Relevância ou em Validação está fora.
- **O que a entrega exige:**
  - demo que funciona no navegador, sem cadastro;
  - repositório público;
  - documentação;
  - vídeo de até 3 minutos;
  - declaração de uso de IA.

## 2. O negócio da Glina, numa analogia

Pense num **fundo de investimento no exterior**, por exemplo um que compra ações americanas. Quem investe compra **cotas**, que são pedacinhos do fundo. Ter 10 cotas significa ser dono de uma parte proporcional dele.

Normalmente, quem tem quantas cotas fica anotado na planilha oficial de um banco ou administrador. A Glina anota isso num **registro público digital**, que é o que se chama de *blockchain*:

- cada cota vira um **token**, uma espécie de "ficha digital" que representa a cota;
- por isso o nome **cota tokenizada**;
- **a vantagem:** qualquer pessoa confere o registro, ninguém consegue alterá-lo às escondidas e a cota fica de fato no nome do investidor.

## 3. O problema do nosso desafio (D-8)

**Pergunta oficial:** *"Como fazer alguém pagar com Pix e receber a cota tokenizada em menos de 60 segundos, com login por e-mail ou biometria, sem nunca ver termos técnicos?"*

Para ter uma cota tokenizada, a pessoa precisa de uma **carteira digital**, a "conta" onde as fichas ficam guardadas. Hoje, criar uma carteira exige:

- anotar **12 palavras secretas**, e quem as perde, perde tudo;
- pagar a **"taxa de gás"**, uma tarifa para registrar cada operação;
- instalar aplicativos estranhos e ler termos técnicos.

O cliente típico da Glina tem **cerca de 55 anos, usa iPhone e nunca mexeu com cripto**. Ele desiste logo no primeiro passo.

**A tensão do desafio:** a cota precisa ser **dela de verdade**, controlada por ela, mas a experiência precisa parecer a de **um app de banco comum**.

## 4. O que nosso app faz

| Passo | O que a pessoa vê | O que acontece por trás |
|---|---|---|
| 1. Entrar | "Confirme com seu rosto" (Face ID) | A carteira é criada automaticamente, sem as 12 palavras. O rosto vira a chave. |
| 2. Valor | "Investir R$ 1.000 → você recebe X cotas", com câmbio e taxas | Converte reais em dólar e calcula as taxas. |
| 3. Confirmar | Um texto em português dizendo exatamente o que ela autoriza | Ela "assina" digitalmente com o rosto. |
| 4. Pagar | Um Pix, como qualquer compra | Um **banco de mentira** (simulado) avisa o sistema de que o Pix caiu. |
| 5. Recibo | "Pronto! Você tem X cotas" e quanto tempo levou | As cotas são registradas no registro público, numa **rede de teste** com dinheiro fictício. |

**Tudo é simulado:** não há dinheiro real, Pix real nem cota real. A competição exige isso.

## 5. A ideia central: "A engrenagem é nossa. O volante é seu."

Chamamos isso de **fricção assimétrica**:

- **Na compra**, a tecnologia fica **invisível**, para ser rápido e fácil.
- **No resgate**, quando o dinheiro sai, a tecnologia **aparece de propósito**. A mascote Lina interrompe, explica o que está sendo autorizado e pede uma decisão consciente.
- **Só o investidor consegue resgatar.** Nem a Glina mexe nas cotas dele. A única exceção é uma ordem regulatória, que fica registrada publicamente.

## 6. Glossário de bolso

| Termo | Em linguagem comum |
|---|---|
| **Cota** | Um pedacinho de um fundo de investimento. |
| **Token / tokenizada** | Ficha digital que representa a cota no registro público. |
| **Blockchain** | Registro público digital que ninguém consegue adulterar. **Essa palavra nunca aparece para o usuário.** |
| **Carteira** | A "conta" onde ficam as fichas. No nosso app, é criada sozinha. |
| **Passkey** | Login pelo rosto ou digital, sem senha. Vários bancos já usam. |
| **Gás** | Tarifa para registrar uma operação. A Glina paga, e o usuário nem fica sabendo. |
| **Rede de teste** | Versão de treino do registro público, com dinheiro de mentira. A nossa é a Base Sepolia. |
| **Webhook** | O "aviso" que o banco manda ao sistema: "esse Pix foi pago". |
| **Idempotência** | Se o mesmo aviso chegar duas vezes, a pessoa **não** recebe cotas em dobro. É um dos pontos mais cobrados no desafio. |
| **Resgate** | Vender as cotas de volta e receber o dinheiro. |
| **Carência** | Prazo mínimo antes de poder resgatar: 30 dias no produto real, 2 minutos na demo. |
| **Custódia** | A conta de onde sai o dinheiro do resgate. Ela só paga depois de conferir, no registro público, que quem pediu foi o dono das cotas. |
| **Lina** | Mascote oficial do Hacklab, que aparece para explicar as coisas no app. |

## 7. O que mostramos à banca, além do app

- **Palco:** a banca faz a compra no próprio celular, pelo QR, enquanto a tela do computador mostra **ao vivo** o banco simulado e cada etapa do pedido.
- **"Tente quebrar":** um painel em que a própria banca provoca falhas (Pix repetido, rede fora do ar, pagamento recusado) e vê que o sistema não erra.
- **Estudo com 5 pessoas do perfil:** provas reais de que alguém de 55+ consegue usar sozinho. **Esta parte é com você.** Veja [`ESTUDO-DE-USABILIDADE.md`](ESTUDO-DE-USABILIDADE.md).

## 8. Suas tarefas e onde está cada coisa

| O quê | Quando | Documento |
|---|---|---|
| Rodada 1 do estudo (2 pessoas) | Quarta à noite | [`ESTUDO-DE-USABILIDADE.md`](ESTUDO-DE-USABILIDADE.md) |
| Rodada 2 do estudo (3 pessoas) | Quinta | idem |
| Prints das telas | Quarta/quinta | [`video/ROTEIRO-VIDEO.md`](video/ROTEIRO-VIDEO.md) §4 |
| Gravação do vídeo | Sexta de manhã | [`video/ROTEIRO-VIDEO.md`](video/ROTEIRO-VIDEO.md) e [`video/apresentacao.html`](video/apresentacao.html) |
| Checklist final e envio | Sexta, até as 20h | [`PLANO-DE-EXCELENCIA.md`](PLANO-DE-EXCELENCIA.md) §4 |

**Como trabalhar no repositório:** crie uma branch própria, abra um Pull Request e espere o Gabriel fazer o merge com "Create a merge commit". Nunca coloque chaves ou senhas no código nem em chat público.

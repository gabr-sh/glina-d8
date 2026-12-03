# Como medimos os 60 segundos

## Definição

- **Início:** o toque em **"Criar meu acesso"** (novo acesso) ou em **"Investir"** na tela Início (quem já tem acesso e volta para comprar de novo). Entrar no app e consultar o Início não contam: a medição é só da compra. A abertura e os três slides de boas-vindas ficam **fora** da medição: são leitura, no ritmo da pessoa, e não fazem parte da compra. O instante é registrado no aparelho e enviado com o pedido (`inicio_jornada_cliente`).
- **Fim:** o servidor marca `concluido_em` no momento em que a rede confirma a emissão. A tela de recibo aparece no ciclo seguinte de consulta (≤ 0,8 s).
- **Duração exibida no recibo** = `concluido_em − inicio_jornada_cliente`, calculada no servidor.

O que está **dentro** dos 60 s: criar o acesso com o rosto ou a digital, escolher o valor, ler a prévia, confirmar, pagar o Pix (incluindo, na primeira compra, a autorização única do banco), emissão na rede e recibo.

## O pagamento: Pix por biometria, simulado

O banco de teste imita o **Pix por biometria** (Jornada Sem Redirecionamento do Open Finance), que é obrigatório para os bancos do Pix desde 2 de janeiro de 2026. Na primeira compra, a pessoa autoriza uma vez a Glina a iniciar Pix na conta dela ("Conectar à Glina"); nas seguintes, só confirma o pagamento, sem sair do app. Essa autorização única está dentro dos 60 s da primeira compra.

O Pix tradicional também continua disponível ("Copiar código Pix"): a pessoa copia o código, abre o app do banco, cola, confirma e volta. Esse caminho depende do banco de cada pessoa e leva mais tempo; o número medido por nós num banco real, do toque em "Copiar" até a volta ao app, fica registrado na tabela abaixo. O que a Glina precisaria contratar para ter o Pix por biometria de verdade está em [`ARQUITETURA.md`](ARQUITETURA.md#caminho-para-produção).

## Verificável em vídeo

- Cronômetro na tela durante toda a jornada (canto superior direito) e duração final em destaque no recibo.
- A tela do computador (palco) mostra o mesmo cronômetro, do lado do servidor, e fica verde se ≤ 60 s.
- O placar geral acumula mediana, p90 e % de jornadas ≤ 60 s de todas as sessões.

## Referências medidas

| Medição | Resultado |
|---|---|
| Bloco 1 (iPhone real, Base Sepolia): toque → operação enviada | 6,7 s |
| Bloco 1: confirmação na rede | 1,0 s |
| Teste de navegador automatizado (rede simulada, latência 0,6 s) | recibo em < 10 s |
| Estudo com pessoas (mediana / p90) | _preencher após as rodadas de quarta e quinta_ |
| Pix tradicional num banco real: do toque em "Copiar código Pix" até a volta ao app | _a medir_ |

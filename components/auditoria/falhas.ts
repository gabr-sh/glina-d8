// Catálogo das falhas que testamos. Cada uma tem:
// - um roteiro animado (os mesmos passos do diagrama ao vivo, tocados em sequência);
// - o que a pessoa vê no celular (os textos reais do app);
// - como a arquitetura reage, onde está no código e qual teste prova;
// - um status honesto: resolvido, parcial ou fora do escopo.
// Quando existe uma alavanca de caos correspondente, o avaliador pode repetir de verdade.

import type { ConfigCaos } from '@/lib/caos';
import type { Passo } from './arquitetura';

export type StatusFalha = 'resolvido' | 'parcial' | 'limite';

export type TelaCelular = { titulo: string; tom: string; texto: string; cor: 'ok' | 'alerta' | 'erro' };
/** Um passo do roteiro; `tela` troca o que o celular simulado mostra a partir deste passo. */
export type PassoRoteiro = Omit<Passo, 'id'> & { tela?: TelaCelular };

export type Falha = {
  id: string;
  grupo: 'Pix e webhook' | 'Rede' | 'Assinatura e acesso' | 'Nível difícil';
  titulo: string;
  pergunta: string; // "E se…?"
  status: StatusFalha;
  roteiro: PassoRoteiro[];
  celular: TelaCelular; // tela final, quando o roteiro termina
  resolucao: string[];
  onde: string; // caminho no código
  testes: string[];
  caos?: { banco?: Partial<ConfigCaos['banco']>; rede?: Partial<ConfigCaos['rede']> };
};

// Começo comum: a pessoa assina e o Pix é gerado.
const INICIO: PassoRoteiro[] = [
  { no: 'celular', tom: 'info', titulo: 'Toca em Confirmar com o rosto', detalhe: 'texto em português assinado com a passkey' },
  { no: 'servidor', de: 'celular', tom: 'ok', titulo: 'Assinatura conferida', detalhe: 'AGUARDANDO_CONSENTIMENTO → AGUARDANDO_PAGAMENTO' },
  { no: 'banco', de: 'servidor', tom: 'info', titulo: 'Cobrança Pix gerada', detalhe: 'txid + prazo de validade' },
];
const EMITE_E_CONCLUI: PassoRoteiro[] = [
  { no: 'patrocinio', de: 'servidor', tom: 'info', titulo: 'Emissão reivindicada', detalhe: 'PAGO → EMITINDO, só um processo consegue' },
  { no: 'blockchain', de: 'patrocinio', tom: 'cadeia', titulo: 'Gravando na blockchain', detalhe: 'aprova a conta e emite numa transação só' },
  { no: 'recibo', de: 'blockchain', tom: 'ok', titulo: 'Recibo pronto', detalhe: 'EMITINDO → CONCLUIDO · link auditável' },
];

export const FALHAS: Falha[] = [
  {
    id: 'duplicado',
    grupo: 'Pix e webhook',
    titulo: 'Webhook repetido',
    pergunta: 'E se o banco avisar o mesmo pagamento duas vezes, ao mesmo tempo?',
    status: 'resolvido',
    roteiro: [
      ...INICIO,
      { no: 'webhook', de: 'banco', tom: 'ok', titulo: 'Entrega 1: autêntica', detalhe: 'HMAC confere · endToEndId novo' },
      { no: 'webhook', de: 'banco', tom: 'alerta', titulo: 'Entrega 2: mesmo endToEndId', detalhe: 'chave única no banco de dados → bloqueada' },
      { no: 'servidor', de: 'webhook', tom: 'ok', titulo: 'Pix confirmado uma vez', detalhe: 'AGUARDANDO_PAGAMENTO → PAGO' },
      ...EMITE_E_CONCLUI,
    ],
    celular: { titulo: 'Pronto.', tom: 'Suas cotas chegaram.', texto: 'A pessoa não vê nada de diferente: um Pix, um recibo, uma emissão.', cor: 'ok' },
    resolucao: [
      'Cada entrega é gravada com o endToEndId do Pix como chave única: a segunda bate na chave e vira "repetido".',
      'A passagem PAGO → EMITINDO é um UPDATE condicional: só um processo consegue reivindicar a emissão.',
      'O próprio contrato recusa emitir duas vezes para o mesmo pagamento (segunda linha de defesa, na rede).',
    ],
    onde: 'lib/servicos/webhook.ts · lib/servicos/emissao.ts · contracts/contracts/CotaGlina.sol',
    testes: ['dez entregas simultâneas do mesmo evento + dez tentativas de emissão em paralelo → uma emissão', 'webhook repetido: o mesmo pagamento nunca emite duas vezes (contrato)'],
    caos: { banco: { duplicarWebhook: true } },
  },
  {
    id: 'fora-de-ordem',
    grupo: 'Pix e webhook',
    titulo: 'Webhook fora de ordem',
    pergunta: 'E se um reenvio antigo chegar antes do aviso original?',
    status: 'resolvido',
    roteiro: [
      ...INICIO,
      { no: 'webhook', de: 'banco', tom: 'ok', titulo: 'Reenvio chega primeiro', detalhe: 'é autêntico: processado' },
      { no: 'servidor', de: 'webhook', tom: 'ok', titulo: 'Pix confirmado', detalhe: 'AGUARDANDO_PAGAMENTO → PAGO' },
      { no: 'webhook', de: 'banco', tom: 'alerta', titulo: 'Original chega depois', detalhe: 'mesmo endToEndId → ignorado' },
      ...EMITE_E_CONCLUI,
    ],
    celular: { titulo: 'Pronto.', tom: 'Suas cotas chegaram.', texto: 'A ordem de chegada não muda o resultado.', cor: 'ok' },
    resolucao: ['A idempotência é pelo identificador do pagamento, não pela ordem ou pelo horário de chegada.', 'Transições só andam para frente: um evento velho não volta o pedido de estado.'],
    onde: 'lib/servicos/webhook.ts · lib/estados.ts',
    testes: ['webhook fora de ordem (reenvio chega antes do original) → uma emissão'],
    caos: { banco: { foraDeOrdem: true } },
  },
  {
    id: 'forjado',
    grupo: 'Pix e webhook',
    titulo: 'Webhook forjado',
    pergunta: 'E se alguém mandar um "pagamento confirmado" falso?',
    status: 'resolvido',
    roteiro: [
      ...INICIO,
      { no: 'webhook', de: 'banco', tom: 'erro', titulo: 'Assinatura HMAC não confere', detalhe: 'HTTP 401 · nada muda' },
      { no: 'servidor', tom: 'info', titulo: 'Pedido continua aguardando', detalhe: 'AGUARDANDO_PAGAMENTO' },
    ],
    celular: { titulo: 'Quase', tom: 'lá…', texto: 'Ainda não recebemos a confirmação do Pix.', cor: 'alerta' },
    resolucao: ['Todo webhook é assinado (HMAC com segredo compartilhado com o banco) e tem carimbo de tempo: assinatura inválida, adulterada ou antiga recebe 401.', 'Nenhuma cota é emitida sem um aviso autêntico do banco.'],
    onde: 'lib/pix.ts · app/api/webhooks/pix',
    testes: ['webhook falso (assinatura inválida) → 401 e nada muda', 'assinatura do webhook: válida, forjada, adulterada e antiga'],
    caos: { banco: { assinaturaInvalida: true } },
  },
  {
    id: 'divergente',
    grupo: 'Pix e webhook',
    titulo: 'Valor divergente',
    pergunta: 'E se o Pix vier com R$ 0,01 a mais?',
    status: 'resolvido',
    roteiro: [
      ...INICIO,
      { no: 'webhook', de: 'banco', tom: 'erro', titulo: 'Valor diferente do combinado', detalhe: 'R$ 1.000,01 ≠ R$ 1.000,00' },
      { no: 'servidor', de: 'webhook', tom: 'erro', titulo: 'Pedido não emite', detalhe: 'AGUARDANDO_PAGAMENTO → VALOR_DIVERGENTE' },
      { no: 'banco', de: 'servidor', tom: 'alerta', titulo: 'Devolução do Pix', detalhe: 'dinheiro volta para a conta' },
    ],
    celular: { titulo: 'O valor pago foi diferente.', tom: 'Devolvemos o Pix.', texto: 'Para sua segurança, só registramos cotas quando o valor é exatamente o combinado.', cor: 'erro' },
    resolucao: ['A cobrança tem valor fixo; qualquer diferença vira devolução, nunca cotas "aproximadas".', 'O app explica o que aconteceu e oferece tentar de novo.'],
    onde: 'lib/servicos/webhook.ts',
    testes: ['valor incorreto → VALOR_DIVERGENTE com devolução, nenhuma cota'],
    caos: { banco: { valorDivergente: true } },
  },
  {
    id: 'nao-confirmado',
    grupo: 'Pix e webhook',
    titulo: 'Pagamento não confirmado',
    pergunta: 'E se o banco nunca confirmar o Pix?',
    status: 'resolvido',
    roteiro: [
      ...INICIO,
      { no: 'banco', tom: 'erro', titulo: 'Banco recusou', detalhe: 'nenhum webhook enviado' },
      { no: 'servidor', tom: 'alerta', titulo: 'Continua aguardando', detalhe: 'nunca há sucesso sem confirmação' },
      { no: 'celular', de: 'servidor', tom: 'alerta', titulo: 'App mostra a verdade', detalhe: '“Ainda não recebemos a confirmação”' },
    ],
    celular: { titulo: 'Quase', tom: 'lá…', texto: 'Ainda não recebemos a confirmação do Pix.', cor: 'alerta' },
    resolucao: ['Sucesso só existe depois da emissão: a tela do app depende do estado do servidor, não do clique.', 'A cobrança tem prazo: se vencer, expira e nada é cobrado.'],
    onde: 'lib/estados.ts · components/jornada/Jornada.tsx',
    testes: ['pagamento não confirmado (banco recusa) → continua aguardando, sem sucesso', 'sucesso só existe depois da emissão'],
    caos: { banco: { recusarPagamento: true } },
  },
  {
    id: 'vencida',
    grupo: 'Pix e webhook',
    titulo: 'Cobrança vencida',
    pergunta: 'E se o Pix for pago depois do prazo?',
    status: 'resolvido',
    roteiro: [
      ...INICIO,
      { no: 'servidor', tom: 'alerta', titulo: 'Prazo da cobrança acabou', detalhe: 'AGUARDANDO_PAGAMENTO → EXPIRADO' },
      { no: 'webhook', de: 'banco', tom: 'erro', titulo: 'Pix tardio chega', detalhe: 'cobrança já expirada' },
      { no: 'banco', de: 'servidor', tom: 'alerta', titulo: 'Pix devolvido', detalhe: 'nenhuma cota' },
    ],
    celular: { titulo: 'O Pix expirou.', tom: 'Nada foi cobrado.', texto: 'O código vale por alguns minutos. Gere outro quando quiser: o valor continua o mesmo.', cor: 'erro' },
    resolucao: ['Estados separados para cobrança, confirmação, emissão e recibo: vencer é um estado final explícito.', 'Pagamento depois do vencimento é registrado e devolvido.'],
    onde: 'lib/servicos/webhook.ts · lib/estados.ts',
    testes: ['pagamento vencido → EXPIRADO, Pix tardio devolvido, nenhuma cota'],
    caos: { banco: { cobrancaCurta: true } },
  },
  {
    id: 'rede-fora',
    grupo: 'Rede',
    titulo: 'Rede indisponível',
    pergunta: 'E se a blockchain sair do ar depois do Pix pago?',
    status: 'resolvido',
    roteiro: [
      ...INICIO,
      { no: 'webhook', de: 'banco', tom: 'ok', titulo: 'Webhook autêntico', detalhe: 'Pix confirmado' },
      { no: 'servidor', de: 'webhook', tom: 'ok', titulo: 'Pix confirmado', detalhe: 'AGUARDANDO_PAGAMENTO → PAGO' },
      { no: 'patrocinio', de: 'servidor', tom: 'info', titulo: 'Tentando emitir', detalhe: 'PAGO → EMITINDO' },
      { no: 'blockchain', de: 'patrocinio', tom: 'erro', titulo: 'Rede não responde', detalhe: 'EMITINDO → EMISSAO_PENDENTE' },
      { no: 'celular', de: 'servidor', tom: 'alerta', titulo: '“Seu dinheiro está protegido”', detalhe: 'nunca um sucesso falso', tela: { titulo: 'Recebemos', tom: 'seu Pix.', texto: 'Seu dinheiro está protegido. Recebemos o Pix, mas o registro está demorando. Seguimos tentando sozinhos, e você não precisa pagar de novo.', cor: 'alerta' } },
      { no: 'blockchain', de: 'patrocinio', tom: 'cadeia', titulo: 'Rede voltou: nova tentativa', detalhe: 'reconcilia antes de reenviar' },
      { no: 'recibo', de: 'blockchain', tom: 'ok', titulo: 'Recibo pronto', detalhe: 'EMISSAO_PENDENTE → CONCLUIDO · uma emissão' },
    ],
    celular: { titulo: 'Pronto.', tom: 'Suas cotas chegaram.', texto: 'A rede voltou e o registro terminou sozinho: uma emissão, sem pagar de novo.', cor: 'ok' },
    resolucao: ['O pedido fica em EMISSAO_PENDENTE com contador de tentativas; o servidor retoma sozinho, até depois de reiniciar.', 'A pessoa pode fechar o app: as cotas aparecem no Início quando o registro termina.'],
    onde: 'lib/servicos/emissao.ts · lib/servicos/painel.ts',
    testes: ['rede indisponível → EMISSAO_PENDENTE; quando volta, conclui sem duplicar', 'repete o webhook depois de reiniciar o servidor → continua uma emissão'],
    caos: { rede: { indisponivel: true } },
  },
  {
    id: 'queda-apos-envio',
    grupo: 'Rede',
    titulo: 'Queda depois do envio',
    pergunta: 'E se a transação sair, mas a resposta da rede se perder?',
    status: 'resolvido',
    roteiro: [
      ...INICIO,
      { no: 'servidor', de: 'webhook', tom: 'ok', titulo: 'Pix confirmado', detalhe: 'AGUARDANDO_PAGAMENTO → PAGO' },
      { no: 'blockchain', de: 'patrocinio', tom: 'cadeia', titulo: 'Transação enviada', detalhe: 'resposta se perde no caminho' },
      { no: 'servidor', tom: 'alerta', titulo: 'Sem resposta: não reenvia às cegas', detalhe: 'consulta a rede pelo pagamento' },
      { no: 'blockchain', de: 'servidor', tom: 'cadeia', titulo: 'Reconciliação', detalhe: 'a emissão já existe na rede → adota' },
      { no: 'recibo', de: 'blockchain', tom: 'ok', titulo: 'Recibo pronto', detalhe: 'uma emissão, sem duplicar' },
    ],
    celular: { titulo: 'Pronto.', tom: 'Suas cotas chegaram.', texto: 'Demorou alguns segundos a mais. Nenhuma cota em dobro.', cor: 'ok' },
    resolucao: ['Antes de tentar de novo, o servidor pergunta à rede se aquele pagamento já foi emitido (reconciliação).', 'O placar conta as emissões reconciliadas e mostra zero duplicadas.'],
    onde: 'lib/servicos/emissao.ts',
    testes: ['emissão enviada e a rede caiu antes da resposta → reconcilia antes de tentar de novo'],
    caos: { rede: { quedaAposEnvio: true } },
  },
  {
    id: 'rejeitada',
    grupo: 'Rede',
    titulo: 'Transação rejeitada',
    pergunta: 'E se a rede recusar a emissão de vez?',
    status: 'resolvido',
    roteiro: [
      ...INICIO,
      { no: 'servidor', de: 'webhook', tom: 'ok', titulo: 'Pix confirmado', detalhe: 'AGUARDANDO_PAGAMENTO → PAGO' },
      { no: 'blockchain', de: 'patrocinio', tom: 'erro', titulo: 'Rede rejeitou', detalhe: 'EMITINDO → FALHA_EMISSAO' },
      { no: 'banco', de: 'servidor', tom: 'alerta', titulo: 'Devolução simulada do Pix', detalhe: 'compensação, não meia-cota' },
      { no: 'celular', de: 'servidor', tom: 'erro', titulo: 'Falha explicada', detalhe: '“Devolvemos o Pix”' },
    ],
    celular: { titulo: 'Não conseguimos registrar.', tom: 'Devolvemos o Pix.', texto: 'Seu dinheiro voltou para a sua conta e nenhuma cota ficou pela metade.', cor: 'erro' },
    resolucao: ['Falha explícita, com devolução: nunca um sucesso silencioso.', 'Aqui está o limite da atomicidade: Pix e rede são dois sistemas; a garantia é compensar (devolver), não desfazer.'],
    onde: 'lib/servicos/emissao.ts',
    testes: ['transação rejeitada → FALHA_EMISSAO com devolução, nunca sucesso silencioso'],
    caos: { rede: { rejeitar: true } },
  },
  {
    id: 'assinatura-alheia',
    grupo: 'Assinatura e acesso',
    titulo: 'Assinatura adulterada',
    pergunta: 'E se alguém trocar o texto ou assinar no lugar do investidor?',
    status: 'resolvido',
    roteiro: [
      { no: 'celular', tom: 'info', titulo: 'Texto em português na tela', detalhe: '“Eu autorizo a compra de …”' },
      { no: 'servidor', de: 'celular', tom: 'erro', titulo: 'Desafio ou chave não conferem', detalhe: 'assinatura recusada' },
      { no: 'servidor', tom: 'info', titulo: 'Nada é cobrado', detalhe: 'nenhuma cobrança Pix gerada' },
    ],
    celular: { titulo: 'Não deu certo', tom: 'desta vez.', texto: 'Nenhuma cobrança foi gerada. Tente de novo com o seu rosto ou digital.', cor: 'erro' },
    resolucao: ['O servidor verifica a assinatura P-256 da passkey sobre exatamente o texto mostrado.', 'Assinatura feita em outro site (phishing) é recusada: a passkey está presa ao domínio.'],
    onde: 'lib/autenticacao.ts · lib/servicos/pedidos.ts',
    testes: ['recusa se o texto (desafio) for outro', 'recusa assinatura feita em outro site (phishing)', 'assinatura de outra pessoa no consentimento → recusada'],
  },
  {
    id: 'perda-celular',
    grupo: 'Nível difícil',
    titulo: 'Perdi o celular',
    pergunta: 'E se o investidor perder o aparelho?',
    status: 'parcial',
    roteiro: [
      { no: 'celular', tom: 'erro', titulo: 'Aparelho perdido', detalhe: 'quem achar não passa da biometria' },
      { no: 'blockchain', tom: 'cadeia', titulo: 'Cotas continuam na conta', detalhe: 'registro público não depende do aparelho' },
      { no: 'celular', tom: 'alerta', titulo: 'Passkey sincronizada', detalhe: 'iCloud / Google restauram em outro aparelho' },
    ],
    celular: { titulo: 'Perdi o celular.', tom: 'E agora?', texto: 'Quem achar o aparelho não consegue mexer nas suas cotas: cada autorização exige o seu rosto ou a sua digital.', cor: 'alerta' },
    resolucao: [
      'Hoje: a passkey é sincronizada pelo sistema do celular, e a tela "Perdi o celular" explica o caminho.',
      'Falta: um segundo dono da conta inteligente (outro aparelho ou guardião) para recuperar sem depender da nuvem do sistema.',
    ],
    onde: 'app/app/acesso/PerdaDoCelular.tsx · docs/CUSTODIA-E-ACESSO.md',
    testes: [],
  },
  {
    id: 'atomica',
    grupo: 'Nível difícil',
    titulo: 'Liquidação atômica',
    pergunta: 'Pix e cota acontecem "tudo ou nada"?',
    status: 'parcial',
    roteiro: [
      { no: 'servidor', de: 'webhook', tom: 'ok', titulo: 'Pix confirmado', detalhe: 'fora da rede: não dá para desfazer' },
      { no: 'blockchain', de: 'patrocinio', tom: 'cadeia', titulo: 'Aprovar conta + emitir', detalhe: 'uma transação só (multicall): tudo ou nada' },
      { no: 'blockchain', tom: 'cadeia', titulo: 'Emissões concorrentes', detalhe: 'no mesmo bloco, só uma passa' },
      { no: 'banco', de: 'servidor', tom: 'alerta', titulo: 'Se a rede falhar: devolução', detalhe: 'compensação entre os dois sistemas' },
    ],
    celular: { titulo: 'Nenhuma cota', tom: 'pela metade.', texto: 'Ou as cotas chegam inteiras, ou o Pix volta.', cor: 'ok' },
    resolucao: [
      'Atômico na rede: aprovação da conta e emissão na mesma transação; o contrato barra a segunda emissão do mesmo pagamento.',
      'Entre Pix e rede não existe atomicidade real (são dois sistemas): a garantia é compensar com devolução, sempre explícita.',
      'Falta: troca atômica no resgate (queimar cotas e liberar o valor na mesma transação).',
    ],
    onde: 'contracts/contracts/CotaGlina.sol · lib/servicos/emissao.ts',
    testes: ['aprova a conta e emite numa única transação (multicall)', 'emissões concorrentes do mesmo pagamento no mesmo bloco: apenas uma passa'],
  },
];

export const ROTULO_STATUS: Record<StatusFalha, { texto: string; cor: string }> = {
  resolvido: { texto: 'Resolvido e testado', cor: 'bg-[#7FA37A]/15 text-[#A9C6A1] ring-[#7FA37A]/40' },
  parcial: { texto: 'Parcial: veja o que falta', cor: 'bg-[#C9A06A]/15 text-[#D9B07A] ring-[#C9A06A]/40' },
  limite: { texto: 'Fora do escopo', cor: 'bg-[#C9704F]/15 text-[#E39A80] ring-[#C9704F]/40' },
};

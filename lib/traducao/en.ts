// Dicionário português → inglês da interface (ver components/Tradutor.tsx).
// Chave: o texto exato que aparece na tela (espaços das pontas ignorados, espaços internos colapsados).
// PADROES cobre o que tem número ou valor no meio.

import { AUDITORIA_1 } from './auditoria-1';
import { AUDITORIA_2 } from './auditoria-2';
import { AUDITORIA_3 } from './auditoria-3';
import { FALHAS } from './falhas';
import { APP_1 } from './app-1';
import { APP_2 } from './app-2';
import { ESTUDO } from './estudo';
import { DESTAQUE } from './destaque';

export const DICIONARIO: Record<string, string> = {
  ...AUDITORIA_1,
  ...AUDITORIA_2,
  ...AUDITORIA_3,
  ...FALHAS,
  ...APP_1,
  ...APP_2,
  ...ESTUDO,
  ...DESTAQUE,
};

const ETAPA: Record<string, string> = { Acesso: 'Access', Valor: 'Amount', Pagamento: 'Payment' };

const MES: Record<string, string> = { jan: 'Jan', fev: 'Feb', mar: 'Mar', abr: 'Apr', mai: 'May', jun: 'Jun', jul: 'Jul', ago: 'Aug', set: 'Sep', out: 'Oct', nov: 'Nov', dez: 'Dec' };

type Troca = string | ((...m: string[]) => string);

const DURACAO: Record<string, string> = { segundos: 'seconds', minutos: 'minutes', horas: 'hours', dias: 'days', segundo: 'second', minuto: 'minute', hora: 'hour', dia: 'day' };
/** "2 minutos" → "2 minutes"; "imediato" → "immediately". */
export function duracaoEmIngles(s: string) {
  if (s === 'imediato') return 'immediately';
  return s.replace(/(\d+)\s+(segundos?|minutos?|horas?|dias?)/g, (_, n, u) => `${n} ${DURACAO[u]}`);
}

const ESTADOS: Record<string, string> = {
  CRIADO: 'CREATED', AGUARDANDO_PAGAMENTO: 'AWAITING_PAYMENT', PAGO: 'PAID', EMITINDO: 'ISSUING', CONCLUIDO: 'COMPLETED', 'CONCLUÍDO': 'COMPLETED',
  EMISSAO_PENDENTE: 'ISSUANCE_PENDING', FALHA_EMISSAO: 'ISSUANCE_FAILED', EXPIRADO: 'EXPIRED', VALOR_DIVERGENTE: 'AMOUNT_MISMATCH',
  RECUSADO: 'REJECTED', SOLICITADO: 'REQUESTED', AUTORIZADO: 'AUTHORIZED', CANCELADO: 'CANCELED', 'CANCELADA': 'CANCELED',
  CONCLUIDA: 'COMPLETED', EM_ESPERA: 'WAITING', EXECUTANDO: 'EXECUTING', AGUARDANDO_APROVACOES: 'AWAITING_APPROVALS',
};
const estadoEn = (s: string) => ESTADOS[s] ?? s;

export const PADROES: [RegExp, Troca][] = [
  // Transição de estado no registro ("EMITINDO → CONCLUIDO"), qualquer par de estados
  [/^([A-ZÀ-Ú_∅]+) → ([A-ZÀ-Ú_]+)$/, (_, a, b) => `${estadoEn(a)} → ${estadoEn(b)}`],
  [/^nova tentativa em (\d+) s · cotas seguem bloqueadas$/, 'next attempt in $1 s · shares stay locked'],
  [/^Recuperação · conta (.+)$/, 'Recovery · account $1'],
  // Cartão de fim da operação no raio-x
  [/^([\d.,]+) cotas compradas$/, '$1 shares bought'],
  [/^do Pix às cotas em ([\d,]+) s$/, 'from Pix to shares in $1 s'],
  // Textos assinados (aparecem como tradução de apoio, embaixo do original em português)
  [
    /^Eu autorizo a compra de (.+?) cotas do Fundo Global Glina \(demonstração\) por (R\$ [\d.,]+), pagos via Pix\. As cotas ficarão registradas em meu nome e só eu poderei pedir o resgate, a partir de 30 dias depois da compra \(nesta demonstração, (.+?)\)\. Pedido (\S+)\.$/,
    (_, c, v, d, p) =>
      `I authorize the purchase of ${c} shares of the Glina Global Fund (demo) for ${v}, paid via Pix. The shares will be registered in my name and only I can request their redemption, starting 30 days after the purchase (in this demo, ${duracaoEmIngles(d)}). Order ${p}.`,
  ],
  [
    /^Eu autorizo o resgate de (.+?) cotas do Fundo Global Glina \(demonstração\)\. Essas cotas deixarão de ser minhas e o valor estimado de (R\$ [\d.,]+) será enviado por Pix para a conta de onde saiu o pagamento\. Só eu posso dar esta ordem: a Glina não consegue resgatar por mim\. Pedido (\S+)\.$/,
    (_, c, v, p) =>
      `I authorize the redemption of ${c} shares of the Glina Global Fund (demo). These shares will no longer be mine and the estimated amount of ${v} will be sent by Pix to the account the payment came from. Only I can give this order: Glina cannot redeem on my behalf. Order ${p}.`,
  ],

  // Esteira da rede no raio-x
  [/^\+(\d+) por cima$/, '+$1 on top'],

  // Números e unidades
  [/^(\d+) passos$/, '$1 steps'],
  [/^(\d+) passo$/, '$1 step'],
  [/^([\d.,]+) cotas$/, '$1 shares'],
  [/^([\d.,]+) cota$/, '$1 share'],
  [/^(\d+) (segundos?|minutos?|horas?|dias?)$/, (_, n, u) => `${n} ${DURACAO[u]}`],
  [/^Raio-x · sessão (\S+)$/, 'X-ray · session $1'],
  [/^Custódia: (.+)$/, 'Custody: $1'],
  [/^Resgate: (.+)$/, 'Redemption: $1'],
  [/^Pix (R\$ [\d.,]+)$/, 'Pix $1'],
  [/^mesmo endToEndId (\S+) → nenhuma emissão nova$/, 'same endToEndId $1 → no new issuance'],
  [/^tx (\S+) · taxa paga pela Glina$/, 'tx $1 · fee paid by Glina'],
  [/^prévia de custos calculada · (.*)$/, 'cost preview calculated · $1'],
  [/^presa ao Pix original (\S+) · uma só$/, 'tied to the original Pix $1 · only one'],
  [/^(.+) · assinatura presa à chave nova, à antiga e ao nonce$/, '$1 · signature bound to the new key, the old one and the nonce'],
  [/^(\d+) de (\d+) itens entregues por completo$/, '$1 of $2 items fully delivered'],
  [/^Todos os (\d+) itens entregues$/, 'All $1 items delivered'],
  [/^(\d+) de (\d+) testados$/, '$1 of $2 tested'],
  [/^(\d+) de (\d+)$/, '$1 of $2'],
  [/^(\d{1,2}) de (jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.? de (\d{4})(.*)$/, (_, d, m, a, resto) => `${MES[m]} ${d}, ${a}${resto.replace(/ às /, ' at ')}`],
  [/^\+([\d.,]+) cotas ›$/, '+$1 shares ›'],
  [/^Você tem ([\d.,]+) cotas, cerca de (R\$ [\d.,]+)\.$/, 'You have $1 shares, about $2.'],
  [/^pedido de resgate registrado \((.+)\)$/, 'redemption request recorded ($1)'],
  [/^pedido (\S+), registro (\S+)$/, 'order $1, record $2'],
  [/^Pix de volta (\S+)$/, 'Pix back $1'],
  [/^Pronto: (.+)$/, (_, m) => `Done: ${DICIONARIO[m] ?? m}`],
  [/^Defesa: (.+)$/, (_, m) => `Defense: ${DICIONARIO[m] ?? m}`],
  [/^Ir para o slide (\d+)$/, 'Go to slide $1'],
  [/^Passo (\d+) de (\d+): (.+)$/, (_, a, b, n) => `Step ${a} of ${b}: ${ETAPA[n] ?? n}`],
  [/^Cada cota vale (US\$ [\d.,]+)$/, 'Each share is worth $1'],
  [/^Tempo desde o início: (\d+) segundos?$/, (_, n) => `Time since start: ${n} second${n === '1' ? '' : 's'}`],
  [/^Passou da meta de 60 s em ([\d,]+) s\. Cada traço é um segundo\.$/, 'Went past the 60 s goal by $1 s. Each tick is one second.'],
  [/^Cada traço é um segundo\. Meta: 60 s\. Esta compra levou ([\d,]+) s\.$/, 'Each tick is one second. Goal: 60 s. This purchase took $1 s.'],
  [/^O máximo por pessoa nesta demonstração é (R\$ [\d.,]+)\. Escolha um valor menor\.$/, 'The maximum per person in this demo is $1. Choose a smaller amount.'],
  [/^Escolha um valor a partir de (R\$ [\d.,]+) para ver quanto você recebe\.$/, 'Choose an amount from $1 to see how much you get.'],
  [/^Em dólar \(R\$ ([\d.,]+) por dólar\)$/, 'In dollars (R$ $1 per dollar)'],
  [/^O app não mostrou "(.+)" a tempo\.$/, 'The app didn’t show “$1” in time.'],
  [/^O app não avançou depois de "(.+)"\.$/, 'The app didn’t move on after “$1”.'],
  [/^A compra não terminou: (.+)$/, 'The purchase didn’t finish: $1'],
  [
    /^Alguém pediu para trocar a chave (.+?) e (.+) aprovaram\.$/,
    (_, conta, quem) => `Someone asked to swap the key ${conta.replace(/^da conta/, 'of account')} and ${traduzirLista(quem)} approved.`,
  ],
  [/^Antes: o celular antigo era a chave da conta(.*?)(?:, com ([\d.,]+) cotas)?\.$/, (_, conta, n) => `Before: the old phone was the key of account${conta}${n ? `, with ${n} shares` : ''}.`],
  [/^Durante (.+), as cotas ficaram bloqueadas: ninguém conseguia resgatar\.$/, (_, e) => `During ${traduzirEspera(e)}, the shares were locked: nobody could redeem.`],
  [
    /^Resultado: o pedido foi cancelado e nada mudou na conta\. A chave do "celular novo" não entrou(?:, e as ([\d.,]+) cotas continuam lá, liberadas| e as cotas foram liberadas)\.$/,
    (_, n) => `Result: the request was cancelled and nothing changed in the account. The “new phone” key didn’t get in${n ? `, and the ${n} shares are still there, unlocked` : ' and the shares were unlocked'}.`,
  ],
  [
    /^O celular foi perdido\. No celular novo, uma chave nova pediu a recuperação e (.+) aprovaram \(2 de 3; a chave de emergência nem foi usada\)\.$/,
    (_, quem) => `The phone was lost. On the new phone, a new key requested recovery and ${traduzirLista(quem)} approved (2 of 3; the emergency key wasn’t even used).`,
  ],
  [
    /^Alguém pediu para trocar a chave (.+?), e (.+) confirmaram\.$/,
    (_, conta, quem) => `Someone asked to swap the key ${conta.replace(/^da conta/, 'of account')}, and ${traduzirLista(quem)} confirmed.`,
  ],
  [
    /^O celular foi perdido\. No celular novo, o kit de emergência abriu o pedido com uma chave nova, e (.+) confirmaram \(duas partes independentes\)\.$/,
    (_, quem) => `The phone was lost. On the new phone, the emergency kit opened the request with a new key, and ${traduzirLista(quem)} confirmed (two independent parties).`,
  ],
  [
    /^Depois: o celular novo abre a mesma conta(?:, com as mesmas ([\d.,]+) cotas|, com as mesmas cotas)\. O celular antigo perdeu até a sessão que estava aberta e agora pede para entrar\.$/,
    (_, n) => `After: the new phone opens the same account${n ? `, with the same ${n} shares` : ', with the same shares'}. The old phone even lost the session it had open and now asks to sign in.`,
  ],
];

function traduzirLista(s: string) {
  return s
    .replace(/a Verificação Glina/g, 'Glina Verification')
    .replace(/a pessoa de confiança/g, 'the trusted person')
    .replace(/a chave de emergência/g, 'the emergency key')
    .replace(/o kit de emergência/g, 'the emergency kit')
    .replace(/o kit e a Glina/g, 'the kit and Glina')
    .replace(/os guardiões/g, 'the guardians')
    .replace(/2 de 3 guardiões/g, '2 of 3 guardians')
    .replace(/ e /g, ' and ');
}
function traduzirEspera(s: string) {
  if (s === 'a espera') return 'the wait';
  const m = /^(\d+) s de espera de teste \(no produto, 72 h\)$/.exec(s);
  return m ? `the ${m[1]} s test wait (72 h in the product)` : s;
}

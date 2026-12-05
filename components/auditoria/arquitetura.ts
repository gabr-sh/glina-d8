// O "raio-x" da compra: as peças da arquitetura, por onde a informação passa, e como cada
// evento real do servidor (ou cada passo de uma simulação roteirizada) acende o diagrama.

export type NoId = 'celular' | 'servidor' | 'banco' | 'webhook' | 'patrocinio' | 'blockchain' | 'recibo' | 'custodia';
export type Tom = 'ok' | 'info' | 'alerta' | 'erro' | 'cadeia';

export type No = { id: NoId; x: number; y: number; titulo: string; sub: string; icone: string };

// Coordenadas no viewBox 1000 × 540 do diagrama.
export const NOS: No[] = [
  { id: 'celular', x: 120, y: 270, titulo: 'Celular', sub: 'passkey no aparelho', icone: '◧' },
  { id: 'servidor', x: 372, y: 270, titulo: 'Servidor Glina', sub: 'máquina de estados', icone: '⚙' },
  { id: 'banco', x: 372, y: 62, titulo: 'Banco (Pix)', sub: 'simulado', icone: '₿' },
  { id: 'webhook', x: 626, y: 62, titulo: 'Webhook', sub: 'HMAC + idempotência', icone: '↯' },
  { id: 'patrocinio', x: 626, y: 470, titulo: 'Taxa de rede', sub: 'paga pela Glina', icone: '⛽' },
  { id: 'blockchain', x: 876, y: 270, titulo: 'Base Sepolia', sub: 'contrato da cota', icone: '⛓' },
  { id: 'recibo', x: 876, y: 470, titulo: 'Recibo', sub: 'link auditável', icone: '✓' },
  { id: 'custodia', x: 876, y: 62, titulo: 'Custódia', sub: 'confere o resgate', icone: '⚖' },
];
export const NO = Object.fromEntries(NOS.map((n) => [n.id, n])) as Record<NoId, No>;

export type ArestaId = `${NoId}>${NoId}`;
export const ARESTAS: ArestaId[] = [
  'celular>servidor',
  'servidor>banco',
  'banco>webhook',
  'webhook>servidor',
  'servidor>patrocinio',
  'patrocinio>blockchain',
  'blockchain>recibo',
  'recibo>celular',
  'blockchain>custodia',
  'custodia>servidor',
];

/** Um passo do raio-x: acende um nó, opcionalmente manda um pulso por uma ligação, e vira uma linha do registro. */
export type Passo = {
  id: string;
  no: NoId;
  de?: NoId;
  tom: Tom;
  titulo: string;
  detalhe?: string;
  em?: number; // horário (ms) quando veio do servidor
  link?: string;
  /** O que viaja pela ligação (vira a etiqueta do pacote animado): "R$ 1.000", "assinatura", "tx 0x50…". */
  carga?: string;
  /** O pacote é barrado no caminho: bate na defesa e volta com um ✕ (simulações de falha). */
  barrado?: boolean;
  /** Efeito na peça de destino: `impacto` (o problema atinge a peça) ou `escudo` (a peça se defende). */
  efeito?: 'impacto' | 'escudo';
};

/** Como a pessoa entrou nesta sessão: muda o que o diagrama mostra no celular. */
export type TipoAcesso = 'passkey' | 'email' | 'local';

export const COR: Record<Tom, string> = {
  ok: '#A9C6A1',
  info: '#C9A48A',
  alerta: '#D9B07A',
  erro: '#E39A80',
  cadeia: '#8FB8D9',
};

// ---------- Ao vivo: traduz o painel do servidor em passos ----------

export type Painel = {
  sessao: string;
  rede: string;
  caos: import('@/lib/caos').ConfigCaos;
  pedidos: {
    id: string;
    codigo: string;
    estado: string;
    valorCentavos: number;
    cotasMicro: number;
    txid: string | null;
    endToEndId: string | null;
    emissaoTx: string | null;
    linkTransacao: string | null;
    tentativas: number;
    erro: string | null;
    inicio: string;
    concluidoEm: string | null;
  }[];
  eventos: { id: string; tipo: string; de_estado: string | null; para_estado: string | null; detalhe: Record<string, unknown> | null; criado_em: string; resgate_id: string | null; pedido_id?: string | null }[];
  entregas: { id: string; end_to_end_id: string | null; resultado: string; status_http: number; detalhe: string | null; recebido_em: string }[];
  resgates?: { id: string; codigo: string; estado: string; tx_hash: string | null }[];
  auditoria: { verificacao: string; aprovado: boolean; detalhe: string }[];
};

const curto = (s: string | null | undefined, n = 10) => (s ? (s.length > n + 4 ? `${s.slice(0, n)}…` : s) : '');

const reais = (centavos: number) => `R$ ${(centavos / 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}`;
const cotas = (micro: number) => `${(micro / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} cotas`;

const NOME_DO_GUARDIAO: Record<string, string> = { emergencia: 'kit de emergência', glina: 'Verificação Glina', confianca: 'pessoa de confiança' };

function passoDoEvento(e: Painel['eventos'][number], linkTx: string | null, pedido?: Painel['pedidos'][number]): Passo | null {
  const em = new Date(e.criado_em).getTime();
  const base = { id: `ev-${e.id}`, em };
  const d = e.detalhe ?? {};
  if (e.tipo === 'acesso_criado') {
    if (d.tipo === 'email')
      return { ...base, no: 'servidor', de: 'celular', tom: 'alerta', carga: '✉ e-mail de teste', titulo: 'Acesso por e-mail (teste)', detalhe: 'sem biometria: quem assina é uma chave guardada no navegador' };
    if (d.tipo === 'local')
      return { ...base, no: 'servidor', de: 'celular', tom: 'alerta', carga: 'chave pública', titulo: 'Acesso sem biometria (demo)', detalhe: 'chave guardada no navegador' };
    return { ...base, no: 'servidor', de: 'celular', tom: 'ok', carga: '🔑 só a chave pública', titulo: 'Passkey registrada', detalhe: 'a chave privada ficou no aparelho; o servidor guarda só a pública' };
  }
  if (e.resgate_id) {
    if (e.tipo === 'resgate_iniciado') return { ...base, no: 'servidor', de: 'celular', tom: 'info', carga: '✍ ordem assinada', titulo: 'Resgate pedido', detalhe: 'texto em português assinado pelo investidor' };
    if (e.tipo === 'transicao') {
      const para = e.para_estado ?? '';
      if (para === 'AUTORIZADO') return { ...base, no: 'blockchain', de: 'servidor', tom: 'cadeia', carga: '⛓ ordem', titulo: 'Ordem de resgate gravada na rede', detalhe: `${e.de_estado ?? '∅'} → ${para} · assinada pela conta do cotista` };
      if (para === 'VERIFICANDO') return { ...base, no: 'custodia', de: 'blockchain', tom: 'info', carga: 'registro público', titulo: 'Custódia conferindo o registro público', detalhe: '6 verificações, uma vez só' };
      if (para === 'PAGO') return { ...base, no: 'servidor', de: 'custodia', tom: 'ok', carga: 'Pix de volta', titulo: 'Resgate pago (Pix de volta)', detalhe: `${e.de_estado ?? '∅'} → ${para}` };
      if (para === 'RECUSADO') return { ...base, no: 'custodia', tom: 'erro', titulo: 'Custódia recusou o resgate', detalhe: 'registro público não confere: nada é pago' };
      if (para === 'FALHOU') return { ...base, no: 'blockchain', tom: 'erro', titulo: 'Resgate falhou na rede', detalhe: para };
      return { ...base, no: 'servidor', tom: 'info', titulo: `Resgate: ${para}`, detalhe: `${e.de_estado ?? '∅'} → ${para}` };
    }
  }
  switch (e.tipo) {
    case 'pedido_criado':
      return { ...base, no: 'servidor', de: 'celular', tom: 'info', carga: pedido ? reais(pedido.valorCentavos) : 'pedido', titulo: 'Pedido criado', detalhe: `prévia de custos calculada · ${d.codigo ?? ''}` };
    case 'consentimento_verificado':
      return {
        ...base,
        no: 'servidor',
        de: 'celular',
        tom: 'ok',
        carga: '✍ assinatura',
        titulo: 'Assinatura conferida',
        detalhe: d.tipo === 'local' ? 'o texto lido é o texto assinado (chave de teste do navegador)' : 'o texto lido é o texto assinado (passkey P-256)',
      };
    case 'assinatura_recusada':
      return { ...base, no: 'servidor', de: 'celular', tom: 'erro', titulo: 'Assinatura recusada', detalhe: 'texto ou chave não conferem: nada é cobrado' };
    case 'kyc_ficticio_aprovado':
      return { ...base, no: 'servidor', tom: 'ok', titulo: 'Cadastro aprovado (fictício)', detalhe: 'cobrança Pix gerada' };
    case 'banco_pagou':
      return { ...base, no: 'banco', de: 'servidor', tom: 'info', carga: pedido ? `Pix ${reais(pedido.valorCentavos)}` : 'Pix', titulo: 'Banco recebeu o Pix', detalhe: 'webhook assinado a caminho' };
    case 'banco_recusou_pagamento':
      return { ...base, no: 'banco', de: 'servidor', tom: 'erro', titulo: 'Banco recusou o pagamento', detalhe: 'nenhum webhook: o app nunca mostra sucesso' };
    case 'aviso_recusado':
      return { ...base, no: 'webhook', de: 'banco', tom: 'erro', barrado: true, carga: '↯ HMAC ✕', titulo: 'Webhook forjado barrado', detalhe: 'assinatura errada → 401, o pedido não muda' };
    case 'webhook_repetido_ignorado':
      return { ...base, no: 'webhook', de: 'banco', tom: 'alerta', titulo: 'Webhook repetido bloqueado', detalhe: `mesmo endToEndId ${curto(String(d.endToEndId ?? ''), 12)} → nenhuma emissão nova` };
    case 'pix_apos_vencimento_devolvido':
      return { ...base, no: 'webhook', de: 'banco', tom: 'erro', titulo: 'Pix depois do vencimento', detalhe: 'devolvido, nenhuma cota' };
    case 'pix_extra_devolvido':
      return { ...base, no: 'webhook', de: 'banco', tom: 'alerta', titulo: 'Segundo Pix devolvido', detalhe: 'a cobrança já estava paga' };
    case 'emissao_enviada':
      return { ...base, no: 'blockchain', de: 'patrocinio', tom: 'cadeia', carga: `tx ${curto(String(d.txHash ?? ''), 8)}`, titulo: 'Gravando na blockchain', detalhe: `tx ${curto(String(d.txHash ?? ''), 14)} · taxa paga pela Glina`, link: linkTx ?? undefined };
    case 'transicao': {
      const para = e.para_estado ?? '';
      const trans = `${e.de_estado ?? '∅'} → ${para}`;
      if (para === 'AGUARDANDO_PAGAMENTO') return { ...base, no: 'servidor', tom: 'info', titulo: 'Aguardando o Pix', detalhe: trans };
      if (para === 'PAGO') return { ...base, no: 'servidor', de: 'webhook', tom: 'ok', carga: 'pago ✓', titulo: 'Pix confirmado pelo webhook', detalhe: trans };
      if (para === 'EMITINDO') return { ...base, no: 'patrocinio', de: 'servidor', tom: 'info', carga: 'emitir 1×', titulo: 'Emissão reivindicada (só uma vez)', detalhe: `${trans} · UPDATE … WHERE estado` };
      if (para === 'EMISSAO_PENDENTE') return { ...base, no: 'blockchain', tom: 'alerta', titulo: 'Rede não respondeu', detalhe: `${trans} · dinheiro protegido, tentando de novo` };
      if (para === 'CONCLUIDO') return { ...base, no: 'recibo', de: 'blockchain', tom: 'ok', carga: pedido ? cotas(pedido.cotasMicro) : 'cotas', titulo: 'Cotas na carteira · recibo pronto', detalhe: trans, link: linkTx ?? undefined };
      if (para === 'EXPIRADO') return { ...base, no: 'servidor', tom: 'erro', titulo: 'Cobrança expirou', detalhe: `${trans} · nada cobrado` };
      if (para === 'VALOR_DIVERGENTE') return { ...base, no: 'webhook', tom: 'erro', titulo: 'Valor diferente do combinado', detalhe: `${trans} · Pix devolvido` };
      if (para === 'FALHA_EMISSAO') return { ...base, no: 'blockchain', tom: 'erro', titulo: 'Rede rejeitou a emissão', detalhe: `${trans} · Pix devolvido` };
      if (para === 'RECUSADO') return { ...base, no: 'servidor', tom: 'erro', titulo: 'Pedido recusado', detalhe: trans };
      return { ...base, no: 'servidor', tom: 'info', titulo: para || e.tipo, detalhe: trans };
    }
    // Glina Settlement
    case 'liquidacao_atestada':
      return { ...base, no: 'servidor', tom: 'ok', carga: '✍✍ 2 atestações', titulo: 'Liquidação atestada', detalhe: 'compliance + pagamento (chaves diferentes) assinam os termos exatos' };
    case 'termos_adulterados':
      return { ...base, no: 'patrocinio', de: 'servidor', tom: 'erro', carga: 'cotas ×2', titulo: 'Termos adulterados (teste)', detalhe: 'a quantidade dobrou depois das duas atestações' };
    case 'atestacao_recusada':
      return { ...base, no: 'servidor', tom: 'erro', titulo: 'Atestação recusada', detalhe: 'Pix ou cadastro não conferem: nenhuma emissão · o Pix volta' };
    case 'repasse_liberado':
      return { ...base, no: 'banco', de: 'servidor', tom: 'ok', carga: 'repasse', titulo: 'Repasse liberado', detalhe: 'só depois de o bloco da emissão ficar final' };
    case 'devolucao_solicitada':
      return { ...base, no: 'servidor', tom: 'alerta', titulo: 'Devolução pedida', detalhe: `presa ao Pix original ${curto(String(d.endToEndOriginal ?? ''), 12)} · uma só` };
    case 'devolucao_enviada_ao_psp':
      return { ...base, no: 'banco', de: 'servidor', tom: 'alerta', carga: 'devolver', titulo: 'Devolução no PSP', detalhe: 'pedir não é devolver: aguardando confirmação' };
    case 'devolucao_concluida':
      return { ...base, no: 'banco', tom: 'ok', titulo: 'Devolução concluída', detalhe: 'o PSP confirmou' };
    // Glina Recovery
    case 'recuperacao_solicitada':
      return d.pelo === 'kit'
        ? { ...base, no: 'servidor', de: 'celular', tom: 'alerta', carga: '🔑 kit + chave nova', titulo: 'Recuperação pedida', detalhe: 'aberta pelo kit de emergência · falta a Verificação Glina' }
        : { ...base, no: 'servidor', de: 'celular', tom: 'alerta', carga: '🔑 chave nova', titulo: 'Recuperação pedida', detalhe: 'aguardando 2 de 3 guardiões' };
    case 'aviso_enviado_ao_titular':
      return { ...base, no: 'servidor', tom: 'alerta', titulo: 'Aviso ao titular', detalhe: d.momento === 'espera' ? 'a espera começou · "Não fui eu" cancela (envio simulado)' : 'pedido aberto · "Não fui eu" cancela (envio simulado)' };
    case 'identidade_verificada':
      return { ...base, no: 'servidor', tom: 'info', titulo: 'Identidade conferida', detalhe: 'Verificação Glina (simulada na demonstração)' };
    case 'guardiao_aprovou':
      return {
        ...base,
        no: 'blockchain',
        de: 'servidor',
        tom: 'cadeia',
        titulo: 'Guardião aprovou',
        detalhe: `${NOME_DO_GUARDIAO[String(d.papel ?? '')] ?? String(d.papel ?? '')} · assinatura presa à chave nova, à antiga e ao nonce`,
      };
    case 'recuperacao_em_espera':
      return { ...base, no: 'blockchain', tom: 'alerta', titulo: 'Espera de segurança', detalhe: 'cotas bloqueadas · dá para cancelar' };
    case 'recuperacao_cancelada':
      return { ...base, no: 'blockchain', tom: 'ok', titulo: 'Recuperação cancelada', detalhe: 'nada mudou na conta · cotas liberadas' };
    case 'recuperacao_tentativa_falhou':
      return { ...base, no: 'blockchain', de: 'servidor', tom: 'alerta', titulo: 'Troca não saiu na rede', detalhe: `nova tentativa em ${String(d.proximaEmSegundos ?? '')} s · cotas seguem bloqueadas` };
    case 'recuperacao_travada':
      return { ...base, no: 'servidor', tom: 'erro', titulo: 'Troca parada para revisão', detalhe: 'várias falhas seguidas · a Glina conclui e avisa o titular' };
    case 'recuperacao_concluida':
      return { ...base, no: 'blockchain', tom: 'ok', titulo: 'Chave trocada', detalhe: 'a nova entrou e a perdida saiu, na mesma transação' };
    default:
      return { ...base, no: 'servidor', tom: 'info', titulo: e.tipo.replaceAll('_', ' ') };
  }
}

function passoDaEntrega(w: Painel['entregas'][number]): Passo {
  const base = { id: `wh-${w.id}`, em: new Date(w.recebido_em).getTime(), detalhe: `HTTP ${w.status_http} · ${curto(w.end_to_end_id, 14) || 'sem id'}` };
  switch (w.resultado) {
    case 'processado':
      return { ...base, no: 'webhook', de: 'banco', tom: 'ok', carga: '↯ HMAC ok', titulo: 'Webhook autêntico recebido' };
    case 'repetido':
      return { ...base, no: 'webhook', de: 'banco', tom: 'alerta', carga: 'repetido ✕', titulo: 'Entrega repetida · bloqueada' };
    case 'assinatura_invalida':
      return { ...base, no: 'webhook', de: 'banco', tom: 'erro', carga: 'forjado ✕', titulo: 'Webhook forjado · 401' };
    case 'valor_divergente':
      return { ...base, no: 'webhook', de: 'banco', tom: 'erro', titulo: 'Valor divergente · devolvido' };
    case 'vencido':
      return { ...base, no: 'webhook', de: 'banco', tom: 'erro', titulo: 'Pix após vencimento · devolvido' };
    default:
      return { ...base, no: 'webhook', de: 'banco', tom: 'alerta', titulo: w.resultado.replaceAll('_', ' ') };
  }
}

/** Telas do app (aviso via postMessage) que viram passos no celular. */
export const TELA_APP: Record<string, { titulo: string; detalhe?: string; tom?: Tom }> = {
  abertura: { titulo: 'App aberto', detalhe: 'sem cadastro, sem senha' },
  slides: { titulo: 'Boas-vindas da Lina' },
  entrar: { titulo: 'Tela de entrada' },
  inicio: { titulo: 'Criar acesso', detalhe: 'rosto, digital ou PIN do aparelho' },
  criando: { titulo: 'Criando a passkey', detalhe: 'a chave nasce no aparelho e nunca sai dele', tom: 'info' },
  'sem-biometria': { titulo: 'Sem biometria', detalhe: 'caminho de demonstração explícito', tom: 'alerta' },
  email: { titulo: 'Entrar com e-mail (teste)', detalhe: 'qualquer e-mail válido; o app explica por que o padrão é o rosto', tom: 'alerta' },
  valor: { titulo: 'Acesso pronto · escolhendo o valor', detalhe: 'a conta inteligente já tem endereço, mesmo antes de existir na rede', tom: 'ok' },
  confirmar: { titulo: 'Lendo o que vai assinar', detalhe: 'texto em português, nada de 0x…' },
  pix: { titulo: 'Pix na tela', detalhe: 'cobrança com prazo' },
  acompanhando: { titulo: 'Acompanhando a emissão' },
  recibo: { titulo: 'Recibo na tela', tom: 'ok' },
  falha: { titulo: 'Falha explicada ao usuário', tom: 'erro' },
  posicao: { titulo: 'Minhas cotas' },
  lina: { titulo: 'A Lina interrompe', detalhe: 'decisão consciente: o resgate é só seu', tom: 'alerta' },
  quantidade: { titulo: 'Escolhendo quanto resgatar' },
  autorizar: { titulo: 'Lendo a ordem de resgate', detalhe: '“Eu autorizo o resgate de … cotas”' },
};

export type TelaAvisada = { tela: string; area: 'compra' | 'resgate'; em: number };

export function passosAoVivo(painel: Painel | null, telas: TelaAvisada[]): Passo[] {
  const atual = painel?.pedidos[0];
  const lista: Passo[] = [];
  for (const t of telas) {
    const m = TELA_APP[t.tela];
    if (!m) continue;
    lista.push({ id: `tela-${t.em}-${t.tela}`, em: t.em, no: 'celular', tom: m.tom ?? 'info', titulo: m.titulo, detalhe: m.detalhe });
  }
  if (painel) {
    for (const e of painel.eventos) {
      const pedido = painel.pedidos.find((p) => p.id === e.pedido_id) ?? atual;
      const p = passoDoEvento(e, pedido?.linkTransacao ?? null, pedido);
      if (p) lista.push(p);
    }
    for (const w of painel.entregas) lista.push(passoDaEntrega(w));
    painel.auditoria.forEach((a, i) =>
      lista.push({ id: `aud-${i}`, em: Date.now(), no: 'custodia', tom: a.aprovado ? 'ok' : 'erro', titulo: `Custódia: ${a.verificacao}`, detalhe: a.aprovado ? 'aprovado' : 'reprovado' }),
    );
  }
  return lista.sort((a, b) => (a.em ?? 0) - (b.em ?? 0));
}

/** Último acesso criado nesta sessão (evento do servidor), ou a tela de e-mail se ainda está nela. */
export function acessoDaSessao(painel: Painel | null, telas: TelaAvisada[]): TipoAcesso | null {
  const ev = (painel?.eventos ?? []).filter((e) => e.tipo === 'acesso_criado').sort((a, b) => Number(b.id) - Number(a.id))[0];
  const t = ev?.detalhe?.tipo;
  if (t === 'email' || t === 'local' || t === 'passkey') return t;
  // Antes de o servidor confirmar (até 1 s): vale a última tela de acesso que o app mostrou.
  for (let i = telas.length - 1; i >= 0; i--) {
    const t = telas[i].tela;
    if (t === 'email') return 'email';
    if (t === 'criando') return 'passkey';
    if (t === 'inicio' || t === 'abertura' || t === 'entrar') return null;
  }
  return null;
}

// ---------- Checklist da jornada (seções 1 e 2) ----------

export type Marco = { id: string; titulo: string; sub: string; feito: boolean; agora: boolean; erro?: boolean };

export function marcosDaJornada(painel: Painel | null, telas: TelaAvisada[]): Marco[] {
  const vistas = new Set(telas.map((t) => t.tela));
  const atual = painel?.pedidos[0];
  const ev = new Set((painel?.eventos ?? []).map((e) => e.tipo + ':' + (e.para_estado ?? '')));
  const tem = (t: string) => [...ev].some((x) => x.startsWith(t));
  const estado = atual?.estado ?? '';
  const pago = ['PAGO', 'EMITINDO', 'EMISSAO_PENDENTE', 'CONCLUIDO', 'FALHA_EMISSAO'].includes(estado);
  const resgateFeito = (painel?.resgates ?? []).some((r) => r.estado === 'PAGO');
  const lista = [
    acessoDaSessao(painel, telas) === 'email'
      ? { id: 'entrar', titulo: 'Entrar com e-mail (teste)', sub: 'sem biometria: chave guardada no navegador', feito: tem('acesso_criado') || vistas.has('valor') || !!atual }
      : { id: 'entrar', titulo: 'Entrar com rosto ou digital', sub: 'passkey, sem 12 palavras', feito: tem('acesso_criado') || vistas.has('valor') || !!atual },
    { id: 'valor', titulo: 'Escolher o valor', sub: 'prévia com todos os custos', feito: !!atual },
    { id: 'assinar', titulo: 'Assinar em português', sub: 'o texto lido é o assinado', feito: tem('consentimento_verificado'), erro: tem('assinatura_recusada') },
    { id: 'pix', titulo: 'Pagar o Pix', sub: 'banco simulado', feito: tem('banco_pagou') || pago, erro: tem('banco_recusou') || estado === 'EXPIRADO' },
    { id: 'webhook', titulo: 'Webhook confirma', sub: 'autêntico e uma vez só', feito: pago, erro: estado === 'VALOR_DIVERGENTE' || tem('aviso_recusado') },
    { id: 'cadeia', titulo: 'Gravado na blockchain', sub: 'carteira criada sem aparecer', feito: estado === 'CONCLUIDO', erro: estado === 'FALHA_EMISSAO' || estado === 'EMISSAO_PENDENTE' },
    { id: 'recibo', titulo: 'Recibo com link auditável', sub: 'o que pagou, quantas cotas, onde conferir', feito: estado === 'CONCLUIDO' },
    { id: 'resgate', titulo: 'Resgate assinado', sub: 'a decisão aparece de propósito', feito: resgateFeito },
  ];
  const primeiraPendente = lista.findIndex((m) => !m.feito);
  return lista.map((m, i) => ({ ...m, agora: i === primeiraPendente && (!!atual || vistas.size > 0) }));
}

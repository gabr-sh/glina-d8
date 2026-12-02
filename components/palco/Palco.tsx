'use client';

// A página do projeto é também o "palco" da avaliação: o avaliador faz a jornada no próprio
// celular (QR) e esta tela mostra, ao vivo, o banco fictício, a máquina de estados e as defesas.

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Qr } from '@/components/Qr';
import { Lina } from '@/components/Lina';
import type { ConfigCaos } from '@/lib/caos';
import { formatarCotas, formatarReais } from '@/lib/dinheiro';

const REPO = 'https://github.com/gabr-sh/glina-d8';

type Painel = {
  sessao: string;
  rede: string;
  caos: ConfigCaos;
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
  eventos: { id: string; tipo: string; de_estado: string | null; para_estado: string | null; detalhe: Record<string, unknown>; criado_em: string; resgate_id: string | null }[];
  entregas: { id: string; end_to_end_id: string | null; resultado: string; status_http: number; detalhe: string | null; recebido_em: string }[];
  auditoria: { verificacao: string; aprovado: boolean; detalhe: string }[];
};

type Placar = {
  jornadasConcluidas: number;
  medianaSegundos: number | null;
  p90Segundos: number | null;
  abaixoDe60: number;
  webhooksRepetidosBloqueados: number;
  webhooksForjadosBloqueados: number;
  valoresDivergentesDevolvidos: number;
  emissoesReconciliadas: number;
  emissoesDuplicadas: number;
  rede: string;
  bancoEfemero: boolean;
};

const FLUXO = ['AGUARDANDO_CONSENTIMENTO', 'AGUARDANDO_PAGAMENTO', 'PAGO', 'EMITINDO', 'CONCLUIDO'];
const NOME_ESTADO: Record<string, string> = {
  AGUARDANDO_CONSENTIMENTO: 'Consentimento',
  AGUARDANDO_PAGAMENTO: 'Cobrança Pix',
  PAGO: 'Pix confirmado',
  EMITINDO: 'Emitindo cotas',
  EMISSAO_PENDENTE: 'Emissão pendente',
  CONCLUIDO: 'Recibo',
  EXPIRADO: 'Expirado',
  VALOR_DIVERGENTE: 'Valor divergente',
  FALHA_EMISSAO: 'Falha na emissão',
  RECUSADO: 'Recusado',
};

const RESULTADO: Record<string, { rotulo: string; cor: string }> = {
  processado: { rotulo: 'processado', cor: 'bg-emerald-400/15 text-emerald-300' },
  repetido: { rotulo: 'repetido · bloqueado', cor: 'bg-amber-400/15 text-amber-300' },
  assinatura_invalida: { rotulo: 'forjado · recusado (401)', cor: 'bg-rose-400/15 text-rose-300' },
  valor_divergente: { rotulo: 'valor divergente · devolvido', cor: 'bg-rose-400/15 text-rose-300' },
  vencido: { rotulo: 'após vencimento · devolvido', cor: 'bg-rose-400/15 text-rose-300' },
  pagamento_extra: { rotulo: 'Pix extra · devolvido', cor: 'bg-amber-400/15 text-amber-300' },
  cobranca_desconhecida: { rotulo: 'cobrança desconhecida', cor: 'bg-rose-400/15 text-rose-300' },
  formato_invalido: { rotulo: 'formato inválido', cor: 'bg-rose-400/15 text-rose-300' },
};

const CAOS_BANCO: { chave: keyof ConfigCaos['banco']; titulo: string; defesa: string }[] = [
  { chave: 'duplicarWebhook', titulo: 'Webhook duplicado', defesa: 'Duas entregas simultâneas → uma emissão' },
  { chave: 'foraDeOrdem', titulo: 'Fora de ordem', defesa: 'Reenvio chega antes do original → uma emissão' },
  { chave: 'assinaturaInvalida', titulo: 'Webhook forjado', defesa: 'Assinatura não confere → 401, nada muda' },
  { chave: 'valorDivergente', titulo: 'Valor divergente', defesa: 'Paga R$ 0,01 a mais → devolução, sem cotas' },
  { chave: 'recusarPagamento', titulo: 'Pagamento recusado', defesa: 'Nenhum webhook → app nunca mostra sucesso' },
  { chave: 'cobrancaCurta', titulo: 'Cobrança vence em 20 s', defesa: 'Pix tardio → expira e devolve' },
];
const CAOS_REDE: { chave: keyof ConfigCaos['rede']; titulo: string; defesa: string }[] = [
  { chave: 'indisponivel', titulo: 'Rede indisponível', defesa: 'Fica pendente; desligue e veja retomar sozinho' },
  { chave: 'quedaAposEnvio', titulo: 'Queda após o envio', defesa: 'Resposta se perde → reconcilia, não reemite' },
  { chave: 'rejeitar', titulo: 'Transação rejeitada', defesa: 'Falha explícita + devolução simulada' },
];

function novoCodigo() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => a[b % a.length]).join('');
}

export function Palco() {
  const [sessao, setSessao] = useState<string | null>(null);
  const [origem, setOrigem] = useState('');
  const [painel, setPainel] = useState<Painel | null>(null);
  const [placar, setPlacar] = useState<Placar | null>(null);
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    let s: string | null = null;
    try {
      s = sessionStorage.getItem('glina-sessao-palco');
    } catch {
      /* ok */
    }
    s ??= novoCodigo();
    try {
      sessionStorage.setItem('glina-sessao-palco', s);
    } catch {
      /* ok */
    }
     
    setSessao(s);
    setOrigem(location.origin);
  }, []);

  const atualizar = useCallback(async () => {
    if (!sessao) return;
    const r = await fetch(`/api/painel/${sessao}`, { cache: 'no-store' }).catch(() => null);
    if (r?.ok) setPainel(await r.json());
  }, [sessao]);

  useEffect(() => {
    if (!sessao) return;
     
    atualizar();
    const t = setInterval(atualizar, 1000);
    const relogio = setInterval(() => setAgora(Date.now()), 250);
    const carregarPlacar = () =>
      fetch('/api/placar', { cache: 'no-store' })
        .then((r) => r.json())
        .then(setPlacar)
        .catch(() => {});
    carregarPlacar();
    const tp = setInterval(carregarPlacar, 5000);
    return () => {
      clearInterval(t);
      clearInterval(relogio);
      clearInterval(tp);
    };
  }, [sessao, atualizar]);

  async function mudarCaos(f: (c: ConfigCaos) => void) {
    if (!painel || !sessao) return;
    const c = structuredClone(painel.caos);
    f(c);
    setPainel({ ...painel, caos: c });
    await fetch(`/api/painel/${sessao}/caos`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(c) });
  }

  const linkCelular = sessao && origem ? `${origem}/app?s=${sessao}` : '';
  const atual = painel?.pedidos[0];
  const caosAtivos = painel ? [...CAOS_BANCO.filter((c) => painel.caos.banco[c.chave]), ...CAOS_REDE.filter((c) => painel.caos.rede[c.chave])] : [];

  const segundos = useMemo(() => {
    if (!atual) return null;
    const fim = atual.concluidoEm ? new Date(atual.concluidoEm).getTime() : agora;
    return (fim - new Date(atual.inicio).getTime()) / 1000;
  }, [atual, agora]);

  return (
    <div className="palco min-h-dvh">
      <div className="mx-auto max-w-[1240px] px-5 py-6 lg:px-8">
        <nav className="flex flex-wrap items-center justify-between gap-3 text-[14px]">
          <div className="flex items-center gap-3">
            <span className="font-display text-[18px] font-extrabold text-creme-50">
              Hacklab <span className="font-medium italic text-pessego-400">glina</span>
            </span>
            <span className="text-cacau-300">Desafio 08 · Do Pix à cota em 60 segundos</span>
          </div>
          <div className="flex gap-4 text-cacau-300">
            <a className="hover:text-creme-50" href="#como-funciona">
              Como funciona
            </a>
            <a className="hover:text-creme-50" href={`${REPO}#readme`} target="_blank" rel="noreferrer">
              Documentação
            </a>
            <a className="hover:text-creme-50" href={REPO} target="_blank" rel="noreferrer">
              Código
            </a>
          </div>
        </nav>

        {/* HERO */}
        <section className="mt-10 grid items-center gap-10 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <p className="text-[13px] uppercase tracking-[0.2em] text-pessego-400">Fricção assimétrica</p>
            <h1 className="mt-3 font-display text-[44px] font-extrabold leading-[1.02] tracking-tight text-creme-50 sm:text-[60px]">
              A engrenagem é nossa.
              <br />
              <span className="text-pessego-400">O volante é seu.</span>
            </h1>
            <p className="mt-5 max-w-[560px] text-[18px] leading-relaxed text-creme-200">
              Pague com Pix e receba cotas de um fundo global em menos de um minuto, entrando com o rosto. Sem senha, sem lista de palavras, sem
              termos técnicos. Na hora de resgatar, a decisão aparece de propósito — e só você pode tomá-la.
            </p>
            <div className="mt-6 flex flex-wrap gap-3 text-[14px]">
              <span className="rounded-full bg-white/5 px-3 py-1.5 text-creme-200 ring-1 ring-white/10">Passkey + conta inteligente</span>
              <span className="rounded-full bg-white/5 px-3 py-1.5 text-creme-200 ring-1 ring-white/10">Webhook idempotente</span>
              <span className="rounded-full bg-white/5 px-3 py-1.5 text-creme-200 ring-1 ring-white/10">Custódia verificada</span>
              <span className="rounded-full bg-white/5 px-3 py-1.5 text-creme-200 ring-1 ring-white/10">{placar?.rede ?? '…'}</span>
            </div>
          </div>

          <div className="cartao-palco flex flex-col items-center p-6 text-center">
            <p className="text-[15px] font-semibold text-creme-50">Faça a jornada no seu celular</p>
            <p className="mt-1 text-[13px] text-cacau-300">Aponte a câmera. Esta tela acompanha ao vivo.</p>
            <div className="mt-4 rounded-2xl bg-creme-50 p-3">
              {linkCelular ? <Qr texto={linkCelular} tamanho={210} rotulo="QR Code para abrir a jornada no celular" /> : <div className="h-[210px] w-[210px]" />}
            </div>
            <div className="mt-3 font-mono text-[13px] text-cacau-300">sessão {sessao ?? '……'}</div>
            <div className="mt-4 flex w-full gap-2">
              <a
                href={linkCelular || '/app'}
                target="_blank"
                rel="noreferrer"
                className="flex-1 rounded-xl bg-pessego-400 px-4 py-3 text-[15px] font-bold text-cacau-950"
                data-testid="abrir-neste-computador"
              >
                Fazer neste computador ↗
              </a>
              <button
                onClick={() => {
                  const s = novoCodigo();
                  try {
                    sessionStorage.setItem('glina-sessao-palco', s);
                  } catch {
                    /* ok */
                  }
                  setPainel(null);
                  setSessao(s);
                }}
                className="rounded-xl px-4 py-3 text-[14px] text-cacau-300 ring-1 ring-white/15 hover:text-creme-50"
              >
                Nova sessão
              </button>
            </div>
          </div>
        </section>

        {/* AO VIVO */}
        <section className="mt-12" aria-live="polite">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[13px] uppercase tracking-[0.2em] text-pessego-400">Ao vivo · sessão {sessao}</p>
              <h2 className="mt-1 font-display text-[28px] font-extrabold text-creme-50">O que acontece por trás</h2>
            </div>
            {segundos != null && (
              <div className={`rounded-2xl px-4 py-2 font-mono text-[28px] font-bold tabular-nums ${segundos <= 60 ? 'bg-emerald-400/10 text-emerald-300' : 'bg-amber-400/10 text-amber-300'}`}>
                {segundos.toFixed(1).replace('.', ',')} s{atual?.concluidoEm ? ' ✓' : ''}
              </div>
            )}
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            {/* Máquina de estados */}
            <div className="cartao-palco p-5">
              <h3 className="text-[15px] font-bold text-creme-50">Máquina de estados do pedido</h3>
              {!atual ? (
                <div className="mt-6 flex flex-col items-center text-center text-[14px] text-cacau-300">
                  <Lina pose="prancheta" tamanho={84} />
                  <p className="mt-2">Esperando a primeira compra desta sessão…</p>
                </div>
              ) : (
                <>
                  <p className="mt-1 text-[13px] text-cacau-300">
                    {atual.codigo} · {formatarReais(atual.valorCentavos)} → {formatarCotas(atual.cotasMicro)} cotas
                  </p>
                  <ol className="mt-4 space-y-2">
                    {FLUXO.map((e) => {
                      const idx = FLUXO.indexOf(atual.estado);
                      const desvio = !FLUXO.includes(atual.estado);
                      const feito = idx > FLUXO.indexOf(e) || atual.estado === 'CONCLUIDO';
                      const agoraAqui = atual.estado === e;
                      return (
                        <li
                          key={e}
                          className={`flex items-center gap-3 rounded-xl px-3 py-2 text-[14px] ${agoraAqui ? 'bg-pessego-400/15 text-pessego-300 ring-1 ring-pessego-400/40' : feito ? 'text-emerald-300' : desvio ? 'text-cacau-500' : 'text-cacau-300'}`}
                        >
                          <span className="font-mono">{feito ? '✓' : agoraAqui ? '●' : '○'}</span>
                          {NOME_ESTADO[e]}
                        </li>
                      );
                    })}
                    {!FLUXO.includes(atual.estado) && (
                      <li className="flex items-center gap-3 rounded-xl bg-rose-400/10 px-3 py-2 text-[14px] text-rose-300 ring-1 ring-rose-400/30">
                        <span className="font-mono">!</span>
                        {NOME_ESTADO[atual.estado]}
                        {atual.estado === 'EMISSAO_PENDENTE' && <span className="text-[12px] text-cacau-300">· tentativa {atual.tentativas}</span>}
                      </li>
                    )}
                  </ol>
                  {atual.linkTransacao && (
                    <a href={atual.linkTransacao} target="_blank" rel="noreferrer" className="mt-4 block truncate font-mono text-[12px] text-pessego-300 underline">
                      {atual.emissaoTx}
                    </a>
                  )}
                  {atual.erro && <p className="mt-3 break-words font-mono text-[11.5px] text-rose-300/80">{atual.erro}</p>}
                </>
              )}
            </div>

            {/* Banco fictício */}
            <div className="cartao-palco p-5">
              <h3 className="text-[15px] font-bold text-creme-50">Banco fictício · webhooks recebidos</h3>
              <p className="mt-1 text-[13px] text-cacau-300">Assinados com HMAC · idempotência por endToEndId</p>
              <ul className="mt-4 max-h-[300px] space-y-2 overflow-auto pr-1">
                {(painel?.entregas ?? []).length === 0 && <li className="text-[14px] text-cacau-500">Nenhum webhook ainda.</li>}
                {painel?.entregas.map((e) => {
                  const r = RESULTADO[e.resultado] ?? { rotulo: e.resultado, cor: 'bg-white/10 text-creme-200' };
                  return (
                    <li key={e.id} className="rounded-xl bg-black/20 px-3 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`rounded-md px-2 py-0.5 text-[12px] font-semibold ${r.cor}`}>{r.rotulo}</span>
                        <span className="font-mono text-[11px] text-cacau-500">
                          HTTP {e.status_http} · {new Date(e.recebido_em).toLocaleTimeString('pt-BR')}
                        </span>
                      </div>
                      <div className="mt-1 truncate font-mono text-[11px] text-cacau-300">{e.end_to_end_id ?? '—'}</div>
                    </li>
                  );
                })}
              </ul>
            </div>

            {/* Caos */}
            <div className="cartao-palco p-5" data-testid="painel-caos">
              <div className="flex items-center justify-between">
                <h3 className="text-[15px] font-bold text-creme-50">Tente quebrar</h3>
                {caosAtivos.length > 0 && <span className="rounded-md bg-rose-400/15 px-2 py-0.5 text-[12px] text-rose-300">{caosAtivos.length} ativo(s)</span>}
              </div>
              <p className="mt-1 text-[13px] text-cacau-300">Ligue uma falha e faça uma compra. Vale para esta sessão.</p>
              <GrupoCaos titulo="Banco (Pix)">
                {CAOS_BANCO.map((c) => (
                  <Alavanca key={c.chave} titulo={c.titulo} defesa={c.defesa} ligado={!!painel?.caos.banco[c.chave]} aoMudar={(v) => mudarCaos((x) => (x.banco[c.chave] = v))} />
                ))}
              </GrupoCaos>
              <GrupoCaos titulo="Rede">
                {CAOS_REDE.map((c) => (
                  <Alavanca key={c.chave} titulo={c.titulo} defesa={c.defesa} ligado={!!painel?.caos.rede[c.chave]} aoMudar={(v) => mudarCaos((x) => (x.rede[c.chave] = v))} />
                ))}
              </GrupoCaos>
              <GrupoCaos titulo="Parâmetros">
                <label className="flex items-center justify-between gap-3 py-1.5 text-[14px] text-creme-100">
                  <span>
                    Exemplo do guia
                    <span className="block text-[12px] text-cacau-300">R$ 100 → 10 cotas (DEMO-PAG-001)</span>
                  </span>
                  <input
                    type="checkbox"
                    className="h-5 w-5 accent-[#e8b48a]"
                    checked={painel?.caos.cenario === 'exemplo-guia'}
                    onChange={(e) => mudarCaos((x) => (x.cenario = e.target.checked ? 'exemplo-guia' : 'catalogo-d2'))}
                  />
                </label>
              </GrupoCaos>
            </div>
          </div>

          {/* Linha do tempo */}
          <div className="cartao-palco mt-4 p-5">
            <h3 className="text-[15px] font-bold text-creme-50">Linha do tempo (trilha de auditoria)</h3>
            <ol className="mt-3 max-h-[260px] space-y-1 overflow-auto font-mono text-[12px]">
              {(painel?.eventos ?? []).length === 0 && <li className="text-cacau-500">—</li>}
              {painel?.eventos.map((e) => (
                <li key={e.id} className="grid grid-cols-[86px_1fr] gap-2 text-cacau-300">
                  <span className="text-cacau-500">{new Date(e.criado_em).toLocaleTimeString('pt-BR')}</span>
                  <span>
                    <span className="text-creme-100">{e.tipo}</span>
                    {e.para_estado && (
                      <span>
                        {' '}
                        {e.de_estado ?? '∅'} → <span className="text-pessego-300">{e.para_estado}</span>
                      </span>
                    )}
                    {e.detalhe && Object.keys(e.detalhe).length > 0 && <span className="text-cacau-500"> {JSON.stringify(e.detalhe).slice(0, 140)}</span>}
                  </span>
                </li>
              ))}
            </ol>
            {painel && painel.auditoria.length > 0 && (
              <div className="mt-4 border-t border-white/10 pt-3">
                <h4 className="text-[13px] font-bold text-creme-50">Custódia · verificação do resgate</h4>
                <ul className="mt-2 grid gap-1 font-mono text-[12px] sm:grid-cols-2">
                  {painel.auditoria.map((a, i) => (
                    <li key={i} className={a.aprovado ? 'text-emerald-300' : 'text-rose-300'}>
                      {a.aprovado ? '✓' : '✗'} {a.verificacao}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        {/* PLACAR */}
        <section className="mt-12">
          <p className="text-[13px] uppercase tracking-[0.2em] text-pessego-400">Placar geral</p>
          <h2 className="mt-1 font-display text-[28px] font-extrabold text-creme-50">Medido, não prometido</h2>
          <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Numero rotulo="Jornadas concluídas" valor={placar?.jornadasConcluidas} />
            <Numero rotulo="Tempo mediano" valor={placar?.medianaSegundos != null ? `${placar.medianaSegundos.toFixed(1).replace('.', ',')} s` : '—'} />
            <Numero rotulo="p90 do tempo" valor={placar?.p90Segundos != null ? `${placar.p90Segundos.toFixed(1).replace('.', ',')} s` : '—'} />
            <Numero
              rotulo="Dentro de 60 s"
              valor={placar && placar.jornadasConcluidas ? `${Math.round((100 * placar.abaixoDe60) / placar.jornadasConcluidas)}%` : '—'}
            />
            <Numero rotulo="Webhooks repetidos bloqueados" valor={placar?.webhooksRepetidosBloqueados} />
            <Numero rotulo="Webhooks forjados recusados" valor={placar?.webhooksForjadosBloqueados} />
            <Numero rotulo="Emissões reconciliadas" valor={placar?.emissoesReconciliadas} />
            <Numero rotulo="Emissões duplicadas" valor={placar?.emissoesDuplicadas} destaque />
          </div>
          {placar?.bancoEfemero && (
            <p className="mt-3 text-[12px] text-amber-300/80">Banco em memória neste ambiente: o placar zera quando o servidor reinicia.</p>
          )}
        </section>

        {/* COMO FUNCIONA */}
        <section id="como-funciona" className="mt-14 grid gap-4 md:grid-cols-2">
          <div className="cartao-palco p-6">
            <p className="text-[13px] uppercase tracking-[0.2em] text-emerald-300">Invisível quando ajuda · compra</p>
            <ul className="mt-4 space-y-3 text-[15px] leading-snug text-creme-200">
              <li>
                <b className="text-creme-50">Entrar com o rosto.</b> A passkey é criada no aparelho e vira a dona de uma conta inteligente que já tem endereço
                antes de existir na rede.
              </li>
              <li>
                <b className="text-creme-50">Uma única confirmação.</b> O texto em português que a pessoa lê é exatamente o que ela assina; o servidor verifica.
              </li>
              <li>
                <b className="text-creme-50">Pix → cotas.</b> Webhook autenticado e idempotente; aprovação da conta e emissão numa só transação; nenhuma taxa
                de rede para o investidor.
              </li>
            </ul>
          </div>
          <div className="cartao-palco p-6">
            <p className="text-[13px] uppercase tracking-[0.2em] text-pessego-400">Visível quando importa · resgate</p>
            <ul className="mt-4 space-y-3 text-[15px] leading-snug text-creme-200">
              <li>
                <b className="text-creme-50">A Lina interrompe.</b> Explica que a decisão é só do investidor e o que acontece depois.
              </li>
              <li>
                <b className="text-creme-50">Assinatura da própria conta.</b> Só o cotista consegue pedir o resgate; a Glina não tem como fazer por ele.
              </li>
              <li>
                <b className="text-creme-50">Custódia verificada.</b> O dinheiro só sai depois que o verificador confere o registro público, item por item, com
                trilha de auditoria.
              </li>
            </ul>
          </div>
        </section>

        <footer className="mt-14 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-[13px] text-cacau-300">
          <span>Hacklab Glina 2026 · Desafio 08 · dados, pagamentos e cotas fictícios · rede de teste</span>
          <span className="flex gap-4">
            <a href={`${REPO}/blob/main/docs/USO-DE-IA.md`} target="_blank" rel="noreferrer" className="hover:text-creme-50">
              Uso de IA
            </a>
            <Link href="/app" className="hover:text-creme-50">
              Abrir o app
            </Link>
          </span>
        </footer>
      </div>
    </div>
  );
}

function GrupoCaos({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="mt-4">
      <div className="mb-1 text-[11px] uppercase tracking-widest text-cacau-500">{titulo}</div>
      <div className="divide-y divide-white/5">{children}</div>
    </div>
  );
}

function Alavanca({ titulo, defesa, ligado, aoMudar }: { titulo: string; defesa: string; ligado: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1.5 text-[14px] text-creme-100">
      <span>
        {titulo}
        <span className="block text-[12px] text-cacau-300">{defesa}</span>
      </span>
      <input type="checkbox" className="h-5 w-5 shrink-0 accent-[#e8b48a]" checked={ligado} onChange={(e) => aoMudar(e.target.checked)} />
    </label>
  );
}

function Numero({ rotulo, valor, destaque }: { rotulo: string; valor: React.ReactNode; destaque?: boolean }) {
  return (
    <div className={`cartao-palco p-4 ${destaque ? 'ring-1 ring-emerald-400/30' : ''}`}>
      <div className={`font-display text-[30px] font-extrabold tabular-nums ${destaque ? 'text-emerald-300' : 'text-creme-50'}`}>{valor ?? '—'}</div>
      <div className="text-[13px] text-cacau-300">{rotulo}</div>
    </div>
  );
}

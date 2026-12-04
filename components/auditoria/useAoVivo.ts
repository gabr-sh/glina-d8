'use client';

// Uma sessão de demonstração compartilhada pela página inteira: o QR (seção 1), o celular
// emulado (seção 2) e o "fazer de verdade" das falhas (seção 3) usam o mesmo código de sessão.
// Tudo o que o servidor registra para essa sessão volta aqui a cada segundo.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ConfigCaos } from '@/lib/caos';
import type { AvisoDoApp } from '@/lib/avisarPalco';
import { esquecerAcesso } from '@/lib/cliente/acesso';
import type { Painel, TelaAvisada } from './arquitetura';
import { FALHAS, type Falha } from './falhas';

export type Placar = {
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
  /** Página do contrato no explorador público; nulo na rede simulada. */
  contratoLink?: string | null;
  /** O que esta publicação consegue provar ao vivo (sem a peça, o palco mostra a animação). */
  capacidades?: { liquidacaoAtomica: boolean; recuperacao: boolean };
};

const CHAVE = 'glina-sessao-palco';

export function novoCodigo() {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => a[b % a.length]).join('');
}

export function useAoVivo() {
  const [sessao, setSessao] = useState<string | null>(null);
  const [origem, setOrigem] = useState('');
  const [painel, setPainel] = useState<Painel | null>(null);
  const [placar, setPlacar] = useState<Placar | null>(null);
  const [telas, setTelas] = useState<TelaAvisada[]>([]);
  const [agora, setAgora] = useState(() => Date.now());
  /** Muda a cada reinício: o celular emulado usa como chave para recarregar do zero. */
  const [geracao, setGeracao] = useState(0);

  useEffect(() => {
    let s: string | null = null;
    try {
      s = sessionStorage.getItem(CHAVE);
    } catch {
      /* ok */
    }
    s ??= novoCodigo();
    try {
      sessionStorage.setItem(CHAVE, s);
    } catch {
      /* ok */
    }
     
    setSessao(s);
    setOrigem(location.origin);
  }, []);

  // O app dentro do iframe avisa em que tela está.
  useEffect(() => {
    function aoReceber(e: MessageEvent) {
      if (e.origin !== location.origin) return;
      const m = e.data as AvisoDoApp | undefined;
      if (m?.fonte !== 'glina-app') return;
      setTelas((t) => (t[t.length - 1]?.tela === m.tela ? t : [...t, { tela: m.tela, area: m.area, em: m.em }].slice(-40)));
    }
    window.addEventListener('message', aoReceber);
    return () => window.removeEventListener('message', aoReceber);
  }, []);

  // Falhas ligadas pela página: o painel é lido a cada 1 s, e uma leitura que saiu ANTES de o servidor
  // gravar a mudança chegava depois dela com o estado antigo. A chave "ligar a falha" desligava sozinha e
  // ligava de novo no segundo seguinte (o "piscar"). Cada mudança ganha um número; leitura que começou
  // antes da última mudança, ou com uma gravação ainda a caminho, mantém as falhas como a página deixou.
  const versaoCaos = useRef(0);
  const gravandoCaos = useRef(0);
  const caosLocal = useRef<ConfigCaos | null>(null);

  const atualizar = useCallback(async () => {
    if (!sessao) return;
    const versao = versaoCaos.current;
    const r = await fetch(`/api/painel/${sessao}`, { cache: 'no-store' }).catch(() => null);
    if (!r?.ok) return;
    const p = (await r.json()) as Painel;
    if ((gravandoCaos.current > 0 || versao !== versaoCaos.current) && caosLocal.current) p.caos = caosLocal.current;
    setPainel(p);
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

  const mudarCaos = useCallback(
    async (f: (c: ConfigCaos) => void) => {
      if (!painel || !sessao) return;
      const c = structuredClone(painel.caos);
      f(c);
      versaoCaos.current += 1;
      caosLocal.current = c;
      gravandoCaos.current += 1;
      setPainel({ ...painel, caos: c });
      try {
        await fetch(`/api/painel/${sessao}/caos`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(c) });
      } finally {
        gravandoCaos.current -= 1;
      }
      // Gravado: a próxima leitura (que já começa depois da mudança) volta a mandar.
      if (gravandoCaos.current === 0) void atualizar();
    },
    [painel, sessao, atualizar],
  );

  /** Liga só a falha escolhida (desliga as outras) nesta sessão. Sem argumento, desliga tudo. */
  const ligarFalha = useCallback(
    (f?: Falha) =>
      mudarCaos((c) => {
        for (const k of Object.keys(c.banco) as (keyof typeof c.banco)[]) c.banco[k] = false;
        for (const k of Object.keys(c.rede) as (keyof typeof c.rede)[]) c.rede[k] = false;
        Object.assign(c.banco, f?.caos?.banco ?? {});
        Object.assign(c.rede, f?.caos?.rede ?? {});
      }),
    [mudarCaos],
  );

  /** A falha que está ligada agora nesta sessão (lida do servidor). */
  const falhaAtiva = useMemo(() => {
    const c = painel?.caos;
    if (!c) return null;
    return (
      FALHAS.find(
        (f) =>
          f.caos &&
          Object.entries(f.caos.banco ?? {}).every(([k, v]) => c.banco[k as keyof typeof c.banco] === v) &&
          Object.entries(f.caos.rede ?? {}).every(([k, v]) => c.rede[k as keyof typeof c.rede] === v),
      ) ?? null
    );
  }, [painel?.caos]);

  /** Nova sessão: diagrama, linha do tempo e cronômetro começam do zero. */
  const reiniciar = useCallback(() => {
    const s = novoCodigo();
    try {
      sessionStorage.setItem(CHAVE, s);
    } catch {
      /* ok */
    }
    setPainel(null);
    setTelas([]);
    setSessao(s);
    setGeracao((g) => g + 1);
  }, []);

  /** Recomeça também o acesso (sai da conta neste navegador), para ver a criação da passkey de novo. */
  const recomecarDoZero = useCallback(async () => {
    await fetch('/api/sessao', { method: 'DELETE' }).catch(() => {});
    esquecerAcesso();
    reiniciar();
  }, [reiniciar]);

  const atual = painel?.pedidos[0];
  const segundos = useMemo(() => {
    if (!atual) return null;
    const fim = atual.concluidoEm ? new Date(atual.concluidoEm).getTime() : agora;
    return (fim - new Date(atual.inicio).getTime()) / 1000;
  }, [atual, agora]);

  const linkApp = sessao && origem ? `${origem}/app?s=${sessao}` : '';

  return { sessao, origem, painel, placar, telas, segundos, atual, linkApp, geracao, mudarCaos, ligarFalha, falhaAtiva, reiniciar, recomecarDoZero, atualizar };
}

export type AoVivo = ReturnType<typeof useAoVivo>;

export const virgula = (n: number, casas = 1) => n.toFixed(casas).replace('.', ',');

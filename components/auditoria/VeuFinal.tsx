'use client';

// Fecho da operação no raio-x: quando a compra termina (ou uma falha é barrada), o desenho fica
// apagado por baixo e um cartão creme diz o resultado em uma frase, com os números do registro da
// sessão. Some sozinho em 5 s, com um toque em qualquer ponto do raio-x, ou quando começa outra
// compra, simulação ou reinício. Só aparece para resultados recentes: quem abre a página depois não
// vê o cartão de uma compra antiga.

import { useEffect, useState } from 'react';
import type { AoVivo } from './useAoVivo';
import { virgula } from './useAoVivo';

type Tipo = 'ok' | 'barrada' | 'devolvido';
type Resultado = { chave: string; tipo: Tipo; titulo: string; linhas: string[]; em: number; assinatura: string; final: boolean };

const reais = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: c % 100 ? 2 : 0 });
const cotas = (micro: number) => (micro / 1e6).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const FINAIS_DEVOLVIDO: Record<string, string> = {
  EXPIRADO: 'Nada foi cobrado',
  RECUSADO: 'Nada foi cobrado',
  banco_recusou_pagamento: 'Nada foi cobrado',
  VALOR_DIVERGENTE: 'Pix devolvido',
  FALHA_EMISSAO: 'Pix devolvido',
};
const FINAIS_BARRADA: Record<string, string> = {
  aviso_recusado: 'Aviso de pagamento falso bloqueado',
  assinatura_recusada: 'Assinatura que não confere bloqueada',
  webhook_repetido_ignorado: 'Aviso repetido bloqueado',
};

function resultadoDe(vivo: AoVivo): Resultado | null {
  const p = vivo.atual;
  if (!p) return null;
  const eventos = (vivo.painel?.eventos ?? []).filter((e) => e.pedido_id === p.id).sort((a, b) => Number(b.id) - Number(a.id));
  // Último acontecimento do pedido: o cartão só aparece depois de alguns segundos sem nada novo.
  const ultimo = eventos[0];
  const em = Math.max(ultimo ? new Date(ultimo.criado_em).getTime() : 0, p.concluidoEm ? new Date(p.concluidoEm).getTime() : 0);
  const assinatura = `${ultimo?.id ?? '-'}-${p.estado}`;
  const defesas = Array.from(new Set(eventos.filter((e) => FINAIS_BARRADA[e.tipo]).map((e) => FINAIS_BARRADA[e.tipo])));
  const fimDevolvido = eventos.find((e) => FINAIS_DEVOLVIDO[e.tipo] || (e.tipo === 'transicao' && e.para_estado && FINAIS_DEVOLVIDO[e.para_estado]));

  // Um cartão por operação (a chave é o pedido), com o desfecho final. As defesas que agiram no
  // caminho (aviso repetido, aviso falso…) entram como linhas do mesmo cartão, e não como cartões
  // separados: antes, "Webhook fora de ordem" mostrava três cartões em sequência.
  if (p.concluidoEm) {
    const linhas = [`${cotas(p.cotasMicro)} cotas compradas`, reais(p.valorCentavos)];
    if (vivo.segundos != null) linhas.push(`do Pix às cotas em ${virgula(vivo.segundos)} s`);
    linhas.push(...defesas);
    linhas.push('gravado no registro público');
    return { chave: p.id, tipo: 'ok', titulo: 'Operação concluída', linhas, em, assinatura, final: true };
  }
  if (fimDevolvido) {
    const nome = fimDevolvido.tipo === 'transicao' ? fimDevolvido.para_estado! : fimDevolvido.tipo;
    return { chave: p.id, tipo: 'devolvido', titulo: FINAIS_DEVOLVIDO[nome], linhas: [vivo.parada?.motivo ?? 'nenhuma cota foi emitida', ...defesas], em, assinatura, final: true };
  }
  if (defesas.length) {
    return { chave: p.id, tipo: 'barrada', titulo: 'Falha barrada', linhas: [...defesas, 'nenhuma cota a mais, nenhum centavo a mais'], em, assinatura, final: false };
  }
  return null;
}

const COR: Record<Tipo, string> = { ok: '#3B6D11', barrada: '#BA7517', devolvido: '#A32D2D' };

function Icone({ tipo }: { tipo: Tipo }) {
  return (
    <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-white" style={{ background: COR[tipo] }} aria-hidden>
      <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {tipo === 'ok' && <path d="M5 12.5l4.5 4.5L19 7.5" />}
        {tipo === 'barrada' && <path d="M12 3l7 3v5.5c0 4.2-2.9 7.8-7 9.5-4.1-1.7-7-5.3-7-9.5V6l7-3z M9 12l2.2 2.2L15.5 10" />}
        {tipo === 'devolvido' && <path d="M9 14L4 9l5-5 M4 9h10.5a5.5 5.5 0 010 11H11" />}
      </svg>
    </span>
  );
}

/** Envolve o desenho do raio-x: apaga o desenho e mostra o cartão do resultado por alguns segundos. */
/** Envolve o desenho do raio-x: apaga o desenho e mostra o cartão do resultado por alguns segundos. */
export function VeuFinal({ vivo, children }: { vivo: AoVivo; children: React.ReactNode }) {
  const r = resultadoDe(vivo);
  const chave = r?.chave ?? null;
  const assinatura = r?.assinatura ?? null;
  const em = r?.em ?? 0;
  const final = r?.final ?? false;
  const [mostrando, setMostrando] = useState<string | null>(null);
  // Pedido que já ganhou o seu cartão: cada operação mostra um só, uma vez.
  const [jaMostrado, setJaMostrado] = useState<string | null>(null);

  useEffect(() => {
    if (!chave || chave === jaMostrado) return;
    // Só resultados de agora (20 s de folga para relógios diferentes entre servidor e navegador).
    if (Date.now() - em > 20_000) return;
    // Espera a operação assentar: cada evento novo do pedido reinicia a espera. Desfecho final, 2,5 s;
    // defesa com o pedido ainda aberto, 6 s (a compra pode seguir e terminar, e aí vale o final).
    const abrir = setTimeout(
      () => {
        setJaMostrado(chave);
        setMostrando(chave);
      },
      final ? 2_500 : 6_000,
    );
    return () => clearTimeout(abrir);
  }, [chave, assinatura, em, final, jaMostrado]);

  useEffect(() => {
    if (!mostrando) return;
    const fechar = setTimeout(() => setMostrando(null), 5_000);
    return () => clearTimeout(fechar);
  }, [mostrando]);

  const visivel = !!r && mostrando === r.chave;

  return (
    <div className="relative" onClick={visivel ? () => setMostrando(null) : undefined} data-testid="veu-final-area">
      <div className={`transition-[opacity,filter] duration-500 motion-reduce:transition-none ${visivel ? 'opacity-[0.28] saturate-[0.3]' : ''}`}>{children}</div>
      {visivel && r && (
        <div className="absolute inset-0 z-10 flex cursor-pointer items-center justify-center p-4" role="status" aria-live="polite" data-testid="veu-final" data-tipo={r.tipo}>
          <div className="flex max-w-[440px] items-center gap-4 rounded-2xl bg-creme-100 px-5 py-4 text-tinta shadow-[0_18px_40px_-12px_rgba(0,0,0,0.6)] motion-safe:animate-[surgir_300ms_ease-out]">
            <Icone tipo={r.tipo} />
            <div className="flex min-w-0 flex-col gap-0.5">
              <b className="font-display text-[21px] font-semibold leading-tight" style={{ color: COR[r.tipo] }}>
                {r.titulo}
              </b>
              {r.linhas.map((l) => (
                <span key={l} className="text-[14px] leading-snug text-cacau-700">
                  {l}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

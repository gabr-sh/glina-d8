'use client';

// Seção 1 · o teste real. O objetivo do desafio em uma frase, o QR para fazer no próprio
// celular (ou neste computador) e a lista de marcos que se marca sozinha enquanto a pessoa avança.

import { Qr } from '@/components/Qr';
import { HachurasDePontos } from '@/components/Particulas';
import { marcosDaJornada } from './arquitetura';
import { Cronometro, Marcos } from './pecas';
import type { AoVivo } from './useAoVivo';

const ABOBADA = Array.from({ length: 56 }, (_, i) => Math.round(14 + 76 * (1 - Math.sin((Math.PI * i) / 55))));
const CORES_ABOBADA = ABOBADA.map((_, i) => (i % 6 === 0 ? '#C9A48A' : '#8A6E4C'));

export function SecaoTeste({ vivo }: { vivo: AoVivo }) {
  const marcos = marcosDaJornada(vivo.painel, vivo.telas);
  const feitos = marcos.filter((m) => m.feito).length;

  return (
    <section id="teste" className="scroll-mt-20 pt-8">
      <div className="grid items-start gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <div className="mb-6 max-w-[520px]">
            <HachurasDePontos alturas={ABOBADA} cores={CORES_ABOBADA} alinhar="start" altura={80} />
          </div>
          <p className="l-editorial text-pessego-400">Desafio 08 · Do Pix à cota em 60 segundos</p>
          <h1 className="mt-3 font-display text-[42px] font-medium leading-[1.03] tracking-[-0.035em] text-creme-50 sm:text-[56px]">
            A engrenagem é nossa.
            <br />
            <span className="text-pessego-400">O volante é seu.</span>
          </h1>
          <p className="mt-5 max-w-[580px] text-[18px] leading-relaxed text-creme-200">
            Pague com Pix e receba cotas de um fundo global em menos de um minuto, entrando com o rosto. Sem senha, sem 12 palavras, sem termos técnicos. Na
            hora de resgatar, a decisão aparece de propósito, e só o investidor pode tomá-la.
          </p>

          <div className="mt-7 grid max-w-[620px] gap-3 sm:grid-cols-3">
            <Resumo titulo="Invisível" texto="carteira, rede, taxa de rede e emissão acontecem sem aparecer" />
            <Resumo titulo="Consciente" texto="o investidor lê em português o que assina, na compra e no resgate" />
            <Resumo titulo="Auditável" texto="cada cota tem um registro público que qualquer pessoa confere" />
          </div>

          <div className="mt-7 flex flex-wrap gap-3 text-[14px]">
            <a href="#emulador" className="bg-pessego-500 px-5 py-3 font-display font-semibold text-creme-50 hover:bg-pessego-400">
              Ver por dentro, no celular emulado ↓
            </a>
            <a href="#falhas" className="px-5 py-3 text-creme-100 ring-1 ring-white/20 hover:bg-white/5">
              Tente quebrar
            </a>
            <a href="#entrega" className="px-5 py-3 text-creme-100 ring-1 ring-white/20 hover:bg-white/5">
              Pedido × entregue
            </a>
          </div>
        </div>

        <div className="cartao-palco p-6">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
            <div className="flex flex-col items-center text-center">
              <div className="bg-creme-100 p-3">
                {vivo.linkApp ? <Qr texto={vivo.linkApp} tamanho={176} rotulo="QR Code para abrir a jornada no celular" /> : <div className="h-[176px] w-[176px]" />}
              </div>
              <div className="mt-2 font-mono text-[12px] text-cacau-300">sessão {vivo.sessao ?? '……'}</div>
            </div>
            <div className="flex-1">
              <p className="text-[17px] font-semibold text-creme-50">Faça a jornada de verdade</p>
              <p className="mt-1 text-[14px] leading-snug text-cacau-300">
                Aponte a câmera do celular, ou abra neste computador. Rede de teste, Pix simulado, nenhum cadastro. Esta página acompanha ao vivo.
              </p>
              <a
                href={vivo.linkApp || '/app'}
                target="_blank"
                rel="noreferrer"
                className="mt-4 block bg-pessego-500 px-4 py-3 text-center font-display text-[15px] font-semibold text-creme-50 hover:bg-pessego-400"
                data-testid="abrir-neste-computador"
              >
                Fazer neste dispositivo ↗
              </a>
              <p className="mt-3 border-l-2 border-[#D9B07A] pl-3 text-[13px] leading-snug text-cacau-300" data-testid="dica-email">
                <b className="text-creme-100">Sem rosto ou digital aqui?</b> No app, toque em “Testar com e-mail”: qualquer e-mail serve, até
                inventado, e o mesmo e-mail volta para a mesma conta. O app explica por que o padrão é a biometria.
              </p>
            </div>
          </div>

          <div className="mt-6 border-t border-white/10 pt-4">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[13px] font-semibold uppercase tracking-[0.12em] text-cacau-300">Sua jornada, ao vivo</span>
              <span className="font-numero text-[15px] text-creme-100">
                {feitos}/{marcos.length}
              </span>
            </div>
            <Marcos marcos={marcos} compacto />
            <div className="mt-4">
              <Cronometro segundos={vivo.segundos} concluido={!!vivo.atual?.concluidoEm} tamanho="p" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function Resumo({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="border-t-2 border-pessego-500 pt-2">
      <div className="text-[14px] font-semibold text-creme-50">{titulo}</div>
      <div className="mt-0.5 text-[13px] leading-snug text-cacau-300">{texto}</div>
    </div>
  );
}

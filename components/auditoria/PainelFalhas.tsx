'use client';

// "Tente quebrar", agora dentro da seção Por dentro, ao lado do celular emulado.
//
// Antes, as falhas tinham seção própria com um diagrama roteirizado (uma animação escrita à mão
// para cada falha). Na mentoria veio a pergunta certa: como provar que aquilo não é só um desenho?
// Agora não há desenho. Escolher uma falha liga a falha DE VERDADE no servidor, só nesta sessão,
// e "Reproduzir ao vivo" faz o celular emulado comprar sozinho: o que o diagrama mostra é o que o
// servidor registrou. As falhas que não dá para provocar pelo navegador (perder o celular, a
// liquidação atômica, a assinatura de outra pessoa) aparecem como explicação + o teste que prova.

import { FALHAS, type Falha } from './falhas';
import type { AoVivo } from './useAoVivo';

export type EstadoPiloto = {
  falha: Falha | null;
  etapa: 'reiniciando' | 'ligando' | 'aguardando-app' | 'rodando' | 'fim';
  mensagem?: string;
  /** Sessão de antes do reinício: a falha só é ligada quando a sessão nova já estiver carregada. */
  sessaoAntiga?: string | null;
};

const GRUPOS = ['Pix e webhook', 'Rede', 'Assinatura e acesso', 'Nível difícil'] as const;

/** Dá para provocar ao vivo quando existe uma alavanca de caos no servidor para ela. */
export const aoVivo = (f: Falha | null) => !f || !!f.caos;

const TEXTO_ETAPA: Record<EstadoPiloto['etapa'], string> = {
  reiniciando: 'Abrindo uma sessão nova…',
  ligando: 'Ligando a falha no servidor…',
  'aguardando-app': 'Esperando o app abrir…',
  rodando: 'O celular está comprando sozinho. Acompanhe o diagrama.',
  fim: 'Pronto. Confira o diagrama e o registro passo a passo.',
};

export function PainelFalhas({
  vivo,
  escolhida,
  aoEscolher,
  piloto,
  aoReproduzir,
  aoParar,
}: {
  vivo: AoVivo;
  /** `null` = jornada normal, sem falha. */
  escolhida: Falha | null;
  aoEscolher: (f: Falha | null) => void;
  piloto: EstadoPiloto | null;
  aoReproduzir: (f: Falha | null) => void;
  aoParar: () => void;
}) {
  const ativaAqui = escolhida ? vivo.falhaAtiva?.id === escolhida.id : !vivo.falhaAtiva;
  const rodando = !!piloto && piloto.etapa !== 'fim';

  return (
    <div id="falhas" className="area-falhas cartao-palco flex scroll-mt-24 flex-col gap-3 p-4" data-testid="painel-caos">
      <div>
        <div className="text-[12px] uppercase tracking-[0.14em] text-cacau-500">Tente quebrar</div>
        <p className="mt-1 text-[13px] leading-snug text-cacau-300">
          Escolha uma falha. Ela é ligada de verdade no servidor, só nesta sessão, e o celular ao lado compra sozinho.
        </p>
      </div>

      {/* Lista */}
      <div className="flex flex-col gap-2.5" role="listbox" aria-label="Falhas para testar">
        <ItemFalha titulo="Jornada normal" sub="sem falha" ativo={escolhida === null} aoVivo onClick={() => aoEscolher(null)} />
        {GRUPOS.map((g) => (
          <div key={g} className="flex flex-col gap-1">
            <div className="pt-1 text-[11px] uppercase tracking-[0.12em] text-cacau-500">{g}</div>
            {FALHAS.filter((f) => f.grupo === g).map((f) => (
              <ItemFalha
                key={f.id}
                titulo={f.titulo}
                sub={aoVivo(f) ? 'ao vivo' : 'explicação e teste'}
                ativo={escolhida?.id === f.id}
                aoVivo={aoVivo(f)}
                onClick={() => aoEscolher(f)}
              />
            ))}
          </div>
        ))}
      </div>

      {/* Detalhe da escolhida */}
      <div className="border-t border-white/10 pt-3" data-testid="falha-escolhida">
        {escolhida && <p className="text-[14px] font-semibold leading-snug text-creme-50">{escolhida.pergunta}</p>}
        {aoVivo(escolhida) ? (
          <div className="mt-2 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => (rodando ? aoParar() : aoReproduzir(escolhida))}
              className={`min-h-[44px] px-4 font-display text-[14.5px] font-semibold ${rodando ? 'text-creme-50 ring-1 ring-white/30 hover:bg-white/5' : 'bg-pessego-500 text-tinta hover:bg-pessego-400'}`}
              data-testid="reproduzir-ao-vivo"
            >
              {rodando ? '■ Parar' : '▶ Reproduzir ao vivo'}
            </button>
            {escolhida && !rodando && (
              <button
                type="button"
                onClick={() => vivo.ligarFalha(ativaAqui ? undefined : escolhida)}
                className="text-left text-[12.5px] text-pessego-300 underline underline-offset-2"
              >
                {ativaAqui ? 'Desligar a falha' : 'Só ligar a falha e fazer eu mesmo no celular'}
              </button>
            )}
            {piloto && (
              <p className="text-[12.5px] leading-snug text-[#D9B07A]" aria-live="polite" data-testid="piloto-estado">
                {piloto.mensagem ?? TEXTO_ETAPA[piloto.etapa]}
              </p>
            )}
            {!piloto && ativaAqui && escolhida && <p className="text-[12.5px] text-[#D9B07A]">Ligada nesta sessão.</p>}
          </div>
        ) : (
          escolhida && (
            <div className="mt-2 flex flex-col gap-2 text-[12.5px] leading-snug text-cacau-300">
              <p className="text-[#D9B07A]">Não dá para provocar pelo navegador. A prova é o teste automatizado:</p>
              <ul className="list-disc space-y-1 pl-4">
                {escolhida.resolucao.slice(0, 2).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <p>
                <span className="text-cacau-500">Código:</span> <code className="text-pessego-300">{escolhida.onde}</code>
              </p>
              <p>
                <span className="text-cacau-500">Testes:</span> {escolhida.testes.join(' · ')}
              </p>
            </div>
          )
        )}
      </div>
    </div>
  );
}

function ItemFalha({ titulo, sub, ativo, aoVivo, onClick }: { titulo: string; sub: string; ativo: boolean; aoVivo: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="option"
      aria-selected={ativo}
      onClick={onClick}
      className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-left ring-1 transition-colors ${
        ativo ? 'bg-pessego-500/20 ring-pessego-400' : 'ring-white/10 hover:bg-white/5'
      }`}
    >
      <span className="text-[13.5px] font-semibold text-creme-50">{titulo}</span>
      <span className={`shrink-0 text-[11px] ${aoVivo ? 'text-[#A9C6A1]' : 'text-cacau-500'}`}>{aoVivo ? `● ${sub}` : `○ ${sub}`}</span>
    </button>
  );
}

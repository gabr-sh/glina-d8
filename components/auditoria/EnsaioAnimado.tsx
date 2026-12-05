'use client';

// "Perdi o celular" onde o ensaio ao vivo não roda (por exemplo, em produção sem o controlador de
// recuperação publicado na rede). A janela mostra a GRAVAÇÃO do ensaio ao vivo: o app de verdade nos
// dois celulares, rodando na rede simulada, do início ao acesso restaurado. A janela diz que é uma
// gravação; o mesmo ensaio roda ao vivo localmente e é verificado pelos testes automatizados.

import { useEffect, useRef, useState } from 'react';

export function EnsaioAnimado({ aoFechar }: { aoFechar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [tocando, setTocando] = useState(false);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    document.addEventListener('keydown', esc);
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', esc);
      document.documentElement.style.overflow = '';
    };
  }, [aoFechar]);

  function assistir() {
    void video.current?.play();
  }

  return (
    <div className="rolagem-creme fixed inset-0 z-[80] overflow-auto bg-[#151311]/[0.97] backdrop-blur-sm" role="dialog" aria-modal="true" aria-label="Perdi o celular: gravação do ensaio ao vivo" data-testid="ensaio-animado">
      <div className="mx-auto flex min-h-full max-w-[1500px] flex-col gap-4 p-5">
        <header className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[12px] uppercase tracking-[0.14em] text-[#D9B07A]">Gravação do ensaio ao vivo · nível difícil</div>
            <h2 className="mt-1 font-display text-[24px] font-semibold text-creme-50">Perdi o celular: dois aparelhos, a mesma conta</h2>
            <p className="mt-1 max-w-[860px] text-[13.5px] leading-snug text-cacau-300">
              Nesta publicação a recuperação ainda não está na rede, então aqui você vê a gravação do ensaio ao vivo: o app de verdade nos dois celulares, cada
              um com a própria sessão e a própria chave, falando com o mesmo servidor na rede simulada. O mesmo ensaio é verificado pelos testes automatizados.
            </p>
          </div>
          <button type="button" onClick={aoFechar} className="shrink-0 px-3 py-2 text-[13px] text-cacau-300 ring-1 ring-white/15 hover:bg-white/5" data-testid="ensaio-fechar">
            ✕ Fechar (Esc)
          </button>
        </header>

        <div className="relative ring-1 ring-white/10">
          <video
            ref={video}
            src="/ensaio/perdi-o-celular.webm"
            className="block w-full bg-black"
            style={{ maxHeight: 'calc(100dvh - 230px)' }}
            controls
            muted
            playsInline
            preload="auto"
            onPlay={() => setTocando(true)}
            data-testid="ensaio-video"
          />
          {!tocando && (
            <button
              type="button"
              onClick={assistir}
              className="absolute inset-0 grid place-items-center bg-black/40 transition-colors hover:bg-black/30"
              data-testid="ensaio-comecar"
            >
              <span className="bg-pessego-500 px-6 py-3 font-display text-[16px] font-semibold text-tinta">▶ Assistir ao ensaio</span>
            </button>
          )}
        </div>

        <section className="border-l-2 border-[#7FA37A] bg-[#7FA37A]/[0.08] px-3 py-2.5" data-testid="ensaio-fim">
          <h3 className="text-[12px] uppercase tracking-[0.12em] text-[#A9C6A1]">O que acontece no ensaio</h3>
          <p className="mt-1.5 text-[13px] leading-snug text-creme-100">
            O investidor compra cotas e cria o kit de emergência. Perde o celular. No celular novo, abre o kit e cria uma chave nova; a Glina confere. Durante a
            espera, as cotas ficam bloqueadas e o celular antigo pode cancelar. Depois, a chave perdida sai e a nova entra, na mesma operação: mesma conta, mesmas
            cotas, e o celular antigo perde até a sessão aberta.
          </p>
        </section>
      </div>
    </div>
  );
}

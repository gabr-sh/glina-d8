'use client';

// "Invisível quando ajuda. Visível quando importa."
// Tudo o que é técnico fica dentro desta camada, fechada por padrão. O linter anti-jargão e o
// teste de navegador ignoram apenas o conteúdo marcado com data-camada-tecnica.

export function CamadaTecnica({ titulo = 'Detalhes técnicos', children }: { titulo?: string; children: React.ReactNode }) {
  return (
    <details data-camada-tecnica className="group rounded-2xl bg-creme-200/60 px-4 py-3 text-sm text-tinta-suave">
      <summary className="cursor-pointer select-none font-medium text-tinta-suave marker:text-cacau-500">{titulo}</summary>
      <div className="mt-3 space-y-2 break-all font-mono text-[12.5px] leading-relaxed">{children}</div>
    </details>
  );
}

export function LinhaTecnica({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <span className="font-sans text-[11px] uppercase tracking-wide text-cacau-500">{rotulo}</span>
      <div className="text-tinta">{children}</div>
    </div>
  );
}

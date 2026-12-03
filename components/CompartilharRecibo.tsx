'use client';

// Compartilhar o comprovante pelo menu nativo do celular (WhatsApp, Mensagens, e-mail…).
// Sem esse menu (alguns computadores), copia o endereço.

import { useState } from 'react';

export function CompartilharRecibo({ codigo }: { codigo: string }) {
  const [aviso, setAviso] = useState<string | null>(null);

  async function compartilhar() {
    const url = location.href.split('#')[0];
    const dados = { title: `Comprovante ${codigo} · Glina`, text: `Comprovante do meu investimento na Glina (pedido ${codigo}, demonstração).`, url };
    try {
      if (navigator.share) {
        await navigator.share(dados);
        return;
      }
      await navigator.clipboard.writeText(url);
      setAviso('Endereço copiado. É só colar onde quiser.');
    } catch {
      /* a pessoa fechou o menu: nada a fazer */
    }
  }

  return (
    <div>
      <button className="botao-secundario" onClick={compartilhar}>
        Compartilhar comprovante
      </button>
      {aviso && (
        <p role="status" className="mt-2 text-center text-[14px] text-tinta-suave">
          {aviso}
        </p>
      )}
    </div>
  );
}

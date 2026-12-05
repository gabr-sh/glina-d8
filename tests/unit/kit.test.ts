// Kit de emergência (lib/cliente/kit.ts): embala e abre a chave, com e sem PIN, e lê o kit antigo.

import { describe, it, expect } from 'vitest';
import { generatePrivateKey } from 'viem/accounts';
import { abrirKit, chaveDoKitAntigo, embalarKit, kitDoEndereco, kitPedePin, linkDoKit, PinErrado } from '@/lib/cliente/kit';

describe('Kit de emergência', () => {
  it('sem PIN: o link abre a mesma chave, e nada no link é hexadecimal', async () => {
    const chave = generatePrivateKey();
    const kit = await embalarKit(chave);
    expect(kitPedePin(kit)).toBe(false);
    const link = linkDoKit(kit, 'https://glina.exemplo');
    expect(link).toMatch(/^https:\/\/glina\.exemplo\/app\/recuperar#kit=g1\./);
    expect(link).not.toMatch(/0x[0-9a-f]{6,}/i);
    const lido = kitDoEndereco(new URL(link).hash);
    expect(lido).toBe(kit);
    expect(await abrirKit(lido!)).toBe(chave);
  });

  it('com PIN: abre só com o PIN certo', async () => {
    const chave = generatePrivateKey();
    const kit = await embalarKit(chave, '482913');
    expect(kitPedePin(kit)).toBe(true);
    expect(kit).not.toContain(chave.slice(2, 20));
    await expect(abrirKit(kit, '000000')).rejects.toBeInstanceOf(PinErrado);
    await expect(abrirKit(kit)).rejects.toBeInstanceOf(PinErrado);
    expect(await abrirKit(kit, '482913')).toBe(chave);
  });

  it('PIN precisa ter 6 números', async () => {
    await expect(embalarKit(generatePrivateKey(), '12a456')).rejects.toThrow(/6 números/);
  });

  it('kit do formato antigo (.txt) continua sendo lido', () => {
    const chave = generatePrivateKey();
    const txt = `KIT DE EMERGÊNCIA GLINA\n\nEndereço da chave: 0x${'a'.repeat(40)}\nChave: ${chave}\n`;
    expect(chaveDoKitAntigo(txt)).toBe(chave.toLowerCase());
    expect(chaveDoKitAntigo('nada aqui')).toBeNull();
  });

  it('endereço sem kit, ou com lixo, não vira kit', () => {
    expect(kitDoEndereco('')).toBeNull();
    expect(kitDoEndereco('#kit=abc')).toBeNull();
    expect(kitDoEndereco('#outra=1')).toBeNull();
  });
});

import { describe, it, expect } from 'vitest';
import { P256, PublicKey, Signature, WebAuthnP256 } from 'ox';
import { calcularPrevia, PARAMETROS_CATALOGO, PARAMETROS_EXEMPLO_GUIA, reaisParaCentavos, formatarCotas, paraCentesimo } from '@/lib/dinheiro';
import { gerarTxid, gerarEndToEndId, TXID_VALIDO, assinarWebhook, verificarAssinaturaWebhook, pixParaCentavos } from '@/lib/pix';
import { calcularDesafio, verificarAssinatura } from '@/lib/autenticacao';
import { podeTransicionar } from '@/lib/estados';

describe('prévia de custos', () => {
  it('catálogo D-2: R$ 1.000 → IOF R$ 10, US$ 194,11, taxa US$ 10, 18,41 cotas', () => {
    const p = calcularPrevia(100_000, PARAMETROS_CATALOGO);
    expect(p.iofCentavos).toBe(1_000);
    expect(p.dolaresCentavos).toBe(19_411);
    expect(p.investidoCentavosUsd).toBe(18_411);
    expect(p.cotasMicro).toBe(18_411_000);
    expect(formatarCotas(p.cotasMicro)).toBe('18,41');
  });
  it('exemplo do guia oficial: R$ 100 → 10 cotas', () => {
    expect(calcularPrevia(10_000, PARAMETROS_EXEMPLO_GUIA).cotasMicro).toBe(10_000_000);
  });
  it('recusa valores fora dos limites', () => {
    expect(() => calcularPrevia(9_999)).toThrow(/mínimo/);
    expect(() => calcularPrevia(10_000_000)).toThrow(/máximo/);
  });
  it('catálogo: mínimo de R$ 500 (com R$ 100, a tarifa fixa comeria metade do valor)', () => {
    expect(() => calcularPrevia(49_999, PARAMETROS_CATALOGO)).toThrow(/R\$\s?500,00/);
    expect(calcularPrevia(50_000, PARAMETROS_CATALOGO).cotasMicro).toBeGreaterThan(0);
    // O exemplo do guia, sem custos, continua valendo a partir de R$ 100.
    expect(calcularPrevia(10_000, PARAMETROS_EXEMPLO_GUIA).cotasMicro).toBe(10_000_000);
  });
  it('a conta da tela fecha: pago − IOF − tarifa = o que vai para o fundo', () => {
    const p = calcularPrevia(100_000, PARAMETROS_CATALOGO);
    expect(p.taxaCentavos).toBe(5_100);
    expect(p.fundoCentavos).toBe(100_000 - 1_000 - 5_100);
  });
  it('cotas na tela são truncadas, e as partes somam o todo', () => {
    expect(formatarCotas(18_411_000)).toBe('18,41');
    expect(formatarCotas(945_000)).toBe('0,94');
    const metade = paraCentesimo(Math.floor(18_411_000 / 2));
    expect(formatarCotas(metade)).toBe('9,20');
    expect(formatarCotas(18_411_000 - metade)).toBe('9,21');
  });
  it('lê o que a pessoa digita', () => {
    expect(reaisParaCentavos('R$ 1.000,50')).toBe(100_050);
    expect(reaisParaCentavos('250')).toBe(25_000);
  });
});

describe('Pix simulado', () => {
  it('gera txid e endToEndId nos formatos da API Pix', () => {
    expect(gerarTxid()).toMatch(TXID_VALIDO);
    expect(gerarEndToEndId()).toMatch(/^E99999999\d{12}[A-Z0-9]{11}$/);
  });
  it('valor no formato "100.00"', () => {
    expect(pixParaCentavos('100.00')).toBe(10_000);
    expect(() => pixParaCentavos('100')).toThrow();
  });
  it('assinatura do webhook: válida, forjada, adulterada e antiga', () => {
    const corpo = '{"pix":[]}';
    expect(verificarAssinaturaWebhook(corpo, assinarWebhook(corpo, 's'), 's').ok).toBe(true);
    expect(verificarAssinaturaWebhook(corpo, assinarWebhook(corpo, 'golpista'), 's').ok).toBe(false);
    expect(verificarAssinaturaWebhook(corpo + ' ', assinarWebhook(corpo, 's'), 's').ok).toBe(false);
    const antiga = assinarWebhook(corpo, 's', Math.floor(Date.now() / 1000) - 3600);
    expect(verificarAssinaturaWebhook(corpo, antiga, 's')).toEqual({ ok: false, motivo: 'assinatura fora da janela de tempo' });
    expect(verificarAssinaturaWebhook(corpo, null, 's').ok).toBe(false);
  });
});

describe('assinatura com passkey (WebAuthn P-256) verificada no servidor', () => {
  const chave = P256.randomPrivateKey();
  const publica = PublicKey.toHex(P256.getPublicKey({ privateKey: chave }), { includePrefix: false });
  const desafio = calcularDesafio('Eu autorizo a compra de 18,41 cotas…', 'nonce-unico');

  function assinarComoAutenticador(challenge: `0x${string}`, origin = 'https://glina-d8.vercel.app') {
    const { metadata, payload } = WebAuthnP256.getSignPayload({ challenge, origin, rpId: 'glina-d8.vercel.app' });
    const sig = P256.sign({ payload, privateKey: chave, hash: true });
    return { tipo: 'passkey' as const, credencialId: 'x', metadata, assinatura: Signature.toHex(sig) };
  }

  it('aceita a assinatura do texto correto', async () => {
    expect(await verificarAssinatura(desafio, publica, assinarComoAutenticador(desafio), 'https://glina-d8.vercel.app')).toBe(true);
  });
  it('recusa se o texto (desafio) for outro', async () => {
    const outro = calcularDesafio('Eu autorizo a compra de 999 cotas…', 'nonce-unico');
    expect(await verificarAssinatura(outro, publica, assinarComoAutenticador(desafio))).toBe(false);
  });
  it('recusa assinatura feita em outro site (phishing)', async () => {
    expect(await verificarAssinatura(desafio, publica, assinarComoAutenticador(desafio, 'https://glina-falsa.com'), 'https://glina-d8.vercel.app')).toBe(false);
  });
});

describe('máquina de estados', () => {
  it('sucesso só existe depois da emissão', () => {
    expect(podeTransicionar('AGUARDANDO_PAGAMENTO', 'CONCLUIDO')).toBe(false);
    expect(podeTransicionar('PAGO', 'CONCLUIDO')).toBe(false);
    expect(podeTransicionar('EMITINDO', 'CONCLUIDO')).toBe(true);
    expect(podeTransicionar('CONCLUIDO', 'EMITINDO')).toBe(false);
  });
});

// O QR acompanha o idioma da página: em português abre o app em português; trocando para inglês,
// aparece outro QR, que abre o app em inglês, mesmo num celular que estava no outro idioma.

import { test, expect, type Browser } from '@playwright/test';

/** Abre o link do QR num celular com `guardado` como idioma já salvo; devolve o que o app mostrou. */
async function escanear(browser: Browser, baseURL: string, link: string, guardado: 'pt' | 'en') {
  const ctx = await browser.newContext({ baseURL });
  const cel = await ctx.newPage();
  await cel.goto('/favicon.ico');
  await cel.evaluate((v) => localStorage.setItem('glina-idioma', v), guardado);
  await cel.goto(link);
  await expect(cel.getByTestId('abertura')).toBeVisible();
  await cel.waitForTimeout(1500);
  const lang = await cel.locator('html').getAttribute('lang');
  const texto = await cel.locator('body').innerText();
  await ctx.close();
  return { lang, texto };
}

test('o QR muda com o idioma e abre o app só no idioma escolhido', async ({ page, browser, baseURL }) => {
  await page.goto('/');
  const qr = page.getByTestId('qr-jornada');
  await expect(qr.locator('svg')).toBeVisible();

  // Português: o QR leva lang=pt, e o app abre todo em português, mesmo num celular que estava em inglês.
  await expect(qr).toHaveAttribute('data-link', /\/app\?s=[A-Z0-9]+&lang=pt$/);
  const svgPt = await qr.innerHTML();
  const emPt = await escanear(browser, baseURL!, (await qr.getAttribute('data-link'))!, 'en');
  expect(emPt.lang).toBe('pt-BR');
  expect(emPt.texto).toContain('Experimentar agora');

  // Inglês: outro QR, com lang=en, e o app abre todo em inglês, mesmo num celular que estava em português.
  await page.getByTestId('idioma-en').first().click();
  await expect(qr).toHaveAttribute('data-link', /&lang=en$/);
  await page.waitForTimeout(500);
  expect(await qr.innerHTML()).not.toBe(svgPt);
  const emEn = await escanear(browser, baseURL!, (await qr.getAttribute('data-link'))!, 'pt');
  expect(emEn.lang).toBe('en');
  expect(emEn.texto).not.toMatch(/Experimentar agora|Já tenho acesso|Perdi meu celular|Simulação com dados fictícios/);
});

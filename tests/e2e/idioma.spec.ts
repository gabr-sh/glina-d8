// Trocar o idioma da página não muda o QR: ele leva só o link da sessão, sem "?lang".
// O idioma do celular é escolhido no próprio app.

import { test, expect } from '@playwright/test';

test('o QR da página é o mesmo em português e em inglês', async ({ page }) => {
  await page.goto('/');
  const qr = page.locator('#teste [role="img"]').first();
  await expect(qr.locator('svg')).toBeVisible();
  const emPortugues = await qr.innerHTML();

  await page.getByTestId('idioma-en').first().click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.waitForTimeout(500);
  expect(await qr.innerHTML()).toBe(emPortugues);

  await page.getByTestId('idioma-pt').first().click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'pt-BR');
  await page.waitForTimeout(500);
  expect(await qr.innerHTML()).toBe(emPortugues);

  // O link de "Abrir neste computador" é o mesmo do QR e não carrega idioma.
  const href = await page.locator('#teste a[href*="/app?s="]').first().getAttribute('href');
  expect(href).toMatch(/\/app\?s=[A-Z0-9]+$/);
});

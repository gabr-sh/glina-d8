import { test, expect } from '@playwright/test';

// Tour da Lina na seção 2. Em testes ele não abre sozinho (navegador controlado); ?tour=1 força.

test('tour da seção Por dentro: abre ao chegar na seção, passa por todas as áreas e some no fim', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/?tour=1');
  await page.locator('#emulador').scrollIntoViewIfNeeded();
  const tour = page.getByTestId('tour-por-dentro');
  await expect(tour).toBeVisible();
  await expect(page.getByTestId('tour-contador')).toHaveText('1 de 8');
  for (let n = 2; n <= 8; n++) {
    await page.getByTestId('tour-proximo').click();
    await expect(page.getByTestId('tour-contador')).toHaveText(`${n} de 8`);
  }
  await expect(page.getByTestId('tour-proximo')).toHaveText('Começar a testar');
  await page.getByTestId('tour-proximo').click();
  await expect(tour).toHaveCount(0);
  // Depois do tour, a seção funciona normalmente.
  await page.getByTestId('painel-caos').getByRole('button', { name: /Webhook repetido/ }).click();
  await expect(page.getByTestId('painel-caos').getByTestId('reproduzir-ao-vivo')).toBeVisible();
  // "Ver tutorial" abre de novo; "Pular tutorial" fecha.
  await page.getByRole('button', { name: /Ver tutorial/ }).click();
  await expect(tour).toBeVisible();
  await page.getByTestId('tour-pular').click();
  await expect(tour).toHaveCount(0);
});

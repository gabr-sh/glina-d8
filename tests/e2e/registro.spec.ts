// "Ampliar" abre o registro passo a passo numa janela larga, com todos os passos; Esc fecha.

import { test, expect } from '@playwright/test';

test('o registro passo a passo abre ampliado e fecha com Esc', async ({ page }) => {
  await page.goto('/');
  const registro = page.getByTestId('registro-passos');
  await registro.scrollIntoViewIfNeeded();
  await page.getByTestId('ampliar-registro').click();
  const janela = page.getByTestId('registro-ampliado');
  await expect(janela).toBeVisible();
  await expect(janela).toContainText('Registro passo a passo');
  await expect(janela.locator('li')).toHaveCount(await registro.locator('li').count());
  await page.keyboard.press('Escape');
  await expect(janela).toBeHidden();
});

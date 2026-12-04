import { test, expect, type Page } from '@playwright/test';

// "Tente quebrar", nível difícil: as falhas novas acontecem de verdade, e o que se confere é o que o
// servidor gravou ("Ver dados crus"), não o desenho.

async function dadosCrus(page: Page) {
  const href = await page.getByRole('link', { name: /Ver dados crus/ }).getAttribute('href');
  return (await page.request.get(href!)).json() as Promise<{
    eventos: { tipo: string; para_estado: string | null }[];
    pedidos: { estado: string }[];
  }>;
}

test('assinatura adulterada ao vivo: o celular assina um texto trocado e o servidor recusa, sem cobrança', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const painel = page.getByTestId('painel-caos');
  await painel.getByRole('button', { name: /Assinatura adulterada/ }).click();
  await painel.getByTestId('reproduzir-ao-vivo').click();
  await expect(painel.getByTestId('piloto-estado')).toContainText('Pronto', { timeout: 90_000 });
  await expect(page.getByTestId('registro-passos')).toContainText('Assinatura recusada');
  const dados = await dadosCrus(page);
  expect(dados.eventos.map((e) => e.tipo)).toContain('assinatura_recusada');
  expect(dados.eventos.map((e) => e.tipo)).not.toContain('consentimento_verificado');
});

test('liquidação atômica ao vivo: termos adulterados depois das atestações → nada é emitido e o Pix volta', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const painel = page.getByTestId('painel-caos');
  await painel.getByRole('button', { name: /Liquidação atômica/ }).click();
  await painel.getByTestId('reproduzir-ao-vivo').click();
  await expect(painel.getByTestId('piloto-estado')).toContainText('Pronto', { timeout: 90_000 });
  await expect(page.getByTestId('registro-passos')).toContainText('Termos adulterados');
  const dados = await dadosCrus(page);
  const tipos = dados.eventos.map((e) => e.tipo);
  expect(tipos).toContain('liquidacao_atestada');
  expect(tipos).toContain('devolucao_solicitada');
  expect(dados.eventos.some((e) => e.para_estado === 'FALHA_EMISSAO')).toBe(true);
  expect(dados.eventos.some((e) => e.para_estado === 'CONCLUIDO')).toBe(false);
});

test('animação de apoio: toca o roteiro no diagrama, dita como animação', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const painel = page.getByTestId('painel-caos');
  await painel.getByRole('button', { name: /Assinatura adulterada/ }).click();
  await painel.getByTestId('ver-animacao').click();
  await expect(page.getByTestId('legenda-animacao')).toContainText('Animação do roteiro');
  await page.getByTestId('sair-animacao').click();
  await expect(page.getByTestId('legenda-animacao')).toHaveCount(0);
});

test('perdi o celular: ensaio com dois aparelhos — compra, guardiões, cotas bloqueadas, chave trocada e o antigo perde a sessão', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/');
  const painel = page.getByTestId('painel-caos');
  await painel.getByRole('button', { name: /Perdi o celular/ }).click();
  await painel.getByTestId('abrir-ensaio').click();
  const ensaio = page.getByTestId('ensaio-recuperacao');
  await ensaio.getByTestId('ensaio-comecar').click();
  await expect(ensaio.getByTestId('ensaio-fim')).toBeVisible({ timeout: 220_000 });
  // O celular novo vê as cotas; o antigo pede para entrar de novo.
  await expect(page.frameLocator('iframe[title="Celular novo"]').getByTestId('investir')).toBeVisible();
  await expect(page.frameLocator('iframe[title="Celular antigo"]').getByText('entre primeiro')).toBeVisible();
  const dados = await dadosCrus(page);
  const tipos = dados.eventos.map((e) => e.tipo);
  for (const t of ['recuperacao_solicitada', 'recuperacao_em_espera', 'recuperacao_concluida']) expect(tipos).toContain(t);
});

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
  // O nível difícil fica em destaque no alto da seção, fora da lista de falhas.
  const desafio = page.getByTestId('desafio-atomica');
  await desafio.getByTestId('reproduzir-ao-vivo').click();
  await expect(desafio.getByTestId('piloto-estado')).toContainText('Pronto', { timeout: 90_000 });
  await expect(page.getByTestId('desafio-progresso')).toContainText('1 de 2 testados');
  await expect(page.getByTestId('registro-passos')).toContainText('Termos adulterados');
  const dados = await dadosCrus(page);
  const tipos = dados.eventos.map((e) => e.tipo);
  expect(tipos).toContain('liquidacao_atestada');
  expect(tipos).toContain('devolucao_solicitada');
  expect(dados.eventos.some((e) => e.para_estado === 'FALHA_EMISSAO')).toBe(true);
  expect(dados.eventos.some((e) => e.para_estado === 'CONCLUIDO')).toBe(false);
});

test('perdi o celular: ensaio com dois aparelhos — compra, guardiões, cotas bloqueadas, chave trocada e o antigo perde a sessão', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/');
  await page.getByTestId('desafio-perda-celular').getByTestId('abrir-ensaio').click();
  const ensaio = page.getByTestId('ensaio-recuperacao');
  await ensaio.getByTestId('ensaio-comecar').click();
  await expect(ensaio.getByTestId('ensaio-fim')).toBeVisible({ timeout: 220_000 });
  // O resumo do fim diz o que aconteceu, com os números que os celulares mostraram.
  await expect(ensaio.getByTestId('ensaio-fim')).toContainText(/mesmas [\d,]+ cotas/);
  await expect(ensaio.getByTestId('ensaio-fim')).toContainText('10 s de espera de teste');
  // O celular novo vê as cotas; o antigo pede para entrar de novo.
  await expect(page.frameLocator('iframe[title="Celular novo"]').getByTestId('investir')).toBeVisible();
  await expect(page.frameLocator('iframe[title="Celular antigo"]').getByText('entre primeiro')).toBeVisible();
  const dados = await dadosCrus(page);
  const tipos = dados.eventos.map((e) => e.tipo);
  for (const t of ['recuperacao_solicitada', 'recuperacao_em_espera', 'recuperacao_concluida']) expect(tipos).toContain(t);
});

test('perdi o celular: golpe barrado — o celular antigo cancela durante a espera de teste', async ({ page }) => {
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  await page.goto('/');
  await page.getByTestId('desafio-perda-celular').getByTestId('abrir-ensaio').click();
  const ensaio = page.getByTestId('ensaio-recuperacao');
  await ensaio.getByTestId('ensaio-comecar').click();
  await ensaio.getByTestId('ensaio-golpe').click({ timeout: 200_000 });
  await expect(ensaio.getByTestId('ensaio-golpe-barrado')).toContainText('nada mudou na conta', { timeout: 60_000 });
});

test('perdi o celular sem o ensaio ao vivo (como em produção): a gravação do ensaio ao vivo, com os dois celulares', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1600, height: 1000 });
  // ?nivel=animacao força o modo de quando a recuperação não está na rede (capacidades.recuperacao = false).
  await page.goto('/?nivel=animacao');
  await page.getByTestId('desafio-perda-celular').getByTestId('abrir-ensaio').click();
  const janela = page.getByTestId('ensaio-animado');
  await expect(janela).toContainText('Gravação do ensaio ao vivo');
  await janela.getByTestId('ensaio-comecar').click();
  await expect(janela.getByTestId('ensaio-video')).toBeVisible();
  await expect(janela.getByTestId('ensaio-fim')).toContainText('mesma conta, mesmas cotas');
  await expect(page.getByTestId('desafio-progresso')).toContainText('1 de 2 testados');
});

test('Investir e Resgatar: a seta fica dentro do botão mesmo num celular estreito', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto('/app?s=E2ESETA');
  await page.getByTestId('abertura').click();
  for (let i = 0; i < 3; i++) await page.getByTestId('proximo').click();
  await page.getByTestId('usar-email').click();
  await page.getByTestId('email').fill('seta@exemplo.com');
  await page.getByTestId('continuar-email').click();
  await expect(page.getByTestId('valor').or(page.getByTestId('continuar-valor')).first()).toBeVisible({ timeout: 20_000 });
  await page.goto('/app/cotas?s=E2ESETA');
  for (const id of ['investir', 'resgatar']) {
    // A seta é o ::after do botão: se não couber, o conteúdo transborda (scrollWidth > clientWidth).
    await expect(page.getByTestId(id)).toBeVisible();
    expect(await page.getByTestId(id).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  }
});

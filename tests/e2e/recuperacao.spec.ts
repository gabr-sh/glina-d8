// Glina Recovery no navegador: segundo aparelho, recuperação de emergência ativada, "perdi meu
// celular" num aparelho novo (outro navegador), guardiões, espera com cotas bloqueadas e o acesso
// restaurado na mesma conta. O aparelho perdido perde a sessão.

import { test, expect, type Page } from '@playwright/test';
import { encontrarJargao } from '../../lib/jargao';

async function ligarFaceIdVirtual(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: { protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
}

async function semJargao(page: Page, onde: string) {
  const texto = await page.evaluate(() => {
    const clone = document.body.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('[data-camada-tecnica], script, style').forEach((e) => e.remove());
    return clone.innerText;
  });
  expect(encontrarJargao(texto), `jargão na tela "${onde}"`).toEqual([]);
}

async function comprar(page: Page, sessao: string) {
  await page.goto(`/app?s=${sessao}`);
  await page.getByTestId('abertura').click();
  for (let i = 1; i <= 3; i++) await page.getByTestId('proximo').click();
  await page.getByTestId('experimentar').click();
  await expect(page.getByTestId('valor')).toBeVisible();
  await page.getByTestId('continuar-valor').click();
  await page.getByTestId('confirmar').click();
  await page.getByTestId('abrir-banco').click();
  const conectar = page.getByTestId('conectar-banco');
  const pagar = page.getByRole('button', { name: 'Pagar agora' });
  await expect(conectar.or(pagar)).toBeVisible();
  if (await conectar.isVisible()) await conectar.click();
  await pagar.click();
  await expect(page.getByTestId('recibo')).toBeVisible({ timeout: 30_000 });
}

test('recuperação: outro aparelho, guardiões 2 de 3, espera com cotas bloqueadas e acesso restaurado na mesma conta', async ({ browser }) => {
  // Celular original: compra, cadastra outro aparelho e ativa a recuperação de emergência.
  const ctxCelular = await browser.newContext({ locale: 'pt-BR' });
  const celular = await ctxCelular.newPage();
  await ligarFaceIdVirtual(celular);
  await comprar(celular, 'E2EREC');
  await celular.goto('/app/acesso');
  await expect(celular.getByTestId('protecao')).toBeVisible();
  await semJargao(celular, 'proteja suas cotas');
  await celular.getByTestId('cadastrar-aparelho').click();
  await expect(celular.getByTestId('lista-chaves').locator('li')).toHaveCount(2);
  await celular.getByTestId('ativar-recuperacao').click();
  await expect(celular.getByTestId('kit-emergencia')).toBeVisible();
  await expect(celular.getByTestId('recuperacao-ativa')).toBeVisible();
  const { conta } = await (await celular.request.get('/api/protecao')).json();
  const cotasAntes = (await (await celular.request.get('/api/posicao')).json()).cotasMicro;
  expect(cotasAntes).toBeGreaterThan(0);

  // Aparelho novo (o celular foi perdido): chave nova e pedido de recuperação.
  const ctxNovo = await browser.newContext({ locale: 'pt-BR' });
  const novo = await ctxNovo.newPage();
  await ligarFaceIdVirtual(novo);
  await novo.goto('/app/recuperar');
  await semJargao(novo, 'perdi meu celular');
  await novo.getByTestId('recuperar-conta').fill(conta);
  await novo.getByTestId('pedir-recuperacao').click();
  await expect(novo.getByTestId('recuperacao-andamento')).toBeVisible();
  await novo.getByTestId('verificar-identidade').click();
  await expect(novo.getByTestId('simular-confianca')).toBeVisible();
  await novo.getByTestId('simular-confianca').click();
  await expect(novo.getByTestId('recuperacao-espera')).toBeVisible();
  await semJargao(novo, 'espera da recuperação');

  // Durante a espera, o celular antigo (se ainda estivesse com a pessoa) vê o alerta e as cotas ficam paradas.
  await celular.goto('/app/cotas');
  await expect(celular.getByTestId('alerta-recuperacao-inicio')).toBeVisible();
  const resgate = await celular.request.post('/api/resgates', { data: { cotasMicro: 1 } });
  expect(resgate.status()).toBe(409);

  // Fim da espera: troca feita, mesma conta, mesmas cotas.
  await expect(novo.getByTestId('recuperacao-concluida')).toBeVisible({ timeout: 30_000 });
  await novo.getByTestId('entrar-recuperado').click();
  await expect(novo.getByTestId('minhas-cotas')).toBeVisible();
  const depois = await (await novo.request.get('/api/protecao')).json();
  expect(depois.conta).toBe(conta);
  expect((await (await novo.request.get('/api/posicao')).json()).cotasMicro).toBe(cotasAntes);

  // O aparelho perdido não abre mais a conta, nem com a sessão que estava aberta.
  expect((await celular.request.get('/api/posicao')).status()).toBe(401);
  await ctxCelular.close();
  await ctxNovo.close();
});

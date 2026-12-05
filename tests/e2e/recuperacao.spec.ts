// Glina Recovery no navegador: segundo aparelho, kit de emergência em QR, "perdi meu celular" num
// aparelho novo (outro navegador) aberto pelo link do kit, Verificação Glina, espera com cotas
// bloqueadas e o acesso restaurado na mesma conta. O aparelho perdido perde a sessão. E as regras:
// sem o kit não há pedido, a pessoa de confiança simulada não aprova fora do ensaio, PIN do kit.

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

async function entrarComEmail(page: Page, sessao: string, email: string) {
  await page.goto(`/app?s=${sessao}`);
  await page.getByTestId('abertura').click();
  for (let i = 0; i < 3; i++) await page.getByTestId('proximo').click();
  await page.getByTestId('usar-email').click();
  await page.getByTestId('email').fill(email);
  await page.getByTestId('continuar-email').click();
  await expect(page.getByTestId('valor').or(page.getByTestId('continuar-valor')).first()).toBeVisible({ timeout: 20_000 });
}

test('recuperação: outro aparelho, kit em QR, celular novo, Verificação Glina, espera com cotas bloqueadas e acesso restaurado na mesma conta', async ({ browser }) => {
  // Celular original: compra, cadastra outro aparelho e cria o kit de emergência.
  const ctxCelular = await browser.newContext({ locale: 'pt-BR' });
  const celular = await ctxCelular.newPage();
  await ligarFaceIdVirtual(celular);
  await comprar(celular, 'E2EREC');
  await celular.goto('/app/acesso');
  await expect(celular.getByTestId('protecao')).toBeVisible();
  await expect(celular.getByTestId('perda-cartoes')).toBeVisible();
  await semJargao(celular, 'proteja suas cotas');
  await celular.getByTestId('cadastrar-aparelho').click();
  await expect(celular.getByTestId('lista-chaves').locator('li')).toHaveCount(2);
  await celular.getByTestId('ativar-recuperacao').click();
  const folha = celular.getByTestId('kit-emergencia');
  await expect(folha).toBeVisible();
  await expect(celular.getByTestId('recuperacao-ativa')).toBeVisible();
  await semJargao(celular, 'kit de emergência');
  const link = (await folha.getAttribute('data-kit-link'))!;
  expect(link).toMatch(/\/app\/recuperar#kit=g1\./);
  const { conta } = await (await celular.request.get('/api/protecao')).json();
  const cotasAntes = (await (await celular.request.get('/api/posicao')).json()).cotasMicro;
  expect(cotasAntes).toBeGreaterThan(0);

  // Aparelho novo (o celular foi perdido): a câmera lê o QR e abre "Perdi meu celular" com o kit.
  const ctxNovo = await browser.newContext({ locale: 'pt-BR' });
  const novo = await ctxNovo.newPage();
  await ligarFaceIdVirtual(novo);
  await novo.goto(link);
  await expect(novo.getByTestId('kit-aberto')).toBeVisible();
  expect(novo.url()).not.toContain('kit='); // o kit sai do endereço da página
  await semJargao(novo, 'perdi meu celular');
  await novo.getByTestId('pedir-recuperacao').click();
  await expect(novo.getByTestId('recuperacao-andamento')).toBeVisible();
  // Fora do ensaio, não há botão (nem rota) para a pessoa de confiança simulada.
  await expect(novo.getByTestId('simular-confianca')).toHaveCount(0);
  const idPedido = await novo.evaluate(() => (JSON.parse(localStorage.getItem('glina-recuperacao-v1') ?? '{}') as { id?: string }).id);
  expect((await novo.request.post(`/api/recuperacao/${idPedido}/pessoa-de-confianca`, { data: {} })).status()).toBe(409);
  await novo.getByTestId('verificar-identidade').click();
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

test('recuperação: sem o kit não há pedido, e um kit que não é de ninguém não abre conta', async ({ request }) => {
  const semKit = await request.post('/api/recuperacao', {
    data: { chaveKit: '0x' + '1'.repeat(40), credencialId: 'local-x', chavePublica: '0x' + '2'.repeat(40), tipo: 'local' },
  });
  expect(semKit.status()).toBe(400);
  const desconhecido = await request.post('/api/recuperacao/preparar', {
    data: { chaveKit: '0x' + '3'.repeat(40), credencialId: 'local-0x' + '4'.repeat(40), chavePublica: '0x' + '4'.repeat(40), tipo: 'local' },
  });
  expect(desconhecido.status()).toBe(404);
});

test('kit com PIN: o celular novo só abre o kit com o PIN certo', async ({ browser }) => {
  const ctx = await browser.newContext({ locale: 'pt-BR' });
  const celular = await ctx.newPage();
  await entrarComEmail(celular, 'E2EPIN', 'kit.pin@exemplo.com');
  await celular.goto('/app/acesso');
  await celular.getByTestId('pin-kit').fill('482913');
  await celular.getByTestId('ativar-recuperacao').click();
  const link = (await celular.getByTestId('kit-emergencia').getAttribute('data-kit-link'))!;
  expect(link).toMatch(/#kit=g1p\./);

  const ctxNovo = await browser.newContext({ locale: 'pt-BR' });
  const novo = await ctxNovo.newPage();
  await novo.goto(link);
  await novo.getByTestId('kit-pin').fill('000000');
  await novo.getByTestId('abrir-kit').click();
  await expect(novo.getByText('PIN incorreto.')).toBeVisible({ timeout: 20_000 });
  await expect(novo.getByTestId('pedir-recuperacao')).toBeDisabled();
  await novo.getByTestId('kit-pin').fill('482913');
  await novo.getByTestId('abrir-kit').click();
  await expect(novo.getByTestId('kit-aberto')).toBeVisible({ timeout: 20_000 });
  await expect(novo.getByTestId('pedir-recuperacao')).toBeEnabled();
  await ctx.close();
  await ctxNovo.close();
});

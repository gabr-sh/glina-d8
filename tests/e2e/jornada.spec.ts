// Testes de ponta a ponta no navegador. O "Face ID" é um autenticador virtual do Chromium
// (WebAuthn real, com verificação de usuário), então o caminho testado é o mesmo do iPhone.

import { test, expect, type Page } from '@playwright/test';
import { encontrarJargao } from '../../lib/jargao';

async function ligarFaceIdVirtual(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

/** Texto visível da tela, excluindo a camada "Detalhes técnicos". */
async function semJargao(page: Page, onde: string) {
  const texto = await page.evaluate(() => {
    const clone = document.body.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('[data-camada-tecnica], script, style').forEach((e) => e.remove());
    return clone.innerText;
  });
  expect(encontrarJargao(texto), `jargão na tela "${onde}"`).toEqual([]);
}

async function definirCaos(page: Page, sessao: string, caos: object) {
  const r = await page.request.put(`/api/painel/${sessao}/caos`, { data: caos });
  expect(r.ok()).toBeTruthy();
}

/** Abertura → três slides de boas-vindas → tela "Criar meu acesso". */
async function passarBoasVindas(page: Page, v = false) {
  if (v) await semJargao(page, 'abertura');
  await page.getByTestId('abertura').click();
  for (let i = 1; i <= 3; i++) {
    if (v) await semJargao(page, `boas-vindas ${i}`);
    await page.getByTestId('proximo').click();
  }
  await expect(page.getByTestId('experimentar')).toBeVisible();
}

async function comprar(page: Page, sessao: string, opcoes: { verificarJargao?: boolean } = {}) {
  const v = opcoes.verificarJargao ?? false;
  await page.goto(`/app?s=${sessao}`);
  const abertura = page.getByTestId('abertura');
  const entrar = page.getByTestId('entrar');
  // Espera a abertura (novo acesso) ou a tela de entrada (quem já tem acesso neste navegador).
  await expect(abertura.or(entrar)).toBeVisible();
  if (await abertura.isVisible()) {
    await passarBoasVindas(page, v);
    if (v) await semJargao(page, 'criar acesso');
    await page.getByTestId('experimentar').click();
  } else {
    if (v) await semJargao(page, 'entrar');
    await entrar.click();
  }
  await expect(page.getByTestId('valor')).toBeVisible();
  if (v) await semJargao(page, 'valor');
  await page.getByTestId('continuar-valor').click();

  await expect(page.getByTestId('texto-consentimento')).toContainText('Eu autorizo a compra de');
  if (v) await semJargao(page, 'confirmação');
  await page.getByTestId('confirmar').click();

  await expect(page.getByTestId('abrir-banco')).toBeVisible();
  if (v) await semJargao(page, 'pix');
  await page.getByTestId('abrir-banco').click();
  // Primeira compra: o banco pede uma vez a autorização do Pix por biometria ("Conectar à Glina").
  const conectar = page.getByTestId('conectar-banco');
  const pagar = page.getByRole('button', { name: 'Pagar agora' });
  await expect(conectar.or(pagar)).toBeVisible();
  if (await conectar.isVisible()) await conectar.click();
  await pagar.click();
}

test('jornada completa com Face ID: Pix → cotas → recibo em menos de 60 s, sem jargão', async ({ page }) => {
  await ligarFaceIdVirtual(page);
  await comprar(page, 'E2EFELIZ', { verificarJargao: true });

  await expect(page.getByTestId('recibo')).toBeVisible({ timeout: 30_000 });
  await semJargao(page, 'recibo');
  await expect(page.getByText('Registradas em seu nome')).toBeVisible();
  const duracao = Number((await page.getByTestId('duracao').innerText()).replace(/[^\d,]/g, '').replace(',', '.'));
  expect(duracao).toBeGreaterThan(0);
  expect(duracao).toBeLessThan(60);

  // Recibo público e registro público abrem.
  await page.getByRole('link', { name: 'Guardar recibo' }).click();
  await expect(page.getByRole('heading', { name: 'Recibo de investimento' })).toBeVisible();
  await expect(page.getByText('Cotas registradas em seu nome')).toBeVisible();
});

test('resgate: a Lina explica, o investidor autoriza com Face ID, a custódia confere e paga', async ({ page }) => {
  await ligarFaceIdVirtual(page);
  await comprar(page, 'E2ERESG');
  await expect(page.getByTestId('recibo')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: 'Ir para o início' }).click();

  await expect(page.getByTestId('minhas-cotas')).toBeVisible();
  await semJargao(page, 'minhas cotas');
  await page.getByTestId('resgatar').click();
  await expect(page.getByTestId('lina-explica')).toContainText('Esta decisão é só sua');
  await semJargao(page, 'lina explica');
  await page.getByTestId('entendi').click();
  await page.getByTestId('continuar-resgate').click();
  await expect(page.getByTestId('texto-resgate')).toContainText('Só eu posso dar esta ordem');
  await semJargao(page, 'autorizar resgate');
  await page.getByTestId('autorizar-resgate').click();
  await expect(page.getByText('Resgate concluído')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Pagamento liberado uma única vez')).toBeVisible();
});

test('caos: webhook duplicado → uma única emissão, e o placar registra o bloqueio', async ({ page }) => {
  await ligarFaceIdVirtual(page);
  const antes = await (await page.request.get('/api/placar')).json();
  await definirCaos(page, 'E2EDUP', { banco: { duplicarWebhook: true } });
  await comprar(page, 'E2EDUP');
  await expect(page.getByTestId('recibo')).toBeVisible({ timeout: 30_000 });
  const painel = await (await page.request.get('/api/painel/E2EDUP')).json();
  const resultados = painel.entregas.map((e: { resultado: string }) => e.resultado).sort();
  expect(resultados).toEqual(['processado', 'repetido']);
  const depois = await (await page.request.get('/api/placar')).json();
  expect(depois.webhooksRepetidosBloqueados).toBe(antes.webhooksRepetidosBloqueados + 1);
  expect(depois.emissoesDuplicadas).toBe(0);
});

test('caos: rede indisponível → mensagem de proteção (nunca sucesso); ao voltar, conclui sozinho', async ({ page }) => {
  await ligarFaceIdVirtual(page);
  await definirCaos(page, 'E2EREDE', { rede: { indisponivel: true } });
  await comprar(page, 'E2EREDE');
  await expect(page.getByText('Seu dinheiro está protegido')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByTestId('recibo')).toHaveCount(0);
  await semJargao(page, 'emissão pendente');

  await definirCaos(page, 'E2EREDE', { rede: { indisponivel: false } });
  await expect(page.getByTestId('recibo')).toBeVisible({ timeout: 30_000 });
});

test('caos: pagamento recusado pelo banco → nenhum sucesso', async ({ page }) => {
  await ligarFaceIdVirtual(page);
  await definirCaos(page, 'E2ERECUSA', { banco: { recusarPagamento: true } });
  await comprar(page, 'E2ERECUSA');
  await expect(page.getByText('O banco recusou o pagamento')).toBeVisible();
  await expect(page.getByTestId('recibo')).toHaveCount(0);
});

test('caos: valor divergente → devolução explicada, nenhuma cota', async ({ page }) => {
  await ligarFaceIdVirtual(page);
  await definirCaos(page, 'E2EVALOR', { banco: { valorDivergente: true } });
  await comprar(page, 'E2EVALOR');
  await expect(page.getByTestId('falha')).toContainText('Devolvemos o Pix', { timeout: 30_000 });
  await semJargao(page, 'falha');
});

test('webhook forjado enviado direto ao endpoint → 401', async ({ request }) => {
  const corpo = JSON.stringify({ pix: [{ endToEndId: 'E1', txid: 'DEMOxxxxxxxxxxxxxxxxxxxxxxxxxx', valor: '1000.00', horario: new Date().toISOString() }] });
  const r = await request.post('/api/webhooks/pix', {
    data: corpo,
    headers: { 'content-type': 'application/json', 'x-pix-assinatura': `t=${Math.floor(Date.now() / 1000)},v1=${'00'.repeat(32)}` },
  });
  expect(r.status()).toBe(401);
});

test('sem biometria disponível → caminho de demonstração explícito', async ({ page }) => {
  // Sem autenticador virtual: a criação da passkey falha e oferecemos o modo de demonstração.
  await page.goto('/app?s=E2ESEMBIO');
  await passarBoasVindas(page);
  await page.getByTestId('experimentar').click();
  await page.getByTestId('sem-biometria').click({ timeout: 30_000 });
  await expect(page.getByTestId('valor')).toBeVisible();
});

test('navegador do Instagram → tela "Abrir no Safari"', async ({ browser }) => {
  const ctx = await browser.newContext({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0',
  });
  const page = await ctx.newPage();
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: /Abra no Safari/ })).toBeVisible();
  await ctx.close();
});

test('link errado → página própria em português, com caminho de volta', async ({ page }) => {
  await page.goto('/recibo/nao-existe');
  await expect(page.getByRole('heading', { name: /Não achamos/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ir para o início' })).toBeVisible();
});

test('página do projeto mostra QR, painel ao vivo e placar', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('img', { name: 'QR Code para abrir a jornada no celular' })).toBeVisible();
  await expect(page.getByTestId('painel-caos')).toBeVisible();
  await expect(page.getByText('Medido, não prometido')).toBeVisible();
});

test('página de auditoria: o app abre e avança dentro do celular emulado (sem derrubar a aba)', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');
  const app = page.frameLocator('iframe[title="App Glina rodando no celular emulado"]');
  await expect(app.getByTestId('abertura').or(app.getByTestId('entrar'))).toBeVisible({ timeout: 20_000 });
  if (await app.getByTestId('abertura').isVisible()) {
    await app.getByTestId('abertura').click();
    await app.getByTestId('proximo').click();
  }
  // O app avisa a página em que tela está: o registro passo a passo acompanha.
  await expect(page.getByTestId('registro-passos')).toContainText('App aberto');
  await expect(page.getByTestId('painel-caos')).toBeVisible();
});

test('por dentro: escolher uma falha e reproduzir ao vivo — o celular compra sozinho e o servidor registra a defesa', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const painel = page.getByTestId('painel-caos');
  await painel.getByRole('button', { name: /Webhook repetido/ }).click();
  await painel.getByTestId('reproduzir-ao-vivo').click();
  // Sessão nova, falha ligada no servidor, app comprando sozinho no celular emulado, até o recibo.
  await expect(painel.getByTestId('piloto-estado')).toContainText('Pronto', { timeout: 90_000 });
  const app = page.frameLocator('iframe[title="App Glina rodando no celular emulado"]');
  await expect(app.getByTestId('recibo')).toBeVisible();
  // "Ver dados crus" aponta para o registro desta sessão: o banco mandou o Pix duas vezes e a
  // segunda entrega foi barrada (nada de animação roteirizada: é o que o servidor gravou).
  const href = await page.getByRole('link', { name: /Ver dados crus/ }).getAttribute('href');
  const dados = await (await page.request.get(href!)).json();
  expect(dados.entregas.map((e: { resultado: string }) => e.resultado).sort()).toEqual(['processado', 'repetido']);
  // No fim, o palco desliga a falha; o que fica é o registro da defesa.
  expect(dados.eventos.map((e: { tipo: string }) => e.tipo)).toContain('webhook_repetido_ignorado');
  expect(dados.caos.banco.duplicarWebhook).toBe(false);
});

test('teste por e-mail: aceita qualquer e-mail válido, compra até o recibo e o mesmo e-mail volta à mesma conta', async ({ page }) => {
  // Sem autenticador virtual: é o caminho de quem avalia num computador sem biometria.
  const sessao = 'E2EMAIL';
  await page.goto(`/app?s=${sessao}`);
  await passarBoasVindas(page);
  await page.getByTestId('usar-email').click();

  const continuar = page.getByTestId('continuar-email');
  // Sem domínio completo não passa; qualquer provedor passa (antes era só @gmail.com).
  await page.getByTestId('email').fill('jurado@hotmail');
  await expect(continuar).toBeDisabled();
  await page.getByTestId('email').fill('Jurado.Teste@hotmail.com');
  await expect(continuar).toBeEnabled();
  await page.getByTestId('por-que-rosto').locator('summary').click();
  await expect(page.getByTestId('por-que-rosto')).toContainText('nunca sai dele');
  await semJargao(page, 'entrar com e-mail');
  await continuar.click();

  await expect(page.getByTestId('valor')).toBeVisible();
  await page.getByTestId('continuar-valor').click();
  await expect(page.getByTestId('texto-consentimento')).toContainText('Eu autorizo a compra de');
  await expect(page.getByText('Você entrou com e-mail')).toBeVisible();
  await page.getByTestId('confirmar').click();
  await page.getByTestId('abrir-banco').click();
  const conectar = page.getByTestId('conectar-banco');
  const pagar = page.getByRole('button', { name: 'Pagar agora' });
  await expect(conectar.or(pagar)).toBeVisible();
  if (await conectar.isVisible()) await conectar.click();
  await pagar.click();
  await expect(page.getByTestId('recibo')).toBeVisible({ timeout: 30_000 });

  // O servidor registrou o acesso como e-mail de teste, e a página de auditoria enxerga isso.
  const painel = await (await page.request.get(`/api/painel/${sessao}`)).json();
  expect(painel.eventos.some((e: { tipo: string; detalhe?: { tipo?: string } }) => e.tipo === 'acesso_criado' && e.detalhe?.tipo === 'email')).toBe(true);
  // E recusa e-mail fora do formato, mesmo chamado direto.
  const r = await page.request.post('/api/sessao/registrar', { data: { credencialId: 'email-x', chavePublica: '0xabc', tipo: 'local', email: 'isto-nao-e-email' } });
  expect(r.status()).toBe(400);

  // Um e-mail = uma conta: sai ("Não é você?"), entra de novo com o mesmo e-mail e as cotas estão lá.
  await page.goto(`/app?s=${sessao}`);
  await page.getByRole('button', { name: /Não é você/ }).click();
  await passarBoasVindas(page);
  await page.getByTestId('usar-email').click();
  await page.getByTestId('email').fill('jurado.teste@hotmail.com');
  await page.getByTestId('continuar-email').click();
  await expect(page.getByTestId('valor')).toBeVisible();
  await expect(page.getByText('Que bom te ver de novo')).toBeVisible();
  const posicao = await (await page.request.get('/api/posicao')).json();
  expect(posicao.cotasMicro).toBeGreaterThan(0);
});

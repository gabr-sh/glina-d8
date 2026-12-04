import { defineConfig, devices } from '@playwright/test';

const PORTA = 3100;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 120_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://localhost:${PORTA}`,
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
    locale: 'pt-BR',
  },
  projects: [
    // Viewport e user agent de iPhone, rodando no Chromium (que tem autenticador virtual).
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'chromium', defaultBrowserType: 'chromium' } },
  ],
  webServer: {
    command: `npm run start -- -p ${PORTA}`,
    url: `http://localhost:${PORTA}/api/config`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { CARENCIA_SEGUNDOS: '0', MODO_REDE: 'simulada', SIM_LATENCIA_MS: '600', RECUPERACAO_ESPERA_SEGUNDOS: '6' },
  },
});

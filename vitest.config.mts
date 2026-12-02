import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(import.meta.dirname) } },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
    env: {
      SIM_LATENCIA_MS: '0',
      BASE_SEPOLIA_RPC_URL: 'http://127.0.0.1:9',
      MODO_REDE: 'simulada',
      CARENCIA_SEGUNDOS: '0',
    },
  },
});

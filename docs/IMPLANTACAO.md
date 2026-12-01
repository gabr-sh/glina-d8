# Implantação

## 1. Variáveis de ambiente (Vercel → Settings → Environment Variables)

| Variável | Obrigatória | Para quê |
|---|---|---|
| `DATABASE_URL` | **Sim, em produção** | Postgres (Neon). Sem ela, o app usa banco em memória por instância e avisa no placar. |
| `PIX_WEBHOOK_SECRET` | Sim | Segredo do HMAC do webhook. Gere com `openssl rand -hex 32`. |
| `SESSAO_SECRET` | Sim | Assinatura do cookie de sessão. `openssl rand -hex 32`. |
| `CDP_RPC_URL` | Para o resgate na rede | Bundler + paymaster do Coinbase CDP (já cadastrada). |
| `COTA_GLINA_ADDRESS` | Para a rede real | Endereço do contrato publicado. Com ela e a próxima, o app sai do modo simulado. |
| `EMISSOR_PRIVATE_KEY` | Para a rede real | Chave do servidor que emite (precisa de ETH de teste na Base Sepolia). |
| `COTA_GLINA_BLOCO_INICIAL` | Recomendado | Bloco da publicação (acelera a reconciliação). |
| `BASE_SEPOLIA_RPC_URL` | Opcional | RPC para leitura/escrita (padrão: `https://sepolia.base.org`). |
| `CARENCIA_SEGUNDOS` | Opcional | Padrão 120 (demo). Precisa ser igual à carência do contrato. |
| `MODO_REDE` | Opcional | `simulada` força a rede simulada mesmo com chaves. |

## 2. Banco (Neon) — 1 clique

Vercel → projeto `glina-d8` → **Storage / Marketplace → Neon → Create** → conectar ao projeto. A `DATABASE_URL` é criada sozinha. As tabelas são criadas no primeiro acesso (`lib/schema.ts`, idempotente).

## 3. Contrato na Base Sepolia

```bash
cd contracts
npm install
npx hardhat keystore set BASE_SEPOLIA_RPC_URL      # cola a URL (fica criptografada fora do repo)
npx hardhat keystore set PUBLICADOR_PRIVATE_KEY    # chave com ETH de teste
EMISSOR_ADDRESS=0x<endereço da EMISSOR_PRIVATE_KEY> npm run deploy:base-sepolia
```

Depois:

1. Vercel: `COTA_GLINA_ADDRESS`, `COTA_GLINA_BLOCO_INICIAL`, `EMISSOR_PRIVATE_KEY`.
2. **CDP Paymaster → allowlist:** adicionar o endereço do `CotaGlina` com a função `solicitarResgate(bytes32,uint256)`.
3. CDP: limite global de gás ≈ US$ 10.
4. Mandar ETH de teste para o endereço emissor (faucet da Base Sepolia).
5. Conferir: `/api/config` deve mostrar `"modoRede": "base-sepolia"`.

## 4. Fluxo de trabalho em dupla

Vercel Hobby com repositório privado publica só commits do dono. O parceiro trabalha numa branch, abre PR e o Gabriel faz merge com **"Create a merge commit"** (nunca squash). O repositório vira público só na entrega, depois de conferir que não há chave no histórico.

## 5. Mascote

Coloque os PNGs oficiais da Lina em `public/lina/` com os nomes `ola.png`, `explicando.png`, `pensando.png`, `comemorando.png`, `alerta.png`, `prancheta.png`. Enquanto não estiverem lá, o app usa uma ilustração provisória.

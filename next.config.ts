import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // PGlite (Postgres em WASM) carrega arquivos próprios em tempo de execução.
  serverExternalPackages: ["@electric-sql/pglite"],
  poweredByHeader: false,
};

export default nextConfig;

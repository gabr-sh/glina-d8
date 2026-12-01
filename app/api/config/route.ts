import { config } from '@/lib/config';
import { db } from '@/lib/db';
import { ok } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET() {
  const banco = await db();
  return ok({
    modoRede: config.modoRede,
    carenciaSegundos: config.carenciaSegundos,
    contrato: config.cotaGlinaAddress ?? null,
    bancoEfemero: banco.efemero,
  });
}

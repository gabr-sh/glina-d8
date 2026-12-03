import { config } from '@/lib/config';
import { db } from '@/lib/db';
import { ok } from '@/lib/http';
import { lerCaos } from '@/lib/caos';
import { CENARIOS, minimoDe } from '@/lib/dinheiro';

export const dynamic = 'force-dynamic';

/** Configuração pública. Com ?s=, devolve os parâmetros de preço da sessão do palco (ex.: "Exemplo do guia"). */
export async function GET(req: Request) {
  const banco = await db();
  const sessao = new URL(req.url).searchParams.get('s');
  const caos = await lerCaos(banco, sessao ? sessao.slice(0, 12) : null);
  const parametros = CENARIOS[caos.cenario] ?? CENARIOS['catalogo-d2'];
  return ok({
    modoRede: config.modoRede,
    carenciaSegundos: config.carenciaSegundos,
    contrato: config.cotaGlinaAddress ?? null,
    bancoEfemero: banco.efemero,
    parametros: { ...parametros, minimoCentavos: minimoDe(parametros) },
  });
}

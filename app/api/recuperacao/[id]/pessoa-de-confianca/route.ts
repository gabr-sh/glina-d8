// Guardião B · pessoa de confiança. DEMONSTRAÇÃO: no produto ela aprova no aparelho dela; aqui, uma
// chave de demonstração faz esse papel, e só dentro do ensaio do palco (o serviço recusa fora dele).
import { contexto, ok, rota } from '@/lib/http';
import { aprovarPelaPessoaDeConfianca } from '@/lib/servicos/recuperacao';

export const POST = rota(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const ctx = await contexto();
  return ok(await aprovarPelaPessoaDeConfianca(ctx, id));
});

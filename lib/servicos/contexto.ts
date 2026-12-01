import type { Db } from '../db';
import { obterRede, type Rede } from '../rede';

/** Dependências trocáveis (os testes injetam banco em memória e rede simulada sem latência). */
export type Ctx = {
  db: Db;
  rede: Rede;
  /** Agenda trabalho para depois da resposta HTTP (no Next: `after`). */
  agendar: (fn: () => Promise<unknown>) => void;
};

export function ctxPadrao(db: Db, agendar: Ctx['agendar']): Ctx {
  return { db, rede: obterRede(db), agendar };
}

export class ErroNegocio extends Error {
  constructor(
    message: string,
    public status = 400,
    public codigo = 'erro',
  ) {
    super(message);
  }
}

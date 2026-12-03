import { PaginaAuditoria } from '@/components/auditoria/PaginaAuditoria';

// Sempre a versão mais nova: sem isso, o "voltar" do navegador pode reabrir uma cópia antiga
// da página guardada no aparelho (com o código de uma publicação anterior).
export const dynamic = 'force-dynamic';

export default function Inicio() {
  return <PaginaAuditoria />;
}

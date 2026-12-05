// "Ver acontecer": leva a pessoa a um ponto da página e marca onde olhar com um contorno acobreado
// pulsando por ~2 s. Vai num <style> do palco (PaginaAuditoria), como a barra creme.
export const DESTAQUE_CSS = `
@keyframes glina-destaque {
  0%, 100% { box-shadow: 0 0 0 0 rgba(201, 164, 138, 0); }
  25%, 75% { box-shadow: 0 0 0 3px rgba(201, 164, 138, 0.95), 0 0 22px 4px rgba(201, 164, 138, 0.35); }
  50% { box-shadow: 0 0 0 3px rgba(201, 164, 138, 0.45), 0 0 12px 2px rgba(201, 164, 138, 0.15); }
}
.destaque-glina { animation: glina-destaque 1s ease-in-out 2; position: relative; z-index: 2; }
@media (prefers-reduced-motion: reduce) {
  .destaque-glina { animation: none; box-shadow: 0 0 0 3px rgba(201, 164, 138, 0.95); }
}
`;

/** Marca um elemento por ~2 s (reinicia a animação se já estiver marcado). */
export function destacar(el: Element | null | undefined) {
  if (!el) return;
  el.classList.remove('destaque-glina');
  void (el as HTMLElement).offsetWidth;
  el.classList.add('destaque-glina');
  window.setTimeout(() => el.classList.remove('destaque-glina'), 2300);
}

/** Rola a página até o elemento (respeitando "reduzir movimento"). */
export function rolarAte(el: Element | null | undefined, bloco: ScrollLogicalPosition = 'center') {
  if (!el) return;
  const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: bloco, behavior: suave ? 'smooth' : 'auto' });
}

/** Pedido de "Ver acontecer" vindo de outra seção da página. */
export type MostrarNoPalco = { alvo: 'raio-x' } | { alvo: 'falha'; falha: string } | { alvo: 'registro'; linha: string; aviso: string };
export const EVENTO_MOSTRAR = 'glina:mostrar';
export function mostrarNoPalco(d: MostrarNoPalco) {
  window.dispatchEvent(new CustomEvent<MostrarNoPalco>(EVENTO_MOSTRAR, { detail: d }));
}

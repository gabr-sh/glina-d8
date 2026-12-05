// Barra de rolagem das áreas internas (lista de falhas, registro, sequência, ensaio) e do app no
// celular: trilho creme, alça acobreada que escurece com o mouse, cantos redondos, sempre visível.
// A barra principal da página do palco tem estilo próprio (PaginaAuditoria) e não usa esta.
// Vai num <style> no próprio componente (e não no globals.css) para não depender do cache do
// servidor de desenvolvimento, que já segurou CSS antigo antes.
export const ROLAGEM_CREME = `
.rolagem-creme::-webkit-scrollbar, html.app-glina::-webkit-scrollbar { width: 10px; height: 10px; }
.rolagem-creme::-webkit-scrollbar-track, html.app-glina::-webkit-scrollbar-track { background: #F4F2ED; border-radius: 999px; }
.rolagem-creme::-webkit-scrollbar-thumb, html.app-glina::-webkit-scrollbar-thumb { background: #A0805A; border-radius: 999px; border: 2px solid #F4F2ED; }
.rolagem-creme::-webkit-scrollbar-thumb:hover, html.app-glina::-webkit-scrollbar-thumb:hover { background: #8A6E4C; }
.rolagem-creme::-webkit-scrollbar-button, html.app-glina::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
.rolagem-creme::-webkit-scrollbar-corner { background: transparent; }
@supports (-moz-appearance: none) { .rolagem-creme, html.app-glina { scrollbar-color: #A0805A #F4F2ED; } }
`;

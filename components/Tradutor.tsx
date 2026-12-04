'use client';

// Tradutor da interface (português → inglês) para a banca internacional.
//
// Por que não o widget do Google Tradutor: ele embrulha o texto em <font> e troca os nós de lugar, e o
// React, que guarda referência para esses nós, quebra na próxima atualização (o raio-x e o celular
// emulado atualizam o tempo todo). Aqui só muda o VALOR dos nós de texto (e de alguns atributos), sem
// criar nem mover nada: o React continua dono da árvore. Quando o React escreve um texto novo em
// português, o MutationObserver vê e traduz de novo; voltar para português devolve o original.
//
// As traduções são nossas, revisadas, em lib/traducao/en.ts (texto exato ou padrão com números).
// O que não estiver lá fica em português, e um aviso no console (em desenvolvimento) mostra o quê.

import { useEffect } from 'react';
import { DICIONARIO, PADROES } from '@/lib/traducao/en';
import { idiomaAtual, idiomaDaUrl, useIdioma } from '@/lib/cliente/idioma';

const ATRIBUTOS = ['placeholder', 'title', 'aria-label', 'alt'];
const PULAR = '[translate="no"],script,style,textarea,noscript';

type Par = { pt: string; en: string };
const textos = new WeakMap<Text, Par>();
const atributos = new WeakMap<Element, Map<string, Par>>();
const faltando = new Set<string>();

/** Tradução de um texto (preservando os espaços das pontas), ou null se não houver. */
export function traduzir(s: string): string | null {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(s);
  if (!m) return null;
  const nucleo = m[2].replace(/\s+/g, ' ');
  if (!nucleo || !/[A-Za-zÀ-ú]/.test(nucleo)) return null;
  let en: string | undefined = DICIONARIO[nucleo];
  if (en == null) {
    for (const [re, troca] of PADROES) {
      const r = re.exec(nucleo);
      if (r) {
        en = typeof troca === 'string' ? nucleo.replace(re, troca) : troca(...r);
        break;
      }
    }
  }
  // Frases montadas com " · " (ex.: "PAGO → EMITINDO · Pix devolvido"): traduz cada parte que tiver tradução.
  if (en == null && nucleo.includes(' · ')) {
    const partes = nucleo.split(' · ');
    const trad = partes.map((p) => traduzir(p)?.trim() ?? p);
    if (trad.some((t, i) => t !== partes[i])) en = trad.join(' · ');
  }
  if (en == null) {
    if (process.env.NODE_ENV !== 'production' && /[ãõçáéíóúâêô]|\b(de|do|da|não|para|com|você|seu|sua)\b/i.test(nucleo) && !faltando.has(nucleo)) {
      faltando.add(nucleo);
      console.debug('[tradução] faltando:', nucleo);
    }
    return null;
  }
  return m[1] + en + m[3];
}

function pular(el: Element | null) {
  return !el || !!el.closest(PULAR);
}

function aplicarTexto(no: Text, en: boolean) {
  const v = no.nodeValue ?? '';
  const par = textos.get(no);
  if (!en) {
    if (par && v === par.en) no.nodeValue = par.pt;
    return;
  }
  if (par && v === par.en) return;
  if (pular(no.parentElement)) return;
  const t = traduzir(v);
  if (t == null || t === v) {
    textos.delete(no);
    return;
  }
  textos.set(no, { pt: v, en: t });
  no.nodeValue = t;
}

function aplicarAtributos(el: Element, en: boolean) {
  for (const a of ATRIBUTOS) {
    const v = el.getAttribute(a);
    if (v == null) continue;
    const mapa = atributos.get(el);
    const par = mapa?.get(a);
    if (!en) {
      if (par && v === par.en) el.setAttribute(a, par.pt);
      continue;
    }
    if (par && v === par.en) continue;
    if (pular(el)) continue;
    const t = traduzir(v);
    if (t == null || t === v) continue;
    const m = mapa ?? new Map<string, Par>();
    m.set(a, { pt: v, en: t });
    atributos.set(el, m);
    el.setAttribute(a, t);
  }
}

function percorrer(raiz: Node, en: boolean) {
  if (raiz.nodeType === Node.TEXT_NODE) {
    aplicarTexto(raiz as Text, en);
    return;
  }
  if (raiz.nodeType !== Node.ELEMENT_NODE && raiz.nodeType !== Node.DOCUMENT_NODE) return;
  if (raiz.nodeType === Node.ELEMENT_NODE) aplicarAtributos(raiz as Element, en);
  const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) aplicarTexto(n as Text, en);
    else aplicarAtributos(n as Element, en);
  }
}

let tituloPt: string | null = null;
function aplicarTitulo(en: boolean) {
  const atual = document.title;
  if (!en) {
    if (tituloPt != null) document.title = tituloPt;
    return;
  }
  const t = traduzir(atual);
  if (t && t !== atual) {
    tituloPt = atual;
    document.title = t;
  }
}

let hidratado = false;
function depoisDaHidratacao(fn: () => void, soMarcar: boolean) {
  if (hidratado) {
    if (!soMarcar) fn();
    return () => {};
  }
  let t = 0;
  const seguir = () => {
    t = window.setTimeout(() => {
      hidratado = true;
      if (!soMarcar) fn();
    }, 200);
  };
  if (document.readyState === 'complete') seguir();
  else window.addEventListener('load', seguir, { once: true });
  return () => {
    window.removeEventListener('load', seguir);
    clearTimeout(t);
  };
}

export function Tradutor() {
  const idioma = useIdioma();

  useEffect(() => {
    idiomaDaUrl();
    window.dispatchEvent(new Event('glina-idioma'));
  }, []);

  useEffect(() => {
    const en = idioma === 'en';
    let obs: MutationObserver | null = null;
    let obsTitulo: MutationObserver | null = null;
    const iniciar = () => {
      document.documentElement.lang = en ? 'en' : 'pt-BR';
      percorrer(document.body, en);
      aplicarTitulo(en);
      // Na hidratação o idioma ainda é "pt" (o do servidor); só mostra a página quando bate com o escolhido.
      if (idioma === idiomaAtual()) document.documentElement.classList.add('idioma-pronto');
      if (!en) return;
      obs = new MutationObserver((ms) => {
        for (const m of ms) {
          if (m.type === 'characterData') aplicarTexto(m.target as Text, true);
          else if (m.type === 'attributes') aplicarAtributos(m.target as Element, true);
          else m.addedNodes.forEach((n) => percorrer(n, true));
        }
      });
      obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS });
      obsTitulo = new MutationObserver(() => aplicarTitulo(true));
      const tag = document.querySelector('title');
      if (tag) obsTitulo.observe(tag, { childList: true, characterData: true, subtree: true });
    };
    // Trechos que chegam por streaming (Suspense) são hidratados depois do resto: mexer no texto
    // deles antes disso faz o React acusar diferença com o servidor. Por isso, na primeira carga,
    // o inglês só entra depois do "load" e de uma folga (a página segue oculta até lá).
    const cancelar = depoisDaHidratacao(en ? iniciar : () => {}, !en);
    if (!en) iniciar();
    return () => {
      cancelar();
      obs?.disconnect();
      obsTitulo?.disconnect();
    };
  }, [idioma]);

  return null;
}

// Version iPad de src/ui/dom.js. Safari 12 ne connaît pas « gap » dans flex : les
// espacements sont refaits avec des marges (ipad/build/css.js), qui ne s'appliquent
// qu'à des éléments. Dans « icône + texte », le texte est donc mis dans une balise.
import { h as h0, setChildren as setChildren0 } from '../src/ui/dom.js';
import { FLEX_GAP } from 'virtual:omq-flex-gap';

export * from '../src/ui/dom.js';

function wrapText(el) {
  if (!el.firstElementChild || !el.matches || !el.matches(FLEX_GAP)) return el;
  for (const n of Array.from(el.childNodes)) {
    if (n.nodeType === 3 && n.data.trim()) {
      const t = document.createElement('ipad-text');
      el.replaceChild(t, n);
      t.appendChild(n);
    }
  }
  return el;
}

export const h = (...args) => wrapText(h0(...args));

export function setChildren(el, ...children) {
  const out = setChildren0(el, ...children);
  wrapText(el);
  return out;
}

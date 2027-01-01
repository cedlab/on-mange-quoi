// Conversion de src/styles.css pour Safari 12, à la compilation de la version iPad.
// Le fichier d'origine n'est pas modifié. Les retouches écrites à la main sont
// dans ipad/ipad.css, chargé ensuite.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// postcss est livré avec Vite : pas de dépendance à ajouter.
const postcss = createRequire(require.resolve('vite'))('postcss');

// Conteneurs flex dont le sens ne se lit pas dans leur propre règle (classes combinées).
const DIRECTION = { '.gap': 'row', '.stack.tight': 'column', '.page > .stack': 'column', '.google-btn': 'row' };

// Tiennent toujours sur une ligne et ont un fond : traités comme une simple ligne
// (le décalage d'un conteneur « wrap » se verrait).
const ONE_LINE = new Set(['.servings']);

// --- Couleurs --------------------------------------------------------------------------

function parseColor(text) {
  const t = text.trim();
  if (t === 'transparent') return [0, 0, 0, 0];
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t);
  if (!hex) throw new Error(`[ipad] couleur non comprise : ${t}`);
  const full = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1];
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)).concat(1);
}

/** « color-mix(in srgb, A p%, B) » calculé, avec les variables d'un thème. */
export function mix(expression, vars) {
  const m = /^color-mix\(in srgb,\s*(.+?)\s+([\d.]+)%,\s*(.+)\)$/.exec(expression);
  if (!m) throw new Error(`[ipad] color-mix non compris : ${expression}`);
  const color = (c) => parseColor(c.replace(/^var\((--[\w-]+)\)$/, (_, v) => vars[v] ?? _));
  const [a, b, p] = [color(m[1]), color(m[3]), Number(m[2]) / 100];
  const alpha = a[3] * p + b[3] * (1 - p);
  const rgb = [0, 1, 2].map((i) => (alpha ? Math.round((a[i] * a[3] * p + b[i] * b[3] * (1 - p)) / alpha) : 0));
  return `rgba(${rgb.join(', ')}, ${Number(alpha.toFixed(3))})`;
}

/** Suite « color-mix(…) » dans une valeur, parenthèses comprises. */
function findMix(value) {
  const start = value.indexOf('color-mix(');
  if (start < 0) return null;
  let depth = 0;
  for (let i = start; i < value.length; i += 1) {
    if (value[i] === '(') depth += 1;
    if (value[i] === ')' && (depth -= 1) === 0) return value.slice(start, i + 1);
  }
  throw new Error(`[ipad] parenthèses : ${value}`);
}

// --- Conversion ------------------------------------------------------------------------

const clean = (s) => s.replace(/\s+/g, ' ').trim();

export function convertCss(source) {
  const root = postcss.parse(source);
  const last = (rule, prop) => rule.nodes.filter((d) => d.type === 'decl' && d.prop === prop).pop()?.value;

  // 1. Variables de chaque thème.
  const themes = { light: {}, dark: {} };
  const LIGHT = ':root';
  const DARK = ":root[data-theme='dark']";
  const AUTO = ":root:not([data-theme='light'])";
  root.walkRules((r) => {
    const sel = clean(r.selector);
    if (sel === LIGHT || sel === DARK) r.walkDecls(/^--/, (d) => { themes[sel === LIGHT ? 'light' : 'dark'][d.prop] = d.value; });
  });
  themes.dark = { ...themes.light, ...themes.dark };

  // 2. Sens (ligne, colonne, retour à la ligne) de chaque conteneur.
  const info = new Map();
  root.walkRules((r) => {
    for (const s of r.selectors.map(clean)) {
      const o = info.get(s) || {};
      for (const p of ['display', 'flex-direction', 'flex-wrap']) o[p] = last(r, p) ?? o[p];
      info.set(s, o);
    }
  });

  const mixes = new Map();
  const wraps = [];
  const gaps = [];
  const flexSelectors = [];

  root.walkDecls((d) => {
    const { prop } = d;
    // color-mix : une valeur avec var() est acceptée puis annulée par Safari 12 (le fond
    // devient transparent). Une valeur de secours avant ne sert à rien : on remplace.
    for (let m = findMix(d.value); m; m = findMix(d.value)) {
      const key = clean(m);
      if (!mixes.has(key)) mixes.set(key, `--mix-${mixes.size + 1}`);
      d.value = d.value.replace(m, `var(${mixes.get(key)})`);
    }
    d.value = d.value
      .replace(/(\d)dvh\b/g, '$1vh')
      .replace(/rgb\((\d+) (\d+) (\d+) \/ ([\d.]+)%\)/g, (_, r, g, b, a) => `rgba(${r}, ${g}, ${b}, ${Number(a) / 100})`);
    if (prop === 'inset') {
      const v = postcss.list.space(d.value);
      const [t, r = t, b = t, l = r] = v;
      d.cloneBefore({ prop: 'top', value: t });
      d.cloneBefore({ prop: 'right', value: r });
      d.cloneBefore({ prop: 'bottom', value: b });
      d.replaceWith({ prop: 'left', value: l });
    } else if (prop === 'position' && d.value === 'sticky') d.cloneBefore({ value: '-webkit-sticky' });
    // Défilement avec élan (automatique seulement depuis iOS 13).
    else if (/^overflow(-[xy])?$/.test(prop) && /auto|scroll/.test(d.value)) d.cloneAfter({ prop: '-webkit-overflow-scrolling', value: 'touch' });
    else if (prop === 'overflow-wrap' && d.value === 'anywhere') d.value = 'break-word';
    // Flou derrière les barres : trop lent sur cet appareil (fonds opaques dans ipad.css).
    else if (/backdrop-filter$/.test(prop)) d.remove();
    // Hauteurs fixées dans ipad.css.
    else if (prop === 'aspect-ratio') d.remove();
    else if (prop === 'gap') {
      const [row, col = row] = postcss.list.space(d.value).map((x) => (x === '0' ? '0px' : x));
      for (const s of d.parent.selectors.map(clean)) {
        const o = info.get(s);
        if (/grid/.test(o.display || '')) continue;
        const dir = DIRECTION[s] || (/flex/.test(o.display || '') && (o['flex-direction'] || 'row'));
        if (!dir) throw new Error(`[ipad] « ${s} » : gap sans sens connu, compléter DIRECTION dans ipad/build/css.js`);
        flexSelectors.push(s);
        if (o['flex-wrap'] === 'wrap' && !ONE_LINE.has(s)) wraps.push([s, row, col]);
        else gaps.push([s, dir, row, col]);
      }
      if (d.parent.selectors.every((s) => !/grid/.test(info.get(clean(s)).display || ''))) d.remove();
    }
  });

  root.walkRules(/:focus-visible/, (r) => { r.selector = r.selector.replace(/:focus-visible/g, ':focus'); });

  // 3. gap dans flex → marges. Pour chaque élément, trois choses s'additionnent, d'où des
  // variables (remises à zéro sur chaque élément : elles ne se transmettent pas) :
  //   --mt / --ml : la marge haute / gauche écrite dans src/styles.css ;
  //   --py / --px : l'espacement demandé par son parent ;
  //   --gy / --gx : pour un conteneur qui passe à la ligne, le décalage inverse, car tous
  //                 ses enfants ont une marge, même ceux de la première ligne.
  root.walkRules((r) => {
    if (r.parent.type === 'atrule' && /keyframes/.test(r.parent.name)) return;
    const own = {};
    for (const d of r.nodes.filter((x) => x.type === 'decl')) {
      if (d.prop === 'margin') {
        const [t, right = t, , left = right] = postcss.list.space(d.value);
        own['--mt'] = t;
        own['--ml'] = left;
      } else if (d.prop === 'margin-top') own['--mt'] = d.value;
      else if (d.prop === 'margin-left') own['--ml'] = d.value;
    }
    for (const [prop, value] of Object.entries(own)) r.append({ prop, value: /^(0|auto)$/.test(value) ? '0px' : value });
  });
  root.prepend(postcss.parse('*{--mt:0px;--ml:0px;--py:0px;--px:0px;--gy:0px;--gx:0px}'));

  const out = [];
  const TOP = 'margin-top:calc(var(--py) + var(--mt) - var(--gy))!important';
  const LEFT = 'margin-left:calc(var(--px) + var(--ml) - var(--gx))!important';
  const wrap = (s, row, col) => out.push(
    `${s}{--gy:${row};--gx:${col};${TOP};${LEFT}}`,
    `${s}>*{--py:${row};--px:${col};${TOP};${LEFT}}`);
  wraps.forEach((w) => wrap(...w));
  for (const [s, dir, row, col] of gaps) {
    out.push(dir === 'column' ? `${s}>*+*{--py:${row};${TOP}}` : `${s}>*+*{--px:${col};${LEFT}}`);
  }
  const gapOf = gaps.find(([s]) => s === '.gap');
  if (gapOf) wrap('.row.gap.wrap', gapOf[2], gapOf[3]);

  // « margin-left: auto » (élément poussé à droite) : plus fort que l'espacement.
  root.walkDecls('margin-left', (d) => { if (d.value === 'auto') out.push(...d.parent.selectors.map((x) => `${clean(x)}{margin-left:auto!important}`)); });

  const vars = (theme) => [...mixes].map(([e, v]) => `${v}:${mix(e, themes[theme])}`).join(';');
  if (mixes.size) {
    out.push(`${LIGHT}{${vars('light')}}`, `@media (prefers-color-scheme: dark){${AUTO}{${vars('dark')}}}`, `${DARK}{${vars('dark')}}`);
  }
  root.append(postcss.parse(`/* --- Ajouté pour l'iPad (ipad/build/css.js) --- */\n${out.join('\n')}`));
  return { css: root.toString(), flexSelectors: [...new Set(flexSelectors)] };
}

/** Ce que Safari 12 ne comprend pas et qui reste dans le CSS produit (signalé, non bloquant). */
export function cssProblems(css) {
  const out = [];
  const root = postcss.parse(css);
  root.walkDecls((d) => {
    const bad = /(color-mix|oklch|oklab|light-dark|clamp)\(|\d(dvh|svh|lvh|dvw)\b/.exec(d.value);
    if (bad || /^(inset|aspect-ratio|translate|scale|rotate|(margin|padding)-(inline|block))$/.test(d.prop)) out.push(`${clean(d.parent.selector || '')} { ${d.prop}: ${d.value} }`);
  });
  root.walkRules(/:(is|where|has|focus-visible)\b|&/, (r) => out.push(`sélecteur ${r.selector}`));
  root.walkAtRules(/^(layer|container|property|scope|starting-style)$/, (a) => out.push(`@${a.name}`));
  return out;
}

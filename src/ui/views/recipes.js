// Liste des recettes : recherche, filtres, tri.
import { store } from '../../app.js';
import {
  allTags, CATEGORIES, category, filterRecipes, formatMinutes, formatRating, starFills, totalMinutes,
} from '../../logic/recipes.js';
import { SOURCE_TYPES, sourceType } from '../../logic/sources.js';
import { emptyState, header, segmented, sheet } from '../components.js';
import { h, plural, setChildren } from '../dom.js';
import { icon } from '../icons.js';
import { newRecipeMenu } from './paste.js';
import { bookmarkButton } from './selection.js';
import { sourceIcon, sourceTag } from '../source-icon.js';

const KEY = 'omq.recipeFilters';
const PAGE = 60;

function loadCriteria() {
  try {
    return { sort: 'az', ...JSON.parse(sessionStorage.getItem(KEY) || '{}') };
  } catch {
    return { sort: 'az' };
  }
}
let criteria = loadCriteria();
function saveCriteria() {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(criteria));
  } catch {
    /* ignoré */
  }
}

export function recipeThumb(r, size = 64) {
  const style = { width: `${size}px`, height: `${size}px` };
  if (r.thumb) return h('img', { class: 'thumb', src: r.thumb, alt: '', style, loading: 'lazy', draggable: 'false' });
  const c = category(r.category);
  return h('div', { class: 'thumb thumb-empty', style: { ...style, fontSize: `${Math.round(size * 0.45)}px` }, 'aria-hidden': 'true' }, c?.emoji || '🍽️');
}

/** Vignette avec un petit rond indiquant la source (🥣 Thermomix, 🥕 Quitoque, 📕 livre…). */
export function thumbWithSource(r, size = 64) {
  const t = r.source?.type && r.source.type !== 'autre' ? sourceType(r.source.type) : null;
  return h('span', { class: 'thumb-wrap' }, recipeThumb(r, size),
    t && h('span', { class: 'src-badge', title: t.label, role: 'img', 'aria-label': `Source : ${t.label}` }, sourceIcon(r.source.type)));
}

/** Étoiles en lecture seule (demi-étoiles comprises). */
export function stars(rating, size = 14) {
  if (!rating) return null;
  return h('span', { class: 'stars-view', style: { fontSize: `${size}px` }, role: 'img', 'aria-label': `${formatRating(rating)} sur 5` },
    starFills(rating).map((f) => h('span', { class: 'star-cell' }, '★',
      h('span', { class: 'star-fill', style: { width: `${f * 100}%` } }, '★'))));
}

function card(r) {
  const t = totalMinutes(r);
  const c = category(r.category);
  return h('a', { class: 'recipe-row', href: `#/recette/${r.id}` },
    thumbWithSource(r, 64),
    h('div', { class: 'recipe-row-text' },
      h('strong', null, r.title),
      h('span', { class: 'recipe-row-meta' },
        c && h('span', null, c.label),
        t && h('span', null, '⏱ ', formatMinutes(t)),
        stars(r.rating, 12))),
    bookmarkButton(r, { className: 'row-end' }));
}

/** Tout ce qui réduit ou change la liste : recherche, catégories, filtres, tri. */
function allActiveCount() {
  return (String(criteria.q || '').trim() ? 1 : 0)
    + activeFilterCount() + (criteria.sort && criteria.sort !== 'az' ? 1 : 0);
}

function activeFilterCount() {
  return (criteria.categories?.length || 0) + (criteria.minRating ? 1 : 0) + (criteria.maxMinutes ? 1 : 0) + (criteria.sourceTypes?.length || 0)
    + (criteria.tags?.length || 0) + (criteria.uncategorized ? 1 : 0);
}

function filtersSheet(onChange) {
  const body = h('div', { class: 'stack' });
  const toggleIn = (key, value) => {
    const set = new Set(criteria[key] || []);
    if (set.has(value)) set.delete(value);
    else set.add(value);
    criteria[key] = [...set];
  };
  const chip = (label, on, onclick) => h('button', { type: 'button', class: `chip-select ${on ? 'on' : ''}`, onclick }, label);
  const draw = () => {
    const tags = allTags(store.activeRecipes);
    const cats = new Set(criteria.categories || []);
    setChildren(body,
      h('div', { class: 'field' }, h('label', null, 'Catégorie'),
        h('div', { class: 'chips' },
          chip('Tout', !cats.size, () => { criteria.categories = []; changed(); }),
          CATEGORIES.map((c) => chip(`${c.emoji} ${c.label}`, cats.has(c.id), () => { toggleIn('categories', c.id); changed(); })))),
      h('div', { class: 'field' }, h('label', null, 'Trier par'),
        segmented([
          { value: 'az', label: 'A → Z' }, { value: 'rating', label: 'Note' },
          { value: 'time', label: 'Durée' }, { value: 'recent', label: 'Récentes' },
        ], criteria.sort || 'az', (v) => { criteria.sort = v; changed(); })),
      h('div', { class: 'field' }, h('label', null, 'Note minimale'),
        h('div', { class: 'chips' }, [0, 3, 3.5, 4, 4.5, 5].map((n) => chip(n ? `${formatRating(n)} ★${n < 5 ? ' et +' : ''}` : 'Toutes',
          (criteria.minRating || 0) === n, () => { criteria.minRating = n || undefined; changed(); })))),
      h('div', { class: 'field' }, h('label', null, 'Temps total maximum'),
        h('div', { class: 'chips' }, [0, 20, 30, 45, 60, 120].map((n) => chip(n ? formatMinutes(n) : 'Peu importe',
          (criteria.maxMinutes || 0) === n, () => { criteria.maxMinutes = n || undefined; changed(); })))),
      h('div', { class: 'field' }, h('label', null, 'Source'),
        h('div', { class: 'chips' }, SOURCE_TYPES.map((t) => chip(sourceTag(t.id), criteria.sourceTypes?.includes(t.id),
          () => { toggleIn('sourceTypes', t.id); changed(); })))),
      tags.length > 0 && h('div', { class: 'field' }, h('label', null, 'Tags'),
        h('div', { class: 'chips' }, tags.slice(0, 40).map((t) => chip(`#${t}`, criteria.tags?.includes(t),
          () => { toggleIn('tags', t); changed(); })))),
      h('div', { class: 'field' },
        chip('Sans catégorie seulement', criteria.uncategorized, () => { criteria.uncategorized = !criteria.uncategorized || undefined; changed(); })),
      h('button', {
        class: 'btn ghost', onclick: () => {
          criteria = { sort: criteria.sort || 'az', q: criteria.q };
          changed();
        },
      }, 'Effacer les filtres'));
  };
  const changed = () => {
    saveCriteria();
    draw();
    onChange();
  };
  draw();
  sheet(body, { title: 'Filtres et tri' });
}

export function recipesView() {
  const results = h('div', { class: 'recipe-list' });
  const countEl = h('p', { class: 'small muted list-count' });
  const resetBar = h('div', { class: 'reset-bar hidden' });
  const quickSorts = h('div', { class: 'filters' });
  const filterBtn = h('button', { class: 'icon-btn badge-host', 'aria-label': 'Filtres et tri', onclick: () => filtersSheet(update) }, icon('filter'));
  let observer = null;

  const search = h('input', {
    class: 'input search-input', type: 'search', placeholder: 'Rechercher (titre, ingrédient, source…)',
    value: criteria.q || '', autocomplete: 'off', enterkeyhint: 'search',
    oninput: () => {
      criteria.q = search.value;
      saveCriteria();
      update();
    },
  });

  // Raccourcis de tri : un toucher trie, un second revient à l'ordre alphabétique.
  // (Les catégories sont dans « Filtres et tri ».)
  function drawSorts() {
    const sortChip = (value, label) => h('button', {
      class: `chip-select ${criteria.sort === value ? 'on' : ''}`, 'aria-pressed': String(criteria.sort === value),
      onclick: () => { criteria.sort = criteria.sort === value ? 'az' : value; saveCriteria(); update(); },
    }, label);
    setChildren(quickSorts, sortChip('recent', '🕒 Récentes'), sortChip('rating', '⭐ Mieux notées'));
  }

  function update() {
    drawSorts();
    // Recherche, catégorie, entonnoir, tri : une ligne pour tout remettre à zéro.
    const all = allActiveCount();
    resetBar.classList.toggle('hidden', !all);
    setChildren(resetBar,
      h('span', { class: 'grow' }, `${all} filtre${all > 1 ? 's' : ''} actif${all > 1 ? 's' : ''}`),
      h('button', {
        class: 'btn small ghost', onclick: () => {
          criteria = { sort: 'az' };
          search.value = '';
          saveCriteria();
          update();
        },
      }, icon('close', 16), 'Tout réinitialiser'));
    const n = activeFilterCount();
    filterBtn.classList.toggle('has-badge', n > 0);
    filterBtn.dataset.badge = n || '';
    observer?.disconnect();
    if (!store.loaded) {
      setChildren(results, h('div', { class: 'spinner' }));
      countEl.textContent = '';
      return;
    }
    if (!store.activeRecipes.length) {
      countEl.textContent = '';
      setChildren(results, emptyState('📖', 'Aucune recette pour l’instant',
        'Ajoute ta première recette ou importe un fichier de recettes.',
        h('a', { class: 'btn primary', href: '#/recette/coller' }, '✨ Coller une recette'),
        h('a', { class: 'btn ghost', href: '#/recette/nouvelle' }, icon('plus', 20), 'Saisir à la main'),
        h('a', { class: 'btn ghost', href: '#/importer' }, icon('upload', 20), 'Importer des recettes')));
      return;
    }
    const list = filterRecipes(store.recipes, criteria);
    countEl.textContent = list.length === store.activeRecipes.length
      ? plural(list.length, 'recette', 'recettes')
      : `${plural(list.length, 'recette trouvée', 'recettes trouvées')} sur ${store.activeRecipes.length}`;
    if (!list.length) {
      setChildren(results, emptyState('🔎', 'Aucune recette ne correspond', 'Essaie un autre mot ou retire des filtres.'));
      return;
    }
    let shown = 0;
    setChildren(results);
    const sentinel = h('div', { class: 'sentinel' });
    const more = () => {
      const next = list.slice(shown, shown + PAGE);
      shown += next.length;
      sentinel.before(...next.map(card));
      if (shown >= list.length) observer?.disconnect();
    };
    results.append(sentinel);
    more();
    if (shown < list.length && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && more(), { rootMargin: '600px' });
      observer.observe(sentinel);
    } else {
      while (shown < list.length) more();
    }
  }

  const unsub = store.subscribe((kind) => kind === 'recipes' && update());
  update();

  const el = h('div', { class: 'page' },
    header('Recettes', {
      lead: h('a', { class: 'icon-btn dice-btn', href: '#/idee', 'aria-label': 'On mange quoi ? Une idée au hasard' }, icon('dice')),
      actions: [h('button', { class: 'icon-btn', 'aria-label': 'Ajouter une recette', onclick: newRecipeMenu }, icon('plus'))],
    }),
    h('div', { class: 'search-bar' }, h('div', { class: 'search-wrap' }, icon('search', 18), search), filterBtn),
    quickSorts,
    resetBar,
    countEl,
    results);
  return { el, cleanup: () => { unsub(); observer?.disconnect(); } };
}

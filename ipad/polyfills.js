/* Version iPad (iOS 12, Safari 12.1) : compléments des fonctions absentes.
 *
 * Ce fichier est inséré tel quel, en script classique, tout en haut de la page
 * iPad (voir ipad/build/plugins.js) : il s'exécute avant l'application.
 * Il n'utilise donc que du JavaScript accepté par Safari 12 (pas de ?. ni ??),
 * et ne remplace jamais une fonction qui existe déjà.
 *
 * Il affiche aussi les erreurs à l'écran (pas d'outils de développement sur
 * l'iPad) : un bandeau rouge avec le message, à noter ou à photographier.
 */
(function () {
  'use strict';
  var w = window;

  function define(obj, name, value) {
    if (!obj || name in obj) return;
    try {
      Object.defineProperty(obj, name, { value: value, writable: true, configurable: true, enumerable: false });
    } catch (e) {
      obj[name] = value;
    }
  }

  // --- Erreurs affichées à l'écran ------------------------------------------------
  var shown = 0;
  function showError(text) {
    if (shown >= 3 || !document.body) return;
    shown += 1;
    var box = document.createElement('div');
    box.className = 'ipad-error';
    box.setAttribute('role', 'alert');
    box.textContent = '⚠️ ' + text + '  (toucher pour fermer)';
    box.onclick = function () { box.parentNode && box.parentNode.removeChild(box); };
    document.body.appendChild(box);
  }
  w.__omqShowError = showError;
  w.addEventListener('error', function (e) {
    var where = e.filename ? ' — ' + String(e.filename).split('/').pop() + ':' + e.lineno : '';
    showError((e.message || 'Erreur') + where);
  });
  w.addEventListener('unhandledrejection', function (e) {
    var r = e.reason || {};
    showError('Erreur : ' + (r.code ? r.code + ' ' : '') + (r.message || String(r)));
  });
  // L'application ne démarre pas (fichier refusé par Safari, réseau…) : on le dit.
  setTimeout(function () {
    var boot = document.querySelector('#app .boot');
    if (boot) showError("L'appli n'a pas démarré. Vérifie le réseau, puis recharge la page.");
  }, 20000);

  // --- Langage -----------------------------------------------------------------------
  if (typeof globalThis === 'undefined') w.globalThis = w;

  define(Object, 'hasOwn', function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); });

  function at(i) {
    var n = Math.trunc(i) || 0;
    if (n < 0) n += this.length;
    return n < 0 || n >= this.length ? undefined : this[n];
  }
  define(Array.prototype, 'at', at);
  define(String.prototype, 'at', at);

  define(Array.prototype, 'findLast', function (fn, thisArg) {
    for (var i = this.length - 1; i >= 0; i -= 1) if (fn.call(thisArg, this[i], i, this)) return this[i];
    return undefined;
  });
  define(Array.prototype, 'findLastIndex', function (fn, thisArg) {
    for (var i = this.length - 1; i >= 0; i -= 1) if (fn.call(thisArg, this[i], i, this)) return i;
    return -1;
  });

  define(String.prototype, 'replaceAll', function (search, replacement) {
    if (search instanceof RegExp) {
      if (!search.global) throw new TypeError('replaceAll demande une expression /g');
      return this.replace(search, replacement);
    }
    // Même règles que replace() : fonction ou motifs « $& » acceptés.
    return this.replace(new RegExp(String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), replacement);
  });

  define(String.prototype, 'matchAll', function (re) {
    var rx = re instanceof RegExp ? new RegExp(re.source, re.flags.indexOf('g') < 0 ? re.flags + 'g' : re.flags) : new RegExp(re, 'g');
    var str = String(this);
    var out = [];
    var m;
    while ((m = rx.exec(str)) !== null) {
      out.push(m);
      if (m[0] === '') rx.lastIndex += 1;
    }
    return out[Symbol.iterator]();
  });

  define(Promise, 'allSettled', function (list) {
    return Promise.all(Array.from(list, function (p) {
      return Promise.resolve(p).then(
        function (value) { return { status: 'fulfilled', value: value }; },
        function (reason) { return { status: 'rejected', reason: reason }; });
    }));
  });
  define(Promise, 'any', function (list) {
    var items = Array.from(list);
    return new Promise(function (resolve, reject) {
      var left = items.length;
      var errors = [];
      if (!left) reject(new Error('Promise.any : liste vide'));
      items.forEach(function (p, i) {
        Promise.resolve(p).then(resolve, function (e) {
          errors[i] = e;
          left -= 1;
          if (!left) { var err = new Error('Toutes les promesses ont échoué'); err.errors = errors; reject(err); }
        });
      });
    });
  });

  if (typeof w.queueMicrotask !== 'function') {
    w.queueMicrotask = function (fn) { Promise.resolve().then(fn).catch(function (e) { setTimeout(function () { throw e; }); }); };
  }

  // Copie profonde des données simples (objets, tableaux, dates, Map, Set…).
  if (typeof w.structuredClone !== 'function') {
    w.structuredClone = function structuredClone(value) {
      var seen = new Map();
      function clone(v) {
        if (v === null || typeof v !== 'object') {
          if (typeof v === 'function' || typeof v === 'symbol') throw new TypeError('structuredClone : valeur non copiable');
          return v;
        }
        if (seen.has(v)) return seen.get(v);
        var out;
        if (v instanceof Date) out = new Date(v.getTime());
        else if (v instanceof RegExp) out = new RegExp(v.source, v.flags);
        else if (typeof Blob !== 'undefined' && v instanceof Blob) out = v;
        else if (v instanceof ArrayBuffer) out = v.slice(0);
        else if (ArrayBuffer.isView(v)) out = new v.constructor(v);
        else if (v instanceof Map) {
          out = new Map();
          seen.set(v, out);
          v.forEach(function (val, key) { out.set(clone(key), clone(val)); });
          return out;
        } else if (v instanceof Set) {
          out = new Set();
          seen.set(v, out);
          v.forEach(function (val) { out.add(clone(val)); });
          return out;
        } else if (Array.isArray(v)) {
          out = new Array(v.length);
          seen.set(v, out);
          for (var i = 0; i < v.length; i += 1) out[i] = clone(v[i]);
          return out;
        } else {
          out = {};
          seen.set(v, out);
          Object.keys(v).forEach(function (k) { out[k] = clone(v[k]); });
          return out;
        }
        seen.set(v, out);
        return out;
      }
      return clone(value);
    };
  }

  if (w.crypto && typeof w.crypto.randomUUID !== 'function' && w.crypto.getRandomValues) {
    w.crypto.randomUUID = function () {
      var b = w.crypto.getRandomValues(new Uint8Array(16));
      b[6] = (b[6] & 0x0f) | 0x40;
      b[8] = (b[8] & 0x3f) | 0x80;
      var hex = Array.prototype.map.call(b, function (x) { return (x + 0x100).toString(16).slice(1); }).join('');
      return hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) + '-' + hex.slice(16, 20) + '-' + hex.slice(20);
    };
  }

  // --- DOM ---------------------------------------------------------------------------
  function replaceChildren() {
    while (this.lastChild) this.removeChild(this.lastChild);
    if (arguments.length) this.append.apply(this, arguments);
  }
  [w.Element, w.Document, w.DocumentFragment].forEach(function (C) {
    if (C) define(C.prototype, 'replaceChildren', replaceChildren);
  });

  // Fichiers : Blob.text() / arrayBuffer() (Safari 14).
  if (w.Blob && w.FileReader) {
    var read = function (blob, how) {
      return new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onload = function () { resolve(r.result); };
        r.onerror = function () { reject(r.error); };
        r[how](blob);
      });
    };
    define(Blob.prototype, 'text', function () { return read(this, 'readAsText'); });
    define(Blob.prototype, 'arrayBuffer', function () { return read(this, 'readAsArrayBuffer'); });
  }

  // Presse-papiers (Safari 13.1) : « Copier la recette ». La lecture reste absente,
  // l'appli cache alors d'elle-même les boutons « Coller ».
  if (w.navigator && !w.navigator.clipboard) {
    define(w.navigator, 'clipboard', {
      writeText: function (text) {
        return new Promise(function (resolve, reject) {
          var t = document.createElement('textarea');
          t.value = text;
          t.readOnly = true;
          t.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
          document.body.appendChild(t);
          t.select();
          t.setSelectionRange(0, text.length);
          var ok = false;
          try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
          document.body.removeChild(t);
          if (ok) resolve(); else reject(new Error('copie refusée par Safari'));
        });
      },
    });
  }

  // matchMedia(...).addEventListener('change') (Safari 14) : ancienne addListener.
  var MQL = w.MediaQueryList;
  if (MQL && MQL.prototype && !('addEventListener' in MQL.prototype) && MQL.prototype.addListener) {
    MQL.prototype.addEventListener = function (type, fn) { if (type === 'change') this.addListener(fn); };
    MQL.prototype.removeEventListener = function (type, fn) { if (type === 'change') this.removeListener(fn); };
  }

  // --- Événements « pointer » (Safari 13) ---------------------------------------------
  // Le glisser pour réordonner (src/ui/drag-sort.js) écoute pointerdown / pointermove /
  // pointerup / pointercancel. On les recrée à partir des événements tactiles et souris.
  if (!w.PointerEvent || w.__OMQ_FORCE_POINTER_POLYFILL) {
    var noop = function () {};
    define(Element.prototype, 'setPointerCapture', noop);
    define(Element.prototype, 'releasePointerCapture', noop);
    define(Element.prototype, 'hasPointerCapture', function () { return false; });

    var fire = function (target, type, src, pointerType, id, button) {
      var ev = new MouseEvent(type, {
        bubbles: true, cancelable: true, view: w, clientX: src.clientX, clientY: src.clientY,
        screenX: src.screenX, screenY: src.screenY, button: button || 0, buttons: type === 'pointerup' ? 0 : 1,
      });
      try {
        Object.defineProperty(ev, 'pointerType', { value: pointerType });
        Object.defineProperty(ev, 'pointerId', { value: id });
        Object.defineProperty(ev, 'isPrimary', { value: true });
      } catch (e) { /* ignoré */ }
      target.dispatchEvent(ev);
      return ev;
    };

    // Toucher : la cible reste celle du premier contact (comme la vraie capture implicite).
    var touchTarget = null;
    var lastTouch = 0;
    document.addEventListener('touchstart', function (e) {
      lastTouch = Date.now();
      var t = e.changedTouches[0];
      touchTarget = e.target;
      fire(touchTarget, 'pointerdown', t, 'touch', t.identifier + 2, 0);
    }, { capture: true, passive: true });
    document.addEventListener('touchmove', function (e) {
      lastTouch = Date.now();
      if (!touchTarget) return;
      var ev = fire(touchTarget, 'pointermove', e.changedTouches[0], 'touch', e.changedTouches[0].identifier + 2, 0);
      if (ev.defaultPrevented && e.cancelable) e.preventDefault();
    }, { capture: true, passive: false });
    var touchEnd = function (type) {
      return function (e) {
        lastTouch = Date.now();
        if (!touchTarget) return;
        var t = e.changedTouches[0];
        var target = touchTarget;
        touchTarget = null;
        fire(target, type, t, 'touch', t.identifier + 2, 0);
      };
    };
    document.addEventListener('touchend', touchEnd('pointerup'), { capture: true, passive: true });
    document.addEventListener('touchcancel', touchEnd('pointercancel'), { capture: true, passive: true });

    // Souris (et les événements souris que Safari simule après un toucher : ignorés).
    var mouseTarget = null;
    var fromTouch = function () { return Date.now() - lastTouch < 1000; };
    document.addEventListener('mousedown', function (e) {
      if (fromTouch()) return;
      mouseTarget = e.target;
      fire(mouseTarget, 'pointerdown', e, 'mouse', 1, e.button);
    }, true);
    document.addEventListener('mousemove', function (e) {
      if (fromTouch()) return;
      var ev = fire(mouseTarget || e.target, 'pointermove', e, 'mouse', 1, e.button);
      if (ev.defaultPrevented) e.preventDefault();
    }, true);
    document.addEventListener('mouseup', function (e) {
      if (fromTouch()) return;
      var target = mouseTarget || e.target;
      mouseTarget = null;
      fire(target, 'pointerup', e, 'mouse', 1, e.button);
    }, true);
  }
}());

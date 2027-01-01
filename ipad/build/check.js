// Contrôle des fichiers de la version iPad, après la compilation :
//   node ipad/build/check.js [dossier]
// Échoue (code 1) si un fichier contient quelque chose que Safari 12 refuse :
// syntaxe plus récente qu'ES2018, BigInt, (?<= dans une expression régulière,
// fonction absente et non complétée par ipad/polyfills.js.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import vm from 'node:vm';
import { parseAst } from 'vite';
import { CONSTRUCTORS, GLOBALS, METHODS, STATICS } from './safari12-absent.js';
import { cssProblems } from './css.js';

/** Complété par ipad/polyfills.js (vérifié plus bas, en exécutant le fichier). */
const COMPLETED = new Set(['structuredClone', 'replaceChildren', 'matchAll', 'replaceAll', 'at', 'findLast', 'findLastIndex',
  'hasOwn', 'allSettled', 'any', 'randomUUID', 'setPointerCapture', 'releasePointerCapture', 'hasPointerCapture', 'writeText']);

/**
 * Cas vérifiés à la main : { nom, fichier, max (nombre d'endroits), raison }.
 * Un usage de plus que prévu fait échouer le contrôle.
 */
const EXCEPTIONS = [
  { nom: 'captureStackTrace', fichier: 'firestore-backend', max: 1, raison: 'Firebase teste « Error.captureStackTrace && » avant' },
  { nom: 'toBase64', fichier: 'firestore-backend', max: 4, raison: 'méthode de la classe ByteString/Bytes de Firestore' },
  { nom: 'commit', fichier: 'firestore-backend', max: 3, raison: 'méthode des lots d’écriture de Firestore (writeBatch)' },
  { nom: 'readText', fichier: 'index', max: 3, raison: 'boutons « Coller » cachés si clipboard.readText est absent' },
  { nom: 'toHex', fichier: 'jspdf', max: 2, raison: 'méthode de la classe RGBColor de jsPDF' },
  // jsPDF contient un lecteur d'images PNG capable de lire des entiers 64 bits : lecture
  // d'une propriété absente (undefined) au chargement, et méthodes jamais appelées pour du PNG.
  ...['BigUint64Array', 'BigInt64Array', 'getBigInt64', 'getBigUint64', 'setBigInt64', 'setBigUint64']
    .map((nom) => ({ nom, fichier: 'jspdf', max: 1, raison: 'lecteur binaire de jsPDF, entiers 64 bits jamais utilisés' })),
];

const SYNTAX = {
  ChainExpression: () => '?.',
  LogicalExpression: (n) => n.operator === '??' && '??',
  AssignmentExpression: (n) => ['??=', '||=', '&&='].includes(n.operator) && n.operator,
  PropertyDefinition: () => 'champ de classe',
  AccessorProperty: () => 'accesseur de classe',
  StaticBlock: () => 'bloc static',
  PrivateIdentifier: () => 'membre privé #',
  CatchClause: (n) => !n.param && 'catch sans paramètre',
  ExportAllDeclaration: (n) => n.exported && 'export * as',
  ImportAttribute: () => 'import … with',
  Decorator: () => 'décorateur',
};
const GLOBAL_OBJECTS = new Set(['window', 'self', 'globalThis']);

/** Problèmes d'un fichier JavaScript : [{ what, kind, start }]. */
export function scriptProblems(code) {
  const out = [];
  const add = (kind, what, n) => out.push({ kind, what, start: n.start });
  const ast = parseAst(code);
  const declared = new Set();
  const regex = (pattern, flags, n) => {
    if (/\(\?<[=!]/.test(pattern)) add('syntaxe', '(?<= ou (?<! dans une expression régulière', n);
    if (/[dv]/.test(flags || '')) add('syntaxe', `option /${flags} d'expression régulière`, n);
  };
  const names = (p) => { // noms déclarés par un motif
    if (!p) return;
    if (p.type === 'Identifier') declared.add(p.name);
    else if (p.type === 'ObjectPattern') p.properties.forEach((x) => names(x.value || x.argument));
    else if (p.type === 'ArrayPattern') p.elements.forEach(names);
    else if (p.type === 'AssignmentPattern') names(p.left);
    else if (p.type === 'RestElement') names(p.argument);
  };
  const each = (n, fn, parent, key, depth = 0, fnDepth = 0) => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach((x) => each(x, fn, parent, key, depth, fnDepth)); return; }
    fn(n, parent, key, fnDepth);
    const inner = /Function/.test(n.type || '') ? fnDepth + 1 : fnDepth;
    for (const k in n) if (k !== 'type' && k !== 'start' && k !== 'end' && typeof n[k] === 'object') each(n[k], fn, n, k, depth + 1, inner);
  };
  each(ast, (n) => {
    if (n.type === 'VariableDeclarator') names(n.id);
    else if (/Function/.test(n.type || '')) { names(n.id); (n.params?.items || n.params || []).forEach?.(names); } else if (n.type === 'ClassDeclaration') names(n.id);
    else if (/^Import.*Specifier$/.test(n.type || '')) names(n.local);
    else if (n.type === 'CatchClause') names(n.param);
  });
  each(ast, (n, parent, key, fnDepth) => {
    const found = SYNTAX[n.type]?.(n);
    if (found) add('syntaxe', found, n);
    if (n.type === 'AwaitExpression' && fnDepth === 0) add('syntaxe', 'await hors fonction', n);
    if (n.type === 'Literal') {
      if (typeof n.value === 'bigint' || n.bigint) add('BigInt', 'nombre BigInt', n);
      if (n.regex) regex(n.regex.pattern, n.regex.flags, n);
      if (typeof n.value === 'number' && /_/.test(n.raw || '')) add('syntaxe', 'séparateur 1_000', n);
      // Une expression régulière peut aussi être construite à partir d'un texte.
      if (typeof n.value === 'string') regex(n.value, '', n);
    }
    if (n.type === 'TemplateElement') regex(n.value.raw, '', n);
    if (n.type === 'Identifier' && GLOBALS.has(n.name) && !declared.has(n.name)) {
      const isName = (parent?.type === 'MemberExpression' && key === 'property' && !parent.computed)
        || (['Property', 'MethodDefinition'].includes(parent?.type) && key === 'key' && !parent.computed && !parent.shorthand)
        || /Specifier$/.test(parent?.type || '') || parent?.type === 'LabeledStatement';
      // « typeof X » ne plante jamais.
      if (!isName && !(parent?.type === 'UnaryExpression' && parent.operator === 'typeof')) add(/^Big/.test(n.name) ? 'BigInt' : 'absent', n.name, n);
    }
    if (n.type === 'MemberExpression') {
      const name = n.computed ? (n.property.type === 'Literal' && typeof n.property.value === 'string' && n.property.value) : n.property.name;
      const called = ['CallExpression', 'NewExpression'].includes(parent?.type) && key === 'callee';
      const on = n.object.type === 'Identifier' ? n.object.name : '';
      if (name && /^Big(Int|Uint)/.test(name)) add('BigInt', name, n.property);
      else if (name && called && GLOBAL_OBJECTS.has(on) && GLOBALS.has(name)) add('absent', name, n.property);
      else if (name && called && STATICS.has(`${on}.${name}`)) add('absent', `${on}.${name}`, n);
      else if (name && called && METHODS.has(name)) add('absent', name, n.property);
    }
    if (n.type === 'NewExpression' && n.callee.type === 'Identifier' && CONSTRUCTORS.has(n.callee.name) && !declared.has(n.callee.name)) add('absent', `new ${n.callee.name}`, n);
  });
  return out;
}

/** Exécute polyfills.js dans un environnement où les fonctions manquent, et vérifie le résultat. */
export async function polyfillProblems(code) {
  const ctx = vm.createContext({ console, setTimeout: () => 0 });
  vm.runInContext(`
    var window = globalThis;
    for (const [o, names] of [[Array.prototype, ['at', 'findLast', 'findLastIndex']], [String.prototype, ['at', 'replaceAll', 'matchAll']],
      [Object, ['hasOwn']], [Promise, ['allSettled', 'any']]]) for (const n of names) delete o[n];
    class Element { constructor() { this.kids = []; } get lastChild() { return this.kids[this.kids.length - 1]; }
      removeChild(c) { this.kids.splice(this.kids.indexOf(c), 1); } append(...a) { this.kids.push(...a); } }
    class Document {} class DocumentFragment {} class Blob {}
    class FileReader { readAsText() { this.result = 'texte'; Promise.resolve().then(() => this.onload()); } readAsArrayBuffer() { this.onerror(); } }
    class MediaQueryList { addListener(f) { this.f = f; } removeListener() { this.f = null; } }
    Object.assign(window, { Element, Document, DocumentFragment, Blob, FileReader, MediaQueryList, addEventListener() {},
      navigator: {}, document: new Document(), crypto: { getRandomValues: (a) => a.fill(7) } });
    document.addEventListener = () => {};
  `, ctx);
  vm.runInContext(code, ctx);
  const results = await vm.runInContext(`(async () => {
    const el = new Element(); el.append(1, 2, 3); el.replaceChildren('a', 'b');
    const src = { d: new Date(5), a: [1, { b: 2 }], m: new Map([[1, { z: 1 }]]), n: null, u: undefined }; src.self = src;
    const copy = structuredClone(src);
    const mq = new MediaQueryList(); mq.addEventListener('change', 1);
    const s = await Promise.allSettled([1, Promise.reject(2)]);
    return {
      structuredClone: copy !== src && copy.self === copy && copy.d.getTime() === 5 && copy.a[1].b === 2 && copy.a[1] !== src.a[1] && copy.m.get(1).z === 1 && copy.n === null && 'u' in copy,
      replaceChildren: el.kids.join() === 'a,b',
      matchAll: [...'a1b22'.matchAll(/[a-z](\\d+)/g)].map((m) => m[1] + m.index).join() === '10,222',
      replaceAll: 'a.b.c'.replaceAll('.', '-') === 'a-b-c' && 'aa'.replaceAll('a', () => 'b') === 'bb',
      at: [1, 2, 3].at(-1) === 3 && 'abc'.at(0) === 'a' && [1].at(4) === undefined,
      findLast: [1, 2, 3].findLast((x) => x < 3) === 2, findLastIndex: [1, 2, 3].findLastIndex((x) => x < 3) === 1,
      hasOwn: Object.hasOwn({ a: 1 }, 'a') && !Object.hasOwn({}, 'toString'),
      allSettled: s[0].value === 1 && s[1].reason === 2, any: (await Promise.any([Promise.reject(1), 2])) === 2,
      randomUUID: /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(crypto.randomUUID()),
      setPointerCapture: typeof el.setPointerCapture === 'function', releasePointerCapture: typeof el.releasePointerCapture === 'function',
      hasPointerCapture: typeof el.hasPointerCapture === 'function', writeText: typeof navigator.clipboard.writeText === 'function',
      text: (await new Blob().text()) === 'texte', matchMedia: mq.f === 1,
    };
  })()`, ctx);
  return [...new Set([...COMPLETED, ...Object.keys(results)])].filter((k) => !results[k]).map((k) => `polyfills.js : ${k} ne fonctionne pas`);
}

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

async function main(dir) {
  const errors = [];
  const used = new Map();
  const files = listFiles(dir);
  const check = (name, code) => {
    for (const p of scriptProblems(code)) {
      if (p.kind === 'absent' && COMPLETED.has(p.what)) continue;
      const ex = EXCEPTIONS.find((e) => e.nom === p.what && name.includes(e.fichier));
      const n = (used.get(ex) || 0) + 1;
      if (ex) used.set(ex, n);
      if (ex && n <= ex.max) continue;
      errors.push(`${name} : ${p.kind} — ${p.what}\n      …${code.slice(Math.max(0, p.start - 60), p.start + 40).replace(/\s+/g, ' ')}…`);
    }
  };
  let scripts = 0;
  for (const f of files) {
    const name = relative(dir, f);
    if (/\.m?js$/.test(f)) { check(name, readFileSync(f, 'utf8')); scripts += 1; }
    // CSS : un défaut d'affichage ne doit pas priver l'iPad de l'appli, on le signale seulement.
    if (f.endsWith('.css')) cssProblems(readFileSync(f, 'utf8')).forEach((p) => console.warn(`::warning::[ipad] ${name}, CSS non converti : ${p}`));
    if (f.endsWith('.html')) {
      for (const [, code] of readFileSync(f, 'utf8').matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) { check(`${name} (script)`, code); scripts += 1; }
    }
  }
  if (scripts < 3) errors.push(`Seulement ${scripts} script(s) trouvé(s) dans ${dir} : compilation incomplète ?`);
  errors.push(...await polyfillProblems(readFileSync(new URL('../polyfills.js', import.meta.url), 'utf8')));
  if (errors.length) {
    console.error(`[ipad] Contrôle Safari 12 : ${errors.length} problème(s)\n`);
    errors.forEach((e) => console.error(`  ✗ ${e}`));
    process.exit(1);
  }
  console.log(`[ipad] Contrôle Safari 12 : ${scripts} scripts vérifiés, rien à signaler.`);
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) await main(resolve(process.argv[2] || 'dist-ipad'));

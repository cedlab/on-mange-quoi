// Branchements de la version iPad, faits à la compilation : src/ n'est pas modifié.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { convertCss } from './css.js';

const root = resolve(import.meta.dirname, '../..');
const file = (p) => resolve(root, p).split('\\').join('/');

/** Modules remplacés par leur version iPad (qui, elle, a le droit d'importer l'original). */
const SWAPS = new Map([
  [file('src/firebase.js'), file('ipad/firebase.js')],
  [file('src/pwa.js'), file('ipad/pwa.js')],
  [file('src/ui/dom.js'), file('ipad/dom.js')],
  [file('src/ui/deliver-file.js'), file('ipad/deliver-file.js')],
]);

/** Dépendances remplacées. firebase/… → Firebase 10.14.1 (installé sous le nom « firebase-ipad »). */
export const aliases = [
  { find: /^firebase\/app$/, replacement: 'firebase-ipad/app' },
  { find: /^firebase\/auth$/, replacement: file('ipad/firebase-auth.js') },
  { find: /^firebase\/firestore$/, replacement: file('ipad/firestore.js') },
  // Options de jsPDF que l'appli n'utilise pas (page web ou SVG vers PDF) : 400 Ko de moins.
  { find: /^(html2canvas|canvg|dompurify)$/, replacement: file('ipad/unused.js') },
];

/** Remplace un texte précis ; échoue si l'original a changé, plutôt que de publier une version incomplète. */
function replaceOnce(code, from, to, where) {
  if (code.split(from).length !== 2) throw new Error(`[ipad] « ${from} » introuvable (ou en double) dans ${where} : adapter ipad/build/plugins.js`);
  return code.replace(from, () => to);
}

export function ipadModules() {
  return {
    name: 'omq-ipad-modules',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!importer || !source.startsWith('.')) return null;
      const found = await this.resolve(source, importer, { ...options, skipSelf: true });
      const swap = found && SWAPS.get(found.id);
      return swap && importer !== swap ? swap : null;
    },
    transform(code, id) {
      // Le mode démo (données en mémoire) n'existe d'habitude qu'en développement :
      // sur l'iPad il sert à essayer l'affichage sans connexion Google.
      if (id !== file('src/main.js')) return null;
      return { code: replaceOnce(code, 'import.meta.env.DEV && isDemo()', 'isDemo()', 'src/main.js'), map: null };
    },
  };
}

/** Même page que l'appli normale, avec les compléments en premier et l'entrée iPad. */
export function ipadPage() {
  return {
    name: 'omq-ipad-page',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const polyfills = readFileSync(file('ipad/polyfills.js'), 'utf8');
        if (/<\/script/i.test(polyfills)) throw new Error('[ipad] polyfills.js ne doit pas contenir de balise script');
        // Après l'encodage (à lire dans les 1024 premiers octets), avant tout autre script.
        const charset = '<meta charset="utf-8" />';
        return replaceOnce(
          replaceOnce(html, 'src="/src/main.js"', 'src="/ipad/main.js"', 'index.html'),
          charset, `${charset}\n    <script>\n${polyfills}</script>`, 'index.html');
      },
    },
  };
}

/** src/styles.css converti pour Safari 12, et la liste des conteneurs concernés (pour ipad/dom.js). */
export function ipadCss() {
  const id = '\0virtual:omq-flex-gap';
  const styles = file('src/styles.css');
  const source = () => readFileSync(styles, 'utf8');
  return {
    name: 'omq-ipad-css',
    enforce: 'pre',
    resolveId: (s) => (s === 'virtual:omq-flex-gap' ? id : null),
    load(x) {
      if (x === id) return `export const FLEX_GAP = ${JSON.stringify(convertCss(source()).flexSelectors.join(','))};`;
      return x === styles ? convertCss(source()).css : null;
    },
  };
}

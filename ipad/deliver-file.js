// Version iPad de src/ui/deliver-file.js. Safari iOS 12 ne sait ni télécharger un
// fichier fabriqué par une page, ni le partager : on l'ouvre dans un nouvel onglet,
// d'où le bouton Partager de Safari permet de l'enregistrer ou de l'imprimer.
import { deliverFile as deliverFile0 } from '../src/ui/deliver-file.js';
import { sheet } from '../src/ui/components.js';
import { h } from '../src/ui/dom.js';

export * from '../src/ui/deliver-file.js';

export async function deliverFile(file, options) {
  if (navigator.canShare || !/iP(ad|hone|od)/.test(navigator.userAgent)) {
    await deliverFile0(file, options);
    return;
  }
  const url = URL.createObjectURL(file);
  const s = sheet(h('div', { class: 'stack' },
    h('p', null, `✅ ${file.name}`),
    h('p', { class: 'small muted' }, 'Il s’ouvre dans un nouvel onglet. Touche ensuite le bouton Partager de Safari pour l’enregistrer ou l’imprimer.'),
    h('a', { class: 'btn primary big', href: url, target: '_blank', rel: 'noopener', onclick: () => setTimeout(() => s.close(), 300) }, 'Ouvrir le fichier')),
  { title: 'Fichier prêt', onClose: () => setTimeout(() => URL.revokeObjectURL(url), 120000) });
}

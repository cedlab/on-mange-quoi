# Version pour un vieil iPad (iOS 12, Safari 12.1)

Deuxième compilation de la même application, publiée dans `/on-mange-quoi/ipad/`.
Elle utilise le code de `src/` **sans le modifier** : tout ce qui est propre à l'iPad
est dans ce dossier et dans `vite.ipad.config.js`.

    npm run build:ipad      # compile dans dist-ipad/, puis contrôle les fichiers
    npx vite preview -c vite.ipad.config.js
    # essai sans connexion Google : …/on-mange-quoi/ipad/#/?demo=1

| Fichier | Rôle |
| --- | --- |
| `polyfills.js` | Fonctions absentes de Safari 12, événements « pointer », erreurs affichées à l'écran. Inséré en tête de page. |
| `main.js`, `ipad.css` | Entrée, et retouches d'affichage (planning sur deux colonnes en paysage). |
| `firebase.js` | Domaine de connexion : reste `cedlab.github.io/on-mange-quoi`. |
| `firebase-auth.js`, `firestore.js` | Firebase 10.14.1 (paquet `firebase-ipad`), sans BigInt. Données en mémoire, pas d'IndexedDB. |
| `pwa.js` | Pas de service worker. |
| `dom.js`, `deliver-file.js` | Texte des boutons mis dans une balise (espacements) ; fichiers ouverts dans un onglet. |
| `build/plugins.js` | Branche ces fichiers à la place des originaux. |
| `build/css.js` | Convertit `src/styles.css` (`gap` dans flex, `color-mix`, `inset`, `dvh`…). |
| `build/check.js` | Contrôle les fichiers produits. Échoue si Safari 12 ne peut pas les exécuter. |
| `build/safari12-absent.js` | Liste de ce qui manque à Safari 12, tirée des données de MDN. |

## Si l'étape iPad échoue au déploiement

L'application normale est publiée quand même, mais `/ipad/` est absent jusqu'à la
correction. Le journal dit quoi faire : compléter `polyfills.js` (et la liste
`COMPLETED`), ou ajouter une exception justifiée dans `build/check.js`.

## Service worker de l'application normale

Il couvre tout `/on-mange-quoi/`, donc aussi `/ipad/`. Sur un appareil où l'application
normale est déjà installée, ouvrir `/ipad/` affiche l'application normale. Cela ne
concerne pas l'iPad : Safari 12 ne peut pas l'installer. Pour essayer la version iPad
sur un ordinateur ou un téléphone, utiliser une fenêtre de navigation privée.

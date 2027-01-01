// Version iPad de src/firebase.js (branchée par ipad/build/plugins.js).
// Seul le domaine de connexion change : BASE_URL vaut /on-mange-quoi/ipad/ ici,
// mais les pages de connexion publiées, et l'adresse de retour autorisée chez
// Google, sont celles de l'appli normale (/on-mange-quoi/__/auth/).
import { FIREBASE_CONFIG } from '../src/firebase.js';

export * from '../src/firebase.js';

export function authDomain() {
  if (typeof location !== 'undefined' && location.hostname === 'cedlab.github.io') {
    return 'cedlab.github.io/on-mange-quoi';
  }
  return FIREBASE_CONFIG.authDomain;
}

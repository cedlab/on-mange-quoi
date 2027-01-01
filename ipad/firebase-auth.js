// firebase/auth pour l'iPad : Firebase 10.14.1, avec les erreurs de connexion
// affichées en clair (message + code) dans un bandeau qui reste à l'écran.
import {
  getRedirectResult as getRedirectResult10,
  signInWithPopup as signInWithPopup10,
  signInWithRedirect as signInWithRedirect10,
} from 'firebase-ipad/auth';

export * from 'firebase-ipad/auth';

function report(e) {
  const code = (e && e.code) || 'inconnu';
  const message = (e && e.message) || String(e);
  const show = window.__omqShowError || ((t) => console.error(t));
  show(`Connexion Google impossible. Code : ${code}. ${message}`);
  throw e;
}

export const getRedirectResult = (...args) => getRedirectResult10(...args).catch(report);
export const signInWithRedirect = (...args) => signInWithRedirect10(...args).catch(report);
export const signInWithPopup = (...args) => signInWithPopup10(...args).catch(report);

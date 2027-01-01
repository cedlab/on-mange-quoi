// Version iPad de src/pwa.js : pas de service worker (le mode hors connexion
// n'est pas nécessaire), donc aucun risque de conflit avec celui de l'appli
// normale. « Rechercher une mise à jour » recharge simplement la page.
export * from '../src/pwa.js';

export function registerServiceWorker() {}

export async function checkForUpdate() {
  location.reload();
  return true;
}

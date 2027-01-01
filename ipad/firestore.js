// firebase/firestore pour l'iPad : Firebase 10.14.1 (sans BigInt, absent de
// Safari 12), et données gardées en mémoire au lieu d'IndexedDB : le mode hors
// connexion n'est pas nécessaire ici, et IndexedDB est peu fiable sur iOS 12.
import { memoryLocalCache } from 'firebase-ipad/firestore';

export * from 'firebase-ipad/firestore';

export const persistentLocalCache = () => memoryLocalCache();
export const persistentMultipleTabManager = () => undefined;

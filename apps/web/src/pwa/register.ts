/**
 * Registers the offline cache (`sw.js`, written at build) on the published site. Not in development, not inside
 * the native app shell (Capacitor serves the files itself), and quietly not where service workers are blocked
 * (e.g. a Claude artifact's sandbox).
 */
export function registerOffline(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  if ((window as { Capacitor?: unknown }).Capacitor) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      /* not allowed here: the app still works online */
    });
  });
}

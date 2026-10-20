/**
 * Registers the service worker of the production build (offline use, installable app) and calls
 * `onUpdate` when a newer version has been downloaded; the callback receives a function that
 * switches to it and reloads the page.
 */
export const registerServiceWorker = (onUpdate: (applyUpdate: () => void) => void) => {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  let updating = false;
  // Fires when the new version takes over; only reload when the user asked for it (the very
  // first install also takes control of the page, which needs no reload).
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updating) window.location.reload();
  });
  const offer = (worker: ServiceWorker) => onUpdate(() => {
    updating = true;
    worker.postMessage('skipWaiting');
  });

  navigator.serviceWorker.register('./sw.js').then((registration) => {
    if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offer(worker);
      });
    });
  }).catch((error) => console.warn('Service worker registration failed', error));
};

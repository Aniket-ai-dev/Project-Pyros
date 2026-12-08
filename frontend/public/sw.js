/**
 * Self-unregistering kill-switch Service Worker.
 *
 * Clears any stale Service Worker registration and CacheStorage entries left
 * on this origin (such as localhost:3000 from prior apps/builds) so Next.js
 * dev HMR manifests and static chunks are never served from an old cache and
 * browsers stop polling /sw.js with 404s.
 */

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      if (typeof caches !== 'undefined') {
        const cacheKeys = await caches.keys();
        await Promise.all(cacheKeys.map((key) => caches.delete(key)));
      }
      await self.registration.unregister();
    })()
  );
});

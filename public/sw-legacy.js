// FORGE v2-v4 cached their whole app shell under these names. Clear them so old installs move to v5.
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => /^forge-(ios-)?shell-/.test(k)).map((k) => caches.delete(k)))));
});

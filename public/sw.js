self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Network-first pass-through so dynamic auth/API/billing data is never stale
self.addEventListener("fetch", () => {});

const CACHE = "paisa-expense-tracker-v15";
const ASSETS = [
  "./", "./index.html", "./style.css", "./script.js",
  "./manifest.json", "./js/app.js", "./js/database.js", "./js/utils.js",
  "./js/transactions.js", "./js/categories.js", "./js/accounts.js",
  "./js/budgets.js", "./js/reports.js", "./js/recurring.js",
  "./js/backup.js", "./assets/icons/pie-chart.svg",
  "./assets/icons/pie-chart-192.png", "./assets/icons/pie-chart-512.png"
];
self.addEventListener("install", event => event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener("activate", event => event.waitUntil((async () => {
  const keys = await caches.keys();
  await Promise.all(keys.filter(key => key.startsWith("paisa-expense-tracker-") && key !== CACHE).map(key => caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(event.request);
    if (cached) return cached;

    try {
      const response = await fetch(event.request);
      if (response.ok || event.request.mode !== "navigate") return response;
    } catch (error) {
      if (event.request.mode !== "navigate") throw error;
    }

    return Response.redirect(self.registration.scope, 302);
  })());
});

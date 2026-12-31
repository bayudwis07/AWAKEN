/**
 * AWAKEN — service-worker.js
 * Caches the static app shell only. API traffic (Apps Script) is never intercepted or cached, so tokens,
 * OTPs, passwords and personal data never enter Cache Storage.
 * Bump VERSION on every deploy: the page then shows "A new version is available".
 */
const VERSION = 'awaken-v1.0.0';
const SHELL = [
  './', './index.html', './login.html', './register.html', './verify-otp.html', './forgot-password.html', './reset-password.html', './offline.html',
  './manifest.json',
  './assets/css/themes.css', './assets/css/style.css', './assets/css/dashboard.css', './assets/css/responsive.css',
  './assets/js/config.js', './assets/js/translations.js', './assets/js/api.js', './assets/js/app.js', './assets/js/auth.js', './assets/js/leveling.js',
  './assets/js/dashboard.js', './assets/js/quest.js', './assets/js/achievements.js', './assets/js/settings.js', './assets/js/admin.js',
  './assets/icons/icon.svg', './assets/icons/icon-192.png', './assets/icons/icon-512.png', './assets/icons/maskable-512.png',
  './admin/index.html', './admin/users.html', './admin/quests.html', './admin/achievements.html', './admin/settings.html'
];
// Public libraries and fonts: cached after first use (stale-while-revalidate).
const CDN_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];
const NEVER = ['script.google.com', 'script.googleusercontent.com'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (NEVER.includes(url.hostname)) return; // API: straight to the network, never cached

  if (url.origin === self.location.origin) {
    if (req.mode === 'navigate') {
      // Pages: network first so deploys show up, cached copy or offline page when there is no connection.
      event.respondWith(
        fetch(req).then((res) => { const copy = res.clone(); if (res.ok) caches.open(VERSION).then((c) => c.put(req, copy)); return res; })
          .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./offline.html')))
      );
      return;
    }
    // Static files: cache first, fall back to network.
    event.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  if (CDN_HOSTS.includes(url.hostname)) {
    event.respondWith(caches.open(VERSION).then((cache) => cache.match(req).then((hit) => {
      const net = fetch(req).then((res) => { if (res.ok || res.type === 'opaque') cache.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || net;
    })));
  }
});

// Offline support: every app file is cached on install and served cache-first.
// Bump VERSION whenever a file changes so clients pick up the new set.
const VERSION = 'momentum-v10';

const FILES = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/tokens.css',
  'css/base.css',
  'css/components.css',
  'css/views.css',
  'js/app.js',
  'js/store.js',
  'js/stats.js',
  'js/schedule.js',
  'js/i18n.js',
  'js/amounts.js',
  'js/migrate.js',
  'js/format.js',
  'js/undo.js',
  'js/timer.js',
  'js/deadlines.js',
  'js/backup.js',
  'js/ui/parts.js',
  'js/ui/dashboard.js',
  'js/ui/task.js',
  'js/ui/planfields.js',
  'js/ui/tasks.js',
  'js/ui/calendar.js',
  'js/ui/deadlines.js',
  'js/ui/settings.js',
  'js/ui/select.js',
  'js/ui/sheet.js',
  'lang/en.json',
  'lang/fr.json',
  'icons/icon.svg',
  'icons/infinity.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
];

// cache: 'reload' skips the browser's HTTP cache, so a new version never stores stale copies of the files.
self.addEventListener('install', (event) => {
  const fresh = FILES.map((file) => new Request(file, { cache: 'reload' }));
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(fresh)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      if (request.mode === 'navigate') return caches.match('index.html');
      // Anything not precached (e.g. a newly added language file) is cached after its first load.
      return fetch(request).then((response) => {
        if (response.ok) caches.open(VERSION).then((cache) => cache.put(request, response.clone()));
        return response;
      });
    }),
  );
});

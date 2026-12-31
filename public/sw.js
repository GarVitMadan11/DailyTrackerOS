// pyTron / DailyTrackerOS Service Worker
const CACHE_NAME = 'pytron-v38';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/css/style.css',
  '/css/achievements.css',
  '/css/badge-modal-fixes.css',
  '/css/premium-badges.css',
  '/css/transitions.css',
  '/css/os-features.css',
  '/css/voice-ui.css',
  '/css/theme-polish.css',
  '/js/db.js',
  '/js/app.js',
  '/js/pomodoro.js',
  '/js/notifications.js',
  '/js/goals.js',
  '/js/goals-ui.js',
  '/js/planner.js',
  '/js/assistant.js',
  '/js/voice.js',
  '/js/badges.js',
  '/js/badge-modal.js',
  '/js/badge-viewer.js',
  '/js/analytics.js',
  '/js/celebrations.js',
  '/manifest.json'
];

// Install event - cache static assets (ignore individual failures so SW always installs)
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(STATIC_ASSETS.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) =>
        Promise.all(cacheNames.filter((name) => name !== CACHE_NAME).map((name) => caches.delete(name)))
      )
      .then(() => self.clients.claim())
  );
});

// Fetch event - Network first for app files, cache-first for static CDN libs
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (!event.request.url.startsWith('http')) return;

  const url = event.request.url;
  const isApiCall =
    url.includes('googleapis.com') ||
    url.includes('generativelanguage.googleapis.com') ||
    url.includes('api.openai.com');
  if (isApiCall) return; // Always hit network for live API calls

  const isExternalLib =
    url.includes('unpkg.com') ||
    url.includes('cdn.jsdelivr.net') ||
    url.includes('cdnjs.cloudflare.com');

  if (isExternalLib) {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        if (cached) return cached;
        return fetch(event.request).then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(event.request).then((cached) => {
          if (cached) return cached;
          const accept = event.request.headers.get('accept') || '';
          if (accept.includes('text/html')) {
            return caches.match('/index.html');
          }
        })
      )
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'open' || !event.action) {
    event.waitUntil(clients.openWindow('/'));
  }
});

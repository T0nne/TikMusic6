// TikMusic — service worker v2
// Estratégias:
//  - shell (index.html, app.js, manifest, icon): cache-first
//  - /api/extract: cache-first com fallback de rede (offline retorna o último JSON conhecido)
//  - MP4 / áudio (tikwm, tiktok, .mp4/.webm/.m4a): cache-first, cache persistente
//  - resto: rede

const CACHE_SHELL = 'tikmusic-shell-v3';
const CACHE_API   = 'tikmusic-api-v1';
const CACHE_AUDIO = 'tikmusic-audio-v1';

const SHELL = [
  './',
  './index.html',
  './app.js',
  './manifest.json',
  './icon.svg',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_SHELL)
      .then((c) => c.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => ![CACHE_SHELL, CACHE_API, CACHE_AUDIO].includes(k))
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);

  // 1) API: /api/extract
  if (url.pathname.startsWith('/api/extract')) {
    e.respondWith(
      caches.open(CACHE_API).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const res = await fetch(req);
          if (res && res.ok) cache.put(req, res.clone());
          return res;
        } catch {
          return new Response(JSON.stringify({ error: 'offline' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      })
    );
    return;
  }

  // 2) MP4 / áudio: cache-first
  const isAudio =
    /\.(mp4|webm|m4a|mp3|ogg)(\?|$)/i.test(url.pathname) ||
    url.hostname.includes('tikwm') ||
    url.hostname.includes('tiktok') ||
    url.hostname.includes('tiktokcdn') ||
    url.hostname.includes('ttwstatic');

  if (isAudio) {
    e.respondWith(
      caches.open(CACHE_AUDIO).then(async (cache) => {
        const cached = await cache.match(req, { ignoreSearch: true });
        if (cached) return cached;
        const res = await fetch(req);
        if (res && res.ok && res.status === 200) {
          try { cache.put(req, res.clone()); } catch { /* limite de cota, ignora */ }
        }
        return res;
      })
    );
    return;
  }

  // 3) Shell: network-first (pega deploy novo); cai no cache só se offline
  if (req.method === 'GET' && url.origin === location.origin) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) caches.open(CACHE_SHELL).then((c) => c.put(req, res.clone()));
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }
});

// Permite ao app limpar cache de áudio (opcional, chamado por mensagem)
self.addEventListener('message', (e) => {
  if (e.data === 'tikmusic:clear-audio-cache') {
    e.waitUntil(caches.delete(CACHE_AUDIO).then(() => caches.open(CACHE_AUDIO)));
  }
});

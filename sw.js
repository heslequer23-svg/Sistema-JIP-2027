/**
 * JIP 2027 — Service Worker Offline-First
 * Estratégia: Precache de todos os módulos estáticos + Cache-First com revalidação em background.
 */
<<<<<<< HEAD
const CACHE_NAME = 'jip-2027-v2.11.3';
=======
const CACHE_NAME = 'jip-2027-v2.11.0';
>>>>>>> d8f48fc (feat: abre seletor rapido Touch-First de atleta automaticamente ao marcar gol/ponto ou aplicar cartao no Painel do Arbitro)
const STATIC_ASSETS = [
  './',
  './login.html',
  './index.html',
  './times.html',
  './calendario.html',
  './chaveamento.html',
  './classificacao.html',
  './score.html',
  './sumulas.html',
  './painel.html',
  './regulamento.html',
  './inscricoes.html',
  './sala-de-vidro.html',
  './admin.html',
  './telao.html',
  './manifest.json',
  './assets/icon.svg',
  './assets/styles.css',
  './js/db.js',
  './js/auth.js',
  './js/seed.js',
  './js/rules.js',
  './js/audio.js',
  './js/assistant.js',
  './js/regulamento-data.js',
  './js/pages/login.js',
  './js/pages/index.js',
  './js/pages/times.js',
  './js/pages/calendario.js',
  './js/pages/chaveamento.js',
  './js/pages/classificacao.js',
  './js/pages/score.js',
  './js/pages/sumulas.js',
  './js/pages/painel.js',
  './js/pages/regulamento.js',
  './js/pages/inscricoes.js',
  './js/pages/sala-de-vidro.js',
  './js/pages/admin.js',
  './js/pages/telao.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // API requests go network-first with graceful offline fallback
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(() =>
        new Response(JSON.stringify({ offline: true, error: 'Sem conexão com o servidor local' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' }
        })
      )
    );
    return;
  }

  // Static app shell: Network-First (sempre traz a versão mais nova quando online) com fallback instantâneo para cache offline
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});

/*
 * Service worker Warkas POS.
 *
 * Yang disimpan di cache hanya file statis yang sama untuk semua orang
 * (aset /build/ ber-hash, ikon, halaman offline). Halaman aplikasi dan API
 * TIDAK pernah di-cache: isinya data toko milik user yang sedang login, dan
 * di HP yang dipakai bergantian data satu toko tidak boleh muncul ke yang lain.
 */
const VERSION = 'warkas-v2';
const STATIC_CACHE = `${VERSION}-static`;
const OFFLINE_URL = '/offline.html';
const PRECACHE = [
    OFFLINE_URL,
    '/icons/icon-192.png',
    '/icons/icon-512.png',
    '/icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(STATIC_CACHE)
            .then((cache) => cache.addAll(PRECACHE))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(
                keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

const isStaticAsset = (url) =>
    url.pathname.startsWith('/build/') || url.pathname.startsWith('/icons/');

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Aset ber-hash tidak pernah berubah isinya: ambil dari cache dulu.
    if (isStaticAsset(url)) {
        event.respondWith(
            caches.open(STATIC_CACHE).then(async (cache) => {
                const cached = await cache.match(request);
                if (cached) return cached;
                const response = await fetch(request);
                if (response.ok) cache.put(request, response.clone());
                return response;
            })
        );
        return;
    }

    // Halaman: selalu dari jaringan; kalau offline tampilkan halaman offline.
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request).catch(() => caches.match(OFFLINE_URL))
        );
    }
    // Selain itu (API, struk, dll.) dibiarkan langsung ke jaringan tanpa cache.
});

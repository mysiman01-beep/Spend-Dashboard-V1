/**
 * ⚡ sw.js — 知止記帳離線 PWA Service Worker
 * - HTML / JS 採用 Network-First（有網必攞 GitHub Pages 最新版，斷網即刻讀快取秒開）
 * - 靜態圖示採用 Cache-First
 * - 絕不攔截 GAS API / 匯率 API 的 POST 請求
 */
const CACHE_NAME = 'zhizhi-pwa-v1.13.0';
const APP_SHELL = [
  './',
  './index.html',
  './quick.html',
  './css/app.css',
  './js/core.js',
  './js/transactions.js',
  './js/charts.js',
  './js/export.js',
  './assets/pending-mascot.png',
  './vendor/chart.umd.min.js',
  './api-client.js',
  './shared/storage.js',
  './shared/sync-engine.js',
  './manifest.json',
  './icon.png'
];

self.addEventListener('install', function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(APP_SHELL).catch(function() {});
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== CACHE_NAME; }).map(function(k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', function(event) {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 外部 API（GAS / 匯率 / Google Drive 圖片）直接走網路，不經 SW 靜態快取
  if (url.origin !== self.location.origin) {
    return;
  }

  const isStaticAsset = /\.(png|jpg|jpeg|webp|svg|ico)$/i.test(url.pathname);
  if (isStaticAsset) {
    event.respondWith(
      caches.match(req).then(function(cached) {
        return cached || fetch(req).then(function(resp) {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then(function(c) { c.put(req, copy); });
          }
          return resp;
        });
      })
    );
    return;
  }

  // HTML / JS / JSON：Network-First（確保 GitHub Pages 更新即時生效，斷網秒開離線版）
  event.respondWith(
    fetch(req)
      .then(function(resp) {
        if (resp && resp.ok) {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then(function(c) { c.put(req, copy); });
        }
        return resp;
      })
      .catch(function() {
        return caches.match(req, { ignoreSearch: true }).then(function(cached) {
          if (cached) return cached;
          return req.mode === 'navigate' ? caches.match('./index.html') : Response.error();
        });
      })
  );
});

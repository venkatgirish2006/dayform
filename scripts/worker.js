// This worker is built by offline.mjs and only handles known files under its own scope.
const prefix = 'dayform-shell-' + self.registration.scope + '-'
const cacheKey = prefix + '__VERSION__'
const assets = new Set([/*__FILES__*/].flat().map(path => new URL(path, self.registration.scope).href))
const home = new URL('index.html', self.registration.scope).href

self.addEventListener('install', event => {
  event.waitUntil(
    caches
      .open(cacheKey)
      .then(cache => cache.addAll(Array.from(assets, url => new Request(url, { cache: 'reload' })))),
  )
})
self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith(prefix) && name !== cacheKey) await caches.delete(name)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  url.search = ''
  const key = url.href === self.registration.scope ? home : url.href
  if (!assets.has(key)) return
  event.respondWith(
    caches.open(cacheKey).then(async cache => (await cache.match(key)) || fetch(event.request)),
  )
})

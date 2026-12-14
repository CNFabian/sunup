const V = "sunup-v6";
const SHELL = ["./", "index.html", "style.css", "app.js", "ratings.js", "lessons.json", "manifest.webmanifest", "icon.svg", "icon-180.png", "icon-192.png", "icon-512.png", "audio/music.m4a", "audio/welcome.m4a", "audio/morning.m4a", "audio/afternoon.m4a", "audio/evening.m4a"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(V).then(async (c) => { await c.addAll(SHELL); const ls = await (await c.match("lessons.json")).json(); await Promise.allSettled(ls.filter((l) => l.image).map((l) => c.add(l.image.file))); }).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => {
    const net = fetch(e.request).then((r) => { if (r.ok && new URL(e.request.url).origin === location.origin) { const copy = r.clone(); caches.open(V).then((c) => c.put(e.request, copy)); } return r; }).catch(() => hit);
    return hit || net;
  }));
});

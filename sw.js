/* Oche Caller offline support.
   The page itself: network first (so updates arrive), the saved copy when there's no signal.
   Fonts, icons and the listener script: saved copy first.
   The speech model (.tar.gz) is left alone: the app keeps it in its own cache. */
const V = "oche-app-v26";
const CORE = ["voice.html", "manifest.json", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "vendor/vosk.js"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(V).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("oche-app-") && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
function timeout(ms) { return new Promise((_, no) => setTimeout(() => no(new Error("slow")), ms)); }
self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.pathname.endsWith(".tar.gz") || url.hostname === "oche.local") return;
  const isPage = req.mode === "navigate" || url.pathname.endsWith("/voice.html");
  if (isPage) {
    e.respondWith((async () => {
      const c = await caches.open(V);
      try {
        const r = await Promise.race([fetch(req.url, { cache: "no-store" }), timeout(6000)]);
        if (r && r.ok) c.put("voice.html", r.clone());
        return r;
      } catch (err) {
        return (await c.match("voice.html")) || (await c.match(req)) || Response.error();
      }
    })());
    return;
  }
  const cacheable = url.origin === self.location.origin || /fonts\.(googleapis|gstatic)\.com$|cdn\.jsdelivr\.net$/.test(url.hostname);
  if (!cacheable) return;
  e.respondWith((async () => {
    const c = await caches.open(V), hit = await c.match(req);
    const net = fetch(req).then(r => { if (r && (r.ok || r.type === "opaque")) c.put(req, r.clone()); return r; }).catch(() => null);
    return hit || (await net) || Response.error();
  })());
});

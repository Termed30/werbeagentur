/* Termed Transfer als App: Seite startet auch bei schlechtem Netz, und
   Dateien, die über „Teilen → Transfer“ (Android/Chrome) kommen, werden hier abgelegt. */
const SHELL = "tt-shell-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method === "POST" && u.origin === location.origin && u.searchParams.has("share-target")) {
    e.respondWith((async () => {
      const fd = await e.request.formData(), c = await caches.open("tt-shared");
      let n = 0;
      for (const f of fd.getAll("files")) {
        if (f && typeof f === "object" && f.size) await c.put(new Request(`./__shared/${Date.now()}-${n++}`), new Response(f, {headers: {"x-name": encodeURIComponent(f.name || "Datei"), "content-type": f.type || "application/octet-stream"}}));
      }
      const txt = [fd.get("title"), fd.get("text"), fd.get("url")].filter(Boolean).join("\n").trim();
      if (txt) await c.put(new Request(`./__shared/${Date.now()}-t`), new Response(txt, {headers: {"x-text": "1"}}));
      return Response.redirect("./?shared=1", 303);
    })());
    return;
  }
  // Nur die eigene Seite (HTML, JS, CSS) zwischenspeichern, immer zuerst aus dem Netz
  if (e.request.method !== "GET" || u.origin !== location.origin || !/\/transfer\/([\w.-]*\.(js|css|html|webmanifest|png))?$/.test(u.pathname)) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok) { const cp = r.clone(); caches.open(SHELL).then((c) => c.put(e.request, cp)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true})));
});

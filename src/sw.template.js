/*
 * Service worker. The build turns this template into dist/sw.js, filling in
 * the file list and a version made from the files' contents.
 *
 * On the first visit it saves every file the site needs, both recorded
 * voices included, so the site works with no connection afterwards.
 * Everything is served from that saved copy first. A new build has a new
 * version, so its files are saved fresh and the old copy is deleted.
 *
 * No analytics, no runtime network calls of its own beyond fetching the
 * site's own files.
 */
const VERSION = "__VERSION__";
const FILES = __FILES__;
const CACHE = `sound-garden-${VERSION}`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("sound-garden-") && k !== CACHE)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

/** Answer a Range request (Safari asks for audio this way) from a saved file. */
async function partial(request, response) {
  const range = /bytes=(\d*)-(\d*)/.exec(request.headers.get("range") || "");
  const body = await response.arrayBuffer();
  const size = body.byteLength;
  let start = range && range[1] ? Number(range[1]) : 0;
  let end = range && range[2] ? Number(range[2]) : size - 1;
  if (range && !range[1] && range[2]) {
    start = Math.max(0, size - Number(range[2]));
    end = size - 1;
  }
  end = Math.min(end, size - 1);
  if (start > end || start >= size) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${size}` },
    });
  }
  const headers = new Headers(response.headers);
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Length", String(end - start + 1));
  return new Response(body.slice(start, end + 1), { status: 206, headers });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.method !== "GET" && request.method !== "HEAD") return;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Page loads: the site is one page, whatever the address says after it.
      const key =
        request.mode === "navigate"
          ? new URL("./", self.registration.scope).href
          : url.href.split("#")[0];
      const saved = await cache.match(key, { ignoreSearch: true });

      if (saved) {
        // The app checks for a recorded clip with a HEAD request.
        if (request.method === "HEAD")
          return new Response(null, {
            status: saved.status,
            headers: saved.headers,
          });
        if (request.headers.has("range")) return partial(request, saved);
        return saved;
      }
      // Not part of the site's saved files (e.g. a word with no clip): try the network.
      return fetch(request);
    })(),
  );
});

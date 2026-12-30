// Lets a reel start before all of it has arrived. The page asks for reel/<id>.mp4; this answers with
// just the stretch the player wants, unlocking the encrypted pieces in data/ as they come in.
// Nothing else on the site goes through here.
const PART = 5e6, KEEP = 3, AT = new URL('reel/', self.registration.scope).pathname;
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(clients.claim()));

const meta = id => new Promise((ok, no) => {
  const q = indexedDB.open('travel-tree', 1);
  q.onupgradeneeded = () => q.result.createObjectStore('reels'); q.onerror = () => no(q.error);
  q.onsuccess = () => { const db = q.result, g = db.transaction('reels').objectStore('reels').get(id); g.onsuccess = () => { db.close(); ok(g.result); }; g.onerror = () => { db.close(); no(g.error); }; };
});
const going = new Map(), open = new Map(); // downloads under way, and the last few unlocked pieces
const fetched = url => { // one encrypted piece, kept on the phone still encrypted
  if (!going.has(url)) going.set(url, (async () => {
    const box = await caches.open('reels').catch(() => null), hit = box && await box.match(url); if (hit) return hit.arrayBuffer();
    const r = await fetch(url); if (!r.ok) throw new Error('piece ' + r.status);
    const buf = await r.arrayBuffer(); if (box) await box.put(url, new Response(buf.slice(0))).catch(() => {}); return buf;
  })().finally(() => going.delete(url)));
  return going.get(url);
};
const urlOf = (id, i) => new URL('data/' + id + '-' + i + '.bin', self.registration.scope).href;
function piece(id, m, i) {
  const k = id + i; let p = open.get(k); open.delete(k);
  p ||= fetched(urlOf(id, i)).then(b => crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, m.key, b.slice(12))).then(b => new Uint8Array(b));
  p.catch(() => open.delete(k)); open.set(k, p); while (open.size > KEEP) open.delete(open.keys().next().value); return p;
}
let filling = null;
async function fill(id, m, from) { // while it plays, bring in the rest in order
  if (filling === id) return; filling = id;
  try { for (let i = from; i < m.parts && filling === id; i++) await fetched(urlOf(id, i)); } catch {} finally { if (filling === id) filling = null; }
}
async function answer(e, id) {
  const m = await meta(id); if (!m) return new Response(null, { status: 404 });
  const ask = /^bytes=(\d*)-(\d*)$/.exec(e.request.headers.get('range') || ''); let a = 0, z = m.size - 1;
  if (ask && ask[1]) { a = +ask[1]; if (ask[2]) z = Math.min(z, +ask[2]); } else if (ask && ask[2]) a = Math.max(0, m.size - ask[2]);
  if (a > z) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + m.size } });
  const first = await piece(id, m, Math.floor(a / PART)); let at = a; // fail before answering, so the page can fall back
  if (z - a > PART) e.waitUntil(fill(id, m, Math.floor(a / PART) + 1));
  const body = new ReadableStream({
    async pull(c) {
      try {
        const i = Math.floor(at / PART), b = at === a ? first : await piece(id, m, i), s = at - i * PART, n = Math.min(b.length, s + 262144, z + 1 - i * PART);
        if (n <= s) throw new Error('short'); c.enqueue(b.slice(s, n)); at += n - s; if (at > z) c.close();
      } catch (x) { c.error(x); }
    }
  }, { highWaterMark: 2 });
  return new Response(body, { status: ask ? 206 : 200, headers: { 'Content-Type': m.type, 'Content-Length': z - a + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store', ...(ask && { 'Content-Range': `bytes ${a}-${z}/${m.size}` }) } });
}
addEventListener('fetch', e => {
  const u = new URL(e.request.url), id = u.origin === location.origin && u.pathname.startsWith(AT) && u.pathname.slice(AT.length).match(/^(r-[\w-]{8,60})\.mp4$/);
  if (id) e.respondWith(answer(e, id[1]).catch(() => new Response(null, { status: 503 })));
});

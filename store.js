// Where ornaments are kept. The file in the repo is encrypted; the key lives only
// in the guest link (after the #), which browsers never send to any server.
const Store = (() => {
  const FILE = 'data/ornaments.json';
  const host = location.hostname;
  const onGitHub = host.endsWith('.github.io');
  const repo = onGitHub ? host.split('.')[0] + '/' + location.pathname.split('/')[1] : null;
  const ns = 'travel-tree:' + (repo || 'local') + ':';
  const ls = {
    get(k) { try { return localStorage.getItem(ns + k); } catch { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(ns + k) : localStorage.setItem(ns + k, v); } catch {} }
  };
  const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const toUrl = s => s.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const fromUrl = s => s.replace(/-/g, '+').replace(/_/g, '/');

  let key = (location.hash.match(/k=([\w-]{22})/) || [])[1] || ls.get('key') || null;
  // Keep the key in the address too, so "Add to Home Screen" carries it along.
  const pin = () => { try { if (!location.hash.includes(key)) history.replaceState(history.state, '', location.pathname + location.search + '#k=' + key); } catch {} };
  if (key) { ls.set('key', key); pin(); }

  const aes = async () => crypto.subtle.importKey('raw', unb64(fromUrl(key)), 'AES-GCM', false, ['encrypt', 'decrypt']);
  async function seal(obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aes(), new TextEncoder().encode(JSON.stringify(obj)));
    return JSON.stringify({ v: 1, iv: b64(iv), ct: b64(new Uint8Array(ct)) });
  }
  async function open(text) {
    const o = JSON.parse(text);
    if (!o.ct) return null;
    try {
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, await aes(), unb64(o.ct));
      return JSON.parse(new TextDecoder().decode(pt));
    } catch { throw Object.assign(new Error('That link does not open this tree. Scan the sign again.'), { code: 'badkey' }); }
  }

  async function gh(path, opt = {}, accept = 'application/vnd.github+json') {
    const r = await fetch('https://api.github.com/repos/' + repo + path, {
      cache: 'no-store', ...opt,
      headers: { Accept: accept, Authorization: 'Bearer ' + ls.get('token') }
    });
    if (!r.ok) {
      const msg = r.status === 401 ? 'GitHub did not accept the save key. It may have expired.'
        : r.status === 403 || r.status === 404 ? 'The save key cannot write to this repository. Check it has Contents: Read and write.'
        : 'GitHub had a problem (' + r.status + '). Try again.';
      throw Object.assign(new Error(msg), { status: r.status });
    }
    return r;
  }
  // Latest copy straight from the repo, with its sha, so two phones never overwrite each other.
  async function latest() {
    const list = await (await gh('/contents/data')).json();
    const f = list.find(x => x.path === FILE);
    if (!f) return { sha: null, text: '{}' };
    return { sha: f.sha, text: await (await gh('/git/blobs/' + f.sha, {}, 'application/vnd.github.raw+json')).text() };
  }

  async function load() {
    let text;
    if (!onGitHub) text = ls.get('data') || '{}';
    else if (ls.get('token')) { try { text = (await latest()).text; } catch { /* fall back to the public copy */ } }
    if (text == null) {
      const r = await fetch(FILE + '?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('The ornament list could not be loaded. Check your connection.');
      text = await r.text();
    }
    if (!JSON.parse(text).ct) return { state: 'new', items: [] };
    if (!key) return { state: 'locked', items: [] };
    return { state: 'ready', items: (await open(text)).items };
  }

  // change(items) edits a fresh copy; retried if the other phone saved first.
  async function update(change) {
    for (let n = 0; ; n++) {
      const cur = onGitHub ? await latest() : { sha: null, text: ls.get('data') || '{}' };
      const has = !!JSON.parse(cur.text).ct;
      if (has && !key) throw new Error('Open the guest link on this phone first.');
      if (!has && !key) { key = toUrl(b64(crypto.getRandomValues(new Uint8Array(16)))); ls.set('key', key); pin(); }
      const items = has ? (await open(cur.text)).items : [];
      change(items);
      const text = await seal({ items });
      if (!onGitHub) { try { localStorage.setItem(ns + 'data', text); } catch { throw new Error('This browser is out of space.'); } return items; }
      try {
        await gh('/contents/' + FILE, { method: 'PUT', body: JSON.stringify({ message: 'Update ornaments', content: btoa(text), ...(cur.sha && { sha: cur.sha }) }) });
        return items;
      } catch (e) { if ((e.status === 409 || e.status === 422) && n < 3) continue; throw e; }
    }
  }
  const okName = n => /^p-[\w-]{8,60}$/.test(n || '');
  async function savePics(pics) {
    const name = 'p-' + crypto.randomUUID(), text = await seal({ pics });
    if (!onGitHub) ls.set(name, text);
    else for (let n = 0; ; n++) {
      try { await gh('/contents/data/' + name + '.json', { method: 'PUT', body: JSON.stringify({ message: 'Add favorites', content: btoa(text) }) }); break; }
      catch (e) { if (e.status !== 409 || n > 3) throw e; await new Promise(r => setTimeout(r, 400 * (n + 1))); } // the other phone was saving
    }
    return name;
  }
  async function loadPics(name) {
    if (!okName(name)) return [];
    if (!onGitHub) { const t = ls.get(name); return t ? (await open(t)).pics : []; }
    const r = await fetch('data/' + name + '.json'); // new files take a minute to reach the public page
    const text = r.ok ? await r.text() : ls.get('token') ? await (await gh('/contents/data/' + name + '.json', {}, 'application/vnd.github.raw+json')).text() : null;
    return text ? (await open(text)).pics : [];
  }
  async function dropPics(name) {
    if (!okName(name)) return;
    if (!onGitHub) return ls.set(name, null);
    try { const f = (await (await gh('/contents/data')).json()).find(x => x.name === name + '.json'); if (f) await gh('/contents/data/' + f.name, { method: 'DELETE', body: JSON.stringify({ message: 'Remove favorites', sha: f.sha }) }); } catch {}
  }
  /* Highlight reels: encrypted in pieces, so they upload and download with real progress */
  const okReel = r => r && /^r-[\w-]{8,60}$/.test(r.id) && r.parts > 0 && r.parts < 40, PART = 5e6;
  const partName = (r, i) => 'data/' + r.id + '-' + i + '.bin';
  const toB64 = blob => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result.slice(f.result.indexOf(',') + 1)); f.onerror = no; f.readAsDataURL(blob); });
  async function saveReel(file, secs, tell) {
    const r = { id: 'r-' + crypto.randomUUID(), parts: Math.ceil(file.size / PART), type: file.type === 'video/quicktime' ? 'video/mp4' : file.type || 'video/mp4', secs: Math.round(secs || 0) }, k = await aes();
    for (let i = 0; i < r.parts; i++) {
      tell(i / r.parts);
      const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, await file.slice(i * PART, (i + 1) * PART).arrayBuffer());
      const body = JSON.stringify({ message: 'Add reel ' + (i + 1) + '/' + r.parts, content: await toB64(new Blob([iv, ct])) });
      for (let n = 0; ; n++) { try { await gh('/contents/' + partName(r, i), { method: 'PUT', body }); break; } catch (e) { if (n > 3 || (e.status && e.status !== 409 && e.status < 500)) throw e; await new Promise(f => setTimeout(f, 600 * (n + 1))); } }
    }
    tell(1); return r;
  }
  async function loadReel(r, tell) {
    if (!okReel(r)) throw new Error('No reel');
    const k = await aes(); let done = 0; const box = self.caches ? await caches.open('reels').catch(() => null) : null; // kept on the phone still encrypted
    const parts = await Promise.all(Array.from({ length: r.parts }, async (_, i) => {
      const url = partName(r, i); let res = box && await box.match(url), buf;
      if (res) buf = await res.arrayBuffer();
      else {
        res = await fetch(url); if (!res.ok && ls.get('token')) res = await gh('/contents/' + url, {}, 'application/vnd.github.raw+json');
        if (!res.ok) throw new Error('The reel isn’t ready yet. New ones take a few minutes to go live.');
        buf = await res.arrayBuffer(); if (box) box.put(url, new Response(buf.slice(0))).catch(() => {});
      }
      const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buf.slice(0, 12) }, k, buf.slice(12)); tell && tell(++done / r.parts); return pt;
    }));
    return URL.createObjectURL(new Blob(parts, { type: r.type === 'video/webm' ? r.type : 'video/mp4' }));
  }
  /* Starting a reel early: sw.js hands the player one stretch at a time. It needs the first piece, plus the last one
     for the exact length (and because phones often keep a video's index at the end). Null means use loadReel. */
  const worker = !navigator.serviceWorker ? Promise.resolve(false) : navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.controller || new Promise(ok => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true }))).then(() => true, () => false);
  const note = (id, m) => new Promise((ok, no) => {
    const q = indexedDB.open('travel-tree', 1); q.onupgradeneeded = () => q.result.createObjectStore('reels'); q.onerror = () => no(q.error);
    q.onsuccess = () => { const db = q.result, t = db.transaction('reels', 'readwrite'); t.objectStore('reels').put(m, id); t.oncomplete = () => { db.close(); ok(); }; t.onerror = t.onabort = () => { db.close(); no(t.error); }; };
  });
  const starts = {};
  function startReel(r, tell) {
    if (!okReel(r) || !self.caches || !self.indexedDB) return Promise.resolve(null);
    return starts[r.id] ||= (async () => {
      if (!await Promise.race([worker, new Promise(f => setTimeout(f, 4000, false))])) return null;
      const end = partName(r, r.parts - 1), box = await caches.open('reels'); let res = await box.match(end);
      if (!res) { res = await fetch(end); if (!res.ok) return null; await box.put(end, res.clone()); }
      const size = (r.parts - 1) * PART + (await res.arrayBuffer()).byteLength - 28; tell && tell(.4);
      const k = await crypto.subtle.importKey('raw', unb64(fromUrl(key)), 'AES-GCM', false, ['decrypt']);
      await note(r.id, { key: k, parts: r.parts, size, type: r.type === 'video/webm' ? r.type : 'video/mp4' });
      const url = new URL('reel/' + r.id + '.mp4', location.origin + location.pathname).href, hi = await fetch(url, { headers: { Range: 'bytes=0-1' } });
      if (hi.status !== 206 || (await hi.arrayBuffer()).byteLength !== 2) return null; tell && tell(1); return url;
    })().catch(() => null).then(u => { if (!u) delete starts[r.id]; return u; });
  }
  async function tidyReels(list) { // reels that were replaced or removed should not keep taking up space
    try { const box = await caches.open('reels'); for (const q of await box.keys()) if (!list.some(r => r && q.url.includes('/' + r.id + '-'))) await box.delete(q); } catch {}
  }
  async function dropReel(r) {
    if (!okReel(r) || !onGitHub) return;
    try { const l = await (await gh('/contents/data')).json(); for (let i = 0; i < r.parts; i++) { const f = l.find(x => x.path === partName(r, i)); if (f) await gh('/contents/' + f.path, { method: 'DELETE', body: JSON.stringify({ message: 'Remove reel', sha: f.sha }) }); } } catch {}
  }
  function makeKey() { if (!key) { key = toUrl(b64(crypto.getRandomValues(new Uint8Array(16)))); ls.set('key', key); pin(); } }
  return {
    onGitHub, repo, load, update, loadPics, dropPics, loadReel, startReel, tidyReels, dropReel,
    async saveReel(f, s, tell) { makeKey(); return saveReel(f, s, tell); },
    async savePics(p) { makeKey(); return savePics(p); },
    get linkSeen() { return !!ls.get('linkSeen'); }, set linkSeen(v) { ls.set('linkSeen', v ? '1' : null); },
    get canSave() { return !onGitHub || !!ls.get('token'); },
    async connect(token) {
      const old = ls.get('token'); ls.set('token', token);
      try {
        const r = await (await gh('')).json();
        if (!r.permissions || !r.permissions.push) throw new Error('That key can read but not save. Set Contents to Read and write.');
      } catch (e) { ls.set('token', old); throw e; }
    },
    disconnect() { ls.set('token', null); },
    get guestLink() { return key ? location.origin + location.pathname + '#k=' + key : null; }
  };
})();

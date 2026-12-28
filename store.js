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
  function makeKey() { if (!key) { key = toUrl(b64(crypto.getRandomValues(new Uint8Array(16)))); ls.set('key', key); pin(); } }
  return {
    onGitHub, repo, load, update, loadPics, dropPics,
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

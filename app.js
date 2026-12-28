{
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const SHOTS = 8;
let items = [], state = 'loading', ready = false, stream = null, run = 0, editing = null, shots = [];

const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
const safeImg = s => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s || '') ? s : 'icon.svg';
const thumb = it => el('img', { src: safeImg(it.thumb), alt: '', draggable: false });
const use = list => { items = list.map(i => { const vec = i.vecs.map(Vision.unpack); return { ...i, vec, sure: Vision.cutoff(vec) }; }); };

function show(id) {
  document.querySelectorAll('.view').forEach(v => v.hidden = v.id !== id);
  Lights.play(id !== 'scan'); // the camera gets the phone's full attention
  if (id !== 'scan') stopCamera();
  if (id === 'home') drawHome();
  if (id === 'owner') drawOwner();
  scrollTo(0, 0);
}
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));

/* Home */
function drawHome() {
  const b = $('scanBtn'), n = $('notice'), t = $('tree');
  b.disabled = !(ready && items.length);
  b.textContent = !ready && state !== 'error' ? 'Getting the camera ready…' : 'Scan an ornament';
  n.hidden = true;
  if (state === 'locked') { n.textContent = 'Scan the sign next to the tree to unlock it on this phone.'; n.hidden = false; }
  if (state === 'new' || (state === 'ready' && !items.length)) { n.textContent = 'Open Owner settings to add it.'; n.hidden = false; }
  if (state === 'error') { n.textContent = window.loadError; n.hidden = false; }
  t.replaceChildren(...(items.length ? items.map((it, i) => {
    const a = el('a', { href: safeUrl(it.url) || '#', rel: 'noreferrer' }, el('span', { className: 'string' }), glassBall(it));
    a.setAttribute('aria-label', 'Open photos from ' + it.name + (it.when ? ', ' + it.when : ''));
    const li = el('li', {}, a);
    li.style.setProperty('--drop', [34, 6, 58, 20][i % 4] + 'px'); li.style.setProperty('--beat', 5 + i % 3 + 's');
    // A blurred ornament comes into focus first; the one in focus opens.
    a.onclick = e => { if (li !== inFocus) { e.preventDefault(); center(li); } };
    a.onfocus = () => { if (li !== inFocus) center(li); };
    return li;
  }) : [el('li', { className: 'only' }, el('span', { className: 'string' }), el('span', { className: 'ball empty' }))]));
  if (state !== 'loading' && !items.length) { $('trip').textContent = state === 'locked' ? 'Locked' : 'The first trip goes here'; $('when').textContent = ''; Lights.tint(null); }
  inFocus = null; focusNow();
}
const glassBall = it => { const b = el('span', { className: 'ball' }, thumb(it)); return b; };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const center = li => { const t = $('tree'); t.scrollTo({ left: li.offsetLeft - (t.clientWidth - li.offsetWidth) / 2, behavior: calm.matches ? 'auto' : 'smooth' }); };
let inFocus = null, waiting = 0;
function focusNow() {
  waiting = 0;
  const t = $('tree'), mid = t.scrollLeft + t.clientWidth / 2;
  if (!items.length || !t.clientWidth) return;
  let best = 0, near = 1e9;
  [...t.children].forEach((li, i) => {
    const d = Math.abs(li.offsetLeft + li.offsetWidth / 2 - mid) / li.offsetWidth;
    li.style.setProperty('--d', Math.min(1, d).toFixed(2));
    if (d < near) { near = d; best = i; }
  });
  const li = t.children[best];
  if (li === inFocus) return;
  inFocus = li;
  $('trip').textContent = items[best].name; $('when').textContent = items[best].when || '';
  Lights.tint(safeImg(items[best].thumb));
}
$('tree').addEventListener('scroll', () => { waiting ||= requestAnimationFrame(focusNow); }, { passive: true });
addEventListener('resize', () => { if (!$('home').hidden) focusNow(); });

/* Camera */
async function startCamera() {
  show('scan');
  $('sheet').hidden = true; $('hint').textContent = 'Starting the camera…';
  try {
    if (!navigator.mediaDevices) throw 0;
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
    $('video').srcObject = stream; await $('video').play();
    const tr = stream.getVideoTracks()[0], can = tr.getCapabilities ? tr.getCapabilities() : {};
    $('torch').hidden = !can.torch; let lit = false;
    $('torch').onclick = () => tr.applyConstraints({ advanced: [{ torch: lit = !lit }] }).catch(() => {});
    return true;
  } catch {
    stopCamera();
    sheet(el('h2', { textContent: 'The camera is off' }),
      el('p', { textContent: 'Allow camera access for this page in your browser settings, then try again. You can also tap an ornament on the home page.' }),
      el('button', { className: 'glass main', textContent: 'Back to the tree', onclick: () => show('home') }));
    return false;
  }
}
function stopCamera() { run++; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; $('video').srcObject = null; }
// The ring is a string of bulbs. They light as the match firms up, or as photos are taken.
function bulbs(total, lit) {
  const b = $('bulbs');
  if (b.children.length !== total) b.replaceChildren(...Array.from({ length: total }, (_, i) => { const e = el('i'); e.style.setProperty('--a', i / total * 360 + 'deg'); return e; }));
  [...b.children].forEach((e, i) => e.className = i < lit ? 'on' : '');
}
function sheet(...kids) { $('sheet').replaceChildren(...kids); $('sheet').hidden = false; }

// The part of the video that is under the ring, in video pixels.
function ringSquare(scale = 1) {
  const v = $('video'), V = v.getBoundingClientRect(), R = $('ring').getBoundingClientRect();
  const k = Math.max(V.width / v.videoWidth, V.height / v.videoHeight), size = R.width / k * scale;
  const cx = v.videoWidth / 2 + (R.left + R.width / 2 - V.left - V.width / 2) / k;
  const cy = v.videoHeight / 2 + (R.top + R.height / 2 - V.top - V.height / 2) / k;
  return [cx - size / 2, cy - size / 2, size];
}

/* Scanning */
async function scan() {
  $('capture').hidden = true;
  if (!await startCamera()) return;
  look();
}
async function look() {
  const me = ++run, view = $('scan');
  let hits = 0, last = null, since = performance.now(), sums = new Map(), frames = 0;
  $('sheet').hidden = true; view.className = 'view'; bulbs(16, 0); $('hint').textContent = 'Look at one ornament';
  while (me === run) {
    await new Promise(r => setTimeout(r, 150));
    if (me !== run || document.hidden || !$('video').videoWidth) continue;
    let r; try { r = Vision.rank(await Vision.embed($('video'), ...ringSquare()), items); } catch { continue; }
    if (me !== run) return;
    const [a, b] = r, gap = a.score - (b ? b.score : 0), maybe = a.it.sure - .14;
    if (a.score > maybe) { frames++; r.forEach(x => sums.set(x.it, (sums.get(x.it) || 0) + x.score)); } else { frames = 0; sums.clear(); since = performance.now(); }
    // Strong match counts double; a slightly weak match still counts if nothing else is close.
    const step = a.score > a.it.sure && gap > Vision.GAP ? 2 : b && a.score > a.it.sure - .03 && gap > .25 ? 1 : 0;
    if (step) { hits = last === a.it ? hits + step : step; last = a.it; } else hits = 0;
    const warm = Math.max(0, Math.min(1, (a.score - maybe) / .14));
    bulbs(16, hits ? 8 + hits : Math.round(warm * 8));
    $('hint').textContent = hits || a.score > maybe ? 'Hold still…' : 'Look at one ornament';
    if (hits >= 6) return found(a.it);
    if (frames >= 6 && performance.now() - since > 5000) return unsure([...sums].sort((x, y) => y[1] - x[1]).slice(0, 3).map(x => x[0]));
  }
}
function found(it) {
  const me = ++run, url = safeUrl(it.url);
  $('hint').textContent = ''; bulbs(16, 16); $('scan').className = 'view melted';
  if (navigator.vibrate) navigator.vibrate(40);
  const go = el('a', { className: 'glass main', href: url || '#', textContent: 'Opening photos…' });
  sheet(el('h2', { textContent: it.name }), el('p', { textContent: it.when || '' }), go,
    el('button', { className: 'quiet', textContent: 'Not this one, scan again', onclick: look }));
  setTimeout(() => { if (me === run && url) { go.textContent = 'Open the photos'; location.assign(url); } }, 1900);
}
function unsure(list) {
  run++; $('hint').textContent = '';
  sheet(el('h2', { textContent: 'Is it one of these?' }),
    ...list.map(it => el('a', { className: 'guess', href: safeUrl(it.url) || '#' }, thumb(it), el('span', { textContent: it.name }))),
    el('button', { className: 'quiet', textContent: 'None of these, scan again', onclick: look }));
}
$('scanBtn').onclick = scan;
$('scanClose').onclick = () => { if ($('capture').hidden) return show('home'); const d = draft.load(); d ? openEdit(items.find(i => i.id === d.id) || editing, d) : editing ? openEdit(editing) : show('owner'); };
// Coming back from an album: iPhones often freeze the camera, so go home cleanly.
addEventListener('pageshow', e => { if (e.persisted) show('home'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && stream && $('capture').hidden) show('home'); });

/* Owner */
function drawOwner() {
  const box = $('ownerBody');
  if (state === 'locked') return box.replaceChildren(el('p', { textContent: 'This tree already has ornaments. Open the guest link or scan the sign on this phone first, then come back here.' }));
  if (!Store.canSave) {
    const inp = el('input', { id: 'tok', type: 'password', autocomplete: 'off', placeholder: 'github_pat_…' }), err = el('p', { className: 'err' });
    inp.setAttribute('aria-label', 'Save key');
    return box.replaceChildren(
      el('p', { textContent: 'To add ornaments from this phone, paste the save key once. Guests never need it.' }), inp, err,
      el('button', { className: 'glass main', textContent: 'Connect this phone', onclick: async e => {
        e.target.disabled = true; err.textContent = '';
        try { await Store.connect(inp.value.trim()); await refresh(); drawOwner(); } catch (x) { err.textContent = x.message; e.target.disabled = false; }
      } }),
      el('h2', { textContent: 'Where to get the key' }),
      el('ol', {}, ...['On GitHub, open Settings, Developer settings, Personal access tokens, Fine-grained tokens.', 'Generate a new token. Under repository access choose “Only select repositories” and pick ' + Store.repo + '.', 'Under permissions, set Contents to “Read and write”. Leave the rest alone.', 'Copy the token and paste it above.'].map(t => el('li', { textContent: t }))));
  }
  box.replaceChildren(
    el('button', { className: 'glass main', textContent: 'Add an ornament', disabled: !ready, onclick: newOrnament }),
    ...(draft.load() && ready ? [el('button', { className: 'second', textContent: 'Finish the one you started', onclick: () => { const d = draft.load(); openEdit(items.find(i => i.id === d.id) || null, d); } })] : []),
    ...(Store.guestLink && items.length ? [el('button', { className: 'second', textContent: 'Guest sign and link', onclick: openSign })] : []),
    el('h2', { textContent: 'On the tree' }),
    ...(items.length ? items.map(it => el('button', { className: 'row', onclick: () => openEdit(it) }, thumb(it), el('span', {}, it.name, el('small', { textContent: it.when || 'Tap to edit' }))))
      : [el('p', { className: 'help', textContent: 'Nothing yet.' })]),
    ...(Store.onGitHub ? [el('button', { className: 'quiet', textContent: 'Disconnect this phone', onclick: () => { Store.disconnect(); drawOwner(); } })] : []));
}
$('ownerBtn').onclick = () => show('owner');

/* Add or edit: photos take themselves, then paste the album link */
const DRAFT = 'travel-tree:draft';
const draft = {
  save() { try { sessionStorage.setItem(DRAFT, JSON.stringify({ id: editing ? editing.id : null, name: $('fName').value, when: $('fWhen').value, url: $('fUrl').value, shots })); } catch {} },
  load() { try { return JSON.parse(sessionStorage.getItem(DRAFT)); } catch { return null; } },
  clear() { try { sessionStorage.removeItem(DRAFT); } catch {} }
};
function openEdit(it, d) {
  editing = it; shots = d ? d.shots : [];
  const from = d || it || {};
  $('editTitle').textContent = it ? it.name : 'Now the album';
  $('fName').value = from.name || ''; $('fWhen').value = from.when || ''; $('fUrl').value = from.url || '';
  $('deleteBtn').hidden = !it; $('deleteBtn').textContent = 'Remove this ornament'; delete $('deleteBtn').dataset.sure; $('editErr').textContent = '';
  drawShots(); checkLink(); show('edit');
}
function newOrnament() { editing = null; shots = []; draft.clear(); ['fName', 'fWhen', 'fUrl'].forEach(i => $(i).value = ''); capture(); }
function drawShots() {
  $('shots').replaceChildren(...(shots.length ? shots.map(s => el('img', { src: safeImg(s.thumb), alt: '' })) : editing ? [thumb(editing)] : []));
  $('verdict').textContent = '';
  if (!shots.length) return;
  const v = Vision.review(shots.flatMap(s => s.vecs.map(Vision.unpack)), items.filter(i => i !== editing));
  $('verdict').textContent = v.rival ? 'These are clear, but it looks a lot like ' + v.rival.name + '. When the app can’t tell them apart it will ask which one.'
    : v.fit > .72 ? 'Good photos. This ornament should be easy to recognize.'
    : 'These will work, but it may be slow to recognize. Retaking them in brighter light would help.';
}

/* Hands-free photos */
const MOVES = ['Hold it in the circle', 'Good. Lean a little left', 'Now a little right', 'From slightly above', 'From slightly below', 'A step closer', 'A small step back', 'One last angle'];
async function capture() {
  if (!await startCamera()) return;
  shots = []; $('capture').hidden = false; $('anyway').hidden = $('shutter').hidden = true; $('scan').className = 'view';
  bulbs(SHOTS, 0);
  const me = ++run; let prev = null, best = 0, lastShot = performance.now(), redo = 0, said = '', saidAt = 0, still = 0;
  const say = t => { const now = performance.now(); if (t !== said && now - saidAt > 700) { said = t; saidAt = now; $('hint').textContent = t; } };
  say(MOVES[0]);
  while (me === run) {
    await new Promise(r => setTimeout(r, 120));
    if (me !== run || document.hidden || !$('video').videoWidth) continue;
    const box = ringSquare(), q = Vision.inspect($('video'), ...box, prev), wait = performance.now() - lastShot;
    prev = q.gray; best = Math.max(best * .985, q.sharp);
    still = q.move < 9 ? still + 1 : 0;
    $('anyway').hidden = $('shutter').hidden = wait < 6000; // stuck? let the person decide
    const forced = force; force = false;
    if (!forced) {
      if (q.light < 38) { say($('torch').hidden ? 'Too dark. Turn on a lamp' : 'Too dark. Tap Light'); continue; }
      if (q.glare > .22) { say('Too much glare. Shift to one side'); continue; }
      if (q.stands < .28) { say('Center it and fill the circle'); continue; }
      if (still < 2) { say(wait > 2500 ? 'Hold still for a second' : MOVES[shots.length]); continue; }
      if (q.sharp < 12 || q.sharp < best * .35) { say('A bit blurry. Hold still'); continue; }
    }
    // Freeze this frame, then make sure it shows something the others don't.
    const c = el('canvas', { width: 640, height: 640 }), [x, y, size] = box;
    c.getContext('2d').drawImage($('video'), x, y, size, size, 0, 0, 640, 640);
    const full = await Vision.embed(c, 0, 0, 640);
    if (me !== run) return;
    const same = Math.max(0, ...shots.map(s => Vision.dot(full, s.full)));
    if (!forced && same > (wait > 4500 ? .995 : .975)) { say(MOVES[shots.length]); continue; }
    const t = el('canvas', { width: 180, height: 180 }); t.getContext('2d').drawImage(c, 0, 0, 180, 180);
    shots.push({ full, thumb: t.toDataURL('image/jpeg', .72), vecs: [full, await Vision.embed(c, 80, 80, 480)].map(Vision.pack) });
    if (me !== run) return;
    lastShot = performance.now(); still = 0; bulbs(SHOTS, shots.length);
    if (navigator.vibrate) navigator.vibrate(20);
    $('ring').classList.remove('flash'); void $('ring').offsetWidth; $('ring').classList.add('flash');
    if (shots.length < SHOTS) { saidAt = 0; say(MOVES[shots.length]); continue; }
    // All eight in: throw out one that doesn't belong with the rest, at most twice.
    const v = Vision.review(shots.flatMap(s => s.vecs.map(Vision.unpack)), []);
    if (v.odd >= 0 && redo++ < 2) { shots.splice(v.odd, 1); bulbs(SHOTS, shots.length); saidAt = 0; say('One didn’t match. Taking it again'); lastShot = performance.now(); continue; }
    break;
  }
  if (me !== run) return;
  run++; shots = shots.map(({ thumb, vecs }) => ({ thumb, vecs }));
  $('anyway').hidden = $('shutter').hidden = true; $('hint').textContent = 'Got it'; $('scan').className = 'view melted';
  setTimeout(() => { if ($('scan').hidden) return; const d = { shots, name: $('fName').value, when: $('fWhen').value, url: $('fUrl').value }; openEdit(editing, d); draft.save(); }, 1000);
}
let force = false;
$('shutter').onclick = () => { force = true; };
$('takeShots').onclick = capture;

/* Album link */
function albumLink(text) { // people often paste a whole message; find the link in it
  const m = String(text || '').match(/https:\/\/[^\s<>"]+/); return m ? safeUrl(m[0]) : null;
}
function checkLink() {
  const raw = $('fUrl').value.trim(), url = albumLink(raw), box = $('linkSays'), open = $('tryLink');
  open.hidden = !url; if (url) open.href = url;
  if (!raw) box.textContent = 'In Photos, open the shared album, tap Share, then Copy Link. Come back and tap Paste.';
  else if (!url) box.textContent = 'That isn’t a web link. Copy the link from the shared album and try again.';
  else {
    const h = new URL(url).hostname, twin = items.find(i => i !== editing && i.url === url);
    box.textContent = twin ? 'This album is already on the ' + twin.name + ' ornament.'
      : /(^|\.)(icloud|apple)\.com$/.test(h) ? 'Looks like an Apple album. Open it once to be sure guests can see it.'
      : 'This isn’t an iCloud link. Open it to check it’s the right album.';
  }
  return url;
}
$('fUrl').oninput = () => { checkLink(); draft.save(); };
$('fName').oninput = $('fWhen').oninput = () => draft.save();
$('pasteBtn').onclick = async () => {
  try { const t = await navigator.clipboard.readText(); $('fUrl').value = albumLink(t) || t.trim().slice(0, 300); }
  catch { $('fUrl').focus(); $('linkSays').textContent = 'Press and hold in the box, then tap Paste.'; return; }
  checkLink(); draft.save(); if (!$('fName').value) $('fName').focus();
};
$('editForm').onsubmit = async e => {
  e.preventDefault();
  const err = $('editErr'), url = checkLink(), name = $('fName').value.trim();
  err.textContent = !editing && !shots.length ? 'Take the ornament photos first.' : !url ? 'Paste the album link first.' : !name ? 'Give the trip a name.' : '';
  if (err.textContent) return;
  const b = $('saveBtn'); b.disabled = true; b.textContent = 'Hanging it on the tree…';
  const id = editing ? editing.id : crypto.randomUUID();
  const patch = { id, name, when: $('fWhen').value.trim(), url, ...(shots.length && { thumb: shots[0].thumb, vecs: shots.flatMap(s => s.vecs) }) };
  try {
    use(await Store.update(list => { const i = list.findIndex(x => x.id === id); i < 0 ? list.push(patch) : list[i] = { ...list[i], ...patch }; }));
    state = 'ready'; draft.clear(); show('home');
    const n = items.findIndex(i => i.id === id); if (n >= 0) center($('tree').children[n]);
  } catch (x) { err.textContent = x.message; }
  b.disabled = false; b.textContent = 'Hang it on the tree';
};
$('deleteBtn').onclick = async e => {
  if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to remove it. The album itself stays.'; return; }
  delete e.target.dataset.sure;
  const id = editing.id;
  try { use(await Store.update(l => { const i = l.findIndex(x => x.id === id); if (i >= 0) l.splice(i, 1); })); show('owner'); } catch (x) { $('editErr').textContent = x.message; }
};

/* Guest sign */
function openSign() {
  const q = qrcode(0, 'M'); q.addData(Store.guestLink); q.make();
  $('qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 12, scalable: true });
  $('copyLink').textContent = 'Copy the guest link'; show('sign');
}
$('printBtn').onclick = () => print();
$('copyLink').onclick = async () => { try { await navigator.clipboard.writeText(Store.guestLink); $('copyLink').textContent = 'Copied'; } catch { $('copyLink').textContent = 'Could not copy'; } };

/* Start */
async function refresh() {
  try { const r = await Store.load(); state = r.state; use(r.items); }
  catch (e) { state = 'error'; window.loadError = e.message; items = []; }
}
(async () => {
  Lights.start();
  await refresh(); drawHome(); document.body.classList.add('clear'); // the fog on the glass lifts
  try { await Vision.init(); ready = true; }
  catch { state = items.length ? state : 'error'; window.loadError = 'The scanner could not load. You can still tap an ornament.'; }
  drawHome(); if (!$('owner').hidden) drawOwner();
  // Copying a link means leaving Safari, which may reload this page: pick up where they left off.
  const d = draft.load(); if (d && d.shots.length && ready && Store.canSave && state !== 'locked') openEdit(items.find(i => i.id === d.id) || null, d);
  if (!ready) { $('scanBtn').textContent = 'Scanner unavailable'; $('notice').textContent = 'The scanner could not load. You can still tap an ornament.'; $('notice').hidden = false; }
})();
}

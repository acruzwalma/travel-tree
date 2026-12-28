{
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const SHOTS = 8;
let items = [], state = 'loading', ready = false, stream = null, run = 0, editing = null, shots = [];

const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
const safeImg = s => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s || '') ? s : 'icon.svg';
const thumb = it => el('img', { src: safeImg(it.thumb), alt: '', draggable: false });
const picsOf = it => it.album ||= Store.loadPics(it.pics).then(l => Promise.all(l.slice(0, 5).map(p => Outline.image(safeImg(p))))).catch(() => []);
const use = list => { items = list.map(i => { const vec = i.vecs.map(Vision.unpack); return { ...i, vec, sure: Vision.cutoff(vec) }; });
  items.forEach(it => { it.art = it.mask ? Outline.fromSaved(safeImg(it.thumb), safeImg(it.mask)).catch(() => null) : Promise.resolve(null); }); };

function show(id) {
  document.querySelectorAll('.view').forEach(v => v.hidden = v.id !== id);
  Lights.play(id !== 'scan'); // the camera gets the phone's full attention
  if (id === 'scan') $('scan').className = 'view';
  if (id !== 'scan') { stopCamera(); Show.end(); $('home').classList.remove('dive'); }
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
    it.art.then(c => { if (c && it.loop) hangShape(a, it, c); });
    a.setAttribute('aria-label', 'Open photos from ' + it.name + (it.when ? ', ' + it.when : ''));
    const li = el('li', {}, a);
    li.style.setProperty('--drop', [34, 6, 58, 20][i % 4] + 'px'); li.style.setProperty('--beat', 5 + i % 3 + 's');
    // A blurred ornament comes into focus first; the one in focus opens.
    // Judge by what was in focus when the press began, since it can slide into focus mid-press.
    let sharp = null;
    a.onpointerdown = () => { sharp = li === inFocus; };
    a.onclick = e => { const open = sharp ?? li === inFocus; sharp = null; if (!open) { e.preventDefault(); center(li); } };
    a.onfocus = () => { if (li !== inFocus && a.matches(':focus-visible')) center(li); };
    return li;
  }) : [el('li', { className: 'only' }, el('span', { className: 'string' }), el('span', { className: 'ball empty' }))]));
  if (state !== 'loading' && !items.length) { $('trip').textContent = state === 'locked' ? 'Locked' : 'The first trip goes here'; $('when').textContent = ''; Lights.tint(null); }
  inFocus = null; focusNow();
}
const glassBall = it => { const b = el('span', { className: 'ball' }, thumb(it)); return b; };
// Swap the glass ball for the ornament's own outline, hung from its highest point.
function hangShape(a, it, canvas) {
  const img = el('img', { className: 'shape', src: canvas.toDataURL(), alt: '', draggable: false }), k = Math.min(1.9, .98 / it.size);
  a.querySelector('.ball').replaceWith(img); a.classList.add('real');
  a.style.setProperty('--k', k.toFixed(3)); a.style.setProperty('--ty', it.top[1].toFixed(3)); a.style.setProperty('--tx', (it.top[0] - .5).toFixed(3)); a.style.setProperty('--by', (1 - it.cy - it.size / 2).toFixed(3)); a.style.setProperty('--cx', (.5 - it.cx).toFixed(3));
  if (inFocus && inFocus.contains(a)) Lights.tint(canvas);
}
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
  const it = items[best]; it.art.then(c => { if (inFocus === li) Lights.tint(c || safeImg(it.thumb)); });
}
$('tree').addEventListener('scroll', () => { waiting ||= requestAnimationFrame(focusNow); }, { passive: true });
addEventListener('resize', () => { if (!$('home').hidden) focusNow(); });

/* Camera */
async function startCamera(fly) {
  if (fly && !calm.matches) {
    $('home').classList.add('dive'); Lights.dive();
    const ask = openCamera().then(() => true, () => false);
    await new Promise(r => setTimeout(r, 850));
    show('scan'); $('scan').classList.add('arrive'); Show.begin(); $('sheet').hidden = $('found').hidden = true; $('hint').textContent = '';
    return await ask ? showVideo() : noCamera();
  }
  show('scan'); Show.begin(); $('found').hidden = true;
  $('sheet').hidden = true; $('hint').textContent = 'Starting the camera…';
  try { await openCamera(); } catch { return noCamera(); }
  return showVideo();
}
async function openCamera() {
  stopTracks();
  if (!navigator.mediaDevices) throw 0;
  const got = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
  stream = got;
}
async function showVideo() {
  if ($('scan').hidden || !stream) { stopCamera(); return false; } // they left while the camera was starting
  try { $('video').srcObject = stream; await $('video').play(); } catch { return noCamera(); }
  const tr = stream.getVideoTracks()[0], can = tr.getCapabilities ? tr.getCapabilities() : {};
  $('torch').hidden = !can.torch; let lit = false;
  $('torch').onclick = () => tr.applyConstraints({ advanced: [{ torch: lit = !lit }] }).catch(() => {});
  return true;
}
function noCamera() {
  stopCamera(); Show.end();
  sheet(el('h2', { textContent: 'The camera is off' }),
    el('p', { textContent: 'Allow camera access for this page in your browser settings, then try again. You can also tap an ornament on the home page.' }),
    el('button', { className: 'glass main', textContent: 'Back to the tree', onclick: () => show('home') }));
  return false;
}
function stopCamera() { run++; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; $('video').srcObject = null; }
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
  if (!await startCamera(true)) return;
  look();
}
async function look() {
  const me = ++run;
  let hits = 0, last = null, since = performance.now(), sums = new Map(), frames = 0, tries = 0, off = 0, traced = 0;
  $('sheet').hidden = $('found').hidden = true; $('scan').className = 'view'; $('hint').textContent = 'Center one ornament';
  Show.begin(); if (!stream && !await openCamera().then(showVideo, noCamera)) return;
  while (me === run) {
    await new Promise(r => setTimeout(r, 150));
    if (me !== run || document.hidden || !$('video').videoWidth) continue;
    let r; const sq = ringSquare(); try { r = Vision.rank(await Vision.embed($('video'), ...sq), items); } catch { continue; }
    if (me !== run) return;
    const [a, b] = r, gap = a.score - (b ? b.score : 0), maybe = a.it.sure - .14, close = a.score > maybe;
    if (close) { frames++; r.forEach(x => sums.set(x.it, (sums.get(x.it) || 0) + x.score)); picsOf(a.it); }
    else { frames = 0; sums.clear(); since = performance.now(); Show.hug(null); }
    // Strong match counts double; a slightly weak match still counts if nothing else is close.
    const step = a.score > a.it.sure && gap > Vision.GAP ? 2 : b && a.score > a.it.sure - .03 && gap > .25 ? 1 : 0;
    if (step) { hits = last === a.it ? hits + step : step; last = a.it; } else hits = 0;
    Show.light(hits ? Math.min(1, .5 + hits / 12) : Math.max(0, Math.min(1, (a.score - maybe) / .14)) * .5);
    // While it's promising, trace the edge now and then so the string can close in on it.
    if (close && !Outline.busy && performance.now() - traced > 350) {
      Outline.trace($('video'), ...sq).then(o => { traced = performance.now(); if (me !== run) return; off = o.ok ? Math.hypot(o.cx - .5, o.cy - .5) : 0; Show.hug(o.ok ? o.loop : null); });
    }
    $('hint').textContent = !close ? 'Center one ornament' : off > .19 ? 'A little more to the middle' : 'Hold still';
    if (hits >= 6) {
      // Freeze this frame and lift the ornament out of it.
      const c = el('canvas', { width: 640, height: 640 }), [x, y, size] = ringSquare(); c.getContext('2d').drawImage($('video'), x, y, size, size, 0, 0, 640, 640);
      const o = await Outline.trace(c, 0, 0, 640, 2600);
      if (me !== run) return;
      if (o.ok && Math.hypot(o.cx - .5, o.cy - .5) > .19 && tries++ < 4) { hits = 2; Show.hug(o.loop); $('hint').textContent = 'A little more to the middle'; continue; }
      if (o.ok && !Show.calm) { Show.hug(o.loop); Show.light(1); await Show.snug(); if (me !== run) return; }
      return found(a.it, c, o);
    }
    if (frames >= 6 && performance.now() - since > 6500) return unsure([...sums].sort((x, y) => y[1] - x[1]).slice(0, 3).map(x => x[0]));
  }
}
async function found(it, frame, o) {
  const me = ++run, url = safeUrl(it.url);
  // Best: the ornament as it looks right now. Next best: its saved cutout. Last: a round glass view.
  let art, shape = o;
  if (o.ok) art = Outline.cut(frame, o.mask);
  else if (it.loop && (art = await it.art)) shape = it;
  else {
    art = el('canvas', { width: 640, height: 640 }); const g = art.getContext('2d'); g.beginPath(); g.arc(320, 320, 300, 0, 7); g.clip(); g.drawImage(frame, 0, 0);
    shape = { cx: .5, cy: .5, size: .94, top: [.5, .03], loop: Array.from({ length: 34 }, (_, i) => { const t = i / 34 * Math.PI * 2 - Math.PI / 2; return [.5 + Math.cos(t) * .5, .5 + Math.sin(t) * .5]; }) };
  }
  const pics = await Promise.race([picsOf(it), new Promise(r => setTimeout(r, 700, []))]);
  if (me !== run) return;
  if (navigator.vibrate) navigator.vibrate(40);
  $('hint').textContent = ''; $('scan').className = 'view melted';
  Lights.play(true); Show.colors((Lights.tint(it.art ? await it.art || art : art) || []).slice(0, 3)); 
  const name = $('foundName'), box = $('found');
  name.replaceChildren(...[...it.name].map(ch => el('span', { textContent: ch }))); name.setAttribute('aria-label', it.name); $('foundWhen').textContent = it.when || '';
  box.hidden = false; box.className = ''; box.style.top = '36%'; box.style.transform = '';
  let gone = false; const go = () => { if (gone || me !== run) return; gone = true; stopTracks(); if (url) location.assign(url); };
  $('notThis').hidden = false; $('notThis').onclick = e => { e.stopPropagation(); look(); };
  $('scan').onclick = e => { if (!box.hidden && !e.target.closest('button')) go(); };
  if (Show.calm) { box.className = 'on'; Show.end(); setTimeout(go, 1500); return; }
  requestAnimationFrame(() => { box.className = 'on'; });
  setTimeout(() => { if (me === run) stopTracks(); }, 1300);
  Show.open({ art, loop: shape.loop, cx: shape.cx, cy: shape.cy, size: shape.size, top: shape.top, box: Show.ring, pics, go,
    words: w => { box.style.top = w.y + 'px'; box.style.transform = 'scale(' + w.scale + ')'; if (w.dark) { box.classList.add('dark'); $('notThis').hidden = true; } } });
}
// The camera can rest once the picture has faded. A fresh scan starts it again.
function stopTracks() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
function unsure(list) {
  run++; $('hint').textContent = ''; Show.hug(null); Show.light(0);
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
  save() { try { sessionStorage.setItem(DRAFT, JSON.stringify({ id: editing ? editing.id : null, name: $('fName').value, when: $('fWhen').value, url: $('fUrl').value, shots, shape, pics: picks })); } catch {} },
  load() { try { return JSON.parse(sessionStorage.getItem(DRAFT)); } catch { return null; } },
  clear() { try { sessionStorage.removeItem(DRAFT); } catch {} }
};
function openEdit(it, d) {
  editing = it; shots = d ? d.shots : []; shape = d ? d.shape || null : null; picks = d ? d.pics || null : null;
  const from = d || it || {};
  $('editTitle').textContent = it ? it.name : 'Now the album';
  $('fName').value = from.name || ''; $('fWhen').value = from.when || ''; $('fUrl').value = from.url || '';
  $('deleteBtn').hidden = !it; $('deleteBtn').textContent = 'Remove this ornament'; delete $('deleteBtn').dataset.sure; $('editErr').textContent = '';
  drawShots(); drawPicks(); checkLink(); show('edit');
}
function newOrnament() { editing = null; shots = []; shape = picks = null; draft.clear(); ['fName', 'fWhen', 'fUrl'].forEach(i => $(i).value = ''); capture(); }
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
  shots = []; $('capture').hidden = false; $('anyway').hidden = $('shutter').hidden = true; Show.light(0); let hero = null; const lit = () => { Show.light(shots.length / SHOTS); $('scan').dataset.shots = shots.length; }; lit();
  const me = ++run; let prev = null, best = 0, lastShot = performance.now(), redo = 0, said = '', saidAt = 0, still = 0;
  let lastFrame = null, pending = null;
  const keepBest = (c, p) => { pending = p.then(o => {
    if (me !== run || !o.ok) return; Show.hug(o.loop);
    const mark = o.score - Math.hypot(o.cx - .5, o.cy - .5) * .8; if (!hero || mark > hero.mark) hero = { mark, c, o };
  }); };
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
    lastShot = performance.now(); still = 0; lit();
    // Keep the cleanest, best-centered outline of the set. Skipped while the last one is still being worked out.
    if (!Outline.busy) keepBest(c, Outline.trace(c, 0, 0, 640));
    if (navigator.vibrate) navigator.vibrate(20);
    lastFrame = c; $('ring').classList.remove('flash'); void $('ring').offsetWidth; $('ring').classList.add('flash');
    if (shots.length < SHOTS) { saidAt = 0; say(MOVES[shots.length]); continue; }
    // All eight in: throw out one that doesn't belong with the rest, at most twice.
    const v = Vision.review(shots.flatMap(s => s.vecs.map(Vision.unpack)), []);
    if (v.odd >= 0 && redo++ < 2) { shots.splice(v.odd, 1); lit(); saidAt = 0; say('One didn’t match. Taking it again'); lastShot = performance.now(); continue; }
    break;
  }
  if (me !== run) return;
  $('hint').textContent = 'Got it'; $('anyway').hidden = $('shutter').hidden = true;
  await pending; if (!hero && lastFrame && me === run) { keepBest(lastFrame, Outline.trace(lastFrame, 0, 0, 640)); await pending; }
  if (me !== run) return;
  shape = hero ? shapeOf(hero) : null;
  run++; shots = shots.map(({ thumb, vecs }) => ({ thumb, vecs }));
  $('scan').className = 'view melted keep';
  setTimeout(() => { if ($('scan').hidden) return; const d = { shots, shape, pics: picks, name: $('fName').value, when: $('fWhen').value, url: $('fUrl').value }; openEdit(editing, d); draft.save(); }, 1000);
}
let force = false, shape = null, picks = null; // picks: null = leave the saved favorites alone
const r3 = v => Math.round(v * 1000) / 1000;
function shapeOf({ c, o }) {
  const t = el('canvas', { width: 320, height: 320 }); t.getContext('2d').drawImage(c, 0, 0, 320, 320);
  return { thumb: t.toDataURL('image/jpeg', .8), mask: Outline.maskToJpeg(o.mask), loop: o.loop.map(p => p.map(r3)), cx: r3(o.cx), cy: r3(o.cy), top: o.top.map(r3), size: r3(o.size) };
}
/* Favorites: up to five, shrunk on the phone, which also strips their location data */
async function shrink(file) {
  const u = URL.createObjectURL(file);
  try {
    const im = await Outline.image(u), k = Math.min(1, 520 / Math.min(im.width, im.height)), c = el('canvas', { width: Math.round(im.width * k), height: Math.round(im.height * k) });
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .72);
  } finally { URL.revokeObjectURL(u); }
}
async function drawPicks() {
  const box = $('picks'), mine = editing; let list = picks;
  if (!list && editing && editing.pics) { list = (await picsOf(editing)).map(i => i.src); if (mine !== editing || picks) return; }
  box.replaceChildren(...(list || []).map(p => el('img', { src: safeImg(p), alt: '' })));
  $('pickBtn').textContent = list && list.length ? 'Choose different photos' : 'Pick 5 favorite photos';
  $('pickSays').textContent = list && list.length ? (list.length === 1 ? '1 photo' : list.length + ' photos') + ' will hang on the string of lights.' : 'These hang on the string of lights just before the album opens. You can skip this.';
}
$('pickBtn').onclick = () => $('fPics').click();
$('fPics').onchange = async e => {
  const files = [...e.target.files]; e.target.value = ''; if (!files.length) return;
  $('pickSays').textContent = 'Getting them ready…';
  const got = []; let bad = 0; for (const f of files.slice(0, 5)) { try { got.push(await shrink(f)); } catch { bad++; } }
  if (got.length) picks = got; await drawPicks(); draft.save();
  if (bad) $('pickSays').textContent = bad + (bad === 1 ? ' photo' : ' photos') + ' couldn’t be read. Try a different one.';
  else if (files.length > 5) $('pickSays').textContent = 'Using the first 5 you picked.';
};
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
  const patch = { id, name, when: $('fWhen').value.trim(), url, ...(shots.length && { mask: null, loop: null, thumb: shots[0].thumb, ...shape, vecs: shots.flatMap(s => s.vecs) }) };
  const old = editing && editing.pics;
  try {
    if (picks) patch.pics = await Store.savePics(picks);
    use(await Store.update(list => { const i = list.findIndex(x => x.id === id); i < 0 ? list.push(patch) : list[i] = { ...list[i], ...patch }; }));
    if (picks && old) Store.dropPics(old);
    state = 'ready'; draft.clear(); show('home');
    const n = items.findIndex(i => i.id === id); if (n >= 0) center($('tree').children[n]);
  } catch (x) { err.textContent = x.message; }
  b.disabled = false; b.textContent = 'Hang it on the tree';
};
$('deleteBtn').onclick = async e => {
  if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to remove it. The album itself stays.'; return; }
  delete e.target.dataset.sure;
  const id = editing.id, old = editing.pics;
  try { use(await Store.update(l => { const i = l.findIndex(x => x.id === id); if (i >= 0) l.splice(i, 1); })); Store.dropPics(old); show('owner'); } catch (x) { $('editErr').textContent = x.message; }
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
  try { await Vision.init(); ready = true; Outline.start(); }
  catch { state = items.length ? state : 'error'; window.loadError = 'The scanner could not load. You can still tap an ornament.'; }
  drawHome(); if (!$('owner').hidden) drawOwner();
  // Copying a link means leaving Safari, which may reload this page: pick up where they left off.
  const d = draft.load(); if (d && d.shots.length && ready && Store.canSave && state !== 'locked') openEdit(items.find(i => i.id === d.id) || null, d);
  if (!ready) { $('scanBtn').textContent = 'Scanner unavailable'; $('notice').textContent = 'The scanner could not load. You can still tap an ornament.'; $('notice').hidden = false; }
})();
}

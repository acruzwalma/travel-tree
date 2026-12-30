{
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const SHOTS = 8;
let items = [], state = 'loading', ready = false, stream = null, run = 0, editing = null, shots = [];

const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : null; } catch { return null; } };
const safeImg = s => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s || '') ? s : 'icon-512.png';
const thumb = it => el('img', { src: safeImg(it.thumb), alt: '', draggable: false });
const picsOf = it => it.album ||= Store.loadPics(it.pics).then(l => Promise.all(l.slice(0, 5).map(p => Outline.image(safeImg(p))))).catch(() => []);
// A trip whose ornament isn't here yet hangs as a luggage tag with its name on it.
const TAGS = [['#c8322b', '#fbf6ea'], ['#f1dfb8', '#4a2a12'], ['#1f6d78', '#fbf6ea'], ['#e9a13b', '#3a1d08'], ['#7b3a86', '#fbf6ea']];
const TAGLOOP = (() => { // the tag's outline, 34 points clockwise from the top
  const P = [[240, 34], [297, 34], [375, 118], [375, 424], [353, 446], [127, 446], [105, 424], [105, 118], [183, 34], [240, 34]], d = [0]; for (let i = 1; i < P.length; i++) d.push(d[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  return Array.from({ length: 34 }, (_, n) => { const s = n / 34 * d[d.length - 1], i = d.findIndex((v, j) => j && v >= s) || 1, f = (s - d[i - 1]) / (d[i] - d[i - 1]); return [0, 1].map(c => (P[i - 1][c] + (P[i][c] - P[i - 1][c]) * f) / 480); });
})();
function tagged(it) {
  const c = el('canvas', { width: 480, height: 480 }), g = c.getContext('2d'), [bg, ink] = TAGS[(it.spot || 0) % TAGS.length], L = 105, R = 375, T = 34, B = 446;
  const body = k => { g.beginPath(); g.moveTo(L + 78, T + k); g.lineTo(R - 78, T + k); g.lineTo(R - k, T + 84); g.lineTo(R - k, B - 20); g.quadraticCurveTo(R - k, B - k, R - 22, B - k); g.lineTo(L + 22, B - k); g.quadraticCurveTo(L + k, B - k, L + k, B - 20); g.lineTo(L + k, T + 84); g.closePath(); };
  g.fillStyle = bg; body(0); g.fill();
  const sh = g.createLinearGradient(L, T, R, B); sh.addColorStop(0, 'rgba(255,255,255,.28)'); sh.addColorStop(.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(0,0,0,.25)'); g.fillStyle = sh; body(0); g.fill();
  g.strokeStyle = ink; g.globalAlpha = .5; g.lineWidth = 3; g.setLineDash([11, 8]); body(14); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  g.fillStyle = '#e2b35c'; g.beginPath(); g.arc(240, 86, 25, 0, 7); g.fill(); g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(240, 86, 12, 0, 7); g.fill(); g.globalCompositeOperation = 'source-over';
  // the name, as large as it fits
  g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'middle'; let px = 84, lines;
  for (; px > 24; px -= 4) {
    g.font = px + 'px Gloock, Georgia, serif'; lines = []; for (const w of it.name.split(/\s+/)) { const j = lines.length ? lines[lines.length - 1] + ' ' + w : w; if (lines.length && g.measureText(j).width <= 218) lines[lines.length - 1] = j; else lines.push(w); }
    if (lines.length * px * 1.08 <= 230 && lines.every(l => g.measureText(l).width <= 222)) break;
  }
  lines.forEach((l, i) => g.fillText(l, 240, 262 + (i - (lines.length - 1) / 2) * px * 1.08, 226));
  if (it.when) { g.globalAlpha = .8; g.font = '600 25px Figtree, sans-serif'; g.fillText(it.when, 240, 408, 210); }
  const t = el('canvas', { width: 200, height: 200 }), h = t.getContext('2d'); h.fillStyle = '#12362a'; h.fillRect(0, 0, 200, 200); h.drawImage(c, 0, 0, 200, 200);
  return { ...it, tag: c, thumb: t.toDataURL('image/jpeg', .85), cx: .5, cy: .5, size: .86, top: [.5, .1], loop: TAGLOOP };
}
const scannable = () => items.filter(i => i.vec.length);
const use = list => { items = list.map(i => { const vec = (i.vecs || []).map(Vision.unpack); if (!vec.length) return tagged({ ...i, vec, sure: 9 }); return { ...i, vec, sure: Vision.cutoff(vec) }; });
  items.forEach(it => { it.art = it.tag ? Promise.resolve(it.tag) : it.mask ? Outline.fromSaved(safeImg(it.thumb), safeImg(it.mask)).catch(() => null) : Promise.resolve(null); }); };

function show(id, still) {
  document.querySelectorAll('.view').forEach(v => v.hidden = v.id !== id);
  Lights.play(id !== 'scan'); // the camera gets the phone's full attention
  if (id === 'scan') $('scan').className = 'view';
  if (id !== 'scan') { quiet(); $('scan').onclick = null; stopCamera(); Show.end(); $('home').classList.remove('dive'); }
  if (id === 'home' && !still) { Tree.reset(); drawHome(); }
  Tree.play(id === 'home');
  if (id === 'owner') drawOwner();
  scrollTo(0, 0);
}
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));

/* Home */
function scanLabel() {
  const b = $('scanBtn'); b.disabled = !(ready && scannable().length);
  b.textContent = !ready && state !== 'error' ? 'Getting the camera ready…' : items.length && !scannable().length ? 'No ornaments to scan yet' : 'Scan an ornament';
}
function drawHome() {
  const n = $('notice');
  scanLabel();
  n.textContent = state === 'locked' ? 'Scan the sign next to the tree to unlock it on this phone.'
    : state === 'new' || (state === 'ready' && !items.length) ? 'The first trip goes here. Open Owner settings to add it.'
    : state === 'error' ? window.loadError : '';
  n.hidden = !n.textContent;
  const hung = Tree.set(items); hung.then(() => Room.set(items, picsOf)); return hung;
}
const calm = matchMedia('(prefers-reduced-motion: reduce)');
$('openAlbum').onclick = e => { const it = Tree.find(e.currentTarget.dataset.id), url = it && safeUrl(it.url); if (url) { remember(it.id); location.assign(url); } };
// Which ornament is in hand, so it can be hung back on its own branch when they return.
const HAND = 'travel-tree:hand';
const remember = id => { try { id ? sessionStorage.setItem(HAND, id) : sessionStorage.removeItem(HAND); } catch {} };
const inHand = () => { try { return sessionStorage.getItem(HAND); } catch { return null; } };
async function goHome(id) { // back to the tree; with an ornament in hand, it flies to its spot
  const from = !$('scan').hidden; remember(null); Tree.reset(); show('home', true);
  if (from && !calm.matches) { $('home').classList.add('land'); setTimeout(() => $('home').classList.remove('land'), 900); }
  await drawHome(); const it = id && Tree.find(id); if (it) await Tree.land(it);
}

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
  $('sheet').hidden = $('found').hidden = $('reelEnd').hidden = $('reelBar').hidden = true; $('scan').className = 'view'; $('hint').textContent = 'Center one ornament';
  Show.begin(); if (!stream && !await openCamera().then(showVideo, noCamera)) return;
  while (me === run) {
    await new Promise(r => setTimeout(r, 150));
    if (me !== run || document.hidden || !$('video').videoWidth) continue;
    let r; const sq = ringSquare(); try { r = Vision.rank(await Vision.embed($('video'), ...sq), scannable()); } catch { continue; }
    if (me !== run) return;
    const [a, b] = r, gap = a.score - (b ? b.score : 0), maybe = a.it.sure - .14, close = a.score > maybe;
    if (close) { frames++; r.forEach(x => sums.set(x.it, (sums.get(x.it) || 0) + x.score)); picsOf(a.it); }
    else { frames = 0; sums.clear(); since = performance.now(); Show.hug(null); }
    // Strong match counts double; a slightly weak match still counts if nothing else is close.
    const step = a.score > a.it.sure && gap > Vision.GAP ? 2 : b && a.score > a.it.sure - .03 && gap > .25 ? 1 : 0;
    if (step) { hits = last === a.it ? hits + step : step; last = a.it; } else hits = 0;
    if (hits >= 2 && a.it.reel) reelOf(a.it).catch(() => {}); // start fetching early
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
let heldId = null; // the ornament the scanner is holding
async function found(it, frame, o) {
  const me = ++run, url = safeUrl(it.url); heldId = it.id;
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
  if (it.reel) { requestAnimationFrame(() => { box.className = 'on'; }); setTimeout(() => { if (me === run) stopTracks(); }, 1300); return playReel(it, { art, shape, box: Show.ring, pics, me }); }
  let gone = false; const go = () => { if (gone || me !== run) return; gone = true; stopTracks(); remember(it.id); if (!url) return; location.assign(url);
    // From the Home Screen the album can open on top of the app; have the tree ready underneath.
    setTimeout(() => { if (me === run && inHand() === it.id && !$('scan').hidden) goHome(it.id); }, 2500); };
  $('notThis').hidden = false; $('notThis').onclick = e => { e.stopPropagation(); look(); };
  $('scan').onclick = e => { if (!box.hidden && !e.target.closest('button')) go(); };
  if (Show.calm) { box.className = 'on'; Show.end(); setTimeout(go, 1500); return; }
  requestAnimationFrame(() => { box.className = 'on'; });
  setTimeout(() => { if (me === run) stopTracks(); }, 1300);
  Show.open({ art, loop: shape.loop, cx: shape.cx, cy: shape.cy, size: shape.size, top: shape.top, box: Show.ring, pics, go,
    words: w => { box.style.top = w.y + 'px'; box.style.transform = 'scale(' + w.scale + ')'; if (w.dark) { box.classList.add('dark'); $('notThis').hidden = true; } } });
}
const ROUND = Array.from({ length: 34 }, (_, i) => { const t = i / 34 * Math.PI * 2 - Math.PI / 2; return [.5 + Math.cos(t) * .5, .5 + Math.sin(t) * .5]; });
/* The reel. iPhones only allow sound on a player that a tap has already started,
   so the tap on Scan or Play starts a silent blink on this same player. */
const film = $('reel');
function unlock() { if (!items.some(i => i.reel)) return; film.muted = false; film.src = 'hush.mp4'; film.play().catch(() => {}); }
const wholeReel = it => (it.got = 0, Store.loadReel(it.reel, p => { it.got = p; }));
const reelOf = it => it.film ||= (it.got = 0, Store.startReel(it.reel, p => { it.got = p; }).then(u => u || wholeReel(it)).catch(e => { it.film = null; throw e; }));
// While the tree is on screen, bring in the opening of each reel so a tap plays right away.
async function warmReels() {
  const list = items.filter(i => i.reel); if (state !== 'ready' || (navigator.connection && navigator.connection.saveData)) return;
  await Store.tidyReels(list.map(i => i.reel)); for (const it of list) await Store.startReel(it.reel);
}
function playReel(it, { art, shape, box, pics, me, lifted }) {
  const stage = $('scan'), end = $('reelEnd'), url = safeUrl(it.url); let src = null, framed = false, failed = null, over = false, from = 0, whole = false;
  heldId = it.id; Fold.fresh(); end.hidden = true; $('reelBar').hidden = true; film.classList.remove('on');
  $('notThis').hidden = !!lifted; $('notThis').onclick = e => { e.stopPropagation(); quiet(); look(); };
  const photos = () => { quiet(); remember(it.id); if (!url) return; location.assign(url); setTimeout(() => { if (me === run && inHand() === it.id && !stage.hidden) goHome(it.id); }, 2500); };
  const roll = async () => {
    if (me !== run || !src || !framed || over) return;
    const mine = src; film.src = src; film.muted = false; film.currentTime = from;
    // Started early but nothing came through? Get all of it first, the slower way.
    if (!whole && !src.startsWith('blob:')) setTimeout(() => { if (film.src === mine && !film.readyState) getWhole(); }, 8000);
    try { await film.play(); } catch { if (src !== mine) return; film.muted = true; try { await film.play(); } catch (e) { return src === mine && stuck(e); } }
    if (me !== run || src !== mine) return; Show.roll(true); film.classList.add('on'); $('found').hidden = $('notThis').hidden = true; $('torch').hidden = true; $('reelBar').hidden = false; $('sound').hidden = !film.muted;
  };
  const finale = () => { if (me !== run || over) return; over = true; film.pause(); if (!failed) return foldHome(it); film.classList.remove('on'); $('reelBar').hidden = true; Show.finale(); $('endName').textContent = it.name; $('endSays').textContent = failed || it.when || ''; $('seePhotos').hidden = !url; end.hidden = false; $('found').hidden = $('notThis').hidden = true; };
  const getWhole = async () => {
    if (whole || over || me !== run) return; whole = true; from = film.currentTime || 0; src = null; film.pause(); film.classList.remove('on'); Show.roll(false);
    try { const u = await (it.film = wholeReel(it)); src = u; roll(); } catch (e) { it.film = null; stuck(e); }
  };
  const stuck = e => { if (me !== run) return; if (src && !src.startsWith('blob:') && !whole) return void getWhole(); failed = (e && e.message) || 'The reel couldn’t play here.'; if (framed) finale(); };
  reelOf(it).then(u => { src = u; roll(); }, stuck);
  film.ontimeupdate = () => { if (film.src === src && film.duration - film.currentTime < 3) Fold.sample(film); };
  film.onended = () => { if (film.src === src) finale(); }; film.onerror = () => { if (film.src === src) stuck(new Error('This phone can’t play that video.')); };
  $('sound').onclick = e => { e.stopPropagation(); film.muted = false; $('sound').hidden = true; };
  $('skipReel').onclick = e => { e.stopPropagation(); url ? photos() : finale(); };
  $('seePhotos').onclick = photos; $('reelHome').onclick = () => goHome(it.id);
  stage.onclick = e => { if (me !== run || e.target.closest('button') || over || !film.classList.contains('on')) return; film.paused ? film.play().catch(() => {}) : film.pause(); $('paused').hidden = !film.paused; };
  film.onplay = () => { $('paused').hidden = true; };
  if (Show.calm) { Show.end(); framed = true; roll(); if (failed) finale(); return; }
  Show.open({ film: true, art, loop: shape.loop || ROUND, cx: shape.cx, cy: shape.cy, size: shape.size, top: shape.top, box, pics, lifted,
    level: () => film.classList.contains('on') && film.duration ? film.currentTime / film.duration : it.got || 0,
    ready: () => { framed = true; if (failed) finale(); else roll(); },
    words: w => { const b = $('found'); b.style.top = w.y + 'px'; b.style.transform = ''; } });
}
// The reel is over: its last picture shrinks into the ornament, and the ornament is in hand with both choices.
async function foldHome(it) {
  Fold.sample(film); const im = Fold.still, fold = im && !Show.calm ? Fold.cover(im) : null;
  remember(null); Tree.reset(); show('home', true); $('home').classList.add('held'); Room.play(false); Lights.rest(true); const me = ++run, mine = () => !$('home').hidden && me === run; // photos wait until it has landed
  await drawHome(); const now = Tree.find(it.id); if (!now || !mine()) { Fold.drop(); Room.play(!$('home').hidden); Lights.rest(false); return $('home').classList.remove('held'); }
  const seat = await Tree.hold(now); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); /* let the room draw behind the last picture first */ if (fold && seat && mine()) await fold(seat, now.loop || ROUND); else Fold.drop();
  $('home').classList.remove('held'); Tree.sway(now); Room.play(!$('home').hidden); Lights.rest(false);
}
function quiet() { film.pause(); film.onended = film.onerror = film.ontimeupdate = null; film.classList.remove('on'); film.removeAttribute('src'); film.load(); $('reelEnd').hidden = $('reelBar').hidden = $('paused').hidden = true; }
// Playing a reel straight from the tree: same stage, no camera.
async function playFromTree(it, tapped) {
  if (!tapped) unlock(); const art = await it.art, pics = await Promise.race([picsOf(it), new Promise(r => setTimeout(r, 500, []))]);
  remember(null); show('scan'); $('scan').className = 'view melted bare'; Lights.play(true); Show.begin(); const me = ++run;
  $('hint').textContent = ''; $('sheet').hidden = $('found').hidden = $('capture').hidden = true; Show.colors((Lights.tint(it.canvas || art) || []).slice(0, 3));
  const c = art || await Outline.image(safeImg(it.thumb)), size = it.size || .94, w = Math.min(innerWidth * .74, innerHeight * .4) / size, cx = it.cx ?? .5, cy = it.cy ?? .5;
  playReel(it, { art: c, shape: { cx, cy, size, top: it.top || [.5, .03], loop: it.loop }, box: [innerWidth / 2 - cx * w, innerHeight * .36 - cy * w, w], pics, me, lifted: true });
}
// Tapping an ornament that has a reel brings it forward and plays it, no second tap.
Tree.tap = async it => {
  if (Tree.out) return; unlock(); reelOf(it).catch(() => {}); $('home').classList.add('auto'); await Tree.focus(it);
  if (Tree.out && Tree.out.id === it.id && !$('home').hidden) await playFromTree(it, true); $('home').classList.remove('auto');
};
$('playReel').onclick = () => { const it = items.find(i => i.id === $('openAlbum').dataset.id); if (it && it.reel) playFromTree(it); };
// The camera can rest once the picture has faded. A fresh scan starts it again.
function stopTracks() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
function unsure(list) {
  run++; $('hint').textContent = ''; Show.hug(null); Show.light(0);
  sheet(el('h2', { textContent: 'Is it one of these?' }),
    ...list.map(it => el('a', { className: 'guess', href: safeUrl(it.url) || '#' }, thumb(it), el('span', { textContent: it.name }))),
    el('button', { className: 'quiet', textContent: 'None of these, scan again', onclick: look }));
}
$('scanBtn').onclick = () => { unlock(); scan(); };
$('scanClose').onclick = () => { if ($('capture').hidden) return goHome($('found').hidden && $('reelBar').hidden && $('reelEnd').hidden ? null : heldId); const d = draft.load(); d ? openEdit(items.find(i => i.id === d.id) || editing, d) : editing ? openEdit(editing) : show('owner'); };
// Coming back from an album: iPhones often freeze the camera, so go home cleanly.
addEventListener('pageshow', e => { if (e.persisted && (inHand() || !$('scan').hidden)) goHome(inHand()); });
document.addEventListener('visibilitychange', () => { if (document.hidden && film.classList.contains('on')) { film.pause(); $('paused').hidden = false; } else if (document.hidden && stream && $('capture').hidden) goHome(); });

/* Owner */
function drawOwner() {
  const box = $('ownerBody');
  if (state === 'locked') return box.replaceChildren(el('p', { textContent: 'This tree already has ornaments. Open the guest link or scan the sign on this phone first, then come back here.' }));
  if (!Store.canSave) {
    const inp = el('input', { id: 'tok', type: 'password', autocomplete: 'off', placeholder: 'or paste it here' }), err = el('p', { className: 'err' });
    inp.setAttribute('aria-label', 'Save key'); err.setAttribute('role', 'alert');
    const connect = async key => {
      key = (key.match(/(github_pat_|ghp_)\w+/) || [''])[0]; err.textContent = '';
      if (!key) { err.textContent = 'That isn’t a save key. It starts with github_pat_.'; return; }
      go.disabled = true; go.textContent = 'Connecting…';
      try { await Store.connect(key); await refresh(); drawOwner(); } catch (x) { err.textContent = x.message; go.disabled = false; go.textContent = 'Paste my key'; }
    };
    const go = el('button', { className: 'glass main', textContent: 'Paste my key', onclick: async () => {
      if (inp.value.trim()) return connect(inp.value);
      try { connect(await navigator.clipboard.readText()); } catch { inp.focus(); err.textContent = 'Press and hold in the box, then tap Paste.'; }
    } });
    inp.oninput = () => { if (/(github_pat_|ghp_)\w{20,}/.test(inp.value)) connect(inp.value); };
    const [owner, name] = Store.repo.split('/'), q = new URLSearchParams({ name: 'Travel Tree', description: 'Lets our phones add ornaments', target_name: owner, expires_in: '366', contents: 'write' });
    return box.replaceChildren(
      el('p', { textContent: 'This phone needs a save key once. Guests never do.' }),
      el('h2', { textContent: 'Get the key' }),
      el('p', { className: 'help', textContent: 'Already have it from the other phone? Skip to pasting it.' }),
      el('a', { className: 'glass main', href: 'https://github.com/settings/personal-access-tokens/new?' + q, target: '_blank', rel: 'noreferrer noopener', textContent: 'Make my key on GitHub' }),
      el('ol', {}, ...['Most of the form is filled in for you.', 'Under Repository access, choose “Only select repositories”, then ' + name + '.', 'Tap Generate token, copy it, and come back here.'].map(t => el('li', { textContent: t }))),
      el('h2', { textContent: 'Bring it back' }), go, inp, err);
  }
  box.replaceChildren(
    el('button', { className: 'glass main', textContent: 'Add a trip', onclick: newTrip }),
    el('p', { className: 'help', textContent: 'Start with the album. The ornament can come later.' }),
    el('button', { className: 'second', textContent: 'I have the ornament with me', disabled: !ready, onclick: newOrnament }),
    ...(hasDraft(draft.load()) ? [el('button', { className: 'second', textContent: 'Finish the one you started', onclick: () => { const d = draft.load(); openEdit(items.find(i => i.id === d.id) || null, d); } })] : []),
    ...(Store.guestLink && items.length ? [el('button', { className: 'second', textContent: 'Guest sign and link', onclick: () => openSign() })] : []),
    el('h2', { textContent: 'On the tree' }),
    ...(items.length ? items.map(it => el('button', { className: 'row', onclick: () => openEdit(it) }, thumb(it), el('span', {}, it.name, el('small', { textContent: it.vec.length ? it.when || 'Tap to edit' : 'Needs its ornament' }))))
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
  editing = it; shots = d && d.shots || []; shape = d ? d.shape || null : null; picks = d ? d.pics || null : null;
  const from = d || it || {};
  $('editTitle').textContent = it ? it.name : shots.length ? 'Now the album' : 'New trip'; $('editSaid').textContent = ''; $('saveMore').hidden = !!it || shots.length > 0;
  $('fName').value = from.name || ''; $('fWhen').value = from.when || ''; $('fUrl').value = from.url || '';
  $('deleteBtn').hidden = !it; $('deleteBtn').textContent = 'Remove this ornament'; delete $('deleteBtn').dataset.sure; $('editErr').textContent = '';
  reel = null; drawReel(); drawShots(); drawPicks(); checkLink(); show('edit');
}
const hasDraft = d => !!d && !!((d.shots && d.shots.length) || d.name || d.url || (d.pics && d.pics.length));
function newTrip() { draft.clear(); openEdit(null); }
function addOrnamentTo(it) { draft.clear(); openEdit(it); capture(); }
function newOrnament() { editing = null; shots = []; shape = picks = null; draft.clear(); ['fName', 'fWhen', 'fUrl'].forEach(i => $(i).value = ''); capture(); }
function drawShots() {
  $('shots').replaceChildren(...(shots.length ? shots.map(s => el('img', { src: safeImg(s.thumb), alt: '' })) : editing ? [thumb(editing)] : []));
  const bare = !shots.length && !(editing && editing.vec.length); $('takeShots').textContent = bare ? 'Add the ornament now' : 'Retake the photos'; $('takeShots').className = bare ? 'second' : 'quiet'; $('takeShots').disabled = !ready;
  if (bare) $('shots').replaceChildren();
  $('verdict').textContent = bare ? 'No ornament with you? Save the trip and add it later. Until then it hangs as a luggage tag.' : '';
  if (!shots.length) return;
  const v = Vision.review(shots.flatMap(s => s.vecs.map(Vision.unpack)), scannable().filter(i => i !== editing));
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
let force = false, shape = null, picks = null, reel = null; // reel: null = leave it, false = remove, {file} = new
let reelSecs = 0;
function drawReel() {
  const now = reel ? reel.file.name : reel === false ? null : editing && editing.reel ? 'A ' + clock(editing.reel.secs) + ' reel is saved.' : null;
  $('reelBtn').textContent = now ? 'Choose a different video' : 'Choose the video'; $('reelDrop').hidden = !now;
  $('reelSays').textContent = reel ? reel.file.name + ', ' + (reel.secs ? clock(reel.secs) + ', ' : '') + Math.max(1, Math.round(reel.file.size / 1e6)) + ' MB. It plays first, before the photos.' : now || 'It plays first when the ornament is scanned. You can add it any time.';
}
const clock = s => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
$('reelBtn').onclick = () => $('fReel').click();
$('reelDrop').onclick = () => { reel = reel ? null : false; drawReel(); };
$('fReel').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (f.size > 90e6) { $('reelSays').textContent = 'That video is ' + Math.round(f.size / 1e6) + ' MB. Keep it under 90 MB so guests aren’t left waiting.'; return; }
  const v = el('video', { preload: 'metadata', muted: true, playsInline: true }), u = URL.createObjectURL(f), done = secs => { URL.revokeObjectURL(u); reel = { file: f, secs }; drawReel(); };
  v.onloadedmetadata = () => done(v.duration); v.onerror = () => { URL.revokeObjectURL(u); $('reelSays').textContent = 'This video can’t play in the browser. Export it as an MP4 (H.264) and try again.'; }; v.src = u;
};
// // picks: null = leave the saved favorites alone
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
  if (!raw) box.textContent = 'In Photos, open the shared album, tap Manage Shared Album, then Copy Album Link. Come back and tap Paste.';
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
  err.textContent = !url ? 'Paste the album link first.' : !name ? 'Give the trip a name.' : '';
  if (err.textContent) return;
  $('editSaid').textContent = ''; const more = e.submitter === $('saveMore'), b = $('saveBtn'); b.disabled = $('saveMore').disabled = true; b.textContent = 'Hanging it on the tree…';
  const id = editing ? editing.id : crypto.randomUUID();
  const patch = { id, name, when: $('fWhen').value.trim(), url, ...(shots.length && { mask: null, loop: null, thumb: shots[0].thumb, ...shape, vecs: shots.flatMap(s => s.vecs) }) };
  const old = editing && editing.pics, oldReel = editing && editing.reel;
  try {
    if (picks) patch.pics = await Store.savePics(picks);
    if (reel) patch.reel = await Store.saveReel(reel.file, reel.secs, p => { b.textContent = 'Uploading the reel, ' + Math.round(p * 100) + '%'; }); else if (reel === false) patch.reel = null;
    b.textContent = 'Hanging it on the tree…';
    use(await Store.update(list => { const i = list.findIndex(x => x.id === id); i < 0 ? list.push({ vecs: [], ...patch, spot: Tree.freeSpot(list) }) : list[i] = { ...list[i], ...patch }; }));
    if (picks && old) Store.dropPics(old);
    if (reel !== null && oldReel) Store.dropReel(oldReel);
    state = 'ready'; const first = !editing && !Store.linkSeen; draft.clear();
    if (more) { openEdit(null); $('editSaid').textContent = name + ' is on the tree. Next trip:'; } else
    goHome(id).then(() => { if (first && !$('home').hidden && !Tree.out) openSign(true); }); // hang it on the tree, for real
  } catch (x) { err.textContent = x.message; }
  b.disabled = $('saveMore').disabled = false; b.textContent = 'Hang it on the tree';
};
$('deleteBtn').onclick = async e => {
  if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Tap again to remove it. The album itself stays.'; return; }
  delete e.target.dataset.sure;
  const id = editing.id, old = editing.pics, oldReel = editing.reel;
  try { use(await Store.update(l => { const i = l.findIndex(x => x.id === id); if (i >= 0) l.splice(i, 1); })); Store.dropPics(old); Store.dropReel(oldReel); show('owner'); } catch (x) { $('editErr').textContent = x.message; }
};

/* Guest sign */
function openSign(first) {
  Store.linkSeen = true;
  $('signFirst').hidden = !first; $('shareLink').hidden = !navigator.share;
  const q = qrcode(0, 'M'); q.addData(Store.guestLink); q.make();
  $('qr').innerHTML = q.createSvgTag({ cellSize: 6, margin: 12, scalable: true });
  $('copyLink').textContent = 'Copy the guest link'; show('sign');
}
$('shareLink').onclick = () => navigator.share({ title: 'Travel Tree', url: Store.guestLink }).catch(() => {});
$('printBtn').onclick = () => print();
$('copyLink').onclick = async () => { try { await navigator.clipboard.writeText(Store.guestLink); $('copyLink').textContent = 'Copied'; } catch { $('copyLink').textContent = 'Could not copy'; } };

/* Start */
async function refresh() {
  try { const r = await Store.load(); state = r.state; use(r.items); }
  catch (e) { state = 'error'; window.loadError = e.message; items = []; }
}
(async () => {
  Lights.start();
  await Promise.race([Promise.all(['40px Gloock', '600 25px Figtree'].map(f => document.fonts.load(f))).catch(() => {}), new Promise(r => setTimeout(r, 2500))]); // tags are drawn with these
  await refresh(); const back = inHand(); if (back) goHome(back); else drawHome(); document.body.classList.add('clear'); // the fog on the glass lifts
  try { await Vision.init(); ready = true; Outline.start(); }
  catch { state = items.length ? state : 'error'; window.loadError = 'The scanner could not load. You can still tap an ornament.'; }
  scanLabel(); if (!ready) drawHome(); warmReels();
  if (!$('owner').hidden) drawOwner();
  // Copying a link means leaving Safari, which may reload this page: pick up where they left off.
  const d = draft.load(); if (hasDraft(d) && Store.canSave && state !== 'locked') openEdit(items.find(i => i.id === d.id) || null, d);
  if (!ready) { $('scanBtn').textContent = 'Scanner unavailable'; $('notice').textContent = 'The scanner could not load. You can still tap an ornament.'; $('notice').hidden = false; }
})();
}

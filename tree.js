// The home page: a lit tree where every ornament has its own branch, for good.
const Tree = (() => {
  const $ = i => document.getElementById(i), calm = matchMedia('(prefers-reduced-motion: reduce)'), TAU = Math.PI * 2;
  const wrap = $('grove'), fir = $('fir'), tw = $('twinkle'), box = $('tree'), stage = $('focus');
  let W = 0, H = 0, T, items = [], out = null, busy = Promise.resolve(), raf = 0, last = 0, lamps = [], ripple = null, moving = 0, on = true, built = null;

  // Fixed places on the tree, in tree units, so they are the same on every phone and never shuffle.
  // The order spreads the first few trips across the whole tree.
  const SPOTS = (() => {
    const all = []; [1, 2, 3, 3, 4, 4, 5, 5].forEach((n, r) => { for (let i = 0; i < n; i++) all.push([(n === 1 ? 0 : (i / (n - 1) * 2 - 1) * .6) + (r % 2 ? .05 : -.05), .17 + r * .104 + ((i * 7 + r * 3) % 3 - 1) * .014]); });
    const pt = ([u, v]) => [u * v * .72, v], order = [all.splice(8, 1)[0]];
    while (all.length) { let b = 0, bd = -1; all.forEach((s, i) => { const d = Math.min(...order.map(o => Math.hypot(pt(o)[0] - pt(s)[0], pt(o)[1] - pt(s)[1]))); if (d > bd + 1e-6) { bd = d; b = i; } }); order.push(all.splice(b, 1)[0]); }
    return order;
  })();
  const halfAt = v => T.half * (.05 + .95 * v ** .92);
  const place = n => { const [u, v] = SPOTS[n % SPOTS.length], k = n / SPOTS.length | 0; return { x: T.x + u * halfAt(v) + k * 16, y: T.top + v * T.h + k * 20 }; };
  function freeSpot(list) { const used = new Set(list.map(i => i.spot)); let n = 0; while (used.has(n)) n++; return n; }

  function layout() {
    W = wrap.clientWidth; H = wrap.clientHeight; if (!W || !H) return false;
    const top = 130, h = H - top - 118; T = { x: W / 2, top, h, half: Math.min(W * .49, h * .4) };
    T.small = Math.max(46, Math.min(82, T.half * (items.length > 12 ? .33 : .42))); T.big = Math.min(W * .74, H * .4);
    return true;
  }

  /* The fir is a picture, grown and lit once by tools/grow.py; only the lamps move.
     It spans x -1.24..1.24 half-widths and v -.05..1.15 of the tree's height. */
  const needles = new Image(); needles.src = 'art/fir.webp?v=9'; needles.onload = () => { if (W) paint(); };
  function paint() {
    const D = Math.min(3, devicePixelRatio || 1), g = fir.getContext('2d'), q = Math.min(2, D); fir.width = W * D; fir.height = H * D; tw.width = W * q; tw.height = H * q; g.scale(D, D); g.imageSmoothingQuality = 'high';
    const glow = g.createRadialGradient(T.x, T.top + T.h * .6, 0, T.x, T.top + T.h * .6, T.h * .75); glow.addColorStop(0, 'rgba(255,190,100,.2)'); glow.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
    if (needles.naturalWidth) g.drawImage(needles, T.x - T.half * 1.24, T.top - T.h * .05, T.half * 2.48, T.h * 1.2);
    // strings of lights, wound around: only the front half shows. Same rule as tools/grow.py, so each lamp sits in its own glow.
    lamps = []; const rnd = n => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v); };
    for (let i = 0; i < 300; i++) { const v = .035 + .95 * (i / 300) ** .66, a = v * 9 * TAU; if (Math.cos(a) < -.12) continue; lamps.push({ x: T.x + Math.sin(a) * halfAt(v) * .9 + T.half * .03 * Math.sin(i * 12.9), y: T.top + (v + Math.cos(a) * (.01 + v * .024) + .013 * Math.sin(i * 78.2)) * T.h, p: rnd(i) * 6.3, s: .5 + rnd(i + .5) * 1.1, c: [[255, 196, 110], [255, 214, 150], [255, 170, 84]][i % 3] }); }
  }
  let sprite = {}; const lamp = c => sprite[c] ||= (() => { const a = document.createElement('canvas'); a.width = a.height = 64; const g = a.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff8e6'); q.addColorStop(.12, `rgba(${c},.95)`); q.addColorStop(.36, `rgba(${c},.28)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return a; })();
  function shine(t) {
    const D = tw.width / W, g = tw.getContext('2d'); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    const age = ripple ? (t - ripple.t) / 1000 : 9; if (age > 1.6) ripple = null;
    for (const l of lamps) {
      let b = calm.matches ? .8 : .62 + .3 * Math.sin(t / 1000 * l.s + l.p);
      if (ripple) { const d = Math.hypot(l.x - ripple.x, l.y - ripple.y) / 300; b += 1.1 * Math.exp(-((age - d) ** 2) / .012) * (1 - age / 1.6); } // the lights answer when an ornament comes home
      const r = 8 + b * 4; g.globalAlpha = Math.min(1, b); g.drawImage(lamp(l.c), l.x - r, l.y - r, r * 2, r * 2);
    }
    const r = 46 + (calm.matches ? 0 : Math.sin(t / 900) * 4); g.globalAlpha = .95; g.drawImage(lamp([255, 214, 130]), T.x - r, T.top - T.h * .035 - r, r * 2, r * 2);
    // a folded gold star: each point has a bright side and a shaded side
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; const sy = T.top - T.h * .035, pt = i => { const a = i / 10 * TAU - Math.PI / 2, q = i % 2 ? 7.5 : 19; return [T.x + Math.cos(a) * q, sy + Math.sin(a) * q]; };
    for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? '#c98a2e' : '#ffe9ad'; g.beginPath(); g.moveTo(T.x, sy); g.lineTo(...pt(i)); g.lineTo(...pt(i + 1)); g.fill(); }
  }
  function tick(t) { raf = 0; if (!on || document.hidden || (out && !moving)) return; if (t - last > 32) { last = t; shine(t); } raf = requestAnimationFrame(tick); }
  const kick = () => { if (on && !raf && W) { if (calm.matches) shine(0); else raf = requestAnimationFrame(tick); } };

  /* Ornaments. Drawn at full size and scaled down, so they stay crisp when they come forward. */
  const scaleOf = (it, size) => size / (T.big * Math.max(.3, it.size || .94));
  function make(it, art) {
    const e = document.createElement('span'); e.className = 'art'; const img = document.createElement('img'); img.alt = ''; img.draggable = false; img.src = art; e.append(img);
    const c = document.createElement('i'); e.append(c); // the wire hook, at the ornament's highest point
    c.style.left = ((it.top || [.5, .03])[0] * 100) + '%'; c.style.top = ((it.top || [.5, .03])[1] * 100) + '%'; return e;
  }
  // transform that puts the ornament's own center at (x,y) with its longest side = size
  const pose = (it, x, y, size, turn = 0) => { const k = scaleOf(it, size), cx = (it.cx ?? .5) - .5, cy = (it.cy ?? .5) - .5; return `translate(${x - cx * T.big * k - T.big / 2}px,${y - cy * T.big * k - T.big / 2}px) rotate(${turn}deg) scale(${k})`; };
  async function artOf(it) {
    if (it.src) return it.src; let c = await it.art;
    if (!c) { const im = await Outline.image(it.thumb); c = document.createElement('canvas'); c.width = c.height = 320; const g = c.getContext('2d'); g.beginPath(); g.arc(160, 160, 150, 0, TAU); g.save(); g.clip(); g.drawImage(im, 0, 0, 320, 320); g.restore(); g.strokeStyle = '#ffe3a1'; g.lineWidth = 5; g.stroke(); }
    it.canvas = c; return it.src = c.toDataURL();
  }
  let round = 0;
  async function set(list) {
    const me = ++round; items = list; items.forEach((it, i) => { if (!Number.isInteger(it.spot)) it.spot = i; });
    if (!layout()) return; const same = built && built.list === list && built.W === W && built.H === H && box.children.length === list.length; if (same) return kick(); // nothing changed: keep the tree as it is
    built = null; paint(); kick();
    const arts = await Promise.all(items.map(it => artOf(it).catch(() => 'icon-512.png'))); if (me !== round) return;
    box.replaceChildren(...items.map((it, i) => {
      const li = document.createElement('li'), b = document.createElement('button'), p = place(it.spot), e = make(it, arts[i]);
      b.type = 'button'; b.setAttribute('aria-label', it.name + (it.when ? ', ' + it.when : '')); b.className = 'orn'; b.style.cssText = `left:${p.x}px;top:${p.y}px;width:${T.small}px;height:${T.small}px`;
      e.style.width = e.style.height = T.big + 'px'; e.style.transform = pose(it, T.small / 2, T.small / 2, T.small, (it.spot * 37 % 9) - 4); b.append(e); b.onclick = () => it.reel && api.tap ? api.tap(it) : focus(it); it.el = b; li.append(b); return li;
    }));
    built = { list, W, H };
    if (out) { const now = items.find(i => i.id === out.id); if (now) { now.el.classList.add('away'); out = now; } }
  }

  /* Coming forward and going home */
  const run = (el, frames, ms, ease) => { moving++; kick(); const a = el.animate(frames, { duration: calm.matches ? 1 : ms, easing: ease, fill: 'both' }); return a.finished.catch(() => {}).then(() => { moving--; kick(); }); };
  const center = () => [W / 2, H * .36];
  function lens(it, inward) { // the whole tree leans toward the branch, then settles back
    const p = place(it.spot); wrap.style.transformOrigin = `${p.x}px ${p.y}px`; wrap.classList.toggle('near', inward);
  }
  function hero(it) { stage.querySelectorAll('.art').forEach(e => e.dataset.id === it.id && e.remove()); const e = make(it, it.src); e.dataset.id = it.id; e.style.width = e.style.height = T.big + 'px'; $('heroes').append(e); return e; }
  // While an ornament is held after a reel, the tree behind it is one small still picture stretched large:
  // it looks just as blurred, and the phone has nothing to blur again on every frame.
  const haze = document.createElement('canvas'); haze.id = 'haze'; haze.hidden = true; haze.setAttribute('aria-hidden', 'true'); wrap.after(haze);
  function soften(it) {
    const p = place(it.spot), z = 1.55, k = 1 / 7, w = haze.width = Math.ceil(W * k), h = haze.height = Math.ceil(H * k), g = haze.getContext('2d'); shine(performance.now());
    g.setTransform(k * z, 0, 0, k * z, p.x * (1 - z) * k, p.y * (1 - z) * k); g.imageSmoothingQuality = 'high'; g.filter = 'none';
    g.drawImage(fir, 0, 0, W, H); g.drawImage(tw, 0, 0, W, H);
    for (const o of items) if (o !== it && o.canvas) { const q = place(o.spot), s = T.big * scaleOf(o, T.small); g.drawImage(o.canvas, q.x - (o.cx ?? .5) * s, q.y - (o.cy ?? .5) * s, s, s); }
    const c = document.createElement('canvas'); c.width = Math.ceil(w / 2); c.height = Math.ceil(h / 2); const b = c.getContext('2d'); b.imageSmoothingQuality = 'high'; b.drawImage(haze, 0, 0, c.width, c.height);
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.drawImage(c, 0, 0, w, h); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(0,0,0,.38)'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
    haze.hidden = false; wrap.classList.add('soft');
  }
  function sharpen() { if (haze.hidden) return; haze.hidden = true; wrap.classList.remove('soft'); void wrap.offsetWidth; }
  async function lift(it) {
    const p = place(it.spot), [x, y] = center(), turn = (it.spot * 37 % 9) - 4; out = it; it.el.classList.add('away'); it.hero = hero(it); lens(it, true);
    $('home').classList.add('focused'); stage.hidden = false; words(it); Lights.tint(it.canvas || it.thumb);
    await run(it.hero, [{ transform: pose(it, p.x, p.y, T.small, turn) }, { transform: pose(it, (p.x * 2 + x) / 3, Math.max(p.y, y) + 26, T.small * 1.7, turn * -2.4), offset: .34 }, { transform: pose(it, x, y, T.big, 0) }], 820, 'cubic-bezier(.45,.05,.2,1)');
    if (out === it) it.hero.classList.add('sway');
  }
  async function hang(it) {
    sharpen();
    if (!it.hero) it.hero = hero(it); const p = place(it.spot), [x, y] = center(), turn = (it.spot * 37 % 9) - 4, h = it.hero; it.hero = null; if (out === it) out = null; h.classList.remove('sway'); lens(it, false);
    await run(h, [{ transform: pose(it, x, y, T.big, 0) }, { transform: pose(it, (x + p.x * 2) / 3, (y + p.y * 2) / 3 + 22, T.small * 1.5, turn * 3), offset: .62 }, { transform: pose(it, p.x, p.y, T.small, turn) }], 720, 'cubic-bezier(.5,0,.25,1)');
    h.remove(); it.el.classList.remove('away'); if (!calm.matches) { ripple = { x: p.x, y: p.y, t: performance.now() }; it.el.classList.remove('home'); void it.el.offsetWidth; it.el.classList.add('home'); } kick();
  }
  function words(it) {
    $('trip').textContent = it.name; $('when').textContent = it.when || ''; $('openAlbum').dataset.id = it.id; $('playReel').hidden = !it.reel; $('openAlbum').className = it.reel ? 'second' : 'glass main'; $('openAlbum').textContent = it.reel ? 'See the photos' : 'Open the photos'; $('says').classList.remove('on'); void $('says').offsetWidth; $('says').classList.add('on');
    $('prev').hidden = $('next').hidden = items.length < 2; Room.hold(it);
  }
  // One move at a time; taps during a move wait their turn, and only the latest counts.
  let want = 0; const queue = f => { const me = ++want; return busy = busy.then(() => me === want ? f() : null); };
  const focus = it => queue(async () => {
    if (out === it) return;
    if (out) { $('says').classList.remove('on'); const back = hang(out); await new Promise(r => setTimeout(r, calm.matches ? 0 : 430)); await Promise.all([back, lift(it)]); }
    else await lift(it);
  });
  const rest = () => { Room.hold(null); $('home').classList.remove('focused'); $('says').classList.remove('on'); };
  const close = () => queue(async () => { if (!out) return; const it = out; rest(); await hang(it); if (!out) { stage.hidden = true; Lights.tint(null); it.el.focus({ preventScroll: true }); } });
  const step = d => { if (!out) return; const L = [...items].sort((a, b) => a.spot - b.spot), i = L.findIndex(x => x.id === out.id); focus(L[(i + d + L.length) % L.length]); };
  // Arrive already holding an ornament (from the scanner, an album, or just made), then hang it where it belongs.
  const land = it => queue(async () => {
    if (!it || !it.el) return; if (out && out !== it) { const o = out; out = null; if (o.hero) o.hero.remove(); o.hero = null; o.el.classList.remove('away'); }
    out = it; it.el.classList.add('away'); if (!it.hero) it.hero = hero(it); it.hero.style.transform = pose(it, ...center(), T.big, 0); stage.hidden = false; lens(it, true); $('home').classList.add('focused'); words(it); Lights.tint(it.canvas || it.thumb);
    await new Promise(r => setTimeout(r, calm.matches ? 0 : 750)); rest(); await hang(it); if (!out) { stage.hidden = true; Lights.tint(null); }
  });
  // Arrive holding an ornament and keep holding it (after a reel). Says where on the screen it sits.
  const hold = it => queue(async () => { out = it; it.el.classList.add('away'); it.hero = hero(it); it.hero.style.transform = pose(it, ...center(), T.big, 0); stage.hidden = false; lens(it, true); soften(it); $('home').classList.add('focused'); words(it); Lights.tint(it.canvas || it.thumb); return seat(it); });
  const seat = it => { const r = stage.getBoundingClientRect(), [x, y] = center(); return { x: r.left + x, y: r.top + y, w: T.big * scaleOf(it, T.big), cx: it.cx ?? .5, cy: it.cy ?? .5 }; };
  const sway = it => { if (out === it && it.hero) it.hero.classList.add('sway'); };
  function reset() { want++; sharpen(); if (out) { if (out.hero) out.hero.remove(); out.hero = null; if (out.el) out.el.classList.remove('away'); out = null; } $('heroes').replaceChildren(); rest(); stage.hidden = true; wrap.classList.remove('near'); }

  let sx = 0, sy = 0, st = 0;
  stage.addEventListener('pointerdown', e => { sx = e.clientX; sy = e.clientY; st = performance.now(); });
  stage.addEventListener('pointerup', e => {
    if (e.target.closest('button,a') || !st) return; st = 0; const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1); else if (dy > 45 || Math.hypot(dx, dy) < 9) close();
  });
  $('prev').onclick = () => step(-1); $('next').onclick = () => step(1); $('putBack').onclick = close;
  document.addEventListener('keydown', e => { if (!out || $('home').hidden) return; if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if ($('home').hidden || (W === wrap.clientWidth && Math.abs(H - wrap.clientHeight) < 2)) return; reset(); set(items); }, 200); });
  document.addEventListener('visibilitychange', kick);
  const api = { set, focus, close, land, hold, sway, reset, freeSpot, play(v) { on = v; Room.play(v); kick(); }, find: id => items.find(i => i.id === id), get out() { return out; }, get drawn() { return busy; } };
  return api;
})();

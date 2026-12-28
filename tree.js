// The home page: a lit tree where every ornament has its own branch, for good.
const Tree = (() => {
  const $ = i => document.getElementById(i), calm = matchMedia('(prefers-reduced-motion: reduce)'), TAU = Math.PI * 2;
  const wrap = $('grove'), fir = $('fir'), tw = $('twinkle'), box = $('tree'), stage = $('focus');
  let W = 0, H = 0, T, items = [], out = null, busy = Promise.resolve(), raf = 0, last = 0, lamps = [], ripple = null, moving = 0, on = true;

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
    const top = 104, h = H - top - 118; T = { x: W / 2, top, h, half: Math.min(W * .49, h * .46) };
    T.small = Math.max(46, Math.min(82, T.half * (items.length > 12 ? .33 : .42))); T.big = Math.min(W * .74, H * .4);
    return true;
  }

  /* Painting the fir once; only the lamps animate */
  function paint() {
    const D = Math.min(2, devicePixelRatio || 1), g = fir.getContext('2d'); fir.width = W * D; fir.height = H * D; tw.width = W * D; tw.height = H * D; g.scale(D, D);
    let s = 11; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
    const glow = g.createRadialGradient(T.x, T.top + T.h * .6, 0, T.x, T.top + T.h * .6, T.h * .75); glow.addColorStop(0, 'rgba(255,190,100,.2)'); glow.addColorStop(1, 'rgba(255,190,100,0)'); g.fillStyle = glow; g.fillRect(0, 0, W, H);
    g.fillStyle = '#2a180d'; g.fillRect(T.x - T.half * .06, T.top + T.h * .9, T.half * .12, T.h * .2);
    // a dark core so the room never shows through the middle
    g.fillStyle = '#06140d'; g.beginPath(); g.moveTo(T.x, T.top + 6); for (let v = .04; v <= 1; v += .04) g.lineTo(T.x + halfAt(v) * (.5 + rnd() * .12), T.top + v * T.h); for (let v = 1; v >= .04; v -= .04) g.lineTo(T.x - halfAt(v) * (.5 + rnd() * .12), T.top + v * T.h); g.fill();
    const rows = 30;
    for (let r = rows; r >= 0; r--) { // lower boughs first: upper ones overlap them
      const v = r / rows, y0 = T.top + v * T.h * .97, w = halfAt(v) * 1.02 + 4, n = 9 + Math.round(v * 21), list = Array.from({ length: n }, (_, i) => (i + .5) / n * 2 - 1 + (rnd() - .5) * .16).sort((a, b) => Math.abs(b) - Math.abs(a));
      for (const d of list) { // sides first, then the ones reaching toward you
        const front = 1 - Math.abs(d), len = w * (.8 + rnd() * .28), droop = (12 + v * 26) * (.55 + front * .8), seg = 15 + v * 12 | 0, tone = rnd();
        for (let k = 0; k <= seg; k++) {
          const f = k / seg, px = T.x + d * len * f, py = y0 - 7 * Math.sin(f * 3) + droop * f * f, lit = f * f, l = (13 - f * 5) * (.55 + v * .5) * (.7 + rnd() * .5);
          for (const side of [-1, 1]) {
            const a = Math.atan2(droop * 2 * f, d * len || .01) + side * (.55 + rnd() * .45);
            g.strokeStyle = `hsl(${138 + tone * 22 - lit * 14} ${34 + tone * 14}% ${5 + lit * (11 + front * 9) + rnd() * 6}%)`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l + 2.5); g.stroke();
          }
        }
      }
    }
    // strings of lights, wound around: only the front half shows
    lamps = []; const turns = 7;
    for (let i = 0; i < 150; i++) { const v = .05 + i / 150 * .93, a = v * turns * TAU; if (Math.cos(a) < -.12) continue; const x = T.x + Math.sin(a) * halfAt(v) * .9, y = T.top + v * T.h + Math.cos(a) * (6 + v * 13); lamps.push({ x, y, p: rnd() * 6.3, s: .5 + rnd() * 1.1, c: [[255, 196, 110], [255, 214, 150], [255, 170, 84]][i % 3] }); }
  }
  let sprite = {}; const lamp = c => sprite[c] ||= (() => { const a = document.createElement('canvas'); a.width = a.height = 64; const g = a.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, '#fff8e6'); q.addColorStop(.12, `rgba(${c},.95)`); q.addColorStop(.36, `rgba(${c},.28)`); q.addColorStop(1, `rgba(${c},0)`); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return a; })();
  function shine(t) {
    const D = tw.width / W, g = tw.getContext('2d'); g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
    const age = ripple ? (t - ripple.t) / 1000 : 9; if (age > 1.6) ripple = null;
    for (const l of lamps) {
      let b = calm.matches ? .8 : .62 + .3 * Math.sin(t / 1000 * l.s + l.p);
      if (ripple) { const d = Math.hypot(l.x - ripple.x, l.y - ripple.y) / 300; b += 1.1 * Math.exp(-((age - d) ** 2) / .012) * (1 - age / 1.6); } // the lights answer when an ornament comes home
      const r = 11 + b * 5; g.globalAlpha = Math.min(1, b); g.drawImage(lamp(l.c), l.x - r, l.y - r, r * 2, r * 2);
    }
    const r = 46 + (calm.matches ? 0 : Math.sin(t / 900) * 4); g.globalAlpha = .95; g.drawImage(lamp([255, 214, 130]), T.x - r, T.top - 2 - r, r * 2, r * 2);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = '#fff2cc'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, q = i % 2 ? 6 : 15; g.lineTo(T.x + Math.cos(a) * q, T.top - 2 + Math.sin(a) * q); } g.fill();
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
    if (!layout()) return; paint(); kick();
    const arts = await Promise.all(items.map(it => artOf(it).catch(() => 'icon-512.png'))); if (me !== round) return;
    box.replaceChildren(...items.map((it, i) => {
      const li = document.createElement('li'), b = document.createElement('button'), p = place(it.spot), e = make(it, arts[i]);
      b.type = 'button'; b.setAttribute('aria-label', it.name + (it.when ? ', ' + it.when : '')); b.className = 'orn'; b.style.cssText = `left:${p.x}px;top:${p.y}px;width:${T.small}px;height:${T.small}px`;
      e.style.width = e.style.height = T.big + 'px'; e.style.transform = pose(it, T.small / 2, T.small / 2, T.small, (it.spot * 37 % 9) - 4); b.append(e); b.onclick = () => focus(it); it.el = b; li.append(b); return li;
    }));
    if (out) { const now = items.find(i => i.id === out.id); if (now) { now.el.classList.add('away'); out = now; } }
  }

  /* Coming forward and going home */
  const run = (el, frames, ms, ease) => { moving++; kick(); const a = el.animate(frames, { duration: calm.matches ? 1 : ms, easing: ease, fill: 'both' }); return a.finished.catch(() => {}).then(() => { moving--; kick(); }); };
  const center = () => [W / 2, H * .36];
  function lens(it, inward) { // the whole tree leans toward the branch, then settles back
    const p = place(it.spot); wrap.style.transformOrigin = `${p.x}px ${p.y}px`; wrap.classList.toggle('near', inward);
  }
  function hero(it) { stage.querySelectorAll('.art').forEach(e => e.dataset.id === it.id && e.remove()); const e = make(it, it.src); e.dataset.id = it.id; e.style.width = e.style.height = T.big + 'px'; $('heroes').append(e); return e; }
  async function lift(it) {
    const p = place(it.spot), [x, y] = center(), turn = (it.spot * 37 % 9) - 4; out = it; it.el.classList.add('away'); it.hero = hero(it); lens(it, true);
    $('home').classList.add('focused'); stage.hidden = false; words(it); Lights.tint(it.canvas || it.thumb);
    await run(it.hero, [{ transform: pose(it, p.x, p.y, T.small, turn) }, { transform: pose(it, (p.x * 2 + x) / 3, Math.max(p.y, y) + 26, T.small * 1.7, turn * -2.4), offset: .34 }, { transform: pose(it, x, y, T.big, 0) }], 820, 'cubic-bezier(.45,.05,.2,1)');
    if (out === it) it.hero.classList.add('sway');
  }
  async function hang(it) {
    if (!it.hero) it.hero = hero(it); const p = place(it.spot), [x, y] = center(), turn = (it.spot * 37 % 9) - 4, h = it.hero; it.hero = null; if (out === it) out = null; h.classList.remove('sway'); lens(it, false);
    await run(h, [{ transform: pose(it, x, y, T.big, 0) }, { transform: pose(it, (x + p.x * 2) / 3, (y + p.y * 2) / 3 + 22, T.small * 1.5, turn * 3), offset: .62 }, { transform: pose(it, p.x, p.y, T.small, turn) }], 720, 'cubic-bezier(.5,0,.25,1)');
    h.remove(); it.el.classList.remove('away'); if (!calm.matches) { ripple = { x: p.x, y: p.y, t: performance.now() }; it.el.classList.remove('home'); void it.el.offsetWidth; it.el.classList.add('home'); } kick();
  }
  function words(it) {
    $('trip').textContent = it.name; $('when').textContent = it.when || ''; $('openAlbum').dataset.id = it.id; $('playReel').hidden = !it.reel; $('openAlbum').className = it.reel ? 'second' : 'glass main'; $('openAlbum').textContent = it.reel ? 'See the photos' : 'Open the photos'; $('addOrn').hidden = !(it.tag && Store.canSave); if (it.tag) $('when').textContent = (it.when ? it.when + '. ' : '') + 'Waiting for its ornament'; $('says').classList.remove('on'); void $('says').offsetWidth; $('says').classList.add('on');
    $('prev').hidden = $('next').hidden = items.length < 2;
  }
  // One move at a time; taps during a move wait their turn, and only the latest counts.
  let want = 0; const queue = f => { const me = ++want; return busy = busy.then(() => me === want ? f() : null); };
  const focus = it => queue(async () => {
    if (out === it) return;
    if (out) { $('says').classList.remove('on'); const back = hang(out); await new Promise(r => setTimeout(r, calm.matches ? 0 : 430)); await Promise.all([back, lift(it)]); }
    else await lift(it);
  });
  const rest = () => { $('home').classList.remove('focused'); $('says').classList.remove('on'); };
  const close = () => queue(async () => { if (!out) return; const it = out; rest(); await hang(it); if (!out) { stage.hidden = true; Lights.tint(null); it.el.focus({ preventScroll: true }); } });
  const step = d => { if (!out) return; const L = [...items].sort((a, b) => a.spot - b.spot), i = L.findIndex(x => x.id === out.id); focus(L[(i + d + L.length) % L.length]); };
  // Arrive already holding an ornament (from the scanner, an album, or just made), then hang it where it belongs.
  const land = it => queue(async () => {
    if (!it || !it.el) return; if (out && out !== it) { const o = out; out = null; if (o.hero) o.hero.remove(); o.hero = null; o.el.classList.remove('away'); }
    out = it; it.el.classList.add('away'); if (!it.hero) it.hero = hero(it); it.hero.style.transform = pose(it, ...center(), T.big, 0); stage.hidden = false; lens(it, true); $('home').classList.add('focused'); words(it); Lights.tint(it.canvas || it.thumb);
    await new Promise(r => setTimeout(r, calm.matches ? 0 : 750)); rest(); await hang(it); if (!out) { stage.hidden = true; Lights.tint(null); }
  });
  function reset() { want++; if (out) { if (out.hero) out.hero.remove(); out.hero = null; if (out.el) out.el.classList.remove('away'); out = null; } $('heroes').replaceChildren(); rest(); stage.hidden = true; wrap.classList.remove('near'); }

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
  return { set, focus, close, land, reset, freeSpot, play(v) { on = v; kick(); }, find: id => items.find(i => i.id === id), get out() { return out; }, get drawn() { return busy; } };
})();

// Out-of-focus tree lights behind everything. Each ornament lends the room its own colors.
const Lights = (() => {
  const cv = document.getElementById('lights'), cx = cv.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const HOME = [[255, 190, 92], [255, 122, 74], [255, 220, 160], [120, 214, 160], [214, 60, 58]];
  let W, H, dots = [], sprites = [], colors = HOME.map(c => [...c]), goal = HOME, on = true, last = 0, raf = 0, ticket = 0, stale = 0, dive = 0, rest = false;

  function sprite([r, g, b], i) {
    const s = sprites[i] ||= Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), c = s.getContext('2d');
    c.clearRect(0, 0, 128, 128);
    const q = c.createRadialGradient(64, 64, 0, 64, 64, 62), k = a => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
    // a real lens gives a soft disc with a slightly brighter rim
    q.addColorStop(0, k(.34)); q.addColorStop(.72, k(.42)); q.addColorStop(.88, k(.72)); q.addColorStop(.95, k(.4)); q.addColorStop(1, k(0));
    c.fillStyle = q; c.fillRect(0, 0, 128, 128);
  }
  function size() {
    W = cv.width = Math.round(innerWidth * .75); H = cv.height = Math.round(innerHeight * .75);
    const n = Math.round(Math.min(64, 26 + W * H / 9000));
    let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    dots = Array.from({ length: n }, () => {
      const y = rnd(), spread = .16 + y * .62; // gathered into the shape of a tree
      const depth = rnd();
      return { x: .5 + (rnd() + rnd() - 1) * spread, y: y * 1.05, r: (10 + depth * depth * 58) * W / 390 * (W > 700 ? .5 : 1.1), c: Math.floor(rnd() * 5), a: .16 + rnd() * .5 * (1.1 - depth * .7), p: rnd() * 6.3, s: .25 + rnd() * .7 };
    });
    draw(performance.now());
  }
  function draw(t) {
    cx.globalCompositeOperation = 'source-over'; cx.globalAlpha = 1;
    cx.fillStyle = '#07140f'; cx.fillRect(0, 0, W, H);
    const [r, g, b] = colors[0], q = cx.createRadialGradient(W / 2, H * .42, 0, W / 2, H * .42, H * .62);
    q.addColorStop(0, `rgba(${r | 0},${g | 0},${b | 0},.34)`); q.addColorStop(1, `rgba(${r | 0},${g | 0},${b | 0},0)`);
    cx.fillStyle = q; cx.fillRect(0, 0, W, H);
    cx.globalCompositeOperation = 'lighter';
    const z = dive ? 1 + ((performance.now() - dive) / 900) ** 2 * 4.5 : 1; // flying through the lights
    for (const d of dots) {
      const w = still.matches ? 1 : .72 + .28 * Math.sin(t / 1000 * d.s + d.p);
      cx.globalAlpha = d.a * w;
      const x = d.x * W + (still.matches ? 0 : Math.sin(t / 4200 * d.s + d.p) * 7), y = d.y * H, r = d.r * (1 + (z - 1) * .7), X = W / 2 + (x - W / 2) * z, Y = H * .42 + (y - H * .42) * z;
      if (X < -r || X > W + r || Y < -r || Y > H + r) continue;
      cx.drawImage(sprites[d.c], X - r, Y - r, r * 2, r * 2);
    }
  }
  function mix(k) {
    let moved = false;
    colors = colors.map((c, i) => c.map((v, j) => { const n = v + (goal[i][j] - v) * k; if (Math.abs(goal[i][j] - v) > 1) moved = true; return n; }));
    if (moved) colors.forEach(sprite);
    return moved;
  }
  function frame(t) {
    raf = 0; if (!on || rest || document.hidden) return;
    if (t - last > 32) { last = t; mix(.07); draw(t); }
    raf = requestAnimationFrame(frame);
  }
  const kick = () => { if (!raf && on && !rest && !still.matches) raf = requestAnimationFrame(frame); };
  function palette(img) {
    const c = document.createElement('canvas'); c.width = c.height = 24;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, 24, 24);
    const d = x.getImageData(0, 0, 24, 24).data, bins = {};
    for (let py = 4; py < 20; py++) for (let px = 4; px < 20; px++) { // the ornament, not the branches at the edge
      if (d[(py * 24 + px) * 4 + 3] < 140) continue;
      const i = (py * 24 + px) * 4, r = d[i], g = d[i + 1], b = d[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b);
      if (hi < 40) continue;
      const h = hi === lo ? 0 : hi === r ? ((g - b) / (hi - lo) + 6) % 6 : hi === g ? (b - r) / (hi - lo) + 2 : (r - g) / (hi - lo) + 4;
      const o = bins[Math.floor(h * 2)] ||= { n: 0, r: 0, g: 0, b: 0 }, w = .15 + (hi - lo) / hi;
      o.n += w; o.r += r * w; o.g += g * w; o.b += b * w;
    }
    const top = Object.values(bins).sort((a, b) => b.n - a.n).slice(0, 3).map(o => {
      const c = [o.r / o.n, o.g / o.n, o.b / o.n], k = 235 / Math.max(...c); return c.map(v => v * k);
    });
    if (!top.length) return HOME;
    const at = i => top[i % top.length];
    return [at(0), at(1), HOME[2], at(2), HOME[0]]; // two bulbs always stay warm white
  }
  function tint(src) {
    if (src && src.getContext) { ++ticket; goal = palette(src); if (still.matches) { mix(1); draw(0); } else kick(); return goal; }
    const me = ++ticket, go = g => { goal = g; if (still.matches) { mix(1); draw(0); } else kick(); };
    if (!src || !src.startsWith('data:')) return go(HOME);
    const im = new Image(); im.onload = () => { if (me === ticket) go(palette(im)); }; im.src = src;
  }
  return {
    start() { colors.forEach(sprite); size(); kick(); addEventListener('resize', () => { clearTimeout(stale); stale = setTimeout(size, 150); }); document.addEventListener('visibilitychange', kick); },
    dive() { if (!still.matches) dive = performance.now(); },
    rest(v) { rest = v; kick(); }, // hold still while something bigger moves
    play(v) { on = v; rest = false; dive = 0; cv.hidden = !v; kick(); }, tint
  };
})();

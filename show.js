// One string of lights does everything: it marks the middle, hugs the ornament, then unwinds into a garland of photos.
const Show = (() => {
  const cv = document.getElementById('fx'), x = cv.getContext('2d'), N = 34, TAU = Math.PI * 2;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k;
  const ss = (a, b, t) => { const k = cl((t - a) / (b - a)); return k * k * k * (k * (k * 6 - 15) + 10); };
  const back = (a, b, t) => { const k = cl((t - a) / (b - a)); return k === 0 ? 0 : k === 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2; };
  const WARM = [[255, 190, 92], [255, 214, 150], [255, 170, 80]];
  let W, H, D, R, raf = 0, last = 0, clock = 0, target = null, near = 0, held = null, lit = 0, litGoal = 0, scene = null, pal = WARM, on = false;

  const glows = {};
  function glow(c) {
    const key = c.map(v => v | 0).join(); if (glows[key]) return glows[key];
    const a = document.createElement('canvas'); a.width = a.height = 64; const g = a.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    q.addColorStop(0, `rgba(${key},1)`); q.addColorStop(.3, `rgba(${key},.5)`); q.addColorStop(1, `rgba(${key},0)`); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return glows[key] = a;
  }
  function size() {
    W = cv.clientWidth; H = cv.clientHeight; D = Math.min(2, devicePixelRatio || 1); cv.width = W * D; cv.height = H * D;
    const r = document.getElementById('ring').getBoundingClientRect(); R = { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2, left: r.left, top: r.top, w: r.width };
  }
  const slack = i => { const a = i / N * TAU - Math.PI / 2, r = R.r * (1.02 + .03 * Math.sin(a * 3 + clock * 1.6) + .02 * Math.sin(a * 5 - clock * 1.1)); return [R.x + Math.cos(a) * r, R.y + Math.sin(a) * r]; };
  const toScreen = p => [R.left + p[0] * R.w, R.top + p[1] * R.w];

  function wire(pts, open, a) {
    x.globalAlpha = a; x.strokeStyle = 'rgba(38,64,48,.95)'; x.lineWidth = 2.4; x.lineJoin = 'round'; x.beginPath();
    const seg = (p, q) => x.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    if (!open) { const l = pts[N - 1]; x.moveTo((l[0] + pts[0][0]) / 2, (l[1] + pts[0][1]) / 2); for (let i = 0; i < N; i++) seg(pts[i], pts[(i + 1) % N]); }
    else { x.moveTo(...pts[0]); for (let i = 1; i < N - 1; i++) seg(pts[i], pts[i + 1]); x.lineTo(...pts[N - 1]); }
    x.stroke();
  }
  function bulbs(pts, level, spark, a) {
    for (let i = 0; i < N; i++) {
      const o = cl(level * N - i), hot = spark > 0 && spark < N * 1.7 ? Math.exp(-(((spark - i + N * 2) % N) ** 2) / 9) : 0, b = o * (.8 + .2 * Math.sin(clock * 3 + i * 1.9)) + hot, [X, Y] = pts[i], r = 16 + hot * 20;
      x.globalCompositeOperation = 'lighter'; x.globalAlpha = a * cl(b * .75); x.drawImage(glow(pal[i % pal.length]), X - r, Y - r, r * 2, r * 2); x.globalCompositeOperation = 'source-over';
      x.globalAlpha = a; x.fillStyle = o > .5 ? '#fff6df' : 'rgba(225,235,228,.6)'; x.beginPath(); x.arc(X, Y, 3.6 + hot * 1.6, 0, TAU); x.fill();
    }
    x.globalAlpha = 1;
  }
  function frame(now) {
    raf = 0; if (!on) return;
    const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; clock += dt;
    x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, W, H);
    if (scene) (scene.film ? film : play)(scene, scene.t += dt); else {
      near += ((target ? 1 : 0) - near) * Math.min(1, dt * 5); lit += (litGoal - lit) * Math.min(1, dt * 7);
      if (target) held = held ? held.map((p, i) => [mix(p[0], target[i][0], Math.min(1, dt * 9)), mix(p[1], target[i][1], Math.min(1, dt * 9))]) : target;
      if (!target && near < .02) held = null;
      const k = near * near * (3 - 2 * near), pts = Array.from({ length: N }, (_, i) => { const s = slack(i); if (!held) return s; const g = toScreen(held[i]); return [mix(s[0], g[0], k), mix(s[1], g[1], k)]; });
      wire(pts, false, 1); bulbs(pts, lit, 0, 1);
    }
    if (on) raf = requestAnimationFrame(frame);
  }

  /* A trip with a reel: the string opens out into a frame of lights, the reel plays inside it,
     the bulbs count its progress, and at the end the frame unwinds into the garland. */
  const edge = i => { // evenly spaced around the screen, from the top middle
    const m = 9, w = W - 2 * m, h = H - 2 * m, d = ((i / N) * 2 * (w + h) + w / 2) % (2 * (w + h));
    return d < w ? [m + d, m] : d < w + h ? [m + w, m + d - w] : d < 2 * w + h ? [m + w - (d - w - h), m + h] : [m, m + h - (d - 2 * w - h)];
  };
  function film(s, t) {
    const cx = W / 2, S0 = s.box[2], fit = Math.min(W * .74, H * .4) / (s.size * S0), lift = s.lifted ? 1 : ss(.1, 1, t), k = mix(1, fit, lift);
    const ox = mix(s.box[0] + s.cx * S0, cx, lift), oy = mix(s.box[1] + s.cy * S0, H * .36, lift), open = ss(s.lifted ? .1 : 1.1, s.lifted ? 1 : 2, t);
    if (open >= 1 && !s.framed) { s.framed = true; s.ready(); }
    s.dim = cl((s.dim || 0) + (s.rolling ? 1 : -1) * (t - (s.was || t)) * 1.8); s.was = t; const a = 1 - s.dim, e = s.endAt ? t - s.endAt : 0, un = s.endAt ? ss(.1, 1.1, e) : 0;
    if (a > .02 && !s.endAt) {
      x.save(); x.globalAlpha = a; x.translate(ox, oy); x.rotate(Math.sin(t * 1.9) * .025 * lift);
      const q = x.createRadialGradient(0, 0, 0, 0, 0, s.size * S0 * k * .95); q.addColorStop(0, `rgba(${pal[1].map(v => v | 0)},${.4 * lift})`); q.addColorStop(1, `rgba(${pal[1].map(v => v | 0)},0)`); x.fillStyle = q; x.fillRect(-W, -H, W * 2, H * 2);
      const tx = (s.top[0] - s.cx) * S0 * k, ty = (s.top[1] - s.cy) * S0 * k; x.strokeStyle = `rgba(255,226,170,${.85 * lift})`; x.lineWidth = 1.4; x.beginPath(); x.moveTo(tx, ty + 3); x.lineTo(tx * .4, -oy - 20); x.stroke();
      x.drawImage(s.art, -s.cx * S0 * k, -s.cy * S0 * k, S0 * k, S0 * k); x.restore();
    }
    const G = s.pics.length > 0, row1 = H * .2, row2 = H * .45, sag = H * .035, pts = [];
    for (let i = 0; i < N; i++) {
      const f = edge(i); let X = mix(ox + (s.loop[i][0] - s.cx) * S0 * k, f[0], open), Y = mix(oy + (s.loop[i][1] - s.cy) * S0 * k, f[1], open);
      if (un) { const g = ss(.1 + i * .014, .9 + i * .014, e), u = i / (N - 1), r = u < .5 ? 0 : 1, v = r ? 1 - (u - .5) * 2 : u * 2; X = mix(X, mix(-14, W + 14, v), g); Y = mix(Y, (r ? row2 : row1) + Math.sin(v * Math.PI) * sag, g); }
      pts.push([X, Y]);
    }
    const level = s.endAt || !s.framed ? 1 : s.level(); wire(pts, e > .1, 1 - .45 * s.dim * (s.endAt ? 0 : 1)); bulbs(pts, level, t / .85 * N * 1.5, 1);
    if (G && s.endAt) garland(s.pics, e - .8, row1, row2, sag);
    if (!s.rolling && !s.endAt) s.words({ y: H * .36 + s.size * S0 * fit / 2 + 34, scale: 1, dark: false });
  }
  function garland(pics, t, row1, row2, sag) {
    const n1 = Math.ceil(pics.length * .6);
    pics.forEach((im, i) => {
      const r = i < n1 ? 0 : 1, m = r ? pics.length - n1 : n1, v = (r ? i - n1 + .5 : i + .5) / m, s0 = (r ? .5 : 0) + v * .3, e = cl((t - s0) / .4); if (e <= 0) return;
      const w = Math.min(W * .28, H * .15) * (m < 3 ? 1.2 : 1), h = w * 1.1; x.save(); x.globalAlpha = cl(e * 3); x.translate(v * W, (r ? row2 : row1) + Math.sin(v * Math.PI) * sag + 6);
      x.rotate(Math.sin((t - s0) * 7) * .34 * Math.exp(-(t - s0) * 1.8) + Math.sin(clock * 1.2 + i) * .02); x.scale(1, mix(.1, 1, cl(back(s0, s0 + .5, t), 0, 1.2)));
      x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 18; x.shadowOffsetY = 8; x.fillStyle = '#fbf6ea'; x.fillRect(-w / 2, 0, w, h); x.shadowColor = 'transparent';
      const iw = w - 10, ih = h - 19, ar = iw / ih, P = im.width, Q = im.height, sw = Math.min(P, Q * ar), sh = Math.min(Q, P / ar); x.drawImage(im, (P - sw) / 2, (Q - sh) / 2, sw, sh, -iw / 2, 5, iw, ih); x.fillStyle = '#c8933e'; x.fillRect(-4, -7, 8, 15); x.restore();
    });
  }

  /* After the match. s: { art, loop, top, box:[left,top,width], pics, go } */
  function play(s, t) {
    const cx = W / 2, S0 = s.box[2], fit = Math.min(W * .74, H * .4) / (s.size * S0), small = Math.min(W * .4, H * .17) / (s.size * S0);
    const lift = ss(.1, 1, t), pics = s.pics, G = pics.length > 0;
    const un = G ? ss(1.15, 2.1, t) : 0, alb = G ? ss(3.7, 4.5, t) : 0, out = G ? 0 : ss(1.7, 2.5, t);
    const k = mix(mix(1, fit, lift), small, un), sx = s.box[0] + s.cx * S0, sy = s.box[1] + s.cy * S0;
    const ox = mix(sx, cx, lift), oy = mix(mix(mix(sy, H * .33, lift), H * .14, un), -H * .25, alb);
    // room glow and ornament on its thread
    const sway = un > 0 ? Math.sin((t - 1.15) * 3.4) * .09 * Math.exp(-(t - 1.15) * .9) : 0, a = 1 - ss(3.9, 4.3, t) * (G ? 1 : 0);
    x.save(); x.globalAlpha = a; x.translate(ox, oy); x.rotate(sway);
    const q = x.createRadialGradient(0, 0, 0, 0, 0, s.size * S0 * k * .95); q.addColorStop(0, `rgba(${pal[1].map(v => v | 0)},${.4 * lift})`); q.addColorStop(1, `rgba(${pal[1].map(v => v | 0)},0)`); x.fillStyle = q; x.fillRect(-W, -H, W * 2, H * 2);
    const tx = (s.top[0] - s.cx) * S0 * k, ty = (s.top[1] - s.cy) * S0 * k;
    x.strokeStyle = `rgba(255,226,170,${.85 * lift})`; x.lineWidth = 1.4; x.beginPath(); x.moveTo(tx, ty + 3); x.lineTo(tx * .4, -oy - 20); x.stroke();
    x.drawImage(s.art, -s.cx * S0 * k, -s.cy * S0 * k, S0 * k, S0 * k); x.restore();
    // the string
    const puff = 1 + .06 * Math.sin(cl(t / .8) * Math.PI), row1 = H * .43, row2 = H * .665, sag = H * .04, pts = [];
    for (let i = 0; i < N; i++) {
      let X = ox + (s.loop[i][0] - s.cx) * S0 * k * puff, Y = oy + (s.loop[i][1] - s.cy) * S0 * k * puff;
      const g = G ? ss(1.15 + i * .02, 1.95 + i * .02, t) : 0;
      if (g > 0) { const u = i / (N - 1), r = u < .5 ? 0 : 1, v = r ? 1 - (u - .5) * 2 : u * 2; X = mix(X, mix(-14, W + 14, v), g); Y = mix(Y, (r ? row2 : row1) + Math.sin(v * Math.PI) * sag, g) - Math.sin(g * Math.PI) * 46; }
      X = cx + (X - cx) * (1 + out * 2.4); Y = oy + (Y - oy) * (1 + out * 2.4); pts.push([X, Y - alb * H * .7]);
    }
    const vis = 1 - Math.max(ss(3.8, 4.4, t) * (G ? 1 : 0), out); if (vis > 0) { wire(pts, G && t > 1.15, vis); bulbs(pts, 1, t / .85 * N * 1.5, vis); }
    // photos drop from the string, then settle into the album
    if (alb > 0) { x.globalAlpha = ss(3.9, 4.5, t); x.fillStyle = '#f6f3ec'; x.fillRect(0, 0, W, H); x.globalAlpha = 1; }
    const n1 = Math.ceil(pics.length * .6), head = H * .17, gap = 3, hw = (W - gap) / 2;
    pics.forEach((im, i) => {
      const r = i < n1 ? 0 : 1, m = r ? pics.length - n1 : n1, v = (r ? i - n1 + .5 : i + .5) / m, s0 = (r ? 2.35 : 1.75) + v * .3, e = cl((t - s0) / .4); if (e <= 0) return;
      const w0 = Math.min(W * .28, H * .15) * (m < 3 ? 1.2 : 1), h0 = w0 * 1.1, px = v * W, py = (r ? row2 : row1) + Math.sin(v * Math.PI) * sag, drop = back(s0, s0 + .5, t);
      const swing = Math.sin((t - s0) * 7) * .34 * Math.exp(-(t - s0) * 1.8), j = ss(3.7 + i * .05, 4.45 + i * .05, t), hero = H - head - (pics.length > 1 ? hw * .7 * Math.ceil((pics.length - 1) / 2) + gap : 0);
      const aim = i === 0 ? [0, head, W, hero] : [((i - 1) % 2) * (hw + gap), head + hero + gap + ((i - 1) >> 1) * (hw * .7 + gap), hw, hw * .7];
      const w = mix(w0, aim[2], j), h = mix(h0, aim[3], j), X = mix(px, aim[0] + aim[2] / 2, j), Y = mix(py + 6, aim[1], j), b = mix(5, 0, j);
      x.save(); x.globalAlpha = cl(e * 3); x.translate(X, Y); x.rotate(swing * (1 - j)); x.scale(1, mix(.1, 1, cl(drop, 0, 1.2)));
      x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 18 * (1 - j); x.shadowOffsetY = 8; x.fillStyle = '#fbf6ea'; x.fillRect(-w / 2, 0, w, h); x.shadowColor = 'transparent';
      const iw = w - 2 * b, ih = h - 2 * b - mix(9, 0, j), ar = iw / ih, P = im.width, Q = im.height, sw = Math.min(P, Q * ar), sh = Math.min(Q, P / ar);
      x.drawImage(im, (P - sw) / 2, (Q - sh) / 2, sw, sh, -iw / 2, b, iw, ih);
      if (j < 1) { x.globalAlpha *= 1 - j; x.fillStyle = '#c8933e'; x.fillRect(-4, -7, 8, 15); } x.restore();
    });
    s.words({ y: mix(mix(H * .33 + s.size * S0 * fit / 2 + 34, H * .27, un), H * .045, alb), scale: mix(mix(1, .78, un), .7, alb), dark: alb > .5, t });
    if (t > (G ? 4.7 : 2.5)) { const go = s.go; s.go = () => {}; go(); }
  }
  const kick = () => { if (!raf && on) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  // Resolves once the string has closed in on the ornament (or after a second, whichever is first).
  const snug = () => new Promise(done => { const t0 = performance.now(); const look = () => near > .97 || !on || performance.now() - t0 > 1000 ? done() : setTimeout(look, 40); look(); });
  return {
    snug,
    begin() { on = true; scene = null; target = held = null; near = lit = litGoal = 0; pal = WARM; size(); kick(); },
    end() { on = false; scene = null; if (W) x.clearRect(0, 0, W, H); },
    hug(loop) { target = loop; }, light(v) { litGoal = v; }, colors(p) { pal = p; },
    get ring() { return [R.left, R.top, R.w]; },
    roll(v) { if (scene) { scene.rolling = v; if (v) scene.endAt = 0; } }, finale() { if (scene) { scene.rolling = false; scene.dim = 0; scene.endAt = scene.t; } },
    open(s) { scene = { t: 0, ...s }; kick(); }, get calm() { return calm.matches; },
    resize() { if (on) size(); }
  };
})();
addEventListener('resize', () => Show.resize());

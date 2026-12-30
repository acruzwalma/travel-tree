// The end of a reel: its last picture folds down into the ornament's own shape, then becomes the ornament.
const Fold = (() => {
  const cv = document.getElementById('fold'), x = cv.getContext('2d'), N = 34, M = N * 4, mix = (a, b, k) => a + (b - a) * k, cl = v => Math.max(0, Math.min(1, v)), ss = (a, b, t) => { const k = cl((t - a) / (b - a)); return k * k * k * (k * (k * 6 - 15) + 10); };
  const spot = document.createElement('canvas'); spot.width = spot.height = 64; { const g = spot.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,205,120,1)'); q.addColorStop(.3, 'rgba(255,190,92,.5)'); q.addColorStop(1, 'rgba(255,190,92,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }
  const shade = document.createElement('canvas'); shade.width = shade.height = 64; { const g = shade.getContext('2d'), q = g.createRadialGradient(32, 32, 14, 32, 32, 32); q.addColorStop(0, 'rgba(0,0,0,.8)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); } // the shadow, drawn once
  // Keep the newest frame that is not black, because many videos fade out at the end.
  let good = null; const tiny = document.createElement('canvas'); tiny.width = tiny.height = 12; const tg = tiny.getContext('2d', { willReadFrequently: true });
  function sample(v) {
    if (!v.videoWidth) return; try { tg.drawImage(v, 0, 0, 12, 12); const d = tg.getImageData(0, 0, 12, 12).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; if (s / 432 < 26) return; } catch { return; }
    const k = Math.min(1, 1200 / Math.max(v.videoWidth, v.videoHeight)); good ||= document.createElement('canvas'); const w = Math.round(v.videoWidth * k), h = Math.round(v.videoHeight * k); if (good.width !== w || good.height !== h) { good.width = w; good.height = h; } good.getContext('2d').drawImage(v, 0, 0, w, h);
  }
  let W, H, D;
  const around = (r, u) => { const [l, t, w, h] = r, p = 2 * (w + h); let d = (u * p + w / 2) % p; return d < w ? [l + d, t] : d < w + h ? [l + w, t + d - w] : d < 2 * w + h ? [l + w - (d - w - h), t + h] : [l, t + h - (d - 2 * w - h)]; };
  function paint(im, box, seat, loop, t) {
    x.setTransform(D, 0, 0, D, 0, 0); x.clearRect(0, 0, W, H); const k = ss(0, 1.35, t), gone = ss(1.9, 2.8, t), S = seat.w;
    const at = i => { const j = i / 4, a = Math.floor(j) % N, b = (a + 1) % N, f = j % 1; return [seat.x + (mix(loop[a][0], loop[b][0], f) - seat.cx) * S, seat.y + (mix(loop[a][1], loop[b][1], f) - seat.cy) * S]; };
    const pts = Array.from({ length: M }, (_, i) => { const p = around(box, i / M), q = at(i); return [mix(p[0], q[0], k), mix(p[1], q[1], k)]; });
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), l = Math.min(...xs), r = Math.max(...xs), tp = Math.min(...ys), b = Math.max(...ys), z = Math.max((r - l) / im.width, (b - tp) / im.height) * mix(1, 1.04, k);
    if (gone < 1) {
      if (k > .02) { const sw = (r - l) * 1.34, sh = (b - tp) * 1.34; x.globalAlpha = (1 - gone) * .8 * k; x.drawImage(shade, (l + r) / 2 - sw / 2, (tp + b) / 2 - sh / 2 + 20 * k, sw, sh); }
      x.save(); x.globalAlpha = 1 - gone; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.fillStyle = '#07140f'; x.fill(); x.clip();
      x.drawImage(im, (l + r) / 2 - im.width * z / 2, (tp + b) / 2 - im.height * z / 2, im.width * z, im.height * z);
      const R = Math.max(r - l, b - tp), g = x.createRadialGradient((l + r) / 2, (tp + b) / 2, R * .22, (l + r) / 2, (tp + b) / 2, R * .56); g.addColorStop(0, 'rgba(4,12,9,0)'); g.addColorStop(1, `rgba(4,12,9,${.6 * k})`); x.fillStyle = g; x.fillRect(l, tp, r - l, b - tp); // glass: darker at the rim, one soft window reflection
      const hx = l + (r - l) * .32, hy = tp + (b - tp) * .27, h = x.createRadialGradient(hx, hy, 0, hx, hy, R * .2); h.addColorStop(0, `rgba(255,250,235,${.55 * k})`); h.addColorStop(1, 'rgba(255,250,235,0)'); x.fillStyle = h; x.fillRect(l, tp, r - l, b - tp); x.restore();
    }
    const a = 1 - ss(2.0, 2.9, t); if (a <= 0) return;
    const run = (t / 1.1 * N) % N; x.globalAlpha = a; x.strokeStyle = 'rgba(38,64,48,.95)'; x.lineWidth = 2.2; x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); x.stroke();
    for (let i = 0; i < N; i++) { const [X, Y] = pts[i * 4], hot = Math.exp(-(((run - i + N) % N) ** 2) / 8), s = 14 + hot * 20; x.globalCompositeOperation = 'lighter'; x.globalAlpha = a * .85; x.drawImage(spot, X - s, Y - s, s * 2, s * 2); x.globalCompositeOperation = 'source-over'; x.globalAlpha = a; x.fillStyle = '#fff6df'; x.beginPath(); x.arc(X, Y, 3.3 + hot * 1.5, 0, 7); x.fill(); } x.globalAlpha = 1;
  }
  return {
    fresh() { if (good) good.width = good.width && 0; good = null; }, sample, get still() { return good; },
    // Covers the screen with the still right away. Call the result with where the ornament waits underneath.
    cover(im) {
      W = innerWidth; H = innerHeight; D = Math.min(1.75, devicePixelRatio || 1); cv.width = W * D; cv.height = H * D; cv.hidden = false; const f = Math.min(W / im.width, H / im.height), box = [(W - im.width * f) / 2, (H - im.height * f) / 2, im.width * f, im.height * f];
      x.setTransform(D, 0, 0, D, 0, 0); x.drawImage(im, ...box);
      return (seat, loop) => new Promise(done => { let t = 0, was = 0; const go = now => { t += was ? Math.min(.034, Math.max(0, (now - was) / 1000)) : 0; was = now; /* a slow frame waits instead of skipping ahead */ if (t > 2.95) { cv.hidden = true; return done(); } paint(im, box, seat, loop, t); requestAnimationFrame(go); }; requestAnimationFrame(go); });
    },
    drop() { cv.hidden = true; }
  };
})();

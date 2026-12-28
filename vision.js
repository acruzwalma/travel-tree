// Turns a picture into a "fingerprint" on the phone itself. No photo leaves the device.
const Vision = (() => {
  const S = 224, MEAN = [.485, .456, .406], STD = [.229, .224, .225];
  const GAP = .05; // how far ahead of the runner-up a match must be
  let session;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const cx = cv.getContext('2d', { willReadFrequently: true });

  async function init() {
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.wasmPaths = new URL('vendor/', location.href.split('#')[0]).href;
    session = await ort.InferenceSession.create('model/features.onnx', { executionProviders: ['wasm'] });
  }
  // src square: x,y,size in source pixels
  async function embed(src, x, y, size) {
    cx.drawImage(src, x, y, size, size, 0, 0, S, S);
    const d = cx.getImageData(0, 0, S, S).data, n = S * S, f = new Float32Array(3 * n);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) f[c * n + i] = (d[i * 4 + c] / 255 - MEAN[c]) / STD[c];
    const out = await session.run({ input: new ort.Tensor('float32', f, [1, 3, S, S]) });
    const v = Float32Array.from(out[Object.keys(out)[0]].data, a => Math.max(0, a) ** 1.5); // sharpens distinctive features
    let l = 0; for (const a of v) l += a * a; l = Math.sqrt(l) || 1;
    return v.map(a => a / l);
  }
  const pack = v => { let s = ''; const k = 255 / Math.max(...v, 1e-9); for (const a of v) s += String.fromCharCode(Math.round(a * k)); return btoa(s); };
  const unpack = s => { const v = Float32Array.from(atob(s), c => c.charCodeAt(0)); let l = 0; for (const a of v) l += a * a; l = Math.sqrt(l) || 1; return v.map(a => a / l); };
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };

  const best2 = (v, vecs) => { const s = vecs.map(u => dot(v, u)).sort((a, b) => b - a); return (s[0] + (s[1] ?? s[0])) / 2; };
  const rank = (v, items) => items.map(it => ({ it, score: best2(v, it.vec) })).sort((a, b) => b.score - a.score);
  // Each ornament sets its own cutoff: how well does each of its photos match its other photos?
  // Vectors come in pairs per photo (full, zoomed).
  function cutoff(vecs) {
    const s = [];
    for (let i = 0; i + 1 < vecs.length; i += 2) s.push(best2(vecs[i], vecs.filter((_, j) => j < i || j > i + 1)));
    s.sort((a, b) => a - b);
    return Math.min(.88, Math.max(.65, (s[s.length >> 1] || .9) - .05));
  }
  // Is this frame worth keeping? Looks at the last picture passed to embed-size canvas.
  const qc = document.createElement('canvas'); qc.width = qc.height = 160;
  const qx = qc.getContext('2d', { willReadFrequently: true });
  function inspect(src, x, y, size, prev) {
    qx.drawImage(src, x, y, size, size, 0, 0, 160, 160);
    const d = qx.getImageData(0, 0, 160, 160).data, n = 25600, g = new Float32Array(n), inn = new Float32Array(64), out = new Float32Array(64);
    let sum = 0, hot = 0, ni = 0, no = 0;
    for (let i = 0; i < n; i++) {
      const r = d[i * 4], gr = d[i * 4 + 1], b = d[i * 4 + 2], l = .3 * r + .59 * gr + .11 * b, px = i % 160 - 80, py = (i / 160 | 0) - 80, q = px * px + py * py;
      g[i] = l;
      const bin = (r >> 6) * 16 + (gr >> 6) * 4 + (b >> 6);
      if (q < 1600) { inn[bin]++; ni++; sum += l; if (l > 250) hot++; } else if (q > 6400) { out[bin]++; no++; }
    }
    let edge = 0, m = 0, m2 = 0, move = 0;
    for (let yy = 20; yy < 140; yy++) for (let xx = 20; xx < 140; xx++) {
      const i = yy * 160 + xx, e = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - 160] - g[i + 160]; m += e; m2 += e * e;
      if (prev) move += Math.abs(g[i] - prev[i]);
    }
    const k = 14400; edge = m2 / k - (m / k) ** 2;
    let diff = 0; for (let i = 0; i < 64; i++) diff += Math.abs(inn[i] / ni - out[i] / no);
    return { gray: g, light: sum / ni, glare: hot / ni, sharp: edge, move: prev ? move / k : 99, stands: diff / 2 };
  }
  // After the photos: does each one agree with the rest, and is it unlike every other ornament?
  function review(vecs, others) {
    const own = [], out = [];
    for (let i = 0; i + 1 < vecs.length; i += 2) {
      own.push(best2(vecs[i], vecs.filter((_, j) => j < i || j > i + 1)));
      const r = rank(vecs[i], others)[0]; out.push(r ? r : { score: 0 });
    }
    const med = a => [...a].sort((x, y) => x - y)[a.length >> 1], m = med(own);
    const worst = own.indexOf(Math.min(...own));
    const rival = [...out].sort((x, y) => y.score - x.score)[out.length >> 1];
    return { fit: m, odd: own[worst] < m - .14 ? worst : -1, rival: rival && rival.it && m - rival.score < .1 ? rival.it : null };
  }
  return { init, inspect, review, dot, embed, pack, unpack, rank, cutoff, GAP };
})();

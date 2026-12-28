// Finds the edge of the ornament. Runs in the background so the animation stays smooth.
importScripts('vendor/ort.wasm.min.js');
const S = 320, N = 34;
let session;
const ready = (async () => {
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = new URL('vendor/', self.location.href).href;
  session = await ort.InferenceSession.create('model/outline.onnx', { executionProviders: ['wasm'] });
})();
ready.catch(() => {});

onmessage = async ({ data: { id, px } }) => {
  try { await ready; postMessage({ id, ...await trace(px) }); } catch { postMessage({ id, ok: false }); }
};

async function trace(px) {
  const n = S * S, f = new Float32Array(3 * n), M = [.485, .456, .406], D = [.229, .224, .225];
  let top = 1; for (let i = 0; i < n * 4; i++) if (i % 4 < 3 && px[i] > top) top = px[i];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) f[c * n + i] = (px[i * 4 + c] / top - M[c]) / D[c];
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', f, [1, 3, S, S]) });
  const p = out[session.outputNames[0]].data;

  // Keep the biggest connected piece, favoring the one nearest the middle.
  const lab = new Int32Array(n), stack = new Int32Array(n); let best = 0, bestW = 0, k = 0, area = 0;
  for (let s = 0; s < n; s++) {
    if (p[s] < .5 || lab[s]) continue;
    k++; let sp = 0, w = 0, a = 0; stack[sp++] = s; lab[s] = k;
    while (sp) {
      const i = stack[--sp], x = i % S, y = i / S | 0; a++; w += 1 / (1 + ((x - 160) ** 2 + (y - 160) ** 2) / 9000);
      for (const j of [x > 0 ? i - 1 : -1, x < S - 1 ? i + 1 : -1, i - S, i + S]) if (j >= 0 && j < n && !lab[j] && p[j] >= .5) { lab[j] = k; stack[sp++] = j; }
    }
    if (w > bestW) { bestW = w; best = k; area = a; }
  }
  if (!best) return { ok: false };
  const mask = new Uint8ClampedArray(n);
  let x0 = S, x1 = 0, y0 = S, y1 = 0, sure = 0, edge = 0, topX = 160;
  for (let i = 0; i < n; i++) {
    const mine = lab[i] === best, x = i % S, y = i / S | 0;
    // soft edge: include the fringe right beside the piece
    if (mine || (p[i] > .12 && (lab[i - 1] === best || lab[i + 1] === best || lab[i - S] === best || lab[i + S] === best))) mask[i] = Math.min(255, p[i] * 290);
    if (!mine) continue;
    sure += p[i]; if (y < y0) { y0 = y; topX = x; } x0 = Math.min(x0, x); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    if (x < 2 || y < 2 || x > S - 3 || y > S - 3) edge++;
  }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, frac = area / n, score = sure / area;
  const ok = frac > .035 && frac < .82 && score > .8 && edge < S * .35;

  // Rays from the middle to the far edge, widened and smoothed: how a real string would sit.
  const Q = 120, R = [];
  for (let i = 0; i < Q; i++) {
    const a = i / Q * Math.PI * 2 - Math.PI / 2; let r = 12;
    for (let t = 6; t < 230; t += 1.5) { const x = cx + Math.cos(a) * t | 0, y = cy + Math.sin(a) * t | 0; if (x < 0 || y < 0 || x >= S || y >= S) break; if (lab[y * S + x] === best) r = t; }
    R.push(r);
  }
  const at = (A, i) => A[(i + Q) % Q], wide = R.map((_, i) => Math.max(...[-3, -2, -1, 0, 1, 2, 3].map(j => at(R, i + j))));
  const P = wide.map((_, i) => {
    let s = 0, w = 0; for (let j = -5; j <= 5; j++) { const q = 6 - Math.abs(j); s += at(wide, i + j) * q; w += q; }
    const r = Math.max(s / w + 13, R[i] + 9), a = i / Q * Math.PI * 2 - Math.PI / 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  });
  P.push(P[0]);
  const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const loop = []; let q = 1;
  for (let i = 0; i < N; i++) { const want = i / N * L[Q]; while (L[q] < want) q++; const u = (want - L[q - 1]) / (L[q] - L[q - 1]); loop.push([(P[q - 1][0] + (P[q][0] - P[q - 1][0]) * u) / S, (P[q - 1][1] + (P[q][1] - P[q - 1][1]) * u) / S]); }
  return { ok, score, mask, loop, cx: cx / S, cy: cy / S, top: [topX / S, y0 / S], size: Math.max(x1 - x0, y1 - y0) / S };
}

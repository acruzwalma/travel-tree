const Outline = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 320;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  let w = null, busy = false, id = 0; const wait = new Map();
  function start() {
    if (w) return;
    try {
      w = new Worker('outline-worker.js?v=11');
      w.onmessage = ({ data }) => { busy = wait.size > 1; const f = wait.get(data.id); wait.delete(data.id); if (f) f(data); };
      w.onerror = () => { wait.forEach(f => f({ ok: false })); wait.clear(); busy = false; };
    } catch { w = null; }
  }
  // Trace a square of the picture. Gives up quietly after `ms`; the app then uses a plain loop.
  function trace(src, x, y, size, ms = 9000) {
    start(); if (!w) return Promise.resolve({ ok: false });
    cx.drawImage(src, x, y, size, size, 0, 0, 320, 320);
    const px = cx.getImageData(0, 0, 320, 320).data, me = ++id; busy = true;
    return new Promise(done => { wait.set(me, done); setTimeout(() => done({ ok: false, late: true }), ms); w.postMessage({ id: me, px }, [px.buffer]); });
  }
  // Picture + mask = the ornament on its own, off the tree.
  function cut(src, mask, size = 640) {
    const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d');
    const m = document.createElement('canvas'); m.width = m.height = 320; m.getContext('2d').putImageData(new ImageData(alpha(mask), 320, 320), 0, 0);
    g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, size, size); g.globalCompositeOperation = 'source-in'; g.drawImage(src, 0, 0, size, size); return c;
  }
  function alpha(mask) { const o = new Uint8ClampedArray(320 * 320 * 4); for (let i = 0; i < mask.length; i++) o[i * 4 + 3] = mask[i]; return o; }
  function maskToJpeg(mask) {
    const o = new Uint8ClampedArray(320 * 320 * 4); for (let i = 0; i < mask.length; i++) { o[i * 4] = o[i * 4 + 1] = o[i * 4 + 2] = mask[i]; o[i * 4 + 3] = 255; }
    const c = document.createElement('canvas'); c.width = c.height = 320; c.getContext('2d').putImageData(new ImageData(o, 320, 320), 0, 0);
    const s = document.createElement('canvas'); s.width = s.height = 200; s.getContext('2d').drawImage(c, 0, 0, 200, 200); return s.toDataURL('image/jpeg', .7);
  }
  const image = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  async function fromSaved(thumb, maskJpeg) {
    const [a, b] = await Promise.all([image(thumb), image(maskJpeg)]);
    cx.drawImage(b, 0, 0, 320, 320); const d = cx.getImageData(0, 0, 320, 320).data, m = new Uint8ClampedArray(320 * 320);
    for (let i = 0; i < m.length; i++) m[i] = d[i * 4] < 14 ? 0 : d[i * 4];
    return cut(a, m, 480);
  }
  return { start, trace, cut, maskToJpeg, fromSaved, image, get busy() { return busy; } };
})();

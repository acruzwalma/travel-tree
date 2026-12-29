// The room behind the tree: favorite photos drift into focus one at a time, like lights sharpening.
// While a trip's photo is up, its ornament glows. While an ornament is in hand, the photos are only from that trip.
const Room = (() => {
  const box = document.getElementById('room'), cap = document.getElementById('from'), calm = matchMedia('(prefers-reduced-motion: reduce)'), STAY = 9000;
  let items = [], get = null, held = null, on = true, timer = 0, turn = 0, queue = [], shown = null, lit = null, bad = new Set();
  const glow = it => { if (lit && lit.el) lit.el.classList.remove('lit'); lit = it; if (it && it.el) it.el.classList.add('lit'); };
  // Every trip gets a turn before any trip gets a second one.
  const pool = () => (held ? [held] : items).filter(i => i.pics && !bad.has(i.id));
  function pick() {
    const ok = pool(); if (!ok.length) return null;
    queue = queue.filter(i => ok.includes(i)); if (!queue.length) { queue = [...ok].sort(() => Math.random() - .5); if (queue.length > 1 && shown && queue[0].id === shown.id) queue.push(queue.shift()); }
    return queue.shift();
  }
  function clear() { box.querySelectorAll('.pic').forEach(e => { e.classList.remove('on'); setTimeout(() => e.remove(), 2200); }); cap.classList.remove('on'); glow(null); shown = null; }
  async function next() {
    clearTimeout(timer); if (!on || document.hidden) return; const me = ++turn, it = pick(); if (!it) return clear();
    const pics = await get(it); if (me !== turn) return; if (!pics.length) { bad.add(it.id); return next(); }
    it.at = ((it.at ?? Math.floor(Math.random() * pics.length) - 1) + 1) % pics.length; const im = pics[it.at], same = shown && shown.id === it.id && pics.length === 1;
    if (!same) {
      const e = document.createElement('div'), soft = document.createElement('canvas'), sharp = document.createElement('img'), k = 36 / Math.max(im.naturalWidth, im.naturalHeight);
      soft.width = Math.max(8, im.naturalWidth * k); soft.height = Math.max(8, im.naturalHeight * k); soft.getContext('2d').drawImage(im, 0, 0, soft.width, soft.height); // tiny, so it is blurred for free
      sharp.src = im.src; sharp.alt = ''; e.className = 'pic ' + (it.at % 2 ? 'out' : 'in'); e.append(soft, sharp); await sharp.decode().catch(() => {}); if (me !== turn) return;
      const old = [...box.querySelectorAll('.pic')]; box.append(e); void e.offsetWidth; e.classList.add('on'); setTimeout(() => old.forEach(o => o.remove()), 2400);
    }
    if (!shown || shown.id !== it.id) { cap.classList.remove('on'); setTimeout(() => { if (me === turn) { cap.textContent = it.name + (it.when ? ', ' + it.when : ''); cap.classList.add('on'); } }, shown ? 700 : 0); }
    shown = it; glow(held ? null : it); timer = setTimeout(next, calm.matches ? STAY * 2 : STAY);
  }
  document.addEventListener('visibilitychange', () => document.hidden ? clearTimeout(timer) : next());
  return {
    set(list, pics) { items = list; get = pics; bad.clear(); if (shown) { shown = items.find(i => i.id === shown.id) || null; if (shown) glow(held ? null : shown); else clear(); } if (on && !shown) next(); },
    hold(it) { if ((held && held.id) === (it && it.id)) return; const was = held; held = it; if (it ? !shown || shown.id !== it.id : was) { if (it && !it.pics) { ++turn; clearTimeout(timer); clear(); } else if (it) next(); else { clearTimeout(timer); timer = setTimeout(next, shown ? 5000 : 900); } } glow(held ? null : shown); },
    play(v) { if (on === v) return; on = v; if (v) next(); else { clearTimeout(timer); ++turn; } }
  };
})();

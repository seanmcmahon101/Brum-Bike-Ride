// What is written over the picture: the street's name plate, the little map, the big map, start and rest.
import * as THREE from 'three';
const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
/** name, what is there, x, z, heading in degrees */
const PLACES = [['Victoria Square', 'Council House, Town Hall and the fountain', -165, 125, 65], ['New Street', 'Shops from end to end', -40, 158, 97], ['Colmore Row', 'Banks and grand offices', -40, 22, 48], ['St Philip’s Churchyard', 'The cathedral under the trees', 120, -22, 320], ['Stephenson Street', 'Trams outside New Street station', 45, 218, 100], ['Corporation Street', 'Downhill with the tram', 262, 20, 215], ['Rotunda Square', 'The Rotunda and the bull', 330, 285, 330], ['Chamberlain Square', 'Memorial fountain and museum', -290, 92, 70], ['Centenary Square', 'The library and the Hall of Memory', -520, 150, 330], ['Church Street', 'Between the office blocks', 30, -100, 325], ['Snow Hill', 'Glass towers by the station', 128, -235, 340], ['Old Square', 'Where the ring road was', 395, -70, 200], ['Newhall Street', 'Red terracotta, downhill', -140, -60, 312], ['St Martin’s Church', 'Below the Bullring', 430, 432, 80]];
const SIGHTS = [['Town Hall', -234, 120], ['Council House', -190, 43], ['Library', -565, 90], ['Museum', -285, -40], ['St Philip’s', 88, -73], ['Rotunda', 313, 248], ['New Street station', 60, 345], ['Bullring', 350, 390], ['Selfridges', 510, 300], ['BT Tower', -276, -338], ['Hall of Memory', -472, 125], ['Snow Hill station', 60, -330], ['St Martin’s', 463, 398], ['Moor Street station', 551, 202]];
export async function create(ctx) {
  const { W, player, q } = ctx, ui = document.getElementById('ui'), { x0, z0, w, h } = W.meta, bike = () => ctx.mods.bike; let sound = null; Object.values(import.meta.glob('./sound.js'))[0]?.().then(m => sound = m).catch(() => {});
  const extra = await fetch(import.meta.env.BASE_URL + 'world/places.json').then(r => r.json()); if (ctx.phone) document.body.classList.add('touch');
  await document.fonts?.load('26px "Hammersmith One"');

  // ---- the map, drawn once
  const Z = 2.5, sheet = document.createElement('canvas'); sheet.width = w * Z; sheet.height = h * Z;
  { const g = sheet.getContext('2d'); g.fillStyle = '#e6e2d6'; g.fillRect(0, 0, sheet.width, sheet.height); g.scale(Z, Z); g.translate(-x0, -z0); g.lineJoin = g.lineCap = 'round';
    const c = document.createElement('canvas'), a = W.tex.a.image; c.width = a.width; c.height = a.height; const k = c.getContext('2d', { willReadFrequently: true }); k.drawImage(a, 0, 0); const d = k.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) { const road = p[i] > 127, grass = p[i + 2] > 127, plaza = p[i + 1] > 127; const [r, gg, b] = road ? [255, 255, 255] : grass ? [178, 201, 150] : plaza ? [241, 226, 200] : [230, 226, 214]; p[i] = r; p[i + 1] = gg; p[i + 2] = b; p[i + 3] = 255; }
    for (let j = 0; j < W.mask.h; j++) for (let i = 0; i < W.mask.w; i++) if (W.mask.d[j * W.mask.w + i] === 5 && i < c.width && j < c.height) { const o = (j * c.width + i) * 4; p[o] = 134; p[o + 1] = 178; p[o + 2] = 205; }
    k.putImageData(d, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(c, x0, z0, w, h);
    for (const b of W.buildings) { if (b.k) continue; g.beginPath(); let o = 0; for (const n of b.n) { for (let i = 0; i < n; i++) g[i ? 'lineTo' : 'moveTo'](b.p[(o + i) * 2], b.p[(o + i) * 2 + 1]); g.closePath(); o += n; } g.fillStyle = { brick: '#c9a493', terracotta: '#d0a185', stone: '#d3c7b1', glass: '#b6c3c9', concrete: '#c3c0b8', newbrick: '#c6ad9b' }[b.style] || '#c0bcb2'; g.fill('evenodd'); g.strokeStyle = '#8c8375'; g.lineWidth = .35; g.stroke(); }
    g.strokeStyle = '#1d3f86'; g.lineWidth = 1.5; for (const r of W.tram.runs) { g.beginPath(); for (let i = 0; i < r.length; i += 2) g[i ? 'lineTo' : 'moveTo'](r[i], r[i + 1]); g.stroke(); } }
  // street names along their longest straight piece, longest street first
  const labels = Object.entries(W.names.streets).map(([n, ls]) => { let best = [0]; for (const l of ls) for (let i = 0; i + 3 < l.length; i += 2) { const L = Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]); if (L > best[0]) best = [L, l[i], l[i + 1], l[i + 2], l[i + 3]]; }
    let a = Math.atan2(best[4] - best[2], best[3] - best[1]); if (a > Math.PI / 2) a -= Math.PI; if (a <= -Math.PI / 2) a += Math.PI; return { n: n.replace(/^Saint /, 'St '), x: (best[1] + best[3]) / 2, z: (best[2] + best[4]) / 2, a, total: len(ls), piece: best[0] }; }).sort((a, b) => b.total - a.total);
  function len(ls) { let s = 0; for (const l of ls) for (let i = 0; i + 3 < l.length; i += 2) s += Math.hypot(l[i + 2] - l[i], l[i + 3] - l[i + 1]); return s; }

  // ---- parts
  const here = el(`<div class="here"><canvas width="264" height="264" role="button" tabindex="0" aria-label="Open the map"></canvas><div><div class="near"></div><div class="plate"></div></div></div>`), keys = el(`<div class="keys"><span><kbd>W</kbd>pedal</span><span><kbd>S</kbd>brake</span><span><kbd>A</kbd><kbd>D</kbd>steer</span><span><kbd>Shift</kbd>sprint</span><span><kbd>Space</kbd>bell</span><span>Drag to look round</span></div>`);
  const tools = el(`<div class="tools"><button type="button" data-a="map">Map</button><button type="button" data-a="rest">Pause</button></div>`);
  const start = el(`<div class="start"><h1 class="plate">Ride a bike through Birmingham</h1><p>Victoria Square, New Street, Colmore Row and the streets between, built from real maps and laser scans.</p><div class="do"><button type="button" class="big" data-a="go">Start riding</button><button type="button" class="big quiet" data-a="map">Choose where to start</button></div></div>`);
  const map = el(`<div class="sheet" role="dialog" aria-label="Map"><aside><h2>Where to?</h2><p>Pick a place, or click any street on the map.</p><ul></ul></aside><canvas></canvas><button type="button" class="shut" data-a="shut">Close map</button></div>`);
  const rest = el(`<div class="rest" role="dialog" aria-label="Paused"><div><h2>Paused</h2><button type="button" class="big" data-a="on">Keep riding</button><button type="button" class="big quiet" data-a="map">Map</button><button type="button" class="big quiet" data-a="mute">Turn sound off</button><button type="button" class="big quiet" data-a="road">Put me back on the road</button><a href="./credits.html" target="_blank" rel="noopener">Credits</a></div></div>`);
  ui.append(here, keys, tools, start, map, rest); const near = here.querySelector('.near'), plate = here.querySelector('.plate'), mini = here.querySelector('canvas'), mg = mini.getContext('2d'), big = map.querySelector('canvas'), bg = big.getContext('2d');
  const riding = v => { here.style.visibility = tools.style.visibility = keys.style.visibility = v ? 'visible' : 'hidden'; }; riding(false); if (q.has('view')) { start.remove(); ui.style.visibility = 'hidden'; }
  let muted = false, mapOpen = false, restOpen = false, gone = 0;
  const pause = () => { player.paused = mapOpen || restOpen; };
  function begin() { if (!player.started) { bike()?.start?.(); player.started = true; } }
  function setMap(v) { mapOpen = v; map.classList.toggle('open', v); if (v) { document.exitPointerLock?.(); fit(); drawBig(); map.querySelector('li button').focus({ preventScroll: true }); } else document.getElementById('view').focus(); pause(); }
  function setRest(v) { restOpen = v; rest.classList.toggle('open', v); if (v) { document.exitPointerLock?.(); rest.querySelector('button').focus(); } else document.getElementById('view').focus(); pause(); }
  function travel(x, z, deg) { bike()?.goTo?.(x, z, deg == null ? player.heading : deg * Math.PI / 180); restOpen && setRest(false); setMap(false); begin(); }
  const act = { go: begin, map: () => setMap(true), shut: () => setMap(false), rest: () => setRest(true), on: () => setRest(false), road: () => { bike()?.goTo?.(player.pos.x, player.pos.z, player.heading); setRest(false); }, mute: b => { muted = !muted; sound?.setMuted?.(muted); b.textContent = muted ? 'Turn sound on' : 'Turn sound off'; } };
  ui.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b) act[b.dataset.a]?.(b); }); mini.onclick = () => setMap(true); mini.onkeydown = e => { if (e.key === 'Enter') setMap(true); };
  addEventListener('keydown', e => { if (e.repeat || q.has('view')) return; if (e.code === 'KeyM' && player.started) setMap(!mapOpen); else if (e.code === 'Escape' || e.code === 'KeyP') { if (mapOpen) setMap(false); else if (player.started) setRest(!restOpen); } else if (e.code === 'Enter' && !player.started && !mapOpen && e.target.tagName !== 'BUTTON') begin(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && player.started && !mapOpen && !q.has('go')) setRest(true); });
  for (const [n, what, x, z, d] of PLACES) { const li = el(`<li><button type="button">${n}<small>${what}</small></button></li>`); li.firstChild.onclick = () => travel(x, z, d); map.querySelector('ul').append(li); }

  // ---- big map: drag, zoom, click to go
  const cam = { x: 0, z: 0, s: 1 }; let bw = 0, bh = 0;
  function fit() { bw = big.clientWidth; bh = big.clientHeight; const r = Math.min(devicePixelRatio, 2); big.width = bw * r; big.height = bh * r; cam.s = Math.max(bw / w, bh / h) * (bw < 700 ? 1.5 : 1.05); cam.x = player.started ? player.pos.x : -20; cam.z = player.started ? player.pos.z : 40; clamp(); }
  function clamp() { const mx = Math.max(0, w / 2 - bw / 2 / cam.s), mz = Math.max(0, h / 2 - bh / 2 / cam.s); cam.x = Math.min(mx, Math.max(-mx, cam.x)); cam.z = Math.min(mz, Math.max(-mz, cam.z)); }
  function drawBig() { const r = big.width / bw, g = bg; g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = '#dcd8cc'; g.fillRect(0, 0, bw, bh); g.setTransform(r * cam.s, 0, 0, r * cam.s, r * (bw / 2 - cam.x * cam.s), r * (bh / 2 - cam.z * cam.s)); g.imageSmoothingQuality = 'high'; g.drawImage(sheet, x0, z0, w, h); g.setTransform(r, 0, 0, r, 0, 0);
    const P = (x, z) => [bw / 2 + (x - cam.x) * cam.s, bh / 2 + (z - cam.z) * cam.s]; g.textAlign = 'center'; g.textBaseline = 'middle'; const used = []; const room = (a, b, t) => !used.some(u => Math.abs(u[0] - a) < (u[2] + t) * .5 && Math.abs(u[1] - b) < 24);
    g.font = '600 14px "Cabin Variable"'; for (const [n, x, z] of SIGHTS) used.push([...P(x, z), g.measureText(n).width]);
    g.font = '500 13px "Cabin Variable"'; for (const l of labels) { const [a, b] = P(l.x, l.z), t = g.measureText(l.n).width + 12; if (a < -50 || b < -50 || a > bw + 50 || b > bh + 50 || t > l.total * cam.s || t > l.piece * cam.s * 1.8 || !room(a, b, t)) continue; used.push([a, b, t]); g.save(); g.translate(a, b); g.rotate(l.a); g.lineWidth = 4; g.strokeStyle = '#fffd'; g.strokeText(l.n, 0, 0); g.fillStyle = '#2a2c2f'; g.fillText(l.n, 0, 0); g.restore(); }
    g.font = '600 14px "Cabin Variable"'; for (const [n, x, z] of SIGHTS) { const [a, b] = P(x, z); g.lineWidth = 4; g.strokeStyle = '#f3f2ecdd'; g.strokeText(n, a, b); g.fillStyle = '#7d3f30'; g.fillText(n, a, b); }
    for (const [, , x, z] of PLACES) { const [a, b] = P(x, z); g.beginPath(); g.arc(a, b, 7, 0, 7); g.fillStyle = '#b4202c'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); }
    if (player.started) { const [a, b] = P(player.pos.x, player.pos.z); arrow(g, a, b, player.heading, 11); } }
  function arrow(g, x, y, a, s) { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * .72, s * .8); g.lineTo(0, s * .42); g.lineTo(-s * .72, s * .8); g.closePath(); g.fillStyle = '#1d3f86'; g.strokeStyle = '#fff'; g.lineWidth = s * .3; g.lineJoin = 'round'; g.stroke(); g.fill(); g.restore(); }
  const touch = new Map(); let moved = 0, spread = 0;
  big.onpointerdown = e => { big.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.offsetX, e.offsetY]); moved = touch.size > 1 ? 99 : 0; spread = 0; };
  big.onpointermove = e => { const p = touch.get(e.pointerId); if (!p) return; const dx = e.offsetX - p[0], dy = e.offsetY - p[1]; touch.set(e.pointerId, [e.offsetX, e.offsetY]); moved += Math.abs(dx) + Math.abs(dy); if (touch.size > 1) { const [a, b] = [...touch.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (spread) zoom(d / spread, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); spread = d; } else { cam.x -= dx / cam.s; cam.z -= dy / cam.s; clamp(); drawBig(); } };
  big.onpointerup = big.onpointercancel = e => { if (touch.delete(e.pointerId) && e.type === 'pointerup' && moved < 8) { const x = cam.x + (e.offsetX - bw / 2) / cam.s, z = cam.z + (e.offsetY - bh / 2) / cam.s, pin = PLACES.find(p => Math.hypot(p[2] - x, p[3] - z) * cam.s < 14); pin ? travel(...pin.slice(2)) : travel(x, z); } };
  function zoom(f, px, py) { const s = Math.min(9, Math.max(Math.max(bw / w, bh / h), cam.s * f)); cam.x += (px - bw / 2) * (1 / cam.s - 1 / s); cam.z += (py - bh / 2) * (1 / cam.s - 1 / s); cam.s = s; clamp(); drawBig(); }
  big.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * .0012), e.offsetX, e.offsetY); }, { passive: false }); addEventListener('resize', () => { if (mapOpen) { fit(); drawBig(); } });

  // ---- which street is this?
  const segs = []; for (const [n, ls] of Object.entries(W.names.streets)) for (const l of ls) for (let i = 0; i + 3 < l.length; i += 2) segs.push([n, l[i], l[i + 1], l[i + 2], l[i + 3]]);
  const dist = (s, x, z) => { const dx = s[3] - s[1], dz = s[4] - s[2], t = Math.max(0, Math.min(1, ((x - s[1]) * dx + (z - s[2]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(s[1] + dx * t - x, s[2] + dz * t - z); };
  const inside = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if (p[i + 1] > z !== p[j + 1] > z && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
  let street = '', cross = '';
  function look() { const { x, z } = player.pos; let a = ['', 1e9]; const best = new Map(); for (const s of segs) { const d = dist(s, x, z); if (d < 45 && d < (best.get(s[0]) ?? 1e9)) best.set(s[0], d); } for (const [n, d] of best) { const k = n === street ? d - 4 : d; if (k < a[1]) a = [n, k]; }   // hold on to the street you are in at corners
    let n = a[1] < 28 ? a[0] : ''; const sq = extra.squares.find(s => inside(s[1], x, z)); if (sq && a[1] > 5) n = sq[0]; if (Math.hypot(x + 170, z - 95) < 55 && W.surface(x, z) !== 1) n = 'Victoria Square'; let c = ['', 34]; for (const [m, d] of best) if (m !== n && d < c[1]) c = [m, d];
    if (n && n !== street) { street = n; plate.textContent = n.replace('Saint', 'St').replace('St Phillip', 'St Philip'); const d = extra.district[n]; if (d) { const b = document.createElement('b'); b.textContent = d; plate.append(b); } } plate.style.visibility = street ? '' : 'hidden';
    const t = c[0] ? 'near ' + c[0] : ''; if (t !== cross) near.textContent = cross = t; }
  let tick = 0, odd = 0, sum = 0;
  function update(dt) {
    if (player.started && !gone) { gone = 1; start.classList.add('gone'); setTimeout(() => { start.remove(); }, 600); riding(true); }
    if (!player.started || mapOpen) return; tick -= dt; if (tick < 0) { tick = .3; look(); } sum += Math.abs(player.speed) * dt; if (sum > 45) keys.classList.add('off');
    if (odd++ % 2) return; const g = mg, R = 132, s = 1.9; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#dcd8cc'; g.fillRect(0, 0, 264, 264); g.translate(R, R + 26); g.rotate(-player.heading); g.scale(s, s); g.translate(-player.pos.x, -player.pos.z); const v = 110, sx = Math.max(x0, player.pos.x - v), sz = Math.max(z0, player.pos.z - v), ex = Math.min(x0 + w, player.pos.x + v), ez = Math.min(z0 + h, player.pos.z + v); if (ex > sx && ez > sz) g.drawImage(sheet, (sx - x0) * Z, (sz - z0) * Z, (ex - sx) * Z, (ez - sz) * Z, sx, sz, ex - sx, ez - sz);
    g.setTransform(1, 0, 0, 1, 0, 0); arrow(g, R, R + 26, 0, 17); const a = -player.heading - Math.PI / 2; g.fillStyle = '#b4202c'; g.beginPath(); g.arc(R + Math.cos(a) * 112, R + Math.sin(a) * 112, 15, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '22px "Hammersmith One"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', R + Math.cos(a) * 112, R + Math.sin(a) * 112 + 1);
  }
  if (q.has('go')) begin();
  return { update, setMap, setRest, places: PLACES };
}

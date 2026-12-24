// The north: 240 m tiles from town to Sutton Coldfield, fetched while you ride and handed to the kits in src/north/. Without public/north/ nothing of this happens. ?north=fake takes invented tiles (dev/fake-north.py), ?north=0 none.
import * as THREE from 'three';
import { KERB } from './world.js';
import { grounds } from './north/ground.js';
import { country, readLand } from './north/land.js';
const T = 240, X0 = -720, Z0 = -600, KEEP = 750, DROP = 950, FLIGHT = 4, BUDGET = 2.4, NAMES = ['decks', 'houses', 'big', 'sights', 'yards', 'greens'];
// How far outside the centre (metres) each of its parts goes to sleep: neither drawn nor updated.
const SLEEP = { people: 260, street: 320, lanes: 320, verge: 320, steps: 320, traffic: 420, sites: 620, trees: 620, landmarks: 640, buildings: 640, ground: 640 };
const unzip = r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

/** Is there a north? Reads the list of tiles and the wide country. */
export async function readNorth(ctx, W) {
  const q = ctx.q.get('north'); if (q === '0') return null; const base = new URL(import.meta.env.BASE_URL + (q ? `north-${q}/` : 'north/'), location.href).href; let index, L;
  try { index = await (await fetch(base + 'index.json')).json(); } catch { return null; }   // a server without it answers with some page or other
  try { L = readLand(await unzip(await fetch(base + 'land.binz'))); } catch (e) { ctx.errors.push('north/land.binz: ' + e); return null; }
  const has = new Set(index.tiles.map(([i, j]) => i * 4096 + j)); W.north = { height: L.raw, cover: L.cover, tile: (x, z) => has.has(Math.floor((x - X0) / T) * 4096 + Math.floor((z - Z0) / T)), skyline: null };
  return { base, index, L };
}

/** wait: the ride starts in the centre, so the kits and the first tiles can wait until furnish() is called. */
export async function openNorth(ctx, { base, index, L }, kitFiles, wait = false) {
  const { scene, camera, q } = ctx, old = ctx.W, { w: CW, h: CH } = old.meta, X1 = X0 + CW, Z1 = Z0 + CH, NX = CW / T, NZ = CH / T;
  // ---- the tiles by their place
  let i0 = 1e9, j0 = 1e9, i1 = -1e9, j1 = -1e9; for (const [i, j] of index.tiles) { i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); } const ni = i1 - i0 + 1, nj = j1 - j0 + 1, slots = new Array(ni * nj).fill(null);
  const tiles = index.tiles.map(([i, j]) => slots[(j - j0) * ni + i - i0] = { i, j, x: X0 + i * T, z: Z0 + j * T, state: 0, H: null, mask: null, data: null, jobs: [], ids: [], d: 1e9, score: 0, drop: false }), slot = (i, j) => i < i0 || j < j0 || i > i1 || j > j1 ? null : slots[(j - j0) * ni + i - i0], at = (x, z) => slot(Math.floor((x - X0) / T), Math.floor((z - Z0) / T));
  const centre = (x, z) => x >= X0 && z >= Z0 && x < X1 && z < Z1, isCentre = (i, j) => i >= 0 && j >= 0 && i < NX && j < NZ;
  let land = null;
  /** Height in a tile, split into triangles like its mesh. */
  const inTile = (t, x, z) => { let a = (x - t.x) / 3, b = (z - t.z) / 3; a = a < 0 ? 0 : a > 79.9999 ? 79.9999 : a; b = b < 0 ? 0 : b > 79.9999 ? 79.9999 : b; const i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * 81 + i, H = t.H, p = H[k], q = H[k + 1], r = H[k + 81], s = H[k + 82]; return u > v ? p + u * (q - p) + v * (s - q) : p + v * (r - p) + u * (s - r); };
  function ground(x, z) { if (x >= X0 && z >= Z0 && x <= X1 && z <= Z1) return old.ground(x, z); const t = at(x, z); return t && t.H ? inTile(t, x, z) : land.height(x, z); }
  // The centre's plan has a blocked border of two metres all round. Where a tile lies next to it the border is open.
  const RIM = 2.01, side = (f, n) => Array.from({ length: n }, (_, k) => !!f(k)), openN = side(k => slot(k, -1), NX), openS = side(k => slot(k, NZ), NX), openW = side(k => slot(-1, k), NZ), openE = side(k => slot(NX, k), NZ);
  function surface(x, z) {
    if (centre(x, z)) { const i = (x - X0) / T | 0, j = (z - Z0) / T | 0; let a = x, b = z; if (z < Z0 + RIM && openN[i]) b = Z0 + RIM; else if (z > Z1 - RIM && openS[i]) b = Z1 - RIM; if (x < X0 + RIM && openW[j]) a = X0 + RIM; else if (x > X1 - RIM && openE[j]) a = X1 - RIM; return old.surface(a, b); }
    const t = at(x, z); return t && t.mask ? t.mask[((z - t.z) * 2 | 0) * 480 + ((x - t.x) * 2 | 0)] : 0;
  }
  const y = (x, z) => ground(x, z) + (surface(x, z) === 1 ? 0 : KERB), inside = (x, z) => centre(x, z) || !!at(x, z);
  /** The nearest place on the map, a little way in from its outer edge. */
  function hold(x, z) { if (inside(x, z)) return [x, z]; let [bx, bz] = old.hold(x, z), bd = Math.hypot(bx - x, bz - z); for (const t of tiles) { const a = Math.min(Math.max(x, t.x + 6), t.x + T - 6), b = Math.min(Math.max(z, t.z + 6), t.z + T - 6), d = Math.hypot(a - x, b - z); if (d < bd) { bd = d; bx = a; bz = b; } } return [bx, bz]; }
  const W = ctx.W = { ...old, ground, surface, y, inside, hold, version: 1 }, white = () => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; };
  /** For the kits: open sky everywhere (cityLight, glassMaterial), and the real ground. */
  ctx.NW = { ...W, meta: { ...old.meta, x0: -1e5, z0: -1e5, w: 2e5, h: 2e5 }, tex: { a: white(), b: white(), c: white() } };

  const root = new THREE.Group(); root.name = 'north'; scene.add(root); const floor = grounds(ctx); root.add(floor.group);
  land = country(ctx, L, { solid: (i, j) => isCentre(i, j) || !!slot(i, j)?.H, tile: (i, j) => !!slot(i, j), centre: isCentre, ground }); root.add(land.group); if (W.north.skyline) root.add(W.north.skyline);

  // ---- the kits; one that is missing or broken is left out
  let open = false; const kits = {}, wrong = (n, e) => { if (ctx.errors.length < 20) ctx.errors.push(`north/${n}: ` + (e?.stack || e)); }, only = q.get('kits')?.split(','); const from = q.get('view') || q.get('at') || '-163,112', [sx, sz] = from.split(',').map(Number), origin = { x: Math.round(sx / T) * T, z: Math.round(sz / T) * T }, first = { ...origin }, breathe = () => new Promise(r => wait ? setTimeout(r, 60) : r());
  async function furnish() {
  for (const n of NAMES) { if (only && !only.includes(n)) continue; const f = kitFiles[`./north/${n}.js`]; if (!f) { wrong(n, 'no such kit yet'); continue; } await breathe(); const t0 = performance.now(); try { const k = await (await f()).create(ctx); k.setOrigin?.(origin.x, origin.z); if (k.group) { root.add(k.group); ctx.paint?.add(k.group); if (wait) { k.group.visible = false; await ctx.paint?.ready(20000); k.group.visible = true; } } kits[n] = { k, rate: .08, bad: 0 }; console.log('north/' + n, Math.round(performance.now() - t0) + ' ms'); } catch (e) { wrong(n, e); } }

  if (!only || only.includes('life')) { const t0 = performance.now(); try { const k = await (await import('./north/life.js')).create(ctx); k.setOrigin(origin.x, origin.z); root.add(k.group); ctx.paint?.add(k.group); if (wait) { k.group.visible = false; await ctx.paint?.ready(20000); k.group.visible = true; } kits.life = { k, rate: .08, bad: 0 }; console.log('north/life', Math.round(performance.now() - t0) + ' ms'); } catch (e) { wrong('life', e); } }   // cars and people: they need the streets, not items

  if (origin.x !== first.x || origin.z !== first.z) for (const n in kits) kits[n].k.setOrigin?.(origin.x, origin.z);   // the rider has gone far in the meantime
  open = true; choose(); }

  // ---- fetching: two workers unzip, decode and build the meshes
  const line = (n, f) => Float32Array.from({ length: n + 1 }, (_, k) => f(k * 3)), e = 1e-3, rim = { x0: X0, z0: Z0, x1: X1, z1: Z1, n: line(CW / 3, a => old.ground(X0 + a, Z0)), s: line(CW / 3, a => old.ground(X0 + a, Z1)), w: line(CH / 3, a => old.ground(X0, Z0 + a)), e: line(CH / 3, a => old.ground(X1, Z0 + a)) };
  const workers = [0, 1].map(() => { const w = new Worker(new URL('./north/ground-worker.js', import.meta.url), { type: 'module' }); w.postMessage({ rim, base }); w.onmessage = ({ data }) => arrive(data); w.onerror = v => { wrong('ground-worker', v.message); for (const t of tiles) if (t.state === 1) t.state = 0; broken = true; }; return w; });
  let flying = 0, turn = 0, broken = false, count = 0, freed = 0, loaded = 0; const focus = new THREE.Vector3(sx, 0, sz), waiting = [];
  function arrive(d) {
    const t = slot(d.i, d.j); flying--; if (d.error) { t.fails = (t.fails ?? 0) + 1; t.drop = false; t.state = t.fails < 4 ? 5 : -1; setTimeout(() => { if (t.state === 5 || t.state === -1) t.state = 0; }, Math.min(700 * t.fails ** 2, 15000)); if (t.fails === 4) wrong(`t/${d.i}_${d.j}`, d.error); return; }   // a hiccup of the network: ask again
    if (t.drop) { t.drop = false; t.state = 0; for (const k of ['a', 'bb', 'c']) d[k]?.close?.(); return; }
    Object.assign(t, { state: 2, data: d, H: d.H, mask: d.mask, roads: d.roads, oneway: d.oneway, solid: [], close: false }); kits.life?.k.tile(t, true); W.version++; loaded++; count++;
    // first the ground, then the land round it bends to its edge, then what stands on it; at last the far houses go
    t.jobs = [...floor.steps(t), () => land.cover(t.i, t.j, true)]; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) if ((a || b) && !isCentre(t.i + a, t.j + b) && !slot(t.i + a, t.j + b)?.H) t.jobs.push(() => land.reshape(t.i + a, t.j + b));
    if (kits.houses?.k.wall) { const by = new Map(d.items.houses.map(o => [o.s, o])); for (const o of d.items.big) if (o.k === 'wing' && by.has(o.hs)) o.wall = kits.houses.k.wall(by.get(o.hs)); }   // an extension has the brick of its house
    if (kits.sights) { const mine = d.items.sights = [], { claims } = kits.sights.k; d.items.big = d.items.big.filter(o => !claims(o) || (mine.push(o), false)); }   // real buildings made by hand take the place of the generic ones
    for (const n of NAMES) if (kits[n] && d.items[n]?.length) t.jobs.push(give(t, n, d.items[n])); t.jobs.push(() => { land.clear(t.i, t.j, true); d.items = null; t.state = 3; });
  }
  /** What a kit says must not be ridden through: rounds [x, z, r] go on a grid of 8 m squares, walls and fences [x1, z1, x2, z2] become blocked half metres in the plan, so that the wheel slides along them as it does along houses. */
  function harden(t, list) {
    for (const o of list) if (o.length === 3) { const c = Math.min(29, Math.max(0, (o[0] - t.x) / 8 | 0)) + 30 * Math.min(29, Math.max(0, (o[1] - t.z) / 8 | 0)); (t.solid[c] ??= []).push({ x: o[0], z: o[1], r: o[2] }); }
      else { const n = Math.ceil(Math.hypot(o[2] - o[0], o[3] - o[1]) / .25) || 1; for (let k = 0; k <= n; k++) { const x = o[0] + (o[2] - o[0]) * k / n, z = o[1] + (o[3] - o[1]) * k / n, q = at(x, z); if (!q?.mask) continue; const c = ((z - q.z) * 2 | 0) * 480 + ((x - q.x) * 2 | 0); if (q.mask[c] !== 1) q.mask[c] = 0; } }
    W.version++;
  }
  /** Hands a kit the items of a tile, as many at a time as fit into a frame. */
  function give(t, n, items) { let i = 0; return () => { const K = kits[n]; if (!K) return; const m = K.k.whole ? items.length : Math.min(items.length - i, Math.max(4, Math.min(60, 1.5 / K.rate | 0))), t0 = performance.now(); try { const some = items.slice(i, i + m); t.ids.push([n, K.k.add(some)]); if (K.k.solids) harden(t, K.k.solids(some)); } catch (e) { wrong(n, e); delete kits[n]; root.remove(K.k.group); return; } K.rate = K.rate * .7 + (performance.now() - t0) / m * .3; i += m; return i < items.length; }; }
  function free(t) {
    if (t.state === 1) { t.drop = true; return; } if (t.state < 2) return; kits.life?.k.tile(t, false); count--; freed++; t.state = 4; t.H = t.mask = t.roads = t.solid = null; W.version++; land.cover(t.i, t.j, false); land.clear(t.i, t.j, false);
    t.jobs = [...t.ids.map(([n, id]) => () => { try { kits[n]?.k.remove(id); } catch (e) { wrong(n, e); } }), () => { floor.remove(t); t.data = null; t.ids = []; t.state = 0; }];
  }
  let ticks = 0; const dir = new THREE.Vector3();
  /** Which tiles do we want? The nearest first, and those ahead before those behind. */
  function choose() {
    if (!open) return;
    const h = ctx.player.heading, k = Math.min(1, Math.abs(ctx.player.speed) / 6) * 140, far = ctx.phone ? 520 : KEEP; dir.set(Math.sin(h), 0, -Math.cos(h));
    for (const t of tiles) { const dx = t.x + T / 2 - focus.x, dz = t.z + T / 2 - focus.z, ox = Math.max(Math.abs(dx) - T / 2, 0), oz = Math.max(Math.abs(dz) - T / 2, 0); t.d = Math.hypot(ox, oz); t.score = t.d - k * (dx * dir.x + dz * dir.z) / (Math.hypot(dx, dz) + 1); if (t.d > far + DROP - KEEP) { if (t.state === 1 ? !t.drop : t.state === 2 || t.state === 3) free(t); } else if (t.drop && t.d < far) t.drop = false; }
    while (flying < FLIGHT && !broken) { let best = null; for (const t of tiles) if (t.state === 0 && t.d < far && (!best || t.score < best.score)) best = t; if (!best) break; best.state = 1; flying++; workers[turn++ & 1].postMessage({ i: best.i, j: best.j }); }
  }
  function work(ms) {
    const t0 = performance.now(); let n = 0;
    do { let best = null; for (const t of tiles) if (t.jobs.length && (!best || (t.state === 4 ? 300 : t.d) < (best.state === 4 ? 300 : best.d))) best = t; if (!best) return n; if (!best.jobs[0]()) best.jobs.shift(); n++; } while (performance.now() - t0 < ms); return n;
  }
  /** The nine squares round a place: what must be there before anyone stands on it. */
  const around = (x, z, f) => { const i = Math.floor((x - X0) / T), j = Math.floor((z - Z0) / T); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const t = slot(i + a, j + b); if (t && t.state >= 0 && !f(t)) return false; } return true; };
  const ready = (x, z) => broken || around(x, z, t => t.H), built = (x, z) => broken || around(x, z, t => t.state === 3);

  // ---- a jump: the screen goes dark until the place is there
  const curtain = document.createElement('div'); curtain.style.cssText = 'position:fixed;inset:0;background:#cfd8de;opacity:0;pointer-events:none;transition:opacity .16s;z-index:1'; document.body.append(curtain);
  let jump = null, landed = null;                                             // landed: for a few frames after a jump the camera is still where it was
  function go(x, z) { jump?.done(false); curtain.style.opacity = 1; return new Promise(done => { jump = { x, z, done, t0: performance.now() }; api.busy = true; }); }

  // ---- the centre sleeps while we are away
  const asleep = {}; let out = 0;
  function rest() { out = Math.hypot(Math.max(X0 - focus.x, 0, focus.x - X1), Math.max(Z0 - focus.z, 0, focus.z - Z1)); for (const k in SLEEP) { const off = out > SLEEP[k] - (asleep[k] ? 40 : 0); if (off !== !!asleep[k]) { asleep[k] = off; const g = ctx.mods[k]?.group; if (g) g.visible = !off; } } }

  const was = new THREE.Vector3(sx, 0, sz), later = []; let hurry = 0;
  const api = ctx.north = {
    busy: false, base, index, centre, furnish, known: (x, z) => centre(x, z) || !!at(x, z)?.mask, ready, built, jump: go, kits, land, spine: index.spine, asleep: k => asleep[k] === true,
    get settled() { return open && !jump && !flying && !kits.decks?.k.busy?.() && !tiles.some(t => t.jobs.length || (t.state === 0 || t.state === 5) && t.d < KEEP); }, get stats() { return { count, loaded, freed, flying, jobs: tiles.reduce((s, t) => s + t.jobs.length, 0), out: Math.round(out), ...floor.size, ...land.size }; },
    /** The nearest road: { x, z, h (heading along it), d, name, district, c (class), w }. ok(x, z) may refuse a place. */
    road(x, z, ok, named) { let best = null, bd = 1e9; around(x, z, t => { const r = t.roads; if (r) for (let k = 0; k < r.length; k += 7) { if (named && !named(r[k + 4])) continue; const dx = r[k + 2] - r[k], dz = r[k + 3] - r[k + 1], u = Math.min(1, Math.max(0, ((x - r[k]) * dx + (z - r[k + 1]) * dz) / (dx * dx + dz * dz || 1))), px = r[k] + dx * u, pz = r[k + 1] + dz * u, d = Math.hypot(px - x, pz - z); if (d < bd && (!ok || ok(px, pz))) { bd = d; const s = index.streets[r[k + 4]] ?? []; best = { x: px, z: pz, h: Math.atan2(dx, -dz), d, name: s[0], district: s[1], c: r[k + 5], w: r[k + 6] }; } } return true; }); return best; },
    /** Trees, posts and parked cars round a place, for the bike: writes { x, z, r } into list from place n on. */
    hits(x, z, list, n) { for (let b = -8; b <= 8; b += 8) for (let a = -8; a <= 8; a += 8) { const t = at(x + a, z + b), l = t?.solid?.[((x + a - t.x) / 8 | 0) + 30 * ((z + b - t.z) / 8 | 0)]; if (l) for (const o of l) if (n < 60 && Math.abs(o.x - x) < o.r + 6 && Math.abs(o.z - z) < o.r + 6) list[n++] = o; } for (const o of kits.sights?.k.rounds ?? []) if (n < 60 && Math.abs(o.x - x) < o.r + 6 && Math.abs(o.z - z) < o.r + 6) list[n++] = o; for (const o of kits.life?.k.obstacles ?? []) if (n < 60 && Math.abs(o.x - x) < o.r + 6 && Math.abs(o.z - z) < o.r + 6) list[n++] = o; return n; },
    update(dt, t) {
      if (landed && --landed.n < 0) landed = null; const c = jump ?? landed ?? camera.position; if (!Number.isFinite(c.x + c.z)) return; const far = Math.hypot(c.x - was.x, c.z - was.z); focus.set(c.x, 0, c.z); was.copy(focus); if (far > 300) hurry = 600;   // the still camera of the tests jumps without a word
      if (far > 5 || ticks++ % 10 === 0) { choose(); rest(); }
      if (Math.hypot(focus.x - origin.x, focus.z - origin.z) > 1500) { origin.x = Math.round(focus.x / T) * T; origin.z = Math.round(focus.z / T) * T; later.length = 0; for (const n in kits) later.push(() => kits[n]?.k.setOrigin?.(origin.x, origin.z)); if (jump) while (later.length) later.shift()(); }
      const rush = jump || hurry > 0 && hurry-- && !built(focus.x, focus.z); if (later.length && !rush) later.shift()(); else work(rush ? 30 : BUDGET);
      if (jump && (built(jump.x, jump.z) || performance.now() - jump.t0 > (open ? 15000 : 45000))) { const { done } = jump; landed = { x: jump.x, z: jump.z, n: 4 }; jump = null; api.busy = false; done(true); curtain.style.opacity = 0; }
      land.update(jump || landed ? focus : camera.position, out, api.asleep('buildings')); floor.update(); for (const n in kits) try { kits[n].k.update?.(dt, t); } catch (e) { wrong(n + ' update', e); if (++kits[n].bad > 3) { root.remove(kits[n].k.group); delete kits[n]; } }
    }
  };
  // the start: everything near is there before the curtain goes up
  rest(); if (!wait) { await furnish(); const end = performance.now() + 20000; while (!built(sx, sz) && performance.now() < end) { work(40); choose(); await new Promise(r => setTimeout(r, 4)); } }
  return api;
}

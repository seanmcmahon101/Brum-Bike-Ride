// The big buildings of the north: high streets, flats, pubs, churches, schools, works, sheds. Every footprint is real, so nothing is a finished model: a building is put together on its own outline
// from facade designs, roofs that fit any shape and a box of parts. All of it lives in two stores of quads (walls and the rest), two draw calls plus their shadows.
import * as THREE from 'three';
import { wallScans } from '../facade.js';
import { rng, rooms, streetArt } from '../signs.js';
import { store, Walls, Trim, Rows, wallPaint, trimPaint } from './big-base.js';
import { ads } from './big-ads.js';
import { names, windows, pictures, TRADE, TRADES } from './big-pics.js';
import { edges } from './big-shape.js';
import { UPPERS, UPPER, FRONT } from './big-shop.js';
import { prep, touch, body, near, small, KINDS } from './big-build.js';
import * as wing from './big-wing.js';
import { district, recast, likes } from './big-place.js';
import { SIDES, ADS, sideTaste } from './big-side.js';
import { area } from './big-shape.js';
const NEAR = 165, KEEP = 215, WNEAR = 75, WKEEP = 105, WFAR = 42, { min, max, abs, hypot, floor, round } = Math;

export async function create(ctx) {
  const NW = ctx.NW, C = { ...ctx, W: NW }, scans = await (ctx.wallScans ??= wallScans(ctx)), atlas = names(ctx.phone), pics = pictures(ctx.phone), art = streetArt(ctx.phone, []);
  const rows = new Rows(8192); rows.add(new Float32Array(32)); const walls = store('wall', ctx.phone ? 700 : 2000, wallPaint(C, scans, rows, windows(ctx.phone), rooms(ctx.phone), ads(ctx.phone), ctx.errors)), trims = store('trim', ctx.phone ? 1500 : 4400, trimPaint(C, scans, atlas.texture, art.texture, pics.texture));
  const group = new THREE.Group(); group.name = 'north-big'; group.add(walls, trims); const W = new Walls(walls), T = new Trim(trims), K = { NW, names: atlas, pics, art, rows }, tiles = new Map(), all = new Set(), known = new WeakMap(); let ox = 0, oz = 0, ids = 0, tick = 0, bodies = [], nears = [], wait = 0;

  // ---- which design stands where: everything looks at what its neighbours have already got
  const ages = a => UPPER.filter(k => UPPERS[k].age === a || a === 'new' && (k === 'picture' || k === 'slabs' || k === 'infill'));
  const pool = { vic: ages('vic'), inter: ages('inter'), post: ages('post'), new: ages('new') }, styles = {}; for (const k in KINDS) { const S = Object.keys(KINDS[k]); styles[k] = Object.fromEntries(['vic', 'inter', 'post', 'new'].map(a => { const o = S.filter(s => !KINDS[k][s].age || KINDS[k][s].age === a), order = ['vic', 'inter', 'post', 'new'], i = order.indexOf(a); if (o.length < 3) for (const j of [i - 1, i + 1]) if (o.length < 3) for (const s of S) if (KINDS[k][s].age === order[j] && !o.includes(s)) o.push(s); return [a, k !== 'garage' && k !== 'plain' ? o : S]; })); }
  const near8 = [], shops = [], used = new Float64Array(64), choose = (list, prev, x, z, key, r, bias) => { used.fill(0); let n = 0; for (let i = prev.length - 1; i >= 0; i--) { const p = prev[i], d = abs(p.x - x) + abs(p.z - z); if (d > 75) continue; const j = list.indexOf(p[key]); if (j >= 0) used[j] += d < 34 ? 4 / (d * .2 + 1) : .3; n++; } 
    if (key === 'style') { near8.length = 0; for (const p of prev) { const d = hypot(p.x - x, p.z - z); let i = near8.length; if (i > 7 && d >= near8[7].d) continue; while (i && near8[i - 1].d > d) i--; near8.splice(i, 0, { d, s: p.style }); if (near8.length > 8) near8.pop(); } for (let j = 0; j < list.length; j++) { let c = 0; for (const q of near8) if (q.s === list[j]) c++; if (c > 1) used[j] += 9; else used[j] += c; } }   // never three of a kind among neighbours while there is another
    let best = 0, s = 1e9; for (let j = 0; j < list.length; j++) { const v = used[j] + r() * .45 + (bias ? bias(list[j]) : 0); if (v < s) { s = v; best = j; } } return list[best]; };
  /** Back extensions: a form that fits the size, a skin that the neighbours do not all have. Those of one yard share their pages: a clump is one building to everything else. */
  function clumps(items, bigs, X, Z) {
    const out = [], cells = new Map(), pv = []; for (const it of items) {
      const E = edges(it.p, [], X, Z); if (E.length < 3) continue; const b = { it, E, P: E.map(e => [e.ax, e.az]), X, Z, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, wing: true }; for (const p of b.P) { b.x0 = min(b.x0, p[0]); b.x1 = max(b.x1, p[0]); b.z0 = min(b.z0, p[1]); b.z1 = max(b.z1, p[1]); } b.x = (b.x0 + b.x1) / 2; b.z = (b.z0 + b.z1) / 2;
      const n = it.p.length / 2, q = i => [it.p[i * 2] - X, it.p[i * 2 + 1] - Z]; wing.shape(b, (it.at || []).map(i => [q(i % n), q((i + 1) % n)])); const L = Object.keys(wing.SKINS), a = max(0, ['vic', 'inter', 'post', 'new'].indexOf(it.age)); b.style = b.form === 'glass' ? 'glass' : choose(L.map(k => (b.form === 'left' || b.form === 'right' ? 'side' : b.form) + '-' + k), pv, b.x, b.z, 'style', rng(it.s * 17 + 5), s => wing.SKINS[s.split('-')[1]][a]); b.skin = b.style.split('-')[1]; pv.push(b); known.set(it, b); out.push(b);
      const key = floor(b.x / 28) + ',' + floor(b.z / 28); let c = cells.get(key); if (!c || c.parts.length > 7) cells.set(key, c = { it: { k: 'wing' }, parts: [], X, Z, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, wp: [], tp: [], np: [], rows: [], state: 0, close: false }), bigs.push(c); c.parts.push(b); b.rows = c.rows; c.x0 = min(c.x0, b.x0); c.x1 = max(c.x1, b.x1); c.z0 = min(c.z0, b.z0); c.z1 = max(c.z1, b.z1);
    }
    return out;
  }
  function design(all_) {
    const wings = all_.filter(i => i.k === 'wing'), items = wings.length ? all_.filter(i => i.k !== 'wing') : all_;
    shops.length = 0; for (const o of items) if (o.k === 'shop') shops.push(o.p[0], o.p[1]);
    const out = [], X = floor(all_[0].p[0] / 240) * 240, Z = floor(all_[0].p[1] / 240) * 240, prev = {}, units = [], count = {}, par = (floor(X / 240) + floor(Z / 240)) & 1, h0 = abs(X * 7 + Z * 13) / 240 | 0;
    for (const it of items) {
      const E = edges(it.p, it.front, X, Z); if (E.length < 3) continue; const F = E.filter(e => e.front).sort((a, b) => b.L - a.L), main = F[0] || E.reduce((a, e) => e.L > a.L ? e : a), P = E.map(e => [e.ax, e.az]), b = { it, E, P, X, Z, main, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, wp: [], tp: [], np: [], state: 0, close: false }; for (const p of P) { b.x0 = min(b.x0, p[0]); b.x1 = max(b.x1, p[0]); b.z0 = min(b.z0, p[1]); b.z1 = max(b.z1, p[1]); }
      b.x = (b.x0 + b.x1) / 2; b.z = (b.z0 + b.z1) / 2; let m = 0; for (let i = 0; i < shops.length; i += 2) if (hypot(shops[i] - X - b.x, shops[i + 1] - Z - b.z) < 55) m++; const D = b.place = district(Z + b.z), r = rng(it.s * 17 + 5), was = it.k in KINDS || it.k === 'shop' ? it.k : 'plain', k = recast(was === it.k ? it : { ...it, k: was }, X + b.x, Z + b.z, main.L, abs(area(P)), m, rng(it.s * 29 + 3)()), pv = prev[k] ??= [], age = pool[it.age] ? it.age : 'post'; const own = styles[k]?.[age]; b.style = choose(k === 'shop' ? pool[age] : Object.keys(KINDS[k]), pv, b.x, b.z, 'style', r, k === 'garage' ? s => (it.e < 3.3) !== !!KINDS.garage[s].low1 || s === 'petrol' && ((b.x1 - b.x0) * (b.z1 - b.z0) < 110 || it.e > 7 || it.r < 3.6) ? 99 : 0 : s => (own && !own.includes(s) ? 5 : 0) + likes(D, k, s)); if (k !== it.k) b.it = { ...it, k }; pv.push(b); b.nm = h0 * 5 + (count[k] = (count[k] ?? -1) + 1);
      if (k === 'shop') { b.units = []; for (const e of (F.length ? F : [main]).slice(0, 2)) { if (e.L < 2.6) continue; if (e !== main) { const w = min(e.L, 4.6), left = (e.i + 1) % E.length === main.i, u = { e, u0: left ? e.L - w : 0, u1: left ? e.L : w }; const m = b.units[0]; if (m) { u.trade = m.trade; u.name = m.name; u.front = m.front; b.units.push(u); } continue; } const n = e.L < 9.8 ? 1 : round(e.L / 6.8), w = Array.from({ length: n }, () => .82 + r() * .4), sum = w.reduce((a, v) => a + v, 0); let at = 0; for (let i = 0; i < n; i++) { const u = { e, u0: at, u1: at += w[i] / sum * e.L }; trade(u, r); b.units.push(u); } }
        function trade(u, r) { const m = (u.u0 + u.u1) / 2, e = u.e; u.x = e.ax + e.dx * m; u.z = e.az + e.dz * m; u.trade = choose(TRADE, units, u.x, u.z, 'trade', r, t => .9 / TRADES[t].w + (t === 'empty' && u.u1 - u.u0 > 8 ? .2 : 0)); u.front = choose([...new Set(TRADES[u.trade].fronts)], units, u.x, u.z, 'front', r, f => it.age === 'vic' ? f === 'slab' ? 3 : f === 'trad' || f === 'arcade' ? -.3 : 0 : it.age === 'inter' ? f === 'arcade' ? 2 : f === 'lobby' ? -.4 : 0 : f === 'arcade' || f === 'lobby' ? 3 : f === 'trad' ? .5 : f === 'slab' ? -.3 : 0); const N = atlas.by[u.trade]; let s = -1; const o = r() * N.length | 0; for (let q = 0; q < N.length; q++) { const j = (q + o) % N.length; let d = 400; for (const v of units) if (v.name === N[j]) d = min(d, hypot(v.x - u.x, v.z - u.z)); d += (j & 1) === par ? 60 : 0; if (d > s) { s = d; u.name = N[j]; } } units.push(u); } }
      if (k !== 'park' && !KINDS[k]?.[b.style].all) { b.side = choose(SIDES, out, b.x, b.z, 'side', r, s => sideTaste(b, s)); let n = r() * ADS | 0; for (let q = 0; q < 9 && out.some(o => o.ad === n && abs(o.x - b.x) + abs(o.z - b.z) < 130); q++) n = (n + 7) % ADS; b.ad = n; }
      out.push(b); known.set(it, b);
    }
    const solid = out.slice(); for (const b of solid) b.others = solid; if (wings.length) { const w = clumps(wings, out, X, Z), o = solid.concat(w); for (const b of w) b.others = o; } return out;
  }
  const ready = b => { if (b.wing) return wing.ready(b, K, b.others, touch); if (!b.R) { touch(b, b.others); prep(b, K); } return b; };
  const parts = (b, f) => { for (const p of b.parts) try { f(p); } catch (e) { ctx.errors?.push('big wing ' + p.style + ': ' + (e.stack || e).toString().slice(0, 300)); } };
  function build(b) { if (b.parts) { W.open(b.wp, b.X, b.Z, ox, oz, 1e5, 90); T.open(b.tp, b.X, b.Z, ox, oz, 1e5, 70); parts(b, p => wing.body(ready(p), W, T, K)); W.close(); T.close(); b.state = 1; return; } ready(b); W.open(b.wp, b.X, b.Z, ox, oz, 1e5, 170); T.open(b.tp, b.X, b.Z, ox, oz, 1e5, 130); body(b, W, T, K); W.close(); T.close(); b.state = 1; }
  function dress(b) { if (b.parts) { T.open(b.np, b.X, b.Z, ox, oz, WFAR, 8); parts(b, p => wing.near(p, T)); T.close(); b.close = true; return; } T.open(b.np, b.X, b.Z, ox, oz, NEAR, 26); near(b, T, K); T.close(); T.open(b.np, b.X, b.Z, ox, oz, 85, 20); small(b, T, K); T.close(); b.close = true; }
  const drop = (list, s) => { for (const p of list) s.give(p); list.length = 0; };
  const eye = new THREE.Vector3(), far = b => { const x = max(b.x0 + b.X - eye.x, 0, eye.x - b.x1 - b.X), z = max(b.z0 + b.Z - eye.z, 0, eye.z - b.z1 - b.Z); return x * x + z * z; }, by = (a, b) => b.d - a.d;   // the nearest at the end, to be popped
  function plan() { bodies.length = nears.length = 0; for (const b of all) { b.d = far(b); if (!b.state) bodies.push(b); else if (!b.close) { if (b.d < (b.parts ? WNEAR * WNEAR : NEAR * NEAR)) nears.push(b); } else if (b.d > (b.parts ? WKEEP * WKEEP : KEEP * KEEP)) { drop(b.np, trims); b.close = false; } } bodies.sort(by); nears.sort(by); }

  const kit = {
    group, whole: true,   // a tile at once: a building chooses with its neighbours in view
    add(items) { const id = ++ids; if (!items.length) { tiles.set(id, []); return id; } const list = design(items); tiles.set(id, list); for (const b of list) all.add(b); wait = 0; return id; },
    remove(id) { for (const b of tiles.get(id) || []) { drop(b.wp, walls); drop(b.tp, trims); drop(b.np, trims); for (const i of b.rows || []) rows.give(i); all.delete(b); b.state = 9; b.gone = true; } tiles.delete(id); wait = 0; },
    setOrigin(x, z) { ox = x; oz = z; group.position.set(x, 0, z); group.updateMatrixWorld(true); walls.origin(x, z); trims.origin(x, z); },
    update() {
      eye.setFromMatrixPosition(ctx.camera.matrixWorld); if (--wait < 0) { plan(); wait = 20; } if (!bodies.length && !nears.length) return;
      const t0 = performance.now(); let b, budget = 2; if (bodies.length && bodies[bodies.length - 1].d < 3600) budget = 3;
      while (performance.now() - t0 < budget && ((b = bodies.pop()) || (b = nears.pop()))) { if (b.gone) continue; try { if (!b.state) build(b); else if (!b.close) dress(b); } catch (e) { b.state ||= 2; b.close = true; W.close(); T.close(); ctx.errors?.push('big ' + b.it.k + ' ' + b.style + ': ' + (e.stack || e).toString().slice(0, 300)); } if (!bodies.length && !nears.length) wait = 0; }
    },
    look(it) { const b = ready(known.get(it) || (design([it]), known.get(it))), S = b.S, q = c => (c ?? 0).toString(16); if (b.wing) return ['wing', b.style, S.br[0], q(S.br[1]), q(S.trc), q(S.frc), b.cov[0], q(b.cov[1]), S.g, S.d, S.l, S.w.toFixed(2), b.n, 'L' + round(b.main.L * 4), 'e' + round(b.e * 10), 'r' + round(b.r * 10), b.dk].join(' '); return [b.it.k, b.style, b.side || '', b.ad ?? '', S.br[0], q(S.br[1]), q(S.trc), q(S.frc), q(S.panc), S.covr[0], q(S.covr[1]), b.kind, b.end, 'n' + b.n, 'L' + round(b.main.L * 2), 'e' + round(b.e * 4), b.units ? b.units.map(u => [u.trade, u.name.name, u.front, q(u.f.fascia), u.f.side, u.door, u.f.v].join(':')).join('|') : 'name' + b.nm % 32].join(' '); },
    /** for the variety check: the base model, and what is in store */
    base: it => { const b = known.get(it); return b.it.k + ':' + b.style; }, fronts: it => known.get(it).units?.map(u => u.front) || [], detail: it => ready(known.get(it)), all,
    stats: () => ({ items: [...all].reduce((a, b) => a + (b.parts?.length ?? 1), 0), rows: rows.n - rows.free.length, walls: walls.n - walls.free.length, trims: trims.n - trims.free.length, todo: bodies.length + nears.length, shops: atlas.shops, names: atlas.count, uppers: UPPER.length, fronts: FRONT.length, styles: Object.fromEntries(Object.keys(KINDS).map(k => [k, Object.keys(KINDS[k]).length])) }),
  };
  return kit;
}

/** A high street of eighty odd shops, then one of everything else. */
export const demo = (X, Z) => {
  const R = rng(77), out = [], sd = () => R() * 65536 | 0, y = 0; const put = (k, pts, e, r, fl, age, front = [0], name) => out.push({ k, p: pts.flatMap(([x, z]) => [X + x, Z + z]), y, lo: y, e, r, fl, age, front, s: sd(), name });
  const box = (x, z, w, d, side, sk = 0, a = 0) => [[x, z + a], [x + w, z - a], [x + w + sk, z + side * d], [x + sk * .6, z + side * (d + sk * .4)]];
  for (const side of [-1, 1]) {
    let x = -262 + (side > 0 ? 3 : 0); const F = side * 5.02; let run = 0, age = 'vic', e = 9, r = 12, dep = 11, set = 0, k = 0;
    while (x < 42) {
      if (run-- <= 0) { age = ['vic', 'vic', 'inter', 'post', 'vic', 'inter', 'new', 'post'][(k++ + (side > 0 ? 3 : 0)) % 8]; run = age === 'new' ? 1 : 2 + (R() * 5 | 0); e = { vic: 9.6, inter: 9, post: 8.4, new: 11.8 }[age] - (R() < .3 ? 2.9 : 0); r = age === 'post' && R() < .5 || age === 'new' ? e + .4 : e + 2.6 + R() * 1.4; dep = 9 + R() * 4; set = R() < .35 ? side * R() * 1.2 : 0; if (R() < .3) x += 2.6; }
      const w = 5 + R() * R() * 4 + (R() < .1 ? 8 : 0), ee = age === 'vic' ? e + (R() - .5) * 1.1 : e, rr = r + (age === 'vic' ? (R() - .5) * .9 : 0), z = F + set, sk = (R() - .5) * .7; if (k === 3 && run === 1 && side < 0) { const c = 14; put('pub', [[x + 2, z], [x + c, z], [x + c + .5, z - 13], [x, z - 13], [x, z - 2]], 7.6, 11.6, 2, 'vic', [0, 4]); x += c + 7; continue; }
      if (k === 5 && run === 0 && side > 0) { put('civic', box(x, z, 13, 14, side, .3), 10.5, 11.2, 2, 'inter'); x += 13; continue; }
      if (R() < .4) put('shop', [[x, z], [x + w, z], [x + w + sk, z + side * dep], [x + w * .55 + sk, z + side * dep], [x + w * .55 + sk, z + side * (dep + 5)], [x + sk, z + side * (dep + 5)]], ee, rr, round((ee - 3.6) / 2.9) + 1, age); else put('shop', box(x, z, w, dep, side, sk, (R() - .5) * .2), ee, rr, round((ee - 3.6) / 2.9) + 1, age); x += w;
    }
  }
  put('church', [[-96, -44], [-85, -44], [-84.7, -72], [-88, -72], [-88, -77], [-93, -77], [-93, -72], [-96.4, -72]], 7.5, 31, 1, 'vic'); put('church', [[-20, 42], [-8, 42.4], [-8.6, 64], [-20.6, 63.6]], 6.2, 11.5, 1, 'inter');
  const A = [['pub', 22, 13, 6.4, 11, 2, 'inter'], ['flats', 26, 10, 8.2, 8.6, 3, 'post'], ['works', 34, 28, 5.6, 8.4, 1, 'vic'], ['school', 38, 13, 7.4, 11.6, 2, 'vic'], ['retail', 42, 30, 6.4, 8.8, 1, 'new'], ['office', 24, 14, 13.4, 13.9, 4, 'post'], ['garage', 20, 12, 4.6, 5.3, 1, 'new'], ['tower', 21, 18, 42.6, 45, 16, 'post'], ['church', 13, 24, 6, 11.5, 1, 'vic'], ['plain', 12, 6, 2.6, 2.9, 1, 'post'], ['works', 30, 26, 6.5, 8.4, 1, 'new'], ['civic', 24, 16, 8.6, 12.4, 2, 'vic'], ['flats', 24, 12, 12.6, 16, 4, 'vic'], ['plain', 5, 5, 2.7, 3.9, 1, 'vic']],
    B = [['flats', 30, 11, 11.4, 11.9, 4, 'new'], ['pub', 18, 11, 6.2, 9.6, 2, 'post'], ['works', 26, 18, 10.8, 14.4, 3, 'vic'], ['garage', 18, 12, 4.8, 6.4, 1, 'post'], ['school', 40, 12, 6.8, 7.2, 2, 'post'], ['church', 16, 26, 6, 13, 1, 'post'], ['retail', 36, 26, 5.4, 9.4, 1, 'post'], ['office', 20, 13, 8.8, 12.6, 3, 'vic'], ['tower', 19, 19, 31.8, 34, 12, 'post'], ['civic', 22, 14, 6.4, 6.9, 2, 'post'], ['plain', 16, 5, 2.5, 2.8, 1, 'post'], ['works', 32, 30, 5, 7, 1, 'inter'], ['flats', 28, 10, 8.4, 11.6, 3, 'inter'], ['pub', 20, 15, 6.6, 11.8, 2, 'inter'], ['plain', 6, 7, 3, 4.4, 1, 'inter']];
  for (const [side, L] of [[-1, A], [1, B]]) { let x = 62; for (const [k, w, d, e, r, fl, age] of L) { const z = side * (6 + R() * 4), sk = (R() - .5) * 1.6, q = w > 20 && R() < .6 && k !== 'garage' && k !== 'tower'; put(k, q ? [[x, z], [x + w, z + .3], [x + w + sk, z + side * d], [x + w * .6 + sk, z + side * d], [x + w * .6 + sk, z + side * (d + 8)], [x + w * .25 + sk, z + side * (d + 8)], [x + w * .25 + sk, z + side * d], [x + sk, z + side * d]] : box(x, z, w, d, side, sk), e, r, fl, age); x += w + 4 + R() * 5; } }
  return out;
};

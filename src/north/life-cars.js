// Cars, vans and buses of the north. The models are the centre's (src/cars.js, src/traffic.js), the driving follows src/traffic.js: keep left, slow for bends, keep your distance, ask before entering a junction, brake for the rider.
// Everything is drawn round an origin that moves with the rider, and the sun sees the simple models only.
import * as THREE from 'three';
import { makeCars, CAR_TYPES, CAR_SIZE, CAR_COLOURS, LIVERIES } from '../cars.js';
import { rng } from '../traffic.js';
const { sin, cos, abs, min, max, sqrt, hypot, floor, ceil, atan2, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const REACH = 380, FAR = 330, NEAR = 32, KINDS = ['hatch', 'hatch', 'hatch', 'hatch', 'city', 'estate', 'estate', 'suv', 'suv', 'suv', 'van', 'lwb'], TYPES = [...new Set(KINDS)], DEST = ['Erdington', 'Sutton Coldfield', 'City Centre', 'Wylde Green', 'Aston', 'Gravelly Hill'];

/** A material of the centre with the open sky of the north (cityLight), and with other things swapped in its shader. */
export function lend(ctx, mat, more = {}) {
  const m = mat.clone(), N = ctx.NW, own = { uCityB: { value: N.tex.b }, uCityBox: { value: new THREE.Vector4(N.meta.x0, N.meta.z0, N.meta.w, N.meta.h) }, ...more };
  m.onBeforeCompile = (s, r) => { mat.onBeforeCompile.call(mat, s, r); for (const k in own) if (s.uniforms[k]) s.uniforms[k] = own[k]; }; m.customProgramCacheKey = () => mat.customProgramCacheKey(); return m;
}
const along = (t, s, o) => { let k = clamp(s / t.d, 0, t.n - 1.0001); const i = k | 0; k -= i; o.x = lerp(t.x[i], t.x[i + 1], k); o.z = lerp(t.z[i], t.z[i + 1], k); return o; }, red = (off, t) => (t + off) % 36 < 10;

export async function makeTraffic(ctx, net, eyes) {
  const { W, phone } = ctx, R = rng(90210), group = new THREE.Group(), CARS = phone ? 16 : 40, BUSES = phone ? 1 : 3, all = [], A = {}, B = {}, O = { x: 0, z: 0 }; group.name = 'north traffic';
  // ---- drawing: near and far model and glass of each type, one soft patch for all
  const src = (await makeCars(ctx, 0)).group.children, dyn = (n, k) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage), paints = new Map(), lent = m => { if (!paints.has(m)) paints.set(m, lend(ctx, m)); return paints.get(m); };
  const mesh = (g, m, cap, extra) => { const geo = new THREE.BufferGeometry(); for (const k in g.attributes) if (!g.attributes[k].isInstancedBufferAttribute) geo.setAttribute(k, g.attributes[k]); geo.setIndex(g.index); if (extra) { geo.setAttribute('iA', dyn(cap, 4)); geo.setAttribute('iB', dyn(cap, 4)); } const o = new THREE.InstancedMesh(geo, m, cap); o.instanceMatrix = dyn(cap, 16); o.count = 0; o.visible = false; o.frustumCulled = false; o.receiveShadow = true; group.add(o); return o; };
  /** the sun sees `all`, the camera the first `mine` of them */
  const cast = o => { o.castShadow = true; o.onBeforeShadow = () => { o.count = o.all; }; o.onAfterShadow = () => { o.count = o.mine; }; };
  const looks = {}; for (const k of TYPES) { const i = CAR_TYPES.indexOf(k) * 3, m = lent(src[i].material), l = looks[k] = { near: mesh(src[i].geometry, m, CARS, true), glass: null, far: mesh(src[i + 2].geometry, m, CARS, true), a: [], b: [], tris: 0 }; l.glass = mesh(src[i + 1].geometry, lent(src[i + 1].material), CARS); l.glass.instanceMatrix = l.near.instanceMatrix; l.glass.renderOrder = 3; cast(l.far); }
  const patch = mesh(src.at(-1).geometry, src.at(-1).material, CARS + BUSES); patch.renderOrder = 1; patch.receiveShadow = false;
  // the bus, found among the centre's meshes by its size: 11 m long, and its wheel
  const bus = []; let wheel = null, board = null; for (const o of ctx.mods.traffic?.group?.children ?? []) { if (!o.isInstancedMesh || !o.material.isMeshStandardMaterial) continue; o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, l = b.max.z - b.min.z, h = b.max.y - b.min.y; if (l > 9.5 && l < 11.4 && h > 1.5 && b.max.x > 1.1 && b.max.x < 1.6) bus.push(mesh(o.geometry, lent(o.material), BUSES)); else if (abs(l - .94) < .02 && abs(h - .94) < .02 && !wheel) wheel = mesh(o.geometry, lent(o.material), BUSES * 4); }
  const hasBus = bus.length > 0 && !!wheel; if (hasBus) {
    for (const o of bus) { if (o.material.transparent) o.renderOrder = 5; else if (o.material.isMeshPhysicalMaterial) { o.castShadow = true; } }
    const c = document.createElement('canvas'); c.width = 512; c.height = 64 * DEST.length; const g = c.getContext('2d'); g.fillStyle = '#050505'; g.fillRect(0, 0, 512, c.height); g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = '600 46px "Arial Narrow", Arial, sans-serif'; g.fillStyle = '#ffb52e'; DEST.forEach((t, i) => g.fillText(t, 256, i * 64 + 34, 490)); g.fillStyle = 'rgba(0,0,0,.42)'; for (let i = 0; i < 512; i += 4) g.fillRect(i, 0, 1, c.height); for (let i = 0; i < c.height; i += 4) g.fillRect(0, i, 512, 1);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = phone ? 2 : 8; const m = new THREE.MeshBasicMaterial({ map: t }); m.color.multiplyScalar(1.7); m.onBeforeCompile = s => { s.vertexShader = 'attribute float row;\n' + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vec2(uv.x, (uv.y + ${DEST.length - 1}. - row) / ${DEST.length}.);`); }; m.customProgramCacheKey = () => 'north bus';
    board = mesh(new THREE.PlaneGeometry(1, 1), m, BUSES * 2); board.receiveShadow = false; board.geometry.setAttribute('row', dyn(BUSES * 2, 1));
  }
  const col = new THREE.Color(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), M = new Float32Array(16), WHEELS = [[1.1, 2.72, 1], [-1.1, 2.72, 1], [1.1, -3.08, 0], [-1.1, -3.08, 0]];
  const send = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };

  // ---- the vehicles
  for (let i = 0; i < CARS + (hasBus ? BUSES : 0); i++) {
    const b = i >= CARS, t = KINDS[R() * KINDS.length | 0], s = CAR_SIZE[t], z = b ? { len: 10.9, hw: 1.275, wb: 5.8, fo: 2.72, rim: .47 } : { len: s.length, hw: s.width / 2, wb: s.wheelbase, fo: s.front - s.wheelbase / 2, rim: s.wheel }, n = b ? 6 : 3, liv = t === 'lwb' && !b ? 1 + i % 7 : 0; col.setHex(liv ? LIVERIES[liv - 1][1] : t === 'van' ? (R() < .6 ? 0xe4e6e6 : 0x5d6268) : CAR_COLOURS[R() * CAR_COLOURS.length | 0]);
    all.push({ i, bus: b, key: b ? 'bus' : 'car', type: b ? 'bus' : t, ...z, livery: liv, r: col.r, g: col.g, b: col.b, no: (i * 29 + 7) % 64, row: i % DEST.length, brake: 0, route: [], s: 0, v: 0, roll: 0, steer: 0, lock: null, hold: [], ask: null, askD: 0, askDir: 0, waited: 0, stuck: 0, on: false, x: 0, y: 0, z: 0, h: 0, p: 0, d: 0, late: 0, next: null, nd: 0, mood: .86 + R() * .24, c: Array.from({ length: n }, () => ({ x: 0, z: 0, r: b ? 1.36 : .98 })) });
  }
  const total = v => { let l = 0; for (const s of v.route) l += s.len; return l; }, spot = (v, d, o) => { const r = v.route; for (let i = 0; i < r.length; i++) { const s = r[i]; if (d <= s.len || i === r.length - 1) return along(s.t, d, o); d -= s.len; } return o; };
  const near = (l, d) => { const e = l.t.n - 1; return hypot(l.t.x[e] - P.x, l.t.z[e] - P.z) < d; }, P = { x: 0, z: 0, fx: 0, fz: -1, v: 0 };
  const want = (n, v) => (n.w[v.bus ? 1 : 0] + (v.bus ? .005 : .05)) * n.straight * (n.to.exit === 2 ? near(n.to, 220) ? .001 : .3 : 1);
  function pick(l, v) { if (l.link) return l.to[v.key] ? l.to : null; let w = 0; for (const n of l.next) if (n[v.key]) w += want(n, v); w *= R(); let q = null; for (const n of l.next) if (n[v.key]) { q = n; w -= want(n, v); if (w <= 0) break; } return q; }
  function grow(v) { let l = total(v), g = 0; while ((l < v.s + 70 || net.cross(v.route.at(-1))) && g++ < 30) { const n = pick(v.route.at(-1), v); if (!n) break; v.route.push(n); l += n.len; } return l; }
  function settle(v) {                                                    // both axles stand on the path, the body lies between them
    spot(v, v.s - v.fo, A); spot(v, v.s - v.fo - v.wb, B); const dx = A.x - B.x, dz = A.z - B.z, l = hypot(dx, dz) || 1, u = dx / l, w = dz / l, ya = W.ground(A.x, A.z), yb = W.ground(B.x, B.z); v.x = (A.x + B.x) / 2; v.z = (A.z + B.z) / 2; v.h = atan2(u, w); v.ax = A.x; v.az = A.z; v.y = (ya + yb) / 2; v.p = atan2(ya - yb, l);
    const n = v.c.length, e = v.len / 2 - v.c[0].r * .8, f = v.fo + v.wb / 2 - v.len / 2; for (let i = 0; i < n; i++) { const d = f + lerp(e, -e, i / (n - 1)), c = v.c[i]; c.x = v.x + u * d; c.z = v.z + w * d; } spot(v, v.s - v.fo + 1.4, A); let k = atan2(A.x - v.ax, A.z - v.az) - v.h; k = atan2(sin(k), cos(k)); v.steer += (clamp(k * 1.4, -.6, .6) - v.steer) * .35;
  }
  const seen = v => { const n = v.c.length - 1, h = v.bus ? 4.3 : 1.5; return eyes.seen(v.c[0].x, v.c[0].z, h, 45, v.bus ? 420 : FAR) || eyes.seen(v.c[n >> 1].x, v.c[n >> 1].z, h, 45, v.bus ? 420 : FAR) || eyes.seen(v.c[n].x, v.c[n].z, h, 45, v.bus ? 420 : FAR); };
  // ---- where a new one may appear: anywhere on the lanes near the rider that he cannot see
  const lots = { car: { l: [], w: [], sum: 0 }, bus: { l: [], w: [], sum: 0 } }, mid = { x: 1e9, z: 0, v: -1 };
  function survey() { mid.x = P.x; mid.z = P.z; mid.v = net.version; for (const k of ['car', 'bus']) { const L = lots[k], j = k === 'bus' ? 1 : 0; L.l.length = L.w.length = 0; L.sum = 0; for (const s of net.lanes) if (s[k] && !s.link && s.w[j] && s.len > (j ? 16 : 8) && !net.cross(s)) { const i = s.t.n >> 1, d = hypot(s.t.x[i] - P.x, s.t.z[i] - P.z); if (d < REACH + s.len / 2) { L.l.push(s); L.w.push(L.sum += s.w[j] * s.len * (d < 200 ? 1 : .4)); } } } want40 = Math.round(clamp(lots.car.sum / 75, 3, CARS)); wantBus = Math.round(clamp(lots.bus.sum / 500, 0, BUSES)); }
  let want40 = CARS, wantBus = BUSES;
  function place(v, first, tries) {
    const L = lots[v.key]; if (!L.sum) return false;
    for (let q = 0; q < tries; q++) {
      const w = R() * L.sum; let a = 0, b = L.l.length - 1; while (a < b) { const m = a + b >> 1; L.w[m] < w ? a = m + 1 : b = m; } const l = L.l[a]; if (l.dead) continue; const s = lerp(v.len + 1, l.len - .5, R()); if (s > l.len - .4 || l.pins?.some(p => s > p.s0 && s - v.len < p.s1)) continue; v.route.length = 0; v.route.push(l); v.s = s; settle(v); const d = hypot(v.x - P.x, v.z - P.z); if (d > REACH - 5 || d < (first ? 9 : 45)) continue;
      let free = true; for (const o of all) if (o !== v && o.on && abs(o.x - v.x) < 26 && abs(o.z - v.z) < 26) for (const c of o.c) for (const e of v.c) if ((c.x - e.x) ** 2 + (c.z - e.z) ** 2 < 30) free = false; if (!free || !first && seen(v)) continue;
      { let d = l.len - v.s; for (const p of l.pins ?? []) if (p.s0 > v.s) d = min(d, p.s0 - v.s); v.v = min(l.v[min(l.t.n - 1, v.s / l.t.d | 0)] * .7, sqrt(3 * max(0, d - .7))); }      // slow enough to stop where it may have to v.on = true; v.stuck = v.waited = v.late = 0; v.lock = null; v.hold.length = 0; v.ask = null; v.steer = 0; grow(v); return true;
    }
    v.on = false; return false;
  }
  /** May v go into pinch p (one car wide), number i of its route, d metres ahead? Only if nobody comes the other way there, or in any other it must pass before there is room to stand again: who is in can always get out. */
  function enter(v, i, p, d) {
    const r = v.route, all4 = [], need = v.len + .8; let l = r[i], k = l.pins.indexOf(p), last = p, a = 0, room = 0; for (;;) { all4.push({ at: p, lane: l }); last = p; a = p.s1; room = p.room; if (room >= need) break; if (l.pins[++k]) { p = l.pins[k]; continue; } let q; do q = r[++i]; while (q && (q.link || q.len < need && !q.pins)); if (!q) { room = 99; break; } l = q; k = 0; a = 0; if (!l.pins) { room = l.len; break; } if (l.pins[0].s0 >= need) { room = l.pins[0].s0; break; } p = l.pins[0]; }
    const end = a + room; room -= need; v.ask = null; for (const o of all) { if (o === v || !o.on) continue; for (const h of o.hold) for (const q of all4) if (h.at.pin === q.at.pin && h.at.dir !== q.at.dir) { v.why = 'pin' + o.i; return false; } if (o.hold.some(h => h.at === last)) { room -= o.len + 1.8; continue; } if (o.v < 3) { let e = 0; for (const q of o.route) { if (q === l) { const at = o.s - e; if (at > a && at - o.len < end) room -= o.len + 1.8; break; } e += q.len; } } }
    if (room < 0) { v.why = 'room' + room.toFixed(); return false; } if (v.waited < 6) for (const o of all) if (o !== v && o.on && o.ask && o.askD < d && all4.some(q => q.at.pin === o.ask && q.at.dir !== o.askDir)) { v.ask = null; return false; } v.ask = all4[0].at.pin; v.askD = d; v.askDir = all4[0].at.dir;      // whoever is nearer goes first
    if (P.v > .5) for (const { at: { pin: q, dir } } of all4) { const dx = q.x1 - q.x0, dz = q.z1 - q.z0, n = hypot(dx, dz) || 1, a = ((P.x - q.x0) * dx + (P.z - q.z0) * dz) / n, b = abs((P.x - q.x0) * dz - (P.z - q.z0) * dx) / n; if (b < 5 && (P.fx * dx + P.fz * dz) / n * dir < -.4 && (dir > 0 ? a > -2 && a < n + P.v * 2 : a < n + 2 && a > -P.v * 2)) return false; }     // the rider in there counts as well
    v.hold.push(...all4.filter(q => !v.hold.some(h => h.at === q.at))); v.ask = null; v.waited = 0; return true;
  }
  const N = 48, PX = new Float64Array(N), PZ = new Float64Array(N);
  function drive(v, dt, time, people) {
    const end = grow(v), brake = v.bus ? 1.7 : 2.3, look = min(56, v.v * v.v / (2 * brake) + v.v * .6 + 7), r = v.route; let base = 0, vt = 99, need = 0, waiting = false, blocked = false; const shut = p => p.s0 < v.len + .8, inside = l => l.link || !!net.cross(l); const stop = d => { vt = min(vt, sqrt(2 * brake * max(0, d))); }, urgent = (d, lead = 0) => { need = max(need, (v.v * v.v - lead * lead) / (2 * max(.15, d))); };
    v.next = null; while (v.lock?.into) v.lock = v.lock.into; if (v.lock) { let keep = false, e = 0; for (const s of r) { e += s.len; if (e > v.s - v.len - .6 && net.cross(s) === v.lock) { keep = true; break; } if (e - s.len > v.s + 60) break; } if (!keep) v.lock = null; }
    v.ask = null; for (let q = v.hold.length - 1; q >= 0; q--) { const p = v.hold[q]; let e = 0, i = 0; while (i < r.length && r[i] !== p.lane) e += r[i++].len; if (i === r.length || v.s - v.len - .3 > e + p.at.s1) v.hold.splice(q, 1); }
    for (let i = 0; i < r.length; i++) {                                    // what the road itself asks for
      const s = r[i], a = base - v.s; if (a > look) break;
      for (let q = max(0, floor((v.s - base) / s.t.d)); q < s.t.n; q += 2) { const d = max(0, base + q * s.t.d - v.s); if (d > look) break; const k = s.v[q] * v.mood; vt = min(vt, sqrt(k * k + 2 * brake * d)); }
      if (s.red >= 0) { const d = base + s.len - .4 - v.s; if (d > -.2 && d < look && red(s.red, time) && d > v.v * v.v / 6.8 - .5) { stop(d - .3); waiting = true; break; } }
      if (s.pins && (i === 0 || !shut(s.pins[0]))) for (const p of s.pins) { const d = base + p.s0 - v.s; if (d > look) break; if (d > -1.5 && !v.hold.some(h => h.at === p) && !enter(v, i, p, d)) { stop(d - .4); if (v.v < .3) v.waited += dt; blocked = true; break; } }
      if (!blocked && !inside(s)) { let j = i + 1, e = base + s.len; while (j < r.length && inside(r[j])) e += r[j++].len; const q = r[j]?.pins?.[0], d = base + s.len - v.s; if (j > i + 1 && q && shut(q) && d < look && !v.hold.some(h => h.at === q) && !enter(v, j, q, d)) { stop(d - .4); if (v.v < .3) v.waited += dt; blocked = true; } }   // the pinch begins at the next junction: wait on this side of it
      const X = net.cross(s); if (X && X !== v.lock && a > -1.5 && !(i && net.cross(r[i - 1]) === X)) {   // ask for the junction: nobody inside or about to come through whose way crosses mine, and room behind it
        let j = i, e = base; while (j < r.length && net.cross(r[j]) === X) e += r[j++].len; v.next = X; v.nd = a; let free = !v.lock || a < 6; const push = v.waited > 9, p = i && r[i - 1]; if (p) for (const o of all) if (o !== v && o.on && o.lock !== X) { let f = 0; for (const x of o.route) { if (x === p) { if (o.s - f > v.s - base + p.len && o.s - f < p.len + 1) free = false; break; } f += x.len; } }      // in turn: not before the car in front has leave to go
        for (const o of all) if (free && o !== v && o.on && (o.lock === X || !push && o.next === X && o.nd < o.v * 3 + 2 && o.v > 2 && o.route[0].c > (r[max(0, i - 1)].c))) for (const x of o.route) if (net.cross(x) === X && !(v.waited > 25 && o.stuck > 15)) { for (let m = i; m < j; m++) if (net.clash(r[m], x)) { free = false; v.why = 'clash' + o.i + (o.lock === X); break; } if (!free) break; }
        if (free) for (let d = 1; d < v.len + 2.5 && free; d += 2) { spot(v, e + d, A); for (const o of all) if (o !== v && o.on && o.v < 2.2 && abs(o.x - A.x) < 9 && abs(o.z - A.z) < 9 && o.c.some(c => (c.x - A.x) ** 2 + (c.z - A.z) ** 2 < 3)) { free = false; v.why = 'exit' + o.i; break; } }
        const q = r[j]; if (free && q) { let used = 0; for (const o of all) if (o !== v && o.on && abs(o.x - v.x) < 150 && abs(o.z - v.z) < 150) { let f = 0; for (const x of o.route) { if (x === q) { const at = o.s - f; if (at - o.len < q.len && (at > 0 || o.lock)) used += o.len + 1.8; break; } f += x.len; } } if (used && used + v.len + .5 > q.len) { free = false; v.why = 'full' + used.toFixed() + '/' + q.len.toFixed(); } }      // everyone on that street and on the way into it must fit: nobody ends up standing on the junction
        if (free && a < 25 && P.v > .8 && abs(P.x - v.x) < 45 && abs(P.z - v.z) < 45 && (P.x - v.x) * sin(v.h) + (P.z - v.z) * cos(v.h) > 0 && P.fx * sin(v.h) + P.fz * cos(v.h) < .7) for (let m = i; m < j && free; m++) for (let q = 0; q < r[m].t.n && free; q += 3) for (let k = 0; k < 3.5; k += .5) if ((P.x + P.fx * P.v * k - r[m].t.x[q]) ** 2 + (P.z + P.fz * P.v * k - r[m].t.z[q]) ** 2 < 4.5) { free = false; break; }   // the rider comes first
        if (free) { v.lock = X; v.next = null; v.waited = 0; } else { stop(a - .7); if (v.v < .3) v.waited += dt; waiting = true; break; }
      }
      base += s.len; if (blocked) { waiting = true; break; }
    }
    v.last = end < v.s + 60; if (v.last) stop(end - v.s - .6);
    v.waiting = waiting; const n = min(N - 1, ceil(look / 1.2)); { let i = 0, b = 0; for (let k = 0; k <= n; k++) { const d = v.s + k * 1.2 - .6; while (i < r.length - 1 && d - b > r[i].len) b += r[i++].len; along(r[i].t, d - b, A); PX[k] = A.x; PZ[k] = A.z; } } const ux = sin(v.h), uz = cos(v.h);
    const hit = (x, z, r) => { r *= r; for (let i = 0; i <= n; i++) { const a = PX[i] - x, b = PZ[i] - z; if (a * a + b * b < r) return i * 1.2 - .6; } return -1; };
    for (const o of all) { if (o === v || !o.on || abs(o.x - v.x) > look + 14 || abs(o.z - v.z) > look + 14) continue; const c0 = ux * sin(o.h) + uz * cos(o.h), slack = c0 < -.6 || o.waiting ? -.12 : .14; for (const c of o.c) { if ((c.x - v.ax) * ux + (c.z - v.az) * uz < 0) continue; const d = hit(c.x, c.z, v.hw + c.r + slack); if (d < 0) continue; const g = d - 1.1 - (c0 > .5 ? .8 : .3), lead = max(0, o.v * c0); vt = min(vt, sqrt(lead * lead + 2 * brake * max(0, g))); urgent(g + .5, lead); } }
    if (abs(P.x - v.x) < look + 8 && abs(P.z - v.z) < look + 8 && (P.x - v.ax) * ux + (P.z - v.az) * uz > -v.fo) { const d = hit(P.x, P.z, v.hw + .85); if (d >= 0) { const lead = max(0, (P.fx * ux + P.fz * uz) * P.v), g = d - 1.7; vt = min(vt, sqrt(lead * lead * .9 + 2 * brake * max(0, g))); urgent(g + .6, lead); if (g < .1 && lead < .5) vt = 0; } }
    for (const c of people) if (abs(c.x - v.x) < look + 5 && abs(c.z - v.z) < look + 5) { const d = hit(c.x, c.z, v.hw + c.r - .1); if (d >= 0) { stop(d - 1.2); urgent(d - .6); } }
    const was = v.v; v.v = v.v > vt ? max(vt, v.v - max(brake * 1.5, min(9, need * 1.15)) * dt) : min(vt, v.v + (v.bus ? .9 : 1.5) * dt); if (v.v < .03 && vt < .05) v.v = 0; v.s += v.v * dt; v.roll = (v.roll + v.v * dt / v.rim) % (2 * PI); v.brake += ((v.v < was - .3 * dt || v.v < .05 ? 1 : 0) - v.brake) * min(1, dt * 9); v.stuck = v.v < .1 ? v.stuck + dt : 0;
    while (r.length > 1 && r[0].len < v.s - v.len - 3) { v.s -= r[0].len; r.shift(); } settle(v);
  }

  // ---- drawing
  const pose = (x, y, z, h, p) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(-p, h, 0)), _s);
  function soft(v, w, l, c) { const j = patch.count++, b = patch.instanceMatrix.array, u = j * 16; for (let q = 0; q < 3; q++) { b[u + q] = M[q] * w; b[u + 4 + q] = M[4 + q]; b[u + 8 + q] = M[8 + q] * l; b[u + 12 + q] = M[12 + q] + M[8 + q] * c + M[4 + q] * .015; } b[u + 15] = 1; }
  function matrix(v) { const s = sin(v.h), c = cos(v.h), sp = sin(v.p), cp = cos(v.p); M[0] = c; M[1] = 0; M[2] = -s; M[4] = -s * sp; M[5] = cp; M[6] = -c * sp; M[8] = s * cp; M[9] = sp; M[10] = c * cp; M[12] = v.x - O.x; M[13] = v.y; M[14] = v.z - O.z; M[15] = 1; }
  function put(o, j, v) { o.instanceMatrix.array.set(M, j * 16); const a = o.geometry.attributes.iA.array, b = o.geometry.attributes.iB.array; j *= 4; a[j] = v.r; a[j + 1] = v.g; a[j + 2] = v.b; a[j + 3] = v.no; b[j] = v.roll; b[j + 1] = v.steer; b[j + 2] = v.brake; b[j + 3] = v.livery; }
  function draw() {
    group.position.set(O.x, 0, O.z); patch.count = 0; for (const k of TYPES) looks[k].a.length = looks[k].b.length = 0; if (hasBus) { for (const o of bus) o.count = 0; wheel.count = board.count = 0; }
    for (const v of all) { if (!v.on || !eyes.draw(v.x, v.z, v.bus ? 6 : 3)) continue; if (!v.bus) { (v.d < NEAR ? looks[v.type].a : looks[v.type].b).push(v); continue; }
      const off = v.fo + v.wb / 2 - v.len / 2; pose(v.x - O.x + sin(v.h) * off, v.y, v.z - O.z + cos(v.h) * off, v.h, v.p); for (const o of bus) o.setMatrixAt(o.count++, _m); M.set(_m.elements); soft(v, 3.1, 11.8, 0); if (v.d < 180) for (const [x, z, f] of WHEELS) { _e.set(v.roll, f ? v.steer : 0, 0); _n.compose(_p.set(x, .47, z), _q.setFromEuler(_e), _s).premultiply(_m); wheel.setMatrixAt(wheel.count++, _n); }
      if (v.d < 180) for (const [x, y, z, yaw, w, h] of [[0, 2.6, 5.415, 0, 1.7, .36], [1.281, 2.5, 2.9, PI / 2, 1.25, .2]]) { _e.set(yaw ? 0 : -.05, yaw, 0); _n.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(w, h, 1)).premultiply(_m); _s.set(1, 1, 1); board.geometry.attributes.row.array[board.count] = v.row; board.setMatrixAt(board.count++, _n); } }
    for (const k of TYPES) { const l = looks[k], { a, b, near: n, far: f, glass: g } = l, s = CAR_SIZE[k]; for (let i = 0; i < b.length; i++) { matrix(b[i]); put(f, i, b[i]); if (b[i].d < 120) soft(b[i], s.width + .5, s.length + .5, (s.front + s.rear) / 2); } for (let i = 0; i < a.length; i++) { matrix(a[i]); put(n, i, a[i]); put(f, b.length + i, a[i]); soft(a[i], s.width + .5, s.length + .5, (s.front + s.rear) / 2); }
      n.count = g.count = a.length; n.visible = g.visible = a.length > 0; f.count = f.mine = b.length; f.all = a.length + b.length; f.visible = f.all > 0; for (const [o, m] of [[n, a.length], [f, f.all]]) if (m) { send(o.instanceMatrix, m); send(o.geometry.attributes.iA, m); send(o.geometry.attributes.iB, m); } }
    patch.visible = patch.count > 0; if (patch.count) send(patch.instanceMatrix, patch.count); if (hasBus) { for (const o of [...bus, wheel, board]) { o.visible = o.count > 0; if (o.count) send(o.instanceMatrix, o.count); } if (board.count) send(board.geometry.attributes.row, board.count); }
  }
  let turn = 0, tick = 0;
  /** fresh: the rider has just landed here, so everyone may appear at once */
  function update(dt, time, rider, fresh, people) {
    Object.assign(P, rider); tick++; if (fresh || mid.v !== net.version && tick % 30 === 0 || hypot(P.x - mid.x, P.z - mid.z) > 40) survey();
    if (fresh) { for (const v of all) v.on = false; let a = 0, b = 0; for (const v of all) if (v.bus ? b < wantBus : a < want40) if (place(v, true, 14)) v.bus ? b++ : a++; }
    let cars = 0, buses = 0; for (const v of all) if (v.on) { let dead = false; for (const l of v.route) if (l.dead) dead = true; if (dead) { v.on = false; continue; } v.bus ? buses++ : cars++; }
    const v0 = all[turn = (turn + 1) % all.length], d0 = hypot(v0.x - P.x, v0.z - P.z);   // one a frame: is it far away, stuck or gone?
    if (!v0.on) { if (v0.bus ? buses < wantBus : cars < want40) place(v0, false, 2); } else if ((d0 > REACH || v0.stuck > 40 || (v0.bus ? buses > wantBus : cars > want40 + 2) || v0.last && total(v0) - v0.s < 9) && !seen(v0) || d0 > REACH + 60) v0.on = false;
    for (const v of all) if (v.on) { v.d = hypot(v.x - eyes.x, v.z - eyes.z); v.late += dt; if (v.d < 110 || (tick + v.i) % 2 === 0) { drive(v, v.late, time, people); v.late = 0; } }   // far ones think every other frame
    draw();
  }
  return { group, update, all, origin(x, z) { O.x = x; O.z = z; }, hide() { for (const v of all) v.on = false; draw(); }, get count() { let n = 0; for (const v of all) if (v.on) n++; return n; } };
}

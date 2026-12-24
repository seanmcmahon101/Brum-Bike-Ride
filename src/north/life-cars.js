// Cars, vans, buses and cyclists of the north. The models are the centre's (src/cars.js, src/traffic.js), the driving follows src/traffic.js: keep left, slow for bends, keep your distance, ask before entering a junction, brake for the rider.
// Each has a lane and stands `o` metres to the right of its middle: that is how they go round a bicycle or a bus at its stop (1.5 m away from it, and only when the other lane is free), and make room for whoever comes towards them.
// At the edge of the centre a car changes hands: src/traffic.js drives it on from there, and the other way round.
// Everything is drawn round an origin that moves with the rider, and the sun sees the simple models only.
import * as THREE from 'three';
import { makeCars, CAR_TYPES, CAR_SIZE, CAR_COLOURS, LIVERIES } from '../cars.js';
import { rng } from '../traffic.js';
import { cyclists } from './life-models.js';
import { makeFast } from './life-fast.js';
const { sin, cos, abs, min, max, sqrt, hypot, floor, ceil, atan2, PI } = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const REACH = 380, FAR = 330, NEAR = 27, KINDS = ['hatch', 'hatch', 'hatch', 'hatch', 'city', 'estate', 'estate', 'suv', 'suv', 'suv', 'van', 'lwb'], TYPES = [...new Set(KINDS), 'cab'], DEST = ['Erdington', 'Sutton Coldfield', 'City Centre', 'Wylde Green', 'Aston', 'Gravelly Hill'];

/** A material of the centre with the open sky of the north (cityLight), and with other things swapped in its shader. */
export function lend(ctx, mat, more = {}) {
  const m = mat.clone(), N = ctx.NW, own = { uCityB: { value: N.tex.b }, uCityBox: { value: new THREE.Vector4(N.meta.x0, N.meta.z0, N.meta.w, N.meta.h) }, ...more };
  m.onBeforeCompile = (s, r) => { mat.onBeforeCompile.call(mat, s, r); for (const k in own) if (s.uniforms[k]) s.uniforms[k] = own[k]; }; m.customProgramCacheKey = () => mat.customProgramCacheKey(); return m;
}
/** The cars' paint with indicators: the brake light's number carries them, 2 for the left ones, 4 for the right. */
function winking(ctx, mat, S) {
  const m = lend(ctx, mat), old = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { old(s, r); const n = v => v.toFixed(3); s.vertexShader = 'varying float vWink;\n' + s.vertexShader.replace('vBrake = iB.zw;', 'vWink = floor(iB.z * .5 + .01); vBrake = vec2(iB.z - vWink * 2., iB.w);');
    s.fragmentShader = 'varying float vWink;\n' + s.fragmentShader.replace('totalEmissiveRadiance += gE;', `totalEmissiveRadiance += gE; if (vWink > .5 && (vWink < 1.5) == (vL.x > 0.) && abs(vL.x) > ${n(S.width / 2 - .2)} && abs(vL.y - ${n(S.height * .44)}) < .055 && (vL.z > ${n(S.front - .42)} || vL.z < ${n(S.rear + .3)})) totalEmissiveRadiance += vec3(2.6, .85, .02);`); };
  m.customProgramCacheKey = () => 'north car ' + S.length; return m;
}
const along = (t, s, o) => { let k = clamp(s / t.d, 0, t.n - 1.0001); const i = k | 0; k -= i; o.x = lerp(t.x[i], t.x[i + 1], k); o.z = lerp(t.z[i], t.z[i + 1], k); return o; }, red = (off, t) => (t + off) % 36 < 10;

export async function makeTraffic(ctx, net, eyes) {
  const { W, phone } = ctx, R = rng(90210), group = new THREE.Group(), CARS = phone ? 16 : 40, BUSES = phone ? 1 : 3, BIKES = phone ? 2 : 6, MOTOR = phone ? 14 : 84, CAP = CARS + MOTOR, all = [], A = {}, B = {}, O = { x: 0, z: 0 }; group.name = 'north traffic';
  // ---- drawing: near and far model and glass of each type, one soft patch for all
  const src = (await makeCars(ctx, 0)).group.children, dyn = (n, k) => new THREE.InstancedBufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage), paints = new Map(), lent = m => { if (!paints.has(m)) paints.set(m, lend(ctx, m)); return paints.get(m); };
  const mesh = (g, m, cap, extra) => { const geo = new THREE.BufferGeometry(); for (const k in g.attributes) if (!g.attributes[k].isInstancedBufferAttribute) geo.setAttribute(k, g.attributes[k]); geo.setIndex(g.index); if (extra) { geo.setAttribute('iA', dyn(cap, 4)); geo.setAttribute('iB', dyn(cap, 4)); } const o = new THREE.InstancedMesh(geo, m, cap); o.instanceMatrix = dyn(cap, 16); o.count = 0; o.visible = false; o.frustumCulled = false; o.receiveShadow = true; group.add(o); return o; };
  /** the sun sees `all`, the camera the first `mine` of them */
  const cast = o => { o.castShadow = true; o.onBeforeShadow = () => { o.count = o.all; }; o.onAfterShadow = () => { o.count = o.mine; }; };
  const looks = {}; for (const k of TYPES) { const i = CAR_TYPES.indexOf(k) * 3, m = winking(ctx, src[i].material, CAR_SIZE[k]), l = looks[k] = { near: mesh(src[i].geometry, m, CAP, true), glass: null, far: mesh(src[i + 2].geometry, m, CAP, true), a: [], b: [], tris: 0 }; l.glass = mesh(src[i + 1].geometry, lent(src[i + 1].material), CAP); l.glass.instanceMatrix = l.near.instanceMatrix; l.glass.renderOrder = 3; cast(l.far); }
  const patch = mesh(src.at(-1).geometry, src.at(-1).material, CAP + BUSES + BIKES); patch.renderOrder = 1; patch.receiveShadow = false;
  // the bus, found among the centre's meshes by its size: 11 m long, and its wheel
  const bus = []; let wheel = null, board = null; for (const o of ctx.mods.traffic?.group?.children ?? []) { if (!o.isInstancedMesh || !o.material.isMeshStandardMaterial) continue; o.geometry.boundingBox ?? o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox, l = b.max.z - b.min.z, h = b.max.y - b.min.y; if (l > 9.5 && l < 11.4 && h > 1.5 && b.max.x > 1.1 && b.max.x < 1.6) bus.push(mesh(o.geometry, lent(o.material), BUSES)); else if (abs(l - .94) < .02 && abs(h - .94) < .02 && !wheel) wheel = mesh(o.geometry, lent(o.material), BUSES * 4); }
  const hasBus = bus.length > 0 && !!wheel; if (hasBus) {
    for (const o of bus) { if (o.material.transparent) o.renderOrder = 5; else if (o.material.isMeshPhysicalMaterial) { o.castShadow = true; } }
    const c = document.createElement('canvas'); c.width = 512; c.height = 64 * DEST.length; const g = c.getContext('2d'); g.fillStyle = '#050505'; g.fillRect(0, 0, 512, c.height); g.textBaseline = 'middle'; g.textAlign = 'center'; g.font = '600 46px "Arial Narrow", Arial, sans-serif'; g.fillStyle = '#ffb52e'; DEST.forEach((t, i) => g.fillText(t, 256, i * 64 + 34, 490)); g.fillStyle = 'rgba(0,0,0,.42)'; for (let i = 0; i < 512; i += 4) g.fillRect(i, 0, 1, c.height); for (let i = 0; i < c.height; i += 4) g.fillRect(0, i, 512, 1);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = phone ? 2 : 8; const m = new THREE.MeshBasicMaterial({ map: t }); m.color.multiplyScalar(1.7); m.onBeforeCompile = s => { s.vertexShader = 'attribute float row;\n' + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\nvMapUv = vec2(uv.x, (uv.y + ${DEST.length - 1}. - row) / ${DEST.length}.);`); }; m.customProgramCacheKey = () => 'north bus';
    board = mesh(new THREE.PlaneGeometry(1, 1), m, BUSES * 2); board.receiveShadow = false; board.geometry.setAttribute('row', dyn(BUSES * 2, 1));
  }
  const riders = cyclists(ctx, lend, BIKES); group.add(riders.mesh); const fast = makeFast(ctx, net, eyes, group, MOTOR, lend);
  const col = new THREE.Color(), _m = new THREE.Matrix4(), _n = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), M = new Float32Array(16), WHEELS = [[1.1, 2.72, 1], [-1.1, 2.72, 1], [1.1, -3.08, 0], [-1.1, -3.08, 0]];
  const send = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };

  // ---- the vehicles
  const MORE = hasBus ? BUSES : 0; for (let i = 0; i < CARS + MORE + BIKES; i++) {
    const b = i >= CARS && i < CARS + MORE, bike = i >= CARS + MORE, t = KINDS[R() * KINDS.length | 0], s = CAR_SIZE[t], z = bike ? { len: 1.75, hw: .3, wb: 1.02, fo: .34, rim: .34 } : b ? { len: 10.9, hw: 1.275, wb: 5.8, fo: 2.72, rim: .47 } : { len: s.length, hw: s.width / 2, wb: s.wheelbase, fo: s.front - s.wheelbase / 2, rim: s.wheel }, n = b ? 6 : bike ? 2 : 3, liv = t === 'lwb' && !b ? 1 + i % 7 : 0; col.setHex(liv ? LIVERIES[liv - 1][1] : t === 'van' ? (R() < .6 ? 0xe4e6e6 : 0x5d6268) : CAR_COLOURS[R() * CAR_COLOURS.length | 0]);
    all.push({ i, bus: b, bike, key: b ? 'bus' : 'car', type: b ? 'bus' : bike ? 'bike' : t, hex: col.getHex(), ...z, livery: liv, r: col.r, g: col.g, b: col.b, no: (i * 29 + 7) % 64, row: i % DEST.length, brake: 0, sig: 0, a: 0, o: 0, ob: 0, vo: 0, lim: 8, held: 0, dwell: 0, done: null, pass: null, may: false, given: false, hug: 0, think: 0, pace: 4.2 + R() * 2.6, last: false, waiting: false, route: [], s: 0, v: 0, roll: 0, steer: 0, lock: null, hold: [], ask: null, askD: 0, askDir: 0, waited: 0, stuck: 0, on: false, x: 0, y: 0, z: 0, h: 0, p: 0, d: 0, late: 0, next: null, nd: 0, mood: .86 + R() * .24, vt: 0, need: 0, aim: 0, veer: 0, c: Array.from({ length: n }, () => ({ x: 0, z: 0, r: b ? 1.36 : bike ? .4 : .98 })) });
  }
  // ---- where a vehicle is: at `s` along its route, `o` metres to the right of its lane (the back axle follows: `ob`)
  const total = v => { let l = 0; for (const s of v.route) l += s.len; return l; };
  function side(v, d, off, q) { const r = v.route; let i = 0; while (i < r.length - 1 && d > r[i].len) d -= r[i++].len; const t = r[i].t; let k = clamp(d / t.d, 0, t.n - 1.0001); const j = k | 0; k -= j; const dx = t.x[j + 1] - t.x[j], dz = t.z[j + 1] - t.z[j], l = hypot(dx, dz) || 1; q.x = lerp(t.x[j], t.x[j + 1], k) - dz / l * off; q.z = lerp(t.z[j], t.z[j + 1], k) + dx / l * off; q.ux = dx / l; q.uz = dz / l; return q; }
  const spot = (v, d, q) => side(v, d, 0, q);
  const near = (l, d) => { const e = l.t.n - 1; return hypot(l.t.x[e] - P.x, l.t.z[e] - P.z) < d; }, P = { x: 0, z: 0, fx: 0, fz: -1, v: 0, road: false };
  const want = (n, v) => (v.bike && (n.to.join === 1 || n.to.next.length && n.to.next.every(m => m.to?.join === 1)) ? .001 : 1) * (n.w[v.bus ? 1 : 0] + (v.bus ? .005 : .05)) * n.straight * (n.to.join === 1 ? away() ? .001 : 1.5 : n.to.exit === 2 || n.to.exit === 1 && !n.to.next.length ? near(n.to, 260) ? .001 : .3 : 1);
  function pick(l, v) { if (l.link) return l.to[v.key] ? l.to : null; let w = 0; for (const n of l.next) if (n[v.key]) w += want(n, v); w *= R(); let q = null; for (const n of l.next) if (n[v.key]) { q = n; w -= want(n, v); if (w <= 0) break; } return q; }
  function grow(v, far = 70) { let l = total(v), g = 0; while ((l < v.s + far || net.cross(v.route.at(-1))) && g++ < 30) { const n = pick(v.route.at(-1), v); if (!n) break; v.route.push(n); l += n.len; } return l; }
  function settle(v) {                                                    // both axles stand on the path, the body lies between them
    side(v, v.s - v.fo, v.o, A); side(v, v.s - v.fo - v.wb, v.ob, B); const dx = A.x - B.x, dz = A.z - B.z, l = hypot(dx, dz) || 1, u = dx / l, w = dz / l, ya = W.ground(A.x, A.z), yb = W.ground(B.x, B.z); v.x = (A.x + B.x) / 2; v.z = (A.z + B.z) / 2; v.h = atan2(u, w); v.ax = A.x; v.az = A.z; v.y = (ya + yb) / 2; v.p = atan2(ya - yb, l);
    const n = v.c.length, e = v.len / 2 - v.c[0].r * .8, f = v.fo + v.wb / 2 - v.len / 2; for (let i = 0; i < n; i++) { const d = f + lerp(e, -e, i / (n - 1)), c = v.c[i]; c.x = v.x + u * d; c.z = v.z + w * d; } side(v, v.s - v.fo + 1.4, v.o + (v.v > .3 ? clamp(v.vo / v.v, -.4, .4) * 1.4 : 0), A); let k = atan2(A.x - v.ax, A.z - v.az) - v.h; k = atan2(sin(k), cos(k)); v.steer += (clamp(k * 1.4, -.6, .6) - v.steer) * .35;
  }
  const seen = v => { const n = v.c.length - 1, h = v.bus ? 4.3 : 1.5; return eyes.seen(v.c[0].x, v.c[0].z, h, 45, v.bus ? 420 : FAR) || eyes.seen(v.c[n >> 1].x, v.c[n >> 1].z, h, 45, v.bus ? 420 : FAR) || eyes.seen(v.c[n].x, v.c[n].z, h, 45, v.bus ? 420 : FAR); };
  // ---- where a new one may appear: anywhere on the lanes near the rider that he cannot see
  const lots = { car: { l: [], w: [], sum: 0 }, bus: { l: [], w: [], sum: 0 } }, mid = { x: 1e9, z: 0, v: -1 };
  function survey() { mid.x = P.x; mid.z = P.z; mid.v = net.version; for (const k of ['car', 'bus']) { const L = lots[k], j = k === 'bus' ? 1 : 0; L.l.length = L.w.length = 0; L.sum = 0; for (const s of net.lanes) if (s[k] && !s.link && !s.join && s.w[j] && s.len > (j ? 16 : 8) && !net.cross(s)) { const i = s.t.n >> 1, d = hypot(s.t.x[i] - P.x, s.t.z[i] - P.z); if (d < REACH + s.len / 2 && !(s.exit && s.exit !== 3 && near(s, 260))) { L.l.push(s); L.w.push(L.sum += s.w[j] * s.len * (d < 200 ? 1 : .4)); } } } want40 = Math.round(clamp(lots.car.sum / 75, 3, CARS - 3)); wantBus = Math.round(clamp(lots.bus.sum / 500, 0, BUSES)); wantBike = Math.round(clamp(lots.car.sum / 420, 1, BIKES)); }
  let want40 = CARS, wantBus = BUSES, wantBike = BIKES;
  const start = v => { v.on = true; v.stuck = v.waited = v.late = v.held = v.dwell = v.vo = v.a = v.steer = 0; v.lock = v.pass = v.lock = v.pass = v.done = v.ask = null; v.vt = v.v; v.need = 0; v.aim = v.o; v.veer = 0; v.may = v.given = false; v.hold.length = 0; v.think = v.i % 6; };
  function place(v, first, tries) {
    const L = lots[v.key]; if (!L.sum) return false;
    for (let q = 0; q < tries; q++) {
      const w = R() * L.sum; let a = 0, b = L.l.length - 1; while (a < b) { const m = a + b >> 1; L.w[m] < w ? a = m + 1 : b = m; } const l = L.l[a]; if (l.dead || v.bike && l.next.some(n => n.to?.join === 1)) continue; const s = lerp(v.len + 1, l.len - .5, R()); if (s > l.len - .4 || l.pins?.some(p => s > p.s0 && s - v.len < p.s1)) continue; v.route.length = 0; v.route.push(l); v.s = s; v.o = v.ob = v.bike ? hug(v) : 0; settle(v); const d = hypot(v.x - P.x, v.z - P.z); if (d > REACH - 5 || d < (first ? 16 : 45)) continue;
      let free = true; for (const o of all) if (o !== v && o.on && abs(o.x - v.x) < 26 && abs(o.z - v.z) < 26) for (const c of o.c) for (const e of v.c) if ((c.x - e.x) ** 2 + (c.z - e.z) ** 2 < (5.5 + o.v) ** 2) free = false; if (free) for (const o of strangers) if (o.on && abs(o.x - v.x) < 16 && abs(o.z - v.z) < 16) free = false; if (!free || !first && seen(v)) continue;
      { let d = l.len - v.s; for (const p of l.pins ?? []) if (p.s0 > v.s) d = min(d, p.s0 - v.s); for (const x of l.xs ?? []) if (x.s - 3 > v.s) d = min(d, x.s - 3 - v.s); v.v = min(l.v[min(l.t.n - 1, v.s / l.t.d | 0)] * .7, v.bike ? 4 : 99, sqrt(3 * max(0, d - .7))); }   /* slow enough to stop where it may have to */ start(v); grow(v); return true;
    }
    v.on = false; return false;
  }
  /** May v go into pinch p (one car wide), number i of its route, d metres ahead? Only if nobody comes the other way there, or in any other it must pass before there is room to stand again: who is in can always get out. */
  function enter(v, i, p, d) {
    const r = v.route, all4 = [], need = v.len + .8; let l = r[i], k = l.pins.indexOf(p), last = p, a = 0, room = 0; for (;;) { all4.push({ at: p, lane: l }); last = p; a = p.s1; room = p.room; if (room >= need) break; if (l.pins[++k]) { p = l.pins[k]; continue; } let q; do q = r[++i]; while (q && (q.link || q.len < need && !q.pins)); if (!q) { room = 99; break; } l = q; k = 0; a = 0; if (!l.pins) { room = l.len; break; } if (l.pins[0].s0 >= need) { room = l.pins[0].s0; break; } p = l.pins[0]; }
    const end = a + room; room -= need; v.ask = null; for (const o of all) { if (o === v || !o.on) continue; for (const h of o.hold) for (const q of all4) if (h.at.pin === q.at.pin && h.at.dir !== q.at.dir) { return false; } if (o.hold.some(h => h.at === last)) { room -= o.len + 1.8; continue; } if (o.v < 3 && !o.bike) { let e = 0; for (const q of o.route) { if (q === l) { const at = o.s - e; if (at > a && at - o.len < end) room -= o.len + 1.8; break; } e += q.len; } } }
    if (room < 0) { return false; } if (v.waited < 6) for (const o of all) if (o !== v && o.on && o.ask && o.askD < d && all4.some(q => q.at.pin === o.ask && q.at.dir !== o.askDir)) { v.ask = null; return false; } v.ask = all4[0].at.pin; v.askD = d; v.askDir = all4[0].at.dir;      // whoever is nearer goes first
    if (P.v > .5) for (const { at: { pin: q, dir } } of all4) { const dx = q.x1 - q.x0, dz = q.z1 - q.z0, n = hypot(dx, dz) || 1, a = ((P.x - q.x0) * dx + (P.z - q.z0) * dz) / n, b = abs((P.x - q.x0) * dz - (P.z - q.z0) * dx) / n; if (b < 5 && (P.fx * dx + P.fz * dz) / n * dir < -.4 && (dir > 0 ? a > -2 && a < n + P.v * 2 : a < n + 2 && a > -P.v * 2)) return false; }     // the rider in there counts as well
    v.hold.push(...all4.filter(q => !v.hold.some(h => h.at === q.at))); v.ask = null; v.waited = 0; return true;
  }
  // ---- driving
  const N = 60, STEP = 1.2, PX = new Float64Array(N), PZ = new Float64Array(N), CX = new Float64Array(N), CZ = new Float64Array(N), UX = new Float64Array(N), UZ = new Float64Array(N), blocks = [], others = [], room = { lo: 0, hi: 0 }, REAR = 2.2;
  /** how far to the left (lo) and right (hi) of its lane v can go between a and b metres of its route without touching a kerb */
  function sides(v, a, b) { const r = v.route; let e = 0, L = 9, Q = 9; for (let i = 0; i < r.length && e < b; i++) { const l = net.room(r[i]), t = l.t; for (let q = max(0, floor((a - e) / t.d)); q < t.n && e + q * t.d <= b; q += 2) { L = min(L, l.L[q]); Q = min(Q, l.R[q]); } e += r[i].len; } const w = v.hw + (v.bike ? .3 : .22); room.lo = min(0, w - L); room.hi = max(0, Q - w); return room; }
  /** a cyclist keeps near the kerb */
  const hug = v => v.route[0].join ? 0 : max(-2.4, min(0, sides(v, max(0, v.s - 2), v.s + 11).lo + .5));
  /** Is the other lane free long enough to go round something `at` metres ahead (moving at vb), `off` metres out? */
  let why = ""; function clear(v, b, at, vb, off) { const r = clear0(v, b, at, vb, off); why = r ? "" : why; return r; }
  function clear0(v, b, at, vb, off) { why = "far";
    const vp = max(vb + 3.5, min(v.lim, 11)), gain = at + v.len + b.l * 2 + (v.held > 15 ? 3 : 6), t = gain / max(1.2, (v.v + vp) / 2 - vb) + (v.v < 1 ? 1 : 0), S = (v.v + vp) / 2 * t; if (S > 120) return false; const idle = vb < .4 && v.held > 5, sick = vb < .4 && v.held > 12, r = v.route; let e = 0; grow(v, 130);
    for (let i = 0; i < r.length; i++) { const l = r[i], a = e - v.s; if (a > S) break; if (net.cross(l) && a + l.len > 0 && !sick && !(idle && (a > at + 3 || a < 2)) || l.red >= 0 && a + l.len < S && a + l.len > 0 && !(idle && a + l.len > at + 14) || l.join) { why = 'road' + (net.cross(l) ? 'X' : l.red >= 0 ? 'R' : 'J'); return false; } if (l.pins) for (const p of l.pins) if (a + p.s1 > 0 && a + p.s0 < S) { why = 'pin'; return false; } e += l.len; }
    why = 'car';
    for (const o of others) {
      if (o === v || o === b.who || !o.on) continue; const dx = o.x - v.x, dz = o.z - v.z; if (dx * dx + dz * dz > 48400) continue; const reach = S + o.v * t + (v.held > 15 ? 3 : 8); let bd = 90, k = -1; for (let d = 0; d <= reach && d < 200; d += 5) { spot(v, v.s + d, A); const q = (A.x - o.x) ** 2 + (A.z - o.z) ** 2; if (q < bd) { bd = q; k = d; B.x = A.x; B.z = A.z; B.ux = A.ux; B.uz = A.uz; } }
      const ux = sin(v.h), uz = cos(v.h), al = dx * ux + dz * uz; if (k < 0 && (al > 0 || al < -34)) continue; if (k < 0 || al < 0 && k < 6) { const la = dz * ux - dx * uz, c = ux * sin(o.h) + uz * cos(o.h); if (c > .5 && abs(la) < 6 && (al > -v.len - 3 && la > .8 || (la > 1.2 || o.o > .8 || o.pass) && o.v > v.v)) return false; continue; }
      const la = (o.z - B.z) * B.ux - (o.x - B.x) * B.uz, c = B.ux * sin(o.h) + B.uz * cos(o.h), from = k + (o.x - B.x) * B.ux + (o.z - B.z) * B.uz - o.len / 2; if (la < -2.2 || la > off + v.hw + o.hw + .5) continue; if (c < .5) { if (from < reach) return false; } else if (from > at - 1 ? from < at + b.l * 2 + v.len + 7 + max(0, v.v - o.v) * 2 : false) return false;
    }
    if (b.who !== P && P.road) { const dx = P.x - v.x, dz = P.z - v.z, al = dx * sin(v.h) + dz * cos(v.h), la = dz * sin(v.h) - dx * cos(v.h); if (al > -14 && al < S + P.v * t && la > -1 && la < off + v.hw + 1.6) return false; }
    return true;
  }
  /** Is somebody on this crossing in the way of lane x, or about to be? */
  const walkers = x => { for (const p of x.f.on) { if (!p.on || p.f !== x.f) continue; const u = p.k * x.f.d, w = (x.u - u) * p.dir; if (w > -1.7 && w < (!p.kerb ? 4.4 : x.f.kind === 3 ? 12 : -9)) return true; } return false; };
  function drive(v, dt, time, people) {
    const end = grow(v), brake = v.bus ? 1.7 : 2.3, look = min(60, v.v * v.v / (2 * brake) + v.v * 1 + 9), r = v.route; let base = 0, vt = v.bike ? v.pace : 99, need = 0, waiting = false, blocked = false, turn = 0; const shut = p => p.s0 < v.len + .8, inside = l => l.link || !!net.cross(l); const stop = d => { vt = min(vt, sqrt(2 * brake * max(0, d))); }, urgent = (d, lead = 0) => { need = max(need, (v.v * v.v - lead * lead) / (2 * max(.15, d))); };
    v.next = null; while (v.lock?.into) v.lock = v.lock.into; if (v.lock) { let keep = false, e = 0; for (const s of r) { e += s.len; if (e > v.s - v.len - .6 && net.cross(s) === v.lock) { keep = true; break; } if (e - s.len > v.s + 60) break; } if (!keep) v.lock = null; }
    v.ask = null; for (let q = v.hold.length - 1; q >= 0; q--) { const p = v.hold[q]; let e = 0, i = 0; while (i < r.length && r[i] !== p.lane) e += r[i++].len; if (i === r.length || v.s - v.len - .3 > e + p.at.s1) v.hold.splice(q, 1); }
    const ux = sin(v.h), uz = cos(v.h); let pull = 0;
    for (let i = 0; i < r.length; i++) {                                    // what the road itself asks for
      const s = r[i], a = base - v.s; if (a > look) break; if (s.link && s.turn && a < 32 && a > -s.len && !turn) turn = s.turn;
      for (let q = max(0, floor((v.s - base) / s.t.d)); q < s.t.n; q += 2) { const d = max(0, base + q * s.t.d - v.s); if (d > look) break; const k = s.v[q] * v.mood; vt = min(vt, sqrt(k * k + 2 * brake * d)); } if (!i) v.lim = s.v[clamp(v.s / s.t.d | 0, 0, s.t.n - 1)] * v.mood;
      if (v.bus && s.stops) for (const h of s.stops) { const d = base + h.s - v.s; if (h === v.done || d < -1 || d > look) continue; if (d < 26) pull = -1.4; if (d < .9 && v.v < .12) { if (!v.dwell) { v.dwell = 6 + R() * 5 + h.o.folk.length * 1.4; h.o.bus = v; } v.dwell -= dt; let hold = false; if (v.dwell < .2) for (const o of others) if (o !== v && o.on && o.v > 1) { const dx = o.x - v.x, dz = o.z - v.z, al = dx * ux + dz * uz, la = dz * ux - dx * uz; if (al > -24 && al < 7 && la > .8 && la < 5 && ux * sin(o.h) + uz * cos(o.h) > .5) hold = true; } if (hold && v.dwell > -9) v.dwell = max(v.dwell, .1); else if (v.dwell <= 0) { v.done = h; v.dwell = 0; h.o.bus = null; continue; } vt = 0; } else stop(d - .2); }
      if (s.lights) for (const h of s.lights) { const d = base + h.s - v.s; if (d > -.2 && d < look && red(h.off, time) && d > v.v * v.v / 6.8 - .5) { stop(d - .3); waiting = true; } }
      if (s.xs) for (const x of s.xs) { const d = base + x.s - 2.6 - v.s; if (d < -1.6 || d > look || !x.f.on.length || d < v.v * v.v / 9 - .6) continue; if (walkers(x)) { stop(d); waiting = true; } }
      if (s.red >= 0) { const d = base + s.len - .4 - v.s; if (d > -.2 && d < look && red(s.red, time) && d > v.v * v.v / 6.8 - .5) { stop(d - .3); waiting = true; break; } }
      if (s.pins && (i === 0 || !shut(s.pins[0]))) for (const p of s.pins) { const d = base + p.s0 - v.s; if (d > look) break; if (d > -1.5 && !v.hold.some(h => h.at === p) && !enter(v, i, p, d)) { stop(d - .4); if (v.v < .3) v.waited += dt; blocked = true; break; } }
      if (!blocked && !inside(s)) { let j = i + 1, e = base + s.len; while (j < r.length && inside(r[j])) e += r[j++].len; const q = r[j]?.pins?.[0], d = base + s.len - v.s; if (j > i + 1 && q && shut(q) && d < look && !v.hold.some(h => h.at === q) && !enter(v, j, q, d)) { stop(d - .4); if (v.v < .3) v.waited += dt; blocked = true; } }   // the pinch begins at the next junction: wait on this side of it
      const X = net.cross(s); if (X && X !== v.lock && a > -1.5 && !(i && net.cross(r[i - 1]) === X)) {   // ask for the junction: nobody inside or about to come through whose way crosses mine, and room behind it
        let j = i, e = base; while (j < r.length && net.cross(r[j]) === X) e += r[j++].len; v.next = X; v.nd = a; let free = !v.lock || a < 6; const push = v.waited > 9, p = i && r[i - 1]; if (p) for (const o of all) if (o !== v && o.on && o.lock !== X && !(o.bike && o.o < -1)) { let f = 0; for (const x of o.route) { if (x === p) { if (o.s - f > v.s - base + p.len && o.s - f < p.len + 1) free = false; break; } f += x.len; } }      // in turn: not before the car in front has leave to go
        for (const o of all) if (free && o !== v && o.on && (o.lock === X || o.next === X && o.nd < 6 && o.waited > 12 && o.waited > v.waited + 5 || !push && o.next === X && o.nd < o.v * 3 + 2 && o.v > 2 && o.route[0].c > (r[max(0, i - 1)].c))) for (const x of o.route) if (net.cross(x) === X ) { const jam = v.waited > 25 && o.stuck > 15; for (let m = i; m < j; m++) if (net.clash(r[m], x) && !(jam && r[m].to !== x.to)) { free = false; break; } if (!free) break; }
        if (free) for (let d = 1; d < v.len + 2.5 && free; d += 2) { spot(v, e + d, A); for (const o of all) if (o !== v && o.on && !o.bike && o.v < 2.2 && abs(o.x - A.x) < 9 && abs(o.z - A.z) < 9 && o.c.some(c => (c.x - A.x) ** 2 + (c.z - A.z) ** 2 < 3)) { free = false; break; } }
        const q = r[j]; if (free && q) { let used = 0; for (const o of all) if (o !== v && o.on && !o.bike && abs(o.x - v.x) < 150 && abs(o.z - v.z) < 150) { let f = 0, after = false; for (const x of o.route) { if (x === p && o.s - f < v.s - base + p.len) after = true; if (x === q) { const at = o.s - f; if (!after && at - o.len < q.len && (at > 0 || o.lock === X)) used += o.len + 1.8; break; } f += x.len; } } if (used && used + v.len + .5 > q.len) { free = false; } }      // everyone on that street and on the way into it must fit: nobody ends up standing on the junction
        if (free && a < 25 && P.v > .8 && abs(P.x - v.x) < 45 && abs(P.z - v.z) < 45 && (P.x - v.x) * ux + (P.z - v.z) * uz > 0 && P.fx * ux + P.fz * uz < .7) for (let m = i; m < j && free; m++) for (let q = 0; q < r[m].t.n && free; q += 3) for (let k = 0; k < 3.5; k += .5) if ((P.x + P.fx * P.v * k - r[m].t.x[q]) ** 2 + (P.z + P.fz * P.v * k - r[m].t.z[q]) ** 2 < 4.5) { free = false; break; }   // the rider comes first
        if (free && a < 14 && s.turn) for (const b of blocks) { if (b.who === v) continue; const dx = b.x - v.x, dz = b.z - v.z, al = dx * ux + dz * uz, la = dz * ux - dx * uz; if (b.bike && b.v > .8 && b.fx * ux + b.fz * uz > .6 && (s.turn === 1 ? la < -.4 && la > -4 : la > .4 && la < 4) && al > -11 - b.v && al < v.len / 2 + 5) free = false; }    // nobody turns across a bicycle that comes up beside him
        if (free) { v.lock = X; v.next = null; v.waited = 0; } else { stop(a - .7); if (v.v < .3) v.waited += dt; waiting = true; break; }
      }
      base += s.len; if (blocked) { waiting = true; break; }
    }
    const tail = r.at(-1).join === 1; v.last = !tail && end < v.s + 60; if (v.last || tail) stop(end - v.s - .6); v.waiting = waiting;
    // the lane ahead, and what stands or crawls in it that one can go round: bicycles, and a bus at its stop
    const n = min(N - 1, ceil(look / STEP)); { let i = 0, b = 0; for (let k = 0; k <= n; k++) { const d = v.s + k * STEP - .6; while (i < r.length - 1 && d - b > r[i].len) b += r[i++].len; along(r[i].t, d - b, A); CX[k] = A.x; CZ[k] = A.z; } for (let k = 0; k <= n; k++) { const j = min(n, k + 1), i = max(0, k - 1), dx = CX[j] - CX[i], dz = CZ[j] - CZ[i], l = hypot(dx, dz) || 1; UX[k] = dx / l; UZ[k] = dz / l; } }
    let aim = v.bike ? (v.think % 3 === 0 ? v.hug = hug(v) : v.hug ?? 0) : pull ? max(pull, sides(v, v.s, v.s + 12).lo) : 0, cap = 99, stopFor = 99, pass = null, free = null, waitFor = false; v.think++;
    for (const b of blocks) {
      if (b.who === v || abs(b.x - v.x) > look + 14 || abs(b.z - v.z) > look + 14) continue; const dx = b.x - v.x, dz = b.z - v.z, mid = v.fo + v.wb / 2 - v.len / 2, al = dx * ux + dz * uz - mid; let at = al - v.len / 2 - b.l, lat, c0; if (al < -v.len / 2 - b.l - REAR - max(0, b.v * (b.fx * ux + b.fz * uz) - v.v) * 1.5) continue;
      if (at < 1.5) { lat = dz * ux - dx * uz + (v.o + v.ob) / 2; c0 = b.fx * ux + b.fz * uz; if (abs(lat) > 7) continue; } else { let bd = 49, k = -1; for (let i = 0; i <= n; i++) { const q = (CX[i] - b.x) ** 2 + (CZ[i] - b.z) ** 2; if (q < bd) { bd = q; k = i; } } if (k < 0) continue; lat = (b.z - CZ[k]) * UX[k] - (b.x - CX[k]) * UZ[k]; c0 = b.fx * UX[k] + b.fz * UZ[k]; at = k * STEP - .6 - b.l; }
      if (b.who === P) v.why = why; const vb = b.v * c0, body = v.hw + b.r, gap = b.bike ? v.bike ? .7 : 1.5 : .8, least = b.bike ? b.v < .5 && v.held > 8 ? .28 : 1 : v.held > 4 ? .3 : .45, beside = at < 0; if (abs(lat) >= body + gap) continue; if (b.bike && !beside && at < 9 && vb > 1 && c0 > .5 && abs(lat) < 2.8 && (v.lock || v.next)) { vt = min(vt, sqrt(vb * vb + 2 * brake * max(0, at - 1.6))); continue; }      // not in a junction
      free ??= sides(v, v.s - v.len, v.s + min(look, 26) + 8); const { lo, hi } = free;
      const leftOk = lat - body - least >= lo, rightOk = lat + body + least <= hi, left = max(lo, lat - body - gap), right = min(hi, lat + body + gap); let to = null;
      if (vb < -.5) { if (lat > -.6 && leftOk) to = left; else if (lat > -.6) { to = lo; if (at > 0) stop(at - 5); } else { if (at > 0) stop(at - 5); continue; } }
      else if (beside) to = v.pass === b.who || abs(lat - v.o) > body * .6 ? lat < v.o ? v.pass === b.who ? right : min(right, .5) : left : null;
      else if (lat > .7 && leftOk) to = left;
      else if (vb > v.lim - 1.4 && vb > 2.5 || v.bike && vb > v.pace - .4) continue;
      else if (rightOk) { const out = right + v.hw; if (out < 1.75 || r[0].of === 1 && r[0].ch?.one || v.pass === b.who && at < 2) to = right; else { if (v.think % 3 === 0 && !(v.pass === b.who && v.may && at < 4.5)) v.may = clear(v, b, at, max(0, vb), right); if (v.may) to = right; } if (to === null && leftOk && vb < 1 && (v.o < -.9 || v.held > 10)) to = left; if (to === null) waitFor = true; if (b.who === P) v.why = v.may ? 'may' : why; }
      else if (leftOk && vb < 1) to = left; else { waitFor = true; if (b.who === P) v.why = 'room ' + [lat, lo, hi, body, least].map(q => q.toFixed(1)); }
      if (to === null) { if (vb < 1 && b.bike && !beside) stop(at - 6); continue; }
      if (abs(to) < .02 ? false : lat < to ? to > aim : to < aim) aim = to; if (vb > -.5 && !beside || v.pass === b.who) pass = b.who; if (!beside && abs(lat - v.o) < body + .35) stopFor = min(stopFor, max(v.held > 12 ? .55 : .9, (at - .4) / (abs(to - v.o) / 1.25 + .5)));      // first out, then past
      const real = abs(lat - to) - body; cap = min(cap, real < .35 ? 1.8 : real < .6 ? max(2.5, vb + 1.2) : real < 1 ? max(4.5, vb + 2) : real < 1.35 ? max(7.5, vb + 3) : max(9, vb + 5));
    }
    v.held = waitFor && v.v < 1 ? v.held + dt : waitFor ? v.held : max(0, v.held - dt * (pass ? .2 : 2)); v.pass = pass; if (pass) vt = min(vt, cap); vt = min(vt, stopFor); if (r[0].join && !v.bike) aim = 0;
    const swing = clamp(abs(aim - v.o) * 3.4, 3, 9 + v.v); for (let k = 0; k <= n; k++) { const q = clamp((k * STEP - .6) / swing, 0, 1), o = lerp(v.o, aim, q * q * (3 - 2 * q)); PX[k] = CX[k] - UZ[k] * o; PZ[k] = CZ[k] + UX[k] * o; }
    const hit = (x, z, r) => { r *= r; for (let i = 0; i <= n; i++) { const a = PX[i] - x, b = PZ[i] - z; if (a * a + b * b < r) return i * STEP - .6; } return -1; };
    for (const o of others) { if (o === v || !o.on || abs(o.x - v.x) > look + 14 || abs(o.z - v.z) > look + 14) continue; const c0 = ux * sin(o.h) + uz * cos(o.h), slack = o === pass ? .1 : c0 < -.6 || o.waiting ? -.12 : .14; for (const c of o.c) { if ((c.x - v.ax) * ux + (c.z - v.az) * uz < 0) continue; const d = hit(c.x, c.z, v.hw + c.r + slack); if (d < 0) continue; const lead = max(0, o.v * c0), g = d - 1.1 - (c0 > .5 ? .8 + lead * .55 : .3); vt = min(vt, sqrt(lead * lead + 2 * brake * max(0, g))); urgent(d - .5, lead); } }
    if (abs(P.x - v.x) < look + 8 && abs(P.z - v.z) < look + 8 && (P.x - v.ax) * ux + (P.z - v.az) * uz > -v.fo) { const d = hit(P.x, P.z, v.hw + (pass === P ? .5 : .7)); if (d >= 0) { const lead = max(0, (P.fx * ux + P.fz * uz) * P.v), g = d - 1.7 - lead * .6; vt = min(vt, sqrt(lead * lead * .95 + 2 * brake * max(0, g))); urgent(d - .9, lead); if (g < .1 && lead < .5) vt = 0; } }
    for (const c of people) if (abs(c.x - v.x) < look + 5 && abs(c.z - v.z) < look + 5) { const d = hit(c.x, c.z, v.hw + c.r); if (d >= 0) { stop(d - 1.6); urgent(d - .7); } }
    v.vt = vt; v.need = need; v.aim = aim; v.veer = turn;
  }
  /** every frame: feet and hands do what drive() decided a moment ago */
  function roll(v, dt) {
    const ux = sin(v.h), uz = cos(v.h), r = v.route, brake = v.bus ? 1.7 : 2.3, { aim, pass, veer: turn } = v; let { vt, need } = v;
    // sideways only as fast as the wheels allow
    if (aim || abs(v.o) > .01 || v.vo) { const most = max(v.pass && v.may && v.stuck > 8 ? .25 : 0, min(1.7, v.v * (v.v > 2.5 ? .36 : v.held > 12 ? .9 : .52))), go = clamp((aim - v.o) * 1.3, -most, most); v.vo = v.v < .05 && !(v.pass && v.may && v.stuck > 8) ? 0 : v.vo + clamp(go - v.vo, -2.6 * dt, 2.6 * dt); if (v.vo) { let o = v.o + v.vo * dt; const q = sides(v, v.s - v.fo - .5, v.s + .8); if (!v.bike && !r[0].join) { if (o < q.lo) { o = min(max(v.o, o), q.lo); v.vo = max(0, v.vo); } if (o > q.hi) { o = max(min(v.o, o), q.hi); v.vo = min(0, v.vo); } } v.o = o; } v.ob += (v.o - v.ob) * min(1, max(0, v.v) * dt / v.wb); if (!aim && abs(v.o) < .01 && abs(v.ob) < .02) v.o = v.ob = v.vo = 0; }
    // nobody's bumper goes into anybody: the last word, whatever the plans were
    if (v.v > 0) { const f = v.fo + v.wb / 2 + .3 + v.v * dt; for (const o of others) { if (o === v || !o.on || abs(o.x - v.x) > 14 || abs(o.z - v.z) > 14) continue; const os = sin(o.h), oc = cos(o.h), om = o.fo + o.wb / 2 - o.len / 2; for (let q = -1; q < 2; q++) { const X = v.x + ux * f - uz * v.hw * q - o.x, Z = v.z + uz * f + ux * v.hw * q - o.z; if (abs(X * os + Z * oc - om) < o.len / 2 + .12 && abs(X * oc - Z * os) < o.hw + .1) { vt = 0; need = 9; } } } }
    // and nobody runs into a bicycle that is straight ahead, whatever he had in mind
    if (v.v > .1) for (const b of blocks) if (b.bike && b.who !== v && abs(b.x - v.x) < 26 && abs(b.z - v.z) < 26) { const dx = b.x - v.x, dz = b.z - v.z, la = dz * ux - dx * uz; if (abs(la) > v.hw + b.r + .12) continue; const g = dx * ux + dz * uz - v.fo - v.wb / 2 - b.l * .8, u = max(0, b.v * (b.fx * ux + b.fz * uz)), w = v.v - u; if (g > -1.2 && w > 0 && g < w * w / 10 + .35) { need = max(need, w * w / (2 * max(.12, g - .15))); vt = min(vt, g < .4 ? 0 : u); } }
    // a foot that presses and lifts, not a switch
    const was = v.v, up = v.bus ? .95 : v.bike ? .8 : 1.7; let a = v.v > vt ? -(brake * .8 * min(1, (v.v - vt) * 2) + (v.v - vt) * 3) : min(up * (1.25 - .5 * v.v / 14), (vt - v.v) * 1.6); if (need > brake) a = min(a, -min(9, need * 1.15)); else a = max(a, -brake * 1.7); v.a += clamp(a - v.a, -(need > brake ? 90 : 11) * dt, 5 * dt); if (a < 0) v.a = min(v.a, 0); v.v = max(0, v.v + v.a * dt); if (v.v < .06 && vt < .08) v.v = v.a = 0; if (vt === 0 && need >= 9) v.v = v.a = 0;
    v.s += v.v * dt; v.roll = (v.roll + v.v * dt / v.rim) % (2 * PI); v.brake += ((v.a < -.5 || v.v < .05 ? 1 : 0) - v.brake) * min(1, dt * 9); v.stuck = v.v < .1 ? v.stuck + dt : 0;
    v.sig = v.bike ? 0 : v.dwell > 1 ? 1 : v.dwell ? 2 : aim - v.o > .7 ? 2 : aim - v.o < -.7 && pass !== P ? 1 : turn;
    while (r.length > 1 && r[0].len < v.s - v.len - 3) { v.s -= r[0].len; r.shift(); } settle(v);
  }

  // ---- the edge of the centre: what drives off one map drives on on the other
  const theirs = ctx.mods.traffic?.vehicles ?? [], strangers = [], away = () => !theirs.length || ctx.north?.asleep('traffic');
  const COPY = ['type', 'len', 'hw', 'wb', 'fo', 'rim', 'livery', 'v', 'roll', 'steer', 'x', 'y', 'z', 'h', 'p', 'ax', 'az'], hidden = u => !u.on || hypot(u.x - P.x, u.z - P.z) > 60 && !u.c.some((c, i) => (i % 2 === 0) && eyes.seen(c.x, c.z, u.bus ? 4.1 : 1.4, 45, 420));
  const known = new Set(); let lent0 = 0, lent1 = 0, lent2 = null;
  const wait = u => { const e = total(u) - 1.6; if (u.s > e) { u.s = e; u.v = 0; } };      // nobody can take him yet: he stops at the edge, for src/traffic.js deletes whoever goes over it
  function handOver() {
    strangers.length = 0; if (away() || P.z > 1100 || P.z < -1150 || P.x > 1300 || P.x < -900) return;
    for (const v of all) { const t = v.on && !v.bike && v.route.at(-1); if (!t || t.join !== 1) continue; const at = v.s - total(v) + t.len; if (at < v.len + .6) continue;      // the whole car is on their lane
      let u = null; for (const o of theirs) if (o.bus === v.bus && hidden(o) && (!u || u.on && !o.on)) u = o; if (!u) continue; for (const k of COPY) u[k] = v[k]; u.col = v.hex; u.brake = v.brake; u.on = true; u.route = [t.g]; u.s = at + t.g0; u.locks.clear(); u.stuck = u.wait = 0; u.waiting = false; v.on = false; v.given = true; }
    for (const u of theirs) { if (!u.on) continue; if (u.z < -560 || u.x > 680) for (const v of all) if (v.on && v.route[0].join && hypot(v.x - u.x, v.z - u.z) < (v.len + u.len) / 2 && (!known.has(u) || hidden(u))) { u.on = false; break; } if (!u.on) continue;      // src/traffic.js does not see ours when it puts out a new one
      if (u.z < -420 || u.x > 540) strangers.push(u); const g = u.route.at(-1); if (!g || g.exit !== 1) continue; let t = null; for (const l of tails()) if (l.g === g) t = l; if (!t || !t[u.key]) continue; let s = u.s - t.g0; for (const x of u.route) if (x !== g) s -= x.len; if (s < u.len + .6) continue; { let full = false; for (const o of all) if (o.on && hypot(o.x - u.x, o.z - u.z) < (o.len + u.len) / 2 + .4) { full = true; break; } if (full) { if (hidden(u)) u.on = false; else wait(u); continue; } }      // no room among ours yet
      let v = null; for (const o of all) if (!o.bike && o.bus === u.bus && (!o.on || !seen(o)) && (!v || v.on && !o.on)) v = o; if (!v) { wait(u); continue; } for (const k of COPY) v[k] = u[k]; col.setHex(v.hex = u.bus ? 0xffffff : u.col); v.r = col.r; v.g = col.g; v.b = col.b; v.route.length = 0; v.route.push(t); v.s = s; v.o = v.ob = 0; const k = u.v, st = u.steer; start(v); v.v = k; v.steer = st; v.brake = u.brake; v.given = true; grow(v); settle(v); u.on = false; }
    known.clear(); for (const u of theirs) if (u.on) known.add(u);
    // they know nothing of us, but they stop for people: for a frame we are people. (src/people.js empties the list again before anybody else reads it.)
    const list = ctx.mods.people?.obstacles; if (list && lent0 && list.length === lent1 && list.at(-1) === lent2) list.length -= lent0; const l0 = list?.length ?? 0; if (list) for (const v of all) if (v.on && (v.z > -625 || v.x < 745 && v.z > -600)) for (const c of v.c) list.push(c); lent1 = list?.length ?? 0; lent0 = lent1 - l0; lent2 = list?.at(-1);
  }
  let tailed = [], tailedAt = -1; const tails = () => { if (tailedAt !== net.version) { tailedAt = net.version; tailed = [...net.lanes].filter(l => l.join === 2); } return tailed; };

  // ---- drawing
  const pose = (x, y, z, h, p) => _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(-p, h, 0)), _s);
  function soft(v, w, l, c) { const j = patch.count++, b = patch.instanceMatrix.array, u = j * 16; for (let q = 0; q < 3; q++) { b[u + q] = M[q] * w; b[u + 4 + q] = M[4 + q]; b[u + 8 + q] = M[8 + q] * l; b[u + 12 + q] = M[12 + q] + M[8 + q] * c + M[4 + q] * .015; } b[u + 15] = 1; }
  function matrix(v) { const s = sin(v.h), c = cos(v.h), sp = sin(v.p), cp = cos(v.p); M[0] = c; M[1] = 0; M[2] = -s; M[4] = -s * sp; M[5] = cp; M[6] = -c * sp; M[8] = s * cp; M[9] = sp; M[10] = c * cp; M[12] = v.x - O.x; M[13] = v.y; M[14] = v.z - O.z; M[15] = 1; }
  function put(o, j, v) { o.instanceMatrix.array.set(M, j * 16); const a = o.geometry.attributes.iA.array, b = o.geometry.attributes.iB.array; j *= 4; a[j] = v.r; a[j + 1] = v.g; a[j + 2] = v.b; a[j + 3] = v.no; b[j] = v.roll; b[j + 1] = v.steer; b[j + 2] = v.brake + (v.sig && beat ? v.sig * 2 : 0); b[j + 3] = v.livery; }
  const close = v => v.d < 75; let beat = false; const put2 = v => (v.d < NEAR ? looks[v.type].a : looks[v.type].b).push(v);
  function draw(time) {
    beat = time * 1.45 % 1 < .55;
    group.position.set(O.x, 0, O.z); patch.count = 0; for (const k of TYPES) looks[k].a.length = looks[k].b.length = 0; if (hasBus) { for (const o of bus) o.count = 0; wheel.count = board.count = 0; }
    riders.start(); for (const v of all) { if (!v.on || !eyes.draw(v.x, v.z, v.bus ? 6 : 3)) continue; if (v.bike) { riders.put(v, O); M.set(riders.M); if (v.d < 90) soft(v, .75, 1.9, 0); continue; } if (!v.bus) { put2(v); continue; }
      const off = v.fo + v.wb / 2 - v.len / 2; pose(v.x - O.x + sin(v.h) * off, v.y, v.z - O.z + cos(v.h) * off, v.h, v.p); for (const o of bus) o.setMatrixAt(o.count++, _m); M.set(_m.elements); soft(v, 3.1, 11.8, 0); if (v.d < 180) for (const [x, z, f] of WHEELS) { _e.set(v.roll, f ? v.steer : 0, 0); _n.compose(_p.set(x, .47, z), _q.setFromEuler(_e), _s).premultiply(_m); wheel.setMatrixAt(wheel.count++, _n); }
      if (v.d < 180) for (const [x, y, z, yaw, w, h] of [[0, 2.6, 5.415, 0, 1.7, .36], [1.281, 2.5, 2.9, PI / 2, 1.25, .2]]) { _e.set(yaw ? 0 : -.05, yaw, 0); _n.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(w, h, 1)).premultiply(_m); _s.set(1, 1, 1); board.geometry.attributes.row.array[board.count] = v.row; board.setMatrixAt(board.count++, _n); } }
    riders.done(); fast.draw(O, put2);
    for (const k of TYPES) { const l = looks[k], { a, b, near: n, far: f, glass: g } = l, s = CAR_SIZE[k]; for (let i = 0; i < b.length; i++) { matrix(b[i]); put(f, i, b[i]); if (b[i].d < 120 && !b[i].deck) soft(b[i], s.width + .5, s.length + .5, (s.front + s.rear) / 2); } for (let i = 0; i < a.length; i++) { matrix(a[i]); put(n, i, a[i]); put(f, b.length + i, a[i]); soft(a[i], s.width + .5, s.length + .5, (s.front + s.rear) / 2); }
      n.count = g.count = a.length; n.visible = g.visible = a.length > 0; f.count = f.mine = b.length; f.all = a.length + b.length; f.visible = f.all > 0; f.castShadow = a.length > 0 || b.some(close); for (const [o, m] of [[n, a.length], [f, f.all]]) if (m) { send(o.instanceMatrix, m); send(o.geometry.attributes.iA, m); send(o.geometry.attributes.iB, m); } }
    patch.visible = patch.count > 0; if (patch.count) send(patch.instanceMatrix, patch.count); if (hasBus) { for (const o of [...bus, wheel, board]) { o.visible = o.count > 0; if (o.count) send(o.instanceMatrix, o.count); } if (board.count) send(board.geometry.attributes.row, board.count); }
  }
  const pool = []; let turn = 0, tick = 0;
  /** fresh: the rider has just landed here, so everyone may appear at once */
  function update(dt, time, rider, fresh, people) {
    Object.assign(P, rider); tick++; if (fresh || mid.v !== net.version && tick % 30 === 0 || hypot(P.x - mid.x, P.z - mid.z) > 40) survey();
    if (fresh) { for (const v of all) v.on = false; let a = 0, b = 0, c = 0; for (const v of all) if (v.bike ? c < wantBike : v.bus ? b < wantBus : a < want40) if (place(v, true, 14)) v.bike ? c++ : v.bus ? b++ : a++; }
    handOver(); let cars = 0, buses = 0, bikes = 0; for (const v of all) if (v.on) { let dead = false; for (const l of v.route) if (l.dead) dead = true; if (dead) { v.on = false; continue; } v.bike ? bikes++ : v.bus ? buses++ : cars++; }
    const v0 = all[turn = (turn + 1) % all.length], d0 = hypot(v0.x - P.x, v0.z - P.z);   // one a frame: is it far away, stuck or gone?
    if (!v0.on) { if (v0.bike ? bikes < wantBike : v0.bus ? buses < wantBus : cars < want40) place(v0, false, 2); } else if ((d0 > REACH || v0.stuck > 40 || (v0.bike ? bikes > wantBike : v0.bus ? buses > wantBus : cars > want40 + 2) || v0.last && total(v0) - v0.s < 9) && !seen(v0) || d0 > REACH + 60) v0.on = false;
    others.length = blocks.length = 0; for (const v of all) if (v.on) others.push(v); for (const u of strangers) if (u.on) others.push(u); let nb = 0; const note = (who, x, z, fx, fz, v, r, l, bike) => { const b = pool[nb++] ??= {}; b.who = who; b.x = x; b.z = z; b.fx = fx; b.fz = fz; b.v = v; b.r = r; b.l = l; b.bike = bike; blocks.push(b); };
    if (P.road) note(P, P.x, P.z, P.fx, P.fz, P.v, .35, .9, true); for (const v of all) if (v.on && (v.bike || v.bus && v.dwell)) note(v, v.x, v.z, sin(v.h), cos(v.h), v.v, v.hw, v.len / 2, v.bike);
    for (const v of all) if (v.on) { v.d = hypot(v.x - eyes.x, v.z - eyes.z); v.late += dt; if ((tick + v.i) % (v.d < 45 ? 2 : v.d < 150 ? 4 : 6) === 0) { drive(v, v.late, time, people); v.late = 0; } roll(v, dt); }   // far ones think less often
    P.fresh = fresh; fast.update(dt, P); draw(time);
  }
  return { group, update, all, origin(x, z) { O.x = x; O.z = z; }, motor: fast.all, fast, strangers, get bikes() { let n = 0; for (const v of all) if (v.on && v.bike) n++; return n; }, hide() { for (const v of all) v.on = false; fast.hide(); draw(0); }, get count() { let n = 0; for (const v of all) if (v.on) n++; return n; } };
}

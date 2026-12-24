// The yards kit: everything between the kerb and the front door, and what stands along the roads of the suburbs.
// yards-plan.js decides (arithmetic only), yards-mesh.js builds walls, hedges and paving, yards-props.js the things, yards-cars.js the cars. This file keeps the books:
// add() only writes down what is there; update() builds what comes near, nearest first and a little at a time, and gives back what is left behind.
import * as THREE from 'three';
import { cityLight } from '../world.js';
import { breathe } from '../slim.js';
import { plan, halves, neighbours, pieces, lineStyle, solids as hard, setLand, hash, rnd, mix, carOf, dealt, seedOf, CLIMB } from './yards-plan.js';
import { stuff, Pages, buildPlot, buildLine } from './yards-mesh.js';
import { Pool, M, padFor, signFor } from './yards-props.js';
import { Cars } from './yards-cars.js';
import { survey, firm, settle } from './yards-survey.js';
const { PI, sin, cos, floor, round, min, max, abs, hypot, ceil, asin } = Math;
const FAR = 262, GONE = 300, MID = 80, NEAR = 44, TUFT = 18, PLATES = 64, WIRES = 8, BENDS = 9;
export const solids = items => hard(items);

// ---- what each thing along the road becomes. A street was lit by one contract, so its lamps are alike, but for those that were knocked down since
const LAMPS = ['lampA', 'lampB', 'lampC'], cell = (it, n, k = 0) => hash(floor(it.x / n), floor(it.z / n), k), any = (s, l) => l[s % l.length];
const GREENS = [0x2f4a3a, 0x3f5a48, 0x4a5250, 0x26352d, 0x6a7068, 0x5b6a4a, 0x7b8084], WOODS = [0x9a7a55, 0x7a5a3c, 0x8a8478, 0x5a4a38, 0x3f5a48];
function thing(it) {
  const s = hash(it.s | 0, round(it.x * 2), round(it.z * 2));
  switch (it.kind) {
    case 'lamp': return [it.old ? 'lampD' : it.road >= 3 ? cell(it, 900, 5) % 3 ? 'lampF' : 'lampE' : it.road ? s % 100 < 12 ? any(s >>> 8, LAMPS) : any(cell(it, 260, 5), LAMPS) : any(cell(it, 260, 5), [...LAMPS, 'lampD', 'lampE']), 0xffffff];
    case 'prop': return [it.n, it.tint];
    case 'stop': return ['stop', 0xffffff]; case 'shelter': return ['shelter', any(s, GREENS)]; case 'post': return ['post', 0xffffff]; case 'phone': return [s % 3 ? 'k6' : 'kiosk', 0xffffff]; case 'bin': return ['bin', any(s, [0x16181a, 0x23402f, 0x3a3f43])]; case 'bench': return ['bench', any(s, WOODS)]; case 'cabinet': return ['cabinet', any(s, GREENS)];
    case 'signal': return ['signal', [it.clock ?? ((floor(it.x / 30) * 7.3 + floor(it.z / 30) * 11.9) % 36 + 36) % 36]];   // one junction, one clock
    case 'sign': return [signFor(it.text, s), 0xffffff]; case 'pole': return ['tpole', 0xffffff]; case 'bollard': return [any(cell(it, 60, 3), ['bollard', 'peg', 'bell']), 0xffffff]; case 'grit': return ['grit', 0xffffff]; case 'camera': return [s % 2 ? 'camera' : 'cctv', 0xffffff];
  } return null;
}
/** Types are dealt over the map in steps of a car's length: 1 for a step east, 4 for a step south. With eleven cards that never repeats early in any direction */
const kerbCar = it => { const R = rnd(seedOf(it, 9)), n = floor(it.x / 5) + 4 * floor(it.z / 5), plate = floor(it.x / 2.6) + 7 * floor(it.z / 2.6); return carOf(R, false, dealt(n, 7), plate * 2 + 1); };

const POST = { Aston: 'B6', Nechells: 'B7', 'Gosta Green': 'B4', Salford: 'B6', 'Gravelly Hill': 'B23', 'Stockland Green': 'B23', Erdington: 'B23', 'Chester Road': 'B24', Tyburn: 'B24', 'Wylde Green': 'B72', Maney: 'B72', 'Sutton Coldfield': 'B72', Boldmere: 'B73' };   // a district covers more than one of these; the plate shows the main one
// ---- street names: 64 plates drawn as they come near
const DW = 2048, DH = 1024, SW = 512, SH = 64;
class Plates {
  constructor(ctx, group) {
    this.ctx = ctx; const c = this.c = new OffscreenCanvas(SW, SH); this.g = c.getContext('2d'); const all = new OffscreenCanvas(DW, DH), h = all.getContext('2d'); h.fillStyle = '#f2f1ea'; h.fillRect(0, 0, DW, DH); const t = this.t = new THREE.CanvasTexture(all); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; this.src = new THREE.CanvasTexture(c); this.src.flipY = false; this.src.colorSpace = THREE.SRGBColorSpace; this.src.generateMipmaps = false; this.at = new THREE.Vector2();
    // a plate of pressed steel on two legs: front, back, rim, legs. aP: 1 where the lettering is
    const p = [], n = [], u = [], f = [], ix = [], quad = (P, N, U, w) => { const k = p.length / 3; P.forEach((e, i) => { p.push(...e); n.push(...N); u.push(...(U ? U[i] : [0, 0])); f.push(w); }); ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }, box = (x0, x1, y0, y1, z0, z1, face) => { quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], face ? [[0, 1], [1, 1], [1, 0], [0, 0]] : null, face ? 1 : 0); quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], null, 0); quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], null, 0); quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], null, 0); quad([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], null, 0); };
    box(-.5, .5, .45, .62, 0, .022, true); for (const x of [-.36, .36]) box(x - .022, x + .022, -.2, .66, -.045, 0, false); const geo = new THREE.BufferGeometry(), a = (k, v, s) => geo.setAttribute(k, new THREE.Float32BufferAttribute(v, s)); a('position', p, 3); a('normal', n, 3); a('uv', u, 2); a('aP', f, 1); geo.setIndex(ix); this.slot = new THREE.InstancedBufferAttribute(new Float32Array(PLATES * 2), 2); for (let i = 0; i < PLATES; i++) this.slot.setXY(i, i % 4 * SW / DW, floor(i / 4) * SH / DH); geo.setAttribute('aSlot', this.slot);
    const m = new THREE.MeshStandardMaterial({ roughness: .45 }); m.onBeforeCompile = s => { s.uniforms.tP = { value: t }; s.vertexShader = 'attribute vec2 aSlot; attribute float aP; varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\nvP = vec3(aSlot + uv * vec2(${SW / DW}, ${SH / DH}), aP);`); s.fragmentShader = 'varying vec3 vP; uniform sampler2D tP;\n' + s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb = vP.z > .5 ? texture2D(tP, vP.xy).rgb : vec3(.055);'); }; m.customProgramCacheKey = () => 'yardplate'; cityLight(m, ctx.NW);
    const I = this.mesh = new THREE.InstancedMesh(geo, m, PLATES); I.frustumCulled = false; I.receiveShadow = true; this.M = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < PLATES; i++) I.setMatrixAt(i, this.M); group.add(I); this.free = Array.from({ length: PLATES }, (_, i) => PLATES - 1 - i); this.who = new Array(PLATES).fill(null); this.ox = this.oz = 0; this.ready = false;
  }
  show(it) {
    if (!this.free.length) return -1; const i = this.free.pop(), g = this.g, [name, d] = String(it.text || 'Summat Street').split('|'), dis = it.d || d || '', T = name.toUpperCase(), F = '"Hammersmith One", Arial, sans-serif'; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#f2f1ea'; g.fillRect(0, 0, SW, SH); g.strokeStyle = '#141414'; g.lineWidth = 4; g.strokeRect(5, 5, SW - 10, SH - 10);
    g.font = `700 40px ${F}`; const w0 = g.measureText(T).width + (dis ? 78 : 0) + 50, wide = min(1.75, max(.75, w0 / SW * 1.36)), k = SW / (wide / 1.36 * SW); g.textBaseline = 'middle'; g.setTransform(k, 0, 0, 1, 0, 0); g.fillStyle = '#141414'; g.textAlign = 'left'; const room = SW / k; g.fillText(T, 22, SH / 2 + 3, room - 44 - (dis ? 74 : 0)); if (dis) { g.fillStyle = '#b5121b'; g.textAlign = 'right'; g.font = `700 30px ${F}`; g.fillText(dis, room - 20, SH / 2 + 5, 66); } g.setTransform(1, 0, 0, 1, 0, 0); const R = rnd(hash(it.s | 0, round(it.x))); for (let q = 0; q < 26; q++) { g.fillStyle = `rgba(70,58,40,${R() * .16})`; g.fillRect(R() * SW, R() * SH, 2 + R() * 26, 1 + R() * 4); } if (R() < .3) { g.fillStyle = 'rgba(60,80,40,.25)'; g.fillRect(0, SH - 12, SW, 12); }
    const r = this.ctx.renderer; if (!this.ready) { r.initTexture(this.t); this.ready = true; } this.src.needsUpdate = true; r.copyTextureToTexture(this.src, this.t, null, this.at.set(i % 4 * SW, floor(i / 4) * SH)); this.who[i] = [it, wide]; this.place(i); this.mesh.instanceMatrix.needsUpdate = true; return i;
  }
  place(i) { const [it, w] = this.who[i], e = this.M.elements, c = cos(it.yaw), s = sin(it.yaw), l = ((it.s | 0) % 13 - 6) * .008; e.fill(0); e[0] = c * w; e[2] = -s * w; e[1] = l * w; e[4] = -l * c; e[5] = 1; e[6] = l * s; e[8] = s; e[10] = c; e[12] = it.x - this.ox; e[13] = it.y; e[14] = it.z - this.oz; e[15] = 1; this.mesh.setMatrixAt(i, this.M); }
  hide(i) { if (i < 0) return; this.who[i] = null; this.M.makeScale(0, 0, 0); this.mesh.setMatrixAt(i, this.M); this.mesh.instanceMatrix.needsUpdate = true; this.free.push(i); }
  origin(x, z) { this.ox = x; this.oz = z; for (let i = 0; i < PLATES; i++) if (this.who[i]) this.place(i); this.mesh.instanceMatrix.needsUpdate = true; }
}

// ---- telephone wires: from the top of a pole to the eaves of the houses near it
class Wires {
  constructor(group, cap = 150) {
    this.cap = cap; this.per = WIRES * BENDS * 2; this.p = new Float32Array(cap * this.per * 3); this.w = new Float64Array(cap * 2); const g = new THREE.BufferGeometry(); this.a = new THREE.BufferAttribute(this.p, 3); g.setAttribute('position', this.a);
    const m = new THREE.LineBasicMaterial({ color: 0x15171a, transparent: true, depthWrite: false }); m.onBeforeCompile = s => { s.vertexShader = 'varying float vD;\n' + s.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\nvD = -mvPosition.z;'); s.fragmentShader = 'varying float vD;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= clamp(9. / vD, 0., .85) * smoothstep(150., 90., vD);'); };   // a wire is 5 mm thick: a line of one pixel must fade as it gets thinner than that
    this.mesh = new THREE.LineSegments(g, m); this.mesh.frustumCulled = false; group.add(this.mesh); this.free = Array.from({ length: cap }, (_, i) => cap - 1 - i); this.ox = this.oz = 0;
  }
  add(x, y, z, ends) { const i = this.free.pop(); if (i === undefined) return -1; let k = i * this.per * 3; const P = this.p; this.w[i * 2] = x; for (const [X, Y, Z] of ends) { const sag = .012 * hypot(X - x, Z - z) + .12; for (let j = 0; j < BENDS; j++) for (const e of [0, 1]) { const t = (j + e) / BENDS; P[k++] = mix(x, X, t) - this.ox; P[k++] = mix(y, Y, t) - sag * 4 * t * (1 - t); P[k++] = mix(z, Z, t) - this.oz; } } P.fill(0, k, (i + 1) * this.per * 3); this.a.addUpdateRange(i * this.per * 3, this.per * 3); this.a.needsUpdate = true; return i; }
  drop(i) { if (i < 0) return; this.p.fill(0, i * this.per * 3, (i + 1) * this.per * 3); this.a.addUpdateRange(i * this.per * 3, this.per * 3); this.a.needsUpdate = true; this.free.push(i); }
  origin(x, z) { const dx = this.ox - x, dz = this.oz - z; this.ox = x; this.oz = z; const P = this.p; for (let i = 0; i < P.length; i += 3) if (P[i + 1]) { P[i] += dx; P[i + 2] += dz; } this.a.clearUpdateRanges(); this.a.needsUpdate = true; }
}

let bench = null;   // the kit made last, for demo()
export async function create(ctx) {
  const land = (x, z) => ctx.NW.ground(x, z); setLand(land);
  const group = new THREE.Group(), uTime = { value: 0 }, [mats, cars] = await Promise.all([stuff(ctx), Cars.make(ctx, group)]), pages = new Pages(mats), pool = (await breathe(), new Pool(ctx, uTime, group)), plates = (await breathe(), new Plates(ctx, group)), wires = new Wires(group); group.name = 'yards'; group.add(pages.mesh);
  // a sign without words is the name plate of a street, by its number in the north's index
  let streets = []; try { const f = await fetch(import.meta.env.BASE_URL + (ctx.q?.get('north') === 'fake' ? 'north-fake/' : 'north/') + 'index.json'); if (f.ok) streets = (await f.json()).streets ?? []; } catch { /* without the index there are no names, and then no plates */ }
  const recs = [], sets = new Map(), queue = [[], [], []], E = new Float64Array(12); let next = 1, tick = 0, lastX = 1e9, lastZ = 1e9, hurry = 0;

  // ---- placing
  const upright = (x, y, z, yaw, s) => { const c = cos(yaw), n = sin(yaw), a = s.length ? s[0] : s, b = s.length ? s[1] : s, d = s.length ? s[2] : s; E[0] = c * a; E[1] = 0; E[2] = -n * a; E[3] = 0; E[4] = b; E[5] = 0; E[6] = n * d; E[7] = 0; E[8] = c * d; E[9] = x; E[10] = y; E[11] = z; return E; };
  /** flat on the ground, however it slopes */
  const lying = it => { const e = upright(it.x, it.y + .022, it.z, it.yaw, it.sc ?? 1), g = land(it.x, it.z); e[1] = (land(it.x + e[0], it.z + e[2]) - land(it.x - e[0], it.z - e[2])) / 2; e[7] = (land(it.x + e[6], it.z + e[8]) - land(it.x - e[6], it.z - e[8])) / 2; void g; return e; };
  const prop = (r, [name, u, v, yaw, scale, tint, lift], list) => { const { q, L, c, s } = r.o, h = pool.add(name, upright(q.x + u * c - v * s, q.y + L.top(u, v) + lift, q.z - u * s - v * c, q.yaw + yaw, scale), tint, name[0] === 'w' ? q.s % 16 : 0); if (h !== -1) list.push(h); };
  /** a piece between two points, `long` metres in the model, up along (lx, h, lz) */
  const between = (name, A, b, long, high, lx, lz, deep, tint, list) => { const x0 = b[1], z0 = b[3], dx = b[4] - x0, dy = b[5] - b[2], dz = b[6] - z0, l = hypot(dx, dz) || 1; E[0] = dx / long; E[1] = dy / long; E[2] = dz / long; E[3] = lx; E[4] = high; E[5] = lz; E[6] = -dz / l * deep; E[7] = 0; E[8] = dx / l * deep; E[9] = A[0] + x0; E[10] = A[1] + b[2]; E[11] = A[2] + z0; const h = pool.add(name, E, tint, 0); if (h !== -1) list.push(h); };
  const bays = (list, A, out) => { for (const b of list) { if (b[0] === 'pad') { const [n, h, t] = padFor(b[10], b[7], hash(b[1] * 50, b[3] * 50) & 1); between(n, A, b, .5, b[7] / h, 0, 0, b[9] / t, b[8], out); } else if (b[0] === 'chain') between('chain', A, b, 1, b[7], 0, 0, 1, b[8], out); else between('b_' + b[0], A, b, 1, b[7], b[9], b[10], 1, b[8], out); } };
  const onGround = (r, x, y, z, yaw, car, level) => { const s = sin(yaw), c = cos(yaw), h = level ?? ((a, b) => land(a, b) - land(x, z)), f = h(x + s * 1.3, z + c * 1.3), b = h(x - s * 1.3, z - c * 1.3), l = h(x + c * .75, z - s * .75), k = h(x - c * .75, z + s * .75); const i = cars.add(x, y + (f + b) / 2, z, yaw, asin((f - b) / hypot(2.6, f - b)), asin((l - k) / hypot(1.5, l - k)), car); if (i >= 0) r.cars.push(i); };

  // ---- building and taking away. kind 0 a garden, 1 a line, 2 a thing, 3 a car, 4 a name plate
  function build(r) {
    r.state = 1; const it = r.it;
    if (r.kind === 0) { const o = r.o = plan(it, r.right), { L, c, s, f, q } = o; r.pages = buildPlot(pages, o); r.near = o.bays; r.A = [q.x, q.y, q.z]; for (const p of o.far) prop(r, p, r.far); for (const [u, v, yaw, ...car] of o.cars) onGround(r, q.x + u * c - v * s, q.y + .045, q.z - u * s - v * c, q.yaw + yaw, car, (x, z) => { const X = x - q.x, Z = z - q.z; return L.top(X * c - Z * s, -X * s - Z * c); }); void f; }
    else if (r.kind === 1) { const [ids, near, y] = buildLine(pages, r.p, r.style, (x, z) => land(x, z) + r.up); r.pages = ids; r.near = near; r.A = [r.p[0], y, r.p[1]]; }
    else if (r.kind === 2) { const t = thing(it); if (t) { const h = pool.add(t[0], it.flat ? lying(it) : upright(it.x, it.y, it.z, it.yaw || 0, it.sc ?? 1), t[1], it.s % 16); if (h !== -1) r.far.push(h); if (it.kind === 'lamp' && hash(it.s | 0, round(it.x), 77) % 100 < 4) { const l = pool.add('lost', upright(it.x, it.y, it.z, it.yaw || 0, 1), 0xffffff); if (l !== -1) r.far.push(l); } if (it.kind === 'lamp' && it.s % 9 === 0) { const l = pool.add('onlamp' + (it.s >> 4) % 7, upright(it.x, it.y, it.z, (it.yaw || 0) + (it.s & 8 ? PI / 2 : -PI / 2), 1), 0xffffff); if (l !== -1) r.far.push(l); } } if (it.kind === 'pole') r.wire = wire(it); }
    else if (r.kind === 3) onGround(r, it.x, it.y, it.z, it.yaw || 0, kerbCar(it));
  }
  function wire(it) { const l = []; if (it.next) l.push([-1, it.next[0], it.next[1] + 8.08, it.next[2]]); for (const p of recs) { if (p.kind !== 0 || p.it.age === 'new' || abs(p.x - it.x) > 34 || abs(p.z - it.z) > 34) continue; const q = p.it, R = rnd(q.s + 5), c = cos(q.yaw), s = sin(q.yaw), u = (R() - .5) * q.w * .5, v = q.f + .02, x = q.x + u * c - v * s, z = q.z - u * s - v * c, d = hypot(x - it.x, z - it.z); if (d > 5 && d < 30) l.push([d, x, land(x, z) + (/bung/.test(q.k) ? 2.5 : 4.9 + R() * .4), z]); } l.sort((a, b) => a[0] - b[0]); return wires.add(it.x, it.y + 8.08, it.z, l.slice(0, WIRES).map(e => e.slice(1))); }
  const clear = l => { for (const h of l) pool.drop(h); l.length = 0; };
  function raze(r) { clear(r.far); clear(r.mid); clear(r.close); clear(r.turf); for (const i of r.cars) cars.drop(i); r.cars.length = 0; if (r.pages) pages.drop(r.pages); r.pages = r.o = r.near = null; if (r.wire >= 0) wires.drop(r.wire); r.wire = -1; if (r.plate >= 0) plates.hide(r.plate); r.plate = -1; r.state = 0; r.tier = 0; }
  const isMid = p => M[p[0]].cut >= 55;
  /** the three circles round the eye: things as big as a bin, then bars and leaves and small things, then blades of grass */
  function tiers(r, d) {
    if (r.kind > 1) return; const o = r.o, want = d < TUFT ? 3 : d < NEAR ? 2 : d < MID ? 1 : 0, have = r.tier, keep = d < TUFT + 3 ? 3 : d < NEAR + 6 ? 2 : d < MID + 8 ? 1 : 0, to = want > have ? want : min(have, keep); if (to === have) return; r.tier = to;
    if (o) { if (have < 1 && to >= 1) for (const p of o.near) if (isMid(p)) prop(r, p, r.mid); if (have < 2 && to >= 2) for (const p of o.near) if (!isMid(p)) prop(r, p, r.close); if (have < 3 && to >= 3) turf(r); } if (have < 2 && to >= 2) bays(r.near, r.A, r.close);
    if (have >= 3 && to < 3) clear(r.turf); if (have >= 2 && to < 2) clear(r.close); if (have >= 1 && to < 1) clear(r.mid);
  }
  function turf(r) { const { q, L, c, s, lawns } = r.o; for (const [u0, u1, v0, v1, tall, tint] of lawns) { if ((u1 - u0) * (v1 - v0) > 400) continue; const n = max(1, round(u1 - u0)), m = max(1, round(v1 - v0)), du = (u1 - u0) / n, dv = (v1 - v0) / m; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = u0 + i * du, b = v0 + (j + 1) * dv, y = L.top(a, b), h = hash(q.s + i, j); E[0] = c * du; E[1] = L.top(a + du, b) - y; E[2] = -s * du; E[3] = 0; E[4] = tall * (.8 + (h >>> 8) % 40 / 100); E[5] = 0; E[6] = s * dv; E[7] = L.top(a, b - dv) - y; E[8] = c * dv; E[9] = q.x + a * c - b * s; E[10] = q.y + y + .068; E[11] = q.z - a * s - b * c; const k = pool.add('tuft' + (h % 5 === 0 ? 2 : h & 1), E, tint, 0); if (k !== -1) r.turf.push(k); } } }

  const rec = (kind, it, x, z, more) => ({ kind, it, x, z, state: 0, tier: 0, queued: false, dead: false, far: [], mid: [], close: [], turf: [], cars: [], near: null, pages: null, o: null, A: null, wire: -1, plate: -1, right: true, p: null, style: null, up: 0, big: 0, reach: FAR, ...more });
  // ---- what the data does not know (yards-survey.js). A tile's items come in several helpings: the survey takes a step with each, and the last helping brings what it found
  const planted = new Map(), jobs = new WeakMap(), last = { items: null, solid: [] }, tally = { ms: 0, worst: 0, n: 0, kinds: {} };
  // It must begin with the first helping: by then the houses have shut their ground, and the fences not yet, so that a tile that comes back is the same. If it needs longer than the tile has items, it asks for blanks
  const job = t => { let j = jobs.get(t.data); if (!j) { settle(t, land); jobs.set(t.data, j = { g: survey(t, { land, streets, spine: ctx.north.spine ?? [] }), out: null, given: false }); } return j; }, step = j => { if (j.out) return; const r = j.g.next(); if (r.done) j.out = r.value; };
  function extras(items) {
    last.items = items; last.solid = []; const none = { more: [], trees: -1 }, all = ctx.north?.tileAt ? [{ t: ctx.north.tileAt(items[0]?.x, items[0]?.z) }] : ctx.north?.kits?.life?.k.net?.tiles?.values(); if (!all) return none; let t = null; for (const m of all) if (m.t?.data?.items?.yards?.includes(items[0])) { t = m.t; break; } if (!t || !t.mask || !t.roads) return none;
    const j = job(t); if (j.given) return none; const end = items.at(-1) === t.data.items.yards.at(-1), t0 = performance.now(); do step(j); while (!j.out && performance.now() - t0 < 1.2); const d = performance.now() - t0; tally.ms += d; tally.worst = max(tally.worst, d); if (!j.out && end) { const blank = { kind: 'wait', x: t.x + 120, z: t.z + 120 }; for (let i = 0; i < 30; i++) t.data.items.yards.push(blank); } if (!j.out || !end) return none;
    j.given = true; const out = j.out; j.out = j.g = null; const { yards, trees } = out; tally.n++; for (const o of yards) { const k = o.n ?? o.kind; tally.kinds[k] = (tally.kinds[k] ?? 0) + 1; } tally.kinds.tree = (tally.kinds.tree ?? 0) + trees.length; last.solid = firm(yards, trees); const g = ctx.north.kits.greens?.k; last.solid.push(...hard(yards.filter(o => o.kind !== 'prop'))); let id = -1; if (g && trees.length) { id = g.add(trees); if (g.solids) last.solid.push(...g.solids(trees)); } return { more: yards, trees: id };
  }
  const kit = {
    group, solids: items => { const l = hard(items); if (last.items === items) for (const o of last.solid) l.push(o); return l; },
    add(given) {
      const id = next++, mine = [], plots = [], { more, trees } = extras(given), items = [...given, ...more].filter(o => o.kind !== 'wait'); if (trees !== -1) planted.set(id, trees); for (const it of items) if (it.kind === 'plot') { const h = halves(it); for (const q of h) plots.push(q); }
      const nb = neighbours(plots); plots.forEach((q, i) => mine.push(rec(0, q, q.x - sin(q.yaw) * q.f / 2, q.z - cos(q.yaw) * q.f / 2, { right: !nb[i], big: max(0, hypot(q.w, q.f) / 2 - 4) })));
      for (const it of items) if (it.kind === 'line') { const style = lineStyle(it), up = it.y === undefined ? 0 : it.y - land(it.x ?? it.p[0], it.z ?? it.p[1]); for (const p of pieces(it)) { const k = (p.length >> 2) * 2; mine.push(rec(1, it, p[k], p[k + 1], { p, style, up })); } } else if (it.kind === 'car') mine.push(rec(3, it, it.x, it.z)); else if (it.kind === 'plate') mine.push(rec(4, it, it.x, it.z)); else if (it.kind === 'sign' && !it.text) { const n = streets[it.s === 65535 ? 1 : it.s]; if (n) mine.push(rec(4, { ...it, text: n[0] + '|' + (POST[n[1]] ?? '') }, it.x, it.z)); } else if (it.kind !== 'plot') mine.push(rec(2, it, it.x, it.z, { reach: it.reach || FAR }));
      for (const r of mine) recs.push(r); sets.set(id, mine); if (tick < 60 && hurry < 2) hurry = 2; return id;
    },
    remove(id) { const l = sets.get(id); if (!l) return; if (planted.has(id)) { ctx.north?.kits.greens?.k.remove(planted.get(id)); planted.delete(id); } for (const r of l) { r.dead = true; if (r.state) raze(r); } sets.delete(id); let k = 0; for (let i = 0; i < recs.length; i++) if (!recs[i].dead) recs[k++] = recs[i]; recs.length = k; },
    setOrigin(x, z) { group.position.set(x, 0, z); group.updateMatrixWorld(true); pages.origin(x, z); pool.origin(x, z); cars.origin(x, z); plates.origin(x, z); wires.origin(x, z); },
    update(dt, t) {
      uTime.value = t % 3600; const e = ctx.camera.position, x = e.x, z = e.z, jump = hypot(x - lastX, z - lastZ) > 25, t0 = performance.now(); lastX = x; lastZ = z; if (jump) hurry = 8;
      const step = hurry ? 1 : 16; for (let i = hurry ? 0 : tick % step; i < recs.length; i += step) { const r = recs[i], d = hypot(r.x - x, r.z - z) - r.big; if (r.kind === 4) { if (d < 70 && r.plate < 0) { r.plate = plates.show(r.it); r.state = 1; } else if (d > 90 && r.plate >= 0) { plates.hide(r.plate); r.plate = -1; r.state = 0; } continue; } if (r.state) { if (d > (r.kind === 1 ? 215 : r.reach + 38)) raze(r); else if (!hurry || d < MID + 10) tiers(r, d); } else if (d < (r.kind === 1 ? 180 : r.reach) && !r.queued) { r.queued = true; queue[d < 70 ? 0 : d < 140 ? 1 : 2].push(r); } }
      const slice = hurry ? 9 : queue[0].length ? 2 : .7; for (const l of queue) while (l.length) { const r = l.pop(); r.queued = false; if (r.dead || r.state) continue; const d = hypot(r.x - x, r.z - z) - r.big; if (d > GONE) continue; build(r); if (r.kind < 2) tiers(r, d); if (performance.now() - t0 > slice) { if (hurry) hurry++; break; } }
      pool.update(!!hurry); cars.update(!!hurry); if (hurry) hurry--; tick++;
    },
    look(it) { if (it.kind === 'plot') return halves(it).map(q => plan(q, false).sig).join(' & '); if (it.kind === 'car') return 'car|' + kerbCar(it).join('|'); if (it.kind === 'line') { const b = lineStyle(it); return ['line', b.look, b.h.toFixed(2), b.tint.toString(16), ...b.brick, ...b.cope, b.top, b.pier, b.seed].join('|'); } if (it.kind === 'plate' || it.kind === 'sign' && !it.text) return 'plate|' + (it.text ?? it.s); const t = thing(it); return t ? it.kind + '|' + t.join('|') + '|' + it.s % 16 : it.kind; },
    /** for tests */
    survey: () => ({ ms: tally.ms, worst: tally.worst, tiles: tally.n, kinds: tally.kinds }),
    stats: () => ({ recs: recs.length, built: recs.filter(r => r.state).length, waiting: queue.map(l => l.length), pages: pages.made - pages.free.length + '/' + pages.cap, pool: pool.half.map(h => h.top - h.free.length + '/' + h.N), cars: cars.top - cars.free.length, wires: wires.cap - wires.free.length, plates: PLATES - plates.free.length }),
  };
  bench = { ctx, group }; return kit;
}

/** A street of some 130 gardens along x with builders of four ages, a side road's worth of walls, and all that stands at the kerb. hills=1: rough land. boxes=1: grey houses to judge the depth by. */
export function demo(X, Z, q) {
  const R = rnd(977), out = [], Y = .02, get = k => q?.get?.(k); let g = () => 0;
  if (get('hills') && bench) { g = (x, z) => { const a = x - X, b = z - Z, d = max(0, abs(b) - 5), k = .3 * sin(a / 38 + (b > 0 ? 1.3 : 0)); return 9 + 1.6 * sin(a / 60) + min(d, 26) * k; }; bench.ctx.NW.ground = g; const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 130, 600, 130).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: 0x5d6f3c, roughness: .95 })), p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, g(X + p.getX(i), Z + p.getZ(i))); m.geometry.computeVertexNormals(); m.position.set(X - bench.group.position.x, .012, Z - bench.group.position.z); m.receiveShadow = true; bench.group.add(m); for (const [w, c, y] of [[10, 0x9b968c, .02], [6.4, 0x4a4a4b, .04]]) { const n = new THREE.Mesh(new THREE.PlaneGeometry(600, w, 600, 8).rotateX(-PI / 2), new THREE.MeshStandardMaterial({ color: c, roughness: .95 })), P = n.geometry.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, g(X + P.getX(i), Z + P.getZ(i))); n.geometry.computeVertexNormals(); n.position.set(m.position.x, y, m.position.z); n.receiveShadow = true; bench.group.add(n); } }
  const put = (kind, x, z, yaw, more) => out.push({ kind, x: X + x, y: g(X + x, Z + z) + Y, z: Z + z, yaw, s: floor(R() * 65536), ...more }), boxes = [];
  const BUILD = [['vic', 'terrace', 4.4, .9, 1.6, 9], ['inter', 'semi', 7.2, 6, 9, 9], ['vic', 'terrace', 5, 2.6, 4, 10], ['post', 'semi', 7.6, 5.4, 8, 8], ['inter', 'semi', 14.6, 7, 11.5, 4], ['new', 'detached', 9, 3, 6, 6], ['inter', 'detached', 12, 7, 12, 4], ['post', 'bungalow', 10, 5, 8, 5], ['vic', 'terrace', 4.6, 3, 4.6, 10]];
  for (const e of [-1, 1]) { let x = -285, i = e > 0 ? 4 : 0; while (x < 270) { const [age, k, w0, f0, f1, n] = BUILD[i++ % BUILD.length], f = mix(f0, f1, R()), yaw = e < 0 ? 0 : PI; for (let j = 0; j < n && x < 276; j++) { const w = w0 * (k === 'terrace' ? 1 : mix(.92, 1.12, R())), ff = f + (k === 'terrace' ? 0 : (R() - .5) * .8); put('plot', x + w / 2, e * 5, yaw, { w, f: ff, age, k }); boxes.push([x + w / 2, e * (5 + ff + 4.2), w - (k === 'detached' || k === 'bungalow' ? 1.6 : .02), k === 'bungalow' ? 3.6 : 6.2]); x += w; }
      if (i % 3 === 1 && x < 240) { const t = 'wfhr'[(i + (e > 0 ? 2 : 0)) % 4 | 0], l = t === 'w' ? 34 : 24; out.push({ kind: 'line', t, p: [X + x + .3, Z + e * 5.1, X + x + l * .5, Z + e * 5.1, X + x + l - .3, Z + e * 5.1], s: floor(R() * 65536) }); put('plate', x + 2.2, e * 4.85, yaw, { text: any(i + (e > 0 ? 3 : 0), ['Orphanage Road|B24', 'Station Road|B23', 'Tarrah Close|B72', 'Summer Road|B23', 'Yampy Lane|B73']) }); x += l; } } }
  for (const [e, l] of [[-1, 0], [1, 14]]) for (let x = -276 + l; x < 270; x += 29 + R() * 3) put('lamp', x, e * 4.6, e < 0 ? 0 : PI); for (let x = -252; x < 270; x += 37) put('pole', x + 9, (x / 37 & 1 ? 1 : -1) * 4.65, 0);
  for (const e of [-1, 1]) for (let x = -276; x < 270; x += 5.6 + R() * 1.2) if (R() < .42) put('car', x, e * 2.25, PI / 2 * (e < 0 ? -1 : 1) + (R() - .5) * .04 + (R() < .1 ? PI : 0));
  put('stop', 12, -3.6, 0); put('shelter', 17, -4.3, 0); put('bin', 20.5, -4.2, 0); put('post', -14, 4.5, PI); put('phone', -44, -4.3, 0); put('cabinet', -20, -4.6, 0); put('cabinet', 41, 4.6, PI); put('grit', 31, -4.4, 0); put('bench', 24, 4.4, PI); put('camera', 60, -4.4, PI / 2); put('camera', -70, 4.4, -PI / 2); put('signal', 90, -3.6, PI / 2); put('signal', 90, 3.6, -PI / 2);
  for (const [x, e, t] of [[-32, -1, '30'], [-6, 1, 'school'], [33, 1, 'give way'], [48, -1, '20'], [70, 1, 'hump'], [-58, 1, 'no entry'], [-90, -1, 'roundabout'], [110, -1, 'Erdington'], [-120, 1, 'Sutton'], [84, -1, 'permit'], [130, 1, 'camera'], [-140, -1, 'weight']]) put('sign', x, e * 4.55, e * PI / 2 * (R() < .5 ? 1 : -1), { text: t }); for (let i = 0; i < 6; i++) put('bollard', 52 + i * 1.5, 4.4, PI);
  if (get('boxes') && bench) { const G = new THREE.BoxGeometry(1, 1, 1), I = new THREE.InstancedMesh(G, new THREE.MeshStandardMaterial({ color: 0xa9a59c, roughness: .9 }), boxes.length), m = new THREE.Matrix4(); boxes.forEach(([x, z, w, h], i) => I.setMatrixAt(i, m.makeScale(w, h, 8.4).setPosition(X + x - bench.group.position.x, g(X + x, Z + z) + h / 2 - .3, Z + z - bench.group.position.z))); I.castShadow = I.receiveShadow = true; I.frustumCulled = false; bench.group.add(I); }
  return out;
}

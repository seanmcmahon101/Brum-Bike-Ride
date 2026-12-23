// Six everyday cars, modelled in code and drawn instanced. A library, not a part of the world: it has no create().
//
//   import { makeCars, CAR_TYPES, CAR_SIZE, CAR_COLOURS } from './cars.js';
//   const fleet = await makeCars(ctx, capacity);   scene part: fleet.group (all fleets share ONE group and one set of draw calls; add it to your own group)
//   fleet.set(i, type, x, y, z, heading, pitch, colourHex, wheelTurn, steer = 0, brake = 0);
//        type: name or index in CAR_TYPES. x, y, z: the ground under the middle of the wheelbase. heading: the nose points to (sin h, cos h).
//        pitch: radians, nose up is positive. wheelTurn: how far the wheels have rolled, radians (distance / CAR_SIZE[type].wheel). steer: front wheels, radians, left is positive. brake: 0-1.
//   fleet.hide(i);   fleet.commit();   // commit after a round of set() calls, and now and then when only the viewer has moved: it picks the level of detail
// Model space: +z forward, y up, driver on the right (-x). Lower body, glasshouse, bonnet and roof are smooth functions sampled into patches; shut lines, lamps and grilles are drawn on a sheet.
import * as THREE from 'three';
import { cityLight } from './world.js';

export const CAR_TYPES = ['hatch', 'city', 'estate', 'suv', 'van', 'cab'];
/** What people here drive: mostly white, grey, black, blue. */
export const CAR_COLOURS = [0xe4e6e6, 0xdfe1e0, 0x16181b, 0x1b1d20, 0x5d6268, 0x73787d, 0xa9adb0, 0xb4b7b8, 0x1d2f55, 0x27477f, 0x8c1a1c, 0x5e1518, 0x2c4a45, 0x3c4b57, 0xb9a98c, 0xc9551e];

// z runs from the middle of the wheelbase; curves are [z, y] from tail to nose
const SPEC = {
  hatch: { wb: 2.63, nose: 2.17, tail: -2.11, w: .895, r: .315, sill: .2, nF: 3.9, nR: 5, cr: .17, belt: [[-2.2, 1.01], [-1.2, .985], [0, .945], [.8, .925], [1.2, .89], [1.6, .83], [1.95, .75], [2.17, .705]], mid: [[.5, .934], [1.08, .99], [1.5, .945], [1.9, .84], [2.08, .765], [2.17, .705]],
    cowl: 1.08, back: -2.0, gw: .84, zm: -.3, gF: 3.4, gR: 5, roof: [[-1.75, 1.36], [-1.1, 1.435], [-.35, 1.46], [.3, 1.395]], rf: .3, rb: -1.62, rw: .605, crown: .05, panes: [[.6, -.22], [-.32, -1.1]], rearX: .8, doors: [.78, -.27, -1.16], lamp: 0, spoke: 5, spoiler: .13 },
  city: { wb: 2.4, nose: 1.88, tail: -1.72, w: .8, r: .29, sill: .2, nF: 3.4, nR: 4.4, cr: .2, belt: [[-1.8, 1.03], [-.9, 1], [0, .965], [.7, .945], [1.1, .91], [1.45, .845], [1.7, .775], [1.88, .73]], mid: [[.45, .953], [.96, 1.02], [1.3, .985], [1.6, .895], [1.8, .8], [1.88, .73]],
    cowl: .96, back: -1.63, gw: .75, zm: -.25, gF: 3.2, gR: 4.4, roof: [[-1.5, 1.42], [-.95, 1.485], [-.3, 1.5], [.24, 1.435]], rf: .24, rb: -1.4, rw: .555, crown: .055, panes: [[.52, -.3], [-.39, -1.12]], rearX: .87, doors: [.7, -.35, -1.06], lamp: 1, spoke: 7, spoiler: .08 },
  estate: { wb: 2.7, nose: 2.25, tail: -2.4, w: .91, r: .325, sill: .2, nF: 3.9, nR: 5.4, cr: .165, belt: [[-2.5, 1.01], [-1.2, .985], [0, .95], [.85, .93], [1.25, .895], [1.7, .825], [2.02, .755], [2.25, .705]], mid: [[.5, .94], [1.13, .99], [1.6, .945], [1.98, .845], [2.16, .765], [2.25, .705]],
    cowl: 1.13, back: -2.28, gw: .85, zm: -.35, gF: 3.4, gR: 6, roof: [[-2.2, 1.39], [-1.3, 1.46], [-.3, 1.475], [.35, 1.4]], rf: .35, rb: -1.98, rw: .615, crown: .05, panes: [[.64, -.22], [-.32, -1.13], [-1.22, -1.98]], rearX: .84, doors: [.82, -.27, -1.18], lamp: 0, spoke: 5, spoiler: .1, bars: 1, chrome: 1 },
  suv: { wb: 2.67, nose: 2.23, tail: -2.17, w: .92, r: .345, sill: .28, nF: 4.2, nR: 5, cr: .2, belt: [[-2.3, 1.16], [-1.2, 1.13], [0, 1.085], [.8, 1.06], [1.2, 1.035], [1.65, .975], [2.0, .9], [2.23, .84]], mid: [[.45, 1.07], [1.06, 1.125], [1.5, 1.09], [1.9, 1.0], [2.12, .91], [2.23, .84]],
    cowl: 1.06, back: -2.05, gw: .86, zm: -.3, gF: 3.6, gR: 5, roof: [[-1.85, 1.53], [-1.1, 1.61], [-.3, 1.64], [.32, 1.57]], rf: .32, rb: -1.74, rw: .635, crown: .05, panes: [[.58, -.24], [-.34, -1.18]], rearX: .82, doors: [.78, -.29, -1.22], lamp: 2, spoke: 5, spoiler: .13, bars: 1, clad: 1 },
  van: { wb: 2.78, nose: 2.22, tail: -2.24, w: .9, r: .315, sill: .21, nF: 3.9, nR: 9, cr: .2, belt: [[-2.4, 1.09], [0, 1.06], [.8, 1.035], [1.25, 1.0], [1.7, .92], [2.0, .83], [2.22, .77]], mid: [[.6, 1.043], [1.2, 1.1], [1.6, 1.045], [1.95, .925], [2.13, .83], [2.22, .77]],
    cowl: 1.2, back: -2.19, gw: .86, zm: -.3, gF: 3.6, gR: 9, roof: [[-2.3, 1.78], [-1.2, 1.825], [-.2, 1.83], [.4, 1.75]], rf: .4, rb: -2.13, rw: .735, crown: .05, panes: [[.68, -.22]], rearX: 0, doors: [.84, -.28, -1.3], lamp: 1, spoke: 9, clad: .5 },
  cab: { wb: 2.89, nose: 2.29, tail: -2.36, w: .9, r: .325, sill: .23, nF: 3.3, nR: 4.6, cr: .22, belt: [[-2.5, 1.12], [-1.2, 1.12], [0, 1.1], [.9, 1.08], [1.3, 1.05], [1.75, .99], [2.05, .92], [2.29, .87]], mid: [[.45, 1.09], [1.04, 1.14], [1.6, 1.11], [2.0, 1.04], [2.2, .95], [2.29, .87]],
    cowl: 1.04, back: -2.2, gw: .84, zm: -.3, gF: 4.2, gR: 5, roof: [[-1.95, 1.74], [-1.2, 1.83], [-.3, 1.85], [.45, 1.76]], rf: .45, rb: -1.84, rw: .665, crown: .06, panes: [[.66, -.1], [-.2, -1.2], [-1.3, -1.78]], rearX: .8, doors: [.84, -.15, -1.25], lamp: 3, spoke: 8, taxi: 1 },
};
export const CAR_SIZE = Object.fromEntries(CAR_TYPES.map(k => { const s = SPEC[k]; return [k, { length: s.nose - s.tail, width: s.w * 2, height: Math.max(...s.roof.map(p => p[1])), front: s.nose, rear: s.tail, wheel: s.r, wheelbase: s.wb }]; }));

const { PI, cos, sin, abs, min, max, sqrt, hypot, sign } = Math, pow = (a, b) => Math.pow(max(a, 0), b), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = min(max((x - a) / (b - a), 0), 1); return x * x * (3 - 2 * x); };
const lin = (h, r = .6) => { const c = new THREE.Color(h); return [c.r, c.g, c.b, r]; };
/** Smooth line through [x, y] points without overshoot. */
export function curve(p) {
  const n = p.length, d = [], m = []; for (let i = 0; i < n - 1; i++) d[i] = (p[i + 1][1] - p[i][1]) / (p[i + 1][0] - p[i][0]);
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]);
  return x => { if (x <= p[0][0]) return p[0][1] + m[0] * (x - p[0][0]); if (x >= p[n - 1][0]) return p[n - 1][1] + m[n - 1] * (x - p[n - 1][0]); let i = 0; while (x > p[i + 1][0]) i++; const h = p[i + 1][0] - p[i][0], t = (x - p[i][0]) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * p[i + 1][1] + (t3 - t2) * h * m[i + 1]; };
}
/** Half of a rounded plan outline, as a function of an angle: 0 = nose, PI = tail. */
function outline(zm, zf, zb, w, nF, nR) {
  const at = a => { const c = cos(a), s = sin(a), n = c >= 0 ? nF : nR, A = c >= 0 ? zf - zm : zm - zb, xn = pow(abs(s), 2 / n), zn = pow(abs(c), 2 / n), nx = sign(s) * pow(xn, n - 1) / w, nz = (c >= 0 ? 1 : -1) * pow(zn, n - 1) / A, l = 1 / hypot(nx, nz); return { x: sign(s) * xn * w, z: zm + (c >= 0 ? 1 : -1) * A * zn, nx: nx * l, nz: nz * l }; };
  const byZ = z => { const f = z >= zm, n = f ? nF : nR, t = min(abs(z - zm) / (f ? zf - zm : zm - zb), 1), a = Math.acos(pow(t, n / 2)); return f ? a : PI - a; };
  const byX = (x, f) => { const a = Math.asin(pow(min(x, 1), (f ? nF : nR) / 2)); return f ? a : PI - a; };
  return { at, byZ, byX, X: z => at(byZ(z)).x };
}

/** Collects triangles. Winding follows the normals, so patches can be written in any order. uv.x < 0: plain colour aC (metal = -1 - uv.x); 0-1: the drawn sheet; 2-3 white number plate; 4-5 yellow. */
class Geo {
  p = []; n = []; u = []; c = []; w = []; i = []; axle = [0, 0, 0];
  v(p, n, u, c) { const l = 1 / (hypot(...n) || 1); this.p.push(...p); this.n.push(n[0] * l, n[1] * l, n[2] * l); this.u.push(...u); this.c.push(...c); this.w.push(...this.axle); return this.p.length / 3 - 1; }
  tri(a, b, c) { const { p, n } = this, A = a * 3, B = b * 3, C = c * 3, ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; if (x * x + y * y + z * z < 1e-13) return; if (x * (n[A] + n[B] + n[C]) + y * (n[A + 1] + n[B + 1] + n[C + 1]) + z * (n[A + 2] + n[B + 2] + n[C + 2]) >= 0) this.i.push(a, b, c); else this.i.push(a, c, b); }
  /** f(i, j) -> [position, normal, uv, colour], made on both sides of the car unless one = true */
  patch(nu, nv, f, one) { for (const s of one ? [1] : [1, -1]) { const k = []; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const [p, n, u, c] = f(i, j); k.push(this.v([p[0] * s, p[1], p[2]], [n[0] * s, n[1], n[2]], u, c)); } for (let i = 0; i + 1 < nu; i++) for (let j = 0; j + 1 < nv; j++) { const a = k[i * nv + j], b = k[i * nv + nv + j]; this.tri(a, b, a + 1); this.tri(b, b + 1, a + 1); } } }
  box(cx, cy, cz, sx, sy, sz, c, { uv = [-1, 0], tx = 1, tz = 1, lean = 0, both } = {}) {
    for (const m of both ? [1, -1] : [1]) for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const n = [0, 0, 0]; n[ax] = s; if (ax === 0) n[0] *= m; const k = []; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = ax === 0 ? [s, a, b] : ax === 1 ? [a, s, b] : [a, b, s], t = q[1] > 0; k.push(this.v([(cx + q[0] * sx / 2 * (t ? tx : 1)) * m, cy + q[1] * sy / 2, cz + q[2] * sz / 2 * (t ? tz : 1) + (t ? lean : 0)], n, uv, c)); } this.tri(k[0], k[1], k[2]); this.tri(k[0], k[2], k[3]); }
  }
  /** a rounded box or ball: e = 1 ball, less = squarer */
  ball(cx, cy, cz, rx, ry, rz, c, { nu = 10, nv = 6, e = 1, uv = [-1, 0], one, cut } = {}) { const q = x => sign(x) * pow(abs(x), e); this.patch(nu + 1, nv + 1, (i, j) => { const a = i / nu * 2 * PI, b = (j / nv - .5) * PI, X = q(cos(b)) * q(cos(a)), Y = q(sin(b)), Z = q(cos(b)) * q(sin(a)); return [[cx + X * rx, cy + Y * ry, cz + (cut ? max(Z, cut) : Z) * rz], [cos(b) * cos(a) / rx, sin(b) / ry, cos(b) * sin(a) / rz], uv, c]; }, one); }
  build() { const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); A('position', this.p, 3); A('normal', this.n, 3); A('aS', this.u, 2); A('aC', this.c, 4); A('aW', this.w, 3); g.setIndex(this.i); return g; }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** normal of the surface f(a, b), turned to the side of ref */
const nrm = (f, a, b, ref, e = 1e-3) => { const n = cross(sub(f(a + e, b), f(a - e, b)), sub(f(a, b + e), f(a, b - e))); if (n[0] * ref[0] + n[1] * ref[1] + n[2] * ref[2] < 0) { n[0] *= -1; n[1] *= -1; n[2] *= -1; } return n; };
const bez = (a, b, c, t) => { const s = 1 - t; return [0, 1, 2].map(i => a[i] * s * s + 2 * b[i] * s * t + c[i] * t * t); };

// ---- the drawn sheet: side view, half nose, half tail, half top, swatches ----
const TW = 1024, TH = 1152, PF = 430, FY = 420, PAINT = [(TW - 12) / TW, (FY + 130) / TH];
function sheetMap(s) { const ps = min(1000 / (s.nose - s.tail), 236); return { ps, side: (z, y) => [12 + (z - s.tail) * ps, 6 + (1.86 - y) * ps * .98], nose: (x, y) => [2 + abs(x) * PF, FY + (1.16 - y) * PF], back: (x, y) => [412 + abs(x) * PF, FY + (1.16 - y) * PF], top: (x, z) => [12 + (z - s.tail) * ps, 930 + abs(x) * ps] }; }
const uvOf = ([x, y]) => [x / TW, y / TH];

const DARK = lin(0x111214, .55), BLACK = lin(0x0a0b0c, .3), RUBBER = lin(0x1b1b1c, .92), CLOTH = lin(0x34363a, .95), ALLOY = lin(0xb9bcc0, .32), CHROME = lin(0xdadcde, .12), GLASSY = lin(0x15191c, .05), WELL = lin(0x070707, 1), P0 = [-1, 0], METAL = [-1.9, 0], WHITE = [1, 1, 1, .4];

function model(s, lod) {
  const g = new Geo(), gl = new Geo(), near = lod === 0, R = s.r + .042, ax = s.wb / 2, map = sheetMap(s), belt = curve(s.belt), mid = curve(s.mid), roof = curve(s.roof), O = outline(0, s.nose, s.tail, s.w, s.nF, s.nR);
  const noseY = curve([[.16, -.12], [.24, -.055], [.36, -.006], [.46, 0], [.54, -.004], [.62, -.03], [.75, -.085], [.9, -.13]].map(([y, d]) => [y * (belt(s.nose) / .72), d])), tailY = curve([[.16, -.12], [.26, -.045], [.4, 0], [.5, 0], [.57, -.012], [.64, -.04], [.85, -.05], [1.15, -.09]].map(([y, d]) => [y + (s.sill - .2), d]));
  /** how far the side stands in from the widest line at height y: tucked sill, hollow door, a crease, then leaning in to the windows */
  const sideD = (y, z) => { const yc = belt(z) - s.cr, u = min(max((y - s.sill) / (yc - s.sill), 0), 1), t = max(y - yc, 0); let d = -.06 * (1 - u) ** 5 - .022 * sin(PI * pow(u, 1.25)) - .16 * t - .25 * t * t; for (const c of [ax, -ax]) { const q = (hypot(z - c, y - s.r) - R) / .06; d += .016 * Math.exp(-q * q); } return d; };
  const body = (a, y) => { const o = O.at(a), f = sm(.25, .9, o.nz), b = sm(.25, .9, -o.nz), d = sideD(y, o.z) * (1 - f - b) + noseY(y) * f + tailY(y) * b; return [o.x + o.nx * d, y, o.z + o.nz * d]; };
  const deck = (x, z) => { const e = belt(z); if (z < s.mid[0][0]) return e; return e + (mid(z) - e) * (1 - pow(abs(x) / (O.X(z) || 1e-3), 2.4)); };
  const rad = z => mix(.02, .05, sm(s.cowl - .5, s.cowl, z)) + .01 * sm(s.tail + .3, s.tail, z);
  const wall = (a, t) => { const z = O.at(a).z, yt = belt(z), r = rad(z), yc = yt - s.cr; if (t <= 1) return body(a, t < .72 ? mix(s.sill, yc, t / .72) : mix(yc, yt - r, (t - .72) / .28)); const o = O.at(a), E = body(a, yt), x = max(E[0] - o.nx * r, 0), zz = E[2] - o.nz * r; return bez(body(a, yt - r), E, [x, max(deck(x, zz), yt - .004), zz], t - 1); };
  const wallN = (a, t, p) => { const o = O.at(a), ref = [o.nx, .2, o.nz]; return t <= 1 ? nrm(body, a, p[1], ref) : nrm(wall, a, min(max(t, 1.002), 1.998), [o.nx, 1, o.nz]); };
  // columns round the plan: nose, side (with exact wheel arches), tail
  const split = f => { let lo = f ? 0 : PI / 2, hi = f ? PI / 2 : PI; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (O.at(m).nz > (f ? .7071 : -.7071)) lo = m; else hi = m; } return (lo + hi) / 2; }, aF = split(true), aR = split(false);
  const xF = O.at(aF).x / s.w, xR = O.at(aR).x / s.w, fr = near ? [0, .18, .36, .54, .72, .87] : [0, .5], nC = fr.map(f => ({ a: O.byX(f * xF, true) })).concat({ a: aF }), tC = [{ a: aR }].concat(fr.slice().reverse().map(f => ({ a: O.byX(f * xR, false) })));
  let sC = [{ a: aF }, { a: aR }]; const N = near ? 12 : 4; for (const c of [ax, -ax]) { for (let i = 0; i <= N; i++) { const dz = R * cos(i / N * PI); sC.push({ a: O.byZ(c + dz), cl: s.r + sqrt(max(R * R - dz * dz, 0)) }); } sC.push({ a: O.byZ(c + R) - 1e-6 }, { a: O.byZ(c - R) + 1e-6 }); }
  for (const z of near ? [.75, .55, .3, .02, -.25, -.5, -.72] : [0]) sC.push({ a: O.byZ(z) }); if (near) for (const k of [.33, .66]) sC.push({ a: O.byZ(mix(ax + R, O.at(aF).z, k)) }, { a: O.byZ(mix(-ax - R, O.at(aR).z, k)) }); sC.sort((a, b) => a.a - b.a);
  const rows = near ? [0, .05, .14, .3, .46, .6, .7, .74, .87, 1, 1.35, 1.7, 2] : [0, .72, 2];
  const wallPatch = (cols, uv) => g.patch(cols.length, rows.length, (i, j) => { const { a, cl } = cols[i]; let p = wall(a, rows[j]); if (cl && p[1] < cl) p = body(a, cl); return [p, wallN(a, p[1] === cl ? .5 : rows[j], p), uvOf(uv(p)), WHITE]; });
  wallPatch(nC, p => map.nose(p[0], p[1])); wallPatch(sC, p => map.side(p[2], p[1])); wallPatch(tC, p => map.back(p[0], p[1]));
  // glasshouse outlines: foot (at the belt) and head (at the roof)
  const F = outline(s.zm, s.cowl, s.back, s.gw, s.gF, s.gR), H = outline(s.zm, s.rf, s.rb, s.rw, s.gF, s.gR), roofY = (x, z) => roof(z) - s.crown * pow(abs(x) / s.rw, 2.4), zDash = s.panes[0][0];
  // the deck: bonnet and dashboard to the middle, behind that a shelf in to the glass
  { const cols = [...nC, ...sC, ...tC].filter((c, i, l) => !i || abs(c.a - l[i - 1].a) > 1e-4), k = near ? 4 : 1, isDash = O.byZ(zDash);
    const put = (cs, m, inner) => g.patch(cs.length, m + 1, (i, j) => { const q = wall(cs[i].a, 2), x = mix(q[0], inner(q[2]), j / m), z = q[2], e = .01, n = [-(deck(x + e, z) - deck(x - e, z)) / 2 / e, 1, -(deck(x, z + e) - deck(x, z - e)) / 2 / e]; if (x < e) n[0] = 0; return [[x, j ? deck(x, z) : q[1], z], n, uvOf(map.top(x, z)), WHITE]; });
    put([...cols.filter(c => c.a < isDash), { a: isDash }], k, () => 0); put([{ a: isDash }, ...cols.filter(c => c.a > isDash)], 1, z => z < s.back + .02 ? 0 : F.X(z) - .03); }
  const post = (a, t) => { const b = F.at(a), h = H.at(a), B = [b.x, deck(b.x, b.z) - .012, b.z], E = [h.x, roofY(h.x, h.z), h.z], L = hypot(...sub(E, B)), r = mix(.035, .06, abs(h.nx)), f = r / L; const st = v => { const k = .028 * 4 * v * (1 - v); return [mix(B[0], E[0], v) + b.nx * k, mix(B[1], E[1], v), mix(B[2], E[2], v) + b.nz * k]; }; if (t <= 1) return st(t * (1 - f)); const x = max(E[0] - h.nx * r, 0), z = E[2] - h.nz * r; return bez(st(1 - f), E, [x, roofY(x, z), z], t - 1); };
  const postN = (a, t) => { const o = F.at(a); return nrm(post, a, t <= 1 ? min(max(t, .002), .998) : min(max(t, 1.002), 1.998), [o.nx, .5, o.nz]); };
  const sideUV = p => uvOf(map.side(p[2], p[1])), swatch = () => PAINT, plain = () => P0;
  /** a strip of the glasshouse between two angles, rows with a skin each: paint, sheet, black or glass */
  const strip = (as, ts, skin) => { const c = near ? as : [as[0], as[as.length - 1]]; for (let j = 0; j + 1 < ts.length; j++) { let k = skin[j], q = g, uv = plain, col = BLACK; if (k === 'glass') { if (near) q = gl; else col = GLASSY; } else if (k === 'paint') { uv = swatch; col = WHITE; } else if (k === 'sheet') { uv = sideUV; col = WHITE; } else if (k === 'chrome') { uv = () => METAL; col = CHROME; } const t = k === 'glass' && near ? [ts[j], (ts[j] + ts[j + 1]) / 2, ts[j + 1]] : [ts[j], ts[j + 1]]; q.patch(c.length, t.length, (i, m) => { const p = post(c[i], t[m]); return [p, postN(c[i], t[m]), uv(p), col]; }); } };
  const T = near ? [0, .07, .88, .925, 1, 1.5, 2] : [0, .07, .9, 2], face = (a, b, c) => near ? [a, b, a, c, c, c] : [a, b, c], xs = .89, aS = F.byX(xs, true), aP = F.byZ(zDash), Z = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => F.byZ(mix(a, b, i / n)));
  strip([0, .25, .5, .72, xs].map(x => F.byX(x, true)), T.map((t, i) => i === 1 ? .04 : i === 2 ? .95 : i === 3 && near ? .97 : t), face('black', 'glass', 'paint'));
  strip([aS, (aS + aP) / 2, aP], near ? [0, 1, 1.5, 2] : [0, 2], ['paint', 'paint', 'paint']);
  const body2 = s.panes.length === 1 ? 'sheet' : 'paint';
  s.panes.forEach(([a, b], i) => { strip(Z(a, b, 3), T, face(s.chrome && near ? 'chrome' : 'black', 'glass', body2)); const nx = s.panes[i + 1]; if (nx) strip(Z(b, nx[0], 1), near ? [0, .925, 1, 1.5, 2] : [0, .9, 2], near ? ['black', body2, body2, body2] : ['black', body2]); });
  const aE = F.byZ(s.panes[s.panes.length - 1][1]), aB = F.byX(s.rearX || .82, false);
  strip([0, .25, .5, .75, 1].map(k => mix(aE, aB, k)), near ? [0, .5, 1, 1.5, 2] : [0, 2], Array(5).fill(body2));
  if (s.rearX) strip([1, .75, .5, .25, 0].map(k => F.byX(k * s.rearX, false)), T.map((t, i) => i === 1 ? .06 : i === 2 ? .9 : i === 3 && near ? .93 : t), face('black', 'glass', 'paint')); else strip([1, .5, 0].map(k => F.byX(k * .82, false)), near ? [0, .5, 1, 1.5, 2] : [0, 2], Array(5).fill('paint'));
  { const as = near ? [0, .12, .25, .37, .47, .55, .7, .85, 1].map(k => k * PI) : [0, .3, .6, 1].map(k => k * PI), k = near ? 4 : 1; for (const c of [.35, .7, 1, .1]) if (near) as.push(H.byZ(mix(s.zm, s.rf, c)), H.byZ(mix(s.zm, s.rb, c))); as.sort((a, b) => a - b); g.patch(as.length, k + 1, (i, j) => { const q = post(as[i], 2), x = q[0] * (1 - j / k), z = q[2], e = .01; return [[x, roofY(x, z), z], [-(roofY(x + e, z) - roofY(x - e, z)) / 2 / e, 1, -(roof(z + e) - roof(z - e)) / 2 / e], PAINT, WHITE]; }); }
  // wheels
  const xW = min(body(O.byZ(ax), s.r + R)[0], body(O.byZ(-ax), s.r + R)[0]) - .018;
  for (const zc of [ax, -ax]) { g.axle = [xW - .1, s.r, zc]; wheel(g, xW, zc, s, near); g.axle = [0, 0, 0];
    if (near) { const M = 14, pt = (i, x) => { const t = i / M * PI; return [x, s.r + sin(t) * (R + (x ? 0 : 0)), zc + cos(t) * R]; }, edge = i => { const p = pt(i, 0); return body(O.byZ(p[2]), p[1])[0]; };
      g.patch(M + 1, 3, (i, j) => { const p = pt(i, 0); p[0] = j === 0 ? edge(i) : j === 1 ? edge(i) - .05 : .5; return [p, [.15, -sin(i / M * PI), -cos(i / M * PI)], P0, WELL]; }); g.patch(M + 1, 2, (i, j) => { const p = pt(i, .5); if (j) p[1] = s.r - .1; return [p, [1, 0, 0], P0, WELL]; }); } }
  g.box(0, s.sill + .03, 0, 1.3, .05, s.nose - s.tail - 1.2, WELL);
  // number plates
  const plate = (y, a, u0) => { const z0 = body(a, y - .055), z1 = body(a, y + .055), d = a ? -.012 : .012, n = [0, z0[2] > z1[2] === !a ? .12 : -.12, a ? -1 : 1]; if (near) g.box(0, y, max(abs(z0[2]), abs(z1[2])) * sign(z0[2]) + d / 2, .54, .125, .02, BLACK); g.patch(2, 2, (i, j) => { const x = (i - .5) * .52, m = max(abs(z0[2]), abs(z1[2])) * sign(z0[2]); return [[x, y + (j - .5) * .111, m + d * 1.6], n, [u0 + (a ? 1 - i : i) * .999, 1 - j], WHITE]; }, true); };
  plate(s.taxi ? .4 : s.sill + .235, 0, 2); plate(s.plate ?? belt(s.tail) - .21, PI, 4);
  // spoiler
  if (s.spoiler) { const y = roof(s.rb) - .012, w = s.rw * 1.62; g.box(0, y - .012, s.rb - s.spoiler * .35, w, .035, s.spoiler + .06, WHITE, { uv: PAINT, tx: .94, lean: .015 }); if (near) g.box(0, y - .02, s.rb - s.spoiler * .85 - .02, .3, .014, .02, lin(0x5a0808, .3)); }
  if (s.taxi) { const y = roof(s.rf - .1), k = [(TW - 164) / TW, (FY + 8) / TH, 140 / TW, 46 / TH]; g.box(0, y + .05, s.rf - .14, .46, .13, .1, BLACK, { tx: .92 }); for (const d of [1, -1]) g.patch(2, 2, (i, j) => [[(i - .5) * .42, y + .05 + (j - .5) * .105, s.rf - .14 + d * .053], [0, 0, d], [k[0] + (d > 0 ? i : 1 - i) * k[2], k[1] + (1 - j) * k[3]], WHITE], true); }
  // door mirrors
  { const z = zDash + .07, y = belt(z) + .075, x = s.w + .075; g.ball(x, y, z, .115, .072, .075, WHITE, { nu: near ? 12 : 4, nv: near ? 6 : 2, e: .6, uv: PAINT, cut: -.55 }); if (near) { g.patch(2, 2, (i, j) => [[x + (i - .5) * .19, y + (j - .5) * .115, z - .043], [0, 0, -1], [-1.97, 0], lin(0x9aa4ad, .06)]); g.box(x - .1, y - .05, z, .14, .05, .05, DARK, { both: true }); } }
  if (near) {
    // handles, wipers, aerial, roof rails
    s.doors.slice(0, s.panes.length === 1 ? 2 : 3).forEach((z, i, l) => { if (i === 0) return; const zz = z + .13, y = belt(zz) - .1, p = body(O.byZ(zz), y); g.box(p[0] + .014, y, zz, .022, .028, .19, WHITE, { uv: PAINT, both: true, tz: .9 }); });
    for (const [x0, x1] of [[-.62, -.02], [.02, .56]]) g.patch(2, 2, (i, j) => { const x = i ? x1 : x0, a = F.byX(min(abs(x) / s.gw, 1), true), t = .035 + (i ? .075 : .02) + j * .028, p = post(a, t), n = postN(a, t); const l = .016 / hypot(...n); return [[sign(x) * p[0] + sign(x) * n[0] * l, p[1] + n[1] * l, p[2] + n[2] * l], [0, .8, .6], P0, DARK]; }, true);
    g.box(0, roof(s.rb + .25) + .03, s.rb + .25, .035, .07, .16, BLACK, { tx: .3, tz: .35, lean: -.05 });
    if (s.bars) for (const zz of [0]) g.patch(9, 4, (i, j) => { const z = mix(s.rf - .28, s.rb + .16, i / 8), h = .026 * (i === 0 || i === 8 ? .1 : 1), o = [[-.014, 0], [-.012, h], [.012, h], [.016, 0]][j], x = H.X(z) - .045; return [[x + o[0], roofY(x, z) + o[1] + (j % 3 ? .008 : 0), z], [o[0], .01, 0], [-1.8, 0], s.clad ? DARK : ALLOY]; });
    if (s.taxi) { const zl = O.at(O.byX(.6 / s.w, true)).z - .05; g.ball(.6, .765, zl - .03, .118, .118, .1, CHROME, { nu: 14, nv: 8, uv: METAL }); g.ball(.6, .765, zl + .005, .096, .096, .085, lin(0xb9c2c9, .05), { nu: 14, nv: 8, uv: [-1.35, 0] }); }
    // seats, dash and wheel, seen darkly through the glass
    const y0 = belt(0) - .5, tall = (roof(0) - 1.46) * .8, zS = s.panes[0][1] + .12;
    for (const x of [.36, -.36]) { g.box(x, y0 + .34, zS, .46, .66, .15, CLOTH, { tx: .82, tz: .7, lean: -.16 }); g.box(x, y0 + .76 + tall * .4, zS - .2, .25, .17, .09, CLOTH, { tx: .85, lean: -.02 }); }
    if (s.panes.length > 1) { const zB = s.panes[1][1] + (s.taxi ? -.25 : .02); g.box(0, y0 + .36, zB, 1.24, .6, .16, CLOTH, { tx: .92, tz: .7, lean: -.16 }); for (const x of [.36, -.36]) g.box(x, y0 + .72, zB - .18, .24, .13, .08, CLOTH, { tx: .85 }); } else g.box(0, y0 + .56, zS - .34, 1.36, 1.1, .03, DARK);
    g.patch(13, 5, (i, j) => { const a = i / 12 * 2 * PI, b = j / 4 * 2 * PI, r = .18 + .016 * cos(b), y = sin(a) * r, d = .016 * sin(b); return [[-.36 + cos(a) * r, belt(.4) - .01 + y * .88 + d * .45, zDash - .22 + y * .42 - d], [cos(a) * cos(b), sin(a) * cos(b), -sin(b)], P0, DARK]; }, true);
  }
  return { body: g.build(), glass: gl.p.length ? gl.build() : null, tris: (g.i.length + gl.i.length) / 3 };
}

/** One wheel on each side, outer face at x. */
function wheel(g, xo, zc, s, near) {
  const r = s.r, rr = r * .73, n = near ? 24 : 8, at = (x, q, a) => [xo + x, r + sin(a) * q, zc + cos(a) * q];
  const lathe = (pf, c, uv, m = n) => g.patch(m + 1, pf.length, (i, j) => { const a = i / m * 2 * PI, [x, q] = pf[j], p = pf[max(j - 1, 0)], k = pf[min(j + 1, pf.length - 1)], dx = k[0] - p[0], dq = k[1] - p[1]; let nx = dq, nq = -dx; if (nx * .3 + nq * (j < pf.length / 2 ? 1 : .2) < 0) { nx = -nx; nq = -nq; } return [at(x, q, a), [nx, sin(a) * nq, cos(a) * nq], uv, c]; });
  if (!near) { g.patch(n + 1, 3, (i, j) => { const a = i / n * 2 * PI; return [at([-.19, -.004, -.012][j], [r, r, rr][j], a), [j ? 1 : .1, j ? 0 : sin(a), j ? 0 : cos(a)], P0, RUBBER]; }); g.patch(n + 1, 2, (i, j) => { const a = i / n * 2 * PI; return [at(-.013, j ? 0 : rr, a), [1, 0, 0], [-1.6, 0], lin(j ? 0x8d9093 : 0x505356, .4)]; }); return; }
  g.patch(n + 1, 7, (i, j) => { const a = i / n * 2 * PI, [x, q, nx, nq] = [[-.205, r - .03, -.4, 1], [-.185, r, 0, 1], [-.022, r, .2, 1], [-.006, r - .018, .8, .6], [0, r - .045, 1, .1], [-.006, rr + .012, 1, -.1], [-.012, rr, .8, -.6]][j]; return [at(x, q, a), [nx, sin(a) * nq, cos(a) * nq], P0, RUBBER]; });
  const steel = s.spoke === 9, col = s.spoke === 8 ? lin(0x8b8e91, .4) : ALLOY, M = [-1.85, 0], dk = lin(0x17181a, .5);
  g.patch(n + 1, 4, (i, j) => { const a = i / n * 2 * PI, [x, q, nx, nq] = [[-.012, rr, 1, -.3], [-.014, rr - .014, 1, -.5], [-.05, rr - .022, .3, -1], [-.15, rr - .026, 0, -1]][j]; return [at(x, q, a), [nx, sin(a) * nq, cos(a) * nq], M, j < 2 ? col : dk]; });
  g.patch(13, 2, (i, j) => { const a = i / 12 * 2 * PI; return [at(-.15, j ? 0 : rr, a), [1, 0, 0], P0, WELL]; }); g.patch(17, 2, (i, j) => { const a = i / 16 * 2 * PI; return [at(-.1, j ? .05 : r * .47, a), [1, 0, 0], M, lin(0x6d6a66, .35)]; });
  const twin = s.spoke === 5, k = s.spoke, sp = (a0, w0, w1, a1) => g.patch(2, 4, (i, j) => { const q = i ? rr - .012 : .035, w = (i ? w1 : w0) * [-1, -.8, .8, 1][j], a = i ? a1 : a0, x = (i ? -.016 : -.03) - (j % 3 ? 0 : .028), c = cos(a), d = sin(a); return [[xo + x, r + d * q + c * w, zc + c * q - d * w], j % 3 ? [1, 0, 0] : [.25, c * sign(w), -d * sign(w)], M, col]; });
  for (let i = 0; i < k; i++) { const a = i / k * 2 * PI + .3; if (twin) { sp(a, .018, .017, a - .17); sp(a, .018, .017, a + .17); } else sp(a, .024, steel ? .034 : .03, a); }
  g.patch(11, 3, (i, j) => { const a = i / 10 * 2 * PI; return [at([-.034, -.02, -.018][j], [.052, .042, 0][j], a), [1, sin(a) * [1, .4, 0][j], cos(a) * [1, .4, 0][j]], M, j === 2 ? dk : col]; });
}

/** Draws doors, lamps and grilles. Returns [colour, what it is made of: paint, roughness, metal; blue above .8 = it glows]. */
function sheet(s) {
  const A = new OffscreenCanvas(TW, TH), B = new OffscreenCanvas(TW / 2, TH / 2), a = A.getContext('2d'), b = B.getContext('2d'), m = sheetMap(s), belt = curve(s.belt), R = s.r + .042, ax = s.wb / 2, F = outline(s.zm, s.cowl, s.back, s.gw, s.gF, s.gR), O = outline(0, s.nose, s.tail, s.w, s.nF, s.nR); b.scale(.5, .5);
  // the sheet lies over the paint like a transfer: clear where the paint shows. An ink is [colour, -, roughness, metal]
  const both = f => { f(a, 0); f(b, 1); }, ink = (c, k) => k ? `rgb(0,${c[2] * 255 | 0},${c[3] * 255 | 0})` : c[0], path = (c, V, p) => { c.beginPath(); p.forEach(([x, y], i) => c[i ? 'lineTo' : 'moveTo'](...V(x, y))); };
  const fill = (V, p, i, round = 0) => both((c, k) => { c.fillStyle = c.strokeStyle = ink(i, k); c.lineJoin = 'round'; path(c, V, p); c.closePath(); c.fill(); if (round) { c.lineWidth = round * (V === m.side || V === m.top ? m.ps : PF); c.stroke(); } });
  const line = (V, p, w, i) => both((c, k) => { c.strokeStyle = ink(i, k); c.lineWidth = w * (V === m.side || V === m.top ? m.ps : PF); c.lineCap = c.lineJoin = 'round'; path(c, V, p); c.stroke(); });
  const dot = (V, x, y, r, i) => both((c, k) => { c.fillStyle = ink(i, k); c.beginPath(); c.arc(...V(x, y), r * (V === m.side ? m.ps : PF), 0, 7); c.fill(); }), arc = (cz, r, t0, t1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(t0, t1, i / n); return [cz + cos(t) * r, s.r + sin(t) * r]; });
  const GAP = ['#050505', 0, .95, 0], BLK = ['#17181a', 0, .72, 0], GLOSS = ['#08090a', 0, .18, 0], CHR = ['#d5d8da', 0, .14, .5], RED = ['#7d0408', 0, .1, 1], LENS = ['#2a2e33', 0, .06, .1], LED = ['#f4f8ff', 0, .1, 0], AMB = ['#b8560c', 0, .15, 0], g = .006;
  b.fillStyle = 'rgb(0,102,0)'; b.fillRect(0, 0, TW, TH);
  const S = m.side, N = m.nose, K = m.back, T = m.top, [d0, d1, d2] = s.doors, yb = s.sill, one = s.panes.length === 1;
  // road dirt, low down
  { const v = S(0, yb + .3)[1], w = S(0, yb)[1], gr = a.createLinearGradient(0, v, 0, w); gr.addColorStop(0, 'rgba(96,86,74,0)'); gr.addColorStop(1, 'rgba(96,86,74,.3)'); a.fillStyle = gr; a.fillRect(0, v, TW, w - v + 30); const f0 = N(0, yb + .28)[1], f1 = N(0, yb)[1], g2 = a.createLinearGradient(0, f0, 0, f1); g2.addColorStop(0, 'rgba(96,86,74,0)'); g2.addColorStop(1, 'rgba(96,86,74,.3)'); a.fillStyle = g2; a.fillRect(0, f0, 830, f1 - f0 + 10); }
  // side: sills, cladding, doors
  const hem = yb + (s.clad === 1 ? .15 : .055); fill(S, [[ax, yb - .05], [ax, hem], [-ax, hem], [-ax, yb - .05]], BLK); if (s.clad) { for (const c of [ax, -ax]) line(S, arc(c, R + (s.clad === 1 ? .02 : .005), -.35, PI + .35), s.clad === 1 ? .1 : .05, BLK); fill(S, [[s.nose, yb - .05], [s.nose, yb + .2], [ax + R, yb + .16], [ax + R, yb - .05]], BLK); fill(S, [[s.tail, yb - .05], [s.tail, yb + .2], [-ax - R, yb + .16], [-ax - R, yb - .05]], BLK); if (s.clad < 1) line(S, [[ax - R - .05, yb + .33], [-ax + R + .05, yb + .33]], .07, BLK); }
  const lo = hem + .01, y1 = z => belt(z) + .01; line(S, [[d0 - .02, y1(d0)], [d0 + .015, mix(lo, belt(d0), .55)], [d0 - .01, lo + .09], [d0 - .05, lo], [d1 + .02, lo], [d1, lo + .05], [d1, y1(d1)]], g, GAP);
  if (!one) line(S, [[d1, lo], [-ax + R + .1, lo], [-ax + R + .05, lo + .04], ...arc(-ax, R + .05, .28, 1.1, 8), [d2 + .02, belt(d2) - .16], [d2, y1(d2)]], g, GAP);
  else { line(S, [[d1 - .03, 1.72], [d1 - .03, lo], [d2, lo], [d2, 1.72], [d1 - .03, 1.72]], g, GAP); line(S, [[d2, belt(0) - .06], [s.tail + .2, belt(0) - .06]], .022, GAP); line(S, [[d1 - .09, belt(0) + .1], [d2 + .06, belt(0) + .1], [d2 + .06, 1.62], [d1 - .09, 1.62], [d1 - .09, belt(0) + .1]], .008, ['rgba(0,0,0,.3)', 1, .4, 0]); }
  for (const z of one ? [d1] : [d1, d2]) fill(S, [[z + .05, belt(z) - .085], [z + .21, belt(z) - .085], [z + .21, belt(z) - .125], [z + .05, belt(z) - .125]], ['rgba(0,0,0,.62)', 1, .5, 0], .02);
  if (!one) line(S, [[-ax - .1, belt(-ax) - .09], [-ax - .26, belt(-ax) - .09], [-ax - .26, belt(-ax) - .25], [-ax - .1, belt(-ax) - .25], [-ax - .1, belt(-ax) - .09]], .005, GAP);
  // lower lips run round the corners, then the bumper joints
  if (!s.clad) { fill(S, [[s.nose, yb - .1], [s.nose, yb + .045], [ax + R, yb + .05], [ax + R, yb - .1]], BLK); fill(S, [[s.tail, yb - .1], [s.tail, yb + .1], [-ax - R, yb + .08], [-ax - R, yb - .1]], BLK); }
   const yN = belt(s.nose), lampY = yN - .1, tb = belt(s.tail), rl = s.lamp === 3 ? 0 : 1; line(S, [[ax + R - .02, yb + .33], [s.nose - .4, lampY - .09], [s.nose, lampY - .1]], g, GAP); line(S, [[-ax - R + .02, yb + .33], [s.tail + .22, yb + .44], [s.tail, yb + .44]], g, GAP);
  // nose
  fill(N, [[0, yb - .1], [s.w, yb - .1], [s.w, yb + .05], [.6, yb + .045], [0, yb + .03]], BLK);
  const slats = (V, x, y0, y2, n, i) => { for (let k = 1; k < n; k++) line(V, [[0, mix(y0, y2, k / n)], [x, mix(y0, y2, k / n)]], .007, i); };
  if (s.lamp === 3) { fill(N, [[0, yN - .33], [.25, yN - .33], [.27, yN - .02], [0, yN - .02]], CHR, .03); fill(N, [[0, yN - .32], [.235, yN - .32], [.25, yN - .035], [0, yN - .035]], GAP); for (let k = 0; k < 9; k++) line(N, [[k * .029, yN - .31], [k * .029, yN - .05]], .008, CHR); fill(N, [[.36, yb + .06], [.36, yb + .13], [.74, yb + .13], [.74, yb + .06]], GAP, .03); fill(N, [[0, yb + .16], [s.w, yb + .16], [s.w, yb + .27], [0, yb + .27]], ['#1d1e20', 0, .5, 0]); dot(N, .79, yN - .1, .04, AMB); line(N, [[0, yN - .36], [s.w, yN - .34]], g, GAP); }
  else {
    const gx = [.46, .3, .5][s.lamp], gy = [.085, .05, .13][s.lamp]; fill(N, [[0, yN - .03 - gy], [gx - .03, yN - .03 - gy], [gx, yN - .035], [0, yN - .035]], GLOSS, .02); slats(N, gx, yN - .03 - gy, yN - .035, s.lamp === 2 ? 5 : 3, ['#33363a', 0, .4, .2]); line(N, [[0, yN - .03 - gy], [gx - .03, yN - .03 - gy], [gx + .01, yN - .035]], .01, s.lamp === 1 ? BLK : CHR); dot(N, 0, yN - .03 - gy / 2, .034, CHR);
    const lx = gx + .03, lh = [.13, .17, .11][s.lamp], ly = yN - .015;  const xs = .84 * s.w, zc = O.at(O.byX(.84, true)).z, y1s = belt(zc) - .05, y0s = ly - lh * .66; fill(N, [[lx, ly - lh * .72], [lx + .04, ly - lh], [xs, y0s], [s.w, y0s], [s.w, y1s], [xs, y1s], [lx + .1, ly]], LENS, .012); fill(S, [[s.nose, y0s], [s.nose, y1s], [zc, y1s], [zc - .2, belt(zc - .2) - .045], [zc - .12, y0s + .045], [zc, y0s]], LENS, .012); fill(N, [[lx + .06, ly - lh * .72], [lx + .1, ly - lh * .9], [xs, y0s + .012], [s.w, y0s + .012], [s.w, y1s - .025], [xs, y1s - .025], [lx + .16, ly - lh * .2]], ['#59616a', 0, .08, .3], .006); fill(S, [[s.nose, y0s + .012], [s.nose, y1s - .025], [zc, y1s - .025], [zc - .12, belt(zc - .12) - .07], [zc - .08, y0s + .045], [zc, y0s + .012]], ['#59616a', 0, .08, .3]);
    for (const [k, r] of [[.16, .042], [.34, .036]]) { dot(N, mix(lx, s.w, k + .1), ly - lh * .5, r, ['#8d959c', 0, .1, .45]); dot(N, mix(lx, s.w, k + .1), ly - lh * .5, r * .6, ['#e8edf0', 0, .05, .3]); }
    line(N, [[lx + .015, ly - lh * .74], [lx + .045, ly - lh * .97], [xs, y0s], [s.w, y0s]], .013, LED); line(S, [[s.nose, y0s], [zc, y0s], [zc - .05, y0s + .012]], .013, LED); line(S, [[zc - .1, y0s + .055], [zc - .15, belt(zc - .15) - .065]], .014, AMB);
    fill(N, [[0, yb + .055], [.5, yb + .055], [.56, yb + .16], [.48, yb + .2], [0, yb + .2]], GAP, .02); slats(N, .5, yb + .055, yb + .2, 5, ['#2a2c2f', 0, .5, 0]); fill(N, [[.62, yb + .08], [.75, yb + .1], [.77, yb + .22], [.64, yb + .19]], GAP, .02); dot(N, .69, yb + .15, .03, ['#9aa1a6', 0, .1, .4]); line(N, [[0, yN - .012], [gx + .05, yN - .012]], g, GAP);
  }
  // tail
  const bx = s.w * .74, bl = yb + .39; fill(K, [[0, yb - .1], [s.w, yb - .1], [s.w, yb + .1], [.58, yb + .13], [0, yb + .13]], BLK); for (const x of [.58]) fill(K, [[x, yb + .2], [x + .16, yb + .21], [x + .16, yb + .235], [x, yb + .225]], RED, .006);
  line(K, [[0, bl], [bx - .03, bl], [bx, bl + .05], [bx, tb + .1]], g, GAP); line(K, [[bx, bl + .04], [s.w, bl + .05]], g, GAP); if (one || s.taxi) line(K, [[0, bl], [0, tb + .1]], .012, GAP);
  fill(K, [[0, tb - .29], [.3, tb - .29], [.33, tb - .13], [0, tb - .13]], ['rgba(0,0,0,.4)', 1, .5, 0], .02); line(K, [[0, tb - .125], [.31, tb - .125]], .02, s.lamp === 1 ? BLK : CHR); dot(K, 0, tb - .06, .032, CHR);
  { const h = one ? .42 : s.lamp === 3 ? .2 : s.lamp === 1 ? .24 : .17, x0 = one ? .8 : s.lamp === 3 ? .7 : s.w * .57, y0 = tb - .03 - h, zc = O.at(O.byX(.86, false)).z, len = one || s.lamp === 3 ? .04 : .2; fill(K, [[x0 + .05, y0], [s.w, y0 + .01], [s.w, tb - .02], [x0, tb - .035]], RED, .012); fill(S, [[s.tail, y0 + .01], [zc + len * .6, y0 + .05], [zc + len, tb - .035], [s.tail, tb - .02]], RED, .012); const yy = y0 + h * .34; fill(K, [[x0 + .07, yy - h * .1], [s.w, yy - h * .08], [s.w, yy + h * .08], [x0 + .06, yy + h * .06]], ['#d9dcde', 0, .12, .1]); fill(K, [[x0 + .12, yy + h * .14], [s.w, yy + h * .16], [s.w, yy + h * .3], [x0 + .1, yy + h * .26]], AMB); line(K, [[bx, y0 - .02], [bx, tb]], g, GAP); }
  // top: bonnet joint, scuttle and dashboard
  { const e = []; for (let z = s.nose - .3; z > s.cowl - .32; z -= .08) e.push([O.X(z) - .075, z]); line(T, [[.0, s.nose - .035], [.3, s.nose - .045], [e[0][0] * .8, s.nose - .13], ...e], g, GAP); const c = []; for (let x = 0; x <= 1.0001; x += .1) { const q = F.at(F.byX(min(x, 1), true)); c.push([q.x, q.z + .075 - x * .05]); } fill(T, [...c, [s.gw + .008, s.back + .1], [0, s.back - .005]], BLK); }
  // swatches: plain paint, TAXI sign
  both((c, k) => { c.fillStyle = k ? 'rgb(0,60,255)' : '#ff9a1f'; c.fillRect(TW - 170, FY, 150, 60); if (!k) { c.fillStyle = '#120a02'; c.font = '700 44px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TAXI', TW - 94, FY + 32, 130); } });
  const tex = (c, col) => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; if (col) { t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; } return t; }; return [tex(A, true), tex(B, false)];
}

/** 64 made-up numbers. Q is never used second in real ones, so none of them can belong to anybody. */
function plates() {
  const c = new OffscreenCanvas(1024, 1024), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#0b0b0c'; g.font = '700 52px "Arial Narrow", Arial, sans-serif'; let k = 11; const R = n => (k = k * 48271 % 2147483647) % n, L = 'ABCDEFGHJKLMNPRSTUVWXYZ', Y = ['19', '20', '21', '22', '23', '24', '25', '68', '69', '70', '71', '72', '73', '74', '18', '67'];
  for (let i = 0; i < 64; i++) { const x = (i % 4) * 256, y = (i >> 2) * 64; g.fillText('BQ' + Y[R(16)] + '  ' + L[R(23)] + L[R(23)] + L[R(23)], x + 134, y + 35, 218); g.fillStyle = '#1d3f8f'; g.fillRect(x + 3, y + 4, 17, 56); g.fillStyle = '#0b0b0c'; }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** The sky map knows no houses. In a street, everything reflected from low down is dark wall, so darken reflections near the horizon. Use on glossy things, before cityLight. */
export function streetShine(mat, low = .3) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (s, r) => { before?.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace('void main() {', `vec3 street(vec3 n, vec3 v, vec3 c) { vec3 d = (vec4(reflect(-v, n), 0.) * viewMatrix).xyz; float a = atan(d.z, d.x), e = d.y - .13 - .07 * sin(a * 5.) - .05 * sin(a * 11. + 1.); float k = smoothstep(-.05, .16, e); return mix(c * ${low.toFixed(2)} * mix(vec3(1.), vec3(1.05, .95, .86), step(0., d.y)), c, k); }\nvoid main() {`)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      radiance = street(geometryNormal, geometryViewDir, radiance);
      #ifdef USE_CLEARCOAT
        clearcoatRadiance = street(geometryClearcoatNormal, geometryViewDir, clearcoatRadiance);
      #endif`); };
  mat.customProgramCacheKey = () => (key ? key() : '') + 'shine' + low; return mat;
}
/** Dark see-through glass that keeps its full reflection: colour is added, alpha only darkens what is behind. */
export function glassMaterial(opacity = .5, W, tint = 0x05080a) {
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: .04, metalness: 0, transparent: true, opacity, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, envMapIntensity: 1.25 });
  m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', '#ifdef USE_FOG\n float fogFactor = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth); gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * gl_FragColor.a, fogFactor);\n#endif'); };
  m.customProgramCacheKey = () => 'glass'; streetShine(m, .35); return W ? cityLight(m, W) : m;
}

function paintMaterial(W, sheets, numbers) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: .42, metalness: 0, clearcoat: 1, clearcoatRoughness: .035, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tS: { value: sheets[0] }, tM: { value: sheets[1] }, tN: { value: numbers } });
    s.vertexShader = `attribute vec2 aS; attribute vec4 aC; attribute vec3 aW; attribute vec4 iA, iB; varying vec2 vS; varying vec4 vC; varying vec4 vI; varying float vBrake;
      mat3 roll() { if (aW.y < .01) return mat3(1.); float a = iB.x, b = aW.z > 0. ? iB.y : 0., c = cos(a), d = sin(a), e = cos(b), f = sin(b); return mat3(e, 0., -f, 0., 1., 0., f, 0., e) * mat3(1., 0., 0., 0., c, d, 0., -d, c); }\n` + s.vertexShader
      .replace('#include <beginnormal_vertex>', 'mat3 rollM = roll(); vec3 objectNormal = rollM * normal;')
      .replace('#include <begin_vertex>', 'vec3 axle = vec3(sign(position.x) * aW.x, aW.yz); vec3 transformed = aW.y < .01 ? position : axle + rollM * (position - axle); vS = aS; vC = aC; vI = iA; vBrake = iB.z;');
    s.fragmentShader = `varying vec2 vS; varying vec4 vC; varying vec4 vI; varying float vBrake; uniform sampler2D tS, tM, tN; float gP, gR, gM; vec3 gE;\n` + s.fragmentShader
      .replace('#include <map_fragment>', `gE = vec3(0.); gP = 0.; gM = 0.;
        if (vS.x < -.5) { diffuseColor.rgb = vC.rgb; gR = vC.a; gM = clamp(-1. - vS.x, 0., 1.); }
        else if (vS.x > 1.5) { bool y = vS.x > 3.5; vec2 k = vec2(vS.x - (y ? 4. : 2.), vS.y); float id = floor(vI.w + .5); vec3 t = texture2D(tN, (vec2(mod(id, 4.), floor(id / 4.)) + k) / vec2(4., 16.)).rgb; diffuseColor.rgb = t * (y ? vec3(.86, .62, .03) : vec3(.82, .83, .82)); gR = .35; }
        else { vec4 t = texture2D(tS, vS), k = texture2D(tM, vS); gP = 1. - t.a; gR = k.g; gM = k.b < .7 ? k.b * 2. * t.a : 0.; float gl = smoothstep(.85, 1., k.b) * smoothstep(.8, 1., t.a); diffuseColor.rgb = t.rgb + vI.rgb * gP; bool red = t.g < .1 && t.r > .1; gE = red ? vec3(1., .004, .003) * gl * (.02 + vBrake * .8) : t.rgb * gl * .7; }
        if (!gl_FrontFacing) { diffuseColor.rgb = vec3(.012); gP = 0.; gR = .9; gM = 0.; gE = vec3(0.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gE;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= gP;');
  };
  m.customProgramCacheKey = () => 'car'; streetShine(m, .28); return cityLight(m, W);
}

const pools = new WeakMap();
async function pool(ctx) {
  const { W } = ctx, group = new THREE.Group(), numbers = plates(), glass = glassMaterial(.52, W), types = [];
  for (const k of CAR_TYPES) { const s = SPEC[k], mat = paintMaterial(W, sheet(s), numbers), near = model(s, 0), far = model(s, 1), mk = (g, mt, sh) => { const m = new THREE.InstancedMesh(g, mt, 1); m.count = 0; m.frustumCulled = false; m.castShadow = sh; m.receiveShadow = true; group.add(m); return m; }; types.push({ near: mk(near.body, mat, true), glass: mk(near.glass, glass, false), far: mk(far.body, mat, true), tris: [near.tris, far.tris], n: 0, f: 0 }); types.at(-1).glass.renderOrder = 3; }
  // soft dark patch under each car: the sky does not reach there
  const bg = new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), bc = new OffscreenCanvas(64, 128), bx = bc.getContext('2d'), im = bx.createImageData(64, 128); for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const dx = max(abs((x + .5) / 64 - .5) * 2.3 - .25, 0), dz = max(abs((y + .5) / 128 - .5) * 4.8 - 1.5, 0); im.data[(y * 64 + x) * 4 + 3] = 215 * (1 - sm(.25, .9, hypot(dx, dz))); } bx.putImageData(im, 0, 0);
  const blob = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(bc), color: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), 1); blob.count = 0; blob.frustumCulled = false; blob.renderOrder = 1; group.add(blob);
  const P = { group, types, blob, fleets: [], cap: 0, nearest: ctx.phone ? 18 : 32,
    grow() { this.cap = this.fleets.reduce((s, f) => s + f.capacity, 0); const at = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; }; for (const t of types) { for (const m of [t.near, t.far]) { m.instanceMatrix = at(this.cap, 16); m.geometry.setAttribute('iA', at(this.cap, 4)); m.geometry.setAttribute('iB', at(this.cap, 4)); } t.glass.instanceMatrix = t.near.instanceMatrix; } blob.instanceMatrix = at(this.cap, 16); },
    pack() {
      const e = ctx.camera.position, near2 = this.nearest ** 2; let nb = 0; for (const t of types) t.n = t.f = 0;
      for (const f of this.fleets) for (let i = 0; i < f.capacity; i++) { const k = f.type[i]; if (k < 0) continue; const o = i * 16, M = f.M, d = (M[o + 12] - e.x) ** 2 + (M[o + 14] - e.z) ** 2 + (M[o + 13] - e.y) ** 2; if (d > 170000) continue; const t = types[k], nr = d < near2, m = nr ? t.near : t.far, j = nr ? t.n++ : t.f++, a = m.instanceMatrix.array, A = m.geometry.attributes.iA.array, B = m.geometry.attributes.iB.array; for (let q = 0; q < 16; q++) a[j * 16 + q] = M[o + q]; for (let q = 0; q < 4; q++) { A[j * 4 + q] = f.A[i * 4 + q]; B[j * 4 + q] = f.B[i * 4 + q]; }
        if (d < 14400) { const b = blob.instanceMatrix.array, s = CAR_SIZE[CAR_TYPES[k]], w = s.width + .5, l = s.length + .5, u = nb++ * 16, c = (s.front + s.rear) / 2; for (let q = 0; q < 3; q++) { b[u + q] = M[o + q] * w; b[u + 4 + q] = M[o + 4 + q]; b[u + 8 + q] = M[o + 8 + q] * l; b[u + 12 + q] = M[o + 12 + q] + M[o + 8 + q] * c + M[o + 4 + q] * .015; } b[u + 15] = 1; } }
      const send = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; };
      for (const t of types) for (const [m, n] of [[t.near, t.n], [t.far, t.f]]) { m.count = n; m.visible = n > 0; if (n) { send(m.instanceMatrix, n); send(m.geometry.attributes.iA, n); send(m.geometry.attributes.iB, n); } if (m === t.near) { t.glass.count = n; t.glass.visible = n > 0; } }
      blob.count = nb; blob.visible = nb > 0; if (nb) send(blob.instanceMatrix, nb);
    } };
  return P;
}
/** A set of cars of your own, drawn together with everybody else's. */
export async function makeCars(ctx, capacity) {
  if (!pools.has(ctx)) pools.set(ctx, pool(ctx)); const P = await pools.get(ctx), col = new THREE.Color();
  const f = { group: P.group, capacity, type: new Int8Array(capacity).fill(-1), M: new Float32Array(capacity * 16), A: new Float32Array(capacity * 4), B: new Float32Array(capacity * 4), tris: P.types.map(t => t.tris),
    set(i, type, x, y, z, h, pitch = 0, colour = 0xffffff, wheelTurn = 0, steer = 0, brake = 0) {
      const k = typeof type === 'string' ? CAR_TYPES.indexOf(type) : type, M = this.M, o = i * 16, s = sin(h), c = cos(h), sp = sin(pitch), cp = cos(pitch); this.type[i] = k;
      M[o] = c; M[o + 1] = 0; M[o + 2] = -s; M[o + 3] = 0; M[o + 4] = -s * sp; M[o + 5] = cp; M[o + 6] = -c * sp; M[o + 7] = 0; M[o + 8] = s * cp; M[o + 9] = sp; M[o + 10] = c * cp; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1;
      col.setHex(colour); this.A[i * 4] = col.r; this.A[i * 4 + 1] = col.g; this.A[i * 4 + 2] = col.b; this.A[i * 4 + 3] = (i * 29 + 7) % 64; this.B[i * 4] = wheelTurn; this.B[i * 4 + 1] = steer; this.B[i * 4 + 2] = brake; },
    hide(i) { this.type[i] = -1; }, commit() { P.pack(); } };
  P.fleets.push(f); P.grow(); return f;
}

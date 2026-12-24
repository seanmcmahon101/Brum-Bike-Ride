// Six everyday cars, a big panel van (doors shut or open) and a box lorry, modelled in code and drawn instanced. A library, not a part of the world: it has no create().
//
//   import { makeCars, CAR_TYPES, CAR_SIZE, CAR_COLOURS } from './cars.js';
//   const fleet = await makeCars(ctx, capacity);   scene part: fleet.group (all fleets share ONE group and one set of draw calls; add it to your own group)
//   fleet.set(i, type, x, y, z, heading, pitch, colourHex, wheelTurn, steer = 0, brake = 0, roll = 0, livery = 0);
//        type: name or index in CAR_TYPES. x, y, z: the ground under the middle of the wheelbase. heading: the nose points to (sin h, cos h).
//        pitch: radians, nose up is positive. wheelTurn: how far the wheels have rolled, radians (distance / CAR_SIZE[type].wheel). steer: front wheels, radians, left is positive. brake: 0-1.
//        roll: radians, left side up is positive (two wheels on the kerb). livery: 0 = none, else 1 + index in LIVERIES; only the big vans and the lorry show it.
//   fleet.hide(i);   fleet.commit();   // commit after a round of set() calls, and now and then when only the viewer has moved: it picks the level of detail
// Model space: +z forward, y up, driver on the right (-x). Lower body, glasshouse, bonnet and roof are smooth functions sampled into patches; shut lines, lamps and grilles are drawn on a sheet.
import * as THREE from 'three';
import { thin } from './slim.js';
import { cityLight } from './world.js';

export const CAR_TYPES = ['hatch', 'city', 'estate', 'suv', 'van', 'cab', 'lwb', 'drop', 'luton'];
/** Firms that do not exist, and the colour of their vans. */
export const LIVERIES = [['Owd Faithful Parcels', 0xeceeed], ['Bostin Bread', 0xe9d9b4], ['Cut & Thrust Couriers', 0x17181b], ['Drip & Sons Plumbing', 0xeceeed], ['Brum Beer Co.', 0x16382c], ['Fresh Fittle Foods', 0xe6ece6], ['Sparks & Daughters', 0xa8231b], ['Mardy Mare Removals', 0xe8e4ee]];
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
// the big van: 5.4 m long, 2.5 m high. drop = the same with its back doors open, luton = the same with a box over it
SPEC.lwb = { wb: 3.3, nose: 2.6, tail: -2.72, w: .98, r: .345, sill: .3, nF: 3.8, nR: 16, cr: .2, belt: [[-2.9, 1.3], [.4, 1.3], [1.2, 1.27], [1.75, 1.2], [2.2, 1.08], [2.6, .96]], mid: [[.95, 1.28], [1.66, 1.38], [2.02, 1.31], [2.36, 1.16], [2.52, 1.06], [2.6, .96]],
  cowl: 1.66, back: -2.68, gw: .95, zm: -.3, gF: 3.8, gR: 16, roof: [[-2.8, 2.46], [-1.2, 2.52], [.2, 2.51], [.92, 2.38]], rf: .92, rb: -2.64, rw: .865, crown: .05, panes: [[1.16, .34]], rearX: 0, doors: [1.36, .28, -.92], lamp: 2, spoke: 9, clad: .5, top: 2.58, nt: 1.44, rr: .09, livery: [-2.55, .05, .92, 2.22] };
SPEC.drop = { ...SPEC.lwb, open: 1, plate: .5 }; SPEC.luton = { ...SPEC.lwb, luton: 1, rear: -3.35, livery: [-3.1, .3, 1.02, 2.72] }; for (const k of ['lwb', 'drop', 'luton']) SPEC[k].sheet = 'lwb';
export const CAR_SIZE = Object.fromEntries(CAR_TYPES.map(k => { const s = SPEC[k]; return [k, { length: s.nose - (s.rear ?? s.tail), width: s.luton ? 2.16 : s.w * 2, height: s.luton ? 3.2 : Math.max(...s.roof.map(p => p[1])), front: s.nose, rear: s.rear ?? s.tail, wheel: s.r, wheelbase: s.wb }]; }));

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
function sheetMap(s) { const ps = min(1000 / (s.nose - s.tail), 236); const vs = s.top ? 408 / s.top : ps * .98, top = s.top ?? 1.86, nt = s.nt ?? 1.16, pf = PF * 1.16 / nt, bt = s.top ?? 1.16, pb = PF * 1.16 / bt; return { ps, pf, pb, side: (z, y) => [12 + (z - s.tail) * ps, 6 + (top - y) * vs], nose: (x, y) => [2 + abs(x) * pf, FY + (nt - y) * pf], back: (x, y) => [412 + abs(x) * pb, FY + (bt - y) * pb], top: (x, z) => [12 + (z - s.tail) * ps, 930 + abs(x) * ps] }; }
const uvOf = ([x, y]) => [x / TW, y / TH];

const DARK = lin(0x111214, .55), BLACK = lin(0x0a0b0c, .3), RUBBER = lin(0x1b1b1c, .92), CLOTH = lin(0x34363a, .95), ALLOY = lin(0xb9bcc0, .32), CHROME = lin(0xdadcde, .12), GLASSY = lin(0x15191c, .05), WELL = lin(0x070707, 1), P0 = [-1, 0], METAL = [-1.9, 0], WHITE = [1, 1, 1, .4];

function model(s, lod) {
  const g = new Geo(), gl = new Geo(), near = lod === 0, R = s.r + .042, ax = s.wb / 2, map = sheetMap(s), belt = curve(s.belt), mid = curve(s.mid), roof = curve(s.roof), O = outline(0, s.nose, s.tail, s.w, s.nF, s.nR);
  const noseY = curve([[.16, -.12], [.24, -.055], [.36, -.006], [.46, 0], [.54, -.004], [.62, -.03], [.75, -.085], [.9, -.13]].map(([y, d]) => [y * (belt(s.nose) / .72), d])), tailY = curve([[.16, -.12], [.26, -.045], [.4, 0], [.5, 0], [.57, -.012], [.64, -.04], [.85, -.05], [1.15, -.09]].map(([y, d]) => [y + (s.sill - .2), d]));
  /** how far the side stands in from the widest line at height y: tucked sill, hollow door, a crease, then leaning in to the windows */
  const sideD = (y, z) => { const yc = belt(z) - s.cr, u = min(max((y - s.sill) / (yc - s.sill), 0), 1), t = max(y - yc, 0); let d = -.06 * (1 - u) ** 5 - .022 * sin(PI * pow(u, 1.25)) - (s.top ? .008 : .019) * min(max((.83 - u) / .13, 0), 1) * sm(0, .3, u) + (s.top ? 0 : .012) * sm(.34, .27, u) - .16 * t - .25 * t * t; for (const c of [ax, -ax]) { const q = (hypot(z - c, y - s.r) - R) / .06; d += .016 * Math.exp(-q * q); } return d; };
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
  const rows = near ? [0, .05, .14, .195, .245, .38, .505, .592, .606, .7, .74, .87, 1, 1.35, 1.7, 2] : [0, .72, 2];
  const wallPatch = (cols, uv, rows0 = rows) => g.patch(cols.length, rows0.length, (i, j) => { const rows = rows0; const { a, cl } = cols[i]; let p = wall(a, rows[j]); if (cl && p[1] < cl) p = body(a, cl); return [p, wallN(a, p[1] === cl ? .5 : rows[j], p), uvOf(uv(p)), WHITE]; });
  wallPatch(nC, p => map.nose(p[0], p[1])); wallPatch(sC, p => map.side(p[2], p[1])); wallPatch(tC, p => map.back(p[0], p[1]), s.open || s.luton ? near ? [0, .05, .14, .3] : [0, .3] : rows);
  // glasshouse outlines: foot (at the belt) and head (at the roof)
  const F = outline(s.zm, s.cowl, s.back, s.gw, s.gF, s.gR), H = outline(s.zm, s.rf, s.rb, s.rw, s.gF, s.gR), roofY = (x, z) => roof(z) - s.crown * pow(abs(x) / s.rw, 2.4), zDash = s.panes[0][0];
  // the deck: bonnet and dashboard to the middle, behind that a shelf in to the glass
  { const cols = [...nC, ...sC, ...tC].filter((c, i, l) => !i || abs(c.a - l[i - 1].a) > 1e-4), k = near ? 4 : 1, isDash = O.byZ(zDash);
    const put = (cs, m, inner) => g.patch(cs.length, m + 1, (i, j) => { const q = wall(cs[i].a, 2), x = mix(q[0], inner(q[2]), j / m), z = q[2], e = .01, n = [-(deck(x + e, z) - deck(x - e, z)) / 2 / e, 1, -(deck(x, z + e) - deck(x, z - e)) / 2 / e]; if (x < e) n[0] = 0; return [[x, j ? deck(x, z) : q[1], z], n, uvOf(map.top(x, z)), WHITE]; });
    put([...cols.filter(c => c.a < isDash), { a: isDash }], k, () => 0); put([{ a: isDash }, ...cols.filter(c => c.a > isDash)], 1, z => z < s.back + .02 ? 0 : F.X(z) - .03); }
  const post = (a, t) => { const b = F.at(a), h = H.at(a), B = [b.x, deck(b.x, b.z) - .012, b.z], E = [h.x, roofY(h.x, h.z), h.z], L = hypot(...sub(E, B)), r = s.rr ?? mix(.035, .06, abs(h.nx)), f = r / L; const st = v => { const k = .028 * 4 * v * (1 - v); return [mix(B[0], E[0], v) + b.nx * k, mix(B[1], E[1], v), mix(B[2], E[2], v) + b.nz * k]; }; if (t <= 1) return st(t * (1 - f)); const x = max(E[0] - h.nx * r, 0), z = E[2] - h.nz * r; return bez(st(1 - f), E, [x, roofY(x, z), z], t - 1); };
  const postN = (a, t) => { const o = F.at(a); return nrm(post, a, t <= 1 ? min(max(t, .002), .998) : min(max(t, 1.002), 1.998), [o.nx, .5, o.nz]); };
  const sideUV = p => uvOf(map.side(p[2], p[1])), swatch = () => PAINT, plain = () => P0;
  /** a strip of the glasshouse between two angles, rows with a skin each: paint, sheet, black or glass */
  const strip = (as, ts, skin) => { const c = near ? as : [as[0], as[as.length - 1]]; for (let j = 0; j + 1 < ts.length; j++) { let k = skin[j], q = g, uv = plain, col = BLACK; if (k === 'glass') { if (near) q = gl; else col = GLASSY; } else if (k === 'paint') { uv = swatch; col = WHITE; } else if (k === 'sheet') { uv = sideUV; col = WHITE; } else if (k === 'rear') { uv = p => uvOf(map.back(p[0], p[1])); col = WHITE; } else if (k === 'chrome') { uv = () => METAL; col = CHROME; } const t = k === 'glass' && near ? [ts[j], (ts[j] + ts[j + 1]) / 2, ts[j + 1]] : [ts[j], ts[j + 1]]; q.patch(c.length, t.length, (i, m) => { const p = post(c[i], t[m]); return [p, postN(c[i], t[m]), uv(p), col]; }); } };
  const T = near ? [0, .07, .88, .925, 1, 1.5, 2] : [0, .07, .9, 2], face = (a, b, c) => near ? [a, b, a, c, c, c] : [a, b, c], xs = .89, aS = F.byX(xs, true), aP = F.byZ(zDash), Z = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => F.byZ(mix(a, b, i / n)));
  strip([0, .25, .5, .72, xs].map(x => F.byX(x, true)), T.map((t, i) => i === 1 ? .04 : i === 2 ? .95 : i === 3 && near ? .97 : t), face('black', 'glass', 'paint'));
  strip([aS, (aS + aP) / 2, aP], near ? [0, 1, 1.5, 2] : [0, 2], ['paint', 'paint', 'paint']);
  const body2 = s.panes.length === 1 ? 'sheet' : 'paint';
  s.panes.forEach(([a, b], i) => { strip(Z(a, b, 3), T, face(s.chrome && near ? 'chrome' : 'black', 'glass', body2)); const nx = s.panes[i + 1]; if (nx) strip(Z(b, nx[0], 1), near ? [0, .925, 1, 1.5, 2] : [0, .9, 2], near ? ['black', body2, body2, body2] : ['black', body2]); });
  const aE = F.byZ(s.panes[s.panes.length - 1][1]), aB = F.byX(s.rearX || .82, false);
  strip([0, .25, .5, .75, 1].map(k => mix(aE, aB, k)), near ? [0, .5, 1, 1.5, 2] : [0, 2], Array(5).fill(body2));
  if (s.rearX) strip([1, .75, .5, .25, 0].map(k => F.byX(k * s.rearX, false)), T.map((t, i) => i === 1 ? .06 : i === 2 ? .9 : i === 3 && near ? .93 : t), face('black', 'glass', 'paint')); else if (!s.open && !s.luton) strip([1, .5, 0].map(k => F.byX(k * .82, false)), near ? [0, .5, 1, 1.5, 2] : [0, 2], Array(5).fill(s.top ? 'rear' : 'paint'));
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
  // spoiler: the roof carried on past the hatch, thinning to a lip, with the third brake light under it
  if (s.spoiler) { const w = s.rw * .93, L = s.spoiler * .9, pf = [[.1, .003, 0, 1, .05], [-1, -.004, 0, 1, -.05], [-1, -.004, 0, .2, -1], [-1, -.026, 0, .2, -1], [-1, -.026, 0, -1, -.2], [.02, -.085, 0, -1, -.4]], m = near ? 5 : 2; g.patch(m, 6, (i, j) => { const u = i / (m - 1), x = u * w, k = 1 - .3 * u ** 4, [dz, dy, , ny, nz] = pf[j]; return [[x, roofY(x, s.rb) + (j < 4 ? dy : dy * mix(1, .8, u)), s.rb + (dz < 0 ? dz * L * k : dz)], [0, ny, nz], PAINT, WHITE]; }); g.patch(2, 3, (i, j) => { const y = roofY(w, s.rb); return [[w, [y + .003, y - .026, y - .07][i ? j : 0], [s.rb + .1, s.rb - L * .7, s.rb][i ? j : 0]], [1, 0, 0], PAINT, WHITE]; }); if (near) g.box(0, roof(s.rb) - .015, s.rb - L - .002, .3, .012, .008, lin(0x7a0808, .2)); }
  if (s.taxi) { const y = roof(s.rf - .1), k = [(TW - 164) / TW, (FY + 8) / TH, 140 / TW, 46 / TH]; g.box(0, y + .05, s.rf - .14, .46, .13, .1, BLACK, { tx: .92 }); for (const d of [1, -1]) g.patch(2, 2, (i, j) => [[(i - .5) * .42, y + .05 + (j - .5) * .105, s.rf - .14 + d * .053], [0, 0, d], [k[0] + (d > 0 ? i : 1 - i) * k[2], k[1] + (1 - j) * k[3]], WHITE], true); }
  if (s.open || s.luton) back(g, s, near);
  // door mirrors
  { const z = zDash + .07, y = belt(z) + .075, x = s.w + .075; g.ball(x, y, z, .115, .072, .075, WHITE, { nu: near ? 12 : 4, nv: near ? 6 : 2, e: .6, uv: PAINT, cut: -.55 }); if (near) { g.patch(2, 2, (i, j) => [[x + (i - .5) * .19, y + (j - .5) * .115, z - .043], [0, 0, -1], [-1.97, 0], lin(0x9aa4ad, .06)]); g.box(x - .1, y - .05, z, .14, .05, .05, DARK, { both: true }); } }
  if (near) {
    // handles, wipers, aerial, roof rails
    s.doors.slice(0, s.panes.length === 1 ? 2 : 3).forEach((z, i, l) => { if (i === 0) return; const zz = z + .13, y = belt(zz) - .1, p = body(O.byZ(zz), y); g.box(p[0] + .014, y, zz, .022, .028, .19, WHITE, { uv: PAINT, both: true, tz: .9 }); });
    for (const [x0, x1] of [[-.62, -.02], [.02, .56]]) g.patch(2, 2, (i, j) => { const x = i ? x1 : x0, a = F.byX(min(abs(x) / s.gw, 1), true), t = .035 + (i ? .075 : .02) + j * .028, p = post(a, t), n = postN(a, t); const l = .016 / hypot(...n); return [[sign(x) * p[0] + sign(x) * n[0] * l, p[1] + n[1] * l, p[2] + n[2] * l], [0, .8, .6], P0, DARK]; }, true);
    g.box(0, roof(s.rb + .25) + .03, s.rb + .25, .035, .07, .16, BLACK, { tx: .3, tz: .35, lean: -.05 });
    if (s.bars) for (const zz of [0]) g.patch(9, 4, (i, j) => { const z = mix(s.rf - .28, s.rb + .16, i / 8), h = .026 * (i === 0 || i === 8 ? .1 : 1), o = [[-.014, 0], [-.012, h], [.012, h], [.016, 0]][j], x = H.X(z) - .045; return [[x + o[0], roofY(x, z) + o[1] + (j % 3 ? .008 : 0), z], [o[0], .01, 0], [-1.8, 0], s.clad ? DARK : ALLOY]; });
    if (s.taxi) { const zl = O.at(O.byX(.6 / s.w, true)).z - .05; g.ball(.6, .765, zl - .06, .124, .124, .1, lin(0x0b0c0d, .25), { nu: 24, nv: 14, uv: [-1, 0] }); g.ball(.6, .765, zl, .112, .112, .05, lin(0xa4a9ad, .3), { nu: 24, nv: 14, uv: [-1.6, 0] }); g.ball(.6, .765, zl + .03, .09, .09, .032, lin(0x4a535a, .05), { nu: 24, nv: 14, uv: [-1, 0] }); }
    // seats, dash and wheel, seen darkly through the glass
    const y0 = belt(0) - .5, tall = (roof(0) - 1.46) * .8, zS = s.panes[0][1] + .12;
    for (const x of [.36, -.36]) { g.box(x, y0 + .34, zS, .46, .66, .15, CLOTH, { tx: .82, tz: .7, lean: -.16 }); g.box(x, y0 + .76 + tall * .4, zS - .2, .25, .17, .09, CLOTH, { tx: .85, lean: -.02 }); }
    if (s.panes.length > 1) { const zB = s.panes[1][1] + (s.taxi ? -.25 : .02); g.box(0, y0 + .36, zB, 1.24, .6, .16, CLOTH, { tx: .92, tz: .7, lean: -.16 }); for (const x of [.36, -.36]) g.box(x, y0 + .72, zB - .18, .24, .13, .08, CLOTH, { tx: .85 }); } else g.box(0, y0 + .56, zS - .34, 1.36, 1.1, .03, DARK);
    g.patch(13, 5, (i, j) => { const a = i / 12 * 2 * PI, b = j / 4 * 2 * PI, r = .18 + .016 * cos(b), y = sin(a) * r, d = .016 * sin(b); return [[-.36 + cos(a) * r, belt(.4) - .01 + y * .88 + d * .45, zDash - .22 + y * .42 - d], [cos(a) * cos(b), sin(a) * cos(b), -sin(b)], P0, DARK]; }, true);
  }
  return { body: g.build(), glass: gl.p.length ? gl.build() : null, tris: (g.i.length + gl.i.length) / 3 };
}

/** What is behind the cab: an open load space with its doors swung out, or a box with a roller shutter half up and the tail lift down. */
function back(g, s, near) {
  const ply = lin(0x9a8262, .8), dim = lin(0x4a4136, .9), steel = lin(0x7c8083, .5), dark = lin(0x1c1d1f, .8), tape = lin(0xc8b088, .4), label = lin(0xe6e4dc, .6), card = [0x96704a, 0x86623c, 0xa27c54, 0x745434].map(c => lin(c, .85)), P = { uv: PAINT }, wall = (x0, y0, z0, x1, y1, z1, n, c) => { const v = (a, b) => n[0] ? [x0, mix(y0, y1, a), mix(z0, z1, b)] : n[1] ? [mix(x0, x1, a), y0, mix(z0, z1, b)] : [mix(x0, x1, a), mix(y0, y1, b), z0]; g.patch(2, 2, (i, j) => [v(i, j), n, P0, c], true); };
  const room = (w, y0, y1, zb, zf) => { wall(-w, y0, zb, w, 0, zf, [0, 1, 0], dim); wall(-w, y1, zb, w, 0, zf, [0, -1, 0], dim); wall(w, y0, zb, 0, y1, zf, [-1, 0, 0], ply); wall(-w, y0, zb, 0, y1, zf, [1, 0, 0], ply); wall(-w, y0, zf, w, y1, 0, [0, 0, -1], dark); }, load = (y, z, list) => list.forEach(([x, h, d, w, hh, dd], i) => { g.box(x, y + h + hh / 2, z + d, w, hh, dd, card[i % 4]); if (near) { g.box(x, y + h + hh / 2, z + d, .05, hh + .006, dd + .006, tape); g.box(x + w * .28, y + h + hh * .62, z + d - dd / 2 - .002, w * .24, hh * .24, .004, label); } });
  if (s.open) { const w = .84, z = s.tail + .03; room(w, .64, 2.36, z, -.2); g.box(0, 2.39, z + .02, 1.74, .1, .1, WHITE, P); g.box(.875, 1.5, z + .02, .09, 1.76, .1, WHITE, { ...P, both: true }); g.box(0, .62, z - .02, 1.7, .06, .1, steel);
    load(.64, z, [[-.45, 0, .5, .6, .5, .6], [.3, 0, .6, .7, .42, .7], [-.5, .5, .55, .5, .4, .5], [.42, .42, .62, .46, .5, .5], [-.1, 0, 1.4, .9, .9, .7], [.45, .42, 1.5, .6, .8, .6], [-.5, .9, 1.4, .55, .5, .6], [.05, .42, .4, .3, .24, .3]].slice(0, near ? 8 : 5));
    // two leaves, hinged at the corners and pushed right round
    const leaf = (a, sd) => { const c = cos(a), d = sin(a), H = [.935 * sd, z - .02], L = .86, at = (u, y, t) => [H[0] + sd * (-c * u + d * t), y, H[1] - d * u - c * t], N = k => [sd * d * k, 0, -c * k]; for (const [t, k, uv, col] of [[.028, 1, PAINT, WHITE], [-.028, -1, P0, lin(0xd4d6d5, .5)]]) { g.patch(2, 2, (i, j) => [at(i * L, .66 + j * 1.7, t), N(k), uv, col], true); if (k < 0 && near) { g.patch(2, 2, (i, j) => [at(.12 + i * .62, .8 + j * .62, t - .006), N(k), P0, lin(0x8b8d8e, .8)], true); g.patch(2, 2, (i, j) => [at(.12 + i * .62, 1.55 + j * .66, t - .006), N(k), P0, lin(0x8b8d8e, .8)], true); g.patch(2, 2, (i, j) => [at(.72 + i * .05, .74 + j * 1.5, t - .012), N(k), METAL, lin(0x55585b, .4)], true); } else if (k > 0) g.patch(2, 2, (i, j) => [at(.03 + i * .1, .7 + j * .42, t + .004), N(k), P0, lin(0x8a0a0c, .15)], true); }
      for (const [u, n] of [[0, 1], [L, -1]]) g.patch(2, 2, (i, j) => [at(u, .66 + j * 1.7, i ? .028 : -.028), [sd * c * n, 0, d * n], PAINT, WHITE], true); for (const y of [.66, 2.36]) g.patch(2, 2, (i, j) => [at(i * L, y, j ? .028 : -.028), [0, y > 1 ? 1 : -1, 0], PAINT, WHITE], true); }; leaf(1.72, 1); leaf(2.15, -1); return; }
  // the box: 3.5 m of it, with the bit over the cab
  const w = 1.08, y0 = .86, y1 = 3.12, zb = -3.3, zf = .3, zp = 1.02, yp = 2.58, al = lin(0xaeb2b5, .35);
  g.patch(3, 2, (i, j) => [[w, j ? y1 : [y0, y0, yp][i], [zb, zf, zp][i]], [1, 0, 0], PAINT, WHITE]); g.patch(2, 2, (i, j) => [[(i * 2 - 1) * w, y1, j ? zp - .12 : zb], [0, 1, 0], P0, lin(0xd9dbdb, .6)], true); g.patch(2, 4, (i, j) => [[(i * 2 - 1) * w, [yp, yp + .12, y1 - .12, y1][j], [zp - .1, zp, zp, zp - .12][j]], [0, [-.6, 0, 0, .6][j], 1], PAINT, WHITE], true); g.patch(2, 2, (i, j) => [[(i * 2 - 1) * w, yp, j ? zp - .1 : zf], [0, -1, 0], P0, lin(0x8a8e90, .6)], true); g.patch(2, 2, (i, j) => [[(i * 2 - 1) * w, j ? yp : y0, zf], [0, 0, 1], PAINT, WHITE], true);
  for (const [y, z, sy, sz] of [[y0, (zb + zf) / 2, .07, zf - zb], [y1, (zb + zp) / 2, .05, zp - zb - .1]]) g.box(w, y, z, .03, sy, sz, al, { uv: METAL, both: true }); for (const z of [zb + .02, zf]) g.box(w, (y0 + y1) / 2, z, .03, y1 - y0, .05, al, { uv: METAL, both: true }); g.box(0, y0 - .02, (zb + zf) / 2, w * 2, .05, zf - zb, dark);
  g.box(0, y1 - .09, zb, w * 2, .2, .05, WHITE, P); g.box(w - .06, (y0 + y1) / 2, zb, .12, y1 - y0, .05, WHITE, { ...P, both: true }); room(w - .14, y0 + .03, y1 - .16, zb + .05, s.tail - .04);
  const slat = near ? 9 : 1; for (let i = 0; i < slat; i++) g.box(0, y1 - .2 - (i + .5) * .82 / slat, zb + .06, w * 2 - .22, .82 / slat - (near ? .012 : 0), .03, lin(0xc6cacb, .5));
  load(y0 + .03, zb + .3, [[-.6, 0, 0, .62, .62, .4], [.02, 0, .04, .56, .4, .38], [.62, 0, 0, .56, .74, .44], [0, .4, .02, .5, .42, .4], [-.58, .62, .03, .5, .36, .36], [.6, .74, .04, .44, .34, .34], [.05, .82, .05, .6, .3, .3]]);
  g.box(0, .5, zb - .02, w * 2 - .1, .16, .07, steel); for (const x of [.86]) { g.box(x, .5, zb - .06, .2, .13, .03, lin(0x8a0a0c, .15), { both: true }); g.box(x - .2, .5, zb - .06, .1, .13, .03, lin(0xb8560c, .15), { both: true }); } g.box(0, .16, zb - .72, 1.8, .05, 1.3, steel, { uv: METAL }); if (near) for (const x of [.82]) g.box(x, .5, zb - .1, .05, .75, .05, dark, { both: true }); for (const x of [-.6, .6]) g.box(x, .19, zb - 1.3, .12, .012, .08, lin(0xe8b81a, .5));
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
  const scale = V => V === m.nose ? m.pf : V === m.back ? m.pb : m.ps;
  const fill = (V, p, i, round = 0) => both((c, k) => { c.fillStyle = c.strokeStyle = ink(i, k); c.lineJoin = 'round'; path(c, V, p); c.closePath(); c.fill(); if (round) { c.lineWidth = round * scale(V); c.stroke(); } });
  const line = (V, p, w, i) => both((c, k) => { c.strokeStyle = ink(i, k); c.lineWidth = w * scale(V); c.lineCap = c.lineJoin = 'round'; path(c, V, p); c.stroke(); });
  const dot = (V, x, y, r, i) => both((c, k) => { c.fillStyle = ink(i, k); c.beginPath(); c.arc(...V(x, y), r * scale(V), 0, 7); c.fill(); }), arc = (cz, r, t0, t1, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const t = mix(t0, t1, i / n); return [cz + cos(t) * r, s.r + sin(t) * r]; });
  const GAP = ['#050505', 0, .95, 0], BLK = ['#17181a', 0, .72, 0], GLOSS = ['#08090a', 0, .18, 0], CHR = ['#d5d8da', 0, .14, .5], RED = ['#7d0408', 0, .1, 1], LENS = ['#2a2e33', 0, .06, .1], LED = ['#f4f8ff', 0, .1, .93], AMB = ['#b8560c', 0, .15, 0], g = .006;
  b.fillStyle = 'rgb(0,102,0)'; b.fillRect(0, 0, TW, TH);
  const S = m.side, N = m.nose, K = m.back, T = m.top, [d0, d1, d2] = s.doors, yb = s.sill, one = s.panes.length === 1;
  // road dirt, low down
  { const v = S(0, yb + .3)[1], w = S(0, yb)[1], gr = a.createLinearGradient(0, v, 0, w); gr.addColorStop(0, 'rgba(96,86,74,0)'); gr.addColorStop(1, 'rgba(96,86,74,.3)'); a.fillStyle = gr; a.fillRect(0, v, TW, w - v + 30); const f0 = N(0, yb + .28)[1], f1 = N(0, yb)[1], g2 = a.createLinearGradient(0, f0, 0, f1); g2.addColorStop(0, 'rgba(96,86,74,0)'); g2.addColorStop(1, 'rgba(96,86,74,.3)'); a.fillStyle = g2; a.fillRect(0, f0, 830, f1 - f0 + 10); }
  // side: sills, cladding, doors
  const hem = yb + (s.clad === 1 ? .15 : .055); fill(S, [[ax, yb - .05], [ax, hem], [-ax, hem], [-ax, yb - .05]], BLK); if (s.clad) { for (const c of [ax, -ax]) line(S, arc(c, R + (s.clad === 1 ? .02 : .005), -.35, PI + .35), s.clad === 1 ? .1 : .05, BLK); fill(S, [[s.nose, yb - .05], [s.nose, yb + .2], [ax + R, yb + .16], [ax + R, yb - .05]], BLK); fill(S, [[s.tail, yb - .05], [s.tail, yb + .2], [-ax - R, yb + .16], [-ax - R, yb - .05]], BLK); if (s.clad < 1) line(S, [[ax - R - .05, yb + .33], [-ax + R + .05, yb + .33]], .07, BLK); }
  const lo = hem + .01, y1 = z => belt(z) + .01; line(S, [[d0 - .02, y1(d0)], [d0 + .015, mix(lo, belt(d0), .55)], [d0 - .01, lo + .09], [d0 - .05, lo], [d1 + .02, lo], [d1, lo + .05], [d1, y1(d1)]], g, GAP);
  if (!one) line(S, [[d1, lo], [-ax + R + .1, lo], [-ax + R + .05, lo + .04], ...arc(-ax, R + .05, .28, 1.1, 8), [d2 + .02, belt(d2) - .16], [d2, y1(d2)]], g, GAP);
  else { const h1 = s.top ? 2.3 : 1.72, h2 = s.top ? 2.18 : 1.62; line(S, [[d1 - .03, h1], [d1 - .03, lo], [d2, lo], [d2, h1], [d1 - .03, h1]], g, GAP); line(S, [[d2, belt(0) - .06], [s.tail + .2, belt(0) - .06]], .022, GAP);
    // pressings: a shadow on one edge, light on the other
    for (const [a0, a1] of s.top ? [[d1 - .1, d2 + .07], [d2 - .08, -1.72], [-1.82, s.tail + .16]] : [[d1 - .09, d2 + .06]]) for (const [y0, y2] of s.top ? [[belt(0) + .08, h2]] : [[belt(0) + .1, h2]]) { line(S, [[a0, y0], [a1, y0], [a1, y2], [a0, y2], [a0, y0]], .012, ['rgba(0,0,0,.22)', 1, .4, 0]); line(S, [[a0 - .012, y0 + .014], [a1 + .012, y0 + .014], [a1 + .012, y2 - .014]], .007, ['rgba(255,255,255,.25)', 1, .4, 0]); }
    if (s.top) { line(S, [[d2 - .06, 1.0], [s.tail + .3, 1.0]], .012, ['rgba(0,0,0,.2)', 1, .4, 0]); for (let k = 0; k < 5; k++) dot(S, mix(-.95, s.tail + .1, k / 4), yb + .33, .014, AMB); } }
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
    for (const [k, r] of [[.2, .046], [.42, .04]]) { const X = mix(lx, s.w, k + .1), Y = ly - lh * .5; dot(N, X, Y, r + .007, ['#14171a', 0, .1, .2]); dot(N, X, Y, r, ['#b9c1c7', 0, .08, .48]); dot(N, X, Y, r * .74, ['#5b646c', 0, .05, .4]); dot(N, X, Y, r * .5, ['#eef3f6', 0, .04, .2]); dot(N, X - r * .15, Y + r * .2, r * .16, ['#ffffff', 0, .04, 0]); }
    line(N, [[lx + .015, ly - lh * .74], [lx + .045, ly - lh * .97], [xs, y0s], [s.w, y0s]], .013, LED); line(S, [[s.nose, y0s], [zc, y0s], [zc - .05, y0s + .012]], .013, LED); line(S, [[zc - .1, y0s + .055], [zc - .15, belt(zc - .15) - .065]], .014, AMB);
    fill(N, [[0, yb + .055], [.5, yb + .055], [.56, yb + .16], [.48, yb + .2], [0, yb + .2]], GAP, .02); slats(N, .5, yb + .055, yb + .2, 5, ['#2a2c2f', 0, .5, 0]); fill(N, [[.62, yb + .08], [.75, yb + .1], [.77, yb + .22], [.64, yb + .19]], GAP, .02); dot(N, .69, yb + .15, .03, ['#9aa1a6', 0, .1, .4]); line(N, [[0, yN - .012], [gx + .05, yN - .012]], g, GAP);
  }
  // tail
  const bx = s.w * .74, bl = yb + .39; fill(K, [[0, yb - .1], [s.w, yb - .1], [s.w, yb + .1], [.58, yb + .13], [0, yb + .13]], BLK); for (const x of [.58]) fill(K, [[x, yb + .2], [x + .16, yb + .21], [x + .16, yb + .235], [x, yb + .225]], RED, .006);
  line(K, [[0, bl], [bx - .03, bl], [bx, bl + .05], [bx, tb + .1]], g, GAP); line(K, [[bx, bl + .04], [s.w, bl + .05]], g, GAP); if (one || s.taxi) line(K, [[0, bl - (s.top ? .1 : 0)], [0, s.top ? 2.4 : tb + .1]], .012, GAP); if (s.top) { for (const y of [.86, 1.7, 2.2]) fill(K, [[s.w - .06, y], [s.w - .01, y], [s.w - .01, y + .09], [s.w - .06, y + .09]], BLK, .006); line(K, [[.09, 1.36], [.8, 1.36], [.8, 2.2], [.09, 2.2], [.09, 1.36]], .012, ['rgba(0,0,0,.24)', 1, .4, 0]); fill(K, [[.05, 1.12], [.2, 1.12], [.2, 1.16], [.05, 1.16]], BLK, .01); }
  fill(K, [[0, tb - .29], [.3, tb - .29], [.33, tb - .13], [0, tb - .13]], ['rgba(0,0,0,.4)', 1, .5, 0], .02); line(K, [[0, tb - .125], [.31, tb - .125]], .02, s.lamp === 1 ? BLK : CHR); dot(K, 0, tb - .06, .032, CHR);
  { const h = one ? .42 : s.lamp === 3 ? .2 : s.lamp === 1 ? .24 : .17, x0 = one ? .8 : s.lamp === 3 ? .7 : s.w * .57, y0 = tb - .03 - h, zc = O.at(O.byX(.86, false)).z, len = one || s.lamp === 3 ? .04 : .2; fill(K, [[x0 + .05, y0], [s.w, y0 + .01], [s.w, tb - .02], [x0, tb - .035]], RED, .012); fill(S, [[s.tail, y0 + .01], [zc + len * .6, y0 + .05], [zc + len, tb - .035], [s.tail, tb - .02]], RED, .012); const yy = y0 + h * .3, RIM = ['#1b0406', 0, .12, 1], LIT = ['#c40d14', 0, .08, 1], up = one || s.lamp === 3 || s.lamp === 1, xm = mix(x0, s.w, .5); line(K, [[x0 + .05, y0], [s.w, y0 + .01], [s.w, tb - .02], [x0, tb - .035], [x0 + .05, y0]], .012, RIM);
    if (up) { for (let k = 1; k < 4; k++) line(K, [[x0 + .02, mix(y0, tb, k / 4)], [s.w, mix(y0, tb, k / 4)]], .01, RIM); fill(K, [[x0 + .03, y0 + h * .28], [s.w - .012, y0 + h * .28], [s.w - .012, y0 + h * .47], [x0 + .03, y0 + h * .47]], ['#d5d8da', 0, .1, .1]); fill(K, [[x0 + .03, y0 + h * .53], [s.w - .012, y0 + h * .53], [s.w - .012, y0 + h * .72], [x0 + .03, y0 + h * .72]], AMB); fill(K, [[x0 + .03, y0 + h * .78], [s.w - .012, y0 + h * .78], [s.w - .012, tb - .035], [x0 + .03, tb - .045]], LIT); }
    else { line(K, [[s.w, tb - .045], [x0 + .035, tb - .058], [x0 + .06, y0 + .03], [s.w, y0 + .032]], .016, LIT); fill(K, [[x0 + .1, yy - h * .02], [xm, yy], [xm, yy + h * .3], [x0 + .09, yy + h * .28]], ['#c9cdd0', 0, .1, .1], .004); fill(K, [[xm + .02, yy], [s.w, yy + h * .02], [s.w, yy + h * .3], [xm + .02, yy + h * .3]], AMB, .004); for (let k = 0; k < 7; k++) line(K, [[mix(x0 + .1, s.w, k / 6), yy + .002], [mix(x0 + .1, s.w, k / 6), yy + h * .29]], .004, ['rgba(20,4,5,.55)', 1, .1, 1]); line(S, [[s.tail, tb - .045], [zc + len * .8, tb - .06]], .014, LIT); } line(K, [[bx, y0 - .02], [bx, tb]], g, GAP); }
  // top: bonnet joint, scuttle and dashboard
  { const e = []; for (let z = s.nose - .3; z > s.cowl - .32; z -= .08) e.push([O.X(z) - .075, z]); line(T, [[.0, s.nose - .035], [.3, s.nose - .045], [e[0][0] * .8, s.nose - .13], ...e], g, GAP); const c = []; for (let x = 0; x <= 1.0001; x += .1) { const q = F.at(F.byX(min(x, 1), true)); c.push([q.x, q.z + .075 - x * .05]); } fill(T, [...c, [s.gw + .008, s.back + .1], [0, s.back - .005]], BLK); }
  // swatches: plain paint, TAXI sign
  both((c, k) => { c.fillStyle = k ? 'rgb(0,60,255)' : '#ff9a1f'; c.fillRect(TW - 170, FY, 150, 60); if (!k) { c.fillStyle = '#120a02'; c.font = '700 44px Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TAXI', TW - 94, FY + 32, 130); } });
  const tex = (c, col) => { const t = new THREE.CanvasTexture(thin(c)); t.flipY = false; t.anisotropy = 8; if (col) { t.colorSpace = THREE.SRGBColorSpace; t.premultiplyAlpha = true; } return t; }; return [tex(A, true), tex(B, false)];
}

/** 64 made-up numbers. Q is never used second in real ones, so none of them can belong to anybody. */
function plates() {
  const c = new OffscreenCanvas(1024, 1024), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 1024); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#0b0b0c'; g.font = '700 52px "Arial Narrow", Arial, sans-serif'; let k = 11; const R = n => (k = k * 48271 % 2147483647) % n, L = 'ABCDEFGHJKLMNPRSTUVWXYZ', Y = ['19', '20', '21', '22', '23', '24', '25', '68', '69', '70', '71', '72', '73', '74', '18', '67'];
  for (let i = 0; i < 64; i++) { const x = (i % 4) * 256, y = (i >> 2) * 64; g.fillText('BQ' + Y[R(16)] + '  ' + L[R(23)] + L[R(23)] + L[R(23)], x + 134, y + 35, 218); g.fillStyle = '#1d3f8f'; g.fillRect(x + 3, y + 4, 17, 56); g.fillStyle = '#0b0b0c'; }
  const t = new THREE.CanvasTexture(thin(c)); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** The sides of the vans: eight tiles of 1024 x 512, clear where the paint shows. */
function liverySheet() {
  const c = new OffscreenCanvas(2048, 2048), g = c.getContext('2d'), F = '"Hammersmith One", Arial, sans-serif', S = '"Segoe Script", "Brush Script MT", cursive', D = 'Georgia, "Times New Roman", serif';
  const tile = (i, f) => { g.save(); g.translate(i % 2 * 1024, (i >> 1) * 512); g.beginPath(); g.rect(0, 0, 1024, 512); g.clip(); f(); g.restore(); }, t = (s, x, y, h, col, { f = F, al = 'left', w = 960, wt = 400, turn = 0 } = {}) => { g.save(); g.translate(x, y); g.rotate(turn); g.font = `${wt} ${h}px ${f}`; g.fillStyle = col; g.textAlign = al; g.textBaseline = 'middle'; g.fillText(s, 0, 0, w); g.restore(); }, r = (col, ...q) => { g.fillStyle = col; g.fillRect(...q); }, poly = (col, ...p) => { g.fillStyle = col; g.beginPath(); p.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.fill(); }, disc = (col, x, y, q) => { g.fillStyle = col; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); };
  tile(0, () => { poly('#13294b', [0, 330], [1024, 210], [1024, 512], [0, 512]); poly('#e2a21c', [0, 312], [1024, 192], [1024, 214], [0, 334]); t('Owd Faithful', 40, 92, 122, '#13294b'); t('PARCELS', 44, 212, 92, '#e2a21c'); t("we'll leave it wi' next door", 330, 340, 48, '#f4f1e6', { w: 660 }); t('0121 496 0148', 420, 430, 60, '#f4f1e6'); });
  tile(1, () => { g.strokeStyle = '#6b2f16'; g.lineWidth = 10; g.beginPath(); g.ellipse(512, 190, 470, 160, 0, 0, 7); g.stroke(); t('Bostin Bread', 512, 176, 148, '#6b2f16', { f: D, al: 'center', w: 830, wt: 700 }); t('baked afore yow was up', 512, 274, 44, '#a85a24', { f: D, al: 'center' }); for (let i = 0; i < 7; i++) { g.save(); g.translate(150 + i * 120, 420); g.rotate(-.35); g.fillStyle = '#b8702c'; g.beginPath(); g.ellipse(0, 0, 58, 26, 0, 0, 7); g.fill(); g.strokeStyle = '#f0cf90'; g.lineWidth = 6; for (const k of [-24, 0, 24]) { g.beginPath(); g.moveTo(k - 8, -16); g.lineTo(k + 8, 14); g.stroke(); } g.restore(); } });
  tile(2, () => { poly('#f2c81e', [0, 0], [150, 0], [20, 512], [0, 512]); poly('#f2c81e', [190, 0], [225, 0], [95, 512], [60, 512]); t('CUT & THRUST', 262, 120, 116, '#f2c81e', { w: 740 }); t('COURIERS', 236, 240, 104, '#ffffff', { w: 700 }); t('fast. ish.', 214, 350, 66, '#f2c81e', { f: S, wt: 700 }); t('0121 496 0777', 200, 446, 52, '#fff'); });
  tile(3, () => { for (const [x, y, q] of [[120, 250, 92]]) { disc('#1b6fb8', x, y, q); poly('#1b6fb8', [x - 76, y - 50], [x, y - 218], [x + 76, y - 50]); disc('#8fd0f2', x - 30, y + 20, 26); } t('Drip & Sons', 260, 110, 132, '#14467a', { w: 740 }); t('PLUMBING', 264, 226, 82, '#1b6fb8'); t('no job too damp', 264, 318, 54, '#14467a', { f: S, wt: 700 }); r('#1b6fb8', 0, 400, 1024, 112); t('burst? ring us. still burst? ring again. 0121 496 0212', 512, 456, 40, '#fff', { al: 'center', w: 980 }); });
  tile(4, () => { t('Brum Beer Co.', 512, 128, 140, '#e3bb55', { f: D, al: 'center', w: 960, wt: 700 }); r('#e3bb55', 60, 214, 904, 6); t('PROPER WET', 512, 304, 132, '#f3ead2', { al: 'center' }); r('#e3bb55', 60, 384, 904, 6); t('brewed in Digbeth. spilt all over.', 512, 442, 48, '#e3bb55', { f: D, al: 'center' }); });
  tile(5, () => { poly('#3f8f3a', [0, 512], [0, 380], [300, 330], [700, 400], [1024, 340], [1024, 512]); poly('#8cc63f', [0, 380], [300, 330], [700, 400], [1024, 340], [1024, 318], [700, 376], [300, 304], [0, 352]); t('Fresh Fittle', 40, 100, 144, '#2a6a2a', { f: D, wt: 700 }); t('FOODS', 46, 226, 84, '#e0601c'); disc('#d9281c', 850, 206, 74); poly('#3f8f3a', [850, 150], [806, 112], [850, 126], [894, 108]); t('eat yer greens. or doh.', 60, 446, 56, '#f6f4e6'); });
  tile(6, () => { poly('#ffd23a', [70, 30], [200, 30], [140, 190], [230, 190], [60, 470], [110, 260], [20, 260]); t('Sparks', 270, 110, 150, '#fff'); t('& Daughters', 270, 246, 110, '#fff'); t('ELECTRICAL', 274, 350, 62, '#ffd23a'); t('is it off? are yow sure? 0121 496 0340', 274, 440, 42, '#fff', { w: 720 }); });
  tile(7, () => { r('#4b2a78', 0, 0, 1024, 40); r('#4b2a78', 0, 400, 1024, 112); t('Mardy Mare', 512, 138, 164, '#4b2a78', { al: 'center', f: D, wt: 700 }); t('REMOVALS', 512, 270, 104, '#d8307a', { al: 'center' }); t("we lift it. yow moan about it.", 512, 350, 48, '#4b2a78', { al: 'center', f: S, wt: 700 }); t('pianos by arrangement, wi\' the piano   0121 496 0955', 512, 456, 42, '#fff', { al: 'center', w: 970 }); });
  const x = new THREE.CanvasTexture(thin(c)); x.flipY = false; x.colorSpace = THREE.SRGBColorSpace; x.premultiplyAlpha = true; x.anisotropy = 8; return x;
}

/** The sky map knows no houses. In a street, everything reflected from low down is dark wall, so darken reflections near the horizon. Use on glossy things, before cityLight. */
export function streetShine(mat, low = .3) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (s, r) => { before?.call(mat, s, r); s.fragmentShader = s.fragmentShader.replace('void main() {', `vec3 street(vec3 n, vec3 v, vec3 c) { vec3 d = (vec4(reflect(-v, n), 0.) * viewMatrix).xyz; float a = atan(d.z, d.x), e = d.y - .13 - .07 * sin(a * 5.) - .05 * sin(a * 11. + 1.); float k = smoothstep(-.02, .07, e), b = a * 3.2, w = floor(b), f = fract(b), t = fract(sin(w * 12.9898) * 43758.5453), g = fwidth(b) + fwidth(d.y) * 4.; vec3 wall = mix(vec3(.62, .5, .42), vec3(1.25, 1.18, 1.04), t); float win = smoothstep(.22, .3, abs(fract(f * 4.) - .5)) + smoothstep(.2, .28, abs(fract(d.y * 13. + t) - .5)); wall *= mix(mix(.3, 1.25, min(win, 1.)), .85, smoothstep(.03, .2, g)) * smoothstep(.0, .05, f + .02); vec3 road = vec3(1.5, 1.46, 1.4) * (1. - .75 * smoothstep(-.03, -.5, d.y)); return mix(c * ${low.toFixed(2)} * mix(road, wall, smoothstep(-.012, .012, d.y)), c, k); }\nvoid main() {`)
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

function paintMaterial(W, sheets, numbers, liveries, box = [0, 0, 0, 0]) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: .42, metalness: 0, clearcoat: 1, clearcoatRoughness: .035, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tS: { value: sheets[0] }, tM: { value: sheets[1] }, tN: { value: numbers }, tL: { value: liveries }, uBox: { value: new THREE.Vector4(...box) } });
    s.vertexShader = `attribute vec2 aS; attribute vec4 aC; attribute vec3 aW; attribute vec4 iA, iB; varying vec2 vS; varying vec4 vC; varying vec4 vI; varying vec2 vBrake; varying vec3 vL, vLn;
      mat3 roll() { if (aW.y < .01) return mat3(1.); float a = iB.x, b = aW.z > 0. ? iB.y : 0., c = cos(a), d = sin(a), e = cos(b), f = sin(b); return mat3(e, 0., -f, 0., 1., 0., f, 0., e) * mat3(1., 0., 0., 0., c, d, 0., -d, c); }\n` + s.vertexShader
      .replace('#include <beginnormal_vertex>', 'mat3 rollM = roll(); vec3 objectNormal = rollM * normal;')
      .replace('#include <begin_vertex>', 'vec3 axle = vec3(sign(position.x) * aW.x, aW.yz); vec3 transformed = aW.y < .01 ? position : axle + rollM * (position - axle); vS = aS; vC = aC; vI = iA; vBrake = iB.zw; vL = position; vLn = normal;');
    s.fragmentShader = `varying vec2 vS; varying vec4 vC; varying vec4 vI; varying vec2 vBrake; varying vec3 vL, vLn; uniform sampler2D tS, tM, tN, tL; uniform vec4 uBox; float gP, gR, gM; vec3 gE;
      float h3(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float n3(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `gE = vec3(0.); gP = 0.; gM = 0.;
        if (vS.x < -.5) { diffuseColor.rgb = vC.rgb; gR = vC.a; gM = clamp(-1. - vS.x, 0., 1.); }
        else if (vS.x > 1.5) { bool y = vS.x > 3.5; vec2 k = vec2(vS.x - (y ? 4. : 2.), vS.y); float id = floor(vI.w + .5); vec3 t = texture2D(tN, (vec2(mod(id, 4.), floor(id / 4.)) + k) / vec2(4., 16.)).rgb; diffuseColor.rgb = t * (y ? vec3(.86, .62, .03) : vec3(.82, .83, .82)); gR = .35; }
        else { vec4 t = texture2D(tS, vS), k = texture2D(tM, vS); gP = 1. - t.a; gR = k.g; gM = k.b < .7 ? k.b * 2. * t.a : 0.; float gl = smoothstep(.85, 1., k.b) * smoothstep(.8, 1., t.a); diffuseColor.rgb = t.rgb + vI.rgb * gP; bool red = t.g < .1 && t.r > .1; gE = red ? vec3(1., .004, .003) * gl * (.02 + vBrake.x * .8) : t.rgb * gl * .7; }
        if (uBox.y > uBox.x) { bool sd = abs(vLn.x) > .7; vec2 q = sd ? vec2((vL.z - uBox.x) / (uBox.y - uBox.x), (uBox.w - vL.y) / (uBox.w - uBox.z)) : vec2(.5 - vL.x / 1.62, (2.24 - vL.y) / .81); if (sd && vL.x > 0.) q.x = 1. - q.x; float id = floor(vBrake.y + .5) - 1.; vec2 k = clamp(q, .004, .996); vec4 t = texture2D(tL, (vec2(mod(id, 2.), floor(id / 2.)) + k) / vec2(2., 4.)); if (id > -.5 && gP > .5 && q == k && (sd || vLn.z < -.7 && vL.z < uBox.x + .05)) diffuseColor.rgb = t.rgb + diffuseColor.rgb * (1. - t.a); }
        if (gE.r + gE.g < .01) { float own = (.12 + .6 * pow(fract(vI.w * .618), 1.6)) * mix(.3, 1., smoothstep(.01, .16, dot(vI.rgb, vec3(.33)))), low = smoothstep(.95, .12, vL.y), d = own * (low * low * (.35 + .75 * n3(vL * vec3(3., 7., 3.) + vI.w)) + .16 * low * n3(vL * 23.) + .1 * smoothstep(.6, 1., vLn.y) * n3(vL * 5.)); d = clamp(d, 0., .62) * (vS.x > -.5 ? 1. : gR > .5 ? .45 : 0.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.15, .13, .105), d); gR = mix(gR, .95, d); gP *= 1. - d * 1.2; }
        if (!gl_FrontFacing) { diffuseColor.rgb = vec3(.012); gP = 0.; gR = .9; gM = 0.; gE = vec3(0.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gE;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= gP;');
  };
  m.customProgramCacheKey = () => 'car'; streetShine(m, .28); return cityLight(m, W);
}

const pools = new WeakMap();
async function pool(ctx) {
  const { W } = ctx, group = new THREE.Group(), numbers = plates(), painted = liverySheet(), glass = glassMaterial(.52, W), types = [], drawn = {};
  for (const k of CAR_TYPES) { const s = SPEC[k], mat = paintMaterial(W, drawn[s.sheet ?? k] ??= sheet(s), numbers, painted, s.livery), near = model(s, 0), far = model(s, 1), mk = (g, mt, sh) => { const m = new THREE.InstancedMesh(g, mt, 1); m.count = 0; m.frustumCulled = false; m.castShadow = sh; m.receiveShadow = true; group.add(m); return m; }; types.push({ near: mk(near.body, mat, true), glass: mk(near.glass, glass, false), far: mk(far.body, mat, true), tris: [near.tris, far.tris], n: 0, f: 0 }); types.at(-1).glass.renderOrder = 3; }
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
  if (!pools.has(ctx.W)) pools.set(ctx.W, pool(ctx)); const P = await pools.get(ctx.W), col = new THREE.Color();
  const f = { group: P.group, capacity, type: new Int8Array(capacity).fill(-1), M: new Float32Array(capacity * 16), A: new Float32Array(capacity * 4), B: new Float32Array(capacity * 4), tris: P.types.map(t => t.tris),
    set(i, type, x, y, z, h, pitch = 0, colour = 0xffffff, wheelTurn = 0, steer = 0, brake = 0, roll = 0, livery = 0) {
      const k = typeof type === 'string' ? CAR_TYPES.indexOf(type) : type, M = this.M, o = i * 16, s = sin(h), c = cos(h), sp = sin(pitch), cp = cos(pitch); this.type[i] = k;
      M[o] = c; M[o + 1] = 0; M[o + 2] = -s; M[o + 3] = 0; M[o + 4] = -s * sp; M[o + 5] = cp; M[o + 6] = -c * sp; M[o + 7] = 0; M[o + 8] = s * cp; M[o + 9] = sp; M[o + 10] = c * cp; M[o + 11] = 0; M[o + 12] = x; M[o + 13] = y; M[o + 14] = z; M[o + 15] = 1; if (roll) { const a = cos(roll), b = sin(roll); for (let q = 0; q < 3; q++) { const X = M[o + q], Y = M[o + 4 + q]; M[o + q] = a * X + b * Y; M[o + 4 + q] = a * Y - b * X; } }
      col.setHex(colour); this.A[i * 4] = col.r; this.A[i * 4 + 1] = col.g; this.A[i * 4 + 2] = col.b; this.A[i * 4 + 3] = (i * 29 + 7) % 64; this.B[i * 4] = wheelTurn; this.B[i * 4 + 1] = steer; this.B[i * 4 + 2] = brake; this.B[i * 4 + 3] = livery; },
    hide(i) { this.type[i] = -1; }, commit() { P.pack(); } };
  P.fleets.push(f); P.grow(); if (P.blob.count) P.pack(); return f;
}

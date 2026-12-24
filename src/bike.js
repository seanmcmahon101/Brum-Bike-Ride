// The bike you ride: how it moves, what you see from the saddle, and the rider who casts the shadow.
// Model units are metres in the bike's own frame: x right, y up, z backwards; the origin is on the ground under your eyes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cityLight } from './world.js';
import { cone as rcone, ell, soft, pair, cast, Folds, CREASES, skullOf, faceOf, FI } from './people.js';
import { createControls } from './controls.js';
import { createSound, setMuted } from './sound.js';

const { sin, cos, atan2, hypot, PI, abs, min, max, exp, sqrt, sign, floor } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, step01 = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, f) => new THREE.Vector3(x, y, -f);                       // f = metres forward
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

// ---- where things sit on the bike
const EYE = 1.61, SADDLE = .872, WHEEL = .34, FRONT = 1.05, REAR = -.05, BB = V(0, .29, .38), CRANK = .165;
const TILT = 70 * PI / 180, AXIS = new THREE.Vector3(0, sin(TILT), cos(TILT)), PIVOT = V(0, 1.0, .76);   // the line the bars turn about
const SWEEP = 14 * PI / 180, GRIP_R = .0165;
const GRIP = V(.262, 1.166, .708), GA = V(cos(SWEEP), -.035, -sin(SWEEP)).normalize(), GZ = new THREE.Vector3().crossVectors(GA, Y).normalize(), GU = new THREE.Vector3().crossVectors(GZ, GA);   // middle of the right grip; its axis outwards, back and up
const KIND = { plain: 0, rubber: 1, leather: 2, cloth: 3, tyre: 4, denim: 5, knit: 6, shell: 7, jeans: 8, canvas: 9, reflect: 10, news: 11 };       // 7 to 9 read their creases from the picture of folds
const LOOKS = {
  paint: { c: 0x0c5a68, r: .3, m: .15 }, silver: { c: 0xc9cbcc, r: .26, m: 1 }, satin: { c: 0xa9acae, r: .42, m: 1 }, dark: { c: 0x17181a, r: .42 }, matt: { c: 0x1b1c1e, r: .78 }, chrome: { c: 0xdfe2e4, r: .12, m: 1 },
  brass: { c: 0xd9a648, r: .2, m: 1 }, rubber: { c: 0x1d1d1f, r: .85, k: KIND.rubber }, tyre: { c: 0x232324, r: .92, k: KIND.tyre }, stripe: { c: 0xb9bab6, r: .5 }, lens: { c: 0xf4f6f8, r: .1 }, red: { c: 0xb3121a, r: .22 }, cable: { c: 0x141516, r: .5 },
  jacket: { c: 0x3a5067, r: .74, k: KIND.shell }, knit: { c: 0x141a24, r: .95, k: KIND.knit }, jeans: { c: 0x23262d, r: .93, k: KIND.jeans }, reflect: { c: 0xc7ccd0, r: .34, m: .55, k: KIND.reflect }, clip: { c: 0xd8e04a, r: .5, k: KIND.reflect },
  canvas: { c: 0xb27a2c, r: .9, k: KIND.canvas }, canvas2: { c: 0xa56f27, r: .92, k: KIND.cloth }, strapL: { c: 0x2a2a2c, r: .82, k: KIND.cloth }, bottle: { c: 0x9fb6bd, r: .18, m: .2 },
  shoe: { c: 0x6a4327, r: .5, k: KIND.cloth }, sole: { c: 0xd8d2c4, r: .8 }, sock: { c: 0x7e2f2a, r: .95, k: KIND.knit }, lace: { c: 0xe4ddcd, r: .9 }, helmet: { c: 0xe9e4d6, r: .3 }, stripeH: { c: 0xd9772b, r: .3 }, hair: { c: 0x2c2019, r: .8 }, skin: { c: 0xb98a6c, r: .6 }, saddle: { c: 0x4a2b19, r: .42 }, white: { c: 0xe6e6e2, r: .5 }, amber: { c: 0xe38416, r: .25 },
  leather: { c: 0x6e3f22, r: .5, k: KIND.cloth }, leather2: { c: 0x7b4726, r: .46, k: KIND.cloth }, leather3: { c: 0x4c2a17, r: .5 }, news: { c: 0xd9d4c6, r: .95, k: KIND.news }, twine: { c: 0xb89a66, r: .95 }, wrap: { c: 0xb48d5f, r: .92, k: KIND.cloth }, stem: { c: 0x4f7a35, r: .6 }, leaf: { c: 0x456f33, r: .55 }, tulip: { c: 0xc8252e, r: .5 }, tulip2: { c: 0xe9a01f, r: .5 }, tulip3: { c: 0xe8dcd2, r: .5 }, cup: { c: 0x2f6f62, r: .45 }, crust: { c: 0xb87433, r: .75, k: KIND.cloth },
};

// ---- building geometry: everything rigid ends up in a few meshes that share one material; colour, roughness, metal and pattern live in the vertices
class Kit {
  p = []; n = []; c = []; m = []; s = []; i = []; b = []; w = [];
  add(g, look, M, bone) {                                                  // bone: index, or (x, y, z) -> [i, j, weight of j]
    const L = typeof look === 'string' ? LOOKS[look] : look, O = g.attributes.aO, k0 = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, S = g.attributes.aS, col = new THREE.Color(L.c), v = new THREE.Vector3(), nm = M && new THREE.Matrix3().getNormalMatrix(M), flip = M && M.determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (this.b && bone != null) { const q = typeof bone === 'number' ? [bone, 0, 0] : Array.isArray(bone) ? bone[i] : bone(v.x, v.y, v.z); this.b.push(q[0], q[1], 0, 0); this.w.push(1 - q[2], q[2], 0, 0); }
      if (M) v.applyMatrix4(M); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i); if (M) v.applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(col.r, col.g, col.b); this.m.push(L.r ?? .6, L.m ?? 0, L.k ?? 0, (L.ao ?? 1) * (O ? O.getX(i) : 1)); S ? this.s.push(S.getX(i), S.getY(i), S.getZ(i)) : this.s.push(0, 0, 0);
    }
    const I = g.index, n = I ? I.count : P.count; for (let i = 0; i < n; i += 3) { const a = k0 + (I ? I.getX(i) : i), b = k0 + (I ? I.getX(i + 1) : i + 1), c = k0 + (I ? I.getX(i + 2) : i + 2); flip ? this.i.push(a, c, b) : this.i.push(a, b, c); }
    return this;
  }
  both(g, look, M = new THREE.Matrix4(), bone) { this.add(g, look, M, bone); return this.add(g, look, new THREE.Matrix4().makeScale(-1, 1, 1).multiply(M), bone); }   // a pair, left and right
  geometry(off) {
    const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); if (off) for (let i = 0; i < this.p.length; i += 3) { this.p[i] -= off.x; this.p[i + 1] -= off.y; this.p[i + 2] -= off.z; }
    f('position', this.p, 3); f('normal', this.n, 3); f('color', this.c, 3); f('aM', this.m, 4); f('aS', this.s, 3); if (this.b.length) { g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.b, 4)); f('skinWeight', this.w, 4); } g.setIndex(this.i); return g;
  }
}
/** Turns the triangles so that they face away from the middle of the shape. */
function outward(p, ix) {
  let cx = 0, cy = 0, cz = 0, vol = 0; const n = p.length / 3; for (let i = 0; i < p.length; i += 3) { cx += p[i] / n; cy += p[i + 1] / n; cz += p[i + 2] / n; }
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i] * 3, b = ix[i + 1] * 3, c = ix[i + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; vol += (p[a] - cx) * (uy * vz - uz * vy) + (p[a + 1] - cy) * (uz * vx - ux * vz) + (p[a + 2] - cz) * (ux * vy - uy * vx); }
  if (vol < 0) for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } return ix;
}
/** A sheet of points fn(u, v) -> [x, y, z], u and v from 0 to 1; wrap joins the edges without a visible seam. */
function sheet(nu, nv, fn, wrapU, wrapV, su = 1, sv = 1) {
  const p = [], s = [], ix = [], mu = wrapU ? nu : nu + 1, mv = wrapV ? nv : nv + 1; for (let j = 0; j < mv; j++) for (let i = 0; i < mu; i++) { p.push(...fn(i / nu, j / nv)); s.push(i / nu * su, j / nv * sv, 0); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * mu + i, b = j * mu + (i + 1) % mu, c = (j + 1) % mv * mu + i, d = (j + 1) % mv * mu + (i + 1) % mu; ix.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 3)); g.setIndex(outward(p, ix)); g.computeVertexNormals(); return g;
}
let thin = 1;                                                                // less than 1 on a phone: coarser bars
/** A round bar along a curve. rad: number or t -> radius; flat squeezes it along `up`; ends are rounded off. */
function tube(pts, rad, { seg = 32, sides = 12, flat = 1, up, dome = .5, bump } = {}) {
  if (thin < 1) { seg = Math.ceil(seg * thin); sides = max(5, Math.ceil(sides * thin)); }
  const curve = pts.length > 2 ? new THREE.CatmullRomCurve3(pts, false, 'centripetal') : new THREE.LineCurve3(...pts), R = typeof rad === 'function' ? rad : () => rad, L = curve.getLength(), fr = up ? null : curve.computeFrenetFrames(seg, false), caps = dome ? 4 : 0, rows = seg + 1 + caps * 2;
  const p = [], s = [], ix = [], C = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3();
  for (let j = 0; j < rows; j++) {
    const k = clamp(j - caps, 0, seg), t = k / seg, a = j < caps ? (1 - j / caps) * PI / 2 : j > seg + caps ? (j - seg - caps) / caps * PI / 2 : 0, e = j < caps ? -1 : 1; curve.getPointAt(t, C); curve.getTangentAt(t, T); if (up) { B.crossVectors(T, up).normalize(); N.crossVectors(B, T); } else { N.copy(fr.normals[k]); B.copy(fr.binormals[k]); }
    const r0 = R(t), r = r0 * max(cos(a), .001); C.addScaledVector(T, e * r0 * dome * sin(a));
    for (let i = 0; i < sides; i++) { const q = i / sides * 2 * PI, d = bump ? bump(t * L, q) : 0, x = cos(q) * (r + d) * flat, y = sin(q) * (r + d); p.push(C.x + N.x * x + B.x * y, C.y + N.y * x + B.y * y, C.z + N.z * x + B.z * y); s.push(t * L, q * r0, 0); }
    if (j) for (let i = 0; i < sides; i++) { const a0 = (j - 1) * sides + i, b0 = (j - 1) * sides + (i + 1) % sides, c0 = a0 + sides, d0 = b0 + sides; ix.push(a0, b0, d0, a0, d0, c0); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 3)); g.setIndex(outward(p, ix)); g.computeVertexNormals(); return g;
}
/** Turned on a lathe: profile [[radius, height], ...], bottom to top. */
const turn = (prof, seg = 32) => { const g = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(max(r, 1e-5), y)), seg); return g; };
const box = (w, h, d, r = .003, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, min(r, w / 2.01, h / 2.01, d / 2.01));
const at = (x, y, f, rx = 0, ry = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(V(x, y, f), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(s, s, s));
/** Puts a lathe (axis y) at p so that its axis points along dir. */
const along = (p, dir) => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromUnitVectors(Y, dir.clone().normalize()), new THREE.Vector3(1, 1, 1));

// ---- the gloved hand: a distance field of fingers and palm turned into one skin. Hand frame: x along the grip outwards, y up, z back; the grip runs through the origin.
// Numbers in millimetres: [along the grip, forward, up]; the four points of a finger are knuckle, middle joint, end joint, tip.
const FINGERS = [
  { p: [[-31, -4, 33], [-33, 42, 31], [-34, 69, 18.5], [-33.5, 80, 0]], r: [11, 9.9, 9.2, 8.3] },          // the first finger rests on the brake lever
  { p: [[-10, -1, 34], [-11, 41, 27], [-11, 48, -3], [-11, 25, -18.5]], r: [11.3, 10.2, 9.6, 8.6] },
  { p: [[10.5, -3, 32.5], [9.8, 36, 25.5], [9.8, 42, -3], [9.4, 21, -18.5]], r: [10.8, 9.8, 9.2, 8.3] },
  { p: [[30, -9, 28.5], [28.8, 22, 24.5], [28.2, 31, 3], [28, 17, -15]], r: [9.8, 8.8, 8.2, 7.4] }];
const THUMB = { p: [[-20, -64, 10], [-42, -31, 10], [-50, -16, -25], [-47, 12, -28]], r: [14.5, 12, 11, 9.4] };
const PALM = [[[-13, -84, 19], [-29, -10, 30], 14, 12], [[-4, -84, 20], [-10, -8, 32], 14.5, 12.4], [[5, -84, 19], [10.5, -10, 30], 14, 11.8], [[13, -84, 17], [28, -14, 26], 13, 10.8], [[27, -64, 9], [31, -24, 12], 14, 12], [[-14, -60, 8], [-31, -27, 10], 15, 13], [[0, -60, 9], [2, -27, 13], 17, 14]];
const WRIST = [[[-9, -80, 18], [-9, -104, 16], 18.5, 19], [[9, -80, 17], [9, -104, 16], 18, 19]], CUFF = [[[-11, -100, 16], [-11, -142, 15], 20.5, 25], [[11, -100, 16], [11, -142, 15], 20.5, 25]];
function cone(a, b, r1, r2) {                                               // rounded cone between two balls, after Inigo Quilez
  const ax = a[0] / 1e3, ay = a[2] / 1e3, az = -a[1] / 1e3, bx = b[0] / 1e3 - ax, by = b[2] / 1e3 - ay, bz = -b[1] / 1e3 - az; r1 /= 1e3; r2 /= 1e3; const l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il = 1 / l2, sq = rr * rr * sign(rr);
  return (x, y, z) => { const px = x - ax, py = y - ay, pz = z - az, h = px * bx + py * by + pz * bz, k = h - l2, qx = px * l2 - bx * h, qy = py * l2 - by * h, qz = pz * l2 - bz * h, x2 = qx * qx + qy * qy + qz * qz, y2 = h * h * l2, z2 = k * k * l2, w = sq * x2; return sign(k) * a2 * z2 > w ? sqrt(x2 + z2) * il - r2 : sign(h) * a2 * y2 < w ? sqrt(x2 + y2) * il - r1 : (sqrt(x2 * a2 * il) + h * rr) * il - r1; };
}
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; }, smax = (a, b, k) => -smin(-a, -b, k);
function hand(res) {
  const chain = f => [0, 1, 2].map(i => cone(f.p[i], f.p[i + 1], f.r[i], f.r[i + 1])), fs = FINGERS.map(chain), th = chain(THUMB), palm = PALM.map(c => cone(...c)), wr = WRIST.map(c => cone(...c)), cf = CUFF.map(c => cone(...c));
  const many = (l, k, x, y, z) => { let d = l[0](x, y, z); for (let i = 1; i < l.length; i++) d = smin(d, l[i](x, y, z), k); return d; }, dp = (x, y, z) => smin(many(palm, .012, x, y, z), many(wr, .012, x, y, z), .016);
  const dist = (x, y, z) => { const P = dp(x, y, z); let d = smin(P, many(th, .005, x, y, z), .013); for (const f of fs) d = smin(d, smin(P, many(f, .0045, x, y, z), .008), .0011); d = min(d, many(cf, .012, x, y, z)); d = smax(d, GRIP_R - .0004 - hypot(y, z), .0016); return max(d, z - .138); };
  const scene = (x, y, z) => min(dist(x, y, z), hypot(y, z) - GRIP_R);     // with the grip, to know where it is dark
  // surface nets on a grid; whole blocks far from the skin are skipped
  const lo = [-.078, -.046, -.098], n = [.140, .104, .240].map(v => (Math.ceil(v / res / 8) + 1) * 8), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), live = [], half = res * 2;                       // blocks of four
  for (let c = 0; c < nz; c += 4) for (let b = 0; b < ny; b += 4) for (let a = 0; a < nx; a += 4) { const d = dist(lo[0] + a * res + half, lo[1] + b * res + half, lo[2] + c * res + half), on = abs(d) < res * 4.4; if (on) live.push(a, b, c); for (let k = c; k < c + 4; k++) for (let j = b; j < b + 4; j++) for (let i = a, o = (k * ny + j) * nx + a; i < a + 4; i++, o++) F[o] = on ? dist(lo[0] + i * res, lo[1] + j * res, lo[2] + k * res) : d; }
  const id = new Int32Array(F.length).fill(-1), pos = [], cells = [];
  for (let l = 0; l < live.length; l += 3) for (let k = live[l + 2]; k < min(live[l + 2] + 4, nz - 1); k++) for (let j = live[l + 1]; j < min(live[l + 1] + 4, ny - 1); j++) for (let i = live[l]; i < min(live[l] + 4, nx - 1); i++) {
    const o = (k * ny + j) * nx + i; let sx = 0, sy = 0, sz = 0, m = 0;
    for (let e = 0; e < 12; e++) { const ax = e >> 2, u = e & 1, v = e >> 1 & 1, c = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0], q = o + c[0] + c[1] * nx + c[2] * nx * ny, w = q + (ax === 0 ? 1 : ax === 1 ? nx : nx * ny), A = F[q], B = F[w]; if (A < 0 === B < 0) continue; const t = A / (A - B); sx += c[0] + (ax === 0 ? t : 0); sy += c[1] + (ax === 1 ? t : 0); sz += c[2] + (ax === 2 ? t : 0); m++; }
    if (m) { id[o] = pos.length / 3; cells.push(o); pos.push(lo[0] + (i + sx / m) * res, lo[1] + (j + sy / m) * res, lo[2] + (k + sz / m) * res); }
  }
  const ix = [], quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? ix.push(a, b, c, a, c, d) : ix.push(a, c, b, a, d, c); }, sx = 1, sy = nx, sz = nx * ny;
  for (const o of cells) { const s = F[o] < 0; if (s !== F[o + sx] < 0) quad(id[o], id[o - sy], id[o - sy - sz], id[o - sz], !s); if (s !== F[o + sy] < 0) quad(id[o], id[o - sz], id[o - sz - sx], id[o - sx], !s); if (s !== F[o + sz] < 0) quad(id[o], id[o - sx], id[o - sx - sy], id[o - sy], !s); }
  // Fingers and thumb keep every point. The palm, wrist and cuff get by with one in four, and what lies against the grip is never seen.
  { const seen = new Map(), to = new Int32Array(cells.length), at3 = [], sum = [], from = []; for (let q = 0; q < cells.length; q++) { const o = cells[q], x = pos[q * 3], z = pos[q * 3 + 2], i = o % nx, j = (o / nx | 0) % ny, k = o / nx / ny | 0, key = z < .006 || x < -.026 && z < .055 ? o : -1 - ((k >> 1) * ny + (j >> 1)) * nx - (i >> 1); let m = seen.get(key); if (m === undefined) { seen.set(key, m = from.length); from.push(o); sum.push(0); at3.push(0, 0, 0); } to[q] = m; sum[m]++; for (let e = 0; e < 3; e++) at3[m * 3 + e] += pos[q * 3 + e]; }
    const buried = m => hypot(at3[m * 3 + 1], at3[m * 3 + 2]) / sum[m] < GRIP_R - .0001, place = new Int32Array(from.length).fill(-1), old = ix.splice(0); pos.length = cells.length = 0;
    for (let i = 0; i < old.length; i += 3) { const T = [to[old[i]], to[old[i + 1]], to[old[i + 2]]]; if (T[0] === T[1] || T[1] === T[2] || T[0] === T[2] || T.every(buried)) continue; for (const m of T) { if (place[m] < 0) { place[m] = cells.length; cells.push(from[m]); pos.push(at3[m * 3] / sum[m], at3[m * 3 + 1] / sum[m], at3[m * 3 + 2] / sum[m]); } ix.push(place[m]); } } }
  // what each point of the skin is: colour, seams, creases, and which bone moves it
  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3), aM = new Float32Array(N * 4), aS = new Float32Array(N * 3), bi = new Uint16Array(N * 4), bw = new Float32Array(N * 4), base = new THREE.Color(0x635f59), worn = new THREE.Color(0x85817a), deep = new THREE.Color(0x2a2b2d), cuffC = new THREE.Color(0x1f2022), C = new THREE.Color(), all = [...FINGERS, THUMB], sk = [...fs, th], e = .0006;
  for (let q = 0; q < N; q++) {
    let x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2], gx = 0, gy = 0, gz = 0;
    { const o = cells[q], a = nx, b = nx * ny, f = i => F[o + i], X = f(1) + f(1 + a) + f(1 + b) + f(1 + a + b) - f(0) - f(a) - f(b) - f(a + b), Y1 = f(a) + f(1 + a) + f(a + b) + f(1 + a + b) - f(0) - f(1) - f(b) - f(1 + b), Z1 = f(b) + f(1 + b) + f(a + b) + f(1 + a + b) - f(0) - f(1) - f(a) - f(1 + a), l = clamp(dist(x, y, z), -res, res) / (hypot(X, Y1, Z1) || 1); x -= X * l; y -= Y1 * l; z -= Z1 * l; }      // onto the true surface: the grid already knows which way that is
    { gx = dist(x + e, y, z) - dist(x - e, y, z); gy = dist(x, y + e, z) - dist(x, y - e, z); gz = dist(x, y, z + e) - dist(x, y, z - e); const l = 1 / (hypot(gx, gy, gz) || 1); gx *= l; gy *= l; gz *= l; }
    pos[q * 3] = x; pos[q * 3 + 1] = y; pos[q * 3 + 2] = z; nor.set([gx, gy, gz], q * 3);
    let dark = 0; for (const [h, w] of [[.0025, .5], [.006, .32], [.014, .18]]) dark += w * clamp((h - scene(x + gx * h, y + gy * h, z + gz * h)) / h, 0, 1); const ao = clamp(1 - dark * 1.15, .08, 1);
    const P = dp(x, y, z), cuff = many(cf, .012, x, y, z) < P - .0002 && z > .098; let fi = -1, best = 1e9; for (let i = 0; i < 5; i++) { const d = many(sk[i], .005, x, y, z); if (d < best) { best = d; fi = i; } }
    const onFinger = clamp(.5 + (P - best) / .009, 0, 1), up = step01(.1, .75, gy), wrist = step01(.082, .104, z); let seam = 9, run = 0, crease = 9, joint = 0;
    { const f = all[fi].p, mm = [x * 1e3, -z * 1e3, y * 1e3]; let bd = 1e9, s0 = 0;                                // walk along the finger to the nearest bone
      for (let i = 0; i < 3; i++) { const a = f[i], b = f[i + 1], dx = b[0] - a[0], df = b[1] - a[1], du = b[2] - a[2], L = hypot(dx, df, du), t = clamp(((mm[0] - a[0]) * dx + (mm[1] - a[1]) * df + (mm[2] - a[2]) * du) / L / L, i ? 0 : -.5, i < 2 ? 1 : 1.5), ox = mm[0] - a[0] - dx * t, of = mm[1] - a[1] - df * t, ou = mm[2] - a[2] - du * t, dd = hypot(ox, of, ou);
        if (dd < bd) { bd = dd; const back = (of * -du + ou * df) / hypot(df, du), side = hypot(ox, (of * df + ou * du) / hypot(df, du) * 0), ang = atan2(side, back); if (onFinger > .35) { seam = (ang - 1.12) * dd; run = s0 + t * L; } joint = i + t; crease = min(t * L < 0 ? 9 : t * L, 99); if (i < 2 && (1 - t) * L < crease) crease = -(1 - t) * L; } s0 += L; } }
    if (onFinger <= .35) { crease = (z * 1e3 - 88) * .8; if (gy > .25 && z > .004 && z < .07) for (const u of [-20.5, 0, 20]) { const k = (z * 1e3) / 90, c = u * (1 - k * .45) - 1, d = x * 1e3 - c; if (abs(d) < abs(seam)) { seam = d; run = z * 1e3; } } }
    if (cuff) { seam = 131 - z * 1e3; run = x * 1e3; crease = 9; }
    aS.set([clamp(seam, -9, 9) / 1e3, run / 1e3, clamp(crease, -9, 9) / 1e3], q * 3);
    const hump = onFinger > .3 ? exp(-((joint - floor(joint + .5)) ** 2) * 26) * (joint < 2.4 ? 1 : 0) : exp(-((z - .006) ** 2) / 1.6e-4), under = 1 - step01(-.25, .2, gy + (fi < 4 ? gz * -.35 : 0));
    C.copy(base).lerp(worn, hump * up * .6).lerp(deep, under * .35); if (cuff) C.copy(cuffC); col.set([C.r, C.g, C.b], q * 3); aM.set([cuff ? .7 : mix(.66, .5, hump * up), 0, KIND.leather, ao], q * 4);
    // bones: 0 hand, 1 and 2 first finger, 3 and 4 thumb, 5 wrist
    if (wrist > 0) { bi.set([0, 5], q * 4); bw.set([1 - wrist, wrist], q * 4); } else if (fi === 0 || fi === 4) { const b = fi === 0 ? 1 : 3, on = step01(.2, .95, onFinger) * (fi === 0 ? step01(0, .25, joint) : step01(.7, 1.15, joint)), tip = step01(fi === 0 ? .82 : 1.82, fi === 0 ? 1.18 : 2.18, joint); bi.set([0, b, b + 1], q * 4); bw.set([1 - on, on * (1 - tip), on * tip], q * 4); } else bw[q * 4] = 1;
  }
  return { pos: new Float32Array(pos), nor, col, aM, aS, bi, bw, ix };
}
function handGeometry(h, left) {
  const g = new THREE.BufferGeometry(), f = left ? -1 : 1, pos = h.pos.slice(), nor = h.nor.slice(), ix = h.ix.slice(); if (left) { for (let i = 0; i < pos.length; i += 3) { pos[i] *= f; nor[i] *= f; } for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } }
  const A = (n, a, k) => g.setAttribute(n, new THREE.BufferAttribute(a, k)); A('position', pos, 3); A('normal', nor, 3); A('color', h.col, 3); A('aM', h.aM, 4); A('aS', h.aS, 3); A('skinIndex', h.bi, 4); A('skinWeight', h.bw, 4); g.setIndex(ix); return g;
}
const HAND = new THREE.Matrix4().makeBasis(GA, GU, GZ).setPosition(GRIP), onGrip = (s, f, u) => new THREE.Vector3(s, u, -f).applyMatrix4(HAND);   // metres along the right grip, forward, up

// ---- one material for bike, hands and rider. It has its own small sharp sun shadow (fingers on the grip, cables on the basket) and sky shadow; the city's big shadow map is only asked about the buildings.
function skin(ctx, self) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), n = ctx.phone ? 6 : 12;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, self);
    s.vertexShader = 'attribute vec4 aM; attribute vec3 aS; varying vec4 vM; varying vec3 vS, vRest, vWp; uniform vec3 uSunDir;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = aM; vS = aS; vRest = position;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.)).xyz;')
      .replace('#include <shadowmap_vertex>', THREE.ShaderChunk.shadowmap_vertex.replace('vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 )', 'vec4( uSunDir * 2.4, 0. )'));   // look past the rider's own coarse shadow
    s.fragmentShader = `varying vec4 vM; varying vec3 vS, vRest, vWp; uniform sampler2DShadow uSelf; uniform sampler2D uTop, uFolds; uniform mat4 uSelfM, uTopM; uniform vec4 uSize;
      float n3h(vec3 p) { p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
      float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0, 1); return mix(mix(mix(n3h(i), n3h(i + e.yxx), f.x), mix(n3h(i + e.xyx), n3h(i + e.yyx), f.x), f.y), mix(mix(n3h(i + e.xxy), n3h(i + e.yxy), f.x), mix(n3h(i + e.xyy), n3h(i + e.yyy), f.x), f.y), f.z); }
      float line(float d, float w, float px) { float v = max(w, px * .8); return exp(-d * d / (v * v)) * w / v; }                  // stays soft when it gets thinner than a pixel
      float relief(int k, vec3 s, vec3 p, float px) {                                                                            // height of the pattern, metres
        float fine = smoothstep(.0022, .0008, px);
        if (k == 1) return .0007 * smoothstep(-.3, .3, sin(s.x * 1571.)) * smoothstep(.004, .0015, px) + .0003 * sin(s.y * 1500. + s.x * 900.) * fine;
        if (k == 2) { float w = (n3(p * 330.) - .5) * .0016, a = abs(s.x), c = s.z + w; return .0011 * n3(p * 120.) + .00035 * n3(p * 420.) * fine - .0011 * line(s.x, .0008, px) + .0005 * line(a - .0019, .0009, px) - .0008 * (line(c, .0007, px) + .7 * line(c - .0031, .0006, px) + .6 * line(c + .0029, .0006, px)); }
        if (k == 3) return .0011 * n3(p * vec3(46., 60., 46.)) + .00025 * n3(p * 700.) * fine;
        if (k == 4) { float a = abs(s.y); return a < .017 ? -.0016 * (line(a - .0035, .0011, px) + smoothstep(.55, .75, abs(fract(s.x / .019 + a * 34.) * 2. - 1.)) * smoothstep(.006, .008, a)) * smoothstep(.007, .002, px) : 0.; }
        if (k == 5) return .0009 * n3(p * vec3(60., 30., 60.)) + .0003 * sin((s.x * .4 + s.y) * 3000.) * smoothstep(.0009, .0003, px);
        if (k == 6) return .0012 * sin(s.x * 377.) * smoothstep(.004, .0014, px);
        if (k > 6 && k < 10) return .00022 * n3(p * 800.) * fine + (k == 9 ? .0011 : .0006) * n3(p * vec3(90., 50., 90.)) - .0010 * line(s.z, .0011, px) + .0004 * (line(abs(s.z) - .0040, .0014, px));
        return 0.; }
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      float selfSun(vec3 n) { vec3 c = (uSelfM * vec4(vWp + n * .004, 1.)).xyz * .5 + .5; if (any(greaterThan(abs(c - .5), vec3(.5)))) return 1.; float a = ign(gl_FragCoord.xy) * 6.2832, o = 0.; c.z -= .0006;
        ${[0, 1, 2, 3, 4].map(i => `o += texture(uSelf, vec3(c.xy + vec2(cos(a + ${(i * 2.39996).toFixed(4)}), sin(a + ${(i * 2.39996).toFixed(4)})) * uSize.x * ${sqrt((i + .5) / 5).toFixed(4)}, c.z));`).join(' ')} return o * .2; }
      float selfSky(vec3 n) { vec3 c = (uTopM * vec4(vWp + n * .005, 1.)).xyz * .5 + .5; if (any(greaterThan(abs(c.xy - .5), vec2(.49)))) return 1.; float a = ign(gl_FragCoord.yx + 7.) * 1.9, o = 0.;
        for (int i = 0; i < ${n}; i++) { float q = (float(i) + .5) / ${n}., r = mix(.006, .13, q * q), t = a + float(i) * 2.39996, h = (c.z - textureLod(uTop, c.xy + vec2(cos(t), sin(t)) * r * uSize.y, 0.).r) * uSize.z; o += smoothstep(.35, 1.5, h / r); } return 1. - .82 * o / ${n}.; }
      int kind; float rl, pxl; vec4 fd; vec3 vC; vec2 cut;\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        kind = int(vM.z + .5); pxl = length(fwidth(vRest)) * .7; float wear = n3(vRest * 38.); fd = vec4(.5, .5, .7, .5); if (kind > 6 && kind < 10) fd = texture2D(uFolds, vS.xy); cut = kind == 2 ? step(vec2(pxl * 2.), fwidth(vS.xz)) : vec2(0.); vC = vec3(mix(vS.x, .009, cut.x), vS.y, mix(vS.z, .009, cut.y));      // a leap from one finger's seams to the next one's is no seam
        if (kind == 2) { float st = step(.38, fract(vC.y / .0032)) * line(abs(vC.x) - .0021, .0006, pxl) * smoothstep(.0024, .0012, pxl); diffuseColor.rgb *= mix(.78, 1.16, wear) * (1. - .55 * line(vC.x, .0009, pxl)) * (1. - .3 * line(vC.z, .001, pxl)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.68, .66, .6), st * .85); }
        else if (kind == 3) diffuseColor.rgb *= mix(.82, 1.12, wear);
        else if (kind == 7) { diffuseColor.rgb *= mix(.93, 1.07, wear) * (1. - .5 * line(vS.z, .0011, pxl)); }
        else if (kind == 8) { float worn = smoothstep(.45, .8, fd.a) * .55 + smoothstep(.35, .8, n3(vRest * vec3(9., 6., 9.) + 3.)) * .45; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.062, .072, .092), worn * .7) * mix(.86, 1.12, wear) * (1. - .45 * line(vS.z, .0011, pxl)); float st = step(.4, fract(dot(vRest, vec3(1.)) / .0046)) * line(abs(vS.z) - .0040, .0007, pxl) * smoothstep(.003, .0014, pxl); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .10, .07), st * .8); }
        else if (kind == 9) diffuseColor.rgb *= mix(.84, 1.10, wear) * mix(.92, 1.08, n3(vRest * 9.)); else if (kind == 10) diffuseColor.rgb *= .82 + .18 * smoothstep(.0016, .0006, pxl) * step(.2, fract(vRest.x * 900. + vRest.y * 500.));
        else if (kind == 11) { vec2 q = vec2(vS.y * 7., vS.x * 150.), f = fwidth(q); float ink = step(.08, fract(q.x)) * step(.42, fract(q.y)) * step(.22, n3h(vec3(floor(q.x * 26.), floor(q.y), 3.))); ink = mix(ink, .4, clamp(f.y * 1.6, 0., 1.)); float pic = step(.78, n3h(vec3(floor(q.x), floor(vS.x * 14.), 1.))); diffuseColor.rgb *= 1. - mix(ink * .55, .45 + .2 * wear, pic); } else if (kind == 5) diffuseColor.rgb *= mix(.7, 1.25, wear) * (1. + .35 * smoothstep(.012, .004, abs(vS.x - .5))); else if (kind == 4 || kind == 1) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .11, .1), smoothstep(.45, .9, wear) * .35);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vM.x + (n3(vRest * 90.) - .5) * .1, .06, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.y;')
      .replace('#include <normal_fragment_maps>', `if (kind > 0) { vec3 px = dFdx(vRest), py = dFdy(vRest), sx = dFdx(vS), sy = dFdy(vS); if (length(sx) + length(sy) > pxl * 14.) { sx = sy = vec3(0.); } sx.xz *= 1. - cut; sy.xz *= 1. - cut;
          float h = relief(kind, vC, vRest, pxl), hx = relief(kind, vC + sx, vRest + px, pxl) - h, hy = relief(kind, vC + sy, vRest + py, pxl) - h; vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1); vec3 g = sign(dt) * (hx * r1 + hy * r2); vec3 bumped = normalize(abs(dt) * normal - g);
          if (kind > 6 && kind < 10) { vec2 a = dFdx(vS.xy), b = dFdy(vS.xy); vec3 T = r1 * a.x + r2 * b.x, B = r1 * a.y + r2 * b.y; T *= inversesqrt(max(dot(T, T), 1e-20)); B *= inversesqrt(max(dot(B, B), 1e-20)); vec2 sl = (fd.xy - .50196) * (kind == 9 ? 2.4 : 3.6); bumped = normalize(bumped - T * sl.x - B * sl.y); } normal = bumped; }`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= selfSun(wn);'))
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nvec3 wn = normalize((vec4(nonPerturbedNormal, 0.) * viewMatrix).xyz);')
      .replace('#include <aomap_fragment>', `float am = vM.w * selfSky(wn) * mix(.30, 1.06, smoothstep(.10, .78, fd.z)); reflectedLight.directDiffuse *= mix(.72, 1.03, smoothstep(.1, .72, fd.z)); reflectedLight.indirectDiffuse *= am; reflectedLight.indirectSpecular *= mix(am, 1., .15); reflectedLight.directDiffuse *= mix(1., vM.w, .45);
        if (kind == 3 || kind > 4 && kind < 10) reflectedLight.indirectDiffuse *= 1. + .5 * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
        #include <aomap_fragment>`);
  };
  m.customProgramCacheKey = () => 'bike' + n; return cityLight(m, ctx.W, { fade: 1e6 });
}

// ---- the bike, part by part
function wheelGeometry(k, front) {
  const R = WHEEL, w = .021, c = R - w, ring = new THREE.Matrix4().makeRotationZ(-PI / 2);
  k.add(sheet(120, 14, (u, v) => { const a = -u * 2 * PI, b = v * 2 * PI, r = c + cos(b) * w; return [sin(b) * w, r * cos(a), r * sin(a)]; }, true, true).applyMatrix4(new THREE.Matrix4()), LOOKS.tyre);
  { const S = k.s, n = 120 * 14, o = S.length - n * 3; for (let j = 0; j < 14; j++) for (let i = 0; i < 120; i++) { const q = o + (j * 120 + i) * 3, b = (j / 14 + .5) % 1 - .5; S[q] = i / 120 * 2 * PI * R; S[q + 1] = b * 2 * PI * w; } }   // pattern runs round the tread, 0 in the middle
  for (const s of [-1, 1]) k.add(sheet(96, 2, (u, v) => { const a = -u * 2 * PI * s, b = (1.72 + v * .42), r = c + cos(b) * (w + .0004); return [s * sin(b) * (w + .0004), r * cos(a), r * sin(a)]; }, true, false), 'stripe');
  k.add(turn([[c - .012, -.0115], [c - .004, -.0125], [c - .006, -.006], [c - .02, -.0045], [c - .026, 0], [c - .02, .0045], [c - .006, .006], [c - .004, .0125], [c - .012, .0115], [c - .029, .004], [c - .031, 0], [c - .029, -.004], [c - .012, -.0115]], 72), 'satin', ring);
  const hub = front ? .036 : .03; k.add(turn([[.006, -.052], [.009, -.05], [.009, -.036], [hub, -.032], [hub + .003, -.03], [hub, -.027], [hub - .004, -.02], [hub - .004, .02], [hub, .027], [hub + .003, .03], [hub, .032], [.009, .036], [.009, .05], [.006, .052]], 24), 'satin', ring);
  for (let i = 0; i < 28; i++) { const a = i / 28 * 2 * PI, s = i % 2 ? 1 : -1, b = a + (i % 4 < 2 ? 1 : -1) * .95; k.add(tube([new THREE.Vector3(s * .029, cos(b) * hub, sin(b) * hub), new THREE.Vector3(s * .003, cos(a) * (c - .026), sin(a) * (c - .026))], .0011, { seg: 1, sides: 4, dome: 0 }), 'silver'); }
  k.add(tube([new THREE.Vector3(0, c - .028, 0), new THREE.Vector3(0, c - .066, 0)], .0032, { seg: 1, sides: 6 }), 'dark');
  for (const a of [1.2, 1.2 + PI]) k.add(box(.006, .032, .075, .002, 1), 'amber', new THREE.Matrix4().makeRotationX(a).multiply(at(0, .2, 0)));
}
/** A mudguard: a thin curved shell round the wheel from angle a0 to a1 (0 = top, positive = forward). */
function guard(R, a0, a1, w, look, k, y, f) {
  const P = []; for (let i = 0; i <= 10; i++) { const t = i / 10 * 2 - 1; P.push([t * w, R - .012 * t * t - .006 * t ** 6]); } for (let i = 10; i >= 0; i--) { const t = i / 10 * 2 - 1; P.push([t * (w - .0015), R - .002 - .012 * t * t - .006 * t ** 6]); }
  k.add(sheet(P.length, 48, (u, v) => { const [x, r] = P[Math.round(u * P.length) % P.length], a = mix(a0, a1, v), e = 1 - .35 * step01(.95, 1, abs(v * 2 - 1)); return [-x * e, y + r * cos(a), -(f + r * sin(a))]; }, true, false), look);
}
function steering(k) {
  // bars, polished; grips; brake perches; the clamp and stem
  const half = [V(.03, 1.135, .755), V(.055, 1.1365, .755), V(.09, 1.1465, .7535), V(.12, 1.1605, .7475), onGrip(-.12, 0, 0), onGrip(-.05, 0, 0), onGrip(.066, 0, 0)];
  k.both(tube(half, t => .0111 + .0016 * step01(.18, .02, t), { seg: 40, sides: 16 }), 'silver').add(tube([V(-.05, 1.135, .755), V(.05, 1.135, .755)], .0128, { seg: 2, sides: 18 }), 'silver');
  const G = q => HAND.clone().multiply(new THREE.Matrix4().makeRotationZ(-PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, q, 0));     // lathe axis along the grip, outwards
  const prof = [[.0113, -.067], [.0195, -.067], [.0203, -.0655], [.0203, -.063], [.0195, -.0615], [GRIP_R, -.0605]]; for (let i = 1; i < 5; i++) prof.push([GRIP_R, -.0605 + i * .0245]); prof.push([GRIP_R, .062], [.0188, .063], [.0192, .0655], [.018, .0685], [.012, .07], [0, .0705]);
  { const g = turn(prof, 28), P = g.attributes.position, s = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { s[i * 3] = P.getY(i); s[i * 3 + 1] = atan2(P.getZ(i), P.getX(i)) * GRIP_R; } g.setAttribute('aS', new THREE.BufferAttribute(s, 3)); k.both(g, 'rubber', G(0)); }
  for (const s of [1, -1]) {
    const M = s > 0 ? new THREE.Matrix4() : new THREE.Matrix4().makeScale(-1, 1, 1), g = (a, f, u) => onGrip(a, f, u), A = (geo, look, m = new THREE.Matrix4()) => k.add(geo, look, M.clone().multiply(m));
    A(turn([[.0112, -.008], [.0165, -.008], [.0172, -.0065], [.0172, .0065], [.0165, .008], [.0112, .008]], 24), 'dark', G(-.124));                     // brake clamp and its arm to the lever
    A(tube([g(-.124, .008, -.002), g(-.122, .022, -.002), g(-.112, .031, -.002)], t => mix(.0085, .0095, t), { flat: .8, up: GU, seg: 8 }), 'dark'); A(tube([g(-.112, .031, -.010), g(-.112, .031, .008)], .0062, { seg: 1, sides: 12 }), 'satin'); A(tube([g(-.112, .031, .0075), g(-.112, .031, .0115)], .0038, { seg: 1, sides: 6, dome: .2 }), 'silver');
    A(tube([g(-.128, .017, -.002), g(-.148, .022, -.001)], .0055, { seg: 2, sides: 10, dome: .2 }), 'silver');                                          // cable adjuster
    if (s > 0) {                                                                                                                                        // twist shifter with its little numbers
      A(turn([[.0112, -.019], [.0185, -.019], [.0196, -.017], [.0196, -.002], [.0182, 0], [.0182, .017], [.0172, .019], [.0112, .019]], 28), 'dark', G(-.089)); for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * PI; A(new THREE.BoxGeometry(.015, .0022, .0026), 'matt', HAND.clone().multiply(new THREE.Matrix4().makeTranslation(-.0805, cos(a) * .0184, sin(a) * .0184)).multiply(new THREE.Matrix4().makeRotationX(a))); }
      for (let i = 0; i < 3; i++) { const a = .62 + (i - 1) * .34; A(box(.0075, .0008, .0016, .0003, 1), i ? 'white' : 'amber', HAND.clone().multiply(new THREE.Matrix4().makeTranslation(-.0985, cos(a) * .0197, sin(a) * .0197)).multiply(new THREE.Matrix4().makeRotationX(a))); }
    }
  }
  // housings: right brake to the front wheel, left brake and gears to the frame
  const o = (s, a, f, u) => { const p = onGrip(a, f, u); p.x *= s; return p; }, c = (pts, r = .0026) => k.add(tube(pts, r, { seg: 32, sides: 6 }), 'cable');
  c([o(1, -.145, .022, -.001), o(1, -.185, .05, .012), V(.052, 1.135, .872), V(.012, 1.04, .90), V(-.012, .90, .885), V(-.02, .765, .892)]); c([o(-1, -.145, .022, -.001), o(-1, -.19, .055, .014), V(-.03, 1.128, .868), V(.016, 1.035, .86), V(.03, .95, .81)]); c([o(1, -.106, -.012, -.012), o(1, -.15, .012, -.026), V(.07, 1.085, .81), V(.024, 1.0, .825), V(.032, .92, .80)], .0024);
  k.add(tube([V(0, .97, .771), V(0, 1.06, .738), V(0, 1.092, .7265)], .0145, { seg: 8, sides: 20 }), 'silver').add(tube([V(0, 1.088, .722), V(0, 1.112, .728), V(0, 1.132, .752)], t => mix(.0165, .0175, t), { seg: 14, sides: 20, flat: .92 }), 'silver');
  k.add(turn([[0, -.026], [.019, -.026], [.0212, -.024], [.0212, .024], [.019, .026], [0, .026]], 28), 'silver', along(V(0, 1.135, .755), X)); for (const x of [-.016, .016]) for (const u of [-.013, .013]) k.add(turn([[0, 0], [.0042, 0], [.0042, .0035], [.003, .0045], [0, .0045]], 10), 'dark', along(V(x, 1.135 + u, .755 + .0165), V(0, 0, 1)));
  k.add(turn([[.0135, 0], [.021, .001], [.0225, .006], [.0225, .013], [.019, .017], [.0148, .019]], 24), 'satin', along(V(0, 1.004, .7585), AXIS));
  // fork, lamp, mudguard with its stays
  k.add(tube([V(-.05, .722, .868), V(-.03, .748, .853), V(0, .756, .85), V(.03, .748, .853), V(.05, .722, .868)], .0165, { seg: 20, sides: 14 }), 'paint'); k.both(tube([V(.05, .73, .864), V(.054, .6, .912), V(.054, .45, .975), V(.053, .345, FRONT)], t => mix(.0155, .0095, t), { seg: 16, sides: 12 }), 'paint'); k.both(turn([[0, 0], [.0095, 0], [.0095, .006], [.006, .010], [0, .0105]], 12), 'silver', along(V(.056, WHEEL, FRONT), X));
  guard(.371, -1.75, .62, .031, LOOKS.paint, k, WHEEL, FRONT); for (const s of [1, -1]) for (const a of [-1.45, .5]) k.add(tube([V(s * .05, WHEEL + .004, FRONT), V(s * .036, WHEEL + .36 * cos(a), FRONT + .36 * sin(a))], .0021, { seg: 1, sides: 6 }), 'silver');
  // the carrier: a tray of round steel bars with a wooden-free, plain hire-bike look
  const hoop = (y, x, f0, f1, r, look) => { const e = .035, P = []; for (const [cx, cf, a] of [[x - e, f1 - e, 0], [x - e, f0 + e, 1], [-x + e, f0 + e, 2], [-x + e, f1 - e, 3]]) for (let i = 0; i <= 3; i++) { const q = PI / 2 * (1 - a) - i / 3 * PI / 2; P.push(V(cx + cos(q) * e, y, cf + sin(q) * e)); } P.push(P[0].clone()); k.add(tube(P, r, { seg: 80, sides: 7, dome: 0 }), look); };
  hoop(.80, .155, .965, 1.33, .0058, 'matt'); hoop(.90, .175, .945, 1.36, .0062, 'matt'); for (const x of [-.115, -.077, -.038, 0, .038, .077, .115]) k.add(tube([V(x, .80, .967), V(x, .80, 1.328)], .0034, { seg: 1, sides: 7, dome: 0 }), 'matt');
  for (const s of [-1, 1]) for (const f of [1.0, 1.10, 1.20, 1.295]) k.add(tube([V(s * .155, .80, f), V(s * .175, .90, f + (f - 1.15) * .06)], .0034, { seg: 1, sides: 7, dome: 0 }), 'matt'); for (const x of [-.10, -.05, 0, .05, .10]) for (const [a, b] of [[1.33, 1.36], [.965, .945]]) k.add(tube([V(x, .80, a), V(x * 1.1, .90, b)], .0034, { seg: 1, sides: 7, dome: 0 }), 'matt');
  k.both(tube([V(.115, .80, 1.12), V(.072, .62, 1.08), V(.058, WHEEL + .02, FRONT)], .0052, { seg: 12, sides: 8 }), 'matt'); k.add(tube([V(0, .80, .98), V(0, .785, .91), V(0, .775, .872)], .009, { seg: 8, sides: 10, flat: .5 }), 'matt');
  k.add(turn([[0, -.034], [.016, -.032], [.026, -.02], [.030, 0], [.031, .010], [.0285, .012]], 24), 'dark', along(V(0, .835, 1.385), V(0, -.06, 1))).add(turn([[.0285, 0], [.02, .004], [0, .006]], 24), 'lens', along(V(0, .8343, 1.397), V(0, -.06, 1))); k.add(tube([V(0, .835, 1.37), V(0, .80, 1.335)], .006, { seg: 1, sides: 8 }), 'dark');
  // case of the speedometer, on two short arms
  const D = DISPLAY; k.add(box(.094, .066, .017, .007, 4), 'dark', D).add(box(.082, .054, .0012, .0006, 1), { c: 0x050607, r: .16 }, D.clone().multiply(at(0, 0, -.0086))); for (const s of [-1, 1]) { k.add(tube([V(s * .038, 1.139, .756), V(s * .036, 1.158, .757), V(s * .03, 1.169, .757)], .0052, { seg: 6, sides: 10, flat: .6 }), 'dark'); k.add(turn([[.0122, -.005], [.0165, -.0045], [.0165, .0045], [.0122, .005]], 18), 'dark', along(V(s * .038, 1.135, .755), X)); }
  for (const s of [-1, 1]) k.add(box(.013, .0045, .004, .0015, 2), 'matt', D.clone().multiply(at(s * .022, -.0297, -.0088)));
  // the bell: a brass dome over a black foot; its little hammer is a part of its own
  const f = BELL.clone(); k.add(turn([[0, -.0235], [.011, -.023], [.012, -.018], [.0085, -.014], [.0085, -.004], [0, -.003]], 20), 'dark', f); const dome = [[.0245, -.0075], [.0258, -.0078], [.0262, -.0066], [.0256, -.0052], [.0250, -.0020]]; for (let i = 0; i <= 14; i++) { const a = i / 14 * PI / 2; dome.push([.0248 * cos(a) ** .85, -.001 + .0168 * sin(a) ** 1.1]); } k.add(turn(dome, 48), 'brass', f);
  k.add(turn([[0, .0155], [.0052, .0156], [.0056, .0172], [.0046, .0192], [.002, .0202], [0, .0204]], 16), 'brass', f); k.add(turn([[.0112, -.0055], [.0158, -.0052], [.0158, .0052], [.0112, .0055]], 22), 'dark', new THREE.Matrix4().makeScale(-1, 1, 1).multiply(G(-.098)));
}
const DISPLAY = at(0, 1.181, .762, -48 * PI / 180);                          // its face (local +z) looks up at the rider
const BELL = (() => { const p = onGrip(-.098, .006, .037), n = new THREE.Vector3(0, .93, .30).normalize(); p.x *= -1; return along(p, n); })();
/** Chainring, with holes to look through, and its bolts. */
function chainring(k) { k.add(turn([[.074, .0], [.080, .0], [.086, .001], [.086, .003], [.080, .004], [.074, .004], [.074, 0]], 44), 'satin', along(new THREE.Vector3(.0445, 0, 0), X)); for (let i = 0; i < 5; i++) { const a = i / 5 * 2 * PI; k.add(tube([new THREE.Vector3(.0465, 0, 0), new THREE.Vector3(.0465, cos(a) * .077, sin(a) * .077)], t => mix(.011, .0065, t), { seg: 3, sides: 8, flat: .35, up: X }), 'satin'); k.add(turn([[0, 0], [.004, 0], [.004, .003], [0, .0035]], 8), 'silver', along(new THREE.Vector3(.049, cos(a) * .074, sin(a) * .074), X)); } }
function frame(k) {
  k.add(tube([V(0, .775, .842), V(0, 1.0, .760)], .0235, { seg: 2, sides: 20, dome: .15 }), 'paint'); for (const [y, e] of [[.772, -1], [1.0, 1]]) k.add(turn([[0, 0], [.0255, 0], [.0262, .003], [.0255, .010], [.018, .012]], 22), 'satin', along(V(0, y, .7600 + (1 - y) / 2.747), AXIS.clone().multiplyScalar(e)));
  k.add(tube([V(0, .885, .80), V(0, .75, .755), V(0, .54, .64), V(0, .37, .49), BB], t => mix(.027, .031, t), { seg: 40, sides: 18, flat: .85, up: X }), 'paint').add(tube([BB, V(0, .56, .235), V(0, .775, .127)], .0185, { seg: 10, sides: 16 }), 'paint').add(tube([V(0, .75, .139), V(0, .845, .093)], .0135, { seg: 2, sides: 14 }), 'silver');
  k.add(tube([V(0, .52, .635), V(0, .50, .45), V(0, .52, .262)], .0135, { seg: 20, sides: 12 }), 'paint'); k.both(tube([V(.03, .29, .37), V(.052, .30, .2), V(.062, WHEEL, REAR)], .0105, { seg: 14, sides: 10 }), 'paint').both(tube([V(.02, .74, .145), V(.05, .62, .06), V(.062, WHEEL, REAR)], .0085, { seg: 14, sides: 10 }), 'paint');
  k.add(turn([[0, -.036], [.022, -.036], [.024, -.032], [.024, .032], [.022, .036], [0, .036]], 20), 'satin', along(BB, X)); guard(.371, -2.05, .75, .031, LOOKS.paint, k, WHEEL, REAR); k.both(tube([V(.056, WHEEL, REAR), V(.034, WHEEL + .1, REAR - .355)], .0022, { seg: 1, sides: 6 }), 'silver');
  k.add(sheet(64, 8, (u, v) => { const a = u * 2 * PI, q = cos(a) > 0 ? .115 : .062, f = cos(a) > 0 ? .38 : REAR, r = q * min(1, sin(v * PI) * 1.6 + (v > .5 ? .72 : 0)); return [.058 + v * .024, mix(.29, WHEEL, cos(a) > 0 ? 0 : 1) + sin(a) * r, -(f + cos(a) * r)]; }, true, false), 'dark');   // chain case
  k.add(sheet(28, 18, (u, v) => { const a = u * 2 * PI, t = v, w = mix(.082, .017, step01(.12, .72, t)) * min(1, sqrt(max(0, sin(min(t * 7, 1) * PI / 2))) + .02) * min(1, sqrt(max(0, (1 - t) * 14)) + .02), h = .032 * min(1, (1 - t) * 9 + .15), s = sin(a), y = s > 0 ? s ** .8 * .018 : -((-s) ** .7) * h; return [cos(a) * w * (s < 0 ? .93 : 1), SADDLE + y + .012 * (t - .5) ** 2 * 4, -(-.09 + t * .27)]; }, true, false), 'saddle');
  k.add(box(.05, .034, .022, .007, 3), 'red', at(0, WHEEL + .235, REAR - .312, -.65)); k.add(tube([V(-.05, .31, .1), V(-.11, .05, .03)], .008, { seg: 1, sides: 8 }), 'dark');
}
const LEVER = (() => { const o = onGrip(-.112, .031, 0); return new THREE.Matrix4().makeBasis(GA, GU, GZ).setPosition(o); })();           // pivot of the right brake lever
const leverKit = () => new Kit().add(tube([new THREE.Vector3(-.002, 0, .002), new THREE.Vector3(.014, .001, -.014), new THREE.Vector3(.036, .0035, -.028), new THREE.Vector3(.070, .005, -.0345), new THREE.Vector3(.100, .0045, -.035), new THREE.Vector3(.120, .003, -.039)], t => mix(.0082, .0066, step01(0, .4, t)) + .0014 * step01(.88, .97, t), { seg: 40, sides: 14, flat: .62, up: Y, dome: .9 }), 'silver');

// ---- the rider, modelled sitting on this bike in the middle of a pedal stroke, so that the bones only ever have to bend the skin a little
const L1 = .300, L2 = .282, T1 = .44, T2 = .43, SEAT = V(0, .975, -.045);
/** The spine: how far the body has bowed forward at a height y of an upright figure (hips at .925, shoulders at 1.405). Gives [y, forward, angle]. */
const SPINE = (() => { const n = 200, o = []; let y = .975, f = -.045; const th = h => h < 0 ? .10 : .10 + .24 * step01(0, .17, h) + .15 * step01(.16, .42, h) - .30 * step01(.44, .60, h); for (let i = 0; i <= n; i++) { const h = i / n * .70; o.push([y, f, th(h)]); y += cos(th(h)) * .70 / n; f += sin(th(h)) * .70 / n; } return h => { if (h <= 0) { const [a, b, c] = o[0]; return [a + h * cos(c), b + h * sin(c), c]; } const q = min(h / .70, .9999) * n, i = floor(q), t = q - i, A = o[i], B = o[i + 1]; return [mix(A[0], B[0], t), mix(A[1], B[1], t), mix(A[2], B[2], t)]; }; })();
/** a point of the upright figure (x right, y up, f forward) on the riding body, in bike space */
const bent = (x, y, f) => { const [cy, cf, a] = SPINE(y - .925); return new THREE.Vector3(x, cy - f * sin(a), -(cf + f * cos(a))); };
const lump = (x, y, f, r) => { const p = bent(x, y, f); return ell([p.x, p.y, p.z], r, -SPINE(y - .925)[2]); }, rod = (a, b, r1, r2) => rcone([a.x, a.y, a.z], [b.x, b.y, b.z], r1, r2);
const SHOULDER = bent(.181, 1.402, .012), HIP = V(.09, .975, -.045), WRISTP = new THREE.Vector3(0, .017, .098).applyMatrix4(HAND), ARMPOLE = new THREE.Vector3(.62, -1, .1), ANKLE = V(.122, .497, .478), LEGPOLE = new THREE.Vector3(.10, .35, -1);
/** the middle joint of two bones between a and b that bends towards pole */
function middle(a, b, l1, l2, pole) { const u = b.clone().sub(a), L = min(u.length(), (l1 + l2) * .999); u.normalize(); const t = (l1 * l1 - l2 * l2 + L * L) / (2 * L), p = pole.clone().addScaledVector(u, -pole.dot(u)).normalize(); return a.clone().addScaledVector(u, t).addScaledVector(p, sqrt(max(0, l1 * l1 - t * t))); }
const ELBOW = middle(SHOULDER, WRISTP, L1, L2, ARMPOLE), KNEE = middle(HIP, ANKLE, T1, T2, LEGPOLE);
/** the way along a limb, rounded off at the joint. Gives for v 0..1: middle c, the side away from the body o, the side of the bend's point b */
function limbWay(a, m, z, pole, from, bendR = .10) {
  const d1 = m.clone().sub(a), d2 = z.clone().sub(m), l1 = d1.length(), l2 = d2.length(); d1.normalize(); d2.normalize(); const T = new THREE.Vector3(), c = new THREE.Vector3(), b = new THREE.Vector3(), o = new THREE.Vector3();
  return s => { const e = s - l1, k = step01(-bendR, bendR, e); T.copy(d1).lerp(d2, k).normalize(); if (e < -bendR) c.copy(a).addScaledVector(d1, s); else if (e > bendR) c.copy(m).addScaledVector(d2, e); else { const t = (e + bendR) / (2 * bendR); c.copy(m).addScaledVector(d1, -bendR * (1 - t) * (1 - t)).addScaledVector(d2, bendR * t * t); } b.copy(pole).addScaledVector(T, -pole.dot(T)).normalize(); o.crossVectors(b, T).normalize(); if (o.x < 0) o.negate(); return { c, o, b, T, s, l1, l2 }; };
}
/** Cloth or skin cast onto the flesh `sdf` round a way. u runs outer side, back (.25), inner side, front. */
function wrap(k, look, { rows, cols, way, sdf, most = .2, ease = () => .008, tile, tv = v => v, lift = 1, bone, seam = () => .009, hull = 0, flip = 1, base, ao = () => 1, inn = true, warp, hang = 0, slim = () => 1 }) {
  const N = cols + 1, M = rows + (inn ? 2 : 1), p = new Float32Array(N * M * 3), n = new Float32Array(N * M * 3), s = new Float32Array(N * M * 3), w = [], R = new Float32Array(cols), Q = new Float32Array(cols), last = new Float32Array(cols), shade = new Float32Array(N * M), dir = new THREE.Vector3();
  for (let j = 0; j <= rows; j++) { const v = j / rows; let { c, o, b } = way(v);
    for (let i = 0; i < cols; i++) { if (warp) ({ c, o, b } = way(warp(i / cols, v))); const q = i / cols * 2 * PI, x = o.x * cos(q) + b.x * sin(q), y = o.y * cos(q) + b.y * sin(q), z = o.z * cos(q) + b.z * sin(q); R[i] = cast(sdf, c.x, c.y, c.z, x, y, z, most) * slim(v) + ease(i / cols, v); if (hang && v > .3) R[i] = max(R[i], last[i] - hang / rows); }
    for (let h = 0; h < hull; h++) { const cs = cos(2 * PI / cols * 2); for (let i = 0; i < cols; i++) Q[i] = max(R[i], .5 * (R[(i + 2) % cols] + R[(i + cols - 2) % cols]) * cs); R.set(Q); } last.set(R);
    for (let i = 0; i <= cols; i++) { if (warp) ({ c, o, b } = way(warp(i / cols % 1, v))); const q = i / cols * 2 * PI, a = (j * N + i) * 3, r = R[i % cols]; p[a] = c.x + (o.x * cos(q) + b.x * sin(q)) * r; p[a + 1] = c.y + (o.y * cos(q) + b.y * sin(q)) * r; p[a + 2] = c.z + (o.z * cos(q) + b.z * sin(q)) * r; const [tu, tw] = tile ? tile.H.uv(tile, i / cols, tv(v)) : [i / cols, v]; s[a] = tu; s[a + 1] = tw; s[a + 2] = seam(i / cols, v); shade[j * N + i] = ao(i / cols, v); } }
  const A = new THREE.Vector3(), B = new THREE.Vector3(); for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const o = (j * N + i) * 3, l = (j * N + (i ? i - 1 : cols - 1)) * 3, r = (j * N + (i < cols ? i + 1 : 1)) * 3, u = (max(0, j - 1) * N + i) * 3, d = (min(rows, j + 1) * N + i) * 3; A.set(p[r] - p[l], p[r + 1] - p[l + 1], p[r + 2] - p[l + 2]); B.set(p[d] - p[u], p[d + 1] - p[u + 1], p[d + 2] - p[u + 2]); A.cross(B).normalize(); n[o] = A.x; n[o + 1] = A.y; n[o + 2] = A.z; }
  { const { c } = way(.5), o = ((rows >> 1) * N) * 3; if ((p[o] - c.x) * n[o] + (p[o + 1] - c.y) * n[o + 1] + (p[o + 2] - c.z) * n[o + 2] < 0) for (let i = 0; i < n.length; i++) n[i] = -n[i]; }
  if (tile && lift) for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) { const o = (j * N + i) * 3, h = lift * tile.H.at(tile, i / cols % 1, tv(j / rows)); p[o] += n[o] * h; p[o + 1] += n[o + 1] * h; p[o + 2] += n[o + 2] * h; }
  if (inn) { const { c, T } = way(1), j = rows; for (let i = 0; i <= cols; i++) { const a = (j * N + i) * 3, b = a + N * 3; for (let e = 0; e < 3; e++) { const m = c.getComponent(e); p[b + e] = m + (p[a + e] - m) * .82 - (T ? T.getComponent(e) : 0) * .02; n[b + e] = n[a + e]; s[b + e] = s[a + e]; } shade[(j + 1) * N + i] = .12; } }   // the hem is turned in, so that nobody looks through
  const ix = []; for (let j = 0; j + 1 < M; j++) for (let i = 0; i < cols; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; ix.push(a, b, d, a, d, c); }
  { const o = (rows >> 1) * N, P = i => new THREE.Vector3(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), a = P(o), nn = P(o + 1).sub(a).cross(P(o + N + 1).sub(a)); if (nn.x * n[o * 3] + nn.y * n[o * 3 + 1] + nn.z * n[o * 3 + 2] < 0) for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 3)); g.setAttribute('aO', new THREE.BufferAttribute(shade, 1)); g.setIndex(ix);
  const v = new THREE.Vector3(); const bones = Array.from({ length: N * M }, (_, i) => bone(v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]), min(1, floor(i / N) / rows))); return { g, look, bones };
}
/** A band round a sleeve or a leg: a strip of that very cloth between v0 and v1, a little further out, so that the cloth never comes through it however coarse it is. */
function band(of, rows, v0, v1, bone, out = .0022) {
  const G = of.g.attributes, N = G.position.count / (rows + 2), v = [v0], g = new THREE.BufferGeometry(), ix = []; for (let j = Math.ceil(v0 * rows + .05); j < v1 * rows - .05; j++) v.push(j / rows); v.push(v1);
  for (const [name, a] of Object.entries(G)) { const e = a.itemSize, d = new Float32Array(v.length * N * e); v.forEach((w, r) => { const j = min(rows - 1, floor(w * rows)), f = w * rows - j; for (let i = 0; i < N * e; i++) d[r * N * e + i] = mix(a.array[j * N * e + i], a.array[(j + 1) * N * e + i], f); }); g.setAttribute(name, new THREE.BufferAttribute(d, e)); }
  const p = g.attributes.position.array, n = g.attributes.normal.array; for (let i = 0; i < p.length; i++) p[i] += n[i] * out;
  const turned = of.g.index.array[1] !== 1; for (let j = 0; j + 1 < v.length; j++) for (let i = 0; i + 1 < N; i++) { const a = j * N + i, b = a + 1, c = a + N, d = c + 1; turned ? ix.push(b, a, d, d, a, c) : ix.push(a, b, d, a, d, c); }
  g.setIndex(ix); return { g, look: 'reflect', bones: Array.from({ length: v.length * N }, () => bone) };
}
const BONE = { pelvis: 0, chest: 1, arm: [4, 2], leg: [9, 6], n: 12 };                             // arm: upper, fore; leg: thigh, shin, foot; index 0 left, 1 right
/** One picture with all the creases of the rider's clothes. */
function fabrics() {
  const F = new Folds(1024, 1024, 23), t = { trunk: F.tile('trunk', 0, 0, 640, 448, 1.12, .64), pack: F.tile('pack', 648, 0, 368, 448, .84, .52), arms: [F.tile('armL', 0, 456, 352, 560, .42, .66), F.tile('armR', 360, 456, 352, 560, .42, .66)], leg: F.tile('leg', 720, 456, 296, 560, .5, .90) }, n = (a, b) => a + F.r() * (b - a);
  CREASES.sleeve(F, t.arms[0], 1, .56); CREASES.sleeve(F, t.arms[1], 1, .56); CREASES.leg(F, t.leg, 1.1, .54); CREASES.trunk(F, t.trunk, .95);
  for (let i = 0; i < 7; i++) { const s = i % 2 ? 1 : -1; F.stroke(t.leg, .75 + s * n(0, .06), .015 + i * .013, .75 + s * n(.16, .3), .03 + i * .022 + n(-.01, .02), n(.007, .012), n(.003, .006), n(-.01, .01)); }      // the lap
  for (let i = 0; i < 9; i++) { const u = n(0, 1), v = n(.1, .9), s = i % 2 ? 1 : -1; F.stroke(t.pack, u, v, u + s * n(.05, .2), v + n(-.1, .1), n(.012, .024), n(.0015, .0035), n(-.02, .02)); }
  return { F, t, tex: F.texture() };
}
/** where the flesh is */
const flesh = (() => {
  const S = SHOULDER, trunk = soft(.045, pair(lump(.072, 1.345, -.058, [.078, .095, .046])), lump(0, 1.25, -.006, [.150, .205, .108]), pair(lump(.068, 1.305, .050, [.080, .062, .044])), lump(0, 1.07, 0, [.136, .14, .097]), lump(0, 1.04, .035, [.104, .10, .072]), pair(rod(bent(.02, 1.49, -.022), bent(.160, 1.420, -.012), .043, .037)));
  const seat = soft(.05, ell([0, .985, .035], [.158, .092, .105], -.12), pair(ell([.074, .948, .062], [.084, .078, .084])));
  const hips = soft(.05, ell([0, .985, .035], [.158, .092, .105], -.12), pair(ell([.074, .948, .062], [.084, .078, .084])), pair(rod(HIP, KNEE, .086, .060)));
  const s1 = Math.atan2(ANKLE.z - KNEE.z, KNEE.y - ANKLE.y), calf = KNEE.clone().lerp(ANKLE, .32), back = new THREE.Vector3(0, -sin(s1), cos(s1)).multiplyScalar(.020);
  const arm = soft(.03, rod(S, ELBOW, .053, .043), ell([S.x + .002, S.y - .004, S.z + .002], [.056, .064, .060]), rod(ELBOW, WRISTP, .042, .0285), rod(ELBOW.clone().lerp(WRISTP, .12), ELBOW.clone().lerp(WRISTP, .45), .044, .038)), leg = soft(.035, rod(HIP, KNEE, .084, .057), rod(KNEE, ANKLE, .052, .037), ell([KNEE.x, KNEE.y + .002, KNEE.z - .006], [.052, .056, .056]), ell([calf.x, calf.y + back.y, calf.z + back.z], [.050, .105, .050], -s1));
  return { trunk, hips, seat, arm: soft(.045, trunk, arm), leg: soft(.05, hips, leg) };
})();
/** fine = 1 for the picture, less for the twin that only throws a shadow */
function rider(fab, fine) {
  const k = new Kit(), { t } = fab, N = n => Math.ceil(n * fine), plain = fine < .5, put = (o, side = 1, look = o.look) => k.add(o.g, look, side > 0 ? null : new THREE.Matrix4().makeScale(-1, 1, 1), side > 0 ? o.bones : o.bones.map(([a, b, w]) => [other(a), other(b), w])), other = b => b === 0 || b === 1 ? b : b > 5 ? b + 3 : b + 2;
  const S = SHOULDER, d1 = ELBOW.clone().sub(S).normalize(), dl = KNEE.clone().sub(HIP).normalize(), q = new THREE.Vector3(), along1 = (p, o, d) => (abs(p.x) - o.x) * d.x + (p.y - o.y) * d.y + (p.z - o.z) * d.z;
  const wArm = p => step01(-.06, .11, along1(p, S, d1)) * step01(.115, .185, abs(p.x)), wLeg = p => step01(-.05, .12, along1(p, HIP, dl)) * step01(.01, .06, abs(p.x)), side = p => p.x > 0 ? 1 : 0;
  // jacket: the trunk, from the collar down to a hem that dips over the seat
  const Y0 = 1.468, Y1 = .868, upY = v => mix(Y0, Y1, v), way = (y0, y1) => v => { const y = mix(y0, y1, v), [cy, cf, a] = SPINE(y - .925); return { c: new THREE.Vector3(0, cy, -cf), o: X, b: new THREE.Vector3(0, sin(a), cos(a)), T: new THREE.Vector3(0, -cos(a), sin(a)) }; };
  const gap = (u, list) => { let d = 9; for (const e of list) d = min(d, abs(e)); return d; }, big = (u, v) => { const y = upY(v), q = u * 2 * PI, x = cos(q), back = sin(q); return min(.009, gap(u, [(y - 1.352 + .02 * x * x * back) * (back > .1 ? 1 : 9), (abs(abs(u - .25) - .125) - .012) * 1.0, (u - .75) * 1.0 * (back < 0 ? 1 : 9), y - .893])); };
  put(wrap(k, 'jacket', { rows: N(44), cols: N(54), way: way(Y0, Y1), sdf: soft(.06, flesh.trunk, flesh.seat), most: .27, hull: 5, hang: .10, warp: (u, v) => v * (1 - .13 * step01(.55, .75, u) * step01(.95, .75, u)), ease: (u, v) => mix(.006, .017, step01(.02, .3, v)) + .006 * step01(.75, .95, v) - .008 * step01(.95, 1, v), tile: t.trunk, bone: p => { const w = wArm(p); if (w > .01) return [1, side(p) ? 2 : 4, w]; const h = (p.y - .925); return [0, 1, step01(.02, .22, h)]; }, seam: big, ao: (u, v) => mix(.55, 1, step01(0, .035, v)) }));
  k.trunk = k.p.length;
  // sleeves
  const L = L1 + L2, from = -.060, to = L + .004, wayA = limbWay(S, ELBOW, WRISTP, ARMPOLE, 0, .07), sv = v => mix(from, to, v);
  for (const s of [0, 1]) {
    const boneA = (p, v) => { const e = sv(v); return e < L1 - .075 ? [1, 2, max(wArm(p), step01(.03, .13, e))] : [2, 3, step01(L1 - .07, L1 + .07, e)]; };
    const sleeve = wrap(k, 'jacket', { rows: N(62), cols: N(36), way: v => wayA(sv(v)), sdf: flesh.arm, most: .095, slim: v => mix(.62, 1, sqrt(step01(0, .13, v))), ease: (u, v) => mix(.0135, .010, v) - .007 * step01(.955, 1, v) + .004 * step01(.5, .62, v) * step01(.8, .62, v), tile: t.arms[s], tv: v => (sv(v) + .060) / .66, lift: 1.15, bone: boneA, seam: (u, v) => { const e = sv(v); return min(.009, abs(u - .36) * .3, abs(e - to + .034)); } }); put(sleeve, s ? 1 : -1);
    if (!plain) put(band(sleeve, N(62), (L1 + .085 - from) / (to - from), (L1 + .110 - from) / (to - from), [2, 3, 1]), s ? 1 : -1);
    put(wrap(k, 'knit', { rows: N(7), cols: N(38), way: v => wayA(mix(L - .012, L + .022, v)), sdf: flesh.arm, most: .092, ease: (u, v) => .0060 + .0016 * sin(v * PI), bone: () => [2, 3, 1] }), s ? 1 : -1);
  }
  // jeans: seat and legs
  put(wrap(k, 'jeans', { rows: N(15), cols: N(52), way: way(1.03, .835), sdf: flesh.hips, most: .20, ease: (u, v) => .006, hull: 3, bone: p => { const w = wLeg(p); return w > .01 ? [0, side(p) ? 6 : 9, w] : [0, 0, 0]; }, seam: (u, v) => min(.009, abs(u - .25) * .9) }));
  const wayL = limbWay(HIP, KNEE, ANKLE, LEGPOLE, 0, .10), lf = -.045, lt = T1 + T2 - .052, lv = v => mix(lf, lt, v), boneL = (p, v) => { const e = lv(v); return e < .2 ? [0, 6, max(wLeg(p), step01(.02, .16, e))] : [6, 7, step01(T1 - .09, T1 + .09, e)]; };
  const jeans = wrap(k, 'jeans', { rows: N(54), cols: N(32), way: v => wayL(lv(v)), sdf: flesh.leg, most: .118, ease: (u, v) => mix(.007, .012, step01(.45, .7, v)) + .006 * step01(.85, 1, v), tile: t.leg, tv: v => (lv(v) + .045) / .9, lift: 1.1, bone: boneL, seam: (u, v) => { const e = lv(v); return min(.009, abs(min(u, 1 - u)) * .42, abs(u - .5) * .42, abs(e - lt + .022)); } }); put(jeans, 1); put(jeans, -1);
  { const v = e => (e - lv(0)) / (lv(1) - lv(0)); put(band(jeans, N(54), v(lt - .085), v(lt - .052), [6, 7, 1]), 1, 'clip'); }        // keeps the right leg out of the chain
  if (!plain) shoes(k); backpack(k, t);
  return k;
}
/** Trainers with a leather upper: they hang from the ankle, 0.112 above the pedal. */
function shoes(k) {
  const Z = [[-.078, .020, .030, -.060], [-.074, .029, .052, -.056], [-.060, .034, .074, -.050], [-.035, .036, .082, -.044], [-.005, .0365, .080, -.040], [.025, .037, .066, -.040], [.055, .0395, .050, -.042], [.085, .043, .038, -.046], [.115, .045, .030, -.050], [.145, .043, .024, -.054], [.170, .036, .017, -.058], [.186, .024, .009, -.064], [.192, .008, .003, -.068]];
  const at1 = f => { let i = 0; while (i < Z.length - 2 && f > Z[i + 1][0]) i++; const a = Z[i], b = Z[i + 1], t = clamp((f - a[0]) / (b[0] - a[0]), 0, 1); return a.map((v, q) => mix(v, b[q], t)); };
  for (const s of [1, 0]) {
    const F = BONE.leg[s] + 2, m = s ? 1 : -1, bow = f => m * .007 * step01(.02, .19, f);
    k.add(sheet(22, 24, (u, v) => { const a = u * 2 * PI, f = mix(-.078, .192, v), [, w, top] = at1(f), y0 = -.090, c = cos(a), q = sin(a), tongue = exp(-(((f - .022) / .03) ** 2)) * .010, open = f < .03 ? 1 : 0; return [bow(f) + sign(c) * abs(c) ** .82 * w * (q > .55 && !open ? .94 : 1), y0 + (q > 0 ? q ** .75 * (top - .012 + .055 + tongue) : q * .004), -f]; }, true, false), 'shoe', null, F);
    k.add(sheet(40, 8, (u, v) => { const a = u * 2 * PI, c = cos(a), q = sin(a), f = .057 + c * .138, [, w] = at1(clamp(f, -.076, .188)), P = [[0, -.078], [.96, -.078], [1.03, -.080], [1.05, -.086], [1.05, -.098], [1.03, -.108], [.99, -.111], [.5, -.111], [0, -.111]], i = min(7, floor(v * 8)), e = v * 8 - i, r = mix(P[i][0], P[i + 1][0], e), W = (w + .004) * (abs(q) < .999 ? 1 : 1); return [bow(f) + sign(q) * abs(q) ** .55 * W * r, mix(P[i][1], P[i + 1][1], e) + .008 * step01(.1, .2, f) * (v > .4 ? 1 : .6), -(.057 + (f - .057) * (.2 + .8 * min(1, r)) * (r > 1 ? r : 1))]; }, true, false), 'sole', null, F);
    k.add(tube([new THREE.Vector3(0, -.052, .012), new THREE.Vector3(0, .0, .004), new THREE.Vector3(0, .05, .0)], .036, { seg: 6, sides: 18, dome: 0 }), 'sock', null, F);
    for (let i = 0; i < 5; i++) { const f = .035 + i * .0145, [, w, top] = at1(f), y = -.090 + top + .043 + .0015; k.add(tube([new THREE.Vector3(bow(f) - w * .46, y - .012, -f + .003), new THREE.Vector3(bow(f), y + .0015, -f), new THREE.Vector3(bow(f) + w * .46, y - .012, -f + .003)], .0021, { seg: 8, sides: 5 }), 'lace', null, F); }
  }
}
/** A roll-top canvas bag on the back, with everything that holds it there. */
function backpack(k, t) {
  const worn = k.trunk;                                                     // the front and back of the jacket, which the straps lie on
  const c = p => [p, p, 0], chest = 1, M = (() => { const p = bent(0, 1.185, -.205), a = SPINE(1.25 - .925)[2]; return new THREE.Matrix4().makeRotationX(-a).setPosition(p); })(), P = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M), F = t.pack.H;       // in M: x right, y up, z back
  const body = sheet(56, 32, (u, v) => { const a = u * 2 * PI, y = mix(-.205, .19, v), e = step01(0, .10, v) ** .5 * .16 + .84, up = step01(.62, 1, v), x = cos(a), z = sin(a), W = (.142 + .008 * sin(v * PI)) * e, D = mix(.074, .034, up) * e, X1 = sign(x) * abs(x) ** .42 * W, Z1 = sign(z) * abs(z) ** .55 * D, h = F.at(t.pack, u, v) * 1.6; return [X1 + x * h, y, Z1 + z * h + .004 * up]; }, true, false); { const S = body.attributes.aS, n = 56; for (let i = 0; i < S.count; i++) { const [a, b] = F.uv(t.pack, (i % n) / n, floor(i / n) / 48); S.setXYZ(i, a, b, .009); } }
  k.add(body, 'canvas', M, chest); k.add(box(.262, .02, .13, .009, 3), 'strapL', M.clone().multiply(new THREE.Matrix4().makeTranslation(0, -.203, 0)), chest);
  const roll = tube([new THREE.Vector3(-.139, .206, .006), new THREE.Vector3(0, .212, .006), new THREE.Vector3(.139, .206, .006)], .0265, { seg: 26, sides: 18, flat: 1, dome: .25, bump: (s, a) => .0012 * sin(a * 3 + s * 30) + .0008 * sin(s * 95) }); k.add(roll, 'canvas2', M, chest);
  for (const x of [-.085, .085]) { k.add(tube([new THREE.Vector3(x, .19, -.03), new THREE.Vector3(x, .238, .008), new THREE.Vector3(x, .205, .044), new THREE.Vector3(x, .12, .068), new THREE.Vector3(x, -.02, .083)], .011, { seg: 34, sides: 8, flat: .2, up: X }), 'strapL', M, chest); k.add(box(.034, .028, .008, .003, 2), 'brass', M.clone().multiply(new THREE.Matrix4().makeTranslation(x, .10, .077)), chest); k.add(box(.030, .018, .006, .002, 1), 'strapL', M.clone().multiply(new THREE.Matrix4().makeTranslation(x, -.028, .084)), chest); }
  // pocket, with a reflective stripe above it
  k.add(sheet(40, 10, (u, v) => { const a = u * 2 * PI, x = cos(a), y = sin(a), r = v < .7 ? v / .7 : 1, z = v < .7 ? .014 + .004 * (1 - r * r) : .014 * (1 - (v - .7) / .3); return [sign(x) * abs(x) ** .32 * .105 * r, -.105 + sign(y) * abs(y) ** .36 * .072 * r, .078 + z]; }, true, false), 'canvas2', M, chest); k.add(box(.216, .020, .004, .0015, 1), 'reflect', M.clone().multiply(new THREE.Matrix4().makeTranslation(0, -.018, .0815)), chest);
  // bottle in the side pocket
  k.add(turn([[0, 0], [.030, 0], [.033, .004], [.033, .15], [.029, .165], [.016, .176], [.016, .182]], 24), 'bottle', M.clone().multiply(new THREE.Matrix4().makeTranslation(.163, -.17, .012)), chest).add(turn([[.0185, 0], [.0185, .024], [.016, .028], [0, .029]], 18), 'dark', M.clone().multiply(new THREE.Matrix4().makeTranslation(.163, .008, .012)), chest); k.add(turn([[.036, 0], [.039, .004], [.039, .075], [.036, .078], [.034, .075]], 24), 'canvas2', M.clone().multiply(new THREE.Matrix4().makeTranslation(.163, -.185, .012)), chest);
  // straps over the shoulders: cast onto the jacket in an upright slice
  const jacket = soft(.04, flesh.trunk, flesh.hips); for (const s of [-1, 1]) { const pts = [], o = bent(.104, 1.30, -.01), xs = i => .108 + .020 * step01(.55, 1, i / 14), rs = Array.from({ length: 15 }, (_, i) => { const a = mix(2.25, -1.05, i / 14), x = xs(i), c = cos(a), e = sin(a); let r = 0; for (let j = 0; j < worn; j += 3) { const y = k.p[j + 1] - o.y, z = -(k.p[j + 2] - o.z), h = z * c + y * e; if (h > r && abs(k.p[j] - s * x) < .020 && abs(y * c - z * e) < .026) r = h; } return r || .15; });
    for (let i = 0; i < 15; i++) { const a = mix(2.25, -1.05, i / 14), r = (rs[max(0, i - 1)] + rs[i] * 2 + rs[min(14, i + 1)]) / 4 + .0060; pts.push(new THREE.Vector3(s * xs(i), o.y + sin(a) * r, o.z - cos(a) * r)); } pts.unshift(P(s * .075, .165, -.045)); pts.push(P(s * .12, -.16, -.05));
    k.add(strap(pts, .0225, .0045, jacket), 'strapL', null, chest); }
}
/** a flat band along points, lying on whatever `sdf` is */
function strap(pts, w, th, sdf) {
  const c = new THREE.CatmullRomCurve3(pts), n = 40, e = .004, p = [], s = [], ix = [], C = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), m = 8;
  for (let j = 0; j <= n; j++) { c.getPointAt(j / n, C); c.getTangentAt(j / n, T); N.set(sdf(C.x + e, C.y, C.z) - sdf(C.x - e, C.y, C.z), sdf(C.x, C.y + e, C.z) - sdf(C.x, C.y - e, C.z), sdf(C.x, C.y, C.z + e) - sdf(C.x, C.y, C.z - e)); N.addScaledVector(T, -N.dot(T)).normalize(); B.crossVectors(T, N); for (const [a, b] of [[-1, -.6], [-.9, .7], [-.8, 1], [.8, 1], [.9, .7], [1, -.6], [.9, -1], [-.9, -1]]) { p.push(C.x + B.x * a * w + N.x * b * th, C.y + B.y * a * w + N.y * b * th, C.z + B.z * a * w + N.z * b * th); s.push(j / n, a * w, 0); } }
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = j * m + i, b = j * m + (i + 1) % m; ix.push(a, b, b + m, a, b + m, a + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 3)); g.setIndex(outward(p, ix)); g.computeVertexNormals(); return g;
}
/** What the rider picked up in town: a satchel, tulips in paper, the evening paper and a loaf. It rattles about a bit in the basket. */
function shopping(k) {
  const o = (x, y, f, rx = 0, ry = 0, rz = 0) => at(x, y, f, rx, ry, rz);
  // the satchel, lying on its back
  const B = o(-.058, .862, 1.135, .06, .10, .02), b = (g, l, m) => k.add(g, l, B.clone().multiply(m)); b(box(.165, .085, .255, .022, 5), 'leather', at(0, 0, 0)); b(box(.170, .014, .19, .006, 3), 'leather2', at(0, .046, .012, .015)); b(box(.170, .06, .012, .005, 3), 'leather2', at(0, .022, -.129, .05)); for (const x of [-.045, .045]) { b(box(.018, .006, .23, .0025, 2), 'leather3', at(x, .0545, -.01, .012)); b(box(.018, .055, .006, .0025, 2), 'leather3', at(x, .020, -.137, .05)); b(box(.024, .016, .004, .0015, 2), 'brass', at(x, .010, -.1405)); } b(tube([V(-.05, .052, .10), V(-.045, .082, .115), V(.045, .082, .115), V(.05, .052, .10)], .0062, { seg: 24, sides: 9 }), 'leather3', new THREE.Matrix4());
  // rolled newspaper across the front, tied up with string
  const paper = sheet(40, 34, (u, v) => { const a = u * 5.2 * PI, r = .0125 + .0036 * a / PI + .0006 * sin(v * 9 + a); return [mix(-.135, .135, v), .858 + cos(a) * r, -(1.293 + sin(a) * r)]; }, false, false); k.add(paper, 'news').add(paper.clone(), { ...LOOKS.news, ao: .7 }, new THREE.Matrix4()); k.add(new THREE.TorusGeometry(.0345, .0014, 5, 24), 'twine', new THREE.Matrix4().makeRotationY(PI / 2).setPosition(.02, .858, -1.293));
  // tulips in brown paper, heads towards the front right
  const A = V(.050, .845, .995), D = new THREE.Vector3(.10, .46, -.60).normalize(), U = new THREE.Vector3(1, 0, 0).addScaledVector(D, -D.x).normalize(), W = new THREE.Vector3().crossVectors(D, U), P = (l, x, y) => A.clone().addScaledVector(D, l).addScaledVector(U, x).addScaledVector(W, y);
  k.add(sheet(56, 26, (u, v) => { const a = u * 2 * PI, l = v * .27, r = mix(.020, .066, v ** 1.25) * (1 + .05 * sin(a * 7 + v * 5) * v), e = v > .9 ? .012 * sin(a * 9) + .01 * sin(a * 4 + 1) : 0, p = P(l + e, cos(a) * r, sin(a) * r * .85); return [p.x, p.y, p.z]; }, true, false), 'wrap'); k.add(sheet(56, 8, (u, v) => { const a = u * 2 * PI, l = mix(.268, .15, v), r = mix(.063, .036, v), p = P(l + .008 * sin(a * 9) * (1 - v), cos(a) * r, sin(a) * r * .85); return [p.x, p.y, p.z]; }, true, false), { ...LOOKS.wrap, ao: .5 });
  let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 13; i++) { const a = i * 2.4, q = .052 * sqrt((i + .5) / 13), l = .262 + .055 * r() + .02 * (1 - q / .05), h = P(l, cos(a) * q * 1.25, sin(a) * q * 1.1), f = P(.10, cos(a) * q * .3, sin(a) * q * .3), d = h.clone().sub(f).normalize().add(new THREE.Vector3(0, .25, 0)).normalize(), M = along(h, d), look = ['tulip', 'tulip2', 'tulip', 'tulip3'][i % 4];
    k.add(tube([f, P(.2, cos(a) * q * .8, sin(a) * q * .8), h], .0024, { seg: 6, sides: 5, dome: 0 }), 'stem'); for (let j = 0; j < 6; j++) k.add(petal(j % 2 ? .0145 : .0165), look, M.clone().multiply(new THREE.Matrix4().makeRotationY(j * PI / 3 + a)));
    if (i % 2) { const g = sheet(4, 10, (u, v) => { const w = .012 * sin(PI * min(1, v * 1.02 + .06)) * (u - .5) * 2, p = P(.17 + v * .15, cos(a) * (.035 + .045 * v * v) + w * -sin(a), sin(a) * (.03 + .04 * v * v) + w * cos(a)); return [p.x, p.y, p.z]; }, false, false); k.add(g, 'leaf'); const h2 = g.clone(); h2.index.array.reverse(); k.add(h2, 'leaf'); } }
  // coffee, half finished
  const G = o(.108, .803, 1.035, .03, 0, -.03); k.add(turn([[0, 0], [.029, 0], [.031, .003], [.040, .098], [.040, .100]], 28), 'cup', G).add(turn([[.0325, .028], [.0385, .075]], 28), 'wrap', G.clone().multiply(new THREE.Matrix4().makeScale(1.035, 1, 1.035))).add(turn([[.0425, .097], [.0425, .104], [.040, .107], [.038, .116], [.035, .118], [.034, .114], [0, .1135]], 28), 'dark', G);
}
const petal = R => sheet(5, 7, (u, v) => { const x = (u - .5) * 2, w = sin(PI * min(1, .16 + v * .84)) ** .6, a = x * .62 * w, r = R * (.35 + .75 * sin(PI * min(1, .12 + v * .72)) ** .8); return [sin(a) * r, -.006 + v * R * 2.35, cos(a) * r]; }, false, false);
/** The rider's head: sculpted like the heads in the crowd, with cycling glasses, cropped hair and a vented helmet with its straps. Not seen from the saddle. */
function headKit() {
  const k = new Kit(), S = skullOf(.35, .1), F = faceOf(.35, .1), P = (x, y, z) => [x, y - .027, -(z + .036)], PV = (x, y, z) => new THREE.Vector3(...P(x, y, z)), R = (f, a, y) => cast(f, 0, y, 0, cos(a), 0, sin(a), .16), on = (f, a, y, o) => { const r = R(f, a, y) + o; return [cos(a) * r, y, sin(a) * r]; };
  const collar = [[1.42, .118, .070, -.045], [1.465, .084, .072, -.03], [1.492, .070, .070, -.012], [1.512, .069, .070, .008], [1.516, .065, .066, .009], [1.512, .061, .061, .009], [1.48, .057, .056, .006]];
  k.add(sheet(40, 36, (u, v) => { const a = u * 2 * PI, q = v * 6, i = min(5, floor(q)), m = n => mix(collar[i][n], collar[i + 1][n], q - i), n = max(0, sin(a)); return [cos(a) * m(1), m(0) - .014 * n * n * v, -(m(3) + sin(a) * m(2) * (1 + .06 * n))]; }, true, false), 'jacket').add(tube([V(0, 1.503, .092), V(0, 1.47, .056)], .0028, { seg: 4, sides: 6 }), 'dark');
  const Y = [1.462, 1.476, 1.488]; for (let y = 1.498; y < 1.672; y += .0042) Y.push(y); for (let y = 1.678; y < 1.735; y += .009) Y.push(y);
  k.add(sheet(76, Y.length - 1, (u, v) => P(...on(F, FI(u), Y[Math.round(v * (Y.length - 1))], 0)), true, false), 'skin');
  k.add(sheet(26, 8, (u, v) => { const e = u * 2 - 1, h = max(0, 1 - e * e), y = 1.5598 + .0012 * abs(e) + mix(-.0082, .0064, v) * h, b = sin(v * PI) * h; return P(...on(F, PI / 2 + e * .275, y, -.0008 + .0016 * b)); }), { c: 0x8f5648, r: .42 });
  for (const s of [1, -1]) { k.add(tube([.016, .028, .040, .051].map((x, i) => PV(...on(F, PI / 2 - s * Math.atan(x / .095), 1.6552 + [0, .0032, .0030, -.0025][i], .0006))), t => mix(.0034, .0016, t), { seg: 10, sides: 6, flat: .5 }), 'hair');
    k.add(sheet(16, 5, (u, v) => { const [o, q] = [[-.006, .62], [.007, 1], [.0118, .97], [.0108, .80], [.0045, .62], [.0025, .2]][Math.round(v * 5)], a = -u * 2 * PI, e = sin(a), c = cos(a); return P(s * (.0705 + o * (.72 - .42 * c) - .0025 * c * q + .003 * e * q), 1.6225 + e * .0300 * q, -.012 + c * .0172 * q * (e > 0 ? 1 : .82) - e * .006); }, true, false), 'skin'); }
  // hair: cropped, ragged at the nape, brushed down from under the helmet
  const LINE = [[.98, 1.668], [1.10, 1.640], [1.22, 1.612], [1.40, 1.622], [1.56, 1.655], [1.84, 1.626], [2.1, 1.590], [2.5, 1.560], [3.15, 1.552]], low = f => { let i = 1; while (i < LINE.length - 1 && LINE[i][0] < f) i++; const [a, b] = [LINE[i - 1], LINE[i]]; return mix(a[1], b[1], clamp((f - a[0]) / (b[0] - a[0]), 0, 1)); };
  k.add(sheet(220, 12, (u, v) => { const f = mix(-1, 1, u), a = PI / 2 + PI + f * (PI - .98), d = PI - abs(f) * (PI - .98), y0 = low(d) + .0030 * sin(a * 41) + .0022 * sin(a * 67 + 1), y = mix(y0, 1.712, v), t = min(1, v * 3.5); return P(...on(S, a, y, -.0006 + (.0052 + .0016 * sin(a * 58 + y * 60) + .0012 * sin(a * 97 - y * 90)) * t * (1 + .6 * (d > 2)))); }), 'hair');
  // glasses: one curved lens under a bar, arms back over the ears
  k.add(sheet(36, 8, (u, v) => { const a = PI / 2 + (u * 2 - 1) * 1.02, n = exp(-(((u - .5) / .10) ** 2)); return P(cos(a) * .0800, mix(1.618 + .021 * n + .008 * (u * 2 - 1) ** 4, 1.6535, v), sin(a) * .0900 + .0205 + .003 * (1 - v)); }), { c: 0x10161c, r: .07, m: .55 });
  k.add(tube(Array.from({ length: 13 }, (_, i) => { const a = PI / 2 + (i / 6 - 1) * 1.05; return PV(cos(a) * .0806, 1.6545, sin(a) * .0908 + .0205); }), .0026, { seg: 36, sides: 8 }), 'dark'); for (const s of [1, -1]) k.add(tube([PV(s * .069, 1.654, .066), PV(s * .0795, 1.652, .030), PV(s * .0800, 1.648, -.012), PV(s * .077, 1.636, -.026)], .0020, { seg: 14, sides: 6 }), 'dark');
  // helmet: a dark liner, long ribs with air between them, two bridges across and a band round the edge
  const A = .1010, B = .1080, rim = a => 1.668 + mix(mix(.012, .040, step01(.2, .95, sin(a))), -.042, step01(.15, .9, -sin(a))), C = z => z > 0 ? .1330 : .1440, dome = (p, th, o) => { const f = p * (1 - .22 * (th / 1.5) ** 2), c = cos(f), z = sin(th) * c; return [sin(f) * (A + o), 1.668 + cos(th) * c * (B + o), -.010 + z * (C(z) + o * 1.1)]; };
  const shell = (q, o0, o1, look, n = 72, m = 10) => k.add(sheet(n, m, (u, v) => { const a = u * 2 * PI, e0 = Math.asin(clamp((rim(a) - 1.668) / B, -.9, .9)), e = mix(e0, q, v), o = mix(o0, o1, v), c = cos(e); return P(cos(a) * c * (A + o), 1.668 + sin(e) * (B + o), -.010 + sin(a) * c * (C(sin(a)) + o)); }, true, false), look);
  shell(PI / 2, -.013, -.011, 'matt', 48, 14);
  k.add(sheet(80, 12, (u, v) => { const a = u * 2 * PI, w = v * 2 * PI, y = rim(a) + .0125 + sin(w) * .0135 * (1 + .25 * max(0, -sin(a))), e = Math.asin(clamp((y - 1.668) / B, -.95, .95)), o = -.0065 + cos(w) * .0085, c = cos(e); return P(cos(a) * c * (A + o), y, -.010 + sin(a) * c * (C(sin(a)) + o)); }, true, true), 'helmet');
  const end = (p, d) => { let t = 0; for (; t < 1.75; t += .02) { const [x, y, z] = dome(p, d * t, 0); if (y < rim(Math.atan2(z + .01, x)) + .012) break; } return t * d; };
  for (const p of [0, .40, -.40, .80, -.80, 1.17, -1.17]) { const t0 = end(p, -1), t1 = end(p, 1), w = abs(p) > 1 ? .13 : p ? .125 : .115; k.add(sheet(10, 34, (u, v) => { const e = u * 2 - 1, h = 1 - abs(e) ** 3.2, th = mix(t0, t1, v), taper = 1 - .30 * abs(v * 2 - 1) ** 2; return P(...dome(p + e * w * taper, th, -.016 + .0185 * h)); }), p === 0 ? 'stripeH' : 'helmet'); }
  for (const th of [-.42, .52]) k.add(sheet(40, 8, (u, v) => { const e = v * 2 - 1; return P(...dome(mix(-1.2, 1.2, u), th + e * .085, -.016 + .0145 * (1 - abs(e) ** 3))); }), 'helmet');
  // straps: before and behind the ear to a clip, then under the chin; a red lamp at the back
  const web = (l, w = .0052) => k.add(tube(l.map(p => PV(...p)), w, { seg: 18, sides: 8, flat: .24, up: undefined }), 'strapL'); for (const s of [1, -1]) { const g = (a, y, o = .0022) => { const [x, yy, z] = on(S, a, y, o); return [x * s, yy, z]; }, J = g(.05, 1.578, .0026); web([g(.42, 1.690, .004), g(.36, 1.655), g(.24, 1.615), J]); web([g(-.55, 1.668, .010), g(-.46, 1.640, .008), g(-.26, 1.606, .006), J]); web([J, g(.22, 1.555), g(.50, 1.530), [.026, 1.512, .046], [0, 1.507, .050]]); k.add(box(.010, .013, .006, .002, 1), 'dark', new THREE.Matrix4().makeTranslation(...P(J[0] + .001 * s, J[1], J[2]))); }
  k.add(box(.034, .016, .012, .005), { c: 0xc01820, r: .2 }, new THREE.Matrix4().makeTranslation(...P(0, 1.655, -.158))); return k;
}

// ---- how far is the nearest wall? A smooth distance field made from the 0.5 m surface mask, a tile at a time, so that the wheel slides along walls and not along little stairs.
function walls(W) {
  const N = 64, E = 8, S = N + 2 * E, tiles = new Map(), { x0, z0 } = W.meta, A = new Float32Array(S * S), B = new Float32Array(S * S);
  let version = 0; const bad = (i, j) => { const x = x0 + (i + .5) / 2, z = z0 + (j + .5) / 2; if (!W.inside(x, z)) return true; const s = W.surface(x, z); return s === 0 || s === 5; };   // the same grid of half metres runs on through the north
  function spread(d) {                                                      // distance to the nearest zero, in cells, there and back over the tile
    for (let j = 1; j < S; j++) for (let i = 1, o = j * S + 1; i < S - 1; i++, o++) d[o] = min(d[o], d[o - 1] + 1, d[o - S] + 1, d[o - S - 1] + 1.4, d[o - S + 1] + 1.4);
    for (let j = S - 2; j >= 0; j--) for (let i = S - 2, o = j * S + i; i > 0; i--, o--) d[o] = min(d[o], d[o + 1] + 1, d[o + S] + 1, d[o + S + 1] + 1.4, d[o + S - 1] + 1.4);
  }
  function tile(a, b) {
    if (version !== W.version) { version = W.version; tiles.clear(); } const key = (a + 2048) * 4096 + b + 2048; let t = tiles.get(key); if (t) return t; if (tiles.size > 160) tiles.clear();
    for (let j = 0, o = 0; j < S; j++) for (let i = 0; i < S; i++, o++) { const k = bad(a * N + i - E, b * N + j - E); A[o] = k ? 0 : E; B[o] = k ? E : 0; } spread(A); spread(B);
    t = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j + E) * S + i + E; t[j * N + i] = (A[o] > 0 ? A[o] - .5 : .5 - B[o]) * .5; } tiles.set(key, t); return t;
  }
  const cell = (i, j) => tile(i >> 6, j >> 6)[(j & 63) * N + (i & 63)];
  return (x, z) => { const u = (x - x0) * 2 - .5, v = (z - z0) * 2 - .5, i = floor(u), j = floor(v), s = u - i, t = v - j; return (cell(i, j) * (1 - s) + cell(i + 1, j) * s) * (1 - t) + (cell(i, j + 1) * (1 - s) + cell(i + 1, j + 1) * s) * t; };
}

export async function create(ctx) {
  const { W, q, camera, renderer, player, phone } = ctx, watching = q.has('view'), shown = !watching || q.has('bikeview'), group = new THREE.Group(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches; group.visible = shown;
  const controls = createControls(ctx), sound = createSound(ctx), free = walls(W);

  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), tmpX = new THREE.Vector3(), tmpZ = new THREE.Vector3(), sh = new THREE.Vector3(), wr = new THREE.Vector3(), pole = new THREE.Vector3(), elbow = new THREE.Vector3(), hipP = new THREE.Vector3(), ank = new THREE.Vector3(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), mP = new THREE.Matrix4(), mR = new THREE.Matrix4(), q1 = new THREE.Quaternion(), tmpQ = new THREE.Quaternion(), eu = new THREE.Euler();

  // ---- the model
  const span = 2.9, sizeS = phone ? 1024 : 2048, sizeT = phone ? 256 : 512, target = (n, cmp) => { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, format: THREE.RedFormat, generateMipmaps: false }), d = t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.minFilter = d.magFilter = cmp ? THREE.LinearFilter : THREE.NearestFilter; if (cmp) d.compareFunction = THREE.LessEqualCompare; return t; };
  const rtS = target(sizeS, true), rtT = target(sizeT, false), camS = new THREE.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 0, 6), camT = camS.clone();
  const self = { uSelf: { value: rtS.depthTexture }, uTop: { value: rtT.depthTexture }, uSelfM: { value: new THREE.Matrix4() }, uTopM: { value: new THREE.Matrix4() }, uSize: { value: new THREE.Vector4(1.5 / sizeS, 1 / span, 6, 0) }, uSunDir: { value: W.sunDir }, uFolds: { value: null } };
  const mat = skin(ctx, self), depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), copies = new THREE.Scene(); copies.matrixWorldAutoUpdate = false;
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });          // casts a shadow, is never seen
  const mesh = (g, parent, m = mat) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.frustumCulled = false; parent.add(o); if (m === mat) { const c = new THREE.Mesh(g, depth); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; c.frustumCulled = false; c.matrixWorld = o.matrixWorld; copies.add(c); o.userData.copy = c; } return o; };
  const skinned = (g, bones, inverse, parent) => { const o = new THREE.SkinnedMesh(g, mat), sk = new THREE.Skeleton(bones, inverse); o.receiveShadow = true; o.frustumCulled = false; parent.add(o); o.bind(sk, new THREE.Matrix4()); const c = new THREE.SkinnedMesh(g, depth); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; c.frustumCulled = false; c.matrixWorld = o.matrixWorld; c.bind(sk, new THREE.Matrix4()); c.bindMatrixInverse = o.bindMatrixInverse; copies.add(c); o.userData.copy = c; return o; };
  const lean = new THREE.Group(), steer = new THREE.Group(), kit = (f, off) => { const k = new Kit(); f(k); return k.geometry(off); }; group.add(lean); lean.add(steer); steer.position.copy(PIVOT); const pause = () => new Promise(r => setTimeout(r));
  thin = phone ? .72 : 1; mesh(kit(frame), lean); mesh(kit(steering, PIVOT), steer); await pause();
  const fw = mesh(kit(k => wheelGeometry(k, true)), steer), rw = mesh(kit(k => wheelGeometry(k, false)), lean); fw.position.copy(V(0, WHEEL, FRONT)).sub(PIVOT); rw.position.copy(V(0, WHEEL, REAR));
  const cranks = mesh(kit(k => { chainring(k); for (const s of [1, -1]) k.add(tube([new THREE.Vector3(s * .05, 0, 0), new THREE.Vector3(s * .066, s * CRANK * .5, 0), new THREE.Vector3(s * .07, s * CRANK, 0)], t => mix(.014, .010, t), { seg: 8, sides: 10, flat: .7, up: X }), 'silver'); }), lean); cranks.position.copy(BB);
  const pedalG = kit(k => { k.add(box(.095, .012, .008, .003), 'dark', at(0, 0, .034)).add(box(.095, .012, .008, .003), 'dark', at(0, 0, -.034)).add(tube([new THREE.Vector3(-.052, 0, 0), new THREE.Vector3(.052, 0, 0)], .009, { seg: 1, sides: 10 }), 'dark'); for (const s of [-1, 1]) k.add(box(.008, .012, .076, .003), 'dark', at(s * .044, 0, 0)).add(box(.05, .009, .003, .001, 1), 'amber', at(0, 0, s * .039)); }), pedals = [mesh(pedalG, lean), mesh(pedalG, lean)];
  const lg = leverKit().geometry(), ll = leverKit(); const levers = [0, 1].map(i => { const h = new THREE.Group(); h.matrixAutoUpdate = false; h.matrix.copy(LEVER); if (!i) { const k = new Kit().add(lg.clone(), { c: 0xc9cbcc, r: .26, m: 1 }, new THREE.Matrix4().makeScale(-1, 1, 1)); ll.g = k.geometry(); const M = new THREE.Matrix4().makeScale(-1, 1, 1); h.matrix.copy(M.clone().multiply(LEVER).multiply(M)); } h.matrix.premultiply(new THREE.Matrix4().makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z)); steer.add(h); return mesh(i ? lg : ll.g, h); });
  const hammer = mesh(kit(k => { k.add(tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-.010, .003, .010), new THREE.Vector3(-.022, .006, .019), new THREE.Vector3(-.031, .010, .021)], t => mix(.0024, .0034, t), { seg: 12, sides: 8, flat: .6 }), 'brass').add(new THREE.SphereGeometry(.0048, 12, 10), 'brass', new THREE.Matrix4().makeTranslation(.0, .001, .0)); }), steer); hammer.matrixAutoUpdate = false; const hammer0 = new THREE.Matrix4().makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z).multiply(BELL).multiply(new THREE.Matrix4().makeTranslation(-.004, -.012, .0262)); hammer.matrix.copy(hammer0); await pause();

  // hands
  const H = hand(phone ? .0026 : .00192), J = p => new THREE.Vector3(p[0], p[2], -p[1]).multiplyScalar(.001), joints = [[0, 0, 0], FINGERS[0].p[0], FINGERS[0].p[1], THUMB.p[1], THUMB.p[2], [0, -92, 17]].map(J), hands = [];
  { const [a, b, c] = H.ix, P = i => new THREE.Vector3().fromArray(H.pos, i * 3), n = P(b).sub(P(a)).cross(P(c).sub(P(a))); if (n.dot(new THREE.Vector3().fromArray(H.nor, a * 3)) < 0) for (let i = 0; i < H.ix.length; i += 3) { const t = H.ix[i + 1]; H.ix[i + 1] = H.ix[i + 2]; H.ix[i + 2] = t; } }
  for (const s of [-1, 1]) {
    const root = new THREE.Group(), bones = joints.map(() => new THREE.Bone()), M = s > 0 ? HAND.clone() : new THREE.Matrix4().makeScale(-1, 1, 1).multiply(HAND).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)), J2 = joints.map(j => new THREE.Vector3(j.x * s, j.y, j.z)); M.premultiply(new THREE.Matrix4().makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z)); root.matrixAutoUpdate = false; root.matrix.copy(M); steer.add(root);
    const up = [-1, 0, 1, 0, 3, 0]; bones.forEach((b, i) => { if (up[i] < 0) root.add(b); else { bones[up[i]].add(b); b.position.copy(J2[i]).sub(J2[up[i]]); } }); const o = skinned(handGeometry(H, s < 0), bones, J2.map(j => new THREE.Matrix4().makeTranslation(-j.x, -j.y, -j.z)), root); hands.push({ s, root, bones, mesh: o });
  } await pause();

  // rider: bones at rest exactly where the body was modelled
  const bodyBones = Array.from({ length: BONE.n }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; lean.add(b); return b; }), side = (v, s) => new THREE.Vector3(v.x * s, v.y, v.z), fab = fabrics(); self.uFolds.value = fab.tex; await pause();
  for (const i of [0, 1]) { const s = i ? 1 : -1; reach(bodyBones[BONE.arm[i]], bodyBones[BONE.arm[i] + 1], side(SHOULDER, s), side(WRISTP, s), side(ARMPOLE, s), L1, L2, -1); reach(bodyBones[BONE.leg[i]], bodyBones[BONE.leg[i] + 1], side(HIP, s), side(ANKLE, s), side(LEGPOLE, s), T1, T2, 1); }
  const inv = bodyBones.map((b, i) => i === BONE.leg[0] + 2 || i === BONE.leg[1] + 2 ? new THREE.Matrix4() : b.matrix.clone().invert()), body = skinned(rider(fab, phone ? .72 : 1).geometry(), bodyBones, inv, lean); await pause();
  const shade = new THREE.SkinnedMesh(rider(fab, .4).geometry(), ghost); shade.frustumCulled = false; shade.castShadow = true; lean.add(shade); shade.bind(body.skeleton, new THREE.Matrix4());      // a plainer twin throws the shadow
  const load = mesh(kit(shopping, PIVOT), steer), head = mesh(headKit().geometry(), lean); head.castShadow = true; head.matrixAutoUpdate = false;
  const fat = mesh(kit(k => { for (const f of [FRONT, REAR]) k.add(new THREE.TorusGeometry(.318, .026, 6, 28), 'dark', at(0, WHEEL, f, 0, PI / 2)); k.add(tube([V(0, .95, .79), V(0, .62, .69), V(0, .33, .42)], .034, { seg: 8, sides: 6 }), 'dark').add(tube([BB, V(0, .92, .05)], .03, { seg: 1, sides: 6 }), 'dark').add(tube([V(0, 1.1, .72), V(0, .7, .87), V(0, .34, FRONT)], .032, { seg: 6, sides: 6 }), 'dark').add(tube([V(-.32, 1.17, .69), V(0, 1.14, .75), V(.32, 1.17, .69)], .03, { seg: 8, sides: 6 }), 'dark').add(box(.33, .08, .38), 'dark', at(0, .85, 1.15)); }), lean, ghost); fat.castShadow = true;

  // speedometer
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 208; const g2 = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; tex.generateMipmaps = true;
  const lcd = new THREE.MeshStandardMaterial({ color: 0x101214, roughness: .13, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 1.5, polygonOffset: true, polygonOffsetFactor: -1 }), screen = mesh(new THREE.PlaneGeometry(.076, .0494), steer, lcd); screen.applyMatrix4(new THREE.Matrix4().makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z).multiply(DISPLAY).multiply(at(0, .001, -.0094))); let dial = '', trip = 0;
  function drawDial(v) {
    const mph = v < .15 ? 0 : v * 2.23694, big = String(Math.round(mph)), miles = (trip / 1609.344).toFixed(2), key = big + miles + Math.round(mph * 2); if (key === dial) return; dial = key; const g = g2; g.fillStyle = '#07090a'; g.fillRect(0, 0, 320, 208);
    g.fillStyle = '#f4f7f5'; g.textBaseline = 'alphabetic'; g.textAlign = 'right'; g.font = '600 138px system-ui, "Segoe UI", sans-serif'; g.fillText(big, 206, 132); g.textAlign = 'left'; g.font = '600 38px system-ui, "Segoe UI", sans-serif'; g.fillStyle = '#c8d2ce'; g.fillText('mph', 220, 130);
    for (let i = 0; i < 20; i++) { g.fillStyle = i < mph ? i < 15 ? '#8fe0a2' : '#ffc45c' : '#26302d'; g.fillRect(16 + i * 14.6, 150, 10.6, 13); } g.fillStyle = '#aab5b1'; g.font = '500 28px system-ui, "Segoe UI", sans-serif'; g.fillText('Trip', 16, 196); g.textAlign = 'right'; g.fillText(miles + ' mi', 304, 196); tex.needsUpdate = true;
  }

  // ---- the ride
  // three discs stand for the bike when it meets something: [metres forward of the rear wheel, radius]
  const DISCS = [[1.12, .25], [.70, .37], [0, .30]], RHO = .3;                       // RHO: how easily it swings round compared with being pushed (m2)
  const S = { x: 0, z: 0, h: 0, v: 0, st: 0, k: 0, bend: 0, y: 0, vy: 0, roll: 0, pitch: 0, crank: 0, push: 0, spin: 0, back: 0, stuck: 0, turn: 0, dist: 0, thud: 0, rub: 0, surf: 2, rail: false, sett: false }, P0 = { x: 0, z: 0, h: 0, y: 0, k: 0 }, home = { x: 0, z: 0, h: 0 }, input = controls.state;
  const setts = (() => { const c = document.createElement('canvas'), i = W.tex.b.image; c.width = 720; c.height = 600; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, 720, 600); const d = g.getImageData(0, 0, 720, 600).data, o = new Uint8Array(720 * 600); for (let k = 0; k < o.length; k++) o[k] = d[k * 4 + 2] > 120; return (x, z) => { const a = floor((x - W.meta.x0) / W.meta.w * 720), b = floor((z - W.meta.z0) / W.meta.h * 600); return a >= 0 && b >= 0 && a < 720 && b < 600 && o[b * 720 + a] === 1; }; })();
  const cellOf = (x, z) => floor((x - W.meta.x0) * 3) * 65536 + floor((z - W.meta.z0) * 3), rails = new Set(); for (const l of W.things.rails) for (let i = 0; i + 3 < l.length; i += 2) { const dx = l[i + 2] - l[i], dz = l[i + 3] - l[i + 1], L = hypot(dx, dz) || 1; for (const o of [-.7175, .7175]) for (let t = 0; t < L; t += .15) rails.add(cellOf(l[i] + dx * t / L - dz / L * o, l[i + 1] + dz * t / L + dx / L * o)); }
  // slim street furniture that the mask leaves out; on a grid of 8 m squares
  const posts = new Map(), pk = (x, z) => floor(x / 8) * 4096 + floor(z / 8); for (const [n, r] of [['bollard', .1], ['lamp', .11], ['signal', .1]]) for (const p of W.things.points[n] || []) if (W.surface(p[0], p[1]) !== 0) { const k = pk(p[0], p[1]); posts.has(k) || posts.set(k, []); posts.get(k).push({ x: p[0], z: p[1], r }); }
  const near = []; let nearN = 0;
  function gather() {                                                                 // what could be hit in the next frame
    nearN = 0; const own = ctx.mods.street?.obstacles; for (const l of [ctx.mods.traffic?.obstacles, ctx.mods.people?.obstacles, own]) if (l) for (const o of l) { if (nearN < 60 && abs(o.x - S.x) < o.r + 4 && abs(o.z - S.z) < o.r + 4) near[nearN++] = o; }
    if (ctx.north) nearN = ctx.north.hits(S.x, S.z, near, nearN);
    if (!own) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = posts.get(pk(S.x + a * 8, S.z + b * 8)); if (l) for (const o of l) if (nearN < 60 && abs(o.x - S.x) < 4 && abs(o.z - S.z) < 4) near[nearN++] = o; }
  }
  const still0 = calm ? 0 : 1, drag = v => .07 + .011 * v * v;
  function height(x, z) { const g = W.ground(x, z), s = W.surface(x, z); return s === 4 ? g + .11 + .035 * abs(sin(g * PI / .155)) : s === 1 ? g : g + .11; }        // steps rattle

  /** Free space round a point f metres ahead and e metres to the right. */
  function space(f, e) { const x = S.x + sin(S.h) * f + cos(S.h) * e, z = S.z - cos(S.h) * f + sin(S.h) * e; let d = free(x, z); for (let i = 0; i < nearN; i++) if (near[i].r < .6) d = min(d, hypot(x - near[i].x, z - near[i].z) - near[i].r); return d; }

  function step(dt) {
    P0.x = S.x; P0.z = S.z; P0.h = S.h; P0.y = S.y; P0.k = S.k;
    const go = player.started && swoop >= 1, pedal = go ? input.pedal : 0, brake = go ? input.brake : 0, wish = go ? input.steer : 0, fx = sin(S.h), fz = -cos(S.h), surf = S.surf = W.surface(S.x + fx * .5, S.z + fz * .5) || S.surf;
    // steering: the faster, the gentler; the lean never asks for more than a third of a g
    S.st += (wish - S.st) * (1 - exp(-dt / (abs(wish) > abs(S.st) ? .16 : .11))); const kmax = min(.5, 3.2 / (S.v * S.v + .01)); S.k += (S.st * kmax - S.k) * (1 - exp(-dt / .06));
    // pedals, brakes, wind, hills
    const s = (W.ground(S.x + fx * 1.2, S.z + fz * 1.2) - W.ground(S.x - fx * .4, S.z - fz * .4)) / 1.6, steep = abs(s) > .3 || surf === 4, sprint = input.sprint && pedal > 0, soft = surf === 3 ? .62 : 1, top = pedal * (sprint ? 9.5 : 6.5) * soft * (steep ? s > 0 ? .17 : .36 : 1);
    let a = -clamp(9.81 * s / sqrt(1 + s * s), -1.7, 1.7), v = S.v; const still = abs(v) < .12 && pedal === 0;
    if (pedal > 0 && v < top) { let p = min(sprint ? 2.5 : 1.8, drag(top) + .9 * (top - v)); if (v < 1.1) p = max(p, .7 - a); a += p; }
    const rough = surf === 3 ? .35 + .1 * abs(v) : S.sett ? .06 : 0; if (abs(v) > .01) a -= sign(v) * (drag(v) + rough); if (steep && abs(v) > 2.3) a -= sign(v) * 7 * (abs(v) - 2.3); if (abs(v) > 11) a -= sign(v) * 4 * (abs(v) - 11);
    if (brake > 0 && v > .05) { v = max(0, v + min(a, 0) * dt - 4.8 * brake * dt); S.back = 0; } else if (brake > 0) { S.back += dt; if (S.back > .3) v += (-1.1 * brake - v) * (1 - exp(-dt / .25)); else v = min(v, 0) * exp(-dt * 8); } else if (still) { v *= exp(-dt * 14); S.back = 0; } else { S.back = 0; const w = v + a * dt; v = pedal === 0 && v * w < 0 ? 0 : w; if (v < 0 && pedal === 0) v *= exp(-dt * 5); }   // feet on the ground at rest, also on a hill
    // move, then push out of what is in the way
    let turn = clamp(v * S.k, -1.25, 1.25); if (abs(v) < .5) turn += wish * .75 * (1 - abs(v) * 2) * (pedal > 0 || brake > 0 || abs(v) < .1 && go ? 1 : 0);          // shuffle round on the spot
    S.h += turn * dt; const wx = sin(S.h) * v * dt, wz = -cos(S.h) * v * dt; S.x += wx; S.z += wz; let hit = 0, bump = 0;
    for (let n = 0; n < 4; n++) {
      let worst = .0008, nx = 0, nz = 0, at = 0, give = 1;
      for (const [o, r] of DISCS) {
        const px = S.x + sin(S.h) * o, pz = S.z - cos(S.h) * o, d = free(px, pz); if (r - d > worst) { const gx = free(px + .3, pz) - free(px - .3, pz), gz = free(px, pz + .3) - free(px, pz - .3), l = hypot(gx, gz); if (l > 1e-4) { worst = r - d; nx = gx / l; nz = gz / l; at = o; give = 1; } }
        if (n < 2) for (let i = 0; i < nearN; i++) { const b = near[i], ex = px - b.x, ez = pz - b.z, l = hypot(ex, ez), p = r * .8 + b.r - l; if (p > worst && l > 1e-3) { worst = p; nx = ex / l; nz = ez / l; at = o; give = b.r > .3 ? .3 : .6; } }
      }
      if (!nx && !nz) break; worst = min(worst * give, .12); const c = sin(S.h) * at * nz + cos(S.h) * at * nx, m = worst / (1 + c * c / RHO); S.x += nx * m; S.z += nz * m; S.h += c * m / RHO; hit += worst; if (!n && at > 1 && nx * sin(S.h) - nz * cos(S.h) < -.5) bump = nx * cos(S.h) + nz * sin(S.h) >= 0 ? 1 : -1;   // c > 0 swings clockwise
    }
    if (hit) { const got = ((S.x - P0.x) * sin(S.h) - (S.z - P0.z) * cos(S.h)) / dt, lost = v > 0 ? clamp(v - got, 0, v) : clamp(v - got, v, 0); if (abs(lost) > 1.1) { S.thud = max(S.thud, abs(lost)); S.vy += .12 * min(abs(lost), 5); } v -= lost; if (lost > .8) v = -min(.45, lost * .1); v *= 1 - .9 * dt; S.rub = .15; }
    // a tree or a post dead ahead: swing past it on the open side, a little before you touch it if you do not steer yourself
    const early = !bump && v > 1 && abs(wish) < .2 && space(1.15 + min(.3 * v, 1.3), 0) < .16; if (early || bump && (v > .05 || pedal > 0)) { const f = early ? 1.15 + min(.3 * v, 1.3) : 1.45, r = space(f, .9), l = space(f, -.9); if (max(l, r) > .32) S.h += (abs(r - l) < .12 ? bump || 1 : sign(r - l)) * (early ? 1.1 : 2.4) * dt; }
    S.rub = max(0, S.rub - dt); S.v = abs(v) < .004 ? 0 : v;
    // held against a wall: step back and turn to the open side
    if (pedal > 0 && S.v < .35 && S.rub > 0) { S.stuck += dt; if (S.stuck > .5) { if (!S.turn) { let l = 0, r = 0; for (let i = 1; i < 9; i++) { const e = i * .3; for (let d = .6; d < 7; d += .4) if (free(S.x + sin(S.h + e) * d, S.z - cos(S.h + e) * d) < .4) break; else r += d / i; for (let d = .6; d < 7; d += .4) if (free(S.x + sin(S.h - e) * d, S.z - cos(S.h - e) * d) < .4) break; else l += d / i; } S.turn = r >= l ? 1 : -1; } S.h += S.turn * 1.3 * dt; S.v = -.5; S.rub = .15; } if (S.stuck > 5) back(); } else { S.stuck = max(0, S.stuck - dt * 3); if (!S.stuck) S.turn = 0; }
    if (free(S.x, S.z) < .02) { S.bad = (S.bad || 0) + dt; if (S.bad > .12) back(); } else S.bad = 0;
    // height: both wheels, softened by tyres, arms and knees
    const ya = height(S.x + sin(S.h) * FRONT, S.z - cos(S.h) * FRONT), yb = height(S.x + sin(S.h) * REAR, S.z - cos(S.h) * REAR), Yt = mix(yb, ya, .35), wob = still0 * clamp(abs(S.v) / 5, 0, 1.2) * (surf === 3 ? .012 : S.sett ? .0065 : surf === 2 ? .0022 : .0014); S.dist += abs(S.v) * dt;
    const r = rails.size && rails.has(cellOf(S.x + sin(S.h) * FRONT, S.z - cos(S.h) * FRONT)); if (r && !S.rail && abs(S.v) > .8) { S.vy += .10; S.clunk = 1; } S.rail = r;
    if (abs(ya - (S.ya ?? ya)) > .06 && abs(S.v) > .5) S.clunk = 1; S.ya = ya; S.vy += ((Yt + wob * (sin(S.dist * 7.1) + sin(S.dist * 12.7 + 1) + .6 * sin(S.dist * 23.3)) - S.y) * 230 - S.vy * 21) * dt; S.vy = clamp(S.vy, -3, 3); S.y += S.vy * dt;
    if (abs(S.y - Yt) > .5) { S.y = Yt; S.vy = 0; } const pt = atan2(ya - yb, FRONT - REAR); S.pitch += (pt - S.pitch) * (1 - exp(-dt / .07));
    const lt = atan2(S.v * abs(S.v) * S.k, 9.81) * .8; S.roll += (lt - S.roll) * (1 - exp(-dt / .12)); S.bend += (clamp(S.k * 1.1 * (1 + abs(S.v) * .08) + (abs(S.v) < 1 ? S.st * .16 : 0), -.62, .62) - S.bend) * (1 - exp(-dt / .05)); S.spin = (S.spin + S.v * dt / WHEEL) % (2 * PI);
    if (pedal > 0 && S.v > .05 && S.v < top + .4) S.crank = (S.crank + S.v * dt / WHEEL / 2.7) % (2 * PI); S.push = mix(S.push || 0, pedal > 0 && S.v < top + .4 ? 1 : 0, 1 - exp(-dt / .15));
  }
  const clear = (x, z, h) => { for (const [o, r] of DISCS) if (free(x + sin(h) * o, z - cos(h) * o) < r + .06) return false; return true; };
  /** Puts you on the nearest free road or paving, facing about `heading`. */
  function goTo(x, z, heading = S.h) {
    [x, z] = W.hold(x, z); if (ctx.north && !ctx.north.ready(x, z)) { S.v = 0; ctx.north.jump(x, z).then(ok => ok && goTo(x, z, heading)); return true; } let best = null;   // a place that has to be fetched first: the screen goes dark for a moment
    search: for (let r = 0; r < 220; r += r < 12 ? .5 : 2) for (let i = 0, n = max(1, Math.round(r * 5)); i < n; i++) { const a = i / n * 2 * PI, u = x + sin(a) * r, v = z - cos(a) * r, s = W.surface(u, v); if (s !== 1 && s !== 2) continue; for (const e of [0, .35, -.35, .8, -.8, 1.57, -1.57, PI]) if (clear(u, v, heading + e)) { best = [u, v, heading + e]; break search; } }
    if (!best) return false; [S.x, S.z, S.h] = best; Object.assign(S, { v: 0, st: 0, k: 0, bend: 0, vy: 0, roll: 0, stuck: 0, turn: 0, thud: 0, bad: 0, ya: undefined }); S.y = mix(height(S.x + sin(S.h) * REAR, S.z - cos(S.h) * REAR), height(S.x + sin(S.h) * FRONT, S.z - cos(S.h) * FRONT), .35); Object.assign(P0, { x: S.x, z: S.z, h: S.h, y: S.y, k: 0 }); cam.h = S.h; cam.fresh = true; controls.look.x = controls.look.y = 0; acc = 0; return true;
  }
  const streets = []; for (const l of Object.values(W.names.streets).flat()) for (let i = 0; i + 3 < l.length; i += 2) streets.push([l[i], l[i + 1], l[i + 2], l[i + 3]]);
  /** Key R: onto the nearest street, along it, the way you were going. */
  function back() {
    if (ctx.north && !ctx.north.centre(S.x, S.z)) { const r = ctx.north.road(S.x, S.z, (x, z) => free(x, z) > .5); return r && r.d < 90 ? goTo(r.x, r.z, cos(r.h - S.h) < 0 ? r.h + PI : r.h) : goTo(S.x, S.z, S.h); }
    let bd = 1e9, bx = S.x, bz = S.z, bh = S.h; for (const [a, b, c, d] of streets) { const dx = c - a, dz = d - b, t = clamp(((S.x - a) * dx + (S.z - b) * dz) / (dx * dx + dz * dz || 1), 0, 1), px = a + dx * t, pz = b + dz * t, e = hypot(px - S.x, pz - S.z); if (e < bd && free(px, pz) > .5) { bd = e; bx = px; bz = pz; bh = atan2(dx, -dz); if (cos(bh - S.h) < 0) bh += PI; } }
    bd < 60 ? goTo(bx, bz, bh) : goTo(S.x, S.z, S.h);
  }

  // ---- camera: from the saddle, or following a few metres behind
  const cam = { h: 0, roll: 0, pitch: 0, lead: 0, fresh: true, way: 0, ch: 0, far: 3.3, up: 0, wide: 0, y: 0, lift: 0 }, eye = new THREE.Vector3(), own = new THREE.Vector3(), aim = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), from = new THREE.Vector3(), fromQ = new THREE.Quaternion();
  let view = q.get('cam') === 'chase' ? 'chase' : 'saddle';
  let swoop = calm || q.has('go') ? 1 : 0, acc = 0, wait = 0, lastBell = -9, foot = 1, grab = 0;
  { const [x, z, d] = (q.get('at') || '-163,112,92').split(',').map(Number); goTo(x, z, (d || 0) * PI / 180); Object.assign(home, { x: S.x, z: S.z, h: S.h }); }
  function ring() { lastBell = ctx.time || 0; player.bellAt = lastBell; sound.bell(); }
  function start() { player.started = true; sound.wake(); }
  controls.onBell = ring; controls.onReset = back;

  // two straight bones from a to b, bending towards pole; writes the bone matrices
  function reach(A, B, a, b, pole, l1, l2, side) {
    v1.subVectors(b, a); let L = v1.length(), f = 1; v1.multiplyScalar(1 / L); if (L > (l1 + l2) * .997) f = L / ((l1 + l2) * .997); l1 *= f; l2 *= f; const t = (l1 * l1 - l2 * l2 + L * L) / (2 * L), o = sqrt(max(0, l1 * l1 - t * t)); v2.copy(pole).addScaledVector(v1, -pole.dot(v1)).normalize(); v3.copy(a).addScaledVector(v1, t).addScaledVector(v2, o);
    v2.multiplyScalar(side); for (let i = 0; i < 2; i++) { const bone = i ? B : A, p = i ? v3 : a, r = i ? b : v3; v4.subVectors(p, r).normalize(); const z = tmpZ.copy(v2).addScaledVector(v4, -v2.dot(v4)).normalize(), x = tmpX.crossVectors(v4, z); bone.matrix.makeBasis(x, v4.multiplyScalar(f), z).setPosition(p); } return v3;
  }
  const NECK = bent(0, 1.47, -.01), WAIST = bent(0, 1.05, 0), jig = { y: 0, v: 0, r: 0, rv: 0 }; let up = 0, glance = 0, glanceAt = 9, breath = 0;
  /** turns `M` about the point p */
  const about = (M, p, x, y, z) => { mP.makeTranslation(p.x, p.y, p.z); M.multiply(mP).multiply(mR.makeRotationFromEuler(eu.set(x, y, z, 'YXZ'))).multiply(mP.makeTranslation(-p.x, -p.y, -p.z)); return M; };

  function pose(dt, t, al) {
    const x = mix(P0.x, S.x, al), z = mix(P0.z, S.z, al), h = mix(P0.h, S.h, al), y = mix(P0.y, S.y, al), moving = clamp(abs(S.v) / 1.2, 0, 1), sway = sin(S.crank) * S.push * moving, ease = k => 1 - exp(-dt / k);
    // out of the saddle to get away fast; one foot down at rest, the bike tipped towards it
    up += ((input.sprint && input.pedal > 0 && S.v > 1.2 && S.v < 8.2 ? 1 : 0) - up) * ease(.28); foot += ((abs(S.v) < .35 ? 1 : 0) - foot) * ease(.16); const rock = calm ? 0 : sway * up, tip = -.075 * foot, roll = S.roll + tip + rock * .075;
    group.position.set(x, y, z); group.quaternion.setFromEuler(eu.set(S.pitch, -h, -roll - sway * .006, 'YXZ'));
    steer.quaternion.setFromAxisAngle(AXIS, -S.bend + sway * .008 - rock * .03 + .0025 * sin(S.dist * 23) * moving * still0 - .10 * foot); fw.rotation.x = rw.rotation.x = -S.spin; cranks.rotation.x = -S.crank; steer.updateMatrix();
    // the shopping hops when the front wheel does
    { const a = clamp((S.vy - (jig.last ?? 0)) / max(dt, .004), -30, 30); jig.last = S.vy; const d = min(dt, .03); jig.v += (-a * .5 - jig.y * 900 - jig.v * 14) * d; jig.y = clamp(jig.y + jig.v * d, 0, .016); if (jig.y === 0 && jig.v < 0) jig.v *= -.3; jig.rv += ((S.roll - (jig.lr ?? 0)) * 30 - jig.r * 160 - jig.rv * 12) * d; jig.lr = S.roll; jig.r += jig.rv * d; load.position.y = calm ? 0 : jig.y; load.rotation.z = calm ? 0 : jig.r * .3; }
    // the body: pelvis on the saddle, chest over it, head level
    const L = controls.look, seat = 1 - cam.way, turn = clamp(L.x, -1.9, 1.9); breath += dt * (1.5 + abs(S.v) * .28); glanceAt -= dt; if (glanceAt < 0) { glance = glance ? 0 : S.v > 2 ? (sin(S.dist * 7) > -.3 ? -1.05 : 1.0) : 0; glanceAt = glance ? .8 : 9 + 9 * abs(sin(S.dist)); }
    cam.neck = (cam.neck ?? 0) + ((seat > .5 ? 0 : glance) + turn * .55 - clamp(S.k * S.v * .35, -.35, .35) - (cam.neck ?? 0)) * ease(.13); cam.twist = (cam.twist ?? 0) + (turn * .22 + (seat > .5 ? 0 : glance * .16) - (cam.twist ?? 0)) * ease(.2);
    const P = bodyBones[0].matrix.makeTranslation(-.030 * foot - rock * .035 + sway * .004, .095 * up - .012 * foot + .004 * cos(S.crank * 2) * moving, -.115 * up - .03 * foot); about(P, SEAT, -.12 * up, sway * .05 - S.bend * .08, tip * -.6 - rock * .05 + sway * .025 + S.roll * .12);
    about(bodyBones[1].matrix.copy(P), WAIST, -.05 * up - .06 * clamp(S.v / 9, 0, 1) * cam.way + .27 * seat * (1 - up * .4) + .007 * sin(breath) - .05 * pull, cam.twist - sway * .05 - S.bend * .15, -sway * .035 - rock * .07 + tip * -.5 + S.roll * .10); const C = bodyBones[1].matrix;
    about(head.matrix.copy(C), NECK, .05 * up - .10 * seat + S.pitch * .4 + clamp(-L.y, -.5, .5) * -.6, cam.neck, S.roll * .45 + rock * .06 + tip * -.2);
    // hands: brake finger, thumb to the bell
    pull += ((player.started ? input.brake : 0) - pull) * ease(.06); const since = t - lastBell, th = since < .55 ? sin(clamp(since / .16, 0, 1) * PI / 2) * (1 - step01(.3, .55, since)) : 0, flick = since > .1 && since < .6 ? sin((since - .1) * 60) * exp(-(since - .1) * 9) : 0;
    for (let i = 0; i < 2; i++) { const { s, bones, root } = hands[i]; levers[i].rotation.y = -s * pull * .15; bones[1].rotation.set(-.07 * pull, 0, 0); bones[2].rotation.set(-.30 * pull, 0, 0);
      if (s < 0) { bones[3].rotation.set(.95 * th, -.25 * th, -.35 * th); bones[4].rotation.set(.35 * th, 0, 0); }
      // arm: from the shoulder to just behind the wrist; the glove's cuff turns with the sleeve
      m1.multiplyMatrices(steer.matrix, root.matrix); wr.set(0, .017, .098).applyMatrix4(m1); sh.copy(SHOULDER); sh.x *= s; sh.applyMatrix4(C); pole.copy(ARMPOLE); pole.x *= s * (1 + .5 * up);
      elbow.copy(reach(bodyBones[BONE.arm[i]], bodyBones[BONE.arm[i] + 1], sh, wr, pole, L1, L2, -1)); m2.copy(m1).invert(); v4.copy(elbow).applyMatrix4(m2); v4.sub(v1.set(0, .017, .092)).normalize(); bones[5].quaternion.setFromUnitVectors(Z, v4); }
    hammer.matrix.copy(hammer0).multiply(m2.makeRotationZ(flick * .5 - th * .25));
    // legs: both on the pedals, or the left foot on the ground at rest
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, a = S.crank + (i ? 0 : PI), px = s * .122, py = BB.y + CRANK * cos(a), pz = BB.z - CRANK * sin(a); pedals[i].position.set(px, py, pz); pedals[i].rotation.x = .12 * sin(a); let ax = px, tilt = -.12 + .20 * sin(a + .5) - .12 * up, ay = py + .117, az = pz + .035 + .02 * tilt, yaw = -s * .07;
      if (!i && foot > .001) { const w = foot, c = cos(roll), q = sin(roll), gx = -.285, gy = .117; ax = mix(ax, gx * c + gy * -q, w); ay = mix(ay, gy * c - gx * q * -1, w) + .05 * sin(w * PI); az = mix(az, -.10, w); tilt = mix(tilt, 0, w); yaw = mix(yaw, .22, w); }
      ank.set(ax, ay, az); hipP.copy(HIP); hipP.x *= s; hipP.applyMatrix4(P); pole.set(s * (.10 + (i ? 0 : .25 * foot)), .35, -1); reach(bodyBones[BONE.leg[i]], bodyBones[BONE.leg[i] + 1], hipP, ank, pole, T1, T2, 1); bodyBones[BONE.leg[i] + 2].matrix.makeRotationFromEuler(eu.set(tilt, yaw, 0, 'YXZ')).setPosition(ank); }

    // the eye in the saddle
    if (cam.fresh) { cam.h = cam.ch = h; cam.y = y; cam.roll = 0; cam.fresh = false; cam.far = 3.3; cam.way = view === 'chase' ? 1 : 0; } let dh = h - cam.h; cam.h += dh * ease(.07); cam.roll += (S.roll * .42 - cam.roll) * ease(.1); cam.pitch += (S.pitch * .85 - cam.pitch) * ease(.25); cam.lead += (clamp(S.v * S.k * .22, -.16, .16) - cam.lead) * ease(.22);
    cam.wide += ((calm ? 0 : 6.5 * step01(2.5, 10, abs(S.v))) - cam.wide) * ease(.5); cam.way = clamp(cam.way + (view === 'chase' ? dt : -dt) * (calm ? 99 : 1.7), 0, 1);
    const tall = camera.aspect < 1; q1.setFromEuler(eu.set(S.pitch, -h, -S.roll, 'YXZ')); eye.set(sway * .007 - rock * .035, EYE + (tall ? .03 : 0) + (calm ? 0 : .055 * up) + .004 * cos(S.crank * 2) * S.push * moving * still0, (tall ? .09 : 0) - .085 - (calm ? 0 : .05 * up));     // a narrow screen sits back a little, so that both hands are in it
    eye.applyQuaternion(q1).add(group.position); own.copy(eye); e1.set((tall ? -.25 : -.178) + cam.pitch + L.y, -cam.h - cam.lead - L.x, -cam.roll + sway * .0035 - rock * .008); aim.setFromEuler(e1);
    if (cam.way > 0 && !watching) follow(dt, x, y, z, h);
  }
  /** The camera behind the rider: swings round a little late, comes closer in front of walls, rises over people. */
  function follow(dt, x, y, z, h) {
    const L = controls.look, e = cam.way * cam.way * (3 - 2 * cam.way), ease = k => 1 - exp(-dt / k); cam.ch += atan2(sin(h - cam.ch), cos(h - cam.ch)) * ease(.30); cam.y += (y - cam.y) * ease(.10);
    const a = cam.ch + L.x, sx = sin(a), cz = -cos(a), want = 2.45 + .05 * abs(S.v), high = clamp(1.78 - L.y * 1.5, .45, 3.4); let room = want;
    for (let d = .3; d <= want + .35; d += .15) { const px = x - sx * d, pz = z - cz * d; if (free(px, pz) < .30) { room = max(.35, d - .35); break; } let hit = false; for (let i = 0; i < nearN; i++) { const o = near[i]; if (o.r > .5 && hypot(o.x - px, o.z - pz) < o.r + .3) { hit = true; break; } } if (hit) { room = max(.35, d - .4); break; } }
    cam.far += (room - cam.far) * ease(room < cam.far ? .05 : .6); let lift = max(0, want - cam.far) * .22; const cx = x - sx * cam.far, cy = z - cz * cam.far; for (let i = 0; i < nearN; i++) { const o = near[i], d = hypot(o.x - cx, o.z - cy); if (o.r < .5 && d < 1.3) lift = max(lift, .62 * step01(1.3, .55, d)); } cam.lift += (lift - cam.lift) * ease(.22);
    v1.set(cx, max(cam.y, W.y(cx, cy) - .35) + high + cam.lift, cy); v2.set(x + sx * 1.6, cam.y + 1.16 + L.y * .9, z + cz * 1.6); m1.lookAt(v1, v2, Y); q1.setFromRotationMatrix(m1); if (!calm) q1.multiply(tmpQ.setFromAxisAngle(Z, -cam.roll * .3)); eye.lerp(v1, e); aim.slerp(q1, e);
  }
  let pull = 0;

  /** The slow look over the square before you start, and the way down to the saddle. */
  function overview(t) {                                                    // the bike stands to the right of the words on a wide screen, in the middle of a narrow one
    const wide = camera.aspect > 1, w = home.h - .38 + .045 * sin(t * .13), a = w + (wide ? min(.76, atan2(camera.aspect * .485, 1)) : 0), r = wide ? 5.6 : 7.5, g = W.y(home.x, home.z); let k = r; while (k > 2 && free(home.x - sin(a) * k, home.z + cos(a) * k) < .8) k -= .3;
    v1.set(home.x - sin(a) * k, g + 2.9 + .25 * sin(t * .21), home.z + cos(a) * k); m1.lookAt(v1, v2.set(v1.x + sin(w) * 10, v1.y - (wide ? 1.2 : 1.9), v1.z - cos(w) * 10), Y); q1.setFromRotationMatrix(m1);
  }

  function shadows() {
    group.updateMatrixWorld(true); for (const c of copies.children) c.visible = c.userData.of?.visible ?? true;
    v1.copy(group.position); v1.y += .85; v2.set(sin(S.h), 0, -cos(S.h)); v1.addScaledVector(v2, .5); camS.position.copy(v1).addScaledVector(W.sunDir, 3); camS.lookAt(v1); camT.position.copy(v1); camT.position.y += 3; camT.up.copy(v2); camT.lookAt(v1); for (const [c, r, u] of [[camS, rtS, self.uSelfM], [camT, rtT, self.uTopM]]) { c.updateMatrixWorld(); u.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); renderer.setRenderTarget(r); renderer.render(copies, c); } renderer.setRenderTarget(null);
  }

  function update(dt, t) {
    controls.update(dt, S.v); if (watching && !shown) return; if (ctx.north?.busy) dt = 0; gather();
    if (player.started && swoop < 1) { if (!wait) { overview(t); from.copy(camera.position); fromQ.copy(camera.quaternion); wait = 1; sound.wake(); } swoop = min(1, swoop + dt / 3.4 * (input.pedal > 0 ? 2 : 1)); }
    acc += dt; let n = 0; const H = 1 / 120; while (acc >= H && n++ < 14) { step(H); acc -= H; } if (n > 13) acc = 0; pose(dt, t, clamp(acc / H, 0, 1)); trip += abs(S.v) * dt; drawDial(abs(S.v));
    if (!watching) {
      if (swoop >= 1) { camera.position.copy(eye); camera.quaternion.copy(aim); }
      else if (!player.started) { overview(t); camera.position.copy(v1); camera.quaternion.copy(q1); }
      else { const e = swoop * swoop * swoop * (swoop * (swoop * 6 - 15) + 10), a = 1 - e; v3.set(eye.x - sin(S.h) * 3.2, eye.y + 1.5, eye.z + cos(S.h) * 3.2); camera.position.set(a * a * from.x + 2 * a * e * v3.x + e * e * eye.x, a * a * from.y + 2 * a * e * v3.y + e * e * eye.y, a * a * from.z + 2 * a * e * v3.z + e * e * eye.z); camera.quaternion.copy(fromQ).slerp(aim, step01(.05, .95, e)); }
      head.material = camera.position.distanceTo(own) < .55 ? ghost : mat; const fov = (camera.aspect < 1 ? 82 : 68) + (swoop >= 1 ? cam.wide : 0); if (abs(fov - camera.fov) > .01) { camera.fov = fov; camera.updateProjectionMatrix(); }
    }
    if (shown) shadows();
    player.pos.set(mix(P0.x, S.x, clamp(acc * 120, 0, 1)), 0, mix(P0.z, S.z, clamp(acc * 120, 0, 1))); player.pos.y = W.y(player.pos.x, player.pos.z); player.heading = S.h; player.speed = S.v;
    sound.update(dt, { v: S.v, surf: S.surf, sett: S.sett = S.surf === 2 && setts(S.x, S.z), pedal: S.push || 0, brake: input.brake, clunk: S.clunk || 0, thud: S.thud, rub: S.rub, x: S.x, z: S.z, heading: S.h }); S.clunk = 0; S.thud = 0;
  }
  if (q.has('go')) start(); update(0, 0);
  /** 'saddle' or 'chase'; without a name it changes from one to the other */
  function setView(v) { view = v === 'saddle' || v === 'chase' ? v : view === 'saddle' ? 'chase' : 'saddle'; return view; }
  return { group, update, goTo, ring, start, reset: back, setMuted, controls, state: S, setView, get view() { return view; }, get trip() { return trip; } };
}

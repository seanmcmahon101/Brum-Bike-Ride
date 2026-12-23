// The bike you ride: how it moves, what you see from the saddle, and the rider who casts the shadow.
// Model units are metres in the bike's own frame: x right, y up, z backwards; the origin is on the ground under your eyes.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { cityLight } from './world.js';
import { createControls } from './controls.js';
import { createSound, setMuted } from './sound.js';

const { sin, cos, atan2, hypot, PI, abs, min, max, exp, sqrt, sign, floor } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t, step01 = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, f) => new THREE.Vector3(x, y, -f);                       // f = metres forward
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

// ---- where things sit on the bike
const EYE = 1.62, WHEEL = .34, FRONT = 1.05, REAR = -.05, BB = V(0, .29, .38), CRANK = .165;
const TILT = 70 * PI / 180, AXIS = new THREE.Vector3(0, sin(TILT), cos(TILT)), PIVOT = V(0, 1.0, .76);   // the line the bars turn about
const SWEEP = 14 * PI / 180, GRIP_R = .0165;
const GRIP = V(.262, 1.166, .708), GA = V(cos(SWEEP), -.035, -sin(SWEEP)).normalize(), GZ = new THREE.Vector3().crossVectors(GA, Y).normalize(), GU = new THREE.Vector3().crossVectors(GZ, GA);   // middle of the right grip; its axis outwards, back and up
const KIND = { plain: 0, rubber: 1, leather: 2, cloth: 3, tyre: 4, denim: 5, knit: 6 };
const LOOKS = {
  paint: { c: 0x0c5a68, r: .3, m: .15 }, silver: { c: 0xc9cbcc, r: .26, m: 1 }, satin: { c: 0xa9acae, r: .42, m: 1 }, dark: { c: 0x17181a, r: .42 }, matt: { c: 0x1b1c1e, r: .78 }, chrome: { c: 0xdfe2e4, r: .12, m: 1 },
  brass: { c: 0xd9a648, r: .2, m: 1 }, rubber: { c: 0x1d1d1f, r: .85, k: KIND.rubber }, tyre: { c: 0x232324, r: .92, k: KIND.tyre }, stripe: { c: 0xb9bab6, r: .5 }, lens: { c: 0xf4f6f8, r: .1 }, red: { c: 0xb3121a, r: .22 }, cable: { c: 0x141516, r: .5 },
  jacket: { c: 0x3b4c5c, r: .82, k: KIND.cloth }, knit: { c: 0x18202c, r: .95, k: KIND.knit }, jeans: { c: 0x33415a, r: .93, k: KIND.denim }, shoe: { c: 0x6b4a33, r: .6 }, sole: { c: 0xd9d4c8, r: .8 }, helmet: { c: 0xe8e6df, r: .35 }, hair: { c: 0x2c2019, r: .8 }, skin: { c: 0xb98a6c, r: .6 }, saddle: { c: 0x2a1c14, r: .5 }, white: { c: 0xe6e6e2, r: .5 }, amber: { c: 0xe38416, r: .25 },
};

// ---- building geometry: everything rigid ends up in a few meshes that share one material; colour, roughness, metal and pattern live in the vertices
class Kit {
  p = []; n = []; c = []; m = []; s = []; i = []; b = []; w = [];
  add(g, look, M, bone) {                                                  // bone: index, or (x, y, z) -> [i, j, weight of j]
    const L = typeof look === 'string' ? LOOKS[look] : look, k0 = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, S = g.attributes.aS, col = new THREE.Color(L.c), v = new THREE.Vector3(), nm = M && new THREE.Matrix3().getNormalMatrix(M), flip = M && M.determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i); if (this.b && bone != null) { const q = typeof bone === 'number' ? [bone, 0, 0] : bone(v.x, v.y, v.z); this.b.push(q[0], q[1], 0, 0); this.w.push(1 - q[2], q[2], 0, 0); }
      if (M) v.applyMatrix4(M); this.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i); if (M) v.applyMatrix3(nm).normalize(); this.n.push(v.x, v.y, v.z);
      this.c.push(col.r, col.g, col.b); this.m.push(L.r ?? .6, L.m ?? 0, L.k ?? 0, L.ao ?? 1); S ? this.s.push(S.getX(i), S.getY(i), S.getZ(i)) : this.s.push(0, 0, 0);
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
/** A round bar along a curve. rad: number or t -> radius; flat squeezes it along `up`; ends are rounded off. */
function tube(pts, rad, { seg = 32, sides = 12, flat = 1, up, dome = .5, bump } = {}) {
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
  const lo = [-.078, -.046, -.098], n = [.140, .104, .240].map(v => (Math.ceil(v / res / 8) + 1) * 8), [nx, ny, nz] = n, F = new Float32Array(nx * ny * nz), live = [], half = res * 4;
  for (let c = 0; c < nz; c += 8) for (let b = 0; b < ny; b += 8) for (let a = 0; a < nx; a += 8) { const d = dist(lo[0] + a * res + half, lo[1] + b * res + half, lo[2] + c * res + half), on = abs(d) < res * 8.2; if (on) live.push(a, b, c); for (let k = c; k < c + 8; k++) for (let j = b; j < b + 8; j++) for (let i = a, o = (k * ny + j) * nx + a; i < a + 8; i++, o++) F[o] = on ? dist(lo[0] + i * res, lo[1] + j * res, lo[2] + k * res) : d; }
  const id = new Int32Array(F.length).fill(-1), pos = [], cells = [];
  for (let l = 0; l < live.length; l += 3) for (let k = live[l + 2]; k < min(live[l + 2] + 8, nz - 1); k++) for (let j = live[l + 1]; j < min(live[l + 1] + 8, ny - 1); j++) for (let i = live[l]; i < min(live[l] + 8, nx - 1); i++) {
    const o = (k * ny + j) * nx + i; let sx = 0, sy = 0, sz = 0, m = 0;
    for (let e = 0; e < 12; e++) { const ax = e >> 2, u = e & 1, v = e >> 1 & 1, c = ax === 0 ? [0, u, v] : ax === 1 ? [u, 0, v] : [u, v, 0], q = o + c[0] + c[1] * nx + c[2] * nx * ny, w = q + (ax === 0 ? 1 : ax === 1 ? nx : nx * ny), A = F[q], B = F[w]; if (A < 0 === B < 0) continue; const t = A / (A - B); sx += c[0] + (ax === 0 ? t : 0); sy += c[1] + (ax === 1 ? t : 0); sz += c[2] + (ax === 2 ? t : 0); m++; }
    if (m) { id[o] = pos.length / 3; cells.push(o); pos.push(lo[0] + (i + sx / m) * res, lo[1] + (j + sy / m) * res, lo[2] + (k + sz / m) * res); }
  }
  const ix = [], quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? ix.push(a, b, c, a, c, d) : ix.push(a, c, b, a, d, c); }, sx = 1, sy = nx, sz = nx * ny;
  for (const o of cells) { const s = F[o] < 0; if (s !== F[o + sx] < 0) quad(id[o], id[o - sy], id[o - sy - sz], id[o - sz], !s); if (s !== F[o + sy] < 0) quad(id[o], id[o - sz], id[o - sz - sx], id[o - sx], !s); if (s !== F[o + sz] < 0) quad(id[o], id[o - sx], id[o - sx - sy], id[o - sy], !s); }
  // what each point of the skin is: colour, seams, creases, and which bone moves it
  const N = pos.length / 3, nor = new Float32Array(N * 3), col = new Float32Array(N * 3), aM = new Float32Array(N * 4), aS = new Float32Array(N * 3), bi = new Uint16Array(N * 4), bw = new Float32Array(N * 4), base = new THREE.Color(0x635f59), worn = new THREE.Color(0x85817a), deep = new THREE.Color(0x2a2b2d), cuffC = new THREE.Color(0x1f2022), C = new THREE.Color(), all = [...FINGERS, THUMB], sk = [...fs, th], e = .0006;
  for (let q = 0; q < N; q++) {
    let x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2], gx = 0, gy = 0, gz = 0;
    for (let r = 0; r < 2; r++) { gx = dist(x + e, y, z) - dist(x - e, y, z); gy = dist(x, y + e, z) - dist(x, y - e, z); gz = dist(x, y, z + e) - dist(x, y, z - e); const l = 1 / (hypot(gx, gy, gz) || 1); gx *= l; gy *= l; gz *= l; if (!r) { const d = clamp(dist(x, y, z), -res, res); x -= gx * d; y -= gy * d; z -= gz * d; } }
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
    s.fragmentShader = `varying vec4 vM; varying vec3 vS, vRest, vWp; uniform sampler2DShadow uSelf; uniform sampler2D uTop; uniform mat4 uSelfM, uTopM; uniform vec4 uSize;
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
        return 0.; }
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      float selfSun(vec3 n) { vec3 c = (uSelfM * vec4(vWp + n * .004, 1.)).xyz * .5 + .5; if (any(greaterThan(abs(c - .5), vec3(.5)))) return 1.; float a = ign(gl_FragCoord.xy) * 6.2832, o = 0.; c.z -= .0006;
        ${[0, 1, 2, 3, 4].map(i => `o += texture(uSelf, vec3(c.xy + vec2(cos(a + ${(i * 2.39996).toFixed(4)}), sin(a + ${(i * 2.39996).toFixed(4)})) * uSize.x * ${sqrt((i + .5) / 5).toFixed(4)}, c.z));`).join(' ')} return o * .2; }
      float selfSky(vec3 n) { vec3 c = (uTopM * vec4(vWp + n * .005, 1.)).xyz * .5 + .5; if (any(greaterThan(abs(c.xy - .5), vec2(.49)))) return 1.; float a = ign(gl_FragCoord.yx + 7.) * 6.2832, o = 0.;
        for (int i = 0; i < ${n}; i++) { float q = (float(i) + .5) / ${n}., r = mix(.006, .13, q * q), t = a + float(i) * 2.39996, h = (c.z - textureLod(uTop, c.xy + vec2(cos(t), sin(t)) * r * uSize.y, 0.).r) * uSize.z; o += smoothstep(.35, 1.5, h / r); } return 1. - .82 * o / ${n}.; }
      int kind; float rl, pxl;\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        kind = int(vM.z + .5); pxl = length(fwidth(vRest)) * .7; float wear = n3(vRest * 38.);
        if (kind == 2) { float st = step(.38, fract(vS.y / .0032)) * line(abs(vS.x) - .0021, .0006, pxl) * smoothstep(.0024, .0012, pxl); diffuseColor.rgb *= mix(.78, 1.16, wear) * (1. - .55 * line(vS.x, .0009, pxl)) * (1. - .3 * line(vS.z, .001, pxl)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.68, .66, .6), st * .85); }
        else if (kind == 3) diffuseColor.rgb *= mix(.82, 1.12, wear); else if (kind == 5) diffuseColor.rgb *= mix(.7, 1.25, wear) * (1. + .35 * smoothstep(.012, .004, abs(vS.x - .5))); else if (kind == 4 || kind == 1) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .11, .1), smoothstep(.45, .9, wear) * .35);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vM.x + (n3(vRest * 90.) - .5) * .1, .06, 1.);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.y;')
      .replace('#include <normal_fragment_maps>', `if (kind > 0) { vec3 px = dFdx(vRest), py = dFdy(vRest), sx = dFdx(vS), sy = dFdy(vS); if (length(sx) + length(sy) > pxl * 14.) { sx = sy = vec3(0.); }
          float h = relief(kind, vS, vRest, pxl), hx = relief(kind, vS + sx, vRest + px, pxl) - h, hy = relief(kind, vS + sy, vRest + py, pxl) - h; vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), r1 = cross(dy, normal), r2 = cross(normal, dx); float dt = dot(dx, r1); vec3 g = sign(dt) * (hx * r1 + hy * r2); normal = normalize(abs(dt) * normal - g); }`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= selfSun(wn);'))
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nvec3 wn = normalize((vec4(nonPerturbedNormal, 0.) * viewMatrix).xyz);')
      .replace('#include <aomap_fragment>', `float am = vM.w * selfSky(wn); reflectedLight.indirectDiffuse *= am; reflectedLight.indirectSpecular *= mix(am, 1., .15); reflectedLight.directDiffuse *= mix(1., vM.w, .45);
        if (kind == 3 || kind == 5) reflectedLight.indirectDiffuse *= 1. + .5 * pow(1. - saturate(dot(normal, normalize(vViewPosition))), 3.);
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
  k.both(tube(half, t => .0111 + .0016 * step01(.18, .02, t), { seg: 60, sides: 18 }), 'silver').add(tube([V(-.05, 1.135, .755), V(.05, 1.135, .755)], .0128, { seg: 2, sides: 18 }), 'silver');
  const G = q => HAND.clone().multiply(new THREE.Matrix4().makeRotationZ(-PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, q, 0));     // lathe axis along the grip, outwards
  const prof = [[.0113, -.067], [.0195, -.067], [.0203, -.0655], [.0203, -.063], [.0195, -.0615], [GRIP_R, -.0605]]; for (let i = 1; i < 14; i++) prof.push([GRIP_R + .0003 * sin(i), -.0605 + i * .0089]); prof.push([GRIP_R, .062], [.0188, .063], [.0192, .0655], [.018, .0685], [.012, .07], [0, .0705]);
  { const g = turn(prof, 28), P = g.attributes.position, s = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { s[i * 3] = P.getY(i); s[i * 3 + 1] = atan2(P.getZ(i), P.getX(i)) * GRIP_R; } g.setAttribute('aS', new THREE.BufferAttribute(s, 3)); k.both(g, 'rubber', G(0)); }
  for (const s of [1, -1]) {
    const M = s > 0 ? new THREE.Matrix4() : new THREE.Matrix4().makeScale(-1, 1, 1), g = (a, f, u) => onGrip(a, f, u), A = (geo, look, m = new THREE.Matrix4()) => k.add(geo, look, M.clone().multiply(m));
    A(turn([[.0112, -.008], [.0165, -.008], [.0172, -.0065], [.0172, .0065], [.0165, .008], [.0112, .008]], 24), 'dark', G(-.124));                     // brake clamp and its arm to the lever
    A(tube([g(-.124, .008, -.002), g(-.122, .022, -.002), g(-.112, .031, -.002)], t => mix(.0085, .0095, t), { flat: .8, up: GU, seg: 8 }), 'dark'); A(tube([g(-.112, .031, -.010), g(-.112, .031, .008)], .0062, { seg: 1, sides: 12 }), 'satin'); A(tube([g(-.112, .031, .0075), g(-.112, .031, .0115)], .0038, { seg: 1, sides: 6, dome: .2 }), 'silver');
    A(tube([g(-.128, .017, -.002), g(-.148, .022, -.001)], .0055, { seg: 2, sides: 10, dome: .2 }), 'silver');                                          // cable adjuster
    if (s > 0) {                                                                                                                                        // twist shifter with its little numbers
      A(turn([[.0112, -.019], [.0185, -.019], [.0196, -.017], [.0196, -.002], [.0182, 0], [.0182, .017], [.0172, .019], [.0112, .019]], 28), 'dark', G(-.089)); for (let i = 0; i < 18; i++) { const a = i / 18 * 2 * PI; A(box(.015, .0022, .0026, .0008, 1), 'matt', HAND.clone().multiply(new THREE.Matrix4().makeTranslation(-.0805, cos(a) * .0184, sin(a) * .0184)).multiply(new THREE.Matrix4().makeRotationX(a))); }
      for (let i = 0; i < 3; i++) { const a = .62 + (i - 1) * .34; A(box(.0075, .0008, .0016, .0003, 1), i ? 'white' : 'amber', HAND.clone().multiply(new THREE.Matrix4().makeTranslation(-.0985, cos(a) * .0197, sin(a) * .0197)).multiply(new THREE.Matrix4().makeRotationX(a))); }
    }
  }
  // housings: right brake to the front wheel, left brake and gears to the frame
  const o = (s, a, f, u) => { const p = onGrip(a, f, u); p.x *= s; return p; }, c = (pts, r = .0026) => k.add(tube(pts, r, { seg: 44, sides: 7 }), 'cable');
  c([o(1, -.145, .022, -.001), o(1, -.185, .05, .012), V(.052, 1.135, .872), V(.012, 1.04, .90), V(-.012, .90, .885), V(-.02, .765, .892)]); c([o(-1, -.145, .022, -.001), o(-1, -.19, .055, .014), V(-.03, 1.128, .868), V(.016, 1.035, .86), V(.03, .95, .81)]); c([o(1, -.106, -.012, -.012), o(1, -.15, .012, -.026), V(.07, 1.085, .81), V(.024, 1.0, .825), V(.032, .92, .80)], .0024);
  k.add(tube([V(0, .97, .771), V(0, 1.06, .738), V(0, 1.092, .7265)], .0145, { seg: 8, sides: 20 }), 'silver').add(tube([V(0, 1.088, .722), V(0, 1.112, .728), V(0, 1.132, .752)], t => mix(.0165, .0175, t), { seg: 14, sides: 20, flat: .92 }), 'silver');
  k.add(turn([[0, -.026], [.019, -.026], [.0212, -.024], [.0212, .024], [.019, .026], [0, .026]], 28), 'silver', along(V(0, 1.135, .755), X)); for (const x of [-.016, .016]) for (const u of [-.013, .013]) k.add(turn([[0, 0], [.0042, 0], [.0042, .0035], [.003, .0045], [0, .0045]], 10), 'dark', along(V(x, 1.135 + u, .755 + .0165), V(0, 0, 1)));
  k.add(turn([[.0135, 0], [.021, .001], [.0225, .006], [.0225, .013], [.019, .017], [.0148, .019]], 24), 'satin', along(V(0, 1.004, .7585), AXIS));
  // fork, lamp, mudguard with its stays
  k.add(tube([V(-.05, .722, .868), V(-.03, .748, .853), V(0, .756, .85), V(.03, .748, .853), V(.05, .722, .868)], .0165, { seg: 20, sides: 14 }), 'paint'); k.both(tube([V(.05, .73, .864), V(.054, .6, .912), V(.054, .45, .975), V(.053, .345, FRONT)], t => mix(.0155, .0095, t), { seg: 26, sides: 12 }), 'paint'); k.both(turn([[0, 0], [.0095, 0], [.0095, .006], [.006, .010], [0, .0105]], 12), 'silver', along(V(.056, WHEEL, FRONT), X));
  guard(.371, -1.75, .62, .031, LOOKS.paint, k, WHEEL, FRONT); for (const s of [1, -1]) for (const a of [-1.45, .5]) k.add(tube([V(s * .05, WHEEL + .004, FRONT), V(s * .036, WHEEL + .36 * cos(a), FRONT + .36 * sin(a))], .0021, { seg: 1, sides: 6 }), 'silver');
  // the carrier: a tray of round steel bars with a wooden-free, plain hire-bike look
  const hoop = (y, x, f0, f1, r, look) => { const e = .035, P = []; for (const [cx, cf, a] of [[x - e, f1 - e, 0], [x - e, f0 + e, 1], [-x + e, f0 + e, 2], [-x + e, f1 - e, 3]]) for (let i = 0; i <= 3; i++) { const q = PI / 2 * (1 - a) - i / 3 * PI / 2; P.push(V(cx + cos(q) * e, y, cf + sin(q) * e)); } P.push(P[0].clone()); k.add(tube(P, r, { seg: 90, sides: 9, dome: 0 }), look); };
  hoop(.80, .155, .965, 1.33, .0058, 'matt'); hoop(.90, .175, .945, 1.36, .0062, 'matt'); for (const x of [-.115, -.077, -.038, 0, .038, .077, .115]) k.add(tube([V(x, .80, .967), V(x, .80, 1.328)], .0034, { seg: 1, sides: 7 }), 'matt');
  for (const s of [-1, 1]) for (const f of [1.0, 1.10, 1.20, 1.295]) k.add(tube([V(s * .155, .80, f), V(s * .175, .90, f + (f - 1.15) * .06)], .0034, { seg: 1, sides: 7 }), 'matt'); for (const x of [-.10, -.05, 0, .05, .10]) for (const [a, b] of [[1.33, 1.36], [.965, .945]]) k.add(tube([V(x, .80, a), V(x * 1.1, .90, b)], .0034, { seg: 1, sides: 7 }), 'matt');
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
function frame(k) {
  k.add(tube([V(0, .775, .842), V(0, 1.0, .760)], .0235, { seg: 2, sides: 20, dome: .15 }), 'paint'); for (const [y, e] of [[.772, -1], [1.0, 1]]) k.add(turn([[0, 0], [.0255, 0], [.0262, .003], [.0255, .010], [.018, .012]], 22), 'satin', along(V(0, y, .7600 + (1 - y) / 2.747), AXIS.clone().multiplyScalar(e)));
  k.add(tube([V(0, .885, .80), V(0, .75, .755), V(0, .54, .64), V(0, .37, .49), BB], t => mix(.027, .031, t), { seg: 40, sides: 18, flat: .85, up: X }), 'paint').add(tube([BB, V(0, .56, .235), V(0, .80, .115)], .0185, { seg: 10, sides: 16 }), 'paint').add(tube([V(0, .78, .125), V(0, .885, .072)], .0135, { seg: 2, sides: 14 }), 'silver');
  k.add(tube([V(0, .52, .635), V(0, .50, .45), V(0, .52, .262)], .0135, { seg: 20, sides: 12 }), 'paint'); k.both(tube([V(.03, .29, .37), V(.052, .30, .2), V(.062, WHEEL, REAR)], .0105, { seg: 14, sides: 10 }), 'paint').both(tube([V(.02, .74, .145), V(.05, .62, .06), V(.062, WHEEL, REAR)], .0085, { seg: 14, sides: 10 }), 'paint');
  k.add(turn([[0, -.036], [.022, -.036], [.024, -.032], [.024, .032], [.022, .036], [0, .036]], 20), 'satin', along(BB, X)); guard(.371, -2.05, .75, .031, LOOKS.paint, k, WHEEL, REAR); k.both(tube([V(.056, WHEEL, REAR), V(.034, WHEEL + .1, REAR - .355)], .0022, { seg: 1, sides: 6 }), 'silver');
  k.add(sheet(64, 8, (u, v) => { const a = u * 2 * PI, q = cos(a) > 0 ? .115 : .062, f = cos(a) > 0 ? .38 : REAR, r = q * min(1, sin(v * PI) * 1.6 + (v > .5 ? .72 : 0)); return [.058 + v * .024, mix(.29, WHEEL, cos(a) > 0 ? 0 : 1) + sin(a) * r, -(f + cos(a) * r)]; }, true, false), 'dark');   // chain case
  k.add(sheet(28, 18, (u, v) => { const a = u * 2 * PI, t = v, w = mix(.082, .017, step01(.12, .72, t)) * min(1, sqrt(max(0, sin(min(t * 7, 1) * PI / 2))) + .02) * min(1, sqrt(max(0, (1 - t) * 14)) + .02), h = .032 * min(1, (1 - t) * 9 + .15), s = sin(a), y = s > 0 ? s ** .8 * .018 : -((-s) ** .7) * h; return [cos(a) * w * (s < 0 ? .93 : 1), .915 + y + .012 * (t - .5) ** 2 * 4, -(-.09 + t * .27)]; }, true, false), 'saddle');
  k.add(box(.05, .034, .022, .007, 3), 'red', at(0, WHEEL + .235, REAR - .312, -.65)); k.add(tube([V(-.05, .31, .1), V(-.11, .05, .03)], .008, { seg: 1, sides: 8 }), 'dark');
}
const LEVER = (() => { const o = onGrip(-.112, .031, 0); return new THREE.Matrix4().makeBasis(GA, GU, GZ).setPosition(o); })();           // pivot of the right brake lever
const leverKit = () => new Kit().add(tube([new THREE.Vector3(-.002, 0, .002), new THREE.Vector3(.014, .001, -.014), new THREE.Vector3(.036, .0035, -.028), new THREE.Vector3(.070, .005, -.0345), new THREE.Vector3(.100, .0045, -.035), new THREE.Vector3(.120, .003, -.039)], t => mix(.0082, .0066, step01(0, .4, t)) + .0014 * step01(.88, .97, t), { seg: 40, sides: 14, flat: .62, up: Y, dome: .9 }), 'silver');

// ---- the rider: a jacket, jeans and shoes on eleven bones
const L1 = .325, L2 = .345, T1 = .43, T2 = .43, SHOULDER = V(.158, 1.400, -.05), HIP = V(.088, .95, -.05);
const keys = (k, y) => { let i = 1; while (i < k.length - 1 && k[i][0] < y) i++; const [a, p] = k[i - 1], [b, q] = k[i], t = clamp((y - a) / (b - a), 0, 1); return mix(p, q, t * t * (3 - 2 * t)); };
/** Cloth round a limb that hangs down -y from its joint. ks: [distance, radius]; ends turned in, so that you never look through. */
function limb(k, look, ks, y0, y1, bones, joint, { ex = 1, ez = 1, folds = .0035, seg = 110, seed = 1, side = 40 } = {}) {
  const fold = (y, a) => { const e = (.35 + .65 * sin(a * .5 + y * 17 + seed) ** 2) * ( step01(.17, 0, abs(y - joint)) * 1.3 + .35 + step01(.10, .03, abs(y - y1)) * .8) * step01(-.002, .02, y1 - y), p = y * 104 + 2.9 * sin(a + seed + y * 9) + 1.3 * sin(a * 2 + y * 31 + seed * 2), q = y * 57 - 3.4 * sin(a + seed * 3) + sin(y * 47); return folds * e * ((1 - abs(sin(p * .5))) ** 1.6 * 1.1 + (1 - abs(sin(q * .5))) ** 2 * .9 - .55); };
  k.add(sheet(side, seg, (u, v) => { const a = -u * 2 * PI, w = v * 1.06, y = w <= 1 ? mix(y0, y1, w) : y1 - (w - 1) * .5, r = keys(ks, y) + (w <= 1 ? fold(y, a) : -.004) - .0016 * step01(.985, 1.0, w); return [cos(a) * r * ex, -y, sin(a) * r * ez]; }, true, false, 1, y1 - y0), look, null, (x, y) => [bones[0], bones[1], step01(joint - .055, joint + .055, -y)]);
}
function rider() {
  const k = new Kit(), arm = [[-.066, .002], [-.062, .022], [-.050, .038], [-.02, .055], [.03, .062], [.08, .062], [.2, .055], [L1, .0505], [L1 + .1, .0505], [L1 + .24, .0415], [L1 + L2, .0385]], leg = [[0, .088], [.1, .086], [.3, .068], [T1, .060], [T1 + .15, .061], [T1 + T2 - .06, .057], [T1 + T2, .062]];
  for (const s of [0, 1]) {
    const b = [1 + s * 2, 2 + s * 2], o = { ex: 1.06, ez: .88, seed: s * 2.3 + 1, folds: .0056, seg: 170, side: 52 }, L = L1 + L2;
    limb(k, 'jacket', arm, -.066, L - .030, b, L1, o); limb(k, 'knit', [[L - .036, .0385], [L - .028, .0402], [L - .008, .0388], [L, .0372]], L - .036, L + .004, [b[1], b[1]], 9, { ex: 1.06, ez: .88, folds: .0004, seg: 18, side: 52 });
    
    limb(k, 'jeans', leg, -.05, T1 + T2, [5 + s * 3, 6 + s * 3], T1, { folds: .0045, seg: 90, side: 30, seed: s + 4, ez: 1.04 });
    const F = 7 + s * 3; k.add(sheet(24, 22, (u, v) => { const a = u * 2 * PI, f = mix(-.075, .205, v), w = mix(.034, .047, step01(.1, .75, v)) * sqrt(max(0, 1 - max(0, (v - .8) / .2) ** 2.4)) * sqrt(min(1, v * 9 + .02)), h = mix(.052, .022, step01(.25, .85, v)) * sqrt(max(.0, 1 - max(0, (v - .82) / .18) ** 2.2)) * sqrt(min(1, v * 9 + .05)); return [cos(a) * w, -.062 + max(sin(a), -.35) * h + (v < .4 && sin(a) > 0 ? .012 : 0), -f]; }, true, false), 'shoe', null, F);
    k.add(sheet(24, 14, (u, v) => { const a = u * 2 * PI, t = u * 24 | 0, w = .049, f = .065 + cos(a) * .147, x = sin(a) * w * (f > .09 ? 1.04 : .86), q = [[0, -.074], [.97, -.074], [1, -.080], [1, -.098], [.97, -.103], [0, -.103]], i = min(4, floor(v * 5)), e = v * 5 - i, R = mix(q[i][0], q[i + 1][0], e); return [x * R, mix(q[i][1], q[i + 1][1], e), -(.065 + (f - .065) * R)]; }, true, false), 'sole', null, F);
  }
  const T = [[.89, .150, .112, -.06], [.93, .162, .120, -.06], [1.02, .158, .118, -.06], [1.16, .172, .120, -.055], [1.28, .186, .118, -.05], [1.37, .200, .104, -.05], [1.425, .192, .086, -.05], [1.455, .130, .066, -.05], [1.468, .070, .05, -.05], [1.472, .002, .002, -.05]];
  k.add(sheet(40, 60, (u, v) => { const a = -u * 2 * PI, q = v * (T.length - 1), i = min(T.length - 2, floor(q)), t = q - i, m = n => mix(T[i][n], T[i + 1][n], t), w = .0030 * (1 - abs(sin(m(0) * 38 + 2.6 * sin(a * 2 + m(0) * 7) + 1.2 * sin(a * 5)))) * step01(1.42, 1.2, m(0)); return [cos(a) * (m(1) + w), m(0), -(m(3) + sin(-a) * (m(2) + w))]; }, true, false), 'jacket', null, 0);
  return k;
}
function headKit() {                                                        // only seen from outside, before you are in the saddle
  const k = new Kit(), c = V(0, 1.625, .03), M = (sx, sy, sz, y = 0, f = 0) => new THREE.Matrix4().compose(new THREE.Vector3(c.x, c.y + y, c.z - f), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz)), ball = new THREE.SphereGeometry(1, 28, 20), collar = [[1.42, .118, .070, -.045], [1.465, .084, .070, -.03], [1.49, .064, .066, -.01], [1.525, .062, .064, .01], [1.53, .054, .056, .01], [1.50, .05, .05, .01]];
  k.add(sheet(28, 30, (u, v) => { const a = u * 2 * PI, q = v * 5, i = min(4, floor(q)), m = n => mix(collar[i][n], collar[i + 1][n], q - i); return [cos(a) * m(1), m(0), -(m(3) + sin(a) * m(2))]; }, true, false), 'jacket');
  k.add(ball, 'skin', M(.074, .108, .092)).add(tube([V(0, 1.44, .0), V(0, 1.56, .018)], .056, { seg: 2, sides: 16, dome: 0 }), 'skin').add(ball, 'hair', M(.081, .098, .096, .018, -.012));
  k.add(new THREE.SphereGeometry(1, 36, 16, 0, 2 * PI, 0, 1.75), 'helmet', M(.097, .098, .132, .035, -.006)); for (let i = -2; i <= 2; i++) k.add(tube([V(i * .030, 1.695, .130), V(i * .034, 1.762 - abs(i) * .009, .035), V(i * .031, 1.695, -.103)], .0085, { seg: 16, sides: 6, flat: .6 }), 'dark'); return k;
}

// ---- how far is the nearest wall? A smooth distance field made from the 0.5 m surface mask, a tile at a time, so that the wheel slides along walls and not along little stairs.
function walls(W) {
  const N = 64, E = 8, S = N + 2 * E, tiles = new Map(), { x0, z0 } = W.meta, { w, h, d: M } = W.mask, A = new Float32Array(S * S), B = new Float32Array(S * S);
  const bad = (i, j) => i < 0 || j < 0 || i >= w || j >= h || M[j * w + i] === 0 || M[j * w + i] === 5;
  function spread(d) {                                                      // distance to the nearest zero, in cells, there and back over the tile
    for (let j = 1; j < S; j++) for (let i = 1, o = j * S + 1; i < S - 1; i++, o++) d[o] = min(d[o], d[o - 1] + 1, d[o - S] + 1, d[o - S - 1] + 1.4, d[o - S + 1] + 1.4);
    for (let j = S - 2; j >= 0; j--) for (let i = S - 2, o = j * S + i; i > 0; i--, o--) d[o] = min(d[o], d[o + 1] + 1, d[o + S] + 1, d[o + S + 1] + 1.4, d[o + S - 1] + 1.4);
  }
  function tile(a, b) {
    const key = (a + 64) * 4096 + b + 64; let t = tiles.get(key); if (t) return t; if (tiles.size > 160) tiles.clear();
    for (let j = 0, o = 0; j < S; j++) for (let i = 0; i < S; i++, o++) { const k = bad(a * N + i - E, b * N + j - E); A[o] = k ? 0 : E; B[o] = k ? E : 0; } spread(A); spread(B);
    t = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const o = (j + E) * S + i + E; t[j * N + i] = (A[o] > 0 ? A[o] - .5 : .5 - B[o]) * .5; } tiles.set(key, t); return t;
  }
  const cell = (i, j) => tile(i >> 6, j >> 6)[(j & 63) * N + (i & 63)];
  return (x, z) => { const u = (x - x0) * 2 - .5, v = (z - z0) * 2 - .5, i = floor(u), j = floor(v), s = u - i, t = v - j; return (cell(i, j) * (1 - s) + cell(i + 1, j) * s) * (1 - t) + (cell(i, j + 1) * (1 - s) + cell(i + 1, j + 1) * s) * t; };
}

export async function create(ctx) {
  const { W, q, camera, renderer, player, phone } = ctx, watching = q.has('view'), shown = !watching || q.has('bikeview'), group = new THREE.Group(), calm = matchMedia('(prefers-reduced-motion: reduce)').matches; group.visible = shown;
  const controls = createControls(ctx), sound = createSound(ctx), free = walls(W);

  // ---- the model
  const span = 2.9, sizeS = phone ? 1024 : 2048, sizeT = phone ? 256 : 512, target = (n, cmp) => { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: true, format: THREE.RedFormat, generateMipmaps: false }), d = t.depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.minFilter = d.magFilter = cmp ? THREE.LinearFilter : THREE.NearestFilter; if (cmp) d.compareFunction = THREE.LessEqualCompare; return t; };
  const rtS = target(sizeS, true), rtT = target(sizeT, false), camS = new THREE.OrthographicCamera(-span / 2, span / 2, span / 2, -span / 2, 0, 6), camT = camS.clone();
  const self = { uSelf: { value: rtS.depthTexture }, uTop: { value: rtT.depthTexture }, uSelfM: { value: new THREE.Matrix4() }, uTopM: { value: new THREE.Matrix4() }, uSize: { value: new THREE.Vector4(1.5 / sizeS, 1 / span, 6, 0) }, uSunDir: { value: W.sunDir } };
  const mat = skin(ctx, self), depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide }), copies = new THREE.Scene(); copies.matrixWorldAutoUpdate = false;
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });          // casts a shadow, is never seen
  const mesh = (g, parent, m = mat) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.frustumCulled = false; parent.add(o); if (m === mat) { const c = new THREE.Mesh(g, depth); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; c.frustumCulled = false; c.matrixWorld = o.matrixWorld; copies.add(c); o.userData.copy = c; } return o; };
  const skinned = (g, bones, inverse, parent) => { const o = new THREE.SkinnedMesh(g, mat), sk = new THREE.Skeleton(bones, inverse); o.receiveShadow = true; o.frustumCulled = false; parent.add(o); o.bind(sk, new THREE.Matrix4()); const c = new THREE.SkinnedMesh(g, depth); c.matrixAutoUpdate = c.matrixWorldAutoUpdate = false; c.frustumCulled = false; c.matrixWorld = o.matrixWorld; c.bind(sk, new THREE.Matrix4()); c.bindMatrixInverse = o.bindMatrixInverse; copies.add(c); o.userData.copy = c; return o; };
  const lean = new THREE.Group(), steer = new THREE.Group(), kit = (f, off) => { const k = new Kit(); f(k); return k.geometry(off); }; group.add(lean); lean.add(steer); steer.position.copy(PIVOT); const pause = () => new Promise(r => setTimeout(r));
  mesh(kit(frame), lean); mesh(kit(steering, PIVOT), steer); await pause();
  const fw = mesh(kit(k => wheelGeometry(k, true)), steer), rw = mesh(kit(k => wheelGeometry(k, false)), lean); fw.position.copy(V(0, WHEEL, FRONT)).sub(PIVOT); rw.position.copy(V(0, WHEEL, REAR));
  const cranks = mesh(kit(k => { for (const s of [1, -1]) k.add(tube([new THREE.Vector3(s * .05, 0, 0), new THREE.Vector3(s * .066, s * CRANK * .5, 0), new THREE.Vector3(s * .07, s * CRANK, 0)], t => mix(.014, .010, t), { seg: 8, sides: 10, flat: .7, up: X }), 'silver'); }), lean); cranks.position.copy(BB);
  const pedalG = kit(k => { k.add(box(.095, .012, .008, .003), 'dark', at(0, 0, .034)).add(box(.095, .012, .008, .003), 'dark', at(0, 0, -.034)).add(tube([new THREE.Vector3(-.052, 0, 0), new THREE.Vector3(.052, 0, 0)], .009, { seg: 1, sides: 10 }), 'dark'); for (const s of [-1, 1]) k.add(box(.008, .012, .076, .003), 'dark', at(s * .044, 0, 0)).add(box(.05, .009, .003, .001, 1), 'amber', at(0, 0, s * .039)); }), pedals = [mesh(pedalG, lean), mesh(pedalG, lean)];
  const lg = leverKit().geometry(), ll = leverKit(); const levers = [0, 1].map(i => { const h = new THREE.Group(); h.matrixAutoUpdate = false; h.matrix.copy(LEVER); if (!i) { const k = new Kit().add(lg.clone(), { c: 0xc9cbcc, r: .26, m: 1 }, new THREE.Matrix4().makeScale(-1, 1, 1)); ll.g = k.geometry(); const M = new THREE.Matrix4().makeScale(-1, 1, 1); h.matrix.copy(M.clone().multiply(LEVER).multiply(M)); } h.matrix.premultiply(new THREE.Matrix4().makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z)); steer.add(h); return mesh(i ? lg : ll.g, h); });
  const hammer = mesh(kit(k => { k.add(tube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-.010, .003, .010), new THREE.Vector3(-.022, .006, .019), new THREE.Vector3(-.031, .010, .021)], t => mix(.0024, .0034, t), { seg: 12, sides: 8, flat: .6 }), 'brass').add(new THREE.SphereGeometry(.0048, 12, 10), 'brass', new THREE.Matrix4().makeTranslation(.0, .001, .0)); }), steer); hammer.matrixAutoUpdate = false; const hammer0 = new THREE.Matrix4().makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z).multiply(BELL).multiply(new THREE.Matrix4().makeTranslation(-.004, -.012, .0262)); hammer.matrix.copy(hammer0); await pause();

  // hands
  const H = hand(phone ? .0023 : .0016), J = p => new THREE.Vector3(p[0], p[2], -p[1]).multiplyScalar(.001), joints = [[0, 0, 0], FINGERS[0].p[0], FINGERS[0].p[1], THUMB.p[1], THUMB.p[2], [0, -92, 17]].map(J), hands = [];
  { const [a, b, c] = H.ix, P = i => new THREE.Vector3().fromArray(H.pos, i * 3), n = P(b).sub(P(a)).cross(P(c).sub(P(a))); if (n.dot(new THREE.Vector3().fromArray(H.nor, a * 3)) < 0) for (let i = 0; i < H.ix.length; i += 3) { const t = H.ix[i + 1]; H.ix[i + 1] = H.ix[i + 2]; H.ix[i + 2] = t; } }
  for (const s of [-1, 1]) {
    const root = new THREE.Group(), bones = joints.map(() => new THREE.Bone()), M = s > 0 ? HAND.clone() : new THREE.Matrix4().makeScale(-1, 1, 1).multiply(HAND).multiply(new THREE.Matrix4().makeScale(-1, 1, 1)), J2 = joints.map(j => new THREE.Vector3(j.x * s, j.y, j.z)); M.premultiply(new THREE.Matrix4().makeTranslation(-PIVOT.x, -PIVOT.y, -PIVOT.z)); root.matrixAutoUpdate = false; root.matrix.copy(M); steer.add(root);
    const up = [-1, 0, 1, 0, 3, 0]; bones.forEach((b, i) => { if (up[i] < 0) root.add(b); else { bones[up[i]].add(b); b.position.copy(J2[i]).sub(J2[up[i]]); } }); const o = skinned(handGeometry(H, s < 0), bones, J2.map(j => new THREE.Matrix4().makeTranslation(-j.x, -j.y, -j.z)), root); hands.push({ s, root, bones, mesh: o });
  } await pause();

  // rider
  const bodyBones = Array.from({ length: 11 }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; return b; }); for (const b of bodyBones) lean.add(b); const inv = bodyBones.map((_, i) => new THREE.Matrix4().makeTranslation(0, i === 2 || i === 4 ? L1 : i === 6 || i === 9 ? T1 : 0, 0)), body = skinned(rider().geometry(), bodyBones, inv, lean); body.castShadow = true;
  const head = mesh(headKit().geometry(), lean); head.castShadow = true;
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
  const S = { x: 0, z: 0, h: 0, v: 0, st: 0, k: 0, bend: 0, y: 0, vy: 0, roll: 0, pitch: 0, crank: 0, spin: 0, back: 0, stuck: 0, turn: 0, dist: 0, thud: 0, rub: 0, surf: 2, rail: false, sett: false }, P0 = { x: 0, z: 0, h: 0, y: 0, k: 0 }, home = { x: 0, z: 0, h: 0 }, input = controls.state;
  const setts = (() => { const c = document.createElement('canvas'), i = W.tex.b.image; c.width = 720; c.height = 600; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(i, 0, 0, 720, 600); const d = g.getImageData(0, 0, 720, 600).data, o = new Uint8Array(720 * 600); for (let k = 0; k < o.length; k++) o[k] = d[k * 4 + 2] > 120; return (x, z) => { const a = (x - W.meta.x0) / W.meta.w * 720 | 0, b = (z - W.meta.z0) / W.meta.h * 600 | 0; return o[b * 720 + a] === 1; }; })();
  const cellOf = (x, z) => floor((x - W.meta.x0) * 3) * 8192 + floor((z - W.meta.z0) * 3), rails = new Set(); for (const l of W.things.rails) for (let i = 0; i + 3 < l.length; i += 2) { const dx = l[i + 2] - l[i], dz = l[i + 3] - l[i + 1], L = hypot(dx, dz) || 1; for (const o of [-.7175, .7175]) for (let t = 0; t < L; t += .15) rails.add(cellOf(l[i] + dx * t / L - dz / L * o, l[i + 1] + dz * t / L + dx / L * o)); }
  // slim street furniture that the mask leaves out; on a grid of 8 m squares
  const posts = new Map(), pk = (x, z) => floor(x / 8) * 4096 + floor(z / 8); for (const [n, r] of [['bollard', .1], ['lamp', .11], ['signal', .1]]) for (const p of W.things.points[n] || []) if (W.surface(p[0], p[1]) !== 0) { const k = pk(p[0], p[1]); posts.has(k) || posts.set(k, []); posts.get(k).push({ x: p[0], z: p[1], r }); }
  const near = []; let nearN = 0;
  function gather() {                                                                 // what could be hit in the next frame
    nearN = 0; const own = ctx.mods.street?.obstacles; for (const l of [ctx.mods.traffic?.obstacles, ctx.mods.people?.obstacles, own]) if (l) for (const o of l) { if (nearN < 60 && abs(o.x - S.x) < o.r + 4 && abs(o.z - S.z) < o.r + 4) near[nearN++] = o; }
    if (!own) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = posts.get(pk(S.x + a * 8, S.z + b * 8)); if (l) for (const o of l) if (nearN < 60 && abs(o.x - S.x) < 4 && abs(o.z - S.z) < 4) near[nearN++] = o; }
  }
  const drag = v => .07 + .011 * v * v;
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
    const ya = height(S.x + sin(S.h) * FRONT, S.z - cos(S.h) * FRONT), yb = height(S.x + sin(S.h) * REAR, S.z - cos(S.h) * REAR), Yt = mix(yb, ya, .35), wob = clamp(abs(S.v) / 5, 0, 1.2) * (surf === 3 ? .012 : S.sett ? .0065 : surf === 2 ? .0022 : .0014); S.dist += abs(S.v) * dt;
    const r = rails.size && rails.has(cellOf(S.x + sin(S.h) * FRONT, S.z - cos(S.h) * FRONT)); if (r && !S.rail && abs(S.v) > .8) { S.vy += .10; S.clunk = 1; } S.rail = r;
    if (abs(ya - (S.ya ?? ya)) > .06 && abs(S.v) > .5) S.clunk = 1; S.ya = ya; S.vy += ((Yt + wob * (sin(S.dist * 7.1) + sin(S.dist * 12.7 + 1) + .6 * sin(S.dist * 23.3)) - S.y) * 230 - S.vy * 21) * dt; S.vy = clamp(S.vy, -3, 3); S.y += S.vy * dt;
    if (abs(S.y - Yt) > .5) { S.y = Yt; S.vy = 0; } const pt = atan2(ya - yb, FRONT - REAR); S.pitch += (pt - S.pitch) * (1 - exp(-dt / .07));
    const lt = atan2(S.v * abs(S.v) * S.k, 9.81) * .8; S.roll += (lt - S.roll) * (1 - exp(-dt / .12)); S.bend += (clamp(S.k * 1.1 * (1 + abs(S.v) * .08) + (abs(S.v) < 1 ? S.st * .16 : 0), -.62, .62) - S.bend) * (1 - exp(-dt / .05)); S.spin = (S.spin + S.v * dt / WHEEL) % (2 * PI);
    if (pedal > 0 && S.v > .05 && S.v < top + .4) S.crank = (S.crank + S.v * dt / WHEEL / 2.7) % (2 * PI); S.push = mix(S.push || 0, pedal > 0 && S.v < top + .4 ? 1 : 0, 1 - exp(-dt / .15));
  }
  const clear = (x, z, h) => { for (const [o, r] of DISCS) if (free(x + sin(h) * o, z - cos(h) * o) < r + .06) return false; return true; };
  /** Puts you on the nearest free road or paving, facing about `heading`. */
  function goTo(x, z, heading = S.h) {
    x = clamp(x, W.meta.x0 + 6, W.meta.x0 + W.meta.w - 6); z = clamp(z, W.meta.z0 + 6, W.meta.z0 + W.meta.h - 6); let best = null;
    search: for (let r = 0; r < 220; r += r < 12 ? .5 : 2) for (let i = 0, n = max(1, Math.round(r * 5)); i < n; i++) { const a = i / n * 2 * PI, u = x + sin(a) * r, v = z - cos(a) * r, s = W.surface(u, v); if (s !== 1 && s !== 2) continue; for (const e of [0, .35, -.35, .8, -.8, 1.57, -1.57, PI]) if (clear(u, v, heading + e)) { best = [u, v, heading + e]; break search; } }
    if (!best) return false; [S.x, S.z, S.h] = best; Object.assign(S, { v: 0, st: 0, k: 0, bend: 0, vy: 0, roll: 0, stuck: 0, turn: 0, thud: 0, bad: 0, ya: undefined }); S.y = mix(height(S.x + sin(S.h) * REAR, S.z - cos(S.h) * REAR), height(S.x + sin(S.h) * FRONT, S.z - cos(S.h) * FRONT), .35); Object.assign(P0, { x: S.x, z: S.z, h: S.h, y: S.y, k: 0 }); cam.h = S.h; cam.fresh = true; controls.look.x = controls.look.y = 0; acc = 0; return true;
  }
  const streets = []; for (const l of Object.values(W.names.streets).flat()) for (let i = 0; i + 3 < l.length; i += 2) streets.push([l[i], l[i + 1], l[i + 2], l[i + 3]]);
  /** Key R: onto the nearest street, along it, the way you were going. */
  function back() {
    let bd = 1e9, bx = S.x, bz = S.z, bh = S.h; for (const [a, b, c, d] of streets) { const dx = c - a, dz = d - b, t = clamp(((S.x - a) * dx + (S.z - b) * dz) / (dx * dx + dz * dz || 1), 0, 1), px = a + dx * t, pz = b + dz * t, e = hypot(px - S.x, pz - S.z); if (e < bd && free(px, pz) > .5) { bd = e; bx = px; bz = pz; bh = atan2(dx, -dz); if (cos(bh - S.h) < 0) bh += PI; } }
    bd < 60 ? goTo(bx, bz, bh) : goTo(S.x, S.z, S.h);
  }

  // ---- camera
  const cam = { h: 0, roll: 0, pitch: 0, lead: 0, fresh: true }, eye = new THREE.Vector3(), aim = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), from = new THREE.Vector3(), fromQ = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), v4 = new THREE.Vector3(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
  let swoop = calm || q.has('go') ? 1 : 0, acc = 0, wait = 0, lastBell = -9, foot = 1, grab = 0;
  { const [x, z, d] = (q.get('at') || '-163,112,92').split(',').map(Number); goTo(x, z, (d || 0) * PI / 180); Object.assign(home, { x: S.x, z: S.z, h: S.h }); }
  function ring() { lastBell = ctx.time || 0; player.bellAt = lastBell; sound.bell(); }
  function start() { player.started = true; sound.wake(); }
  controls.onBell = ring; controls.onReset = back;

  // two straight bones from a to b, bending towards pole; writes the bone matrices
  function reach(A, B, a, b, pole, l1, l2, side) {
    v1.subVectors(b, a); let L = v1.length(), f = 1; v1.multiplyScalar(1 / L); if (L > (l1 + l2) * .997) f = L / ((l1 + l2) * .997); l1 *= f; l2 *= f; const t = (l1 * l1 - l2 * l2 + L * L) / (2 * L), o = sqrt(max(0, l1 * l1 - t * t)); v2.copy(pole).addScaledVector(v1, -pole.dot(v1)).normalize(); v3.copy(a).addScaledVector(v1, t).addScaledVector(v2, o);
    v2.multiplyScalar(side); for (const [bone, p, r] of [[A, a, v3], [B, v3, b]]) { v4.subVectors(p, r).normalize(); const z = tmpZ.copy(v2).addScaledVector(v4, -v2.dot(v4)).normalize(), x = tmpX.crossVectors(v4, z); bone.matrix.makeBasis(x, v4.multiplyScalar(f), z).setPosition(p); } return v3;
  }
  const tmpZ = new THREE.Vector3(), tmpX = new THREE.Vector3(), sh = new THREE.Vector3(), wr = new THREE.Vector3(), pole = new THREE.Vector3(), elbow = new THREE.Vector3(), hipP = new THREE.Vector3(), ank = new THREE.Vector3(), down = new THREE.Vector3(), eu = new THREE.Euler();

  function pose(dt, t, al) {
    const x = mix(P0.x, S.x, al), z = mix(P0.z, S.z, al), h = mix(P0.h, S.h, al), y = mix(P0.y, S.y, al), moving = clamp(abs(S.v) / 1.2, 0, 1), sway = sin(S.crank) * S.push * moving;
    group.position.set(x, mix(y, W.ground(x, z) + (W.surface(x, z) === 1 ? 0 : .11), .35), z); group.position.y = y; group.quaternion.setFromEuler(eu.set(S.pitch, -h, -S.roll + sway * .006, 'YXZ'));
    steer.quaternion.setFromAxisAngle(AXIS, -S.bend + sway * .008 + .0025 * sin(S.dist * 23) * moving); fw.rotation.x = rw.rotation.x = -S.spin; cranks.rotation.x = -S.crank; steer.updateMatrix();
    // hands: brake finger, thumb to the bell
    pull += ((player.started ? input.brake : 0) - pull) * (1 - exp(-dt / .06)); const since = t - lastBell, th = since < .55 ? sin(clamp(since / .16, 0, 1) * PI / 2) * (1 - step01(.3, .55, since)) : 0, flick = since > .1 && since < .6 ? sin((since - .1) * 60) * exp(-(since - .1) * 9) : 0;
    for (let i = 0; i < 2; i++) { const { s, bones, root } = hands[i]; levers[i].rotation.y = -s * pull * .15; bones[1].rotation.set(-.07 * pull, 0, 0); bones[2].rotation.set(-.30 * pull, 0, 0);
      if (s < 0) { bones[3].rotation.set(.95 * th, -.25 * th, -.35 * th); bones[4].rotation.set(.35 * th, 0, 0); }
      // arm: from the shoulder to just behind the wrist; the glove's cuff turns with the sleeve
      m1.multiplyMatrices(steer.matrix, root.matrix); wr.set(0, .017, .092).applyMatrix4(m1); sh.copy(SHOULDER); sh.x *= s; pole.set(s * .55, -1, .25); v4.subVectors(sh, wr).normalize(); ank.copy(wr).addScaledVector(v4, .012); ank.y -= .002;
      elbow.copy(reach(bodyBones[i * 2 + 1], bodyBones[i * 2 + 2], sh, ank, pole, L1, L2, -1)); m2.copy(m1).invert(); v4.copy(elbow).applyMatrix4(m2); v4.sub(v1.set(0, .017, .092)).normalize(); bones[5].quaternion.setFromUnitVectors(Z, v4); }
    hammer.matrix.copy(hammer0).multiply(m2.makeRotationZ(flick * .5 - th * .25));
    // legs: both on the pedals, or the left foot on the ground at rest
    foot += ((abs(S.v) < .35 ? 1 : 0) - foot) * (1 - exp(-dt / .16));
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, a = S.crank + (i ? 0 : PI), px = s * .122, py = BB.y + CRANK * cos(a), pz = BB.z - CRANK * sin(a); pedals[i].position.set(px, py, pz); pedals[i].rotation.x = .12 * sin(a); let ax = px, ay = py + .112, az = pz + .035, tilt = -.14 + .16 * sin(a + .6), yaw = -s * .07;
      if (!i) { const w = foot; ax = mix(ax, -.245, w); ay = mix(ay, .108, w) + .05 * sin(w * PI); az = mix(az, -.17, w); tilt = mix(tilt, 0, w); } ank.set(ax, ay, az); hipP.copy(HIP); hipP.x *= s; pole.set(s * .12, .35, -1); reach(bodyBones[5 + i * 3], bodyBones[6 + i * 3], hipP, ank, pole, T1, T2, 1); bodyBones[7 + i * 3].matrix.makeRotationFromEuler(eu.set(tilt, yaw, 0, 'YXZ')).setPosition(ank); }
    // the eye
    if (cam.fresh) { cam.h = h; cam.y = 0; cam.roll = 0; cam.fresh = false; } let dh = h - cam.h; cam.h += dh * (1 - exp(-dt / .07)); cam.roll += (S.roll * .42 - cam.roll) * (1 - exp(-dt / .1)); cam.pitch += (S.pitch * .85 - cam.pitch) * (1 - exp(-dt / .25)); cam.lead += (clamp(S.v * S.k * .22, -.16, .16) - cam.lead) * (1 - exp(-dt / .22));
    const L = controls.look, tall = camera.aspect < 1; eye.set(sway * .007, EYE + (tall ? .03 : 0) + .004 * cos(S.crank * 2) * S.push * moving, tall ? .09 : 0);     // a narrow screen sits back a little, so that both hands are in it
    eye.applyQuaternion(group.quaternion).add(group.position); e1.set((tall ? -.235 : -.16) + cam.pitch + L.y, -cam.h - cam.lead - L.x, -cam.roll + sway * .0035); aim.setFromEuler(e1);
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
    controls.update(dt, S.v); if (watching && !shown) return; gather();
    if (player.started && swoop < 1) { if (!wait) { overview(t); from.copy(camera.position); fromQ.copy(camera.quaternion); wait = 1; sound.wake(); } swoop = min(1, swoop + dt / 3.4 * (input.pedal > 0 ? 2 : 1)); }
    acc += dt; let n = 0; const H = 1 / 120; while (acc >= H && n++ < 14) { step(H); acc -= H; } if (n > 13) acc = 0; pose(dt, t, clamp(acc / H, 0, 1)); trip += abs(S.v) * dt; drawDial(abs(S.v));
    if (!watching) {
      if (swoop >= 1) { camera.position.copy(eye); camera.quaternion.copy(aim); }
      else if (!player.started) { overview(t); camera.position.copy(v1); camera.quaternion.copy(q1); }
      else { const e = swoop * swoop * swoop * (swoop * (swoop * 6 - 15) + 10), a = 1 - e; v3.set(eye.x - sin(S.h) * 3.2, eye.y + 1.5, eye.z + cos(S.h) * 3.2); camera.position.set(a * a * from.x + 2 * a * e * v3.x + e * e * eye.x, a * a * from.y + 2 * a * e * v3.y + e * e * eye.y, a * a * from.z + 2 * a * e * v3.z + e * e * eye.z); camera.quaternion.copy(fromQ).slerp(aim, step01(.05, .95, e)); }
      const in1 = camera.position.distanceTo(eye) < .62; head.material = in1 ? ghost : mat;
    }
    if (shown) shadows();
    player.pos.set(mix(P0.x, S.x, clamp(acc * 120, 0, 1)), 0, mix(P0.z, S.z, clamp(acc * 120, 0, 1))); player.pos.y = W.y(player.pos.x, player.pos.z); player.heading = S.h; player.speed = S.v;
    sound.update(dt, { v: S.v, surf: S.surf, sett: S.sett = S.surf === 2 && setts(S.x, S.z), pedal: S.push || 0, brake: input.brake, clunk: S.clunk || 0, thud: S.thud, rub: S.rub, x: S.x, z: S.z, heading: S.h }); S.clunk = 0; S.thud = 0;
  }
  if (q.has('go')) start(); update(0, 0);
  return { group, update, goTo, ring, start, reset: back, setMuted, controls, state: S, get trip() { return trip; } };
}

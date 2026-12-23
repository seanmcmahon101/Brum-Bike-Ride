// 667 real trees. Six grown skeletons (planes, limes, a birch, small street trees), each in three levels of detail, instanced.
// Near: every twig carries leaf cards. Middle: bigger cards per clump of leaves; the same model casts all shadows. Far: a few cards that turn to the viewer.
// The levels fade into each other with a dot pattern worked out from the distance in the shader, so nothing pops.
import * as THREE from 'three';
import { cityLight } from './world.js';

const { PI, sin, cos, sqrt, min, max, abs, hypot, floor } = Math, mix = (a, b, t) => a + (b - a) * t, sat = x => min(max(x, 0), 1);
const random = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// h height, clear stem, r0 trunk radius, crown: middle cy, half width rx, up ru, down rd; bark 0 plane 1 lime 2 birch; leaf 0 plane 1 small
const KINDS = [
  { h: 16, clear: 4.2, r0: .36, cy: 10.4, rx: 5.6, ru: 5.6, rd: 5.2, limbs: 7, subs: 50, twigs: 8, per: 7, card: .95, clump: 1.6, bark: 0, leaf: 0, lead: .72, lean: .5 },
  { h: 15, clear: 3.8, r0: .33, cy: 9.2, rx: 5.0, ru: 5.8, rd: 4.6, limbs: 6, subs: 44, twigs: 8, per: 7, card: .95, clump: 1.55, bark: 0, leaf: 0, lead: .7, lean: .9 },
  { h: 13, clear: 3.3, r0: .24, cy: 7.8, rx: 3.6, ru: 5.2, rd: 4.4, limbs: 9, subs: 42, twigs: 7, per: 7, card: .8, clump: 1.2, bark: 1, leaf: 1, lead: .84, lean: .2 },
  { h: 9.5, clear: 3.0, r0: .19, cy: 6.0, rx: 3.1, ru: 3.5, rd: 2.9, limbs: 6, subs: 32, twigs: 7, per: 7, card: .85, clump: 1.05, bark: 0, leaf: 0, lead: .75, lean: .4 },
  { h: 9, clear: 2.7, r0: .11, cy: 5.8, rx: 2.0, ru: 3.2, rd: 3.0, limbs: 10, subs: 30, twigs: 6, per: 6, card: .6, clump: .75, bark: 2, leaf: 1, lead: .93, lean: .15, droop: .5 },
  { h: 5.5, clear: 2.35, r0: .075, cy: 3.85, rx: 1.45, ru: 1.65, rd: 1.45, limbs: 7, subs: 22, twigs: 6, per: 6, card: .55, clump: .62, bark: 1, leaf: 1, lead: .85, lean: .1 },
];

/** Collects a model: position, normal, uv, aT = (kind: 0-2 bark, 3 leaf, 4 leaf card that turns to the viewer; light that gets in; bend; phase or card size) */
class Model {
  p = []; n = []; u = []; t = []; i = [];
  tube(pts, rad, sides, bark, flex, flare) {
    const k0 = this.p.length / 3, T = V(), U = V(), R = V(), N = V(), m = pts.length; let len = 0; const rep = max(1, Math.round(rad[0] * 6.3 / .55));
    for (let i = 0; i < m; i++) { T.subVectors(pts[min(i + 1, m - 1)], pts[max(i - 1, 0)]).normalize(); if (!i) U.set(abs(T.y) > .9 ? 1 : 0, abs(T.y) > .9 ? 0 : 1, 0); U.addScaledVector(T, -U.dot(T)).normalize(); R.crossVectors(T, U); if (i) len += pts[i].distanceTo(pts[i - 1]);
      for (let j = 0; j <= sides; j++) { const a = j / sides * 2 * PI; N.set(0, 0, 0).addScaledVector(U, cos(a)).addScaledVector(R, sin(a)); const r = rad[i] * (flare ? 1 + (.42 + .16 * sin(a * 5 + 1)) * Math.exp(-max(pts[i].y, 0) / .2) : 1); this.p.push(pts[i].x + N.x * r, pts[i].y + N.y * r, pts[i].z + N.z * r); this.n.push(N.x, N.y, N.z); this.u.push(j / sides * rep, len / 1.1); this.t.push(bark, 1, mix(flex[0], flex[1], i / (m - 1)), .5); } }
    for (let i = 0; i + 1 < m; i++) for (let j = 0; j < sides; j++) { const a = k0 + i * (sides + 1) + j, b = a + sides + 1; this.i.push(a, a + 1, b, b, a + 1, b + 1); }
  }
  /** a card of leaves at c; X, Y its half axes; n its shading normal; cell 0-3 of the leaf picture */
  card(c, X, Y, n, cell, ao, phase, flip) { const k = this.p.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.p.push(c.x + X.x * a + Y.x * b, c.y + X.y * a + Y.y * b, c.z + X.z * a + Y.z * b); this.n.push(n.x, n.y, n.z); this.u.push((cell % 2 + (a * flip * .49 + .5)) / 2, (floor(cell / 2) + .5 - b * .49) / 2); this.t.push(3, ao, 1, phase); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  board(c, size, n, cell, ao) { const k = this.p.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { this.p.push(c.x, c.y, c.z); this.n.push(n.x, n.y, n.z); this.u.push((cell % 2 + (a * .49 + .5)) / 2, (floor(cell / 2) + .5 - b * .49) / 2); this.t.push(4, ao, .6, size); } this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  build() { const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', this.p, 3], ['normal', this.n, 3], ['uv', this.u, 2], ['aT', this.t, 4]]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); g.setIndex(this.i); return g; }
}

function grow(K, seed) {
  const R = random(seed), J = s => (R() - .5) * 2 * s, near = new Model(), midd = new Model(), far = new Model(), h = K.h, C = V(0, K.cy, 0), ph = R() * 9;
  const env = (d, k = 1) => { const b = 1 + .13 * sin(d.x * 3.1 + ph) * cos(d.z * 2.7 - ph) + .08 * sin(d.y * 5 + ph * 2), s = d.y > 0 ? K.ru : K.rd; return V(d.x * K.rx * b * k, K.cy + d.y * s * k, d.z * K.rx * b * k); };
  const bez = (a, b, c, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 1 - t; return V().addScaledVector(a, s * s).addScaledVector(b, 2 * s * t).addScaledVector(c, t * t); }), at = (l, t) => { const f = t * (l.length - 1), i = min(floor(f), l.length - 2); return l[i].clone().lerp(l[i + 1], f - i); }, wob = (l, s) => { for (let i = 1; i < l.length - 1; i++) l[i].add(V(J(s), J(s * .5), J(s))); return l; };
  // the stem and its leader
  const top = V(J(K.lean), h * K.lead, J(K.lean)), stem = wob([0, .012, .03, .07, .16, .26, .38, .52, .68, .84, 1].map(t => V(top.x * t * t, top.y * t, top.z * t * t)), .05); stem[0].set(0, -.25, 0); for (const p of [stem[1], stem[2]]) { p.x = p.z = 0; }
  const sr = stem.map(p => K.r0 * (1 - .82 * sat((p.y - K.clear * .6) / (top.y - K.clear * .6)) ** .8)); near.tube(stem, sr, 11, K.bark, [0, .12], true); midd.tube(stem.filter((_, i) => i !== 2 && i % 2 === 0 || i === 1), sr.filter((_, i) => i !== 2 && i % 2 === 0 || i === 1), 6, K.bark, [0, .12], true); far.tube([stem[0], stem[4], stem[7], stem[10]], [sr[1] * 1.15, sr[4], sr[7], sr[10]], 4, K.bark, [0, .1]);
  const wood = [{ l: stem, r0: K.r0 * .8, r1: K.r0 * .2, from: .5 }];
  for (let i = 0; i < K.limbs; i++) {
    const f = (i + .5) / K.limbs, a = i * 2.4 + J(.3), y0 = mix(K.clear, h * K.lead * .8, f ** 1.15), up = K.droop ? mix(-.1, .75, f) : mix(.02, .85, f), d = V(cos(a) * sqrt(1 - up * up), up, sin(a) * sqrt(1 - up * up)), end = env(d, .7), t = y0 / (h * K.lead), a0 = V(top.x * t * t, y0, top.z * t * t), L = a0.distanceTo(end), l = wob(bez(a0, a0.clone().add(V(cos(a) * L * .3, L * (K.droop ? .5 : .34), sin(a) * L * .3)), end, 6), L * .025), r0 = K.r0 * mix(.5, .28, f) * (K.droop ? .6 : 1), r1 = r0 * .32;
    const rr = l.map((_, k) => mix(r0, r1, (k / 6) ** .7)); near.tube(l, rr, 7, K.bark, [.1, .4]); midd.tube([l[0], l[2], l[4], l[6]], [rr[0], rr[2], rr[4], rr[6]], 4, K.bark, [.1, .4]); if (i % 2 === 0) far.tube([l[0], l[3], l[6]], [r0, rr[3], r1], 3, K.bark, [.1, .3]); wood.push({ l, r0, r1, from: .25 });
  }
  // clumps of leaves spread evenly in the crown's outer shell, each joined to the nearest wood below it
  const clumps = [], n = K.subs; for (let i = 0; i < n; i++) { const y = 1 - 2 * (i + .5) / n, a = i * 2.39996 + J(.25), s = sqrt(max(1 - y * y, 0)), inner = i % 6 === 3, c = env(V(cos(a) * s, y, sin(a) * s), inner ? .42 : mix(.76, .92, R())); if (c.y < K.clear + K.clump * .55) c.y = K.clear + K.clump * (.55 + .4 * R()); clumps.push(c); }
  for (const c of clumps) {
    let best = null, score = 1e9; for (const w of wood) for (let t = w.from; t <= 1; t += .125) { const q = at(w.l, t), d = q.distanceTo(c) + max(q.y - c.y + (K.droop ? -1 : .2), 0) * 1.6; if (d < score) { score = d; best = { q, w, t }; } }
    const { q, w, t } = best, tg = at(w.l, min(t + .1, 1)).sub(at(w.l, max(t - .1, 0))).normalize(), L = q.distanceTo(c), l = wob(bez(q, q.clone().addScaledVector(tg, L * .35).add(V(0, L * .12, 0)), c, 4), L * .04), r0 = min(mix(w.r0, w.r1, t) * .6, .012 + L * .017), r1 = .009;
    near.tube(l, l.map((_, k) => mix(r0, r1, k / 4)), 5, K.bark, [.35, .8]); midd.tube([l[0], l[2], l[4]], [r0, (r0 + r1) / 2, r1], 3, K.bark, [.35, .8]);
    const out = c.clone().sub(C).setY((c.y - K.cy) * .8).normalize(), rc = K.clump * mix(.85, 1.15, R()), phase = R(), reach = V((c.x) / K.rx, (c.y - K.cy) / (c.y > K.cy ? K.ru : K.rd), c.z / K.rx).length();
    /** normal at p: round the clump, round the whole crown, and a little of its own */
    const nor = (p, own, k) => V().subVectors(p, c).multiplyScalar(.75 / rc).addScaledVector(V(p.x / K.rx, (p.y - K.cy) / K.ru + .15, p.z / K.rx), .75).addScaledVector(own, k).normalize(), light = p => { const e = V(p.x / K.rx, (p.y - K.cy) / (p.y > K.cy ? K.ru : K.rd), p.z / K.rx).length(), g = p.clone().sub(c).dot(out) / rc; return sat(.38 + .5 * sat((e - .35) / .6) + .16 * g + (p.y - K.cy) / h * .25); };
    const basis = (o, roll) => { const X = V(o.y, o.z, -o.x).cross(o).normalize(), Y = V().crossVectors(o, X); return [X.clone().multiplyScalar(cos(roll)).addScaledVector(Y, sin(roll)), Y.clone().multiplyScalar(cos(roll)).addScaledVector(X, -sin(roll))]; };
    for (let j = 0; j < K.twigs; j++) {
      const s = at(l, mix(.55, 1, j / K.twigs)), d = V(J(1), J(.75) + (K.droop ? -.55 : .12), J(1)).normalize().addScaledVector(out, .55).normalize(), e = c.clone().addScaledVector(d, rc * mix(.6, 1, R())), tw = bez(s, s.clone().lerp(e, .5).add(V(0, K.droop ? .15 : .1, 0)), e, 2); near.tube(tw, [.008, .006, .003], 3, K.bark, [.8, 1]);
      for (let m = 0; m < K.per; m++) { const p = at(tw, mix(.35, 1, m / (K.per - 1))).add(V(J(.2), J(.17), J(.2)).multiplyScalar(rc)), o = V(J(1), J(1) + .35, J(1)).addScaledVector(d, .5).normalize(), [X, Y] = basis(o, R() * 6.3), z = K.card * mix(.38, .58, R()); if (p.y < K.clear * .92) p.y = K.clear * .92 + R() * .2; near.card(p, X.multiplyScalar(z), Y.multiplyScalar(z), nor(p, o, .28), K.leaf, light(p), phase + J(.1), R() < .5 ? 1 : -1); }
    }
    for (let j = 0; j < 16; j++) { const p = c.clone().add(V(J(.8), J(.7), J(.8)).multiplyScalar(rc)).addScaledVector(out, rc * .12), o = V(J(1), J(1), J(1)).addScaledVector(out, .4).normalize(), [X, Y] = basis(o, R() * 6.3), z = rc * mix(.36, .55, R()); midd.card(p, X.multiplyScalar(z), Y.multiplyScalar(z), nor(p, o, .22), 2 + K.leaf, light(p), phase, R() < .5 ? 1 : -1); }
    if (reach > .3) { const p = c.clone().addScaledVector(out, rc * .05); far.board(p, rc * mix(1.05, 1.3, R()), nor(p, out, .5), 2 + K.leaf, light(p)); }
  }
  return { near: near.build(), mid: midd.build(), far: far.build() };
}

/** Leaf picture, 2 x 2: twig of plane leaves, twig of small leaves, and a dense clump of each. The smaller versions are made here so that they keep as much leaf as the big one. */
function leafTexture() {
  const S = 1024, H = S / 2, c = new OffscreenCanvas(S, S), g = c.getContext('2d', { willReadFrequently: true }), R = random(5);
  const LOBES = [[-90, 1], [-62, .52], [-38, .93], [-14, .5], [12, .78], [42, .42], [75, .34]], plane = (s, tone) => {
    const o = []; for (const [a, r] of LOBES) o.push([a, r]); for (const [a, r] of LOBES.slice().reverse().slice(0, 6)) o.push([-180 - a, r]);
    g.beginPath(); o.forEach(([a, r], i) => { const q = a * PI / 180, x = cos(q) * r * s, y = sin(q) * r * s, b = o[(i + o.length - 1) % o.length], w = (b[0] > a + 200 ? b[0] - 360 : b[0]), m = (w + a) / 2 * PI / 180, k = (r + b[1]) / 2 * .93; if (!i) g.moveTo(x, y); else g.quadraticCurveTo(cos(m) * k * s, sin(m) * k * s, x, y); }); g.closePath(); paint(s, tone); g.lineWidth = s * .022; g.strokeStyle = `hsla(${tone[0] - 6},38%,${tone[2] + 17}%,.75)`; g.beginPath(); for (const a of [-90, -38, 12, -142, -192]) { const q = a * PI / 180; g.moveTo(0, s * .1); g.lineTo(cos(q) * s * .72, sin(q) * s * .72); } g.stroke(); };
  const small = (s, tone) => { g.beginPath(); g.moveTo(0, -s); g.bezierCurveTo(s * .3, -s * .72, s * .68, -s * .35, s * .58, s * .12); g.bezierCurveTo(s * .5, s * .5, s * .15, s * .5, 0, s * .36); g.bezierCurveTo(-s * .15, s * .5, -s * .5, s * .5, -s * .58, s * .12); g.bezierCurveTo(-s * .68, -s * .35, -s * .3, -s * .72, 0, -s); paint(s, tone); g.lineWidth = s * .03; g.strokeStyle = `hsla(${tone[0] - 6},38%,${tone[2] + 15}%,.7)`; g.beginPath(); g.moveTo(0, s * .4); g.lineTo(0, -s * .8); for (const y of [.1, -.2, -.45]) { g.moveTo(0, y * s); g.lineTo(s * .35, (y - .25) * s); g.moveTo(0, y * s); g.lineTo(-s * .35, (y - .25) * s); } g.stroke(); };
  const paint = (s, [h, sa, l]) => { const q = g.createLinearGradient(-s * .6, 0, s * .6, 0); q.addColorStop(0, `hsl(${h},${sa}%,${l * .86}%)`); q.addColorStop(.49, `hsl(${h},${sa}%,${l * 1.02}%)`); q.addColorStop(.51, `hsl(${h - 2},${sa}%,${l * 1.14}%)`); q.addColorStop(1, `hsl(${h - 3},${sa}%,${l}%)`); g.fillStyle = q; g.fill(); };
  const tone = (k = 0) => [mix(80, 102, R()), mix(38, 54, R()), mix(21, 32, R()) + k], put = (x, y, a, f, s, t) => { g.save(); g.translate(x, y); g.rotate(a); f(s, t); g.restore(); };
  const cell = (i, f) => { g.save(); g.beginPath(); g.rect(i % 2 * H, floor(i / 2) * H, H, H); g.clip(); g.translate(i % 2 * H, floor(i / 2) * H); f(); g.restore(); };
  const spray = (leaf, s, shoots) => { g.strokeStyle = '#5b5a34'; g.lineCap = 'round'; const todo = [], stem = (x0, y0, a, L, w, n) => { g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); const q = t => { const b = a + .35 * t * sin(x0 + a * 9); return [x0 + sin(b) * L * t, y0 - cos(b) * L * t, b]; }; for (let t = .1; t <= 1.01; t += .1) g.lineTo(...q(t).slice(0, 2)); g.stroke(); for (let i = 0; i < n; i++) { const t = .22 + .78 * i / (n - 1), [x, y, b] = q(t), d = i === n - 1 ? 0 : i % 2 ? 1 : -1, r = b + d * mix(1.2, .7, t) + (R() - .5) * .6, k = s * mix(1.05, .72, t) * mix(.8, 1.15, R()), z = k * (d ? .7 : .15); todo.push([min(max(x + sin(r) * z, k * .8 + 5), H - k * .8 - 5), min(max(y - cos(r) * z, k + 5), H - k * .5), r, k]); } return q; };
    const main = stem(H / 2, H - 8, 0, H * .8, 6, 9); for (let i = 0; i < shoots; i++) { const t = .12 + .55 * i / shoots, [x, y, b] = main(t); stem(x, y, b + (i % 2 ? 1 : -1) * mix(1.05, .7, t), H * mix(.42, .3, t), 4, 6); } todo.sort(() => R() - .5).forEach(([x, y, r, k], i) => put(x, y, r, leaf, k, tone(-3 + 7 * i / todo.length))); };
  const clump = (leaf, s, n) => { for (let i = 0; i < n; i++) { const a = R() * 6.283, b = .8 + .2 * sin(a * 3 + 1) * cos(a * 5), r = R() ** .62 * (H / 2 - s * 1.05) * b, k = s * mix(.75, 1.1, R()); put(H / 2 + cos(a) * r, H / 2 + sin(a) * r, R() * 6.283, leaf, k, tone(-7 + 9 * i / n)); } };
  cell(0, () => spray(plane, 74, 5)); cell(1, () => spray(small, 48, 6)); cell(2, () => clump(plane, 38, 96)); cell(3, () => clump(small, 30, 112));
  let d = g.getImageData(0, 0, S, S).data; const px = new Uint8Array(d.buffer.slice(0)); for (let i = 0; i < px.length; i += 4) if (px[i + 3] < 8) { px[i] = 70; px[i + 1] = 88; px[i + 2] = 34; }
  const cover = (a, w, k) => { let n = 0; const T = 127.5 / k; for (let i = 3; i < a.length; i += 4) if (a[i] > T) n++; return n / (w * w); }, want = cover(px, S, 1), mips = [{ data: px, width: S, height: S }]; let src = px, w = S;
  while (w > 1) { const v = w >> 1, o = new Uint8Array(v * v * 4), W4 = w * 4; for (let y = 0; y < v; y++) for (let x = 0; x < v; x++) { const a = y * 2 * W4 + x * 8, b = a + 4, e = a + W4, f = e + 4, A = src[a + 3] + 1, B = src[b + 3] + 1, E = src[e + 3] + 1, F = src[f + 3] + 1, s = A + B + E + F, q = (y * v + x) * 4; for (let k = 0; k < 3; k++) o[q + k] = (src[a + k] * A + src[b + k] * B + src[e + k] * E + src[f + k] * F) / s; o[q + 3] = (s - 4) / 4; }
    src = o; w = v; let lo = 1, hi = 4; if (w > 2) for (let i = 0; i < 9; i++) { const k = (lo + hi) / 2; if (cover(o, w, k) < want) lo = k; else hi = k; } else lo = 1; const m = lo === 1 ? o : o.map((x, i) => i % 4 === 3 ? min(255, x * lo) : x); mips.push({ data: m, width: w, height: w }); }
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat); t.mipmaps = mips; t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Three barks in layers, colour + height: plane with its flaking patches, furrowed lime, birch. */
function barkTexture() {
  const w = 256, h = 256, o = new Uint8Array(w * h * 4 * 3), hash = (x, y, s) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  const noise = (x, y, fx, fy, s) => { const X = x / w * fx, Y = y / h * fy, i = floor(X), j = floor(Y), u = X - i, v = Y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (p, r) => hash((p + fx) % fx, (r + fy) % fy, s); return mix(mix(q(i, j), q(i + 1, j), a), mix(q(i, j + 1), q(i + 1, j + 1), a), b); };
  const flakes = (x, y, fx, fy, s) => { const X = x / w * fx, Y = y / h * fy, i = floor(X), j = floor(Y); let d1 = 9, d2 = 9, id = 0; for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) { const a = (i + p + fx) % fx, b = (j + q + fy) % fy, dx = i + p + hash(a, b, s) - X, dy = j + q + hash(a, b, s + 1) - Y, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; id = hash(a, b, s + 2); } else if (d < d2) d2 = d; } return [sqrt(d2) - sqrt(d1), id]; };
  const plane = [[104, 98, 76], [128, 122, 94], [86, 84, 66], [160, 152, 118], [112, 112, 80], [186, 178, 142]];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const f = noise(x, y, 32, 32, 9), g = noise(x, y, 8, 8, 3), wx = x + g * 26, wy = y + noise(x, y, 8, 8, 4) * 26; let q = (y * w + x) * 4;
    { const [e, id] = flakes((wx + w) % w, (wy + h) % h, 6, 4, 20), [e2, id2] = flakes((wx + w) % w, (wy + h) % h, 13, 9, 40), c = plane[floor(id * 3) + (id2 > .72 ? 3 : 0)], k = (.82 + .3 * f) * (e < .06 || e2 < .05 && id2 > .72 ? .78 : 1); o[q] = c[0] * k; o[q + 1] = c[1] * k; o[q + 2] = c[2] * k; o[q + 3] = 120 + 90 * (id2 > .72 ? -.5 : id) + 20 * f; }
    q += w * h * 4; { const r = abs(noise(x + g * 20, y, 16, 4, 50) - .5) * 2, k = .55 + .6 * min(r * 2.2, 1) + .2 * f - .1; o[q] = 98 * k; o[q + 1] = 88 * k; o[q + 2] = 74 * k; o[q + 3] = 220 * min(r * 2, 1); }
    q += w * h * 4; { const l = noise(x, y, 5, 40, 60) > .74 && noise(x, y, 9, 60, 61) > .35, p = noise(x, y, 4, 4, 62) > .8, k = p ? .3 : l ? .38 : .92 + .12 * f; o[q] = 214 * k; o[q + 1] = 208 * k; o[q + 2] = 196 * k; o[q + 3] = l || p ? 90 : 160; }
  }
  const t = new THREE.DataArrayTexture(o, w, h, 3); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

export async function create(ctx) {
  const { W, phone } = ctx, group = new THREE.Group(), leaves = leafTexture(), bark = barkTexture(), uTime = { value: 0 }, uEye = { value: V() }, uSun = { value: W.sunDir };
  const far1 = phone ? 16 : 30, far2 = phone ? 50 : 85, bands = [[-2, -1, far1, far1 + 8], [far1, far1 + 8, far2, far2 + 20], [far2, far2 + 20, 9e3, 9.1e3]];
  const motion = `attribute vec4 aT; uniform float uTime; uniform vec3 uEye; varying vec4 vT; varying vec2 vLeaf; varying float vTone;
    vec3 blow(vec3 p, vec3 o, float size) { float ph = dot(o.xz, vec2(.071, .053)), gust = .6 + .4 * sin(uTime * .37 + ph * .6), top = p.y / 12.; vec3 d = vec3(sin(uTime * .9 + ph) + .5 * sin(uTime * 1.9 + ph * 2.), 0., .6 * cos(uTime * .8 + ph)) * .05 * top * top * gust;
      float k = aT.z, q = (aT.x > 3.5 ? .3 : aT.w) * 6.283; d += vec3(sin(uTime * 1.7 + q + ph), .6 * sin(uTime * 2.3 + q * 2.), cos(uTime * 1.5 + q)) * .045 * k * gust; if (aT.x > 2.5) d += normal * sin(uTime * 5.3 + q * 5. + p.x * 9. + p.z * 7.) * .014 * gust; return d; }\n`;
  // The blending keeps the canvas opaque: soft leaf edges are done with sample coverage, but their alpha would let the page shine through.
  const material = band => {
    const m = new THREE.MeshStandardMaterial({ roughness: .62, side: THREE.DoubleSide, alphaTest: .5, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }), uBand = { value: new THREE.Vector4(...band) };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { tLeaf: { value: leaves }, tBark: { value: bark }, uTime, uEye, uBand, uSun });
      s.vertexShader = motion + 'varying vec2 vFade; flat varying float vCard; uniform vec4 uBand;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 org = instanceMatrix[3].xyz; float D = distance(org, uEye); vFade = vec2(smoothstep(uBand.x, uBand.y, D), smoothstep(uBand.z, uBand.w, D)); vec3 transformed = position; vCard = aT.x > 3.5 ? fract(dot(position, vec3(31.7, 73.1, 51.3))) : fract(aT.w * 7.31 + floor(uv.x * 2.) * .37 + floor(uv.y * 2.) * .61);
        if (aT.x > 3.5) { vec3 w = normalize(uEye - (instanceMatrix * vec4(position, 1.)).xyz), r = normalize(cross(vec3(0., 1., 0.), w)), u = cross(w, r); vec2 k = (fract(uv * 2. - .0001) - .5) * 2. * aT.w; float a = position.x * 7. + position.z * 5.; k = mat2(cos(a), sin(a), -sin(a), cos(a)) * k; mat3 inv = transpose(mat3(instanceMatrix)); float s2 = dot(inv[0], inv[0]) ; transformed += (inv * (r * k.x + u * k.y)) / max(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), 1e-4); }
        transformed += blow(position, org, 1.); vT = aT; vLeaf = uv; vTone = fract(sin(dot(org.xz, vec2(12.99, 78.23))) * 437.5);`);
      s.fragmentShader = `varying vec4 vT; varying vec2 vLeaf; varying float vTone; varying vec2 vFade; flat varying float vCard; uniform sampler2D tLeaf; uniform highp sampler2DArray tBark; uniform vec3 uSun; float isLeaf; float gH;\n` + s.fragmentShader
        .replace('#include <map_fragment>', `{ float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (vT.x > 2.5) n = vCard; /* leaves come and go spray by spray, which nobody sees; dots would show */ if (n >= vFade.x + step(1., vFade.x) || n < vFade.y) discard; }
          isLeaf = step(2.5, vT.x); vec4 lf = texture2D(tLeaf, vLeaf), bk = texture(tBark, vec3(vLeaf, floor(min(vT.x, 2.) + .5))); gH = bk.a;
          if (isLeaf > .5) {
            vec3 pigment = mix(lf.rgb, vec3(dot(lf.rgb, vec3(.25, .65, .1))), .22);
            diffuseColor = vec4(pigment * mix(vec3(.8, .69, .68), vec3(1.07, .86, .7), vTone), min(1., lf.a * 1.24));
          } else diffuseColor = vec4(bk.rgb * .82, 1.);`)
        .replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.;
          if (isLeaf < .5) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float dt = dot(px, r1); vec3 gr = sign(dt) * (dFdx(gH) * r1 + dFdy(gH) * r2); normal = normalize(abs(dt) * normal - .012 * gr); }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.9, .58, isLeaf);')
        .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
          if (isLeaf > .5) { vec3 L = directLight.direction; float wrap = saturate((dot(normal, L) + .35) / 1.35) - saturate(dot(normal, L)), through = pow(saturate(dot(geometryViewDir, -L)), 2.); vec3 tc = diffuseColor.rgb * vec3(1.35, 1.5, .5);
            reflectedLight.directDiffuse *= .86; reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * (diffuseColor.rgb * wrap * .7 + tc * (.16 + .3 * saturate(-dot(normal, L)) + 1. * through) * smoothstep(.2, .8, vT.y)); }`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          { float k = mix(1., .42 + .78 * vT.y * vT.y, isLeaf); reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(1.22, 1.18, .97), isLeaf); reflectedLight.indirectDiffuse *= k; float face = saturate(dot(normal, geometryViewDir) * 2.); reflectedLight.indirectSpecular *= k * mix(1., .3 * face, isLeaf); reflectedLight.directDiffuse *= mix(1., mix(.6, 1.08, vT.y), isLeaf); reflectedLight.directSpecular *= mix(1., .6 * face, isLeaf); }`);
    };
    m.customProgramCacheKey = () => 'tree'; return cityLight(m, W);
  };
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); depth.onBeforeCompile = s => { Object.assign(s.uniforms, { tLeaf: { value: leaves }, uTime, uEye }); s.vertexShader = motion + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + blow(position, instanceMatrix[3].xyz, 1.); vT = aT; vLeaf = uv; vTone = 0.;'); s.fragmentShader = 'varying vec4 vT; varying vec2 vLeaf; uniform sampler2D tLeaf;\n' + s.fragmentShader.replace('#include <map_fragment>', 'if (vT.x > 2.5 && texture2D(tLeaf, vLeaf).a < .5) discard;'); };
  depth.customProgramCacheKey = () => 'treedepth';

  // which tree stands where
  // (the grid marks the trunk itself as blocked: ask the ground around it)
  const around = (x, z) => { let a = 0, b = 0, c = 0; for (let i = 0; i < 16; i++) { const r = i < 8 ? 1.1 : 1.6, s = W.surface(x + cos(i * .785) * r, z + sin(i * .785) * r); if (s === 2) a++; else if (s === 3) b++; else if (s === 1) c++; } return a + b + c < 3 ? 0 : c > 7 ? 1 : a >= b ? 2 : 3; };
  const list = W.things.points.trees, N = list.length, kind = new Uint8Array(N), mats = new Float32Array(N * 16), cx = new Float32Array(N * 4), R = random(77), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = V(0, 1, 0), pit = [];
  list.forEach(([x, z, h], i) => {
    const r = R(), on = around(x, z), park = on === 3, k = h > 12.5 ? (r < .4 ? 0 : r < .75 ? 1 : 2) : h > 7.5 ? (r < .3 ? 3 : r < .5 ? 2 : r < .68 && park ? 4 : r < .85 ? 3 : 1) : r < .22 ? 4 : 5, K = KINDS[k], sy = h / K.h, sx = min(sy * mix(.9, 1.12, R()), 1.35) * (k === 4 ? 1.1 : 1), y = W.y(x, z);
    kind[i] = k; M.compose(V(x, y, z), Q.setFromAxisAngle(up, R() * 6.283), V(sx, max(sy, k === 5 ? .92 : 0), sx)).toArray(mats, i * 16); cx.set([x, y + h * .55, z, h * .62 + 1.5], i * 4);
    if (on === 2) pit.push([x, y, z, h, R()]);
  });
  const count = new Uint16Array(6); for (const k of kind) count[k]++;
  const lods = bands.map(material), sets = KINDS.map((K, k) => { const g = grow(K, 101 + k * 37), n = max(count[k], 1), mk = (geo, m) => { const I = new THREE.InstancedMesh(geo, m, n); I.instanceMatrix.setUsage(THREE.DynamicDrawUsage); I.count = 0; I.frustumCulled = false; I.receiveShadow = true; group.add(I); return I; }, s = [mk(g.near, lods[0]), mk(g.mid, lods[1]), mk(g.far, lods[2]), mk(g.mid, lods[1])]; const sh = s[3]; sh.castShadow = true; sh.customDepthMaterial = depth; sh.layers.set(1); return s; });
  // the shadow model sits on layer 1, which only the sun's camera sees
  ctx.sun.shadow.camera.layers.enable(0); ctx.sun.shadow.camera.layers.enable(1);

  // feet: an iron grille round the big ones in paving, a square of soil round the others
  { const S = 256, tex = grille => { const c = new OffscreenCanvas(S, S), g = c.getContext('2d'), Z = random(3); g.fillStyle = grille ? '#1c1a18' : '#3c3024'; g.fillRect(0, 0, S, S); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${grille ? '70,58,44' : Z() < .5 ? '96,78,56' : '34,26,18'},${Z() * .5})`; g.fillRect(Z() * S, Z() * S, 1 + Z() * 4, 1 + Z() * 3); }
      if (grille) { g.save(); g.translate(S / 2, S / 2); g.strokeStyle = '#4b4743'; g.lineWidth = 5; for (let i = 0; i < 40; i++) { const a = i / 40 * 2 * PI; g.beginPath(); g.moveTo(cos(a) * 36, sin(a) * 36); g.lineTo(cos(a) * 190, sin(a) * 190); g.stroke(); } g.lineWidth = 9; for (const r of [40, 76, 112]) { g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); } g.restore(); g.strokeStyle = '#55504a'; g.lineWidth = 14; g.strokeRect(4, 4, S - 8, S - 8); g.lineWidth = 4; g.strokeRect(S / 2 - 1, 0, 2, S / 2 - 36); g.strokeRect(S / 2 - 1, S / 2 + 36, 2, S); } else { g.strokeStyle = '#8f8a80'; g.lineWidth = 15; g.strokeRect(5, 5, S - 10, S - 10); g.strokeStyle = '#4a453d'; g.lineWidth = 2; g.strokeRect(13, 13, S - 26, S - 26); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
    // Fit the opening to the nearest kerb. Use bare terrain for the tangent
    // plane so the 11 cm drop to the road never tilts a grille into the air.
    const tangent = new THREE.Quaternion(), normal = V(), surrounds = [];
    for (const grille of [true, false]) {
      const l = pit.filter(p => (p[3] > 6.5) === grille);
      const mat = new THREE.MeshStandardMaterial({ map: tex(grille), roughness: grille ? .6 : .95,
        metalness: grille ? .35 : 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      const I = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), cityLight(mat, W), max(l.length, 1));
      I.count = 0;
      for (const [x, y, z] of l) {
        let dist2 = 4, yaw = 0;
        for (const line of W.things.kerb) for (let i = 2; i < line.length; i += 2) {
          const a = x - line[i - 2], b = z - line[i - 1];
          if (abs(a) > 5 || abs(b) > 5) continue;
          const dx = line[i] - line[i - 2], dz = line[i + 1] - line[i - 1];
          const t = sat((a * dx + b * dz) / max(1e-6, dx * dx + dz * dz));
          const d2 = (a - dx * t) ** 2 + (b - dz * t) ** 2;
          if (d2 < dist2) { dist2 = d2; yaw = Math.atan2(-dz, dx); }
        }
        const s = min(grille ? 1.5 : 1.05, 2 * sqrt(dist2) - .08);
        normal.set(W.ground(x - .5, z) - W.ground(x + .5, z), 1,
          W.ground(x, z - .5) - W.ground(x, z + .5)).normalize();
        Q.setFromUnitVectors(up, normal).multiply(tangent.setFromAxisAngle(up, yaw));
        if (s < .78) {
          // Some mapped trunks sit directly on the edge. Give the root flare
          // a solid, kerb-height iron collar instead of a suspended square.
          const radius = grille ? .56 : .36;
          surrounds.push(M.compose(V(x, W.ground(x, z) + .042, z),
            Q, V(radius, .155, radius)).clone());
          continue;
        }
        I.setMatrixAt(I.count++, M.compose(V(x, y + .009, z), Q, V(s, 1, s)));
      }
      I.receiveShadow = true;
      I.computeBoundingSphere();
      group.add(I);
    }
    if (surrounds.length) {
      const mat = cityLight(new THREE.MeshStandardMaterial({ color: 0x514941, metalness: .28, roughness: .78 }), W);
      const guards = new THREE.InstancedMesh(new THREE.CylinderGeometry(.98, 1, 1, 24), mat, surrounds.length);
      surrounds.forEach((m, i) => guards.setMatrixAt(i, m));
      guards.castShadow = guards.receiveShadow = true;
      group.add(guards);
    }
  }

  const planes = new Float32Array(24), P = new THREE.Matrix4(), cam = ctx.camera, n = KINDS.map(() => [0, 0, 0, 0]), last = V(1e9, 0, 0), lastDir = V(), dir = V();
  let seenTurn = -1;
  function update(dt, t) {
    uTime.value = t; const e = cam.position; uEye.value.copy(e); cam.updateMatrixWorld(); cam.getWorldDirection(dir); const H = ctx.horizon, turn = H?.turn; if (e.distanceToSquared(last) < 1e-4 && dir.distanceToSquared(lastDir) < 1e-6 && turn === seenTurn) return; seenTurn = turn; last.copy(e); lastDir.copy(dir);
    const a = P.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; for (let i = 0; i < 4; i++) { const row = i >> 1, s = i & 1 ? -1 : 1; let l = 0; for (let k = 0; k < 4; k++) planes[i * 4 + k] = a[k * 4 + 3] + s * a[k * 4 + row]; l = 1 / hypot(planes[i * 4], planes[i * 4 + 1], planes[i * 4 + 2]); for (let k = 0; k < 4; k++) planes[i * 4 + k] *= l; }
    for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) n[k][j] = 0;
    for (let i = 0; i < N; i++) {
      const x = cx[i * 4], y = cx[i * 4 + 1], z = cx[i * 4 + 2], r = cx[i * 4 + 3], k = kind[i], o = i * 16, D = hypot(x - e.x, mats[o + 13] - e.y, z - e.z), S = sets[k];
      if (D < 150 && (x - e.x) * dir.x + (z - e.z) * dir.z > -45) { S[3].instanceMatrix.array.set(mats.subarray(o, o + 16), n[k][3]++ * 16); }
      const m = r + D * .05; let seen = true; for (let p = 0; p < 4; p++) if (planes[p * 4] * x + planes[p * 4 + 1] * y + planes[p * 4 + 2] * z + planes[p * 4 + 3] < -m) { seen = false; break; } if (!seen || H && !H.sees(x, z, r * .8, y + r * .85)) continue;
      for (let j = 0; j < 3; j++) if (D > bands[j][0] - .5 && D < bands[j][3] + .5) S[j].instanceMatrix.array.set(mats.subarray(o, o + 16), n[k][j]++ * 16);
    }
    for (let k = 0; k < 6; k++) for (let j = 0; j < 4; j++) { const I = sets[k][j], c = n[k][j]; I.count = c; I.visible = c > 0; if (c) { const A = I.instanceMatrix; A.clearUpdateRanges(); A.addUpdateRange(0, c * 16); A.needsUpdate = true; } }
  }
  return { group, update, sets };
}

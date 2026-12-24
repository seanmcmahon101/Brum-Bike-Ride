// All buildings: about 1,220 prisms become walls with windows, dressed with cornices, roofs, chimneys and shopfronts. The look of a wall is in facade.js, shops are in signs.js.
import * as THREE from 'three';
import { skip } from './landmarks/skip.js';
import { COMMON, SUNNY, wallScans, commonUniforms, wallMaterial } from './facade.js';
import { rng, KINDS, MURALS, signAtlas, displays, rooms, streetArt, shopLook, shopfront, grandfront, service, pipe, mural, plate } from './signs.js';

// trim codes: 0-6 a wall scan, then plain materials
const TILE = 150, OLD = { brick: 1, stone: 1, terracotta: 1 }, STONE = 7, PAINT = 13, FELT = 15, LEAD = 16, PANEL = 17;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lin = (() => { const c = new THREE.Color(); return h => (c.setHex(h), [c.r, c.g, c.b]); })();
const shade = (h, k) => clamp((h >> 16 & 255) * k, 0, 255) << 16 | clamp((h >> 8 & 255) * k, 0, 255) << 8 | clamp((h & 255) * k, 0, 255);
const h01 = v => { const s = Math.sin(v * 91.7 + 3.1) * 43758.5; return s - Math.floor(s); };

/** Typed arrays that grow: one per attribute, quads only. */
class Quads {
  constructor(spec) { this.spec = spec; this.n = 0; this.cap = 0; this.a = spec.map(() => null); this.grow(256); }
  grow(c) { this.spec.forEach(([, T, s], i) => { const o = this.a[i], d = new T(c * s); if (o) d.set(o); this.a[i] = d; }); this.cap = c; }
  room() { if (this.n + 4 > this.cap) this.grow(this.cap * 2); }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.n, ix = new Uint32Array(n / 4 * 6); this.spec.forEach(([name, , s, norm], i) => g.setAttribute(name, new THREE.BufferAttribute(this.a[i].slice(0, n * s), s, !!norm)));
    for (let q = 0, j = 0; q < n; q += 4) { ix[j++] = q; ix[j++] = q + 1; ix[j++] = q + 2; ix[j++] = q; ix[j++] = q + 2; ix[j++] = q + 3; } g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingSphere(); this.a = null; return g;
  }
}
const WALL = [['position', Float32Array, 3], ['normal', Int8Array, 4, 1], ['aW', Float32Array, 4], ['aX', Float32Array, 4], ['aY', Float32Array, 4]];
const TRIM = [['position', Float32Array, 3], ['normal', Int8Array, 4, 1], ['aC', Uint8Array, 4, 1], ['aD', Uint8Array, 4, 1], ['aU', Float32Array, 3]];

/** Everything that is not a flat wall. Local frames: u to the right along the wall, h up, d out towards the street. */
class Trim extends Quads {
  constructor() { super(TRIM); this.g = 0; }
  vert(p, nx, ny, nz, col, code, col2, ch, u, v) {
    const n = this.n++, [P, N, C, D, U] = this.a; P[n * 3] = p[0]; P[n * 3 + 1] = p[1]; P[n * 3 + 2] = p[2]; N[n * 4] = nx * 127; N[n * 4 + 1] = ny * 127; N[n * 4 + 2] = nz * 127;
    C[n * 4] = col >> 16; C[n * 4 + 1] = col >> 8 & 255; C[n * 4 + 2] = col & 255; C[n * 4 + 3] = code; D[n * 4] = col2 >> 16; D[n * 4 + 1] = col2 >> 8 & 255; D[n * 4 + 2] = col2 & 255; D[n * 4 + 3] = ch; U[n * 3] = u; U[n * 3 + 1] = v; U[n * 3 + 2] = p[1] - this.g;
  }
  world(a, b, c, d, col, code, col2 = 0, s = null) {
    this.room(); const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2], vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = 1 / (Math.hypot(nx, ny, nz) || 1); nx *= l; ny *= l; nz *= l;
    const ch = s ? s.ch : 0, u0 = s ? s.u0 : 0, u1 = s ? s.u1 : 0, v0 = s ? s.v0 : 0, v1 = s ? s.v1 : 0; this.vert(a, nx, ny, nz, col, code, col2, ch, u0, v1); this.vert(b, nx, ny, nz, col, code, col2, ch, u1, v1); this.vert(c, nx, ny, nz, col, code, col2, ch, u1, v0); this.vert(d, nx, ny, nz, col, code, col2, ch, u0, v0);
  }
  at(F, p) { return [F.x + F.rx * p[0] + F.nx * p[2], F.y + p[1], F.z + F.rz * p[0] + F.nz * p[2]]; }
  quad(F, a, b, c, d, col, code, col2, s) { this.world(this.at(F, a), this.at(F, b), this.at(F, c), this.at(F, d), col, code, col2, s); }
  face(F, u0, u1, h0, h1, d, col, code, col2, s) { if (u1 - u0 > .004 && h1 - h0 > .004) this.quad(F, [u0, h0, d], [u1, h0, d], [u1, h1, d], [u0, h1, d], col, code, col2, s); }
  side(F, u, dir, h0, h1, d0, d1, col, code, col2, s) { if (dir > 0) this.quad(F, [u, h0, d1], [u, h0, d0], [u, h1, d0], [u, h1, d1], col, code, col2, s); else this.quad(F, [u, h0, d0], [u, h0, d1], [u, h1, d1], [u, h1, d0], col, code, col2, s); }
  /** faces: front, left, right, top, bottom, k = back. Anything above head height gets its underside anyway. */
  box(F, u0, u1, h0, h1, d0, d1, col, code, faces = 'flrt') {
    for (const f of faces) if (f === 'f') this.face(F, u0, u1, h0, h1, d1, col, code); else if (f === 'k') this.quad(F, [u1, h0, d0], [u0, h0, d0], [u0, h1, d0], [u1, h1, d0], col, code); else if (f === 'l') this.side(F, u0, -1, h0, h1, d0, d1, col, code); else if (f === 'r') this.side(F, u1, 1, h0, h1, d0, d1, col, code); else if (f === 't') this.quad(F, [u0, h1, d1], [u1, h1, d1], [u1, h1, d0], [u0, h1, d0], col, code);
    if (h0 > 1.5 || faces.includes('b')) this.quad(F, [u0, h0, d0], [u1, h0, d0], [u1, h0, d1], [u0, h0, d1], col, code);
  }
}

function trimMaterial(ctx, scans, sign, art) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, shadowSide: THREE.DoubleSide }), uni = { ...commonUniforms(ctx, scans), uSign: { value: sign }, uArt: { value: art } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = 'attribute vec4 aC, aD; attribute vec3 aU; varying vec3 vP, vNw, vU; flat varying vec4 vC, vD;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNw = normal; vU = aU; vC = aC; vD = aD;');
    s.fragmentShader = COMMON + `varying vec3 vP, vNw, vU; flat varying vec4 vC, vD; uniform sampler2D uSign, uArt;\n` + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 N = normalize(vNw), T = abs(N.y) > .98 ? vec3(1., 0., 0.) : normalize(vec3(N.z, 0., -N.x)), B = cross(N, T); vec2 q = vec2(dot(vP, T), dot(vP, B)), gx = dFdx(q), gy = dFdy(q), nn = vec2(0.); int code = int(vC.a * 255. + .5); vec3 c = pow(vC.rgb, vec3(2.2)); float gR = .85, gM = 0., gS = 1.; vec3 gGlow = vec3(0.);
        float mid = vn(q * vec2(1.7, .6) + 5.), fine = grain(q, gx, gy);
        if (code < 7) { float sz = code == 0 ? .8 : code == 1 ? 1.05 : code == 2 ? 2.3 : code == 6 ? 2.6 : 2.5; c *= scan(float(code), q, gx, gy, sz, nn) * mix(.72, 1.08, mid); if (code == 6) gR = .6; }
        else if (code == 7) { c *= (.86 + .2 * fine) * mix(.7, 1.05, mid); if (N.y < -.5) c *= .75; }
        else if (code == 12) { c *= .92 + .1 * fine; gR = .95; }
        else if (code == 13) { gR = .34; c *= .95 + .08 * mid; }
        else if (code == 14) { gR = .38; gM = .75; }
        else if (code == 15) { // a flat roof: felt laid in strips and patched, or a pale membrane, with grit, moss at the edges of puddles and years of weather
          float w = max(fwidth(q.x), fwidth(q.y)), pale = smoothstep(.12, .2, c.r), near = 1. - smoothstep(.12, .5, w), a = pale > .5 ? 1.9 : 1.02; vec2 r = pale > .5 ? q.yx : q; float n = floor(r.x / a), f = abs(fract(r.x / a) - .5) * a, e = fract(sin(n * 91.7) * 4375.5), lap = abs(fract(r.y / 8. + e) - .5) * 8.;
          float seam = (1. - smoothstep(.02, .05 + w, min(a * .5 - f, 4. - lap))) * near, low = vn(q * .11 + 7.) * .65 + vn(q * .43) * .35, pond = smoothstep(.55, .6, low), rim = smoothstep(.5, .55, low) - pond; vec2 p = floor(q / 3.7); float h = fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); vec2 g = abs(fract(q / 3.7) - .5); float patch_ = step(.86, h) * step(max(g.x, g.y * 1.4), .33);
          c *= (.8 + .22 * mix(.5, e, near)) * (.84 + .32 * fine) * mix(1., .72, pond) * mix(1.02, .8, vn(q * .035)); c = mix(c, c * vec3(1.12, 1.16, .84), rim * .6); c = mix(c, vec3(dot(c, vec3(.333))) * mix(1.5, .7, pale), patch_ * .55); c *= 1. - .34 * seam; gR = mix(.96, .5, pond * .6); }
        else if (code == 16) { c *= mix(.75, 1.1, mid); float r = abs(fract(q.x / .6) - .5); c *= 1. - .3 * smoothstep(.04, .0, r); gR = .55; }
        else if (code == 17) { c *= mix(.86, 1.04, mid); gR = .6; }
        else if (code == 20) { vec3 m = texture2D(uSign, vU.xy).rgb; int ch = int(vD.a * 255. + .5); float k = ch == 0 ? m.r : ch == 1 ? m.g : m.b; vec3 t = pow(vD.rgb, vec3(2.2)); c = mix(c, t, k); gR = mix(.34, .5, k); gGlow = t * k * .05; }
        else if (code == 21) { vec4 m = texture2D(uArt, vU.xy); int ch = int(vD.a * 255. + .5); vec3 w = vec3(1.); if (ch < 7) { w = scan(float(ch), q, gx, gy, ch == 0 ? .8 : ch == 1 ? 1.05 : ch == 2 ? 2.3 : 2.6, nn); c *= w; gR = .8; } else gR = .5; c = mix(c, m.rgb * mix(vec3(1.), w, .45), m.a * (ch < 7 ? .93 : 1.)) * (.9 + .12 * mid); }   // paint: the bricks show through it
        else if (code == 11) { float f = fract(vU.x), e = clamp(fwidth(vU.x), .001, .5); c = mix(c, pow(vD.rgb, vec3(2.2)), smoothstep(.5 - e, .5 + e, abs(f - .5) * 2.)) * (.92 + .1 * fine); gR = .95; }   // striped cloth
        else if (code == 22) { gGlow = c * 1.5; c *= .3; }
        diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(N + (T * nn.x + B * nn.y) * .8, 0.)).xyz);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = gGlow;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        vec2 sky = cityAt(vP, N); { float far = smoothstep(uFar.x, uFar.y, distance(vP.xz, cameraPosition.xz)); gS *= mix(1., mix(sky.g, 1., smoothstep(3., 20., vU.z)), far); } sky.r = mix(sky.r, 1., clamp(vU.z / 34., 0., .85)); if (N.y > .5 && vU.z > 5.) sky.r = 1.;`)
      .replace('#include <lights_fragment_begin>', SUNNY)
      .replace('#include <aomap_fragment>', 'float sv = .2 + .8 * sky.r; reflectedLight.indirectDiffuse *= sv; reflectedLight.indirectSpecular *= sv; reflectedLight.indirectDiffuse += material.diffuseContribution * vec3(1., .91, .79) * GROUNDLIGHT * (1. - N.y);');
  };
  m.customProgramCacheKey = () => 'brum-trim'; return m;
}

// ---- what a building is made of: 32 numbers for the shader and a few choices for the geometry
const BRICK = [0x9c6a57, 0x865a4b, 0xa3715c, 0x7a5448, 0xa8745a, 0x8f6152, 0x985f4c], ASHLAR = [0xd0c8b5, 0xc6b594, 0xb9ae99, 0xd9d3c3, 0xaba08b, 0xcdbb9b, 0xc2bcae], TERRA = [0xb87a5a, 0xa86a4e, 0xc08662, 0xa06c55, 0xc4936d, 0xb67d60], CONC = [0xa8a297, 0xb7b0a2, 0x928d84, 0x9c8f7e, 0xc3bdb0], NEWB = [0x976a58, 0xb8a084, 0x625e5c, 0xa67c64, 0xc6b498, 0x7c594c];
function design(b) {
  const R = rng(b.r * 9973 + 3), pick = a => a[(R() * a.length) | 0], st = b.style, old = !!OLD[st], K = b.look || {}, dice = R(), roll = K.roll ?? dice, h = b.y1 - b.g;
  const d = { old, R, st, gf: old ? 2 : 3, bay: 2.8, cornice: 0, par: .5, string: 0, pil: 0, oriel: 0, gfH: old ? 4.25 : 4.4, band: .5, gable: 0 };
  let tint, lay = -1, size = 2, trim, frame, kind = 0, a3 = [0, 0, 0, 0], a4 = [1, 0, 1, .1], a5w = 0, course = 0, asp = 2.3, a6 = [0, 0, 0, 0], a7 = [.1, .1, .1, 0];
  if (old) {
    const many = R(), multi = K.multi ?? many < .3, sk = st === 'stone' ? pick([2, 3, 3, 4, 5]) : st === 'terracotta' ? pick([2, 3, 5, 4]) : pick([0, 0, 1, 1, 2, 3]), rise = pick([0, 0, 0, .28, .28, 1]), r1 = R() < .35 ? pick([0, .28, 1]) : rise, r2 = R() < .4 ? pick([0, 1, .28]) : rise;
    const shop = R(), works = st === 'brick' && (K.works ?? shop < .22); frame = works ? pick([0x2e3a36, 0x3a3d40, 0xd8d8d2]) : pick([0xe6e4dc, 0xe6e4dc, 0xdcd8cc, 0x26352c, 0x1f1f21, 0x5a4230]);
    if (st === 'brick') { tint = pick(BRICK); lay = pick([0, 1, 2]); size = [.8, 1.05, 2.3][lay]; trim = pick([0xcbbb99, 0xd8cdb6, 0xbcad8f, 0xb27a5e, 0xe0d8c4]); }
    else if (st === 'stone') { tint = pick(ASHLAR); if (R() < .35) { lay = 3; size = pick([2.1, 2.6]); } else { lay = 4; size = 2.7; course = pick([.32, .36, .42]); asp = pick([2, 2.5]); } trim = shade(tint, 1.06); }
    else { tint = pick(TERRA); lay = 4; size = 2.7; course = pick([.24, .3]); asp = pick([1.7, 2.2]); trim = R() < .6 ? shade(tint, 1.12) : 0xcdb48c; }
    d.bay = multi ? 3.3 + R() * .9 : works ? 3.1 + R() * .5 : 2.2 + R() * .75; a3 = [works ? 1.15 : multi ? 1.05 + R() * .22 : .48 + R() * .17, works ? .24 : .2 + R() * .05, works ? .86 : .8 + R() * .05, multi && !works ? 0 : rise]; a4 = [works ? 5 : pick([1, 2, 2, 0, 3, 4]), works ? pick([0, 1]) : sk, multi && !works ? pick([2, 3]) : 1, .14 + R() * .1];
    a6 = [multi && !works ? 0 : r1, multi && !works ? 0 : r2, R() < .42 ? 1 : 0, sk > 1.5 && R() < .45 ? 1 : 0]; a5w = st === 'stone' ? (R() < .75 ? 1 : 0) : R() < .5 ? 1 : 0; a7 = [...lin(st === 'stone' ? shade(tint, .96) : pick([0xcfc6b4, 0xc2b69e, 0xe2ddd0, 0xa9a294])), st !== 'stone' && sk > 0 && R() < .5 ? 1 : 0];
    d.cornice = st === 'stone' ? .9 + R() * .5 : .55 + R() * .5; d.par = b.m ? .32 : .75 + R() * .5; d.band = .5 + d.cornice * .35; d.string = R() < .85 ? 1 : 0; d.pil = !multi && d.bay > 2.5 && a3[0] < .6 && R() < (st === 'stone' ? .4 : .16) ? 1 + (R() * 2 | 0) : 0; d.oriel = st !== 'stone' && !works && h > 10 && R() < .4 ? 1 : 0;
    d.gable = b.m || b.k || h < 9 ? 0 : st === 'stone' ? (R() < .25 ? 1 : 0) : R() < .45 ? 1 + (R() * 3 | 0) : 0;
  } else if (st === 'concrete') {
    tint = pick(CONC); lay = 4; size = 2.7; trim = shade(tint, .95); frame = pick([0x2a2a2c, 0x8f9396, 0xd8d8d4, 0x4a3a2c]); kind = roll < .42 ? 1 : roll < .74 ? 2 : 3; d.bay = kind === 1 ? 2.8 + R() : kind === 2 ? 1.9 + R() * 1.1 : 1.5 + R() * .7;
    a3 = [kind === 3 ? .16 + R() * .08 : .5, kind === 3 ? .26 : .27 + R() * .05, kind === 3 ? .93 : .84 + R() * .05, 0]; a4 = [pick([2, 3]), 0, 1, .2 + R() * .12]; a6[3] = R() < .4 ? 1 : 0; a7 = [...lin(pick([0x3c4448, 0x54483c, 0x2c4a56, 0x6a6a64, 0x31443a])), 0]; d.par = .8;
  } else if (st === 'newbrick') {
    kind = roll < .68 ? 4 : 12; if (kind === 4) { tint = pick(NEWB); lay = pick([0, 1, 2]); size = [.8, 1.05, 2.3][lay]; } else tint = pick([0xc9c9c5, 0xb3aea4, 0x7c8288, 0xa88f72, 0xd8d4ca]);
    trim = shade(tint, .9); frame = pick([0x2b2d30, 0x3a3c3e, 0x5a5e62, 0x1f2224]); d.bay = 2.9 + R() * 1.1; a3 = [.32 + R() * .25, .1, .9, 0]; a4 = [2, 0, R() < .4 ? 2 : 1, .2]; a6[3] = R() < .5 ? 1 : 0; a7 = [...lin(pick([0x44484c, 0x8a7a5a, 0x2e5058, 0x6e3a2c, 0x9aa0a4])), 0]; d.par = .9;
  } else if (st === 'glass') {
    kind = roll < .8 ? 5 : 6; tint = kind === 6 ? pick([0xd2d3d0, 0x9da3a6, 0x55595c]) : pick([0x8d9296, 0x4a4e52, 0xb9bcbd]); trim = tint; frame = pick([0x3a3e42, 0x9ba0a3, 0x25282b, 0xc4c7c8]); d.bay = 3; a3 = kind === 6 ? [0, .24, .9, 0] : [0, R() < .4 ? .02 : .24, .92 + R() * .05, 0]; a4 = [2 + (R() * 2 | 0), 0, R() < .4 ? .55 : 0, .08]; a5w = .42 + R() * .3;
    a7 = [...pick([[.05, .1, .12], [.04, .08, .13], [.08, .1, .1], [.05, .11, .09], [.1, .09, .07], [.03, .05, .08]]), 0]; d.par = 1;
  } else if (st === 'carpark') { kind = 7; tint = pick(CONC); lay = 4; size = 2.7; trim = tint; frame = 0x555555; d.bay = 7.5; a4 = [1, 0, 1, .35]; a6[3] = R() < .55 ? 1 : 0; a7 = [...lin(pick([0x8f9396, 0x6b5a48, 0xb8bab8, 0x4a5a50])), 0]; d.gf = 4; d.gfH = 3.6; d.par = 1.1; d.band = .1; }
  else if (st === 'rotunda') { kind = 11; tint = 0xe4e4df; trim = tint; frame = 0x50565a; d.bay = 2.62; a3 = [0, .3, .82, 0]; a4 = [2, 0, 1, .16]; d.par = 2.2; d.gfH = 7.4; }
  else if (st === 'discs') { kind = 8; tint = 0x14306a; trim = 0x9a9ea2; frame = 0x303438; d.par = .6; d.gfH = 4.6; }
  else if (st === 'library') { kind = 9; tint = 0x202124; trim = 0x2a2b2e; frame = 0x202020; a6[3] = b.k && b.y1 - b.y0 < 8.5 && b.p.length === 38 ? 1 : 0; d.par = .8; d.gfH = 5.5; }   // the round golden room on top is the 19-sided one
  else if (st === 'mirror') { kind = 10; tint = 0x9a9da0; trim = 0xa6a9ab; frame = 0x2a2c2e; d.par = .6; d.gfH = 5; }
  else { tint = 0xcfc7b4; lay = 4; size = 2.7; course = .45; trim = 0xd8d0be; frame = 0x333333; d.gf = 0; d.par = st === 'pit' ? .95 : 0; }
  // what is known of the real building goes over what the dice said
  if (K.tint || K.pal) { const own = b.pick ??= (R() * 997 | 0); tint = K.tint ?? K.pal[own % K.pal.length]; if (old) { trim = K.trim ?? (K.trimPal ? K.trimPal[own % K.trimPal.length] : st === 'brick' ? trim : shade(tint, 1.08)); if (st === 'stone') a7.splice(0, 3, ...lin(shade(tint, .96))); } else trim = K.trim ?? shade(tint, kind === 4 ? .9 : .96); }
  if (K.lay !== undefined) { lay = K.lay; size = K.size ?? (lay === 4 ? 2.7 : size); if (lay < 0) a7[3] = 0; } if (K.course !== undefined) course = K.course; if (K.frame) frame = K.frame; if (K.panel) a7.splice(0, 3, ...lin(K.panel)); if (K.glass) a7.splice(0, 3, ...K.glass); if (K.mirror) a5w = K.mirror;
  if (K.solid) a6[3] = 0; if (K.corr !== undefined) a6[3] = K.corr; if (K.bay) d.bay = K.bay; if (K.sk !== undefined) a4[1] = K.sk; if (K.bars !== undefined) a4[0] = K.bars; if (K.gfRustic) a5w = 1; d.flat = K.flat; if (K.rise !== undefined) { a3[3] = K.rise; a6[0] = K.rise; a6[1] = K.rise; }
  if (old) for (const k of ['gable', 'oriel', 'pil']) if (K[k] !== undefined) d[k] = K[k]; if (b.k || h < 9) d.gable = 0; if (d.gable && b.m) d.gable = 0;
  if (K.church) { d.bay = 4.2; a3 = [.95, .1, .82, 1]; a4 = [5, 2, 1, .3]; a6 = [.28, 1, 0, 0]; a5w = 0; d.string = 1; d.quiet = 1; }
  d.ledge = old || kind >= 7 && kind <= 11 ? 0 : [.1, .3, .55, 0, .18][b.r * 5 | 0]; Object.assign(d, { kind, tint, trimHex: trim, frame, lay, a3, quoin: a7[3] > .5, bare: K.chimneys === 0 }); d.row = [...lin(tint), lay, ...lin(trim), size, ...lin(frame), kind, ...a3, ...a4, b.r, course, asp, a5w, ...a6, ...a7]; return d;
}

/** The map has the Library twice, as one outline and as its stacked boxes: keep the boxes. Its sunken amphitheatre came out as a drum: make it a low round wall. */
function standing(W) {
  const boxes = W.buildings.filter(b => b.style === 'library'), mid = b => { let x = 0, z = 0; const n = b.n[0]; for (let i = 0; i < n; i++) { x += b.p[i * 2] / n; z += b.p[i * 2 + 1] / n; } return [x, z]; }, c = boxes.map(mid);
  return W.buildings.filter(b => { if (b.style === 'library' || !c.length) return true; const [x, z] = mid(b), near = c.some(([a, e]) => Math.hypot(a - x, e - z) < 14); return !near || b.style === 'glass'; }).map(b => { const [x, z] = b.n[0] > 20 && b.y1 - b.g < 3.5 && !b.k ? mid(b) : [0, 0]; return Math.hypot(x + 539, z - 137) < 3 ? { ...b, style: 'pit', y1: b.g + .15 } : b; });
}

export async function create(ctx) {
  const { W } = ctx, B = standing(W), group = new THREE.Group(), t0 = performance.now(), marks = {}, mark = k => marks[k] = Math.round(performance.now() - t0);
  const scanning = ctx.wallScans ??= wallScans(ctx), atlas = signAtlas(ctx.phone), show = displays(ctx.phone), pics = rooms(ctx.phone);
  const hub = l => Math.min(...l.flatMap(p => p.map((v, i) => i % 2 ? 1e9 : Math.hypot(v - 40, p[i + 1] - 60)))), named = Object.entries(W.names.streets).filter(([n]) => !/tunnel|flyover/i.test(n)).sort((a, c) => hub(a[1]) - hub(c[1])).slice(0, 80), art = streetArt(ctx.phone, named.map(n => n[0])); mark('signs');
  const { x0, z0, w: ww, h: hh } = W.meta, tiles = new Map(), rows = [];
  const tile = (x, z) => { const k = ((x - x0) / TILE | 0) + ((z - z0) / TILE | 0) * 64; let t = tiles.get(k); if (!t) tiles.set(k, t = { wall: new Quads(WALL), trim: new Trim() }); return t; };

  // height of the highest roof over every half metre: tells party walls from street walls, and how far away the other side of the street is
  const gw = ww * 2, gh = hh * 2; let top = new Float32Array(gw * gh).fill(-99), unit = 1;
  for (const b of B) {
    const P = b.p, E = []; let o = 0, zl = 1e9, zh = -1e9; for (const n of b.n) { for (let j = 0; j < n; j++) { const a = (o + j) * 2, c = (o + (j + 1) % n) * 2, az = (P[a + 1] - z0) * 2; E.push([(P[a] - x0) * 2, az, (P[c] - x0) * 2, (P[c + 1] - z0) * 2]); zl = Math.min(zl, az); zh = Math.max(zh, az); } o += n; }
    const X = []; for (let r = Math.max(0, zl | 0); r <= Math.min(gh - 1, zh | 0); r++) { X.length = 0; const y = r + .5; for (const [ax, az, bx, bz] of E) if (az > y !== bz > y) X.push(ax + (y - az) / (bz - az) * (bx - ax)); X.sort((a, c) => a - c); for (let q = 0; q + 1 < X.length; q += 2) top.fill(b.y1, r * gw + clamp(Math.round(X[q]), 0, gw), r * gw + clamp(Math.round(X[q + 1]), 0, gw)); }
  }
  const over = (x, z) => { const i = (x - x0) * 2 | 0, j = (z - z0) * 2 | 0; return i < 0 || j < 0 || i >= gw || j >= gh ? -99 : top[j * gw + i] * unit; };
  const pave = (x, z) => W.surface(x, z) ? W.y(x, z) : W.ground(x, z) + .11;
  mark('heights');

  // ---- outlines -> straight pieces, knowing what stands in front of them
  const all = [], streetSegs = [];
  for (const b of B) {
    if (skip(b)) continue;                                        // landmarks.js models these itself
    const d = design(b), low = b.k ? b.y0 + 1 : b.g + 2.4, rings = []; let o = 0; d.id = rows.length; rows.push(d.row);
    for (const n of b.n) {
      // round corners come as dozens of edges a few centimetres long: weld them into longer ones, never drop them, or the wall has a slit there
      const S = [], P = b.p, apart = (a, c) => Math.hypot(P[a] - P[c], P[a + 1] - P[c + 1]), V = []; for (let j = 0; j < n; j++) { const i = (o + j) * 2, l = V.length ? apart(i, V.at(-1)) : 9; if (l >= .12 || l >= .04 && apart(i, (o + (j + 1) % n) * 2) >= .12) V.push(i); } while (V.length > 3 && apart(V.at(-1), V[0]) < .04) V.pop();
      for (let j = 0; j < V.length; j++) {
        const i = V[j], k = V[(j + 1) % V.length], ax = b.p[i], az = b.p[i + 1], bx = b.p[k], bz = b.p[k + 1], L = Math.hypot(bx - ax, bz - az); if (L < .01) continue;
        const nx = (bz - az) / L, nz = -(bx - ax) / L, m = Math.max(1, Math.round(L / 2)), G = []; for (let q = 0; q < m; q++) { const t = (q + .5) / m, h = over(ax + (bx - ax) * t + nx * .9, az + (bz - az) * t + nz * .9), c = h > low && b.style !== 'library'; if (G.length && G.at(-1).c === c) { G.at(-1).e = (q + 1) / m; G.at(-1).h = Math.min(G.at(-1).h, h); } else G.push({ c, h, s: q / m, e: (q + 1) / m }); }
        for (let q = 0; q < G.length; q++) if (G.length > 1 && (G[q].e - G[q].s) * L < 1.7) { const v = G[q ? q - 1 : 1]; v.s = Math.min(v.s, G[q].s); v.e = Math.max(v.e, G[q].e); G.splice(q, 1); q = -1; }
        const at = t => [ax + (bx - ax) * t, az + (bz - az) * t], gr = t => { const p = at(t); return pave(p[0] + nx, p[1] + nz); };
        for (const { c, h, s, e } of G) {
          const l = (e - s) * L, parts = b.k || c || l < 9 ? 1 : Math.max(1, Math.ceil(Math.abs(gr(s) - gr(e)) / 1.8), !d.old || l < 34 ? 1 : b.style === 'stone' ? 3 : Math.round(l / (15 + b.r * 8)));   // on a steep street the storeys step down
          for (let q = 0; q < parts; q++) { const u = s + (e - s) * q / parts, v = s + (e - s) * (q + 1) / parts, A = at(u), Z = at(v), mx = (A[0] + Z[0]) / 2 + nx * 1.6, mz = (A[1] + Z[1]) / 2 + nz * 1.6, g = { ax: A[0], az: A[1], bx: Z[0], bz: Z[1], nx, nz, L: l / parts, cov: c, h, ga: gr(u), gb: gr(v), street: !b.k && !c && W.surface(mx, mz) > 0, cut: q > 0, shops: [] }; S.push(g); if (g.street && g.L > 2.6) streetSegs.push(g); }
        }
      }
      o += n; if (S.length > 2) rings.push(S);
    }
    // a long front reads as several plots: brick and terracotta change house by house, stone alternates like the wings and pavilions of a palace
    d.more = [d]; d.plot = i => { if (b.look?.one) return d; const k = b.style === 'stone' ? i % 2 : i; if (!d.more[k]) { const v = design({ ...b, r: (b.r + k * .377) % 1 }); if (b.style === 'stone') { v.tint = d.tint; v.lay = d.lay; for (const j of [0, 1, 2, 3, 7, 17, 18]) v.row[j] = d.row[j]; } v.trimHex = d.trimHex; v.row.splice(4, 3, ...d.row.slice(4, 7)); v.gfH = d.gfH; v.cornice = d.cornice; v.row[19] = d.row[19]; v.id = rows.length; rows.push(v.row); d.more[k] = v; } return d.more[k]; };
    all.push({ b, d, rings });
  }
  mark('outlines');
  let lost = 0; for (const [x, z, nx, nz, w, kind, seed] of W.things.shops) { let best = null, bd = 1.2, bt = 0; for (const s of streetSegs) { if (s.nx * nx + s.nz * nz < .95) continue; const q = Math.abs((x - s.ax) * s.nx + (z - s.az) * s.nz); if (q > .5) continue; const t = -(x - s.ax) * s.nz + (z - s.az) * s.nx, o = Math.max(-t, t - s.L, 0) + q; if (o < bd) { bd = o; best = s; bt = t; } } if (best) best.shops.push({ t: clamp(bt, w / 2, Math.max(w / 2, best.L - w / 2)), w: Math.min(w, best.L), kind, seed }); else lost++; }
  mark('shops found');

  // ---- walls
  /** One wall quad. l and r are its left and right ends seen from the street: {x, z, u, g: pavement height, nx, nz}. */
  function wall(l, r, y0, y1, base, X, Y, row) {
    const q = tile((l.x + r.x) / 2, (l.z + r.z) / 2).wall; q.room(); vtx(q, l, y0, base, X, Y, row); vtx(q, r, y0, base, X, Y, row); vtx(q, r, y1, base, X, Y, row); vtx(q, l, y1, base, X, Y, row);
  }
  function vtx(q, p, y, base, X, Y, row) { const [P, N, A, C, D] = q.a, n = q.n++; P[n * 3] = p.x; P[n * 3 + 1] = y; P[n * 3 + 2] = p.z; N[n * 4] = p.nx * 127; N[n * 4 + 1] = (p.ny || 0) * 127; N[n * 4 + 2] = p.nz * 127; A[n * 4] = p.u; A[n * 4 + 1] = y - base; A[n * 4 + 2] = y - p.g; A[n * 4 + 3] = row; C.set(X, n * 4); D.set(Y, n * 4); }
  const fronts = [], placed = new Map(), called = (name, x, z) => { const l = placed.get(name); l ? l.push(x, z) : placed.set(name, [x, z]); }, nearest = (x, z) => name => { const l = placed.get(name) || []; let a = 999; for (let i = 0; i < l.length; i += 2) a = Math.min(a, Math.hypot(l[i] - x, l[i + 1] - z)); return a; };
  const weights = [3, 3, 5, 4, 4, 2, 2, 3, 1, 2, 1, 2, 1, 2, 2], heavy = weights.reduce((a, c) => a + c), anyKind = r => { let s = r * heavy; return weights.findIndex(w => (s -= w) <= 0); };
  // units that the map does not know: back lanes get small bars and workshops, main streets get bigger names
  const bag = o => Object.entries(o).flatMap(([k, n]) => Array(n).fill(KINDS.indexOf(k))), LANE = bag({ bar: 4, noodle: 4, cafe: 4, restaurant: 4, hair: 3, art: 3, gym: 2, work: 2, play: 2, bikes: 2, wash: 1, show: 1, books: 1, empty: 1 }), HIGH = bag({ show: 4, restaurant: 3, cafe: 3, clothes: 3, gym: 2, work: 2, noodle: 2, bar: 2, empty: 2, hair: 1, art: 1, phone: 1, home: 1 }), LOBBY = KINDS.indexOf('lobby'), NARROW = 14;
  const skin = d => [d.tint, d.lay >= 0 ? d.lay : PANEL], frameOf = (s, m, y) => ({ x: m.x, y, z: m.z, rx: s.nz, rz: -s.nx, nx: s.nx, nz: s.nz });
  /** Run a moulding round the outline, mitred at the corners. Profiles are [out, up] pairs, `rough` for the sides that no street sees. */
  function sweep(S, fine, y, col, code, want, rough = fine) {
    const n = S.length; for (let i = 0; i < n; i++) {
      const s = S[i], prof = s.street ? fine : rough; if (!want(s)) continue; const mi = a => { if (!want(a)) return [s.nx, s.nz, 0]; const c = 1 + a.nx * s.nx + a.nz * s.nz; return c < .35 ? [s.nx, s.nz, 0] : [(a.nx + s.nx) / c, (a.nz + s.nz) / c, 1]; }, A = mi(S[(i + n - 1) % n]), Z = mi(S[(i + 1) % n]), tr = tile((s.ax + s.bx) / 2, (s.az + s.bz) / 2).trim; tr.g = (s.ga + s.gb) / 2;
      const pt = (e, k) => e ? [s.bx + Z[0] * prof[k][0], y + prof[k][1], s.bz + Z[1] * prof[k][0]] : [s.ax + A[0] * prof[k][0], y + prof[k][1], s.az + A[1] * prof[k][0]];
      for (let k = 0; k + 1 < prof.length; k++) tr.world(pt(1, k), pt(0, k), pt(0, k + 1), pt(1, k + 1), col, code);
      for (const [e, m] of [[0, A], [1, Z]]) if (!m[2]) for (let k = 1; k + 1 < prof.length; k += 2) { const a = pt(e, 0), c = pt(e, k), f = pt(e, k + 1), g = pt(e, Math.min(k + 2, prof.length - 1)); e ? tr.world(a, g, f, c, col, code) : tr.world(a, c, f, g, col, code); }
    }
  }

  function lowWall(d, s, a, z, top, Q) {
    const w = z - a, at = t => { const k = t / s.L, x = s.ax + (s.bx - s.ax) * k, zz = s.az + (s.bz - s.az) * k; return { x, z: zz, g: pave(x + s.nx, zz + s.nz) }; }, m = at((a + z) / 2), gy = Math.max(m.g, at(a).g, at(z).g), F = frameOf(s, m, gy), tr = tile(m.x, m.z).trim, h = top - gy, [tint, code] = skin(d); tr.g = gy; if (h < .8 || w < 1.6) return;
    if (Q() < .6 || h < 1.3) { const n = Math.max(1, Math.round(w / Math.max(h * 3, 3))), v = Q() * MURALS | 0, c = w / n; for (let i = 0; i < n; i++) mural(tr, F, -w / 2 + i * c + .08, -w / 2 + (i + 1) * c - .08, .12, h - .12, art, (v + i) % MURALS, tint, code < 7 ? code : 255); return; }
    const n = Math.max(1, w / 1.5 | 0), bills = h > 2.05, first = Q() * 10 | 0; for (let i = 0; i < n; i++) { const u = (i + .5) / n * w - w / 2, y1 = bills ? 2 : h - .25, y0 = bills ? .3 : .35, q = bills ? .425 : .6; tr.box(F, u - q - .04, u + q + .04, y0 - .04, y1 + .04, 0, .035, 0x23262a, PAINT); tr.face(F, u - q, u + q, y0, y1, .04, tint, 21, 0, art.at('door', bills ? 6 + (first + i) % 10 : 4)); }
  }

  for (const { b, d, rings } of all) {
    const main = d, { R, old } = d, y1 = b.y1, single = !b.k && y1 - b.g < d.gfH + 2.9 && d.kind < 8, special = d.kind >= 8 && d.kind <= 10, flatTop = y1 + d.par, stone = d.trimHex, blank = b.style === 'blank' || b.style === 'pit';
    // the first floor starts where the busiest street needs it
    let gfTop = b.g + d.gfH; if (!b.k) { let m = null, mv = 0; for (const S of rings) for (const s of S) if (s.street) { const v = s.L * (1 + 3 * s.shops.length); if (v > mv) { mv = v; m = s; } } if (m) gfTop = Math.max(m.ga, m.gb) + d.gfH; }
    if (single) gfTop = Math.max(y1 - .55, b.g + 2.6); if (gfTop > y1 - .4) gfTop = y1 - .4; if (b.k) gfTop = b.y0;
    const span = y1 - (d.kind >= 5 && d.kind <= 11 ? .15 : d.band) - gfTop, plain = blank || span < 2.3, nS = plain ? 1 : Math.max(1, Math.round(span / b.f)), fh = plain ? 3.5 : span / nS;
    for (const S of rings) {
      // runs: neighbouring pieces that read as one wall share one row of windows
      const joins = (a, c) => special ? a.cov === c.cov : a.cov === c.cov && a.street === c.street && !c.cut && a.nx * c.nx + a.nz * c.nz > (a.L < 4.5 && c.L < 4.5 ? .88 : .985); let st = S.findIndex((s, i) => !joins(S[(i + S.length - 1) % S.length], s)); const loop = st < 0; if (loop) st = 0;
      const runs = []; let far = 0; for (let i = 0; i < S.length; i++) { const s = S[(st + i) % S.length], j = i && joins(S[(st + i - 1) % S.length], s); if (j && !(old && far > 24 && s.street)) runs.at(-1).push(s); else { runs.push([s]); s.cut = s.cut || j; far = 0; } far += s.L; }
      let plot = 0;
      for (const run of runs) {
        const d = main.plot(run[0].cut ? ++plot : plot = 0), id = d.id; run.d = d;
        const L = run.reduce((a, s) => a + s.L, 0), f = run[0], curved = run.length > 2, { cov, street } = f, hiG = run.reduce((a, s) => Math.max(a, s.ga, s.gb), -99), rs = R(), mid = run[run.length >> 1], mx = (mid.ax + mid.bx) / 2, mz = (mid.az + mid.bz) / 2; let D = 60, Hop = b.g + 9;
        for (let t = 2; t < 60; t += 2) { const o = over(mx + mid.nx * t, mz + mid.nz * t); if (o > hiG + 3) { D = t; Hop = Math.max(o, over(mx + mid.nx * (t + 3), mz + mid.nz * (t + 3)), over(mx + mid.nx * (t + 7), mz + mid.nz * (t + 7))); break; } }
        const Y = [D, Hop, 0, rs]; let up = 0; if (!b.k && !cov && !single && !special) { while (gfTop + up * fh - hiG < 3.1 && nS - up > 1) up++; while (up > -4 && gfTop + (up - 1) * fh - hiG > 3.75) up--; } const line = gfTop + up * fh, n = nS - up;
        const mg = Math.min(d.kind === 11 ? 0 : .42 + (d.quoin ? .16 : 0) + (d.pil ? .12 : 0), L * .15), count = L - 2 * mg < (d.kind === 5 ? 1.2 : 1.55) ? 0 : Math.max(1, Math.round((L - 2 * mg) / d.bay)), bay = count ? (L - 2 * mg) / count : 0;
        const av = (a, c) => { if (!curved || !c || a.nx * c.nx + a.nz * c.nz < .87) return [a.nx, a.nz]; const l = Math.hypot(a.nx + c.nx, a.nz + c.nz); return [(a.nx + c.nx) / l, (a.nz + c.nz) / l]; };
        let s0 = 0; const ends = run.map((s, i) => { const u = L - s0, na = av(s, run[i - 1] || (loop && run.at(-1))), nb = av(s, run[i + 1] || (loop && run[0])); s0 += s.L; return { s, r: { x: s.ax, z: s.az, u, g: s.ga, nx: na[0], nz: na[1] }, l: { x: s.bx, z: s.bz, u: L - s0, g: s.gb, nx: nb[0], nz: nb[1] } }; });
        run.info = { L, bay, count, line, n, fh, street, mg };
        for (const { s, l, r } of ends) {
          const lo = cov ? Math.max(b.y0, s.h - .4) : b.y0; if (lo > b.y0) wall(l, r, b.y0, Math.min(lo, flatTop), line, [L, 0, fh, 0], Y, id); if (lo > flatTop) continue;   // the neighbour seldom touches exactly: without the plain wall behind it you see daylight through the crack
          if (cov) { const win = !plain && !special && y1 - s.h > 5 && (!old || s.L < 3.9 || h01(b.r * 77 + s.ax) < .55); wall(l, r, lo, flatTop, line, [L, win ? bay : 0, fh, (win ? 1 : 0) + 16 * n], Y, id);
            const free = y1 - Math.max(s.h, b.y0); if (!win && !special && free > 3.6 && s.L > 3.9 && h01(b.r * 31 + s.az) < .8) {   // a blank gable over the neighbour's roof is where the painted adverts were
              const w = Math.min(s.L - .8, (free - .9) * 2.2, 11), h = Math.min(w / 2, free - .9), m = { x: (s.ax + s.bx) / 2, z: (s.az + s.bz) / 2 }, y = Math.max(s.h, b.y0) + (free - h) * .6, tr = tile(m.x, m.z).trim, v = h01(s.ax + s.az * 3.1); tr.g = b.g; if (w > 2.9) mural(tr, frameOf(s, m, y), -w / 2, w / 2, 0, h, art, v * (old ? 4 : MURALS) | 0, ...(d.lay < 0 ? [d.tint, 255] : [d.tint, d.lay]), old ? 'ghost' : 'mural');
            } continue; }
          if (special && !plain) { bulge(d, s, l, r, line, flatTop, L, fh, n, Y, id, S); if (!b.k) floor0(s, l, r, line); continue; }
          if (b.k || blank || line - Math.min(s.ga, s.gb) < 1.6) { wall(l, r, lo, flatTop, line, [L, plain ? 0 : bay, fh, (plain ? 0 : 1) + 16 * n], Y, id); if (street && !blank && (plain || single)) lowWall(d, s, .25, s.L - .25, flatTop - .1, rng(Math.abs(s.ax * 131 + s.az * 97 + 7) | 0)); continue; }
          if (!single) wall(l, r, line, flatTop, line, [L, bay, fh, 1 + 16 * n], Y, id); else if (flatTop > line) wall(l, r, line, flatTop, line, [L, 0, fh, 0], Y, id);
          floor0(s, l, r, line);
        }
        // ground floor: shops, and doors and windows in what is left
        function floor0(s, l, r, line) {
          const pt = t => { const k = t / s.L, x = s.ax + (s.bx - s.ax) * k, z = s.az + (s.bz - s.az) * k; return { x, z, g: t < .01 ? s.ga : t > s.L - .01 ? s.gb : pave(x + s.nx, z + s.nz), nx: r.nx + (l.nx - r.nx) * k, nz: r.nz + (l.nz - r.nz) * k, t }; };
          const strip = (a, z, type, bays) => {
            const w = z - a, k = Math.max(1, Math.ceil(w / 6)), whole = bays && run.length > 1, g0 = whole ? (f.ga + run.at(-1).gb) / 2 : (pt(a).g + pt(z).g) / 2, c = Math.max(1, Math.round((w - .5) / (type === 3 ? 3.4 : d.bay))), bb = whole ? bay : !type || w < 1.7 ? 0 : bays && type !== 3 ? bay : (w - .5) / c, X = [whole ? L : w, bb, clamp(line - g0, 2.6, 9), type], Q = [D, Hop, 0, whole ? rs : h01(rs + a * 7.7)];
            for (let i = 0; i < k; i++) { const A = pt(a + w * i / k), Z = pt(a + w * (i + 1) / k); A.u = (whole ? r.u : z) - A.t; Z.u = (whole ? r.u : z) - Z.t; wall(Z, A, b.y0, line, line, X, Q, id); }
          };
          const shops = s.shops.sort((a, c) => a.t - c.t), base = d.kind >= 8 && d.kind <= 10 ? 3 : !street ? 4 : d.gf, tall = line - Math.max(s.ga, s.gb), lane = D < NARROW, Q = rng(Math.abs(s.ax * 131 + s.az * 97 + 7) | 0); s.line = line; s.proud = !old && !single ? d.kind === 3 ? .25 : d.kind === 5 ? .35 : d.ledge : 0;
          // solid wall with doors, shutters, pipes and posters, or one big painting
          const quiet = (a, z) => {
            strip(a, z, 0); const w = z - a, A = pt(a), Z = pt(z), m = pt((a + z) / 2), gy = Math.max(m.g, A.g - .3, Z.g - .3), F = frameOf(s, m, gy), tr = tile(m.x, m.z).trim, h = line - gy - (old ? .4 : d.ledge ? .4 : .1), [tint, code] = skin(d); tr.g = gy;
            if (w > 5.2 && h > 2.9 && Q() < (d.gf === 4 ? .6 : .3)) { const k = Math.min(w - .3, h * 2.4); mural(tr, F, -k / 2, k / 2, .12, h, art, Q() * MURALS | 0, tint, code < 7 ? code : 255); } else service(tr, F, w, Q, art, h, tint, code, lane || d.gf === 4);
          };
          // where the pavement climbs up a low podium there is no height for a window: paint it, or give it grilles and posters
          const low = (a, z) => { strip(a, z, 0); lowWall(d, s, a, z, line, Q); };
          // modern walls: one unit after another with a pier between them, the building's own entrance among them
          const plan = (a, z) => {
            let at = a, last = shops.length ? 'unit' : ''; const end = z - .35, near = [a < .05, z > s.L - .05]; if (near[0]) at += .35; if (at > a) strip(a, at, 0);
            while (end - at > 3.3) {
              const rest = end - at, w = rest < 6.6 ? rest : rest < 10.5 ? rest * (.42 + .16 * Q()) : 4.4 + Q() * (lane ? 2.6 : 4), z1 = at + w, v = Q(), hush = d.gf === 4 ? .8 : lane ? .3 : .1, ps = [pt(at), pt((at + z1) / 2), pt(z1)], g1 = Math.max(...ps.map(p => p.g)), steep = g1 - Math.min(...ps.map(p => p.g)) > .9;
              if (!ps.every(p => W.surface(p.x + s.nx * 1.7, p.z + s.nz * 1.7) > 0)) { strip(at, z1, 4); last = ''; }   // nobody opens a shop on a grass bank
              else if (line - g1 < 3.05 + (d.ledge ? .3 : 0)) low(at, z1); else if (steep || v < hush && last !== 'quiet' && !(near[0] && at < 1)) { quiet(at, z1); last = 'quiet'; }
              else { const lobby = !main.lobby && w > 4 && (last || s.L < 12); if (lobby) main.lobby = 1; const bags = lane ? LANE : HIGH; grand(d, s, at, z1, lobby ? LOBBY : bags[Q() * bags.length | 0], Q() * 998 | 0, pt, line, lobby ? 1.1 : Q() < .3 ? .75 : .26, Q); last = 'unit'; }
              at = z1; const p = Math.min(.3 + Q() * .25, end - at); if (p > .05) { strip(at, at + p, 0); at += p; }
            }
            if (z - at > .02) strip(at, z, 0);
          };
          const modern = !old && street && base !== 0 && !(d.kind >= 8 && d.kind <= 10) && line - Math.min(s.ga, s.gb) > 1.7;
          if (base === 4 && old && D > 16 && s.L > 3.4 && s.L < 14 && line - s.gb > 3.6 && tall > 3.4 && Q() < .75) {   // the flank of a house beside an open yard: somebody sold it for an advert
            strip(0, s.L, 0); const w = Math.min(s.L - .6, (tall - 1.4) * 2, 8), m = pt(s.L / 2), tr = tile(m.x, m.z).trim; tr.g = m.g; mural(tr, frameOf(s, m, m.g), -w / 2, w / 2, tall - .5 - w / 2, tall - .5, art, Q() * 4 | 0, d.tint, d.lay, 'ghost'); return;
          }
          if (d.quiet) { strip(0, s.L, base, true); return; }
          if (!shops.length && modern && s.L > 4.2) { plan(0, s.L); return; }
          let sparse = false; if (!shops.length && old && street && lane && tall > 3.3 && s.L > 5.6 && Q() < (d.st === 'stone' ? .42 : .75)) {   // a share of the old walls in lanes have been let to somebody
            sparse = true; const n = Math.max(1, Math.min(3, Math.round(s.L / 9 * (.6 + Q() * .7)))), cell = s.L / n; for (let i = 0; i < n; i++) { const w = Math.min(cell - .9, 3.7 + Q() * 1.9); if (w > 3) shops.push({ t: cell * (i + .5) + (Q() - .5) * (cell - w - .8), w, kind: LANE[Q() * LANE.length | 0], seed: Q() * 998 | 0 }); }
          }
          const rest = (a, z) => { const w = z - a; if (w <= 2.2) strip(a, z, 0); else if (modern && w > 4) plan(a, z); else if (old && street && lane && w > 3.2 && tall > 3 && Q() < .4) quiet(a, z); else strip(a, z, base); };
          if (!shops.length || tall < 3.2 && !modern) { if (old && street && lane && tall > 3 && s.L > 5.6 && s.L < 13 && Q() < .5) quiet(0, s.L); else strip(0, s.L, base, true); return; }
          // widen shops until they meet, and let more of them fill the gaps: these are shopping streets
          let list = shops.map(o => ({ a: o.t - o.w / 2, z: o.t + o.w / 2, ...o })); for (let i = 0; i + 1 < list.length; i++) if (list[i].z > list[i + 1].a) list[i].z = list[i + 1].a = (list[i].z + list[i + 1].a) / 2; list = list.filter(o => o.z - o.a > 2.2);
          const full = [], end = s.L - .3; let at = .3; for (let i = 0; i <= list.length; i++) {
            const nx = list[i], gap = (nx ? nx.a : end) - at, pv = full.at(-1); if (sparse || gap > 4.2 && modern) { /* left for rest() */ } else if (gap > 3.4) { const k = Math.max(1, Math.round(gap / 6.2)); for (let j = 0; j < k; j++) if (old || R() < .75) full.push({ a: at + gap * j / k, z: at + gap * (j + 1) / k, kind: anyKind(R()), seed: R() * 998 | 0 }); }
            else if (gap > 0) { if (pv && nx) { pv.z += gap / 2; nx.a -= gap / 2; } else if (nx) nx.a = at; else if (pv) pv.z = end; } if (nx) { full.push(nx); at = nx.z; }
          }
          let c = 0; for (const o of full) { if (o.a - c > .05) rest(c, o.a); shop(s, o, pt, line); c = o.z; } if (s.L - c > .05) rest(c, s.L);
        }
        function grand(d, s, a, z, kind, seed, pt, line, rec, Q) {
          const w = z - a, m = pt((a + z) / 2), A = pt(a), Z = pt(z), gy = Math.max(m.g, A.g - .3, Z.g - .3), top = line - gy - (d.ledge ? .34 : .06), hi = clamp(top - .3 - Q() * .36, 2.55, 4.1), look = shopLook(kind, seed, atlas, false, nearest(m.x, m.z), hi), tr = tile(m.x, m.z).trim, row = rows.length;
          called(look.sign.name, m.x, m.z); fronts.push({ x: m.x, z: m.z, nx: s.nx, nz: s.nz, w, kind, door: look.row[12] * (w / 2 - 1.07) }); rows.push(look.row); tr.g = gy; grandfront(tr, frameOf(s, m, gy), w, look, gy - Z.g, gy - A.g, rec, top, skin(d)); A.u = w; Z.u = 0; wall(Z, A, gy + hi, line, line, [w, 0, 3, 0], Y, id);
          for (const q of [A, Z]) { q.x -= s.nx * rec; q.z -= s.nz * rec; q.nx = s.nx; q.nz = s.nz; } wall(Z, A, Math.min(A.g, Z.g) - .3, gy + hi, gy, [w, w, 3, 5], [D, Hop, 0, h01(seed)], row);
        }
        function shop(s, o, pt, line) {
          const w = o.z - o.a, m = pt((o.a + o.z) / 2), A = pt(o.a), Z = pt(o.z), gy = Math.max(m.g, A.g - .45, Z.g - .45), look = shopLook(o.kind, o.seed, atlas, old, nearest(m.x, m.z)), F = { x: m.x, y: gy, z: m.z, rx: s.nz, rz: -s.nx, nx: s.nx, nz: s.nz }, tr = tile(m.x, m.z).trim, row = rows.length; called(look.sign.name, m.x, m.z); fronts.push({ x: m.x, z: m.z, nx: s.nx, nz: s.nz, w, kind: o.kind, door: look.row[12] * (w / 2 - .72) }); rows.push(look.row); tr.g = gy;
          shopfront(tr, F, w, look, gy - Z.g, gy - A.g); A.u = w; Z.u = 0; wall(Z, A, gy + 2.9, Math.max(line, gy + 2.95), line, [w, 0, 3, 0], Y, id);
          for (const q of [A, Z]) { q.x += s.nx * .1; q.z += s.nz * .1; q.nx = s.nx; q.nz = s.nz; } wall(Z, A, Math.min(A.g, Z.g) - .3, gy + 2.96, gy, [w, w, 3, 5], [D, Hop, 0, h01(o.seed)], row);
        }
      }
      // ---- mouldings, parapets, things on the walls
      if (b.style === 'blank') continue;
      if (old) { const k = d.cornice; sweep(S, [[0, -.62 * k], [.07 * k, -.6 * k], [.08 * k, -.36 * k], [.2 * k, -.3 * k], [.36 * k, -.12 * k], [.4 * k, -.1 * k], [.4 * k, .03 * k], [0, .1 * k]], y1, stone, STONE, s => !s.cov && s.L > .05, [[0, -.5 * k], [.4 * k, -.1 * k], [.4 * k, .03 * k], [0, .1 * k]]);
        if (!b.k && !single && d.string) for (const run of runs) if (run.info.street) { const q = new Set(run); sweep(S, [[0, -.3], [.06, -.27], [.08, -.12], [.17, -.05], [.17, .03], [0, .08]], run.info.line, stone, STONE, s => q.has(s)); } }
      if (!old && !b.k && !single && !special && d.ledge) for (const run of runs) if (run.info.street) { const q = new Set(run), o = d.ledge; sweep(S, [[0, -.34], [o, -.34], [o, -.08], [0, -.02]], run.info.line, shade(d.trimHex, .82), PANEL, s => q.has(s)); }
      if (!old && !special && !ctx.phone) for (const run of runs) if (run.info.count && run.length < 3 && !run[0].cov) dressNew(run.d, run, run.info, y1);
      if (!b.k) for (const run of runs) { const s = run[0]; if (s.street && old && s.L > 4 && h01(s.ax * 3 + s.az) < .6) { const tr = tile(s.ax, s.az).trim, u = .22, m = { x: s.ax + (s.bx - s.ax) * u / s.L, z: s.az + (s.bz - s.az) * u / s.L }; tr.g = s.ga; pipe(tr, frameOf(s, m, s.ga), 0, -.1, y1 - s.ga - .7 * d.cornice, [0x23262a, 0x2f3a34, 0x3a2a24][b.r * 3 | 0]); } }   // rainwater has to go somewhere
      const t = .28, high = y1 - b.g > 13 ? -1 : 9; sweep(S, (old ? [[0, -.12], [.05, -.1], [.05, .02], [-t - .04, .05], [-t, -d.par]] : [[.02, -.05], [.02, .02], [-t, .03], [-t, -d.par]]).slice(0, high), flatTop, old ? stone : shade(d.tint, .9), old ? STONE : PANEL, s => !s.cov || s.h < y1 - .5);
      if (old) for (const run of runs) if (run.info.count && run.length < 3 && run.info.street) dress(run.d, run, run.info, y1, flatTop, run.d.id);
    }
    roof(b, d, rings);
  }

  // Selfridges swells between pavement and roof; the station's steel ripples; the Library's boxes stay flat
  function bulge(d, s, l, r, line, yt, L, fh, n, Y, id, ring) {
    const disc = d.kind === 8, flat = d.kind === 9, nu = flat ? 1 : Math.max(1, Math.ceil(s.L / 1.8)), H = yt - line, nv = flat ? 1 : Math.max(1, Math.ceil(H / 1.8)), i = ring.indexOf(s), mit = a => { if (a.cov) return [s.nx, s.nz, 0]; const c = 1 + a.nx * s.nx + a.nz * s.nz; return c < .5 ? [s.nx, s.nz, 1] : [(a.nx + s.nx) / c, (a.nz + s.nz) / c, 1]; }, A = mit(ring[(i + ring.length - 1) % ring.length]), Z = mit(ring[(i + 1) % ring.length]);
    const out = (x, z, v) => { const k = clamp(v / H, 0, 1); return flat ? 0 : disc ? 2.1 * Math.max(Math.sin(Math.PI * k), 0) ** .7 : Math.sin(Math.PI * k) * (.7 + .75 * Math.sin(x * .13 + z * .09 + k * 3) + .35 * Math.sin(x * .05 - z * .23 - k * 5)); };
    const P = (t, k) => {
      const foot = Math.min(line, s.ga + (s.gb - s.ga) * t + d.gfH), y = foot + (yt - foot) * k, x = s.ax + (s.bx - s.ax) * t, z = s.az + (s.bz - s.az) * t, tp = Math.min(1, A[2] ? 1 : t * s.L / 5, Z[2] ? 1 : (1 - t) * s.L / 5), o = out(x, z, y - line) * tp + (foot < line - .1 ? .07 : 0), e = .4, dv = (out(x, z, y - line + e) - out(x, z, y - line - e)) / (2 * e) * tp, du = (out(x + s.nz * e, z - s.nx * e, y - line) - out(x - s.nz * e, z + s.nx * e, y - line)) / (2 * e) * tp, bx = A[0] + (Z[0] - A[0]) * t, bz = A[1] + (Z[1] - A[1]) * t;
      const nx = r.nx + (l.nx - r.nx) * t - s.nz * du, nz = r.nz + (l.nz - r.nz) * t + s.nx * du, q = 1 / Math.hypot(nx, dv, nz); return { x: x + bx * o, z: z + bz * o, y, u: r.u + (l.u - r.u) * t, g: s.ga + (s.gb - s.ga) * t, nx: nx * q, ny: -dv * q, nz: nz * q };
    };
    const X = [L, 3, fh, 1 + 16 * n]; for (let a = 0; a < nu; a++) for (let v = 0; v < nv; v++) { const y0 = v / nv, y2 = (v + 1) / nv, c = [P((a + 1) / nu, y0), P(a / nu, y0), P(a / nu, y2), P((a + 1) / nu, y2)], q = tile(c[0].x, c[0].z).wall; q.room(); for (const p of c) vtx(q, p, p.y, line, X, Y, id); }
  }

  // modern upper floors: fins, ribs, sunshades and balconies that really stand out of the wall
  function dressNew(d, run, q, y1) {
    const s = run.reduce((a, c) => c.L > a.L ? c : a); if (s.L < 4 || s.L < q.L * .9) return; const x = (s.ax + s.bx) / 2, z = (s.az + s.bz) / 2, tr = tile(x, z).trim, F = { x, y: q.line, z, rx: s.nz, rz: -s.nx, nx: s.nx, nz: s.nz }, off = -s.L / 2 + q.mg, H = q.fh * q.n, floors = Math.min(q.n, 8), dark = shade(d.frame, .9), v = h01(d.row[20] * 41.7); tr.g = s.ga;
    if (d.kind === 5 && v < .62) for (let i = 0; i <= q.count; i++) { const u = clamp(off + i * q.bay, -s.L / 2 + .05, s.L / 2 - .05); tr.box(F, u - .035, u + .035, .1, H, 0, v < .3 ? .34 : .16, v < .3 ? d.tint : dark, 14, 'flr'); }
    else if (d.kind === 3) for (let i = 0; i <= q.count; i++) { const u = off + i * q.bay, r = d.a3[0]; if (u - r < -s.L / 2 || u + r > s.L / 2) continue; tr.box(F, u - r, u + r, .02, H, 0, .24, ...skin(d), 'flr'); }
    else if (d.kind === 1 || d.kind === 2 || d.kind === 5) for (let f = 0; f < floors; f++) { const y = f * q.fh + (d.kind === 5 ? d.a3[2] : d.a3[1]) * q.fh; tr.box(F, -s.L / 2 + .3, s.L / 2 - .3, y - .07, y, 0, d.kind === 5 ? .5 : .13, d.kind === 5 ? dark : shade(d.trimHex, 1.05), d.kind === 5 ? 14 : 5, 'flrt'); }
    else if (d.kind === 4 && d.row[14] < 1.5 && !d.flat) { const w = q.bay * .5 - d.a3[0], out = v < .5 ? .95 : .14; for (let f = 0; f < floors; f++) for (let i = 0; i < q.count; i++) { if (h01(i * 3.7 + (v < .7 ? 0 : f * 1.9) + v * 50) > .45) continue; const u = off + (i + .5) * q.bay, y = f * q.fh + .1 * q.fh, a = u - w - .06, e = u + w + .06; if (out > .5) tr.box(F, a, e, y - .16, y - .02, 0, out, 0xb9bab6, 5, 'flrtb'); tr.box(F, a, e, y + 1.02, y + 1.07, out - .05, out, dark, 14, 'ft'); if (out > .5) for (const [p, k] of [[a, -1], [e, 1]]) { tr.side(F, p, k, y, y + 1.05, 0, out, dark, 14); tr.side(F, p, -k, y, y + 1.05, 0, out, dark, 14); } if (out > .5 && v < .25) tr.face(F, a, e, y, y + 1.02, out - .01, dark, 14); else for (let j = 0; j < 5; j++) tr.face(F, a, e, y + .06 + j * .19, y + .1 + j * .19, out - .01, dark, 14); } }
  }

  // giant pilasters, bays that stand out over the pavement, gables
  function dress(d, run, q, y1, yt, id) {
    const s = run.reduce((a, c) => c.L > a.L ? c : a), { R } = d; if (s.L < 5 || s.L < q.L * .9) return; const x = (s.ax + s.bx) / 2, z = (s.az + s.bz) / 2, tr = tile(x, z).trim, F = { x, y: q.line, z, rx: s.nz, rz: -s.nx, nx: s.nx, nz: s.nz }, off = -s.L / 2 + q.mg, k = d.cornice, col = d.trimHex, h = y1 - q.line - .6 * k; tr.g = s.ga;
    if (d.pil && h > 5) { const w = Math.min(.46, q.bay - 2 * Math.min(d.a3[0], q.bay * .5 - .24) - .5); if (w > .24) for (let i = 0; i <= q.count; i += d.pil) { const u = off + i * q.bay; if (u - w / 2 < -s.L / 2 || u + w / 2 > s.L / 2) continue; tr.box(F, u - w / 2, u + w / 2, .55, h - .5, 0, .13, col, STONE, 'flr'); tr.box(F, u - w / 2 - .07, u + w / 2 + .07, .08, .55, 0, .2, col, STONE); tr.box(F, u - w / 2 - .06, u + w / 2 + .06, h - .5, h - .12, 0, .2, col, STONE, 'flr'); tr.box(F, u - w / 2 - .12, u + w / 2 + .12, h - .12, h, 0, .26, col, STONE, 'flr'); } }
    if (d.oriel && q.count >= 3 && q.n >= 2) {
      const step = q.count > 6 ? 3 : 2, w = Math.min(q.bay * .94, 2.9), dp = .75, c = Math.min(.55, w * .24), nn = q.n > 2 ? q.n - 1 : q.n, top = q.fh * nn - (q.n > 2 ? 0 : .4);
      for (let i = q.count % 2 ? 1 : 0; i < q.count; i += step) {
        const u = off + (i + .5) * q.bay, P = [[u - w / 2, 0], [u - w / 2 + c, dp], [u + w / 2 - c, dp], [u + w / 2, 0]];
        for (let j = 0; j < 3; j++) { const A = P[j], Z = P[j + 1], l = Math.hypot(Z[0] - A[0], Z[1] - A[1]), nu = -(Z[1] - A[1]) / l, nd = (Z[0] - A[0]) / l, e = (p, v) => ({ x: F.x + F.rx * p[0] + F.nx * p[1], z: F.z + F.rz * p[0] + F.nz * p[1], g: s.ga, nx: F.rx * nu + F.nx * nd, nz: F.rz * nu + F.nz * nd, u: v }); wall(e(A, 0), e(Z, l), q.line, q.line + top, q.line, [l, l, q.fh, 1 + 16 * nn], [14, s.ga + 15, 0, h01(i + u)], id); }
        const lid = (h0, o0, h1, o1, cc, code) => { const E = (o, y) => P.map(([a, e]) => [a + Math.sign(a - u) * o, y, e ? e + o : 0]), a = E(o0, h0), t = E(o1, h1); for (let j = 0; j < 3; j++) tr.quad(F, a[j], a[j + 1], t[j + 1], t[j], cc, code); return t; };
        lid(-.55, -.42, -.12, .02, col, STONE); lid(-.12, .02, 0, .06, col, STONE); lid(0, .06, .03, 0, col, STONE); lid(top - .16, .02, top, .12, col, STONE); lid(top, .12, top + .08, .12, col, STONE); const t = lid(top + .08, .12, top + .5, -.45, 0x6a7076, LEAD); tr.quad(F, t[0], t[1], t[2], t[3], 0x6a7076, LEAD);
      }
    }
    if (d.gable && q.L > 6.5) {
      const wide = clamp(q.bay * (q.bay > 3.2 ? 1 : 2), 3, 5.5), rise = d.st === 'stone' ? wide * .24 : wide * (.62 + .25 * R()), many = q.L > 22 ? 2 : 1, th = .35, bk = d.st === 'brick' ? d.tint : d.trimHex, lay = d.st === 'brick' ? d.lay : STONE, base = yt - F.y - .1;
      const st = d.st === 'stone' || d.gable === 1 ? [[.5, 0], [.5, .06], [0, 1]] : d.gable === 2 ? [[.5, 0], [.5, .3], [.36, .3], [.36, .62], [.2, .62], [.2, .9], [0, .9]] : [[.5, 0], [.47, .28], [.36, .42], [.31, .6], [.22, .8], [.1, .95], [0, 1]];
      for (let m = 0; m < many; m++) {
        const u = many > 1 ? (m ? 1 : -1) * q.L * .27 : 0, pts = [...st.map(([a, e]) => [u - a * wide, base + e * rise]), ...st.slice(0, -1).reverse().map(([a, e]) => [u + a * wide, base + e * rise])];
        for (let j = 0; j + 1 < pts.length; j++) { const [a, ya] = pts[j], [e, ye] = pts[j + 1], l = Math.hypot(e - a, ye - ya) || 1, ox = -(ye - ya) / l * .1, oy = (e - a) / l * .1; if (e - a > .001) { tr.quad(F, [a, base, .02], [e, base, .02], [e, ye, .02], [a, ya, .02], bk, lay); tr.quad(F, [e, base, -th], [a, base, -th], [a, ya, -th], [e, ye, -th], bk, lay); } tr.quad(F, [a + ox, ya + oy, .14], [e + ox, ye + oy, .14], [e + ox, ye + oy, -th], [a + ox, ya + oy, -th], col, STONE); tr.quad(F, [a, ya, .14], [e, ye, .14], [e + ox, ye + oy, .14], [a + ox, ya + oy, .14], col, STONE); tr.quad(F, [a, ya, .02], [e, ye, .02], [e, ye, .14], [a, ya, .14], col, STONE); }
        tr.box(F, u - .12, u + .12, base + rise * .9, base + rise + .75, -.25, .02, col, STONE, 'flrtk');
        if (rise > 2) { const r = Math.min(.42, wide * .12), y = base + rise * .42, at = (a, q2, dd) => [u + Math.cos(a) * q2, y + Math.sin(a) * q2, dd]; for (let j = 0; j < 12; j++) { const a = j / 12 * 6.283, e = (j + 1) / 12 * 6.283; tr.quad(F, at(a, r, .05), at(e, r, .05), [u, y, .05], [u, y, .05], 0x1a1f24, PAINT); tr.quad(F, at(a, r + .14, .07), at(e, r + .14, .07), at(e, r, .07), at(a, r, .07), col, STONE); } }
      }
    }
  }

  function chimney(tr, x, z, nx, nz, y, h, w, col, code, R) {
    const F = { x, y, z, rx: nz, rz: -nx, nx, nz }; tr.box(F, -w / 2, w / 2, -2, h, -.38, .38, col, code, 'flrk'); tr.box(F, -w / 2 - .07, w / 2 + .07, h, h + .16, -.45, .45, 0xb8ab90, STONE, 'flrkt'); tr.box(F, -w / 2 - .05, w / 2 + .05, h * .62, h * .62 + .12, -.43, .43, col, code, 'flrkt');
    const n = Math.max(2, Math.round(w / .42)); for (let i = 0; i < n; i++) { const u = (i + .5) / n * w - w / 2, r = .13, t = .5 + .25 * R(), c = R() < .75 ? 0xa8623f : 0xc2a878; for (let j = 0; j < 6; j++) { const a = j / 6 * 6.283, e = (j + 1) / 6 * 6.283; tr.quad(F, [u + Math.sin(a) * r, h + .16, Math.cos(a) * r], [u + Math.sin(e) * r, h + .16, Math.cos(e) * r], [u + Math.sin(e) * r * .8, h + .16 + t, Math.cos(e) * r * .8], [u + Math.sin(a) * r * .8, h + .16 + t, Math.cos(a) * r * .8], c, STONE); } }
  }
  function cap(tr, poly, holes, y, col, code, down = false) {
    const V = [...poly, ...holes.flat()]; for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(poly, holes)) { const A = V[a]; let Q = V[b], E = V[c]; if ((Q.y - A.y) * (E.x - A.x) - (Q.x - A.x) * (E.y - A.y) < 0 !== down) [Q, E] = [E, Q]; const e = [E.x, y, E.y]; tr.world([A.x, y, A.y], [Q.x, y, Q.y], e, e, col, code); }
  }
  function roof(b, d, rings) {
    const V = []; let o = 0; for (const n of b.n) { const r = []; for (let j = 0; j < n; j++) r.push(new THREE.Vector2(b.p[(o + j) * 2], b.p[(o + j) * 2 + 1])); V.push(r); o += n; }
    const { R, old } = d, O = V[0], cx = O.reduce((a, p) => a + p.x, 0) / O.length, cz = O.reduce((a, p) => a + p.y, 0) / O.length, tr = tile(clamp(cx, x0, x0 + ww - 1), clamp(cz, z0, z0 + hh - 1)).trim; tr.g = b.g; if (b.style === 'blank' || b.style === 'pit') { cap(tr, O, V.slice(1), b.y1, 0xb5ada0, 5); return; }
    const slate = [0x5a6068, 0x565a60, 0x6a6a6c, 0x625a58][(R() * 4) | 0]; let pitched = false;
    if (b.m && V.length === 1) pitched = slopes(b, d, O.filter((p, i) => { const a = O[(i + O.length - 1) % O.length], c = O[(i + 1) % O.length], l = Math.hypot(c.x - a.x, c.y - a.y) || 1; return Math.abs((p.x - a.x) * (c.y - a.y) - (p.y - a.y) * (c.x - a.x)) / l > .22; }), slate, tr);
    if (!pitched) cap(tr, O, V.slice(1), b.y1, old ? 0x5d5c5a : [0x6e6d6a, 0x8a8880, 0x5a5a5c][(R() * 3) | 0], FELT);
    if (!pitched && sizeOf(O) > 90 && !['discs', 'library', 'mirror', 'rotunda', 'carpark'].includes(b.style)) clutter(b, d, O, cx, cz);
    if (b.k && (b.style === 'library' || b.y0 - b.g < 26 && b.style === 'glass')) cap(tr, O, [], b.y0, 0x4a4c50, PANEL, true);      // the Library's boxes overhang
    const S = rings[0]; if (!S) return; const area = Math.abs(O.reduce((a, p, i) => { const q = O[(i + 1) % O.length]; return a + p.x * q.y - q.x * p.y; }, 0)) / 2;
    if (old && !d.bare && b.y1 - b.g < 32) { let k = 0; for (const s of S) if (s.L > 3.5 && k < 3 && (s.cov || !s.street) && R() < .5) { const t = .25 + R() * .5, x = s.ax + (s.bx - s.ax) * t - s.nx * .75, z = s.az + (s.bz - s.az) * t - s.nz * .75, tl = tile(x, z).trim; tl.g = b.g; chimney(tl, x, z, s.nx, s.nz, b.y1, (pitched ? b.m : .6) + 1.5 + R() * 1.2, .9 + R() * 1.5, d.st === 'brick' ? d.tint : 0x84503e, 1, R); k++; } }
    if (!old && area > 160 && b.style !== 'discs' && b.style !== 'library') {             // lift houses and air handling
      const k = Math.min(6, 1 + area / 500 | 0), ex = S.reduce((a, s) => s.L > a.L ? s : a);
      for (let i = 0, tries = 0; i < k && tries < 40; tries++) { const p = O[(R() * O.length) | 0], t = .25 + .6 * R(), x = p.x + (cx - p.x) * t, z = p.y + (cz - p.y) * t, w = 1.4 + R() * 3, l = 1.2 + R() * 2; if (![[w, l], [-w, l], [w, -l], [-w, -l], [0, 0]].every(([a, c]) => Math.abs(over(x + ex.nz * a + ex.nx * c, z - ex.nx * a + ex.nz * c) - b.y1) < .3)) continue; i++; const tl = tile(x, z).trim; tl.g = b.g; tl.box({ x, y: b.y1, z, rx: ex.nz, rz: -ex.nx, nx: ex.nx, nz: ex.nz }, -w, w, 0, i === 1 ? 2.8 : 1 + R() * 1.3, -l, l, i === 1 ? shade(d.tint, .8) : 0x9a9d9e, i === 1 ? PANEL : LEAD, 'flrkt'); }
    }
  }
  function sizeOf(O) { return Math.abs(O.reduce((a, p, i) => { const q = O[(i + 1) % O.length]; return a + p.x * q.y - q.x * p.y; }, 0)) / 2; }
  /** What stands on a flat roof: rooflights, extract units, ducts, solar panels, squared up with the longest side. */
  function clutter(b, d, O, cx, cz) {
    const R = rng(b.r * 7919 + 5), A = sizeOf(O); let long = 0, rx = 1, rz = 0; O.forEach((p, i) => { const q = O[(i + 1) % O.length], l = Math.hypot(q.x - p.x, q.y - p.y); if (l > long) { long = l; rx = (q.x - p.x) / l; rz = (q.y - p.y) / l; } });
    const nx = -rz, nz = rx, taken = [], fits = (x, z, w, l) => !taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + Math.max(w, l) + .5) && [[w, l], [-w, l], [w, -l], [-w, -l], [0, 0], [w, 0], [0, l], [-w, 0], [0, -l]].every(([a, c]) => Math.abs(over(x + rx * a * 1.15 + nx * c * 1.15, z + rz * a * 1.15 + nz * c * 1.15) - b.y1) < .3), solar = !d.old && R() < .38, n = Math.min(d.old ? 5 : 9, 1 + A / (d.old ? 110 : 150) | 0);
    for (let i = 0, t = 0; i < n && t < n * 6; t++) { const p = O[R() * O.length | 0], u = .15 + .8 * R(), x = p.x + (cx - p.x) * u + (R() - .5) * 5, z = p.y + (cz - p.y) * u + (R() - .5) * 5, k = R(), big = solar && k < .6, w = big ? 3.4 : k < .4 ? .9 : .55, l = big ? 2.4 : k < .4 ? .6 : .55; if (!fits(x, z, w, l)) continue; i++; taken.push([x, z, Math.max(w, l)]); const tr = tile(x, z).trim, F = { x, y: b.y1, z, rx, rz, nx, nz }; tr.g = b.g;
      if (big) for (const o of [-1.7, 0, 1.7]) { tr.quad(F, [-w, .16, o + .6], [w, .16, o + .6], [w, .62, o - .5], [-w, .62, o - .5], 0x16202f, 14); tr.quad(F, [w, .05, o - .52], [-w, .05, o - .52], [-w, .62, o - .5], [w, .62, o - .5], 0x8b8f92, PANEL); }
      else if (k < .4) { tr.box(F, -w, w, 0, .22, -l, l, 0xb9bab6, PANEL, 'flrk'); tr.quad(F, [-w, .22, l], [w, .22, l], [w, .42, 0], [-w, .42, 0], 0x6f8796, PAINT); tr.quad(F, [w, .22, -l], [-w, .22, -l], [-w, .42, 0], [w, .42, 0], 0x6f8796, PAINT); }                                  // rooflight
      else if (k < .72) { tr.box(F, -w, w, .12, .9 + R() * .5, -l, l, 0xb2b5b4, PANEL); tr.box(F, -w * .6, w * .6, .9, 1.45, -l * .6, l * .6, 0x3a3d3f, PANEL, 'flrkt'); }                                                                             // extract
      else { const L = 1.6 + R() * 2; if (fits(x, z, L, .4)) tr.box(F, -L, L, .25, .7, -.3, .3, 0xa4a8a8, LEAD); else tr.box(F, -.25, .25, 0, .8, -.25, .25, 0x7d7f7f, PANEL); } }
  }
  /** A slate roof: slopes over the open sides, gables against taller neighbours, dormers when it is steep. False if the outline is too awkward. */
  function slopes(b, d, P, slate, tr) {
    const n = P.length; if (n < 3) return false; const nb = i => P[(i + 1) % n], len = P.map((p, i) => Math.hypot(nb(i).x - p.x, nb(i).y - p.y)), cov = P.map((p, i) => over((p.x + nb(i).x) / 2 + (nb(i).y - p.y) / len[i] * .9, (p.y + nb(i).y) / 2 - (nb(i).x - p.x) / len[i] * .9) > b.y1 - 1.5), steep = d.st === 'stone' || d.R() < .35;
    for (let w = steep ? b.m * .5 : b.m * 1.15; w > .45; w *= .72) {
      const E = P.map((p, i) => { const dx = (nb(i).x - p.x) / len[i], dy = (nb(i).y - p.y) / len[i], g = cov[i] ? .02 : w; return { x: p.x - dy * g, y: p.y + dx * g, dx, dy }; }), I = E.map((e, i) => { const p = E[(i + n - 1) % n], c = p.dx * e.dy - p.dy * e.dx; if (Math.abs(c) < .05) return new THREE.Vector2(e.x, e.y); const t = ((e.x - p.x) * e.dy - (e.y - p.y) * e.dx) / c; return new THREE.Vector2(p.x + p.dx * t, p.y + p.dy * t); });
      if (!I.every((a, i) => { const c = I[(i + 1) % n]; return (c.x - a.x) * E[i].dx + (c.y - a.y) * E[i].dy > .15 && Math.hypot(a.x - P[i].x, a.y - P[i].y) < w * 3.2; })) continue;
      const y = b.y1 + b.m, e = b.y1 + .06; for (let i = 0; i < n; i++) {
        const p = P[i], q = nb(i), a = I[i], c = I[(i + 1) % n], l = len[i]; tr.world([q.x, e, q.y], [p.x, e, p.y], [a.x, y, a.y], [c.x, y, c.y], cov[i] ? (d.st === 'brick' ? d.tint : 0x8a5a48) : slate, cov[i] ? 1 : 6);
        if (cov[i] || !steep || l < 5 || b.m < 1.9) continue; const k = Math.floor((l - 1.6) / 2.9), dh = Math.min(1.65, b.m - .35), sl = w / b.m, dw = .62, f = -sl * .2 - .12, back = -sl * (dh + .4) - .1;
        for (let j = 0; j < k; j++) { const t = ((j + .5) * (l - 1.6) / k + .8) / l, F = { x: q.x + (p.x - q.x) * t, y: e + .2, z: q.y + (p.y - q.y) * t, rx: -E[i].dx, rz: -E[i].dy, nx: E[i].dy, nz: -E[i].dx }, tl = tile(F.x, F.z).trim, at = u => ({ x: F.x + F.rx * u + F.nx * f, z: F.z + F.rz * u + F.nz * f, g: b.g, nx: F.nx, nz: F.nz, u: u + dw }); tl.g = b.g; wall(at(-dw), at(dw), F.y, F.y + dh, F.y, [dw * 2, dw * 2, dh, 6], [30, b.y1, 0, .3], d.id); tl.side(F, dw, 1, 0, dh, back, f, slate, 6); tl.side(F, -dw, -1, 0, dh, back, f, slate, 6); tl.box(F, -dw - .1, dw + .1, dh, dh + .1, back - .3, f + .13, 0xd8d2c4, PAINT, 'flrtb'); }
      }
      cap(tr, I, [], y, 0x6f7479, LEAD); return true;
    }
    return false;
  }
  // street names on the corners, where people look for them
  named.forEach(([, lines], i) => { const done = []; for (const l of lines) for (const [e, k] of [[0, 2], [l.length - 2, l.length - 4]]) {
    const dx = l[k] - l[e], dz = l[k + 1] - l[e + 1], q = Math.hypot(dx, dz) || 1, x = l[e] + dx / q * 9, z = l[e + 1] + dz / q * 9; if (done.length > 3 || done.some(p => Math.hypot(p[0] - x, p[1] - z) < 40)) continue; let best = null, bd = 15;
    for (const s of streetSegs) { if (!s.line || Math.abs(s.ax - x) > s.L + 15 || Math.abs(s.az - z) > s.L + 15 || Math.abs(s.nx * dx + s.nz * dz) / q > .4) continue; const t = clamp(-(x - s.ax) * s.nz + (z - s.az) * s.nx, .8, s.L - .8), o = Math.hypot(s.ax - s.nz * t - x, s.az + s.nx * t - z); if (o < bd) { bd = o; best = [s, t]; } } if (!best) continue; done.push([x, z]);
    const [s, t] = best, m = { x: s.ax - s.nz * t + s.nx * s.proud, z: s.az + s.nx * t + s.nz * s.proud }, tr = tile(m.x, m.z).trim; tr.g = s.ga; plate(tr, frameOf(s, m, s.line), 0, .14, art, i);
  } });
  mark('walls');

  const scans = await scanning; mark('scans'); const dt = new Float32Array(rows.length * 32); rows.forEach((r, i) => { if (r.length !== 32) throw Error('design row ' + i + ' has ' + r.length); dt.set(r, i * 32); }); const tex = new THREE.DataTexture(dt, 8, rows.length, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
  const wm = wallMaterial(ctx, scans, tex, show, pics), tm = trimMaterial(ctx, scans, atlas.texture, art.texture), stats = { walls: 0, trim: 0, shops: fronts.length, lost, tiles: tiles.size };
  // First only the depth of all walls, which costs next to nothing: nothing that stands behind a building is painted after that.
  const veil = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 });
  for (const { wall: a, trim: c } of tiles.values()) for (const [q, m, k] of [[a, wm, 'walls'], [c, tm, 'trim']]) { if (!q.n) continue; const o = new THREE.Mesh(q.geometry(), m); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; group.add(o); stats[k] += q.n / 2;
    if (k === 'walls') { const z = new THREE.Mesh(o.geometry, veil); z.renderOrder = -10; z.matrixAutoUpdate = false; z.userData.reach = 160; group.add(z); } }
  top = Int16Array.from(top, v => Math.round(v * 100)); unit = .01;   // the others only ask now and then: centimetres in half the room
  mark('meshes'); stats.marks = marks;
  /** roofAt(x, z): height of the highest roof there, -99 where there is none. shops: every shopfront as built, {x, z: middle of the front at the wall, nx, nz: into the street, w, kind: index into KINDS, door: metres from the middle along (nz, -nx)}. */
  return { group, roofAt: over, shops: fronts, stats };
}

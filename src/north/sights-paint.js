// One material for all the real buildings: a second number at every corner says what it is made of, so a whole church is one draw call. Stone, brick and slate come from the scans (one stack of pictures), the rest is worked out in the shader.
import * as THREE from 'three';
import { thin } from '../slim.js';
import { cityLight } from '../world.js';
import { Mould } from '../landmarks/kit.js';
export const KIND = { stone: 0, brick: 1, slate: 2, tile: 3, plain: 4, glass: 5, gold: 6, sheet: 7, louvre: 8, faience: 9, roof: 10, bands: 11 };
const PI = Math.PI, N = 512, SHEET = 1024;

/** Dials and names on one sheet. Regions [u0, v0, u1, v1]. */
export const PICS = {}; const NAMES = ['SWAN & MITRE', 'THE BRITANNIA', 'ROYAL', 'TOWN HALL', 'LIBRARY', 'ASTON UNIVERSITY', 'ST BARNABAS', 'CINEMA'];
function sheet() {
  const c = document.createElement('canvas'); c.width = c.height = SHEET; const g = c.getContext('2d'); g.fillStyle = '#777'; g.fillRect(0, 0, SHEET, SHEET); const reg = (n, x, y, w, h) => PICS[n] = [x / SHEET, 1 - (y + h) / SHEET, (x + w) / SHEET, 1 - y / SHEET];
  const dial = (name, x, y, r, face, ink, ring) => { reg(name, x, y, 2 * r, 2 * r); g.save(); g.translate(x + r, y + r); g.fillStyle = ring; g.fillRect(-r, -r, 2 * r, 2 * r); g.beginPath(); g.arc(0, 0, r * .96, 0, 7); g.fillStyle = face; g.fill(); g.strokeStyle = g.fillStyle = ink; g.lineWidth = r * .025; for (const q of [.92, .84, .55]) { g.beginPath(); g.arc(0, 0, r * q, 0, 7); g.stroke(); } for (let i = 0; i < 60; i++) { g.save(); g.rotate(i * PI / 30); g.fillRect(-r * .01, -r * .91, r * (i % 5 ? .02 : .05), r * .07); g.restore(); }
    g.font = `bold ${r * .25}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((t, i) => { g.save(); g.rotate(i * PI / 6); g.translate(0, -r * .7); g.scale(.78, 1); g.fillText(t, 0, 0); g.restore(); });
    for (const [a, l, w] of [[10.15 / 12 * 2 * PI, .5, .08], [9 / 60 * 2 * PI, .82, .055]]) { g.save(); g.rotate(a); g.beginPath(); g.moveTo(-r * w * .5, r * .16); g.lineTo(-r * w, -r * l * .6); g.lineTo(0, -r * l); g.lineTo(r * w, -r * l * .6); g.lineTo(r * w * .5, r * .16); g.fill(); g.restore(); } g.restore(); };
  dial('white', 0, 0, 128, '#e4e0d2', '#15161a', '#5b5247'); dial('black', 256, 0, 128, '#0e1118', '#cf9f3c', '#4a453c'); dial('cream', 512, 0, 128, '#d9d2bb', '#22262c', '#3a2a24');
  g.textAlign = 'center'; g.textBaseline = 'middle'; const look = [['#f2e6bd', '#5d1712'], ['#e9d08a', '#2c1a12'], ['#fff6e0', '#a3231c'], ['#2a241d', '#b9ab8c'], ['#2a241d', '#b9ab8c'], ['#33302a', '#b9b2a2'], ['#f4f4f0', '#30393f'], ['#a3231c', '#e8dfc4']];
  NAMES.forEach((t, i) => { const x = (i & 1) * 512, y = 256 + (i >> 1) * 80; reg(t, x + 2, y + 2, 508, 76); g.fillStyle = look[i][1]; g.fillRect(x, y, 512, 80); g.font = `${i === 2 || i === 7 ? 700 : 600} 50px ${i === 2 || i === 7 ? 'Arial' : 'Georgia'}, serif`; g.letterSpacing = '5px'; const w = g.measureText(t).width; g.save(); g.translate(x + 256, y + 42); g.scale(Math.min(1, 480 / w), 1); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillText(t, 2, 3); g.fillStyle = look[i][0]; g.fillText(t, 0, 0); g.restore(); });
  { // arms: a shield in a wreath, all in stone colours; no real arms are copied
    reg('arms', 0, 600, 200, 200); g.fillStyle = '#a08f70'; g.fillRect(0, 600, 200, 200); g.strokeStyle = '#6d5f47'; g.lineWidth = 14; g.beginPath(); g.arc(100, 700, 78, 0, 7); g.stroke(); g.strokeStyle = '#c9b993'; g.lineWidth = 5; for (let i = 0; i < 26; i++) { const a = i * PI / 13; g.beginPath(); g.moveTo(100 + Math.cos(a) * 68, 700 + Math.sin(a) * 68); g.lineTo(100 + Math.cos(a + .2) * 90, 700 + Math.sin(a + .2) * 90); g.stroke(); } g.fillStyle = '#7e2a20'; g.beginPath(); g.moveTo(58, 655); g.lineTo(142, 655); g.lineTo(142, 705); g.quadraticCurveTo(138, 745, 100, 760); g.quadraticCurveTo(62, 745, 58, 705); g.fill(); g.fillStyle = '#c9b993'; g.fillRect(94, 655, 12, 100); g.fillRect(58, 692, 84, 12); }
  const t = new THREE.CanvasTexture(thin(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Six scans as two stacks: colour as it is and bumps, 0 stone, 1 brick, 2 slate. */
async function stacks(ctx) {
  const F = ['sandstone_blocks_08', 'red_brick_03', 'roof_slates_02'], c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d', { willReadFrequently: true });
  const make = async (end, colour) => { const T = await Promise.all(F.map(f => ctx.load(f + end))), D = new Uint8Array(N * N * 4 * 3), avg = []; T.forEach((t, k) => { g.drawImage(t.image, 0, 0, N, N); const d = g.getImageData(0, 0, N, N).data; for (let y = 0; y < N; y++) D.set(d.subarray((N - 1 - y) * N * 4, (N - y) * N * 4), (k * N + y) * N * 4); if (colour) { const L = v => (v / 255) ** 2.2, s = [0, 0, 0]; let n = 0; for (let i = 0; i < d.length; i += 332) { for (let j = 0; j < 3; j++) s[j] += L(d[i + j]); n++; } avg.push(new THREE.Vector3(...s.map(v => v / n))); } t.dispose(); });
    const a = new THREE.DataArrayTexture(D, N, N, 3); a.format = THREE.RGBAFormat; a.wrapS = a.wrapT = THREE.RepeatWrapping; a.minFilter = THREE.LinearMipmapLinearFilter; a.magFilter = THREE.LinearFilter; a.generateMipmaps = true; a.anisotropy = 8; if (colour) a.colorSpace = THREE.SRGBColorSpace; a.needsUpdate = true; return { a, avg }; };
  const [col, nor] = await Promise.all([make('.c.webp', true), make('.n.webp', false)]); return { col: col.a, nor: nor.a, avg: col.avg };
}

export async function paint(ctx) {
  const K = await stacks(ctx), m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 }), u = { uCol: { value: K.col }, uNor: { value: K.nor }, uAvg: { value: K.avg }, uSheet: { value: sheet() } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = 'attribute vec4 kind; varying vec2 vU; varying vec3 vP, vNn; varying float vA; flat varying int vK;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = uv; vP = position; vNn = normal; vA = color.a; vK = int(kind.x * 255. + .5);');
    s.fragmentShader = `precision highp sampler2DArray; uniform sampler2DArray uCol, uNor; uniform vec3 uAvg[3]; uniform sampler2D uSheet; varying vec2 vU; varying vec3 vP, vNn; varying float vA; flat varying int vK; float gR, gM; vec3 gN;
      float lh(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float ln2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y); }
      /** Joints of a grid, fading to their average when they get small. */
      float lines(vec2 p, vec2 b) { vec2 f = abs(fract(p) - .5), w = fwidth(p) + 1e-5; vec2 l = clamp((f - .5 + b) / w + .5, 0., 1.); l = mix(l, 2. * b, clamp(w * 1.6 - .35, 0., 1.)); return max(l.x, l.y); }
      ` + s.fragmentShader.replace('#include <color_fragment>', `
      { vec2 uv = vU, dx = dFdx(uv), dy = dFdy(uv); vec3 c = vColor.rgb; gR = .9; gM = 0.; gN = vec3(0., 0., 1.);
        vec2 wp = vec2(vP.x * .8 + vP.z * .6, vP.y); float n1 = ln2(wp * .31), n2 = ln2(wp * vec2(2.3, .16) + 7.), n3 = ln2(wp * 5.3), up = smoothstep(.45, .9, vNn.y), soot = 0.; int L = -1; float size = 1., joint = .85;
        if (vK == 0) { L = 0; size = 3.; } else if (vK == 1) { L = 1; size = 1.25; } else if (vK == 2) { L = 2; size = 2.4; } else if (vK == 3) { L = 2; size = 1.6; }
        if (L >= 0) { vec3 q = vec3(uv / size, float(L)), t = textureGrad(uCol, q, dx / size, dy / size).rgb; vec3 a = uAvg[L]; float lu = dot(t, vec3(.3, .5, .2)) / dot(a, vec3(.3, .5, .2)); vec3 hue = L == 1 ? mix(vec3(lu), t / a, .5) : vec3(lu); c *= mix(vec3(1.), hue, joint); gN = textureGrad(uNor, q, dx / size, dy / size).xyz * 2. - 1.; soot = L == 0 ? .34 : L == 1 ? .2 : .25;
          if (L == 0) c *= .87 + .26 * lh(floor(vec2(uv.x / .74 + .5 * floor(uv.y / .37), uv.y / .37))) * (1. - smoothstep(.15, .6, length(fwidth(uv)))) + .13 * smoothstep(.15, .6, length(fwidth(uv))); }
        else if (vK == 4) { c *= .93 + .12 * n3; soot = .16; gR = .62; }
        else if (vK == 5) { float wood = step(.25, vA); vec2 bar = mix(vec2(.05, .045), vec2(.055, .05), wood); float l = step(vA, .75) * lines(uv, bar), pane = lh(floor(uv)); vec3 g = vec3(.062, .082, .09) * (.65 + .8 * pane) * c; c = mix(g, mix(vec3(.028), vec3(.5, .48, .44), wood), l); gR = mix(.1 + .05 * pane, .7, l); gM = .82 * (1. - l); }
        else if (vK == 6) { gR = .32; gM = .95; }
        else if (vK == 7) { c *= texture2D(uSheet, uv).rgb; gR = .5; }
        else if (vK == 8) { float w = fwidth(uv.y * 4.), f = fract(uv.y * 4.), s = mix(smoothstep(0., .85, f) * step(f, .92), .45, clamp(w * 1.5 - .3, 0., 1.)); c *= .15 + 1.25 * s; gR = .8; }
        else if (vK == 9) { float l = lines(uv / vec2(.61, .305), vec2(.012, .024)); vec2 id = floor(uv / vec2(.61, .305)); c *= (.95 + .1 * lh(id)) * (1. - .45 * l); gR = mix(.24, .8, l); soot = .1; }
        else if (vK == 10) { float f = abs(fract(uv.x / .5) - .5), w = fwidth(uv.x / .5); c *= 1. - .3 * smoothstep(.43 - w, .43 + w, f) * clamp(1.2 - w * 1.5, 0., 1.); gR = .5; soot = .2; }
        else { float f = fract(uv.y / 1.0), w = fwidth(uv.y); float l = mix(step(.88, f), .12, clamp(w * 1.5 - .2, 0., 1.)); c *= 1. - .45 * l; soot = .15; }
        if (soot > 0.) { c *= mix(vec3(1.), vec3(.95, 1., 1.06), n1 * .5 - .25); soot *= smoothstep(.42, .95, n2) * .75 * (1. - up) + smoothstep(.5, .9, n1) * .55 + smoothstep(.55, .95, n3) * .22 + smoothstep(0., -.8, vNn.y) * .3; soot += .28 * smoothstep(1.3, .1, vP.y) * (1. - up) * (.5 + n3) * step(float(vK), 1.5); c = mix(c, c * vec3(.36, .35, .35), clamp(soot, 0., .85)); if (vK < 2) c = mix(c, vec3(.075, .08, .055) * (.7 + .6 * n3), up * .24 * (.45 + .75 * n1)); }
        diffuseColor.rgb = c; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
      .replace('#include <normal_fragment_maps>', `if (vK < 4) { vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 a = dFdx(vU), b = dFdy(vU); vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), T = q1p * a.x + q0p * b.x, B = q1p * a.y + q0p * b.y; float det = max(dot(T, T), dot(B, B)), k = det == 0. ? 0. : inversesqrt(det); normal = normalize(T * (gN.x * k * .8) + B * (gN.y * k * .8) + normal * max(gN.z, .2)); }`);
  };
  m.defines = { USE_UV: '' }; m.customProgramCacheKey = () => 'sights'; return cityLight(m, ctx.NW);
}

export function geometry({ P, Nn, U, C, Q, I, ball }) { const g = new THREE.BufferGeometry(), A = (k, d, s, z) => g.setAttribute(k, new THREE.BufferAttribute(d, s, z)); A('position', P, 3); A('normal', Nn, 4, true); A('uv', U, 2); A('color', C, 4, true); A('kind', Q, 4, true); g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(...ball), ball[3]); return g; }

/** A building in the making: a Mould for every kind, made when first used; done() joins them. */
export function site(near) {
  const M = {}, S = { near, pos: [0, 0, 0, 0] }; for (const k in KIND) Object.defineProperty(S, k, { get: () => M[k] ??= new Mould(near ? 3000 : 600).at(...S.pos) });
  S.wood = null; Object.defineProperty(S, 'wood', { get: () => S.plain }); S.at = (...a) => { S.pos = a; for (const k in M) M[k].at(...a); return S; };
  S.done = () => {
    let n = 0, m = 0; for (const k in M) { n += M[k].n; m += M[k].m; } const P = new Float32Array(n * 3), Nn = new Int8Array(n * 4), U = new Float32Array(n * 2), C = new Uint8Array(n * 4), Q = new Uint8Array(n * 4), I = new (n < 65536 ? Uint16Array : Uint32Array)(m); let a = 0, b = 0;
    for (const k in M) { const o = M[k]; P.set(o.P.subarray(0, o.n * 3), a * 3); Nn.set(o.N.subarray(0, o.n * 4), a * 4); U.set(o.U.subarray(0, o.n * 2), a * 2); C.set(o.C.subarray(0, o.n * 4), a * 4); for (let i = a; i < a + o.n; i++) Q[i * 4] = KIND[k]; for (let i = 0; i < o.m; i++) I[b + i] = o.I[i] + a; a += o.n; b += o.m; }
    return { P, Nn, U, C, Q, I };
  };
  return S;
}

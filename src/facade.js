// The wall shader. Every wall quad knows its metres (along, up) and points at a row of a small "design" texture that describes the building.
// Windows are real holes to the eye: the view ray is followed into the wall, onto the reveal, the frame, the glass and then into a room.
import * as THREE from 'three'; import { once } from './slim.js';
import { reflectedStreet } from './signs.js'; import { standIn, NOSTREET } from './paint.js';
export const SCANS = ['red_brick_03', 'large_red_bricks', 'brick_wall_006', 'sandstone_blocks_08', 'concrete_wall_008', 'granite_tile', 'roof_slates_02'];

/** All wall scans in two array textures, so that one material can wear any of them. Also the mean colour of each, to tint them exactly. */
export async function wallScans(ctx) {
  const n = SCANS.length, S = ctx.phone ? 512 : 1024, base = import.meta.env.BASE_URL + 'tex/', mean = [];
  const lin = Float32Array.from({ length: 256 }, (_, i) => new THREE.Color(`rgb(${i},${i},${i})`).r);
  const stack = async (ext, colour) => {
    const pics = await Promise.all(SCANS.map(async f => createImageBitmap(await (await fetch(base + f + ext)).blob(), { colorSpaceConversion: 'none' })));
    const c = new OffscreenCanvas(S, S * n), g = c.getContext('2d', { willReadFrequently: true }); pics.forEach((p, i) => { g.drawImage(p, 0, i * S, S, S); p.close(); });
    const d = g.getImageData(0, 0, S, S * n).data;
    if (colour) for (let i = 0; i < n; i++) { let r = 0, G = 0, b = 0, k = 0; for (let j = i * S * S * 4; j < (i + 1) * S * S * 4; j += 4 * 41) { r += lin[d[j]]; G += lin[d[j + 1]]; b += lin[d[j + 2]]; k++; } mean.push(new THREE.Vector3(r / k, G / k, b / k)); }
    const t = once(new THREE.DataArrayTexture(new Uint8Array(d.buffer), S, S, n)); t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  };
  const [colour, normal] = await Promise.all([stack('.c.webp', true), stack('.n.webp', false)]); return { colour, normal, mean };
}

// shared by walls and trim: noise, scans, and the light that reaches a wall in a narrow street
export const COMMON = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uWall, uNorm; uniform vec3 uAvg[${SCANS.length}], uSun; uniform sampler2D uCityB; uniform vec4 uCityBox; uniform vec2 uFar;
float h1(float p) { p = fract(p * .1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
vec3 scan(float layer, vec2 p, vec2 dx, vec2 dy, float size, out vec2 n) {
  vec3 q = vec3(p.x / size, -p.y / size, layer); vec2 k = vec2(1., -1.) / size;
  n = textureGrad(uNorm, q, dx * k, dy * k).xy * 2. - 1.; return min(textureGrad(uWall, q, dx * k, dy * k).rgb / uAvg[int(layer)], vec3(2.4));
}
#define GROUNDLIGHT (.2 * (.2 + .8 * sky.g) * (.35 + .65 * sky.r))
float grain(vec2 p, vec2 dx, vec2 dy) { vec2 k = vec2(1., -1.) / 1.7; return clamp((textureGrad(uWall, vec3(p * k, 4.), dx * k, dy * k).g / uAvg[4].g - 1.) * 2.2 + .5, 0., 1.); }   // fine speckle of stone and render
vec2 cityAt(vec3 p, vec3 n) { return texture2D(uCityB, (p.xz + n.xz * 3. - uCityBox.xy) / uCityBox.zw, 1.).rg; }
`;
export function commonUniforms(ctx, scans) {
  const { W } = ctx, m = W.meta;
  return { uWall: { value: scans.colour }, uNorm: { value: scans.normal }, uAvg: { value: scans.mean }, uSun: { value: W.sunDir }, uCityB: { value: W.tex.b }, uCityBox: { value: new THREE.Vector4(m.x0, m.z0, m.w, m.h) }, uFar: ctx.shadowFar };
}
// lets our own sun factor (recess shadows, distant shade) into three's directional light
export const SUNNY = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= gS;');

const PARS = /* glsl */`
varying vec3 vP, vNw, vW; flat varying vec4 vX, vY; flat varying float vRow;
uniform highp sampler2D uD; uniform sampler2D uShow, uOpposite, uRooms;
vec3 gC, gN, gE, gSpec, gT, gNw; float gR, gM, gS, gA, gG, gRf;
float ln(float d, float w, float p) { return min(clamp(.5 - (abs(d) - w) / p, 0., 1.), min(1., 2. * w / p)); }       // a line, w = half width, p = pixel size
float ed(float d, float p) { return clamp(.5 - d / p, 0., 1.); }                                                     // inside is d < 0
float sdB(vec2 p, vec2 c, vec2 h) { vec2 q = abs(p - c) - h; return max(q.x, q.y); }
// a hole: H = half width, sill, head, rise of the arch
float sdH(vec2 p, vec4 H) {
  float d = max(abs(p.x) - H.x, H.y - p.y);
  if (H.w > .01) { float R = (H.x * H.x + H.w * H.w) / (2. * H.w), cy = H.z - R; if (p.y > cy) d = max(d, length(p - vec2(0., cy)) - R); } else d = max(d, p.y - H.z);
  return d;
}
// follow the ray into the hole: depth where it lands, and the normal of the reveal it lands on
float trace(vec2 p, vec2 e, vec4 H, float D, out vec3 n) {
  float t = D; n = vec3(0., 0., 1.); float s = e.x < 0. ? -1. : 1., tx = (s * H.x - p.x) / (abs(e.x) < 1e-4 ? 1e-4 * s : e.x);
  if (tx < t) { t = max(tx, 0.); n = vec3(-s, 0., 0.); }
  if (e.y < -1e-4) { float ty = (H.y - p.y) / e.y; if (ty < t) { t = max(ty, 0.); n = vec3(0., 1., 0.); } }
  else if (H.w > .01) { float R = (H.x * H.x + H.w * H.w) / (2. * H.w); vec2 c = vec2(0., H.z - R), q = p - c; float a = dot(e, e) + 1e-6, b = dot(q, e), k = b * b - a * (dot(q, q) - R * R); if (k > 0.) { float ty = (-b + sqrt(k)) / a; vec2 h = q + ty * e; if (ty < t && h.y > 0.) { t = max(ty, 0.); n = vec3(-h / R, 0.); } } }
  else if (e.y > 1e-4) { float ty = (H.z - p.y) / e.y; if (ty < t) { t = max(ty, 0.); n = vec3(0., -1., 0.); } }
  return t;
}
// is this point of the wall in the shadow of a box that stands e metres proud of it?
float shadeOf(vec2 p, vec2 st, vec2 c, vec2 h, float e, float px) { vec2 d = st * e, q = p - c, k = 1. / (d + vec2(d.x < 0. ? -1e-4 : 1e-4, d.y < 0. ? -1e-4 : 1e-4)), a = (-h - q) * k, b = (h - q) * k, lo = min(a, b), hi = max(a, b); return clamp((min(min(hi.x, hi.y), 1.) - max(max(lo.x, lo.y), 0.)) * length(d) / (px + .02), 0., 1.) * (1. - ed(sdB(p, c, h), px)); }
// what you see through the glass
vec3 room(vec3 q, vec2 e, vec3 rm, float id, float lit, vec3 warm) {
  vec2 d = vec2(abs(e.x) < .002 ? .002 : e.x, abs(e.y) < .002 ? .002 : e.y); float tx = ((d.x > 0. ? rm.x : -rm.x) - q.x) / d.x, ty = ((d.y > 0. ? rm.y : 0.) - q.y) / d.y, t = max(min(rm.z, min(tx, ty)), 0.); vec3 h = vec3(q.xy + d * t, t);
  vec3 wc = mix(vec3(.6, .56, .5), .5 + .3 * cos(6.28 * (vec3(.0, .12, .3) + h1(id * 71.3))), .4 * h1(id * 13.7)), c, glow = vec3(0.);
  if (t >= rm.z - .001) { float f = (h1(id * 91.) * 2. - 1.) * rm.x * .6; c = wc * .85 * (1. - .65 * step(abs(h.x - f), .45) * step(h.y, 2.05)); c = mix(c, vec3(.25, .3, .35), step(abs(h.x + f), .5) * step(abs(h.y - 1.6), .35) * .7); }
  else if (ty < tx) { if (d.y > 0.) { c = vec3(.75); glow = warm * 1.8 * lit * smoothstep(.22, .18, abs(fract(h.x / 2.4 + .5) - .5)) * smoothstep(.19, .15, abs(fract(h.z / 1.8) - .5)); } else c = wc * .3; }
  else { float s = h1(id * 37.) * 2.; c = wc * .72; c = mix(c, vec3(.13, .09, .06), step(abs(h.z - 1. - s), .55) * step(h.y, 1.95) * step(.35, h1(id * 53.)) * .85); }
  // Less light reaches the wall/ceiling junctions and the far end of the room.
  vec3 gap = max(vec3(rm.x - abs(h.x), min(h.y, rm.y - h.y), rm.z - h.z), 0.);
  float corner = 1. - .48 * clamp(dot(exp(-gap * 4.), vec3(1.)) - 1., 0., 1.);
  vec3 daylight = vec3(.14, .16, .18) * exp(-t * .63);
  vec3 lamps = warm * lit * (.12 + .12 * h.y / rm.y) * (.5 + .5 * h1(id * 47.));
  return c * (daylight + lamps) * corner + glow * exp(-t * .22);
}
// a room out of the picture made by rooms() in signs.js: its walls, floor and ceiling, then two rows of furniture and people standing in it.
// w = size of a pixel on the wall, dn = how far the eye is from the wall
const int FLOORS[16] = int[16](0, 0, 0, 4, 2, 3, 0, 0, 1, 2, 1, 5, 4, 4, 0, 1), CEILS[16] = int[16](7, 6, 9, 10, 7, 9, 7, 6, 7, 8, 6, 6, 10, 8, 7, 11); const vec2 PIC = vec2(3072., 2816.);
vec4 cutout(vec2 p, float half_, int k, float shift, float w) { float v = p.y / 3.6; if (v < .003 || v > .997 || abs(p.x) > half_) return vec4(0.); return textureLod(uRooms, (vec2(float(k & 3) * 768., 768. + float(k >> 2) * 384.) + 2. + vec2(fract((p.x + half_) / 7.2 + shift), 1. - v) * vec2(764., 380.)) / PIC, log2(max(w * 106., 1.))); }
vec3 inside(vec2 q, vec2 e, vec3 rm, int k, float id, vec3 warm, float w, float dn) {
  vec2 d = vec2(abs(e.x) < .002 ? .002 : e.x, abs(e.y) < .002 ? .002 : e.y); float tx = ((d.x > 0. ? rm.x : -rm.x) - q.x) / d.x, ty = ((d.y > 0. ? rm.y : 0.) - q.y) / d.y, t = max(min(rm.z, min(tx, ty)), 0.), at = w * (1. + t / dn), shift = floor(h1(id * 17.3) * 8.) / 8.; vec3 h = vec3(q + d * t, t); vec2 uv; float fine;
  if (ty < min(tx, rm.z)) { uv = vec2(float(d.y > 0. ? CEILS[k] : FLOORS[k]) * 256., 2304.) + 2. + fract(h.xz / 2.4 + shift) * 252.; fine = at * 106. / sqrt(clamp(abs(d.y), .02, 1.)); }
  else { uv = vec2(float(k % 6) * 512., float(k / 6) * 256.) + 2. + vec2(fract((tx < rm.z ? (d.x > 0. ? 3.1 - h.z : h.z + 4.1) : h.x + rm.x) / 7.2 + shift), 1. - clamp(h.y / 3.6, .0, 1.)) * vec2(508., 252.); fine = at * 71.; }
  vec3 c = textureLod(uRooms, uv / PIC, log2(max(fine, 1.))).rgb, day = vec3(.2, .23, .26), lamps = warm * .52; vec3 gap = max(vec3(rm.x - abs(h.x), min(h.y, rm.y - h.y), rm.z - h.z), 0.);
  float corner = 1. - .4 * clamp(dot(exp(-gap * 3.), vec3(1.)) - 1., 0., 1.); if (d.y < 0. && ty < min(tx, rm.z)) corner *= 1. - .35 * exp(-abs(h.z - 1.5) * 3.);
  c = c * (lamps * (.7 + .3 * h.y / rm.y) + day * exp(-t * .5)) * corner + c * smoothstep(.72, 1., max(c.r, max(c.g, c.b))) * .75;
  if (t > 3.6) { vec4 s = cutout(q + e * 3.6, rm.x, k, shift + .44, w * (1. + 3.6 / dn)); c = mix(c, s.rgb * (lamps * .72 + .03) + s.rgb * smoothstep(.8, 1., s.r) * .5, s.a); }
  if (t > 1.5) { vec4 s = cutout(q + e * 1.5, rm.x, k, shift, w * (1. + 1.5 / dn)); c = mix(c, s.rgb * (lamps + day * .5) + s.rgb * smoothstep(.8, 1., s.r) * .6, s.a); }
  return c;
}
// the other side of the street, for reflections: a row of buildings at the distance and height measured when the city was put up
vec4 street(vec3 r) {
  float D = vY.x, a = max(dot(r, gNw), .025), path = D / a;
  vec3 h = vP + r * path;
  float u = dot(h, gT), y = vW.z + r.y * path, plot = floor(u / 11.);
  float roof = vY.y + (h1(plot * 3.1 + 7.) - .5) * 5. * (1. - gM);
  if (h1(plot * 1.7 + 3.) < .22) roof -= 6. * (1. - gM); float soft = .16 + .009 * path + 2.5 * gM;
  // Explicit footprint avoids sampling across pane and frame discontinuities.
  float footprint = .024 * (length(vP - cameraPosition) + path) / a;
  float lod = clamp(log2(max(footprint, 1.)) + 1.1 + 3.5 * gM, 0., 7.);   // old glass is never quite flat
  vec3 c = textureLod(uOpposite, vec2(u / 88., y / 44.), lod).rgb;
  float sun = max(dot(-gNw, uSun), 0.) * smoothstep(3., 14., y + D * .3);
  c *= sun * 1.68 * vec3(1., .93, .82) + vec3(.34, .4, .49);
  c = mix(c, vec3(.29, .34, .4), smoothstep(45., 280., path) * .72);
  vec3 paving = vec3(.33, .32, .31) * mix(.31, 1., cityAt(vP, gNw).g);
  float low = 1. - smoothstep(-soft, soft, y);
  return vec4(mix(c, paving, low), max(low, 1. - smoothstep(roof - soft, roof + soft, h.y)));
}

void build() {
  int type = int(vX.w + .5) & 15, row = int(vRow + .5); float nS = floor((vX.w + .5) / 16.);
  #define DT(i) texelFetch(uD, ivec2(i, row), 0)
  vec4 a0 = DT(0), a1 = DT(1), a2 = DT(2), a3 = DT(3), a4 = DT(4), a5 = DT(5), a6 = DT(6), a7 = DT(7);
  float U = vW.x, V = vW.y, hg = vW.z, L = vX.x, bay = vX.y, fh = vX.z, seed = a5.x, rs = vY.w;
  vec3 N = gNw = normalize(vNw), T = gT = normalize(vec3(N.z, 0., -N.x)), rd = normalize(vP - cameraPosition);
  vec2 e = vec2(dot(rd, T), rd.y) / max(-dot(rd, N), .03); vec3 sT = vec3(dot(uSun, T), uSun.y, dot(uSun, N)); bool sunny = sT.z > .02; vec2 st = sunny ? clamp(sT.xy / max(sT.z, .1), -6., 6.) : vec2(0., 1.4);   // out of the sun, the sky still leaves a soft shadow straight below
  vec2 gx = dFdx(vec2(U, vP.y)), gy = dFdy(vec2(U, vP.y)), px = max(abs(gx) + abs(gy), vec2(.0008)); float pm = max(px.x, px.y), near = smoothstep(.09, .02, pm);
  gS = 1.; gA = 1.; gE = vec3(0.); gG = 0.; gM = 0.; gRf = 0.; gSpec = vec3(.04); gN = vec3(0., 0., 1.); gR = .86;
  float sb = max(bay, .01), n = max(floor(L / sb + .001), 1.), mg = .5 * (L - n * bay), bi = clamp(floor((U - mg) / sb), 0., n - 1.), x = U - mg - (bi + .5) * bay, fl = clamp(floor(V / fh), 0., max(nS - 1., 0.)), y = V - fl * fh;
  float hb = h2(vec2(bi + rs * 511., fl + seed * 277.)), lay = a0.w, size = a1.w, id = hb;
  int kind = type == 1 && (bay > .01 || a2.w > 4.5) ? int(a2.w + .5) : -1;
  // what the wall and its hole look like, filled in per kind and then drawn once by the common part below
  bool hole = bay > .01; vec2 p = vec2(x, y); float ox = 0., dep = a4.w, fr = .055, br = .016, mw = 1e3, mh = 1e3, meet = -1e3, gk = 0., blind = .42, lit = .22, plinth = 0., tm = 0., sh = 0., joint = 0., lift = 0.;
  vec4 H = vec4(0.); vec3 tint = a0.rgb, trim = a1.rgb, frame = a2.rgb, reveal = trim, warm = vec3(1., .84, .62), rm = vec3(max(bay * .5, 1.2), max(fh, 2.8), 4.2); vec2 bev = vec2(0.); int content = 0; float course = a5.y, rustic = 0., panel = 0., ow = 0., rx = 0.; int look = -1, film = 0; vec3 ink = vec3(1.); vec3 pcol = a7.rgb;

  if (type == 1 && kind == 0) {                                   // Victorian and Edwardian: holes in a wall, dressed with stone
    bool first = fl < .5, last = fl > nS - 1.5 && nS > 2.; H = vec4(min(a3.x, bay * .5 - .24), a3.y * fh, a3.z * fh, 0.); float rf = a3.w; if (first) { H.z += .035 * fh; rf = a6.x; } if (last) { H.z -= .09 * fh; rf = a6.y; }
    float hw = ow = H.x, hd = H.z, lights = a4.z; vec2 w0 = vec2(x, y);
    H.w = rf * hw;
    if (lights > 1.5) { float m = .17, w = (2. * hw - (lights - 1.) * m) / lights, li = clamp(floor((x + hw + m * .5) / (w + m)), 0., lights - 1.), c = -hw + li * (w + m) + w * .5; ox = c; p.x = x - c; H.x = w * .5; H.w = rf * H.x; tm = ed(sdB(w0, vec2(0., (H.y + hd) * .5), vec2(hw, (hd - H.y) * .5)), pm); }
    float sk = a4.y;
    vec2 sc = vec2(0., H.y - .075), ss = vec2(hw + .1, .075); tm = max(tm, ed(sdB(w0, sc, ss), px.y)); sh = max(sh, shadeOf(w0, st, sc, ss, .1, pm)); bev.y += ln(w0.y - H.y, .02, px.y) * step(abs(x), hw + .1) - ln(w0.y - H.y + .15, .02, px.y) * step(abs(x), hw + .1);
    vec4 whole = vec4(hw, H.y, hd, rf * hw); float sd = lights > 1.5 ? sdB(w0, vec2(0., (H.y + hd) * .5), vec2(hw, (hd - H.y) * .5)) : sdH(w0, whole);
    if (sk < .5) { float a = ed(abs(sd - .13) - .13, pm) * step(hd - whole.w * 1.02, y) * step(sd, .3); float vou = rf > .02 ? atan(x, y - hd + (hw * hw + whole.w * whole.w) / (2. * whole.w)) * 9. * hw + 0. : x * 9.; a *= step(abs(x), hw + (rf > .02 ? .3 : .16)); tint = mix(tint, tint * vec3(1.35, 1.12, 1.) * (1. - .4 * near * ln(fract(vou) - .5, .06, px.x * 9.)), a); }   // brick arch
    else if (sk < 1.5) { vec2 c = vec2(0., hd + .14), h = vec2(hw + .16, .14); tm = max(tm, ed(sdB(w0, c, h), pm)); sh = max(sh, .6 * shadeOf(w0, st, c, h, .04, pm)); }
    else { float b = ed(sd - .16, pm); tm = max(tm, b); bev += b * ln(sd - .16, .025, pm) * (abs(x) > hw + .04 ? vec2(sign(x), 0.) : vec2(0., 1.));
      bool hood = sk > 2.5 && (first || (sk > 3.5 && !last)); if (hood) { vec2 c = vec2(0., hd + .36), h = vec2(hw + .3, .075); tm = max(tm, ed(sdB(w0, c, h), pm)); tm = max(tm, ed(sdB(w0, vec2(0., hd + .22), vec2(hw + .12, .09)), pm)); sh = max(sh, .8 * shadeOf(w0, st, c, h, .13, pm)); bev.y += (ln(w0.y - hd - .43, .025, px.y) - ln(w0.y - hd - .29, .02, px.y)) * step(abs(x), hw + .3); lift = max(lift, ed(sdB(w0, c, h), pm));
        vec2 bk = vec2(abs(x) - hw - .16, y - hd - .2); tm = max(tm, ed(sdB(bk, vec2(0.), vec2(.07, .17)), pm)); }
      if (rf > .4 || sk > 4.5) { vec2 k = vec2(abs(x) - .07 - max(y - hd, 0.) * .25, abs(y - hd - .12) - .2); float ks = ed(max(k.x, k.y), pm); tm = max(tm, ks); bev.x += ks * sign(x) * smoothstep(.03, .09, abs(x)) * .6; } }
    if (a6.z > .5) { float b = V - fl * fh - .02; tm = max(tm, ed(abs(b) - .1, px.y)); bev.y += ln(b - .1, .02, px.y) - ln(b + .1, .02, px.y); sh = max(sh, .7 * ed(abs(b + .1 + st.y * .04) - st.y * .04, px.y) * step(b, -.1)); float up = fh * (1.) - y; sh = max(sh, .7 * ed(up - .1 - st.y * .07, px.y) * step(.09, up) * step(fl, nS - 1.5)); tm = max(tm, ed(up - .08, px.y) * step(fl, nS - 1.5)); }
    if (a6.w > .5 && !first) { vec2 c = vec2(0., H.y * .5 - .02), h = vec2(hw - .06, H.y * .5 - .22); if (h.y > .06) { float s = sdB(w0, c, h); tm = max(tm, ed(s, pm)); bev += ln(s, .03, pm) * (abs(x) / h.x > abs(y - c.y) / h.y ? vec2(-sign(x), 0.) : vec2(0., -sign(y - c.y))); } }
    if (a7.w > .5) { float du = min(U, L - U), r = floor(vP.y / .34), w = mod(r, 2.) < .5 ? .3 : .52, q = ed(du - w, px.x); tm = max(tm, q); joint = max(joint, q * ln(fract(vP.y / .34) - .5, .03, px.y / .34)); }
    float g = a4.x; meet = (hd - H.y) * .5; if (g < .5) { mw = H.x; mh = (hd - H.y) * .25; } else if (g < 1.5) mw = 1e3; else if (g < 2.5) mw = H.x; else if (g < 3.5) { mw = H.x * 2. / 3.; mh = (hd - H.y) / 6.; } else if (g < 4.5) { mw = H.x; meet = (hd - H.y) * .7; } else { mw = 2. * H.x / max(floor(H.x * 2. / .42), 1.); mh = (hd - H.y) / max(floor((hd - H.y) / .42), 1.); meet = -1e3; br = .02; }
    rm.x = max(bay * .5, hw + .3);
  } else if (type == 1 && (kind == 1 || kind == 6 || kind == 11)) { // ribbon windows; 6 and 11 (the Rotunda) are smooth white bands
    float endp = kind == 11 ? -9. : .32; p = vec2(U - L * .5, y); ox = x - p.x; H = vec4(L * .5 - endp, a3.y * fh, a3.z * fh, 0.); mw = bay / a4.x; br = kind == 11 ? .03 : .035; fr = .05; gk = 1.; blind = .5; lit = .3;
    float e0 = y - H.y; bev.y += ln(e0, .025, px.y) - ln(y - H.z, .025, px.y); joint = max(ln(abs(x) - bay * .5, .011, px.x), ln(y - fh, .008, px.y)) * .8; if (kind == 1 && a6.w > .5) { gN.x += near * .55 * sin(U * 52.); tint *= .93; } if (kind != 1) course = 0.; dep = kind == 11 ? .16 : dep; reveal = tint * .8; sh = max(sh, 0.);
  } else if (type == 1 && kind == 2) {                             // deep precast panels, one per bay
    H = vec4(bay * .5 - .34, a3.y * fh, a3.z * fh, 0.); mw = a4.x > 1.5 ? H.x : 1e3; dep = .3; gk = 1.; ow = H.x; float s = sdH(p, H); vec2 dr = abs(x) - H.x > max(H.y - y, y - H.z) ? vec2(-sign(x), 0.) : vec2(0., y < H.y ? 1. : -1.); bev += dr * smoothstep(.2, .17, s) * .75; joint = max(ln(abs(x) - bay * .5, .014, px.x), max(ln(y, .014, px.y), ln(y - fh, .014, px.y))); tint *= .94 + .1 * hb; reveal = tint * .9; blind = .5;
  } else if (type == 1 && kind == 3) {                             // tall ribs from the first floor to the roof, dark panels between the windows
    H = vec4(bay * .5 - a3.x, -fl * fh, (nS - fl) * fh, 0.); dep = .38; mw = H.x; mh = 1e3; gk = 1.; panel = max(step(y, a3.y * fh), step(a3.z * fh, y)); joint = ln(y - fh * .5, .008, px.y); reveal = tint * .9;
  } else if (type == 1 && kind == 4) {                             // new brick: tall windows in a strict grid
    float two = a4.z > 1.5 ? 2. : 1., g = mod(fl, two); H = vec4(bay * .5 - a3.x, (two > 1.5 && g > .5) ? -.0 : .1 * fh, (two > 1.5 && g < .5 && fl < nS - 1.5) ? fh : fh - .3, 0.); if (two > 1.5) { H.y -= g * 0.; } gk = 1.; mw = H.x; meet = -1e3; dep = .2; reveal = tint * .7;
    if (a6.w > .5) { float s = mod(bi + fl, 2.) < .5 ? 1. : -1.; panel = step(H.x * .28, s * x); } panel = max(panel, two > 1.5 ? step(fh - .32, y) + step(y, .1 * fh) * step(.5, g) : 0.); br = .03; blind = .45; joint = 0.; course = 0.;
    float ed0 = sdH(p, H); tint = mix(tint, tint * .82, ed(abs(ed0 - .12) - .1, pm) * step(H.z, y) * near);
  } else if (type == 1 && kind == 5) {                             // curtain wall
    p = vec2(U - L * .5, y); ox = x - p.x; H = vec4(L * .5 - .06, -fl * fh, (nS - fl) * fh, 0.); dep = .05; mw = bay / a4.x; mh = a4.z > .5 ? fh * a4.z : 1e3; gk = 2.; br = .028; fr = .04; panel = max(step(y, a3.y * fh), step(a3.z * fh, y)); lit = .22; blind = .14; course = 0.; rm.z = 7.; joint = 0.; if (V > nS * fh) { joint = ln(abs(x) - bay * .5, .01, px.x); }
  } else if (type == 1 && kind == 7) {                             // car park decks
    p = vec2(U - L * .5, y); ox = x - p.x; H = vec4(L * .5 - .3, 1.05, fh - .3, 0.); dep = .35; content = 4; mw = bay; br = .22; fr = .0; rm = vec3(60., fh - .25, 15.); joint = ln(abs(x) - bay * .5, .012, px.x); reveal = tint * .8;
  } else if (type == 1 && kind == 12) {                            // flats: panels and windows that do not line up
    float w = hb < .45 ? .5 : .95, o = (h1(hb * 733.) - .5) * max(bay - 2. * w - .5, 0.); p.x = x - o; ox = o; H = vec4(w, hb < .7 ? .08 * fh : .32 * fh, .86 * fh, 0.); mw = w > .7 ? w : 1e3; gk = 1.; dep = .17; blind = .5; float pu = U / 1.3 + floor(vP.y / (fh * .5)) * .37; joint = max(ln(fract(pu) - .5, .005, px.x / 1.3), ln(fract(V / fh * 2. + .5) - .5, .004, px.y / fh * 2.)); tint *= .93 + .12 * h2(vec2(floor(pu + .5), floor(V / fh * 2. + .5))); reveal = frame; course = 0.; fr = .07;
  } else if (type == 2 || type == 3 || type == 4) {                // ground floors: measured from the first floor down, doors and plinths from the pavement up
    y = V + fh; float pave = y - hg, door = floor(h1(rs * 97. + 3.) * n); bool isDoor = abs(bi - door) < .5 && bay > 1.7; p = vec2(x, y); fl = 0.; hb = id = h2(vec2(bi + rs * 511., 77.)); rm.y = fh; plinth = .5; float top = fh - .75;
    if (type == 2) {
      rustic = a5.w; if (rustic > .5) { tint = a7.rgb; lay = 4.; size = 2.7; course = .38; } H = vec4(min(a3.x * 1.18, bay * .5 - .26), max(.95, pave + .6), min(top, pave + 3.6), 0.); H.w = a6.x * H.x; meet = (H.z - H.y) * .62; mw = H.x; blind = .3; reveal = rustic > .5 ? tint : trim; dep = .2;
      if (isDoor) { H = vec4(min(.72, bay * .5 - .3), pave - .1, H.z, a6.x * min(.72, bay * .5 - .3)); content = 1; dep = .32; }
      rx = U - L * .5 - x; rm = vec3(max(L * .5, 1.6), fh, 6.); { float v = h1(rs * 53. + 2.); look = v < .4 ? 13 : v < .5 ? 7 : v < .6 ? 5 : v < .68 ? 8 : v < .76 ? 2 : v < .84 ? 0 : v < .9 ? 14 : v < .95 ? 1 : 15; lit = .75; film = look == 15 ? 1 : hb > .72 && look != 0 ? 2 : 0; }
      float hw = H.x, s = sdH(p, H); ow = isDoor ? 0. : hw; if (rustic < .5) tm = max(tm, ed(s - .15, pm)); else { float r = sqrt(x * x + pow(max(y - H.z + H.x * 1.6 + H.w, 0.), 2.)), a = atan(x, y - H.z + H.x * 1.6 + H.w); vec2 v = vec2(abs(x) - H.x - .1 - max(y - H.z, 0.) * .55, abs(y - H.z - .2 + H.w * .5) - .2 - H.w * .5); if (max(v.x, v.y) < 0. && s > 0.) { joint = ln((fract(a / .19) - .5) * .19 * r, .011, pm); course = 0.; } } vec2 c = vec2(0., H.y - .08), h = vec2(H.x + .1, .08); if (!isDoor) { tm = max(tm, ed(sdB(p, c, h), pm)); sh = shadeOf(p, st, c, h, .1, pm);
        float lights = a4.z > 1.5 ? a4.z : hw > 1.1 ? 2. : 1.; if (lights > 1.5) { float m = .16, w = (2. * hw - (lights - 1.) * m) / lights, li = clamp(floor((x + hw + m * .5) / (w + m)), 0., lights - 1.); ox = -hw + li * (w + m) + w * .5; tm = max(tm, ed(s, pm)); p.x = x - ox; H.x = w * .5; H.w = a6.x * H.x; mw = 1e3; } }   // wide openings get stone mullions
    } else if (type == 3) {                                        // modern glass where no unit was set out: a different room every three bays
      float g = floor(bi / 3.), v = h1(g * 7.7 + rs * 91.); look = int(v * 15.99); ink = .5 + .42 * cos(6.283 * (vec3(.0, .33, .6) + h1(v * 57.))); { float f = h1(v * 131. + 4.); film = look == 15 ? (f < .5 ? 1 : 4) : f < .45 ? 2 : f < .6 ? 6 : f < .75 ? 3 : 0; }
      H = vec4(bay * .5 - .14, max(.1, pave + .12), min(top + .1, pave + 4.2), 0.); mw = H.x > 1.3 ? H.x : 1e3; meet = 2.45 - H.y; gk = 1.; dep = .16; blind = 0.; lit = 1.; rm = vec3(max(bay * 1.5, 2.), fh, 7.); rx = U - mg - (g + .5) * 3. * bay - x; fr = .06; br = .035; if (isDoor) { H.y = pave - .05; content = 5; } course = 0.; reveal = frame; plinth = .12;
    } else {                                                       // the back: a few small windows, a shutter, a steel door
      hole = hole && hb < .74; H = vec4(min(.5, bay * .5 - .2), max(1.5, pave + 1.4), min(top, pave + 2.7), 0.); meet = (H.z - H.y) * .5; blind = .7; dep = .1; if (hb < .12 && bay > 2.6) { H = vec4(min(1.5, bay * .5 - .2), pave - .1, pave + 3., 0.); content = 2; } else if (hb < .26) { H = vec4(.5, pave - .1, pave + 2.1, 0.); content = 6; } plinth = .3; tint *= .82;
    }
  } else if (type == 5) {                                          // a shopfront; its design row is laid out differently (see signs.js)
    x = U - L * .5; float W2 = L * .5, side = a3.x, dx = side * (W2 - .72); y = V; tint = a0.rgb; trim = a0.rgb; reveal = a0.rgb * .8; lay = -1.; course = 0.; content = 3; lit = 1.; rm = vec3(W2, max(a6.x + .3, 3.1), 6.5); warm = a4.rgb; fl = 0.; id = seed; look = int(a0.w + .5) - 1; film = int(a5.y + .5); ink = a7.rgb; float head = a6.x, dw = a6.y; blind = 0.; fr = .05; br = a2.w < .5 ? .022 : .016; hole = true; gk = 1.; dep = .1; frame = a2.rgb;
    dx = side * (W2 - dw - .12); if (abs(x - dx) < dw && abs(side) < 2.) { p.x = x - dx; ox = dx; if (V > 2.36 && a2.w < .5) H = vec4(dw - .1, 2.4, head, 0.); else { H = vec4(dw - .08, V - hg - .05, a2.w < .5 ? 2.3 : head, 0.); dep = a4.w; content = 5; if (a2.w > 2.5) meet = 2.32 - H.y; } p.y = V; }
    else { float l = abs(side) > 1.5 || x < dx ? -W2 + .1 : dx + dw, r = abs(side) > 1.5 || x > dx ? W2 - .1 : dx - dw, c = (l + r) * .5; p = vec2(x - c, V); ox = c; H = vec4((r - l) * .5, max(a3.y, V - hg + .12), head, 0.); mw = 2. * H.x / max(floor(2. * H.x / a3.w + .5), 1.); meet = a3.z - H.y; if (H.x < .12) hole = false; }
    if (a2.w > 1.5 && a2.w < 2.5) { content = 2; H = vec4(W2 - .1, V - hg - .05, 2.9, 0.); p = vec2(x, V); mw = 1e3; dep = .12; }
    if (V < H.y && a3.y > .3) { float s = sdB(vec2(p.x, V), vec2(0., (V - hg + H.y) * .5 + .04), vec2(H.x - .1, (H.y - V + hg) * .5 - .12)); bev += ln(s, .02, pm) * (abs(s) < .05 && abs(p.x) > H.x - .14 ? vec2(-sign(p.x), 0.) : vec2(0., V < H.y * .5 ? 1. : -1.)); }
  } else if (type == 6) {                                          // the front of a dormer
    p = vec2(U - L * .5, V); H = vec4(L * .5 - .16, .22, fh - .14, a6.y * (L * .5 - .16)); mw = H.x; meet = (H.z - H.y) * .5; tint = trim; dep = .1; hole = true; course = 0.; rm = vec3(L * .5, fh, 3.); lay = -1.;
  }

  if (kind >= 8 && kind <= 10) {                                   // the three that are like nothing else
    if (kind == 8) {                                               // Selfridges: aluminium discs on a blue skin
      vec2 S = vec2(.84, .73); vec2 P = vec2(U, vP.y); vec2 q = P + clamp(e, -3., 3.) * .09; float far = smoothstep(.1, .34, pm);
      #define CELL(v, o) vec2 o; { float r = floor((v).y / S.y); o = vec2((fract((v).x / S.x + mod(r, 2.) * .5) - .5) * S.x, (fract((v).y / S.y) - .5) * S.y); }
      CELL(P, l) float d = length(l), k = ed(d - .33, pm); CELL(q + st * .09, s) float shade = sunny ? ed(length(s) - .33, pm + .02) : 0.;
      k = mix(k, .56, far); gC = mix(vec3(.012, .045, .19) * (.8 + .4 * vn(P * .6)), vec3(.86, .87, .89), k); gM = k; gR = mix(.5, .3, k); vec2 dish = l * -.55 + smoothstep(.26, .33, d) * l * 1.6; gN = normalize(vec3(mix(dish, vec2(0.), far) * k, 1.)); gS = mix(1. - shade * .9, 1., k); gA = mix(.62 + .38 * smoothstep(.3, .45, d), 1., k); gRf = k * .85; return;
    }
    if (kind == 9) {                                               // Library of Birmingham: rings in front of gold and glass
      vec2 P = vec2(U, V), q = P + clamp(e, -2.5, 2.5) * .8, q1 = P + clamp(e, -4., 4.) * .12; float g = mod(floor(q.y / 4.2), 2.), wv = pm * 1.2;
      #define RING(v, S, R) (length(mod(v, S) - S * .5) - R)
      #define BIG(v) max(ln(RING(v, 5.4, 2.58), .13, wv), ln(RING((v) + 2.7, 5.4, 2.58), .13, wv))
      float big = BIG(P), small = max(ln(RING(q1, 1.8, .85), .055, wv), ln(RING(q1 + .9, 1.8, .85), .055, wv)), bs = sunny ? BIG(q + st * .8) : 0., ss = sunny ? max(ln(RING(q + st * .68, 1.8, .85), .055, wv), ln(RING(q + st * .68 + .9, 1.8, .85), .055, wv)) : 0.;
      vec3 gold = vec3(.86, .56, .16); float mull = max(ln(fract(q.x / 1.4) - .5, .02, px.x / 1.4), ln(fract(q.y / 4.2) - .5, .02, px.y / 4.2)); float w = step(.5, g);
      gC = mix(gold, vec3(.03, .045, .06), w); gM = mix(.85, 0., w); gR = mix(.38, .06, w); gG = w; gSpec = mix(vec3(.04), vec3(.2, .24, .28), w); gC = mix(gC, vec3(.12), mull); gRf = w * .9; gA = .8; gS = 1. - max(bs, ss) * .85; gN = vec3((h2(floor(vec2(q.x / 1.4, q.y / 4.2))) - .5) * .04, 0., 1.); if (w > .5) gE = vec3(.05, .055, .05) * (.4 + h2(floor(vec2(q.x / 1.4, q.y / 4.2)) + 7.));
      if (a6.w > .5) { gC = gold * (.8 + .2 * step(.5, fract(q.x / .7))); gM = .85; gR = .34; gG = 0.; gRf = .3; gE = vec3(0.); gSpec = vec3(.04); }
      gC = mix(gC, vec3(.5, .51, .53), small); gM = mix(gM, .25, small); gR = mix(gR, .35, small); gG *= 1. - small; gRf *= 1. - small; gE *= 1. - small; gS = mix(gS, 1. - bs * .5, small);
      gC = mix(gC, vec3(.02), big); gM = mix(gM, 0., big); gR = mix(gR, .4, big); gG *= 1. - big; gRf *= 1. - big; gE *= 1. - big; gS = mix(gS, 1., big); gA = mix(gA, 1., max(big, small)); return;
    }
    vec2 P = vec2(U, V); vec2 c = vec2(mod(U + 9., 46.) - 23., V - fh * nS * .5); float lens = abs(c.y) - 3.4 * (1. - pow(min(abs(c.x) / 15., 1.), 2.)); float k = ed(lens, pm);   // New Street station: rippling polished steel with eyes in it
    vec2 w = vec2(vn(P * vec2(.09, .2) + 3.) - vn(P * vec2(.09, .2) + vec2(3.5, 3.)), (vn(P * vec2(.06, .24) + 9.) - vn(P * vec2(.06, .24) + vec2(9., 9.6))) * 1.3) * .34 + vec2(0., sin(V * .8 + sin(U * .09) * 1.7) * .085); float seam = max(ln(fract(U / 2.6) - .5, .004, px.x / 2.6), ln(fract(V / 1.25) - .5, .007, px.y / 1.25)); w += (vec2(h2(floor(vec2(U / 2.6 + .5, V / 1.25 + .5))), h2(floor(vec2(U / 2.6 + .5, V / 1.25 + .5)) + 9.)) - .5) * .022;
    gN = normalize(vec3(w, 1.)); gC = vec3(.8, .81, .82) * (1. - seam * .6); gM = 1.; gR = .13; gRf = 1.; float rim = ed(abs(lens) - .22, pm); gC = mix(gC, vec3(.02, .02, .025), k); gM = mix(gM, 0., k); gN = normalize(mix(gN, vec3(0., 0., 1.), k)); gG = k; gSpec = mix(gSpec, vec3(.08), k);
    float led = vn(vec2(U * .11 + rs * 9., V * .16)); gE = k * (1. - rim) * mix(vec3(.02, .1, .35), mix(vec3(.4, .05, .3), vec3(.9, .45, .1), smoothstep(.5, .85, led)), smoothstep(.2, .6, led)) * .5 * (.75 + .25 * near * step(.3, fract(U * 9.)) * step(.3, fract(V * 9.))); return;
  }

  // ---- the wall
  float big = vn(vec2(U, vP.y) * .23 + seed * 91.), mid = vn(vec2(U * 1.9, vP.y * .55) + seed * 37.), fine = grain(vec2(U, vP.y), gx, gy); vec2 nn = vec2(0.); vec3 c = vec3(.92 + .14 * fine);
  if (lay > -.5) { c = scan(lay, vec2(U + seed * 13., vP.y), gx, gy, size, nn); if (lay > 2.5) { c = mix(vec3(1.), c, .8); nn *= .7; } }
  if (course > .01) { float r = floor(vP.y / course), bw = course * a5.z, ux = U + mod(r, 2.) * bw * .5, jw = rustic > .5 && type == 2 ? .022 : .005, a = ln((fract(vP.y / course + .5) - .5) * course, jw, px.y), b = rustic > .5 && type == 2 ? 0. : ln((fract(ux / bw + .5) - .5) * bw, jw, px.x); joint = max(joint, max(a, b)); c *= 1. + (h2(vec2(floor(ux / bw), r + seed * 50.)) - .5) * .17 * near; if (jw > .01) { float f = (fract(vP.y / course + .5) - .5) * course; bev.y += near * (smoothstep(.05, .02, abs(f)) * -sign(f)) * .7; } }
  c *= tint; c = mix(c, trim * (.84 + .28 * fine) * (1. + .22 * lift), tm); nn *= 1. - .78 * tm;
  c *= 1. - joint * .45;
  float drip = vn(vec2(U * 5.3, vP.y * .32) + seed * 11.); c *= mix(1.06, mix(.66, .92, mid), smoothstep(.35, .85, big) * .55) * (1. - .16 * smoothstep(.55, .95, drip)); c *= 1. - .3 * smoothstep(1.1, .0, hg) * (.4 + .6 * mid);
  if (plinth > 0. && type != 5) { float k = ed(hg - plinth, px.y); c = mix(c, (type == 3 ? vec3(.09, .09, .095) : trim * .62) * (.8 + .35 * fine), k); bev.y += ln(hg - plinth, .015, px.y); }
  // Rain tracks from sill ends. The masonry beneath projecting bands stays darker.
  if (kind == 0 || kind == 2 || type == 2) {
    float below = H.y - y - .14, end = abs(abs(x) - ow - .065);
    float run = (1. - smoothstep(.01, .22 + px.x, end)) * smoothstep(-.04, .03, below)
                * (1. - smoothstep(.08, .45 + .65 * drip, below));
    float under = smoothstep(0., .03, below) * (1. - smoothstep(.02, .36, below)) * smoothstep(ow + .22, ow - .1, abs(x));
    float soot = step(.01, ow) * (.38 * run + .15 * under + .18 * smoothstep(.72, 1., drip) * tm)
                 * (.5 + .5 * mid + .3 * fine);
    c *= 1. - soot * vec3(.97, .93, .86);
  }
  if (type != 5) {
    float splash = 1. - smoothstep(.035, .22 + .42 * mid + .08 * fine, hg);
    c *= 1. - splash * (.21 + .26 * drip);
  }
  gC = c; gN = normalize(vec3(nn * .85 + bev * .8, 1.)); gS = 1. - sh; gA = 1. - (sunny ? .16 : .3) * sh; gR = type == 5 ? .42 : lay > 3.5 && lay < 4.5 ? .82 : .88; if (type == 1 && (kind == 5 || kind == 6 || kind == 11 || kind == 12)) gR = .45;
  if (!hole) return;

  // ---- the hole
  float sd = sdH(p, H), cov = ed(sd, abs(p.x) - H.x > max(H.y - p.y, p.y - H.z) ? px.x : px.y); if (sd > 0.) { gA *= 1. - .22 * smoothstep(.12, 0., sd); }
  if (cov < .003) return;
  vec3 rn; float t = trace(p, e, H, dep, rn); vec2 q = p + e * t; float ls = sunny ? ed(sdH(q + st * t, H), pm * 1.4 + .012) : 0.;
  vec3 hc = reveal * (.86 + .14 * fine), hn = rn, he = vec3(0.), hs = vec3(.04); float hr = .85, hm = 0., hG = 0., ha = mix(.9, .55, t / dep), rf = 0.;
  if (t > dep - 1e-4) {
    float de = -sdH(q, H), f = ed(de - fr, pm), hx = q.x + H.x, hy = q.y - H.y; f = max(f, ln(mod(hx + mw * .5, mw) - mw * .5, br * (gk > .5 ? 1.4 : 1.), px.x)); f = max(f, ln(mod(hy + mh * .5, mh) - mh * .5, br, px.y)); f = max(f, ln(hy - meet, gk > .5 ? .035 : .026, px.y)); ha = mix(.5, 1., smoothstep(0., dep * 2.2, de));
    vec3 fc = frame; float up = fr > 0. ? 1. : 0.; hn = vec3(0., 0., 1.); float solid = 0.;
    if (content == 1) {                                            // a panelled front door under a fanlight
      float tb = H.y + 2.35; if (q.y < tb) { vec2 g = vec2((q.x) / H.x, (q.y - H.y) / 2.35); vec2 c2 = vec2(abs(g.x) - .47, g.y < .42 ? g.y - .22 : g.y - .7), hs2 = vec2(.3, g.y < .42 ? .13 : .2); float s = max(abs(c2.x) - hs2.x, (abs(c2.y) - hs2.y) * 2.); solid = 1.; hc = mix(a7.rgb * .6 + .02, frame, step(.5, h1(rs * 31.)) * .0); hc = h1(rs * 31.) < .3 ? vec3(.012, .03, .02) : h1(rs * 31.) < .5 ? vec3(.13, .012, .012) : h1(rs * 31.) < .75 ? vec3(.012, .02, .055) : vec3(.016); hn = normalize(vec3(ln(s, .03, pm) * (abs(c2.x) - hs2.x > (abs(c2.y) - hs2.y) * 2. ? vec2(sign(c2.x) * sign(g.x), 0.) : vec2(0., sign(c2.y))) * .7, 1.)); hr = .25; hc = mix(hc, vec3(.7, .5, .18), ed(length(q - vec2(H.x * .72, H.y + 1.05)) - .035, pm) + ed(sdB(q, vec2(0., H.y + 1.12), vec2(.13, .025)), pm)); f = max(ln(q.y - tb, .04, px.y), 0.); hc *= 1. - .7 * ln(abs(q.x) - .008, .004, px.x); } else { mw = H.x; }
    } else if (content == 2) { solid = 1.; f = 0.; hc = frame * .8 + .05; hn = normalize(vec3(0., .75 * sin(q.y * 78.) * near, 1.)); hc *= .8 + .2 * sin(q.y * 78. + 1.) * near; hr = .5; hm = .3; hc *= .8 + .3 * vn(q * vec2(2., .7) + seed * 9.);
    } else if (content == 6) { solid = 1.; hc = h1(rs * 7.) < .5 ? vec3(.05, .07, .09) : vec3(.12, .13, .12); hr = .5; hc = mix(hc, vec3(.4), ed(sdB(q, vec2(H.x - .14, H.y + 1.1), vec2(.03, .1)), pm)); f = 0.; }
    if (content == 5) { float hnd = ln(abs(q.x - .0) - .3, .018, px.x) * step(abs(hy - 1.15), .3); f = max(f, ed(abs(q.x) - .0 - .02, px.x) * (type == 3 ? 1. : 0.)); f = max(f, ed(hy - .22, px.y)); fc = mix(fc, vec3(.62), hnd); f = max(f, hnd); }
    if (panel > .5) { solid = 1.; hc = pcol * (.92 + .16 * h2(vec2(bi, fl + 31.))); hr = gk > 1.5 ? .12 : .4; hG = gk > 1.5 ? 1. : 0.; hs = gk > 1.5 ? a7.rgb * .5 + .1 : hs; rf = hG; }
    if (solid < .5) {
      // glass, blinds just behind it, and the room
      vec3 F0 = gk > 1.5 ? a5.www * (.55 + a7.rgb * 1.2) : vec3(gk > .5 ? .1 : .075); vec2 pane = floor(vec2(hx / mw, meet > 0. ? step(meet, hy) : hy / mh)); float hp = h2(pane + id * 91.);
      // Slight bow between the glazing bars, and grime caught along the seal.
      float rim = 1. - smoothstep(fr, fr + .14, de);
      vec2 bow = vec2(sin(hx * 6.283 / min(mw, 2.7)), sin(hy * 6.283 / min(mh, 2.4)));
      hs = F0 * mix(vec3(.9, 1., 1.03), vec3(1.06, 1.02, .98), hp) * (.96 + .18 * hp);
      hr = .046 + .028 * hp + .13 * rim * drip;
      hG = 1.; rf = 1.;
      vec2 tilt = (vec2(hp, h1(hp * 57.)) - .5) * (gk > 1.5 ? .008 : gk > .5 ? .014 : .035);
      hn = normalize(vec3(tilt + bow * (.002 + .005 * hp) * near, 1.));
      hc = vec3(.007, .01, .012) + vec3(.048, .045, .04) * rim * drip;
      float hs1 = h1(id * 331. + 1.), hs3 = h1(id * 77. + 5.); if (content == 4) { hs = vec3(0.); hG = 0.; rf = 0.; hc = vec3(0.); hr = 1.; }
      float drawn = 0.; vec3 bc = mix(vec3(.62, .6, .55), hs1 < .5 ? vec3(.52, .47, .38) : vec3(.4, .43, .46), hs3);
      if (content == 0 && hs1 < blind) { float a = hs3 < .3 ? .95 : .2 + .5 * h1(id * 19.); if (gk < .5 && hs1 < blind * .45) { drawn = step(H.x * (.45 + .3 * hs3), abs(q.x + ox)); bc *= .75 + .35 * sin(q.x * 60.) * near; } else { drawn = ed(H.z - (H.z - H.y) * a - q.y, px.y); if (gk > .5) bc *= .85 + .2 * near * sin(q.y * 125.); } }
      float ph = max(q.y - (type == 5 ? V - hg : type == 2 || type == 3 ? y - hg : 0.), 0.), dn = max(-dot(vP - cameraPosition, N), .3);
      vec3 in0 = look >= 0 ? inside(vec2(q.x + ox + rx, ph), e, rm, look, id * 7. + seed + rs, warm, pm, dn) : room(vec3(q.x + ox, max(q.y - (type == 5 ? V - hg : type == 2 || type == 3 ? .2 : 0.), .0), 0.), e, rm, id * 77. + seed, content == 4 ? .12 : type == 5 ? 1. : type == 3 ? .55 : step(hs3, lit), content == 4 ? vec3(.9, 1., .85) : warm);
      if (content == 4) { in0 *= vec3(.55, .56, .55); in0 += vec3(.02) * exp(-abs(e.y)); }
      if (a1.w < 14.5 && (content == 3 || (content == 5 && type == 5))) {           // the window display stands half a metre behind the glass
        vec2 dq = q + e * .5; float k = a1.w, u = fract((dq.x + ox) / 4. + seed * 7.), v = (dq.y - .42) / 2.05; vec4 s = vec4(0.);
        if (v > .01 && v < .99 && abs(dq.x + ox) < L * .5 && content == 3) { vec2 cell = vec2(mod(k, 4.), floor(k / 4.)); s = textureGrad(uShow, (cell + vec2(clamp(u, .004, .996), 1. - v)) / 4., gx / vec2(16., -8.2), gy / vec2(16., -8.2)); }
        // Track lights pick out merchandise below. Leave the back of the shop
        // darker, particularly between pools of light and behind the plinth.
        float lampX = fract((dq.x + ox) / 1.45 + seed) - .5;
        float beam = exp(-lampX * lampX * (5. + 18. * max(v, 0.)));
        float falloff = .46 + .54 * smoothstep(-.1, .75, v);
        vec3 goods = s.rgb * (warm * (.23 + .42 * beam) + .04) * falloff;
        in0 = mix(in0 * .8, goods, s.a);
        if (dq.y < .42 && content == 3) in0 = vec3(.095, .076, .057) * (.5 + .5 * beam);
        if (a1.w > 3.5 && a1.w < 4.5 && q.y < 1.55 && a2.w < .5) { float et = .6 + .4 * vn(q * 5.); drawn = .72; bc = vec3(.5, .52, .5) * et; }   // etched glass in a pub
      }
      if (gk > 1.5) drawn *= .3;                                    // coated glass hides the blinds
      hc = mix(hc, bc * .8, drawn); he = in0 * (1. - drawn) * (gk > 1.5 ? .55 : look >= 0 ? .74 : .9);
      if (film > 0 && ph < 2.4) {                                  // whitewash, frosted dots, opening hours, posters: stuck on the glass
        vec4 s = textureLod(uRooms, (vec2(float(film - 1) * 512., 2560.) + 2. + vec2(fract((q.x + ox + rx + rm.x) / 4.8), 1. - ph / 2.4) * vec2(508., 252.)) / PIC, log2(max(pm * 106., 1.)));
        hc = mix(hc, s.rgb * ink * .8, s.a); he *= 1. - s.a * (film == 2 || film == 6 ? .72 : .97); hs *= 1. - .4 * s.a;
      }
      if (content != 4) {
        // At a grazing angle the street takes over from the view through the pane.
        float through = 1. - pow(1. - clamp(-dot(rd, N), 0., 1.), 5.);
        he *= through * (1. - rim * .38) * (.92 + .12 * hp);
      }
    }
    if (content != 4) { float bv = ln(de - fr, .012, pm) * near; hc = mix(hc, fc, f); hr = mix(hr, .45, f); hm *= 1. - f; hG *= 1. - f; rf *= 1. - f; he *= 1. - f; hs = mix(hs, vec3(.04), f); hn = normalize(mix(hn, vec3(0., 0., 1.), f)); }
    else { hc = mix(hc, tint * .8, f); he *= 1. - f; }
  }
  gC = mix(gC, hc, cov); gN = normalize(mix(gN, hn, cov)); gE = he * cov; gR = mix(gR, hr, cov); gM = hm * cov; gG = hG * cov; gRf = rf * cov; gSpec = mix(gSpec, hs, cov); gS = mix(gS, ls, cov); gA = mix(gA, ha, cov);
  if (kind == 7 && a6.w > .5 && V < nS * fh) { float w = .03 + min(abs(e.x) * .07, .13), o = -sign(e.x) * (w - .03), k = ln((fract(U / .32) - .5) * .32 + o, w, px.x); gC = mix(gC, pcol * (.8 + .2 * fine), k); gE *= 1. - k; gR = mix(gR, .5, k); gN = normalize(mix(gN, vec3(-sign(e.x) * .6 * step(.031, w), 0., 1.), k)); gS = mix(gS, 1., k); gA = mix(gA, 1., k); }
}
`;

/** The material for all walls. `design` is a float texture, 8 texels per building or shop; `show` holds the window displays, `pics` the rooms. */
export function wallMaterial(ctx, scans, design, show, pics) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, shadowSide: THREE.DoubleSide }), uni = { ...commonUniforms(ctx, scans), uD: { value: design }, uShow: { value: show }, uRooms: { value: pics }, uOpposite: { value: reflectedStreet() } };
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = 'attribute vec4 aW, aX, aY; varying vec3 vP, vNw, vW; flat varying vec4 vX, vY; flat varying float vRow;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNw = normal; vW = aW.xyz; vRow = aW.w; vX = aX; vY = aY;');
    s.fragmentShader = COMMON + PARS + s.fragmentShader
      .replace('#include <map_fragment>', 'build(); diffuseColor.rgb = gC;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;')
      .replace('#include <normal_fragment_maps>', 'vec3 wn = normalize(gT * gN.x + vec3(0., gN.y, 0.) + gNw * gN.z); normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = gE;')
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        material.specularColor = gSpec; material.specularColorBlended = mix(gSpec, diffuseColor.rgb, metalnessFactor);
        vec2 sky = cityAt(vP, gNw); { float far = smoothstep(uFar.x, uFar.y, distance(vP.xz, cameraPosition.xz)); gS *= mix(1., mix(sky.g, 1., smoothstep(3., 20., vW.z)), far); } sky.r = mix(sky.r, 1., clamp(vW.z / 34., 0., .85));`)
      .replace('#include <lights_fragment_begin>', SUNNY)
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('radiance += iblRadiance;', 'if (gRf > .002) { vec4 o = street(reflect(normalize(vP - cameraPosition), wn)); iblRadiance = mix(iblRadiance, o.rgb, o.a * gRf); } radiance += iblRadiance;'))
      .replace('#include <aomap_fragment>', `{ float sv = (.2 + .8 * sky.r) * gA; reflectedLight.indirectDiffuse *= sv; reflectedLight.indirectSpecular *= mix(sv, .85, gRf);
        
        reflectedLight.indirectDiffuse += material.diffuseContribution * vec3(1., .91, .79) * gA * (GROUNDLIGHT * (1. - wn.y) + .16 * max(dot(-gNw, uSun), 0.) * smoothstep(60., 12., vY.x)); }                 // light thrown back by the pavement and by the sunny side of the street`);
  };
  m.customProgramCacheKey = () => 'brum-wall'; return standIn(m, plainWalls(ctx.phone));
}

/** The stand-in for the walls: one tone behind each window, no mirrored street, and (but for phones, which keep it) none of the three buildings that are like nothing else. */
export const plainWalls = phone => (f, cut) => {
  // a phone keeps the shops, bars and offices behind the glass, a few lookups in a picture; only the rooms made up on the spot go
  f = cut(f, 'vec3 in0 = look >= 0', '\n', 'vec3 in0 = ' + (phone ? 'look >= 0 ? inside(vec2(q.x + ox + rx, ph), e, rm, look, id * 7. + seed + rs, warm, pm, dn) : ' : '') + '(vec3(.05, .052, .055) + warm * (content == 3 || content == 5 ? .16 : .13 * step(hs3, lit))) * (.6 + .8 * h1(id * 77.));').replace(...NOSTREET);
  return phone ? f : cut(f, '  if (kind >= 8 && kind <= 10) {', '  // ---- the wall\n');
};

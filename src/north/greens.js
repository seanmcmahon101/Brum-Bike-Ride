// Trees of the suburbs, woods and their undergrowth. 25 kinds, 76 skeletons, and every tree with its own size, lean, bulges, colour and density.
// Near and middle models are one BatchedMesh whose list of draws is written here: one call for the picture, one for the shadows.
// From about 115 m on a tree is a card with a picture of the middle model, baked at the start with its normals, and lit by the same shader: one instanced call for all.
// Everything about a tree is in four texels of one picture, which all three read: { x, y, z, yaw } { sx, sy, lean x, lean z } { leaf colour, density } { lod, bulge, its phase, skeleton * 16 + dark * 2 + mirrored }.
// Which tree stands where: greens-plant.js. Skeletons: greens-grow.js. Pictures: greens-paint.js.
import * as THREE from 'three';
import { PHONE, breathe } from '../slim.js';
import { cityLight } from '../world.js';
import { leafTexture, barkTexture } from './greens-paint.js';
import { MODELS, grow } from './greens-grow.js';
import { plant, solids as hard, look, demo } from './greens-plant.js';
import { KEEP } from './yards-survey.js';
// no tree grows through a landmark that is bigger than the survey thought
const shut = o => KEEP.some(([x, z, w, l]) => Math.abs(o.x - x) < w + 3 && Math.abs(o.z - z) < l + 3), solids = items => hard(items.filter(o => !shut(o)));
export { solids, look, demo };

const { PI, sin, cos, sqrt, min, max, hypot, ceil, floor } = Math, DRAWS = 4096, ROW = 64, VIEWS = 3, CELL = PHONE ? [64, 96] : [128, 192], COLS = 16, FAR = 900;

// ---- the parts of the shaders that all levels share
const unpack = `
  float gMirror, gDark, gModel, gLod; vec3 gOrg; vec4 gT1, gT2, gT3; mat3 gRot;
  mat4 raise(mat4 t) { gT1 = t[1]; gT2 = t[2]; gT3 = t[3]; gOrg = t[0].xyz; float f = t[3].w; gModel = floor(f / 16.); f -= gModel * 16.; gDark = floor(f * .5) / 7.; gMirror = 1. - 2. * mod(f, 2.); gLod = t[3].x;
    float c = cos(t[0].w), s = sin(t[0].w); vec3 Y = normalize(vec3(t[1].z, 1., t[1].w)), X = vec3(c, 0., -s) * gMirror; X = normalize(X - Y * dot(X, Y)); vec3 Z = cross(X, Y) * gMirror;
    return mat4(vec4(X * t[1].x, 0.), vec4(Y * t[1].y, 0.), vec4(Z * t[1].x, 0.), vec4(gOrg, 1.)); }
  /* every tree has its own bulges: wider here, narrower there, a slow bend; nothing moves at the foot */
  vec2 bulge(float y) { return vec2(1. + gT3.y * sin(y * .62 + gT3.z) * smoothstep(1.2, 4.5, y), gT3.y * 2.2 * sin(y * .33 + gT3.z * 2.) * smoothstep(.8, 6., y)); }
  /* inside a wood little light comes down to the lower branches */
  float gloom(float y) { return 1. - gDark * .62 * (1. - smoothstep(3., 15., y)); }\n`;
const windy = `uniform float uTime; uniform vec3 uEye; attribute vec4 aT;
  vec3 blow(vec3 p, vec3 o) { float ph = gT3.z * 3., gust = .6 + .4 * sin(uTime * .37 + ph * .6), top = min(p.y / 12., 1.6); vec3 d = vec3(sin(uTime * .9 + ph) + .5 * sin(uTime * 1.9 + ph * 2.), 0., .6 * cos(uTime * .8 + ph)) * .05 * top * top * gust;
    float k = aT.z / 255., q = aT.w / 255. * 6.283; d += vec3(sin(uTime * 1.7 + q + ph), .6 * sin(uTime * 2.3 + q * 2.), cos(uTime * 1.5 + q)) * .045 * k * gust; if (aT.x > 9.5) d += normal * sin(uTime * 5.3 + q * 5. + p.x * 9. + p.z * 7.) * .014 * gust; return d; }\n`;
const place = `vec3 transformed = position; { vec2 b = bulge(position.y * gT1.y); transformed.xz *= b.x; transformed.x += b.y / gT1.x * .5; transformed += blow(position, gOrg); } vT = vec4(aT.x, aT.y / 255. * gloom(position.y * gT1.y), aT.zw / 255.);
  if (aT.x > 9.5) { float own = floor(uv.x / 2048.); vLeaf = vec2(uv.x - own * 2048., uv.y) / 2048.; vCard = fract(own / 32. + vT.w * .031 + .007); } else { vLeaf = uv / 2048.; vCard = 0.; }`;
const batching = ['#include <batching_vertex>', 'int gId = int(getIndirectIndex(gl_DrawID)); int gLevel = gId >> 20; mat4 batchingMatrix = raise(getBatchingMatrix(float(gId & 1048575)));'];
const paper = `const vec3 PALE = vec3(.35, .47, .23);   // what the painted leaves are on average: divided out, so that a tree has the colour it was given
  uniform float uGain[160]; float gRaw, gSoft; float leafAlpha(float a, vec2 uv, float layer) { vec2 u = dFdx(uv) * 512., v = dFdy(uv) * 512.; float m = clamp(.5 * log2(max(dot(u, u), dot(v, v))), 0., 6.9); gRaw = a; gSoft = smoothstep(2.8, 5., m); int i = int(layer) * 8 + int(m); return min(1., a * mix(uGain[i], uGain[i + 1], fract(m)) * (1.1 + .4 * step(12.5, layer) * smoothstep(3., 5.6, m))); }\n`;
const leafLight = `#include <lights_fragment_begin>
  if (isLeaf > .5) { vec3 L = directLight.direction; float wrap = saturate((dot(normal, L) + .35) / 1.35) - saturate(dot(normal, L)), through = pow(saturate(dot(geometryViewDir, -L)), 2.); vec3 tc = diffuseColor.rgb * vec3(1.35, 1.5, .5);
    reflectedLight.directDiffuse *= .86; reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * (diffuseColor.rgb * wrap * .7 + tc * (.16 + .3 * saturate(-dot(normal, L)) + 1. * through) * smoothstep(.2, .8, gLight)); }`;
const leafShade = `#include <aomap_fragment>
  { float k = mix(.35 + .65 * gLight, .42 + .78 * gLight * gLight, isLeaf); reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(1.22, 1.18, .97), isLeaf); reflectedLight.indirectDiffuse *= k; float face = saturate(dot(normal, geometryViewDir) * 2.); reflectedLight.indirectSpecular *= k * mix(1., .3 * face, isLeaf); reflectedLight.directDiffuse *= mix(1., mix(.6, 1.08, gLight), isLeaf) * gSelf; reflectedLight.directSpecular *= mix(1., .6 * face, isLeaf) * gSelf * gGloss; }`;
/** Near, a leaf has an edge. Far off a card of leaves is a few pixels: then the sky shines through in proportion (and not every card lets the same samples through), or it would look like one big leaf. */
const edges = n => `{ float a = diffuseColor.a, sharp = smoothstep(alphaTest, alphaTest + fwidth(a), a), soft = saturate(gRaw * (1.4 + (${n} - .5) * .8)); diffuseColor.a = isLeaf > .5 ? mix(sharp, soft, gSoft * .85) : sharp; if (diffuseColor.a < .1) discard; }`;
/** Soft leaf edges by sample coverage; the blending keeps the canvas opaque (see src/trees.js). */
const cutout = () => new THREE.MeshStandardMaterial({ roughness: .62, side: THREE.DoubleSide, alphaTest: .5, alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });

/** The near and middle models. Instead of asking a thousand instances every frame, it draws the lists it is given: one for the camera, one for the sun. */
class Grove extends THREE.BatchedMesh {
  constructor(geos, tree) {
    let v = 0, i = 0; for (const g of geos) { v += g.attributes.position.count; i += g.index.count; } super(DRAWS, v, i, null); this.frustumCulled = this.perObjectFrustumCulled = this.sortObjects = false; this._matricesTexture.dispose(); this._matricesTexture = tree;
    const ids = geos.map(g => this.addGeometry(g)); this.start = Int32Array.from(ids, k => this._geometryInfo[k].start * 4); this.count = Int32Array.from(ids, k => this._geometryInfo[k].count); this.lists = [0, 1, 2].map(k => ({ starts: new Int32Array(DRAWS), counts: new Int32Array(DRAWS), n: 0, ids: k ? this._createIndirectTexture() : this._indirectTexture }));
  }
  /** tree i as skeleton m, level 0 near, 1 middle, 2 shade */
  push(l, i, m, level) { const n = l.n; if (n === DRAWS) return; const g = m * 3 + level; l.starts[n] = this.start[g]; l.counts[n] = this.count[g]; l.ids.image.data[n] = level << 20 | i; l.n++; }
  _updateDrawParameters(camera, geometry, material) { const l = this.lists[material.isShaderMaterial ? 2 : camera.isOrthographicCamera ? 1 : 0]; if (!material.isShaderMaterial) { l.n = 0; this.gather(l, camera); } this._multiDrawStarts = l.starts; this._multiDrawCounts = l.counts; this._multiDrawCount = l.n; this._multiDrawBytesPerElement = 4; this._indirectTexture = l.ids; l.ids.needsUpdate = true; }
}

export async function create(ctx) {
  const { NW: W, phone, camera } = ctx, group = new THREE.Group(), leaves = leafTexture(), bark = (await breathe(), barkTexture()), M = MODELS.length, uTime = { value: 0 }, uEye = { value: new THREE.Vector3() }, uSun = { value: W.sunDir };
  const N1 = phone ? 18 : 36, N2 = N1 + 9, F1 = +ctx.q.get('treefar') || (phone ? 60 : 104), F2 = F1 + 20, bands = `const vec4 BAND = vec4(${N1}., ${N2}., ${F1}., ${F2}.);\n`;

  // ---- the picture with the trees
  let cap = 8192, top = 0, tree; const free = []; let X = new Float64Array(cap), Z = new Float64Array(cap), Y = new Float32Array(cap), H = new Float32Array(cap), RR = new Float32Array(cap), LOD = new Float32Array(cap), SK = new Uint8Array(cap);
  const canvas = n => { const t = new THREE.DataTexture(new Float32Array(n * 16), ROW * 4, n / ROW, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; }; tree = canvas(cap); const tTree = { value: tree };

  const geos = []; for (let i = 0; i < M; i++) { await breathe(); geos.push(...grow(i)); } await breathe();
  const grove = new Grove(geos, tree);

  // ---- bake: every middle model from three sides, colour and (normal, light) into two pictures with one draw call
  const frames = Array.from({ length: M }, (_, m) => { const p = geos[m * 3 + 1].attributes.position.array; let r = 0, h = 0; for (let i = 0; i < p.length; i += 3) { r = max(r, p[i] * p[i] + p[i + 2] * p[i + 2]); h = max(h, p[i + 1]); } return new THREE.Vector4(sqrt(r) * 1.02, -.12, h * 1.015, 0); }), uFrame = { value: frames };
  const rows = ceil(M * VIEWS / COLS), size = [COLS * CELL[0], rows * CELL[1]], atlas = new THREE.WebGLRenderTarget(size[0], size[1], { count: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 2 });
  {
    const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, glslVersion: THREE.GLSL3, uniforms: { tLeaf: { value: leaves }, tBark: { value: bark }, uFrame }, vertexShader: `#include <batching_pars_vertex>
        uniform vec4 uFrame[${M}]; attribute vec4 aT; out vec3 vN; out vec2 vLeaf; out vec2 vK;
        void main() { int id = int(getIndirectIndex(gl_DrawID)); float a = float(id % ${VIEWS}) * ${(2 * PI / VIEWS).toFixed(6)}; vec4 f = uFrame[id / ${VIEWS}]; vec3 r = vec3(cos(a), 0., -sin(a)), d = vec3(sin(a), 0., cos(a));
          vN = vec3(dot(normal, r), normal.y, dot(normal, d)); vK = aT.xy; vLeaf = aT.x > 9.5 ? vec2(mod(uv.x, 2048.), uv.y) / 2048. : uv / 2048.;
          vec2 c = vec2(id % ${COLS}, id / ${COLS}), p = vec2(.5 + .5 * dot(position, r) / f.x, (position.y - f.y) / (f.z - f.y)); gl_Position = vec4((c + clamp(p, .004, .996)) / vec2(${COLS}., ${rows}.) * 2. - 1., -dot(position, d) / 40., 1.); }`,
      fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray tLeaf, tBark; in vec3 vN; in vec2 vLeaf; in vec2 vK; layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oN;
        void main() { bool leaf = vK.x > 9.5; vec4 a = texture(tLeaf, vec3(vLeaf, floor(vK.x - 9.5))), b = texture(tBark, vec3(vLeaf, floor(vK.x + .5))); if (leaf && a.a < .42) discard; vec3 c = leaf ? a.rgb : b.rgb * .82; oC = vec4(sqrt(c), 1.); oN = vec4(normalize(vN) * .5 + .5, leaf ? .25 + .75 * vK.y / 255. : 0.); }` });
    const l = grove.lists[2]; for (let i = 0; i < M * VIEWS; i++) { grove.push(l, i, i / VIEWS | 0, 1); l.ids.image.data[i] = i; }
    // clear to a leafy grey: where the smaller versions mix it in, it is neither dark nor a strange direction
    const r = ctx.renderer, s = new THREE.Scene(), target = r.getRenderTarget(), colour = r.getClearColor(new THREE.Color()), alpha = r.getClearAlpha(), auto = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate; grove.material = mat; s.add(grove); r.shadowMap.autoUpdate = false; r.setClearColor(new THREE.Color().setRGB(.56, .66, .5, THREE.LinearSRGBColorSpace), 0); r.setRenderTarget(atlas); r.clear(); r.render(s, camera); r.setRenderTarget(target); r.setClearColor(colour, alpha); r.shadowMap.autoUpdate = auto; r.shadowMap.needsUpdate = need; s.remove(grove); mat.dispose();
  }
  for (const g of geos) g.dispose(); geos.length = 0;

  // ---- near and middle
  const uniforms = s => Object.assign(s.uniforms, { tLeaf: { value: leaves }, tBark: { value: bark }, uGain: { value: leaves.userData.gain }, uTime, uEye, uSun, tTree, uFrame, tC: { value: atlas.textures[0] }, tN: { value: atlas.textures[1] } });
  const mat = cutout(); mat.onBeforeCompile = s => {
    uniforms(s);
    s.vertexShader = `${unpack}${windy}${bands}varying vec4 vT; varying vec2 vLeaf; varying vec2 vFade; flat varying float vCard; flat varying vec4 vTint; varying vec2 vUp;\n` + s.vertexShader.replace(...batching).replace('#include <begin_vertex>', `${place}
      float D = distance(gOrg, uEye) * gLod; vFade = gLevel == 0 ? vec2(1., smoothstep(BAND.x, BAND.y, D)) : vec2(smoothstep(BAND.x, BAND.y, D), smoothstep(BAND.z, BAND.w, D)); vTint = gT2; vUp = vec2(position.y * gT1.y + gT3.z, position.y * gT1.y);`);
    s.fragmentShader = `varying vec4 vT; varying vec2 vLeaf; varying vec2 vFade; flat varying float vCard; flat varying vec4 vTint; varying vec2 vUp; uniform highp sampler2DArray tLeaf, tBark; float isLeaf, gH, gLight, gSelf, gGloss;\n${paper}` + s.fragmentShader
      .replace('#include <map_fragment>', `{ isLeaf = step(9.5, vT.x); float n = isLeaf > .5 ? vCard : fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (n >= vFade.x + step(1., vFade.x) || n < vFade.y) discard; }
        if (isLeaf > .5 && fract(vCard * 41.3 + .37) > vTint.w) discard;
        vec4 lf = texture(tLeaf, vec3(vLeaf, floor(vT.x - 9.5))), bk = texture(tBark, vec3(vLeaf, floor(min(vT.x, 9.) + .5))); gH = bk.a; gLight = vT.y; gSelf = 1.; gGloss = abs(vT.x - 18.) < .5 || abs(vT.x - 28.) < .5 ? .25 : 1.;   // cypress is dull
        if (isLeaf > .5) diffuseColor = vec4(lf.rgb / PALE * vTint.rgb, leafAlpha(lf.a, vLeaf, floor(vT.x - 9.5)));
        else { if (abs(vT.x - 5.) < .5) bk.rgb = mix(vec3(dot(bk.rgb, vec3(.3, .6, .1))) * vec3(1.06, .97, .86), bk.rgb, smoothstep(2.5, 7.5, vUp.y)); /* an old pine is grey below and orange above */ diffuseColor = vec4(bk.rgb * .82 * mix(vec3(1.), vec3(.74, .9, .56), .55 * smoothstep(.45, .8, .5 + .5 * sin(vUp.x * 1.7) * sin(vUp.x * .63 + 1.)) * step(vT.x, 7.5) * step(.5, abs(vT.x - 5.)) * step(.5, abs(vT.x - 3.))), 1.); }`)
      .replace('#include <alphatest_fragment>', edges('fract(vCard * 7.7 + vT.w)')).replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.;
        if (isLeaf < .5) { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float dt = dot(px, r1); vec3 gr = sign(dt) * (dFdx(gH) * r1 + dFdy(gH) * r2); normal = normalize(abs(dt) * normal - .012 * gr); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.9, .58, isLeaf);').replace('#include <lights_fragment_begin>', leafLight).replace('#include <aomap_fragment>', leafShade);
  }; mat.customProgramCacheKey = () => 'greens'; grove.material = cityLight(mat, W);
  const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); depth.onBeforeCompile = s => { uniforms(s); s.vertexShader = `${unpack}${windy}varying vec4 vT; varying vec2 vLeaf; flat varying float vCard;\n` + s.vertexShader.replace(...batching).replace('#include <begin_vertex>', place); s.fragmentShader = 'varying vec4 vT; varying vec2 vLeaf; uniform highp sampler2DArray tLeaf;\n' + paper + s.fragmentShader.replace('#include <map_fragment>', 'float al = leafAlpha(texture(tLeaf, vec3(vLeaf, floor(vT.x - 9.5))).a, vLeaf, floor(vT.x - 9.5)); if (vT.x > 9.5 && al < .5) discard;'); };
  depth.customProgramCacheKey = () => 'greensdepth'; grove.customDepthMaterial = depth; grove.castShadow = grove.receiveShadow = true; group.add(grove);

  // ---- far: a card that turns to the viewer, with the baked side that he would see
  const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]); quad.instanceCount = 0;
  const fm = cutout(); fm.side = THREE.FrontSide; fm.onBeforeCompile = s => {
    uniforms(s);
    s.vertexShader = `${unpack}${bands}uniform highp sampler2D tTree; uniform vec4 uFrame[${M}]; uniform vec3 uEye; varying vec2 vP; flat varying vec4 vTint, vShape, vCell; flat varying vec3 vR, vD, vMore; varying float vGloom; varying vec2 vFade;\n` + s.vertexShader.replace('#include <begin_vertex>', `
      int gx = gl_InstanceID % ${ROW} * 4, gy = gl_InstanceID / ${ROW}; mat4 tr = mat4(texelFetch(tTree, ivec2(gx, gy), 0), texelFetch(tTree, ivec2(gx + 1, gy), 0), texelFetch(tTree, ivec2(gx + 2, gy), 0), texelFetch(tTree, ivec2(gx + 3, gy), 0)); mat4 bm4 = raise(tr);
      vec4 f = uFrame[int(gModel + .5)]; vec3 e = uEye - gOrg; float real = length(e), D = real * gLod, end = ${FAR}. * clamp(f.z * gT1.y / 7., .3, 1.); vD = normalize(vec3(e.x, 0., e.z)); vR = vec3(vD.z, 0., -vD.x); vFade = vec2(smoothstep(BAND.z, BAND.w, D), smoothstep(end * .9, end, real));
      bool gone = gT1.x <= 0. || D < BAND.z || real > end; float w = f.x * gT1.x * 1.18 + .3, y = mix(f.y, f.z, position.y) * gT1.y; vP = vec2(position.x * w, y);
      vec3 transformed = gone ? vec3(0.) : vR * vP.x + vec3(gT1.z * y, y, gT1.w * y); transformed += gOrg; vTint = gT2; vGloom = gloom(y);
      /* which of the three baked sides, in the tree's own turn; near the border between two both are mixed */
      vec3 ax = normalize(bm4[0].xyz); float yaw = tr[0].w, c = cos(yaw), q = sin(yaw); vec2 l = vec2(vD.x * c - vD.z * q, vD.x * q + vD.z * c); l.x *= gMirror; float k = atan(l.x, l.y) / ${(2 * PI / VIEWS).toFixed(6)}, k0 = floor(k + .5), o = k - k0, k1 = k0 + (o < 0. ? -1. : 1.); int base = int(gModel + .5) * ${VIEWS}, a = base + int(mod(k0, ${VIEWS}.)), b = base + int(mod(k1, ${VIEWS}.));
      vCell = vec4(a % ${COLS}, a / ${COLS}, b % ${COLS}, b / ${COLS}); vShape = vec4(f.x * gT1.x, f.y * gT1.y, f.z * gT1.y, gMirror); vMore = vec3(smoothstep(.4, .6, abs(o)), dot(ax, vR), gT3.z); vWarp = gT3.yz;`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nif (gone) gl_Position = vec4(0., 0., 2., 1.);').replace('void main()', 'flat varying vec2 vWarp;\nvoid main()');
    s.fragmentShader = `varying vec2 vP; flat varying vec4 vTint, vShape, vCell; flat varying vec3 vR, vD, vMore; flat varying vec2 vWarp; varying float vGloom; varying vec2 vFade; uniform sampler2D tC, tN; uniform vec3 uSun; float isLeaf, gLight, gSelf, gGloss; vec3 gN;\n${paper}
      float hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `{ float y = vP.y, w = 1. + vWarp.x * sin(y * .62 + vWarp.y) * smoothstep(1.2, 4.5, y), off = vWarp.x * 1.1 * sin(y * .33 + vWarp.y * 2.) * smoothstep(.8, 6., y) * vMore.y;
          vec2 q = vec2(.5 + .5 * vShape.w * (vP.x - off) / w / vShape.x, (y - vShape.y) / (vShape.z - vShape.y)), g = vec2(${size}); if (q.x < .006 || q.x > .994 || q.y < .004 || q.y > .996) discard;
          vec2 cell = floor(q * vec2(26., 38.)); float n = hash2(cell + vMore.z * 17.), n2 = hash2(cell + 91.7 + vMore.z * 5.); if (n >= vFade.x + step(1., vFade.x) || n < vFade.y) discard;
          vec2 dx = dFdx(q) / vec2(${COLS}., ${rows}.), dy = dFdy(q) / vec2(${COLS}., ${rows}.), at = ((n2 < vMore.x ? vCell.zw : vCell.xy) + q) / vec2(${COLS}., ${rows}.); vec4 a = textureGrad(tC, at, dx, dy), b = textureGrad(tN, at, dx, dy); float mip = max(0., .5 * log2(max(dot(dx * g, dx * g), dot(dy * g, dy * g))));
          float cover = a.a * (1.1 + .16 * mip); gRaw = a.a; gSoft = smoothstep(.8, 2.6, mip); isLeaf = step(.12, b.a / max(a.a, .01)); gLight = isLeaf > .5 ? saturate((b.a / max(a.a, .3) - .25) / .75) : .8; float soft = saturate(mip * .32); gLight = mix(gLight, .76, .55 * soft * isLeaf) * vGloom;   // far off, the black holes between the leaves blur into the green
         
          vec3 v = normalize(b.xyz * 2. - 1.); v.x *= vShape.w; gN = normalize(vR * v.x + vec3(0., v.y + .25 * soft, 0.) + vD * (v.z + .35 * soft)); gGloss = .7; a.rgb *= a.rgb; diffuseColor = vec4(isLeaf > .5 ? a.rgb / PALE * vTint.rgb : a.rgb, min(cover, 1.));
          /* the middle model throws shadows on itself; the card has to guess them */ gSelf = mix(1., mix(.42, 1., smoothstep(-.15, .55, dot(gN, uSun) + (gLight - .6) * .7)), isLeaf); }`)
      .replace('#include <alphatest_fragment>', edges('fract(vMore.z * 5.3)')).replace('#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(gN, 0.)).xyz); vec3 nonPerturbedNormal = normal; float faceDirection = 1.;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.9, .58, isLeaf);').replace('#include <lights_fragment_begin>', leafLight).replace('#include <aomap_fragment>', leafShade);
  }; fm.customProgramCacheKey = () => 'greensfar'; const far = new THREE.Mesh(quad, cityLight(fm, W)); far.frustumCulled = false; group.add(far);

  // ---- adding and removing tiles
  let ox = 0, oz = 0, stale = true, next = 1; const tiles = new Map(), dirty = new Set();
  const enlarge = () => { const n = cap * 2, big = a => { const b = new a.constructor(n); b.set(a); return b; }, t = canvas(n); t.image.data.set(tree.image.data); tree.dispose(); tree = tTree.value = grove._matricesTexture = t; X = big(X); Z = big(Z); Y = big(Y); H = big(H); RR = big(RR); LOD = big(LOD); SK = big(SK); near = new Int32Array(n); cap = n; dirty.clear(); };
  const send = () => { if (dirty.size * 6 > cap / ROW) tree.clearUpdateRanges(); else for (const r of dirty) tree.addUpdateRange(r * ROW * 16, ROW * 16); if (dirty.size) tree.needsUpdate = true; dirty.clear(); stale = true; };
  function add(items) {
    const mine = []; for (const o of items) for (const t of plant(o)) { if (shut(t)) continue;
      if (!free.length && top === cap) enlarge(); const i = free.length ? free.pop() : top++, y = o.kind === 'wood' ? W.ground(t.x, t.z) + .07 : o.y; X[i] = t.x; Z[i] = t.z; Y[i] = y; H[i] = t.h; RR[i] = t.r; LOD[i] = t.lod; SK[i] = t.m;
      const d = tree.image.data, k = i * 16; d[k] = t.x - ox; d[k + 1] = y; d[k + 2] = t.z - oz; d[k + 3] = t.yaw; d[k + 4] = t.sx; d[k + 5] = t.sy; d[k + 6] = t.lx; d[k + 7] = t.lz; d[k + 8] = t.c[0]; d[k + 9] = t.c[1]; d[k + 10] = t.c[2]; d[k + 11] = t.dens; d[k + 12] = t.lod; d[k + 13] = t.wa; d[k + 14] = t.wp; d[k + 15] = t.m * 16 + floor(t.dark * 7) * 2 + (t.flip ? 1 : 0); dirty.add(i / ROW | 0); mine.push(i);
    }
    tiles.set(next, Int32Array.from(mine)); quad.instanceCount = top; send(); return next++;
  }
  function remove(id) { const l = tiles.get(id); if (!l) return; for (const i of l) { tree.image.data[i * 16 + 4] = 0; RR[i] = 0; free.push(i); dirty.add(i / ROW | 0); } tiles.delete(id); if (!tiles.size) { top = free.length = 0; quad.instanceCount = 0; } send(); }
  function setOrigin(x, z) { ox = x; oz = z; group.position.set(x, 0, z); const d = tree.image.data; for (let i = 0; i < top; i++) { d[i * 16] = X[i] - x; d[i * 16 + 2] = Z[i] - z; } tree.clearUpdateRanges(); tree.needsUpdate = true; dirty.clear(); stale = true; }

  // ---- which trees are near enough for a model: an eighth of all is looked at in each frame, everything after a jump or a change
  const REACH = 190; let near = new Int32Array(cap), count = 0, found = 0, at = 0, other = new Int32Array(cap); const last = new THREE.Vector3(1e9, 0, 0), pv = new THREE.Matrix4(), planes = new Float32Array(16);
  const scan = (a, b) => { const x = camera.position.x, z = camera.position.z; for (let i = a; i < b; i++) { const u = X[i] - x, v = Z[i] - z; if (u * u + v * v < REACH * REACH && RR[i] > 0) other[found++] = i; } }, swap = () => { const t = near; near = other; other = t; count = found; found = at = 0; };
  grove.gather = (l, cam) => {
    const e = camera.position, ex = e.x, ey = e.y, ez = e.z;
    if (cam.isOrthographicCamera) {   // the sun: what stands in its box; the middle model near the viewer, a few cards further off
      const m = cam.matrixWorldInverse.elements, w = cam.right + 2, h = cam.top + 2; for (let k = 0; k < count; k++) { const i = near[k], x = X[i], y = Y[i] + H[i] * .5, z = Z[i], r = RR[i] + H[i] * .5, D = hypot(x - ex, z - ez); if (D > 165 || H[i] < 1.6 && D > 28 || Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) > w + r || Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) > h + r) continue; grove.push(l, i, SK[i], D * LOD[i] < 30 ? 1 : 2); } return;
    }
    const a = pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements; for (let i = 0; i < 4; i++) { const row = i >> 1, s = i & 1 ? -1 : 1, o = i * 4; for (let k = 0; k < 4; k++) planes[o + k] = a[k * 4 + 3] + s * a[k * 4 + row]; const n = 1 / hypot(planes[o], planes[o + 1], planes[o + 2]); for (let k = 0; k < 4; k++) planes[o + k] *= n; }
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < count; k++) { const i = near[k], x = X[i], y = Y[i] + H[i] * .5, z = Z[i], D = hypot(x - ex, Y[i] - ey, z - ez) * LOD[i]; if (pass ? D < N1 - .5 || D > F2 + .5 : D > N2 + .5) continue; const m = -(max(H[i] * .55, RR[i]) + 1.5); let seen = true; for (let p = 0; p < 16; p += 4) if (planes[p] * x + planes[p + 1] * y + planes[p + 2] * z + planes[p + 3] < m) { seen = false; break; } if (seen) grove.push(l, i, SK[i], pass); }
  };
  function update(dt, t) {
    uTime.value = t; const e = camera.position; uEye.value.set(e.x - ox, e.y, e.z - oz); if (other.length < cap) other = new Int32Array(cap);
    if (stale || e.distanceToSquared(last) > 64) { found = 0; scan(0, top); swap(); last.copy(e); stale = false; return; }
    const b = min(top, at + ceil(top / 8)); scan(at, b); at = b; if (at >= top) { swap(); last.copy(e); }
  }
  return { group, add, remove, setOrigin, update, look, solids, stats: () => ({ trees: top - free.length, near: count, drawn: grove.lists[0].n, shadows: grove.lists[1].n, vertices: grove._nextVertexStart, skeletons: M }) };
}

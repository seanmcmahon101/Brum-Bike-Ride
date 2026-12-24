// Roads, kerbs, paving, grass, paint and rails.
import * as THREE from 'three'; import { once } from './slim.js';
import { skyline } from './skyline.js';
import { KERB, cityLight, laid } from './world.js';
import { kerbChains, smoothEdge, kerbMeshes } from './kerbs.js';
import { decals } from './decals.js';
import { meadow } from './grass.js';

// Small cast-iron details. Placement is inferred from the street geometry,
// with separate runs for gutter inlets and inspection covers in the paving.
function ironwork(group, W) {
  let seed = 881;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const matrix = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0);
  const taken = new Set();
  for (const drain of [true, false]) {
    const size = drain ? .43 : .72, side = drain ? 1 : 2, items = [];
    const lines = drain ? W.things.kerb : Object.values(W.names.streets).flat();
    for (const line of lines) {
      let next = 6 + 10 * random();
      for (let i = 2; i < line.length; i += 2) {
        const a = line[i - 2], b = line[i - 1], dx = line[i] - a, dz = line[i + 1] - b;
        const len = Math.hypot(dx, dz);
        if (len < .1) continue;
        const u = dx / len, v = dz / len;
        for (; next < len; next += 18 + 21 * random()) {
          const cx = a + u * next, cz = b + v * next;
          // Find the carriageway side of the kerb, or offset from the centre of a pedestrian street.
          const offset = drain ? (W.surface(cx - v, cz + u) === 1 ? .29 : -.29) :
            (random() < .5 ? 1 : -1) * (1.8 + 1.6 * random());
          const x = cx - v * offset, z = cz + u * offset;
          const key = Math.round(x / 5) + ',' + Math.round(z / 5);
          if (taken.has(key) || W.surface(x, z) !== side ||
              W.surface(x + u * .55, z + v * .55) !== side || W.surface(x - u * .55, z - v * .55) !== side) continue;
          if (!drain && (W.surface(cx, cz) !== 2 || W.surface(x - v, z + u) !== 2 || W.surface(x + v, z - u) !== 2)) continue;
          taken.add(key);
          const normal = new THREE.Vector3(W.ground(x - .5, z) - W.ground(x + .5, z), 1,
            W.ground(x, z - .5) - W.ground(x, z + .5)).normalize();
          const rotation = new THREE.Quaternion().setFromUnitVectors(up, normal)
            .multiply(new THREE.Quaternion().setFromAxisAngle(up, Math.atan2(-v, u)));
          items.push(matrix.compose(new THREE.Vector3(x, W.y(x, z) + .005, z), rotation,
            new THREE.Vector3(size, 1, size)).clone());
        }
        next -= len;
      }
    }
    if (!items.length) continue;
    const canvas = new OffscreenCanvas(256, 256), g = canvas.getContext('2d');
    const box = (x, y, w, h, colour) => { g.fillStyle = colour; g.fillRect(x, y, w, h); };
    box(0, 0, 256, 256, '#272322');
    box(3, 3, 250, 250, '#756e64');
    box(10, 10, 236, 236, '#181616');
    box(14, 14, 228, 228, '#585550');
    if (drain) {
      for (let x = 21; x < 240; x += 27) for (const y of [24, 135]) {
        box(x, y, 16, 99, '#999080');
        box(x, y, 16, 96, '#121113');
      }
    } else {
      for (let y = 24; y < 240; y += 14) for (let x = 24; x < 240; x += 14) {
        g.save(); g.translate(x, y); g.rotate((x + y) % 28 === 6 ? .785 : -.785);
        box(-6, -1, 12, 6, '#302e2a'); box(-6, -3, 12, 4, '#8a847e'); g.restore();
      }
      for (const x of [34, 184]) { box(x, 111, 38, 34, '#524f49'); box(x + 6, 122, 26, 12, '#211d19'); }
    }
    for (let i = 0; i < 12000; i++) box(random() * 256, random() * 256, 2, 2, random() > .6 ? '#dfcfb12d' : '#32170532');
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
    const mat = cityLight(new THREE.MeshStandardMaterial({ map, metalness: .38, roughness: .65,
      bumpMap: map, bumpScale: .003, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), W);
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, items.length);
    items.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}
/** Noise on a lattice that repeats every 2 km: positions far out are given modulo 2 km (uOff), so that they keep their millimetres, and nothing shows where they start again. The same as vn(p * k + c) in the centre. */
const LATTICE = `float vw(vec2 p, vec2 k, vec2 c) { vec2 q = p * k + c, i = floor(q), f = q - i, n = floor(2000. * k + .5), o = floor(c), a = i - o, b = a + 1.; a += o - n * floor(a / n + .5); b += o - n * floor(b / n + .5); f = f * f * (3. - 2. * f); return mix(mix(h21(a), h21(vec2(b.x, a.y)), f.x), mix(h21(vec2(a.x, b.y)), h21(b), f.x), f.y); }`;
/** What the ground looks like. uni: the pictures of one piece of the map (tA, tB, tC, tDir, uBox), where its corner lies in the 2 km square (uOff, added to the positions of the mesh) and the eye in the same measure (uEye); uCity 1 in the centre. All pieces share one program. */
export function groundMaterial(uni) {
  const mat = new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0, side: THREE.DoubleSide });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = 'attribute float cls; varying float vCls; varying vec3 vP; varying vec3 vNw; uniform vec2 uOff;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCls = cls; vP = position; vP.xz += uOff; vNw = normal;');
    s.fragmentShader = `varying float vCls; varying vec3 vP; varying vec3 vNw; uniform sampler2D tA, tB, tC, tDir; uniform mediump sampler2DArray cA, nA; uniform vec4 uBox; uniform vec2 uFar; uniform vec3 uEye; uniform float uCity;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      ${LATTICE}
      float band(float d, float a, float b) { float w = fwidth(d) * .7 + .004; return smoothstep(a - w, a + w, d) - smoothstep(b - w, b + w, d); }
      // Flagstones: courses of width s.y, stones of length s.x broken by a joint of j metres. Returns tone, joint, and the tilt of the worn edge.
      vec4 flags(vec2 p, vec2 s, float j, float grit, vec2 w) {
        float r = floor(p.y / s.y);
        p.x += s.x * (.08 * h21(vec2(r, 3.)) + .5 * mod(r, 2.));
        vec2 c = floor(p / s), f = p - c * s;
        vec2 e = min(f, s - f) + grit * .004;
        vec2 line = (1. - smoothstep(vec2(.0), j + w, e)) * min(2. * j / w, 1.);
        vec2 t = (step(s * .5, f) * 2. - 1.) * (1. - smoothstep(j * .4, j + .012, e));
        float visibility = 1. - smoothstep(.08, .5, max(w.x, w.y));
        return vec4(mix(.5, h21(c + 11.), visibility), max(line.x, line.y), t * min(.015 / w, 1.));
      }
      uniform float uT; float wave(vec2 p) { return vw(p, vec2(1.1, 1.5), uT * vec2(.32, .2)) + .5 * vw(p, vec2(2.7), -uT * vec2(.3, .46)) + .26 * vw(p, vec2(6.1), uT * vec2(.7, -.5)); }
      vec4 gA, gB, gC; vec3 gN; float gRough;\n` + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 cuv = (vP.xz - uBox.xy) / uBox.zw; gA = texture2D(tA, cuv); gB = texture2D(tB, cuv); gC = texture2D(tC, cuv); float d = (gA.r - .5) * 4.; vec3 col; vec3 nm; gRough = .93;
        float big = vw(vP.xz, vec2(.13), vec2(0.)) * .6 + vw(vP.xz, vec2(.47), vec2(0.)) * .4, fine = vw(vP.xz, vec2(3.1), vec2(0.));
        if ((vCls < -.5 ? -d : vCls - .5) < 0.) {   // far away the class is read from the picture
          // Clean tarmac at two sizes and two angles; the older, cracked scan only shows in worn areas.
          mat2 rot = mat2(.6, .8, -.8, .6);
          vec2 u = vP.xz / 2.6, v = vP.xz * rot / 3.7, w = vP.xz * rot / 3.3;
          float blend = smoothstep(.3, .7, vw(vP.xz, vec2(.31), vec2(5.)) + .2 * (fine - .5)), old = smoothstep(.66, .8, vw(vP.xz, vec2(.09), vec2(31.)) + .1 * (fine - .5)) * .8;
          vec3 fresh = mix(texture(cA, vec3(u, 5.)).rgb / vec3(.236, .219, .208), texture(cA, vec3(v, 5.)).rgb / vec3(.236, .219, .208), blend);
          vec3 worn = texture(cA, vec3(w, 0.)).rgb / vec3(.102, .102, .09);
          float grit = clamp((mix(fresh.g, worn.g, old) - 1.) * 1.1, -.7, .9);
          vec2 fp = fwidth(vP.xz); float close = 1. - smoothstep(.002, .012, max(fp.x, fp.y));
          float chips = (h21(floor(vP.xz * 190.)) - .5) * close;                       // aggregate, near the wheel only
          col = vec3(.083, .081, .079) * mix(fresh, worn, old * .8) * (.74 + .5 * big) * (1. + .5 * chips);
          nm = vec3(mix(mix(texture(nA, vec3(u, 5.)).xy * 2. - 1., rot * (texture(nA, vec3(v, 5.)).xy * 2. - 1.), blend), rot * (texture(nA, vec3(w, 0.)).xy * 2. - 1.), old) * 1.25, 1.);
          // tyres polish two tracks beside the kerb; dirt and dust stay between them and in the gutter
          float track = exp(-pow((d - 1.05) / .26, 2.)); col *= 1. + .13 * track * (.5 + big);
          float gutter = 1. - smoothstep(.02, .5, d + .14 * (fine - .5)); col *= mix(vec3(1.), vec3(.72, .67, .6), gutter);
          gRough = clamp(.8 + .1 * big + .1 * grit - .12 * track, .5, .98);
          // the odd puddle that has not dried, in the low places by the kerb
          float pool = smoothstep(.70, .735, vw(vP.xz, vec2(.21, .19), vec2(71.)) * .72 + .34 * (1. - smoothstep(.15, 1.5, d)) + .06 * (fine - .5) - .1 * abs(vNw.x + vNw.z) * 8.);
          float wetEdge = smoothstep(.62, .70, vw(vP.xz, vec2(.21, .19), vec2(71.)) * .72 + .34 * (1. - smoothstep(.15, 1.5, d)) + .06 * (fine - .5) - .1 * abs(vNw.x + vNw.z) * 8.);
          col *= mix(1., .5, wetEdge * .8); gRough = mix(mix(gRough, .55, wetEdge * .6), .045, pool); nm.xy *= 1. - .96 * pool;
        } else {
          float ang = texture2D(tDir, cuv).r * 3.14159265, ca = cos(ang), sa = sin(ang); mat2 slabDir = mat2(ca, -sa, sa, ca); vec2 fpw = max(abs(dFdx(vP.xz)) + abs(dFdy(vP.xz)), vec2(.001));
          // How far inside the lawn we are, in metres, from the slope of the map. x: grass, y: the edging stones round it.
          vec2 lawnEdge = vec2(step(.5, gA.b), 0.); float inside = gA.b > .5 ? 1. : -1.;
          if (gA.b > .02 && gA.b < .98) { vec2 q = .6 / uBox.zw; vec2 sl = vec2(texture2D(tA, cuv + vec2(q.x, 0.)).b - texture2D(tA, cuv - vec2(q.x, 0.)).b, texture2D(tA, cuv + vec2(0., q.y)).b - texture2D(tA, cuv - vec2(0., q.y)).b) / 1.2;
            float slope = max(length(sl), .12), aw = max(fpw.x, fpw.y) * .8 + .004; inside = (gA.b - .5) / slope; float rag = inside + (vw(vP.xz, vec2(17.), vec2(0.)) - .5) * .07 + (fine - .5) * .05;
            lawnEdge = vec2(smoothstep(.06 - aw, .06 + aw, rag), (smoothstep(-.07 - aw, -.07 + aw, inside) - smoothstep(.06 - aw, .06 + aw, rag)) * (1. - smoothstep(.35, .9, aw * 6.))); }
          float siteWet = 0.; vec2 u = vP.xz / 2.7;
          float grit = clamp((texture(cA, vec3(u, 2.)).g - .237) * 9., -.85, .85);
          vec2 bump = texture(nA, vec3(u, 2.)).xy * 2. - 1.;
          vec4 fl = flags(vP.xz * slabDir, vec2(.9, .6), .006, grit, vec2(max(fpw.x, fpw.y)));
          col = mix(vec3(.228, .216, .198), vec3(.318, .305, .280), fl.x) * (1. + .45 * grit - .55 * fl.y); col = mix(col, col * vec3(1.1, .98, .86), smoothstep(.75, .95, h21(vec2(fl.x * 91., 4.))));
          nm = vec3(bump * .84 + slabDir * fl.zw * .29, 1.);
          if (uCity < .5) {   // outside the centre most footways are tarmac or concrete slabs, street by street; the kind stands beside the direction, every 2 m
            vec2 tp = cuv * vec2(textureSize(tDir, 0)) - .5; ivec2 ti = ivec2(floor(tp)), tm = textureSize(tDir, 0) - 1; vec2 tf = fract(tp); float tar = 0., sq = 0., ob = 0.;
            for (int q = 0; q < 4; q++) { ivec2 o = ivec2(q & 1, q >> 1); float k = texelFetch(tDir, clamp(ti + o, ivec2(0), tm), 0).g, w = (o.x == 1 ? tf.x : 1. - tf.x) * (o.y == 1 ? tf.y : 1. - tf.y); tar += w * step(.83, k); ob += w * step(.5, k) * step(k, .83); sq += w * step(.17, k) * step(k, .5); }
            float most = max(fpw.x, fpw.y); vec2 at = vP.xz * slabDir;
            if (sq + ob > .5) { vec4 s = flags(at, sq > ob ? vec2(.6) : vec2(.9, .6), .004, grit, vec2(most)); float id = h21(vec2(s.x * 57., 9.));
              col = vec3(.255, .253, .243) * mix(.84, 1.13, s.x) * mix(1., .8, step(.93, id)) * (1. + .3 * grit - .5 * s.y); nm = vec3(bump * .5 + slabDir * s.zw * .32, 1.); }
            else if (tar > .5) { vec2 v = vP.xz / 1.9; float g = clamp(texture(cA, vec3(v, 5.)).g / .219 - 1., -.6, .8), dig = step(.95, h21(floor(at / vec2(5.2, 1.1) + 7.))), cut = 0.; vec2 e = abs(fract(at / vec2(5.2, 1.1)) - .5) * vec2(5.2, 1.1); cut = smoothstep(most + .02, 0., min(2.6 - e.x, .55 - e.y)) * dig;   // here and there a trench dug and filled
              col = vec3(.128, .126, .123) * (1. + .6 * g + .4 * (h21(floor(vP.xz * 170.)) - .5) * (1. - smoothstep(.002, .012, most))) * mix(1., .87, dig) * (1. - .35 * cut); nm = vec3((texture(nA, vec3(v, 5.)).xy * 2. - 1.) * .9, 1.); }
          }
          float pz = smoothstep(.4, .6, gA.g), gr = lawnEdge.x, se = smoothstep(.4, .6, gB.b) * step(d, 0.), climb = length(vNw.xz) / max(vNw.y, .1), vic = uCity * step(-190., vP.x) * step(vP.x, -108.) * step(52., vP.z) * step(vP.z, 132.) * smoothstep(.17, .2, climb) * (1. - gr) * step(gC.g, .3), st = max(smoothstep(.4, .6, gC.r) * smoothstep(.13, .19, climb), vic), ya = smoothstep(.4, .6, gC.b), wa = smoothstep(.45, .55, gC.g);
          // The scan has 20 courses of ten pavers. Shift by whole stones at the mortar
          // joints and retain the original UV derivatives so the seams don't blur.
          mat2 streetDir = slabDir;
          vec2 uv = vP.xz * streetDir / 5.4;
          vec2 dx = dFdx(vP.xz) * streetDir / 5.4, dy = dFdy(vP.xz) * streetDir / 5.4;
          float row = floor((uv.y + .034) * 20.);
          uv.x += floor(h21(vec2(row, 7.)) * 10.) * .1;
          float stone = textureGrad(cA, vec3(uv, 1.), dx, dy).g;
          float body = textureGrad(cA, vec3(uv, 1.), dx * 5., dy * 5.).g;
          // Compress variation between blocks while keeping the texture of the aggregate.
          float grain = clamp(1. + (stone - .166) * 2.5 + (stone - body) * 2.8, .34, 1.85);
          vec3 york = mix(vec3(.275, .262, .24), vec3(.35, .307, .25), big) * grain;
          col = mix(col, york, pz) * (.73 + .31 * big + .12 * fine);
          nm.xy = mix(nm.xy, streetDir * (textureGrad(nA, vec3(uv, 1.), dx, dy).xy * 2. - 1.) * .85, pz);
          vec2 u4 = vP.xz / 2.; vec3 cs = texture(cA, vec3(u4, 4.)).rgb * .95; col = mix(col, cs, se); nm = mix(nm, texture(nA, vec3(u4, 4.)).xyz * 2. - 1., se);
          if (ya > .01) {   // a building site: clay churned by tyres, crushed stone where the lorries run, standing water in the ruts
            vec2 y = vP.xz + 3. * vec2(vw(vP.xz, vec2(.06), vec2(0.)), vw(vP.xz, vec2(.06), vec2(9.))); float lump = vw(vP.xz, vec2(1.7), vec2(0.)) * .5 + vw(vP.xz, vec2(5.3), vec2(0.)) * .3 + h21(floor(vP.xz * 23.)) * .2, haul = smoothstep(.45, .62, vw(y, vec2(.045), vec2(3.))), dirn = vw(vP.xz, vec2(.021), vec2(60.)) * 5., rut = mix(.5, abs(fract((vP.x * cos(dirn) + vP.z * sin(dirn)) * .42) - .5), smoothstep(.5, .62, vw(vP.xz, vec2(.05), vec2(17.))));
            vec3 clay = mix(vec3(.088, .056, .035), vec3(.19, .13, .085), lump * .8 + .35 * big), stoneCol = vec3(.19, .178, .158) * (.55 + .75 * lump);
            vec3 mud = mix(clay, stoneCol, haul) * (1. - .38 * smoothstep(.16, .05, rut) * (1. - .5 * haul)); siteWet = ya * smoothstep(.63, .68, vw(y, vec2(.19), vec2(40.)) + .1 * lump) * (1. - .7 * haul);
            col = mix(col, mix(mud, mud * .42, siteWet), ya); nm.xy = mix(nm.xy, (vec2(vw(vP.xz, vec2(3.1), vec2(.2)), vw(vP.xz, vec2(3.1), vec2(7.))) - .5) * 1.5 * (1. - siteWet), ya); }
          vec2 worldDx = dFdx(vP.xz), worldDy = dFdy(vP.xz);
          // Nobody lays slabs on a slope this steep: it is a planted bank.
          float bank = smoothstep(.872, .862, vNw.y + (fine - .5) * .012) * (1. - st) * (1. - gr); gr = max(gr, bank);
          if (gr > .001) {
            vec2 lawnUV = vP.xz / 2.3;
            vec3 turf = textureGrad(cA, vec3(lawnUV, 3.), worldDx / 2.3, worldDy / 2.3).rgb;
            // Preserve the scan's leaf litter and vary the colour of the grass in patches.
            float margin = 1. - smoothstep(.05, .75, inside + (fine - .5) * .5);
            float dry = smoothstep(.49, .76, .72 * big + .28 * fine + .19 * margin + .58 * (turf.r - turf.g));
            vec3 lawn = mix(vec3(.033, .09, .022), vec3(.124, .131, .046), dry);
            lawn *= clamp(.30 + 2.65 * turf.g + .31 * fine + .18 * big, .34, 1.83);
            lawn = mix(lawn, turf * vec3(.48, .47, .28), .57 * smoothstep(.08, .27, turf.r - turf.g));
            { float ivy = vw(vP.xz, vec2(7.), vec2(0.)) * .6 + vw(vP.xz, vec2(19.), vec2(0.)) * .4; lawn = mix(lawn * (1. - .36 * margin), vec3(.026, .062, .02) * (.35 + 1.5 * ivy) + turf * .1, bank); }
            col = mix(col, lawn, gr);
            nm = mix(nm, textureGrad(nA, vec3(lawnUV, 3.), worldDx / 2.3, worldDy / 2.3).xyz * 2. - 1., gr);
          }
          if (lawnEdge.y > .001) { col = mix(col, vec3(.33, .315, .285) * (.72 + .3 * big + .18 * fine) * (1. + .5 * grit) * (1. - .45 * smoothstep(-.005, .05, inside)), lawnEdge.y); nm = mix(nm, vec3(bump, 1.), lawnEdge.y); }
          float level = vP.y / .155, footprint = fwidth(level);
          if (st > .001) {
            // Divide each 155 mm rise into a horizontal tread and a downhill-facing riser.
            // Its projected height diminishes when looking down from the upper landing.
            vec3 eye = normalize(uEye - vP);
            float face = clamp(dot(eye.xz, vNw.xz) / max(dot(eye, vNw), .035), .015, .7);
            float phase = fract(level + .5) - .5, aa = .012 + .48 * footprint;
            float detail = 1. - smoothstep(.3, .86, footprint);
            float riser = 1. - smoothstep(.5 * face - aa, .5 * face + aa, abs(phase));
            float lip = 1. - smoothstep(.015, .055 + aa, abs(phase - .5 * face));
            float dirt = 1. - smoothstep(.015, .095 + aa, abs(phase + .5 * face));
            float aggregate = textureGrad(cA, vec3(vP.xz / 2.5, 0.), worldDx / 2.5, worldDy / 2.5).g;
            float finish = .78 + .18 * big + .18 * fine + .38 * grit + clamp((aggregate - .11) * 2.6, -.24, .35);
            vec3 stepCol = vec3(.33, .306, .274) * max(.4, finish);
            stepCol *= mix(1. - .43 * face, 1. - .43 * riser + .26 * lip - .23 * dirt, detail);
            col = mix(col, stepCol, st);
            vec2 downhill = vNw.xz / max(length(vNw.xz), .04);
            vec2 relief = (downhill * (1.7 * riser + .36 * lip) - vNw.xz) / .85;
            nm = mix(nm, vec3(bump + relief * detail, 1.), st);
          }
          float wear = clamp(.86 - .18 * pz + .12 * (fine - .5) + .1 * grit + .15 * gr, .47, .98);
          gRough = mix(wear, .07, siteWet);
          if (wa > .001) { // canal water: brown-green, never quite still, darker under the bank
            float e = .07, w0 = wave(vP.xz), calm = 1. / (1. + 14. * max(fpw.x, fpw.y)); vec2 rip = vec2(wave(vP.xz + vec2(e, 0.)) - w0, wave(vP.xz + vec2(0., e)) - w0) / e;
            nm = mix(nm, vec3(-rip * .13 * calm, 1.), wa); col = mix(col, mix(vec3(.030, .040, .026), vec3(.052, .066, .046), big), wa); gRough = mix(wear, mix(.12, .05, calm), wa); }
        }
        if (vCls > 1.5) { col = vec3(.004); gRough = 1.; }   // the dark under the houses
        float lod = 1. - smoothstep(25., 90., length(vP - uEye)); gN = normalize(vNw + vec3(nm.x, 0., nm.y) * .85 * lod); diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);')
      .replace('#include <aomap_fragment>', `float sv = .2 + .8 * gB.r; reflectedLight.indirectDiffuse *= mix(sv, 1., .22) * mix(vec3(1.1, 1.02, .93), vec3(1.), gB.r); reflectedLight.indirectSpecular *= sv * sv;
        float far = smoothstep(uFar.x, uFar.y, distance(vP.xz, uEye.xz)); reflectedLight.directDiffuse *= mix(1., gB.g, far); reflectedLight.directSpecular *= mix(1., gB.g, far);`);
  };
  mat.customProgramCacheKey = () => 'ground'; return mat;
}
export async function create(ctx) {
  const { W, load, renderer } = ctx, { meta } = W, group = new THREE.Group(), n = meta.verts, buf = W.groundBuffer;
  const qx = new Uint32Array(buf, 0, n), qz = new Uint32Array(buf, n * 4, n), cl = new Uint8Array(buf, n * 8, n), idx = new Uint32Array(buf, n * 9 + (4 - n % 4) % 4, meta.tris);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), cls = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = qx[i] / 50 + meta.x0, z = qz[i] / 50 + meta.z0; pos[i * 3] = x; pos[i * 3 + 1] = W.ground(x, z) + cl[i] * KERB; pos[i * 3 + 2] = z; cls[i] = cl[i];
    const gx = (W.ground(x + 2, z) - W.ground(x - 2, z)) / 4, gz = (W.ground(x, z + 2) - W.ground(x, z - 2)) / 4, l = 1 / Math.hypot(gx, 1, gz); nor[i * 3] = -gx * l; nor[i * 3 + 1] = l; nor[i * 3 + 2] = -gz * l;
  }
  const edge = kerbChains(pos, cl, idx, qx, qz, meta.w * 50 + 1); smoothEdge(edge, pos, W.ground);
  const P = new THREE.BufferAttribute(pos, 3), N = new THREE.BufferAttribute(nor, 3), C = new THREE.BufferAttribute(cls, 1);
  const names = ['asphalt_02', 'pavement_03', 'concrete_wall_008', 'leafy_grass', 'cobblestone_floor_08', 'asphalt_04'], maps = {};
  // All ground scans live in two array textures: a shader may only read sixteen pictures.
  const size = ctx.phone ? 512 : 1024, stack = async (ext, colour) => {
    const pics = await Promise.all(names.map(async f => createImageBitmap(await (await fetch(import.meta.env.BASE_URL + 'tex/' + f + ext)).blob(), { colorSpaceConversion: 'none' }))), c = new OffscreenCanvas(size, size * names.length), g = c.getContext('2d', { willReadFrequently: true }); pics.forEach((q, i) => { g.drawImage(q, 0, i * size, size, size); q.close(); });
    const t = once(new THREE.DataArrayTexture(new Uint8Array(g.getImageData(0, 0, size, size * names.length).data.buffer), size, size, names.length)); t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); t.needsUpdate = true; return t;
  };
  [maps.cA, maps.nA, maps.c2] = await Promise.all([stack('.c.webp', true), stack('.n.webp', false), load('concrete_wall_008.c.webp', true)]);
  const all = { uFar: ctx.shadowFar, uT: { value: 0 }, cA: { value: maps.cA }, nA: { value: maps.nA } }, lay = laid(Object.values(W.names.streets).flat(), meta.x0, meta.z0, meta.w, meta.h), tDir = new THREE.DataTexture(lay, meta.w / 2, meta.h / 2, THREE.RedFormat); tDir.unpackAlignment = 1; tDir.needsUpdate = true;
  /** The same ground for another piece of the map. */
  const skin = own => groundMaterial({ ...all, ...own }), mat = skin({ tA: { value: W.tex.a }, tB: { value: W.tex.b }, tC: { value: W.tex.c }, uBox: { value: new THREE.Vector4(meta.x0, meta.z0, meta.w, meta.h) }, uEye: { value: ctx.camera.position }, tDir: { value: tDir }, uOff: { value: new THREE.Vector2() }, uCity: { value: 1 } });
  const tiles = []; for (const [a, c] of meta.ranges) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', N); g.setAttribute('cls', C);
    const sub = idx.subarray(a, a + c); g.setIndex(new THREE.BufferAttribute(sub, 1)); const b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < c; i++) { const k = sub[i] * 3; b.expandByPoint(v.set(pos[k], pos[k + 1], pos[k + 2])); }
    g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); tiles.push(m);
  }
  const kerbs = kerbMeshes(ctx, edge, pos, maps, yellows(W)); group.add(kerbs, decals(ctx)); for (const o of kerbs.children) if (o.isMesh) tiles.push(o);
  const grass = meadow(ctx, maps); if (grass) group.add(grass.group);
  const ribbon = (lists, lift, mt) => { const p = [], ix = [], nn = []; for (const [w, l] of lists) { const m = l.length / 2, k0 = p.length / 3; for (let i = 0; i < m; i++) { const a = Math.max(i - 1, 0) * 2, b = Math.min(i + 1, m - 1) * 2; let dx = l[b] - l[a], dz = l[b + 1] - l[a + 1]; const s = w / 2 / (Math.hypot(dx, dz) || 1); dx *= s; dz *= s; const x = l[i * 2], z = l[i * 2 + 1]; for (const q of [1, -1]) { const X = x + dz * q, Z = z - dx * q; p.push(X, W.y(X, Z) + lift, Z); nn.push(0, 1, 0); } if (i) { const k = k0 + i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setIndex(ix); const o = new THREE.Mesh(g, mt); o.receiveShadow = true; group.add(o); };
  // white paint, rubbed away by wheels
  const paint = new THREE.MeshStandardMaterial({ color: 0xc4c3bb, roughness: .75, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  paint.onBeforeCompile = s => { s.vertexShader = 'varying vec2 vQ;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = position.xz;'); s.fragmentShader = `varying vec2 vQ; float kh(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float kn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(kh(i), kh(i + vec2(1, 0)), f.x), mix(kh(i + vec2(0, 1)), kh(i + vec2(1, 1)), f.x), f.y); }\n` + s.fragmentShader.replace('#include <map_fragment>', 'float wn = kn(vQ * 31.) * .4 + kn(vQ * 5.) * .35 + kn(vQ * .8) * .45; diffuseColor.rgb *= .8 + .3 * kn(vQ * 9.); diffuseColor.a = smoothstep(.24, .5, wn) * .93;'); }; paint.customProgramCacheKey = () => 'paint'; cityLight(paint, W);
  ribbon(W.things.paint.map(([, w, l]) => [w, l]), .012, paint);
  const steel = new THREE.MeshStandardMaterial({ color: 0x9a9da0, roughness: .3, metalness: .9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: THREE.DoubleSide }), slot = new THREE.MeshStandardMaterial({ color: 0x2b2a29, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  const off = (l, o) => { const r = []; for (let i = 0; i < l.length; i += 2) { const a = Math.max(i - 2, 0), b = Math.min(i + 2, l.length - 2), dx = l[b] - l[a], dz = l[b + 1] - l[a + 1], s = o / (Math.hypot(dx, dz) || 1); r.push(l[i] - dz * s, l[i + 1] + dx * s); } return r; };
  const pairs = W.things.rails.flatMap(l => [off(l, .7175), off(l, -.7175)]); ribbon(pairs.map(l => [.105, l]), .01, slot); ribbon(pairs.map(l => [.055, l]), .016, steel);
  // the rest of the city, far away and hazy
  { if (!W.north) { const g = new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x5f665c, roughness: 1 })); m.position.y = -6; m.renderOrder = -1; group.add(m); }
    const cell = 24, sheet = new THREE.PlaneGeometry(meta.w - 4, meta.h - 4, meta.w / cell, meta.h / cell).rotateX(-Math.PI / 2), cx = meta.x0 + meta.w / 2, cz = meta.z0 + meta.h / 2, Q = sheet.attributes.position; let deep = 8.4;
    for (let i = 0; i < Q.count; i++) { let y = 8.4; for (let a = -cell; a <= cell; a += 6) for (let b = -cell; b <= cell; b += 6) y = Math.min(y, W.ground(Q.getX(i) + cx + a, Q.getZ(i) + cz + b) - 1.2); Q.setY(i, y); deep = Math.min(deep, y); }   // Digbeth lies lower than the rest: a flat sheet would flood it
    console.info('lowest land', (deep + 1.2).toFixed(1)); const pit = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ color: 0x0e0f11, fog: false })); pit.position.set(cx, 0, cz); group.add(pit);   // dark under the houses, so that no gap ever shines
    const far = skyline(W); if (W.north) W.north.skyline = far; else group.add(far); }   // with the north there, src/north/land.js looks after it
  ironwork(group, W);
  return { group, tiles, skin, maps, update(dt, t) { all.uT.value = t; kerbs.userData.near(ctx.camera.position); grass?.update(dt, t); } };
}

/** No waiting: where the map says so, and along every named street that has no parking bays. */
function yellows(W) {
  const { x0, z0, w, h } = W.meta, im = W.tex.b.image, c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, im.width, im.height).data, kx = im.width / w, kz = im.height / h, B = 8, key = (x, z) => ((x - x0) / B | 0) + ((z - z0) / B | 0) * 1000, near = new Set(), cars = W.things.points.car;
  for (const lines of Object.values(W.names.streets)) for (const l of lines) for (let i = 2; i < l.length; i += 2) { const n = Math.ceil(Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1]) / 3) || 1; for (let j = 0; j <= n; j++) near.add(key(l[i - 2] + (l[i] - l[i - 2]) * j / n, l[i - 1] + (l[i + 1] - l[i - 1]) * j / n)); }
  const parked = new Set(); for (const [x, z] of cars) for (const a of [-B, 0, B]) for (const b of [-B, 0, B]) parked.add(key(x + a, z + b));
  return (x, z) => { const i = (x - x0) * kx | 0, j = (z - z0) * kz | 0; if (i < 0 || j < 0 || i >= im.width || j >= im.height) return false; const k = key(x, z); return d[(j * im.width + i) * 4 + 2] > 128 || near.has(k) && !parked.has(k); };
}

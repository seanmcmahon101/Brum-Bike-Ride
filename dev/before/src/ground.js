// Roads, kerbs, paving, grass, paint and rails.
import * as THREE from 'three';
import { KERB, cityLight } from './world.js';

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
export async function create(ctx) {
  const { W, load, renderer } = ctx, { meta } = W, group = new THREE.Group(), n = meta.verts, buf = W.groundBuffer;
  const qx = new Uint32Array(buf, 0, n), qz = new Uint32Array(buf, n * 4, n), cl = new Uint8Array(buf, n * 8, n), idx = new Uint32Array(buf, n * 9 + (4 - n % 4) % 4, meta.tris);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), cls = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = qx[i] / 50 + meta.x0, z = qz[i] / 50 + meta.z0; pos[i * 3] = x; pos[i * 3 + 1] = W.ground(x, z) + cl[i] * KERB; pos[i * 3 + 2] = z; cls[i] = cl[i];
    const gx = (W.ground(x + 2, z) - W.ground(x - 2, z)) / 4, gz = (W.ground(x, z + 2) - W.ground(x, z - 2)) / 4, l = 1 / Math.hypot(gx, 1, gz); nor[i * 3] = -gx * l; nor[i * 3 + 1] = l; nor[i * 3 + 2] = -gz * l;
  }
  const P = new THREE.BufferAttribute(pos, 3), N = new THREE.BufferAttribute(nor, 3), C = new THREE.BufferAttribute(cls, 1);
  const names = ['asphalt_02', 'pavement_03', 'concrete_wall_008', 'leafy_grass', 'cobblestone_floor_08'], maps = {};
  await Promise.all(names.map(async (k, i) => { maps['c' + i] = await load(k + '.c.webp', true); maps['n' + i] = await load(k + '.n.webp'); }));
  const mat = new THREE.MeshStandardMaterial({ roughness: .92, metalness: 0 });
  const uni = { tA: { value: W.tex.a }, tB: { value: W.tex.b }, tC: { value: W.tex.c }, uBox: { value: new THREE.Vector4(meta.x0, meta.z0, meta.w, meta.h) }, uFar: ctx.shadowFar, uEye: { value: ctx.camera.position } };
  for (const k in maps) uni[k] = { value: maps[k] };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = 'attribute float cls; varying float vCls; varying vec3 vP; varying vec3 vNw;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvCls = cls; vP = position; vNw = normal;');
    s.fragmentShader = `varying float vCls; varying vec3 vP; varying vec3 vNw; uniform sampler2D tA, tB, tC, c0, c1, c2, c3, c4, n0, n1, n2, n3, n4; uniform vec4 uBox; uniform vec2 uFar; uniform vec3 uEye;
      float h21(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
      float band(float d, float a, float b) { float w = fwidth(d) * .7 + .004; return smoothstep(a - w, a + w, d) - smoothstep(b - w, b + w, d); }
      // Flagstones: courses of width s.y, stones of length s.x broken by a joint of j metres. Returns tone, joint, and the tilt of the worn edge.
      vec4 flags(vec2 p, vec2 s, float j, float grit) {
        float r = floor(p.y / s.y);
        vec2 w = max(fwidth(p), vec2(.001));
        p.x += s.x * (.08 * h21(vec2(r, 3.)) + .5 * mod(r, 2.));
        vec2 c = floor(p / s), f = p - c * s;
        vec2 e = min(f, s - f) + grit * .004;
        vec2 line = (1. - smoothstep(vec2(.0), j + w, e)) * min(2. * j / w, 1.);
        vec2 t = (step(s * .5, f) * 2. - 1.) * (1. - smoothstep(j * .4, j + .012, e));
        float visibility = 1. - smoothstep(.08, .5, max(w.x, w.y));
        return vec4(mix(.5, h21(c + 11.), visibility), max(line.x, line.y), t * min(.015 / w, 1.));
      }
      vec4 gA, gB, gC; vec3 gN; float gRough;\n` + s.fragmentShader
      .replace('#include <map_fragment>', `
        vec2 cuv = (vP.xz - uBox.xy) / uBox.zw; gA = texture2D(tA, cuv); gB = texture2D(tB, cuv); gC = texture2D(tC, cuv); float d = (gA.r - .5) * 4.; vec3 col; vec3 nm; gRough = .93;
        float big = vn(vP.xz * .13) * .6 + vn(vP.xz * .47) * .4, fine = vn(vP.xz * 3.1);
        if (vCls < .5) {
          // Crossfade two orientations of the tarmac so cracks don't run in parallel across a road.
          mat2 rot = mat2(.6, .8, -.8, .6);
          vec2 u = vP.xz / 3.1, v = vP.xz * rot / 3.8;
          float blend = smoothstep(.36, .64, vn(vP.xz * .38 + 5.) + .16 * (fine - .5));
          col = mix(texture2D(c0, u).rgb, texture2D(c0, v).rgb, blend);
          nm = vec3(mix(texture2D(n0, u).xy * 2. - 1., rot * (texture2D(n0, v).xy * 2. - 1.), blend), 1.);
          float grit = clamp((col.g - .11) * 6., -.6, .6);
          float gutter = 1. - smoothstep(.02, .58, d + .14 * (fine - .5));
          col = mix(vec3(dot(col, vec3(.33))), col, .4) * mix(.56, .99, big);
          col *= mix(vec3(1.), vec3(.67, .61, .53), gutter);
          float yl = (band(d, .24, .33) + band(d, .45, .54)) * step(.5, gB.b);
          yl *= smoothstep(.08, .51, fine * .6 + big * .5 + grit * .4);
          col = mix(col, vec3(.69, .46, .045) * (1. + .45 * grit), yl * .85);
          gRough = clamp(.69 + big * .18 + grit * .16 - yl * .15, .45, .98);
        } else {
          mat2 slabDir = mat2(.8, .6, -.6, .8);
          vec2 u = vP.xz / 2.7;
          float grit = clamp((texture2D(c2, u).g - .237) * 9., -.85, .85);
          vec2 bump = texture2D(n2, u).xy * 2. - 1.;
          vec4 fl = flags(vP.xz * slabDir, vec2(.9, .6), .008, grit);
          col = mix(vec3(.235, .226, .211), vec3(.306, .30, .285), fl.x) * (1. + .45 * grit - .49 * fl.y);
          nm = vec3(bump * .84 + slabDir * fl.zw * .29, 1.);
          float pz = smoothstep(.4, .6, gA.g), gr = smoothstep(.42, .58, gA.b + (fine - .5) * .18), se = smoothstep(.4, .6, gB.b) * step(d, 0.), st = smoothstep(.4, .6, gC.r), ya = smoothstep(.4, .6, gC.b), wa = smoothstep(.45, .55, gC.g);
          // The scan has 20 courses of ten pavers. Shift by whole stones at the mortar
          // joints and retain the original UV derivatives so the seams don't blur.
          mat2 streetDir = mat2(.99, .14, -.14, .99);
          vec2 uv = vP.xz * streetDir / 5.4;
          vec2 dx = dFdx(uv), dy = dFdy(uv);
          float row = floor((uv.y + .034) * 20.);
          uv.x += floor(h21(vec2(row, 7.)) * 10.) * .1;
          float stone = textureGrad(c1, uv, dx, dy).g;
          float body = textureGrad(c1, uv, dx * 5., dy * 5.).g;
          // Compress variation between blocks while keeping the texture of the aggregate.
          float grain = clamp(1. + (stone - .166) * 2.5 + (stone - body) * 2.8, .34, 1.85);
          vec3 york = mix(vec3(.275, .262, .24), vec3(.35, .307, .25), big) * grain;
          col = mix(col, york, pz) * (.73 + .31 * big + .12 * fine);
          nm.xy = mix(nm.xy, streetDir * (textureGrad(n1, uv, dx, dy).xy * 2. - 1.) * .85, pz);
          vec2 u4 = vP.xz / 2.; vec3 cs = texture2D(c4, u4).rgb * .95; col = mix(col, cs, se); nm = mix(nm, texture2D(n4, u4).xyz * 2. - 1., se);
          col = mix(col, vec3(.3, .25, .2) * (.6 + fine * .5), ya);
          vec2 worldDx = dFdx(vP.xz), worldDy = dFdy(vP.xz);
          if (gr > .001) {
            vec2 lawnUV = vP.xz / 2.3;
            vec3 turf = textureGrad(c3, lawnUV, worldDx / 2.3, worldDy / 2.3).rgb;
            // Preserve the scan's leaf litter and vary the colour of the grass in patches.
            float margin = 1. - smoothstep(.52, .95, gA.b);
            float dry = smoothstep(.49, .76, .72 * big + .28 * fine + .19 * margin + .58 * (turf.r - turf.g));
            vec3 lawn = mix(vec3(.033, .09, .022), vec3(.124, .131, .046), dry);
            lawn *= clamp(.30 + 2.65 * turf.g + .31 * fine + .18 * big, .34, 1.83);
            lawn = mix(lawn, turf * vec3(.48, .47, .28), .57 * smoothstep(.08, .27, turf.r - turf.g));
            col = mix(col, lawn * (1. - .36 * margin), gr);
            nm = mix(nm, textureGrad(n3, lawnUV, worldDx / 2.3, worldDy / 2.3).xyz * 2. - 1., gr);
          }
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
            float aggregate = textureGrad(c0, vP.xz / 2.5, worldDx / 2.5, worldDy / 2.5).g;
            float finish = .78 + .18 * big + .18 * fine + .38 * grit + clamp((aggregate - .11) * 2.6, -.24, .35);
            vec3 stepCol = vec3(.33, .306, .274) * max(.4, finish);
            stepCol *= mix(1. - .43 * face, 1. - .43 * riser + .26 * lip - .23 * dirt, detail);
            col = mix(col, stepCol, st);
            vec2 downhill = vNw.xz / max(length(vNw.xz), .04);
            vec2 relief = (downhill * (1.7 * riser + .36 * lip) - vNw.xz) / .85;
            nm = mix(nm, vec3(bump + relief * detail, 1.), st);
          }
          float k = smoothstep(-.32, -.3, d) * (1. - gr);
          float along = (vP.x + vP.z) * .9;
          float width = max(.001, fwidth(along));
          float joint = (1. - smoothstep(.004, .012 + width, abs(fract(along + .5) - .5))) * min(.02 / width, 1.);
          vec3 kerb = vec3(.345, .333, .314) * (.85 + .25 * fine + .42 * grit - .33 * joint);
          col = mix(col, kerb, k) * (1. - .39 * band(d, -.33, -.304));
          nm = mix(nm, vec3(bump, 1.), k);
          float wear = clamp(.86 - .18 * pz + .12 * (fine - .5) + .1 * grit + .15 * gr, .47, .98);
          col = mix(col, vec3(.05, .09, .1), wa); gRough = mix(wear, .06, wa);
        }
        float lod = 1. - smoothstep(25., 90., length(vP - uEye)); gN = normalize(vNw + vec3(nm.x, 0., nm.y) * .85 * lod); diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.)).xyz);')
      .replace('#include <aomap_fragment>', `float sv = .2 + .8 * gB.r; reflectedLight.indirectDiffuse *= sv; reflectedLight.indirectSpecular *= sv * sv;
        float far = smoothstep(uFar.x, uFar.y, distance(vP.xz, uEye.xz)); reflectedLight.directDiffuse *= mix(1., gB.g, far); reflectedLight.directSpecular *= mix(1., gB.g, far);`);
  };
  for (const [a, c] of meta.ranges) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', N); g.setAttribute('cls', C);
    const sub = idx.subarray(a, a + c); g.setIndex(new THREE.BufferAttribute(sub, 1)); const b = new THREE.Box3(), v = new THREE.Vector3(); for (let i = 0; i < c; i++) { const k = sub[i] * 3; b.expandByPoint(v.set(pos[k], pos[k + 1], pos[k + 2])); }
    g.boundingBox = b; g.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  // Carry the same concrete around the kerb, darkening the bottom where dirt collects.
  {
    const p = [], ix = [], uv = [], tint = [];
    // Follow the actual cut edges of the raised mesh. Independently resampling
    // the mapped kerb leaves slivers of daylight on bends and changes in grade.
    const edges = new Set(), roadPoints = new Set(), stride = meta.w * 50 + 1;
    const pointKey = i => qz[i] * stride + qx[i];
    for (let i = 0; i < n; i++) if (!cl[i]) roadPoints.add(pointKey(i));
    const atRoad = Uint8Array.from(cl, (raised, i) => raised && roadPoints.has(pointKey(i)));
    function edge(i, j) {
      if (!atRoad[i] && !atRoad[j]) return; // exclude building footprints
      if (i !== j && !edges.delete(j * n + i)) edges.add(i * n + j);
    }
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2];
      if (!cl[a]) continue;
      edge(a, b); edge(b, c); edge(c, a);
    }
    for (const key of edges) {
      const i = Math.floor(key / n) * 3, j = (key % n) * 3, k = p.length / 3;
      const a = pos[i], b = pos[i + 2], c = pos[j], d = pos[j + 2], h = pos[i + 1], g = pos[j + 1];
      const depth = KERB + .05, u = a * .27 + b * .41, end = u + Math.hypot(c - a, d - b);
      p.push(a, h - depth, b, c, g - depth, d, c, g, d, a, h, b);
      ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
      uv.push(u, .06, end, .06, end, .06 + depth, u, .06 + depth);
      tint.push(.27, .26, .28, .27, .26, .28, 1., 1.08, 1.35, 1., 1.08, 1.35);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    g.setIndex(ix); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: maps.c2, vertexColors: true, roughness: .9, side: THREE.DoubleSide }));
    m.receiveShadow = true; group.add(m);
  }
  const ribbon = (lists, lift, mt) => { const p = [], ix = [], nn = []; for (const [w, l] of lists) { const m = l.length / 2, k0 = p.length / 3; for (let i = 0; i < m; i++) { const a = Math.max(i - 1, 0) * 2, b = Math.min(i + 1, m - 1) * 2; let dx = l[b] - l[a], dz = l[b + 1] - l[a + 1]; const s = w / 2 / (Math.hypot(dx, dz) || 1); dx *= s; dz *= s; const x = l[i * 2], z = l[i * 2 + 1]; for (const q of [1, -1]) { const X = x + dz * q, Z = z - dx * q; p.push(X, W.y(X, Z) + lift, Z); nn.push(0, 1, 0); } if (i) { const k = k0 + i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); g.setIndex(ix); const o = new THREE.Mesh(g, mt); o.receiveShadow = true; group.add(o); };
  const paint = new THREE.MeshStandardMaterial({ color: 0xc9c9c4, roughness: .75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  ribbon(W.things.paint.map(([, w, l]) => [w, l]), .012, paint);
  const steel = new THREE.MeshStandardMaterial({ color: 0x9a9da0, roughness: .3, metalness: .9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, side: THREE.DoubleSide }), slot = new THREE.MeshStandardMaterial({ color: 0x2b2a29, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, side: THREE.DoubleSide });
  const off = (l, o) => { const r = []; for (let i = 0; i < l.length; i += 2) { const a = Math.max(i - 2, 0), b = Math.min(i + 2, l.length - 2), dx = l[b] - l[a], dz = l[b + 1] - l[a + 1], s = o / (Math.hypot(dx, dz) || 1); r.push(l[i] - dz * s, l[i + 1] + dx * s); } return r; };
  const pairs = W.things.rails.flatMap(l => [off(l, .7175), off(l, -.7175)]); ribbon(pairs.map(l => [.105, l]), .01, slot); ribbon(pairs.map(l => [.055, l]), .016, steel);
  // the rest of the city, far away and hazy
  { const g = new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x5f665c, roughness: 1 })); const e = 0; m.position.y = 8; m.renderOrder = -1; group.add(m);
    let seed = 7; const R = () => (seed = seed * 16807 % 2147483647) / 2147483647, box = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), I = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ roughness: .95 }), 3200), M = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), cols = [0x8a5a48, 0x9a8a78, 0x8d8f90, 0x7a4c3e, 0xa59c8e, 0x74808a];
    for (let i = 0; i < 3200; i++) { let x, z; do { const a = R() * 6.283, r = 700 + 2600 * R() ** 1.4; x = Math.cos(a) * r; z = Math.sin(a) * r; } while (Math.abs(x) < meta.w / 2 + 25 && Math.abs(z) < meta.h / 2 + 25); const t = R(); q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, R() * 3); M.compose(new THREE.Vector3(x, 8, z), q, new THREE.Vector3(14 + R() * 34, 9 + 14 * R() + (t > .965 ? 45 * R() + 15 : 0) + 8, 12 + R() * 22)); I.setMatrixAt(i, M); I.setColorAt(i, c.setHex(cols[(R() * 6) | 0])); }
    I.frustumCulled = false; group.add(I); }
  ironwork(group, W);
  return { group };
}

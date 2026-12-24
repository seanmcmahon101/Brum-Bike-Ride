// The baked city: loads public/world and answers "how high is the ground here, and what is it?"
import * as THREE from 'three';
import { realise } from './brum.js';
import { thin } from './slim.js';
const base = import.meta.env.BASE_URL + 'world/';
const json = f => fetch(base + f).then(r => r.json()), bin = f => fetch(base + f).then(r => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
export const KERB = .11;
async function pixels(f) {
  const b = await createImageBitmap(await (await fetch(base + f)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const c = new OffscreenCanvas(b.width, b.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0);
  const d = g.getImageData(0, 0, b.width, b.height).data, o = new Uint8Array(b.width * b.height); for (let i = 0; i < o.length; i++) o[i] = d[i * 4]; return { w: b.width, h: b.height, d: o };
}
/** soft: light and wide patches, blurred when they were made. A phone gets those at 1 m a point, the kerbs always at half a metre. */
async function picture(f, soft) {
  const t = await new THREE.TextureLoader().loadAsync(base + f); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; if (soft) t.image = thin(t.image); return t;
}
export async function loadWorld() {
  const [beds, sites, meta, blocks, things, names, tram, hb, gb, mask, texA, texB, texC] = await Promise.all([json('beds.json'), json('sites.json'), json('meta.json'), json('buildings.json'), json('things.json'), json('names.json'), json('tram.json'), bin('height.binz'), bin('ground.binz'), pixels('mask.png'), picture('ground-a.webp'), picture('ground-b.webp', true), picture('ground-c.webp', true)]);
  const hs = new Uint16Array(hb), { x0, z0, cell, nx, nz } = meta, H = Float32Array.from(hs, v => v / 500), row = nx + 1;
  /** Height of the bare land (road level), exactly as the ground mesh has it. y = 0 is meta.base metres above the sea. */
  function ground(x, z) {
    let a = (x - x0) / cell, b = (z - z0) / cell; a = a < 0 ? 0 : a > nx - 1e-4 ? nx - 1e-4 : a; b = b < 0 ? 0 : b > nz - 1e-4 ? nz - 1e-4 : b;
    const i = a | 0, j = b | 0, u = a - i, v = b - j, k = j * row + i, p = H[k], q = H[k + 1], r = H[k + row], s = H[k + row + 1];
    return u > v ? p + u * (q - p) + v * (s - q) : p + v * (r - p) + u * (s - r);
  }
  /** 0 blocked, 1 road, 2 paving, 3 grass, 4 steps, 5 water */
  function surface(x, z) { const i = ((x - x0) * 2) | 0, j = ((z - z0) * 2) | 0; return i < 0 || j < 0 || i >= mask.w || j >= mask.h ? 0 : mask.d[j * mask.w + i]; }
  /** Height of what you stand on: pavements are a kerb higher than roads. */
  const y = (x, z) => ground(x, z) + (surface(x, z) === 1 ? 0 : KERB);
  for (const b of blocks) { b.y0 -= meta.base; b.y1 -= meta.base; b.g -= meta.base; b.style = meta.styles[b.s]; }
  const buildings = realise(blocks);
  const sunDir = new THREE.Vector3(...meta.sun);
  /** Is this on the map at all, and the nearest place that is, 6 m from the edge? src/north.js widens both. */
  const x1 = x0 + meta.w, z1 = z0 + meta.h, inside = (x, z) => x >= x0 && z >= z0 && x < x1 && z < z1, hold = (x, z) => [Math.min(Math.max(x, x0 + 6), x1 - 6), Math.min(Math.max(z, z0 + 6), z1 - 6)];
  return { inside, hold, version: 0, meta, beds, sites, buildings, things, names, tram, ground, surface, y, mask, tex: { a: texA, b: texB, c: texC }, sunDir, groundBuffer: gb };
}
/** Makes a MeshStandardMaterial darker in narrow streets: less sky reaches the ground there. Call once on each opaque material that stands in the street. */
export function cityLight(mat, W, { fade = 26 } = {}) {
  const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    before?.call(mat, s, r);
    s.uniforms.uCityB = { value: W.tex.b }; s.uniforms.uCityBox = { value: new THREE.Vector4(W.meta.x0, W.meta.z0, W.meta.w, W.meta.h) }; s.uniforms.uCityFade = { value: fade };
    if (!s.vertexShader.includes('vCityPos')) {
      s.vertexShader = 'varying vec3 vCityPos;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 cp = vec4(transformed, 1.);
        #ifdef USE_BATCHING
          cp = batchingMatrix * cp;
        #endif
        #ifdef USE_INSTANCING
          cp = instanceMatrix * cp;
        #endif
          vCityPos = (modelMatrix * cp).xyz; }`);
      s.fragmentShader = 'varying vec3 vCityPos;\n' + s.fragmentShader;
    }
    s.fragmentShader = 'uniform sampler2D uCityB; uniform vec4 uCityBox; uniform float uCityFade;\n' + s.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { vec2 cuv = (vCityPos.xz - uCityBox.xy) / uCityBox.zw; float sv = texture2D(uCityB, cuv, 2.).r; sv = mix(sv, 1., clamp(vCityPos.y / uCityFade - .35, 0., .8)); sv = .18 + .82 * sv;
        reflectedLight.indirectDiffuse *= sv; reflectedLight.indirectSpecular *= sv; }`);
  };
  const key = mat.customProgramCacheKey?.bind(mat); mat.customProgramCacheKey = () => (key ? key() : '') + 'city'; return mat;
}

/** Which way the paving runs: along the nearest street. One byte per 2 m, 0..255 for 0..180 degrees, spread outwards from the street lines. With kinds (a byte per street) every direction is followed by the kind of the nearest street. */
export function laid(streets, x0, z0, w, h, kinds) {
  const C = 2, nx = w / C, nz = h / C, out = new Uint8Array(nx * nz), seen = new Uint8Array(nx * nz), kind = kinds && new Uint8Array(nx * nz); let q = [], at = -1;
  for (const l of streets) { at++;
    let c = 0, s = 0; for (let i = 2; i < l.length; i += 2) { const dx = l[i] - l[i - 2], dz = l[i + 1] - l[i - 1], a = 2 * Math.atan2(dz, dx), L = Math.hypot(dx, dz); c += Math.cos(a) * L; s += Math.sin(a) * L; } const v = Math.round(((Math.atan2(s, c) / 2 + Math.PI) % Math.PI) / Math.PI * 255);
    for (let i = 2; i < l.length; i += 2) { const n = Math.ceil(Math.hypot(l[i] - l[i - 2], l[i + 1] - l[i - 1])) || 1; for (let j = 0; j <= n; j++) { const a = (l[i - 2] + (l[i] - l[i - 2]) * j / n - x0) / C | 0, b = (l[i - 1] + (l[i + 1] - l[i - 1]) * j / n - z0) / C | 0; if (a < 0 || b < 0 || a >= nx || b >= nz) continue; const k = b * nx + a; if (!seen[k]) { seen[k] = 1; out[k] = v; if (kind) kind[k] = kinds[at]; q.push(k); } } }
  }
  while (q.length) { const n = []; for (const k of q) { const a = k % nx; for (const [o, ok] of [[1, a < nx - 1], [-1, a > 0], [nx, k < nx * (nz - 1)], [-nx, k >= nx]]) if (ok && !seen[k + o]) { seen[k + o] = 1; out[k + o] = out[k]; if (kind) kind[k + o] = kind[k]; n.push(k + o); } } q = n; }
  if (kind) { const two = new Uint8Array(nx * nz * 2); for (let k = 0; k < out.length; k++) { two[k * 2] = out[k]; two[k * 2 + 1] = kind[k]; } return two; }
  return out;
}

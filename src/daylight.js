import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

// Work from the colour and depth of the actual ride, including animated geometry.
// Reconstruct view-space positions in metres so a contact shadow stays the same
// size as the rider approaches, regardless of screen resolution or camera FOV.
const common = /* glsl */ `
  varying vec2 vUv;
  uniform highp sampler2D depthMap;
  uniform vec2 pixel, halfView, clip;
  float distanceAt(vec2 uv) {
    float depth = textureLod(depthMap, uv, 0.).x;
    return clip.x / (1. - depth * clip.y);
  }
  vec3 positionAt(vec2 uv) {
    return vec3((2. * uv - 1.) * halfView, -1.) * distanceAt(uv);
  }
  float noise(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715))));
  }
`;

const contacts = /* glsl */ `
  void main() {
    vec2 uv = (floor(vUv / pixel) + .5) * pixel;
    vec3 p = positionAt(uv);
    float z = -p.z;
    gl_FragColor = vec4(0., z, 0., 1.);
    if (z > 100.) return;

    // Pick the neighbour on the same surface at silhouettes.
    vec3 l = p - positionAt(uv - vec2(pixel.x, 0.));
    vec3 r = positionAt(uv + vec2(pixel.x, 0.)) - p;
    vec3 b = p - positionAt(uv - vec2(0., pixel.y));
    vec3 t = positionAt(uv + vec2(0., pixel.y)) - p;
    vec3 n = cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t);
    n *= inversesqrt(max(dot(n,n), 1.e-20));

    float footprint = 2. * halfView.y * pixel.y * z;
    float radius = min(1.6, 74. * footprint);
    float angle = noise(gl_FragCoord.xy) * 6.2831853;
    vec2 dir = vec2(cos(angle), sin(angle));
    float sum = 0.;
    for (int i = 0; i < 16; ++i) {
      float s = (float(i) + .5) / 16.;
      vec2 offset = round(dir * (1.25 + s*s * radius / footprint));
      vec3 delta = positionAt(uv + pixel * offset) - p;
      float d2 = max(dot(delta, delta), 1.e-8);
      float cosine = (dot(n, delta) - .15 * footprint) * inversesqrt(d2);
      sum += max(0., cosine - .06) * max(0., 1. - d2 / (radius * radius));
      dir = mat2(-.737369, .675490, -.675490, -.737369) * dir;
    }
    gl_FragColor.r = sum * (1. - smoothstep(50., 100., z)) / 16.;
  }
`;

// Bloom: a chain of ever smaller pictures, each blurred on the way down and added up on the way back.
const down = /* glsl */ `
  uniform sampler2D from; uniform vec2 texel; uniform float first;
  vec3 tap(vec2 o) { vec3 c = texture2D(from, vUv + o * texel).rgb; if (first > .5) { c = min(c, vec3(40.)); float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.7, 5., l) / (1. + l * .06); } return c; }
  void main() { vec3 c = tap(vec2(0.)) * .125; c += (tap(vec2(-1., -1.)) + tap(vec2(1., -1.)) + tap(vec2(-1., 1.)) + tap(vec2(1., 1.))) * .125; c += (tap(vec2(-2., 0.)) + tap(vec2(2., 0.)) + tap(vec2(0., -2.)) + tap(vec2(0., 2.))) * .0625; c += (tap(vec2(-2., -2.)) + tap(vec2(2., -2.)) + tap(vec2(-2., 2.)) + tap(vec2(2., 2.))) * .03125; gl_FragColor = vec4(c, 1.); }
`;
const rise = /* glsl */ `
  uniform sampler2D from; uniform vec2 texel;
  void main() { vec3 c = vec3(0.); for (int y = -1; y <= 1; ++y) for (int x = -1; x <= 1; ++x) c += texture2D(from, vUv + vec2(x, y) * texel).rgb * (x == 0 ? 2. : 1.) * (y == 0 ? 2. : 1.); gl_FragColor = vec4(c / 16., 1.); }
`;
// How bright is the view? 96 spots, weighted to the middle and the road, averaged as logarithms; follows changes like an eye.
const meter = /* glsl */ `
  uniform sampler2D radiance, before; uniform float ease;
  void main() {
    float sum = 0., weight = 0.;
    for (int y = 0; y < 8; ++y) for (int x = 0; x < 12; ++x) { vec2 uv = (vec2(x, y) + .5) / vec2(12., 8.); float w = exp(-dot((uv - vec2(.5, .42)) * vec2(1.5, 2.1), (uv - vec2(.5, .42)) * vec2(1.5, 2.1))); float l = dot(min(textureLod(radiance, uv, 0.).rgb, vec3(3.)), vec3(.2126, .7152, .0722)); sum += w * log(max(l, .012)); weight += w; }
    float want = clamp(pow(.29 / exp(sum / weight), .5), .86, 1.75), old = texelFetch(before, ivec2(0), 0).r;
    gl_FragColor = vec4(old > .01 ? mix(old, want, ease) : want);
  }
`;

const finish = /* glsl */ `
  uniform sampler2D radiance, occlusion, glow, eye;
  uniform float look;
  uniform vec3 sunView, upView;
  uniform vec2 aoPixel;

  // A film-like curve with open shadows and a long shoulder (the ACES fit, with a fifth of a softer curve mixed in), applied mostly to brightness so that brick stays brick and sky stays blue.
float curve(float x) { float film = x * .84, open = x * 1.5; film = film * (2.51 * film + .03) / (film * (2.43 * film + .59) + .14); open = open / (open + .72); return mix(film, open, .22); }
  vec3 grade(vec3 c) {
    float l = max(dot(c, vec3(.2126, .7152, .0722)), 1e-5), t = curve(l);
    vec3 kept = c * (t / l), each = vec3(curve(c.r), curve(c.g), curve(c.b));
    c = mix(kept, each, clamp(.45 + .5 * t, 0., 1.));
    float g = dot(c, vec3(.2126, .7152, .0722));
    c = mix(vec3(g), c, 1.14);                                               // a little more colour
    c *= mix(vec3(.985, 1., 1.03), vec3(1.025, 1., .968), smoothstep(.05, .7, g));   // cool shade, warm sun
    return clamp(c, 0., 1.);
  }

  // Cross-bilateral resolve keeps shading off the sky around thin geometry.
  float shade(float z) {
    if (z > 100.) return 1.;
    float sum = 0., weight = 0.;
    for (int y = -1; y <= 1; ++y) for (int x = -1; x <= 1; ++x) {
      vec2 off = vec2(float(x), float(y));
      vec2 tap = textureLod(occlusion, vUv + off * aoPixel, 0.).rg;
      float delta = (z - tap.g) / (.012 + z * .009);
      float w = 1. / ((1. + delta * delta) * (1. + .55 * dot(off, off)));
      sum += w * tap.r;
      weight += w;
    }
    return exp(-2.65 * sum / max(weight, .025));
  }
  void main() {
    vec3 p = positionAt(vUv);
    vec3 rgb = texture2D(radiance, vUv).rgb;
    float luminance = dot(rgb, vec3(.2126, .7152, .0722));
    rgb *= mix(shade(-p.z), 1., .3 * smoothstep(.2, 1., luminance));

    // Aerial perspective in linear light. Keep the photographed sky intact.
    float towardSun = max(dot(normalize(p), sunView), 0.);
    float forward = pow(towardSun, 8.);
    vec3 air = vec3(.56, .69, .86) + vec3(.48, .39, .27) * forward;
    if (-p.z < 4500.) {
      float range = max(0., length(p) - 7.);
      rgb = mix(rgb, air, 1. - exp(-range * (.00034 + .00000054 * range)));
    } else rgb = mix(rgb, air, exp(-max(dot(normalize(p), upView), 0.) * 17.));   // the sky sinks into the same haze, so the land has no edge
    rgb += vec3(.055, .043, .032) * forward * forward;
    // Light that scatters in the lens: only what is really bright (lamps, sun on glass and chrome) blooms.
    rgb += texture2D(glow, vUv).rgb * .085;
    // The eye opens up in a shady lane and closes down in a sunny square.
    rgb *= texelFetch(eye, ivec2(0), 0).r;
    vec2 q = vUv - .5;
    rgb *= 1. - .38 * dot(q,q);
    rgb = grade(max(rgb, vec3(0.)) * toneMappingExposure);
    gl_FragColor = vec4(rgb, 1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb += (noise(gl_FragCoord.xy + 19.) - .5) / 255.;
  }
`;

/** The photographed sky, up to 9 times as bright as white. The picture holds logarithms (pipeline/sky.py). */
export async function sky(url, small) {
  const b = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), w = small ? b.width / 2 : b.width, h = small ? b.height / 2 : b.height, g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0, w, h); b.close();
  const d = g.getImageData(0, 0, w, h).data, half = Uint16Array.from({ length: 256 }, (_, i) => THREE.DataUtils.toHalfFloat(Math.expm1(i / 255 * Math.log1p(72)) / 8)), one = THREE.DataUtils.toHalfFloat(1), o = new Uint16Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let i = y * w * 4, k = (h - 1 - y) * w * 4, e = i + w * 4; i < e; i += 4, k += 4) { o[k] = half[d[i]]; o[k + 1] = half[d[i + 1]]; o[k + 2] = half[d[i + 2]]; o[k + 3] = one; }
  const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat, THREE.HalfFloatType, THREE.EquirectangularReflectionMapping); t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.LinearSRGBColorSpace; t.needsUpdate = true; return t;
}

export function daylight(ctx) {
  const { renderer, camera, scene, sunDir, phone, q } = ctx;
  const gl = renderer.getContext();
  // Keep the direct MSAA path on mobile and devices without renderable HDR.
  if (phone || q.get('quality') === 'low' || !renderer.extensions.has('EXT_color_buffer_float') ||
      !gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES).includes(4)) {
    scene.fog.density = .0016;
    return Object.assign(() => renderer.render(scene, camera), { target: () => null });
  }

  const frame = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1), samples: 4
  });
  const ao = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RGFormat, type: THREE.HalfFloatType, depthBuffer: false,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter
  });
  const soft = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }), LEVELS = 6, downs = Array.from({ length: LEVELS }, soft), ups = Array.from({ length: LEVELS - 1 }, soft);
  let eyes = [soft(), soft()]; for (const e of eyes) e.texture.minFilter = e.texture.magFilter = THREE.NearestFilter; let jumped = 2;
  const pixel = new THREE.Vector2(), aoPixel = new THREE.Vector2(), halfView = new THREE.Vector2();
  const sunView = new THREE.Vector3(), upView = new THREE.Vector3();
  const uniforms = {
    radiance: { value: frame.texture }, depthMap: { value: frame.depthTexture }, occlusion: { value: ao.texture }, glow: { value: ups[0].texture }, eye: { value: null }, look: { value: 0 },
    from: { value: null }, texel: { value: new THREE.Vector2() }, first: { value: 0 }, before: { value: null }, ease: { value: 1 },
    clip: { value: new THREE.Vector2(camera.near, 1 - camera.near / camera.far) },
    pixel: { value: pixel }, aoPixel: { value: aoPixel }, halfView: { value: halfView }, sunView: { value: sunView }, upView: { value: upView }
  };
  const pass = (fragment, more = {}) => new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms, ...more, depthTest: false, depthWrite: false, fragmentShader: common + fragment,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
  }));
  const shadow = pass(contacts), expose = pass(finish), shrink = pass(down), grow = pass(rise, { blending: THREE.AdditiveBlending, transparent: true }), lay = pass(rise), measure = pass(meter);
  let last = performance.now(); const was = new THREE.Vector3();
  scene.fog.density = 0;
  renderer.info.autoReset = false;
  /** Gives every picture in the chain the size of the screen. */
  const fit = () => {
    const { width, height } = renderer.domElement;
    if (width !== frame.width || height !== frame.height) {
      frame.setSize(width, height); for (let i = 0; i < LEVELS; i++) { const w = Math.max(2, width >> i + 1), h = Math.max(2, height >> i + 1); downs[i].setSize(w, h); ups[i]?.setSize(w, h); }
      const scale = Math.min(1, Math.sqrt(1000000 / (width * height)));
      ao.setSize(Math.ceil(width * scale), Math.ceil(height * scale));
      pixel.set(1 / width, 1 / height);
      aoPixel.set(1 / ao.width, 1 / ao.height);
    }
  };
  /** What the city is painted into: its shaders are built for that. */
  const target = () => { fit(); return frame; };
  return Object.assign(() => {
    renderer.info.reset();
    if (ctx.lite) { scene.fog.density = .0016; renderer.setRenderTarget(null); renderer.render(scene, camera); return; }   // a slow computer: straight to the screen
    fit();
    renderer.setRenderTarget(frame);
    renderer.render(scene, camera);
    halfView.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
    sunView.copy(sunDir).transformDirection(camera.matrixWorldInverse); upView.set(0, 1, 0).transformDirection(camera.matrixWorldInverse);
    renderer.setRenderTarget(ao);
    shadow.render(renderer);
    // bloom
    const auto = renderer.autoClear; renderer.autoClear = false;
    for (let i = 0; i < LEVELS; i++) { const src = i ? downs[i - 1] : frame; uniforms.from.value = src.texture; uniforms.texel.value.set(1 / src.width, 1 / src.height); uniforms.first.value = i ? 0 : 1; renderer.setRenderTarget(downs[i]); shrink.render(renderer); }
    for (let i = LEVELS - 2; i >= 0; i--) { uniforms.from.value = downs[i].texture; uniforms.texel.value.set(1 / downs[i].width, 1 / downs[i].height); renderer.setRenderTarget(ups[i]); lay.render(renderer); const src = i === LEVELS - 2 ? downs[i + 1] : ups[i + 1]; uniforms.from.value = src.texture; uniforms.texel.value.set(1 / src.width, 1 / src.height); grow.render(renderer); }
    // exposure: at once after a jump, otherwise over about a second
    const now = performance.now(), dt = Math.min((now - last) / 1000, .1); last = now; if (was.distanceToSquared(camera.position) > 64) jumped = 2; was.copy(camera.position);
    uniforms.ease.value = jumped > 0 ? 1 : 1 - Math.exp(-dt * 1.7); jumped--; uniforms.before.value = eyes[0].texture; renderer.setRenderTarget(eyes[1]); measure.render(renderer); eyes.reverse(); uniforms.eye.value = eyes[0].texture;
    renderer.setRenderTarget(null);
    expose.render(renderer); renderer.autoClear = auto;
  }, { target });
}

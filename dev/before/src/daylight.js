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

const finish = /* glsl */ `
  uniform sampler2D radiance, occlusion;
  uniform vec3 sunView;
  uniform vec2 aoPixel;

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
    rgb *= mix(shade(-p.z), 1., .4 * smoothstep(.2, 1., luminance));

    // Aerial perspective in linear light. Keep the photographed sky intact.
    float towardSun = max(dot(normalize(p), sunView), 0.);
    float forward = pow(towardSun, 8.);
    if (-p.z < 4500.) {
      float range = max(0., length(p) - 7.);
      vec3 air = vec3(.56, .69, .86) + vec3(.48, .39, .27) * forward;
      rgb = mix(rgb, air, 1. - exp(-range * (.00034 + .00000054 * range)));
    }
    rgb += vec3(.055, .043, .032) * forward * forward;
    // Restrained lens falloff and shoulder. Dither after display conversion.
    vec2 q = vUv - .5;
    rgb *= 1. - .36 * dot(q,q);
    gl_FragColor = vec4(max(rgb, vec3(0.)), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    gl_FragColor.rgb += (noise(gl_FragCoord.xy + 19.) - .5) / 255.;
  }
`;

export function daylight({ renderer, camera, scene, sunDir, phone, q }) {
  const gl = renderer.getContext();
  // Keep the direct MSAA path on mobile and devices without renderable HDR.
  if (phone || q.get('quality') === 'low' || !renderer.extensions.has('EXT_color_buffer_float') ||
      !gl.getInternalformatParameter(gl.RENDERBUFFER, gl.RGBA16F, gl.SAMPLES).includes(4)) {
    scene.fog.density = .0016;
    return () => renderer.render(scene, camera);
  }

  const frame = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1), samples: 4
  });
  const ao = new THREE.WebGLRenderTarget(1, 1, {
    format: THREE.RGFormat, type: THREE.HalfFloatType, depthBuffer: false,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter
  });
  const pixel = new THREE.Vector2(), aoPixel = new THREE.Vector2(), halfView = new THREE.Vector2();
  const sunView = new THREE.Vector3();
  const uniforms = {
    radiance: { value: frame.texture }, depthMap: { value: frame.depthTexture }, occlusion: { value: ao.texture },
    clip: { value: new THREE.Vector2(camera.near, 1 - camera.near / camera.far) },
    pixel: { value: pixel }, aoPixel: { value: aoPixel }, halfView: { value: halfView }, sunView: { value: sunView }
  };
  const pass = fragment => new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false, fragmentShader: common + fragment,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }'
  }));
  const shadow = pass(contacts), expose = pass(finish);
  scene.fog.density = 0;
  renderer.info.autoReset = false;
  return () => {
    renderer.info.reset();
    const { width, height } = renderer.domElement;
    if (width !== frame.width || height !== frame.height) {
      frame.setSize(width, height);
      const scale = Math.min(1, Math.sqrt(1600000 / (width * height)));
      ao.setSize(Math.ceil(width * scale), Math.ceil(height * scale));
      pixel.set(1 / width, 1 / height);
      aoPixel.set(1 / ao.width, 1 / ao.height);
    }
    renderer.setRenderTarget(frame);
    renderer.render(scene, camera);
    halfView.set(1 / camera.projectionMatrix.elements[0], 1 / camera.projectionMatrix.elements[5]);
    sunView.copy(sunDir).transformDirection(camera.matrixWorldInverse);
    renderer.setRenderTarget(ao);
    shadow.render(renderer);
    renderer.setRenderTarget(null);
    expose.render(renderer);
  };
}

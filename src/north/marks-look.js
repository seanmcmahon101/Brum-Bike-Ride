// What the paint, patches and iron on the roads of the north look like, and the tarmac of each street. Main thread; the shapes come from marks-paint.js.
import * as THREE from 'three';
import { cityLight } from '../world.js';
const NOISE = 'float kh(vec2 p) { p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float kn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(kh(i), kh(i + vec2(1, 0)), f.x), mix(kh(i + vec2(0, 1)), kh(i + vec2(1, 1)), f.x), f.y); }\n';

/** One material for all of it: vK is metres across, half the width, sun, metres along; vT the material, a seed, a tone, how strong. Thin lines fade instead of flickering once they are narrower than a pixel. */
export function paint(ctx) {
  const mat = cityLight(new THREE.MeshStandardMaterial({ roughness: .8, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -.6, polygonOffsetUnits: -3 }), ctx.NW), before = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    before(s, r); s.uniforms.uFar = ctx.shadowFar;
    s.vertexShader = 'attribute vec4 aK; attribute vec4 aT; varying vec4 vK; varying vec4 vT; varying vec2 vQ; varying float vD;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvK = aK; vT = vec4(aT.x, aT.y / 255., aT.z, aT.w / 255.); vQ = position.xz; vD = -mvPosition.z;');
    s.fragmentShader = 'varying vec4 vK; varying vec4 vT; varying vec2 vQ; varying float vD; uniform vec2 uFar; float gR;\n' + NOISE + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float ty = floor(vT.x + .5), f = max(fwidth(vK.x), 1e-5), fine = 1. - smoothstep(.004, .03, length(fwidth(vQ))), x = abs(vK.x), a = clamp((vK.y - x) / f + .5, 0., 1.) * min(1., 2. * vK.y / f); vec3 c = vec3(0.); gR = .9;
        float n9 = kn(vQ * 9. + vT.y * 40.), n31 = mix(.5, kn(vQ * 31.), fine), old = kn(vQ * .11 + 3.), n2 = kn(vQ * 1.7 + 11.);
        if (ty < 1.5) {                                  // white and yellow: thick plastic, worn through to the stones where tyres run, grey with dust, a little cracked across
          float g = n31 * .5 + n9 * .5, tired = .30 * kn(vQ * .037 + 7.) + .16 * n2 - .1, w = smoothstep(.16 + tired, .4 + tired, g + .12); a *= mix(1., mix(.16, 1., w), .35 + .65 * fine);
          float crack = smoothstep(.06, .02, abs(fract(vK.w * 2.3 + n9 * .5 + vT.y * 9.) - .5)) * fine * step(.55, n2); a *= 1. - .5 * crack;
          c = (ty < .5 ? vec3(.60, .60, .565) : vec3(.62, .40, .045)) * (.70 + .22 * n9 + .22 * old); a *= .95; gR = .62 + .25 * n9;
        } else if (ty < 2.5) {                           // coloured surfacing: resin with chippings, gone in the wheel tracks
          float grit = mix(.5, kh(floor(vQ * 150.)), fine), worn = smoothstep(.30, .85, n31 * .3 + n9 * .3 + n2 * .16 + old * .34 + .14 * (grit - .5));
          c = vT.z < .5 ? vec3(.165, .06, .046) : vT.z < 1.5 ? vec3(.235, .185, .112) : vT.z < 2.5 ? vec3(.045, .115, .062) : vec3(.15, .15, .155); c *= .80 + .32 * grit + .1 * n2 + .1 * n9; a = vT.w * mix(1., .52, worn); gR = .95;
        } else if (ty < 3.5 || ty > 9.5) {               // tarmac put down later: darker while it is young, paler where the stones show
          a = vT.w * (.82 + .3 * (n9 - .5) + .35 * (n2 - .5)) * (vK.y > .99 ? 1. : a); c = ty < 5. ? vec3(.012, .012, .013) : vec3(.27, .262, .25) * (.8 + .4 * n31); gR = .93;
        } else if (ty < 4.5) {                           // seams: bitumen poured along a joint, or the joint itself opening; never quite straight
          float wob = (kn(vec2(vK.w * 1.3, vT.y * 90.)) - .5) * vK.y * 1.1, th = vK.y * (.45 + .6 * kn(vec2(vK.w * .8, vT.y * 50. + 4.))); a = clamp((th - abs(vK.x - wob)) / f + .5, 0., 1.) * min(1., 2. * th / f) * vT.w * smoothstep(.12, .4, kn(vec2(vK.w * .35, vT.y * 70. + 9.))); c = vec3(.013); gR = .6;
        } else if (ty < 5.5) { float t = x / vK.y; a = vT.w * (1. - t * t) * (1. - t * t) * (.55 + .6 * kn(vec2(vQ * .5)) + .2 * n9); c = vec3(.02, .019, .02); gR = .7;   // where the tyres go
        } else if (ty < 8.5) {                           // iron: a round cover, a gully, an oblong lid
          vec2 p = vec2(vK.x, vK.w); float e = max(fwidth(p.x), fwidth(p.y)), sharp = 1. - smoothstep(.04, .2, e), d = ty < 6.5 ? length(p) : max(abs(p.x), abs(p.y)); a = clamp((.98 - d) / e + .5, 0., 1.);
          float rim = smoothstep(.80 - e, .80 + e, d), gap = smoothstep(.035 + e, .0, abs(d - .80)), bump = 0., hole = 0.;
          if (ty < 6.5) { vec2 q = p * (vT.y < .5 ? 5. : 3.5); bump = vT.y < .5 ? step(.5, fract(q.x) + 0.) == step(.5, fract(q.y)) ? .7 : .2 : smoothstep(.34, .28, length(fract(q) - .5)); hole = smoothstep(.07 + e, .07, length(vec2(abs(p.x) - .52, p.y))); }
          else if (ty < 7.5) { float bars = fract((p.x * .5 + .5) * 5.); hole = smoothstep(.22 - e * 2., .22 + e * 2., bars) * smoothstep(.86 + e * 2., .86 - e * 2., bars) * step(d, .78) * step(.07, abs(p.y)); }
          else { bump = step(.5, fract((p.x + p.y) * 4.)) * step(d, .8); gap = max(gap, smoothstep(.03 + e, .0, abs(p.y)) * step(d, .8) * step(.45, vT.y)); }
          c = mix(vec3(.085, .078, .072), mix(vec3(.05, .046, .042), vec3(.135, .125, .115), mix(.4, bump, sharp)), 1. - rim) * (.75 + .5 * n9); c += vec3(.05, .022, .008) * smoothstep(.5, .8, n2); c = mix(c, vec3(.006), max(gap * .85, hole)); gR = .52;
        } else {                                         // blister paving, 40 cm slabs
          vec2 p = vec2(vK.x, vK.w), q = p / .0667, s = p / .4; float e = max(fwidth(p.x), fwidth(p.y)), dots = smoothstep(.36, .26, length(fract(q) - .5)) * (1. - smoothstep(.01, .035, e)); vec2 j = abs(fract(s) - .5); float joint = smoothstep(.485 - e * 2.5, .497, max(j.x, j.y)) * min(1., .012 / e);
          c = (vT.z < .5 ? vec3(.235, .088, .062) : vec3(.40, .315, .19)) * (.74 + .22 * kh(floor(s) + vT.y * 7.) + .18 * n9) * (1. - .55 * joint); float hi = smoothstep(.36, .26, length(fract(q + vec2(.09, -.09)) - .5)); c *= 1. + .34 * dots - .28 * (hi - dots) * (1. - smoothstep(.01, .035, e)); a = 1.; gR = .85; }
        diffuseColor.rgb = c; diffuseColor.a = clamp(a, 0., 1.); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n{ float far = mix(1., vK.z, smoothstep(uFar.x, uFar.y, vD)); reflectedLight.directDiffuse *= far; reflectedLight.directSpecular *= far; }');
  }; mat.customProgramCacheKey = () => 'northpaint'; return mat;
}

/** The tarmac of the north differs from street to street: 8 kinds in 5 shades, packed into the byte beside the direction of the paving (see tarmac() in ground-worker.js). Added to the look of the ground just before the puddles. */
export function tarmac(mat) {
  const before = mat.onBeforeCompile, spot = 'col *= mix(1., .5, wetEdge * .8);';
  mat.onBeforeCompile = (s, r) => { before.call(mat, s, r); if (!s.fragmentShader.includes(spot)) { console.warn('north: the ground has changed, streets all get the same tarmac'); return; }
    s.fragmentShader = s.fragmentShader.replace(spot, `{ vec2 tp = cuv * vec2(textureSize(tDir, 0)) - .5 + (vec2(fine, big) - .5) * .35; ivec2 ti = ivec2(floor(tp)), tm = textureSize(tDir, 0) - 1; vec2 tf = fract(tp); vec4 kind = vec4(0.);   // shade, chippings, warmth, how coarse
      for (int q = 0; q < 4; q++) { ivec2 o = ivec2(q & 1, q >> 1); float k = floor(texelFetch(tDir, clamp(ti + o, ivec2(0), tm), 0).g * 255. + .5), w = (o.x == 1 ? tf.x : 1. - tf.x) * (o.y == 1 ? tf.y : 1. - tf.y); k -= k < 43.5 ? 0. : k < 127.5 ? 44. : k < 211.5 ? 128. : 212.; float m = floor(k / 5. + .01), h = k - m * 5.;
        kind += w * vec4((m < .5 ? .72 : m < 1.5 ? .95 : m < 2.5 ? 1.18 : m < 3.5 ? 1.08 : m < 4.5 ? 1.42 : m < 5.5 ? 1.3 : m < 6.5 ? .84 : 1.55) * (.88 + .06 * h), m == 3. || m == 5. ? 1. : m == 4. ? .55 : 0., m == 4. ? 1. : m == 7. ? .35 : m == 5. ? -.4 : 0., h * .25); }
      vec2 sp = mod(vP.xz, 512.) * mat2(.8, .6, -.6, .8) * 58., sc = floor(sp); float s1 = h21(sc), s2 = h21(sc + 17.3), stones = s1 * step(length(fract(sp) - .5 - (vec2(s2, h21(sc + 5.1)) - .5) * .5), .22 + .26 * s2), far2 = 1. - smoothstep(.004, .016, max(fp.x, fp.y)); col *= kind.x; col *= 1. + kind.y * ((step(.55, stones) * (.1 + stones * .75) - .12) * far2 + .08); col *= mix(vec3(1.), kind.z > 0. ? vec3(1.06, .99, .94) : vec3(.93, .99, 1.08), abs(kind.z)); }\n          ` + spot); };
  mat.customProgramCacheKey = () => 'northground'; return mat;
}

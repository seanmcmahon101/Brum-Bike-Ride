// The sounds that belong to a place: the fountain, voices by the shops, birds under the trees, engines and trams going past, and the echo of a narrow lane.
const FOUNTAINS = [[-156, 81, 1], [-146, 93, .7]];

/** Fourteen people talking at once, too far off to make out a word. */
function babble(A) {
  const sr = 16000, n = sr * 9, b = A.createBuffer(1, n, sr), d = b.getChannelData(0); let s = 11; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let v = 0; v < 14; v++) {
    const f0 = 95 + 130 * R(), amp = .25 + .75 * R() ** 2; let t = R() * sr * .3 | 0, ph = 0, a1 = 0, a2 = 0, b1 = 0, b2 = 0;
    while (t < n) {
      const pause = R() < .1, L = sr * (pause ? .3 + .9 * R() : .11 + .13 * R()) | 0; if (pause) { t += L; continue; }
      const F1 = 320 + 480 * R(), F2 = 950 + 1250 * R(), f = f0 * (.88 + .3 * R()), k1 = 2 * .975 * Math.cos(6.283 * F1 / sr), k2 = 2 * .965 * Math.cos(6.283 * F2 / sr), hush = R() < .22;
      for (let i = 0; i < L && t + i < n; i++) { ph += f / sr; let x = hush ? (R() - .5) * .5 : -.12; if (ph > 1) { ph--; if (!hush) x = 1; } const y1 = x + k1 * a1 - .9506 * a2, y2 = x + k2 * b1 - .9312 * b2; a2 = a1; a1 = y1; b2 = b1; b1 = y2; d[t + i] += (y1 * .5 + y2 * .4) * Math.sin(Math.PI * i / L) * amp * .02; }
      t += L;
    }
  }
  const m = sr * .1; for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * k + d[n - m + i] * (1 - k); } let top = 0; for (const v of d) top = Math.max(top, Math.abs(v)); for (let i = 0; i < n; i++) d[i] *= .8 / top; return b;
}

export function ambience(ctx, A, N, { loop, near, puff, wet }) {
  const { W } = ctx, trees = W.things.points.trees, pan = v => { const p = A.createStereoPanner(); p.connect(N.out); const e = A.createGain(); e.gain.value = .5; p.connect(e).connect(N.echo); return p; };
  const pf = pan(), pt = pan(), pc = pan(), spray = loop(N.white, 'bandpass', 2300, .35, pf), pour = loop(N.brown, 'bandpass', 620, .5, pf), talk = loop(babble(A), 'lowpass', 1500, .3, pc);
  const lanes = [pan(), pan()].map(p => ({ p, eng: loop(N.brown, 'lowpass', 200, .8, p), tyre: loop(N.white, 'bandpass', 950, .6, p) }));
  const rail = loop(N.brown, 'bandpass', 150, .9, pt), hum = A.createOscillator(), hg = A.createGain(), hf = A.createBiquadFilter(); hum.type = 'sawtooth'; hum.frequency.value = 118; hf.type = 'lowpass'; hf.frequency.value = 520; hg.gain.value = 0; hum.connect(hf).connect(hg).connect(pt); hum.start();
  let tick = 0, shut = 0, bird = 3, leaf = 0, crowd = 0; const state = { shut: 0, crowd: 0, leaf: 0, cars: 0 };

  /** Three notes from a blackbird, or a sparrow's chirp, somewhere up to one side. */
  function sing() {
    const p = A.createStereoPanner(), g = A.createGain(); p.pan.value = Math.random() * 1.6 - .8; g.gain.value = .5 + .5 * Math.random(); g.connect(p).connect(N.out); g.connect(N.echo); const black = Math.random() < .45, n = black ? 3 + (Math.random() * 3 | 0) : 2 + (Math.random() * 6 | 0), base = black ? 1900 : 3900; let t = A.currentTime + .02;
    for (let i = 0; i < n; i++) { const o = A.createOscillator(), e = A.createGain(), L = black ? .12 + .16 * Math.random() : .05 + .03 * Math.random(), f = base * (.85 + .4 * Math.random()); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * (black ? .85 + .4 * Math.random() : .7), t + L); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(black ? .03 : .018, t + L * .25); e.gain.linearRampToValueAtTime(0, t + L); o.connect(e).connect(g); o.start(t); o.stop(t + L + .02); t += L + (black ? .03 + .08 * Math.random() : .06 + .05 * Math.random()); }
  }
  const side = (x, z, me) => { const a = Math.atan2(x - me.x, me.z - z) - me.heading; return Math.max(-.85, Math.min(.85, Math.sin(a) * .9)); };

  /** me: { x, z, heading } */
  function update(dt, me) {
    if ((tick -= dt) < 0) {
      tick = .14; const { x, z } = me;
      { let g = 0, q = 0; for (const [a, b, k] of FOUNTAINS) { const d = Math.hypot(a - x, b - z), v = k / (1 + (d / 8) ** 2); g += v; q += v * side(a, b, me); } if (g < .004) g = 0; near(spray.g, g * .05, .2); near(pour.g, g * .5, .2); if (g) near(pf.pan, q / g, .15); }
      // how closely the houses stand: eight looks round, up to 16 m
      { let c = 0; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, dx = Math.sin(a), dz = Math.cos(a); for (let r = 2; r <= 16; r += 2) if (W.surface(x + dx * r, z + dz * r) === 0) { c += 1 - r / 18; break; } } shut += (Math.min(1, c / 4) - shut) * .25; near(wet, .1 + .5 * shut * shut, .4); }
      { let n = 0; for (const s of ctx.mods.buildings?.shops || []) { const dx = s.x - x, dz = s.z - z, d = dx * dx + dz * dz; if (d < 1600) n += 1 - d / 1600; } const plaza = Math.hypot(x + 156, z - 92) < 60 ? .5 : 0; crowd += (Math.min(1, n / 14 + plaza) - crowd) * .1; near(talk.g, crowd * .13, .5); near(talk.f, 900 + 900 * (1 - shut), .5); near(pc.pan, Math.sin((ctx.time || 0) * .11) * .3, .5); }
      { let n = 0; for (const t of trees) if (Math.abs(t[0] - x) < 26 && Math.abs(t[1] - z) < 26) n++; leaf = Math.min(1, n / 6); }
      const T = ctx.mods.traffic, near2 = (T?.vehicles || []).filter(v => v.on).map(v => [Math.hypot(v.x - x, v.z - z), v]).filter(v => v[0] < 45).sort((a, b) => a[0] - b[0]);
      lanes.forEach((l, i) => { const [d, v] = near2[i] || [99]; if (!v) { near(l.eng.g, 0, .3); near(l.tyre.g, 0, .3); return; } const g = 1 / (1 + (d / 5) ** 2), s = v.v || 0; near(l.eng.g, g * (v.bus ? 1.5 : .75), .14); near(l.eng.f, (v.bus ? 130 : 190) + s * 16, .2); near(l.tyre.g, g * Math.min(1, s / 9) * .1, .14); near(l.p.pan, side(v.x, v.z, me), .14); });
      { let b = null, e = 1e9; for (const t of T?.trams || []) if (t.on) for (const c of t.c) { const d = Math.hypot(c.x - x, c.z - z); if (d < e) { e = d; b = [t, c]; } } const g = b && e < 60 ? 1 / (1 + (e / 8) ** 2) : 0, s = b ? Math.abs(b[0].v || 0) : 0; near(rail.g, g * Math.min(1, s / 5) * 1.3, .2); near(hg.gain, g * .022 * (.3 + Math.min(1, s / 6)), .2); near(hum.frequency, 96 + s * 17, .25); if (g) near(pt.pan, side(b[1].x, b[1].z, me), .2); }
      state.shut = shut; state.crowd = crowd; state.leaf = leaf; state.cars = near2.length;
    }
    if ((bird -= dt) < 0) { bird = 1.2 + 5 * Math.random(); if (Math.random() < leaf) sing(); }
  }
  return { update, state };
}

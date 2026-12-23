// Everything you hear, made on the spot with WebAudio: tyres, wind, freewheel, chain, bell, brakes, and the town around you.
import { ambience } from './ambience.js';
let mute = false, apply = null;
export function setMuted(b) { mute = !!b; apply?.(); }
export function createSound(ctx) {
  let A = null, N = null, place = null; const { player, q } = ctx, near = (p, v, t = .08) => p.setTargetAtTime(v, A.currentTime, t);
  const s = { tick: 0, ring: -9, next: 5, brake: 0, clunk: 0, tread: 0 };

  function build() {
    A = new (window.AudioContext || window.webkitAudioContext)(); const sr = A.sampleRate, out = A.createGain(), lim = A.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; out.gain.value = 0; out.connect(lim).connect(A.destination);
    const noise = (sec, f) => { const b = A.createBuffer(1, sr * sec, sr), d = b.getChannelData(0); f(d); const n = Math.floor(sr * .05); for (let i = 0; i < n; i++) { const k = i / n; d[i] = d[i] * k + d[d.length - n + i] * (1 - k); } return b; };   // the end runs into the start
    const white = noise(3, d => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }), brown = noise(5, d => { let v = 0; for (let i = 0; i < d.length; i++) { v = (v + (Math.random() * 2 - 1) * .02) / 1.02; d[i] = v * 3.5; } });
    // rough ground: single grains under the tyre, not a hiss
    const grit = noise(3, d => { let v = 0; for (let i = 0; i < d.length; i++) { if (Math.random() < .006) v += (Math.random() - .5) * 2.2; v *= .93; d[i] = v; } });
    const loop = (buf, type, f, Q, to = out) => { const n = A.createBufferSource(), k = A.createBiquadFilter(), g = A.createGain(); n.buffer = buf; n.loop = true; k.type = type; k.frequency.value = f; k.Q.value = Q; g.gain.value = 0; n.connect(k).connect(g).connect(to); n.start(0, Math.random() * 2); return { src: n, f: k.frequency, g: g.gain, node: g }; };
    const echo = A.createConvolver(), tail = A.createBuffer(2, sr * 1.6, sr); for (let c = 0; c < 2; c++) { const d = tail.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2 * (i < sr * .018 ? 0 : 1); } echo.buffer = tail; const wet = A.createGain(); wet.gain.value = .16; echo.connect(wet).connect(out);   // house fronts
    N = { out, echo, white, brown, sr, roll: loop(brown, 'lowpass', 300, .4), grain: loop(grit, 'bandpass', 900, .5), hiss: loop(white, 'bandpass', 2600, .5), wind: loop(brown, 'bandpass', 420, .5), gust: loop(white, 'bandpass', 700, .7), chain: loop(white, 'bandpass', 3100, 2.2), rub: loop(grit, 'bandpass', 1700, 1), town: loop(brown, 'lowpass', 190, .3), wash: loop(brown, 'bandpass', 560, .4) };
    const sq = A.createOscillator(), sq2 = A.createOscillator(), sg = A.createGain(), sf = A.createBiquadFilter(); sq.type = 'triangle'; sq.frequency.value = 1960; sq2.frequency.value = 11; const wob = A.createGain(); wob.gain.value = 26; sq2.connect(wob).connect(sq.frequency); sf.type = 'bandpass'; sf.frequency.value = 2000; sf.Q.value = 5; sg.gain.value = 0; sq.connect(sf).connect(sg).connect(out); sg.connect(echo); sq.start(); sq2.start(); N.squeal = sg.gain; N.squealF = sq.frequency;
    try { place = ambience(ctx, A, N, { loop, near, puff, wet: wet.gain }); } catch (e) { console.warn('no ambience', e); }
    apply = () => A && near(out.gain, mute || document.hidden ? 0 : player.paused ? .12 : .85, .12); apply(); document.addEventListener('visibilitychange', apply); setInterval(apply, 250);     // update() is not called while paused
  }
  function wake() { if (q.has('view')) return; if (!A) try { build(); } catch { return; } if (A.state !== 'running') A.resume?.().catch?.(() => {}); }
  for (const e of ['pointerdown', 'keydown', 'touchend']) addEventListener(e, wake, { passive: true });
  const on = () => A?.state === 'running';

  /** One short burst of filtered noise. */
  function puff(f, Q, len, vol, { type = 'bandpass', at = 0, to = N.out, buf = N.white, slide } = {}) { const n = A.createBufferSource(), k = A.createBiquadFilter(), g = A.createGain(), t = A.currentTime + at; n.buffer = buf; k.type = type; k.frequency.setValueAtTime(f, t); if (slide) k.frequency.exponentialRampToValueAtTime(slide, t + len); k.Q.value = Q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(1e-4, t + len); n.connect(k).connect(g).connect(to); n.start(t, Math.random() * 2); n.stop(t + len + .02); }
  /** Struck metal: a chord of dying sines. */
  function strike(f, parts, vol, { at = 0, to = N.out, wet = N.echo } = {}) { const t = A.currentTime + at; for (const [m, a, d] of parts) { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * a, t + .002); g.gain.exponentialRampToValueAtTime(1e-5, t + d); o.connect(g); g.connect(to); wet && g.connect(wet); o.start(t); o.stop(t + d + .05); } }
  const BRASS = [[1, 1, 1.5], [1.004, .5, 1.3], [2.76, .5, .8], [5.4, .22, .35], [8.9, .08, .14]];
  function bell() { wake(); if (!on()) return; strike(2093, BRASS, .16); puff(6000, 1, .012, .12); strike(2093, BRASS, .115, { at: .17 }); puff(6000, 1, .012, .08, { at: .17 }); }

  // now and then something far away, somewhere to the left or right
  function far(pan, cut = 1400) { const p = A.createStereoPanner(), k = A.createBiquadFilter(), g = A.createGain(); k.type = 'lowpass'; k.frequency.value = cut; p.pan.value = pan; k.connect(g).connect(p).connect(N.out); g.connect(N.echo); return { in: k, g: g.gain, p: p.pan }; }
  const AFAR = [
    v => { const c = far(-v, 900), t = A.currentTime, n = A.createBufferSource(), m = A.createBiquadFilter(); n.buffer = N.brown; n.loop = true; m.type = 'bandpass'; m.frequency.setValueAtTime(240, t); m.frequency.linearRampToValueAtTime(380, t + 3); m.frequency.linearRampToValueAtTime(210, t + 7); c.g.setValueAtTime(0, t); c.g.linearRampToValueAtTime(.5, t + 3.2); c.g.linearRampToValueAtTime(0, t + 7); c.p.linearRampToValueAtTime(v, t + 7); n.connect(m).connect(c.in); n.start(t); n.stop(t + 7.1); },   // a bus goes by
    v => { const c = far(v, 5200); c.g.value = .5; for (const d of [0, .42]) strike(1245, [[1, 1, 1.1], [2.02, .4, .6], [3.1, .15, .3]], .05, { at: d, to: c.in, wet: null }); },                                                                      // the tram's gong
    v => { const c = far(v, 2600); c.g.value = .8; for (let i = 0; i < 9; i++) { const o = A.createOscillator(), g = A.createGain(), t = A.currentTime + i * .25; o.frequency.value = 2400; g.gain.setValueAtTime(.010, t); g.gain.setValueAtTime(0, t + .1); o.connect(g).connect(c.in); o.start(t); o.stop(t + .12); } },   // green man
    v => { const c = far(v, 1500); c.g.value = .7; const n = 2 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) strike(392, [[.5, .5, 5], [1, 1, 4], [1.19, .55, 3], [1.5, .3, 2.4], [2, .45, 2]], .035, { at: i * 2.1, to: c.in }); },                    // the cathedral clock
    v => { const c = far(v, 2500); c.g.value = .9; const n = 5 + (Math.random() * 5 | 0); for (let i = 0; i < n; i++) puff(900 + 500 * Math.random(), 1.4, .07, .05, { at: i * .105, to: c.in }); },                                                            // pigeons take off
    v => { const c = far(v, 1100); c.g.value = .8; for (let i = 0; i < 2; i++) { const o = A.createOscillator(), g = A.createGain(), t = A.currentTime + i * .95; o.type = 'triangle'; o.frequency.setValueAtTime(330, t); o.frequency.linearRampToValueAtTime(410, t + .2); o.frequency.linearRampToValueAtTime(300, t + .65); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.03, t + .1); g.gain.linearRampToValueAtTime(0, t + .7); o.connect(g).connect(c.in); o.start(t); o.stop(t + .75); } },   // a pigeon
  ];

  /** r: { v, surf, sett, pedal, brake, clunk, thud, rub } once a frame. */
  function update(dt, r) {
    if (!on()) return; const v = Math.abs(r.v), k = Math.min(v / 7, 1.4), grass = r.surf === 3, step = r.surf === 4, pave = r.surf === 2;
    near(N.roll.g, k * (grass ? .34 : pave ? .30 : .24)); near(N.roll.f, 130 + v * (grass ? 18 : 42)); near(N.grain.g, k * (r.sett ? .62 : grass ? .30 : pave ? .20 : .13)); near(N.grain.f, (r.sett ? 420 : grass ? 1500 : 900) + v * 60); near(N.grain.src.playbackRate, .5 + v * .1); near(N.hiss.g, k * k * (grass ? .012 : .017));
    near(N.wind.g, k * k * .30, .25); near(N.wind.f, 260 + v * 38, .25); near(N.gust.g, k * k * .016 * (1 + .5 * Math.sin((ctx.time || 0) * .9)), .3);
    const drive = r.pedal * Math.min(1, v / 2); near(N.chain.g, drive * .010 * (1 + .6 * Math.sin((ctx.time || 0) * v * 2.2)), .03); near(N.rub.g, r.rub > .1 && v > .4 ? .22 : 0, .04);
    // freewheel: one tick per tooth when you stop pedalling
    if (v > .7 && r.pedal < .3 && r.brake < .9) { s.tick += dt * v * 2.35; if (s.tick > 1) { s.tick %= 1; const n = Math.min(3, Math.ceil(dt * v * 2.35)); for (let i = 0; i < n; i++) puff(4300 + 500 * Math.random(), 5, .016, .05 * (1 - r.pedal), { at: i * dt / n }); } }
    // joints between paving slabs, the edges of steps, kerbs, rails
    if (pave || step) { s.tread += v * dt; if (s.tread > (step ? .38 : .9)) { s.tread = 0; puff(step ? 110 : 170, 1.2, .07, (step ? .5 : .07) * Math.min(1, v / 3), { type: 'lowpass', buf: N.brown }); } }
    if (r.clunk && ctx.time - s.clunk > .14) { s.clunk = ctx.time; puff(150, 1, .1, .55 * Math.min(1, v / 4 + .2), { type: 'lowpass', buf: N.brown }); puff(1900, 3, .03, .05); }
    if (r.thud > 1.1) { const g = Math.min(1, r.thud / 6); puff(120, .8, .22, 1.1 * g, { type: 'lowpass', buf: N.brown, slide: 50 }); puff(900, 1, .06, .28 * g); strike(520, [[1, .5, .12], [2.3, .5, .09], [3.9, .3, .06]], .06 * g); }
    s.brake += ((r.brake > .5 && r.v > .5 ? Math.min(1, r.v / 4) : 0) - s.brake) * (1 - Math.exp(-dt / .12)); near(N.squeal, s.brake * s.brake * .016, .05); near(N.squealF, 1820 + v * 34, .08);
    near(N.town.g, .20, 1); near(N.wash.g, .045 + .02 * Math.sin((ctx.time || 0) * .17), 1);
    place?.update(dt, r);
    s.next -= dt; if (s.next < 0) { s.next = 7 + Math.random() * 13; AFAR[Math.random() * AFAR.length | 0]((Math.random() * 1.6 - .8) || .3); }
  }
  /** Two rising notes on glass: you have found something. */
  function found() { if (!on()) return; for (const [f, at] of [[880, 0], [1318.5, .13], [1760, .26]]) strike(f, [[1, 1, 1.1], [2.01, .25, .5], [3.02, .08, .2]], .05, { at }); }
  return ctx.sound = { wake, bell, found, update, get context() { return A; }, get out() { return N?.out; }, get place() { return place?.state; } };
}

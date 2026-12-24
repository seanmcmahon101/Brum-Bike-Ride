// Makes the real buildings away from the main thread: nothing in a plan needs the page, so riding up to a church costs no frame.
import { site } from './sights-paint.js';
import * as C from './sights-churches.js';
import * as T from './sights-town.js';
const ALL = { ...C, ...T };
onmessage = ({ data: { n, make, near, d } }) => {
  try {
    const S = site(near); for (const _ of ALL[make](S, d)); const o = S.done(), P = o.P, a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < a[k]) a[k] = P[i]; if (P[i] > b[k]) b[k] = P[i]; }
    o.ball = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2]; postMessage({ n, o }, [o.P.buffer, o.Nn.buffer, o.U.buffer, o.C.buffer, o.Q.buffer, o.I.buffer]);
  } catch (e) { postMessage({ n, bad: make + ': ' + String(e.stack || e).slice(0, 300) }); }
};

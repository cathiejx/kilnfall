import { V, clamp, lerp } from './util.js';

/* MOVES DRAWN BY HAND. A move is a handful of keys on several channels, each a list of [seconds, values...]. Between keys everything runs on a smooth curve that never
   overshoots, so where two keys stand close together it is fast, and where they stand apart it is slow. Every slash has the same length and every R move has the same
   length, whatever the weapon: what makes one heavy is how it is held back and how it lets go, not how long it takes. */
export const BEAT = { light: { hit: [.24, .38], cancel: .5, dur: .85 }, heavy: { hit: [.3, .72], cancel: .85, dur: 1.2 } };
const RAD = Math.PI / 180, TAU = Math.PI * 2, N = 120;
/** A curve through keys that keeps its head: no overshoot, and at rest at both ends. */
export function curve(keys, i) {
  const n = keys.length, T = keys.map(k => k[0]), Y = keys.map(k => k[i] ?? 0), D = [], S = Array(n).fill(0); for (let j = 0; j < n - 1; j++) D[j] = (Y[j + 1] - Y[j]) / Math.max(1e-4, T[j + 1] - T[j]);
  for (let j = 1; j < n - 1; j++) if (D[j - 1] * D[j] > 0) { const a = T[j] - T[j - 1], b = T[j + 1] - T[j], w1 = 2 * b + a, w2 = b + 2 * a; S[j] = (w1 + w2) / (w1 / D[j - 1] + w2 / D[j]); }
  return t => { if (t <= T[0]) return Y[0]; if (t >= T[n - 1]) return Y[n - 1]; let j = 0; while (t > T[j + 1]) j++; const h = T[j + 1] - T[j], u = (t - T[j]) / h, q = u * u, c = q * u; return Y[j] * (2 * c - 3 * q + 1) + h * S[j] * (c - 2 * q + u) + Y[j + 1] * (3 * q - 2 * c) + h * S[j + 1] * (c - q); };
}
const many = (keys, n) => { const f = Array.from({ length: n }, (_, i) => curve(keys, i + 1)); return t => f.map(g => g(t)); };
/** az: 0 is straight ahead, + to his left. el: 0 is level, 90 straight up, 180 straight behind over the head. */
const aim = (az, el) => V(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.cos(az * RAD) * Math.cos(el * RAD));
export const PARTS = ['turn', 'bow', 'tip', 'rise', 'sink', 'twist', 'look', 'nod', 'tilt', 'fore', 'curl'], DEG = { turn: 1, bow: 1, tip: 1, twist: 1, look: 1, nod: 1, tilt: 1 };
/** Turn what somebody drew into what he can do. */
export function play(k, light, last) {
  const B = light ? BEAT.light : BEAT.heavy, hits = k.hits || [B.hit], n = hits.length, blade = many(k.blade, 2), t0 = k.blade[0][0], hand = many(k.hand || [[0, 0, 0, 0]], 3), roll = curve(k.roll || [[0, 0]], 1), size = Math.ceil(B.dur * N) + 1, d = [], e = [];
  for (let i = 0; i < size; i++) d.push(aim(...blade(Math.max(t0, i / N))));
  // the way the edge goes: along the cut, turned over in the wrist rather than all at once
  let at = null; const go = i => { const v = d[Math.min(size - 1, i + 1)].clone().sub(d[Math.max(0, i - 1)]); v.addScaledVector(d[i], -v.dot(d[i])); return v; }; for (let i = 0; i < size && !at; i++) { const v = go(i); if (v.length() > .02) at = v.normalize(); } at ||= V(1, 0, 0);
  for (let i = 0; i < size; i++) { const v = go(i), l = v.length(); at.addScaledVector(d[i], -at.dot(d[i])); if (at.lengthSq() < 1e-4) at.set(d[i].z, 0, -d[i].x); at.normalize(); if (l > .015) { v.divideScalar(l); const s = V().crossVectors(at, v).dot(d[i]), a = Math.atan2(s, at.dot(v)); at.applyAxisAngle(d[i], a * (1 - Math.exp(-Math.min(1, l * 8) * 30 / N))); } const r = roll(i / N) * RAD; e.push(r ? at.clone().applyAxisAngle(d[i], r) : at.clone()); }
  const body = {}; for (const p of PARTS) { const l = (k.body || []).filter(q => q[1][p] !== undefined).map(q => [q[0], q[1][p] * (DEG[p] ? RAD : 1)]); if (l.length) body[p] = curve(l[0][0] > .02 ? [[0, 0], ...l] : l, 1); }
  const go2 = k.go && many([[0, 0, 0], ...k.go], 2), hop = k.hop && curve([...(k.hop[0][0] > 0 ? [[0, 0]] : []), ...k.hop], 1), flip = k.flip && many([...(k.flip[0][0] > 0 ? [[0, 0, 0]] : []), ...k.flip], 2), foot = l => l && many(l, 4), far = k.go ? Math.max(...k.go.map(q => Math.abs(q[1])), .01) * (k.go.at(-1)[1] < 0 ? -1 : 1) : .01, turns = k.body ? Math.max(0, ...k.body.map(q => Math.abs(q[1].turn || 0))) : 0, sign = (k.body || []).some(q => (q[1].turn || 0) < -200) ? -1 : 1;
  const mid = (hits[0][0] + hits[0][1]) / 2, swing = d[Math.min(size - 1, Math.round((mid + .04) * N))].clone().sub(d[Math.round((mid - .04) * N)]), side = Math.abs(swing.x) > .25 ? Math.sign(swing.x) : 0, stab = (k.stab ? 1 : 0), azs = k.blade.map(q => q[1] * RAD);
  const { name, blade: _, body: __, hand: _h, roll: _r, go: _g, hop: _o, flip: _f, lf, rf, off, mate, one, hits: _i, dmg = 1, auto = 1, stab: _s, ...rest } = k, share = n ** -.72, many_ = (k.shots || []).reduce((a, s) => a + (s.n || 1), 0), solo = many_ ? .6 : 1; if (many_) rest.shotDmg = (light ? last ? 2.2 : 1.3 : 3.2) * dmg * many_ ** -.72;
  return { ...(light ? { light: 1, dmg: last ? 3 : 1.75, post: last ? 3 : 1.75, stop: last ? .08 : .05, push: last ? 8 : 4, range: 2.3, arc: 1.25, ...(last ? { last: 1 } : {}) } : { heavy: 1, dmg: 5 * share * dmg * solo, post: 5 * share * dmg * solo, stop: n > 2 ? .04 : .1, push: n > 2 ? 3 : 8, link: B.cancel - .06 }), sends: 'out', side, ...rest, name,
    live: [hits[0][0], hits[n - 1][1]], cancel: B.cancel, dur: B.dur, lunge: [k.go ? Math.min(...k.go.map(q => q[0])) * .6 : hits[0][0] - .1, k.go ? k.go.at(-1)[0] : hits[0][1], far],
    cut: { a: Math.max(.04, hits[0][0] - .05), b: hits[n - 1][1], from: azs[0], to: azs.at(-1), tilt: k.blade[0][2] * RAD, ...(turns > 200 ? { spin: sign } : {}), ...(stab ? { thrust: 1 } : {}) }, ...(k.hop ? { hop: Math.max(...k.hop.map(q => q[1])), hopEnd: k.hop.at(-1)[0], aloft: k.hop.at(-1)[1] > .05, land: k.land ?? (k.slam ? hits.at(-1)[0] + .04 : undefined) } : {}), ...(k.slam && !k.hop ? { land: k.land ?? hits.at(-1)[0] + .04 } : {}),
    keyed: { t0, d, e, hand, body, go: go2, hop, flip, hits, auto, lf: foot(lf), rf: foot(rf), off: off && many(off, 3), mate: mate && (f => t => aim(...f(t)).toArray())(many(mate, 2)), one: one && curve(one, 1) }, drawn: k };
}
/** Is the blade cutting just now? */
export const hot = (M, t, by = 0) => M.keyed ? M.keyed.hits.some(h => t >= h[0] - by && t <= h[1] + by) : t >= M.live[0] - by && t <= M.live[1] + by;
export const look = (K, t) => { const x = clamp(t * N, 0, K.d.length - 1), i = Math.min(K.d.length - 2, Math.floor(x)), u = x - i; return { d: K.d[i].clone().lerp(K.d[i + 1], u).normalize(), e: K.e[i].clone().lerp(K.e[i + 1], u).normalize(), hand: K.hand(t) }; };
/** The same, begun from the other side. */
export function mirror(k) {
  const neg = (l, ...i) => l && l.map(q => q.map((v, j) => i.includes(j) ? -v : v)), flipped = ['turn', 'tip', 'twist', 'look', 'tilt']; return { ...k, blade: neg(k.blade, 1), hand: neg(k.hand, 1), go: neg(k.go, 2), flip: neg(k.flip, 2), roll: neg(k.roll, 1), lf: neg(k.rf, 1), rf: neg(k.lf, 1), body: k.body && k.body.map(([t, b]) => [t, Object.fromEntries(Object.entries(b).map(([n, v]) => [n, flipped.includes(n) ? -v : v]))]), ...(k.cast ? { cast: { ...k.cast, bow: -(k.cast.bow || 0) } } : {}) };
}

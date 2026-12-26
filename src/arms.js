import * as T from 'three';
import { mat, mesh, weld } from './util.js';

/* The great blades. Any of them that stands in the ground can be pulled out, and the one he had is left in its place. Each has its own string of
   cuts and its own tempo: the falchion is quick and never stops, the long blade keeps everything at the end of it, the cleaver chops through any
   guard, and the monolith is a standing stone with a handle. */
const UPRIGHT = -Math.PI / 2, TAU = Math.PI * 2, L = { light: 1, live: [.34, .46], cancel: .6, dur: 1.05, dmg: 1.75, post: 1.75, stop: .05, push: 4, range: 2.3, arc: 1.25, lunge: [.2, .44, 1.7] };
const OVER = { ...L, side: 0, thud: 1, last: 1, dmg: 3.5, post: 3.5, push: 9, stop: .08, live: [.47, .57], cancel: .92, dur: 1.45, lunge: [.3, .5, 1.7], cut: { from: 4.05, to: TAU + .5, tilt: UPRIGHT, a: .34, b: .51, drop: 1 } }, ROUND = { ...L, side: 1, cut: { from: 2.6, to: TAU + 1.9, tilt: -.1, a: .06, b: .7, spin: 1, sink: .12 } };
/* len: from the grip to the point. slow: how much longer everything takes. dmg, push: against the old greatsword. gait: how fast he can go with it. */
export const ARMS = {
  great: { len: 2, slow: 1, heavy: 1, dmg: 1, push: 1, gait: 1 },
  falchion: { len: 1.75, slow: .7, heavy: .8, dmg: .66, push: .7, gait: 1.1, string: [
    { ...L, side: 1, cut: { from: -2.2, to: 1.9, tilt: -.15, a: .2, b: .66 } }, { ...L, side: -1, cut: { from: 2.2, to: -2, tilt: -.75, a: .18, b: .66 } }, { ...L, side: 1, cut: { from: -2.2, to: 2.1, tilt: .5, a: .18, b: .66 } }, ROUND,
    { ...L, side: 0, arc: .6, dmg: 2, lunge: [.2, .4, 3], cut: { from: -.1, to: -.02, tilt: -.5, a: .24, b: .38, thrust: 1 } }, { ...OVER, lunge: [.24, .5, 3] }] }, // six, and he hardly stands still
  long: { len: 2.85, slow: 1.08, heavy: 1.05, dmg: 1.12, push: 1, gait: 1, string: [
    { ...L, side: 1, cut: { from: -2.7, to: 2.3, tilt: -.12, a: .2, b: .74, sink: .12 } }, { ...L, side: -1, cut: { from: 2.65, to: -2.4, tilt: -.2, a: .19, b: .74, sink: .1 } }, { ...L, side: 0, arc: .5, dmg: 2.2, lunge: [.24, .46, 2.6], cut: { from: -.1, to: -.02, tilt: -.5, a: .28, b: .42, thrust: 1 } },
    { ...L, side: 1, cut: { from: -2.45, to: 2.1, tilt: .8, a: .24, b: .74 } }, { ...ROUND, last: 1, dmg: 3.6, post: 3.6, push: 8, stop: .08, cancel: .8, dur: 1.3 }] }, // wide and level, and it ends in a ring
  cleaver: { len: 2.2, slow: 1.28, heavy: 1.18, dmg: 1.7, push: 1.5, gait: .95, crush: 1, string: [
    { ...L, side: 1, thud: 1, cut: { from: -2.5, to: 1.9, tilt: -1.05, a: .22, b: .62 } }, { ...L, side: -1, thud: 1, cut: { from: 2.5, to: -1.9, tilt: -1.05, a: .22, b: .62 } }, { ...OVER, lunge: [.3, .5, 2.4] }] }, // left, right, and down
  monolith: { len: 3.5, slow: 1.7, heavy: 1.4, dmg: 2.7, push: 2, gait: .84, crush: 1, string: [
    { ...L, side: 1, lunge: [.24, .5, 1.2], cut: { from: -2.7, to: TAU + 1.2, tilt: -.16, a: .24, b: .82, spin: 1, sink: .14 }, live: [.34, .66], cancel: .74, dur: 1.2 }, { ...L, side: -1, lunge: [.2, .46, 1.2], cut: { from: 2.7, to: -TAU - 1.2, tilt: -.3, a: .2, b: .8, spin: -1, sink: .14 }, live: [.32, .64], cancel: .74, dur: 1.2 }, { ...OVER, dmg: 4.4, post: 5 }] }, // it swings him as much as he swings it
};
/** The same move, k times slower. */
const slowed = (m, k, d) => { const o = { ...m, cut: { ...m.cut, a: m.cut.a * k, b: m.cut.b * k }, dmg: m.dmg * d, post: m.post * Math.max(1, d * .8), lunge: [m.lunge[0] * k, m.lunge[1] * k, m.lunge[2]], live: m.live.map(t => t * k) }; for (const n of ['cancel', 'dur', 'link', 'hopAt', 'land', 'fall', 'hang', 'dive']) if (m[n]) o[n] = m[n] * k; if (m.jump) o.jump = [m.jump[0] * k, m.jump[1]]; return o; };
export function kit(kind, STRING, MOVES, AIR) {
  const A = ARMS[kind], far = m => ({ ...m, range: m.range && m.range + (A.len - 2) * .85, push: m.push * A.push, stop: m.stop * (A.dmg > 1.5 ? 1.5 : 1), crush: A.crush }), all = (o, k) => Object.fromEntries(Object.entries(o).map(([n, m]) => [n, far(slowed(m, k, A.dmg))]));
  return { ...A, kind, string: (A.string ?? STRING).map(m => far(slowed(m, A.slow, A.dmg))), moves: all(MOVES, A.heavy), air: all(AIR, Math.min(1.2, A.heavy)) };
}
const steel = mat(0xa9a6c4), dull = mat(0x6f6b8c), gold = mat(0xb08a3e), grip = mat(0x4a2b3f), moss = mat(0x3c6b34), stone = mat(0x7d7f8f), old = mat(0x8f6f6a), glow = new T.MeshBasicMaterial({ color: 0x54d0c0 });
/** Make one. It runs along +Y from the grip, with the guard at .23. `edge` is the bright line that tells of a riposte. */
export function forge(kind, edge = mat(0xded9ea)) {
  const w = new T.Group(), cyl = (a, b, h, n = 6) => new T.CylinderGeometry(a, b, h, n), ball = r => new T.IcosahedronGeometry(r, 0), box = (x, y, z) => new T.BoxGeometry(x, y, z), flat = (pts, d, m) => mesh(new T.ExtrudeGeometry(new T.Shape(pts.map(p => new T.Vector2(...p))), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2), m, 0, 0, 0, w);
  const E = (x, y, l, d = .092, r = 0) => mesh(box(.035, l, d), edge, x, y, 0, w).rotation.z = r; mesh(cyl(.034, .034, .56), grip, 0, -.06, 0, w);
  if (kind === 'great') { mesh(ball(.065), gold, 0, -.36, 0, w); mesh(box(.64, .07, .09), gold, 0, .23, 0, w); for (const k of [-1, 1]) mesh(ball(.055), gold, k * .32, .23, 0, w); flat([[-.128, .3], [-.128, 1.05], [-.096, 1.1], [-.128, 1.17], [-.128, 1.72], [0, 2.02], [.128, 1.72], [.128, .78], [.1, .74], [.128, .68], [.128, .3], [.077, .24], [-.077, .24]], .085, steel); for (const [k, y, l] of [[-1, .68, .7], [-1, 1.45, .5], [1, .5, .34], [1, 1.25, .9]]) E(k * .115, y, l); mesh(box(.045, 1.1, .095), dull, 0, .86, 0, w); }
  if (kind === 'falchion') { mesh(ball(.06), gold, 0, -.34, 0, w); mesh(box(.34, .07, .1), gold, 0, .22, 0, w); mesh(box(.05, .3, .06), gold, .17, .08, 0, w); flat([[-.07, .24], [-.09, .8], [-.2, 1.25], [-.2, 1.5], [.1, 1.78], [.16, 1.4], [.15, .9], [.09, .24]], .06, steel); E(.16, 1.12, .5, .07, -.03); E(.13, .55, .55, .07, -.09); mesh(box(.05, .6, .068), dull, .01, .66, 0, w); }
  if (kind === 'long') { mesh(cyl(.034, .034, .4), grip, 0, -.42, 0, w); mesh(ball(.07), gold, 0, -.64, 0, w); const g = mesh(cyl(.17, .17, .06, 8), gold, 0, .2, 0, w); g.scale.z = .75; flat([[-.075, .24], [-.075, 2.45], [.04, 2.87], [.085, 2.45], [.085, .24]], .055, steel); E(.082, 1.35, 2.1, .062); mesh(box(.03, 1.9, .062), dull, -.02, 1.25, 0, w); }
  if (kind === 'cleaver') { mesh(ball(.08), gold, 0, -.36, 0, w); mesh(box(.42, .1, .14), old, 0, .22, 0, w); flat([[-.12, .26], [-.12, 2.1], [.05, 2.22], [.46, 2.05], [.46, .62], [.3, .5], [.12, .26]], .1, old); E(.45, 1.33, 1.36, .108); mesh(cyl(.075, .075, .115, 8).rotateX(Math.PI / 2), grip, .1, 1.95, 0, w); for (const y of [.7, 1.1, 1.5]) mesh(ball(.05), gold, -.05, y, .03, w); }
  if (kind === 'monolith') { mesh(cyl(.045, .045, .75), grip, 0, -.16, 0, w); mesh(ball(.11), stone, 0, -.56, 0, w); mesh(box(.5, .16, .3), stone, 0, .27, 0, w); flat([[-.22, .34], [-.32, .9], [-.3, 2.9], [-.12, 3.5], [.14, 3.42], [.33, 2.8], [.3, .9], [.2, .34]], .2, stone); E(.32, 1.9, 1.6, .15); for (const [y, r] of [[1, .5], [1.6, -.6], [2.2, .4], [2.75, -.3]]) for (const z of [-.105, .105]) mesh(box(.07, .34, .02), glow, 0, y, z, w).rotation.z = r; mesh(ball(.14).scale(1.4, .5, .8), moss, -.12, .45, .05, w); mesh(ball(.1).scale(1.3, .6, 1), moss, .2, 2.95, 0, w); }
  return weld(w);
}

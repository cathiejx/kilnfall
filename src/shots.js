import * as T from 'three';
import { V, clamp, rnd, facet, mat } from './util.js';
import { height } from './land.js';

/* THINGS THAT FLY. They are only things: arrows, stones, cards. They go where he looks and nothing steers them.
   kind: what it looks like. at: when, in the move. n: how many, one every `gap` seconds. spread: over how many degrees, side to side. az, el: off to the left, upwards.
   speed, grav: how fast, and how soon it drops. pierce: how many it goes through. bounce: how many times off the ground. blast: how wide it bursts. back: returns to him after so many metres.
   rope: tied to him, and what it hits is hauled in. drift: it slows down and floats. from: 'tip' (the point of the weapon), 'hand', 'sky' (falls round a place ahead of him), 'low' (along the ground). */
const box = (x, y, z) => new T.BoxGeometry(x, y, z), cone = (r, h, n = 5) => new T.ConeGeometry(r, h, n).rotateX(Math.PI / 2), rod = (r, h, n = 5) => new T.CylinderGeometry(r, r, h, n).rotateX(Math.PI / 2), ball = (r, d = 0) => new T.IcosahedronGeometry(r, d);
function joined(parts) { // [geometry, colour, x, y, z]
  const P = [], C = []; for (const [g, c, x = 0, y = 0, z = 0] of parts) { const q = g.index ? g.toNonIndexed() : g, a = q.attributes.position, k = new T.Color(c); for (let i = 0; i < a.count; i++) { P.push(a.getX(i) + x, a.getY(i) + y, a.getZ(i) + z); C.push(k.r, k.g, k.b); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('color', new T.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g; }
/* what they look like, flying along +Z. spin: how it turns on the way. r: how near is near enough */
export const THINGS = {
  arrow: { r: .2, stick: 1, snd: 'chop', make: () => joined([[rod(.03, 1.1), 0x8a5a3a], [cone(.075, .22, 4), 0xc9c4da, 0, 0, .64], [box(.02, .17, .24), 0xe8705a, 0, 0, -.46], [box(.17, .02, .24), 0xfff0d9, 0, 0, -.46]]) },
  bolt: { r: .26, stick: 1, snd: 'chop', make: () => joined([[rod(.055, 1.5), 0x4a3444], [cone(.13, .36, 4), 0xa9a6c4, 0, 0, .9], [box(.03, .26, .34), 0x54d0c0, 0, 0, -.6], [box(.26, .03, .34), 0x54d0c0, 0, 0, -.6]]) },
  stone: { r: .28, spin: 7, snd: 'boom', make: () => joined([[ball(.24), 0x9a98a8]]) },
  card: { r: .24, spin: 18, flat: 1, stick: 1, snd: 'chop', make: () => joined([[box(.3, .03, .44), 0xfff0d9], [box(.12, .04, .16), 0xc8453c]]) },
  quill: { r: .18, stick: 1, snd: 'chop', make: () => joined([[cone(.045, .85, 4), 0xf2ead8, 0, 0, .1], [cone(.05, .3, 4), 0x2e2a42, 0, 0, .42]]) },
  shot: { r: .34, spin: 5, snd: 'boom', make: () => joined([[ball(.3, 1), 0x2e2a42]]) },
  rocket: { r: .24, burn: 1, snd: 'boom', make: () => joined([[rod(.085, .5, 6), 0xc8453c], [cone(.12, .24, 6), 0xffd23f, 0, 0, .36], [rod(.016, .9, 4), 0x8a5a3a, .07, 0, -.42]]) },
  bubble: { r: .4, soft: 1, snd: 'squeak', make: () => joined([[ball(.32, 1), 0xbfe6ff], [ball(.07), 0xffffff, .13, .17, .2]]) },
  harpoon: { r: .28, stick: 1, snd: 'cleave', make: () => joined([[rod(.045, 1.5), 0x7a4a3a], [cone(.12, .4, 4), 0xc9c4da, 0, 0, .9], [box(.4, .05, .09), 0x6f6b8c, 0, 0, .66]]) },
  disc: { r: .4, spin: 22, flat: 1, snd: 'cleave', make: () => joined([[new T.CylinderGeometry(.34, .34, .05, 10), 0xa9a6c4], [new T.CylinderGeometry(.12, .12, .08, 8), 0xc8453c]]) },
  shard: { r: .2, spin: 9, snd: 'shatter', make: () => joined([[new T.OctahedronGeometry(.17).scale(.7, .7, 1.8), 0xa8d4ee]]) },
  drop: { r: .22, snd: 'chill', make: () => joined([[ball(.13), 0x5fc8d8], [cone(.12, .3, 5).rotateX(Math.PI), 0x5fc8d8, 0, 0, -.17]]) },
  coal: { r: .22, burn: 1, spin: 6, snd: 'chop', make: () => joined([[ball(.15), 0xff7a2a], [ball(.08), 0xffd23f, .06, .08, .03]]) },
  bee: { r: .24, snd: 'buzz', make: () => joined([[ball(.09).scale(1, 1, 1.5), 0xffc83a], [box(.19, .08, .05), 0x2a2430], [box(.3, .02, .1), 0xf2ead8, 0, .08, 0]]) },
  fish: { r: .26, spin: 0, wag: 1, snd: 'squeak', make: () => joined([[ball(.17).scale(.6, 1, 2), 0x5f9ab4], [cone(.16, .24, 3).scale(.3, 1, 1), 0x2f5a7c, 0, 0, -.42]]) },
  leaf: { r: .22, spin: 10, flat: 1, snd: 'chop', make: () => joined([[box(.2, .02, .44), 0x7fb04a], [box(.03, .03, .5), 0x3c6b34]]) },
  coin: { r: .2, spin: 16, snd: 'clink', make: () => joined([[new T.CylinderGeometry(.16, .16, .05, 8).rotateZ(Math.PI / 2), 0xffd23f]]) },
  tooth: { r: .2, spin: 8, stick: 1, snd: 'chop', make: () => joined([[cone(.1, .42, 4), 0xf2ead8]]) },
};
const CAP = 40, O = new T.Object3D(), Q = new T.Quaternion(), UP = V(0, 1, 0);
export class Shots {
  constructor(o) { Object.assign(this, o, { live: [], due: [], pools: {} }); const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(6 * 12 * 3), 3)); this.rope = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x5a3a34 })); this.rope.frustumCulled = false; this.rope.visible = false; this.scene.add(this.rope); }
  pool(k) { return this.pools[k] ??= (() => { const m = new T.InstancedMesh(facet(THINGS[k].make()), mat(0xffffff, { vertexColors: true }), CAP); m.count = 0; m.frustumCulled = false; m.castShadow = true; this.scene.add(m); return m; })(); }
  /** From the move: everything it lets go of. m is the blow it belongs to. */
  loose(s, m, h) { const n = s.n || 1; for (let i = 0; i < n; i++) this.due.push({ s, m, i, n, wait: i * (s.gap ?? 0), id: h.hits, arm: h.arm }); this.serve(0); }
  serve(dt) { this.due = this.due.filter(d => { d.wait -= dt; if (d.wait > 0) return true; if (this.hero.state === 'swing' || d.wait > -.02) this.send(d); return false; }); }
  send({ s, m, i, n }) {
    const h = this.hero, k = THINGS[s.kind] || THINGS.stone, from = s.from || 'tip', f = V(Math.sin(h.face), 0, Math.cos(h.face)), r = V(f.z, 0, -f.x), side = n > 1 ? (i / (n - 1) - .5) * (s.spread || 0) : 0, az = ((s.az || 0) + side + rnd(-1, 1) * (s.loose || 0)) * Math.PI / 180, el = (s.el || 0) * Math.PI / 180 + (from === 'sky' || from === 'low' ? 0 : clamp(this.tilt(), -.35, .8)), hand = V(0, .2, 0).applyMatrix4(h.sword.matrixWorld), speed = s.speed || 28; let p, v;
    if (from === 'sky') { const a = rnd(6.28), q = Math.sqrt(rnd(1)) * (s.wide || 2.4); p = h.pos.clone().addScaledVector(f, s.ahead || 6).add(V(Math.sin(a) * q, 11 + rnd(2), Math.cos(a) * q)); v = V(f.x * 2, -speed, f.z * 2); }
    else { p = from === 'hand' ? hand : from === 'low' ? h.pos.clone().addScaledVector(f, .9).add(V(0, .35, 0)) : V(0, h.len * .96, 0).applyMatrix4(h.sword.matrixWorld); const o = h.pos.clone().setY(h.pos.y + h.y + 1.25); if (from === 'tip') { const d = p.clone().sub(o).setY(0); if (d.length() > 1.6) p.sub(d.setLength(d.length() - 1.6)); p.y = Math.max(p.y, h.pos.y + h.y + .5); } const a = Math.atan2(f.x, f.z) + az, dir = V(Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)), to = o.addScaledVector(dir, Math.max(14, s.back || 0)); v = (from === 'low' ? dir.setY(0).normalize() : to.sub(p).normalize()).multiplyScalar(speed); }
    if (this.live.length > 110) this.live.shift(); this.live.push({ k, s, m, p, v, was: p.clone(), t: 0, turn: rnd(6), size: s.size || 1, life: s.life || (s.drift ? 1.9 : 1.6), left: 1 + (s.pierce || 0), hops: s.bounce || 0, met: new Set(), stuck: 0, home: false, gone: 0, face: h.face, boost: h.boost || 1, start: p.clone() }); this.snd.play(s.snd || (k.burn ? 'gust' : 'whip'), 1); if (s.puff || k === THINGS.shot) this.fx.burst('puffs', p, 6, 3, .14, .45, [0xffe3c2, 0xd8c8c0]);
  }
  update(dt) {
    this.serve(dt); const { fx, G, hero: h } = this, count = {}; let rope = null;
    this.live = this.live.filter(b => {
      b.t += dt; if (b.stuck) { b.stuck -= dt; if (b.on) { if (b.on.state === 'dead' || b.on.gone) return false; b.p.copy(b.on.pos).add(b.off); } if (b.s.rope && b.stuck > 3.1) rope = b; return b.stuck > 0; }
      const s = b.s; b.was.copy(b.p); b.v.y -= (s.grav ?? 5) * dt; if (s.drift) { b.v.multiplyScalar(Math.exp(-2.6 * dt)); b.v.y += (Math.sin(b.t * 5 + b.turn) * 2 + .4) * dt; }
      if (s.back) { if (!b.home && b.p.distanceTo(b.start) > s.back) { b.home = true; b.met = new Set(); } if (b.home) { const to = h.pos.clone().add(V(0, h.y + 1.2, 0)).sub(b.p), l = to.length(); if (l < 1) { this.snd.play('set'); return false; } b.v.lerp(to.multiplyScalar((s.speed || 28) / l), 1 - Math.exp(-9 * dt)); b.life = 9; if (b.t > 3) return false; } }
      b.p.addScaledVector(b.v, dt); if (b.k.burn && Math.random() < dt * 50) fx.burst('sparks', b.p, 1, .8, .08, .35, [0xffd23f, 0xff7a2a]); if (s.rope) rope = b;
      if (b.t > b.life && !b.home) return this.end(b); if (this.meet(b)) return b.stuck > 0;
      const y = height(b.p.x, b.p.z); if (b.p.y < y + .06) { if (b.hops-- > 0 && !s.blast) { b.p.y = y + .08; b.v.y = Math.abs(b.v.y) * .62; b.v.multiplyScalar(.86); this.snd.play('clink'); G.dust(b.p.clone(), 1); return true; } b.p.y = y + .04; if (s.back) { b.v.y = Math.abs(b.v.y); return true; } G.dust(b.p.clone(), 2); if (s.blast || b.k.soft) return this.end(b); if (b.k.stick) { b.stuck = 3.6; return true; } return this.end(b); }
      return true;
    });
    for (const b of this.live) { const m = this.pool(b.s.kind in THINGS ? b.s.kind : 'stone'), i = count[m.uuid] = (count[m.uuid] ?? -1) + 1; if (i >= CAP) continue; O.position.copy(b.p); if (!b.stuck || !b.q) { if (b.v.lengthSq() > .01) O.quaternion.setFromUnitVectors(V(0, 0, 1), b.v.clone().normalize()); if (b.k.spin && !b.stuck) O.quaternion.multiply(Q.setFromAxisAngle(b.k.flat ? UP : V(1, 0, 0), b.turn + b.t * b.k.spin)); if (b.k.wag) O.quaternion.multiply(Q.setFromAxisAngle(UP, Math.sin(b.t * 30) * .5)); if (b.stuck) b.q = O.quaternion.clone(); } else O.quaternion.copy(b.q); O.scale.setScalar(b.size * (b.stuck ? clamp(b.stuck * 3) : clamp(.3 + b.t * 14))); O.updateMatrix(); m.setMatrixAt(i, O.matrix); }
    for (const m of Object.values(this.pools)) { m.count = Math.min(CAP, (count[m.uuid] ?? -1) + 1); m.visible = m.count > 0; if (m.count) m.instanceMatrix.needsUpdate = true; }
    this.rope.visible = !!rope; if (rope) { const a = V(0, .2, 0).applyMatrix4(h.sword.matrixWorld), P = this.rope.geometry.attributes.position, slack = rope.stuck ? .1 : .5; for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) { const u = (i + j) / 12, q = a.clone().lerp(rope.p, u); P.setXYZ(i * 2 + j, q.x, q.y - Math.sin(u * Math.PI) * slack, q.z); } P.needsUpdate = true; }
  }
  /** Has it met anything on its way? */
  meet(b) {
    const { G, h = this.hero } = this, R = b.k.r * b.size, d = b.p.clone().sub(b.was), l = d.length() || 1; d.divideScalar(l); const near = (x, y, z) => { const u = clamp((x - b.was.x) * d.x + (y - b.was.y) * d.y + (z - b.was.z) * d.z, 0, l); return b.was.clone().addScaledVector(d, u); };
    for (const g of this.foes()) { if (g.state === 'dead' || b.met.has(g)) continue; const q = near(g.pos.x, b.p.y, g.pos.z); if (Math.hypot(q.x - g.pos.x, q.z - g.pos.z) > g.r + R || q.y > g.pos.y + 3.2 * g.s || q.y < g.pos.y - .3) continue; b.met.add(g); b.p.copy(q); this.strike(b, g, q); if (b.s.blast) { this.end(b); return true; } if (--b.left > 0 || b.s.back) continue; if (b.k.stick && g.state !== 'dead') { b.on = g; b.off = q.clone().sub(g.pos); b.stuck = b.s.rope ? 3.4 : 2.4; return true; } if (b.hops > 0) { b.hops--; b.v.multiplyScalar(-.5); b.v.y = 6; b.left = 1; continue; } this.end(b); return true; }
    const n = V(-d.z, .35, d.x).normalize(); for (const o of this.birds.struck(b.was, b.p.clone().addScaledVector(d, R))) G.fell(o, n, d);
    for (const q of this.pots()) if (!q.gone && Math.hypot(q.x - b.p.x, q.z - b.p.z) < q.r + R && Math.abs(q.y - b.p.y) < 1.5) { G.smash(q); if (!b.s.back && --b.left <= 0) { this.end(b); return true; } }
    for (const o of this.loose_()) { if (o.held || o.dead || b.met.has(o) || o.g.position.distanceTo(b.p) > o.r + R) continue; b.met.add(o); G.cleaver.hurl(o, d.clone().multiplyScalar(9 / (1 + o.bulk * .3)).setY(3), V(d.z, 0, -d.x).multiplyScalar(6), true); if (b.s.blast) { this.end(b); return true; } }
    for (const o of this.solids) if (Math.abs(o.x - b.p.x) < 9 && Math.hypot(o.x - b.p.x, o.z - b.p.z) < (o.r || 0) + R * .5 && b.p.y < (o.top ?? 0) && b.p.y > (o.low ?? -9)) { if (b.s.back) { if (!b.home) { b.home = true; this.snd.play('clink'); } return false; } this.snd.play(b.k.snd); if (o.strike) { o.strike(b.v.clone().setY(0).normalize(), { dmg: 3, heavy: 0, shot: 1 }, this.G); this.snd.play(o.bell === false ? 'clink' : 'bell'); } this.fx.burst('shards', b.was, 3, 3, .08, .5, [0xffe3c2, 0xc97a5a]); if (b.hops-- > 0) { const e = b.was.clone().sub(V(o.x, b.was.y, o.z)).normalize(); b.p.copy(b.was); b.v.reflect(e).multiplyScalar(.8); return false; } if (b.s.blast) { this.end(b); return true; } if (b.k.stick) { b.stuck = 3; return true; } this.end(b); return true; }
    return false;
  }
  strike(b, g, q, part = 1) {
    const { G } = this, m = { ...b.m, live: undefined, keyed: undefined, shot: 1, light: 0, heavy: b.m.heavy && part >= 1 ? 1 : 0, thud: 0, dmg: b.m.shotDmg * (b.s.dmg || 1) * part, post: b.m.shotDmg * .9 * (b.s.dmg || 1) * part, push: b.s.rope ? 0 : (b.s.push ?? 3), stop: b.m.heavy ? .04 : .02, side: 0 }; const dir = b.v.clone().setY(0).normalize(); G.at = q.clone(); G.plane = { n: V(-dir.z, .3, dir.x).normalize(), dir }; const from = b.p.clone().addScaledVector(dir, -2); if (g.hit(m, from, b.boost, G)) G.impact(q, m, g, b.boost); this.snd.play(b.k.snd);
    if (b.s.rope) { const d = this.hero.pos.clone().sub(g.pos).setY(0), l = d.length(); if (l > 2.4 && g.push?.copy) g.push.copy(d.normalize()).multiplyScalar(Math.min((l - 2) * 6, 30) * (g.small ? 1 : .3)); }
  }
  end(b) { const { fx, G } = this; if (b.k.soft) { fx.burst('sparks', b.p, 7, 3, .07, .3, [0xbfe6ff, 0xffffff]); this.snd.play('squeak'); } if (b.s.blast) { const r = b.s.blast; this.snd.play('boom'); fx.ring(b.p.clone().setY(height(b.p.x, b.p.z) + .1), r, 0xffd23f); fx.burst('sparks', b.p, 16, 8, .13, .5, [0xffd23f, 0xff7a2a, 0xffffff]); fx.burst('puffs', b.p, 7, 4, .2, .6, [0xffe3c2, 0xd8c8c0]); this.jolt(.16, 3); for (const g of this.foes()) if (g.state !== 'dead' && !b.met.has(g) && g.pos.distanceTo(b.p) < r + g.r) { b.met.add(g); this.strike(b, g, g.pos.clone().setY(g.pos.y + 1), .7); } for (const q of this.pots()) if (!q.gone && Math.hypot(q.x - b.p.x, q.z - b.p.z) < r) G.smash(q); } return false; }
}

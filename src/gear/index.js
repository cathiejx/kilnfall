import * as T from 'three';
import { V, mat, mesh, weld, veil } from '../util.js';
import { height, solids } from '../land.js';
/* GEAR. Things he wears that change how he gets about. Three places: on his back (works while he is in the air, or holds the jump key), on his feet (always works), at his belt (the V key).
   An entry of GEAR: { slot: 'back' | 'feet' | 'belt', build(k), speed?, jump?, leaps?, step?(h, dt, inp, s, g), use?(h, inp, s, g), draw?(o, h, s, dt) }. See how the ones here do it. */
export const GEAR = {};
export const addGear = set => { for (const k in set) GEAR[k] = Object.assign({ key: k }, set[k]); };
const made = {};
/** The thing itself, to be worn or to lie about. Feet come in pairs: k is -1 or 1. */
export const model = (key, k = 1) => { const o = GEAR[key].build(k); o.traverse(m => { if (m.isMesh) m.castShadow = true; }); return o; };
/** Put it on. Returns what he took off for it, or null. */
export function wear(h, key) {
  const d = GEAR[key], w = h.worn ??= {}, old = w[d.slot]; if (old) { old.o.forEach(o => o.removeFromParent()); old.def.off?.(h, old.s); }
  const at = d.slot === 'back' ? [h.chest] : d.slot === 'belt' ? [h.body] : h.legs.map(l => l.foot); const o = at.map((p, i) => { const m = made[key + i] ??= model(key, i ? -1 : 1); if (d.slot === 'back') m.position.set(0, .3, -.5); if (d.slot === 'belt') m.position.set(-.44, -.02, .12); p.add(m); return m; });
  w[d.slot] = { key, def: d, o, s: { t: 9 } }; h.speedBy = 1; h.jumpBy = 1; h.leaps = 0; for (const q of Object.values(w)) { h.speedBy *= q.def.speed ?? 1; h.jumpBy *= q.def.jump ?? 1; h.leaps += q.def.leaps ?? 0; } h.more = h.leaps; return old?.key ?? null;
}
const stands = []; const stone = veil(mat(0x8a7f98), .5), rim = veil(mat(0xd0a04a), .5);
/** Set something out to be taken: on a low stone, turning slowly. */
export function stand(scene, x, z, key, y) {
  const g = new T.Group(); y ??= height(x, z); g.position.set(x, y, z); mesh(new T.CylinderGeometry(.55, .68, .5, 8), stone, 0, .22, 0, g); mesh(new T.CylinderGeometry(.6, .6, .09, 8), rim, 0, .5, 0, g); const k = { x, z, y, key: null, g, o: new T.Group() }; k.o.position.y = 1.15; g.add(k.o); scene.add(g); solids.push({ x, z, r: .6, top: y + .54 }); fill(k, key); stands.push(k); return k; }
function fill(k, key) { k.key = key; k.o.clear(); if (!key) return; const d = GEAR[key]; for (const i of d.slot === 'feet' ? [1, -1] : [1]) { const m = model(key, i); if (d.slot === 'feet') m.position.x = i * .24; m.scale.multiplyScalar(1.25); k.o.add(m); } }
/** Take what lies nearest. */
export function take(h, g) { const k = stands.find(k => k.key && Math.hypot(k.x - h.pos.x, k.z - h.pos.z) < 1.9 && Math.abs(k.y - h.pos.y) < 1.5); if (!k) return false; const key = k.key; fill(k, wear(h, key)); h.show = 0; g.sound('lift'); g.sound('clink'); g.dust(V(k.x, k.y + .6, k.z), 5); g.ringAt(V(k.x, k.y + .6, k.z), 2); h.sqv = 4; return key; }
export const showStands = (t, p) => { for (const k of stands) { const n = Math.hypot(k.x - p.x, k.z - p.z) < 70; k.g.visible = n; if (n) { k.o.rotation.y = t * .8; k.o.position.y = 1.15 + Math.sin(t * 1.7) * .06; } } };
/** Called in small steps by the hero, before gravity. */
export function steps(h, dt, inp, g) { const w = h.worn; h.soaring = false; if (h.kit.step) h.kit.step(h, dt, inp, h.kitS ??= {}, g); if (!w) return; if (h.y < .02 && h.vy <= 0) h.more = h.leaps || 0; for (const n of ['feet', 'back', 'belt']) { const q = w[n]; if (!q) continue; q.s.t += dt; if (n === 'belt' && inp.tool && q.def.use) q.def.use(h, inp, q.s, g); q.def.step?.(h, dt, inp, q.s, g); } }
export function drawGear(h, dt) { const w = h.worn; if (w) for (const q of Object.values(w)) if (q.def.draw) q.o.forEach((o, i) => q.def.draw(o, h, q.s, dt, i ? -1 : 1)); }

/* THE FIRST THREE, one for each place. They are also the example. */
const M = c => mat(c);
addGear({
  /* kiln kettle: hold jump in the air and it blows him upwards until it is empty. It fills up again on the ground */
  kettle: { slot: 'back', build() { const g = new T.Group(); mesh(new T.CylinderGeometry(.17, .2, .5, 9), M(0xc9763a), 0, 0, 0, g); mesh(new T.IcosahedronGeometry(.17, 1).scale(1, .6, 1), M(0xe9a24a), 0, .27, 0, g); for (const k of [-1, 1]) { mesh(new T.CylinderGeometry(.05, .08, .22, 6), M(0x4a5a72), k * .15, -.32, -.04, g); mesh(new T.CylinderGeometry(.09, .05, .1, 6), M(0x4a5a72), k * .15, -.45, -.04, g); } return weld(g); },
    step(h, dt, inp, s, g) { if (h.y < .02) s.fuel = Math.min(1, (s.fuel ?? 1) + dt * 1.6); s.on = inp.hop && h.y > .4 && h.state !== 'ride' && h.state !== 'climb' && (h.vy < 4 || s.on) && s.fuel > 0; if (!s.on) return; s.fuel -= dt / 1.5; h.vy = Math.min(9.5, h.vy + 52 * dt); if (Math.random() < dt * 90) { const b = Math.sin(h.face), c = Math.cos(h.face); g.puff(V(h.pos.x - b * .6, h.pos.y + h.y + .7, h.pos.z - c * .6), 1); g.spark(V(h.pos.x - b * .6, h.pos.y + h.y + .5, h.pos.z - c * .6)); } if (!(s.snd > g.now)) { s.snd = g.now + .16; g.sound('whip'); } } },
  /* spring shoes: he jumps twice as high */
  springs: { slot: 'feet', jump: 1.5, build() { const g = new T.Group(); for (let i = 0; i < 3; i++) mesh(new T.TorusGeometry(.13, .028, 4, 9).rotateX(Math.PI / 2 + .12), M(0xd0a04a), 0, -.07 - i * .055, .06, g); mesh(new T.BoxGeometry(.34, .05, .46), M(0xc8453c), 0, .1, .08, g); return weld(g); }, draw(o, h) { o.scale.y = h.y > .1 ? 1.5 : 1; } },
  /* the hook: thrown where he looks; it catches on whatever stands there and hauls him to it */
  hook: { slot: 'belt', build() { const g = new T.Group(); mesh(new T.TorusGeometry(.12, .04, 5, 10), M(0xb9875a), 0, 0, 0, g); mesh(new T.ConeGeometry(.05, .2, 4), M(0xc9c4da), 0, -.2, 0, g); return weld(g); },
    use(h, inp, s, g) { if (s.t < .5 || h.state === 'ride') return; const p = g.sightline(26); if (!p) { g.sound('whip'); s.t = .2; return; } s.t = 0; g.sound('whip'); g.sound('clink'); let v = 8; const to = p.at; h.face = Math.atan2(to.x - h.pos.x, to.z - h.pos.z); h.hitch({ pose: 'hang', rope: to, step(h, dt) { const a = V(h.pos.x, h.pos.y + h.y + 1.2, h.pos.z), d = to.clone().sub(a), l = d.length(); v = Math.min(26, v + 60 * dt); if (l < 1.5 || h.t > 1.6) { h.gone = d.setY(0).normalize().multiplyScalar(5); h.vy = 8.2; h.grip = 0; return false; } d.multiplyScalar(Math.min(l, v * dt) / l); const was = h.pos.clone(); h.place(h.pos.x + d.x, h.pos.y + h.y + d.y, h.pos.z + d.z); return true; } }); } }
});

import * as T from 'three';
import { V, C, mat, mesh, clamp, lerp, smooth, damp, angDiff, rnd, stretch, elbow, veil, closed, weld } from './util.js';
import { height, collide } from './land.js';
import { trim, entire, RAW } from './cleave.js';
import { Golem } from './golem.js';

/* Husks: empty suits of armour, about as tall as the knight, that get up in a pack. They fence. Each kind has its own weapon and its own
   tempo, and all of them keep the golems' rules: white means parry now. What they add is that they parry too: a husk that sees a slash coming may
   bring its weapon up, and then the slash rings off it and the answer comes back at once. A heavy, the fifth slash or a riposte goes through any guard. */
const TAU = Math.PI * 2, UP = V(0, 1, 0), OVER = -Math.PI / 2;
/* BLOWS. land: when each cut lands, in seconds. cuts: the way round, like the knight's own: `tilt` leans the circle (OVER is over the head), and the
   blade runs `from` > `to`, 0 straight ahead, + to its left. hand: -1 is the other hand. go: how fast it steps in; dash: how fast it goes at the last moment. */
const R = { from: -2.2, to: 1.7, tilt: -.25 }, L = { from: 2.1, to: -1.8, tilt: -.3 }, D = { from: 2.7, to: -.35, tilt: OVER }, S = { thrust: 1 }, X = { from: -2.3, to: 1.4, tilt: -.95 };
export const BLOWS = {
  cut: { land: [.52], cuts: [R], reach: 2.1, go: 2.6, dash: 5, post: 2.5, rest: .5 }, cross: { land: [.58, 1.02], cuts: [X, L], reach: 2.1, go: 2.4, dash: 5, post: 2.5, rest: .6 }, held: { land: [1.2], cuts: [D], reach: 2.2, go: 1.6, dash: 8, post: 5, rest: .85, slam: 1 }, stab: { land: [.66], cuts: [S], reach: 2.5, go: 1.5, dash: 8, post: 3, arc: .5, rest: .6 },
  flurry: { land: [.44, .66, .88, 1.36], cuts: [R, { ...L, hand: -1 }, X, { ...D, hand: 0 }], reach: 1.75, go: 3.6, dash: 5, post: 1.5, rest: .8 }, snip: { land: [.42, .7], cuts: [L, { ...R, hand: -1 }], reach: 1.75, go: 3.6, dash: 6, post: 1.5, rest: .4 }, pounce: { land: [.82], cuts: [{ ...D, hand: 0 }], reach: 1.8, go: 0, dash: 13, hop: 1.1, run: .34, post: 3, rest: .75, slam: 1 },
  prod: { land: [.5], cuts: [S], reach: 3.2, go: 1.5, dash: 4, post: 2, arc: .4, rest: .45 }, prods: { land: [.52, .8, 1.3], cuts: [S, S, S], reach: 3.2, go: 2, dash: 5, post: 2, arc: .4, rest: .7 }, reap: { land: [.86], cuts: [{ from: -2.4, to: 1.9, tilt: -.12 }], reach: 3, go: 1.2, dash: 4, post: 3.5, rest: .8 }, lunge: { land: [.95], cuts: [S], reach: 3, go: 0, dash: 17, run: .28, post: 4, arc: .45, rest: 1 },
  bash: { land: [.46], cuts: [{ shield: 1 }], reach: 1.6, go: 2.4, dash: 9, post: 4, rest: .45 }, mace: { land: [.92], cuts: [D], reach: 1.9, go: 2, dash: 6, post: 4.5, rest: .8, slam: 1 }, pair: { land: [.46, 1.1], cuts: [{ shield: 1 }, X], reach: 1.8, go: 2.4, dash: 7, post: 3.5, rest: .8 },
  mow: { land: [1.02], cuts: [{ from: -2.6, to: 2, tilt: -.22 }], reach: 2.6, go: 1.8, dash: 6, post: 5, rest: .8, big: 1 }, twice: { land: [.95, 1.62], cuts: [{ from: -2.6, to: 2.2, tilt: -.35 }, { from: 2.7, to: -2, tilt: -.15 }], reach: 2.6, go: 1.8, dash: 6, post: 4.5, rest: .95, big: 1 }, fell: { land: [1.42], cuts: [D], reach: 2.7, go: 1, dash: 11, hop: .8, run: .3, post: 7, dmg: 2, rest: 1.15, slam: 1, big: 1 },
  answer: { land: [.46], cuts: [L], reach: 2.4, go: 2, dash: 7, post: 2.5, rest: .5 }, claw: { land: [.7], cuts: [{ from: -1.5, to: 1.2, tilt: .1 }], reach: 1.5, go: 1, dash: 4, post: 1.5, rest: .8 }, ram: { land: [.72], cuts: [{ ram: 1 }], reach: 1.4, go: 0, dash: 10, run: .3, post: 3, rest: .9 },
};
/* The five kinds. hp and guard: how much it takes to kill one and to break its stance (a slash is 1.75 of each). wits: how often it reads a slash. */
export const HUSKS = {
  blade: { hp: 23, guard: 10, wits: .42, s: .96, keep: 3, pace: 1, near: ['cut', 'cross', 'held', 'cut', 'cross'], far: ['stab'], cloth: 0xc8453c, helm: 0 },
  twin: { hp: 18, guard: 8, wits: .4, s: .9, keep: 3.8, pace: 1.35, near: ['flurry', 'snip', 'snip'], far: ['pounce'], cloth: 0x9a62c8, helm: 1 },
  spear: { hp: 21, guard: 9, wits: .32, s: 1, keep: 4.6, pace: 1, near: ['prod', 'prods', 'reap'], far: ['lunge', 'prods'], cloth: 0xe6a93a, helm: 2 },
  shield: { hp: 23, guard: 11, wits: 0, s: 1.02, keep: 2.7, pace: .8, near: ['bash', 'mace', 'pair'], far: ['pair'], cloth: 0xe9dcc2, helm: 3 },
  captain: { hp: 64, guard: 18, wits: .5, s: 1.3, keep: 3.8, pace: .85, near: ['mow', 'twice', 'fell', 'twice'], far: ['fell'], cloth: 0x8e2442, helm: 4 },
};
const IRON = 0x6d6479, lathe = (p, n = 8) => new T.LatheGeometry(closed(p), n), cyl = (a, b, h, n = 7) => new T.CylinderGeometry(a, b, h, n), box = (x, y, z) => new T.BoxGeometry(x, y, z), rock = r => new T.IcosahedronGeometry(r, 1);
const shared = new Map(), tone = c => { if (!shared.has(c)) shared.set(c, veil(mat(c), .9)); return shared.get(c); };
const THIGH = .5, SHIN = .5, ARM = .36, FORE = .36, HIP = .94;
let count = 0;
export class Husk {
  constructor(scene, x, z, kind = 'blade', pack = []) {
    const K = this.K = HUSKS[kind], s = this.s = K.s * rnd(.92, 1.13), nerve = rnd(.6, 1.5); Object.assign(this, { kind, small: true, scene, boss: false, chief: kind === 'captain', pack, r: .42 * s, h: 1, crown: 2.05, pos: V(x, height(x, z), z), vel: V(), push: V(), hp: K.hp, max: K.hp, post: 0, postMax: K.guard, calm: 9, fed: 0, state: 'asleep', t: 0, n: 0, up: 0, risen: 1, face: rnd(TAU), tv: 0, cool: rnd(.2, 1.4), flash: 0, tempo: rnd(.84, 1.16), nerve, turnWay: count++ % 2 ? 1 : -1, c: rnd(9), lost: 0, sit: 0, lean: 0, twist: 0, roll: 0, fall: 0, hop: 0, shield: kind === 'shield' ? 12 : 0, glowS: 1, tint: IRON, perch: { gone: true }, side: 1, nod: 0 });
    this.home = this.pos.clone(); this.bed = this.face; pack.push(this);
    const g = this.g = new T.Group(); g.scale.setScalar(s); g.rotation.order = 'YXZ'; this.iron = veil(mat(IRON, { emissive: 0xffa060, emissiveIntensity: 0 }), .9); this.glow = veil(new T.MeshBasicMaterial({ color: C.ink }), .9);
    const I = this.iron, G = this.glow, dark = tone(0x3b3150), cloth = tone(K.cloth), gold = tone(0xd09a48), moss = tone(0x4f7a45), wood = tone(0x7a4a3a), edge = tone(0xcfc8d8), b = this.body = new T.Group(); g.add(b);
    mesh(cyl(.2, .3, .24), dark, 0, 0, 0, b); mesh(cyl(.13, .13, .3, 6), G, 0, .2, 0, b); this.skirt = [1, -1].map(k => { const o = new T.Group(); o.position.set(0, -.06, k * .2); b.add(o); mesh(box(.3, .52, .035), cloth, 0, -.27, 0, o); return o; }); this.skirt.forEach(o => o.rotation.order = 'XYZ');
    const big = kind === 'captain' || kind === 'shield'; mesh(lathe([[.2, .22], [.33, .42], [.37, .62], [.27, .78], [.13, .84]]), I, 0, 0, 0, b).scale.z = .8; mesh(cyl(.27, .24, .07), big ? gold : dark, 0, .29, 0, b).scale.z = .85; mesh(cyl(.09, .1, .16, 6), G, 0, .87, 0, b);
    this.pads = [-1, 1].map(k => { const o = new T.Group(); o.position.set(k * .38, .72, 0); b.add(o); mesh(rock(kind === 'twin' ? .13 : big ? .24 : .19).scale(1, .72, 1.05), I, 0, 0, 0, o); if (k > 0) mesh(rock(big ? .2 : .15).scale(1, .45, 1), moss, 0, big ? .13 : .1, 0, o); else if (big) mesh(new T.ConeGeometry(.06, .22, 5), gold, 0, .22, 0, o); return o; });
    const h = this.head = new T.Group(); h.position.y = .93; b.add(h); const eye = (w, t, y, z = .165) => { this.eyes = mesh(box(w, t, .05), G, 0, y, z, h); this.eyes.castShadow = false; };
    if (K.helm === 0) { mesh(lathe([[.13, 0], [.19, .12], [.17, .28], [.06, .38]]), I, 0, 0, 0, h); mesh(box(.035, .13, .36), cloth, 0, .37, -.03, h); eye(.23, .045, .17); }
    if (K.helm === 1) { mesh(lathe([[.1, 0], [.16, .1], [.18, .22], [.02, .5]], 6), I, 0, 0, 0, h).rotation.x = -.16; mesh(box(.3, .1, .3), cloth, 0, -.01, -.03, h); for (const k of [-1, 1]) mesh(box(.06, .06, .05), G, k * .07, .17, .155, h); eye(.05, .05, .27, .13); }
    if (K.helm === 2) { mesh(lathe([[.13, 0], [.16, .2]]), dark, 0, 0, 0, h); mesh(lathe([[.33, .17], [.18, .28], [.03, .4]], 9), I, 0, 0, 0, h); mesh(cyl(.02, .02, .22, 4), gold, 0, .47, 0, h); eye(.2, .05, .11, .13); }
    if (K.helm === 3) { mesh(cyl(.19, .17, .36, 8), I, 0, .18, 0, h); mesh(box(.045, .34, .05), gold, 0, .18, .175, h); eye(.28, .04, .22, .165); }
    if (K.helm === 4) { mesh(lathe([[.14, 0], [.21, .12], [.18, .29], [.08, .37]]), I, 0, 0, 0, h); for (const k of [-1, 1]) { const o = mesh(new T.ConeGeometry(.055, .44, 5), gold, k * .23, .39, 0, h); o.rotation.z = -k * .55; } mesh(box(.2, .1, .1), gold, 0, .28, .12, h); eye(.25, .05, .17, .18); }
    this.capes = kind === 'captain' ? [0, 1].map(i => mesh(box(.62 - i * .1, .5, .03), cloth, 0, 0, 0, g)) : [];
    this.arms = [-1, 1].map(k => ({ k: -k, S: V(), E: V(), H: V(-k * .35, .9, .2), d: V(0, 1, .3).normalize(), e: V(1, 0, 0), cut: false, up: mesh(cyl(.075, .085, 1), dark, 0, 0, 0, g), lo: mesh(cyl(.1, .075, 1), I, 0, 0, 0, g), fist: mesh(rock(.095), dark, 0, 0, 0, g), it: null })); // the first is its left arm, the second the one that holds the weapon
    const arm = (a, make) => { const o = a.it = new T.Group(); g.add(o); make(o); return o; }, blade = (o, l, w) => { mesh(cyl(.028, .028, .24, 5), wood, 0, 0, 0, o); mesh(box(w * 3.4, .05, .07), gold, 0, .13, 0, o); const m = mesh(cyl(w * .72, w, l, 4), edge, 0, .15 + l / 2, 0, o); m.scale.z = .3; const p = mesh(new T.ConeGeometry(w * .72, w * 2.4, 4), edge, 0, .15 + l + w * 1.2, 0, o); p.scale.z = .3; };
    const [A, B] = this.arms;
    if (kind === 'blade') arm(B, o => blade(o, .95, .07)); if (kind === 'twin') { arm(B, o => blade(o, .56, .06)); arm(A, o => blade(o, .56, .06)); } if (kind === 'captain') arm(B, o => { blade(o, 1.35, .115); mesh(cyl(.034, .034, .3, 5), wood, 0, -.2, 0, o); mesh(rock(.06), gold, 0, -.37, 0, o); });
    if (kind === 'spear') arm(B, o => { mesh(cyl(.028, .028, 2.3, 5), wood, 0, .35, 0, o); const m = mesh(new T.ConeGeometry(.1, .42, 4), edge, 0, 1.7, 0, o); m.scale.z = .35; mesh(box(.05, .24, .05), cloth, 0, 1.34, 0, o); });
    if (kind === 'shield') { arm(B, o => { mesh(cyl(.03, .03, .8, 5), wood, 0, .25, 0, o); const m = mesh(rock(.15), I, 0, .7, 0, o); mesh(cyl(.17, .17, .06, 6), gold, 0, .7, 0, o); }); const o = this.wall = new T.Group(); g.add(o); mesh(cyl(.52, .52, .07, 8), wood, 0, 0, 0, o).rotation.x = Math.PI / 2; const rim = mesh(new T.TorusGeometry(.52, .045, 5, 8), I, 0, 0, 0, o); mesh(rock(.15).scale(1, 1, .7), gold, 0, 0, .06, o); mesh(box(.13, .86, .03), cloth, 0, 0, .045, o); rim.rotation.z = Math.PI / 8; o.children[0].rotation.y = Math.PI / 8; }
    this.legs = [-1, 1].map(k => ({ k: -k, cut: false, H: V(), K: V(), F: V(-k * .17, 0, 0), p: V(), from: V(), t: 1, up: mesh(cyl(.1, .085, 1), dark, 0, 0, 0, g), lo: mesh(cyl(.09, .11, 1), I, 0, 0, 0, g), foot: mesh(box(.17, .11, .32), I, 0, 0, 0, g) }));
    weld(b); this.pads.forEach(o => weld(o)); weld(h, [this.eyes]); this.arms.forEach(a => a.it && weld(a.it)); if (this.wall) weld(this.wall);
    this.plant(); this.rest(); scene.add(g); this.in = true; this.pose(0);
  }
  get busy() { return this.state in BLOWS; }
  get armed() { return !this.arms[1].cut; }
  get crawls() { return this.legs.some(l => l.cut); }
  /** Seconds until the next cut that can be parried. */
  get due() { const b = BLOWS[this.state]; return b && this.n < b.land.length ? Math.max(0, b.land[this.n] / this.tempo - this.t) : 9; }
  /** Two hands on it, if it has them both. */
  get both() { return (this.kind === 'spear' || this.kind === 'captain') && !this.arms[0].cut && this.armed; }
  rest() { this.up = 0; this.sit = .42; this.lean = .42; }
  go(s) { this.state = s; this.t = 0; this.n = 0; this.told = false; this.hit1 = false; }
  dispose() { this.scene.remove(this.g); }
  wake(g, d = 0) { if (this.state !== 'asleep') return; this.go('waking'); this.t = -d; }
  choose(dist) { if (this.crawls) return this.armed ? 'claw' : 'ram'; if (!this.armed) return 'ram'; const l = dist > this.K.keep + .3 ? this.K.far : this.K.near, p = l.filter(a => a !== this.last && !(a === 'flurry' || a === 'snip' ? this.arms[0].cut : (a === 'bash' || a === 'pair') && this.shield <= 0)); return this.last = p.length ? p[Math.floor(Math.random() * p.length)] : this.kind === 'shield' ? 'mace' : 'cut'; }
  /** The blade has arrived. Returns whether it bit. */
  hit(m, from, boost, g) {
    if (this.state === 'dead') return false; const st = this.state, sly = m.light && !m.last && !m.crush && boost <= 1, back = this.pos.clone().sub(from).setY(0).normalize(), front = Math.abs(angDiff(this.face, Math.atan2(-back.x, -back.z))) < 1.25, open = st === 'stagger' || st === 'down'; this.calm = 0; for (const o of this.pack) o.wake(g, rnd(.1, .5)); let dmg = m.dmg * boost, post = m.post * boost, smashed = false;
    if (st === 'guard' && front) { if (sly) { this.post += post * .4; this.push.copy(back).multiplyScalar(2.5); this.fed = 0; this.wary = this.chief ? 1.3 : 2; this.go('answer'); this.jolt = 1; g.deflect(this); if (this.post >= this.postMax) this.crack(g); return false; } smashed = true; } // the slash rings off, and here comes the answer
    if (this.shield > 0 && front && !open && st !== 'asleep' && st !== 'waking' && st !== 'mace') { this.jolt = 1; if (sly) { this.shield -= dmg; this.post += post * .5; this.push.copy(back).multiplyScalar(3); g.clank(this); if (this.shield <= 0) this.drop(g, back); if (this.post >= this.postMax) this.crack(g); return false; } this.drop(g, back); dmg *= .6; smashed = true; }
    this.hp -= dmg * (open ? m.heavy ? 2.2 : 1.5 : 1); if (!open) this.post += post; this.flash = 1; this.fed++; this.push.copy(back).multiplyScalar(Math.min(11, m.push * .75 + (dmg > 4 ? 3 : 0))); this.jolt = 1; this.knock = (m.side || 0) * Math.min(1, .5 + dmg * .1);
    const marks = this.chief ? [.75, .5, .3, .15] : [.68, .4, .18]; while (this.hp > 0 && this.lost < marks.length && this.hp / this.max <= marks[this.lost]) { this.lost++; this.lose(g, from); }
    if (this.hp <= 0) return this.die(g), true; if (st === 'asleep') { this.up = 1; this.go('flinch'); return true; }
    if (smashed || this.post >= this.postMax) this.crack(g); else if (!open && !this.chief && !this.crawls && (m.heavy || m.last || dmg > 4.4)) { this.go('down'); this.push.multiplyScalar(1.25); } // off its feet
    else if (!open && (this.busy ? this.t < BLOWS[st].land[0] / this.tempo * .45 : true) && (this.chief ? dmg > 3 : this.fed < 4)) this.go('flinch'); // past the middle of its wind-up nothing puts it off, and it will not be hit for ever
    return true;
  }
  crack(g) { this.post = 0; this.go('stagger'); g.sound('crack'); }
  parried(g) { this.post += this.chief ? 3.2 : 3; this.calm = 0; this.jolt = 1; const b = BLOWS[this.state]; if (this.post >= this.postMax) this.crack(g); else if (!b || this.n >= b.land.length - 1) { this.go('recoil'); this.cool = rnd(.4, 1); } }
  die(g) { this.g.updateMatrixWorld(true); this.iron.emissiveIntensity = 0; this.go('dead'); g.split(this); this.scene.remove(this.g); this.pack.splice(this.pack.indexOf(this), 1); g.killed(this); }
  dye(bits) { Golem.prototype.dye.call(this, bits); }
  /** The shield goes, in two halves. */
  drop(g, back) { this.shield = 0; this.g.updateMatrixWorld(true); const P = this.wall.getWorldPosition(V()); g.cleaver.halves([this.wall], P, V(rnd(-.5, .5), 1, rnd(-.3, .3)).normalize(), back, RAW.wood, 1.2, l => this.dye(l)); this.wall.visible = false; g.sound('cleave'); g.sound('crack'); }
  /** Off comes the nearest thing that is still on: plates first, then parts of it. */
  lose(g, from) {
    this.g.updateMatrixWorld(true); const at = g.at ?? from, left = this.hp / this.max, all = [], may = (P, cost, go) => all.push({ d: P.distanceTo(at) + cost + rnd(.35), go, P }), W = v => v.clone().applyMatrix4(this.g.matrixWorld), out = at.clone().sub(this.pos).setY(0).normalize();
    this.pads.forEach(o => { if (o.visible) may(o.getWorldPosition(V()), this.lost === 1 ? -.8 : .5, () => { const l = entire([o]); o.visible = false; return l; }); });
    if (this.lost > 1) { const [A, B] = this.arms; for (const a of [A, B]) if (!a.cut && (a === A ? !(this.shield > 0) : left < .32)) { const S0 = W(a.S), E0 = W(a.E), P = S0.clone().lerp(E0, .55); may(P, a === A ? 0 : .25, () => { a.cut = true; return trim([a.up], P, E0.sub(S0).normalize(), RAW.ember, [a.lo, a.fist, ...(a.it ? [a.it] : [])]); }); }
      if (!this.crawls && left < .45 && !this.chief) for (const l of this.legs) { const H0 = W(l.H), P = H0.clone().lerp(W(l.K), .6); may(P, .15, () => { l.cut = true; g.dust(this.pos, 4); return trim([l.up], P, W(l.K).sub(H0).normalize(), RAW.ember, [l.lo, l.foot]); }); }
      if (!this.headless && left < .45) { const P = this.head.getWorldPosition(V()); may(P, .1, () => { this.headless = true; const l = entire([this.head]); this.head.visible = false; return l; }); } }
    all.sort((a, b) => a.d - b.d); if (!all.length) return; const bits = all[0].go(); this.dye(bits); g.sever(this, bits, all[0].P, out);
  }
  /** Set the feet down where they belong. */
  plant() { const c = Math.cos(this.face), q = Math.sin(this.face); for (const l of this.legs) { l.p.set(this.pos.x + l.k * .17 * c, 0, this.pos.z - l.k * .17 * q); l.p.y = height(l.p.x, l.p.z); l.t = 1; } }
  update(dt, hero, g) {
    this.t += dt; if (this.state === 'dead') { if (this.t > .5) this.gone = true; return; }
    const dx = hero.pos.x - this.pos.x, dz = hero.pos.z - this.pos.z, dist = Math.hypot(dx, dz) || .01, want = Math.atan2(dx, dz), alive = hero.state !== 'dead' && g.fight, st = this.state;
    if (st === 'asleep') { const near = dist < 70; if (near !== this.in) { this.in = near; near ? this.scene.add(this.g) : this.scene.remove(this.g); } if (alive && dist < (Math.hypot(hero.vel.x, hero.vel.z) > 3.4 ? 6 : 3.4)) { g.sound('rattle'); for (const o of this.pack) o.wake(g, o === this ? 0 : rnd(.15, .7)); } if (dist > 16 && this.stillT > 1) return; this.stillT = (this.stillT || 0) + dt; this.pose(dt); return; } this.stillT = 0;
    this.calm += dt; this.cool -= dt * (this.chief && this.hp < this.max / 2 ? 1.5 : 1); this.wary = (this.wary || 0) - dt; if (this.calm > 1.6) this.fed = 0; if (this.calm > 2.2 && !this.busy) this.post = Math.max(0, this.post - dt * 1.6);
    let mx = 0, mz = 0, turn = 0, goal = want; const f = V(Math.sin(this.face), 0, Math.cos(this.face)), ux = dx / dist, uz = dz / dist, K = this.K, s = this.s, T0 = this.tempo, B = BLOWS[st], run = (v, x = ux, z = uz) => { mx += x * v; mz += z * v; };
    if (B) { // a blow
      const i = this.n, L = B.land.map(a => a / T0); if (i < L.length) { const a = L[i], left = a - this.t, dash = B.run ?? .16; if (left > .1) turn = B.big ? 4 : 6; else turn = 1; const gap = dist - (B.reach * s - .55); if (gap > 0) { if (left < dash) { mx += f.x * Math.min(B.dash, gap / .06); mz += f.z * Math.min(B.dash, gap / .06); } else if (B.go) run(Math.min(B.go, gap * 6)); }
        if (!this.told && left < .13) { this.told = true; g.sound(B.big ? 'great' : 'whip', B.cuts[i].hand === -1 ? 1 : 0); }
        if (left <= 0) { if (!this.hit1 && dist < B.reach * s + .4 && Math.abs(angDiff(this.face, want)) < (B.arc ?? 1.25)) { this.hit1 = true; g.strike(this, B.dmg ?? 1, B.post, 1.9 * s); if (this.state !== st) return this.pose(dt); } if (left < -.09) { if (B.slam) { const p = this.pos.clone().addScaledVector(f, 1.5 * s); p.y = height(p.x, p.z) + .05; g.dust(p, B.big ? 10 : 4); g.sound(B.big ? 'boom' : 'step'); } this.n++; this.hit1 = this.told = false; } } }
      if (this.t > L[L.length - 1] + B.rest) { this.go('stalk'); this.cool = this.chief ? rnd(.3, .9) : rnd(.7, 2); }
    } else switch (st) {
      case 'waking': this.up = smooth(clamp(this.t / .9)); turn = this.t > .3 ? 5 : 0; if (this.t > 1) { this.up = 1; this.go('stalk'); } break;
      case 'home': { const hx = this.home.x - this.pos.x, hz = this.home.z - this.pos.z, d = Math.hypot(hx, hz); if (alive && dist < 9) { this.go('stalk'); break; } if (d < .5 || this.t > 30) { this.go('settle'); break; } goal = Math.atan2(hx, hz); turn = 4; run(2.4, hx / d, hz / d); break; }
      case 'settle': this.up = 1 - smooth(clamp(this.t / 1.2)); if (this.t > 1.3) { this.go('asleep'); this.rest(); this.hp = this.max > this.hp ? Math.min(this.max, this.hp + 4) : this.hp; } break;
      case 'stalk': case 'close': {
        turn = 7; if (!alive) break; if (this.calm > 2 && dist > 22) { this.go('home'); break; } const reach = this.crawls ? 1.7 : K.keep, busy = g.golems.reduce((n, o) => n + (o !== this && (o.busy || o.state === 'close') ? 1 : 0), 0);
        if (this.crawls) { if (dist > 1.3) run(1.1); if (dist < 1.9 && this.cool < 0) this.go(this.choose(dist)); break; }
        if (st === 'close') { const b = this.next; if (dist > BLOWS[b].reach * s - .1 + (BLOWS[b].run ? 2.6 : .3)) run(5 * K.pace); else if (this.clear(g, BLOWS[b].land[0] / T0)) { this.go(b); break; } if (this.t > 2.6) { this.go('stalk'); this.cool = rnd(.2, .8); } break; }
        const off = dist - reach; if (off > 2.5) run(Math.min(5.2, off * 1.6) * K.pace); else { run(clamp(off * 2, -2.2, 2.6)); const w = 1.25 * K.pace * this.turnWay * (Math.sin(this.c * .7) > -.4 ? 1 : .15); run(w, uz, -ux); if (Math.random() < dt * .16) this.turnWay *= -1; } // it goes round him, waiting for its turn
        if (this.cool < 0 && busy < (g.golems.filter(o => o.small && o.state !== 'dead' && o.state !== 'asleep').length > 3 ? 2 : 1) && dist < 12) { this.next = this.choose(dist); this.go('close'); } break; }
      case 'guard': turn = 8; if (this.t > .5) { this.go('stalk'); this.cool = Math.min(this.cool, .3); } break;
      case 'flinch': if (this.t > .36) this.go('stalk'); break;
      case 'recoil': if (this.t > .85) this.go('stalk'); break;
      case 'down': if (this.t > 1.5) { this.go('stalk'); this.cool = rnd(.3, .9); } break;
      case 'stagger': if (this.t > 2.2) { this.go('stalk'); this.post = this.postMax * .4; this.cool = .4; } break;
    }
    // it sees the slash coming, and may bring its weapon up in time
    if (alive && hero.state === 'swing' && hero.hits !== this.saw && hero.t > hero.mv.live[0] - .2 && hero.t < hero.mv.live[0]) { this.saw = hero.hits; const s2 = this.state; if (hero.mv.light && this.wary < 0 && (s2 === 'stalk' || s2 === 'close' || (s2 === 'flinch' && this.fed > 2)) && this.armed && !this.headless && !this.crawls && dist < 3.6 && Math.abs(angDiff(this.face, want)) < 1.1 && !g.golems.some(o => o !== this && o.state === 'guard') && Math.random() < K.wits * this.nerve + this.fed * .2) this.go('guard'); }
    const aim = goal + (this.headless ? Math.sin(this.c * 1.9) * .8 : 0); this.tv = damp(this.tv, clamp(angDiff(this.face, aim) * 9, -turn, turn), 14, dt); this.face += this.tv * dt;
    const heavy = this.crawls ? .8 : this.arms[0].cut || !this.armed ? .85 : 1, k = B ? 22 : 9; this.vel.x = damp(this.vel.x, mx * heavy, k, dt); this.vel.z = damp(this.vel.z, mz * heavy, k, dt); this.pos.x += (this.vel.x + this.push.x) * dt; this.pos.z += (this.vel.z + this.push.z) * dt; const shove = this.push.length(); this.push.multiplyScalar(Math.exp(-(st === 'down' ? 3.4 : 6) * dt)); collide(this.pos, this.r);
    for (const o of g.golems) if (o !== this && o.state !== 'dead') { const ex = this.pos.x - o.pos.x, ez = this.pos.z - o.pos.z, e = Math.hypot(ex, ez) || .1, m = this.r + o.r + (o.small ? .35 : .2); if (e >= m) continue; const w = (m - e) * (o.small ? Math.min(.5, dt * 14) : 1); this.pos.x += ex / e * w; this.pos.z += ez / e * w; if (o.small) { o.pos.x -= ex / e * w; o.pos.z -= ez / e * w; if (shove > 4.5 && o.state !== 'down' && !o.chief && o.state !== 'asleep' && !o.busy) { o.push.copy(this.push).multiplyScalar(.75); this.push.multiplyScalar(.5); o.post += 1.5; o.go(shove > 7 && !o.crawls ? 'down' : 'flinch'); g.sound('clink'); } } } // one that is knocked back takes the next one with it
    const near = this.r + .42; if (dist < near && !hero.ghost && hero.over(this) < 1.7 * s && st !== 'down') { const by = near - dist, me = this.chief ? .3 : .7; this.pos.x -= ux * by * me; this.pos.z -= uz * by * me; hero.pos.x += ux * by * (1 - me); hero.pos.z += uz * by * (1 - me); } // he is the heavier of the two
    this.pos.y = height(this.pos.x, this.pos.z); this.pose(dt, g, dist);
  }
  /** No two cuts may land together: every one of them can be parried. */
  clear(g, a) { return !g.golems.some(o => o !== this && o.busy && Math.abs(o.due - a) < .42); }
  pose(dt, g, dist) {
    const st = this.state, t = this.t, u = this.up, B = BLOWS[st], T0 = this.tempo, K = this.K, c = this.c += dt, fy = Math.cos(this.face), fs = Math.sin(this.face), vx = this.vel.x * fy - this.vel.z * fs, vz = this.vel.x * fs + this.vel.z * fy, sp = Math.hypot(vx, vz), k = v => 1 - Math.exp(-v * dt), kind = this.kind;
    let lean = .06 + clamp(vz * .05, -.12, .3), twist = 0, sit = .07 + Math.min(.05, sp * .012), roll = -vx * .035, fall = 0, hop = 0, nod = 0, snap = 11, reach = 0; const [A, W] = this.arms;
    // how it carries what it has: the hand, then where the weapon points
    const H = V(), d = V(), e = V(1, 0, 0), H2 = V(), d2 = V(), sway = Math.sin(c * 2.1) * .03;
    if (kind === 'spear') { H.set(-.3, 1.0 + sway, -.02); d.set(.1, .16, 1); twist = -.45; } else if (kind === 'captain') { H.set(-.26, 1.02 + sway, .2); d.set(-.32, .85, -.42); twist = -.3; } else if (kind === 'twin') { H.set(-.38, .98 + sway, .3); d.set(.25, .45, .9); sit += .1; lean += .12; } else if (kind === 'shield') { H.set(-.48, 1.12 + sway, .05); d.set(-.1, .9, -.35); twist = -.25; } else { H.set(-.3, 1.0 + sway, .34); d.set(.22, .82, .5); twist = -.2; }
    H2.set(.36, 1.02 - sway, .3); d2.set(-.25, .45, .9); let raise = 0; // of the shield
    const swingBy = (c2, th, hand) => { const m = hand ? -1 : 1, sx = Math.cos(c2.tilt) * Math.sin(th), sy = -Math.sin(c2.tilt) * Math.sin(th), D = hand ? d2 : d, P = hand ? H2 : H; D.set(sx, sy, Math.cos(th)); P.set(-m * .16, 1.28, .06).addScaledVector(D, .52); return D; };
    if (B) { const L = B.land, i = Math.min(this.n, L.length - 1), q = B.cuts[i], a = L[i] / T0, prev = i ? L[i - 1] / T0 + .1 : 0, w = B.big ? .19 : .13, wind = clamp((t - prev) / Math.max(.05, a - w - prev)), go = clamp((t - (a - w)) / (w + (B.big ? .3 : .22))), whip = 1 - (1 - go ** 1.5) ** 2.2; snap = go > 0 ? 60 : i ? 20 : 13;
      if (q.thrust) { const p = go > 0 ? Math.sin(clamp(go * 1.15) * Math.PI * .5) : 0, back = smooth(wind); H.set(lerp(-.3, -.12, p), lerp(1.08, 1.25, p), lerp(.05 - back * .38, .78, p)); d.set(.08 * (1 - p), .04, 1); twist = lerp(-.45 - back * .4, .5, p); lean = lerp(-.04, .34, p); sit += .1 * back + .1 * p; reach = p * .1; }
      else if (q.shield) { const p = go > 0 ? Math.sin(clamp(go * 1.3) * Math.PI) : 0; raise = 1 + p; twist = lerp(.5 * wind, -.55, go); lean = lerp(-.1, .3, p); sit += .1; }
      else if (q.ram) { lean = go > 0 ? .75 : -.25 * wind; sit += .12; snap = go ? 30 : 9; H.set(-.4, .9, -.35); }
      else { const coil = smooth(wind), th = go > 0 ? lerp(q.from, q.to, whip) : q.from * (.45 + .55 * coil) - Math.sign(q.to - q.from) * Math.max(0, wind - .75) * .5, up = q.tilt < -1.2, cr = this.crawls ? .55 : 0; if (q.hand === undefined || q.hand >= 0) swingBy(q, th, 0); if (q.hand !== undefined && q.hand <= 0) swingBy(q, th, 1); if (q.hand === 0) { H.x -= .14; H2.x += .14; } H.y -= cr; const o = q.hand === -1 ? d2 : d; e.set(Math.cos(q.tilt) * Math.cos(th), -Math.sin(q.tilt) * Math.cos(th), -Math.sin(th)); // its edge leads
        twist = up ? 0 : clamp(th * .42, -.95, .85); lean = up ? lerp(-.26 * coil, .52, whip) : lerp(-.03, .24, whip); sit += (up ? .02 : .1) * coil + whip * .14; roll += up ? 0 : -Math.sign(q.to - q.from) * .1 * coil * (1 - go); }
      if (B.hop && t > a - (B.run ?? .3) - .06 && t < a) hop = Math.sin(clamp((t - (a - (B.run ?? .3) - .06)) / ((B.run ?? .3) + .06)) * Math.PI) * B.hop; nod = -.1; }
    if (st === 'guard') { H.set(-.24, 1.32, .46); d.set(.95, .28, .12); H2.set(.2, 1.5, .46); d2.set(-.95, -.1, .12); if (kind === 'spear') { H.set(-.42, 1.1, .4); d.set(.9, .5, .05); } lean = -.02; sit = .16; snap = 26; twist = .1; }
    if (st === 'flinch') { lean = -.3 * (1 - t / .4); H.x -= .15; H.y -= .1; sit = .14; nod = .3; snap = 16; } if (st === 'recoil') { const p = 1 - smooth(clamp((t - .35) / .5)); H.set(-.62, 1.62, -.25); d.set(-.5, .7, -.5); H2.set(.6, 1.2, -.1); lean = -.42 * p; twist = -.6 * p; sit = .12; nod = .4 * p; snap = 24; }
    if (st === 'stagger') { sit = .5; lean = .32 + Math.sin(c * 3) * .04; nod = .55; H.set(-.36, .62, .4); d.set(-.2, -.75, .6); H2.set(.3, .5, .35); d2.set(.2, -.7, .6); snap = 8; } if (st === 'down') { const p = t < 1 ? smooth(clamp(t / .26)) : 1 - smooth(clamp((t - 1) / .5)); fall = p; hop = t < .3 ? Math.sin(t / .3 * Math.PI) * .35 : 0; sit = .05 + .3 * Math.sin(clamp((t - .95) / .55) * Math.PI); H.set(-.7, 1.15, -.1); H2.set(.7, 1.15, -.1); d.set(-.6, .7, 0); nod = -.25; }
    if (u < 1) { sit = lerp(.42, sit, u); lean = lerp(.42, lean, u); nod = lerp(.75, nod, u); twist *= u; H.lerp(V(-.07, .84, .42), 1 - u); d.lerp(V(0, -1, .1), 1 - u); H2.lerp(V(.14, .84, .4), 1 - u); d2.lerp(V(.12, -1, .1), 1 - u); if (u > 0 && u < 1) roll += Math.sin(c * 31) * .05 * Math.sin(u * Math.PI); } // it rattles as it pulls itself together
    if (this.crawls && u === 1 && !fall) { const pull = Math.sin(c * 5) * Math.min(1, sp); sit = .56; lean = B ? .3 : .85 + pull * .1; nod = -.55; if (!B) { H.set(-.4, .3 + Math.max(0, pull) * .25, .75 + pull * .2); d.set(.1, .05, 1); H2.set(.4, .3 + Math.max(0, -pull) * .25, .75 - pull * .2); } }
    this.jolt = Math.max(0, (this.jolt || 0) - dt * 5); this.knock = damp(this.knock || 0, 0, 7, dt); twist -= this.knock * .7; lean -= this.jolt * .22; H.z -= this.jolt * .16;
    const s1 = B ? 20 : 10; this.lean = lerp(this.lean, lean, k(s1)); this.twist = lerp(this.twist, twist, k(B ? 26 : 10)); this.sit = lerp(this.sit, sit, k(12)); this.roll = lerp(this.roll, roll, k(10)); this.fall = lerp(this.fall, fall, k(26)); this.hop = lerp(this.hop, hop, k(30)); this.nod = lerp(this.nod, nod, k(10));
    const G = this.g, s = this.s, bob = Math.sin(c * 1.9) * .012 * u, y = HIP - this.sit + bob; G.position.copy(this.pos); G.position.y += this.hop * s + this.fall * .22 * s; G.rotation.set(-this.fall * 1.42, this.face, 0); const edge = clamp((this.post / this.postMax - .55) / .45) * (st === 'stagger' ? 0 : 1); G.position.x += Math.sin(c * 70) * .025 * edge;
    this.body.position.set(0, y, reach); this.body.rotation.set(this.lean, this.twist, this.roll); this.head.rotation.set(this.nod - this.lean * .7, -this.twist * .8 + (st === 'stalk' ? Math.sin(c * .9) * .12 : 0), Math.sin(c * 1.3) * .04);
    this.skirt.forEach((o, i) => { const to = (i ? 1 : -1) * (.06 + sp * .05) - this.lean * .8 + Math.sin(c * 6 + i) * .05 * Math.min(1, sp); o.rotation.x = lerp(o.rotation.x, i ? Math.max(to, -.1) : Math.min(to, .1), k(7)); });
    // arms
    H.z += reach; if (this.both && u === 1 && !fall && st !== 'recoil') { const n = d.clone().normalize(); H2.copy(H).addScaledVector(n, kind === 'spear' ? .55 : -.22); } else if (this.shield > 0 && u > .5) H2.set(lerp(.3, .12, Math.min(1, raise)), 1.12, .42 + Math.max(0, raise - 1) * .42);
    for (const a of this.arms) { const m = a === W ? H : H2, dd = (a === W ? d : d2).normalize(); a.H.lerp(m, k(snap)); a.d.lerp(dd, k(snap)); if (a.d.lengthSq() < .02) a.d.copy(dd); a.d.normalize(); a.e.lerp(B && !B.cuts[0].thrust ? e : V(1, 0, 0), k(snap)); a.S.set(a.k * .36, .68, 0).applyEuler(this.body.rotation).add(this.body.position); if (a.cut) { a.H.copy(a.S).add(V(a.k * .3, -.1 + Math.sin(c * 9) * .1, .1)); }
      const h = a.H.clone(); elbow(a.S, h, ARM, FORE, V(a.k * .6, -.7, -.5), a.E); stretch(a.up, a.S, a.E); stretch(a.lo, a.E, h); a.fist.position.copy(h);
      if (a.it) { a.it.position.copy(h); const x = X0.copy(a.e).addScaledVector(a.d, -a.e.dot(a.d)); if (x.lengthSq() < .01) x.set(a.d.y, -a.d.x, 0); x.normalize(); M4.makeBasis(x, a.d, Z0.crossVectors(x, a.d)); a.it.quaternion.setFromRotationMatrix(M4); } }
    if (this.wall && this.shield > 0) { const o = this.wall, h = A.H; o.position.copy(h).add(V(.02, .02, .09)); o.rotation.set(u < 1 ? -.3 * (1 - u) : -this.jolt * .3, lerp(.35, 0, Math.min(1, raise)) + this.jolt * .2, 0); }
    this.capes.forEach((o, i) => { const back = clamp(vz * .09 + .12, .08, .8) + Math.sin(c * 2.4 - i) * .05, top = V(0, .72, -.3).applyEuler(this.body.rotation).add(this.body.position); if (i) top.add(V(0, -.48 * Math.cos(this.cb || 0), -.48 * Math.sin(this.cb || 0))); else this.cb = lerp(this.cb || 0, back, k(6)); const r = this.cb * (i ? 1.3 : 1); o.position.set(top.x, top.y - .25 * Math.cos(r), top.z - .25 * Math.sin(r)); o.rotation.set(r, 0, 0); });
    // legs: each foot stays where it was put until the body has left it behind
    const other = i => this.legs[1 - i], loose = this.fall > .05 || this.hop > .1 || this.crawls; this.legs.forEach((l, i) => {
      const st2 = (B || st === 'guard' ? .24 : .17) * s, fz = (i ? -.1 : .14) * s * (B || st === 'guard' ? 1.7 : 1), ix = l.k * st2, iz = fz, wx = this.pos.x + ix * fy + iz * fs + this.vel.x * .13, wz = this.pos.z - ix * fs + iz * fy + this.vel.z * .13;
      if (loose) { l.F.lerp(V(l.k * .2, this.crawls ? .08 : .05 + this.fall * .1, this.crawls ? -.55 : i ? -.12 : .22), k(14)); l.t = 1; const q = l.F; l.p.set(this.pos.x + (q.x * fy + q.z * fs) * s, 0, this.pos.z + (-q.x * fs + q.z * fy) * s); l.p.y = height(l.p.x, l.p.z); }
      else { const far = Math.hypot(l.p.x - wx, l.p.z - wz); if (l.t >= 1 && other(i).t >= .75 && far > .2 * s + sp * .035 || far > 1.3) { if (far > 1.3) { l.p.set(wx, height(wx, wz), wz); } l.from.copy(l.p); l.t = 0; } let lift = 0; if (l.t < 1) { l.t = Math.min(1, l.t + dt / clamp(.32 - sp * .026, .15, .32)); const m = smooth(l.t); l.p.set(lerp(l.from.x, wx, m), 0, lerp(l.from.z, wz, m)); l.p.y = height(l.p.x, l.p.z); lift = Math.sin(l.t * Math.PI) * (.1 + sp * .022); if (l.t === 1 && g && (this.chief || sp > 3) && dist < 14) g.sound(this.chief ? 'step' : 'patter'); }
        const x = l.p.x - this.pos.x, z = l.p.z - this.pos.z; l.F.set((x * fy - z * fs) / s, (l.p.y - this.pos.y) / s + lift, (x * fs + z * fy) / s); }
      l.H.set(l.k * .13, -.04, 0).applyEuler(EU.set(this.lean * .3, this.twist * .5, 0)).add(this.body.position); const T1 = l.F.clone(); T1.y += .1; elbow(l.H, T1, THIGH, SHIN, V(l.k * .25, .1, 1), l.K); stretch(l.up, l.H, l.K); stretch(l.lo, l.K, T1); l.foot.position.set(T1.x, T1.y - .05, T1.z + .06); l.foot.rotation.set(l.t < 1 ? .35 * Math.sin(l.t * TAU) : 0, l.k * .16, 0);
    });
    // light: it blackens as it is hurt, and glints before a cut lands
    this.flash = Math.max(0, this.flash - dt * 7); this.iron.emissiveIntensity = this.flash * .6; this.iron.color.set(IRON).lerp(SCORCH, .7 * (1 - clamp(this.hp / this.max))); const glint = this.due < .24, G2 = st === 'guard' ? 0xfff3b0 : glint ? 0xffffff : st === 'asleep' ? C.ink : st === 'stagger' ? C.clayDark : C.ember; this.glow.color.set(G2); if (u < 1 && st !== 'asleep') this.glow.color.lerp(INK, 1 - u); this.glowS = damp(this.glowS, glint ? 2 : 1, 30, dt); this.eyes.scale.set(1 + (this.glowS - 1) * .4, this.glowS, 1);
  }
}
const SCORCH = new T.Color(0x241a2e), INK = new T.Color(C.ink), M4 = new T.Matrix4(), X0 = V(), Z0 = V(), EU = new T.Euler();

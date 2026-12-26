import * as T from 'three';
import { V, mat, clamp, smooth, rnd, angDiff } from './util.js';
import { height, wet } from './land.js';
import { forge, DREGS } from './arms.js';

/* What is left in the old weapons. Nothing here is a spell: each is a small thing that happens along with an R move.
   sand   he is gone for a moment, and leaves a puff of it        gust   the air goes on where the blade stopped
   stone  the ground puts up a few teeth                          echo   the cut comes again by itself, a moment later
   thirst every third bite gives him back a little life           spark  it jumps across to one more
   toll   a hum that shakes everybody's stance                    ember  what it has cut goes on smouldering
   rime   what it has cut moves slowly for a while                root   something green takes hold of their feet
   pull   things drift towards it                                 ward   the blade turns blows aside while it swings */
const TOOTH = new T.ConeGeometry(.24, 1, 5).translate(0, .5, 0).toNonIndexed(), GHOST = new T.MeshBasicMaterial({ color: DREGS.echo, transparent: true, opacity: .32, depthWrite: false }); TOOTH.computeVertexNormals();
const HUE = { stone: mat(0x9a7568), rime: mat(0xb9def2), root: mat(0x5f8f3a), tide: mat(0x8fd8e4) };
export class Dregs {
  constructor(scene, G, fx, snd, hero, golems, foes, jolt) { Object.assign(this, { scene, G, fx, snd, hero, golems, foes, jolt, teeth: [], echoes: [], out: null, now: 0, falls: [], bites: 0, last: null, ghosts: {} }); this.pool = Array.from({ length: 16 }, () => { const o = new T.Mesh(TOOTH, HUE.stone); o.castShadow = true; o.visible = false; scene.add(o); return o; }); }
  /** How fast time goes for a foe. */
  pace(g) { return g.slow > 0 ? g.slowTo : 1; }
  /** Something small done to a foe that never throws it about. */
  nip(g, dmg, post, push = 0, from = this.hero.pos) { if (g.state === 'dead') return; this.G.at = g.pos.clone().setY(g.pos.y + 1.1 * Math.min(g.s, 1.6)); g.hit({ dmg, post, push, side: 0, stop: 0, quiet: 1 }, from, 1, this.G); }
  touch(d, g, p, m) {
    const { fx, snd, hero } = this, col = DREGS[d], big = g.s > 1.5; if (d === 'ember') { g.burn = 2.6; fx.burst('sparks', p, 8, 3, .09, .7, [col, 0xffd23f]); }
    else if (d === 'rime') { g.slow = big ? 1.6 : 2.2; g.slowTo = big ? .7 : .5; fx.burst('puffs', p, 5, 1.4, .13, .7, [0xe6f6ff, col]); snd.play('chill'); }
    else if (d === 'root') { g.slow = big ? .7 : 1.2; g.slowTo = big ? .5 : .12; if (!big) this.spike(g.pos, 3, 'root', .45); }
    else if (d === 'tide') { if (!g.boss) g.push.add(g.pos.clone().sub(hero.pos).setY(0).normalize().multiplyScalar(big ? 1.5 : 6)); fx.burst('puffs', p, 9, 3, .12, .5, [0xe6fbff, col]); snd.play('chill'); }
    else if (d === 'glow') { if (!(g.dazed > this.now)) { g.dazed = this.now + 4; g.slow = big ? .5 : .8; g.slowTo = .15; fx.burst('sparks', p, 14, 4, .09, .4, [0xffffff, col]); snd.play('chill'); } }
    else if (d === 'sting') { this.falls.push({ g, t: .3, n: 6, bee: 1 }); snd.play('buzz'); }
    else if (d === 'tick') { g.slow = big ? .35 : .7; g.slowTo = .04; snd.play('clink'); fx.burst('flies', p, 6, .4, .07, .7, [col, 0xffffff]); }
    else if (d === 'star') { this.falls.push({ g, t: .42, n: 3 }); }
    else if (d === 'spark') { const o = this.golems().filter(o => o !== g && o.state !== 'dead' && o.pos.distanceTo(g.pos) < 5 + o.r).sort((a, b) => a.pos.distanceTo(g.pos) - b.pos.distanceTo(g.pos))[0]; fx.burst('sparks', p, 6, 5, .06, .25, [col]); if (o) { const q = o.pos.clone(); q.y += 1.1; for (let i = 0; i <= 7; i++) fx.burst('sparks', p.clone().lerp(q, i / 7).add(V(rnd(-.15, .15), rnd(-.15, .15), rnd(-.15, .15))), 1, .3, .07, .22, [col, 0xffffff]); this.nip(o, 1.1, 1.6, 2, g.pos); snd.play('zap'); } }
    else if (d === 'thirst' && m !== this.drunk) { this.drunk = m; if (++this.bites % 3 === 0 && hero.hp > 0 && hero.hp < hero.max) hero.hp++; const to = hero.pos.clone(); to.y += 1.2; for (let i = 1; i <= 5; i++) fx.burst('flies', p.clone().lerp(to, i / 6), 1, .3, .06, .6, [col]); }
  }
  /** The moment the weight goes. */
  swing(m, h) { this.drunk = null; if (m.ring && !m.land) this.toll(h, m); if (m.gust) this.blow = { h, m }; /* the air follows the blade, it does not go before it */ if (m.teeth && !m.land) this.row(h, m); }
  land(m, h) { if (m.teeth) this.row(h, m); if (m.ring || m.dreg === 'toll' && m.slam) this.toll(h, m); }
  /** Teeth in a line ahead of him, one after another. */
  row(h, m) { const f = V(Math.sin(h.face), 0, Math.cos(h.face)), k = m.dreg in HUE ? m.dreg : 'stone', hit = new Set(); for (let i = 0; i < m.teeth; i++) this.teeth.push({ wait: .05 + i * .055, p: h.pos.clone().addScaledVector(f, 2.2 + i * .85).add(V(rnd(-.2, .2), 0, rnd(-.2, .2))), n: 1, k, tall: .55 + i * .09, hit, dmg: k === 'root' ? .8 : 1.5, dreg: m.dreg }); }
  spike(p, n, k, tall) { for (let i = 0; i < n; i++) { const a = i / n * 6.28 + rnd(1); this.teeth.push({ wait: i * .03, p: V(p.x + Math.sin(a) * .35, p.y, p.z + Math.cos(a) * .35), k, tall, hit: null }); } }
  gust(h, m) {
    const { fx, G } = this, f = V(Math.sin(h.face), 0, Math.cos(h.face)); this.snd.play('gust'); for (let i = 0; i < 7; i++) { const a = h.face + rnd(-.7, .7), p = h.pos.clone().add(V(Math.sin(a) * 1.8, h.y + rnd(.2, 1.2), Math.cos(a) * 1.8)); fx.puffs.add(p, V(Math.sin(a) * 8, rnd(.2, .8), Math.cos(a) * 8), rnd(.06, .13), rnd(.25, .45), 0xffe9cf); }
    const ahead = (p, r) => { const d = p.clone().sub(h.pos).setY(0), l = d.length(); return l < r && (Math.abs(m.cut.spin || 0) > 1 || Math.abs(angDiff(h.face, Math.atan2(d.x, d.z))) < .8); };
    for (const g of this.golems()) if (g.small && g.state !== 'dead' && ahead(g.pos, 6)) this.nip(g, .4, 1.4, 9, h.pos); for (const b of G.cleaver.loose) if (!b.held && !b.dead && b.bulk < 1.5 && ahead(b.g.position, 6.5) && !b.axis) { G.cleaver.unblock(b); b.still = false; b.v = f.clone().multiplyScalar(6).setY(3.5); b.w = V(f.z, 0, -f.x).multiplyScalar(4); b.hits = 0; }
    G.mow((x, z) => ahead(V(x, h.pos.y, z), 4.5));
  }
  toll(h, m) { this.snd.play('hum'); const p = h.pos.clone(); this.fx.ring(p, 6, DREGS.toll); for (const g of this.golems()) if (g.state !== 'dead' && g.state !== 'asleep' && g.pos.distanceTo(p) < 6 + g.r && !h.hits?.has(g)) this.nip(g, .3, g.small ? 4 : 2.5); }
  pull(h, m) { const col = DREGS.pull; let n = 0; for (const g of this.golems()) { if (g.state === 'dead' || g.state === 'asleep') continue; const d = h.pos.clone().sub(g.pos).setY(0), l = d.length(); if (l > 8.5 || l < 2.6) continue; n++; g.push.copy(d.normalize()).multiplyScalar(Math.min((l - 2.2 - (g.small ? 0 : g.r)) * 6, 26) * (g.small ? 1 : .35)); for (let i = 0; i < 4; i++) this.fx.burst('flies', g.pos.clone().lerp(h.pos, i / 5).add(V(0, 1, 0)), 1, .4, .06, .6, [col]); } this.snd.play('hum'); }
  sand(h) { const p = h.pos.clone(); p.y += h.y + .5; this.fx.burst('puffs', p, 9, 2.2, .2, .55, [0xffd9a8, 0xf7cfa4, 0xffe9cf]); }
  /** Let go of the thing. It flies out, turning, and comes back to his hand. */
  cast(h, m) {
    const o = forge(h.arm), g = new T.Group(); o.position.y = -h.len * .55; g.add(o); this.scene.add(g); h.away = true; this.out = { g, m, t: 0, T: .4 + m.cast.far * .035, from: h.pos.clone().add(V(0, h.y + 1.15, 0)), face: h.face, w: 0, sent: false, len: h.len, last: null, ask: { face: h.face, y: 1, cuts: new Set(), hits: new Set(), pos: h.pos, boost: h.boost, state: 'swing' } }; this.snd.play('great'); }
  fly(dt) {
    const k = this.out, h = this.hero; if (!k) return; if (!h.away) { this.scene.remove(k.g); this.out = null; return; } k.t += dt * (h.state === 'swing' ? 1 : 1.8); const u = clamp(k.t / k.T), c = k.m.cast, f = V(Math.sin(k.face), 0, Math.cos(k.face)), w = V(f.z, 0, -f.x), home = h.pos.clone().add(V(0, h.y + 1.15, 0)), base = u < .5 ? k.from : k.from.clone().lerp(home, smooth((u - .5) * 2)), p = base.clone().addScaledVector(f, Math.sin(u * Math.PI) * c.far).addScaledVector(w, Math.sin(u * TAU2) * c.bow * c.far * .5); p.y = Math.max(p.y, height(p.x, p.z) + .8);
    if (u > .5 && !k.back) { k.back = true; k.ask.hits = new Set(); k.ask.cuts = new Set(); if (k.m.dreg === 'gust') this.snd.play('gust'); } k.w += dt * 21; k.g.position.copy(p); k.g.rotation.set(Math.PI / 2 - .75, k.face, k.w, 'YXZ'); k.g.updateMatrixWorld(true);
    const a = V(0, -k.len * .5, 0).applyMatrix4(k.g.matrixWorld), b = V(0, k.len * .5, 0).applyMatrix4(k.g.matrixWorld); if (k.last) this.G.edge(a, b, k.last, k.m, k.ask, true); k.last = b; if (Math.floor(k.w / 6.28) !== k.n) { k.n = Math.floor(k.w / 6.28); this.snd.play('whip', 1); }
    for (const g of this.foes()) if (!k.ask.hits.has(g) && g.state !== 'dead' && Math.hypot(g.pos.x - p.x, g.pos.z - p.z) < g.r + k.len * .5 && p.y < g.pos.y + 3.2 * g.s && p.y > g.pos.y - .5) { k.ask.hits.add(g); this.G.at = p.clone(); const from = k.m.pull && k.back ? p.clone().add(g.pos.clone().sub(h.pos).setY(0).normalize().multiplyScalar(3)) : h.pos; if (g.hit({ ...k.m, push: k.m.pull && k.back ? 12 : k.m.push }, from, k.ask.boost, this.G)) this.G.impact(p.clone(), k.m, g, k.ask.boost); } // an anchor brings them back with it
    if (u >= 1) { this.scene.remove(k.g); this.out = null; h.away = false; h.sqv = -3.5; this.snd.play('set'); this.snd.play('clink'); this.fx.burst('sparks', home, 4, 3, .06, .2, [0xfff3b0]); }
  }
  /** Remember where the blade has been, to do it again. */
  record(h, m, t, live) { let e = this.last; if (!e || e.m !== m || e.id !== h.hits) { const k = this.ghosts[h.arm] ??= []; let g = k.find(o => !o.userData.busy); if (!g) { g = forge(h.arm); g.traverse(o => { if (o.isMesh) { o.material = GHOST; o.castShadow = false; } }); g.matrixAutoUpdate = false; k.push(g); this.scene.add(g); } e = this.last = { m, id: h.hits, g, t: -.36, at: t, i: 0, l: [], face: h.face, hits: new Set(), pos: h.pos.clone(), dt: 0 }; e.g.scale.setScalar(1); this.echoes.push(e); g.visible = false; g.userData.busy = true; } e.l.push({ t: t - e.at, live, x: h.sword.matrixWorld.clone() }); }
  replay(dt) { this.echoes = this.echoes.filter(e => { e.t += dt; if (e.t < 0) return true; while (e.i < e.l.length && e.l[e.i].t <= e.t) { const q = e.l[e.i++]; e.g.visible = true; e.g.matrix.copy(q.x); e.g.matrixWorldNeedsUpdate = true; if (!q.live) continue; const len = this.hero.len, a = V(0, .3, 0).applyMatrix4(q.x), b = V(0, len, 0).applyMatrix4(q.x);
      for (const g of this.golems()) if (!e.hits.has(g) && g.state !== 'dead') for (let i = 0; i <= 1; i += .25) { const p = a.clone().lerp(b, i); if (Math.hypot(p.x - g.pos.x, p.z - g.pos.z) < g.r + .25 && p.y < g.pos.y + 3.2 * g.s) { e.hits.add(g); this.nip(g, e.m.dmg * .4, e.m.post * .4, 2, e.pos); this.fx.burst('sparks', p, 7, 4, .07, .3, [DREGS.echo]); this.snd.play('chop'); break; } } }
      if (e.i === 1 || (e.i && !e.sung)) { e.sung = true; this.snd.play('whip', 1); } if (e.i < e.l.length || e.t < .05) return true; e.g.visible = false; e.g.userData.busy = false; return false; }); }
  update(dt) { if (this.blow) { const { h, m } = this.blow; if (h.mv !== m || h.state !== 'swing') this.blow = null; else if (h.t >= m.live[1] - .03) { this.blow = null; this.gust(h, m); } }
   
    this.now += dt; this.fly(dt); this.replay(dt); this.falls = this.falls.filter(f => { if ((f.t -= dt) > 0) return true; if (f.g.state === 'dead') return false; const p = f.g.pos.clone().add(V(rnd(-.4, .4), 1.3 * Math.min(f.g.s, 1.8), rnd(-.4, .4))); for (let i = 0; i < (f.bee ? 0 : 6); i++) this.fx.burst('sparks', p.clone().add(V(i * .16, i * .5, 0)), 1, .3, .08, .3, [DREGS.star, 0xffffff]); this.nip(f.g, f.bee ? .4 : .7, f.bee ? .3 : .6); if (f.bee) this.fx.burst('flies', p, 3, 1.2, .07, .5, [DREGS.sting, 0x2a2430]); else this.snd.play('zap'); f.t = f.bee ? .3 : .16; return --f.n > 0; });
    this.teeth = this.teeth.filter(k => { k.wait -= dt; if (k.wait > 0) return true; if (!k.o) { k.o = this.pool.find(o => !o.visible); if (!k.o || wet(k.p)) return false; k.o.visible = true; k.o.material = HUE[k.k]; k.t = 0; k.p.y = height(k.p.x, k.p.z) - .06; k.o.position.copy(k.p); k.o.rotation.set(rnd(-.25, .25), rnd(6), rnd(-.25, .25)); this.G.dust(k.p, 2); if (k.hit) this.snd.play(k.k === 'rime' ? 'chill' : 'chop'); if (k.hit) for (const g of this.golems()) if (!k.hit.has(g) && g.state !== 'dead' && Math.hypot(g.pos.x - k.p.x, g.pos.z - k.p.z) < g.r + .45) { k.hit.add(g); this.nip(g, k.dmg, 1.8, 3); if (k.dreg !== 'stone') this.touch(k.dreg, g, k.p.clone().add(V(0, .6, 0)), {}); } }
      k.t += dt; const s = k.t < .1 ? k.t / .1 : clamp(1 - (k.t - .75) / .3); k.o.scale.set(.6 + .4 * s, Math.max(.01, k.tall * s), .6 + .4 * s); if (k.t < 1.05) return true; k.o.visible = false; return false; });
    for (const g of this.golems()) { if (g.slow > 0) { g.slow -= dt; if (Math.random() < dt * 7) this.fx.burst('flies', g.pos.clone().add(V(rnd(-.4, .4), rnd(.3, 1.8) * Math.min(g.s, 1.8), rnd(-.4, .4))), 1, .3, .06, .8, [g.slowTo < .3 ? DREGS.root : DREGS.rime]); }
      if (g.burn > 0 && g.state !== 'dead') { const was = Math.ceil(g.burn / .5); g.burn -= dt; if (Math.random() < dt * 16) this.fx.burst('sparks', g.pos.clone().add(V(rnd(-.35, .35) * g.s, rnd(.4, 1.7) * g.s, rnd(-.35, .35) * g.s)), 1, 1.4, .08, .6, [DREGS.ember, 0xffd23f]); if (Math.ceil(g.burn / .5) !== was) { g.hp -= .45; g.flash = Math.max(g.flash, .4); if (g.hp <= 0) { this.G.at = g.pos.clone().add(V(0, 1, 0)); g.die(this.G); } } } }
  }
}
const TAU2 = Math.PI * 2;

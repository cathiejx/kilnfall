import * as T from 'three';
import { V, mat, mesh, soft, weld, clamp, lerp, smooth, damp, spring, angDiff, rnd, elbow, stretch } from '../util.js';
import { height, footing, collide, wide, decks, waters, POND, attend } from '../land.js';
/* WHAT HE WEARS ON HIS BACK AND FEET. Four ways of being in the air and five of being on the ground (or on the wall, or on the water).
   All of it works on speed rather than on place: every item keeps its own velocity in `s`, eases it with a spring, and hands it to the hero, so nothing ever jerks and everything runs into everything else. */
const TAU = Math.PI * 2, G0 = 25, THIGH = .49, SHIN = .49, UP = V(0, 1, 0);
const pal = {}, M = (c, o) => pal[c + (o ? 'd' : '')] ??= mat(c, o), D = c => M(c, { side: T.DoubleSide });
const RED = 0xc8453c, CORAL = 0xe8705a, SUN = 0xffb45e, BONE = 0xfff0d9, GOLD = 0xd0a04a, WOOD = 0x8a5a3c, IRON = 0x4a5a72, PALE = 0xc9c4da, TEAL = 0x2f9c8f, GLAZE = 0x54d0c0, INK = 0x2c2838, STONE = 0x8a7f98, MOSS = 0x6f8a3a, PINK = 0xf08a9a;
const cyl = (a, b, h, n = 7) => new T.CylinderGeometry(a, b, h, n), ball = (r, n = 1) => new T.IcosahedronGeometry(r, n), box = (x, y, z) => new T.BoxGeometry(x, y, z);
const group = (p, x = 0, y = 0, z = 0) => { const o = new T.Group(); o.position.set(x, y, z); p?.add(o); return o; };
/** A flat piece of cloth or a leaf, cut out along these points. */
const sheet = (p, m, z, ...pts) => { const o = mesh(new T.ShapeGeometry(new T.Shape(pts.map(q => new T.Vector2(...q)))), m, 0, 0, z, p); return o; };
/** A rod between two points of a sheet. */
const rod = (p, m, a, b, r = .025, z = 0) => { const o = mesh(cyl(r * .7, r, 1, 5), m, 0, 0, 0, p); stretch(o, V(a[0], a[1], z), V(b[0], b[1], z)); return o; };

/* ---- helpers for moving ---- */
const wish = inp => { const l = Math.hypot(inp.x, inp.z); return { x: inp.x, z: inp.z, l: Math.min(1, l), on: l > .15, a: Math.atan2(inp.x, inp.z) }; };
const LOOSE = ['move', 'swing', 'guard', 'kick'], diving = h => h.state === 'swing' && !!h.mv.dive;
/** Lean the body away from the pose he would have: the same spring that moves him there carries it, so it comes and goes softly. pose = [spin, lean, roll, lift, crouch, twist, head yaw, head pitch, head roll, forward, curl]. */
const bear = (h, dt, off) => { if (h.state === 'move' && !h.somer) for (const i in off) h.pv[i] += 81 * off[i] * dt; };
/** What a wall leaves of a speed. */
const bump = (h, dt, x, z) => { const n = h.wall; if (n && h.wallT > .158 - dt) { const d = x * n.x + z * n.z; if (d < 0) return [x - n.x * d, z - n.z * d, true]; } return [x, z, false]; };
/** Hand a speed over the ground to the hero, in a way that he keeps it when the item lets go. */
const go = (h, x, z) => { h.vel.x = x; h.vel.z = z; h.go.x = Math.max(0, x * Math.sin(h.face) + z * Math.cos(h.face)); h.go.v = 0; };
/** After a flight the speed is not lost at a stroke. */
const coast = (h, s, dt) => { if (!s.keep) return; if (h.y < .02 || h.state !== 'move') { s.keep = 0; return; } s.keep = Math.max(0, s.keep - 7 * dt); const l = Math.hypot(h.vel.x, h.vel.z); if (l > .5 && l < s.keep) { h.vel.x *= s.keep / l; h.vel.z *= s.keep / l; h.go.x = s.keep; h.go.v = 0; } };
/** Drift through the air towards where he is pointed, on a slow spring. */
const drift = (h, s, dt, x, z, w) => { spring(s.vx, x, w, dt); spring(s.vz, z, w, dt); const [a, b, hit] = bump(h, dt, s.vx.x, s.vz.x); if (hit) { s.vx.x = a; s.vz.x = b; s.vx.v = s.vz.v = 0; } if (h.state === 'move') go(h, s.vx.x, s.vz.x); };
const begin = (h, s) => { s.vx = { x: h.vel.x, v: 0 }; s.vz = { x: h.vel.z, v: 0 }; };
const alt = h => h.pos.y + h.y, busyBack = h => !!h.worn?.back?.s.on;
const at = (h, x, y, z) => { const c = Math.cos(h.face), q = Math.sin(h.face); return V(h.pos.x + x * c + z * q, alt(h) + y, h.pos.z - x * q + z * c); };
const now = (s, g, k, every) => { const n = 'n' + k; if (s[n] > g.now) return false; s[n] = g.now + every; return true; };
const Q = new T.Quaternion(), Q2 = new T.Quaternion(), E = new T.Euler(), v1 = V(), v2 = V();
/** Something on his back that has to stay upright whatever he does: the turn that undoes his, leaning towards (x, z) of the world. */
const upright = (o, x, z, out) => { o.parent.getWorldQuaternion(Q).invert(); v1.set(x, 1, z).normalize(); return out.copy(Q).multiply(Q2.setFromUnitVectors(UP, v1)); };
/** Everybody near a place is thrown away from it. */
const fling = (h, g, p, r, dmg, push, post) => { h.hits ??= new Set(); let any = false; for (const o of [...g.near]) { if (o.state === 'dead') continue; const dx = o.pos.x - p.x, dz = o.pos.z - p.z, d = Math.hypot(dx, dz); if (d > r + (o.r || .5) * .6 || Math.abs(o.pos.y - p.y) > 2.4) continue; const m = { dmg, post, push, side: 0, stop: .05, heavy: 1, crush: 1 }; g.at = V(o.pos.x, o.pos.y + 1, o.pos.z); g.plane = { n: V(rnd(-.3, .3), 1, rnd(-.3, .3)).normalize(), dir: V(dx / (d || 1), .3, dz / (d || 1)).normalize() }; if (o.hit(m, p, 1, g)) { g.impact(g.at, m, o); any = true; } } return any; };

/* ==================== ON HIS BACK ==================== */
/* sailcloth wings. Speed is height and height is speed: nose down and he gathers it, let go and it lifts him, pull back and he climbs until it is spent */
const wings = { slot: 'back',
  build() {
    const g = group(); mesh(box(.44, .13, .1), M(WOOD), 0, .16, .02, g); mesh(box(.13, .5, .09), M(WOOD), 0, 0, .02, g); mesh(ball(.1), M(GOLD), 0, .16, -.05, g); weld(g);
    g.userData.w = [1, -1].map(k => {
      const a = group(g, k * .17, .18, -.02); a.scale.x = k; const i = group(a), L = .82; // the arm
      sheet(i, D(CORAL), 0, [0, 0], [L * .5, .02], [L * .5, -.8], [.24, -.74], [0, -.58]); sheet(i, D(BONE), 0, [L * .5, .02], [L, 0], [L, -.98], [L * .74, -.82], [L * .5, -.8]);
      rod(i, M(WOOD), [0, 0], [L, 0], .05); rod(i, M(WOOD), [.05, 0], [L * .5, -.8], .026, -.01); weld(i);
      const o = group(a, L, 0, -.03); // the hand
      sheet(o, D(CORAL), 0, [0, 0], [.5, .07], [.44, -1], [.2, -.84], [0, -.98]); sheet(o, D(BONE), 0, [.5, .07], [.98, -.06], [.84, -.86], [.62, -.78], [.44, -1]); sheet(o, D(SUN), 0, [.98, -.06], [1.5, -.42], [1.26, -.54], [1.1, -.52], [.84, -.86]);
      rod(o, M(WOOD), [0, 0], [.5, .07], .045); rod(o, M(WOOD), [.5, .07], [1.5, -.42], .034); rod(o, M(WOOD), [.03, 0], [.44, -1], .024, -.01); rod(o, M(WOOD), [.5, .05], [.84, -.86], .024, -.01); mesh(ball(.07, 0), M(GOLD), 0, 0, 0, o); weld(o); return { a, i, o }; });
    fold(g, 0, 0, 0, 0); return g; },
  step(h, dt, inp, s, g) {
    const w = wish(inp), can = inp.hop && h.state === 'move' && !h.load && h.y > (s.on ? .1 : .5) && !h.somer;
    if (can && !s.on && h.vy < 1) { const l = Math.hypot(h.vel.x, h.vel.z); s.on = true; s.v = Math.max(5, Math.hypot(l, h.vy)); s.a = l > 1.5 ? Math.atan2(h.vel.x, h.vel.z) : h.face; s.p = { x: Math.atan2(h.vy, Math.max(1.5, l)), v: 0 }; s.r = { x: 0, v: 0 }; s.lift = 0; s.out = h.vy; s.beat = 1; g.sound('great'); g.dust(at(h, 0, 0, 0), 3); }
    if (!can || !s.on) { if (s.on) { s.on = false; s.keep = Math.min(17, s.v * Math.cos(s.p.x)); } coast(h, s, dt); return; }
    h.soaring = true; const f = w.x * Math.sin(s.a) + w.z * Math.cos(s.a), side = w.x * Math.cos(s.a) - w.z * Math.sin(s.a), pull = w.on && f < -.35;
    let to = pull ? .95 * clamp((s.v - 4.5) / 4) : inp.sprint ? -.95 : -.13 + clamp((s.v - 11.5) * .075, 0, .55); to -= clamp((6.5 - s.v) / 3) * .55; to = Math.max(to, -1.15 * clamp((h.y - .8) / 5)); s.dive = damp(s.dive || 0, to < -.5 ? 1 : 0, 5, dt); s.pull = damp(s.pull || 0, pull && s.v > 6 ? 1 : 0, 5, dt);
    spring(s.p, to, 4.6, dt); if (h.y < 3 && s.p.x < 0) s.p.x = damp(s.p.x, Math.max(s.p.x, -.3 * h.y), 12, dt); // it flattens out over the ground by itself
    const turn = !w.on ? 0 : pull && s.v > 7.5 ? side * 1.2 : clamp(angDiff(s.a, w.a) * 1.4, -1, 1); spring(s.r, turn * lerp(2, 1.45, clamp(s.v / 20)), 5, dt); s.a += s.r.x * dt;
    s.v = clamp(s.v + (-14 * Math.sin(s.p.x) - .0185 * s.v * s.v * (1 + Math.abs(s.r.x) * .22)) * dt, 3, 21);
    s.lift = clamp(s.lift + clamp(h.vy - s.out, -.5, 1.2), -1, 9) * Math.exp(-1.2 * dt); // whatever else has pushed him up since: warm air
    let c = s.v * Math.cos(s.p.x), x = Math.sin(s.a) * c, z = Math.cos(s.a) * c; const [a, b, hit] = bump(h, dt, x, z); if (hit) { const l = Math.hypot(a, b); if (l > .8) s.a += angDiff(s.a, Math.atan2(a, b)) * Math.min(1, 14 * dt); s.v = Math.max(3, Math.hypot(l, s.v * Math.sin(s.p.x))); x = a; z = b; }
    s.out = s.v * Math.sin(s.p.x) + s.lift; h.vy = s.out + G0 * dt; h.face = s.a; go(h, x, z); h.yaw.v = s.r.x * 2.4; h.peak = alt(h);
    bear(h, dt, { 1: -1.02 + clamp(s.p.x, -.9, .9) * .45, 5: .18, 6: -.18, 9: .05 });
    s.beat = Math.max(0, s.beat - dt * 1.8); if ((s.pull > .5 || s.lift > 3) && s.beat <= 0 && now(s, g, 'f', .75)) { s.beat = 1; g.sound('swing'); }
    if (s.v > 14 && Math.random() < dt * 26) { const k = Math.random() < .5 ? 1 : -1; g.mote(at(h, k * 2.1, 1.1, -.4), BONE, 1); } if (s.v > 13 && now(s, g, 'w', .5)) g.sound('whip');
  },
  draw(o, h, s, dt) { s.k = damp(s.k || 0, s.on ? 1 : 0, s.on ? 9 : 6, dt); o.rotation.x = -.42 * smooth(s.k); const c = h.clock; fold(o, s.k, (s.beat || 0) > 0 ? Math.sin(s.beat * TAU) * .5 * Math.min(1, s.beat * 3) : 0, (s.dive || 0) * s.k, Math.sin(c * 11) * .02 * s.k + clamp((s.r?.x || 0) * .1, -.2, .2) * s.k, Math.sin(c * 1.6) * .03); } };
/** k: 0 folded to 1 spread. beat: how far they are up. */
function fold(g, k, beat, dive, bank, idle = 0) { const e = smooth(clamp(k)); g.userData.w.forEach(({ a, i, o }, j) => { a.rotation.set(0, (j ? -1 : 1) * (.12 + beat * 1.1) * e, (j ? -1 : 1) * (lerp(1.05, .1 - dive * .28, e) + idle)); i.scale.y = lerp(.42, 1, e); o.rotation.set(0, -(beat * .7 + .1) * e, lerp(-2.45, -.12 - dive * .4 + bank * (j ? -1 : 1), e)); o.scale.y = lerp(.5, 1, e); o.scale.x = lerp(.86, 1, e); }); }

/* a mended balloon on a string. It lifts him, not very fast, and it does not care for swords */
const balloon = { slot: 'back',
  build() {
    const g = group(); mesh(cyl(.1, .13, .22), M(WOOD), 0, -.02, 0, g); mesh(new T.TorusGeometry(.12, .035, 4, 9).rotateX(Math.PI / 2), M(GOLD), 0, .1, 0, g); weld(g); const u = group(g, 0, .1, 0), line = mesh(cyl(.018, .018, 1, 4), M(BONE), 0, .5, 0, u), b = group(u, 0, 1, 0), full = group(b), rag = group(b);
    for (let i = 0; i < 8; i++) { const q = new T.SphereGeometry(.68, 2, 9, i * TAU / 8, TAU / 8).scale(1, 1.12, 1), p = q.attributes.position; for (let j = 0; j < p.count; j++) if (p.getY(j) < 0) { const t = -p.getY(j) / .76; p.setX(j, p.getX(j) * (1 - t * t * .25)); p.setZ(j, p.getZ(j) * (1 - t * t * .25)); p.setY(j, p.getY(j) * 1.16); } soft(q, M(i % 2 ? RED : SUN), 0, .9, 0, full).geometry.computeVertexNormals(); }
    mesh(cyl(.05, .12, .13, 6), M(RED), 0, .02, 0, full); mesh(box(.26, .24, .05), M(BONE), .02, 1, .665, full); mesh(box(.26, .24, .05), M(TEAL), -.05, 1.02, -.665, full); mesh(cyl(.13, .02, .08, 8), M(GOLD), 0, 1.68, 0, full); weld(full);
    for (let i = 0; i < 5; i++) { const o = sheet(rag, D(i % 2 ? RED : SUN), 0, [-.05, 0], [.05, 0], [.12, .2], [.03, .34 + i % 2 * .1], [-.09, .22]); o.rotation.set(.7, i * TAU / 5, 0, 'YXZ'); } rag.visible = false; g.userData = { u, line, b, full, rag }; hangBalloon(g, .5, .62); return g; },
  step(h, dt, inp, s, g) {
    s.air ??= 1; s.flat = Math.max(0, (s.flat || 0) - dt); if (s.flat > 0) s.air = 0; else if (h.y < .02 || h.state === 'climb') s.air = Math.min(1, s.air + dt * 1.1); const w = wish(inp), ok = LOOSE.includes(h.state);
    if (h.state === 'swing' && h.mv.heavy && h.t > .12 && s.flat <= 0 && (s.size?.x || 0) > .62) return burst(h, s, g);
    const can = inp.hop && ok && !diving(h) && s.flat <= 0 && h.y > .15 && (s.on || (h.vy < 2.6 && s.air > .1)); if (can && !s.on) { begin(h, s); s.on = true; s.up = 0; g.sound('spring'); } if (!can) { s.low = 0; if (s.on) { s.on = false; s.keep = Math.hypot(s.vx.x, s.vz.x); } coast(h, s, dt); return; }
    s.air = Math.max(0, s.air - dt / 9); s.up = Math.min(1, s.up + dt * 5); h.soaring = true; const to = lerp(-2.6, 2.7, smooth(clamp(s.air * 5))) + Math.sin(s.t * 2.5) * .75; h.vy = damp(h.vy, to, 3.6 * s.up, dt) + G0 * dt * s.up; drift(h, s, dt, w.x * 5.2, w.z * 5.2, 2.2); h.peak = alt(h); s.low = damp(s.low || 0, .85, 2.5, dt); h.mantle = Math.max(h.mantle, Math.min(s.low, h.y * .4)); // drawn a little lower than he is, so that the balloon is in the picture
   
    bear(h, dt, { 1: .1, 2: Math.sin(s.t * 1.7) * .13, 10: .12, 7: .2 }); if (s.air < .25 && Math.random() < dt * 9) { g.puff(at(h, 0, 2.6, -.5), 1); if (now(s, g, 'q', .5)) g.sound('squeak'); }
  },
  draw(o, h, s, dt) {
    const u = o.userData, z = s.size ??= { x: .3, v: 0 }, gone = s.flat > 0; if (gone) { z.x = damp(z.x, 0, 30, dt); z.v = 0; } else { z.v += ((s.on ? .66 + .28 * Math.min(1, (s.air ?? 1) * 3) : .5 * (.3 + .7 * (s.air ?? 1))) - z.x) * 90 * dt; z.v *= Math.exp(-9 * dt); z.x += z.v * dt; } // it wobbles as it fills
    s.lx = damp(s.lx || 0, -h.vel.x * .055, 3.2, dt); s.lz = damp(s.lz || 0, -h.vel.z * .055, 3.2, dt); const c = h.clock; upright(u.u, s.lx + Math.sin(c * 1.3) * .07, s.lz + Math.cos(c * 1.1) * .07, u.u.quaternion); u.full.visible = !gone; u.rag.visible = gone; if (gone) { u.rag.rotation.set(2.4 + Math.sin(c * 17) * .2, c * 3, 0); u.rag.scale.setScalar(1.3); } hangBalloon(o, z.x, gone ? .5 : lerp(.42, .66, clamp(z.x * 1.6 - .6)), z.v); } };
const hangBalloon = (o, size, l, v = 0) => { const u = o.userData; u.line.scale.y = l; u.line.position.y = l / 2; u.b.position.y = l; u.full.scale.set(size * (1 - clamp(v * .05, -.15, .15)), size * (1 + clamp(v * .07, -.2, .2)), size * (1 - clamp(v * .05, -.15, .15))); };
function burst(h, s, g) { s.on = false; s.low = 0; s.flat = 2.4; s.air = 0; const p = at(h, 0, 2.7, -.4); g.sound('pot'); g.sound('crack'); g.sound('boom'); g.sound('squeak'); g.burst(p, 22, [RED, SUN, BONE]); g.puff(p, 9); for (let i = 0; i < 8; i++) g.spark(p); g.ringAt(V(h.pos.x, alt(h), h.pos.z), 3.4, CORAL); g.quake(.22); g.punch(4); h.sqv = 7; if (!diving(h) && h.y > .05) h.vy = Math.max(h.vy, 6.5); fling(h, g, h.pos.clone().setY(alt(h)), 3, .5, 9, 1.5); }

/* a parasol. He comes down like a seed, rides the warm air, and a twirl carries him sideways */
const parasol = { slot: 'back',
  build() {
    const g = group(), u = group(g), top = group(u, 0, .95, 0), can = group(top); mesh(cyl(.028, .034, 1.5, 6), M(WOOD), 0, .2, 0, u); mesh(new T.TorusGeometry(.09, .03, 5, 8, Math.PI).rotateZ(Math.PI), M(GOLD), .09, -.55, 0, u); weld(u);
    const N = 10, R = 1.3, P = (i, r) => V(Math.sin(i / N * TAU) * r, 0, Math.cos(i / N * TAU) * r), pos = [[], []]; for (let i = 0; i < N; i++) { const a = P(i, R).setY(-.5), b = P(i + 1, R).setY(-.5), m = P(i + .5, R * .93).setY(-.42), c = P(i, R * .55).setY(-.13), d = P(i + 1, R * .55).setY(-.13), t = V(0, .06, 0); for (const f of [[t, c, d], [c, a, m], [c, m, d], [d, m, b]]) for (const v of f) pos[i % 2].push(v.x, v.y, v.z); }
    pos.forEach((l, i) => { const q = new T.BufferGeometry(); q.setAttribute('position', new T.Float32BufferAttribute(l, 3)); mesh(q, D(i ? BONE : TEAL), 0, 0, 0, can); }); for (let i = 0; i < N; i++) { const b = mesh(ball(.05, 0), M(GOLD), 0, 0, 0, can); b.position.copy(P(i, R)).setY(-.52); } mesh(new T.ConeGeometry(.06, .22, 6), M(GOLD), 0, .14, 0, can); weld(can); g.userData = { u, top, can }; unfurl(g, 0, 0); return g; },
  step(h, dt, inp, s, g) {
    const w = wish(inp), can = inp.hop && LOOSE.includes(h.state) && !diving(h) && h.y > (s.on ? .06 : .5) && (s.on || h.vy < 1.5); if (can && !s.on) { begin(h, s); s.on = true; s.up = 0; g.sound('swing'); g.puff(at(h, 0, 2.8, 0), 3); } if (!can) { if (s.on) { s.on = false; s.keep = Math.hypot(s.vx.x, s.vz.x); } s.rate = damp(s.rate || 0, 0, 5, dt); coast(h, s, dt); return; }
    h.soaring = true; s.up = Math.min(1, s.up + dt * 4); const sink = -1.9 + Math.sin(s.t * 2.1) * .35; if (h.vy < sink) h.vy = damp(h.vy, sink, 7 * s.up, dt) + G0 * dt * s.up; else h.vy += 17 * dt * clamp((4 - h.vy) / 4);
    const twist = w.on ? angDiff(s.last ?? w.a, w.a) : 0; if (w.on && (!s.was || Math.abs(twist) > .9)) { s.last = w.a; s.gust = 1; s.spin = w.x * Math.cos(h.face) - w.z * Math.sin(h.face) >= 0 ? 1 : -1; g.sound('whip'); g.puff(at(h, 0, 2.6, 0).add(V(-w.x * 1.2, 0, -w.z * 1.2)), 4); } s.was = w.on; s.gust = Math.max(0, (s.gust || 0) - dt * 1.4); // each new push is a twirl, and a twirl is a shove
    const v = 6.6 + 3.4 * smooth(s.gust); drift(h, s, dt, w.x * v, w.z * v, 3.6); s.rate = damp(s.rate || 0, (w.on ? 5 + 15 * s.gust : 1.2) * (s.spin || 1), 5, dt); h.peak = alt(h); const c = Math.cos(h.face), q = Math.sin(h.face), sx = s.vx.x * c - s.vz.x * q; bear(h, dt, { 1: -.02, 2: clamp(-sx * .035, -.3, .3), 7: .12 });
  },
  draw(o, h, s, dt) { s.k = damp(s.k || 0, s.on ? 1 : 0, s.on ? 11 : 8, dt); s.ang = (s.ang || 0) + (s.rate || 0) * dt; s.lx = damp(s.lx || 0, h.vel.x * .045, 6, dt); s.lz = damp(s.lz || 0, h.vel.z * .045, 6, dt); unfurl(o, s.k, s.ang, s); } };
const furled = new T.Quaternion().setFromEuler(E.set(0, 0, -.5)), Q3 = new T.Quaternion();
function unfurl(g, k, ang, s) { const { u, top, can } = g.userData, e = smooth(clamp(k)); if (s) { upright(u, s.lx, s.lz, Q3); u.quaternion.copy(furled).slerp(Q3, e); } else u.quaternion.copy(furled); u.position.set(0, lerp(-.02, .86, e), lerp(0, .3, e)); can.scale.set(lerp(.1, 1, e), lerp(1.75, 1, e), lerp(.1, 1, e)); can.rotation.y = ang; top.position.y = lerp(.8, .95, e); }

/* a beetle, alive, that has taken a liking to him. It is strong but not patient: it flies in hops, four of them, and then wants the ground */
const beetle = { slot: 'back',
  build() {
    const g = group(), b = group(g); g.scale.setScalar(1.15); mesh(ball(.27).scale(.95, 1.25, .62), M(INK), 0, 0, 0, b); for (const k of [-1, 1]) for (const [y, a] of [[.16, .5], [-.02, .1], [-.2, -.4]]) { const l = mesh(cyl(.028, .038, .3, 5), M(INK), k * .3, y + a * .1, .08, b); l.rotation.set(.5, 0, k * (-1.35 + a * .5)); const f = mesh(cyl(.02, .03, .22, 5), M(GOLD), k * .43, y + a * .22, .2, b); f.rotation.x = 1.35; } mesh(ball(.2).scale(1.25, .6, .8), M(TEAL), 0, .33, -.03, b); weld(b);
    const head = group(g, 0, .44, -.01); mesh(ball(.15).scale(1.15, .85, .95), M(INK), 0, .05, 0, head); for (const k of [-1, 1]) { mesh(ball(.068), M(SUN), k * .12, .1, -.06, head); mesh(ball(.032, 0), M(INK), k * .14, .115, -.115, head); } mesh(new T.ConeGeometry(.05, .24, 5), M(GOLD), 0, .22, .04, head).rotation.x = .35; weld(head);
    const feel = [1, -1].map(k => { const a = group(head, k * .07, .14, 0); const l = mesh(cyl(.012, .018, .26, 4), M(INK), k * .05, .12, 0, a); l.rotation.z = -k * .4; mesh(ball(.036, 0), M(SUN), k * .11, .25, 0, a); weld(a); return a; });
    const half = k => { const q = new T.SphereGeometry(.33, 5, 7, k > 0 ? 0 : Math.PI / 2, Math.PI / 2).scale(1, 1.32, 1); return q; };
    const shell = [1, -1].map(k => { const a = group(g, k * .02, .25, -.1), m = mesh(half(k), M(GLAZE), 0, -.3, 0, a); m.rotation.y = Math.PI; m.material = D(GLAZE); for (const [x, y, z, r] of [[.17, -.17, -.23, .062], [.2, -.42, -.19, .055]]) mesh(ball(r).scale(1, 1, .5), M(GOLD), k * x, y, z, a); weld(a); return a; });
    const gauze = [1, -1].map(k => { const a = group(g, k * .08, .2, -.1); a.scale.x = k; sheet(a, D(BONE), 0, [0, .04], [.4, .2], [.95, .16], [1.08, 0], [.85, -.16], [.3, -.12]); sheet(a, D(SUN), .01, [.02, -.02], [.42, -.1], [.76, -.28], [.62, -.42], [.26, -.34]); weld(a); a.visible = false; return a; }); g.userData = { head, feel, shell, gauze, b }; return g; },
  step(h, dt, inp, s, g) {
    s.left ??= 4; if (h.y < .02 || h.state === 'climb' || h.state === 'ride') { s.left = Math.min(4, s.left + dt * 9); } const w = wish(inp), can = inp.hop && LOOSE.includes(h.state) && !diving(h) && h.y > (s.on ? .05 : .25) && (s.on || h.vy < 3.4); if (can && !s.on) { begin(h, s); s.on = true; s.q = 9; s.up = 0; } if (!can) { if (s.on) { s.on = false; s.keep = Math.hypot(s.vx.x, s.vz.x); } coast(h, s, dt); return; }
    s.up = Math.min(1, s.up + dt * 8); s.q += dt; if (s.q > .74 && s.left >= 1) { s.left -= 1; s.q = 0; s.far = w.on; g.sound('buzz'); g.sound('whip'); g.puff(at(h, 0, .5, -.5), 3); h.sqv = 3; }
    const hop = s.q < .46, tired = !hop && s.left < 1; s.tired = tired; s.go = hop; const v = hop ? 11.5 : tired ? 4 : 3.2; drift(h, s, dt, w.x * v, w.z * v, hop ? 11 : 5); const to = hop ? w.on ? 4.4 : 7 : tired ? -4.2 : -.5; h.vy = damp(h.vy, to, (hop ? 11 : tired ? 3.5 : 6) * s.up, dt) + G0 * dt * s.up; if (tired && now(s, g, 'b', .7)) g.sound('squeak'); if (h.vy > -5) h.peak = alt(h);
    const c = Math.cos(h.face), q = Math.sin(h.face), f = s.vx.x * q + s.vz.x * c, l = s.vx.x * c - s.vz.x * q; bear(h, dt, { 1: -clamp(f * .045, -.45, .45), 2: clamp(-l * .035, -.35, .35), 10: .18, 4: .04 });
  },
  draw(o, h, s, dt) { const u = o.userData, c = h.clock, on = !!s.on, k = s.k = damp(s.k || 0, on ? 1 : (c * .21 % 1 > .94 ? .25 : 0), 16, dt), t = s.tired ? .35 : 1, beat = Math.sin(c * (s.go ? 74 : s.tired ? 26 : 52)); u.shell.forEach((a, i) => a.rotation.set(-k * .75 * t, 0, (i ? -1 : 1) * k * 1.0)); u.gauze.forEach((a, i) => { a.visible = k > .4; a.rotation.set(-.3, (i ? -1 : 1) * (.55 + beat * .75 * (s.tired ? .6 : 1)), (i ? -1 : 1) * .25); a.scale.set(i ? -1 : 1, 1, 1).multiplyScalar(clamp(k * 1.6 - .5, .01, 1)); }); s.nod = damp(s.nod || 0, s.tired ? .7 : on ? -.25 : 0, 8, dt); u.head.rotation.set(s.nod, Math.sin(c * .8) * Math.sin(c * .37) * .7 * (1 - k), Math.sin(c * 1.9) * .06); u.feel.forEach((a, i) => a.rotation.set(Math.sin(c * 3.1 + i * 2) * .2 + s.nod, 0, Math.sin(c * 2.3 + i) * .18)); o.position.y = .3 + (on ? Math.sin(c * 40) * .012 : Math.sin(c * 1.7) * .006); } };

/* ==================== ON HIS FEET ==================== */
/** Thick soles: he stands so much higher. */
const tall = (h, n) => { if (h.state !== 'climb' && h.state !== 'ride' && h.mantle < .02) h.mantle = Math.min(h.mantle, -n); };
const landed = (h, s) => { const was = s.high; s.high = h.y > .02; return was && !s.high; };
/* iron runners. He never stops at once and never turns at once, and there is no top to how good that feels (there is: 15 metres a second) */
const skates = { slot: 'feet',
  build() { const g = group(); for (const z of [-.12, .2]) mesh(box(.09, .1, .08), M(IRON), 0, -.12, z, g); mesh(box(.07, .07, .74), M(PALE), 0, -.17, .1, g); const c = mesh(new T.TorusGeometry(.12, .035, 5, 9, Math.PI * 1.25).rotateY(-Math.PI / 2), M(PALE), 0, -.055, .47, g); c.rotation.x = .75; mesh(ball(.055, 0), M(GOLD), 0, .06, .5, g); mesh(box(.37, .07, .58), M(RED), 0, -.075, .09, g); mesh(box(.36, .1, .13), M(RED), 0, .06, .02, g); mesh(box(.1, .06, .15), M(GOLD), 0, .115, .02, g); return weld(g); },
  step(h, dt, inp, s, g) {
    tall(h, .15); const w = wish(inp), up = h.y > .02, st = h.state, hit = landed(h, s), kicked = h.vy > (s.vy ?? 0) + 3; s.vy = h.vy; s.edge = Math.max(0, (s.edge || 0) - dt * 4);
    if (busyBack(h) || (st !== 'move' && st !== 'swing')) { s.live = false; return; } const now_ = Math.hypot(h.vel.x, h.vel.z); if (!s.live) { if (st === 'swing') return; s.live = true; s.v = now_; s.a = now_ > .5 ? Math.atan2(h.vel.x, h.vel.z) : h.face; s.r = { x: 0, v: 0 }; s.ph = h.phase; } else if (kicked && up && now_ > 1) { s.v = Math.max(now_, Math.min(s.v, 15)); s.a = Math.atan2(h.vel.x, h.vel.z); s.r.x = 0; }
    { const [x, z, b] = bump(h, dt, Math.sin(s.a) * s.v, Math.cos(s.a) * s.v); if (b) { const l = Math.hypot(x, z); if (l > .6) s.a += angDiff(s.a, Math.atan2(x, z)) * Math.min(1, 18 * dt); s.v = damp(s.v, l, 22, dt); } }
    const most = (inp.sprint ? 15 : 9) * h.kit.gait * (1 - (h.load || 0) * .35), turn = w.on ? angDiff(s.a, w.a) : 0; let carve = 0;
    if (up) { if (w.on) { s.a += clamp(turn * 1.6, -1, 1) * lerp(3, .9, clamp(s.v / 12)) * dt; if (s.v < 5) s.v = damp(s.v, 5, 3, dt); } s.r.x = damp(s.r.x, 0, 4, dt); }
    else if (st === 'move') {
      const f = lerp(7, 2, clamp(s.v / 13)); if (w.on && Math.abs(turn) > 2.05 && s.v > 2.6) { s.v -= 17 * dt; spring(s.r, 0, 9, dt); carve = 1; } // both heels dug in
      else if (w.on) { spring(s.r, clamp(turn * 4.2, -f, f), 9, dt); if (s.v < most) s.v += lerp(8.5, 2.1, clamp(s.v / most)) * Math.max(.1, Math.cos(turn)) * w.l * dt; else s.v = damp(s.v, most, .45, dt); s.v -= Math.abs(s.r.x) * s.v * .05 * dt; carve = clamp((Math.abs(s.r.x) * s.v - 9) / 12); } else { spring(s.r, 0, 6, dt); s.v = Math.max(0, s.v - (1.1 + s.v * .13) * dt); }
      if (!h.deck && (s.v > .8 || w.on)) { const q = Math.sin(s.a) * .4, c = Math.cos(s.a) * .4, k = clamp((height(h.pos.x + q, h.pos.z + c) - height(h.pos.x - q, h.pos.z - c)) / .8, -.7, .7); s.v -= (k > 0 ? 5 : 12) * k * dt; } s.v = clamp(s.v, 0, 18.5); s.a += s.r.x * dt; if (hit && s.v > 7) { s.edge = 1; for (let i = 0; i < 6; i++) g.spark(at(h, rnd(-.3, .3), .08, .1)); }
    }
    const x = Math.sin(s.a) * s.v, z = Math.cos(s.a) * s.v; if (st === 'swing') { if (!up) s.v = Math.max(0, s.v - 3.2 * dt); if (!diving(h)) { h.vel.x += x * .75; h.vel.z += z * .75; } return; } if (!w.on && s.v < .25) { s.live = false; return; }
    h.face = s.a; go(h, x, z); h.go.x = s.v; h.yaw.x = 0; h.yaw.v = s.r.x * 2.2; if (up) return;
    const fast = clamp((s.v - 3) / 6); bear(h, dt, { 1: -.16 * fast + (carve === 1 ? .4 : 0), 4: .1 * fast + carve * .1, 5: .1 * fast });
    // the stride: long slow pushes, however fast he goes. The engine adds its own idea of a step each time, so that is taken off first
    if (s.v > 2.5) { const k0 = clamp(s.v / 4.7), q = h.q, A = lerp(lerp(.2, .43, k0), .47, q), duty = lerp(lerp(.66, .4, k0), .27, q), inc = dt * s.v * duty / (2 * A), was = Math.floor(s.ph * 2); s.ph += dt * (w.on && s.v < most * .97 ? 1.15 : .42); h.phase = s.ph - inc; if (Math.floor(s.ph * 2) !== was) { s.ph += inc; if (w.on && s.v < most) { g.sound('whip'); g.spark(at(h, 0, .06, -.4)); } } } else s.ph = h.phase;
    if (carve > .15) { s.edge = 1; const k = s.r.x > 0 ? 1 : -1; if (Math.random() < dt * 100 * carve) g.spark(at(h, rnd(-.35, .35) - k * .2, .06, rnd(-.2, .3))); if (Math.random() < dt * 22 * carve) g.dust(at(h, -k * .3, .05, -.2), 1); if (now(s, g, 'c', .3)) g.sound('whip'); } if (s.v > 6 && !h.deck) g.groove(at(h, .1, 0, -.1));
  },
  draw(o, h, s) { o.position.y = 0; o.rotation.z = clamp((s.r?.x || 0) * -.08, -.25, .25); } };

/* lily shoes: wherever he treads on water a leaf opens under him. Land from high up with the jump key held and they throw him back into the air, like a skipping stone */
const floorUnder = { x: 0, z: 0, w: 2, d: 2, top: -99 }, pads = Array.from({ length: 22 }, () => ({ t: 9, x: 0, z: 0, y: 0, a: 0, s: 1 })), JO = new T.Object3D(); let leaves = null, buds = null, nextPad = 0, side = 1;
/** How high the water stands here, if there is any. */
const water = (x, z) => { let w = -99; if (Math.hypot(x - POND.x, z - POND.z) < POND.r) w = POND.water; for (const q of waters) if (!q.ice && q.top > w && Math.hypot(x - q.x, z - q.z) < q.r + .25) w = q.top; return w > height(x, z) ? w : -99; };
const floats = (scene, dt) => { if (!leaves) { const l = new T.CircleGeometry(.62, 12, .35, TAU - .7).rotateX(-Math.PI / 2), b = weld((() => { const g = group(); for (let i = 0; i < 6; i++) { const c = mesh(new T.ConeGeometry(.055, .2, 4), M(PINK), Math.sin(i * TAU / 6) * .07, .09, Math.cos(i * TAU / 6) * .07, g); c.rotation.set(Math.cos(i * TAU / 6) * .6, 0, -Math.sin(i * TAU / 6) * .6); } return g; })()).children[0].geometry; leaves = new T.InstancedMesh(l, D(0x4fa35a), pads.length); buds = new T.InstancedMesh(b, M(PINK), pads.length); for (const m of [leaves, buds]) { m.frustumCulled = false; m.receiveShadow = true; } }
  if (leaves.parent !== scene) scene.add(leaves, buds); let any = false; pads.forEach((p, i) => { p.t += dt; const k = p.t < .3 ? 1 + Math.sin(p.t / .3 * Math.PI) * .22 - (1 - p.t / .3) ** 2 : 1 - smooth(clamp((p.t - 1.5) / .7)); if (k > .001) any = true; JO.position.set(p.x, p.y - .015 + i * .0012 - (1 - clamp(p.t * 4)) * .05, p.z); JO.rotation.y = p.a; JO.scale.setScalar(Math.max(.0001, k * p.s)); JO.updateMatrix(); leaves.setMatrixAt(i, JO.matrix); JO.translateZ(-.3 * p.s * k); if (i % 3) JO.scale.setScalar(.0001); JO.updateMatrix(); buds.setMatrixAt(i, JO.matrix); }); leaves.visible = buds.visible = any; leaves.instanceMatrix.needsUpdate = buds.instanceMatrix.needsUpdate = true; };
const lay = (x, z, y, s = 1) => Object.assign(pads[nextPad = (nextPad + 1) % pads.length], { t: 0, x, z, y, a: rnd(TAU), s: s * rnd(.88, 1.15) });
const lilies = { slot: 'feet',
  build(k) { const g = group(); mesh(cyl(.33, .27, .05, 10).scale(.86, 1, 1.12), M(0x4fa35a), 0, -.085, .1, g); mesh(cyl(.25, .3, .13, 8).scale(.8, 1, 1.15), M(0x3a8450), 0, .0, .06, g); for (let i = 0; i < 6; i++) { const a = i * TAU / 6, c = mesh(new T.ConeGeometry(.055, .2, 4), M(PINK), k * .12 + Math.sin(a) * .075, .17, .22 + Math.cos(a) * .075, g); c.rotation.set(Math.cos(a) * .75, 0, -Math.sin(a) * .75); } mesh(ball(.055, 0), M(SUN), k * .12, .18, .22, g); return weld(g); },
  step(h, dt, inp, s, g) {
    if (!s.in) { s.in = true; decks.push(floorUnder); attend(V(h.pos.x + 900, 0, h.pos.z)); attend(h.pos); } // (the land only looks up what is near him now and then)
    const w = water(h.pos.x, h.pos.z), a = alt(h), hit = landed(h, s); floorUnder.x = h.pos.x; floorUnder.z = h.pos.z; floorUnder.top = w > -90 && a > w - .4 ? w + .05 : -99; s.wet = w > -90 && Math.abs(h.pos.y - w) < .3;
    if (w > -90 && a <= w - .34 && h.state !== 'ride') { if (h.y < .05) h.y = .05; h.vy = Math.max(h.vy, 3) + G0 * dt; } // they will not go under: up he comes, like a cork
    if (!s.wet || h.y > .05) return; const near = pads.reduce((m, p) => p.t < 1.4 ? Math.min(m, Math.hypot(p.x - h.pos.x, p.z - h.pos.z)) : m, 9), sp = Math.hypot(h.vel.x, h.vel.z), c = Math.cos(h.face), q = Math.sin(h.face);
    if (near > (sp > 2 ? .62 : .42)) { side = -side; const k = sp > 2 ? .2 * side : 0; lay(h.pos.x + c * k + h.vel.x * .05, h.pos.z - q * k + h.vel.z * .05, w + .05, sp > 2 ? .8 : 1.15); if (sp > 2) { g.sound('pad'); g.dust(V(h.pos.x, w - .02, h.pos.z), sp > 6 ? 4 : 2); } } if (sp < 1) for (const p of pads) if (p.t > .3 && p.t < 1.5 && Math.hypot(p.x - h.pos.x, p.z - h.pos.z) < .5) p.t = .31;
    if (hit) { g.dust(V(h.pos.x, w - .02, h.pos.z), 8); g.ringAt(V(h.pos.x, w, h.pos.z), 2.4, 0xc4ece2); { const p = pads.find(p => p.t < 2 && Math.hypot(p.x - h.pos.x, p.z - h.pos.z) < .6); if (p) p.t = .01, p.s = 1.45; else lay(h.pos.x, h.pos.z, w + .05, 1.45); } if (inp.hop && h.state === 'move' && h.fallen > .9) { h.y = .04; h.vy = 7.6; h.sqv = 6; h.air2 = true; s.high = true; g.sound('spring'); g.sound('jump'); } }
  },
  off(h, s) { const i = decks.indexOf(floorUnder); if (i >= 0) decks.splice(i, 1); floorUnder.top = -99; s.in = false; pads.forEach(p => p.t = Math.max(p.t, 9)); if (leaves) leaves.visible = buds.visible = false; },
  draw(o, h, s, dt, k) { if (k > 0) floats(h.root.parent, dt); } };

/* gecko shoes: a wall is only a floor that stands up. Run at it and he runs up it; lean along it and he runs round; jump and he kicks off */
const geckos = { slot: 'feet',
  build(k) { const g = group(); mesh(box(.38, .21, .5), M(TEAL), 0, .01, .04, g); mesh(ball(.21).scale(1, .72, .95), M(TEAL), 0, .03, .3, g); mesh(box(.34, .05, .46), M(SUN), 0, -.08, .06, g); for (const [x, z] of [[-.2, .32], [-.08, .48], [.08, .48], [.2, .32]]) mesh(ball(.068).scale(1, .6, 1), M(SUN), x, -.06, z, g); for (const e of [-1, 1]) { mesh(ball(.075), M(BONE), e * .12, .2, .3, g); mesh(ball(.036, 0), M(INK), e * .14, .22, .36, g); } let p = V(0, 0, -.2); for (const [y, z, r] of [[.03, -.34, .075], [.12, -.44, .055], [.22, -.44, .035]]) { const q = V(0, y, z), m = mesh(cyl(r * .7, r, 1, 5), M(TEAL), 0, 0, 0, g); stretch(m, p, q); p = q; } return weld(g); },
  step(h, dt, inp, s, g) {
    const w = wish(inp); s.lean = damp(s.lean || 0, 0, 3, dt); if (h.load || busyBack(h)) return; let S = null, n = null;
    if (h.state === 'climb' && !h.mount && h.hold && !h.hold.golem && !h.hold.titan && !(inp.guard)) { S = h.hold; n = h.wall; }
    else if (h.state === 'move' && h.grip <= 0 && h.wall && h.wallT > .158 - dt * 2 && w.on && fit(h.wall.s, alt(h)) && w.x * h.wall.x + w.z * h.wall.z < -.55 * w.l) { s.lean += dt * 5; if (h.y > .12 || s.lean > (inp.sprint ? .12 : .5)) { S = h.wall.s; n = h.wall; } } if (!S || !fit(S, alt(h), .7)) return;
    s.lean = 0; let b = Math.atan2(n.x, n.z), a = Math.max(alt(h), h.pos.y + .12), up = clamp(Math.max(h.vy, Math.hypot(h.vel.x, h.vel.z) * .8), 3, 9), along = 0, wait = 0, out = .42; const f0 = angDiff(inp.yaw, b + Math.PI), first = a; h.face = b + Math.PI; g.sound('pad'); g.dust(at(h, 0, .3, .3), 4); h.sqv = -3; s.wall = { b, a, th: 0, R: wide(S, a), S, slope: 0 }; s.c ??= 0;
    h.hitch({ pose: 'hang', step(h, dt) {
      const w = wish(inp_(h)), base = inp_(h).yaw + f0, top = S.top ?? 99, last = S.cap ? top - 1.5 : top; wait -= dt; if (!(top > a - .4) || S.loose || h.hp <= 0) { h.gone = V(Math.sin(b) * 3, 0, Math.cos(b) * 3); h.vy = 2; return false; }
      const into = w.x * Math.sin(base) + w.z * Math.cos(base), across = -(w.x * Math.cos(base) - w.z * Math.sin(base)), v = inp_(h).sprint ? 10 : 7; up = damp(up, w.on ? into * v * .83 : -.25, w.on ? 7 : 9, dt); along = damp(along, w.on ? across * v : 0, 7, dt);
      let R = Math.max(.3, wide(S, a + .3)); const was = b; b += along / (R + .25) * dt; a += up * dt; if (S.cap || up < 1.5 || !w.on) a = Math.min(a, Math.max(last - .95, first)); if (S.base !== undefined) { if (a < S.base + .1) { h.gone = V(Math.sin(b) * 2, 0, Math.cos(b) * 2); return false; } } if (S.top === undefined) a = Math.min(a, first + 16);
      R = Math.max(.3, wide(S, a + .3)); const slope = clamp((wide(S, a + .7) - wide(S, a)) / .7, -1.2, .5), x = Math.sin(b), z = Math.cos(b), p = V(S.x + x * (R + .42), a, S.z + z * (R + .42)), q = p.clone(), o = collide(q, .34, a);
      if (o && o.s !== S && Math.hypot(q.x - p.x, q.z - p.z) > .04) { if (wait <= 0 && fit(o.s, a)) { S = o.s; b = Math.atan2(o.x, o.z); wait = .3; along *= .6; g.sound('pad'); s.wall.S = S; return true; } b = was; along = 0; if (o.top < a + .9 && up > 0) a += dt * 2; } // round the corner and on to the next wall
      const sp = Math.hypot(up, along); if (sp > .5) s.wall.th += angDiff(s.wall.th, Math.atan2(along, up)) * (1 - Math.exp(-10 * dt)); Object.assign(s.wall, { b, a, R: Math.max(.3, wide(S, a)), slope, sp, up }); const c = Math.floor(s.c * 2); s.c += sp * dt * .36; if (Math.floor(s.c * 2) !== c && sp > 1) { g.sound('pad'); g.puff(V(S.x + x * R, a + .1, S.z + z * R), 1); }
      h.face += angDiff(h.face, b + Math.PI) * (1 - Math.exp(-14 * dt)); h.vy = 0; h.vel.set(Math.sin(h.face) * sp, 0, Math.cos(h.face) * sp); h.gone = V(x * 7.5, 0, z * 7.5); out = damp(out, S.cap || last - a > 2.2 ? 1.2 : .45, 7, dt); const gx = S.x + x * (R + out) - h.vel.x * dt, gz = S.z + z * (R + out) - h.vel.z * dt; /* his middle is out in the air, and so is the camera */ h.place(lerp(h.pos.x, gx, 1 - Math.exp(-26 * dt)), a, lerp(h.pos.z, gz, 1 - Math.exp(-26 * dt))); h.peak = a;
      if (!S.cap && a > last - .9 && up > 1.5) { h.gone = V(-x * 4.6, 0, -z * 4.6); h.face = b + Math.PI; h.vy = Math.sqrt(2 * G0 * Math.max(.75, last - a + .35)); h.vault = .5; g.sound('jump'); return false; } // over the lip
      if (h.y <= .05 && up <= 0 && a <= h.pos.y + .06) { h.gone = V(x * 1.5 + Math.cos(b) * along * .7, 0, z * 1.5 - Math.sin(b) * along * .7); return false; } bear2(h, dt, { 1: -.42 * clamp(sp / 6), 5: .18, 6: -.18, 4: sp < 1 ? .22 : .06, 7: .15 }); return true; },
      slash(h, pick, g) { h.unhitch(true); h.face = b; h.vy = 7; h.start('airThrust', b, g); h.thrust = true; g.sound('jump'); return true; }, end(h) { h.vel.y = 0; } });
  },
  draw(o, h, s, dt, k) {
    o.scale.set(1, 1, 1); if (k < 0 || !s.wall) return; const on = h.state === 'ride' && h.riding?.pose === 'hang' && !h.riding.rope && s.wall.S; s.tilt = damp(s.tilt || 0, on ? 1 : 0, on ? 13 : 9, dt); if (s.tilt < .01 && !on) { s.wall = null; return; } const W = s.wall, e = smooth(clamp(s.tilt)), R = h.root, n = v1.set(Math.sin(W.b), -W.slope, Math.cos(W.b)).normalize(), side = V(Math.cos(W.b), 0, -Math.sin(W.b)), rise = v2.crossVectors(n, side).normalize(); if (rise.y < 0) rise.negate(); const f = rise.clone().multiplyScalar(Math.cos(W.th)).addScaledVector(side, Math.sin(W.th)).normalize(), x = V().crossVectors(n, f).normalize();
    const mid = V(0, 1.05, 0).add(R.position), hung = s.hung ??= V(); if (on) hung.set(W.S.x + Math.sin(W.b) * W.R, W.a + .2 - Math.min(clamp(W.up || 0, 0, 9) * .1, h.y * .3), W.S.z + Math.cos(W.b) * W.R).addScaledVector(n, 1.05).sub(mid); Q.setFromRotationMatrix(new T.Matrix4().makeBasis(x, n, f)); R.quaternion.slerp(Q, e); R.position.copy(mid).addScaledVector(hung, e).sub(V(0, 1.05, 0).applyQuaternion(R.quaternion)); if (on) h.vel.set(0, 0, 0); /* his feet against the wall and his head out in the air; he turns about his middle */
    const sp = W.sp || 0, run = clamp(sp / 3); for (const l of h.legs) { const u = (s.c + (l.s > 0 ? 0 : .5)) % 1, g = u < .42, z = g ? lerp(.5, -.5, u / .42) : lerp(-.5, .5, smooth((u - .42) / .58)), y = g ? 0 : Math.sin((u - .42) / .58 * Math.PI) * .34, t = V(l.s * .23, .1 + y * run, lerp(l.s * .2, z, run)); t.lerp(l.foot.position, 1 - e); elbow(l.H, t, THIGH, SHIN, V(l.s * .2, 0, 1), l.K); stretch(l.up, l.H, l.K); stretch(l.lo, l.K, t); l.kn.position.copy(l.K); l.kn.quaternion.copy(l.lo.quaternion); l.foot.position.copy(t); l.foot.rotation.set(lerp(l.foot.rotation.x, run * (g ? 0 : .5), e), l.s * .14, 0, 'YXZ'); } R.updateMatrixWorld(true);
  } };
/** Can he run on this, from height y? Not on what walks about, and not on what is hardly higher than he is. */
const fit = (S, y, by = 1.1) => !!S && !S.loose && !S.titan && !S.golem && S.r >= .28 && (S.top ?? 99) - (S.cap ? 1.5 : 0) - y > by && !(S.base !== undefined && y < S.base);
const inp_ = h => h.lastInp ?? { x: 0, z: 0, yaw: 0 }, bear2 = (h, dt, off) => { for (const i in off) h.pv[i] += 81 * off[i] * dt; };
{ const step = geckos.step; geckos.step = (h, dt, inp, s, g) => { h.lastInp = inp; step(h, dt, inp, s, g); }; }

/* feathers at his ankles: three more leaps when there is nothing left to leap from. One feather is spent with each */
const feathers = { slot: 'feet', leaps: 3,
  build(k) { const g = group(); mesh(cyl(.19, .2, .1, 8), M(GOLD), 0, .1, -.04, g); mesh(box(.34, .05, .5), M(WOOD), 0, -.085, .08, g); mesh(box(.35, .09, .1), M(GOLD), 0, .05, .16, g); weld(g); const w = group(g, k * .23, .14, -.06); w.scale.setScalar(1.1); w.userData.f = [0, 1, 2].map(i => { const f = group(w), l = .66 - i * .1; mesh(ball(.5).scale(l, .16, .1), M(i === 1 ? SUN : BONE), -l / 2, 0, k * .03 * i, f); mesh(ball(.5).scale(.17, .15, .11), M(i === 1 ? RED : SUN), -l + .07, 0, k * .03 * i, f); weld(f); return f; }); w.rotation.y = -Math.PI / 2 - k * .8; g.userData.w = w; plume(g, 3, 0); return g; },
  step(h, dt, inp, s, g) {
    if (h.state === 'climb' || h.state === 'ride') h.more = h.leaps; const m = h.more ?? 0; s.n ??= m; if (m < s.n && h.y > .02) { const i = h.leaps - m; s.flap = 1; h.vy = 8.6; g.puff(at(h, .25, .05, -.1), 5); g.puff(at(h, -.25, .05, -.1), 5); g.burst(at(h, 0, .15, 0), 7, [BONE, BONE, SUN]); g.sound('whip'); g.sound('spring'); if (i === h.leaps) for (let k = 0; k < 9; k++) g.mote(at(h, rnd(-.5, .5), rnd(0, .5), rnd(-.5, .5)), SUN, 1); } if (m > s.n) s.flap = .6; s.n = m; s.flap = Math.max(0, (s.flap || 0) - dt * 2.2); if (h.y > .3 && h.vy < -9 && h.state === 'move') h.vy += 7 * dt; // and he falls a little softer
  },
  draw(o, h, s, dt, k) { plume(o, h.more ?? 3, (s.flap || 0) * Math.sin((s.flap || 0) * 22) + (h.y > .1 ? .25 : 0) + Math.sin(h.clock * 2 + k) * .05); } };
function plume(g, n, flap) { g.userData.w.userData.f.forEach((f, i) => { f.rotation.z = -(.95 - i * .42) - flap * .8; const s = i < Math.ceil(n * 3 / Math.max(3, n)) && i < n ? 1 : .3; f.scale.setScalar(damp(f.scale.x, s, 12, 1 / 60)); }); }

/* boots cut out of boulders. Nothing moves him that he has not asked to; he falls like a stone, and the ground knows about it */
const boulders = { slot: 'feet', speed: .9, jump: .92,
  build() { const g = group(), q = new T.DodecahedronGeometry(.34, 0).scale(.82, .62, 1.12); mesh(q, M(STONE), 0, -.02, .08, g); mesh(box(.46, .14, .7), M(0x6a607a), 0, -.15, .09, g); mesh(ball(.17, 0).scale(1.15, .8, 1), M(STONE), 0, .0, .37, g); mesh(cyl(.235, .26, .1, 8), M(GOLD), 0, .19, -.02, g); mesh(ball(.15, 0).scale(1.2, .4, 1.1), M(MOSS), .03, .19, .2, g); mesh(ball(.09, 0).scale(1.2, .4, 1), M(MOSS), -.15, .06, .32, g); weld(g); const c = group(g); for (const k of [-1, 1]) { const a = mesh(box(.03, .05, .3), hotStone, k * .265, -.02, .12, c); a.rotation.x = .5; const b = mesh(box(.03, .04, .18), hotStone, k * .262, .0, -.06, c); b.rotation.x = -.8; } weld(c); c.traverse(m => m.castShadow = false); return g; },
  step(h, dt, inp, s, g) {
    tall(h, .14); const st = h.state, up = h.y > .02, hit = landed(h, s); if (st === 'hurt' || st === 'clash' || st === 'broke') { h.vel.multiplyScalar(0); if (st !== 'broke') h.t += dt * .7; } else if (st === 'guard') { const l = Math.hypot(h.vel.x, h.vel.z); if (l > 2) h.vel.multiplyScalar(2 / l); } // nothing pushes him back
    s.glow = damp(s.glow || 0, s.stomp ? 1 : 0, s.stomp ? 14 : 3, dt); if (hit) { const f = h.fallen || 0; if ((f > 1 || s.stomp) && !(st === 'swing' && h.mv.dive)) quake(h, g, f, s.stomp); s.stomp = false; return; }
    if (!up || busyBack(h) || !['move', 'swing', 'guard', 'kick'].includes(st)) { if (!up || st === 'climb' || st === 'ride') s.stomp = false; return; } if (st === 'move' && inp.hop && !h.worn.back && h.y > .7 && h.vy < 1.6 && !s.stomp) { s.stomp = true; s.wind = .13; h.sqv = 4; g.sound('coil'); }
    if (s.stomp && st === 'move') { if (s.wind > 0) { s.wind -= dt; h.vy = damp(h.vy, .6, 14, dt) + G0 * dt; } else h.vy = Math.max(-31, h.vy - 85 * dt); const e = Math.exp(-3 * dt); h.vel.x *= e; h.vel.z *= e; bear(h, dt, s.wind > 0 ? { 1: .2, 4: -.02, 10: .45 } : { 1: -.1, 4: .1 }); if (s.wind <= 0 && Math.random() < dt * 40) g.mote(at(h, rnd(-.3, .3), .2, 0), SUN, 1); } else if (h.vy < 2 && !(st === 'swing' && h.mv.air)) h.vy = Math.max(-31, h.vy - 24 * dt);
  },
  draw(o, h, s) { hotStone.color.setHex(INK).lerp(HOT, clamp(s.glow || 0)); } };
const hotStone = new T.MeshBasicMaterial({ color: INK }), HOT = new T.Color(0xff9a3a);
function quake(h, g, fall, stomp) { const k = clamp((fall - .8) / 7) * .75 + (stomp ? .25 : 0), r = 2.3 + k * 3.6, p = h.pos.clone(); g.sound('boom'); g.sound('step'); if (k > .5) g.sound('crack'); g.quake(.16 + k * .34); g.punch(2 + k * 4); g.ringAt(p, r, SUN); if (k > .35) g.ringAt(p, r * .6, BONE); g.dust(p, 8 + k * 14); if (!h.deck) { g.burst(p, 4 + k * 12 | 0); g.scar(h, 0, 1.4 + k * 1.8); } for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, q = V(p.x + Math.sin(a) * r * .6, 0, p.z + Math.cos(a) * r * .6); q.y = footing(q.x, q.z, p.y + .4) + .1; g.dust(q, 2); } h.sink = .22 + k * .2; h.sqv = -6;
  fling(h, g, p, r, 1 + k * 3.6, 7 + k * 9, 2 + k * 5); g.mow((x, z) => Math.hypot(x - p.x, z - p.z) < r * .5); for (const o of g.cleaver.loose) { if (o.held || o.dead || (o.axis && !o.still) || o.t > o.life || o.bulk > 3) continue; const e = o.g.position.clone().sub(p).setY(0), d = e.length(); if (d > r || Math.abs(o.g.position.y - p.y) > 2) continue; g.cleaver.unblock(o); o.still = false; o.axis = null; e.multiplyScalar(3 / (d || 1)); o.v = e.setY(5 + k * 4 - d * .6); o.w = V(rnd(-3, 3), rnd(-2, 2), rnd(-3, 3)); o.hits = 0; o.t = Math.min(o.t, 1); } }

export default { wings, balloon, parasol, beetle, skates, lilies, geckos, feathers, boulders };

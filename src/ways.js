import { V, clamp, lerp, smooth, rnd } from './util.js';
/* WAYS OF GETTING ABOUT that belong to the world: air that rises, things that throw him up, ropes to slide down. Any land may add to them, and any gear may use them. */
export const drafts = []; // { x, z, r, top, v }: warm air going up at v metres a second as far as the height `top`
export const pads = []; // { x, z, r, top, v, dx?, dz?, on? }: whoever comes down on it is thrown up at v (and along by dx, dz)
export const lines = []; // { a, b }: a rope from a down to b. Jump at it and he hangs on to it
export const uses = []; // { x, z, r, fn(hero, G), y? }: something that can be used with the grab key
/** Called in small steps. */
export function travel(h, dt, g) {
  const alt = h.pos.y + h.y;
  if (h.y > .02 && h.state !== 'ride' && h.state !== 'climb') for (const d of drafts) { const l = Math.hypot(h.pos.x - d.x, h.pos.z - d.z); if (l > d.r || alt > d.top || alt < (d.base ?? -99)) continue; const k = clamp((d.top - alt) / 3) * clamp((d.r - l) / 1.2 + .3), wide = h.soaring ? 1.5 : 1; h.vy += (d.v * wide * k - h.vy) * (1 - Math.exp(-3.2 * dt)) + 25 * dt * k; h.air2 = true; if (Math.random() < dt * 30) g.mote(V(h.pos.x + rnd(-1, 1), alt + rnd(-1, 1), h.pos.z + rnd(-1, 1)), 0xfff0d9); }
  if (h.y < .06 && h.vy <= 0 && ['move', 'swing', 'roll', 'slide', 'guard'].includes(h.state)) for (const p of pads) if (Math.hypot(h.pos.x - p.x, h.pos.z - p.z) < p.r && Math.abs(h.pos.y - p.top) < .35 && !(p.rest > g.now)) { p.rest = g.now + .3; h.y = .08; h.vy = p.v; h.state = 'move'; h.air2 = true; h.sqv = 7; if (p.dx || p.dz) { h.vel.x = p.dx; h.vel.z = p.dz; h.go.x = Math.hypot(p.dx, p.dz); h.face = Math.atan2(p.dx, p.dz); } g.sound('jump'); g.sound('leap'); g.dust(h.pos, 8); p.on?.(h, g); }
  if (h.y > .3 && h.state === 'move' && h.grip <= 0) for (const l of lines) { const ax = l.a.x, az = l.a.z, bx = l.b.x - ax, bz = l.b.z - az, n = bx * bx + bz * bz, u = clamp(((h.pos.x - ax) * bx + (h.pos.z - az) * bz) / n), x = ax + bx * u, z = az + bz * u, y = lerp(l.a.y, l.b.y, u) - (l.sag ?? 0) * 4 * u * (1 - u); if (Math.hypot(h.pos.x - x, h.pos.z - z) > .8 || Math.abs(alt + 2.35 - y) > .9 || u > .97) continue; slide(h, l, u, g); break; }
}
function slide(h, l, u, g) { const d = V().subVectors(l.b, l.a), len = d.length(); let v = 4; g.sound('clink'); h.face = Math.atan2(d.x, d.z);
  h.hitch({ pose: 'hang', step(h, dt) { v = Math.min(17, v + 9 * dt * clamp(.35 - d.y / len, .2, 1)); u += v * dt / len; const x = lerp(l.a.x, l.b.x, u), z = lerp(l.a.z, l.b.z, u), y = lerp(l.a.y, l.b.y, u) - (l.sag ?? 0) * 4 * u * (1 - u); h.place(x, y - 2.35, z); if (Math.random() < dt * 40) g.spark(V(x, y, z)); h.gone = V(d.x / len * v, 0, d.z / len * v); if (u >= .985) { h.vy = 3; return false; } return true; } }); }

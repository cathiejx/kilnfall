import * as T from 'three';
import { V, clamp, smooth, rnd } from './util.js';

/* THE SEAM. There is one, and most of the time there is none. It has a single blow. He draws it back, the colour goes out of everything, and then there is a
   line from one side of the world to the other. For a moment nothing happens. Then the two halves slip, and everything the line went through is in two. */
const TILT = .3, SLIP = .34, HOLD = 1.55, SHUT = 1.8, FAR = 46;
export class Rift {
  constructor(o) { Object.assign(this, o, { t: -1, dim: 0, todo: [] }); this.u = { rift: { value: new T.Vector4(.5, .5, TILT, 0) }, rent: { value: new T.Vector3() } }; } // rift: middle, lean, how far the halves have slipped. rent: how wide it gapes, how bright the line is, how much colour is gone
  open(h) {
    this.t = 0; this.done = false; const f = V(Math.sin(h.face), 0, Math.cos(h.face)); this.f = f; this.r = V(-f.z, 0, f.x); this.at = h.pos.clone(); this.at.y += h.y + 1.15; this.h = h; this.snd.play('rend'); this.jolt(.2, 8, .1);
  }
  /** Which way the plane passes a place, and how high it is there. */
  high(p) { return this.at.y + ((p.x - this.at.x) * this.r.x + (p.z - this.at.z) * this.r.z) * Math.tan(TILT); }
  ahead(p, side = 1.35) { const x = p.x - this.at.x, z = p.z - this.at.z, l = Math.hypot(x, z); return l < FAR && (x * this.f.x + z * this.f.z) > l * Math.cos(side) ? l : 0; }
  part() {
    const { G, snd } = this, n = V(0, Math.cos(TILT), 0).addScaledVector(this.r, -Math.sin(TILT)), dir = this.r.clone().addScaledVector(this.f, .4).normalize(); this.n = n; this.dir = dir; snd.play('boom'); snd.play('cleave'); this.jolt(.5, 12, .05);
    for (const g of this.foes()) if (g.state !== 'dead' && this.ahead(g.pos)) { G.plane = { n: n.clone(), dir: dir.clone() }; G.at = g.pos.clone().setY(clamp(this.high(g.pos), g.pos.y + .5 * g.s, g.pos.y + 2 * g.s)); g.hit({ dmg: g.boss || g.s > 2 ? 40 : 70, post: 40, push: 5, side: 0, heavy: 1, crush: 1, quiet: 1 }, this.h.pos, 1, G); }
    for (const o of this.birds.all) if (!o.gone && this.ahead(o.pos)) G.fell(o, n, dir);
    this.todo = this.props.filter(k => { if (k.arm || k.top - k.y < .8 || k.top < k.y) return false; const l = this.ahead(V(k.x, 0, k.z)), y = this.high(k); if (!l || y < k.y + .3 || y > k.top - .2) return false; k.away = l; return true; }).sort((a, b) => a.away - b.away).slice(0, 22); // nearest first, going outwards
  }
  update(real, now) {
    const h = this.hero, winding = h.state === 'swing' && h.mv.rift && this.t < 0, S = this.u.rift.value, W = this.u.rent.value; this.dim += ((winding || (this.t >= 0 && this.t < HOLD) ? 1 : 0) - this.dim) * (1 - Math.exp(-(winding ? 4 : 7) * real));
    if (this.t >= 0) { const was = this.t; this.t += real; const t = this.t; if (t >= SLIP && !this.done) { this.done = true; this.part(); }
      const go = t < SLIP ? 0 : 1 - (1 - clamp((t - SLIP) / .5)) ** 3, back = smooth(clamp((t - HOLD) / (SHUT - HOLD))) ** 2, o = go * (1 - back); S.w = o * .13; W.x = o * (.036 + Math.sin(t * 9) * .002); W.y = t < SLIP ? clamp(t / .05) : o > 0 ? .9 : clamp(1 - (t - SHUT) / .35);
      if (was < SHUT && t >= SHUT) { this.snd.play('boom'); this.snd.play('hum'); this.jolt(.45, 8, 0); } if (t > SHUT + .4) { this.t = -1; W.x = W.y = S.w = 0; }
      const p = this.at.clone().project(this.cam); S.x = clamp(p.x * .5 + .5, .2, .8); S.y = clamp(p.y * .5 + .5, .2, .75); if (p.z > 1) S.x = S.y = .5; }
    W.z = this.dim; for (let i = 0; i < 2 && this.todo.length; i++) { const k = this.todo.shift(); if (k.top < k.y) continue; const l = this.G.cleaver.cut(k, this.high(k), this.n.clone().add(V(rnd(-.03, .03), 0, rnd(-.03, .03))).normalize(), this.dir.clone(), now) ?? []; for (const o of l) if (o && !o.dead && !o.axis) o.v.addScaledVector(this.dir, 2.5); if (k.leaf !== undefined) this.fx.burst('shards', V(k.x, k.top + 1, k.z), 10, 5, .14, 1.2, [k.leaf, 0xffffff]); }
  }
}
export const RENT = {
  head: 'uniform vec4 rift;uniform vec3 rent;vec2 w;float gash;',
  /* w is the place in the picture to look at from here: each half has moved along the line, and away from it */
  main: `float asp=px.y/px.x;vec2 p=u-rift.xy;p.x*=asp;vec2 L=vec2(cos(rift.z),sin(rift.z)),N=vec2(-L.y,L.x);float sd=dot(p,N),sg=sd<0.?-1.:1.;gash=abs(sd)-rent.x;
      vec2 mv=(L*rift.w+N*rent.x)*sg;mv.x/=asp;w=clamp(u-mv,vec2(.001),vec2(.999));`,
  /* on the one side it is as it was, without its colour. On the other it is night, and everything is the wrong way round */
  tail: `float half2=clamp(rift.w/.1,0.,1.)*step(sd,0.);k=mix(k,(vec3(.62)-k*.62).bgr*vec3(.62,.5,1.1)+vec3(.02,.0,.07),half2);float gy=dot(k,vec3(.3,.55,.15));k=mix(k,vec3(gy)*vec3(.62,.6,.86),rent.z*mix(.82,.12,half2));
      if(gash<0.){vec2 c=floor(u/px/2.);float h=fract(sin(dot(c,vec2(12.99,78.23)))*43758.5);k=vec3(.012,.004,.03)+vec3(.8,.9,1.)*step(.982,h)*(.4+.6*fract(h*91.));}
      k=mix(k,vec3(1.6),rent.y*smoothstep(.007,.0,abs(gash)));`,
};

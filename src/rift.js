import * as T from 'three';
import { V, clamp, smooth, rnd } from './util.js';

/* THE SEAM. There is one, and most of the time there is none. It has a single blow. He draws it back, the colour goes out of everything, and then there is a
   line from one side of the world to the other. For a moment nothing happens. Then the two halves slip, and everything the line went through is in two.
   The halves come together again. The crack does not: it runs from where the blade came down to the edge of the world and up the sky, through whatever is in the way, and it stays. */
const TILT = 1.36, LEAN = .3, SLIP = .34, HOLD = 1.2, SHUT = 1.45, FAR = 46, SIGHT = 150, MANY = 10;
export class Rift {
  constructor(o) { Object.assign(this, o, { t: -1, dim: 0, todo: [] }); this.u = { rift: { value: new T.Vector4(.5, .5, TILT, 0) }, rent: { value: new T.Vector3() }, crackA: { value: Array.from({ length: MANY }, () => new T.Vector4(0, 0, 0, 1)) }, crackB: { value: Array.from({ length: MANY }, () => new T.Vector2()) }, eye: { value: new T.Vector3() }, turn: { value: new T.Matrix3() }, him: { value: new T.Vector3() } }; this.cracks = 0; } // rift: middle, lean, how far the halves have slipped. rent: how wide it gapes, how bright the line is, how much colour is gone
  open(h) {
    this.t = 0; this.done = false; const f = V(Math.sin(h.face), 0, Math.cos(h.face)); this.f = f; this.r = V(-f.z, 0, f.x); this.at = h.pos.clone(); this.at.y += h.y + 1.15; this.h = h; this.snd.play('rend'); this.jolt(.2, 8, .1);
  }
  /** Which way the plane passes a place, and how high it is there. */
  high(p) { return this.at.y + ((p.x - this.at.x) * this.r.x + (p.z - this.at.z) * this.r.z) * Math.tan(LEAN); }
  ahead(p, side = 1.35) { const x = p.x - this.at.x, z = p.z - this.at.z, l = Math.hypot(x, z); const w = x * this.f.x + z * this.f.z; return (l < FAR && w > l * Math.cos(side)) || (l < SIGHT && w > l * .94) ? l : 0; }
  part() {
    const { G, snd } = this, n = V(0, Math.cos(LEAN), 0).addScaledVector(this.r, -Math.sin(LEAN)), dir = this.r.clone().addScaledVector(this.f, .4).normalize(); this.n = n; this.dir = dir; snd.play('boom'); snd.play('cleave'); this.jolt(.5, 12, .05);
    const i = this.cracks++ % MANY; this.u.crackA.value[i].set(this.at.x, this.at.z, this.f.x, this.f.z); this.now = this.u.crackB.value[i].set(this.at.y - 1.15, 1); /* it goes on for ever, and it stays; the eleventh takes the place of the first */
    for (const g of this.foes()) if (!g.titan && g.state !== 'dead' && this.ahead(g.pos)) { G.plane = { n: n.clone(), dir: dir.clone() }; G.at = g.pos.clone().setY(clamp(this.high(g.pos), g.pos.y + .5 * g.s, g.pos.y + 2 * g.s)); g.hit({ dmg: g.boss || g.s > 2 ? 40 : 70, post: 40, push: 5, side: 0, heavy: 1, crush: 1, quiet: 1 }, this.h.pos, 1, G); }
    const hill = this.hill(); if (hill && this.ahead(hill.pos)) hill.sunder(G);
    for (const o of this.birds.all) if (!o.gone && this.ahead(o.pos)) G.fell(o, n, dir);
    this.todo = this.props.filter(k => { if (k.arm || k.top - k.y < .8 || k.top < k.y) return false; const l = this.ahead(V(k.x, 0, k.z)), y = this.high(k); if (!l || y < k.y + .3 || y > k.top - .2) return false; k.away = l; return true; }).sort((a, b) => a.away - b.away).slice(0, 60); // nearest first, going outwards
  }
  update(real, now) {
    const h = this.hero, winding = h.state === 'swing' && h.mv.rift && this.t < 0, S = this.u.rift.value, W = this.u.rent.value; this.dim += ((winding || (this.t >= 0 && this.t < HOLD) ? 1 : 0) - this.dim) * (1 - Math.exp(-(winding ? 4 : 7) * real));
    this.u.eye.value.copy(this.cam.position); this.u.turn.value.setFromMatrix4(this.cam.matrixWorld); this.u.him.value.copy(h.root.position); if (this.now && this.now.y < 400) this.now.y = Math.min(400, this.now.y + real * (30 + this.now.y * 9));
    if (this.t >= 0) { const was = this.t; this.t += real; const t = this.t; if (t >= SLIP && !this.done) { this.done = true; this.part(); }
      const go = t < SLIP ? 0 : 1 - (1 - clamp((t - SLIP) / .5)) ** 3, back = smooth(clamp((t - HOLD) / (SHUT - HOLD))) ** 2, o = go * (1 - back); S.w = o * .13; W.x = o * (.036 + Math.sin(t * 9) * .002); W.y = t < SLIP ? clamp(t / .05) : o > 0 ? .9 : clamp(1 - (t - SHUT) / .35);
      if (was < SHUT && t >= SHUT) { this.snd.play('boom'); this.snd.play('hum'); this.jolt(.45, 8, 0); } if (t > SHUT + .4) { this.t = -1; W.x = W.y = S.w = 0; }
      const p = this.at.clone().project(this.cam); S.x = clamp(p.x * .5 + .5, .2, .8); S.y = clamp(p.y * .5 + .5, .2, .75); if (p.z > 1) S.x = S.y = .5; }
    W.z = this.dim; for (let i = 0; i < 2 && this.todo.length; i++) { const k = this.todo.shift(); if (k.top < k.y) continue; const l = this.G.cleaver.cut(k, this.high(k), this.n.clone().add(V(rnd(-.03, .03), 0, rnd(-.03, .03))).normalize(), this.dir.clone(), now) ?? []; k.back = Infinity; /* and that does not grow again */ for (const o of l) if (o && !o.dead && !o.axis) o.v.addScaledVector(this.dir, 2.5); if (k.leaf !== undefined) this.fx.burst('shards', V(k.x, k.top + 1, k.z), 10, 5, .14, 1.2, [k.leaf, 0xffffff]); }
  }
}
export const RENT = {
  head: `uniform vec4 rift;uniform vec3 rent;vec2 w;float gash;uniform vec4 crackA[${MANY}];uniform vec2 crackB[${MANY}];uniform vec3 eye,him;uniform mat3 turn;
    float rh(float n){return fract(sin(n*78.233+3.7)*43758.5453);}
    float zig(float c){float i=floor(c);return mix(rh(i),rh(i+1.),c-i)*2.-1.;}
    /* m is how far off the thing in the picture is. Whatever stands within the crack is not there any more: one looks through it at somewhere else */
    void crack(inout vec3 k,float m){if(crackB[0].y<=0.)return;vec3 v=turn*vec3((w*2.-1.)*lens,-1.);float A=dot(v.xz,v.xz),B=dot(eye.xz,v.xz),C=dot(eye.xz,eye.xz)-90000.,far=A>1e-5?(-B+sqrt(max(B*B-A*C,0.)))/A:1e4;m=min(m,far);vec3 P=eye+v*m;
      vec3 e=P-him;if(dot(e.xz,e.xz)<1.6&&e.y>.07&&e.y<3.2)return;float px1=m*lens.y*px.y*2.,D=1e4,S=1.;
      for(int i=0;i<${MANY};i++){float L=crackB[i].y;if(L<=0.)break;vec4 a=crackA[i];vec2 q=P.xz-a.xy;float s=dot(q,a.zw);if(s<1.||s>L)continue;float o=dot(q,vec2(-a.w,a.z)),sc=.55+s*.04;if(abs(o)>sc*5.)continue;
        float y=P.y-crackB[i].x,top=20.+s*.78,h=clamp(1.-max(y,0.)/top,0.,1.),c=log(s+3.)*9.+y/sc*.42+float(i)*31.,x=o-(zig(c)*.85+zig(c*2.7+9.)*.3)*sc,wd=(.34+.3*rh(floor(c*1.3)))*sc*pow(h,.6)*smoothstep(1.,3.,s)*smoothstep(L,L*.8,s);
        float j=floor(c*.42),t=fract(c*.42),sd=rh(j+5.)<.5?-1.:1.,b=abs(x-sd*t*2.6*sc-zig(c*3.3)*.22*sc)-wd*.55*(1.-t);b=rh(j+17.)<.62&&t>.03&&h>.02?b:1e4;float d=h>0.?min(abs(x)-max(wd,px1*.45*step(.01,h)),b):1e4;if(d/sc<D/S){D=d;S=sc;}}
      if(D>S*2.5)return;vec3 n=normalize(v);if(D<0.){vec2 g=vec2(atan(n.x,n.z)*70.,n.y*80.),c=floor(g);float q=rh(dot(c,vec2(1.,57.31)));float neb=.5+.5*sin(n.x*7.+sin(n.y*9.+n.z*4.)*2.);k=mix(vec3(.018,.006,.05),vec3(.11,.03,.2),neb*neb)+vec3(.02,.1,.12)*smoothstep(.55,1.,sin(n.y*11.-n.x*5.))+vec3(.85,.92,1.)*step(.955,q)*(.35+.8*rh(q*91.));}
      k=mix(k,vec3(.8,.72,1.25),smoothstep(max(.05*S,px1*.9),0.,abs(D))*.95);k+=vec3(.2,.13,.42)*exp(-max(D,0.)/(S*.35))*.4*step(0.,D);}`,
  /* w is the place in the picture to look at from here: each half has moved along the line, and away from it */
  main: `float asp=px.y/px.x;vec2 p=u-rift.xy;p.x*=asp;vec2 L=vec2(cos(rift.z),sin(rift.z)),N=vec2(-L.y,L.x);float sd=dot(p,N),sg=sd<0.?-1.:1.;gash=abs(sd)-rent.x;
      vec2 mv=(L*rift.w+N*rent.x)*sg;mv.x/=asp;w=clamp(u-mv,vec2(.001),vec2(.999));`,
  /* on the one side it is as it was, without its colour. On the other it is night, and everything is the wrong way round */
  tail: `float half2=clamp(rift.w/.1,0.,1.)*step(sd,0.);k=mix(k,(vec3(.62)-k*.62).bgr*vec3(.62,.5,1.1)+vec3(.02,.0,.07),half2);float gy=dot(k,vec3(.3,.55,.15));k=mix(k,vec3(gy)*vec3(.62,.6,.86),rent.z*mix(.82,.12,half2));
      if(gash<0.){vec2 c=floor(u/px/2.);float h=fract(sin(dot(c,vec2(12.99,78.23)))*43758.5);k=vec3(.012,.004,.03)+vec3(.8,.9,1.)*step(.982,h)*(.4+.6*fract(h*91.));}
      k=mix(k,vec3(1.6),rent.y*smoothstep(.007,.0,abs(gash)));`,
};

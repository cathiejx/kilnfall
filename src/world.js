import * as T from 'three';
import { V, C, mat, mesh, facet, veil, closed, clamp, lerp, smooth, rnd } from './util.js';
import { RADIUS, POND, SITES, LANDS, OUTER, share, height, solids } from './land.js';
import { raise } from './regions.js';
import { places, pots, lamps, horizon } from './places.js';
import { Cleaver, props, RAW } from './cleave.js';
export const uniforms = { time: { value: 0 }, hero: { value: V() }, sunV: { value: V(0, 0, 1) }, sunC: { value: new T.Color() }, air: { value: 0 }, lens: { value: new T.Vector2(1, 1) }, haze: { value: new T.Color() }, low: { value: new T.Color() }, mid: { value: new T.Color() }, high: { value: new T.Color() }, to: { value: V(0, 1, 0) },
  night: { value: 0 }, dye: { value: null }, turf: { value: null }, lit: { value: new T.Color() }, dim: { value: new T.Color() }, from: { value: V(0, 1, 0) }, land: { value: null }, mown: { value: null }, thrown: { value: null }, thrownM: { value: new T.Matrix4() } };
/* The ground as the shaders know it. `land` holds, for every corner of the fine part of the ground: how high, how grassy (0 is the edge of a meadow), how trodden, and how much a kiln or lamp shines on it at night.
   `thrown` is the shadow of everything that stands still, over the whole basin, drawn once and kept: the live shadows only reach 19 m, and beyond that things used to float. */
const HALF = 250, CELLS = HALF * 2 + 1, STEP = 1.2, REACH = STEP * CELLS / 2, MOWN = 480;
const GROUND = `uniform sampler2D land,thrown,mown,dye,turf;uniform mat4 thrownM;uniform float time,night;
  vec4 lie(vec2 p){return texture2D(land,p/${(REACH * 2).toFixed(4)}+.5);}
  float rough(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec4 h=fract(sin(vec4(dot(i,vec2(12.7,31.1)),dot(i+vec2(1.,0.),vec2(12.7,31.1)),dot(i+vec2(0.,1.),vec2(12.7,31.1)),dot(i+1.,vec2(12.7,31.1))))*4375.85);return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);}
  float cloud(vec2 p){return sin(p.x*.041+time*.045+sin(p.y*.037)*1.5)*sin(p.y*.053-time*.021+sin(p.x*.031+2.)*1.6);}
  float gust(vec2 p){return smoothstep(.35,1.,sin(p.x*.16+p.y*.07-time*1.1+sin(p.y*.11+time*.2)*1.4)*(.6+.4*sin(p.y*.09-p.x*.05+time*.31)));}
`;
const FAR = `float farShade(vec3 near,vec3 w){if(all(lessThan(abs(near-.5),vec3(.485))))return 1.;vec3 q=(thrownM*vec4(w,1.)).xyz;if(any(greaterThan(abs(q-.5),vec3(.499))))return 1.;return step(q.z-.004,texture2D(thrown,q.xy).x);}`;
/** Teach a material that lies on the ground about the shadows far away. */
const farther = f => f.replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('getShadow( directionalShadowMap[ i ]', 'farShade( vDirectionalShadowCoord[ i ].xyz / vDirectionalShadowCoord[ i ].w, vW ) * getShadow( directionalShadowMap[ i ]'));
const mouths = [];
function kiln(scene, x, z, s, m) {
  const g = new T.Group(); g.position.set(x, height(x, z) - .2, z); g.scale.setScalar(s); scene.add(g);
  const prof = [[2.3, 0], [2.5, 1], [2.1, 2.3], [1, 3.4], [.72, 4.2], [.62, 7], [.85, 7.1], [.85, 7.5], [.5, 7.5]];
  mesh(new T.LatheGeometry(closed(prof, .3), 9), m, 0, 0, 0, g);
  const mouth = mesh(new T.CylinderGeometry(.75, .75, .3, 8), veil(new T.MeshBasicMaterial({ color: C.ink }), 1), 0, .95, 2.3, g);
  mouth.rotation.x = Math.PI / 2; mouths.push(mouth);
  const solid = { x, z, r: 2.5 * s, neck: g.position.y + 3.2 * s, y: g.position.y, s, prof, lid: .85 * s, top: g.position.y + 7.5 * s, climb: true }; solids.push(solid); props.push({ x, z, y: g.position.y, top: solid.top, r: 2.5 * s, parts: [g], solid, cap: RAW.ember, big: true });
  return { mouth, top: V(x, g.position.y + 7.5 * s, z), lit: false };
}
export function build(scene) {
  scene.fog = new T.Fog(0xf59a7c, 38, 185);
  const { time, low, mid, high, to, lit, dim } = uniforms, sky = new T.Mesh(new T.SphereGeometry(300, 24, 16), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { time, low, mid, high, to, lit, dim, disc: { value: new T.Color() }, star: { value: 0 } },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform vec3 low,mid,high,disc,to,lit,dim;uniform float star,time;
      float hs(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*p.y*7.);}
      float ns(vec2 p,float w){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);float a=mod(i.x,w),b=mod(i.x+1.,w);return mix(mix(hs(vec2(a,i.y)+w),hs(vec2(b,i.y)+w),f.x),mix(hs(vec2(a,i.y+1.)+w),hs(vec2(b,i.y+1.)+w),f.x),f.y);}
      /* heaps of cloud with flat feet: a few round heads each, the nearest bulge in front, lit from where the sun or moon is. Not many, and calm sky between them */
      vec4 heap(vec2 q,float cells,float seed,float likely,float low_,float size){float k=floor(q.x),best=0.;vec4 o=vec4(0.);
        for(float i=-1.;i<2.;i++){float id=mod(k+i,cells),a=hs(vec2(id,seed));if(a>likely)continue;float b=hs(vec2(id+31.,seed)),c=hs(vec2(id+67.,seed)),w=size*(.6+.7*b),base=low_*(.6+.8*c),lean=(hs(vec2(id+83.,seed))-.5)*.7;vec2 m=vec2(k+i+.5+(c-.5)*.5,base);if(abs(q.x-m.x)>w*1.3||q.y<base-.02||q.y>base+w*1.1)continue;
          for(float j=0.;j<11.;j++){float up=step(5.,j),t=up<.5?j/2.-1.:up*((j-7.5)/2.5*.62+lean*.35),u=hs(vec2(id*11.+j,seed+5.)),r=w*(up<.5?.36-.17*abs(t):.24-.09*abs(t))*(.8+.45*u);vec2 e=(q-m-vec2(t*w,up<.5?r*.35:w*(.42-.3*abs(t)+.16*u)))/r;float l=dot(e,e);if(l<1.){float z=sqrt(1.-l)*r+(1.-up)*w*.04;if(z>best){best=z;o=vec4(e,(q.y-base)/w,smoothstep(base-.004,base+.012,q.y));}}}}return o;}
      void main(){vec3 d=normalize(p);float e=d.y,s=dot(d,to);
      vec3 c=mix(low,mid,smoothstep(-.02,.24,e));c=mix(c,high,smoothstep(.16,.8,e));
      if(star>0.&&e>.02){vec3 q=floor(d*170.);float n=fract(sin(dot(q,vec3(12.99,78.23,37.72)))*43758.5),r=dot(d,normalize(vec3(.55,.35,-.62))),river=smoothstep(.3,0.,abs(r+(ns(d.xz*5.+20.,99.)-.5)*.2));
        c+=star*river*(.35+.65*ns(d.xz*13.+40.,199.))*vec3(.05,.055,.12);c+=star*step(.9975-river*.004,n)*smoothstep(.02,.35,e)*mix(vec3(.5,.55,.8),vec3(1.,.9,.75),fract(n*7919.));}
      c=mix(c,disc,(pow(max(s,0.),40.)*.35+pow(max(s,0.),6.)*.16)*(1.-star*.6));
      float in_=smoothstep(mix(.985,.9925,star),mix(.985,.9925,star)+.0006,s);vec3 face=disc;if(star>.2){vec3 rt=normalize(vec3(to.z,0.,-to.x));vec2 o=vec2(dot(d,rt),dot(d,cross(to,rt)));face*=1.-.2*smoothstep(.5,.56,ns(o*26.+60.,999.)*.7+ns(o*60.+90.,999.)*.3);}c=mix(c,face,in_);
      if(e>.0&&e<.7){float A=atan(d.x,d.z),el=asin(e);vec2 wob=(vec2(ns(vec2(A*22.+70.,el*22.),999.),ns(vec2(A*22.+170.,el*22.+9.),999.))-.5)*.022;float turn=A/6.28319+.5;vec2 h=vec2(atan(to.x,to.z)-A,asin(to.y)-el);h.x-=6.28319*floor(h.x/6.28319+.5);h=normalize(h+vec2(0.,.9));
        const float C=8.;vec4 o=heap(vec2(turn*C+time*.0012,el*C/6.28319)+wob*C/6.28319,C,21.,.7,.085,.42);if(o.w>0.){
          float v=dot(o.xy,h)*.3+o.z*.75;vec3 day=mix(lit*.8,disc,.3)*(1.-star*.6),sh=mix(dim,mid,.5)*(1.-star*.35),m=mix(sh,mix(sh,day,.55),smoothstep(.2,.225,v));m=mix(m,day,smoothstep(.43,.455,v));m=mix(m,mix(low,mid,clamp(e*4.,0.,1.)),.34+.6*smoothstep(.22,.0,o.z));c=mix(c,m,o.w*.95);}}
      gl_FragColor=vec4(c,1.);}` }));
  scene.add(sky);
  const dome = new T.HemisphereLight(0xffc9a8, 0x4d4a8c, 1.5); scene.add(dome);
  const sun = new T.DirectionalLight(0xffd9a0, 3.1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 1, far: 80 }); sun.shadow.bias = -.002; sun.shadow.normalBias = .05;
  scene.add(sun, sun.target);

  /* The ground is laid in tiles. Near him they are fine, farther off coarse, and beyond the haze they are not drawn at all. */
  const lie = new Float32Array(CELLS * CELLS); for (let j = 0, i = 0; j < CELLS; j++) for (let k = 0; k < CELLS; k++, i++) lie[i] = height((k - HALF) * STEP, (j - HALF) * STEP);
  const c = new T.Color(), ways = [POND, ...Object.values(SITES)].map(s => [s.x, s.z]), TILE = 25, up = (k, j) => { const g = (a, b) => lie[clamp(b, 0, CELLS - 1) * CELLS + clamp(a, 0, CELLS - 1)]; return V(g(k - 1, j) - g(k + 1, j), 2 * STEP, g(k, j - 1) - g(k, j + 1)).normalize(); };
  const slab = (K, J, m) => { const n = TILE / m, P = [], N = [], I = [], at = (a, b, drop) => { const k = K + a * m, j = J + b * m, u = up(k, j); P.push((k - HALF) * STEP, lie[j * CELLS + k] - drop, (j - HALF) * STEP); N.push(u.x, u.y, u.z); }; for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) at(a, b, 0); for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const i = b * (n + 1) + a; I.push(i, i + n + 1, i + 1, i + 1, i + n + 1, i + n + 2); }
    const rim = []; for (let a = 0; a < n; a++) rim.push([a, 0]); for (let b = 0; b < n; b++) rim.push([n, b]); for (let a = n; a > 0; a--) rim.push([a, n]); for (let b = n; b > 0; b--) rim.push([0, b]); const base = P.length / 3; rim.forEach(([a, b]) => at(a, b, 1.6)); rim.forEach(([a, b], q) => { const [c2, d2] = rim[(q + 1) % rim.length], x = b * (n + 1) + a, y = d2 * (n + 1) + c2, z = base + q, w = base + (q + 1) % rim.length; I.push(x, y, z, y, w, z); }); // a skirt, so that no light shows between fine and coarse
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setIndex(I); return g; };
  /** Meadows grow in the hollows, and round the pond. Above 0 is grass; the shaders roughen the edge. */
  const lush = (x, z, y) => { const r = Math.hypot(x, z), d = Math.hypot(x - POND.x, z - POND.z), w = Math.max((-.62 - y) / .9, d < POND.r + 5 ? (POND.r + 3.2 - d) / 3 : -1); return Math.min(clamp(w, -1, 1), (r - 7.6) / 3, (RADIUS + 2 - r) / 6); }, landed = (x, z) => { for (const l of LANDS) { const k = share(l, x, z); if (k) return [l, k]; } };
  const path = (x, z) => { let near = 9; for (const [a, b] of ways) { const l = a * a + b * b, t = clamp((x * a + z * b) / l, 0, .88), bend = Math.sin(t * 9) * 2.4; near = Math.min(near, Math.hypot(x - a * t + b / Math.sqrt(l) * bend, z - b * t - a / Math.sqrt(l) * bend)); } return clamp((2.5 - near) / 2.5); };
  const half = T.DataUtils.toHalfFloat, sheet = new Uint16Array(CELLS * CELLS * 4), green = new Float32Array(CELLS * CELLS), dyed = new Uint8Array(CELLS * CELLS * 4), turfed = new Uint8Array(CELLS * CELLS * 4), land = new T.DataTexture(sheet, CELLS, CELLS, T.RGBAFormat, T.HalfFloatType); land.minFilter = land.magFilter = T.LinearFilter; uniforms.land.value = land;
  for (let j = 0, i = 0; j < CELLS; j++) for (let k = 0; k < CELLS; k++, i++) { const x = (k - HALF) * STEP, z = (j - HALF) * STEP, y = lie[i], out = x * x + z * z > 15000, w = out ? 0 : path(x, z); green[i] = out ? -1 : Math.min(lush(x, z, y) - w * 1.1, (Math.hypot(x - POND.x, z - POND.z) - POND.r - .2) / 1.5); let trod = w; const at = out && landed(x, z);
    if (at) { const [l, s] = at, dx = x - l.x, dz = z - l.z, slope = Math.abs(lie[i] - (lie[i - 1] ?? y)) + Math.abs(lie[i] - (lie[i - CELLS] ?? y)), p = l.paint(dx, dz, y - l.y, slope); dyed.set([p[0] * 255, p[1] * 255, p[2] * 255, s * 255], i * 4); const u = l.grass || [.1, .32, .2]; turfed.set([u[0] * 255, u[1] * 255, u[2] * 255, 255 * s], i * 4); green[i] = lerp(-1, l.lush ? l.lush(dx, dz, y - l.y) : -1, s); trod = (l.trod ? l.trod(dx, dz) : 0) * s; }
    sheet.set([half(y), half(green[i]), half(trod)], i * 4); }
  for (const [n, a] of [['dye', dyed], ['turf', turfed]]) { const t = new T.DataTexture(a, CELLS, CELLS); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; uniforms[n].value = t; }
  const mown = new T.DataTexture(new Uint8Array(MOWN * MOWN), MOWN, MOWN, T.RedFormat); mown.minFilter = mown.magFilter = T.LinearFilter; mown.wrapS = mown.wrapT = T.RepeatWrapping; mown.needsUpdate = true; uniforms.mown.value = mown;
  const sand = mat(0xffffff);
  sand.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
    s.fragmentShader = 'varying vec3 vW;\n' + GROUND + farther(s.fragmentShader).replace('void main() {', FAR + '\nvoid main() {').replace('#include <color_fragment>', `
      vec2 p=vW.xz;vec4 L=lie(p);float far=length(vViewPosition),r=length(p),n1=rough(p*.16),n2=rough(p*.7+9.),n3=rough(p*2.6+31.),nn=n1*.5+n2*.35+n3*.15-.5,wide=fwidth(p.x)+fwidth(p.y);
      float m=L.y+nn*.75,w=.03+wide*.12,meadow=smoothstep(-w,w,m),fringe=smoothstep(-.17-w,-.17+w,m),trod=smoothstep(.3-w,.3+w,L.z+nn*.55),out_=smoothstep(${RADIUS - 5}.,${RADIUS + 5}.,r+nn*8.),deep=smoothstep(${OUTER - 16}.,${OUTER + 8}.,r+nn*14.);vec4 D=texture2D(dye,p/${(REACH * 2).toFixed(4)}+.5);vec3 U=texture2D(turf,p/${(REACH * 2).toFixed(4)}+.5).rgb;float own=smoothstep(.35-w,.35+w,D.a+nn*.5);
      /* sand in two tones that lie in drifts, combed by the wind */
      vec3 S=vec3(.86,.45,.255);float drift=rough(p*.055+3.)*.7+n1*.3;S=mix(S,vec3(.93,.56,.33),smoothstep(.5-w*.6,.5+w*.6,drift));S=mix(S,vec3(.76,.36,.2),smoothstep(.31+w*.6,.31-w*.6,drift)*.75);
      float pat=sin(p.x*.17+1.)*sin(p.y*.14+sin(p.x*.09)*2.),rp=sin(p.y*4.2+p.x*1.7+sin(p.x*.9+p.y*.3)*1.3+sin(p.y*.4)*2.);S*=1.+.1*step(.72,rp)*step(.12,pat)*(1.-smoothstep(12.,24.,far));
      S=mix(S,vec3(.6,.245,.15),trod*.62);
      S=mix(S,vec3(.72,.3,.2),out_*.7);S=mix(S,D.rgb*(.9+.2*smoothstep(.5-w*.6,.5+w*.6,drift)-.12*smoothstep(.31+w*.6,.31-w*.6,drift)),own);S=mix(S,S*vec3(.72,.62,.6),trod*own*.8);S=mix(S,vec3(.3,.12,.2),deep*.8);
      /* grass: a dry fringe, then green, darker where it lies thick, and the wind runs over it in light */
      S=mix(S,vec3(.56,.36,.13),fringe*(1.-out_)*(1.-own));S=mix(S,U*vec3(1.5,1.1,.7),fringe*own);vec3 G=mix(vec3(.075,.3,.21),vec3(.05,.235,.2),smoothstep(.45-w,.45+w,m+n2*.2));G=mix(G,vec3(.12,.4,.25),smoothstep(.56-w,.56+w,n1*.6+n2*.4)*.7);G=mix(G,U*(.85+.5*smoothstep(.5,.6,n1*.6+n2*.4)),own);G+=vec3(.05,.1,.04)*gust(p);S=mix(S,G,meadow);
      diffuseColor.rgb=S;float cl=cloud(p);diffuseColor.rgb*=1.-(.15*smoothstep(.33,.36,cl)+.07*smoothstep(.26,.29,cl))*(1.-night);`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*vec3(1.9,.72,.2)*(floor(L.w*6.+nn*1.2+.5)/6.)*night*step(.04,L.w)*(.93+.07*sin(time*7.)*sin(time*4.3));'); };
  const tiles = []; for (let J = 0; J < CELLS - 1; J += TILE) for (let K = 0; K < CELLS - 1; K += TILE) { const x = (K + TILE / 2 - HALF) * STEP, z = (J + TILE / 2 - HALF) * STEP; if (Math.hypot(x, z) > OUTER + 40) continue; const o = new T.Mesh(slab(K, J, 5), sand); o.receiveShadow = true; scene.add(o); tiles.push({ x, z, K, J, o, coarse: o.geometry, fine: null }); }
  const lay = p => { let made = 0; for (const t of tiles) { const d = Math.hypot(t.x - p.x, t.z - p.z), near = d < (t.o.geometry === t.coarse ? 62 : 72); t.o.visible = d < 215; if (near && !t.fine && made++ < 2) t.fine = slab(t.K, t.J, 1); t.o.geometry = near && t.fine ? t.fine : t.coarse; } }; for (let i = 0; i < 40; i++) lay({ x: 0, z: 0 });

  const brick = veil(mat(0xb04a4a), 1), pale = veil(mat(0xe9c7a0), 1);
  const home = kiln(scene, 0, -9, 1.25, pale);
  [[-34, -30], [28, -34], [30, 24], [-42, 20], [6, 46], [-14, -84], [74, -14], [-92, -50], [62, 88], [-74, 74]].forEach(([x, z], i) => kiln(scene, x, z, .8 + (i % 3) * .3, brick));

  const lands = raise(scene, uniforms, { kiln: (g, x, z, s) => kiln(g, x, z, s, brick) }), alive = places(scene, uniforms), walkers = horizon(scene, uniforms), taken = (x, z, m) => Math.hypot(x, z) < 6.5 || Math.hypot(x - POND.x, z - POND.z) < POND.r - .4 || solids.some(s => Math.hypot(x - s.x, z - s.z) < s.r + m);

  // glaze-reeds: they sway, and lean away from whoever walks through
  const blade = new T.ConeGeometry(.055, 1, 3, 3).translate(0, .5, 0), rm = mat(0x2f8f8c);
  rm.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms);
    s.vertexShader = 'uniform float time;uniform vec3 hero;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 at=instanceMatrix[3].xyz;float k=position.y*position.y;vec2 a=at.xz-hero.xz;float gust=.5+.5*sin(at.x*.16+at.z*.07+time*.9)*sin(time*.23+at.z*.05);float n=length(a);
      transformed.xz+=k*(vec2(sin(time*1.7+at.x*.6),cos(time*1.3+at.z*.5))*.07*(.4+gust)-vec2(.3,.06)*gust+a/max(n,.1)*smoothstep(1.6,.2,n)*.8);
      /* they duck out of the line from the camera to the cat */ vec2 eye=hero.xz-cameraPosition.xz,off=at.xz-cameraPosition.xz;float along=clamp(dot(off,eye)/max(dot(eye,eye),.1),0.,1.);transformed.y*=mix(.22,1.,max(smoothstep(.9,2.,length(off-eye*along)),smoothstep(.8,1.,along)));`); };
  const N = 4400, reeds = new T.InstancedMesh(facet(blade), rm, N), o = new T.Object3D();
  for (let i = 0; i < N; i++) {
    const b = Math.floor(i / 50), a = b * 2.4, R = 13 + (b * 11.7) % 92, w = rnd(6.28), s = Math.sqrt(rnd()) * 2.3, shore = b < 9; // nine clumps stand round the pond
    const x = (shore ? POND.x + Math.cos(b * .7) * (POND.r + .9) : Math.cos(a) * R) + Math.cos(w) * s * (shore ? .7 : 1), z = (shore ? POND.z + Math.sin(b * .7) * (POND.r + .9) : Math.sin(a) * R) + Math.sin(w) * s * (shore ? .7 : 1);
    o.position.set(x, height(x, z) - .05, z); o.scale.set(1, rnd(.6, 1.35), 1); if (taken(x, z, .1)) o.scale.setScalar(0); o.rotation.y = rnd(6); o.updateMatrix(); reeds.setMatrixAt(i, o.matrix);
    reeds.setColorAt(i, c.set([0xffffff, 0xbdf5d8, 0xffd9a0][i % 7 ? i % 2 : 2]));
  }
  reeds.frustumCulled = false; scene.add(reeds);
  // reeds can be mown; the stubs grow back
  const M = reeds.instanceMatrix, full = Float32Array.from(M.array), stub = new Map(), tall = (i, k) => { for (const j of [4, 5, 6]) M.array[i * 16 + j] = full[i * 16 + j] * k; M.needsUpdate = true; };
  const mow = (now, near, test) => { const cut = []; for (let i = 0; i < N; i++) { const j = i * 16; if (!full[j + 5] || stub.has(i)) continue; const x = full[j + 12], z = full[j + 14]; if (Math.abs(x - near.x) > 6 || Math.abs(z - near.z) > 6 || !test(x, z)) continue; stub.set(i, now); tall(i, .22); cut.push(V(x, full[j + 13] + .4, z)); } field.mow(now, near, test, cut); return cut; };
  const grow = now => { for (const [i, t] of stub) { const k = clamp((now - t - 12) / 6); if (k > 0) tall(i, .22 + .78 * smooth(k)); if (k === 1) stub.delete(i); } field.grow(now); };
  const field = grass(scene, green, mown);
  for (let i = 0; i < 44; i++) { // shards of old pots, half buried
    const a = rnd(6.28), r = rnd(11, 105), x = Math.cos(a) * r, z = Math.sin(a) * r; if (taken(x, z, 1)) continue;
    const m = mesh(new T.CylinderGeometry(rnd(.4, .8), rnd(.3, .5), rnd(.5, 1.1), 7, 1, true, 0, rnd(2, 5)), i % 4 ? brick : pale, x, height(x, z) + .1, z, scene);
    m.material.side = T.DoubleSide; m.rotation.set(rnd(-.6, .6), rnd(6), rnd(-.6, .6));
  }
  /* One day takes seven minutes and starts in the evening. Each row: when, horizon, zenith, haze, light from above, light from below and how much, sun or moon and how much, how much night. */
  const L = (r, g, b) => new T.Color(r, g, b), H = h => new T.Color(h), evening = [L(1, .5, .22), L(.72, .3, .33), L(.13, .24, .44), H(0xe39a92), H(0xb9b4ff), H(0x7a5560), 1.42, H(0xffc27a), 3.7, 0], dark = [L(.075, .15, .3), L(.03, .07, .19), L(.008, .018, .075), H(0x33457e), H(0x6c8cff), H(0x2c2f70), 1.3, H(0xa6bcff), 1.75, 1];
  const DAY = [[0, ...evening], [.14, ...evening], [.21, L(.72, .2, .2), L(.3, .1, .28), L(.05, .07, .24), H(0x8f4d78), H(0xa898ea), H(0x54427a), 1.75, H(0xff8a68), 0, .5], [.29, ...dark], [.55, ...dark], [.62, L(.72, .4, .42), L(.32, .24, .44), L(.09, .15, .36), H(0x9f7ea6), H(0xb4acec), H(0x5a5088), 1.4, H(0xffc0a0), 0, .4], [.7, L(1, .66, .44), L(.62, .46, .55), L(.17, .36, .62), H(0xe0a8ac), H(0xc4c0ff), H(0x7a6478), 1.45, H(0xffd2a0), 3.2, 0], [.84, L(.86, .8, .62), L(.3, .58, .66), L(.06, .3, .55), H(0xbfc6c0), H(0xbcd0ff), H(0x8a7a78), 1.5, H(0xffeac0), 3.6, 0], [1, ...evening]], mix = new T.Color(), hearth = H(C.ember), cold = H(C.ink), self = { night: 0 };
  const lens = field.halo(scene, [...mouths, ...lamps]), east = V(-22, 24, 20), west = V(24, 24, 18), X = V(), Y = V(), Z = V(), texel = 38 / 1024;
  const light = (now, at) => { const t = now / 420 % 1; let i = 0; while (t > DAY[i + 1][0]) i++; const a = DAY[i], b = DAY[i + 1], k = smooth(clamp((t - a[0]) / (b[0] - a[0]))), col = n => mix.copy(a[n]).lerp(b[n], k), num = n => lerp(a[n], b[n], k), U = uniforms, S = sky.material.uniforms, moon = t > .21 && t < .62;
    U.low.value.copy(col(1)); U.mid.value.copy(col(2)); U.high.value.copy(col(3)); scene.fog.color.copy(col(4)); U.haze.value.copy(mix); dome.color.copy(col(5)); dome.groundColor.copy(col(6)); dome.intensity = num(7); sun.color.copy(col(8)); sun.intensity = num(9); const n = self.night = U.night.value = num(10); S.star.value = clamp(n * 1.6 - .5); S.disc.value.copy(moon ? mix.setRGB(.8, .88, 1) : mix.setRGB(1, .74, .38));
    const u = moon ? (t - .21) / .41 : t > .6 ? (t - .62) / .59 : (t + .38) / .59, up = Math.sin(clamp(u) * Math.PI); U.to.value.set(moon ? .62 : -.55, moon ? -.12 + up * .62 : -.1 + Math.min(up * .75, .55) * (t < .21 ? .95 : 1), moon ? .6 : .78).normalize();
    U.dim.value.copy(dome.color).multiplyScalar(dome.intensity / Math.PI); U.lit.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI).add(U.dim.value); U.sunC.value.copy(S.disc.value).lerp(U.low.value, .5); U.air.value = (moon ? .22 : .62) * clamp(U.to.value.y * 7 + .5) * lerp(1, .6, clamp((t - .7) * 7) * clamp((1 - t) * 8));
    const o = moon ? west : east; U.from.value.copy(o).normalize(); Z.copy(U.from.value); X.set(Z.z, 0, -Z.x).normalize(); Y.crossVectors(Z, X); const ax = at.dot(X), ay = at.dot(Y); sun.target.position.copy(at).addScaledVector(X, Math.round(ax / texel) * texel - ax).addScaledVector(Y, Math.round(ay / texel) * texel - ay); sun.position.copy(sun.target.position).add(o); /* moves by whole shadow pixels, so that the edges of shadows hold still as he runs */
    for (const m of [...mouths, ...lamps]) m.material.color.copy(cold).lerp(hearth, clamp(n * 1.5) * (.82 + .18 * Math.sin(now * 9 + m.id) * Math.sin(now * 5.3))); lens(n); };
  /* What stands still in the basin, and whether any of it has been cut down or has come back since the last look. */
  const still = []; scene.traverse(o => { if (o.isMesh && o.castShadow && o !== reeds) { o.layers.enable(3); still.push(o); } }); const shown = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const eyeT = new T.OrthographicCamera(-122, 122, 122, -122, 1, 320), flat = new T.MeshBasicMaterial({ side: T.DoubleSide, fog: false }), rt = new T.WebGLRenderTarget(2048, 2048, { minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthTexture: new T.DepthTexture(2048, 2048) }); eyeT.layers.set(3); uniforms.thrown.value = rt.depthTexture;
  const core = V(); let was = '', next = 0, stale = true, sums = 0; const bias = new T.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
  const watch = now => { if (now < next && next - now < 2) return; next = now + 1; let h = 7; for (let i = 0; i < still.length; i++) if (shown(still[i])) h = (h * 31 + i) | 0; if (h !== sums) { sums = h; stale = true; glow(); } };
  const glow = () => { const on = [...mouths, ...lamps].filter(shown).map(m => { const p = m.getWorldPosition(V()); return [p.x, p.z, mouths.includes(m) ? 9 : 5.5, p.y - height(p.x, p.z)]; }).filter(p => p[3] < 9); const S = new Float32Array(CELLS * CELLS);
    for (const [x, z, r] of on) for (let j = Math.max(0, Math.floor((z - r) / STEP + HALF)); j <= Math.min(CELLS - 1, (z + r) / STEP + HALF + 1); j++) for (let k = Math.max(0, Math.floor((x - r) / STEP + HALF)); k <= Math.min(CELLS - 1, (x + r) / STEP + HALF + 1); k++) { const d = Math.hypot((k - HALF) * STEP - x, (j - HALF) * STEP - z); S[j * CELLS + k] = Math.max(S[j * CELLS + k], clamp(1 - d / r)); }
    for (let i = 0; i < S.length; i++) sheet[i * 4 + 3] = half(S[i]); land.needsUpdate = true; };
  watch(0);
  sky.onBeforeRender = (R, _, cam) => { if (cam === eyeT) return; uniforms.sunV.value.copy(uniforms.to.value).transformDirection(cam.matrixWorldInverse); uniforms.lens.value.set(1 / cam.projectionMatrix.elements[0], 1 / cam.projectionMatrix.elements[5]);
    const dir = uniforms.from.value === null ? '' : uniforms.from.value.x < 0 ? 'e' : 'w'; const hp = uniforms.hero.value, moved = Math.hypot(hp.x - core.x, hp.z - core.z) > 34; if (dir === was && !stale && !moved) return; was = dir; stale = false; if (moved) core.set(Math.round(hp.x / 20) * 20, 0, Math.round(hp.z / 20) * 20);
    eyeT.position.copy(uniforms.from.value).multiplyScalar(160).add(core); eyeT.lookAt(core); eyeT.updateMatrixWorld(); uniforms.thrownM.value.multiplyMatrices(bias, eyeT.projectionMatrix).multiply(eyeT.matrixWorldInverse);
    const rtWas = R.getRenderTarget(), auto = R.shadowMap.autoUpdate, over = scene.overrideMaterial; R.shadowMap.autoUpdate = false; scene.overrideMaterial = flat; R.setRenderTarget(rt); R.clear(); R.render(scene, eyeT); scene.overrideMaterial = over; R.shadowMap.autoUpdate = auto; R.setRenderTarget(rtWas); };
  return Object.assign(self, { light, sky, sun, home, alive: t => { alive(t); walkers(t, uniforms.hero.value); lands(t, uniforms.hero.value); lay(uniforms.hero.value); grow(t); watch(t); }, pots, mow, cleaver: new Cleaver(scene) });
}

/** The meadows. A square of tufts goes with the camera, always ahead of it; each tuft finds its own place on the ground, so the whole basin is grown over at the price of one patch. They leave no ink. */
function grass(scene, green, mown) {
  const N = 21000, SPAN = 54, blade = [], tip = [], F = 420; for (let b = 0; b < 3; b++) { const a = b * 2.1 + .4, x = Math.sin(a), z = Math.cos(a), o = b * .1 - .1; blade.push(-z * .5, 0, x * .5, z * .5, 0, -x * .5, x * .9 + o, b ? .8 : 1.1, z * .9); }
  const make = (n, verts, extra) => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(verts), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array(verts.map((_, i) => i % 3 === 1 ? 1 : 0)), 3)); const k = new Float32Array(n * 4); for (let i = 0; i < k.length; i++) k[i] = Math.random(); g.setAttribute('seed', new T.InstancedBufferAttribute(k, 4)); g.instanceCount = n;
    const m = mat(0xffffff, { side: T.DoubleSide, depthWrite: false }); m.customProgramCacheKey = () => extra ? 'flower' : 'blade'; m.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms);
      s.vertexShader = `attribute vec4 seed;uniform vec3 hero;varying vec3 vW,vTint;varying float vGlow;\n` + GROUND + s.vertexShader.replace('#include <begin_vertex>', `
        vec2 ahead=-vec2(viewMatrix[0][2],viewMatrix[2][2]);ahead/=max(length(ahead),.2);vec2 mid=cameraPosition.xz+ahead*${(SPAN * .42).toFixed(1)},at=mid+mod(seed.xy*${SPAN}.-mid+${SPAN / 2}.,${SPAN}.)-${SPAN / 2}.;
        vec4 L=lie(at);float n1=rough(at*.16),n2=rough(at*.7+9.),n3=rough(at*2.6+31.),m=L.y+(n1*.5+n2*.35+n3*.15-.5)*.75,d=length(at-mid)/${SPAN / 2}.,near=length(at-cameraPosition.xz);
        float mow=texture2D(mown,at/240.+.5).x,k=${extra ? 'smoothstep(.12,.3,m)*step(.5,rough(at*.09+70.))' : 'smoothstep(-.26,.3,m-seed.z*.22)'}*(1.-smoothstep(.8,1.,d))*smoothstep(1.6,3.4,near)*step(length(at),283.);
        float tall=${extra ? '(.34+seed.w*.2)' : '(.2+seed.w*.24+n1*.16)'}*k*(1.-mow*.8)*mix(1.,${extra ? '.7' : '.35'},smoothstep(10.,32.,near)),ang=seed.z*6.283,fat=(${extra ? '.038' : '.075'}+near*.0055)*step(.02,k);vec3 q=position;q.xz=mat2(cos(ang),sin(ang),-sin(ang),cos(ang))*q.xz;
        float h=max(q.y,0.);vec3 transformed=vec3(at.x,L.x-.03,at.y);transformed.xz+=q.xz*${extra ? 'fat' : 'mix(fat,tall*.42,step(.1,q.y))'};transformed.y+=q.y*tall*1.15;${extra ? 'if(q.y>.95){vec3 up=normalize(cameraPosition-transformed);vec3 rt=normalize(vec3(up.z,0.,-up.x));transformed+=(rt*position.x+cross(up,rt)*position.z)*fat-vec3(q.x,0.,q.z)*fat;}' : ''}
        float g=gust(at);vec2 a=at-hero.xz;float l=length(a);transformed.xz+=h*h*tall*(-vec2(.75,.28)*g+vec2(sin(time*2.1+at.x*.7),cos(time*1.7+at.y*.7))*.13);float push=smoothstep(1.3,.3,l)*step(abs(hero.y-L.x),.8)*h;transformed.xz+=a/max(l,.1)*push*.34;transformed.y-=push*tall*.6;
        vW=vec3(at.x,L.x,at.y);vGlow=L.w;
        vec3 G=mix(vec3(.075,.3,.21),vec3(.05,.235,.2),smoothstep(.4,.5,m+n2*.2));G=mix(G,vec3(.12,.4,.25),smoothstep(.52,.6,n1*.6+n2*.4)*.7);vec4 U=texture2D(turf,at/${(REACH * 2).toFixed(4)}+.5);float own=smoothstep(.3,.5,U.a);G=mix(G,U.rgb*(.8+.5*n1),own);G=mix(mix(vec3(.5,.33,.12),U.rgb*vec3(1.6,1.2,.7),own),G,smoothstep(-.08,.08,m));
        vTint=${extra ? 'q.y>.75?(seed.w>.6?vec3(.95,.62,.2):seed.w>.25?vec3(.93,.36,.3):vec3(.96,.8,.62)):G*1.1' : 'G+vec3(.05,.1,.04)*g+h*mix(1.,.06,smoothstep(4.,17.,near))*(vec3(.04,.11,.045)+vec3(.09,.12,.03)*g+seed.w*vec3(.04,.03,0.))'};vTint*=1.-.2*smoothstep(.3,.36,cloud(at))*(1.-night);`);
      s.fragmentShader = `varying vec3 vW,vTint;varying float vGlow;\n` + GROUND + farther(s.fragmentShader).replace('void main() {', FAR + '\nvoid main() {').replace('#include <color_fragment>', 'diffuseColor.rgb=vTint;').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(1.9,.72,.2)*vGlow*night;'); };
    const o = new T.Mesh(g, m); o.frustumCulled = false; o.receiveShadow = true; o.renderOrder = 1; scene.add(o); return o; };
  make(N, blade); const y = 1; make(F, [-.14, 0, 0, .14, 0, 0, 0, .9, 0, -.9, y, -.9, .9, y, -.9, .9, y, .9, -.9, y, -.9, .9, y, .9, -.9, y, .9], true);
  const M = mown.image.data, cuts = new Map(); let said = 0, at = 0;
  return { mow(now, near, test, cut) { const G = 240 / MOWN, i0 = Math.round((near.x + 120) / G), j0 = Math.round((near.z + 120) / G); let some = 0, bits = now - said > .1 || now < said ? 6 : 0;
      for (let j = j0 - 11; j < j0 + 12; j++) for (let i = i0 - 11; i < i0 + 12; i++) { const n = ((j % MOWN) + MOWN) % MOWN * MOWN + ((i % MOWN) + MOWN) % MOWN; if (cuts.has(n)) continue; const x = (i + .5) * G - 120, z = (j + .5) * G - 120; if (!test(x, z)) continue; const a = Math.round(x / STEP) + HALF, b = Math.round(z / STEP) + HALF; if (!(green[b * CELLS + a] > .02)) continue; cuts.set(n, now); M[n] = 255; some++; if (bits && some % 4 === 1) { bits--; cut.push(V(x, height(x, z) + .3, z)); said = now; } }
      if (some) mown.needsUpdate = true; },
    grow(now) { if (!cuts.size || now < at && at - now < 2) return; at = now + .4; let some = false; for (const [n, t] of cuts) { const k = clamp((now - t - 14) / 7); if (k <= 0 && now >= t) continue; M[n] = 255 * (1 - k); some = true; if (k === 1 || now < t) { M[n] = 0; cuts.delete(n); } } if (some) mown.needsUpdate = true; },
    /** A soft warm round of light about every fire and lamp, once it is dark. */
    halo(scene, list) { const g = new T.InstancedBufferGeometry(), n = list.length, A = new Float32Array(n * 4); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); const at = new T.InstancedBufferAttribute(A, 4); g.setAttribute('seat', at); g.instanceCount = n;
      const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { night: uniforms.night, time: uniforms.time, hero: uniforms.hero }, vertexShader: 'attribute vec4 seat;uniform vec3 hero;varying vec2 q;varying float f;void main(){q=position.xy;vec4 v=viewMatrix*vec4(seat.xyz,1.);f=smoothstep(170.,60.,-v.z)*smoothstep(3.,9.,distance(seat.xyz,hero));/* never a veil over the cat */float r=seat.w;v.xy+=q*r;v.z+=.3;gl_Position=projectionMatrix*v;}', fragmentShader: 'varying vec2 q;varying float f;uniform float night,time;void main(){float l=length(q);if(l>1.)discard;float a=(1.-l)*(1.-l);gl_FragColor=vec4(vec3(1.,.36,.09)*a*night*f*(.5+.04*sin(time*7.)),1.);}' });
      const o = new T.Mesh(g, m), p = V(); o.frustumCulled = false; o.renderOrder = 2; scene.add(o); let next = 0;
      return n => { o.visible = n > .02; if (!o.visible || next-- > 0) return; next = 20; list.forEach((l, i) => { let up = true; for (let k = l; k; k = k.parent) up &&= k.visible; l.getWorldPosition(p); at.setXYZW(i, p.x, p.y, p.z, up ? i < mouths.length ? 3.4 : 2 : 0); }); at.needsUpdate = true; }; } };
}

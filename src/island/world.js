// The open sea: water, weather, the camera, and which scene is on. Exposes `World`.
import * as T from 'three';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { c3, clamp, cloths, limb, lit, LOW, R, softT, TAU } from './kit.js';
import { createShip } from './ship.js';
import { birds, ice, land, lanterns, puff, tower } from './shores.js';
import { bakeNoise, skyM, skyU, soft, SOFT } from './sky.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/* ---------- the weather ---------- */
// waves: [direction x, direction z, length, height, phase]
const WAVES = {
  storm: [[.35, -1, 46, 1.65, .162], [-.75, -1, 27, .8, 1.128], [.9, -.5, 16, .38, 1.227], [-.2, -1, 10, .18, 3.277]],
  good: [[.5, -1, 30, .5, 5.861], [-.6, -1, 17, .26, 1.399], [1, -.4, 9, .11, 6.241], [.1, -1, 6, .05, 2.806]],
  calm: [[.3, -1, 60, .07, 3.685], [1, .3, 31, .03, 3.82], [0, 1, 9, .006, 3.625], [1, 1, 5, .003, 6.279]],
};
const GOOD = { sun: [-.62, .5, -.35], sunC: '#ffe2b8', sunI: 4.6, env: 1.05, top: [.06, .2, .52], hor: [.5, .7, .95], low: [.16, .32, .52], cloud: .47, cloudC: [1.25, 1.2, 1.15], fog: '#9fc0de', fogD: .0011, rough: .03, water: [.004, .075, .125], exp: .82, fov: 55, st: .3, waves: 'good', ry: 1.62, sink: .16, roll: .07, pace: 1, wind: 1 };
const CALM = { sun: [.3, .2, -.93], sunC: '#ffe6cf', sunI: 2, env: 1.25, top: [.34, .43, .52], hor: [.86, .84, .82], low: [.6, .63, .66], cloud: .72, cloudC: [.82, .83, .86], fog: '#dcdcdb', fogD: .0021, rough: .0085, water: [.008, .035, .045], exp: .7, fov: 48, st: 0, cam: [-6.4, 3.3, 13.5], look: [1, 2.3, -6], tall: [.6, 2.3, -6], waves: 'calm', ry: 1.5, sink: .1, roll: 0, pace: .45, wind: .25 };
const NIGHT = { ...CALM, sun: [-.6, .5, -.4], sunC: '#a9c4ff', sunI: 1.3, env: 1.7, top: [.006, .014, .04], hor: [.03, .07, .12], low: [.015, .04, .06], cloud: 0, cloudC: [.1, .12, .2], fog: '#122536', fogD: .0022, rough: .012, water: [.001, .004, .007], exp: 1.25, fov: 56, night: 1, cam: [-8.8, 2.9, -11.2], look: [1.2, 4.2, 6], tall: [2.2, 3.6, 2], pace: .6, wind: .7, ice: 1 };
const SCENES = {
  open: { ...GOOD, cam: [-8.2, 2.7, -9.2], look: [.1, 2.5, .5], birds: 1 },
  land: { ...GOOD, sun: [-.72, .42, .5], cam: [-7.4, 3.9, 11.4], look: [-1, 2, -5], tall: [-2.6, 2.6, -5], birds: 1 },
  calm: CALM, night: NIGHT, last: { ...NIGHT, crew: 'bow' },
  tender: { ...CALM, sun: [-.8, .16, .34], sunC: '#ffb98c', sunI: 5, env: 1.15, top: [.17, .2, .38], hor: [1.02, .5, .42], low: [.34, .22, .28], cloud: .56, cloudC: [1.1, .6, .55], fog: '#c98f8a', fogD: .0016, rough: .016, water: [.01, .03, .06], exp: .86, fov: 55, st: .06, cam: [-7.9, 2.7, -8.9], look: [.1, 2.15, .5], tall: [0, 2.15, .5], pace: .8, wind: .8 },
  tired: { ...CALM, sun: [.2, .5, .6], sunC: '#c4ccd6', sunI: .8, env: 1, top: [.2, .235, .28], hor: [.34, .38, .43], low: [.3, .34, .39], cloud: .8, cloudC: [.28, .32, .37], fog: '#7f8b97', fogD: .017, rough: .01, water: [.006, .02, .03], exp: .85, fov: 50, cam: [-5.7, 2.6, -10.2], look: [.3, 2.5, -1.2], tall: [.1, 2.5, -1.2], pace: .15, wind: 0, crew: 'stone', furled: 1 },
  storm: { ...CALM, sun: [.25, .34, -.9], sunC: '#c6d6df', env: 2.6, top: [.018, .026, .036], hor: [.13, .175, .2], low: [.04, .06, .07], cloud: .97, cloudC: [.12, .15, .175], fog: '#3b474e', fogD: .006, rough: .055, water: [.005, .032, .04], exp: 1.05, fov: 57, st: 1, cam: [8.8, 3.9, 8.8], look: [-.3, 2.8, -1.4], tall: [-.1, 2.8, -.4], waves: 'storm', ry: 1.22, sink: .06, roll: .13, pace: 1.6, wind: 1.6 },
  raid: { ...CALM, sun: [.62, .17, -.6], sunC: '#ffa673', sunI: 2.7, env: 1.7, top: [.05, .055, .12], hor: [.6, .32, .22], low: [.16, .1, .12], cloud: .74, cloudC: [.36, .2, .22], fog: '#544049', fogD: .0062, rough: .014, water: [.006, .018, .028], exp: 1.16, fov: 57, cam: [-3.5, 2.8, 13], look: [.75, 2.35, -6], at: [4.2, 2.6], ry: 1.72, ground: 1, tall: [-2.9, 3.2, -6], crew: 'ashore', furled: 1, pace: 0, wind: .6 },
};

export const World = (() => {
const canvas = document.getElementById('world'), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let gl; try { gl = new T.WebGLRenderer({ canvas, antialias: LOW, powerPreference: 'high-performance' }); } catch (e) { return { ok: false }; }
let PR = Math.min(devicePixelRatio || 1, LOW ? 1.5 : 1.75), W = innerWidth, H = innerHeight;
gl.toneMapping = T.ACESFilmicToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; bakeNoise(gl);
const scene = new T.Scene(), cam = new T.PerspectiveCamera(50, W / H, .3, 3000); scene.fog = new T.FogExp2('#fff', .001);

/* ---------- sky and light ---------- */
const sky = new T.Mesh(new T.SphereGeometry(2000, 48, 32), skyM), skyOnly = new T.Scene(), pm = new T.PMREMGenerator(gl); sky.frustumCulled = false; scene.add(sky); skyOnly.add(new T.Mesh(sky.geometry, skyM)); let envRT = null;
const sun = new T.DirectionalLight('#fff', 1), cool = new T.DirectionalLight('#a9c4ff', 0); sun.castShadow = true; sun.shadow.mapSize.setScalar(LOW ? 1024 : 2048); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 10, far: 240 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; cool.position.set(-60, 60, -160); scene.add(sun, cool);

/* ---------- sea ---------- */
const wavesU = { value: [0, 1, 2, 3].map(() => new T.Vector4()) }, seaU = { wc: { value: c3(0, 0, 0) }, am: { value: .01 }, s: skyU.s, sc: { value: new T.Color() }, fc: { value: new T.Color() }, fd: { value: 0 }, st: { value: 0 }, nt: skyU.nt, wk: { value: 1 }, go: { value: 0 }, t: skyU.t, hull: { value: new T.Vector4() }, wa: wavesU, nT: soft };
const WH = 'uniform vec4 wa[4];float wh(vec2 p){float s=0.;for(int i=0;i<4;i++)s+=wa[i].z*sin(dot(p,wa[i].xy)+wa[i].w);return s;}\n';
const wg = (() => { const n = LOW ? 260 : 520, g = new T.PlaneGeometry(2, 2, n, n), p = g.attributes.position, f = u => u * (26 + 4000 * u * u * u * u); for (let i = 0; i < p.count; i++) p.setXY(i, f(p.getX(i)), f(p.getY(i))); g.boundingSphere = new T.Sphere(c3(0, 0, 0), 9000); return g; })();
const water = new Reflector(wg, { textureWidth: 512, textureHeight: 512, clipBias: .002, multisample: LOW ? 0 : 4, shader: { name: 'sea', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: WH + 'uniform mat4 textureMatrix;varying vec4 u;varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;u=textureMatrix*vec4(position,1.);w.y+=wh(w.xz)*smoothstep(620.,160.,length(w.xz));gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
  fragmentShader: SOFT + WH + `uniform sampler2D tDiffuse;uniform vec3 wc,s,sc,fc;uniform float am,fd,st,nt,wk,go,t;uniform vec4 hull;varying vec4 u;varying vec3 w;
  float wake(vec2 p){float a=p.y+4.3,x=abs(p.x);if(a<0.)return 0.;float on=smoothstep(0.,1.4,a);float e=.45+a*.2;float arm=exp(-pow((x-e)/(.16+a*.035),2.))*exp(-a*.045);float mid=exp(-pow(x/(.55+a*.02),2.))*smoothstep(7.5,9.5,a)*exp(-(a-8.)*.05);return (arm+mid*.8)*on;}
  float wv(vec2 p){vec2 m=p-vec2(0.,go),n=m+vec2(t*.14,t*.05);float q=fb(m*vec2(.16,.34)+t*.01)*2.2+fb(n*vec2(.7,1.3)+9.)*.55+st*(fb(m*vec2(.5,.35)+3.)*3.2+fb(n*2.6)*.5);return q+wk*wake(p)*(1.-st*.6)*(3.5+2.5*sin(p.y*3.2+abs(p.x)*2.-t*3.));}
  void main(){vec3 e=cameraPosition-w;float D=length(e);e/=D;vec2 p=w.xz,pm=p-vec2(0.,go);float q=.05+D*.0012,a=wv(p);vec2 g=vec2(wv(p+vec2(q,0))-a,wv(p+vec2(0,q))-a)/q;float pat=mix(.45+.9*smoothstep(.4,.62,fb(pm*.03+2.)),1.,st);g*=am*pat*2.2;
  vec2 big=vec2(wh(p+vec2(.1,0.))-wh(p-vec2(.1,0.)),wh(p+vec2(0.,.1))-wh(p-vec2(0.,.1)))*5.*smoothstep(620.,160.,length(p));
  vec3 N=normalize(vec3(-g.x-big.x,1.,-g.y-big.y));float F=.02+.98*pow(1.-max(dot(N,e),0.),5.);F=mix(F,1.,mix(.3,.05,st));
  vec2 uv=u.xy/u.w+(g*vec2(.35,1.1)+big*vec2(.3,.5))*(.25+6./(D*.14+1.))*.22;vec3 r=vec3(0);float wt=0.;for(int i=-3;i<=3;i++){r+=texture2D(tDiffuse,uv+vec2(0.,float(i)*(am*.07+nt*.003)*(.6+pat))).rgb;wt+=1.;}r/=wt;
  vec3 deep=wc*(1.+st*1.4*smoothstep(.3,1.8,w.y));deep+=vec3(.0,.055,.05)*st*smoothstep(.2,2.4,w.y);vec3 c=mix(deep,r,F);vec3 hv=normalize(e+s);c+=sc*pow(max(dot(N,hv),0.),mix(500.,120.,st))*.4*(1.-nt*.6);
  float k=fb(pm*1.9)*.6+fb(pm*5.)*.4;float fm=wk*wake(p)*smoothstep(.36,.62,k)*mix(.5,1.,st);float lace=1.-abs(fb(pm*1.7+fb(pm*.8+t*.03)*2.)*2.-1.);lace=smoothstep(.82,.97,lace)*smoothstep(.35,.6,fb(pm*6.));fm+=st*(smoothstep(1.15+(1.-st)*-.9,2.3+(1.-st)*-.9,w.y+fb(pm*.9)*1.8-.9)*smoothstep(.42,.64,fb(pm*vec2(4.,2.4))*.6+fb(pm*11.)*.4)*.8+lace*.5*smoothstep(-.8,1.2,w.y));
  {vec2 dd=vec2(cos(hull.z),-sin(hull.z)),po=p-hull.xy;float u1=dot(po,dd),v1=abs(dot(po,vec2(-dd.y,dd.x))),bm=.85*pow(max(0.,1.-pow(abs(u1)/4.5,2.4)),.78);if(v1<bm*.86&&abs(u1)<2.9)discard;float ed=max(0.,v1-bm)+max(0.,abs(u1)-4.4);fm+=min(1.,st*2.2)*exp(-ed/(.22+.5*st+.35*st*smoothstep(-3.,4.,u1)))*(.35+.9*smoothstep(.35,.6,fb(pm*3.)*.5+fb(pm*9.)*.5));}c=mix(c,vec3(.8,.85,.88)*mix(mix(.75,.07,nt),.5,st),clamp(fm,0.,.9));
  c=mix(c,fc,(1.-exp(-fd*fd*D*D))*.85);gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` } }); Object.assign(water.material.uniforms, seaU); water.rotation.x = -Math.PI / 2; water.frustumCulled = false; scene.add(water);
let waves = [], clock = 0, gone = 0;
const wave = (x, z) => { let s = 0; for (const w of wavesU.value) s += w.z * Math.sin(x * w.x + z * w.y + w.w); return s; };
const roll = () => waves.forEach((w, i) => { wavesU.value[i].w = w.p + w.o * clock + w.k * -w.dz * gone; });

/* ---------- the ship, the shores and the weather's own things ---------- */
const ship = createShip(), lamps = lanterns(), gulls = birds(5, '#f4f4f0'), ravens = birds(3, '#0c0c0f'); scene.add(ship.g, lamps.g, gulls, ravens); ship.g.rotation.order = 'YXZ';
const made = {}, place = (k, on, make) => { if (on && !made[k]) scene.add(made[k] = make()); if (made[k]) made[k].visible = on; };
const flow = (n, seed, frag, vert, size) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...Array(n)].flatMap(seed), 3)); g.setAttribute('k', new T.Float32BufferAttribute([...Array(n)].map(R), 1)); const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: skyU.t, map: { value: softT }, px: { value: 800 }, hull: seaU.hull, y: { value: 0 } }, vertexShader: `attribute float k;uniform float t,px,y;uniform vec4 hull;varying float a;void main(){vec3 p=position;${vert}vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=${size}*px/-m.z;}`, fragmentShader: `uniform sampler2D map;varying float a;void main(){gl_FragColor=vec4(${frag},texture2D(map,gl_PointCoord).a*a);}` })); m.frustumCulled = false; return m; };
// spray thrown from the bow, each drop on its own short loop
const spray = () => flow(LOW ? 900 : 2600, () => [R(), R(), R()], '.78,.84,.87', 'float l=fract(t*(.55+k*.4)+k*7.),q=p.x>.5?1.:-1.,u=3.9-p.y*2.2,o=.2+l*(1.1+p.z*1.5);vec2 d=vec2(cos(hull.z),-sin(hull.z));p=vec3(hull.x+d.x*u-d.y*q*o,y+hull.w*(.35+l*(1.9+2.2*k)-l*l*3.4),hull.y+d.y*u+d.x*q*o);a=(1.-l)*.16*hull.w;', '.24');
const snow = () => flow(LOW ? 180 : 380, () => [(R() - .5) * 44, R() * 15, (R() - .5) * 44], '.9,.94,1.', 'p.y=mod(p.y-t*(.5+k*.4),15.);p.x+=sin(t*.5+k*40.)*.8;a=.55;', '.075');
const rain = () => { const n = LOW ? 2000 : 5200, p = [], e = []; for (let i = 0; i < n; i++) { const x = (R() - .5) * 60, y = R() * 30, z = (R() - .5) * 60, l = .45 + R() * .7; p.push(x, y, z, x - l * .5, y - l, z + .05); e.push(0, l); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('l', new T.Float32BufferAttribute(e, 1)); const m = new T.LineSegments(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: skyU.t }, vertexShader: 'attribute float l;uniform float t;void main(){vec3 p=position;float y=p.y+l,f=mod(y-t*17.,30.);p.y=f-l-3.;p.x-=(y-f)*-.5*.0+(30.-f)*.5-7.;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}', fragmentShader: 'void main(){gl_FragColor=vec4(.6,.68,.76,.2);}' })); m.frustumCulled = false; return m; };
const mist = () => { const g = new T.Group(); g.add(...puff(LOW ? 24 : 60, () => ({ p: [(R() - .5) * 90, .5 + R() * 5, 8 + R() * 60], s: [22 + R() * 22, 3 + R() * 5], c: '#9aa6b0', o: .2 }))); return g; };
const haze = () => { const g = new T.Group(); g.add(...puff(LOW ? 14 : 30, () => ({ p: [(R() - .5) * 1500, 5 + R() * 14, -520 - R() * 200], s: [420 + R() * 300, 24 + R() * 26], c: '#efece8', o: .3 }))); return g; };
const bolt = () => { const l = []; let x = 0, y = 210; while (y > 4) { const nx = x + (R() - .48) * 17, ny = y - 5 - R() * 9; l.push(limb(x, y, 0, nx, ny, 0, .62, .55)); if (R() > .74) { let a = nx, b = ny; const s = R() > .5 ? 1 : -1; for (let i = 0; i < 4; i++) { const c = a + s * (4 + R() * 9), e = b - 5 - R() * 8; l.push(limb(a, b, 0, c, e, 0, .3 - i * .06, .24 - i * .06)); a = c; b = e; } } x = nx; y = ny; } const m = new T.Mesh(mergeGeometries(l), new T.MeshBasicMaterial({ color: new T.Color(.8, .9, 1.2).multiplyScalar(5), fog: false, transparent: true })); m.position.set(-95, 0, -400); return m; };

/* ---------- putting a scene on ---------- */
let P = null, now = null, cb = {};
function weather(name, month) {
  P = { night: 0, at: [0, 0], ...SCENES[name] }; const wk = WAVES[P.waves], v = (u, a) => u.value.set(...a), cold = month < 2 || month === 11, warm = month > 7 && month < 11;
  // the season shifts the light a little: paler in winter, warmer in autumn
  v(skyU.s, P.sun).normalize(); v(skyU.top, P.top); v(skyU.hor, P.hor); v(skyU.low, P.low); v(skyU.cc, P.cloudC); skyU.cov.value = P.cloud; skyU.nt.value = P.night; skyU.sc.value.set(P.sunC); if (!P.night && cold) skyU.top.value.lerp(c3(.3, .38, .5), .25); if (!P.night && warm) skyU.sc.value.lerp(new T.Color('#ffb070'), .3);
  sun.color.copy(skyU.sc.value); sun.intensity = P.sunI * (cold ? .85 : 1); sun.position.copy(skyU.s.value).multiplyScalar(120).add(c3(P.at[0], 0, P.at[1])); sun.target.position.set(P.at[0], 0, P.at[1]); sun.target.updateMatrixWorld(); cool.intensity = name === 'storm' ? 2.2 : 0; scene.fog.color.set(P.fog); scene.fog.density = P.fogD; gl.toneMappingExposure = P.exp;
  v(seaU.wc, P.water); seaU.am.value = P.rough; seaU.sc.value.copy(sun.color).multiplyScalar(P.sunI); seaU.fc.value.set(P.fog); seaU.fd.value = P.fogD; seaU.st.value = P.st; seaU.wk.value = P.st === 1 || P.ground || !P.pace ? 0 : Math.min(1, P.pace * 1.6);
  waves = wk.map(([dx, dz, l, h, p], i) => { const n = Math.hypot(dx, dz), k = TAU / l; wavesU.value[i].set(dx / n * k, dz / n * k, h, p); return { p, k, dz: dz / n, o: Math.sqrt(9.8 * k) * .62 }; }); gone = 0; roll();
  const rt = pm.fromScene(skyOnly, 0, 1, 3000); scene.environment = rt.texture; if (envRT) envRT.dispose(); envRT = rt; lit.forEach(m => { m.envMapIntensity = P.env; }); cloths.forEach(m => { m.emissiveIntensity = P.night ? .02 : .1; });
  ship.setSail(!P.furled); ship.setCrew(P.crew || 'steer'); ship.setLamps(P.night); gulls.visible = !!P.birds; ravens.visible = name === 'storm' || name === 'raid';
  place('land', name === 'land', land); place('tower', name === 'raid', tower); place('ice', !P.ground && name !== 'storm' && (month < 2 || !!P.ice), ice); place('snow', cold && !P.ground && name !== 'storm', snow); place('mist', name === 'tired', mist); place('haze', name === 'calm', haze); place('rain', name === 'storm', rain); place('spray', P.st > .2 && !still, spray); place('bolt', name === 'storm', bolt);
  if (bloom) { bloom.strength = P.night ? .4 : P.st === 1 ? .2 : .1; bloom.threshold = P.night ? .9 : 1.2; } yaw = rise = 0; near = 1; flash = name === 'storm' && !still ? 3 : 0; aim(1);
}
function load(v) { ship.setShields(v.wins); ship.setLoot(v.raids); ship.setWish(v.wish); ship.setPhotos(v.photos); lamps.set(P.ground ? 0 : v.moments, P.night); }
/** Shows a day. The picture dips to dark and back only when the scene itself changes. */
function show(v) {
  const first = !now, same = now && now.scene === v.scene && now.month === v.month; const swap = () => { const fly = !first && same && !still && now.i === v.i; if (!same) weather(v.scene, v.month); load(v); ship.setRaven(v.raven, fly); now = v; dirty = true; };
  clearTimeout(show.t); next = null; if (first || same) { swap(); canvas.style.opacity = 1; return; }
  canvas.style.opacity = 0; next = v; show.t = setTimeout(() => { next = null; swap(); draw(0); canvas.style.opacity = 1; }, still ? 0 : 420);
}
let next = null;

/* ---------- camera: each scene has its own view, and a drag turns around the ship ---------- */
let yaw = 0, rise = 0, near = 1, dock = 150, lift = 0, bob = 0; const pos = c3(0, 0, 0), look = c3(0, 0, 0), up = c3(0, 1, 0), mid = c3(0, 0, 0);
function aim(k) {
  const wide = cam.aspect, far = clamp(1.42 / wide, 1, 2.1); mid.set(P.at[0], 0, P.at[1]); pos.set(...P.cam).sub(mid).applyAxisAngle(up, yaw).multiplyScalar(far * near); pos.y = P.cam[1] * (1 + (far - 1) * .55) * (.5 + near * .5) + rise; pos.add(mid);
  look.set(...(wide < 1 && P.tall || P.look)); look.sub(mid).applyAxisAngle(up, yaw).add(mid);
  const sea = P.ground ? -9 : Math.max(wave(pos.x, pos.z), wave(pos.x * .8, pos.z * .8)) + 1.25; lift += (Math.max(0, sea - pos.y) - lift) * k; pos.y += lift; look.y += lift * .35 + bob; pos.y += bob; if (P.ground) pos.y = Math.max(pos.y, 2.2); cam.position.copy(pos); cam.lookAt(look); if (cam.fov !== P.fov) { cam.fov = P.fov; cam.updateProjectionMatrix(); } sky.position.copy(pos);
}
function resize() { W = innerWidth; H = innerHeight; cam.aspect = W / H; const s = clamp((dock - 130) * .5, 0, H * .2); cam.setViewOffset(W, H, 0, s, W, H); cam.updateProjectionMatrix(); sharp(); dirty = true; }
function sharp() { gl.setPixelRatio(PR); gl.setSize(W, H, false); const k = PR * (LOW ? .5 : .75); water.getRenderTarget().setSize(Math.round(W * k), Math.round(H * k)); if (comp) { comp.setPixelRatio(PR); comp.setSize(W, H); } for (const k of ['spray', 'snow']) if (made[k]) made[k].material.uniforms.px.value = H * PR; }
let comp = null, bloom = null, dirty = true;
if (!LOW) { comp = new EffectComposer(gl, new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 })); bloom = new UnrealBloomPass(new T.Vector2(W, H), .1, .55, 1.2); comp.addPass(new RenderPass(scene, cam)); comp.addPass(bloom); comp.addPass(new OutputPass()); }

const ptr = new Map(); let moved = 0, pinch = 0;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; pinch = 0; });
canvas.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); if (moved < 7) return; if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; } turn(-dx * .005, dy * .02); });
const lose = e => { if (!ptr.delete(e.pointerId)) return; if (e.type === 'pointerup' && moved < 7 && !ptr.size) tap(e.clientX, e.clientY); pinch = 0; }; canvas.addEventListener('pointerup', lose); canvas.addEventListener('pointercancel', lose);
// ashore there is a hill behind you, so the view turns less
const turn = (x, y) => { const m = P && P.ground ? .32 : Infinity; yaw = clamp(yaw + x, -m, m); rise = clamp(rise + y, -1.2, P && P.ground ? 2 : 8); dirty = true; }, zoom = k => { near = clamp(near * k, P && P.ground ? .8 : .62, P && P.ground ? 1.05 : 2.2); dirty = true; };
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -90, 90) * .0015)); }, { passive: false });
canvas.addEventListener('keydown', e => { const m = { ArrowLeft: [-.14, 0], ArrowRight: [.14, 0], ArrowUp: [0, .5], ArrowDown: [0, -.5] }[e.key]; if (m) { turn(...m); e.preventDefault(); } if (e.key === '+' || e.key === '=') zoom(.9); if (e.key === '-') zoom(1.1); });
const ray = new T.Raycaster(), pt = new T.Vector2();
const hit = (x, y) => { ray.setFromCamera(pt.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), cam); const h = ray.intersectObjects(ship.photoG.children, true).find(o => o.object.parent.userData.day !== undefined); return h ? h.object.parent.userData.day : -1; };
function tap(x, y) { const d = hit(x, y); if (d >= 0 && cb.photo) cb.photo(d); }
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !ptr.size && ship.photoG.children.length) canvas.style.cursor = hit(e.clientX, e.clientY) >= 0 ? 'pointer' : ''; });

/* ---------- every frame ---------- */
let flash = 0, held = false, last = 0, slow = 0, seen = 0;
function draw(dt) {
  if (!P) return; clock += dt; gone += dt * P.pace; skyU.t.value = clock; seaU.go.value = gone * 1.6; roll();
  const [x, z] = P.at, ry = P.ry, d = [Math.cos(ry), -Math.sin(ry)], a = wave(x - d[0] * 3.4, z - d[1] * 3.4), b = wave(x + d[0] * 3.4, z + d[1] * 3.4), l = wave(x + d[1], z - d[0]), r = wave(x - d[1], z + d[0]);
  if (P.ground) { ship.g.position.set(x, .42, z); ship.g.rotation.set(.05, ry, .06); } else { ship.g.position.set(x, (a + b) * .25 + wave(x, z) * .5 - P.sink, z); ship.g.rotation.set(Math.atan((l - r) / 2) * .5 + P.roll + Math.sin(clock * .7) * .012, ry, Math.atan((b - a) / 6.8)); }
  bob = P.ground ? 0 : ship.g.position.y * .45; seaU.hull.value.set(x, z, ry, clamp(P.st * (.45 + (wave(x + d[0] * 4, z + d[1] * 4) - a) * .25), 0, 1.2)); if (made.spray) made.spray.material.uniforms.y.value = ship.g.position.y;
  ship.move(clock * (.35 + P.wind * .65), dt, [.05, .75][+(P.wind === 0)] + (P.wind > 0 && P.wind < .4 ? .3 : 0)); lamps.move(clock, wave, cam.position); if (gulls.visible) gulls.userData.fly(clock); if (ravens.visible) ravens.userData.fly(clock + 40);
  // one soft flash now and then, never a flicker
  if (made.bolt && made.bolt.visible) { if (still) made.bolt.material.opacity = .6; else { flash -= dt; if (flash < 0) { flash = 9 + Math.random() * 9; made.bolt.position.x = -150 + Math.random() * 170; } const f = flash < .9 ? Math.sin((.9 - flash) / .9 * Math.PI) : 0; made.bolt.material.opacity = f; skyU.fl.value = f * .5; cool.intensity = 2.2 + f * 3; } } else skyU.fl.value = 0;
  aim(dt ? 1 - Math.exp(-dt * 2.5) : 1); if (comp) comp.render(); else gl.render(scene, cam);
}
function frame(ms) {
  requestAnimationFrame(frame); const dt = (ms - last) / 1000; if (!P || held || document.hidden || next && canvas.style.opacity === '0' && dt < .2) return; if (still && !dirty) return; if (LOW && dt < .03) return; last = ms; dirty = false; draw(still ? 0 : Math.min(.05, dt));
  // a device that can't keep up gets a softer picture instead of a slow one
  if (dt < .5) { slow += dt; if (++seen === 45) { if (slow / seen > (LOW ? .048 : .03) && PR > .75) { PR = Math.max(.75, PR * .82); sharp(); } seen = slow = 0; } }
}
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); location.reload(); });
addEventListener('resize', resize); resize(); requestAnimationFrame(frame);
return { ok: true, show, still, hold(v) { held = v; dirty = true; }, on(o) { cb = o; }, dock(h) { if (h !== dock) { dock = h; resize(); } }, at(t) { held = true; clock = t; gone = t * P.pace; draw(0); }, info: () => gl.info.render };
})();

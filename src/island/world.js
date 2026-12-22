// The 3D world: terrain, spiral of days, plants, sky, camera. Exposes `World`.
import * as T from 'three';
import { MOODS } from './sample.js';

export const World = (() => {
const TAU = Math.PI * 2, N = 365;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const rng = seed => { let i = 0; return () => hash(seed * 17.13 + (++i) * 3.71); };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const START = new Date(2027, 0, 1);
const dateOf = i => new Date(2027, 0, 1 + i);
const monthOf = i => dateOf(clamp(i, 0, 364)).getMonth();

/* ---------- the shape of the island ---------- */
const coast = a => 34 + 2.5 * Math.sin(2 * a + 1) + 1.8 * Math.sin(3 * a + 2.2) + Math.sin(5 * a);
function height(x, z) {
  const d = Math.hypot(x, z) / coast(Math.atan2(z, x));
  if (d > 1) return -(d - 1) * 15;
  const bump = (Math.sin(x * .45 + 1) * Math.cos(z * .38) + Math.sin(x * .9 - z * .7) * .5) * .45;
  let y = 17 * Math.pow(1 - d, 1.25) + bump * smooth(1, .8, d) * smooth(.12, .3, d);
  return mix(y, 14.9, smooth(.17, .07, d));
}
// Days sit at equal steps along a spiral from the shore up to the summit.
const TURNS = 3.75, A0 = Math.PI / 2 + .35;
const raw = u => { const a = A0 + TAU * TURNS * u, r = (.88 - .7 * u) * coast(a); return { a, x: Math.cos(a) * r, z: Math.sin(a) * r }; };
const table = [0]; const STEPS = 3000;
for (let i = 1, p = raw(0); i <= STEPS; i++) { const q = raw(i / STEPS); table.push(table[i - 1] + Math.hypot(q.x - p.x, q.z - p.z)); p = q; }
function at(day) {
  if (day < 0) { const p = at(0), q = at(1); return { ...p, x: p.x + (q.x - p.x) * day, z: p.z + (q.z - p.z) * day }; }
  const want = clamp(day / (N - 1), 0, 1) * table[STEPS]; let lo = 0, hi = STEPS;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; table[m] <= want ? lo = m : hi = m; }
  const p = raw((lo + (want - table[lo]) / (table[hi] - table[lo] || 1)) / STEPS);
  p.y = Math.max(.1, height(p.x, p.z)); return p;
}

/* ---------- renderer ---------- */
const canvas = document.getElementById('world');
let gl; try { gl = new T.WebGLRenderer({ canvas, antialias: true }); } catch (e) { return { ok: false, at, dateOf }; }
const PR = Math.min(devicePixelRatio || 1, 1.75);
gl.setPixelRatio(PR); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; gl.shadowMap.autoUpdate = false;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(45, 1, .3, 1600);
const U = { uDay: { value: 1000 }, uNew: { value: -99 }, uNewT: { value: 1 }, uTime: { value: 0 }, uNight: { value: 0 } };
const sun = new T.DirectionalLight(0xffffff, 3); sun.position.set(-46, 52, 38); sun.castShadow = true;
{ const q = innerWidth < 700 ? 1024 : 2048; sun.shadow.mapSize.set(q, q); }
Object.assign(sun.shadow.camera, { left: -44, right: 44, top: 44, bottom: -44, near: 1, far: 160 });
sun.shadow.bias = -.0006; sun.shadow.normalBias = .06;
const hemi = new T.HemisphereLight(0xffffff, 0x888866, 2); scene.add(sun, hemi);

const GROW = `attribute vec3 aBase;attribute float aBirth;attribute float aGlow;varying float vGlow;uniform float uDay,uNew,uNewT,uTime;\n`;
const GROWN = `float gg=clamp((uDay-aBirth)/3.,0.,1.);gg=1.-pow(1.-gg,3.);if(abs(aBirth-uNew)<.5)gg*=uNewT;
vec3 transformed=aBase+(position-aBase)*gg;float hh=max(0.,position.y-aBase.y);
transformed.x+=sin(uTime*1.4+aBase.x*.7+aBase.z)*.012*hh*hh;vGlow=aGlow;`;
const patch = m => { m.onBeforeCompile = s => { Object.assign(s.uniforms, U);
  s.vertexShader = GROW + s.vertexShader.replace('#include <begin_vertex>', GROWN);
  s.fragmentShader = 'varying float vGlow;uniform float uNight;\n' + s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=vColor.rgb*vGlow*(.15+uNight*1.7);'); }; return m; };

/* ---------- sky, sea ---------- */
const S = { uTop: { value: new T.Color() }, uHor: { value: new T.Color() }, uSea: { value: new T.Color() }, uShal: { value: new T.Color() }, uSun: { value: new T.Color() }, uNight: U.uNight, uTime: U.uTime };
const sky = new T.Mesh(new T.SphereGeometry(900, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: S,
  vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 v;uniform vec3 uTop,uHor,uSun;uniform float uNight;void main(){vec3 d=normalize(v);
  vec3 c=mix(uHor,uTop,pow(clamp(d.y*1.7,0.,1.),.62));float s=dot(d,normalize(vec3(-.42,.27,-.86)));
  c+=uSun*(smoothstep(.9988,.9992,s)*.8+pow(max(s,0.),90.)*.22*(1.-uNight*.5));gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }` })); scene.add(sky);
const sea = new T.Mesh(new T.CircleGeometry(880, 96).rotateX(-Math.PI / 2), new T.ShaderMaterial({ uniforms: S,
  vertexShader: 'varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 w;uniform vec3 uSea,uShal,uHor,uSun;uniform float uTime,uNight;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
  float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
  void main(){float a=atan(w.z,w.x),r=length(w.xz);float R=34.+2.5*sin(2.*a+1.)+1.8*sin(3.*a+2.2)+sin(5.*a);
  float e=r-R,k=n(w.xz*.35+uTime*.15)+n(w.xz*.12-uTime*.08);
  vec3 c=mix(uShal,uSea,smoothstep(0.,15.,e+k*3.));
  c=mix(c,uHor,smoothstep(1.3,1.55,k)*mix(.2,.1,uNight)*(1.-smoothstep(60.,170.,r)));
  float f=e-.5-k*.7-sin(uTime*.6)*.35;float foam=smoothstep(.45,.0,abs(f))+.45*smoothstep(.3,.0,abs(f-2.4));
  c=mix(c,vec3(1.),foam*mix(.75,.2,uNight));
  c=mix(c,uHor,smoothstep(70.,620.,r));gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }` })); scene.add(sea);

/* ---------- ground ---------- */
const RI = 104, SE = 210, gp = [], gi = [];
for (let i = 0; i <= RI; i++) for (let j = 0; j <= SE; j++) { const a = j / SE * TAU, r = i / RI * 1.24 * coast(a), x = Math.cos(a) * r, z = Math.sin(a) * r; gp.push(x, height(x, z), z); }
for (let i = 0; i < RI; i++) for (let j = 0; j < SE; j++) { const a = i * (SE + 1) + j, b = a + SE + 1; gi.push(a, a + 1, b, b, a + 1, b + 1); }
const ground = new T.BufferGeometry(); ground.setAttribute('position', new T.Float32BufferAttribute(gp, 3)); ground.setIndex(gi); ground.computeVertexNormals();
ground.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(gp.length), 3));
const land = new T.Mesh(ground, new T.MeshLambertMaterial({ vertexColors: true })); land.receiveShadow = true; scene.add(land);
const C = h => new T.Color(h);
const SAND = C('#f0dba9'), HEATH = C('#cdb27c'), ROCK = C('#a98e6b');
const WINTER = C('#eef4f5'), SPRING = C('#93c464'), SUMMER = C('#5aa04a'), AUTUMN = C('#c9963f');
const LUSH = [WINTER, WINTER, SPRING, SPRING, SPRING, SUMMER, SUMMER, SUMMER, AUTUMN, AUTUMN, AUTUMN, WINTER];
function paint(entries) {
  const c = ground.attributes.color, n = ground.attributes.normal, cells = new Map(), key = (x, z) => Math.floor(x / 4) * 1000 + Math.floor(z / 4);
  for (const e of entries) { const p = at(e.i), k = key(p.x, p.z); (cells.get(k) || cells.set(k, []).get(k)).push([p.x, p.z, LUSH[monthOf(e.i)]]); }
  const o = new T.Color();
  for (let v = 0; v < c.count; v++) {
    const x = gp[v * 3], y = gp[v * 3 + 1], z = gp[v * 3 + 2];
    o.copy(SAND).lerp(HEATH, smooth(.5, 1.8, y + hash(v) * .3)).lerp(ROCK, smooth(.86, .7, n.getY(v)) * .7);
    let w = 0, r = 0, g = 0, b = 0;
    for (let a = -1; a < 2; a++) for (let q = -1; q < 2; q++) for (const s of cells.get(key(x + a * 4, z + q * 4)) || []) {
      const d = Math.exp(-((x - s[0]) ** 2 + (z - s[1]) ** 2) / 4.4); w += d; r += s[2].r * d; g += s[2].g * d; b += s[2].b * d; }
    if (w > .01 && y > .15) { const t = clamp(w * 1.3, 0, .96) * smooth(.15, .7, y); o.r = mix(o.r, r / w, t); o.g = mix(o.g, g / w, t); o.b = mix(o.b, b / w, t); }
    const top = smooth(6, 3, Math.hypot(x, z)) * clamp(entries.length / 200, 0, .9); if (top) o.lerp(SPRING, top);
    const j = .95 + hash(v * 1.7) * .1; c.setXYZ(v, o.r * j, o.g * j, o.b * j);
  }
  c.needsUpdate = true;
}

/* ---------- plant builder: everything merges into one mesh ---------- */
const flat = g => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); return { p: g.attributes.position.array, n: g.attributes.normal.array, c: g.attributes.position.count }; };
const G = { cone: flat(new T.ConeGeometry(1, 1, 7).translate(0, .5, 0)), cyl: flat(new T.CylinderGeometry(.75, 1, 1, 5).translate(0, .5, 0)), box: flat(new T.BoxGeometry(1, 1, 1)),
  blob: flat(new T.IcosahedronGeometry(1, 1)), gem: flat(new T.IcosahedronGeometry(1, 0)), cup: flat(new T.ConeGeometry(1, 1, 5).rotateX(Math.PI).translate(0, .5, 0)) };
function builder() {
  const o = { p: [], n: [], c: [], b: [], d: [], g: [] }, m = new T.Matrix4(), f = new T.Matrix4(), q = new T.Quaternion(), e = new T.Euler(), v = new T.Vector3(), k = new T.Matrix3();
  let bx, by, bz, birth;
  return { o,
    item(x, y, z, yaw, s, i) { bx = x; by = y; bz = z; birth = i; f.compose(v.set(x, y, z), q.setFromEuler(e.set(0, yaw, 0)), new T.Vector3(s, s, s)); },
    add(g, color, x, y, z, sx, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0, glow = 0) {
      m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), new T.Vector3(sx, sy, sz)).premultiply(f); k.getNormalMatrix(m);
      for (let i = 0; i < g.c; i++) {
        v.fromArray(g.p, i * 3).applyMatrix4(m); o.p.push(v.x, v.y, v.z);
        v.fromArray(g.n, i * 3).applyMatrix3(k).normalize(); o.n.push(v.x, v.y, v.z);
        o.c.push(color.r, color.g, color.b); o.b.push(bx, by, bz); o.d.push(birth); o.g.push(glow);
      } },
    geo() { const r = new T.BufferGeometry(), F = (n, a, s) => r.setAttribute(n, new T.Float32BufferAttribute(a, s)); F('position', o.p, 3); F('normal', o.n, 3); F('color', o.c, 3); F('aBase', o.b, 3); F('aBirth', o.d, 1); F('aGlow', o.g, 1); return r; } };
}
const K = {}; for (const [n, h] of Object.entries({ bark: '#7a5539', birch: '#e9e2d3', pine: '#2f6e5d', pine2: '#3c836a', snow: '#f7fbfc', pink: '#f7a8c0', pink2: '#ffd3df', white: '#fff3ee', leaf: '#4c9446', leaf2: '#74b34f', leaf3: '#357a45', red: '#c9472e', amber: '#e98a2b', gold: '#f4bd45', post: '#4d3b34', lamp: '#ffcf70', roof: '#b5412f', stem: '#4f8f4a', frame: '#fff8ea', stone: '#8d8577', grass: '#6fae4e', straw: '#d5ae5a', boat: '#c94f36', sail: '#fffaf0' })) K[n] = C(h);
const pick = (r, ...a) => a[Math.floor(r() * a.length) % a.length];

function tree(B, m, r) {
  if (m < 2 || m === 11) {
    B.add(G.cyl, K.bark, 0, 0, 0, .13, .6); const c = pick(r, K.pine, K.pine2);
    [[.95, 1.1, .4], [.74, 1, 1.05], [.5, .9, 1.65]].forEach(([w, h, y], i) => { B.add(G.cone, c, 0, y, 0, w, h, w, 0, i); B.add(G.cone, K.snow, 0, y + h * .47, 0, w * .56, h * .58, w * .56, 0, i); });
    if (m === 11) { for (let i = 0; i < 9; i++) { const a = i * 2.4, t = i / 9; B.add(G.gem, pick(r, K.gold, K.lamp, K.red), Math.cos(a) * (.85 - t * .6), .6 + t * 1.6, Math.sin(a) * (.85 - t * .6), .085, .085, .085, 0, 0, 0, 1.4); } B.add(G.gem, K.gold, 0, 2.65, 0, .17, .17, .17, 0, 0, 0, 1.6); }
    return;
  }
  const set = m < 5 ? [K.pink, K.pink2, K.white] : m < 8 ? [K.leaf, K.leaf2, K.leaf3] : [K.red, K.amber, K.gold], birch = m === 10 || (m === 7 && r() > .5);
  B.add(G.cyl, birch ? K.birch : K.bark, 0, 0, 0, .15, 1.35, .15, 0, 0, r() * .16 - .08); B.add(G.cyl, birch ? K.birch : K.bark, 0, .8, 0, .07, .8, .07, 0, 0, .75);
  const tall = r() > .55 ? 1.25 : 1;
  B.add(G.blob, set[0], 0, 1.75 * tall, 0, .78, .74 * tall, .78, 0, r() * 3);
  B.add(G.blob, set[1], .5, 1.5 * tall, .2, .52, .48, .52, 0, r() * 3); B.add(G.gem, set[2], -.5, 1.55 * tall, .24, .5, .46, .5, 0, r() * 3); B.add(G.gem, set[1], -.05, 1.5 * tall, -.52, .5, .44, .5, 0, r() * 3); B.add(G.gem, set[2], .12, 2.3 * tall, .05, .44, .4, .44, 0, r() * 3);
}
function flowers(B, mood, r) {
  const c = C((MOODS[mood] || MOODS.calm)[1]), pale = c.clone().lerp(K.snow, .45);
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + r(), d = .16 + Math.sqrt(i) * .27, h = .4 + r() * .5, x = Math.cos(a) * d, z = Math.sin(a) * d;
    B.add(G.cyl, K.stem, x, 0, z, .035, h); B.add(G.cup, i % 3 ? c : pale, x, h - .04, z, .2, .2, .2, 0, r() * 3, 0, .12); B.add(G.gem, K.gold, x, h + .14, z, .075); }
}
function lantern(B, r) {
  B.add(G.cyl, K.stone, 0, -.05, 0, .26, .22); B.add(G.cyl, K.post, 0, 0, 0, .07, 1.75); B.add(G.box, K.post, .2, 1.68, 0, .5, .07, .07);
  B.add(G.box, K.lamp, .4, 1.34, 0, .27, .34, .27, 0, 0, 0, 1.8); B.add(G.cone, K.roof, .4, 1.5, 0, .27, .2, .27); B.add(G.box, K.post, .4, 1.15, 0, .3, .05, .3);
}

const plantMat = patch(new T.MeshLambertMaterial({ vertexColors: true })), depthMat = patch(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }));
const plants = new T.Mesh(new T.BufferGeometry(), plantMat); plants.customDepthMaterial = depthMat; plants.castShadow = plants.receiveShadow = true; plants.frustumCulled = false; scene.add(plants);
const props = new T.Mesh(new T.BufferGeometry(), plantMat); props.customDepthMaterial = depthMat; props.castShadow = props.receiveShadow = true; props.frustumCulled = false; scene.add(props);

// small photo copies share one texture
const atlas = document.createElement('canvas'); atlas.width = atlas.height = 2048; const ax = atlas.getContext('2d'), CELL = 102;
const atlasT = new T.CanvasTexture(atlas); atlasT.colorSpace = T.SRGBColorSpace; atlasT.generateMipmaps = false; atlasT.minFilter = T.LinearFilter;
const photoMat = new T.MeshBasicMaterial({ map: atlasT }); photoMat.onBeforeCompile = s => { Object.assign(s.uniforms, U); s.vertexShader = GROW + s.vertexShader.replace('#include <begin_vertex>', GROWN); };
const photos = new T.Mesh(new T.BufferGeometry(), photoMat); photos.frustumCulled = false; scene.add(photos);
const drawn = {};

/* ---------- stepping stones, one per day ---------- */
const stones = new T.InstancedMesh(new T.CylinderGeometry(.3, .36, .16, 7), new T.MeshLambertMaterial(), N); stones.receiveShadow = true;
{ const m = new T.Matrix4(); for (let i = 0; i < N; i++) { const p = at(i); m.makeRotationY(hash(i) * 6).setPosition(p.x, p.y + .05, p.z); stones.setMatrixAt(i, m); stones.setColorAt(i, K.frame); } } scene.add(stones);
const beacon = new T.Mesh(new T.CylinderGeometry(.5, .5, 7, 16, 1, true).translate(0, 3.5, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { uTime: U.uTime },
  vertexShader: 'varying float y;void main(){y=position.y/7.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float y;uniform float uTime;void main(){gl_FragColor=vec4(1.,.72,.3,(1.-y)*(1.-y)*(.5+.12*sin(uTime*2.)));}' })); beacon.visible = false; scene.add(beacon);

/* ---------- stars and lantern halos ---------- */
const DOT = 'varying vec3 vC;varying float vA;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,d);a=a*a*.55+smoothstep(.42,.2,d)*HARD;gl_FragColor=vec4(vC,a*vA);\n#include <colorspace_fragment>\n}';
const starMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...U, uPR: { value: PR } },
  vertexShader: `attribute float aSize,aBirth;attribute vec3 color;varying vec3 vC;varying float vA;uniform float uDay,uNew,uNewT,uTime,uNight,uPR;void main(){vC=color;
  float g=clamp((uDay-aBirth)/2.,0.,1.);if(abs(aBirth-uNew)<.5)g*=uNewT;vA=g*smoothstep(.3,1.,uNight)*(.86+.14*sin(uTime*1.7+aBirth*2.3));gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=aSize*uPR*(.5+.5*g);}`,
  fragmentShader: DOT.replace('HARD', '1.') });
const haloMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { ...U, uH: { value: 800 } },
  vertexShader: `attribute float aSize,aBirth;attribute vec3 color;varying vec3 vC;varying float vA;uniform float uDay,uNew,uNewT,uNight,uH;void main(){vC=color;float g=clamp((uDay-aBirth)/3.,0.,1.);if(abs(aBirth-uNew)<.5)g*=uNewT;
  vA=g*uNight*.6;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(260.,aSize*uH/-m.z);}`, fragmentShader: DOT.replace('HARD', '0.') });
const lineMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: 'attribute float aBirth;varying float a;uniform float uDay,uNight;void main(){a=step(aBirth,uDay)*smoothstep(.4,1.,uNight)*.3;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(.72,.84,1.,a);}' });
const stars = new T.Points(new T.BufferGeometry(), starMat), halos = new T.Points(new T.BufferGeometry(), haloMat), lines = new T.LineSegments(new T.BufferGeometry(), lineMat);
for (const s of [stars, halos, lines]) { s.frustumCulled = false; scene.add(s); }
// Each month is one constellation; turning the island turns through the year.
const starAt = i => { const d = dateOf(i), m = d.getMonth(), k = (d.getDate() - 1) / 30, r = rng(i + 900);
  const a = m / 12 * TAU + (k - .5) * .42 + (r() - .5) * .07, e = .2 + (m % 2) * .13 + Math.sin(k * 7 + m * 1.9) * .085 + (r() - .5) * .05;
  return [Math.sin(a) * Math.cos(e) * 780, Math.sin(e) * 780, -Math.cos(a) * Math.cos(e) * 780]; };
const points = (geo, rows) => { const F = (n, a, s) => geo.setAttribute(n, new T.Float32BufferAttribute(a, s)); F('position', rows.flatMap(r => r[0]), 3); F('color', rows.flatMap(r => r[1]), 3); F('aSize', rows.map(r => r[2]), 1); F('aBirth', rows.map(r => r[3]), 1); };

/* ---------- clouds, gulls ---------- */
const clouds = new T.Group(); scene.add(clouds); const cloudMat = new T.MeshLambertMaterial({ color: 0xffffff });
{ const g = new T.IcosahedronGeometry(1, 2); for (let i = 0; i < 9; i++) { const r = rng(i + 50), a = i / 9 * TAU + r() * .4, R = 250 + r() * 90, c = new T.Group(); for (let j = 0; j < 5; j++) { const b = new T.Mesh(g, cloudMat); b.position.set((j - 2) * 3.4, r() * 1.4, r() * 2); b.scale.set(3.4 + r() * 2, 1.7 + r() * 1.5 - Math.abs(j - 2) * .4, 2.6); c.add(b); } c.position.set(Math.cos(a) * R, 46 + r() * 60, Math.sin(a) * R); c.scale.setScalar(2.3); c.rotation.y = -a + Math.PI / 2; clouds.add(c); } }
const gulls = []; { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 0, -.22, 0, 0, .28, 1.3, .1, .1], 3)); g.computeVertexNormals(); const m = new T.MeshBasicMaterial({ color: 0xffffff, side: T.DoubleSide });
  for (let i = 0; i < 12; i++) { const b = new T.Group(), l = new T.Mesh(g, m), r = new T.Mesh(g, m); r.scale.x = -1; b.add(l, r); b.visible = false; scene.add(b); gulls.push(b); } }

/* ---------- rebuild from entries ---------- */
let items = [], wish = null, today = -1;
function build(entries, seed, todayIdx) {
  today = todayIdx; items = entries.map(e => ({ ...e })); const B = builder(), halo = [], star = [], seg = [], segB = [], pp = [], pu = [], pb = [], pd = [];
  const has = new Set(items.map(e => e.i));
  for (const e of items) {
    const r = rng(e.i + 1), p = at(e.i), rad = Math.hypot(p.x, p.z), nx = p.x / rad, nz = p.z / rad, m = monthOf(e.i);
    const side = e.thumb ? 1 : hash(e.i * 3.3) > .42 ? 1 : -1, off = (e.kind === 'win' ? 1.35 : 1.05) + r() * .8, aside = e.thumb ? 1.5 : 0, x = p.x + nx * side * off - nz * aside, z = p.z + nz * side * off + nx * aside, y = height(x, z) - .06, yaw = Math.atan2(nx, nz);
    B.item(x, y, z, e.kind === 'moment' ? yaw : r() * TAU, e.kind === 'win' ? .84 + r() * .38 : 1 + r() * .15, e.i);
    if (e.kind === 'win') tree(B, m, r); else if (e.kind === 'mood') flowers(B, e.mood, r); else { lantern(B, r); halo.push([[x + Math.cos(yaw) * .4, y + 1.35, z - Math.sin(yaw) * .4], [1, .68, .28], 3.2, e.i]); }
    e.pos = [x, y + (e.kind === 'win' ? 1.4 : .8), z];
    for (let k = 0; k < 4; k++) { const a = r() * TAU, d = .6 + r() * 1.1, gx = p.x + Math.cos(a) * d, gz = p.z + Math.sin(a) * d, gy = height(gx, gz); if (gy < .5) continue; B.item(gx, gy - .03, gz, a, 1, e.i); const c = LUSH[m] === WINTER ? (k % 2 ? K.snow : K.stone) : LUSH[m] === AUTUMN ? K.straw : K.grass; if (c === K.snow || c === K.stone) B.add(G.gem, c, 0, .04, 0, .17, .12, .2); else for (let q = 0; q < 3; q++) B.add(G.cone, c, q * .08 - .08, 0, q % 2 * .06, .05, .2 + r() * .2, .05, 0, 0, (1 - q) * .3); }
    if (e.thumb) {
      const fx = p.x - nx * 1.25, fz = p.z - nz * 1.25, fy = height(fx, fz); B.item(fx, fy, fz, yaw, 1, e.i);
      B.add(G.cyl, K.bark, -.42, 0, 0, .05, .9); B.add(G.cyl, K.bark, .42, 0, 0, .05, .9); B.add(G.box, K.frame, 0, 1.22, 0, 1.3, 1.3, .09); if (e.more) { B.add(G.box, K.frame, .1, 1.27, -.1, 1.26, 1.26, .05, 0, 0, -.11); B.add(G.box, K.straw, -.1, 1.25, -.17, 1.26, 1.26, .05, 0, 0, .1); }
      e.frame = [fx, fy + 1.22, fz]; e.face = yaw;
      const cx = e.i % 20 * CELL, cy = Math.floor(e.i / 20) * CELL, u0 = (cx + 1) / 2048, u1 = (cx + CELL - 2) / 2048, v1 = 1 - (cy + 1) / 2048, v0 = 1 - (cy + CELL - 2) / 2048;
      for (const [a, b, u, v] of [[-1, -1, u0, v0], [1, -1, u1, v0], [1, 1, u1, v1], [-1, -1, u0, v0], [1, 1, u1, v1], [-1, 1, u0, v1]]) { const X = a * .56, Z = .055; pp.push(fx + Math.cos(yaw) * X + Math.sin(yaw) * Z, fy + 1.22 + b * .56, fz - Math.sin(yaw) * X + Math.cos(yaw) * Z); pu.push(u, v); pb.push(fx, fy, fz); pd.push(e.i); }
      if (drawn[e.i] !== e.thumb) { drawn[e.i] = e.thumb; const im = new Image(); im.onload = () => { if (drawn[e.i] !== e.thumb) return; ax.drawImage(im, cx, cy, CELL, CELL); atlasT.needsUpdate = true; }; im.src = e.thumb; }
    }
    const col = e.kind === 'win' ? [1, .8, .45] : e.kind === 'mood' ? C((MOODS[e.mood] || MOODS.calm)[1]).lerp(K.snow, .3).toArray() : [.72, .86, 1];
    e.star = starAt(e.i); star.push([e.star, col, e.kind === 'win' ? 17 : 12, e.i]);
  }
  for (let k = 1; k < items.length; k++) if (monthOf(items[k].i) === monthOf(items[k - 1].i)) { seg.push(...items[k - 1].star, ...items[k].star); segB.push(items[k].i, items[k].i); }
  const swap = (m, g) => { m.geometry.dispose(); m.geometry = g; };
  swap(plants, B.geo()); points(halos.geometry = new T.BufferGeometry(), halo);
  for (let i = 0; i < 90; i++) { const r = rng(i + 4000), a = r() * TAU, e = Math.asin(.03 + r() * .9); star.push([[Math.cos(a) * Math.cos(e) * 800, Math.sin(e) * 800, Math.sin(a) * Math.cos(e) * 800], [.4, .5, .68], 2.6 + r() * 2, -50]); }
  points(stars.geometry = new T.BufferGeometry(), star);
  { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(seg, 3)); g.setAttribute('aBirth', new T.Float32BufferAttribute(segB, 1)); swap(lines, g); }
  { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pp, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(pu, 2)); g.setAttribute('aBase', new T.Float32BufferAttribute(pb, 3)); g.setAttribute('aBirth', new T.Float32BufferAttribute(pd, 1)); g.setAttribute('aGlow', new T.Float32BufferAttribute(pd.map(() => 0), 1)); swap(photos, g); }
  // the wish at the summit grows with every day added; a boat marks the landing
  const P = builder(), n = items.length, s = .5 + 1.15 * Math.sqrt(n / 365), ty = height(0, 0); P.item(0, ty, 0, .4, s, -50);
  P.add(G.cyl, K.stone, 0, -.1, 0, 1 / s, .22 / s, 1 / s); P.add(G.cyl, K.bark, 0, 0, 0, .3, 2.6); P.add(G.cyl, K.bark, 0, 1.4, 0, .13, 1.6, .13, 0, 0, .8); P.add(G.cyl, K.bark, 0, 1.2, 0, .13, 1.7, .13, .3, 0, -.85);
  const leaf = [K.leaf2, K.leaf, K.gold, K.pink], blobs = 4 + Math.round(n / 365 * 10); for (let i = 0; i < blobs; i++) { const a = i * 2.4, d = i ? .7 + Math.sqrt(i) * .3 : 0; P.add(G.blob, leaf[i < 4 ? i % 2 : i % 4], Math.cos(a) * d, 3.1 + (i % 3) * .5 - d * .25, Math.sin(a) * d, 1 - i * .02, .85 - i * .015, 1 - i * .02, 0, a, 0, .1); }
  if (seed) for (let i = 0; i < 7; i++) P.add(G.gem, K.lamp, Math.cos(i * .9) * 1.15, 1.75 + i % 3 * .3, Math.sin(i * .9) * 1.15, .1, .1, .1, 0, 0, 0, 2);
  wish = { pos: [0, ty + 2.6 * s, 0], wish: true };
  const q = at(7), ba = Math.atan2(q.z, q.x), br = coast(ba) + 1.6; P.item(Math.cos(ba) * br, .02, Math.sin(ba) * br, 1.1, 1.25, -50);
  P.add(G.box, K.boat, 0, .22, 0, 2, .42, .8); P.add(G.cone, K.boat, 1, .22, 0, .3, .75, .56, 0, 0, -1.57); P.add(G.box, K.frame, 0, .45, 0, 2.05, .07, .88); P.add(G.cyl, K.bark, .15, .3, 0, .05, 2.5); P.add(G.cone, K.sail, -.32, .75, 0, .62, 1.9, .04);
  swap(props, P.geo());
  for (let i = 0; i < N; i++) stones.setColorAt(i, i === today ? K.lamp : has.has(i) ? K.frame : i < today ? K.straw : K.stone); stones.instanceColor.needsUpdate = true;
  beacon.visible = today >= 0 && today < N && !has.has(today); if (beacon.visible) { const p = at(today); beacon.position.set(p.x, p.y, p.z); }
  gulls.forEach((g, i) => g.visible = i < Math.floor(n / 30) + (n ? 1 : 0)); paint(items); gl.shadowMap.needsUpdate = true;
}

/* ---------- time of day ---------- */
const TIMES = { day: ['#3c9bd6', '#dbf2ee', '#1d8fa8', '#86dfc9', '#fff1d6', 3.1, '#d3ecff', '#a59a72', 2.1, 0, '#ffffff'], dusk: ['#54659f', '#ffbf94', '#417a9c', '#a4cdbb', '#ffb078', 3, '#dcc6e6', '#93705e', 1.8, .5, '#ffe0d0'], night: ['#0a1838', '#2b5078', '#0f2f4e', '#2a6a85', '#a8c4ff', 1.15, '#7f9ee0', '#27324a', 1.15, 1, '#7288b0'] };
let now = null, goal = null;
const parse = t => t.map(v => typeof v === 'string' ? C(v) : v);
function setTime(n, jump) { goal = parse(TIMES[n]); if (!now || jump || still) now = parse(TIMES[n]); if (mode === 'orbit' && overview) home(); timeName = n; }
let timeName = 'day';

/* ---------- camera ---------- */
let mode = 'orbit', overview = true, yaw = 0, pitch = .2, dist = 72, target = new T.Vector3(0, 6, 0), t = 0, playing = false, speed = 2, dockH = 180, idle = 0, kfast = 0, endDay = 364, dayGoal = 1000, cb = {};
const pos = new T.Vector3(0, 22, 120), look = new T.Vector3(0, 6, 0), gp2 = new T.Vector3(), gl2 = new T.Vector3();
const fit = () => clamp(94 / (.828 * cam.aspect), 64, 170);
function home(name) { clearTimeout(enter.t); rush = 0; mode = 'orbit'; overview = true; playing = false; const nt = (name || (goal && goal[9] === 1 ? 'night' : 'day')) === 'night'; pitch = nt ? .09 : .23; target.set(0, nt ? 15 : 7, 0); dist = fit(); dayGoal = 380; kfast = 0; cb.view && cb.view(); }
function focus(o) { mode = 'orbit'; overview = false; playing = false; dayGoal = 380; target.set(...o.pos); yaw = o.wish ? yaw : Math.atan2(o.pos[0], o.pos[2]) + .25; pitch = .3; dist = o.wish ? 15 : 9.5; kfast = 0; cb.view && cb.view(); }
// walk up to a day's photo, then hand over to the full-screen view
function enter(o, done) { if (!o.frame || still) return done(); mode = 'orbit'; overview = false; playing = false; dayGoal = 380; target.set(...o.frame); yaw = o.face; pitch = .03; dist = 2.1; kfast = 0; rush = 1; cb.view && cb.view(); clearTimeout(enter.t); enter.t = setTimeout(() => { rush = 0; done(); }, 1500); }
let rush = 0, held = false;
function scrub(d) { mode = 'path'; overview = false; playing = false; t = d; cb.view && cb.view(); }
function fly(from, to) { mode = 'path'; overview = false; playing = true; t = from; endDay = to; const span = Math.max(1, to - from); speed = span / clamp(span * 1.1, 7, 125); cb.view && cb.view(); }
function resize() { const w = innerWidth, h = innerHeight; gl.setSize(w, h, false); cam.aspect = w / h; haloMat.uniforms.uH.value = h * PR * 1.2; cam.setViewOffset(w, h, 0, dockH * .5, w, h); cam.updateProjectionMatrix(); if (overview) dist = fit(); }
addEventListener('resize', resize);

const ptr = new Map(); let moved = 0, pinch = 0;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); if (ptr.size === 1) moved = 0; pinch = 0; });
canvas.addEventListener('pointermove', e => { const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; ptr.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); if (moved < 7) return; idle = 0; kfast = 1;
  if (ptr.size === 2) { const [a, b] = [...ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
  if (mode === 'path') { return; } yaw -= dx * .006; pitch = clamp(pitch + dy * .005, .03, 1.35); });
const up = e => { if (!ptr.delete(e.pointerId)) return; if (e.type === 'pointerup' && moved < 7 && !ptr.size) tap(e.clientX, e.clientY); pinch = 0; };
canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
const zoom = k => { if (mode === 'path') return; dist = clamp(dist * k, 5, 190); idle = 0; kfast = 1; };
canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(clamp(e.deltaY, -90, 90) * .0018)); }, { passive: false });
canvas.addEventListener('keydown', e => { const m = { ArrowLeft: [-.14, 0], ArrowRight: [.14, 0], ArrowUp: [0, .08], ArrowDown: [0, -.08] }[e.key]; if (m && mode === 'orbit') { yaw += m[0]; pitch = clamp(pitch + m[1], .03, 1.35); idle = 0; e.preventDefault(); } if (e.key === '+' || e.key === '=') zoom(.88); if (e.key === '-') zoom(1.14); });
const pv = new T.Vector3();
function hidden(p) { for (let k = 1; k < 24; k++) { const f = k / 26, x = mix(p[0], pos.x, f), y = mix(p[1], pos.y, f), z = mix(p[2], pos.z, f); if (y < height(x, z) - .1) return true; } return false; }
function tap(x, y) { let best = null, bd = 42; for (const o of [...items, wish]) { if (!o || !o.pos) continue; pv.set(...o.pos).project(cam); if (pv.z > 1) continue; const d = Math.hypot((pv.x + 1) / 2 * innerWidth - x, (1 - pv.y) / 2 * innerHeight - y); if (d < bd && !hidden(o.pos)) { bd = d; best = o; } } cb.tap && cb.tap(best); }

let last = performance.now(), growing = 0;
function frame(ms) {
  requestAnimationFrame(frame); const dt = Math.min(.05, (ms - last) / 1000); last = ms; if (!now || held) return;
  if (!still) U.uTime.value += dt; const f = 1 - Math.exp(-dt * 2.4);
  for (let i = 0; i < now.length; i++) now[i].isColor ? now[i].lerp(goal[i], f) : now[i] = mix(now[i], goal[i], f);
  S.uTop.value.copy(now[0]); S.uHor.value.copy(now[1]); S.uSea.value.copy(now[2]); S.uShal.value.copy(now[3]); S.uSun.value.copy(now[4]); sun.color.copy(now[4]); sun.intensity = now[5]; hemi.color.copy(now[6]); hemi.groundColor.copy(now[7]); hemi.intensity = now[8]; U.uNight.value = now[9]; cloudMat.color.copy(now[10]); photoMat.color.setScalar(1 - now[9] * .35);
  if (mode === 'path') {
    if (playing) { t += dt * speed; if (t >= endDay) { t = endDay; playing = false; cb.end && cb.end(); } cb.t && cb.t(t); }
    dayGoal = t + 5; U.uDay.value = dayGoal; gl.shadowMap.needsUpdate = playing && (frame.k = !frame.k) || !playing && Math.abs(t - (frame.t || 0)) > .01; frame.t = t;
    const a = at(t - 5.5), r = Math.hypot(a.x, a.z), b = at(Math.min(364, t + 1.5)); gp2.set(a.x + a.x / r * 2.4, a.y + 3.9, a.z + a.z / r * 2.4); gl2.set(b.x, b.y + .9, b.z);
    if (t > 356) { const k = smooth(356, 364, t); gl2.lerp(pv.set(0, 17, 0), k * .6); gp2.multiplyScalar(1 + k * .35); }
  } else {
    if (U.uDay.value < dayGoal) { U.uDay.value = Math.min(dayGoal, U.uDay.value + dt * 220); gl.shadowMap.needsUpdate = true; }
    idle += dt; if (overview && !still && idle > 4) yaw += dt * .025;
    gl2.copy(target); gp2.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  }
  if (U.uNewT.value < 1) { growing += dt / 1.8; const x = Math.min(1, growing); U.uNewT.value = x >= 1 ? 1 : Math.max(.001, 1 - Math.pow(2, -9 * x) * Math.cos(x * 9)); gl.shadowMap.needsUpdate = true; }
  const s = still ? 1 : 1 - Math.exp(-dt * (kfast ? 9 : rush ? 3.6 : mode === 'path' ? 3.4 : 2.1)); pos.lerp(gp2, s); look.lerp(gl2, s); pos.y = Math.max(pos.y, height(pos.x, pos.z) + .9, .8);
  cam.position.copy(pos); cam.lookAt(look); sky.position.copy(pos); stars.position.set(pos.x, 0, pos.z); lines.position.copy(stars.position); clouds.rotation.y = U.uTime.value * .004;
  gulls.forEach((g, i) => { if (!g.visible) return; const a = U.uTime.value * (.16 + i * .008) + i * 2.1, R = 17 + i * 2.3; g.position.set(Math.cos(a) * R, 17 + i % 4 * 1.6, Math.sin(a) * R); g.rotation.y = -a; const w = Math.sin(U.uTime.value * 5 + i) * .35 + .15; g.children[0].rotation.z = w; g.children[1].rotation.z = -w; });
  gl.render(scene, cam);
}
resize(); setTime('day', true); requestAnimationFrame(frame);
return { ok: true, build, setTime, home, focus, enter, hold(v) { held = v; }, scrub, fly, pause() { playing = false; }, resume() { if (t < endDay) playing = true; }, get playing() { return playing; }, get mode() { return mode; }, get overview() { return overview; }, get t() { return t; },
  grow(i) { U.uNew.value = i; growing = 0; U.uNewT.value = still ? 1 : .001; gl.shadowMap.needsUpdate = true; }, dock(h) { dockH = h; resize(); }, items: () => items, on(o) { cb = o; }, dateOf, at, info: () => gl.info.render };
})();

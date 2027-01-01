// Shared shapes, textures and materials for the ship and the shores.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2, c3 = (x, y, z) => new T.Vector3(x, y, z);
// Phones and tablets get the lighter version.
export const LOW = matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 600 || (navigator.hardwareConcurrency || 8) < 4;
export const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const h1 = n => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
// The same "random" numbers every time, so the ship always looks the same.
let sd = 1; export const R = () => h1(++sd * 1.37);
const h2 = (x, y) => h1(x * 1.13 + y * 57.31), sm = t => t * t * (3 - 2 * t);
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j); return mix(mix(h2(i, j), h2(i + 1, j), u), mix(h2(i, j + 1), h2(i + 1, j + 1), u), v); };
export const fbm = (x, y, o = 5) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise(x, y); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; a *= .5; } return s; };
export const ridge = (x, y, o = 5) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { const n = 1 - Math.abs(noise(x, y) * 2 - 1); s += a * n * n; x = x * 2.07 + 5.3; y = y * 2.07 + 1.9; a *= .5; } return s; };

/* ---------- textures and materials ---------- */
export function tex(draw, s = 256) { const c = document.createElement('canvas'); c.width = c.height = s; draw(c.getContext('2d'), s); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
// Materials whose reflections or glow follow the weather.
export const lit = [], cloths = [];
export const reflective = m => (lit.push(m), m);
export const softT = tex((x, s) => { const g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); g.addColorStop(0, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, s, s); });
export const plankT = tex((x, s) => { for (let i = 0; i < 16; i++) { const v = 150 + R() * 80; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(0, i * 16, s, 16); x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(0, i * 16, s, 1.6); for (let k = 0; k < 16; k++) { x.fillStyle = `rgba(0,0,0,${R() * .17})`; x.fillRect(R() * s, i * 16 + R() * 15, 30 + R() * 80, 1); } } });
plankT.wrapS = plankT.wrapT = T.RepeatWrapping;
export const std = (o = {}) => reflective(new T.MeshStandardMaterial({ vertexColors: true, roughness: .88, side: T.DoubleSide, ...o }));
export const mat = (color, o = {}) => reflective(new T.MeshStandardMaterial({ color, ...o }));
export const woodM = std({ map: plankT, bumpMap: plankT, bumpScale: 1.5 }), bark = mat('#4a3a2c', { roughness: 1 }), ironM = mat('#8b8a86', { metalness: .85, roughness: .38 });
export const cloth = map => { const m = reflective(new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: 1, alphaTest: .5, emissive: '#fff', emissiveMap: map, emissiveIntensity: .1 })); cloths.push(m); return m; };
export const glow = (color, size, opacity) => { const s = new T.Sprite(new T.SpriteMaterial({ map: softT, color, opacity, depthWrite: false, blending: T.AdditiveBlending, fog: false })); s.scale.setScalar(size); return s; };

/* ---------- shapes ---------- */
export const limb = (x0, y0, z0, x1, y1, z1, r0, r1) => { const a = c3(x0, y0, z0), d = c3(x1, y1, z1).sub(a), l = d.length(), g = new T.CylinderGeometry(r1, r0, l, 7).translate(0, l / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(c3(0, 1, 0), d.normalize())); return g.translate(x0, y0, z0); };
export const col = (g, c) => { g = g.index ? g.toNonIndexed() : g; const k = new T.Color(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([k.r, k.g, k.b], i); g.setAttribute('color', new T.BufferAttribute(a, 3)); if (!g.attributes.normal) g.computeVertexNormals(); if (!g.attributes.uv) g.setAttribute('uv', new T.BufferAttribute(new Float32Array(a.length / 3 * 2), 2)); return g; };
export const grid = (f, n, m) => { const p = [], u = [], ix = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { p.push(...f(i / n * 2 - 1, j / m)); u.push(i / n, j / m); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * (m + 1) + j, b = a + m + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
export const box = (w, h, d, x, y, z, c, rx = 0, ry = 0, rz = 0) => col(new T.BoxGeometry(w, h, d).applyMatrix4(new T.Matrix4().makeRotationFromEuler(new T.Euler(rx, ry, rz))).translate(x, y, z), c);
const plain = g => { g = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; };
export const mesh = (list, m) => { const q = new T.Mesh(mergeGeometries(list.map(plain)), m); q.castShadow = q.receiveShadow = true; return q; };
/** Joins everything that shares a material into one mesh, so a figure of fifty parts draws in a few steps. */
export function bake(g) {
  g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(), by = new Map(), gone = [];
  g.traverse(o => { if (!o.isMesh || o.isInstancedMesh) return; const q = plain(o.geometry).applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld)); if (!q.attributes.uv) q.setAttribute('uv', new T.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); const k = o.material; (by.get(k) || by.set(k, []).get(k)).push(q); gone.push(o); });
  gone.forEach(o => { o.removeFromParent(); o.geometry.dispose(); }); for (const [m, l] of by) g.add(mesh(l, m)); return g;
}
const O = new T.Object3D();
export function inst(g, m, list, cast = true) { const I = new T.InstancedMesh(g, m, list.length); list.forEach((o, i) => { O.position.set(o.x, o.y, o.z); O.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); O.scale.set(o.s, o.sy || o.s, o.sz || o.s); O.updateMatrix(); I.setMatrixAt(i, O.matrix); if (o.c) I.setColorAt(i, o.c); }); I.castShadow = cast; I.receiveShadow = true; I.frustumCulled = false; return I; }

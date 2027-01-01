// The noise used by the sky, the sea and the ground, and the sky itself with its northern lights.
import * as T from 'three';
import { LOW } from './kit.js';

const HASH = 'float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}\n';
/** 3D noise for the ground. */
export const NOISE = `float h3(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);vec2 o=vec2(0,1);return mix(mix(mix(h3(i),h3(i+o.yxx),f.x),mix(h3(i+o.xyx),h3(i+o.yyx),f.x),f.y),mix(mix(h3(i+o.xxy),h3(i+o.yxy),f.x),mix(h3(i+o.xyy),h3(i+1.),f.x),f.y),f.z);}float f3(vec3 p){float s=0.,a=.5;p+=50.;for(int i=0;i<${LOW ? 3 : 5};i++){s+=a*n3(p);p=p.yzx*2.03+3.1;a*=.5;}return s;}\n`;
/** Cloudy noise, baked once into a repeating picture: one look-up instead of five layers of maths. */
export const SOFT = 'uniform sampler2D nT;float fb(vec2 p){return texture2D(nT,p/16.).r;}\n';
export const soft = { value: null };
export function bakeNoise(gl) {
  const size = LOW ? 512 : 1024, rt = new T.WebGLRenderTarget(size, size, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, anisotropy: 4 });
  const m = new T.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: 'varying vec2 u;void main(){u=uv*16.;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: HASH + 'varying vec2 u;float n(vec2 p,float w){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);vec2 o=vec2(0,1);return mix(mix(h(mod(i,w)),h(mod(i+o.yx,w)),f.x),mix(h(mod(i+o.xy,w)),h(mod(i+1.,w)),f.x),f.y);}void main(){float s=0.,a=.5,w=16.;vec2 p=u;for(int i=0;i<5;i++){s+=a*n(p+float(i)*3.,w);p*=2.;w*=2.;a*=.5;}gl_FragColor=vec4(s,s,s,1.);}' });
  const q = new T.Mesh(new T.PlaneGeometry(2, 2), m), s = new T.Scene(); q.frustumCulled = false; s.add(q); gl.setRenderTarget(rt); gl.render(s, new T.Camera()); gl.setRenderTarget(null); m.dispose(); q.geometry.dispose(); soft.value = rt.texture;
}

const V = () => ({ value: new T.Vector3() });
export const skyU = { s: V(), top: V(), hor: V(), low: V(), cc: V(), cov: { value: 0 }, nt: { value: 0 }, sc: { value: new T.Color() }, t: { value: 0 }, fl: { value: 0 }, nT: soft };
export const skyM = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: skyU,
  vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: HASH + SOFT + `varying vec3 v;uniform vec3 s,top,hor,low,cc,sc;uniform float cov,nt,t,fl;void main(){vec3 d=normalize(v);float y=max(d.y,0.);
  vec3 c=mix(hor,top,pow(smoothstep(0.,.62,y),.6));float q=max(dot(d,s),0.);c+=sc*(pow(q,7.)*.22+pow(q,60.)*.5)*(1.-nt*.85);
  if(cov>0.){vec2 p=d.xz/(y+.14)*1.1+4.+vec2(t*.006,t*.01);float f=fb(p+fb(p*.6+t*.002)*.7),k=smoothstep(1.-cov,1.-cov+.28,f+.05),l=fb(p+s.xz*.18);c=mix(c,mix(cc,cc*.52+hor*.14,smoothstep(.38,.72,l)),k*.88*smoothstep(0.,.1,y));}
  c+=vec3(.5,.6,.85)*fl*(.25+.5*pow(max(dot(d,normalize(vec3(-.24,.2,-1.))),0.),6.));
  if(nt>.5){vec3 b=normalize(vec3(.55,.5,-.15));float g=exp(-pow(dot(d,b)*3.6,2.)),w=fb(d.xy*5.+d.z*3.);c+=g*(vec3(.13,.12,.19)*w*w*1.9+vec3(.07,.045,.04)*smoothstep(.45,.75,fb(d.yx*9.+2.)))*smoothstep(.0,.3,y);
   float au=atan(d.x,d.z)-.15;for(int i=0;i<3;i++){float o=float(i),base=.2+o*.085+.075*sin(au*(2.3+o)+o*2.1+1.+t*.05)+.04*sin(au*7.+o-t*.08),e=y-base,ray=.35+.9*fb(vec2(au*(26.+o*9.)+t*.12,o*5.+y*1.2)),m=smoothstep(-.012,.02,e)*exp(-max(e,0.)*(13.+o*3.))*smoothstep(1.5,.5,abs(au+.15*o));c+=m*ray*(mix(vec3(.05,.85,.42),vec3(.34,.12,.7),smoothstep(.02,.16,e)))*(.27-.05*o);}
   vec2 g2=vec2(atan(d.x,-d.z)*190.,d.y*190.);for(int i=0;i<2;i++){vec2 u=g2*(1.+float(i)*.8),id=floor(u);float r=h(id+float(i)*17.);vec2 o=vec2(h(id+3.),h(id+9.))*.6+.2;float z=length(fract(u)-o);c+=step(.962-g*.05,r)*smoothstep(.22,.0,z)*(.25+2.2*pow(h(id+5.),5.))*(.8+.2*sin(t*2.+r*900.))*mix(vec3(.7,.82,1.2),vec3(1.2,.95,.75),h(id+7.))*smoothstep(.02,.2,y);}}
  c=mix(c,low,smoothstep(0.,-.12,d.y));gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }` });

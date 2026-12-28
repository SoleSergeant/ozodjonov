// The tea itself: a small WebGL picture laid over the bowl. The tea is a flat surface at some height in a round bowl,
// so it narrows as it empties and gathers on one side when the bowl is tilted.
const VERTEX = 'attribute vec2 a;varying vec2 p;void main(){p=a;gl_Position=vec4(a,0.,1.);}';
const FRAGMENT = `precision highp float;varying vec2 p;uniform sampler2D bowl;uniform float level,time,pour,steam;uniform vec2 slope,hit;
float hash(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5);}
float noise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float cloud(vec2 q){return noise(q)*.55+noise(q*2.1+3.)*.3+noise(q*4.3+7.)*.15;}
float wall(float r){return .65*pow(clamp((r-.55)/.42,0.,1.),1.6);}
float wave(vec2 q){float d=length(q-hit);return pour*.016*sin(d*46.-time*17.)*exp(-d*4.2)+pour*.006*sin(d*21.-time*11.+2.)*exp(-d*1.6)+.0022*(noise(q*5.+time*.6)-.5);}
void main(){
  vec2 q=p*1.05;float r=length(q);
  float depth=level*.36+dot(slope,q)-wall(r)-step(level,.001);
  vec4 c=vec4(0.);
  if(depth>0.&&r<.985){
    vec2 e=vec2(.006,0.);float w=wave(q);vec2 n=vec2(wave(q+e.xy)-w,wave(q+e.yx)-w)/e.x;
    vec2 seen=p-(n*.55+q*.05)*depth;
    vec3 floorColour=texture2D(bowl,vec2(seen.x,-seen.y)*.5+.5).rgb;
    vec3 tea=floorColour*exp(-(depth+.05)*vec3(.85,1.75,7.6))*1.12;
    vec2 m=q*.42+n*1.5+slope*.9-vec2(-.17,.2);                       /* the window, seen in the tea */
    float pane=smoothstep(.075,.06,abs(abs(m.x+m.y*.35)-.085))*smoothstep(.13,.11,abs(m.y));
    tea+=vec3(1.,.96,.88)*pane*.3+vec3(.9,.8,.6)*max(0.,dot(n,vec2(-.6,.8)))*.35;
    tea+=vec3(1.,.86,.5)*smoothstep(.022,.004,depth)*.22;             /* the bright line where it meets the bowl */
    c=vec4(tea,1.)*smoothstep(0.,.008,depth);
  }
  vec2 s=vec2(p.x*1.5+.35*sin(p.y*2.+time*.35),p.y*1.1-time*.23);
  float a=steam*smoothstep(.42,.85,cloud(s*1.7+cloud(s*2.3)))*smoothstep(1.,.25,length(p*vec2(1.15,1.)))*.34;
  gl_FragColor=c*(1.-a)+vec4(vec3(1.,.98,.95)*a,a);
}`;

export type Tea = { level: number; slope: [number, number]; pour: number; steam: number; hit: [number, number] };

/** Returns a function that draws the tea, or null where WebGL is missing. */
export async function liquid(canvas: HTMLCanvasElement, picture: HTMLImageElement): Promise<((t: Tea, seconds: number) => void) | null> {
  await picture.decode().catch(() => {});
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true });
  if (!gl || !picture.naturalWidth) return null;
  const program = gl.createProgram()!;
  for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(program, s);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(program, 0, 'a');
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'a'), 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const at = Object.fromEntries(['level', 'time', 'pour', 'steam', 'slope', 'hit'].map((n) => [n, gl.getUniformLocation(program, n)]));
  return (t, seconds) => {
    const size = Math.min(900, Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio)));
    if (canvas.width !== size) { canvas.width = canvas.height = size; gl.viewport(0, 0, size, size); }
    gl.uniform1f(at.level, t.level); gl.uniform1f(at.time, seconds); gl.uniform1f(at.pour, t.pour); gl.uniform1f(at.steam, t.steam);
    gl.uniform2f(at.slope, t.slope[0], -t.slope[1]); gl.uniform2f(at.hit, t.hit[0], -t.hit[1]); // the page counts down, WebGL up
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

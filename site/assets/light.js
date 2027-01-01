// The little candle on the home page. The photo is Tara's own, and CROP is the part of it that shows (style.css has the same numbers). Everything lit is worked out from it in the browser:
// the background goes dark, the flame lights the wax, the box and the table, and the glow follows the flicker.
// The numbers in FRAG are places in that photo (1100 x 880), so another photo would need its own.
const CROP = [552, 150, 378, 595];
const FRAG = `precision highp float;
uniform sampler2D pic; uniform vec2 size; uniform vec4 crop; uniform float t, lit, grow;
float h(float n){return fract(sin(n*91.345)*47453.5453);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h(i),h(i+1.),f)*2.-1.;}
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y)*2.-1.;}
void main(){
  vec2 uv=gl_FragCoord.xy/size, p=crop.xy+vec2(uv.x,1.-uv.y)*crop.zw;
  vec3 photo=pow(texture2D(pic,p/vec2(1100.,880.)).rgb,vec3(2.2));
  float fl=1.+.05*n1(t*2.3)+.035*n1(t*5.7+9.)+.02*n1(t*11.+4.);
  vec2 wick=vec2(735.,322.), L=wick+vec2(n1(t*1.1)*3.,-62.);
  // light falling on the scene
  vec2 d=(p-L)*vec2(1.,1.12); float r=length(d);
  float fall=1./(1.+pow(r/185.,2.2)); fall*=1.-smoothstep(300.,980.,r)*.55;
  // the jar's own front, and the table just below it, sit in its shadow
  float below=smoothstep(380.,450.,p.y), jar=smoothstep(205.,160.,abs(p.x-741.))*(1.-smoothstep(600.,760.,p.y));
  float pool=1.-smoothstep(.45,1.25,length((p-vec2(745.,650.))/vec2(330.,300.)));
  float shade=mix(1.,.22,below*jar)*mix(1.,.30,below*pool);
  // soft wax, glowing from inside
  float wax=1.-smoothstep(.72,1.06,length((p-vec2(735.,345.))/vec2(152.,57.)));
  float inner=1.-smoothstep(.9,1.04,length((p-vec2(740.,318.))/vec2(172.,80.)));
  vec3 warm=vec3(1.,.50,.19);
  vec3 col=photo*vec3(.010,.008,.009);
  col+=photo*warm*fall*shade*1.05*fl;
  col+=photo*vec3(1.,.5,.17)*inner*.55*fl;
  col+=vec3(1.,.47,.13)*wax*(.16+.5*exp(-length((p-vec2(735.,352.))*vec2(1.,2.2))/70.))*fl;
  // the flame
  float H=132.*grow*(1.+.05*n1(t*1.7+3.)+.025*n1(t*6.1)), y=(wick.y+9.-p.y)/H, fy=clamp(y,0.,1.);
  float lean=(n1(t*.9)*5.+n1(t*2.9+7.)*2.2)*fy*fy, wob=n2(vec2(p.y*.022+t*2.6,3.))*2.2*fy;
  float x=p.x-wick.x-lean-wob;
  float w=27.*grow*pow(fy+.02,.46)*pow(1.-fy,.72)*1.62+.001;
  float e=abs(x)/w, in1=step(0.,y)*step(y,1.);
  float body=(1.-smoothstep(.55,1.05,e))*in1, core=(1.-smoothstep(.0,.85,e))*in1;
  float up=smoothstep(.10,.42,fy), tip=1.-smoothstep(.72,1.,fy);
  vec3 f=mix(vec3(1.,.42,.07),vec3(1.,.80,.42),core)*body*(.35+2.5*core)*mix(.14,1.,up)*mix(.55,1.,tip);
  f+=vec3(1.,.93,.74)*pow(core,1.6)*up*tip*1.7;
  float base=exp(-pow((fy-.07)/.085,2.))*in1*smoothstep(.15,.9,e)*(1.-smoothstep(.85,1.12,e));
  f+=vec3(.07,.17,.75)*base*.9;
  vec2 g=p-(wick+vec2(lean*.5,-.45*H)); float gr=length(g*vec2(1.25,.9));
  vec3 halo=vec3(1.,.55,.2)*(.34*exp(-gr/46.)+.075*exp(-gr/170.))*fl*grow;
  float wk=(1.-smoothstep(3.,5.5,abs(p.x-wick.x-1.)))*smoothstep(312.,318.,p.y)*(1.-smoothstep(352.,366.,p.y));
  col*=1.-.75*wk*grow; col+=vec3(1.,.25,.04)*(1.-smoothstep(1.,5.,length(p-wick)))*.7*grow;
  col=mix(col,col*.35,body*up*.8)+f+halo;
  col=1.-exp(-col*1.55);
  col+=(h2(gl_FragCoord.xy+fract(t))-.5)*.006;
  gl_FragColor=vec4(pow(mix(photo,pow(max(col,0.),vec3(1.)),lit),vec3(1./2.2)),1.);
}`;
// Gets the drawing ready over the photo. Returns { set(on) }, or null if this browser can't draw it.
export function candle(img, canvas, still) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: still }); if (!gl) return null;
  const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
  const pr = gl.createProgram(); try { gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); } catch { return null; }
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null; gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const U = Object.fromEntries(['size', 't', 'lit', 'grow', 'crop'].map(k => [k, gl.getUniformLocation(pr, k)]));
  let on = false, lit = 0, last = 0, raf = 0, seen = true;
  const draw = t => {
    const w = Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 3)) || 264, hh = Math.round(w * CROP[3] / CROP[2]);
    if (canvas.width !== w) { canvas.width = w; canvas.height = hh; } gl.viewport(0, 0, w, hh);
    const s = lit * lit * (3 - 2 * lit); gl.uniform2f(U.size, w, hh); gl.uniform4f(U.crop, ...CROP); gl.uniform1f(U.t, still ? 2 : t); gl.uniform1f(U.lit, s); gl.uniform1f(U.grow, Math.max(.001, Math.min(1, lit * 1.6) * (1 + .12 * Math.sin(Math.min(1, lit * 1.3) * Math.PI))));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const tick = now => {
    const dt = Math.min(.05, (now - (last || now)) / 1000); last = now; lit = Math.max(0, Math.min(1, lit + (on ? dt / 1.3 : -dt / .6)));
    draw(now / 1000 % 1000); raf = (on || lit) && seen && !document.hidden ? requestAnimationFrame(tick) : 0; if (!on && !lit) canvas.classList.remove('on');
  };
  const go = () => { if (!raf && (on || lit)) { last = 0; raf = requestAnimationFrame(tick); } };
  canvas.addEventListener('webglcontextlost', () => { cancelAnimationFrame(raf); canvas.remove(); });
  document.addEventListener('visibilitychange', go);
  return { set(v) { on = v; if (v) canvas.classList.add('on'); if (still) { lit = v ? 1 : 0; draw(2); canvas.classList.toggle('on', v); } else go(); }, show(v) { seen = v; go(); } };
}

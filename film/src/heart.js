// Scenes 4 to 6, drawn live. J: the packed data of heart.py. A picture depends only on its frame number: draw(n). Same sums as heart.py and emulsion.c.
// Order: base (heat, silicon's pattern, the wave, the spark) + paths -> exposure; two blurs of it; then the fixed grains (emulsion.glsl) turn it into light.
async function heart(canvas, J, bakeSource, keep) {
  const gl = canvas.getContext("webgl2", {alpha: false, antialias: false, preserveDrawingBuffer: !!keep}); if (!gl || gl.getParameter(gl.MAX_DRAW_BUFFERS) < 5 || !gl.getExtension("EXT_color_buffer_float") || typeof DecompressionStream === "undefined") return null;
  const T = {float32: Float32Array, int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array}, raw = {};
  for (const k in J) if (J[k] && J[k].data) { const b = Uint8Array.from(atob(J[k].data), c => c.charCodeAt(0)); raw[k] = new T[J[k].type](await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()); }
  // ---- unpack
  const paths = k => { const m = J[k], b = raw[k], n = b.length/2, who = raw[k+"_who"], E = who.length/3, W = m.samples+1, out = new Int16Array(E*W*2).fill(-32768), P = n/2; let p = 0;
    for (let e = 0; e < E; e++) { out[e*W*2] = who[2*E+e]; let x = 0, y = 0, vx = 0, vy = 0; const s = who[e], z = who[E+e];
      for (let j = s; j < z; j++, p++) { let a = b[p] | b[n+p] << 8, c = b[P+p] | b[n+P+p] << 8; a = a >>> 1 ^ -(a & 1); c = c >>> 1 ^ -(c & 1); if (j - s < 2) { vx = a; vy = c; } else { vx += a; vy += c; } if (j === s) { x = a; y = c; } else { x += vx; y += vy; } out[(e*W+1+j)*2] = x; out[(e*W+1+j)*2+1] = y; } }
    return {W, E, out, t0: m.t0, dt: m.dt, q: m.q, samples: m.samples}; };
  const cub = t => { const a = t*t, b = a*t; return [.5*(-b+2*a-t), .5*(3*b-5*a+2), .5*(-3*b+4*a+t), .5*(b-a)]; };
  const wave = () => { const [L, h, w] = J.wave.shape, r = raw.wave, c = new Float32Array(h*w), H = 2*h, W = 2*w, out = new Float32Array(L*H*W), s = new Float32Array(h*w), row = new Float32Array(h*W), w0 = cub(.75), w1 = cub(.25);      // 0.4 nm steps to 0.2 nm, smooth curve
    for (let l = 0; l < L; l++) { for (let i = 0; i < h*w; i++) { c[i] += r[l*h*w+i]; s[i] = (c[i]/255)**2*J.wave.top; }
      for (let y = 0; y < h; y++) for (let X = 0; X < W; X++) { const o = X & 1, a = (X >> 1)-(o ? 0 : 1), k = o ? w1 : w0; let v = 0; for (let i = 0; i < 4; i++) v += k[i]*s[y*w+Math.min(w-1, Math.max(0, a-1+i))]; row[y*W+X] = v; }
      for (let Y = 0; Y < H; Y++) { const o = Y & 1, a = (Y >> 1)-(o ? 0 : 1), k = o ? w1 : w0; for (let X = 0; X < W; X++) { let v = 0; for (let i = 0; i < 4; i++) v += k[i]*row[Math.min(h-1, Math.max(0, a-1+i))*W+X]; out[(l*H+Y)*W+X] = Math.max(0, v); } } }
    return {L, H, W, out}; };
  const F = {}; { let o = 0; for (const k of J.keys) { const len = "eye r d f".split(" ").includes(k) ? 3 : 1; F[k] = [o, len]; o += len; } }
  const get = (n, k) => { const [o, l] = F[k]; return l === 1 ? raw.frames[o*J.n+n] : [0, 1, 2].map(i => raw.frames[(o+i)*J.n+n]); };
  // ---- programs
  const f = x => { x = String(x); return /[.e]/.test(x) ? x : x+"."; }, v2 = a => `vec2(${f(a[0])},${f(a[1])})`;
  const TOP = "#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DArray; precision highp isampler2D;\n", FULL = TOP+"void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}";
  const CAM = "uniform vec3 eye, r, d, f; uniform float z0, F, blur; uniform vec2 map;\n";
  const [hx, hy, nk, ln] = J.box;
  const BASE = TOP+CAM+`uniform sampler2D cell, bond, h4, ha, hb; uniform sampler2DArray wave; uniform float t4, a4, one4, weave4, heat4, cs, ch, cw, cx, cy, t5, a5, t6, a6, one6, heat6, photon, wv; out vec4 o;
float lo(float v, float s){ return 1./(1.+exp(clamp(v/s, -40., 40.))); }
float tile(sampler2D p, vec2 x){ vec2 n = vec2(textureSize(p, 0)); return textureLod(p, (x.yx/.5431*n.yx+.5)/n, 0.).r; }
float tab(sampler2D p, float a, float b){ vec2 n = vec2(textureSize(p, 0)); return a < 0. || b < 0. || a >= n.x-1. || b >= n.y-1. ? 0. : textureLod(p, (vec2(a, b)+.5)/n, 0.).r; }
void side(vec2 q, sampler2D h, inout vec3 e){ float s = max(lo(abs(q.x)-${f(hx)}, 1.6)*lo(abs(q.y)-${f(hy)}, 1.6), abs(q.y) >= ${f(hy)} ? lo(abs(q.x)-${f(nk)}, 1.6)*lo(abs(q.y)-${f(hy+ln)}, 1.1) : 0.); e.x += .02*a6*s; e.y += heat6*s*tab(h, q.y+25.5, (clamp(t6, 1151., 4600.)-1150.)/100.); }
void main(){ vec2 s = (gl_FragCoord.xy-map*.5)/(F*map.x); vec3 g = f+s.x*r+s.y*d, e = vec3(0.); float t = -eye.z/min(g.z, -1e-3); vec2 x = eye.xy+t*g.xy, w = x-${v2(J.w5)};
  if (a4 > 0. || one4 > 0.) { float m = lo(abs(x.y)-12.5, .25), b = tile(bond, x); e.x += weave4*b*b*m; e.y += heat4*tab(h4, x.x+41.5, (t4-342.5)/25.)*m; }
  float c = ch > 0. || a5 > 0. ? 1.+wv*(tile(cell, w)-1.) : 0.;
  if (ch > 0.) { vec2 k = x-vec2(cx, cy); e.x += 1.05*pow(ch*exp(-dot(k, k)*.5/(cs*cs)*1.7/1.5)*(1.+cw*(c-1.)), 1.5); }
  if (a5 > 0.) { vec3 n = vec3(textureSize(wave, 0)); vec2 u = (w-WAVE0)/.2; float l = t5*3., k = floor(l); if (all(greaterThanEqual(u, vec2(0.))) && all(lessThan(u, n.xy-1.))) { vec2 z = (u+.5)/n.xy; e.x += a5*1.05*pow(mix(textureLod(wave, vec3(z, k), 0.).r, textureLod(wave, vec3(z, k+1.), 0.).r, l-k)*c, 1.5); } }
  if (a6 > 0. || one6 > 0.) { side(${v2(J.far)}-x, ha, e); side(x-${v2(J.w6)}, hb, e); if (photon > 0.) { vec2 k = x-${v2(J.photon)}; float q = dot(k, k)*.5; e.z += photon*(5.*exp(-q/.04)+.35*exp(-q/.81)); } }
  o = vec4(e, 1.); }`.replace("WAVE0", v2([J.wave.x0-.1, J.wave.y0-.1]));
  // one piece of path for each instance; the last piece of an electron is its knot
  const PATHV = TOP+CAM+`uniform highp isampler2D P; uniform float t, t0, dt, q, mem, amp, one, swell, sg; uniform vec2 off, pen, style; uniform int S, mode; flat out vec4 A; flat out vec2 B; out vec2 l;
bool at(int e, int j, out vec2 p){ ivec2 v = texelFetch(P, ivec2(j+1, e), 0).xy; p = vec2(v)*q*sg+off; return j >= 0 && j < textureSize(P, 0).x-1 && v.x > -32768; }
vec4 see(vec2 p){ vec3 c = vec3(p, 0.)-eye; float z = max(dot(c, f), .5), k = F*map.x/z; return vec4(vec2(dot(c, r), dot(c, d))*k+map*.5, k, blur*abs(z/z0-1.)); }
const vec3 SH[3] = vec3[3](${J.sheet.map(s => `vec3(${s.map(f)})`)});
void main(){ gl_Position = vec4(2., 2., 2., 1.); A = vec4(0.); B = vec2(0.); l = vec2(0.); int e = gl_InstanceID/(S+1), i = gl_InstanceID%(S+1), who = texelFetch(P, ivec2(0, e), 0).x; bool me = who == 3; if (mode == 1 && me || mode == 2 && !me) return;
  float u = (t-t0)/dt; int j = int(u); float fr = u-float(j); vec2 a, b, n0, n1, now; bool alive = at(e, j, n0) && at(e, j+1, n1); now = mix(n0, n1, fr);
  float g = me ? one : amp; if (g <= 0.) return; vec3 c = mode == 0 ? vec3(style, 0.) : SH[me ? 0 : who]; if (mode > 0 && alive) c.xy *= 1.-.65*smoothstep(6.5, 11., abs(now.x)); float soft = me || mode == 0 ? 0. : length(vec2(c.z, swell));
  vec4 p0, p1; float s, h, w0 = 0., w1 = 1.;
  if (i == S) { if (!alive) return; p0 = p1 = see(now); s = length(vec2(pen.y, length(vec2(soft, p0.w)))); h = g*c.y*(pen.y/s)*(pen.y/s); s *= p0.z; }
  else { int k = j-i; if (!at(e, k, a)) return; if (i == 0) { if (!alive) return; b = now; } else if (!at(e, k+1, b)) return; float a0 = (float(i)+fr)*dt, a1 = i == 0 ? 0. : a0-dt; if (a0 == a1) return;
    p0 = see(a); p1 = see(b); s = .5*(length(vec2(pen.x, length(vec2(soft, p0.w))))+length(vec2(pen.x, length(vec2(soft, p1.w))))); h = g*c.x*(a0-a1)*9./mem*(pen.x/s)*(pen.x/s); s *= .5*(p0.z+p1.z);
    w0 = exp(-a0/mem)*(1.-clamp(a0/mem-2.2, 0., 1.)); w1 = exp(-a1/mem)*(1.-clamp(a1/mem-2.2, 0., 1.)); }
  if (h < 1e-4) return; float R = 3.*s; if (s < .6) { h *= s/.6; s = .6; R = 1.8; } vec2 m = p1.xy-p0.xy; float L = length(m); if (L < .02) { L = 0.; m = vec2(1., 0.); } else { m /= L; h *= s*1.2533141/L; }
  vec2 z = vec2((gl_VertexID & 1) == 0 ? -R : L+R, (gl_VertexID & 2) == 0 ? -R : R), y = p0.xy+m*z.x+vec2(-m.y, m.x)*z.y; A = vec4(L, s, h, w0); B = vec2(w1, 0.); l = z; gl_Position = vec4(y/map*2.-1., 0., 1.); }`;
  const PATHF = TOP+`flat in vec4 A; flat in vec2 B; in vec2 l; out vec4 o; float erf(float x){ float y = x*x; return sign(x)*sqrt(1.-exp(-y*(1.2732395+.147*y)/(1.+.147*y))); }
void main(){ float q = -.5/(A.y*A.y); o = vec4(A.x == 0. ? A.z*B.x*exp(q*dot(l, l)) : A.z*exp(q*l.y*l.y)*(erf(l.x*.70710678/A.y)-erf((l.x-A.x)*.70710678/A.y))*mix(A.w, B.x, clamp(l.x/A.x, 0., 1.)), 0., 0., 0.); }`;
  const ADD = TOP+"uniform sampler2D low; uniform vec2 map; out vec4 o; void main(){ o = vec4(textureLod(low, gl_FragCoord.xy/map, 0.).r, 0., 0., 0.); }";
  const EXPO = TOP+`uniform sampler2D E, coat; vec3 expo(vec2 uv){ vec3 e = textureLod(E, uv, 0.).rgb; float s = e.x+e.y+e.z+1e-6, x = s*(.7+.6*textureLod(coat, uv, 0.).r), own = x/(x+${f(J.fog)}); return vec3(1.-exp(-x-${f(J.fog)}), e.y/s*own, e.z > .01 ? e.z/s*own : 0.); }\n`;
  const NEAR = EXPO+`out vec4 o; void main(){ vec2 uv = gl_FragCoord.xy/vec2(320., 180.); vec3 s = vec3(0.); float w = 0.; for (int j = -4; j <= 4; j++) for (int i = -4; i <= 4; i++) { vec2 d = vec2(i, j)*4.; float k = exp(-dot(d, d)/98.); vec3 e = expo(uv+d/vec2(1920., 1080.)); s += k*e.x*vec3(max(0., 1.-e.y-e.z), e.y, e.z); w += k; } o = vec4(s/w, 1.); }`;
  const FAR = TOP+`uniform sampler2D near; out vec4 o; void main(){ vec2 uv = gl_FragCoord.xy/vec2(80., 45.); vec3 s = vec3(0.); float w = 0.; for (int j = -7; j <= 7; j++) for (int i = -7; i <= 7; i++) { vec2 d = vec2(i, j)*24.; float k = exp(-dot(d, d)/6400.); s += k*textureLod(near, uv+d/vec2(1920., 1080.), 0.).rgb; w += k; } o = vec4(s/w, 1.); }`;
  const SHOW = EXPO+`uniform sampler2D near, far, lut, B0, B1, B2, B3, B4; uniform vec2 size; uniform float scale; out vec4 o;
uint h32(uint x){ x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ (x >> 16); }
vec3 ink(float v, float row){ return pow(texture(lut, vec2(v, row)).rgb, vec3(2.2)); }
void main(){ ivec2 q = ivec2(gl_FragCoord.xy); vec2 p = vec2(gl_FragCoord.x, size.y-gl_FragCoord.y), uv = p/size; vec4 m = texelFetch(B4, q, 0); vec3 e = expo(uv+(m.yz-128./255.)*8.*scale/vec2(1920., 1080.));
  float c = clamp(sqrt(e.x), 0., 1.)*16., k = min(floor(c), 15.), a = k*k, w = (c*c-a)/(2.*k+1.); int n = int(k); float s[17]; vec4 t = texelFetch(B0, q, 0); s[0] = m.x; s[1] = t.x; s[2] = t.y; s[3] = t.z; s[4] = t.w; t = texelFetch(B1, q, 0); s[5] = t.x; s[6] = t.y; s[7] = t.z; s[8] = t.w;
  t = texelFetch(B2, q, 0); s[9] = t.x; s[10] = t.y; s[11] = t.z; s[12] = t.w; t = texelFetch(B3, q, 0); s[13] = t.x; s[14] = t.y; s[15] = t.z; s[16] = t.w;
  float g = -log(max(1.-mix(s[n], s[n+1], w), .002)); vec3 l = .15*${f(J.m0)}*(texture(near, uv).rgb+texture(far, uv).rgb); if (m.w < e.z) l.z += g; else if (m.w < e.y+e.z) l.y += g; else l.x += g;
  float T = l.x+l.y+l.z, v = ((1.-exp(-T))*255.+.5)/256.; vec3 col = (ink(v, 1./6.)*l.x+ink(v, .5)*l.y+ink(v, 5./6.)*l.z)/max(T, 1e-5); uint r = h32(uint(p.x)*73856093u ^ h32(uint(p.y)*19349663u ^ 77u)); o = vec4(pow(col, vec3(1./2.2))+(float(r & 1023u)+float((r >> 10) & 1023u)-1023.)/1023./255.*.6, 1.); }`;
  // ---- set up
  const prog = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s.trim()); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); const c = {}; return {p, u: n => c[n] ??= gl.getUniformLocation(p, n)}; };
  const UNIT = "E near far lut coat cell bond h4 ha hb wave P low B0 B1 B2 B3 B4".split(" ");
  let mem = 0; const tex = (u, i, w, h, fm, ty, d, lin, wrap) => { const t = gl.createTexture(); if (u) gl.activeTexture(gl.TEXTURE0+UNIT.indexOf(u)); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, i, w, h, 0, fm, ty, d); par(gl.TEXTURE_2D, lin, wrap); return t; };
  const par = (T, lin, wrap) => { const q = lin ? gl.LINEAR : gl.NEAREST, r = wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE; for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, q], [gl.TEXTURE_MAG_FILTER, q], [gl.TEXTURE_WRAP_S, r], [gl.TEXTURE_WRAP_T, r]]) gl.texParameteri(T, k, v); };
  const fbo = ts => { const b = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, b); ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0+i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0+i)); return b; };
  let G, made; const cpu = {p4: paths("p4"), pa: paths("pa"), pb: paths("pb"), wave: wave()}; for (const k of ["p4", "pa", "pb", "wave"]) raw[k] = null;
  const table = k => { const a = raw[k], m = J[k].top/(J[k].type === "uint8" ? 255 : 65535); return Float32Array.from(a, v => v*m); };
  const init = () => { G = {base: prog(FULL, BASE), path: prog(PATHV, PATHF), add: prog(FULL, ADD), near: prog(FULL, NEAR), far: prog(FULL, FAR), show: prog(FULL, SHOW), bake: prog(FULL, bakeSource), old: []}; made = "";
    for (const k in G) if (G[k].p) { gl.useProgram(G[k].p); UNIT.forEach((n, i) => gl.uniform1i(G[k].u(n), i)); }
    tex("lut", gl.RGBA8, 256, 3, gl.RGBA, gl.UNSIGNED_BYTE, raw.lut, true); tex("coat", gl.R16F, 160, 90, gl.RED, gl.FLOAT, Float32Array.from(raw.coat, v => v/65535), true);
    for (const k of ["cell", "bond", "h4", "ha", "hb"]) tex(k, gl.R16F, J[k].shape[1], J[k].shape[0], gl.RED, gl.FLOAT, table(k), true, k === "cell" || k === "bond");
    const w = cpu.wave; gl.activeTexture(gl.TEXTURE0+UNIT.indexOf("wave")); gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture()); gl.texImage3D(gl.TEXTURE_2D_ARRAY, 0, gl.R16F, w.W, w.H, w.L, 0, gl.RED, gl.FLOAT, w.out); par(gl.TEXTURE_2D_ARRAY, true);
    for (const k of ["p4", "pa", "pb"]) cpu[k].t = tex("P", gl.RG16I, cpu[k].W, cpu[k].E, gl.RG_INTEGER, gl.SHORT, cpu[k].out);
    G.fn = fbo([tex("near", gl.RGBA16F, 320, 180, gl.RGBA, gl.HALF_FLOAT, null, true)]); G.ff = fbo([tex("far", gl.RGBA16F, 80, 45, gl.RGBA, gl.HALF_FLOAT, null, true)]); };
  const full = (p, b, w, h) => { gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const grains = () => { const w = canvas.width, h = canvas.height, s = Math.max(1, 1920/w*.9); made = w+"x"+h; G.old.forEach(t => gl.deleteTexture(t)); G.old = [0, 1, 2, 3, 4].map(i => tex("B"+i, gl.RGBA8, w, h, gl.RGBA, gl.UNSIGNED_BYTE, null)); const b = fbo(G.old);
    gl.useProgram(G.bake.p); gl.uniform2f(G.bake.u("size"), w, h); gl.uniform1f(G.bake.u("scale"), s); gl.uniform1ui(G.bake.u("seed"), J.seed); full(G.bake, b, w, h); gl.deleteFramebuffer(b); gl.useProgram(G.show.p); gl.uniform2f(G.show.u("size"), w, h); gl.uniform1f(G.show.u("scale"), s);
    const mw = G.mw = Math.min(1920, w), mh = G.mh = Math.round(mw*9/16), e = tex("E", gl.RGBA16F, mw, mh, gl.RGBA, gl.HALF_FLOAT, null, true); G.old.push(e); G.fe = fbo([e]); G.low = {}; };
  const lowRes = z => { const w = G.mw/z | 0, h = G.mh/z | 0; if (!G.low[z]) { const t = tex("low", gl.RGBA16F, w, h, gl.RGBA, gl.HALF_FLOAT, null, true); G.old.push(t); G.low[z] = {t, b: fbo([t]), w, h}; } return G.low[z]; };
  const cam = (p, n, w, h) => { gl.useProgram(p.p); for (const k of ["eye", "r", "d", "f"]) gl.uniform3fv(p.u(k), get(n, k)); for (const k of ["z0", "F", "blur"]) gl.uniform1f(p.u(k), get(n, k)); gl.uniform2f(p.u("map"), w, h); };
  const stroke = (n, k, o, b, w, h) => { const c = cpu[k], p = G.path, S = Math.min(Math.floor(3.2*o.mem/c.dt)+2, 60); cam(p, n, w, h); gl.activeTexture(gl.TEXTURE0+UNIT.indexOf("P")); gl.bindTexture(gl.TEXTURE_2D, c.t); for (const [x, v] of Object.entries({t0: c.t0, dt: c.dt, q: c.q, ...o})) if (!["mode", "off", "style"].includes(x)) gl.uniform1f(p.u(x), v);
    gl.uniform1i(p.u("S"), S); gl.uniform1i(p.u("mode"), o.mode); gl.uniform2fv(p.u("off"), o.off); gl.uniform2f(p.u("pen"), k === "p4" ? J.pen[0] : .045, J.pen[1]); gl.uniform2fv(p.u("style"), o.style); gl.bindFramebuffer(gl.FRAMEBUFFER, b); gl.viewport(0, 0, w, h); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, c.E*(S+1)); gl.disable(gl.BLEND); };
  init();
  const draw = n => { if (gl.isContextLost() || !canvas.width) return; n = Math.max(0, Math.min(J.n-1, n | 0)); if (made !== canvas.width+"x"+canvas.height) grains(); const g = k => get(n, k), {mw, mh} = G;
    cam(G.base, n, mw, mh); for (const k of "t4 a4 one4 weave4 heat4 cs ch cw cx cy t5 a5 t6 a6 one6 heat6 photon wv".split(" ")) gl.uniform1f(G.base.u(k), g(k)); full(G.base, G.fe, mw, mh);
    if (g("a4") > 0 || g("one4") > 0) { const o = {t: g("t4"), mem: g("mem4"), amp: g("a4"), one: g("one4"), swell: g("swell"), sg: 1, off: [0, 0], style: [0, 0]}; let z = 1; while (Math.min(o.swell, 3)*g("F")*mw/g("z0")/z > 2.5) z *= 2;
      if (o.amp > 0) { if (z === 1) stroke(n, "p4", {...o, mode: 1}, G.fe, mw, mh); else { const L = lowRes(z); gl.bindFramebuffer(gl.FRAMEBUFFER, L.b); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); stroke(n, "p4", {...o, mode: 1}, L.b, L.w, L.h); gl.activeTexture(gl.TEXTURE0+UNIT.indexOf("low")); gl.bindTexture(gl.TEXTURE_2D, L.t); gl.useProgram(G.add.p); gl.uniform2f(G.add.u("map"), mw, mh); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); full(G.add, G.fe, mw, mh); gl.disable(gl.BLEND); } }
      if (o.one > 0) stroke(n, "p4", {...o, mode: 2}, G.fe, mw, mh); }
    if (g("a6") > 0 || g("one6") > 0) { const m = g("mem6"), o = {t: g("t6"), mem: m, amp: g("a6"), one: g("one6"), swell: 0, mode: 0, style: [J.pen[2]*(m/9)**J.pen[4], J.pen[3]*(9/m)**.35]}; stroke(n, "pa", {...o, sg: -1, off: J.far}, G.fe, mw, mh); stroke(n, "pb", {...o, sg: 1, off: J.w6}, G.fe, mw, mh); }
    full(G.near, G.fn, 320, 180); full(G.far, G.ff, 80, 45); full(G.show, null, canvas.width, canvas.height); };
  canvas.addEventListener("webglcontextlost", e => e.preventDefault()); canvas.addEventListener("webglcontextrestored", () => { init(); draw(0); });
  const memory = () => { const {W, H, L} = cpu.wave, px = canvas.width*canvas.height, e = G.mw*G.mh; return {grains: px*20/2**20, exposure: e*8/2**20, paths: ["p4", "pa", "pb"].reduce((a, k) => a+cpu[k].out.byteLength, 0)/2**20, wave: W*H*L*2/2**20, screen: px*4*2/2**20, js: (cpu.wave.out.byteLength+["p4", "pa", "pb"].reduce((a, k) => a+cpu[k].out.byteLength, 0))/2**20}; };
  return {draw, gl, memory, frames: J.n};
}

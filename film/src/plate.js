// Plays the smooth exposure film (a <video> or an <img>) through the emulsion on a canvas. Returns null without WebGL2 or with too few draw buffers.
// The grains are worked out once for each canvas size (emulsion.glsl); a frame then only has to look up how far each pixel has come.
function plate(src, canvas, P) {
  const gl = canvas.getContext("webgl2", {alpha: false, antialias: false, preserveDrawingBuffer: !!P.keep}); if (!gl || gl.getParameter(gl.MAX_DRAW_BUFFERS) < 5) return null;
  const V = "#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}";
  const EXPO = `#version 300 es
precision highp float; precision highp int; uniform sampler2D dens; out vec4 o;
// exposure film to (chance, heat, gold)
vec3 expo(vec2 uv){ vec3 c = textureLod(dens, uv, 0.).rgb; float s = smoothstep(.10, .20, c.r), g1 = 1.-c.g/max(c.r, .05), b1 = 1.-c.b/max(c.r, .05), h = clamp(2.*g1, 0., 1.)*s; h = h < .06 ? 0. : h;
  float g = clamp(b1-h, 0., 1.)*s; return vec3(c.r*c.r, h, g < .12 ? 0. : g); }
`;
  // the glow inside the emulsion: a near blur (7 u) and a far one (57 u), light of cool, warm and gold apart, stored as roots
  const NEAR = EXPO+`void main(){ vec2 uv = vec2(gl_FragCoord.x/320., 1.-gl_FragCoord.y/180.); vec3 s = vec3(0.); float w = 0.;
 for (int j = -4; j <= 4; j++) for (int i = -4; i <= 4; i++) { vec2 d = vec2(i, j)*4.; float k = exp(-dot(d, d)/98.); vec3 e = expo(uv+d/vec2(1920., 1080.)); s += k*e.x*vec3(1.-e.y-e.z, e.y, e.z); w += k; } o = vec4(sqrt(max(s/w, 0.)), 1.); }`;
  const FAR = `#version 300 es
precision highp float; uniform sampler2D near; out vec4 o; void main(){ vec2 uv = gl_FragCoord.xy/vec2(80., 45.); vec3 s = vec3(0.); float w = 0.;
 for (int j = -7; j <= 7; j++) for (int i = -7; i <= 7; i++) { vec2 d = vec2(i, j)*24.; float k = exp(-dot(d, d)/6400.); vec3 c = textureLod(near, uv+d/vec2(1920., 1080.), 0.).rgb; s += k*c*c; w += k; } o = vec4(sqrt(s/w), 1.); }`;
  const SHOW = EXPO+`uniform sampler2D near, far, lut, B0, B1, B2, B3, B4; uniform vec2 size; uniform float scale, m0;
vec3 ink(float v, float row){ return pow(texture(lut, vec2(v, row)).rgb, vec3(2.2)); }                    // colours mix as light
uint h32(uint x){ x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ (x >> 16); }
void main(){ ivec2 q = ivec2(gl_FragCoord.xy); vec2 p = vec2(gl_FragCoord.x, size.y-gl_FragCoord.y), uv = p/size; vec4 m = texelFetch(B4, q, 0); vec3 e = expo(uv+(m.yz-128./255.)*8.*scale/vec2(1920., 1080.));
  float c = clamp(sqrt(e.x), 0., 1.)*16., k = min(floor(c), 15.), a = k*k, f = (c*c-a)/(2.*k+1.); int n = int(k);
  float s[17]; vec4 t = texelFetch(B0, q, 0); s[0] = m.x; s[1] = t.x; s[2] = t.y; s[3] = t.z; s[4] = t.w; t = texelFetch(B1, q, 0); s[5] = t.x; s[6] = t.y; s[7] = t.z; s[8] = t.w;
  t = texelFetch(B2, q, 0); s[9] = t.x; s[10] = t.y; s[11] = t.z; s[12] = t.w; t = texelFetch(B3, q, 0); s[13] = t.x; s[14] = t.y; s[15] = t.z; s[16] = t.w;
  float g = -log(max(1.-mix(s[n], s[n+1], f), .002)); vec2 hu = vec2(uv.x, 1.-uv.y); vec3 h1 = texture(near, hu).rgb, h2 = texture(far, hu).rgb, l = .15*m0*(h1*h1+h2*h2);
  if (m.w < e.z) l.z += g; else if (m.w < e.y+e.z) l.y += g; else l.x += g;
  float T = l.x+l.y+l.z, v = ((1.-exp(-T))*255.+.5)/256.; vec3 col = (ink(v, 1./6.)*l.x+ink(v, .5)*l.y+ink(v, 5./6.)*l.z)/max(T, 1e-5);
  uint r = h32(uint(p.x)*73856093u ^ h32(uint(p.y)*19349663u ^ 77u)); o = vec4(pow(col, vec3(1./2.2))+(float(r & 1023u)+float((r >> 10) & 1023u)-1023.)/1023./255.*.6, 1.); }`;
  const prog = f => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s.trim()); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); return p; };
  const tex = (u, w, h, d, q) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0+u); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); q = q || gl.LINEAR;
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, q], [gl.TEXTURE_MAG_FILTER, q], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const fbo = ts => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); ts.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0+i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(ts.map((_, i) => gl.COLOR_ATTACHMENT0+i)); return f; };
  const pass = (p, f, w, h) => { gl.useProgram(p); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const scale = () => Math.max(1, 1920/canvas.width*.9), units = {dens: 0, near: 1, far: 2, lut: 3, B0: 4, B1: 5, B2: 6, B3: 7, B4: 8};
  let bake, near, far, show, fn, ff, made, old = [];
  const init = () => { [bake, near, far, show] = [P.glsl, NEAR, FAR, SHOW].map(prog); tex(0, 1, 1, null); fn = fbo([tex(1, 320, 180, null)]); ff = fbo([tex(2, 80, 45, null)]);
    tex(3, 256, 3, Uint8Array.from(atob(P.lut), c => c.charCodeAt(0))); made = ""; old = []; for (const p of [near, far, show]) { gl.useProgram(p); for (const n in units) gl.uniform1i(gl.getUniformLocation(p, n), units[n]); } gl.uniform1f(gl.getUniformLocation(show, "m0"), P.m0); };
  const grains = () => { const w = canvas.width, h = canvas.height; made = w+"x"+h; old.forEach(t => gl.deleteTexture(t)); old = [0, 1, 2, 3, 4].map(i => tex(4+i, w, h, null, gl.NEAREST)); const f = fbo(old);
    gl.useProgram(bake); const U = n => gl.getUniformLocation(bake, n); gl.uniform2f(U("size"), w, h); gl.uniform1f(U("scale"), scale()); gl.uniform1ui(U("seed"), P.seed); pass(bake, f, w, h); gl.deleteFramebuffer(f);
    gl.useProgram(show); gl.uniform2f(gl.getUniformLocation(show, "size"), w, h); gl.uniform1f(gl.getUniformLocation(show, "scale"), scale()); };
  init();
  const draw = () => {
    if (gl.isContextLost() || (src.readyState ?? 2) < 2) return; if (made !== canvas.width+"x"+canvas.height) grains();
    gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    pass(near, fn, 320, 180); pass(far, ff, 80, 45); pass(show, null, canvas.width, canvas.height); };
  canvas.addEventListener("webglcontextlost", e => e.preventDefault()); canvas.addEventListener("webglcontextrestored", () => { init(); draw(); });
  return {draw, gl};
}

// Plays the smooth exposure film (a <video> or an <img>) through the emulsion on a canvas. Returns null without WebGL2.
function plate(src, canvas, P) {
  const gl = canvas.getContext("webgl2", {alpha: false, antialias: false, preserveDrawingBuffer: !!P.keep}); if (!gl) return null;
  const V = "#version 300 es\nvoid main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0,1);}";
  const HALO = `#version 300 es
precision highp float; uniform sampler2D dens; out vec4 o;
void main(){ vec2 uv = vec2(gl_FragCoord.x/160., 1.-gl_FragCoord.y/90.); float s = 0., w = 0.;
 for (int j = -5; j <= 5; j++) for (int i = -5; i <= 5; i++) { vec2 d = vec2(i, j)*6.; float k = exp(-dot(d, d)/200.); float c = textureLod(dens, uv+d/vec2(1920., 1080.), 0.).r; s += k*c*c; w += k; }
 o = vec4(vec3(sqrt(min(1., .62*s/w))), 1); }`;
  const prog = f => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s.trim()); gl.compileShader(h);
      if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) throw Error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); } gl.linkProgram(p); return p; };
  const tex = (u, w, h, d) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0+u); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  let A, B, fb;
  const init = () => { A = prog(P.glsl); B = prog(HALO); tex(0, 1, 1, null); const h = tex(1, 160, 90, null); tex(2, 256, 4, Uint8Array.from(atob(P.lut), c => c.charCodeAt(0)));
    fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, h, 0);
    gl.useProgram(A); const U = n => gl.getUniformLocation(A, n); gl.uniform1i(U("dens"), 0); gl.uniform1i(U("halo"), 1); gl.uniform1i(U("lut"), 2); gl.uniform1fv(U("K"), P.k); gl.uniform1ui(U("seed"), P.seed); };
  init();
  const draw = () => {
    if (gl.isContextLost() || (src.readyState ?? 2) < 2) return;
    gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.useProgram(B); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, 160, 90); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.useProgram(A); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(gl.getUniformLocation(A, "size"), canvas.width, canvas.height); gl.uniform1f(gl.getUniformLocation(A, "scale"), Math.max(1, 1920/canvas.width*.9)); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  canvas.addEventListener("webglcontextlost", e => e.preventDefault()); canvas.addEventListener("webglcontextrestored", () => { init(); draw(); });
  return {draw, gl};
}

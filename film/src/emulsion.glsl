#version 300 es
// The same emulsion as emulsion.c, developed in the browser. dens: the smooth exposure film. halo: the same, blurred.
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D dens, halo, lut; uniform vec2 size; uniform float scale; uniform float K[5]; uniform uint seed; out vec4 o;
uint h32(uint x){ x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ (x >> 16); }
vec3 tone(float t, float row){ return pow(texture(lut, vec2((clamp(t, 0., 1.)*255.+.5)/256., (row+.5)/4.)).rgb, vec3(2.2)); }
// exposure film to (chance, heat, gold)
vec3 expo(vec2 uv){ vec3 c = textureLod(dens, uv, 0.).rgb; float s = smoothstep(.10, .20, c.r), g1 = 1.-c.g/max(c.r, .05), b1 = 1.-c.b/max(c.r, .05), h = clamp(2.*g1, 0., 1.)*s; h = h < .06 ? 0. : h;
  float g = clamp(b1-h, 0., 1.)*s; return vec3(c.r*c.r, h, g < .12 ? 0. : g); }
const float CELL[3] = float[3](3.3, 1.75, 1.12), RMIN[3] = float[3](.50, .36, .26), RVAR[3] = float[3](.95, .52, .32), SPEED[3] = float[3](.34, .8, 1.);
void main(){
  vec2 q = vec2(gl_FragCoord.x, size.y-gl_FragCoord.y); float px = 1920./size.x; vec2 U = q*px; float gl = textureLod(halo, U/vec2(1920., 1080.), 0.).r; gl *= gl;
  vec3 col = tone(gl, 3.); vec2 p = U/scale; float aa = .5*px/scale;
  for (int l = 2; l >= 0; l--) { float s = CELL[l]; ivec2 c0 = ivec2(floor(p/s));
    for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) { ivec2 c = c0+ivec2(a, b);
      uint H = h32(uint(c.x)*73856093u ^ h32(uint(c.y)*19349663u ^ (seed+uint(l)*977u)));
      vec2 g = (vec2(c)+vec2(float(H & 1023u), float((H >> 10) & 1023u))/1024.)*s, d2 = p-g; float z = float(H >> 20)/4096., R = RMIN[l]+RVAR[l]*z*z, d = length(d2);
      if (d > R*1.45+aa) continue;
      uint H2 = h32(H+0x9e3779b9u), H3 = h32(H2+0x9e3779b9u); float u = float(H2 & 4095u)/4096., br = float((H2 >> 12) & 1023u)/1024., wm = float(H2 >> 22)/1024.;
      vec3 e3 = expo(g*scale/vec2(1920., 1080.)); float P = clamp(e3.x*SPEED[l]*(l > 0 ? 1. : 1.+.8*z), 0., 1.);
      float on = smoothstep(u, u+K[0], P*(1.+K[0])); if (on <= 0.) continue;
      float th = atan(d2.y, d2.x), r = R*(1.+.24*cos(2.*th+float(H3 & 1023u)*.0061359)+.13*cos(3.*th+float((H3 >> 10) & 1023u)*.0061359)+.07*cos(5.*th+float((H3 >> 20) & 1023u)*.0061359))*(.6+.4*on);
      float m = aa*1.3, e = r < m ? r*r/(m*m) : 1., cov = clamp((max(r, m)-d)/(2.*aa)+.5, 0., 1.)*e*on*K[4];
      col = mix(col, tone(K[1]+K[2]*br+K[3]*P-.12*d/R, wm < e3.z ? 2. : wm < e3.y+e3.z ? 1. : 0.), cov); } }
  uint n = h32(uint(q.x)*73856093u ^ h32(uint(q.y)*19349663u ^ 77u));                       // fixed dither, below one step of the screen
  o = vec4(pow(col, vec3(1./2.2))+(float(n & 1023u)+float((n >> 10) & 1023u)-1023.)/1023./255.*.6, 1.);
}

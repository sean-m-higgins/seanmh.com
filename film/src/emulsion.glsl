#version 300 es
// Runs once for a canvas size. The grains never move, so each pixel can remember its own light at 17 steps of exposure. Same rules as emulsion.c.
// b0..b3: steps 1 to 16 (chance = (k/16)^2) as 1-exp(-light). b4: step 0, the way to the pixel's main grain (u), its warm hash.
precision highp float; precision highp int;
uniform vec2 size; uniform float scale; uniform uint seed; layout(location=0) out vec4 b0; layout(location=1) out vec4 b1; layout(location=2) out vec4 b2; layout(location=3) out vec4 b3; layout(location=4) out vec4 b4;
uint h32(uint x){ x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ (x >> 16); }
const float CELL = .889; const vec4 I = vec4(1., 2., 3., 4.);
vec4 on(vec4 k, float u){ return smoothstep(-.02, .05, k*k/256.-u); }
void main(){
  vec2 q = vec2(gl_FragCoord.x, size.y-gl_FragCoord.y); float k = scale*size.x/1920.; vec2 p = q/k; ivec2 c0 = ivec2(floor(p/CELL)); vec4 s0 = vec4(0.), s1 = s0, s2 = s0, s3 = s0; float z0 = 0., best = 0.; vec3 main_ = vec3(0.);
  for (int b = -3; b <= 3; b++) for (int a = -3; a <= 3; a++) { ivec2 c = c0+ivec2(a, b); uint H = h32(uint(c.x)*73856093u ^ h32(uint(c.y)*19349663u ^ seed));
    vec2 g = (vec2(c)+vec2(float(H & 1023u), float((H >> 10) & 1023u))/1024.)*CELL, d2 = (p-g)*k; float z = float(H >> 20)/4096., R = (.427+1.28*z*z*z)*k, d = length(d2); if (d > max(R, .5)*1.2+1.) continue;
    uint H2 = h32(H+0x9e3779b9u), H3 = h32(H2+0x9e3779b9u); float u = (float(H2 & 4095u)+.5)/4096., L = .35+.65*float((H2 >> 12) & 1023u)/1024.;
    if (R < .5) { L *= 4.*R*R; R = .5; } if (R > 1.2) { float th = atan(d2.y, d2.x); R *= 1.+.10*cos(2.*th+float(H3 & 1023u)*.0061359)+.07*cos(3.*th+float((H3 >> 10) & 1023u)*.0061359); }
    L *= clamp(R+.5-d, 0., 1.); if (L <= 0.) continue;
    s0 += L*on(I, u); s1 += L*on(I+4., u); s2 += L*on(I+8., u); s3 += L*on(I+12., u); z0 += L*smoothstep(-.02, .05, -u);
    float w = L*(1.02-u); if (w > best) { best = w; main_ = vec3((g-p)/8.+.5, float(H2 >> 22)/1024.); } }
  b0 = 1.-exp(-.66*s0); b1 = 1.-exp(-.66*s1); b2 = 1.-exp(-.66*s2); b3 = 1.-exp(-.66*s3); b4 = vec4(1.-exp(-.66*z0), best > 0. ? main_ : vec3(.5));
}

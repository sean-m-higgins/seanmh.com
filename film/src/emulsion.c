// The plate: one fixed emulsion that the whole film is exposed on. The same rules are in emulsion.glsl.
// Units: the frame is 1920 u wide at any resolution. Every grain has a fixed place, shape and threshold.
// cc -O3 -ffast-math -mcpu=native -shared -fPIC emulsion.c -o emulsion.dylib
#include <math.h>
#include <pthread.h>
#include <stdint.h>
#include <stdlib.h>
#define MAXT 2
static int NT = 2; void threads(int n) { NT = n < 2 ? 1 : 2; }
typedef struct { void (*f)(void *, int, int); void *a; int lo, n; } Job;
static void *go(void *p) { Job *j = p; j->f(j->a, j->lo, j->n); return 0; }
static void par(void (*f)(void *, int, int), void *a, int n) { pthread_t t[MAXT]; Job j[MAXT];
  for (int i = 0; i < NT; i++) { j[i] = (Job){f, a, i, n}; pthread_create(&t[i], 0, go, &j[i]); } for (int i = 0; i < NT; i++) pthread_join(t[i], 0); }
static inline uint32_t h32(uint32_t x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; return x ^ (x >> 16); }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float sstep(float a, float b, float x) { x = clampf((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
static inline float bil(const float *m, int w, int h, int c, int k, float x, float y) {      // x, y in map pixels, like a linear texture
  x = clampf(x - .5f, 0, w - 1.001f); y = clampf(y - .5f, 0, h - 1.001f); int i = x, j = y; float a = x - i, b = y - j; const float *p = m + ((size_t)j * w + i) * c + k;
  return (p[0] * (1 - a) + p[c] * a) * (1 - b) + (p[(size_t)w * c] * (1 - a) + p[(size_t)w * c + c] * a) * b;
}
// map: chance that a grain develops (0..1), share of heat (0..1), gold (0..1). out: light from cool, warm and gold grains, added up.
// One grain to a cell; most are small, a few are large, and they lie over each other: that is where the depth comes from.
typedef struct { const float *map; int mw, mh; float *out; int w, h, x0, y0; float px, scale; uint32_t seed; } Em;
#define CELL .889f
#define LEV 16
static inline float onoff(float P, float u) {                                                   // 16 stored steps, straight lines between: the same as the browser
  float c = sqrtf(clampf(P, 0, 1)) * LEV; int k = (int)c; if (k > LEV - 1) k = LEV - 1; float a = (float)(k * k) / (LEV * LEV), b = (float)((k + 1) * (k + 1)) / (LEV * LEV);
  float A = sstep(-.02f, .05f, a - u), B = sstep(-.02f, .05f, b - u); return A + (B - A) * (P - a) / (b - a);
}
static void em_f(void *v, int id, int n) {
  Em *q = v; int r0 = q->h * id / NT, r1 = q->h * (id + 1) / NT; float cs = CELL * q->scale / q->px, k = q->scale / q->px;       // cell and u in pixels
  for (int cj = (int)floorf((r0 + q->y0) / cs) - 3; cj <= (int)((r1 + q->y0) / cs) + 3; cj++) for (int ci = (int)floorf(q->x0 / cs) - 3; ci <= (int)((q->w + q->x0) / cs) + 3; ci++) {
    uint32_t H = h32((uint32_t)ci * 73856093u ^ h32((uint32_t)cj * 19349663u ^ q->seed)), H2 = h32(H + 0x9e3779b9u), H3 = h32(H2 + 0x9e3779b9u);
    float gx = (ci + (H & 1023) / 1024.f) * CELL, gy = (cj + (H >> 10 & 1023) / 1024.f) * CELL, z = (H >> 20) / 4096.f, u = ((H2 & 4095) + .5f) / 4096.f, br = (H2 >> 12 & 1023) / 1024.f, wm = (H2 >> 22) / 1024.f;
    float mx = gx * q->scale * q->mw / 1920.f, my = gy * q->scale * q->mh / 1080.f; if (mx < 0 || my < 0 || mx > q->mw || my > q->mh) continue;
    float on = onoff(bil(q->map, q->mw, q->mh, 3, 0, mx, my), u); if (on <= 0) continue;
    float ht = bil(q->map, q->mw, q->mh, 3, 1, mx, my), gd = bil(q->map, q->mw, q->mh, 3, 2, mx, my); int fam = wm < gd ? 2 : wm < ht + gd ? 1 : 0;
    float R = (.427f + 1.28f * z * z * z) * k, L = on * (.35f + .65f * br), e = R < .5f ? 4 * R * R : 1, p1 = (H3 & 1023) * .0061359f, p2 = (H3 >> 10 & 1023) * .0061359f; if (R < .5f) R = .5f; L *= e;
    float X = gx * k - q->x0 - .5f, Y = gy * k - q->y0 - .5f, m = R * 1.2f + 1; int i0 = (int)ceilf(X - m), i1 = (int)floorf(X + m), j0 = (int)ceilf(Y - m), j1 = (int)floorf(Y + m);
    for (int j = j0 < r0 ? r0 : j0; j <= j1 && j < r1; j++) for (int i = i0 < 0 ? 0 : i0; i <= i1 && i < q->w; i++) {
      float dx = i - X, dy = j - Y, d = sqrtf(dx * dx + dy * dy), r = R; if (R > 1.2f) { float th = atan2f(dy, dx); r *= 1 + .10f * cosf(2 * th + p1) + .07f * cosf(3 * th + p2); }
      q->out[((size_t)j * q->w + i) * 3 + fam] += L * clampf(r + .5f - d, 0, 1); }
  }
}
void emulsion(const float *map, int mw, int mh, float *out, int w, int h, int x0, int y0, float px, float scale, uint32_t seed) { Em q = {map, mw, mh, out, w, h, x0, y0, px, scale, seed}; par(em_f, &q, h); }
// Paths as light, added to an exposure map. A piece of path: x0, y0, x1, y1, sigma (map pixels), height, weight at both ends. A dot is a piece of no length.
// Along the line the light is exact (error function), so pieces join without a seam. The browser does the same sum.
void strokes(float *H, int w, int h, const float *p, int n) {
  for (; n--; p += 8) { float s = p[4], a = p[5], r = 3 * s; if (s < .6f) { a *= s / .6f; s = .6f; r = 1.8f; }
    float ux = p[2] - p[0], uy = p[3] - p[1], L = sqrtf(ux * ux + uy * uy); int dot = L < .02f; if (!dot) { ux /= L; uy /= L; a *= s * 1.2533141f / L; } float q = -.5f / (s * s), k = .70710678f / s;
    int i0 = (int)ceilf(fminf(p[0], p[2]) - .5f - r), i1 = (int)floorf(fmaxf(p[0], p[2]) - .5f + r), j0 = (int)ceilf(fminf(p[1], p[3]) - .5f - r), j1 = (int)floorf(fmaxf(p[1], p[3]) - .5f + r);
    if (i0 < 0) i0 = 0; if (j0 < 0) j0 = 0; if (i1 >= w) i1 = w - 1; if (j1 >= h) j1 = h - 1;
    for (int j = j0; j <= j1; j++) for (int i = i0; i <= i1; i++) { float x = i + .5f - p[0], y = j + .5f - p[1];
      if (dot) { H[(size_t)j * w + i] += a * p[7] * expf(q * (x * x + y * y)); continue; }
      float d = x * uy - y * ux, l = x * ux + y * uy; if (fabsf(d) > r || l < -r || l > L + r) continue;
      H[(size_t)j * w + i] += a * expf(q * d * d) * (erff(l * k) - erff((l - L) * k)) * (p[6] + (p[7] - p[6]) * clampf(l / L, 0, 1)); } }
}
// smooth lookup of a coarse grid times silicon's pattern, for beat 5
typedef struct { const float *g; int nx, ny; float x0, y0, d; const float *p; int np; float *out; int w, h; float cx, cy, nm; } Fld;
static inline void cub(float t, float *w) { float a = t * t, b = a * t; w[0] = .5f * (-b + 2 * a - t); w[1] = .5f * (3 * b - 5 * a + 2); w[2] = .5f * (-3 * b + 4 * a + t); w[3] = .5f * (b - a); }
static void fld_f(void *v, int id, int n) { Fld *q = v;
  for (int j = id; j < n; j += NT) for (int i = 0; i < q->w; i++) {
    float x = q->cx + ((i + .5f) / q->w - .5f) * q->nm, y = q->cy + ((j + .5f) / q->h - .5f) * q->nm * q->h / q->w, u = (x - q->x0) / q->d, t = (y - q->y0) / q->d, wx[4], wy[4], r = 0;
    int I = floorf(u), J = floorf(t); cub(u - I, wx); cub(t - J, wy);
    for (int b = 0; b < 4; b++) for (int a = 0; a < 4; a++) { int ii = I - 1 + a, jj = J - 1 + b; if (ii < 0 || jj < 0 || ii >= q->nx || jj >= q->ny) continue; r += wx[a] * wy[b] * q->g[jj * q->nx + ii]; }
    float U = x / .5431f, V = y / .5431f; U = (U - floorf(U)) * q->np; V = (V - floorf(V)) * q->np; int a = U, b = V; float fa = U - a, fb = V - b; a %= q->np; b %= q->np; int A = (a + 1) % q->np, B = (b + 1) % q->np;
    float p = (q->p[a * q->np + b] * (1 - fa) + q->p[A * q->np + b] * fa) * (1 - fb) + (q->p[a * q->np + B] * (1 - fa) + q->p[A * q->np + B] * fa) * fb;
    q->out[(size_t)j * q->w + i] = r > 0 ? r * p : 0; } }
void field(const float *g, int nx, int ny, float x0, float y0, float d, const float *p, int np, float *out, int w, int h, float cx, float cy, float nm) { Fld q = {g, nx, ny, x0, y0, d, p, np, out, w, h, cx, cy, nm}; par(fld_f, &q, h); }

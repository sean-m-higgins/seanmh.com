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
// map: chance that a grain of ordinary speed develops (0..1), share of heat (0..1), gold (0..1)
typedef struct { const float *map; int mw, mh; const float *glow; int gw, gh; float *out; int w, h, x0, y0; float px, scale; const float *lut; uint32_t seed; const float *k; } Em;
static const float CELL[3] = {3.3f, 1.75f, 1.12f}, RMIN[3] = {.50f, .36f, .26f}, RVAR[3] = {.95f, .52f, .32f}, SPEED[3] = {.34f, .8f, 1.f};
static void em_f(void *v, int id, int n) {
  Em *q = v;
  for (int j = id; j < n; j += NT) for (int i = 0; i < q->w; i++) {
    float X = (i + q->x0 + .5f) * q->px, Y = (j + q->y0 + .5f) * q->px;                       // u on the frame
    float gl = bil(q->glow, q->gw, q->gh, 1, 0, X * q->gw / 1920.f, Y * q->gh / 1080.f);
    float col[3]; int g0 = (int)(clampf(gl, 0, 1) * 255); for (int c = 0; c < 3; c++) col[c] = q->lut[768 * 3 + g0 * 3 + c];
    float x = X / q->scale, y = Y / q->scale, aa = .5f * q->px / q->scale;                    // plate units, and half a pixel in them
    for (int l = 2; l >= 0; l--) { float s = CELL[l]; int ci = (int)floorf(x / s), cj = (int)floorf(y / s);
      for (int b = -1; b <= 1; b++) for (int a = -1; a <= 1; a++) {
        uint32_t H = h32((uint32_t)(ci + a) * 73856093u ^ h32((uint32_t)(cj + b) * 19349663u ^ (q->seed + (uint32_t)l * 977u)));
        uint32_t H2 = h32(H + 0x9e3779b9u), H3 = h32(H2 + 0x9e3779b9u);
        float gx = (ci + a + (H & 1023) / 1024.f) * s, gy = (cj + b + (H >> 10 & 1023) / 1024.f) * s, z = (H >> 20) / 4096.f;
        float dx = x - gx, dy = y - gy, R = RMIN[l] + RVAR[l] * z * z, d = sqrtf(dx * dx + dy * dy);
        if (d > R * 1.45f + aa) continue;
        float u = (H2 & 4095) / 4096.f, br = (H2 >> 12 & 1023) / 1024.f, wm = (H2 >> 22) / 1024.f;
        float mx = gx * q->scale * q->mw / 1920.f, my = gy * q->scale * q->mh / 1080.f, P = bil(q->map, q->mw, q->mh, 3, 0, mx, my);
        P = clampf(P * SPEED[l] * (l ? 1 : 1 + .8f * z), 0, 1);                               // big grains catch light more easily
        float on = sstep(u, u + q->k[0], P * (1 + q->k[0])); if (on <= 0) continue;
        float th = atan2f(dy, dx), p1 = (H3 & 1023) * .0061359f, p2 = (H3 >> 10 & 1023) * .0061359f, p3 = (H3 >> 20 & 1023) * .0061359f;
        float r = R * (1 + .24f * cosf(2 * th + p1) + .13f * cosf(3 * th + p2) + .07f * cosf(5 * th + p3)) * (.6f + .4f * on);   // silver grows in ragged clumps
        float e = r < aa * 1.3f ? r * r / (aa * aa * 1.69f) : 1, rr = r < aa * 1.3f ? aa * 1.3f : r, cov = clampf((rr - d) / (2 * aa) + .5f, 0, 1) * e * on; if (cov <= 0) continue;
        float ht = bil(q->map, q->mw, q->mh, 3, 1, mx, my), gd = bil(q->map, q->mw, q->mh, 3, 2, mx, my);
        int fam = wm < gd ? 2 : wm < ht + gd ? 1 : 0;
        float t = clampf(q->k[1] + q->k[2] * br + q->k[3] * P - .12f * d / R, 0, 1); const float *L = q->lut + fam * 768 + (int)(t * 255) * 3;
        cov *= q->k[4]; for (int c = 0; c < 3; c++) col[c] += (L[c] - col[c]) * cov;
      } }
    float *o = q->out + ((size_t)j * q->w + i) * 3; for (int c = 0; c < 3; c++) o[c] = col[c];
  }
}
void emulsion(const float *map, int mw, int mh, const float *glow, int gw, int gh, float *out, int w, int h, int x0, int y0, float px, float scale, const float *lut, uint32_t seed, const float *k) {
  Em q = {map, mw, mh, glow, gw, gh, out, w, h, x0, y0, px, scale, lut, seed, k}; par(em_f, &q, h);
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

// Pixel kernels for the three looks. Two threads. Everything is a function of the inputs only.
// cc -O3 -ffast-math -mcpu=native -shared -fPIC looks.c -o looks.dylib
#include <math.h>
#include <pthread.h>
#include <stdint.h>
#include <stdlib.h>
#include <string.h>
#define MAXT 2
static int NT = 2;
void threads(int n) { NT = n < 1 ? 1 : n > MAXT ? MAXT : n; }
typedef struct { void (*f)(void *, int, int, int); void *a; int lo, hi, id; } Job;
static void *go(void *p) { Job *j = p; j->f(j->a, j->lo, j->hi, j->id); return 0; }
static void par(void (*f)(void *, int, int, int), void *a, int n) {   // interleaved bands keep the two threads even
  pthread_t t[MAXT]; Job j[MAXT];
  for (int i = 0; i < NT; i++) { j[i] = (Job){f, a, i, n, i}; pthread_create(&t[i], 0, go, &j[i]); }
  for (int i = 0; i < NT; i++) pthread_join(t[i], 0);
}
static inline uint32_t h32(uint32_t x) { x ^= x >> 16; x *= 0x7feb352d; x ^= x >> 15; x *= 0x846ca68b; return x ^ x >> 16; }
static inline float rnd(uint32_t *s) { *s = h32(*s + 0x9e3779b9); return (*s >> 8) * (1.f / 16777216); }
static inline float clampf(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float sstep(float a, float b, float x) { x = clampf((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }
static inline void cub(float t, float *w) {                            // Catmull-Rom
  float t2 = t * t, t3 = t2 * t;
  w[0] = .5f * (-t3 + 2 * t2 - t); w[1] = .5f * (3 * t3 - 5 * t2 + 2); w[2] = .5f * (-3 * t3 + 4 * t2 + t); w[3] = .5f * (t3 - t2);
}
// g[ny][nx][c], grid step d, first sample at (x0,y0)
static inline void samp(const float *g, int nx, int ny, int c, float u, float v, float *o) {
  int i = (int)floorf(u), j = (int)floorf(v); float wx[4], wy[4]; cub(u - i, wx); cub(v - j, wy);
  for (int k = 0; k < c; k++) o[k] = 0;
  for (int b = 0; b < 4; b++) { int jj = j - 1 + b; jj = jj < 0 ? 0 : jj >= ny ? ny - 1 : jj;
    for (int a = 0; a < 4; a++) { int ii = i - 1 + a; ii = ii < 0 ? 0 : ii >= nx ? nx - 1 : ii;
      float w = wx[a] * wy[b]; const float *p = g + ((size_t)jj * nx + ii) * c; for (int k = 0; k < c; k++) o[k] += w * p[k]; } }
}
// periodic bilinear, n x n
static inline float per(const float *p, int n, float u, float v) {
  u = (u - floorf(u)) * n; v = (v - floorf(v)) * n; int i = (int)u, j = (int)v; float a = u - i, b = v - j; i %= n; j %= n; int I = (i + 1) % n, J = (j + 1) % n;
  return (p[i * n + j] * (1 - a) + p[I * n + j] * a) * (1 - b) + (p[i * n + J] * (1 - a) + p[I * n + J] * a) * b;
}
#define A0 .5431f

// ---- Look 1: grains. out[h][w] gets light from every developed grain -----------------
typedef struct { const float *g; int nx, ny; float x0, y0, d; const float *p; int np; float *out; int w, h; float cx, cy, ppn;
                 float cell, rmin, rmax, expo, fog, pw; uint32_t seed; float *tmp[MAXT]; } Grain;
static void grain_f(void *v, int id, int n, int t) {
  Grain *q = v; float *o = q->tmp[t]; float vw = q->w / q->ppn, vh = q->h / q->ppn;
  int ci0 = (int)floorf((q->cx - vw / 2) / q->cell) - 1, cj0 = (int)floorf((q->cy - vh / 2) / q->cell) - 1;
  int nci = (int)(vw / q->cell) + 4;
  for (int jj = id; jj < n; jj += NT) for (int ii = 0; ii < nci; ii++) {
    int ci = ci0 + ii, cj = cj0 + jj; uint32_t s = h32((uint32_t)ci * 73856093u ^ h32((uint32_t)cj * 19349663u ^ q->seed));
    float x = (ci + rnd(&s)) * q->cell, y = (cj + rnd(&s)) * q->cell, u = rnd(&s), z = rnd(&s), b = rnd(&s);
    float r; samp(q->g, q->nx, q->ny, 1, (x - q->x0) / q->d, (y - q->y0) / q->d, &r); if (r < 0) r = 0;
    float P = 1 - (1 - q->fog) * expf(-q->expo * r * powf(per(q->p, q->np, x / A0, y / A0), q->pw));
    float on = sstep(-.02f, .05f, P - u); if (on <= 0) continue;
    float R = (q->rmin + (q->rmax - q->rmin) * z * z * z) * q->ppn, L = on * (.35f + .65f * b);
    float px = (x - q->cx + vw / 2) * q->ppn - .5f, py = (y - q->cy + vh / 2) * q->ppn - .5f;
    float e = R < .5f ? R * R * 4 : 1; if (R < .5f) R = .5f; L *= e;    // smaller than a pixel: keep the light, not the size
    int i0 = (int)ceilf(px - R - 1), i1 = (int)floorf(px + R + 1), j0 = (int)ceilf(py - R - 1), j1 = (int)floorf(py + R + 1);
    for (int j = j0 < 0 ? 0 : j0; j <= j1 && j < q->h; j++) for (int i = i0 < 0 ? 0 : i0; i <= i1 && i < q->w; i++) {
      float D = sqrtf((i - px) * (i - px) + (j - py) * (j - py)); o[(size_t)j * q->w + i] += L * clampf(R + .5f - D, 0, 1); }
  }
}
void grains(const float *g, int nx, int ny, float x0, float y0, float d, const float *p, int np, float *out, int w, int h, float cx, float cy, float ppn,
            float cell, float rmin, float rmax, float expo, float fog, float pw, uint32_t seed) {
  Grain q = {g, nx, ny, x0, y0, d, p, np, out, w, h, cx, cy, ppn, cell, rmin, rmax, expo, fog, pw, seed};
  for (int i = 0; i < NT; i++) q.tmp[i] = calloc((size_t)w * h, 4);
  par(grain_f, &q, (int)(h / ppn / cell) + 4);
  for (int i = 0; i < NT; i++) { for (size_t k = 0; k < (size_t)w * h; k++) out[k] += q.tmp[i][k]; free(q.tmp[i]); }
}

// ---- Look 2: engraved wavefronts. g = (Re, Im) of the wave. out[h][w][2] = line light, amplitude
typedef struct { const float *g; int nx, ny; float x0, y0, d; const float *p; int np; float *out; int w, h; float cx, cy, ppn, nl, wmin, wmax, atom, gam; int ss; } Eng;
static void eng_f(void *v, int id, int n, int t) {
  Eng *q = v; int S = q->ss; float hh = .5f * q->d;
  for (int j = id; j < n; j += NT) for (int i = 0; i < q->w; i++) {
    float L = 0, M = 0;
    for (int s = 0; s < S * S; s++) {
      float x = q->cx + (i + (s % S + .5f) / S - q->w / 2.f) / q->ppn, y = q->cy + (j + (s / S + .5f) / S - q->h / 2.f) / q->ppn;
      float u = (x - q->x0) / q->d, vv = (y - q->y0) / q->d, f[2], a[2], b[2], c[2], e[2];
      samp(q->g, q->nx, q->ny, 2, u, vv, f); samp(q->g, q->nx, q->ny, 2, u + .5f, vv, a); samp(q->g, q->nx, q->ny, 2, u - .5f, vv, b);
      samp(q->g, q->nx, q->ny, 2, u, vv + .5f, c); samp(q->g, q->nx, q->ny, 2, u, vv - .5f, e);
      float r2 = f[0] * f[0] + f[1] * f[1] + 1e-12f, amp = sqrtf(r2);
      float gx = (f[0] * (a[1] - b[1]) - f[1] * (a[0] - b[0])) / (2 * hh * r2), gy = (f[0] * (c[1] - e[1]) - f[1] * (c[0] - e[0])) / (2 * hh * r2);
      float gr = sqrtf(gx * gx + gy * gy) + 1e-3f, ph = atan2f(f[1], f[0]) / 6.2831853f * q->nl;
      float dist = fabsf(ph - roundf(ph)) / q->nl * 6.2831853f / gr;          // nm to the nearest line
      float space = 6.2831853f / (q->nl * gr), tone = powf(clampf(amp, 0, 1.6f), q->gam);
      float at = per(q->p, q->np, x / A0, y / A0);
      float half = .5f * space * clampf((q->wmin + (q->wmax - q->wmin) * tone) * (1 + q->atom * (at - 1)), 0, .92f);
      float aa = .5f / (q->ppn * S), k = clampf((half - dist) / (2 * aa) + .5f, 0, 1);
      if (half < aa) k *= half / aa;
      else k *= .62f + .38f * clampf((ph - roundf(ph)) / q->nl * 6.2831853f / gr / half, -1, 1);   // a cut groove: its leading edge catches the light
      L += k; M += amp;
    }
    q->out[((size_t)j * q->w + i) * 2] = L / (S * S); q->out[((size_t)j * q->w + i) * 2 + 1] = M / (S * S);
  }
}
void engrave(const float *g, int nx, int ny, float x0, float y0, float d, const float *p, int np, float *out, int w, int h, float cx, float cy, float ppn,
             float nl, float wmin, float wmax, float atom, float gam, int ss) {
  Eng q = {g, nx, ny, x0, y0, d, p, np, out, w, h, cx, cy, ppn, nl, wmin, wmax, atom, gam, ss}; par(eng_f, &q, h);
}

// ---- Look 3: mist. Emission and soft extinction marched through the sheet. ------------
// e[ny][nx][nz] = envelope density; cell[mip][n][n][n][2] = (electron pattern, atoms), mip k blurred by b0*2^k nm
typedef struct { const float *e; int nx, ny, nz; float x0, y0, d, W; const float *cell; int n, nm; float b0; float *out; int w, h;
                 float cam[3], R[9], f, focus, lens, step, kem, kabs, atl, ata, ax, ay, az; } Mist;
static inline void cell3(const Mist *q, float x, float y, float z, float blur, float *o) {
  float m = blur <= q->b0 ? 0 : log2f(blur / q->b0); int k = (int)m; float fm = m - k; if (k >= q->nm - 1) { k = q->nm - 2; fm = 1; }
  int n = q->n; x /= A0; y /= A0; z /= A0; x = (x - floorf(x)) * n; y = (y - floorf(y)) * n; z = (z - floorf(z)) * n;
  int i = (int)x, j = (int)y, l = (int)z; float a = x - i, b = y - j, c = z - l; i %= n; j %= n; l %= n; int I = (i + 1) % n, J = (j + 1) % n, K = (l + 1) % n;
  size_t N = (size_t)n * n * n * 2; const float *P = q->cell + N * k; o[0] = o[1] = 0;
  for (int mm = 0; mm < 2; mm++, P += N) { float wm = mm ? fm : 1 - fm; if (wm <= 0) continue;
    const float *q0 = P + ((size_t)i * n + j) * n * 2, *q1 = P + ((size_t)I * n + j) * n * 2, *q2 = P + ((size_t)i * n + J) * n * 2, *q3 = P + ((size_t)I * n + J) * n * 2;
    float w0 = (1 - a) * (1 - b) * wm, w1 = a * (1 - b) * wm, w2 = (1 - a) * b * wm, w3 = a * b * wm;
    for (int c2 = 0; c2 < 2; c2++) o[c2] += (1 - c) * (w0 * q0[l * 2 + c2] + w1 * q1[l * 2 + c2] + w2 * q2[l * 2 + c2] + w3 * q3[l * 2 + c2])
                                          + c * (w0 * q0[K * 2 + c2] + w1 * q1[K * 2 + c2] + w2 * q2[K * 2 + c2] + w3 * q3[K * 2 + c2]); }
}
static inline float env3(const Mist *q, float x, float y, float z) {
  float u = (x - q->x0) / q->d, v = (y - q->y0) / q->d, t = z / q->W * (q->nz - 1);
  if (u < 0 || v < 0 || u >= q->nx - 1 || v >= q->ny - 1 || t < 0 || t >= q->nz - 1) return 0;
  int i = (int)u, j = (int)v, k = (int)t; float a = u - i, b = v - j, c = t - k; const float *p = q->e + ((size_t)j * q->nx + i) * q->nz + k; size_t X = q->nz, Y = (size_t)q->nx * q->nz;
  float l = (p[0] * (1 - a) + p[X] * a) * (1 - b) + (p[Y] * (1 - a) + p[X + Y] * a) * b, h = (p[1] * (1 - a) + p[X + 1] * a) * (1 - b) + (p[Y + 1] * (1 - a) + p[X + Y + 1] * a) * b;
  return l * (1 - c) + h * c;
}
static void mist_f(void *v, int id, int n, int t) {
  Mist *q = v;
  for (int j = id; j < n; j += NT) for (int i = 0; i < q->w; i++) {
    float *o = q->out + ((size_t)j * q->w + i) * 3; o[0] = o[1] = 0; o[2] = 1;
    float sx = (i + .5f - q->w / 2.f) / (q->f * q->w), sy = (j + .5f - q->h / 2.f) / (q->f * q->w), D[3];
    for (int k = 0; k < 3; k++) D[k] = q->R[k] * sx + q->R[3 + k] * sy + q->R[6 + k];      // depth along the axis is the ray parameter
    float len = sqrtf(D[0] * D[0] + D[1] * D[1] + D[2] * D[2]);
    if (D[2] >= -1e-4f) continue;
    float t0 = (q->W - q->cam[2]) / D[2], t1 = -q->cam[2] / D[2]; if (t0 < .3f) t0 = .3f; if (t1 > 160) t1 = 160; if (t1 <= t0) continue;
    uint32_t s = h32(i * 73856093u ^ h32(j * 19349663u)); float T = 1, E = 0, At = 0;
    for (float tt = t0 + rnd(&s) * q->step; tt < t1 && T > .004f;) {
      float px = tt / (q->f * q->w), blur = sqrtf(px * px * .3f + q->lens * q->lens * (tt / q->focus - 1) * (tt / q->focus - 1));
      float dt = q->step * clampf(blur / q->b0, 1, 5), ds = dt * len;
      float x = q->cam[0] + D[0] * tt, y = q->cam[1] + D[1] * tt, z = q->cam[2] + D[2] * tt, c[2]; tt += dt;
      cell3(q, x, y, z, blur, c); float r = env3(q, x, y, z); if (r < 0) r = 0;
      float ex = q->kabs * r * c[0] + q->ata * c[1], Tr = expf(-ex * ds), W = T * ds * (ex * ds > 1e-4f ? (1 - Tr) / (ex * ds) : 1);
      E += W * q->kem * r * c[0]; At += W * c[1] * (q->atl * r + q->ax); T *= Tr;
    }
    o[0] = E; o[1] = At; o[2] = T;
  }
}
void mist(const float *e, int nx, int ny, int nz, float x0, float y0, float d, const float *cell, int n, int nm, float b0, float *out, int w, int h, const float *cam) {
  Mist q = {e, nx, ny, nz, x0, y0, d, 5.f, cell, n, nm, b0, out, w, h}; memcpy(q.cam, cam, 12); memcpy(q.R, cam + 3, 36);
  q.f = cam[12]; q.focus = cam[13]; q.lens = cam[14]; q.step = cam[15]; q.kem = cam[16]; q.kabs = cam[17]; q.atl = cam[18]; q.ata = cam[19]; q.ax = cam[20];
  par(mist_f, &q, h);
}

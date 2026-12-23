"""Beat 4, the gate: every electron in three thin sheets, as the gate opens and the output discharges.
Classical particles (one per electron) with a thermal start, a quasi-1D self-consistent field and random collisions.
  python3 beat4.py <out.npz> [seed]      units nm, fs, eV
Assumed: 12 nm gate, sheets 5 x 25 nm and 10 nm apart, 1.2 nm oxide (all from check.html), mass 0.26, collisions each 30 fs,
0.15 fF on the output, gate opens in 1 ps. Left out: exclusion between electrons, tunnelling, single-electron repulsion, sheet to sheet coupling."""
import sys, numpy as np
KT, HW = .02585, .063
M = .26*5.6856                                       # m0 = 5.6856 eV fs^2 / nm^2
L, G, T, D = 42., 6., 5., 25.; ND = .10; LAM2 = 11.7*T*1.2/(2*3.9); EPSQ = 11.7*.0552635   # e/(V nm)
VOV0, VOV1, VDD, COUT = -.25, .47, .7, .15e-15/1.602e-19; DT = .5; DX = .5
NX = int(2*L/DX); xc = (np.arange(NX)+.5)*DX-L; TAU_EL, TAU_PH = 60., 40.; NQ = 1/(np.exp(HW/KT)-1)
def gate(t): s = np.clip(t/1000, 0, 1); return VOV0+(VOV1-VOV0)*s*s*(3-2*s)
def solve(n, t, vd):
    """Potential (V) along one sheet. Under the gate the gate pulls through the oxide; outside, dopants hold it."""
    w = 1/(1+np.exp((np.abs(xc)-G)/.4)); a = np.full(NX, 1/DX**2); b = -2/DX**2-w/LAM2; r = n/EPSQ-(1-w)*ND/EPSQ-w*gate(t)/LAM2
    r[-1] -= vd/DX**2
    c = np.empty(NX); d = np.empty(NX); c[0] = a[0]/b[0]; d[0] = r[0]/b[0]                 # Thomas algorithm
    for i in range(1, NX): m = b[i]-a[i]*c[i-1]; c[i] = a[i]/m; d[i] = (r[i]-a[i]*d[i-1])/m
    for i in range(NX-2, -1, -1): d[i] -= c[i]*d[i+1]
    return d
def run(seed=4, tmax=7000, keep=(), hist=80):
    r = np.random.default_rng(seed); th = np.sqrt(KT/M); per = int(ND*T*D*(L-G)); X = []; V = []; Zs = []; S = []
    for s in range(3):
        for a, b in ((-L, -G), (G, L)):
            X.append(np.stack([r.uniform(a, b, per), r.uniform(0, D, per)], 1)); V.append(r.normal(0, th, (per, 3))); S.append(np.full(per, s))
    X, V, S = np.concatenate(X), np.concatenate(V), np.concatenate(S); ID = np.arange(len(X)); nid = len(X); vd = VDD; phi = np.zeros((3, NX)); log = []; heat = []; snaps = {}; ring = []; out = 0.
    for k in range(int(tmax/DT)+1):
        t = k*DT; ix = np.clip(((X[:, 0]+L)/DX).astype(int), 0, NX-1); n = np.zeros((3, NX)); np.add.at(n, (S, ix), 1/(DX*T*D))
        n = np.apply_along_axis(lambda q: np.convolve(np.pad(q, 3, mode="edge"), np.array([1, 3, 6, 7, 6, 3, 1])/27, "valid"), 1, n); nav = n
        for s in range(3): phi[s] = solve(nav[s], t, vd)
        E = np.gradient(np.pad(phi, ((0, 0), (1, 1)), mode="edge"), DX, axis=1)[:, 1:-1]
        V[:, 0] += E[S, ix]*DT/M; X[:, 0] += V[:, 0]*DT; X[:, 1] += V[:, 1]*DT               # force on an electron = +grad(phi)
        lo, hi = X[:, 1] < 0, X[:, 1] > D; X[lo, 1] *= -1; X[hi, 1] = 2*D-X[hi, 1]; V[lo | hi, 1] *= -1
        ke = .5*M*(V**2).sum(1); u = r.random(len(X)); pe, pa, pel = DT/TAU_PH*(NQ+1)*(ke > HW)*np.sqrt(np.clip(1-HW/np.maximum(ke, 1e-9), 0, 1)), DT/TAU_PH*NQ*np.sqrt(1+HW/np.maximum(ke, .002)), DT/TAU_EL
        em = u < pe; ab = (u >= pe) & (u < pe+np.minimum(pa, .3)); el = (u >= .8) & (u < .8+pel); h = em | ab | el; kn = np.maximum(ke+HW*(ab*1.-em*1.), 0)
        dr = r.normal(size=(h.sum(), 3)); dr /= np.linalg.norm(dr, axis=1)[:, None]; V[h] = dr*np.sqrt(2*kn[h]/M)[:, None]
        for q, sg in ((em, 1), (ab, -1)):
            for i in np.nonzero(q)[0]: heat.append((t, X[i, 0], X[i, 1], S[i], sg))
        L_, R_ = X[:, 0] < -L, X[:, 0] > L; gone = L_ | R_; out += R_.sum(); g = ~gone; X, V, S, ID = X[g], V[g], S[g], ID[g]
        add = []                                                                                   # contacts keep the outer 3 nm neutral
        for s in range(3):
            for sd in (-1, 1):
                miss = int(round(ND*T*D*3))-((S == s) & (sd*X[:, 0] > L-3)).sum()
                if miss > 0:
                    m = r.poisson(min(miss, 6)*.5); v = r.normal(0, th, (m, 3)); v[:, 0] = -sd*np.sqrt(-2*np.log(r.random(m)+1e-12))*th
                    X = np.concatenate([X, np.stack([np.full(m, sd*(L-.01)), r.uniform(0, D, m)], 1)]); V = np.concatenate([V, v]); S = np.concatenate([S, np.full(m, s)]); ID = np.concatenate([ID, np.arange(nid, nid+m)]); nid += m; out -= m if sd > 0 else 0
        vd = max(0., VDD-max(out, 0)/COUT)
        inside = np.abs(X[:, 0]) < G; log.append((t, gate(t), vd, inside.sum(), out, (ke.mean()/1.5/KT)))
        ring.append((ID.copy(), X.copy(), S.copy())); ring = ring[-hist:]
        for kt in keep:
            if k == int(kt/DT): snaps[kt] = list(ring)
    return np.array(log), np.array(heat), snaps, phi
# ---- the picture: 50 nm wide, seen from above, the three sheets pressed onto one plate
NM, MEM = 50., 9.                                       # view; the plate forgets a moving electron in 9 fs
def tracks(H, paths, ages, nm, amp, sig, head, W, ox=0., oy=0.):
    """Expose each path: light falls evenly in time, so a slow electron marks the plate more than a fast one. paths: (n, m, 2) nm, newest last."""
    h, w = H.shape; k = w/nm; r = int(np.ceil(3*max(sig, head)*k))+1
    for p in paths:
        m = np.isfinite(p[:, 0]); q, a = p[m], ages[m]
        if len(q) < 2: continue
        s = np.linspace(0, len(q)-1, max(2, int(np.abs(np.diff(q, axis=0)).sum()*k/1.2)+len(q))); f = np.arange(len(q)); px = np.interp(s, f, q[:, 0])*k+w/2; py = np.interp(s, f, q[:, 1])*k+h/2
        wt = np.exp(-np.interp(s, f, a)/MEM)*amp*(a[0]-a[-1])/len(s); pts = [(x, y, g, sig) for x, y, g in zip(px, py, wt)]+[(px[-1], py[-1], amp*1.6, head)]
        for x, y, g, sg in pts:
            i, j = int(x), int(y)
            if not (r <= i < w-r and r <= j < h-r): continue
            u = np.exp(-(np.arange(i-r, i+r+1)+.5-x)**2/(2*(sg*k)**2)); v = np.exp(-(np.arange(j-r, j+r+1)+.5-y)**2/(2*(sg*k)**2)); H[j-r:j+r+1, i-r:i+r+1] += g*v[:, None]*u
def blobs(shape, x, y, a, nm, sig):
    """Many soft spots at once: bin, then blur."""
    h, w = shape; k = w/nm; g = np.histogram2d(y*k+h/2, x*k+w/2, bins=(h//4, w//4), range=((0, h), (0, w)), weights=a)[0]; s = sig*k/4; r = int(3*s)+1; q = np.exp(-.5*(np.arange(-r, r+1)/s)**2); q /= q.sum()
    for ax in (0, 1): g = np.apply_along_axis(lambda v: np.convolve(v, q, "same"), ax, g)
    return np.kron(g*(k/4)**2, np.ones((4, 4)))[:h, :w].astype(np.float32)                # per nm^2
HEAT = 1.6
def weave(x, y, a=.05):
    """The electrons that hold the crystal together: a faint weave, so silicon can be recognised."""
    import lattice
    p = np.pad(lattice.bonds(), (0, 1), mode="wrap"); n = p.shape[0]-1; u, v = (x/lattice.A % 1)*n, (y/lattice.A % 1)*n; i, j = u.astype(int), v.astype(int); f, g = u-i, (v-j)[:, None]
    q = lambda a, b: p[np.ix_(i+a, j+b)].T
    return (a*(((1-f)*q(0, 0)+f*q(1, 0))*(1-g)+((1-f)*q(0, 1)+f*q(1, 1))*g)**2).astype(np.float32)
def exposure(i, w, h):
    d = np.load(__file__.replace("src/beat4.py", "frames/beat4.npz")); H = np.zeros((h, w), np.float32); tr = d["tracks"].astype(float); tr[..., 1] -= D/2
    tracks(H, tr[np.abs(tr[:, -1, 0]) < NM/2+4], d["ages"], NM, 1.5, .045, .085, w)
    x, y = (np.arange(w)+.5)/w*NM-NM/2, ((np.arange(h)+.5)/h-.5)*NM*h/w; W_ = np.interp(x, d["hx"], d["heat"])*(np.abs(y)[:, None] < D/2)*HEAT*1.
    H += weave(x, y)*(1/(1+np.exp((np.abs(y)-D/2)/.08)))[:, None]; W_ = W_.astype(np.float32)
    return H+W_, W_/(H+W_+1e-6)
if __name__ == "__main__":
    log, heat, sn, phi = run(int(sys.argv[2]) if len(sys.argv) > 2 else 4)
    for t in range(0, len(log), 700): print("t %5.0f fs  gate %+.2f  output %.2f V  in the channel %4d  passed %5.0f  <E>/(1.5kT) %.2f" % tuple(log[t]))
    n = log[:, 3]; late = n[log[:, 0] > 2500]; print("settled: %.0f +- %.0f" % (late.mean(), late.std()))
    b = log[:, 0] < 1800; q = heat[heat[:, 0] < 1800]; dr = q[:, 1] > G; ch = abs(q[:, 1]) <= G; e = lambda m: (q[m, 4].sum()*HW)
    print("heat released while switching, eV: source %.0f channel %.0f drain %.0f; energy stored on the output %.0f" % (e(q[:, 1] < -G), e(ch), e(dr), .5*COUT*VDD*VDD*1))
    vd = log[:, 2]; cur = np.gradient(np.convolve(log[:, 4], np.ones(200)/200, "same"), log[:, 0]); k = int(np.argmin(np.abs(n[1000:2000]-120)))+1000; TS = log[k, 0]
    print("picture at t = %.0f fs: %d in the channel, output %.2f V, about %.2f electrons per fs" % (TS, n[k], vd[k], cur[k]))
    log, heat, sn, phi = run(int(sys.argv[2]) if len(sys.argv) > 2 else 4, tmax=TS, keep=(TS,), hist=56); R = sn[TS]; ids = R[-1][0]; tr = np.full((len(ids), len(R), 2), np.nan, np.float32)
    for j, (a, x, s) in enumerate(R): _, p, q = np.intersect1d(ids, a, return_indices=True); tr[p, j] = x[q]
    hs = []                                                                                    # heat: the average of eight runs, last 250 fs, per nm^2 and fs in units of 63 meV
    for sd in range(20, 28): l2, h2, _, _ = run(sd, tmax=TS); q = h2[h2[:, 0] > TS-250]; hs.append(np.histogram(q[:, 1], bins=84, range=(-L, L), weights=q[:, 4])[0]/(250*D))
    hm = np.convolve(np.mean(hs, 0), np.exp(-.5*(np.arange(-6, 7)/2.)**2)/5.01, "same"); print("heat by x:", np.round(hm[::7]*1e3, 2)); np.savez_compressed(sys.argv[1], tracks=tr, sheet=R[-1][2], ages=np.arange(len(R))[::-1]*DT, heat=np.clip(hm*100, 0, None), hx=np.arange(84)-L+.5, t=TS, log=log); print("channel now", (abs(R[-1][1][:, 0]) < G).sum(), "all drawn", len(ids))

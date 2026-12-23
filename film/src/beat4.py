"""Beat 4, the gate: every electron in three thin sheets, as the gate opens and the output discharges.
Classical particles (one per electron) with a thermal start, a quasi-1D self-consistent field and random collisions.
  python3 beat4.py <out.npz> [seed]      units nm, fs, eV
Assumed: 12 nm gate, sheets 5 x 25 nm and 10 nm apart, 1.2 nm oxide (all from check.html), mass 0.26, collisions each 30 fs,
0.15 fF on the output, gate opens in 1 ps. Left out: exclusion between electrons, tunnelling, single-electron repulsion, sheet to sheet coupling."""
import os, sys, numpy as np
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
NM, MEM = 50., 9.; BACK, COUNT, STILL = 56, 192, 96                                       # view; the plate forgets a moving electron in 9 fs
def tracks(H, paths, ages, amp, sig, head, proj):
    """Expose each path: light falls evenly in time, so a slow electron marks the plate more than a fast one. paths: (n, m, 2) nm, newest last.
    proj: nm to (x, y, pixels per nm, softness in nm); out of focus the same light covers more plate."""
    from plate import lib, ptr, i_
    P = []; m = np.isfinite(paths[..., 0]); wa = np.exp(-ages/MEM)
    for q, ok in zip(paths, m):
        q = q[ok]; n = len(q)
        if n < 2: continue
        a = ages[ok]; x, y, k, b = proj(q); s = np.linspace(0, n-1, max(2, int(np.hypot(np.diff(x), np.diff(y)).sum()/1.2)+n)); f = np.arange(n); I = lambda v: np.interp(s, f, v)
        kk, bb = I(k), I(b); S = np.hypot(sig, bb); P.append(np.stack([I(x), I(y), I(wa[ok])*amp*(a[0]-a[-1])/len(s)*(sig/S)**2, S*kk], 1))
        S = np.hypot(head, b[-1]); P.append(np.array([[x[-1], y[-1], amp*1.6*(head/S)**2, S*k[-1]]]))
    p = np.ascontiguousarray(np.concatenate(P).astype(np.float32)); lib.splat(ptr(H), i_(H.shape[1]), i_(H.shape[0]), ptr(p), i_(len(p)))
HEAT = .6
def weave(x, y, a=.05):
    """The electrons that hold the crystal together: a faint weave, so silicon can be recognised."""
    import lattice
    p = np.pad(lattice.bonds(), (0, 1), mode="wrap"); n = p.shape[0]-1; u, v = (x/lattice.A % 1)*n, (y/lattice.A % 1)*n; i, j = u.astype(int), v.astype(int); f, g = u-i, (v-j)[:, None]
    q = lambda a, b: p[np.ix_(i+a, j+b)].T
    return (a*(((1-f)*q(0, 0)+f*q(1, 0))*(1-g)+((1-f)*q(0, 1)+f*q(1, 1))*g)**2).astype(np.float32)
SHEET = ((1., 0.), (.8, .035), (.62, .06))                 # the three sheets, top to bottom: light and softness (nm). The eye is focused on the top one
STEP = int(os.environ.get("STEP4", 1))                                # steps of 0.5 fs for one film frame
def exposure(i, w, h):
    d = np.load(__file__.replace("src/beat4.py", "frames/beat4.npz")); H = np.zeros((h, w), np.float32); tr = d["tracks"][:, i*STEP:BACK+i*STEP].astype(float); ages = np.arange(BACK)[::-1]*DT; tr[..., 1] -= D/2; k = w/NM
    for s, (a, b) in enumerate(SHEET): tracks(H, tr[(np.abs(tr[:, -1, 0]) < NM/2+4) & (d["sheet"] == s)], ages, 1.5*a, .045, .085, lambda q: (q[:, 0]*k+w/2, q[:, 1]*k+h/2, np.full(len(q), k), np.full(len(q), b)))
    x, y = (np.arange(w)+.5)/w*NM-NM/2, ((np.arange(h)+.5)/h-.5)*NM*h/w; W_ = (np.interp(x, d["hx"], d["heat"])/(1+np.exp((np.abs(y)[:, None]-D/2)/.25))*HEAT).astype(np.float32)
    H += weave(x, y)*(1/(1+np.exp((np.abs(y)-D/2)/.08)))[:, None]
    return H+W_, W_/(H+W_+1e-6)
if __name__ == "__main__":
    log, heat, sn, phi = run(int(sys.argv[2]) if len(sys.argv) > 2 else 4)
    for t in range(0, len(log), 700): print("t %5.0f fs  gate %+.2f  output %.2f V  in the channel %4d  passed %5.0f  <E>/(1.5kT) %.2f" % tuple(log[t]))
    n = log[:, 3]; late = n[log[:, 0] > 2500]; print("settled: %.0f +- %.0f" % (late.mean(), late.std()))
    b = log[:, 0] < 1800; q = heat[heat[:, 0] < 1800]; dr = q[:, 1] > G; ch = abs(q[:, 1]) <= G; e = lambda m: (q[m, 4].sum()*HW)
    print("heat released while switching, eV: source %.0f channel %.0f drain %.0f; energy stored on the output %.0f" % (e(q[:, 1] < -G), e(ch), e(dr), .5*COUT*VDD*VDD*1))
    vd = log[:, 2]; cur = np.gradient(np.convolve(log[:, 4], np.ones(200)/200, "same"), log[:, 0]); k = int(np.argmin(np.abs(n[1000:2000]-120)))+1000; TS = log[k, 0]
    print("picture at t = %.0f fs: %d in the channel, output %.2f V, about %.2f electrons per fs" % (TS, n[k], vd[k], cur[k]))
    TE = TS+(COUNT-STILL)*DT; _, _, sn, _ = run(int(sys.argv[2]) if len(sys.argv) > 2 else 4, tmax=TE, keep=(TE,), hist=BACK+COUNT); R = sn[TE]; ids = np.unique(np.concatenate([q[0] for q in R])); sh = np.zeros(len(ids), int); tr = np.full((len(ids), len(R), 2), np.nan, np.float32)
    for j, (a, x, s) in enumerate(R): _, p, q = np.intersect1d(ids, a, return_indices=True); tr[p, j] = x[q]; sh[p] = s[q]
    hs = []                                                                                    # heat: the average of eight runs, last 250 fs, per nm^2 and fs in units of 63 meV
    for sd in range(20, 28): l2, h2, _, _ = run(sd, tmax=TS); q = h2[h2[:, 0] > TS-250]; hs.append(np.histogram(q[:, 1], bins=84, range=(-L, L), weights=q[:, 4])[0]/(250*D))
    hm = np.convolve(np.mean(hs, 0), np.exp(-.5*(np.arange(-6, 7)/2.)**2)/5.01, "same"); print("heat by x:", np.round(hm[::7]*1e3, 2)); np.savez_compressed(sys.argv[1], tracks=tr, sheet=sh, heat=np.clip(hm*100, 0, None), hx=np.arange(84)-L+.5, t=TS, log=log); print("channel now", (abs(R[BACK+STILL-1][1][:, 0]) < G).sum(), "in the film's first and last frame", *[(abs(R[k][1][:, 0]) < G).sum() for k in (BACK, -1)], "all drawn", len(ids))

"""Physics for scenes 4, 5 and 6 as one sequence, packed for heart.py.   python3 heart_data.py <main.npz of wave.py> <out.npz>
Same simulations as beat4.py, wave.py and beat6.py; new here: the flip's crowd follows the circuit in time instead of standing at one moment."""
import sys, numpy as np
import beat4 as b4, beat6 as b6
from beat4 import KT, HW, M, NQ, TAU_EL, TAU_PH, DT
sm = lambda a, s, ax: np.apply_along_axis(lambda v: np.convolve(np.pad(v, 3*s, mode="edge"), (lambda k: k/k.sum())(np.exp(-.5*(np.arange(-3*s, 3*s+1)/s)**2)), "valid"), ax, a)
# ---- scene 4: positions every 2 fs
T4 = (330., 830.); E4 = 4
def gate():
    n = int((T4[1]-T4[0])/DT)+1; _, _, sn, _ = b4.run(4, tmax=T4[1], keep=(T4[1],), hist=n); R = sn[T4[1]][::E4]; ids = np.unique(np.concatenate([q[0] for q in R])); tr = np.full((len(ids), len(R), 2), np.nan, np.float32); sh = np.zeros(len(ids), np.uint8)
    for j, (a, x, s) in enumerate(R): _, p, q = np.intersect1d(ids, a, return_indices=True); tr[p, j] = x[q]; sh[p] = s[q]
    tr[..., 1] -= b4.D/2; tb = np.arange(T4[0], T4[1]+26, 25.); hs = 0
    for sd in range(20, 28): _, h, _, _ = b4.run(sd, tmax=T4[1]); hs = hs+np.histogram2d(h[:, 0], h[:, 1], bins=(tb, 84), range=None if 0 else [[tb[0], tb[-1]], [-b4.L, b4.L]], weights=h[:, 4])[0]
    hm = np.clip(sm(sm(hs/8/25/b4.D*100, 2, 0), 2, 1), 0, None); vis = (np.abs(np.nan_to_num(tr[..., 0], nan=99)) < 27).any(1); return tr[vis], sh[vis], hm
# ---- scene 6: each side from T6[0] to T6[1], positions every 5 fs
T6 = (1100., 4700.); E6 = 10
def crowd(side, c, seed):
    r = np.random.default_rng(seed); th = np.sqrt(KT/M); HX, HY, NECK, LEN = b6.HWX, b6.HWY, b6.NECK, b6.LEN; q = c[int(T6[0])]; n0 = int(q[3+side])
    X = np.stack([r.uniform(-HX, HX, n0), r.uniform(-HY, HY, n0)], 1); V = r.normal(0, th, (n0, 3)); st = np.zeros(n0, int); ID = np.arange(n0); nid = n0; R = []; heat = []; hot = []; cnt = []
    for k in range(int((T6[1]-T6[0])/DT)+1):
        t = T6[0]+k*DT; q = c[int(t)]; rin = (q[5+side]+(q[9] if side else 0))*b6.UA; rout = (q[7+side]+(0 if side else b6.LIFT*q[9]))*b6.UA; vin, vout = q[1+side], b6.VDD-q[1+side]
        if k % E6 == 0: R.append((ID.copy(), X.copy())); cnt.append((st == 0).sum())
        m = r.poisson(rin*DT)
        if m: v = r.normal(0, th, (m, 3)); v[:, 1] = -np.abs(v[:, 1]); X = np.concatenate([X, np.stack([r.uniform(-NECK, NECK, m), np.full(m, HY+LEN)], 1)]); V = np.concatenate([V, v]); st = np.concatenate([st, np.ones(m, int)]); ID = np.concatenate([ID, np.arange(nid, nid+m)]); nid += m
        a = np.nonzero((st == 0) & (X[:, 1] < -HY+2.5) & (np.abs(X[:, 0]) < NECK))[0]; m = min(r.poisson(rout*DT), len(a))
        if m: st[r.choice(a, m, replace=False)] = 2
        V[(st == 1) & (X[:, 1] > HY), 1] -= vin/LEN/M*DT; V[(st == 2) & (X[:, 1] < -HY), 1] -= vout/LEN/M*DT; o = (st == 2) & (X[:, 1] > -HY); V[o, 1] = -np.abs(V[o, 1])
        X += V[:, :2]*DT; st[(st == 1) & (X[:, 1] < HY)] = 0; p = st == 0; lim = np.where(p, HX, NECK)
        o = np.abs(X[:, 0]) > lim; X[o, 0] = np.sign(X[o, 0])*(2*lim[o]-np.abs(X[o, 0])); V[o, 0] *= -1; o = p & (np.abs(X[:, 1]) > HY); X[o, 1] = np.sign(X[o, 1])*(2*HY-np.abs(X[o, 1])); V[o, 1] *= -1; o = (st == 1) & (X[:, 1] > HY+LEN); V[o, 1] = -np.abs(V[o, 1])
        ke = .5*M*(V**2).sum(1); u = r.random(len(X)); pe = DT/TAU_PH*(NQ+1)*(ke > HW)*np.sqrt(np.clip(1-HW/np.maximum(ke, 1e-9), 0, 1)); pa = np.minimum(DT/TAU_PH*NQ*np.sqrt(1+HW/np.maximum(ke, .002)), .3)
        em = u < pe; ab = (u >= pe) & (u < pe+pa); el = (u > .8) & (u < .8+DT/TAU_EL); h = em | ab | el; kn = np.maximum(ke+HW*(ab*1.-em*1.), 0); d = r.normal(size=(h.sum(), 3)); d /= np.linalg.norm(d, axis=1)[:, None]; V[h] = d*np.sqrt(2*kn[h]/M)[:, None]
        heat += [(t, y, 1.) for y in X[em, 1]]+[(t, y, -1.) for y in X[ab, 1]]
        if side and 1850 < t < 2050: o = np.nonzero(np.abs(X[:, 1]-HY+1) < 2.5)[0]; hot += [(ke[j], t, *X[j]) for j in o]
        g = X[:, 1] > -HY-LEN; X, V, st, ID = X[g], V[g], st[g], ID[g]
    tr = np.full((nid, len(R), 2), np.nan, np.float32)
    for j, (a, x) in enumerate(R): tr[a, j] = x
    return tr, np.array(heat), max(hot) if hot else None, np.array(cnt)
def flip():
    c = b6.circuit(); out = []; tb = np.arange(T6[0], T6[1]+101, 100.); wd = np.where(np.abs(np.arange(52)-25.5) < b6.HWY, 2*b6.HWX, 2*b6.NECK)
    for s in (0, 1):
        hs = 0
        for sd in range(4):
            tr, h, hot, cnt = crowd(s, c, 100*s+sd); hs = hs+np.histogram2d(h[:, 0], h[:, 1], bins=(tb, 52), range=[[tb[0], tb[-1]], [-26, 26]], weights=h[:, 2])[0]
            if sd == 0: keep = tr, hot; print("side", s, "on the patch each 400 fs", cnt[::80], "circuit", c[1100:4701:400, 3+s].astype(int), "hot", hot)
        out.append((*keep, np.clip(sm(sm(hs/4/100/wd*100, 1, 0), 1, 1), 0, None)))
    return out
# ---- scene 5: the whole run, the plate's memory of 13 steps already in it, stored as the 1.7/1.5 power (heart.py raises it by 1.5)
def wave(path):
    d = np.load(path); r = (np.abs(d["m"])**2).sum(1).astype(np.float32).transpose(0, 2, 1); k = np.exp(-np.arange(0, 13, 2)/6.); k /= k.sum(); s = np.load("../frames/wave_5s.npz"); a = s["r"][50]*float(s["sc"]); q = float((a*r[80]).sum()/(r[80]**2).sum()); print("scale against wave_5s", q)
    g = np.stack([sum(k[b]*r[max(i-2*b, 0)] for b in range(7)) for i in range(len(r))])*q; return g**(1.7/1.5), d["x"], d["y"]
if __name__ == "__main__":
    tr, sh, h4 = gate(); print("gate", tr.shape, h4.max()); g, x, y = wave(sys.argv[1]); print("wave", g.shape, g.max()); f = flip()
    np.savez_compressed(sys.argv[2], t4=tr, sheet=sh, h4=h4.astype(np.float32), g=g.astype(np.float32), x=x, y=y, a6=f[0][0], b6=f[1][0], photon=np.array(f[1][1]), ha=f[0][2].astype(np.float32), hb=f[1][2].astype(np.float32)); print("saved", [v[0].shape for v in f], [v[2].max() for v in f])

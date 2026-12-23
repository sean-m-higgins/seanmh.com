"""Beat 6, the flip: two storage points of a fast memory cell, each holding the other in place.
Circuit: C dV/dt = pull-up(other) - pull-down(other) + push. Then every extra electron on each side as a classical particle.
  python3 beat6.py <out.npz>      units nm, fs, eV, V
Assumed: 0.15 fF a side, 0.7 V, 50 uA at full drive, a write push of 60 uA for 2 ps, drawn through the same channels as the cell's own current. Only the EXTRA electrons are drawn (0 to about 656 a side), as if spread
on a flat patch; the wires that connect the two sides are left out. The up path is really a hole channel: electrons leave through it."""
import sys, numpy as np
from beat4 import KT, HW, M, NQ, TAU_EL, TAU_PH, tracks
TP, LIFT = 2000., .5
VDD, C, Q = .7, .15e-15, 1.602e-19; NFULL = C*VDD/Q; UA = 1e-6/Q*1e-15                 # uA to electrons per fs
def ids(vg, vd, k): return k*(np.maximum(vg-.25, 0)/.45)**1.3*np.tanh(np.maximum(vd, 0)/.15)*np.sign(vd)
def circuit(tmax=16000, dt=1., push=60., tp=TP):
    """V[0] starts low (full of extra electrons), V[1] high. The write push pulls V[1] down (electrons in) and, half as hard, V[0] up, as a real write does."""
    V = np.array([0., VDD]); out = []
    for k in range(int(tmax/dt)):
        t = k*dt; dn = [ids(V[1-i], V[i], 50.) for i in (0, 1)]; up = [ids(VDD-V[1-i], VDD-V[i], 40.) for i in (0, 1)]; p = push*(500 < t < 500+tp)*(V[1] > 0)
        out.append((t, *V, *(NFULL*(1-V/VDD)), *dn, *up, p)); V = np.clip(V+np.array([up[0]-dn[0]+LIFT*p, up[1]-dn[1]-p])*UA*dt/NFULL*VDD, 0, VDD)
    return np.array(out)
# ---- the crowd. Each side is a patch 30 x 27 nm; ground comes in from below through a 12 nm channel, the supply takes away above.
CX, HWX, HWY, NECK, LEN = 18.6, 15., 13.5, 7., 12.; DT = .5
def crowd(side, n0, rate_in, rate_out, vin, vout, seed, tmax=420., hist=56):
    """Electrons of one side. rate: per fs; vin, vout: voltage drop along the lower and upper channel."""
    r = np.random.default_rng(seed); th = np.sqrt(KT/M); X = np.stack([r.uniform(-HWX, HWX, n0), r.uniform(-HWY, HWY, n0)], 1); V = r.normal(0, th, (n0, 3)); st = np.zeros(n0, int); ID = np.arange(n0); nid = n0; ring = []; heat = []
    for k in range(int(tmax/DT)):                                                       # st: 0 on the patch, 1 coming in, 2 going out
        m = r.poisson(rate_in*DT)
        if m: v = r.normal(0, th, (m, 3)); v[:, 1] = -np.abs(v[:, 1]); X = np.concatenate([X, np.stack([r.uniform(-NECK, NECK, m), np.full(m, HWY+LEN)], 1)]); V = np.concatenate([V, v]); st = np.concatenate([st, np.ones(m, int)]); ID = np.concatenate([ID, np.arange(nid, nid+m)]); nid += m
        c = np.nonzero((st == 0) & (X[:, 1] < -HWY+2.5) & (np.abs(X[:, 0]) < NECK))[0]; m = min(r.poisson(rate_out*DT), len(c))
        if m: st[r.choice(c, m, replace=False)] = 2
        V[(st == 1) & (X[:, 1] > HWY), 1] -= vin/LEN/M*DT; V[(st == 2) & (X[:, 1] < -HWY), 1] -= vout/LEN/M*DT; q = (st == 2) & (X[:, 1] > -HWY); V[q, 1] = -np.abs(V[q, 1])
        X += V[:, :2]*DT; st[(st == 1) & (X[:, 1] < HWY)] = 0; p = st == 0
        for a, lim in ((0, np.where(p, HWX, NECK)),): o = np.abs(X[:, a]) > lim; X[o, a] = np.sign(X[o, a])*(2*lim[o]-np.abs(X[o, a])); V[o, a] *= -1
        o = p & (np.abs(X[:, 1]) > HWY); X[o, 1] = np.sign(X[o, 1])*(2*HWY-np.abs(X[o, 1])); V[o, 1] *= -1
        o = (st == 1) & (X[:, 1] > HWY+LEN); V[o, 1] = -np.abs(V[o, 1])
        ke = .5*M*(V**2).sum(1); u = r.random(len(X)); pe = DT/TAU_PH*(NQ+1)*(ke > HW)*np.sqrt(np.clip(1-HW/np.maximum(ke, 1e-9), 0, 1)); pa = np.minimum(DT/TAU_PH*NQ*np.sqrt(1+HW/np.maximum(ke, .002)), .3)
        em = u < pe; ab = (u >= pe) & (u < pe+pa); el = (u > .8) & (u < .8+DT/TAU_EL); h = em | ab | el; kn = np.maximum(ke+HW*(ab*1.-em*1.), 0); d = r.normal(size=(h.sum(), 3)); d /= np.linalg.norm(d, axis=1)[:, None]; V[h] = d*np.sqrt(2*kn[h]/M)[:, None]
        if k*DT > tmax-250: heat += [(y, 1.) for y in X[em, 1]]+[(y, -1.) for y in X[ab, 1]]
        g = X[:, 1] > -HWY-LEN; X, V, st, ID = X[g], V[g], st[g], ID[g]; ring.append((ID.copy(), X.copy())); ring = ring[-hist:]
    tr = np.full((len(ID), len(ring), 2), np.nan, np.float32)
    for j, (a, x) in enumerate(ring): _, p, q = np.intersect1d(ID, a, return_indices=True); tr[p, j] = x[q]
    return tr, np.array(heat).reshape(-1, 2), .5*M*(V**2).sum(1), (st == 0).sum()
# ---- the picture: a camera over the plane. The two sides stand point-symmetric, as the two halves of a real cell do: the left one is turned half round.
HEAT = .75; FAR = np.array([-22., -36.])                                 # where the emptying side lies, nm; the filling side lies at 0, 0
VIEWS = dict(low=((7., 31., 13.), (-4., -4., 0.), 60., 3.), above=((-6., -3., 46.), (-6.5, -4., 0.), 60., 22.), back=((3., 35., 19.), (-5., -5., 0.), 57., -12.), wide=((10., 34., 22.), (-7., -9., 0.), 60., 6.)); VIEW = "back"     # eye, point looked at (nm), field of view, roll (degrees)
def camera(eye, at, fov, roll, w, h):
    """Plane point (nm) to picture (x, y, pixels per nm, softness in nm), and back."""
    e = np.array(eye); f = np.array(at)-e; f /= np.linalg.norm(f); r = np.cross(f, (0, 1., 0)); r *= np.sign(r[0])/np.linalg.norm(r); d = np.cross(f, r); d *= np.sign(d[1]-d[2]); c, s = np.cos(np.radians(roll)), np.sin(np.radians(roll)); r, d = c*r+s*d, c*d-s*r
    F = w/2/np.tan(np.radians(fov)/2); z0 = np.linalg.norm(np.array(at)-e)
    def proj(q): p = np.concatenate([q, np.zeros((len(q), 1))], 1)-e; z = np.maximum(p@f, 1e-3); return F*(p@r)/z+w/2, F*(p@d)/z+h/2, F/z, BLUR*np.abs(z/z0-1)
    def plane():
        x, y = np.meshgrid((np.arange(w)+.5-w/2)/F, (np.arange(h)+.5-h/2)/F); g = f+x[..., None]*r+y[..., None]*d; t = np.where(g[..., 2] < -1e-3, -e[2]/np.minimum(g[..., 2], -1e-3), 1e6); return e[0]+t*g[..., 0], e[1]+t*g[..., 1]
    return proj, plane
BLUR = .12
def exposure(i, w, h):
    d = np.load(__file__.replace("src/beat6.py", "frames/beat6.npz")); H = np.zeros((h, w), np.float32); W_ = np.zeros((h, w)); proj, plane = camera(*VIEWS[VIEW], w, h); x, y = plane()
    for s, at, sg in ((0, FAR, -1), (1, np.zeros(2), 1)):
        tracks(H, d[f"tr{s}"].astype(float)*sg+at, d["ages"], 1.6, .048, .09, proj)
        e = lambda v: 1/(1+np.exp(np.clip(v/.4, -50, 50))); X, Y = (x-at[0])*sg, (y-at[1])*sg; shape = np.maximum(e(np.abs(X)-HWX)*e(np.abs(Y)-HWY), e(np.abs(X)-NECK)*(np.abs(Y) >= HWY)*e(np.abs(Y)-HWY-LEN)); H += .035*shape.astype(np.float32); W_ += np.interp(Y, d["hy"], d[f"heat{s}"])*shape*HEAT
    p = d["photon"].astype(float); u, v, k, _ = proj(p[None]); r2 = ((np.arange(w)+.5-u)[None]**2+(np.arange(h)+.5-v)[:, None]**2)/k**2; G = (5*np.exp(-r2/2/.2**2)+.35*np.exp(-r2/2/.9**2)).astype(np.float32); W_ = W_.astype(np.float32); t = H+W_+G+1e-6
    return H+W_+G, W_/t, np.where(G > .01, G/t, 0)
if __name__ == "__main__":
    c = circuit(); f = c[:, 3:5]/NFULL; s = f.sum(1)
    for k in range(0, 8000, 400): print("t %6.0f fs  V %.2f %.2f  extra electrons %4.0f %4.0f" % (c[k, 0], *c[k, 1:5]))
    print("sum of both sides, share of a full side: %.2f to %.2f; push ends at %.0f fs, right side then holds %.0f%%, left %.0f%%" % (s.min(), s.max(), 500+TP, *100*f[int(500+TP)][::-1]))
    k = int(np.argmax(f[:, 1] > .50)); q = c[k]; print("picture at t = %.0f fs: V %.2f %.2f, extra electrons %d and %d, sum %.0f of %.0f" % (q[0], *q[1:5], q[3]+q[4], NFULL))
    out = {}; T = 420
    for s in (0, 1):
        rin, rout = (q[5+s]+(q[9] if s else 0))*UA, (q[7+s]+(0 if s else LIFT*q[9]))*UA; dV = (rin, rout, q[1+s], VDD-q[1+s]); n0 = int(round(q[3+s]-(rin-rout)*T)); hs = []
        for sd in range(8):
            tr, hh, ke, n = crowd(s, n0, *dV, 100*s+sd, T); hs.append(np.histogram(hh[:, 0], bins=52, range=(-26, 26), weights=hh[:, 1])[0]/250)
            if sd == 0: out[f"tr{s}"] = tr; print("side", s, "in %.2f out %.2f per fs; on the patch" % (rin, rout), n, "drawn", len(tr), "hottest %.2f eV" % ke.max())
            if sd == 0 and s == 1: l = tr[:, -1]; near = np.abs(l[:, 1]-HWY+1) < 2.5; j = np.nonzero(near)[0][np.argmax(ke[near])]; out["photon"] = l[j]; print("photon at", l[j], "electron had %.2f eV" % ke[j])
        w = np.where(np.abs(np.arange(52)-25.5) < HWY, 2*HWX, 2*NECK); hm = np.convolve(np.mean(hs, 0)/w, np.exp(-.5*(np.arange(-4, 5)/1.3)**2)/3.26, "same"); out[f"heat{s}"] = np.clip(hm*100, 0, None); print("heat", np.round(hm[::4]*1e3, 1))
    np.savez_compressed(sys.argv[1], ages=np.arange(56)[::-1]*DT, hy=np.arange(52)-25.5, **out)

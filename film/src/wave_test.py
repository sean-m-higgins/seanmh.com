"""Checks on the wave, and packing of the shot.  python3 wave_test.py <dir with main, free, halfdt, bigbox, finegrid .npz> <out.npz>"""
import sys, numpy as np
from wave import *
P = sys.argv[1]+"/"; L = lambda n: np.load(P+n+".npz")
d = L("main"); m, x, y = d["m"], d["x"], d["y"]; dx = .2; f = L("free")["m"]; k0 = np.sqrt(E0*MT/HB2M)
R = lambda m: (np.abs(m)**2).sum(1)
r, r0 = R(m), R(f); A, B = 66, 137
# free wave against the exact formula, all frames
e = 0
for i in range(0, 217, 12):
    t = i/6; s = SIG*np.sqrt(1+(HB2M/MT/HB*t/SIG**2)**2); xc = X0+2*HB2M/MT*k0/HB*t
    g = np.exp(-((x[:, None]-xc)**2+y**2)/(2*s*s))/(2*np.pi*s*s); e = max(e, abs(r0[i]-g).max()/g.max())
print(f"free flight against the exact solution, worst point of any frame: {e:.1e} of the peak; speed {2*HB2M/MT*k0/HB:.3f} nm/fs")
print("free: wavelength from phase", 2*np.pi/np.angle((f[100, 0, 1:]*f[100, 0, :-1].conj()).sum())*dx, "expected", 2*np.pi/k0)
def cmp(n):
    o = L(n); q = o["m"]; X, Y = o["x"], o["y"]; dd = float(o["dx"]); w = 0
    for i in range(A, B+1, 8):
        a = r[i]; b = R(q[i:i+1])[0]
        if b.shape != a.shape or abs(X[0]-x[0]) > 1e-6:
            b = np.array([np.interp(x, X, c) for c in b.T]).T; b = np.array([np.interp(y, Y, c) for c in b])
            s = (abs(x) < 25) & (abs(x) > 1); a, b = a[s], b[s]
        w = max(w, abs(a-b).max()/r[i].max())
    print(f"{n}: largest change of the density in the shot {w:.1e} of the peak")
for n in ("halfdt", "bigbox", "finegrid"):
    try: cmp(n)
    except FileNotFoundError: print(n, "missing")
# ring spacing upstream on the axis, against half a wavelength
i = 128; j = abs(y).argmin(); q = (r[i]-r0[i])[:, j]/r0[i][:, j]; s = (x > -17) & (x < -2); xs, qs = x[s], q[s]
c = [xs[k]+.5*dx*(qs[k-1]-qs[k+1])/(qs[k-1]-2*qs[k]+qs[k+1]) for k in range(1, len(qs)-1) if qs[k] > qs[k-1] and qs[k] > qs[k+1]]
print("rings at x =", np.round(c, 2), "spacing", np.round(np.diff(c), 2), "half wavelength", np.pi/k0)
print("mirror symmetry in y:", abs(r[i]-r[i][:, ::-1]).max()/r[i].max())
z = np.linspace(0, W, 101)
sel = m[54:B+1]; q = np.stack([sel.real, sel.imag], -1); sc = abs(q).max()/32000
np.savez_compressed(sys.argv[2], q=np.round(q/sc).astype(np.int16), sc=sc, x=x, y=y, first=54, fs_per_frame=FR)
back = np.round(q/sc)*sc; print("packing error in density:", abs((back**2).sum((1, 4))-r[54:B+1]).max()/r.max())

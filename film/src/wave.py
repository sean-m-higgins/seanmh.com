"""Scene 5 physics. One electron in a 5 nm silicon sheet meets one phosphorus ion.
Effective-mass approximation: i hbar dF/dt = [T_xy(0.19) + T_z(0.98) + V_ion] F, F=0 at both faces.
Split-step: Fourier in the plane, sine waves through the thickness. Units nm, fs, eV.
  python3 wave.py fit | run <name> [dt_as] [dx] [Lx] [Ly] [ion 0/1]"""
import sys, numpy as np, time
HB = .6582119569; HB2M = .0380998; MT, ML = .19, .98
C = 1.4399645/11.7; W = 5.0; RC = .25
U0 = 2.56              # eV, depth of the core; set by `fit` so the donor binds by 45 meV
E0, SIG, X0 = .20, 4.0, -13.0   # drive energy, |F|^2 sigma, start
FR = 1/6               # fs per film frame: 24 fps, 3 s = 12 fs
def ion(r2, u0=None):
    r = np.sqrt(r2 + .1**2)
    return -C/r - (U0 if u0 is None else u0)*np.exp(-r2/RC**2)
def fit():
    n, d = 72, .2; x = (np.arange(n)-n/2+.5)*d
    k = 2*np.pi*np.fft.fftfreq(n, d); dt = .1
    X, Y, Z = np.meshgrid(x, x, x, indexing="ij"); r2 = X*X+Y*Y+Z*Z
    KX, KY, KZ = np.meshgrid(k, k, k, indexing="ij"); T = HB2M*((KX**2+KY**2)/MT+KZ**2/ML)
    def bind(u0):
        V = ion(r2, u0); f = np.exp(-np.sqrt(r2)/1.8); p = 2.
        for s, nst in ((1., 60), (.2, 120), (.05, 200)):
            a, b = np.exp(-V*p*s/2), np.exp(-T*p*s)
            for _ in range(nst): f = a*np.fft.ifftn(b*np.fft.fftn(a*f)).real; f /= np.sqrt((f*f).sum())
        return -((f*np.fft.ifftn(T*np.fft.fftn(f)).real).sum()+(V*f*f).sum())
    print("no core (theory, eps 11.7: 29.7 meV):", bind(0)*1e3)
    lo, hi = 0., 4.
    for _ in range(9):
        m = (lo+hi)/2; b = bind(m); print(m, b*1e3, flush=True); lo, hi = (m, hi) if b < .045 else (lo, m)
def run(name, dt=.025, dx=.2, Lx=76.8, Ly=51.2, on=1, tmax=36.):
    nx, ny, nz = int(round(Lx/dx)), int(round(Ly/dx)), 24
    x, y = (np.arange(nx)-nx/2+.5)*dx, (np.arange(ny)-ny/2+.5)*dx
    j = np.arange(1, nz+1); z = j*W/(nz+1)
    S = np.sqrt(2/(nz+1))*np.sin(np.pi*np.outer(j, j)/(nz+1))        # its own inverse
    kx, ky = 2*np.pi*np.fft.fftfreq(nx, dx), 2*np.pi*np.fft.fftfreq(ny, dx)
    k0 = np.sqrt(E0*MT/HB2M)
    Tz = HB2M/ML*(np.pi*j/W)**2; Txy = HB2M/MT*(kx[:, None]**2+ky**2)
    f2 = np.exp(-((x[:, None]-X0)**2+y**2)/(4*SIG**2)+1j*k0*x[:, None])
    F = S[:, :1, None]*f2; F = F/np.sqrt((abs(F)**2).sum())         # lowest sheet state; sum|F|^2=1
    V = on*ion(x[None, :, None]**2+y**2+(z[:, None, None]-W/2)**2)
    n = int(round(FR/dt)); dt = FR/n; print(name, "dt", dt, "grid", F.shape, "k0", k0, "lambda", 2*np.pi/k0, flush=True)
    a, h = np.exp(-1j*V*dt/HB), np.exp(-.5j*V*dt/HB)
    bz, bxy = np.exp(-1j*Tz*dt/HB), np.exp(-1j*Txy*dt/HB)
    def en(F):
        q = np.fft.fft2(F); q2 = (abs(q)**2).sum(0)/(nx*ny); m = S@F.reshape(nz, -1)
        return (q2*Txy).sum()+((abs(m)**2).sum(1)*Tz).sum()+(V*abs(F)**2).sum()
    cx = abs(x) <= 26; cy = abs(y) <= 15; keep = []; t0 = time.time(); e0 = en(F)
    N = int(round(tmax/FR))
    for i in range(N+1):
        m = (S[:5]@F.reshape(nz, -1)).reshape(5, nx, ny)
        keep.append(m[:, cx][:, :, cy].astype(np.complex64)/dx)       # per nm^2
        if i % 24 == 0:
            r = (abs(F)**2).sum(0); ed = max(r[:3].sum(), r[-3:].sum(), r[:, :3].sum(), r[:, -3:].sum())
            print(f"t={i*FR:5.1f} norm-1={r.sum()-1:+.1e} dE={(en(F)-e0)*1e3:+.3f} meV edge={ed:.1e} "
                  f"in5={np.sum(abs(m)**2):.5f} sub1={np.sum(abs(m[0])**2):.4f} {time.time()-t0:.0f}s", flush=True)
        if i == N: break
        F = h*F
        for s in range(n):
            q = np.fft.fft2((S@F.reshape(nz, -1)).reshape(F.shape))*bz[:, None, None]*bxy
            F = (S@np.fft.ifft2(q).reshape(nz, -1)).reshape(F.shape)*(a if s < n-1 else h)
    np.savez(f"{sys.argv[-1]}/{name}.npz", m=np.array(keep), x=x[cx], y=y[cy], dt=dt, dx=dx)
if __name__ == "__main__":
    if sys.argv[1] == "fit": fit()
    else: run(sys.argv[2], *map(float, sys.argv[3:-1]))

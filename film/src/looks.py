"""The three looks. Every frame is a function of (look, frame number, size) and the stored wave.
  python3 looks.py <data.npz> still <look> <frame> <width> <out.png>
  python3 looks.py <data.npz> film  <look> <out.mp4> [width] [crf]
Threads: LOOKS_THREADS (1 or 2)."""
import ctypes, os, subprocess, sys, time, numpy as np, resource
import lattice
HERE = os.path.dirname(os.path.abspath(__file__)); LIB = os.environ.get("LOOKS_LIB", HERE+"/looks.dylib")
if not os.path.exists(LIB): subprocess.run(["cc", "-O3", "-ffast-math", "-mcpu=native", "-shared", "-fPIC", HERE+"/looks.c", "-o", LIB], check=True)
lib = ctypes.CDLL(LIB); lib.threads(int(os.environ.get("LOOKS_THREADS", 2)))
f_, i_ = ctypes.c_float, ctypes.c_int
ptr = lambda a: a.ctypes.data_as(ctypes.c_void_p)
W = 5.0; START, COUNT = 66, 72; REF = .0098   # REF: peak density of the untouched wave, per nm^2
hexc = lambda s: np.array([int(s[i:i+2], 16)/255 for i in (0, 2, 4)])**2.2
class Data:
    def __init__(s, path):
        d = np.load(path); s.m = d["m"] if "m" in d else (d["q"]*np.float32(d["sc"])).view(np.complex64)[..., 0]; s.x, s.y = d["x"], d["y"]; s.dx = float(s.x[1]-s.x[0])
        s.first = int(d["first"]) if "first" in d else 0
        s.u = lattice.cell(64)
    def amp(s, i): return s.m[i-s.first]
    def rho(s, i): return (np.abs(s.amp(i))**2).sum(0).T.astype(np.float32)/REF
def blur(a, sig):
    """Gaussian blur on a reduced grid; sig in pixels of a. Edges reflect."""
    k = max(1, int(sig//4)); h, w = a.shape; H, Wd = h//k*k, w//k*k
    b = a[:H, :Wd].reshape(H//k, k, Wd//k, k).mean((1, 3)); s = sig/k; r = int(3*s)+1
    g = np.exp(-.5*(np.arange(-r, r+1)/s)**2); g /= g.sum()
    for ax in (0, 1):
        n = b.shape[ax]; p = np.pad(b, [(r, r) if q == ax else (0, 0) for q in (0, 1)], mode="symmetric"); o = 0
        for t, gg in enumerate(g): o = o+gg*np.take(p, range(t, t+n), ax)
        b = o
    if k == 1: return b.astype(np.float32)
    def up(b, n, ax):
        q = np.clip((np.arange(n)+.5)/k-.5, 0, b.shape[ax]-1); i = np.minimum(q.astype(int), b.shape[ax]-2); f = (q-i).astype(np.float32); f = f[:, None] if ax == 0 else f
        return np.take(b, i, ax)*(1-f)+np.take(b, i+1, ax)*f
    return up(up(b.astype(np.float32), h, 0), w, 1)
def ramp(v, stops):
    """v in 0..1 to linear colour through given stops [(pos, hex)], without kinks (kinks show as contour lines)."""
    p = [a for a, _ in stops]; c = np.array([hexc(h)**.45 for _, h in stops]); q = np.linspace(-.3, 1.3, 3277); k = np.exp(-.5*np.linspace(-3, 3, 361)**2); k /= k.sum()
    lut = np.stack([np.convolve(np.pad(np.interp(q, p, c[:, j]), 180, mode="edge"), k, "valid") for j in range(3)], -1)
    x = np.clip(v, 0, 1); return np.stack([np.interp(x, q, lut[:, j]) for j in range(3)], -1).astype(np.float32)**(1/.45)

def plate(D, i, w, h):
    ppn = w/27.; cx, cy = -.6, 0.
    # long exposure: the plate keeps the last few femtoseconds
    H = 0; tot = 0
    for b in range(0, 13, 2):
        k = np.exp(-b/6); tot += k; H = H+k*D.rho(max(i-b, 0))
    H = np.ascontiguousarray(((H/tot)**1.7).astype(np.float32)); p = np.ascontiguousarray(D.u.mean(2))
    o = np.zeros((h, w), np.float32)
    lib.grains(ptr(H), i_(len(D.x)), i_(len(D.y)), f_(D.x[0]), f_(D.y[0]), f_(D.dx), ptr(p), i_(64), ptr(o), i_(w), i_(h), f_(cx), f_(cy), f_(ppn),
               f_(.0125), f_(.006), f_(.024), f_(1.05), f_(.002), f_(1.5), ctypes.c_uint32(5))
    g = blur(o, .10*ppn)*.5+blur(o, .8*ppn)*.5
    v = 1-np.exp(-(o*.66+g*.30))
    return ramp(v, [(0, "07101a"), (.12, "0d2536"), (.4, "2c6680"), (.7, "9cc6cc"), (1, "f7fbf3")])

def engraving(D, i, w, h):
    ppn = w/34.; cx, cy = -2.5, 0.
    f = D.amp(i)[0].T/np.sqrt(REF); g = np.ascontiguousarray(np.stack([f.real, f.imag], -1).astype(np.float32))
    p = np.ascontiguousarray(D.u.mean(2)); o = np.zeros((h, w, 2), np.float32)
    lib.engrave(ptr(g), i_(len(D.x)), i_(len(D.y)), f_(D.x[0]), f_(D.y[0]), f_(D.dx), ptr(p), i_(64), ptr(o), i_(w), i_(h), f_(cx), f_(cy), f_(ppn),
                f_(30), f_(.0), f_(.70), f_(.25), f_(.85), i_(2 if w > 2500 else 3))
    L, A = o[..., 0], np.clip(o[..., 1], 0, 1.6)
    base = hexc("0b0f16"); ink = 1.22*ramp(A/1.6, [(0, "2b4a5c"), (.35, "6fa9b8"), (.7, "cfe6e4"), (1, "fbfdf8")])
    return base*(1-L[..., None])+ink*L[..., None]

_cells = None
def cells(D, n=64, b0=.0085, nm=6, sig=.017):
    global _cells
    if _cells is None:
        k = np.fft.fftfreq(n, lattice.A/n)*2*np.pi; k2 = k[:, None, None]**2+k[None, :, None]**2+k[None, None]**2
        at = np.zeros((n,)*3); idx = (lattice.atoms_cell()*n).round().astype(int) % n; at[tuple(idx.T)] = 1
        q = np.fft.fftn(at)*np.exp(-k2*sig**2/2); at = np.fft.ifftn(q).real; at /= at.max(); out = []
        for m in range(nm):
            s = 0 if m == 0 else b0*2**m; G = np.exp(-k2*s*s/2)
            out.append(np.stack([np.fft.ifftn(np.fft.fftn(a)*G).real for a in (D.u, at)], -1))
        _cells = np.ascontiguousarray(np.array(out, np.float32))
    return _cells
def mist(D, i, w, h):
    m = D.amp(i); z = np.linspace(0, W, 27); sn = np.sqrt(2/W)*np.sin(np.pi*np.arange(1, 6)[:, None]*z/W)
    e = np.abs(np.tensordot(m, sn, (0, 0)))**2*(W/2)/REF                       # nx, ny, nz; 1 = peak of the untouched wave
    e = np.ascontiguousarray(e.transpose(1, 0, 2).astype(np.float32)); C = cells(D)
    v_ = VIEW; at = np.array([-3.0+(i-START)*.042, 0, 2.5])           # the camera follows the electron at about half its speed
    eye = at+v_["d"]*np.array(v_["dir"])/np.linalg.norm(v_["dir"]); aim = at+np.array(v_["off"])
    fw = aim-eye; dist = np.linalg.norm(fw); fw /= dist
    r = np.cross(fw, [0, 0, 1]); r /= np.linalg.norm(r); dn = np.cross(fw, r)
    cam = np.array([*eye, *r, *dn, *fw, v_["f"], v_["d"], v_["lens"], v_["step"], v_["kem"], v_["kabs"], v_["atl"], v_["ata"], v_["ax"]], np.float32); o = np.zeros((h, w, 3), np.float32)
    lib.mist(ptr(e), i_(len(D.x)), i_(len(D.y)), i_(27), f_(D.x[0]), f_(D.y[0]), f_(D.dx), ptr(C), i_(64), i_(6), f_(.0085), ptr(o), i_(w), i_(h), ptr(cam))
    E, A = o[..., 0], o[..., 1]; g = blur(E, w*.010)
    v = 1-np.exp(-(E+g*.06)**1.5); a = 1-np.exp(-A)
    return ramp(v, [(0, "070a13"), (.1, "0c1d31"), (.35, "215a75"), (.65, "7dbbc6"), (.9, "e6f4ef"), (1, "fdfefa")])+a[..., None]*hexc("8fb0ba")*.8

VIEW = dict(step=.04, d=22., dir=(0, -1, 1), off=(-1, 0, 0), f=1.0, lens=.012, kem=.40, kabs=.03, atl=1., ata=15., ax=.035)
LOOKS = {"plate": plate, "engraving": engraving, "mist": mist}
def frame(D, look, i, w):
    h = w*9//16; c = LOOKS[look](D, i, w, h)
    s = np.clip(c, 0, 1)**(1/2.2)
    r = np.random.default_rng(11); d = r.random((h, w), np.float32)-r.random((h, w), np.float32)   # one fixed dither for the whole film
    return (s*255+d[..., None]*.75+.5).clip(0, 255).astype(np.uint8)
if __name__ == "__main__":
    D = Data(sys.argv[1]); mode, look = sys.argv[2:4]; t0 = time.time()
    if mode == "still":
        w = int(sys.argv[5]); im = frame(D, look, START+int(sys.argv[4]), w)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{w*9//16}", "-i", "-", "-frames:v", "1", sys.argv[6]], input=im.tobytes(), check=True)
        n = 1
    else:
        w = int(sys.argv[5]) if len(sys.argv) > 5 else 1920; crf = sys.argv[6] if len(sys.argv) > 6 else "18"; n = COUNT; tr = 0
        p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{w*9//16}", "-r", "24", "-i", "-",
            "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-x264-params", "aq-mode=3:deblock=-1,-1", "-threads", "2", "-pix_fmt", "yuv420p",
            "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", sys.argv[4]], stdin=subprocess.PIPE)
        for k in range(n): t1 = time.time(); im = frame(D, look, START+k, w); tr += time.time()-t1; p.stdin.write(im.tobytes())
        p.stdin.close(); p.wait(); print("render s/frame", round(tr/n, 2))
    print(look, f"{(time.time()-t0)/n:.2f} s/frame all in, peak {resource.getrusage(resource.RUSAGE_SELF).ru_maxrss/2**20:.0f} MB")

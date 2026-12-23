"""The plate look. A scene gives an exposure map; the emulsion turns it into grains.
  python3 plate.py still <scene 4|5|6> <frame> <width> <out.png>
  python3 plate.py maps ... | grains ... (see the end of this file)
Threads: LOOKS_THREADS (1 or 2)."""
import ctypes, os, subprocess, sys, numpy as np
import lattice
from looks import ramp, blur
HERE = os.path.dirname(os.path.abspath(__file__)); LIB = os.environ.get("EMULSION_LIB", HERE+"/emulsion.dylib")
if not os.path.exists(LIB): subprocess.run(["cc", "-O3", "-ffast-math", "-mcpu=native", "-shared", "-fPIC", HERE+"/emulsion.c", "-o", LIB], check=True)
lib = ctypes.CDLL(LIB); lib.threads(int(os.environ.get("LOOKS_THREADS", 2)))
f_, i_ = ctypes.c_float, ctypes.c_int; ptr = lambda a: a.ctypes.data_as(ctypes.c_void_p)
SEED = 5; q = np.linspace(0, 1, 256)
COOL = ramp(q, [(0, "07101a"), (.12, "0d2536"), (.4, "2c6680"), (.7, "9cc6cc"), (1, "f7fbf3")])     # the colours of the first plate
WARM = ramp(q, [(0, "0a1017"), (.12, "2b1812"), (.4, "8a4526"), (.7, "d99a66"), (1, "fbead2")])
GOLD = ramp(q, [(0, "0b1016"), (.12, "33280f"), (.4, "a5822f"), (.7, "f0d48a"), (1, "fffbee")])
LUT = np.ascontiguousarray(np.concatenate([COOL, WARM, GOLD]).astype(np.float32)); FOG = .0015; M0 = 1.85      # M0: mean light when every grain is developed

def coating(w, h):
    """Hand-poured emulsion is a little uneven: its speed over the frame, mean 1."""
    r = np.random.default_rng(SEED); x = (np.arange(w)+.5)*1920/w; y = (np.arange(h)+.5)*1080/h
    n = sum(a*np.outer(np.cos(y*ky+p), np.cos(x*kx+s)) for a, kx, ky, p, s in
            [(1/(1+i*.12), *(r.normal(0, .0035*(1+i*.25), 2)), *(r.random(2)*6.3)) for i in range(16)]); return (1+.05*n/n.std()).astype(np.float32)
def prepare(H, heat=None, gold=None):
    """Exposure, and the shares of it that are heat and gold, to the map (chance, heat, gold)."""
    mh, mw = H.shape; e = H*coating(mw, mh); P = 1-np.exp(-e-FOG); own = e/(e+FOG); z = np.zeros_like(P)
    return np.ascontiguousarray(np.stack([P, z if heat is None else heat*own, z if gold is None else gold*own], -1).astype(np.float32))
def grains(m, w, h, crop=None, scale=1., seed=SEED):
    """Grains lying over each other, plus the glow they give inside the emulsion, then one tone curve. Linear colour."""
    mh, mw = m.shape[:2]; x0, y0, cw, ch = crop or (0, 0, w, h); o = np.zeros((ch, cw, 3), np.float32)
    lib.emulsion(ptr(m), i_(mw), i_(mh), ptr(o), i_(cw), i_(ch), i_(x0), i_(y0), f_(1920/w), f_(scale), ctypes.c_uint32(seed)); o *= .66
    X = np.clip((np.arange(cw)+x0+.5)*mw/w-.5, 0, mw-1.001); Y = np.clip((np.arange(ch)+y0+.5)*mh/h-.5, 0, mh-1.001); i, j = X.astype(int), Y.astype(int); a, b = (X-i).astype(np.float32), (Y-j).astype(np.float32)[:, None]
    share = [None, m[..., 1], m[..., 2]]
    for f in (0, 1, 2):
        if f and not share[f].any(): continue
        s = m[..., 0]*(1-share[1]-share[2] if f == 0 else share[f]); g = .15*M0*(blur(s, 7*mw/1920)+blur(s, 57*mw/1920))
        o[..., f] += (g[np.ix_(j, i)]*(1-a)+g[np.ix_(j, i+1)]*a)*(1-b)+(g[np.ix_(j+1, i)]*(1-a)+g[np.ix_(j+1, i+1)]*a)*b
    t = o.sum(-1); v = np.minimum((1-np.exp(-t))*255, 254.99); k = v.astype(int); v = (v-k)[..., None]; c = 0
    for f in (0, 1, 2):
        if f == 0 or o[..., f].any(): c = c+(LUT[256*f+k]*(1-v)+LUT[256*f+k+1]*v)*(o[..., f]/(t+1e-9))[..., None]
    return c
def up(q, w, h):
    """A coarse map drawn larger, straight lines between."""
    a, b = q.shape; X, Y = np.clip((np.arange(w)+.5)*b/w-.5, 0, b-1.001), np.clip((np.arange(h)+.5)*a/h-.5, 0, a-1.001); i, j = X.astype(int), Y.astype(int); f, g = (X-i).astype(np.float32), (Y-j).astype(np.float32)[:, None]
    return (q[np.ix_(j, i)]*(1-f)+q[np.ix_(j, i+1)]*f)*(1-g)+(q[np.ix_(j+1, i)]*(1-f)+q[np.ix_(j+1, i+1)]*f)*g
def to8(c):
    s = np.clip(c, 0, 1)**(1/2.2); h, w = s.shape[:2]; r = np.random.default_rng(11); d = r.random((h, w), np.float32)-r.random((h, w), np.float32)
    return (s*255+d[..., None]*.6+.5).clip(0, 255).astype(np.uint8)
def save(im, path):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{im.shape[1]}x{im.shape[0]}", "-i", "-", "-frames:v", "1", path], input=im.tobytes(), check=True)

# ---- beat 5
NM5 = 27.; C5 = (-.6, 0.); START5, COUNT5 = 48, 120               # view as in the first plate
class Wave:
    def __init__(s, path=HERE+"/../frames/wave_5s.npz"):
        d = np.load(path); s.r = d["r"].astype(np.float32)*float(d["sc"]); s.x, s.y, s.first = d["x"], d["y"], int(d["first"]); s.p = np.ascontiguousarray(lattice.cell(64).mean(2))
    def H(s, i, w, h):
        """The plate remembers: exposure is the density of the last few femtoseconds, fading as it goes."""
        k = [np.exp(-b/6) for b in range(0, 13, 2)]
        g = np.ascontiguousarray(sum(a*s.r[max(START5+i-2*b-s.first, 0)] for b, a in enumerate(k))/sum(k)).astype(np.float32); o = np.zeros((h, w), np.float32)
        lib.field(ptr(np.ascontiguousarray(g**(1.7/1.5))), i_(len(s.x)), i_(len(s.y)), f_(s.x[0]), f_(s.y[0]), f_(s.x[1]-s.x[0]), ptr(s.p), i_(64), ptr(o), i_(w), i_(h), f_(C5[0]), f_(C5[1]), f_(NM5))
        e = lambda v: float(np.clip(v, 0, 1)**2*(3-2*np.clip(v, 0, 1)))
        return e((i+1)/20)*e((COUNT5-i)/26)*1.05*o**1.5                   # contrast raised, as a hard plate does: density to the power 1.7, silicon's pattern 1.5
_w = None
def scene(n, i, mw, mh):
    global _w
    if n == 5: _w = _w or Wave(); return prepare(_w.H(i, mw, mh))
    m = __import__(f"beat{n}"); return prepare(*m.exposure(i, mw, mh))
def clip(n, i, count, mw, mh):
    """A scene as a loop on its own: a soft start and end."""
    m = scene(n, i, mw, mh); m[..., 0] *= 1 if n == 5 else min(1, (i+1)/12, (count-i)/12); return m
def code(m):
    """Exposure map to the picture the web video carries: root of the chance as brightness; heat takes out blue and half of green, gold only blue."""
    c, h, g = np.sqrt(m[..., 0]), m[..., 1], m[..., 2]
    return (np.stack([c, c*(1-.5*h), c*(1-np.clip(h+g, 0, 1))], -1)*255+.5).clip(0, 255).astype(np.uint8)
def encode(path, w, frames, args, h=None, crf=None):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{w}x{h or w*9//16}", "-r", "24", "-i", "-", "-vf", "scale=out_color_matrix=bt709:out_range=tv",
        *args, "-threads", "2", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart", path], stdin=subprocess.PIPE)
    for f in frames: p.stdin.write(f.tobytes())
    p.stdin.close(); assert p.wait() == 0
if __name__ == "__main__":
    if sys.argv[1] == "still":
        _, _, n, i, w, out = sys.argv; w = int(w); mw = max(1920, w); save(to8(grains(scene(int(n), int(i), mw, mw*9//16), w, w*9//16)), out)
    if sys.argv[1] == "maps":                                             # python3 plate.py maps <scene> <count> <out.mp4> : lossless exposure film
        _, _, n, c, out = sys.argv; encode(out, 1920, (code(clip(int(n), i, int(c), 1920, 1080)) for i in range(int(c))), ["-c:v", "libx264", "-preset", "fast", "-crf", "4"])
    if sys.argv[1] == "grains":                                           # python3 plate.py grains <scene> <count> <width> <scale> <out.mp4> : grained film, near lossless
        _, _, n, c, w, s, out = sys.argv; w = int(w); encode(out, w, (to8(grains(clip(int(n), i, int(c), 1920, 1080), w, w*9//16, scale=float(s))) for i in range(int(c))), ["-c:v", "libx264", "-preset", "fast", "-crf", "6"])

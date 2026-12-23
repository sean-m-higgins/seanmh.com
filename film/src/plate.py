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
SEED = 5; K = np.array([.16, .10, .36, .74, .97], np.float32)          # softness of developing; tone: base, spread, by exposure; silver opacity
q = np.linspace(0, 1, 256)
COOL = ramp(q, [(0, "0c2030"), (.25, "1f4f66"), (.5, "4f8fa3"), (.75, "a5ced2"), (1, "f7fbf3")])
WARM = ramp(q, [(0, "1c1210"), (.25, "5a2f1e"), (.5, "a4562c"), (.75, "d99255"), (1, "f6d3a4")])
GOLD = ramp(q, [(0, "6b5526"), (.4, "e8c878"), (1, "fffaea")])
BASE = ramp(q, [(0, "060d14"), (.1, "091722"), (.5, "14374a"), (1, "2b6076")])   # bare glass and the soft halo inside the emulsion
LUT = np.ascontiguousarray(np.concatenate([COOL, WARM, GOLD, BASE]).astype(np.float32))

def coating(w, h):
    """The plate itself, in u: hand-poured emulsion is a little uneven and stops short of the glass edge. Returns (speed, cover)."""
    r = np.random.default_rng(SEED); x = (np.arange(w)+.5)*1920/w; y = (np.arange(h)+.5)*1080/h
    n = sum(a*np.outer(np.cos(y*ky+p), np.cos(x*kx+s)) for a, kx, ky, p, s in
            [(1/(1+i*.12), *(r.normal(0, .0035*(1+i*.25), 2)), *(r.random(2)*6.3)) for i in range(16)]); n /= n.std()
    def wob(t, amp, k): return sum(k[i][0]*np.sin(t*k[i][1]+k[i][2]) for i in range(len(k)))*amp
    ks = [[(r.random()/(1+i*.35), .006*(1.45**i)*(1+r.random()*.3), r.random()*6.3) for i in range(11)] for _ in range(4)]
    X, Y = np.meshgrid(x, y); a = 4.2
    d = np.minimum(np.minimum(X-(23+wob(y, a, ks[0]))[:, None], 1920-X-(27+wob(y, a, ks[1]))[:, None]),
                   np.minimum(Y-(22+wob(x, a, ks[2])), 1080-Y-(25+wob(x, a, ks[3]))))
    cover = 1/(1+np.exp(-d/1.6)); ridge = np.exp(-((d-9)/9)**2)          # the coat dries slightly thicker at its rim
    return (1+.07*n+.5*ridge).astype(np.float32), cover.astype(np.float32), ridge.astype(np.float32)
FOG = .014
def develop(H, heat, gold, w, h, crop=None, scale=1., seed=SEED):
    """H: exposure map (h', w'), heat and gold shares. Returns linear colour at w x h (or the crop x, y, w, h of it)."""
    m = prepare(H, heat, gold); return grains(m, w, h, crop, scale, seed)
def prepare(H, heat=None, gold=None):
    mh, mw = H.shape; sp, cv, rd = coating(mw, mh)
    P = (1-np.exp(-(H*sp+FOG*sp+.05*rd)))*cv; z = np.zeros_like(P)
    own = H*sp/(H*sp+FOG*sp+.05*rd+1e-9)                                # fog and rim are never heat
    return np.ascontiguousarray(np.stack([P, z if heat is None else heat*own, z if gold is None else gold*own], -1).astype(np.float32))
def grains(m, w, h, crop=None, scale=1., seed=SEED):
    P = m[..., 0]; mh, mw = P.shape; k = max(1, mw//480); g = P[:mh//k*k, :mw//k*k].reshape(mh//k, k, mw//k, k).mean((1, 3))
    c = np.ascontiguousarray((.62*blur(g, 2.5)).astype(np.float32))
    x0, y0, cw, ch = crop or (0, 0, w, h); o = np.zeros((ch, cw, 3), np.float32)
    lib.emulsion(ptr(m), i_(mw), i_(mh), ptr(c), i_(c.shape[1]), i_(c.shape[0]), ptr(o), i_(cw), i_(ch), i_(x0), i_(y0), f_(1920/w), f_(scale), ptr(LUT), ctypes.c_uint32(seed), ptr(K))
    return o
def to8(c):
    s = np.clip(c, 0, 1)**(1/2.2); h, w = s.shape[:2]; r = np.random.default_rng(11); d = r.random((h, w), np.float32)-r.random((h, w), np.float32)
    return (s*255+d[..., None]*.6+.5).clip(0, 255).astype(np.uint8)
def save(im, path):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{im.shape[1]}x{im.shape[0]}", "-i", "-", "-frames:v", "1", path], input=im.tobytes(), check=True)

# ---- beat 5
NM5 = 24.; C5 = (-1.6, 0.); REF = .0098; START5, COUNT5 = 48, 120
class Wave:
    def __init__(s, path=HERE+"/../frames/wave_5s.npz"):
        d = np.load(path); s.r = d["r"].astype(np.float32)*float(d["sc"]); s.x, s.y, s.first = d["x"], d["y"], int(d["first"]); s.p = np.ascontiguousarray(lattice.cell(64).mean(2))
    def H(s, i, w, h):
        """The plate remembers: exposure is the density of the last few femtoseconds, fading as it goes."""
        k = [np.exp(-b/9) for b in range(0, 34, 2)]
        g = np.ascontiguousarray(sum(a*s.r[max(START5+i-2*b-s.first, 0)] for b, a in enumerate(k))/sum(k)).astype(np.float32); o = np.zeros((h, w), np.float32)
        lib.field(ptr(g), i_(len(s.x)), i_(len(s.y)), f_(s.x[0]), f_(s.y[0]), f_(s.x[1]-s.x[0]), ptr(s.p), i_(64), ptr(o), i_(w), i_(h), f_(C5[0]), f_(C5[1]), f_(NM5))
        e = lambda v: float(np.clip(v, 0, 1)**2*(3-2*np.clip(v, 0, 1)))
        return e((i+1)/20)*e((COUNT5-i)/26)*1.75*o**1.65                                                # contrast raised, as a hard plate does
_w = None
def scene(n, i, mw, mh):
    global _w
    if n == 5: _w = _w or Wave(); return prepare(_w.H(i, mw, mh))
    m = __import__(f"beat{n}"); return prepare(*m.exposure(i, mw, mh))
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
        _, _, n, c, out = sys.argv; encode(out, 1920, (code(scene(int(n), i, 1920, 1080)) for i in range(int(c))), ["-c:v", "libx264", "-preset", "fast", "-crf", "4"])
    if sys.argv[1] == "grains":                                           # python3 plate.py grains <scene> <count> <width> <scale> <out.mp4> : grained film, near lossless
        _, _, n, c, w, s, out = sys.argv; w = int(w); encode(out, w, (to8(grains(scene(int(n), i, 1920, 1080), w, w*9//16, scale=float(s))) for i in range(int(c))), ["-c:v", "libx264", "-preset", "fast", "-crf", "6"])

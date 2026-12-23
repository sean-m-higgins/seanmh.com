"""Scenes 4, 5 and 6 as one sequence: 34 s, 816 frames at 24 a second. Everything a frame needs is in params(n): the browser gets the same table.
  python3 heart.py fallback <first> <last> <out.mkv> | still <frame> <width> <out.png> | film <width> <first> <last> <step> <out.mp4> | pack <out.json>
One world in nm, y down, seen by one camera. The gate lies at 0; the wave and the flip are laid where the camera's one electron is."""
import os, sys, numpy as np
import plate as p, lattice, beat6 as b6
from plate import lib, ptr, i_, f_, blur
N = 816; N4, N5 = 240, 624                                      # first frame of the wave and of the flip
IDEA = os.environ.get("JOIN", "C")
D = {k: v for k, v in np.load(p.HERE+"/../frames/heart.npz").items()}
for k in ("ha", "hb"):                                          # heat stays a while: it fades over 400 fs
    for j in range(1, len(D[k])): D[k][j] = np.maximum(D[k][j], D[k][j-1]*np.exp(-.25))
sst = lambda a, b, x: (lambda u: u*u*(3-2*u))(np.clip((np.asarray(x, float)-a)/(b-a), 0, 1))
geo = lambda a, b, s: a*(b/a)**s
F_ = np.arange(N+1)
# ---- time: fs of the world for one film frame. It slows down to almost nothing at the wave and picks up again
def clock(rate, n0, t0): c = np.concatenate([[0], np.cumsum((rate[1:]+rate[:-1])/2)]); return c-c[n0]+t0
R4 = geo(geo(4.6, 1.25, sst(26, 74, F_)), .04, sst(172, 234, F_)); T4 = clock(R4, 226, 772.)
R5 = .05+.07*sst(262, 320, F_)-.075*sst(395, 450, F_)+.03*sst(505, 560, F_); T5 = clock(R5, 262, 2.)
R6 = geo(.08, 34., sst(655, 762, F_)**.8); T6 = clock(R6, 640, 1300.)
MEM = lambda r: float(np.clip(1.6*r, 9., 45.))                 # the plate forgets in 9 fs, or in 1.6 film frames when time runs fast
# ---- the one electron: a tall fast one in the top sheet, in the gap when time stands still
t4, sheet = D["t4"], D["sheet"]; A4 = (330., 2.); A6 = (1100., 5.)
def at(tr, k, t, A): u = (t-A[0])/A[1]; j = int(u); return tr[k, j]*(1-u+j)+tr[k, j+1]*(u-j)
def choose4():
    a, b, c = (t4[:, int((t-A4[0])/2)] for t in (772-24, 772-10, 772.)); v = (c-a)/24; ok = (sheet == 0) & (np.abs(c[:, 1]) < 5) & (c[:, 0] > -3) & (c[:, 0] < 4) & (a[:, 0] < -5); bend = np.abs((c-b)/10-(b-a)/14).sum(1)
    return int(np.nanargmin(np.where(ok, bend, np.nan)))
K4 = choose4(); C4 = at(t4, K4, T4[262], A4); V5 = .608; W5 = C4-np.array([-13+V5*2., 0])       # W5: where the odd atom lies in the world
OFF = lambda n, s: np.random.default_rng(s).normal(0, 2.0 if s == 2 else 3., (n, 2)).astype(np.float32)               # the flip's flat shape is a stand-in, so its walls are not drawn: each electron keeps its own small shift
a6, b6t = D["a6"]+OFF(len(D["a6"]), 1)[:, None], D["b6"]+OFF(len(D["b6"]), 2)[:, None]
def choose6(): j = int((1300-A6[0])/5); q = b6t[:, j]; ok = np.isfinite(b6t[:, 0:j+80, 0]).all(1); return int(np.nanargmin(np.where(ok, np.hypot(q[:, 0]-1, q[:, 1]-1), np.nan)))
K6 = choose6(); E5 = 650; W6 = W5+np.array([-13+V5*T5[E5], 0])-at(b6t, K6, T6[E5], A6)
CQ = at(b6t, K6, T6[668], A6)+W6                               # where the wave gathers
# ---- camera
FOV = 57.; HT = .5/np.tan(np.radians(FOV/2))
def pose(n):
    keys = [(0, 0, 0, 52), (150, 0, 0, 50), (262, *(C4*.8+np.array([2., 0])), 38), (330, *(W5+(-5.5, 0)), 36), (445, *(W5+(-.8, 0)), 27.5), (520, *(W5+(-.4, 0)), 27), (588, *(W5+(3., 0)), 33), (676, *CQ, 17), (740, *CQ, 34)]
    if IDEA == "C": keys[2:4] = [(212, *C4, 25), (262, *C4, 14), (325, *(W5+(-8.2, 0)), 22.5), (392, *(W5+(-4., 0)), 31)]
    f = [k[0] for k in keys]; from_ = max(0, min(len(keys)-2, int(np.searchsorted(f, n, "right"))-1))
    v = np.array([[k[1], k[2], np.log(k[3])] for k in keys]); m = np.zeros_like(v)                      # smooth curve through the keys, never overshooting
    for i in range(1, len(keys)-1):
        a, b = (v[i]-v[i-1])/(f[i]-f[i-1]), (v[i+1]-v[i])/(f[i+1]-f[i]); m[i] = np.where(a*b > 1e-12, 2*a*b/np.where(a*b > 1e-12, a+b, 1), 0)
    i = from_; h = f[i+1]-f[i]; s = np.clip((n-f[i])/h, 0, 1); x, y, w = (1+2*s)*(1-s)**2*v[i]+s*(1-s)**2*h*m[i]+s*s*(3-2*s)*v[i+1]+s*s*(s-1)*h*m[i+1]
    w = np.exp(w); eye, look, roll = np.array([x, y, w*HT]), np.array([x, y, 0]), 0.
    s = sst(664, 752, n); (e, l, fo, ro) = b6.VIEWS["back"]; o = np.array([*W6, 0]); return eye*(1-s)+(np.array(e)+o)*s+np.array([0, 0, 14.])*np.sin(np.pi*s)*.6, look*(1-s)+(np.array(l)+o)*s, ro*s
def camera(n):
    e, l, roll = pose(n); f = l-e; z0 = np.linalg.norm(f); f = f/z0; r = np.cross(f, (0, 1., 0)); r *= np.sign(r[0])/np.linalg.norm(r); d = np.cross(f, r); d *= np.sign(d[1]-d[2]); c, s = np.cos(np.radians(roll)), np.sin(np.radians(roll)); return e, c*r+s*d, c*d-s*r, f, z0
# ---- how loud each part is
def weave(n):
    """How strong silicon's pattern shows: an open shutter smears it when the camera moves, and close up it is held back."""
    (e, _, _), (g, _, _) = pose(n), pose(n+1); w = e[2]/HT; s = (abs(g[2]-e[2])/HT/2+np.hypot(*(g-e)[:2]))/.384; return float(np.sinc(min(s, 1.)*.8)*(.5+.5*sst(13, 27, w)))
def params(n):
    e, r, d, f, z0 = camera(n); L = lambda a, b: float(sst(a, b, n)); P = dict(eye=e, r=r, d=d, f=f, z0=z0, F=HT, blur=.12*L(664, 752))
    rest = 1-L(218, 262) if IDEA != "B" else 1-L(236, 285)
    P.update(t4=T4[n], mem4=MEM(R4[n]), a4=rest*L(-1, 14), swell=(.35*L(215, 262) if IDEA != "B" else float(geo(.05, 3., sst(205, 270, n)))-.05), weave4=.02*rest*L(-1, 14), heat4=.2*rest*L(-1, 14))
    s = L(214, 268); P.update(one4=(1-L(228, 246))*L(-1, 14), cs=float(geo(.085, 4., s)), ch=float(geo(2.2, 1.015**(1.7/1.5), s))*L(214, 228)*(1-L(258, 270)), cw=L(244, 280), cx=0., cy=0.)
    P["cx"], P["cy"] = at(t4, K4, T4[n], A4) if n < 285 else (0, 0); P["wv"] = weave(n)
    P.update(t5=T5[n], a5=L(258, 270)*(1-L(606, 650)))
    if n > 600:                                                                                      # the wave gathers into one point of the next crowd
        s = L(622, 682); c = W5+np.array([-14+V5*T5[n], 0]); q = at(b6t, K6, T6[n], A6)+W6 if T6[n] > 1105 else c; g = L(625, 668); P.update(cs=float(geo(4.2, .085, s)), ch=float(geo(.8, 2.2, s))*L(602, 640)*(1-L(684, 698)), cw=1-L(655, 676)); P["cx"], P["cy"] = c*(1-g)+q*g
    if n > 634: P.update(t6=T6[n], mem6=float(np.clip(2.6*R6[n], 9, 90)), a6=L(668, 712)*(1-L(N-22, N-1)), one6=L(674, 696)*(1-L(N-22, N-1)), heat6=.7*L(676, 730)*(1-L(N-22, N-1)))
    else: P.update(t6=1300., mem6=9., a6=0., one6=0., heat6=0.)
    np_ = int(np.searchsorted(T6, D["photon"][1])); P["photon"] = L(np_-6, np_+2)*(1-L(np_+4, np_+34)) if n > 640 else 0.; return P
# ---- the exposure, offline
SHEET = ((3.8, 3.6, 0.), (1.1, 1.5, .04), (.35, .7, .08)); SIG, HEAD, TR6, KN6 = .042, .10, 2.4, 2.8             ; FAST = .28            # trail, knot and softness (nm) for the three sheets, top first
CELL = np.ascontiguousarray(lattice.cell(64).mean(2).astype(np.float32)); BOND = np.ascontiguousarray(lattice.bonds().astype(np.float32))
def tile(p_, u, v): n = p_.shape[0]; u, v = (u/lattice.A % 1)*n, (v/lattice.A % 1)*n; i, j = u.astype(int) % n, v.astype(int) % n; f, g = u-np.floor(u), v-np.floor(v); a, b = (i+1) % n, (j+1) % n; return (p_[i, j]*(1-f)+p_[a, j]*f)*(1-g)+(p_[i, b]*(1-f)+p_[a, b]*f)*g
def grid(t, x0, dx, y0, dy, x, y):                                # plain lookup in a table [y][x], straight lines between, nothing outside
    u, v = (x-x0)/dx, (y-y0)/dy; ok = (u >= 0) & (v >= 0) & (u < t.shape[1]-1) & (v < t.shape[0]-1); i, j = np.where(ok, u, 0).astype(int), np.where(ok, v, 0).astype(int); f, g = u-i, v-j
    return np.where(ok, (t[j, i]*(1-f)+t[j, i+1]*f)*(1-g)+(t[j+1, i]*(1-f)+t[j+1, i+1]*f)*g, 0)
def pieces(tr, A, t, mem, off, sgn, P, w, h, amp, soft, sig, head, knot):
    """Path pieces in map pixels, newest first; then a knot where each electron is now."""
    u = (t-A[0])/A[1]; j = min(int(u), tr.shape[1]-2); fr = u-j; m = min(j+1, int(3.2*mem/A[1])+2); k = np.arange(j+1-m, j+1); q = tr[:, k]*sgn+off; now = (tr[:, j]*(1-fr)+tr[:, j+1]*fr)*sgn+off; q = np.concatenate([q, now[:, None]], 1)
    age = np.append((j-k+fr)*A[1], 0.); z = np.zeros((*q.shape[:2], 1)); c = np.concatenate([q, z], 2)-P["eye"]; zz = np.maximum(c@P["f"], .5); k_ = P["F"]*w/zz; x, y = (c@P["r"])*k_+w/2, (c@P["d"])*k_+h/2; b = np.hypot(soft[:, None], P["blur"]*np.abs(zz/P["z0"]-1))
    if A is A4: v = 1-.65*sst(6.5, 11, np.abs(now[:, 0])); amp = amp*v; knot = knot*v       # outside the gap the crowd is drawn more quietly
    wt = np.exp(-age/mem)*(1-np.clip(age/mem-2.2, 0, 1)); dt = -np.diff(age); S = np.hypot(sig, b); kk = (k_[:, 1:]+k_[:, :-1])/2; ss = (S[:, 1:]+S[:, :-1])/2; a = amp[:, None]*dt*9/mem*(sig/ss)**2
    seg = np.stack([x[:, :-1], y[:, :-1], x[:, 1:], y[:, 1:], ss*kk, a, np.broadcast_to(wt[:-1], a.shape), np.broadcast_to(wt[1:], a.shape)], -1).reshape(-1, 8)
    S = np.hypot(head, b[:, -1]); dot = np.stack([x[:, -1], y[:, -1], x[:, -1], y[:, -1], S*k_[:, -1], knot*(head/S)**2, 0*S, 0*S+1], -1); o = np.concatenate([seg, dot]); return o[np.isfinite(o).all(1) & (o[:, 5] > 1e-4)]
def draw(H, o): o = np.ascontiguousarray(o.astype(np.float32)); lib.strokes(ptr(H), i_(H.shape[1]), i_(H.shape[0]), ptr(o), i_(len(o)))
def exposure(n, w, h):
    P = params(n); H = np.zeros((h, w), np.float32); W = np.zeros((h, w), np.float32); G = np.zeros((h, w), np.float32); X, Y = np.meshgrid((np.arange(w)+.5-w/2)/(P["F"]*w), (np.arange(h)+.5-h/2)/(P["F"]*w)); g = P["f"]+X[..., None]*P["r"]+Y[..., None]*P["d"]; t = -P["eye"][2]/np.minimum(g[..., 2], -1e-3); x, y = P["eye"][0]+t*g[..., 0], P["eye"][1]+t*g[..., 1]
    lo = lambda v, s: 1/(1+np.exp(np.clip(v/s, -40, 40)))
    if P["a4"] > 0 or P["one4"] > 0:
        s = lo(np.abs(y)-12.5, .25); H += P["weave4"]*tile(BOND, x, y)**2*s; W += P["heat4"]*grid(D["h4"], -41.5, 1, 342.5, 25, x, np.full_like(x, P["t4"]))*s
        c = np.array(SHEET)[sheet]; a, kn, sf = c[:, 0]*P["a4"], c[:, 1]*P["a4"], np.hypot(c[:, 2], P["swell"]); a[K4], kn[K4], sf[K4] = SHEET[0][0]*P["one4"], SHEET[0][1]*P["one4"], 0; z = 1
        if IDEA == "B": q = (1+P["swell"]/.3)**1.2; a, kn = a*q, kn*q*(1+P["swell"]/.3); a[K4] /= q
        while min(P["swell"], 3)*P["F"]*w/P["z0"]/z > 2.5: z *= 2
        me = np.arange(len(t4)) == K4; q = np.zeros((h//z, w//z), np.float32); draw(q, pieces(t4[~me], A4, P["t4"], P["mem4"], 0, 1, P, w//z, h//z, a[~me], sf[~me], SIG, HEAD, kn[~me])); H += q if z == 1 else p.up(q, w, h)
        draw(H, pieces(t4[me], A4, P["t4"], P["mem4"], 0, 1, P, w, h, a[me], sf[me], SIG, HEAD, kn[me]))
    if P["ch"] > 0: r2 = (x-P["cx"])**2+(y-P["cy"])**2; H += (1.05*(P["ch"]*np.exp(-r2/2/P["cs"]**2*1.7/1.5)*(1+P["cw"]*P["wv"]*(tile(CELL, x-W5[0], y-W5[1])-1)))**1.5).astype(np.float32)
    if P["a5"] > 0:
        u = P["t5"]*6; j = int(u); g5 = D["g"][j]*(1-u+j)+D["g"][j+1]*(u-j); H += (P["a5"]*1.05*(grid(g5, D["x"][0], .2, D["y"][0], .2, x-W5[0], y-W5[1])*(1+P["wv"]*(tile(CELL, x-W5[0], y-W5[1])-1)))**1.5).astype(np.float32)
    if P["a6"] > 0 or P["one6"] > 0:
        for tr, ht, off, sg, one in ((a6, D["ha"], W6+b6.FAR, -1, None), (b6t, D["hb"], W6, 1, K6)):
            q, v = (x-off[0])*sg, (y-off[1])*sg; s = np.maximum(lo(np.abs(q)-b6.HWX, 1.6)*lo(np.abs(v)-b6.HWY, 1.6), lo(np.abs(q)-b6.NECK, 1.6)*(np.abs(v) >= b6.HWY)*lo(np.abs(v)-b6.HWY-b6.LEN, 1.1)); H += .02*P["a6"]*s; W += (P["heat6"]*s*grid(ht, -25.5, 1, 1150, 100, v, np.full_like(v, np.clip(P["t6"], 1151, 4600)))*1.).astype(np.float32)
            a = np.full(len(tr), P["a6"])
            if one is not None: a[one] = P["one6"]
            draw(H, pieces(tr, A6, P["t6"], P["mem6"], off, sg, P, w, h, a*TR6*(P["mem6"]/9)**FAST, np.zeros(len(tr)), .045, .10, a*KN6*(9/P["mem6"])**.35))
        if P["photon"] > 0: r2 = (x-W6[0]-D["photon"][2])**2+(y-W6[1]-D["photon"][3])**2; G += (P["photon"]*(5*np.exp(-r2/2/.2**2)+.35*np.exp(-r2/2/.9**2))).astype(np.float32)
    t = H+W+G+1e-6; return t, W/t, np.where(G > .01, G/t, 0)
def frame(n, w, mw=None): mw = mw or max(1920, w); return p.to8(p.grains(p.prepare(*exposure(n, mw, mw*9//16)), w, w*9//16, scale=max(1., 1920/w*.9)))
# ---- the browser's copy: everything as small whole numbers, squeezed
Q4, Q6 = .02, .03; KEYS = "eye r d f z0 F blur t4 mem4 a4 swell weave4 heat4 one4 cs ch cw cx cy t5 a5 t6 mem6 a6 one6 heat6 photon wv".split()
def pack(out):
    import base64, json, zlib
    z = lambda b: (lambda c: c.compress(b)+c.flush())(zlib.compressobj(9, zlib.DEFLATED, -15)); sizes = {}; J = dict(n=N, keys=KEYS, w5=W5.tolist(), w6=W6.tolist(), far=(W6+b6.FAR).tolist(), photon=(W6+D["photon"][2:]).tolist(), sheet=SHEET, pen=[SIG, HEAD, TR6, KN6, FAST], box=[b6.HWX, b6.HWY, b6.NECK, b6.LEN], fog=p.FOG, m0=p.M0, seed=p.SEED)
    def put(k, a, **m): b = z(a.tobytes()); sizes[k] = len(b); J[k] = dict(m, shape=list(a.shape), type=str(a.dtype), data=base64.b64encode(b).decode())
    rows = []
    for n in range(N): P = params(n); rows.append(np.concatenate([np.atleast_1d(np.asarray(P[k], np.float32)) for k in KEYS]))
    put("frames", np.array(rows, np.float32).T)                    # one line for each value: squeezes better
    def paths(k, tr, A, t0, t1, q, tag, keep):
        a, b = int((t0-A[0])/A[1]), int((t1-A[0])/A[1])+2; tr = tr[:, a:b]; o = np.nonzero(np.isfinite(tr[..., 0]).any(1) & keep(tr))[0]; tr = tr[o]; ok = np.isfinite(tr[..., 0]); s = ok.argmax(1); e = ok.shape[1]-ok[:, ::-1].argmax(1); assert (ok.sum(1) == e-s).all()
        v = np.round(np.nan_to_num(tr)/q).astype(np.int32); d = []
        for i in range(len(v)): c = v[i, s[i]:e[i]]; f = np.diff(c, axis=0, prepend=0); f[2:] = np.diff(f[1:], axis=0); d.append(f)      # change of the change: a free flight costs nothing
        d = np.concatenate(d).T.ravel(); d = ((d << 1) ^ (d >> 31)).astype(np.uint16); put(k, np.concatenate([(d & 255).astype(np.uint8), (d >> 8).astype(np.uint8)]), t0=A[0]+a*A[1], dt=A[1], q=q, samples=b-a); put(k+"_who", np.stack([s, e, tag[o]]).astype(np.uint16)); print(k, len(o), "electrons,", b-a, "samples,", int(ok.sum()), "points")
    tag = sheet.astype(int).copy(); tag[K4] = 3; paths("p4", t4, A4, max(A4[0], T4[0]-30), T4[285], Q4, tag, lambda q: (np.abs(np.nan_to_num(q[..., 0], nan=99)) < 27).any(1)); tag = np.zeros(len(b6t), int); tag[K6] = 3
    paths("pa", a6, A6, 1255, T6[N-1], Q6, np.zeros(len(a6), int), lambda q: np.ones(len(q), bool)); paths("pb", b6t, A6, 1255, T6[N-1], Q6, tag, lambda q: np.ones(len(q), bool))
    g = D["g"]; a = (g[:, 0::2]+g[:, 1::2])/2; a = (a[:, :, 0::2]+a[:, :, 1::2])/2; a = a[0:int(T5[660]*6)+4:2]; m = float(a.max()); b = np.round(np.sqrt(a/m)*255).astype(np.int16); put("wave", np.concatenate([b[:1], np.diff(b, axis=0)]).astype(np.int8 if np.abs(np.diff(b, axis=0)).max() < 128 and b[0].max() < 128 else np.int16), top=m, dt=1/3, x0=float(D["x"][:2].mean()), y0=float(D["y"][:2].mean()))
    for k in ("h4", "ha", "hb"): m = float(D[k].max()); put(k, np.round(D[k]/m*255).astype(np.uint8), top=m)
    for k, a in (("cell", CELL), ("bond", BOND)): put(k, np.round(a/a.max()*65535).astype(np.uint16), top=float(a.max()))
    put("coat", np.round((p.coating(160, 90)-.7)/.6*65535).astype(np.uint16)); put("lut", (np.concatenate([p.LUT, np.ones((768, 1), np.float32)], 1)**(1/2.2)*255+.5).astype(np.uint8))
    s = json.dumps(J, separators=(",", ":")); open(out, "w").write(s); print({k: round(v/1024, 1) for k, v in sizes.items()}, "KiB; all %.2f MiB, as text %.2f" % (sum(sizes.values())/2**20, len(s)/2**20))
if __name__ == "__main__":
    if sys.argv[1] == "pack": pack(sys.argv[2])
    if sys.argv[1] == "still": p.save(frame(int(sys.argv[2]), int(sys.argv[3])), sys.argv[4])
    if sys.argv[1] == "film": w, a, b, s = map(int, sys.argv[2:6]); p.encode(sys.argv[6], w, (frame(n, w, w) for n in range(a, b, s)), ["-c:v", "libx264", "-preset", "fast", "-crf", "14"])
    if sys.argv[1] == "fallback": a, b = map(int, sys.argv[2:4]); p.encode(sys.argv[4], 1280, (p.to8(p.grains(p.prepare(*exposure(n, 1280, 720)), 1280, 720, scale=1.5)) for n in range(a, b)), ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "3"])

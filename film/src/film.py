"""Scenes 1, 2, 3, 7, 8, 9, 10 of the film. Each is a function (view, w, h) -> exposure (cool, warm, gold) for the same emulsion as the heart.
  python3 film.py still <scene> <variant> <width> <out.png>
Everything is a function of the scene's own numbers and a fixed seed. Nothing here touches heart.py."""
import sys, numpy as np
import plate as p
from plate import blur, lib, ptr, i_, f_
HT = .5/np.tan(np.radians(57/2)); SS = int(__import__('os').environ.get('SS', 2))
sst = lambda a, b, x: (lambda u: u*u*(3-2*u))(np.clip((np.asarray(x, np.float32)-a)/(b-a), 0, 1))
bell = lambda x, s: np.exp(-.5*(x/s)**2)
def rays(eye, look, roll, w, h):
    """One pinhole camera, the heart's: 57 degrees wide, y down. Direction of every pixel."""
    e, l = np.array(eye, float), np.array(look, float); f = l-e; f /= np.linalg.norm(f); r = np.cross(f, (0, 1., 0)); r *= np.sign(r[0])/np.linalg.norm(r); d = np.cross(f, r); d *= np.sign(d[1]-d[2])
    c, s = np.cos(np.radians(roll)), np.sin(np.radians(roll)); r, d = c*r+s*d, c*d-s*r
    X = ((np.arange(w)+.5-w/2)/(HT*w)).astype(np.float32); Y = ((np.arange(h)+.5-h/2)/(HT*w)).astype(np.float32)[:, None]; return e, [f[k]+X*r[k]+Y*d[k] for k in range(3)], (e, r, d, f)
def plane(cam, z, w):
    """Where the pixels meet the plane at height z, the pixel's own size there, and the distance."""
    e, g, _ = cam; t = (z-e[2])/np.minimum(g[2], -1e-4); t = np.where(g[2] < -1e-3, t, 1e6); n = np.sqrt(g[0]**2+g[1]**2+g[2]**2)
    return e[0]+t*g[0], e[1]+t*g[1], t/(HT*w)*n/np.maximum(-g[2]/n, .02), t
def down(a, k=SS): h, w = a.shape; return a.reshape(h//k, k, w//k, k).mean((1, 3))
def take(t, i, j): ok = (i >= 0) & (j >= 0) & (i < t.shape[0]) & (j < t.shape[1]); return np.where(ok, t[np.clip(i, 0, t.shape[0]-1), np.clip(j, 0, t.shape[1]-1)], 0)

# ---- 8. the grid: 256 x 256 multipliers in step. Number i of a column enters row i one step later than the row above, so the work runs as a slanted front.
class Grid:
    N = 256; T = 1600
    def __init__(s, seed=8):
        r = np.random.default_rng(seed); N, T = s.N, s.T; n = np.arange(T); f = lambda z, k: blur(np.repeat(z, 2, 0).astype(np.float32), k)[::2]
        k = r.normal(size=(N, 5))@np.stack([np.convolve(r.normal(size=T+40), np.hanning(q), "same")[20:-20]/np.sqrt(np.sum(np.hanning(q)**2)) for q in (5, 7, 9, 13, 21)]); a = k/k.std()*.8+.5*r.normal(size=(N, T)); gain = np.exp(.5*r.normal(size=(N, 1)))
        s.env = np.zeros(T); c = 40                                   # blocks of numbers with a pause between: one block, one wave. A block starts at once and thins out towards its end
        while c < T: L = r.uniform(95, 150); s.env = np.maximum(s.env, r.uniform(.8, 1)*sst(-6, 2, n-c)*(.86*np.exp(-np.clip(n-c, 0, None)/L*4.2)+.14*sst(L, L*.5, n-c))); c += int(L*r.uniform(1.15, 1.5))
        s.a = np.clip((.5+.45*a)*gain*125*s.env, 0, 255).astype(np.int32)                                       # 8-bit whole numbers, negatives cut to zero as many models do
        w = np.exp(.35*r.normal(size=(1, N)))*np.exp(.2*r.normal(size=(N, 1)))*(.55+.3*np.abs(r.normal(size=(N, 4))@r.normal(size=(4, N))/2+.6*r.normal(size=(N, N)))); s.w = np.clip(w*62, 0, 127).astype(np.int32)
        e = s.a.astype(np.float32); s.hot = np.zeros_like(e); q = np.zeros(N, np.float32); o = q      # heat spreads out of a cell slowly: it comes after the work and stays longer
        for t in range(T): q = q*.96+e[:, t]*.04; o = o*.965+q*.035; s.hot[:, t] = o
def grid(cam, t, w, h, dt=lambda I, J: 0, gain=(8.5, 3.6), dof=0, G=Grid()):
    """Many equal grids side by side (264 units apart); the camera's own one is number 0,0."""
    x, y, px, dist = plane(rays(*cam, w*SS, h*SS), 0, w*SS); x, y = x+128, y+128; J, I = np.floor((x+4)/264), np.floor((y+4)/264); u, v = x-J*264, y-I*264; j, i = np.floor(u).astype(int), np.floor(v).astype(int); fu, fv = u-j, v-i; n = np.round(t+dt(I, J)-i-j).astype(int)
    ok = (j >= 0) & (j < 256) & (i >= 0) & (i < 256); k = np.where(ok, i, -1); a, W, hot = take(G.a, k, n), take(G.w, i, j), take(G.hot, k, n)
    act = a/255*(W/127)                                           # work: big number times big number
    p_, q_ = np.clip((fu-.08)/.84*8, 0, 7.99), np.clip((fv-.08)/.84*8, 0, 7.99); bit = ((a >> (7-q_.astype(int))) & 1)*((W >> (7-p_.astype(int))) & 1)      # inside a multiplier: 8 x 8 products of single bits
    soft = np.exp(-((p_ % 1-.5)**2+(q_ % 1-.5)**2)/.09); near = sst(.09, .03, px); m = lambda c: sst(0, .08, .43-np.abs(c-.5)); inside = m(fu)*m(fv)
    far = sst(.3, .9, px); cell = inside*(near*(.3+bit*soft*5.)+(1-near)); cell = cell*(1-far)+.62*far; fog = np.exp(-np.maximum(dist-150, 0)/600)
    return down(cell*(act*gain[0]+.035*(W/127)*ok)*fog), down((.35+.65*cell)*hot/255*(W/127)*gain[1]*fog), None
SC = {}
def scene8(v, w, h):
    c = {"a": (((-20, 150, 60), (0, 40, 0), 0), 700), "b": (((-150, 150, 80), (-40, 40, 0), 0), 700), "c": (((0, 0, 230), (0, .01, 0), 0), 700), "d": (((-190, 120, 60), (-30, 20, 0), -10), 740), "e": (((-20, 150, 60), (0, 40, 0), 0), 640), "f": (((-20, 150, 60), (0, 40, 0), 0), 780), "g": (((-30, 170, 44), (0, 60, 0), 0), 660), "h": (((-30, 170, 44), (0, 60, 0), 0), 820)}[v]; return grid(c[0], c[1], w, h)
SC[8] = scene8
# ---- 9. the whole chip. One unit = one grid of scene 8 (0.1 mm). A generic floor plan: groups of grids, each with its own fast memory; a shared memory across the middle; stacks of main memory at both sides.
HX, HY, GX, GY, MID = 104., 60., 6.5, 5.6, 4.   # half the chip, one group, half the shared memory in the middle
def hash2(i, j, k=0): q = np.sin(i*127.1+j*311.7+k*74.7)*43758.547; return (q-np.floor(q)).astype(np.float32)
def work(tau, G=Grid()):
    """How busy a grid is, and how warm, tau steps after the first number arrives."""
    if not hasattr(G, "e1"): g = G.a.mean(0)/G.a.mean(0).max(); G.e1, G.q1 = g[None], (G.hot.mean(0)/G.hot.mean(0).max())[None]
    n = np.clip(tau, 0, G.T-2); i = n.astype(int); f = n-i; return [(q[0][i]*(1-f)+q[0][i+1]*f).astype(np.float32) for q in (G.e1, G.q1)]
def chip(cam, t, w, h, G=Grid(9)):
    x, y, px, dist = plane(rays(*cam, w*SS, h*SS), 0, w*SS); X, Y = np.abs(x), np.abs(y); sx, sy = np.sign(x), np.sign(y); H = np.zeros_like(x, np.float32); W = np.zeros_like(H); box = lambda e, a, b: sst(a, b, e); th = lambda c, g: sst(0, .12, .5-g-np.abs(c % 1-.5))
    swell = .1+1.1*np.clip(.48+.34*np.sin(x*.031-y*.024-t*.02)+.28*np.sin(x*.019+y*.047+t*.013+1.)+.18*np.sin(x*.06-t*.017), 0, 1)**1.8
    on = (X < HX) & (Y < HY); core = on & (Y > MID); act = lambda tau: work(tau, G)
    g, k = np.floor(X/GX), np.floor((Y-MID)/GY); u, v = X-g*GX, Y-MID-k*GY; id_, ik = g*sx+.5*sx, k*sy+.5*sy; big = .32*((g % 4 == 0) & (u < GX/2) | (g % 4 == 3) & (u > GX/2)) ; big2 = .32*((k % 5 == 0) & (v < GY/2) | (k % 5 == 4) & (v > GY/2)); e = np.minimum(np.minimum(u, GX-u)-big, np.minimum(v, GY-v)-big2)       # every fourth or fifth gap is a wide one
    lag = g*GX*3.+k*GY*3.6+36*hash2(id_, ik)**1.5+18*np.sin(g*sx*.55+k*sy*.4+1.); r1, r2, r3 = hash2(id_, ik, 1.), hash2(id_, ik, 2.), hash2(id_, ik, 3.); loud = .35+1.1*r3**1.5; memw = 1.5; mem = core & (u > GX-memw); arr = core & ~mem; edge = box(e, .18, .42)
    # the grids of a group pass numbers to each other just as the multipliers of one grid do: the same woven slanted wave, one scale up
    S = 5.; U, V = (u-.2)*S, (v-.2)*S; j, i = np.floor(U).astype(int), np.floor(V).astype(int); row = (i+(r1*220).astype(int)) % 256; col = (j+(r2*220).astype(int)) % 256; n = np.round(t+560-lag-(i+j)*.9).astype(int); kk = np.where(arr, row, -1)
    a, wt, hot = take(G.a, kk, n)/255, take(G.w, row, col)/127, take(G.hot, kk, n)/255; H += arr*edge*a**1.35*wt*loud*(1.6+38*swell); W += arr*edge*hot*wt*(.5+.5*loud)*(.35+4.2*swell)
    e1, q1 = act(t+585-lag-v*4); H += mem*edge*th((v)/.5, .04)*(.05+2.6*e1*hash2(np.floor(v/.5), np.floor(u*5), id_+31*ik)**2*swell)                                              # fast memory beside every group
    c, r = np.floor(X*3), np.floor(Y/.5); e1, q1 = act(t+590-X*3.-60*hash2(np.floor(X/2.2)*0+r, sx, sy)); sh = on & (Y < MID); H += sh*sst(MID, MID-.5, Y)*th(Y/.5, .06)*(.05+3.6*e1*hash2(np.floor(X/2.2), r, sx+7*sy)**3*(.5+hash2(c, r, 1.)))*(.35+swell); W += sh*sst(MID, MID-.5, Y)*q1*hash2(np.floor(X/2.2), r, sx+9*sy)**3*.55            # shared memory: a street of long lines
    mx, my = X-HX-3.2, (y+HY) % (HY/2); st = (mx > 0) & (mx < 19) & (my > 1.) & (my < HY/2-1.) & (Y < HY); c, r = np.floor(mx*3), np.floor(my/.7); e1, q1 = act(t+640-(19-mx)*3-Y*3.); H += st*th(my/.7, .05)*(.06+2.4*e1*hash2(np.floor(mx/3), r, sx)**3*(.5+hash2(c, r, 1.)))   # main memory at both sides
    li = (mx > -2.9) & (mx < -.3) & (Y < HY-1); r = np.floor(y/.5); e1, q1 = act(t+610-Y*3.); H += li*th(y/.5, .1)*hash2(r, 8., sx)**2*e1*1.5; W += li*th(y/.5, .1)*hash2(r, 9., sx)**2*q1*1.3      # and the many short wires to it: moving numbers costs more than working on them
    return down(H), down(W), None
def scene9(v, w, h):
    c = {"a": (((0, 105, 120), (0, 8, 0), 0), 500), "b": (((0, 104, 78), (0, 14, 0), 0), 500), "c": (((-34, 104, 82), (-6, 12, 0), 0), 540), "d": (((-14, 112, 60), (-4, 18, 0), 0), 440)}[v]; return chip(c[0], c[1], w, h)
SC[9] = scene9
# ---- 2. the fall. Thirteen layers of copper, each finer than the one above, turning by a quarter each time (36 nm between the finest lines). In nm.
PITCH = 36*1.45**np.arange(13); ZL = np.cumsum(2.2*PITCH)                # height of each layer's top above the transistors
def fall(eye, look, roll, t, w, h, slabs=6):
    cam = rays(eye, look, roll, w*SS, h*SS); H = np.zeros((h*SS, w*SS), np.float32); W = np.zeros_like(H); T = np.ones_like(H); foc = eye[2]*.8
    for k in range(12, -1, -1):
        P = PITCH[k]; hue = np.random.default_rng(k)
        for q in range(slabs):
            z = ZL[k]-q/(slabs-1)*P*1.1; d = eye[2]-z
            if d < P*.25: continue
            x, y, px, dist = plane(cam, z, w*SS); u, s = (x, y) if k % 2 else (y, x); fade = float(sst(.25, 1.1, d/P))
            soft = np.maximum(px, .012*np.abs(dist-foc)*min(1, foc/dist.mean()))/P+.02; U = u/P+.5+k*.37; j = np.floor(U); f = np.abs(U-j-.5); c0 = (j+.5-.5-k*.37)                                       # which line, how far from its middle, where that lies
            r1, r2, r3, r4 = (hash2(j, k*1., i*1.) for i in range(4)); R = 2.1+1.3*r1; hole = np.sqrt(np.clip(R*R-c0*c0, 0, None))+(np.abs(c0) < R)*r2*1.2; S_ = s/P; a = np.abs(S_)
            seg = 9+14*r3; g = np.abs((S_/seg+r4) % 1-.5)*seg; sm = lambda e: np.clip(e/soft+.5, 0, 1); cov = sm((.25+.05*r2)-f)*sm(a-hole)*sm(seg/2-.35-g)*(hash2(j, k*1., np.floor(S_/seg+r4)) > .14)*fade
            top = q == 0; vis = T*cov; rim = np.exp(-((.27-f)/.05)**2) if top else 0
            W += vis*((.075*(.6+.8*hash2(np.floor(S_*2.5), j, k*1.))+.24*rim)*(.55+.45*r3) if top else .028*(1-.8*q/(slabs-1)))
            if top:                                              # the change on its way along a line: it arrives, and fades behind itself. The copper's own electrons hardly move
                L = 5+9*r2; sg = np.where(r4 > .5, 1, -1); at = (S_*sg-t*.9*(.7+.6*r1)-r3*97) % 60; on = r1 > .36; body = np.exp(-(f/np.hypot(.07, soft*.5))**2)*np.minimum(1, .07/np.maximum(soft*.5, .07)); H += vis*on*body*sst(-.4, .4, at)*(3.6*np.exp(-at/1.6)+1.3*np.exp(-at/L)); W += vis*on*np.exp(-(f/.16)**2)*sst(0, 4, at)*np.exp(-at/L/2.5)*.22
            T *= 1-cov
    x, y, px, dist = plane(cam, 0, w*SS); r = np.hypot(x, y); ln = .5+.5*np.cos(x*2*np.pi/50); z = sst(30, 12, px); rows = .5+.5*np.cos(y*2*np.pi/210); c = hash2(np.floor(x/50), np.floor(y/210), 1.)      # the transistors' own crowds at the bottom
    H += T*(1-z+z*ln**2*2.)*(.35+.65*rows)*(.25+1.4*c*c)*(.8*np.exp(-r/500.)+.25)+T*4.5*np.exp(-r*r/2/52.**2)*(.05+1.2*(.5+.5*np.cos(x*2*np.pi/25))**2*hash2(np.floor(x/25), np.floor(y/12), 2.)**2); return down(H), down(W), None
def scene2(v, w, h):
    c = {"a": ((40, 60, 9000), (0, .01, 0), 12, 3.), "b": ((500, 900, 5200), (0, -100, 0), 24, 3.), "c": ((900, 2600, 8000), (0, -300, 0), -16, 5.), "d": ((0, .01, 2700), (0, 0, 0), 30, 7.)}[v]; return fall(*c, w, h)
SC[2] = scene2
# ---- 1 and 10. the question and the first word: the same place on the plate, so the end can become the beginning. Lengths in 1920ths of the frame.
LINES = ("show me the electrons it takes to answer this.", "i imagine it's a beautiful light show."); TX, TY, CW, LH = 292, 300, 29., 62; FONT = "/System/Library/Fonts/Supplemental/PTMono.ttc"
def lettering(items, w, h):
    """Words as light: (text, x, baseline, size, step from letter to letter)."""
    from PIL import Image, ImageDraw, ImageFont
    k = 2*w/1920; im = Image.new("L", (2*w, 2*h)); d = ImageDraw.Draw(im)
    for t, x, y, size, step in items:
        f = ImageFont.truetype(FONT, int(size*k))
        for i, c in enumerate(t): d.text(((x+(i+.5)*step)*k, y*k), c, 255, f, anchor="ms")
    return down(np.asarray(im, np.float32)/255, 2)
def look(im, x, y):
    u, v = np.clip(x-.5, 0, im.shape[1]-1.01), np.clip(y-.5, 0, im.shape[0]-1.01); i, j = v.astype(int), u.astype(int); a, b = v-i, u-j; return (im[i, j]*(1-b)+im[i, j+1]*b)*(1-a)+(im[i+1, j]*(1-b)+im[i+1, j+1]*b)*a
def scene1(v, w, h):
    """Every letter hangs over its own number, and that number over its own eight marks: a bar for on, a point for off. These are the real codes of the typed line. Below them the page leans towards us."""
    tilt, hinge, cx = {"a": (2.6, 400, 960), "b": (5., 392, 700)}[v]; W_, H_ = w*SS, h*SS; k = 1920/W_; X = (np.arange(W_)+.5)*k-cx; Y = ((np.arange(H_)+.5)*k-hinge)[:, None]; q = HT*1920; s = 1/(1+np.maximum(Y, 0)/q*tilt); x, y = X*s+cx, hinge+Y*s*np.where(Y > 0, np.hypot(1, tilt*.35), 1)
    s = s*np.ones_like(X); y = y*np.ones_like(X); items = [(t, TX, TY+i*LH, 47, CW) for i, t in enumerate(LINES)]; both = "".join(LINES); n = len(LINES[0]); txt = lettering(items, 1920, 1080); H = look(txt, x, np.where(Y > 0, 0, y))*2.6
    # rows: 8 marks for the first line, 8 for the second, then the numbers a model makes of them (drawn by lot), four to a letter
    V = (y-hinge-30)/15.; r = np.floor(V).astype(int); fine = r >= 17; q = np.where(fine, 3, 1); U = (x-TX)/CW*q; j = np.floor(U).astype(int); L = np.floor(j/q).astype(int); code = np.array([[(ord(l[i]) if i < len(l) else 0) for i in range(n)] for l in LINES]); row = np.where(r > 8, r-9, r); ok = (r >= 0) & (r < 17) & (r != 8) & (L >= 0) & (L < n)
    c = code[(row > 7).astype(int), np.clip(L, 0, n-1)]; bit = np.where(ok & (c > 0), (c >> (7-row % 8)) & 1, -1); wide = 7*np.maximum(r-16, 0)**1.25; far = np.maximum(np.maximum(-L, L-n+1), 0); bit = np.where(fine & (far < wide*(.5+hash2(L, r*1., 6.))), hash2(j, r*1., 3.) < .45, bit)
    soft = .05+.16*np.clip(1/s-1.75, 0, 3)**1.5; bar = lambda c, hw: np.clip((hw-np.abs(c-.5))/soft+.5, 0, 1)*np.minimum(1, 2*hw/soft); f, e = U-j, V-r; k = np.where(fine, 1.7, 1.); on = bar(f, .1*k)*bar(e, .34); off = bar(f, .07*k)*bar(e, .1)
    wave = np.clip(.55+.5*np.sin(x*.0085-y*.02+1.2)+.3*np.sin(x*.021+y*.031), 0, 1); num = np.where(fine, hash2(L, np.floor(r/8.), 5.), .5); amp = np.where(fine, (.12+2.3*num**2)*(.18+wave), 1.5)*np.exp(-np.maximum(r-40, 0)/14.)
    H += (bit == 1)*on*amp*1.7+(bit == 0)*off*(.25+.2*amp); return down(H), None, None
def scene10(v, w, h):
    """The choice: every word the model knows has a score, a line of light on the plate; one line is the strongest, and the word is written beside it."""
    k = 1920/w; X = (np.arange(w)+.5)*k*np.ones((h, 1)); Y = ((np.arange(h)+.5)*k)[:, None]*np.ones((1, w)); H = lettering([("watch.", TX, TY, 47, CW)], w, h)*2.6; cur = TX+6*CW+16; r = np.random.default_rng(10); n = 1500; xs = np.sort(r.uniform(-20, 1940, n)); z = r.normal(size=n)*.9+1.4*np.sin(xs*.011)*np.sin(xs*.0043+1)+.8*np.sin(xs*.05); sc = np.exp(1.25*z-3.4)*.5; line = np.zeros(w, np.float32); hot = np.zeros(w, np.float32)
    for a, b in zip(xs, sc): line += min(b, 1.1)*bell(X[0]-a, .8)
    top, bot = {"a": (640, 800), "b": (600, 1080)}[v]; band = sst(top-5, top+5, Y)*sst(bot+5, bot-5, Y) if v == "a" else sst(top-40, top+160, Y); H += line*band*.8+.025*band
    H += bell(X-cur, 2.1)*(3.2*sst(TY-37, TY-33, Y)*sst(TY+9, TY+5, Y)+.75*sst(TY+5, TY+9, Y)*sst(bot+4, bot-4, Y)*(1+2*sst(top-160, top, Y)))+bell(X-cur, 14.)*.05*sst(TY-60, TY, Y)*sst(bot+20, bot-20, Y)
    return H.astype(np.float32), (line*band*.2).astype(np.float32), None
SC[1], SC[10] = scene1, scene10
# ---- 3 and 7. crowds: short paths of electrons, drawn with the heart's own pen
def world(eye, look, roll, w): return dict(cam=rays(eye, look, roll, w, 2)[2], w=w)
def paths(H, q, amp, C, sig, knot, blur=0., head=None):
    """q: (electrons, moments, 2), oldest first, in nm on the plane; amp for each electron."""
    e, r, d, f = C["cam"]; h, w = H.shape; c = np.concatenate([q, np.zeros((*q.shape[:2], 1))], 2)-e; z = np.maximum(c@f, 1e-3); k = HT*w/z; x, y = (c@r)*k+w/2, (c@d)*k+h/2; z0 = -e[2]/f[2]; s = np.hypot(sig, blur*np.abs(z/z0-1)); m = q.shape[1]; wt = (np.arange(m)/(m-1.))**1.5; am = np.broadcast_to(np.asarray(amp, float), len(q)); L = np.hypot(np.diff(x), np.diff(y))/k[:, 1:]
    seg = np.stack([x[:, :-1], y[:, :-1], x[:, 1:], y[:, 1:], (s*k)[:, 1:], am[:, None]*L/(s[:, 1:]*1.2533)*(sig/s[:, 1:]), np.broadcast_to(wt[:-1], L.shape), np.broadcast_to(wt[1:], L.shape)], -1).reshape(-1, 8)
    g = np.hypot(head or 2.2*sig, s[:, -1]); dot = np.stack([x[:, -1], y[:, -1], x[:, -1], y[:, -1], g*k[:, -1], knot*am*((head or 2.2*sig)/g)**2, 0*g, 0*g+1], -1); o = np.concatenate([seg, dot]); ok = np.concatenate([(z[:, 1:] > .15*z0).ravel(), z[:, -1] > .15*z0]); o = np.ascontiguousarray(o[ok & np.isfinite(o).all(1) & (o[:, 5] > 1e-4)].astype(np.float32)); lib.strokes(ptr(H), i_(w), i_(h), ptr(o), i_(len(o)))
CELL3 = ((-23., 23., 0., 400.), (-6., 6., -13., 1.), (-170., 170., -42., -12.))        # the memory cell (tall: it goes on far below), the door, the wire. x0, x1, y0, y1 in nm
def spill(steps, n, seed=3, boxes=CELL3, x0=0., deep=100.):
    """Electrons wander at random between walls. The door opens at step 0; there are fewer in the wire, so more go out than come back. Drawn: one for about ten."""
    r = np.random.default_rng(seed); B = np.array(boxes); inside = lambda q: np.any([(q[:, 0] > a) & (q[:, 0] < b) & (q[:, 1] > c) & (q[:, 1] < d) for a, b, c, d in B], 0); q = np.stack([r.uniform(-22.9, 22.9, n), r.uniform(.1, deep, n)], 1); v = r.normal(size=(n, 2)); out = []
    for t in range(steps):
        v = v*.93+r.normal(size=(n, 2))*.367; p2 = q+v*1.0; p2[:, 1] = np.where(p2[:, 1] > deep, 2*deep-p2[:, 1], p2[:, 1]); bad = ~inside(p2); v[bad] = -v[bad]*.8+r.normal(size=(int(bad.sum()), 2))*.4; q = np.where(bad[:, None], q, p2); out.append(q)
    return np.stack(out[-24:], 1)+np.array([x0, 0])
_c = {}
def scene3(v, w, h):
    eye, look, roll, n = {"a": ((0, 5, 190*HT), (0, 5.01, 0), 0, 1050), "b": ((-20, 58, 138), (10, 4, 0), 0, 1050), "c": ((22, 66, 112), (26, 0, 0), 0, 1050)}[v]; C = world(eye, look, roll, w); H = np.zeros((h, w), np.float32); x, y, px, dist = plane(rays(eye, look, roll, w, h), 0, w); lo = lambda d, s: 1/(1+np.exp(np.clip(-d/s, -40, 40)))
    if v not in _c: _c[v] = [spill(430, n)]+[spill(60, int(n*k), 30+i, CELL3[:1], X) for i, (X, k) in enumerate(((-72., .45), (72., .95), (-144., .95), (144., .45)))]
    pen = dict(sig=.13, blur=1.1); deep = lambda q: np.exp(-np.clip(q[:, -1, 1]-8, 0, None)/46); paths(H, _c[v][0], .42*(.25+.75*deep(_c[v][0]))*np.where(_c[v][0][:, -1, 1] < 0, 1.5, 1), C, knot=2.2, head=.42, **pen)
    for q in _c[v][1:]: paths(H, q, .15*(.2+.8*deep(q)), C, knot=2., head=.42, **pen)
    wire = lo(y+42, .35)*lo(-12-y, .35); W = wire*(.05+.05*hash2(np.floor((x+y*.3)/9), np.floor((y-x*.2)/7)))
    r = np.random.default_rng(2); m = 1500; a = np.stack([r.uniform(-170, 170, m), r.uniform(-41, -13, m)], 1); g = np.cumsum(r.normal(size=(m, 6, 2))*.3, 1)+a[:, None]; paths(H, g, .10, C, knot=1., head=.3, **pen)      # copper's own electrons, barely stirring
    for X in (-144, -72, 0, 72, 144): W += .035*np.exp(-((np.abs(x-X)-24.2)/.8)**2)*lo(y+1, .4)                  # the cell's wall
    return H, W.astype(np.float32), None
def chain(seed=7, rows=9, cols=60):
    """Rows of gates that wait for each other: a gate changes only after the one before it, and after the row above has sent its number down. Which gates change follows from two random numbers being added, bit by bit."""
    r = np.random.default_rng(seed); t = np.zeros((rows, cols)); d = r.uniform(.6, 1.4, (rows, cols))
    for i in range(rows):
        for j in range(cols): t[i, j] = max(t[i, j-1] if j else 0, t[i-1, j]+2.6 if i else 0)+d[i, j]
    a = r.integers(0, 2, (rows, cols)); b = np.where(r.random((rows, cols)) < .8, 1-a, a); carry = np.ones((rows, cols), int)          # mostly unequal digits: there a carry runs on and on
    for j in range(1, cols): carry[:, j] = (a[:, j-1]+b[:, j-1]+carry[:, j-1]) > 1
    return t, (a+b) % 2, (a+b+carry) % 2
def scene7(v, w, h):
    eye, look, roll, now = {"a": ((0, 210, 1100*HT), (0, 30, 0), 0, 47.), "b": ((-80, 640, 760), (0, 40, 0), 0, 47.), "c": ((60, 700, 560), (0, 90, 0), 5, 50.)}[v]; C = world(eye, look, roll, w); H = np.zeros((h, w), np.float32); W = np.zeros_like(H); PX, PY = 52., 200.; t, s0, s1 = chain(); ro, co = t.shape; r = np.random.default_rng(70); X0, Y0 = -(co/2)*PX, -(ro/2)*PY
    x, y, px, dist = plane(rays(eye, look, roll, w, h), 0, w); u, vv = (x-X0)/PX, (y-Y0)/PY; j, i = np.floor(u).astype(int), np.floor(vv).astype(int); fx, fy = (u-j-.5)*PX, (vv-i-.5)*PY; tt = now-take(t, i, j); on0, on1 = take(s0, i, j), take(s1, i, j); ok = (i >= 0) & (i < ro) & (j >= 0) & (j < co); flip = on0 != on1; st = np.where(tt > 0, on1, on0); sm = lambda e, s: np.clip(e/np.maximum(s, px)+.5, 0, 1)
    front = np.where(flip, np.exp(-np.clip(tt, 0, 99)/2.6)*(tt > 0), 0); calm = np.where(tt > 0, 1.35, .5); after = np.where(flip, sst(0, 1.5, tt)*np.exp(-np.clip(tt, 0, 99)/7.), 0); fog = np.exp(-np.maximum(dist-dist.min()*1.6, 0)/900)
    metal = ok*sm(7-np.abs(fx), 2)*sm(84-np.abs(fy), 2); H += metal*fog*calm*np.where(st > 0, .015, .13)*(.6+.8*hash2(np.floor(fy/9), j, i*1.)); H += metal*front*1.1*fog; W += ok*np.exp(-(fx/20)**2-((np.abs(fy)-48)/30)**2)*after*.6*fog+ok*sm(24-np.abs(fx), 6)*sm(80-np.abs(fy), 6)*.02
    w0 = u-.5; j0 = np.floor(w0).astype(int); fr = w0-j0; ta, tb = take(t, i, j0), take(t, i, j0+1); tw = now-ta-fr*(tb-ta); ch = (take(s0, i, j0) != take(s1, i, j0)) & ok; line = sm(2.2-np.abs(fy), 1.5); H += line*fog*np.where(ch & (tw > 0), 2.6*np.exp(-np.clip(tw, 0, 99)/1.1), 0); W += line*ok*.05*fog           # the wire to the next gate, and the change on it
    for band, k in ((48, 1), (-48, 0)):                       # lower strip: a crowd when the gate is on. Upper strip: the opposite pair, its crowd the other way round
        for i in range(ro):
            for part in ("side", "gap"):
                m = 17 if part == "side" else 22; n = co*m; jj = np.repeat(np.arange(co), m); ts = now-t[i, jj]; chg = s0[i, jj] != s1[i, jj]; st_ = np.where(ts > 0, s1[i, jj], s0[i, jj]) == k; hot = np.where(chg & (ts > 0), np.exp(-np.clip(ts, 0, 99)/3.), 0)
                cx = X0+(jj+.5)*PX+(r.uniform(-7, 7, n) if part == "gap" else np.where(r.random(n) < .5, 1, -1)*r.uniform(9, 26, n)); cy = Y0+(i+.5)*PY+band+r.uniform(-19, 19, n); q = np.cumsum(r.normal(size=(n, 7, 2))*3.2*np.stack([1+1.6*hot, 1-.5*hot], -1)[:, None], 1); q = q-q[:, -1:]+np.stack([cx, cy], 1)[:, None]; a = (.035 if part == "side" else .15*st_)*np.where(ts > 0, 1.4, .5)+(.22 if part == "side" else .5*st_+.12)*hot
                c = a > .02; paths(H, q[c], a[c]*np.exp(-np.maximum(np.hypot(cx[c]-eye[0], cy[c]-eye[1])-900, 0)/900), C, .9, 2.4, 2., 2.2)
    return H, W.astype(np.float32), None
SC[3], SC[7] = scene3, scene7
PICK = {1: "a", 2: "d", 3: "c", 7: "b", 8: "e", 9: "c", 10: "a"}         # the chosen view of each scene
def still(n, v, w, out, mw=1920):
    H, W, G = SC[n](v, mw, mw*9//16); W = np.zeros_like(H) if W is None else W; G = np.zeros_like(H) if G is None else G; t = (H+W+G+1e-6).astype(np.float32)
    p.save(p.to8(p.grains(p.prepare(t, W/t, np.where(G > .001, G/t, 0)), w, w*9//16, scale=max(1., 1920/w*.9))), out)
if __name__ == "__main__": still(int(sys.argv[2]), sys.argv[3], int(sys.argv[4]), sys.argv[5])

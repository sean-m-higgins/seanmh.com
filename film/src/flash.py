"""Flash test after WCAG 2.3.1 (general flash): python3 flash.py <video>
A flash = a rise and a fall of relative luminance of 0.1 or more, the darker side under 0.8. Fails if more than 3 flashes fall in any one second on
a quarter of any 10 degree field (341 x 256 of a film shown 1024 wide). Our own reading of the rule, not a certified tool. Red flashes are not tested."""
import subprocess, sys
import numpy as np
W, H, FPS = 160, 90, 24
raw = subprocess.run(["ffmpeg", "-v", "error", "-hwaccel", "videotoolbox", "-i", sys.argv[1], "-vf", f"scale={W}:{H}:flags=area:in_color_matrix=bt709:in_range=tv,format=rgb24", "-f", "rawvideo", "-"], capture_output=True).stdout
v = np.frombuffer(raw, np.uint8).reshape(-1, H, W, 3)/255.
lin = np.where(v <= .04045, v/12.92, ((v+.055)/1.055)**2.4); Y = lin@np.array([.2126, .7152, .0722]); n = len(Y)
# opposing changes: follow each point from one turning point to the next
hi = Y[0].copy(); lo = Y[0].copy(); way = np.zeros((H, W), int); turn = np.zeros((n, H, W), np.uint8)
for i in range(1, n):
    y = Y[i]; up = (y-lo >= .1) & (lo < .8) & (way <= 0); dn = (hi-y >= .1) & (y < .8) & (way >= 0) & ~up
    turn[i][up | dn] = 1; way[up] = 1; way[dn] = -1
    hi = np.where(up | dn, y, np.maximum(hi, y)); lo = np.where(up | dn, y, np.minimum(lo, y))
c = np.concatenate([np.zeros((1, H, W), int), np.cumsum(turn, 0, dtype=int)]); fw, fh = round(341/1024*W), round(256/576*H); worst = np.zeros(n); whole = np.zeros(n)
for i in range(n-FPS+1):
    bad = (c[i+FPS]-c[i] > 6).astype(float); whole[i] = bad.mean(); s = np.pad(bad.cumsum(0).cumsum(1), ((1, 0), (1, 0))); worst[i] = (s[fh:, fw:]-s[:-fh, fw:]-s[fh:, :-fw]+s[:-fh, :-fw]).max()/(fw*fh)
print(n, "frames")
print("A, strict: points of a field that flash more than 3 times a second, in step or not. worst %.1f %% at frame %d (%.1f s)" % (100*worst.max(), worst.argmax(), worst.argmax()/24))
print("   by 4 s:", " ".join("%d" % (100*worst[a:a+96].max()) for a in range(0, n, 96)))
# B: flashes that happen together, as the rule says ("concurrently"): within 5 frames (0.2 s) a quarter more of a field turns one way than the other, then back.
# Detail that moves turns some points up while others go down: that is in A, not here
up = np.zeros_like(turn); way = np.zeros((H, W), int); hi = Y[0].copy(); lo = Y[0].copy()
for i in range(1, n):
    y = Y[i]; u = (y-lo >= .1) & (lo < .8) & (way <= 0); d = (hi-y >= .1) & (y < .8) & (way >= 0) & ~u; up[i] = u+2*d
    way[u] = 1; way[d] = -1; hi = np.where(u | d, y, np.maximum(hi, y)); lo = np.where(u | d, y, np.minimum(lo, y))
def fields(k):
    m = (up == k).astype(np.float32); q = np.concatenate([np.zeros((1, H, W), np.float32), m.cumsum(0)]); a = np.stack([q[min(n, i+3)]-q[max(0, i-2)] for i in range(n)]).clip(0, 1)
    s = np.pad(a.cumsum(1).cumsum(2), ((0, 0), (1, 0), (1, 0))); return ((s[:, fh:, fw:]-s[:, :-fh, fw:]-s[:, fh:, :-fw]+s[:, :-fh, :-fw])/(fw*fh))[:, ::4, ::4]
U, Dn = fields(1), fields(2); net = U-Dn; state = np.zeros(U.shape[1:], int); ev = np.zeros(U.shape, np.uint8)
for i in range(n):
    a = (U[i]-Dn[i] >= .25) & (state <= 0); b = (Dn[i]-U[i] >= .25) & (state >= 0) & ~a; ev[i] = a | b; state[a] = 1; state[b] = -1
e = np.concatenate([np.zeros((1,)+ev.shape[1:], int), ev.cumsum(0, dtype=int)]); k = np.array([(e[min(n, i+FPS)]-e[i]).max() for i in range(n)])
print("B, together: most changes of a quarter of a field in one second: %d at frame %d (%.1f s); more than 6 (3 flashes) fails" % (k.max(), k.argmax(), k.argmax()/24))
print("   by 4 s:", " ".join("%d" % k[a:a+96].max() for a in range(0, n, 96)))
print("PASS" if k.max() <= 6 else "FAIL", "(B)")

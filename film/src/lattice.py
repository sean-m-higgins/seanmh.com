"""Silicon's own pattern: the conduction-band wave at 0.85 of Gamma-X, from the
published Cohen-Bergstresser form factors. Output: |u|^2 over one cubic cell (mean 1)."""
import numpy as np
RY = 13.605693; A = 0.5431; HB2M = 0.0380998  # eV nm^2
def solve(kvec, cut=27):
    n = range(-6, 7)
    G = np.array([(i, j, k) for i in n for j in n for k in n
                  if len({i % 2, j % 2, k % 2}) == 1 and i*i+j*j+k*k <= cut], float)
    D = G[:, None] - G[None]; d2 = (D**2).sum(-1).round().astype(int)
    V = np.zeros(d2.shape)
    for s, v in ((3, -.21), (8, .04), (11, .08)): V[d2 == s] = v * RY
    H = V * np.cos(2*np.pi*D.sum(-1)/8)
    H[np.diag_indices(len(G))] = HB2M*(2*np.pi/A)**2*((G+kvec)**2).sum(-1)
    e, c = np.linalg.eigh(H); return G, e, c
def cell(n=48):
    """axis 2 is z, the valley (thickness) axis. Atoms at +-(1/8,1/8,1/8)a plus fcc shifts."""
    G, e, c = solve(np.array([0, 0, .85]))
    f = np.zeros((n,)*3, complex); g = G.astype(int) % n
    f[g[:, 0], g[:, 1], g[:, 2]] = c[:, 4]
    u = np.abs(np.fft.ifftn(f))**2
    return (u/u.mean()).astype(np.float32)
def bonds(n=48):
    """The crystal's own (valence) electrons, seen along z: two special k points, all symmetric copies. Mean 1."""
    from itertools import permutations, product
    o = np.zeros((n,)*3)
    for k, w in (((.75, .25, .25), .75), ((.25, .25, .25), .25)):
        ks = {tuple(np.array(p)*s) for p in permutations(k) for s in product((1, -1), repeat=3)}
        for q in ks:
            G, e, c = solve(np.array(q)); g = G.astype(int) % n
            for b in range(4): f = np.zeros((n,)*3, complex); f[g[:, 0], g[:, 1], g[:, 2]] = c[:, b]; o += w/len(ks)*np.abs(np.fft.ifftn(f))**2
    o = o.mean(2); return (o/o.mean()).astype(np.float32)
def atoms_cell():
    f = np.array([(0,0,0),(0,.5,.5),(.5,0,.5),(.5,.5,0)])
    return np.concatenate([f+.125, f-.125]) % 1
if __name__ == "__main__":
    ks = np.linspace(.6, 1, 81); E = [solve(np.array([0,0,k]))[1][4] for k in ks]
    k0 = ks[np.argmin(E)]
    ev = max(solve(np.zeros(3))[1][:4]); print("minimum at", k0, "gap", min(E)-ev)
    d=.02; e=lambda *k: solve(np.array(k))[1][4]
    c=HB2M*(2*np.pi/A)**2
    print("m_long", 2*c*d*d/(e(0,0,k0+d)+e(0,0,k0-d)-2*e(0,0,k0)), "m_trans", 2*c*d*d/(2*e(d,0,k0)-2*e(0,0,k0)))
    u = cell(); at=(atoms_cell()*48).round().astype(int)%48
    print("|u|^2 min max", u.min(), u.max(), "at atoms", u[tuple(at.T)].round(2))
    p=u.mean(2); print("projected along z: min max", p.min(), p.max())

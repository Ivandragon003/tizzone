"""Maschere dei tagli viste dall'alto: R = grasso, G = marezzatura, B = osso, A = rilievo.  python maschere.py <cartella>
Le coordinate sono in unita' da 10 cm; ogni immagine copre [-2.6, 2.6]."""
import sys, json
import numpy as np
from PIL import Image
OUT = sys.argv[1]; N = 1024; E = 2.6
rng = np.random.default_rng(3)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); X = (xx + .5) / N * 2 * E - E; Y = E - (yy + .5) / N * 2 * E

def spline(p, n=240, closed=True):
    p = np.array(p, float); m = len(p); out = []
    segs = m if closed else m - 1
    for i in range(segs):
        a, b, c, d = (p[(i + k) % m] if closed else p[min(max(i + k, 0), m - 1)] for k in (-1, 0, 1, 2))
        t = np.linspace(0, 1, 40, endpoint=False)[:, None]
        out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t ** 2 + (3 * b - a - 3 * c + d) * t ** 3))
    q = np.concatenate(out); L = np.r_[0, np.cumsum(np.hypot(*np.diff(np.r_[q, q[:1]] if closed else q, axis=0).T))]
    s = np.linspace(0, L[-1], n, endpoint=not closed); q2 = np.r_[q, q[:1]] if closed else q
    return np.c_[np.interp(s, L, q2[:, 0]), np.interp(s, L, q2[:, 1])]

def dist(line, closed=False):                                      # distanza da una linea spezzata, a meta' risoluzione
    x, y = X[::2, ::2], Y[::2, ::2]; best = np.full(x.shape, 9., np.float32); q = np.r_[line, line[:1]] if closed else line
    for (ax, ay), (bx, by) in zip(q[:-1], q[1:]):
        dx, dy = bx - ax, by - ay; t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-9), 0, 1)
        best = np.minimum(best, np.hypot(x - ax - t * dx, y - ay - t * dy))
    return np.asarray(Image.fromarray(best).resize((N, N), Image.BICUBIC))

def fbm(cells, octv=5, gain=.5, sx=1, sy=1):
    a = np.zeros((N, N), np.float32); g = 1; tot = 0
    for o in range(octv):
        c = int(cells * 2 ** o); r = rng.normal(0, 1, (max(3, int(c * sy)) + 3, max(3, int(c * sx)) + 3)).astype(np.float32)
        a += g * np.asarray(Image.fromarray(r).resize((N, N), Image.BICUBIC)); tot += g * g; g *= gain
    return a / np.sqrt(tot)
sm = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
wob = lambda d, k=.03: d + k * fbm(7, 4)

def vene(q=.10, cells=9):                                           # filamenti sottili: dove il rumore cambia segno
    a, b = fbm(cells, 5, .55), fbm(cells * .6, 4)
    return np.clip((1 - sm(0, q, np.abs(a))) * sm(-.35, .7, b), 0, 1)

def salva(nome, contorno, grasso, marezz, osso, rilievo, extra=None):
    im = np.stack([np.clip(c, 0, 1) for c in (grasso, marezz, osso, rilievo)], -1)
    Image.fromarray((im[..., :3] * 255).astype(np.uint8)).save(f'{OUT}/{nome}.png'); Image.fromarray((im[..., 3] * 255).astype(np.uint8)).save(f'{OUT}/{nome}-h.png')
    json.dump({'contorno': contorno.tolist(), **(extra or {})}, open(f'{OUT}/{nome}.json', 'w')); print(nome)

fibre = fbm(16, 5, .6, 1, 1)
# --- tomahawk: occhio, cappello separato da una vena di grasso, osso lungo
c = spline([(-1.62, -.12), (-1.50, .52), (-1.02, .93), (-.28, 1.0), (.36, .72), (.60, .16), (.44, -.42), (-.12, -.80), (-.86, -.90), (-1.42, -.62)])
d = dist(c, True); seam = dist(spline([(-1.56, .20), (-1.05, .40), (-.45, .42), (.10, .28), (.52, .02)], 60, False)); nodo = np.hypot(X + .02, Y - .36)
bordo = np.where(Y > .1, .17, .05) * (1 + .35 * fbm(5, 3))
g = np.maximum.reduce([1 - sm(bordo * .7, bordo, wob(d)), 1 - sm(.018, .055, wob(seam, .022)), 1 - sm(.07, .15, wob(nodo, .05))])
salva('tomahawk', c, g, vene(.13, 9), np.zeros_like(X), .5 + .13 * fibre - .16 * (1 - sm(.0, .09, seam)), {'osso': spline([(-1.30, -.86), (-.62, -.98), (.12, -.86), (.95, -.50), (1.75, .02), (2.42, .62)], 70, False).tolist()})
# --- fiorentina: controfiletto, filetto e la T
c = spline([(-1.62, .30), (-1.18, .82), (-.42, .98), (.40, 1.0), (1.06, .84), (1.42, .36), (1.28, -.22), (.78, -.52), (.30, -.62), (-.10, -.98), (-.78, -1.12), (-1.40, -.72), (-1.70, -.22)])
d = dist(c, True); osso = np.minimum(dist(spline([(-.80, .86), (-.2, .80), (.42, .82), (.98, .72)], 40, False)) - .10, dist(spline([(.06, .82), (.10, .30), (.16, -.14), (.22, -.42)], 40, False)) - .078 + .02 * np.clip(Y * -1, 0, 1))
osso = wob(osso, .018); B = 1 - sm(-.01, .02, osso)
bordo = np.where((X < -.2) & (Y < .75), .20, .055) * (1 + .3 * fbm(5, 3)); coda = np.hypot((X - .30) / 1.5, Y + .56)
g = np.maximum.reduce([1 - sm(bordo * .7, bordo, wob(d)), (1 - sm(.03, .09, osso)) * .85, 1 - sm(.09, .19, wob(coda, .05))])
salva('fiorentina', c, g * (1 - B), vene(.085, 8), B, .5 + .12 * fibre + .20 * B)
# --- picanha: sopra e' tutta grasso, inciso a rombi
c = spline([(-1.50, -.70), (-1.42, -.10), (-.82, .52), (.0, .92), (.86, 1.02), (1.36, .74), (1.40, .10), (1.12, -.52), (.50, -.88), (-.40, -1.0), (-1.12, -.96)])
u, v = (X * .83 + Y * .56) + .02 * fbm(4, 3), (X * -.62 + Y * .78) + .02 * fbm(4, 3); P = .30
sol = np.minimum(np.abs((u / P) % 1 - .5), np.abs((v / P) % 1 - .5)) * P
gro = 1 - sm(.012, .055, sol)
salva('picanha', c, 1 - gro * .92, vene(.10, 8) * .5, np.zeros_like(X), .62 + .07 * fibre - .55 * gro + .1 * (1 - gro))
# --- costine: sette ossa sotto la carne
c = spline([(-1.95, -.62), (-2.0, .05), (-1.86, .66), (-1.0, .76), (.0, .74), (1.0, .72), (1.84, .58), (1.96, -.02), (1.82, -.60), (1.0, -.70), (0, -.72), (-1.0, -.72)])
onda = .5 + .5 * np.cos((X + .06 * Y) / .54 * 2 * np.pi)
salva('costine', c, sm(.72, 1.0, 1 - onda + .25 * fbm(6, 4)) * .55, vene(.12, 9), np.zeros_like(X), .30 + .42 * onda ** .8 + .11 * fibre)
# --- fetta: sezione larga e bassa, d = distanza dalla crosta
c = spline([(-1.50, -.05), (-1.40, .36), (-.90, .52), (0, .50), (.86, .55), (1.40, .38), (1.52, -.04), (1.36, -.42), (.80, -.50), (-.1, -.47), (-.92, -.53), (-1.40, -.42)])
d = dist(c, True); seam = dist(spline([(.62, .60), (.78, .16), (.70, -.20), (.86, -.60)], 40, False))
g = np.maximum(1 - sm(.012, .045, wob(seam, .03)), 1 - sm(.05, .13, wob(d + .5 * (1 - sm(.75, 1.35, X)), .03)))
fiocchi = sm(1.0, 1.5, fbm(30, 3, .5, .38, 1.5)) * sm(-.6, .5, fbm(6, 3)) * .8
salva('fetta', c, g, fiocchi, np.clip(d / .52, 0, 1), .5 + .16 * fbm(26, 4, .6))

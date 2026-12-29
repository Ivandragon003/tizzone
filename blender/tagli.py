"""I tagli di Tizzone. Stessa geometria per i video (Cycles) e per il sito (GLB con texture cotte).
  blender -b -P tagli.py -- foto  --taglio tomahawk --out x.png --res 800x600 --spp 32
  blender -b -P tagli.py -- video --taglio tomahawk --out cartella --res 800x600 --spp 24 --da 0 --a 48
  blender -b -P tagli.py -- glb   --taglio tomahawk --out cartella
1 unita' = 10 cm."""
import bpy, bmesh, math, random, sys, argparse, json, os, time
import numpy as np
from mathutils import Vector, Matrix, noise as mn

ap = argparse.ArgumentParser(); ap.add_argument('modo'); ap.add_argument('--taglio', default='tomahawk'); ap.add_argument('--out', default='.')
ap.add_argument('--res', default='640x480'); ap.add_argument('--spp', type=int, default=24); ap.add_argument('--da', type=int, default=0); ap.add_argument('--a', type=int, default=1)
ap.add_argument('--fotogrammi', type=int, default=48)
a = ap.parse_args(sys.argv[sys.argv.index('--') + 1:])
QUI = os.path.dirname(os.path.abspath(__file__)); MAS = os.path.join(QUI, 'maschere')
random.seed(5); bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; COL = S.collection

SPESS = {'tomahawk': .34, 'fiorentina': .30, 'picanha': .33, 'costine': .20, 'fetta': .24}

# ------------------------------------------------------------------ materiali
class NT:
    def __init__(s, nome):
        s.m = bpy.data.materials.new(nome); s.m.use_nodes = True; s.t = s.m.node_tree; s.b = s.t.nodes['Principled BSDF']; s.co = s.n('TexCoord').outputs['Object']
    def n(s, k, **kw):
        x = s.t.nodes.new('ShaderNode' + k)
        for a_, v in kw.items(): setattr(x, a_, v)
        return x
    def l(s, x, y): s.t.links.new(x, y)
    def noise(s, sc, det=6, r=.55, stretch=None, w=None):
        n = s.n('TexNoise'); n.inputs['Scale'].default_value = sc; n.inputs['Detail'].default_value = det; n.inputs['Roughness'].default_value = r; v = s.co
        if stretch: mp = s.n('Mapping'); mp.inputs['Scale'].default_value = stretch; s.l(s.co, mp.inputs['Vector']); v = mp.outputs['Vector']
        s.l(v, n.inputs['Vector']); return n.outputs['Fac']
    def ramp(s, src, st):
        r = s.n('ValToRGB'); e = r.color_ramp.elements
        while len(e) < len(st): e.new(.5)
        for q, (p, c) in zip(e, st): q.position = p; q.color = (*(c if isinstance(c, tuple) else (c, c, c)), 1)
        s.l(src, r.inputs['Fac']); return r.outputs['Color']
    def mix(s, f, x, y, mode='MIX'):
        m = s.n('Mix', data_type='RGBA', blend_type=mode)
        for i, v in ((0, f), (6, x), (7, y)):
            if hasattr(v, 'node'): s.l(v, m.inputs[i])
            else: m.inputs[i].default_value = v if i == 0 else (*v, 1)
        return m.outputs[2]
    def math(s, op, x, y=0., z=0.):
        m = s.n('Math', operation=op)
        for i, v in enumerate((x, y, z)):
            if hasattr(v, 'node'): s.l(v, m.inputs[i])
            else: m.inputs[i].default_value = v
        return m.outputs[0]
    def set(s, k, v):
        i = s.b.inputs[k]
        if hasattr(v, 'node'): s.l(v, i)
        else: i.default_value = v
    def bump(s, h, st, dist):
        b = s.n('Bump'); b.inputs['Strength'].default_value = st; b.inputs['Distance'].default_value = dist; s.l(h, b.inputs['Height']); s.l(b.outputs['Normal'], s.b.inputs['Normal'])
    def img(s, f, col=False):
        im = bpy.data.images.load(f, check_existing=True); im.colorspace_settings.name = 'sRGB' if col else 'Non-Color'
        mp = s.n('Mapping'); mp.inputs['Scale'].default_value = (1 / 5.2, 1 / 5.2, 1); mp.inputs['Location'].default_value = (.5, .5, 0); s.l(s.co, mp.inputs['Vector'])
        t = s.n('TexImage', image=im, extension='EXTEND'); s.l(mp.outputs['Vector'], t.inputs['Vector']); return t.outputs['Color']

def m_carne(taglio):
    M = NT('Carne_' + taglio); sep = M.n('SeparateColor'); M.l(M.img(f'{MAS}/{taglio}.png'), sep.inputs[0]); G, V, B = sep.outputs
    h = M.img(f'{MAS}/{taglio}-h.png')
    n1 = M.noise(2.6, 7, .6); n2 = M.noise(11, 8, .68); n3 = M.noise(38, 6, .7); fib = M.noise(9, 6, .6, (1, 3.4, 2))
    base = M.math('ADD', M.math('MULTIPLY', n1, .55), M.math('MULTIPLY', n2, .45))
    lacca = taglio == 'costine'
    carne = M.ramp(base, [(.34, (.018, .007, .003)), (.43, (.11, .030, .011)), (.51, (.29, .085, .028)), (.61, (.50, .20, .075))] if not lacca else
                   [(.33, (.020, .005, .002)), (.44, (.095, .015, .005)), (.55, (.225, .040, .009)), (.68, (.40, .095, .018))])
    carne = M.mix(M.math('MULTIPLY', M.ramp(fib, [(.40, 0.), (.62, 1.)]), .40), carne, (.030, .009, .004))
    gran = M.noise(24, 5, .75); carne = M.mix(M.math('MULTIPLY', M.ramp(gran, [(.50, 0.), (.60, 1.)]), .75), carne, (.014, .006, .004)); carne = M.mix(M.math('MULTIPLY', M.ramp(gran, [(.36, 1.), (.43, 0.)]), .5), carne, (.50, .20, .075))
    grasso = M.ramp(M.math('ADD', M.math('MULTIPLY', n2, .6), M.math('MULTIPLY', n1, .4)), [(.32, (.10, .032, .009)), (.42, (.46, .19, .050)), (.52, (.78, .49, .19)), (.64, (.88, .68, .38))])
    c = M.mix(M.math('MULTIPLY', V, 0. if lacca else .78), carne, (.60, .32, .13)); c = M.mix(G, c, grasso)
    # i fianchi: meno crosta, piu' rosati
    geo = M.n('NewGeometry'); xyz = M.n('SeparateXYZ'); M.l(geo.outputs['Normal'], xyz.inputs[0]); nz = M.math('ABSOLUTE', xyz.outputs['Z'])
    fianco = M.ramp(nz, [(.18, 1.), (.66, 0.)])
    pos = M.n('SeparateXYZ'); M.l(M.co, pos.inputs[0])
    if taglio == 'tomahawk': cop = M.ramp(M.math('ADD', pos.outputs['Y'], M.math('MULTIPLY', n1, .5)), [(.36, 0.), (.52, 1.)])
    elif taglio == 'fiorentina': cop = M.ramp(M.math('ADD', M.math('MULTIPLY', pos.outputs['X'], -1.), M.math('MULTIPLY', n1, .5)), [(.95, 0.), (1., 1.)])
    else: cop = 0.
    rosa = M.ramp(M.math('ADD', M.math('MULTIPLY', n2, .6), M.math('MULTIPLY', fib, .4)), [(.36, (.060, .016, .008)), (.48, (.21, .060, .028)), (.62, (.42, .165, .085))])
    if taglio == 'picanha': cop = M.ramp(pos.outputs['Z'], [(.02, 0.), (.12, 1.)])
    c = M.mix(M.math('MULTIPLY', fianco, M.math('SUBTRACT', 1., cop)), c, rosa)
    osso = M.ramp(n2, [(.34, (.20, .090, .035)), (.52, (.58, .43, .27)), (.68, (.74, .62, .45))]); c = M.mix(B, c, osso)
    # righe della griglia
    p = M.n('SeparateXYZ'); rot = M.n('Mapping'); rot.inputs['Rotation'].default_value = (0, 0, math.radians(34)); M.l(M.co, rot.inputs['Vector']); M.l(rot.outputs['Vector'], p.inputs[0])
    xw = M.math('ADD', p.outputs['X'], M.math('MULTIPLY', n1, .10)); st = M.math('ABSOLUTE', M.math('SUBTRACT', M.math('FRACT', M.math('DIVIDE', xw, .40)), .5))
    riga = M.math('MULTIPLY', M.ramp(st, [(.075, 1.), (.17, 0.)]), M.ramp(nz, [(.72, 0.), (.93, 1.)])); riga = M.math('MULTIPLY', riga, M.ramp(n2, [(.30, .35), (.46, 1.)]))
    forza = {'costine': .30, 'picanha': .72, 'fetta': .8}.get(taglio, .90); c = M.mix(M.math('MULTIPLY', riga, forza), c, (.0065, .0035, .0025))
    M.set('Base Color', c)
    ro = M.math('ADD', M.math('MULTIPLY', n3, .50), .26 if not lacca else .10); ro = M.math('ADD', ro, M.math('MULTIPLY', riga, .16)); M.set('Roughness', ro)
    M.set('Coat Weight', .0 if a.modo == 'glb' else (.05 if not lacca else .35)); M.set('Coat Roughness', .22); M.set('Specular IOR Level', .42)
    M.set('Subsurface Weight', .0 if a.modo == 'glb' else .10); M.b.inputs['Subsurface Radius'].default_value = (.08, .03, .015)
    H = M.math('ADD', M.math('MULTIPLY', h, .55), M.math('ADD', M.math('MULTIPLY', n2, .80), M.math('ADD', M.math('MULTIPLY', n3, .5), M.math('MULTIPLY', gran, .9)))); H = M.math('SUBTRACT', H, M.math('MULTIPLY', riga, .30)); H = M.math('ADD', H, M.math('MULTIPLY', fib, .20))
    M.bump(H, 1., .13); return M.m

def m_osso():
    M = NT('Osso'); n = M.noise(5, 7, .65); n2 = M.noise(30, 5, .7, (1, 1, 1)); c = M.ramp(n, [(.30, (.10, .040, .015)), (.42, (.42, .25, .12)), (.56, (.70, .55, .36)), (.72, (.80, .68, .50))]); M.set('Base Color', c); M.set('Roughness', M.math('ADD', M.math('MULTIPLY', n2, .35), .30))
    M.bump(M.math('ADD', n, M.math('MULTIPLY', n2, .4)), .55, .05); return M.m
def semplice(nome, col, ro, **k):
    M = NT(nome); M.set('Base Color', (*col, 1)); M.set('Roughness', ro)
    for q, v in k.items(): M.set(q.replace('_', ' '), v)
    return M.m
def m_brace(t=0.):
    M = NT('Brace'); n1 = M.n('TexNoise', noise_dimensions='4D'); n1.inputs['Scale'].default_value = 1.7; n1.inputs['Detail'].default_value = 6; n1.inputs['Roughness'].default_value = .62
    geo = M.n('NewGeometry'); M.l(geo.outputs['Position'], n1.inputs['Vector']); n2 = M.noise(9, 7, .7); vor = M.n('TexVoronoi', feature='DISTANCE_TO_EDGE'); vor.inputs['Scale'].default_value = 3.2; M.l(M.co, vor.inputs['Vector'])
    xyz = M.n('SeparateXYZ'); M.l(geo.outputs['Normal'], xyz.inputs[0]); su = M.ramp(xyz.outputs['Z'], [(.15, 0.), (.95, 1.)])
    crepe = M.ramp(vor.outputs['Distance'], [(.0, 1.), (.09, 0.)])
    k = M.math('ADD', M.math('ADD', M.math('MULTIPLY', n1.outputs['Fac'], 1.5), M.math('MULTIPLY', crepe, .16)), M.math('MULTIPLY', su, -.36)); k = M.math('ADD', k, M.math('MULTIPLY', n2, .30))
    em = M.ramp(k, [(.70, (0., 0., 0.)), (.80, (.14, .009, .0)), (.92, (.75, .12, .006)), (1.0, (1., .42, .07))])
    M.set('Base Color', M.mix(M.math('MULTIPLY', su, M.ramp(n2, [(.42, 0.), (.60, .75)])), (.012, .010, .009), (.36, .34, .32))); M.set('Roughness', .92); M.set('Emission Color', em); M.set('Emission Strength', 1.5)
    M.bump(M.math('ADD', n2, M.math('MULTIPLY', crepe, -.6)), .8, .08); M.m['w'] = 1; return M.m, n1.inputs['W']

# ------------------------------------------------------------------ geometria
def ogg(nome, me, m=None, liscio=True):
    me.polygons.foreach_set('use_smooth', [liscio] * len(me.polygons)); o = bpy.data.objects.new(nome, me); COL.objects.link(o)
    if m: me.materials.append(m)
    return o

def pelle(taglio, giri, N, n_giri=26):
    """Anelli concentrici dal bordo al centro, sopra e sotto. Le UV sono due isole che conservano la forma."""
    j = json.load(open(f'{MAS}/{taglio}.json')); C = np.array(j['contorno']); idx = np.linspace(0, len(C), N, endpoint=False).astype(int); C = C[idx]; c0 = C.mean(0); T = SPESS[taglio]
    s = np.r_[1 - np.linspace(0, 1, 13) ** 2 * (.20 if taglio != 'fetta' else .06), np.linspace(.80 if taglio != 'fetta' else .94, .0, n_giri)[1:]]; esp = 3.6 if taglio != 'fetta' else 3.
    bordo = {'picanha': .28, 'fetta': .05}.get(taglio, .20)
    def alt(sv): t = np.clip((1 - sv) / bordo, 0, 1); return T * (1 - (1 - t) ** esp) ** (1 / esp)
    hz = alt(s); ds = np.r_[0, np.cumsum(np.hypot(np.diff(s) * 1.1, np.diff(hz)))]; su = 1 - ds / ds[-1]
    him = bpy.data.images.load(f'{MAS}/{taglio}-h.png', check_existing=True); W = him.size[0]; px = np.array(him.pixels[:], np.float32).reshape(W, W, 4)[..., 0]
    ext = np.abs(C - c0).max() * 1.05; P = []; UV = []
    for lato in (1, -1):
        for k, (sk, z) in enumerate(zip(s, hz)):
            for q in range(N):
                x, y = c0 + (C[q] - c0) * sk; v = Vector((x, y, z * lato * 1.0)); nn = mn.fractal(Vector((x * 1.3, y * 1.3, lato * 3.1 + z)), 1., 2., 4)
                i, jx = int(np.clip((y / 5.2 + .5) * W, 0, W - 1)), int(np.clip((x / 5.2 + .5) * W, 0, W - 1)); r = float(px[i, jx]) - .5
                piatto = min(1, (1 - sk) / .28); v.z += lato * piatto * (((.10 * nn + .035 * mn.noise(v * 5.)) if taglio != 'fetta' else 0.) + (.17 if taglio == 'picanha' and lato > 0 else .11 if taglio == 'costine' else 0. if taglio == 'fetta' else .07) * r)
                lat = 1 - piatto; n0 = mn.fractal(Vector((x * 1.6, y * 1.6, 1.7)), 1., 2., 4); v.x += lat * .05 * n0 * (C[q][0] - c0[0]); v.y += lat * .05 * n0 * (C[q][1] - c0[1]); P.append(v)
                u = (C[q] - c0) * su[k] / ext * .24; UV.append((.25 + (0 if lato > 0 else .5) + u[0], .5 + u[1] * 2))
    K = len(s); F = []
    for l in (0, 1):
        for k in range(K - 1):
            for q in range(N):
                b, e = l * K * N + k * N, (q + 1) % N; f = (b + q, b + e, b + N + e, b + N + q); F.append(f if l == 0 else f[::-1])
    me = bpy.data.meshes.new(taglio); me.from_pydata(P, [], F); ul = me.uv_layers.new(name='UV'); li = np.array([l.vertex_index for l in me.loops]); ul.data.foreach_set('uv', np.array(UV, np.float32)[li].ravel())
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free(); return me

def tubo(nome, linea, rag, m, piatto=.62, N=20, z=0.):
    L = [Vector((x, y, z)) for x, y in linea]; P = []; F = []; UV = []; n = len(L)
    for i, p in enumerate(L):
        t = (L[min(i + 1, n - 1)] - L[max(i - 1, 0)]).normalized(); l = Vector((-t.y, t.x, 0)); r = rag(i / (n - 1))
        for q in range(N):
            w = 2 * math.pi * q / N; k = 1 + .09 * mn.noise(Vector((p.x * 2, p.y * 2, math.cos(w)))); P.append(p + l * math.cos(w) * r * k + Vector((0, 0, math.sin(w) * r * piatto * k + .06 * math.sin(i / n * 3)))); UV.append((i / (n - 1), q / N))
    for i in range(n - 1):
        for q in range(N): e = (q + 1) % N; F.append((i * N + q, i * N + e, (i + 1) * N + e, (i + 1) * N + q)[::-1])
    F.append(tuple(range(N))); F.append(tuple((n - 1) * N + q for q in range(N))[::-1])
    me = bpy.data.meshes.new(nome); me.from_pydata(P, [], F); ul = me.uv_layers.new(name='UV')
    for p in me.polygons:
        for li in p.loop_indices: v = me.loops[li].vertex_index; q = v % N; ul.data[li].uv = (UV[v][0], 1. if q == 0 and any(me.loops[x].vertex_index % N == N - 1 for x in p.loop_indices) else UV[v][1])
    return ogg(nome, me, m)

def costruisci(taglio, N=200):
    radice = bpy.data.objects.new('Taglio', None); COL.objects.link(radice); parti = []
    o = ogg('Pelle', pelle(taglio, 0, N), m_carne(taglio)); parti.append(o)
    if taglio == 'tomahawk':
        l = json.load(open(f'{MAS}/tomahawk.json'))['osso']; parti.append(tubo('Osso', l, lambda t: .15 + .035 * math.cos(t * 5) + .05 * max(0, t - .86) / .14, m_osso()))
    if taglio == 'costine':
        mo = m_osso()
        for i in range(-3, 4):
            x = i * .54 + .0; parti.append(tubo('Osso', [(x + .03 * i * t, -.55 - .42 * t) for t in np.linspace(0, 1, 9)], lambda t: .098 + .012 * t, mo, .8, 14))
    for p in parti: p.parent = radice
    return radice, parti

def sale(ob, n=90, vivo=True):
    bpy.context.view_layer.update(); m = semplice('Sale', (.93, .92, .88), .25, Transmission_Weight=.0 if a.modo == 'glb' else .35); bm = bmesh.new(); r = random.Random(4); k = 0
    for _ in range(n * 40):
        if k >= n: break
        x, y = r.gauss(-.25, .75), r.gauss(.0, .5); ok, p, nn, _ = ob.ray_cast(Vector((x, y, 3)), Vector((0, 0, -1)))
        if not ok or nn.z < .8: continue
        s = r.uniform(.014, .036); M_ = Matrix.Translation(p + nn * s * .3) @ Matrix.Rotation(r.uniform(0, 6), 4, 'Z') @ Matrix.Rotation(r.uniform(-.5, .5), 4, 'X') @ Matrix.Diagonal((s, s * r.uniform(.6, 1), s * r.uniform(.4, .8), 1)); bmesh.ops.create_cube(bm, size=1, matrix=M_); k += 1
    me = bpy.data.meshes.new('Sale'); bm.to_mesh(me); bm.free(); return ogg('Sale', me, m, False)

def rosmarino(p0, ang, L=1.0, z=.4):
    m = semplice('Rosmarino', (.035, .085, .022), .55); mr = semplice('Rametto', (.10, .055, .025), .7); bm = bmesh.new(); r = random.Random(int(ang * 10)); d = Vector((math.cos(ang), math.sin(ang), 0)); l = Vector((-d.y, d.x, 0)); up = Vector((0, 0, 1)); pts = []
    for i in range(26):
        t = i / 25; c = Vector(p0) + d * L * t + l * .12 * math.sin(t * 2.4) + up * (z + .05 * math.sin(t * 3)); pts.append(c)
        for q in range(4):
            w = q * math.pi / 2 + i * .9; dr = (l * math.cos(w) + up * math.sin(w) + d * .9).normalized(); ln = .17 * (1 - .45 * t) * r.uniform(.8, 1.15); sd = dr.cross(d).normalized() * .013
            v = [bm.verts.new(c - sd), bm.verts.new(c + dr * ln * .55 - sd * 1.3), bm.verts.new(c + dr * ln), bm.verts.new(c + dr * ln * .55 + sd * 1.3), bm.verts.new(c + sd)]; bm.faces.new(v)
    me = bpy.data.meshes.new('Rosmarino'); bm.to_mesh(me); bm.free(); o = ogg('Rosmarino', me, m); s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .011
    return o

def carboni(n_forme=6):
    forme = []
    for f in range(n_forme):
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1); r = random.Random(f); sc = Vector((r.uniform(.8, 1.25), r.uniform(.6, .9), r.uniform(.5, .75)))
        for v in bm.verts:
            p = v.co.copy(); cel = mn.voronoi(p * 1.15 + Vector((f * 7, 0, 0)))[0]; k = .74 + .36 * cel[0] + .10 * mn.fractal(p * 2.4 + Vector((0, f * 5, 0)), 1, 2, 4); v.co = Vector((p.x * sc.x, p.y * sc.y, p.z * sc.z)) * k
        me = bpy.data.meshes.new(f'Carbone_{f}'); bm.to_mesh(me); bm.free(); forme.append(me)
    return forme

# ------------------------------------------------------------------ esportazione per il sito
def cuoci(o, dim, out, nome):
    S.render.engine = 'CYCLES'; S.cycles.samples = 4; S.cycles.use_denoising = False; S.render.bake.margin = 12
    m = o.data.materials[0]; nt = m.node_tree; imgs = {}
    for o2 in S.objects: o2.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    for k, tipo in (('colore', 'DIFFUSE'), ('ruvido', 'ROUGHNESS'), ('normale', 'NORMAL')):
        im = bpy.data.images.new(f'{nome}_{k}', *dim); im.colorspace_settings.name = 'sRGB' if k == 'colore' else 'Non-Color'; t = nt.nodes.new('ShaderNodeTexImage'); t.image = im; nt.nodes.active = t
        kw = {'pass_filter': {'COLOR'}} if tipo == 'DIFFUSE' else {}
        bpy.ops.object.bake(type=tipo, **kw); im.pack(); imgs[k] = im; nt.nodes.remove(t)
    M = bpy.data.materials.new(nome); M.use_nodes = True; q = M.node_tree; b = q.nodes['Principled BSDF']
    tx = {k: q.nodes.new('ShaderNodeTexImage') for k in imgs}
    for k in imgs: tx[k].image = imgs[k]
    q.links.new(tx['colore'].outputs[0], b.inputs['Base Color']); sp = q.nodes.new('ShaderNodeSeparateColor'); q.links.new(tx['ruvido'].outputs[0], sp.inputs[0]); q.links.new(sp.outputs[1], b.inputs['Roughness'])
    nm = q.nodes.new('ShaderNodeNormalMap'); q.links.new(tx['normale'].outputs[0], nm.inputs['Color']); q.links.new(nm.outputs[0], b.inputs['Normal']); b.inputs['Metallic'].default_value = 0; return M

if a.modo == 'glb':
    t0 = time.time(); os.makedirs(a.out, exist_ok=True)
    if a.taglio == 'brace':
        for i, me in enumerate(carboni()):
            o = ogg(f'Carbone_{i}', me); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = .34
    else:
        rad, parti = costruisci(a.taglio, 132); cotti = {}
        for o in parti:
            m = o.data.materials[0]
            if m.name not in cotti: cotti[m.name] = cuoci(o, (2048, 1024) if o.name == 'Pelle' else (512, 256), a.out, m.name)
        for o in parti: o.data.materials[0] = cotti[o.data.materials[0].name]
        if a.taglio != 'fetta': sale(parti[0], 70).parent = rad
    bpy.ops.export_scene.gltf(filepath=os.path.join(a.out, a.taglio + '.glb'), export_format='GLB', export_apply=True, export_yup=True, export_cameras=False, export_lights=False)
    print('FATTO glb', a.taglio, round(time.time() - t0, 1), 's'); sys.exit()

# ------------------------------------------------------------------ scena sulla brace
T0 = time.time(); fase = lambda n: print('FASE', n, round(time.time() - T0, 1), flush=True)
rad, parti = costruisci(a.taglio); extra = [sale(parti[0], 110)]
if a.taglio in ('tomahawk', 'fiorentina'): extra.append(rosmarino((-1.0, -.25, 0), .55, 1.05, SPESS[a.taglio] + .10))
for o in extra: o.parent = rad
fase('taglio'); rad.location.z = SPESS[a.taglio] + .06; rad.rotation_euler.z = {'tomahawk': .10, 'fiorentina': -.2, 'picanha': .35, 'costine': .16}.get(a.taglio, 0)
ferro = NT('Ferro'); nf = ferro.noise(12, 6, .7); ferro.set('Base Color', ferro.ramp(nf, [(.35, (.018, .015, .013)), (.65, (.10, .075, .055))])); ferro.set('Metallic', .85); ferro.set('Roughness', ferro.math('ADD', ferro.math('MULTIPLY', nf, .4), .25)); ferro.bump(nf, .3, .02)
for i in range(-14, 15):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, segments=16, radius1=.052, radius2=.052, depth=16, matrix=Matrix.Rotation(math.pi / 2, 4, 'X')); me = bpy.data.meshes.new('Barra'); bm.to_mesh(me); bm.free(); o = ogg('Barra', me, ferro.m); o.location = (i * .40, 0, -.03)
mb, W = m_brace(); forme = carboni(); r = random.Random(9)
for me in forme: me.materials.append(mb)
for i in range(430):
    o = bpy.data.objects.new('Carbone', forme[i % 6]); COL.objects.link(o); s = r.uniform(.24, .52); o.scale = (s, s, s); o.location = (r.uniform(-6.5, 6.5), r.uniform(-4, 8), -1.62 + r.uniform(-.32, .24)); o.rotation_euler = [r.uniform(0, 6.28) for _ in range(3)]
me = bpy.data.meshes.new('Fondo'); me.from_pydata([(-9, -7, -2.1), (9, -7, -2.1), (9, 11, -2.1), (-9, 11, -2.1)], [], [(0, 1, 2, 3)]); ogg('Fondo', me, semplice('Cenere', (.010, .008, .007), 1.))
fa = semplice('Favilla', (0, 0, 0), 1, Emission_Color=(1, .30, .05, 1), Emission_Strength=30.); fav = []
for i in range(34):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r.uniform(.007, .017)); me = bpy.data.meshes.new('Favilla'); bm.to_mesh(me); bm.free(); o = ogg('Favilla', me, fa); fav.append((o, r.uniform(-3.4, 3.4), r.uniform(-.8, 4.2), r.random(), r.choice([1, 1, 2]), r.uniform(0, 6)))
fase('brace')
def luce(nome, loc, verso, e, col, dim):
    d = bpy.data.lights.new(nome, 'AREA'); d.energy = e; d.color = col; d.size = dim; o = bpy.data.objects.new(nome, d); COL.objects.link(o); o.location = loc; o.rotation_euler = (Vector(verso) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); return d
luce('Chiave', (-3.2, 4.6, 4.4), (0, 0, .3), 400, (1, .90, .78), 2.2); luce('Taglio', (4.6, 2.6, 2.6), (0, 0, .3), 210, (1, .70, .44), 1.6); luce('Fronte', (.5, -5.5, 4.0), (0, 0, .2), 300, (1, .84, .68), 2.6)
fuoco = luce('Fuoco', (0, .6, -1.15), (0, .6, 2), 80, (1, .30, .06), 5.)
S.world = bpy.data.worlds.new('W'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[0].default_value = (.010, .007, .006, 1)
cd = bpy.data.cameras.new('C'); cam = bpy.data.objects.new('C', cd); COL.objects.link(cam); S.camera = cam; cd.lens = 50; cd.dof.use_dof = True; cd.dof.aperture_fstop = .55
CEN = {'tomahawk': (.12, .0, .32), 'fiorentina': (-.1, 0, .3), 'picanha': (0, .02, .32), 'costine': (0, -.08, .2)}.get(a.taglio, (0, 0, .3)); R = {'tomahawk': 6.5, 'costine': 6.0}.get(a.taglio, 5.5)
def tempo(u):                                                       # u in [0,1): tutto torna al punto di partenza
    w = 2 * math.pi * u; az = -math.pi / 2 + .20 * math.sin(w); el = .60 + .07 * math.cos(w); c = Vector(CEN); p = c + Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el))) * R
    cam.location = p; cam.rotation_euler = (c - p).to_track_quat('-Z', 'Y').to_euler(); cd.dof.focus_distance = (p - c).length - .45
    W.default_value = .55 * math.sin(w) + .16 * math.sin(3 * w + 1); fuoco.energy = 80 * (1 + .10 * math.sin(2 * w) + .07 * math.sin(5 * w + 2))
    for o, x, y, f, v, ph in fav: t = (u * v + f) % 1; o.location = (x + .30 * math.sin(t * 5 + ph), y + .2 * math.cos(t * 4 + ph), -1.4 + 5.2 * t); o.scale = (max(.05, 1 - t) * 1.0,) * 3
S.render.engine = 'CYCLES'; cy = S.cycles; cy.device = 'CPU'; cy.samples = a.spp; cy.use_adaptive_sampling = True; cy.adaptive_threshold = .04; cy.use_denoising = True; cy.denoiser = 'OPENIMAGEDENOISE'; cy.max_bounces = 5; cy.sample_clamp_indirect = 3; cy.caustics_reflective = cy.caustics_refractive = False
S.render.use_persistent_data = True; S.render.threads_mode = 'FIXED'; S.render.threads = 13; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.view_settings.exposure = .25
w, h = map(int, a.res.split('x')); S.render.resolution_x, S.render.resolution_y = w, h
for f in range(a.da, a.a):
    dst = os.path.abspath(a.out if a.modo == 'foto' else os.path.join(a.out, f'{f:03d}.png'))
    if a.modo == 'video' and os.path.exists(dst): continue
    t0 = time.time(); tempo(f / a.fotogrammi); S.render.image_settings.file_format = 'PNG'; S.render.filepath = dst; bpy.ops.render.render(write_still=True); print('FATTO', a.taglio, f, round(time.time() - t0, 1), 's', flush=True)

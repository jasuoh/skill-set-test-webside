"""Path-traced plates for the ATELIER KRON site (Blender Cycles, `pip install bpy`).

    python scenes.py OUT_DIR SCALE SAMPLES [scene[:pass] ...]

Each scene is rendered once per light source and saved as linear EXR.
Light is additive, so the browser (or grade.py) can mix the passes freely.
"""
import bpy, math, random, sys, os
from math import pi, sin, cos, radians
from mathutils import Vector

ON = {}      # group name -> [(material node input, strength)]
LAMPS = {}   # group name -> [light data, energy]


# ---------- helpers ----------
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ON.clear(); LAMPS.clear()
    random.seed(7)
    w = bpy.data.worlds.new('w'); bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[1].default_value = 0


def mat(col, rough=.6, metal=0, trans=0, ior=1.45, bump=0, scale=6, emit=None, strength=0, mottled=0, sss=0, aniso=0, seen=2.2):
    m = bpy.data.materials.new('m'); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Transmission Weight'].default_value = trans
    b.inputs['IOR'].default_value = ior
    b.inputs['Anisotropic'].default_value = aniso
    if sss:
        b.inputs['Subsurface Weight'].default_value = sss
        b.inputs['Subsurface Radius'].default_value = (.06, .05, .04)
    if bump or mottled:
        co = nt.nodes.new('ShaderNodeTexCoord')
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 9
        n.inputs['Roughness'].default_value = .62
        nt.links.new(co.outputs['Object'], n.inputs['Vector'])
        if bump:
            bp = nt.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump
            bp.inputs['Distance'].default_value = .02
            nt.links.new(n.outputs['Fac'], bp.inputs['Height'])
            nt.links.new(bp.outputs['Normal'], b.inputs['Normal'])
        if mottled:
            r = nt.nodes.new('ShaderNodeValToRGB')
            r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .72
            r.color_ramp.elements[0].color = (*[c * (1 - mottled) for c in col], 1)
            r.color_ramp.elements[1].color = (*[min(1, c * (1 + mottled)) for c in col], 1)
            nt.links.new(n.outputs['Fac'], r.inputs['Fac'])
            nt.links.new(r.outputs['Color'], b.inputs['Base Color'])
    if emit:
        b.inputs['Emission Color'].default_value = (1, 1, 1, 1)
        # A real opal lamp is far brighter than film can hold. Dim it for camera rays only,
        # and let it fall off toward the edge, so the rod keeps its form while the room is fully lit.
        N = nt.nodes.new
        v, lp, lw, mr, sub = N('ShaderNodeValue'), N('ShaderNodeLightPath'), N('ShaderNodeLayerWeight'), N('ShaderNodeMix'), N('ShaderNodeMath')
        cam, out = N('ShaderNodeMath'), N('ShaderNodeMath')
        lw.inputs['Blend'].default_value = .35
        sub.operation = 'MULTIPLY_ADD'; sub.inputs[1].default_value = -.75; sub.inputs[2].default_value = 1
        nt.links.new(lw.outputs['Facing'], sub.inputs[0])
        cam.operation = 'MULTIPLY'; cam.inputs[1].default_value = seen / max(strength, 1e-6)
        nt.links.new(sub.outputs[0], cam.inputs[0])
        mr.inputs[2].default_value = 1
        nt.links.new(lp.outputs['Is Camera Ray'], mr.inputs[0]); nt.links.new(cam.outputs[0], mr.inputs[3])
        out.operation = 'MULTIPLY'; nt.links.new(mr.outputs[0], out.inputs[0]); nt.links.new(v.outputs[0], out.inputs[1])
        nt.links.new(out.outputs[0], b.inputs['Emission Strength'])
        ON.setdefault(emit, []).append((v.outputs[0], strength))
    return m


def mesh(name, verts, faces, m, smooth=True):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    o.data.materials.append(m)
    if smooth:
        for p in me.polygons: p.use_smooth = True
    return o


def box(x0, x1, y0, y1, z0, z1, m, bevel=0):
    v = [(x, y, z) for x in (x0, x1) for y in (y0, y1) for z in (z0, z1)]
    f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    o = mesh('box', v, f, m, False)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = 3
    return o


def lathe(profile, m, at=(0, 0, 0), n=96, solid=0, rot=(0, 0, 0)):
    v = [(r * cos(2 * pi * i / n), r * sin(2 * pi * i / n), z) for r, z in profile for i in range(n)]
    f = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i)
         for j in range(len(profile) - 1) for i in range(n)]
    o = mesh('lathe', v, f, m); o.location = at; o.rotation_euler = rot
    if solid:
        s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = solid; s.offset = 0
    return o


def tube(pts, r, m):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'
    c.bevel_depth = r; c.bevel_resolution = 6; c.use_fill_caps = True
    s = c.splines.new('POLY'); s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    o = bpy.data.objects.new('t', c); bpy.context.collection.objects.link(o)
    o.data.materials.append(m); return o


def rod(x, y, z0, z1, r, m, n=20):
    e = r * .35
    return lathe([(.0001, z0), (r - e, z0), (r, z0 + e), (r, z1 - e), (r - e, z1), (.0001, z1)], m, (x, y, 0), n)


def lamp(group, kind, loc, target, energy, size=1, col=(1, 1, 1), size_y=None):
    d = bpy.data.lights.new('l', kind); d.color = col
    if kind == 'AREA':
        d.size = size
        if size_y: d.shape = 'RECTANGLE'; d.size_y = size_y
    if kind == 'SUN': d.angle = size
    if kind == 'POINT': d.shadow_soft_size = size
    o = bpy.data.objects.new('l', d); bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    o.visible_camera = False
    LAMPS.setdefault(group, []).append((d, energy))


def camera(loc, target, lens, w, h, shift=(0, 0), fstop=0):
    d = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', d)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    d.lens = lens; d.shift_x, d.shift_y = shift
    if fstop:
        d.dof.use_dof = True; d.dof.aperture_fstop = fstop
        d.dof.focus_distance = (Vector(target) - Vector(loc)).length
    s = bpy.context.scene; s.camera = o
    s.render.resolution_x, s.render.resolution_y = w, h


def bronze(rough=.32): return mat((.42, .235, .105), rough, 1, bump=.05, scale=30, mottled=.22)
def opal(group, strength, seen=2.2, body=(.86, .85, .82)): return mat(body, .35, emit=group, strength=strength, seen=seen)
def wall(col, bump=.35, mottled=.09): return mat(col, .92, bump=bump, scale=2.6, mottled=mottled)


CHALK, PATINA, SHELL, SLATE = (.60, .63, .61), (.045, .128, .125), (.60, .43, .37), (.09, .13, .15)


def room(m, floor, w=9, back=4, h=6, front=-9):
    box(-w, w, back, back + .3, -.1, h, m)
    box(-w - .3, -w, front, back, -.1, h, m)
    box(w, w + .3, front, back, -.1, h, m)
    box(-w, w, front, back, -.2, 0, floor)
    box(-w, w, front, back, h, h + .2, m)


# ---------- scenes: build() returns list of light groups ----------
def hero(tall=False):
    """Crown of 54 opal rods in a patina-green hall, six switchable arcs."""
    if tall: camera((0, -10.4, 1.5), (0, 0, 2.28), 48, 1080, 1920, shift=(0, .02))
    else: camera((0, -8.0, 1.4), (0, 0, 2.12), 30, 1920, 1080, shift=(-.13, .0))
    g = wall(PATINA, .3, .16)
    floor = mat((.07, .10, .09), .17, bump=.06, scale=1.6, mottled=.25)
    # back wall with a tall doorway for human scale
    # portrait: the doorway moves in so it still gives scale beside the crown
    (dx0, dx1), dh, W, H, B = (-2.2, -1.15) if tall else (-4.6, -3.55), 2.35, 7.2, 6.6, 3.6
    box(-W, dx0, B, B + .5, 0, H, g); box(dx1, W, B, B + .5, 0, H, g); box(dx0, dx1, B, B + .5, dh, H, g)
    box(-W, W, B + 4, B + 4.2, 0, H, wall(CHALK))
    box(-W - .3, -W, -11, B + 4, 0, H, g); box(W, W + .3, -11, B + 4, 0, H, g)
    box(-W, W, -11, B + 4, -.2, 0, floor); box(-W, W, -11, B + .5, H, H + .2, g)
    br = bronze(.28); R = 1.95
    glass = [opal(f'arc{i}', 15, 1.5, (.16, .16, .155)) for i in range(6)]
    n = 54
    for i in range(n):
        a = 2 * pi * (i + .5) / n
        x, y = R * cos(a), R * sin(a)
        crest = abs(sin(a * 5.5)) ** .7
        z0 = 1.25 + .28 * (1 - crest); z1 = 2.55 + .95 * crest
        rod(x, y, z0, z1, .034, glass[int(i / n * 6)])
        rod(x, y, z1, z1 + .09, .038, br); rod(x, y, z0 - .06, z0, .038, br)
    for z, r in ((2.42, .022), (1.72, .016)):
        ring = [((R - .055) * cos(2 * pi * i / 160), (R - .055) * sin(2 * pi * i / 160), z) for i in range(161)]
        tube(ring, r, br)
    for k in range(3):
        a = 2 * pi * k / 3 + .5
        tube([((R - .055) * cos(a), (R - .055) * sin(a), 2.42), (0, 0, H)], .006, br)
    lamp('day', 'AREA', ((dx0 + dx1) / 2, B + 2.2, 4.6), ((dx0 + dx1) / 2, B + 1, 0), 420, 2.4, (.80, .92, 1))
    lamp('day', 'AREA', (2, -8, 6.2), (0, 0, 2), 210, 5, (.78, .90, 1))
    return [f'arc{i}' for i in range(6)] + ['day']


def hero_tall(): return hero(True)


def saeule():
    """Column of stacked alabaster discs."""
    camera((.5, -4.6, 1.25), (0, 0, 1.3), 46, 1200, 1600)
    room(wall(CHALK), mat((.36, .37, .35), .4, bump=.1, scale=3, mottled=.12), back=1.0)
    al = opal('lit', 0); br = bronze()
    z = .16; lathe([(.0001, 0), (.40, 0), (.40, .15), (.0001, .15)], br)
    core = opal('lit', 13)
    rod(0, 0, .16, 2.36, .06, core)
    st = mat((.90, .84, .74), .5, trans=.12, sss=.6, bump=.12, scale=9, mottled=.13)
    for i in range(13):
        t = i / 12; r = .30 + .13 * sin(t * pi * 2.7 + .4); h = .142
        lathe([(.10, z), (r - .025, z), (r, z + .025), (r, z + h - .025), (r - .025, z + h), (.10, z + h)], st, (.012 * sin(i * 9), 0, 0))
        z += h + .034
    lathe([(.0001, z), (.13, z), (.13, z + .03), (.0001, z + .03)], br)
    lamp('day', 'AREA', (-4.5, -2.5, 3.6), (0, .6, 1.2), 270, 1.6, (.88, .95, 1))
    return ['lit', 'day']


def falte():
    """Pleated bronze screen, light escaping along each fold."""
    camera((-1.5, -5.4, 1.5), (.1, 0, 1.33), 35, 1760, 1100)
    room(wall(PATINA, .3, .15), mat((.10, .13, .12), .2, bump=.07, scale=2, mottled=.2), back=.75)
    br = bronze(.36); n = 13; p = .37; H = 2.55
    for i in range(n):
        x = (i - n / 2) * p
        for (x0, y0, x1, y1) in ((x, 0, x + p * .74, -.30), (x + p * .74, -.30, x + p * .96, -.02)):
            o = mesh('f', [(x0, y0, .05), (x1, y1, .05), (x1, y1, H), (x0, y0, H)], [(0, 1, 2, 3)], br, False)
            s = o.modifiers.new('s', 'SOLIDIFY'); s.thickness = .008
        rod(x + p * .985, .07, .08, H - .03, .012, opal('lit', 75), 12)
    lamp('day', 'AREA', (4.5, -5, 4.6), (0, 0, 1), 420, 2.2, (.84, .94, 1))
    return ['lit', 'day']


def mond():
    """Leaning disc that hides its own light source."""
    camera((.6, -5.2, 1.2), (.14, 0, 1.12), 47, 1400, 1400)
    room(wall(SHELL, .3, .07), mat((.40, .30, .26), .38, bump=.09, scale=2.4, mottled=.14), back=.62)
    tilt = radians(-13); br = mat((.30, .20, .13), .33, 1, bump=.05, scale=16, mottled=.35)
    R = 1.02; c = (0, .28, R * cos(tilt) + .012)
    e = (pi / 2 + tilt, 0, 0)
    lathe([(.0001, 0), (R - .03, 0), (R - .012, 0), (R - .003, .003), (R, .012), (R, .03), (R - .003, .039), (R - .012, .042), (R - .03, .042), (.0001, .042)], br, c, 180, rot=e)
    ring = lathe([(R - .13, -.05), (R - .10, -.05), (R - .10, -.07), (R - .13, -.07), (R - .13, -.05)], opal('lit', 34), c, 180, rot=e)
    # small companion disc, off axis
    r = .30; lathe([(.0001, 0), (r - .02, 0), (r - .006, 0), (r, .006), (r, .024), (r - .006, .03), (r - .02, .03), (.0001, .03)], mat((.80, .78, .73), .3, bump=.05), (1.12, .06, r + .005), 120, rot=(pi / 2 - .16, 0, .12))
    lamp('day', 'AREA', (-4.6, -4, 3.5), (0, 0, 1), 330, 1.3, (.92, .96, 1))
    return ['lit', 'day']


def halm():
    """Leaning bronze stems with lit tips."""
    camera((0, -5.6, 1.3), (0, 0, 1.48), 43, 1200, 1700)
    room(wall(SLATE, .3, .14), mat((.12, .15, .16), .24, bump=.08, scale=2, mottled=.2), back=1.35)
    br = bronze(.25); tip = opal('lit', 46)
    for i in range(23):
        a = random.uniform(0, 2 * pi); r = .10 + .24 * random.random()
        L = 1.75 + 1.35 * random.random(); lean = .10 + .21 * random.random()
        b = Vector((r * cos(a), r * sin(a) * .7, .06)); d = Vector((cos(a) * lean, sin(a) * lean * .6, 1))
        pts = [b + d * (L * t) + Vector((cos(a), sin(a) * .5, 0)) * (.16 * (t ** 2.6)) for t in [k / 24 for k in range(25)]]
        tube([tuple(q) for q in pts[:21]], .0075, br); tube([tuple(q) for q in pts[20:]], .0125, tip)
    lathe([(.0001, 0), (.44, 0), (.46, .02), (.46, .055), (.44, .075), (.0001, .075)], br)
    lamp('day', 'AREA', (4.2, -3.8, 4.4), (0, 0, 1.3), 420, 1.6, (.82, .93, 1))
    return ['lit', 'day']


def tor():
    """Seven receding gates, walk-through scale."""
    camera((.95, -6.4, 1.5), (-.05, 0, 1.45), 30, 1760, 1174)
    room(wall(CHALK, .3, .08), mat((.33, .35, .34), .16, bump=.05, scale=2, mottled=.14), back=6.6, h=5)
    br = mat((.36, .21, .10), .38, 1, bump=.04, scale=20, mottled=.2)
    for i in range(7):
        y = -1.4 + i * .95; w = 1.28 - i * .03; h = 1.62; d = .17; t = .055
        prof = [(-w, 0), *[(-w * cos(a), h + w * sin(a)) for a in [pi * k / 60 for k in range(61)]], (w, 0)]
        v = []; f = []
        for (x, z) in prof:
            L = math.hypot(x, max(z - h, 0)) or 1
            nx, nz = (x / L, (z - h) / L) if z > h else (math.copysign(1, x), 0)
            v += [(x, y, z), (x + nx * t, y, z + nz * t), (x + nx * t, y + d, z + nz * t), (x, y + d, z)]
        for j in range(len(prof) - 1):
            for k in range(4): f.append((j * 4 + k, j * 4 + (k + 1) % 4, j * 4 + 4 + (k + 1) % 4, j * 4 + 4 + k))
        mesh('gate', v, f, br, False)
        tube([(x * .992, y + d * .5, z if z <= h else h + (z - h) * .992) for x, z in prof], .0105, opal('lit', 26 ))
    lamp('day', 'AREA', (-5.5, -3.5, 4.6), (0, 1, 1), 520, 2, (.86, .94, 1))
    lamp('day', 'AREA', (4, 5.5, 4.7), (0, 4, 0), 160, 2, (.86, .94, 1))
    return ['lit', 'day']


def lot():
    """Blown globes on plumb lines."""
    camera((0, -6.6, 2.0), (0, 0, 2.0), 40, 1200, 1500)
    room(wall(CHALK, .32, .1), mat((.36, .37, .35), .35, bump=.1, scale=3, mottled=.12), back=1.6, h=6)
    br = bronze(); smoke = mat((.62, .50, .34), .03, trans=1, ior=1.12)
    for x, y, z, r, lit in ((-.62, .1, 1.18, .30, 1), (.40, -.35, .86, .23, 0), (.02, .5, 2.16, .42, 0), (.86, .2, 1.78, .19, 1), (-.98, .5, 2.72, .20, 1), (.55, .2, 3.0, .27, 1), (-.30, -.4, 3.12, .15, 0)):
        prof = [(max(r * sin(pi * k / 48), .0001), r * cos(pi * k / 48)) for k in range(49)]
        if lit: lathe(prof, opal('lit', 9), (x, y, z), 72)
        else:
            lathe(prof, smoke, (x, y, z), 96, solid=.008)
            lathe([(max(.045 * sin(pi * k / 24), .0001), .045 * cos(pi * k / 24)) for k in range(25)], opal('lit', 70), (x, y, z), 40)
            tube([(x, y, z + .045), (x, y, z + r)], .005, br)
        rod(x, y, z + r - .01, z + r + .09, .026, br); tube([(x, y, z + r + .08), (x, y, 6)], .0035, br)
    lamp('day', 'AREA', (4.6, -3.6, 4.8), (0, .4, 1.8), 430, 1.6, (.88, .95, 1))
    return ['lit', 'day']


# azimuth and elevation in degrees: the window patch crosses the wall from left to right
SUNS = {'sun1': (40, 25.5), 'sun2': (45, 22), 'sun3': (50, 18.5), 'sun4': (54, 15.5), 'sun5': (58.5, 12), 'sun6': (63, 8.5)}


def _kelch(material):
    """Totem of tilted shades beside a tall window. Rendered in bronze and in glass."""
    camera((-.1, -4.9, 1.2), (-.1, 0, 1.12), 41, 1760, 1100, shift=(-.13, 0))
    w = wall(CHALK, .3, .06); back = 1.0; X = -3.7
    box(-7, 7, back, back + .3, 0, 5, w); box(-7, 7, -9, back, 5, 5.2, w); box(7, 7.3, -9, back, 0, 5, w)
    box(-7, 7, -9, back, -.2, 0, mat((.40, .41, .39), .36, bump=.1, scale=3, mottled=.12))
    for a, b in ((-9, -3.3), (-2.13, -2.0), (-.83, back)): box(X - .2, X, a, b, 0, 5, w)
    box(X - .2, X, -9, back, 0, .5, w); box(X - .2, X, -9, back, 3.7, 5, w)
    box(X - .13, X - .08, -3.3, -.83, 2.2, 2.25, w)
    br = bronze(.26)
    m = mat((.42, .235, .105), .27, 1, bump=.04, scale=24, mottled=.18) if material == 'bronze' else mat((.90, .60, .30), .05, trans=1, ior=1.3)
    th = .009 if material == 'bronze' else .012
    lathe([(.0001, 0), (.27, 0), (.283, .004), (.29, .014), (.29, .03), (.283, .04), (.27, .044), (.0001, .044)], br, n=140)
    rod(0, 0, .04, 2.12, .011, br)
    # radius, height, z of rim, tilt in degrees, tilt direction
    for r, h, z, t, d in ((.47, .30, .42, 5, .4), (.31, .22, .80, -7, 1.2), (.56, .33, 1.05, 6, 2.4), (.24, .19, 1.49, -9, .3), (.36, .25, 1.74, 8, 1.7)):
        pr = [(max(.014, r * cos(k / 44 * pi / 2) ** .62), h * sin(k / 44 * pi / 2) ** 1.15) for k in range(45)]
        lathe(pr, m, (0, 0, z), 170, solid=th, rot=(radians(t) * cos(d), radians(t) * sin(d), 0))
        rod(0, 0, z + .03, z + h * .72, .036, opal('lamp', 24, 3))
    for g, (az, el) in SUNS.items():
        a, e = radians(az), radians(el)
        d = Vector((sin(a) * cos(e), cos(a) * cos(e), -sin(e)))
        lamp(g, 'SUN', tuple(-d * 12), (0, 0, 0), 5.2, .022)
    lamp('sky', 'AREA', (X - .7, -2, 2.4), (0, -1, 1.2), 330, 2.6, (1, 1, 1), 3)
    return ['lamp', 'sky', *SUNS]


def look(loc, target, lens, w, h, fstop=0):
    """Replaces the scene camera."""
    bpy.data.objects.remove(bpy.context.scene.camera); camera(loc, target, lens, w, h, fstop=fstop)


WALK = 72


def walk(t=0):
    """Through the seven gates of Tor toward Mond on the end wall. t runs from 0 to 1."""
    tor()
    R = .92; e = (pi / 2, 0, 0); c = (0, 6.42, 1.5)
    lathe([(.0001, 0), (R - .03, 0), (R - .012, 0), (R - .003, .003), (R, .012), (R, .03), (R - .003, .039), (R - .012, .042), (.0001, .042)],
          mat((.30, .20, .13), .33, 1, bump=.05, scale=16, mottled=.35), c, 180, rot=e)
    lathe([(R - .13, -.05), (R - .10, -.05), (R - .10, -.07), (R - .13, -.07), (R - .13, -.05)], opal('lit', 40), c, 180, rot=e)
    u = t * t * (3 - 2 * t)
    x = 1.35 * (1 - u) ** 2.2; y = -6.9 + 9.6 * t
    look((x, y, 1.5), (0, 6.4, 1.5 - .04 * (1 - u)), 27, 1600, 900)
    return ['lit', 'day']


def saeule_detail():
    g = saeule(); look((.95, -1.55, 1.62), (.05, 0, 1.36), 62, 1500, 1000, 2.8); return g


def halm_detail():
    g = halm(); look((.55, -2.1, 2.05), (.12, 0, 2.22), 60, 1200, 1500, 2.0); return g


def kelch_detail():
    g = _kelch('bronze'); look((.75, -1.75, 1.12), (.12, 0, 1.24), 52, 1600, 1000, 4); return g


def bronze_kelch(): return _kelch('bronze')
def glass_kelch(): return _kelch('glass')


SCENES = {f.__name__: f for f in (hero, hero_tall, saeule, falte, mond, halm, tor, lot, bronze_kelch, glass_kelch, saeule_detail, halm_detail, kelch_detail)}


def setup(scale, spp, heavy):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles
    s.render.threads_mode = 'FIXED'; s.render.threads = os.cpu_count()
    c.device = 'CPU'; c.samples = spp; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'
    c.use_adaptive_sampling = True; c.adaptive_threshold = .03
    c.max_bounces = 10 if heavy else 5; c.transmission_bounces = 10 if heavy else 4; c.sample_clamp_indirect = 8
    c.blur_glossy = .6; c.caustics_refractive = True
    s.render.resolution_percentage = round(scale * 100)
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'


def light(weights):
    for k, L in ON.items():
        for inp, st in L: inp.default_value = st * weights.get(k, 0)
    for k, L in LAMPS.items():
        for d, en in L: d.energy = en * weights.get(k, 0)


def tint(kelvins):
    """Colours the lights themselves, for frames that are rendered as one finished mix."""
    from lightmix import kelvin
    for k, L in LAMPS.items():
        for d, _ in L: d.color = [a * float(b) for a, b in zip(d.color, kelvin(kelvins[k]))]
    for k, L in ON.items():
        for inp, _ in L:
            c = next(n for n in inp.id_data.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Emission Color']; c.default_value = [*(a * float(b) for a, b in zip(c.default_value[:3], kelvin(kelvins[k]))), 1]


def shoot(path):
    if os.path.exists(path): return            # a stopped queue picks up where it left off
    bpy.context.scene.render.filepath = path + '.part.exr'
    bpy.ops.render.render(write_still=True); os.replace(path + '.part.exr', path); print('DONE', os.path.basename(path), flush=True)


if __name__ == '__main__':
    out, scale, spp = sys.argv[1], float(sys.argv[2]), int(sys.argv[3])
    os.makedirs(out, exist_ok=True)
    for want in sys.argv[4:] or [*SCENES, 'walk']:
        name, _, only = want.partition(':')
        if name == 'walk':                     # one finished light mix per frame, colour comes later in grade.py
            step = int(only or 1)
            for f in range(0, WALK, step):
                p = f'{out}/walk{f:02d}.mix.exr'
                if os.path.exists(p): continue
                reset(); walk(f / (WALK - 1)); setup(scale, spp, False); light({'lit': 1, 'day': .22}); tint({'lit': 3500, 'day': 7600}); shoot(p)
            continue
        reset(); groups = SCENES[name](); setup(scale, spp, name in ('glass_kelch', 'lot'))
        for g in groups:
            if only and g != only: continue
            light({g: 1}); shoot(f'{out}/{name}.{g}.exr')

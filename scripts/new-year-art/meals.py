# The meals a guest can bring, modelled for pot.py.
import bpy, math, random
from mathutils import Vector, noise
def cook(what, g):
    S, mat, lathe = g['S'], g['mat'], g['lathe']; R = random.Random(7)
    def stuff(name, a, b, rough=.45, sss=0., coat=0., scale=6., bump=.3, lo=.35, hi=.65):
        m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes; L = m.node_tree.links; p = n['Principled BSDF']
        c = n.new('ShaderNodeTexCoord'); t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 9; t.inputs['Roughness'].default_value = .65
        r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (*a, 1); r.color_ramp.elements[1].color = (*b, 1); r.color_ramp.elements[0].position = lo; r.color_ramp.elements[1].position = hi
        L.new(c.outputs['Object'], t.inputs['Vector']); L.new(t.outputs[0], r.inputs[0]); L.new(r.outputs[0], p.inputs['Base Color'])
        q = n.new('ShaderNodeBump'); q.inputs['Strength'].default_value = bump; q.inputs['Distance'].default_value = .02; L.new(t.outputs[0], q.inputs['Height']); L.new(q.outputs[0], p.inputs['Normal'])
        p.inputs['Roughness'].default_value = rough; p.inputs['Subsurface Weight'].default_value = sss; p.inputs['Subsurface Radius'].default_value = (.08, .05, .03); p.inputs['Coat Weight'].default_value = coat; p.inputs['Coat Roughness'].default_value = .12
        return m
    def mesh(name, V, F, m, at=(0, 0, 0), turn=(0, 0, 0), sub=0):
        me = bpy.data.meshes.new(name); me.from_pydata(V, [], F); me.materials.append(m); o = bpy.data.objects.new(name, me); S.collection.objects.link(o); o.location = at; o.rotation_euler = turn
        for f in me.polygons: f.use_smooth = True
        if sub: s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = sub
        return o
    def lump(m, at, size, rough=.25, turn=0, freq=3., boxy=1.):
        """A piece of something: a ball pushed about by noise. boxy < 1 squares it off."""
        V = []; F = []; N, K = 28, 18; seed = Vector((R.random() * 50, R.random() * 50, 0))
        for j in range(K + 1):
            for i in range(N):
                a, b = i / N * math.tau, j / K * math.pi
                d = Vector((math.sin(b) * math.cos(a), math.sin(b) * math.sin(a), math.cos(b)))
                d = Vector([math.copysign(abs(v) ** boxy, v) for v in d])
                k = 1 + rough * noise.fractal(d * freq * .5 + seed, .7, 2.1, 4)
                V.append((d.x * size[0] * k, d.y * size[1] * k, d.z * size[2] * k))
        for j in range(K):
            for i in range(N): q = (i + 1) % N; F.append((j * N + i, (j + 1) * N + i, (j + 1) * N + q, j * N + q))
        return mesh('lump', V, F, m, at, (0, 0, turn), 1)
    def line(pts, r, m, flat=1.):
        cu = bpy.data.curves.new('l', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 4; cu.use_fill_caps = True; s = cu.splines.new('NURBS'); s.points.add(len(pts) - 1); s.use_endpoint_u = True; s.order_u = 4
        for q, p in zip(s.points, pts): q.co = (*p, 1)
        cu.materials.append(m); o = bpy.data.objects.new('l', cu); S.collection.objects.link(o); return o
    def top(x, y):
        dg = bpy.context.evaluated_depsgraph_get(); hit, loc, nor, *_ = S.ray_cast(dg, Vector((x, y, 3)), Vector((0, 0, -1))); return (loc.z, nor) if hit else (.05, Vector((0, 0, 1)))
    green = stuff('herb', (.03, .12, .015), (.12, .3, .04), .5, .2)
    def herbs(n, r, size=.028):
        bpy.context.view_layer.update(); spots = []
        for _ in range(n): a, d = R.random() * math.tau, math.sqrt(R.random()) * r; x, y = d * math.cos(a), d * math.sin(a); spots.append((x, y, *top(x, y)))
        for x, y, z, nor in spots:
            w, l = size * R.uniform(.3, .6), size * R.uniform(.7, 1.3)
            o = mesh('h', [(-l, 0, 0), (0, -w, .006), (l, 0, .002), (0, w, .006)], [(0, 1, 2, 3)], green, (x, y, z + .008)); q = nor.to_track_quat('Z', 'Y'); q.rotate(o.rotation_euler); o.rotation_euler = q.to_euler(); o.rotation_euler.rotate_axis('Z', R.random() * 6)
    k = {'manti': 0, 'kabob': 1, 'lagmon': 3, 'holva': 2}[what]
    deep = .06 if what == 'lagmon' else 0
    lathe('plate', [(0, -deep), (.5, -deep), (.55, .01), (.75, .04), (.99, .14), (1, .155), (.985, .165), (.96, .16), (.74, .075), (.62, .045), (.5, .04 - deep), (.25, .035 - deep), (0, .035 - deep)], mat(f'plate{k}', 1.02))
    meat = lambda: stuff('meat', (.012, .005, .003), (.36, .12, .045), .5, 0, .18, 17, 1., .36, .6)
    if what == 'manti':
        dough = stuff('dough', (.74, .56, .36), (.86, .74, .54), .38, .45, .35, 3.5, .12)
        for i in range(7):
            a = i / 6 * math.tau + .3; x, y = (0, 0) if i == 6 else (.43 * math.cos(a), .43 * math.sin(a)); s = .225 * R.uniform(.95, 1.05); f = R.random() * 6; N, K = 120, 26; V = [(0, 0, s * .74)]; F = []
            for j in range(1, K + 1):
                u = j / K
                for q in range(N):
                    b = q / N * math.tau; fold = abs(math.sin(5.5 * b + f + 2.6 * u)) ** .6
                    z = .78 * (1 - u ** 2.6) ** .55 - .17 * math.exp(-((u - .2) / .1) ** 2) + .2 * (fold - .55) * math.exp(-((u - .42) / .27) ** 2)
                    r = s * u * (1 + .05 * fold * u + .05 * math.sin(2 * b + f)); V.append((r * math.cos(b), r * math.sin(b), max(0, z) * s))
            F += [(0, 1 + q, 1 + (q + 1) % N) for q in range(N)]
            for j in range(K - 1):
                for q in range(N): p = (q + 1) % N; F.append((1 + j * N + q, 1 + (j + 1) * N + q, 1 + (j + 1) * N + p, 1 + j * N + p))
            mesh('manti', V, F, dough, (x, y, .045))
        herbs(70, .6)
    if what == 'kabob':
        steel = bpy.data.materials.new('steel'); steel.use_nodes = True; p = steel.node_tree.nodes['Principled BSDF']; p.inputs['Metallic'].default_value = 1; p.inputs['Base Color'].default_value = (.6, .58, .55, 1); p.inputs['Roughness'].default_value = .3
        fat = stuff('fat', (.1, .035, .01), (.78, .5, .22), .35, .3, .5, 13, .7, .3, .5); onion = stuff('onion', (.62, .4, .5), (.88, .84, .78), .3, .4, .4, 3, .1); m = meat(); t = math.radians(32); ux, uy = math.cos(t), math.sin(t)
        for i in range(9):
            a, d = R.random() * 6.28, R.uniform(.38, .6); x, y = d * math.cos(a), d * math.sin(a); r = R.uniform(.07, .13)
            line([(x + r * math.cos(b * .7), y + r * math.sin(b * .7), .07 + .02 * math.sin(b + i)) for b in range(9)], .011, onion)
        for row in (-1, 0, 1):
            ox, oy = -uy * row * .3, ux * row * .3
            line([(ox + ux * v, oy + uy * v, .15) for v in (-.84, -.3, .3, .78)], .013, steel)
            for i in range(5):
                v = (i - 2) * .235 + R.uniform(-.01, .01); f = (i + row) % 4 == 1; q = .8 if f else 1
                lump(fat if f else m, (ox + ux * v, oy + uy * v, .15), (.112 * q, .13 * q, .105 * q), .34, t + R.uniform(-.2, .2), 3.4, .72)
        herbs(45, .62)
    if what == 'lagmon':
        broth = stuff('broth', (.2, .018, .004), (.5, .08, .012), .08, 0, 1, 7, .15); mesh('broth', [(.64 * math.cos(i / 64 * math.tau), .64 * math.sin(i / 64 * math.tau), .06) for i in range(64)], [tuple(range(64))], broth)
        noodle = stuff('noodle', (.7, .33, .09), (.88, .62, .3), .28, .35, .7, 4, .08); m = meat(); red = stuff('red', (.42, .012, .006), (.62, .04, .01), .25, .2, .7, 3, .1); leaf = stuff('pepper', (.05, .18, .015), (.16, .34, .04), .25, .2, .7, 3, .1)
        for i in range(62):
            cx, cy = R.gauss(0, .07), R.gauss(0, .07); r = R.uniform(.1, .43); a = R.random() * 6.28; way = R.choice((1, 1, 1, -1)); pts = []
            for j in range(12): b = a + way * j * .42; q = r * (1 + .1 * math.sin(j * .9 + i)); x, y = cx + q * math.cos(b), cy + q * math.sin(b); d = math.hypot(x, y); pts.append((x, y, .07 + .17 * max(0, 1 - (d / .6) ** 2) * (i / 62) ** .5 + .018 * math.sin(j * 1.7 + i)))
            line(pts, .0215, noodle)
        bpy.context.view_layer.update()
        for i in range(26):
            a, d = R.random() * 6.28, math.sqrt(R.random()) * .33; x, y = d * math.cos(a), d * math.sin(a); z = top(x, y)[0]
            if i % 3 == 0: lump(m, (x, y, z + .025), (.07, .058, .05), .3, a, 3, .7)
            else:
                b = R.random() * 6.28; l = R.uniform(.05, .085); line([(x + l * math.cos(b) * v, y + l * math.sin(b) * v, z + .02 + .02 * (1 - v * v)) for v in (-1, -.3, .3, 1)], .02, red if i % 3 == 1 else leaf)
        herbs(40, .42)
    if what == 'holva':
        paste = stuff('holva', (.6, .4, .2), (.8, .62, .38), .75, .25, 0, 14, .6); nut = stuff('nut', (.1, .035, .012), (.42, .2, .08), .55, 0, .15, 5, .9); pist = stuff('pist', (.13, .2, .03), (.4, .46, .13), .55, .1, 0, 6, .4); t = math.radians(30); tops = []
        for i, (x, y) in enumerate([(-1, 0), (0, 0), (1, 0), (-.5, .98), (.5, .98), (-.5, -.98), (.5, -.98)]):
            x *= .345; y *= .345; X, Y = x * math.cos(t) - y * math.sin(t), x * math.sin(t) + y * math.cos(t); h = .085; w = .148
            o = mesh('piece', [(a * w, b * w, c * h) for c in (-1, 1) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], paste, (X, Y, .045 + h), (0, 0, t + R.uniform(-.09, .09)))
            for f in o.data.polygons: f.use_smooth = False
            b = o.modifiers.new('b', 'BEVEL'); b.width = .014; b.segments = 3
            lump(nut, (X + R.uniform(-.02, .02), Y + R.uniform(-.02, .02), .045 + 2 * h + .02), (.068, .055, .035), .75, R.random() * 6, 7)
            for _ in range(6): px, py = X + R.uniform(-.11, .11), Y + R.uniform(-.11, .11); lump(pist, (px, py, .045 + 2 * h + .008), (.022, .014, .012), .3, R.random() * 6)

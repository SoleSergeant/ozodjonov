# The bowl and the pot on /new-year, modelled and rendered with Blender: pip install bpy (needs its Python version), node pattern.cjs, then
#   python pot.py -- bowl 0 1 40 880    and    python pot.py -- pot 0 8 20    and    python pot.py -- manti 0 1 48 440 (kabob, lagmon, holva)
# Writes r_*.png and tip0.json (the end of the spout, for TIP in src/new-year/tea.ts) next to this file. photos.py turns them into the page pictures.
import bpy, sys, math, json
from mathutils import Vector
import os; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
args=sys.argv[sys.argv.index('--')+1:]; what,start,end=args[0],int(args[1]),int(args[2]); spp=int(args[3])
bpy.ops.wm.read_factory_settings(use_empty=True)
S=bpy.context.scene; S.render.engine='CYCLES'; S.cycles.samples=spp; S.cycles.use_denoising=True; S.render.film_transparent=True
S.render.threads_mode='FIXED'; S.render.threads=4; S.view_settings.view_transform='Standard'; S.view_settings.exposure=(.12 if what=='bowl' else -.45)
S.render.image_settings.file_format='PNG'; S.render.image_settings.color_mode='RGBA'
W=bpy.data.worlds.new('w'); S.world=W; W.use_nodes=True; bg=W.node_tree.nodes['Background']; bg.inputs[0].default_value=(1,.93,.85,1); bg.inputs[1].default_value=(.2 if what=='bowl' else .3)
def area(loc,size,power,col):
    l=bpy.data.lights.new('l','AREA'); l.shape='RECTANGLE'; l.size,l.size_y=size; l.energy=power; l.color=col
    o=bpy.data.objects.new('l',l); S.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector((0,0,.4))-Vector(loc)).to_track_quat('-Z','Y').to_euler(); return o
for dx in (-.62,.62): area((-3.6+dx*.7,3.6+dx*.7,(2.5 if what=='bowl' else 4.6)),(1.1,2.4),190,(1,.95,.88))   # a window with two panes
area((4,-3,3.5),(3,3),40,(1,.82,.62))
def mat(img,scale,bump=.012):
    m=bpy.data.materials.new(img); m.use_nodes=True; n=m.node_tree.nodes; L=m.node_tree.links; p=n['Principled BSDF']
    t=n.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(f'{HERE}/{img}.png')
    g=n.new('ShaderNodeTexCoord'); mp=n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(.5/scale,.5/scale,1); mp.inputs['Location'].default_value=(.5,.5,0)
    # the painter's hand: the lines wander a little and the glaze pools
    nz=n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value=5; mixv=n.new('ShaderNodeVectorMath'); mixv.operation='MULTIPLY_ADD'; mixv.inputs[1].default_value=(.018,.018,0)
    L.new(g.outputs['Object'],nz.inputs['Vector']); L.new(nz.outputs['Color'],mixv.inputs[0]); L.new(g.outputs['Object'],mixv.inputs[2]); L.new(mixv.outputs[0],mp.inputs[0]); L.new(mp.outputs[0],t.inputs[0])
    n2=n.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=9; n2.inputs['Detail'].default_value=8; mx=n.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=.35
    r=n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.3; r.color_ramp.elements[0].color=(.62,.6,.55,1); r.color_ramp.elements[1].position=.62
    L.new(g.outputs['Object'],n2.inputs['Vector']); L.new(n2.outputs['Fac'] if 'Fac' in n2.outputs else n2.outputs[0],r.inputs[0]); L.new(t.outputs[0],mx.inputs[6]); L.new(r.outputs[0],mx.inputs[7]); L.new(mx.outputs[2],p.inputs['Base Color'])
    b=n.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.22; b.inputs['Distance'].default_value=bump; n3=n.new('ShaderNodeTexNoise'); n3.inputs['Scale'].default_value=3.2; L.new(g.outputs['Object'],n3.inputs['Vector']); L.new(n3.outputs[0],b.inputs['Height']); L.new(b.outputs[0],p.inputs['Normal'])
    p.inputs['Roughness'].default_value=.16; p.inputs['Coat Weight'].default_value=(.15 if img=='bowl' else .6); p.inputs['Coat Roughness'].default_value=.06; p.inputs['Subsurface Weight'].default_value=.08; p.inputs['Subsurface Radius'].default_value=(.06,.04,.03)
    return m
def lathe(name,prof,m,parent=None):
    V=[];F=[];N=128
    for r,z in prof:
        for i in range(N): a=i/N*math.tau; V.append((max(r,.0005)*math.cos(a),max(r,.0005)*math.sin(a),z))
    for j in range(len(prof)-1):
        for i in range(N): k=(i+1)%N; F.append((j*N+i,j*N+k,(j+1)*N+k,(j+1)*N+i))
    me=bpy.data.meshes.new(name); me.from_pydata(V,[],F); me.update(); o=bpy.data.objects.new(name,me); S.collection.objects.link(o); me.materials.append(m)
    for f in me.polygons: f.use_smooth=True
    s=o.modifiers.new('s','SUBSURF'); s.levels=s.render_levels=2; o.parent=parent; return o
def tube(name,pts,m,parent):
    cu=bpy.data.curves.new(name,'CURVE'); cu.dimensions='3D'; cu.bevel_depth=1; cu.bevel_resolution=8; cu.use_fill_caps=False; cu.resolution_u=24
    s=cu.splines.new('NURBS'); s.points.add(len(pts)-1); s.use_endpoint_u=True; s.order_u=4
    for q,(x,y,z,r) in zip(s.points,pts): q.co=(x,y,z,1); q.radius=r
    cu.materials.append(m); o=bpy.data.objects.new(name,cu); S.collection.objects.link(o); so=o.modifiers.new('t','SOLIDIFY'); so.thickness=.03; o.parent=parent; return o
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; co=bpy.data.objects.new('c',cam); S.collection.objects.link(co); S.camera=co; co.location=(0,0,10)
R=S.render
if what=='bowl':
    lathe('bowl',[(0,.02),(.4,.02),(.42,0),(.47,0),(.5,.08),(.72,.26),(.9,.5),(.98,.74),(1,.8),(.985,.815),(.965,.79),(.9,.6),(.79,.4),(.66,.23),(.58,.17),(.5,.15),(.25,.145),(0,.145)],mat('bowl',1.02))
    cam.ortho_scale=2.1; R.resolution_x=R.resolution_y=(int(args[4]) if len(args)>4 else 960)
    S.frame_set(0); R.filepath=f'{HERE}/r_bowl.png'; bpy.ops.render.render(write_still=True)
elif what in ('manti','kabob','lagmon','holva'):
    import meals; meals.cook(what,globals())
    cam.ortho_scale=2.04; R.resolution_x=R.resolution_y=int(args[4]); R.filepath=f'{HERE}/r_{what}.png'; bpy.ops.render.render(write_still=True)
else:
    e=bpy.data.objects.new('pot',None); S.collection.objects.link(e); m=mat('pot',1.02); 
    plain=bpy.data.materials.new('cobalt'); plain.use_nodes=True; p=plain.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=(.012,.045,.27,1); p.inputs['Roughness'].default_value=.16; p.inputs['Coat Weight'].default_value=.6
    white=bpy.data.materials.new('milk'); white.use_nodes=True; p=white.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=(.85,.8,.68,1); p.inputs['Roughness'].default_value=.16; p.inputs['Coat Weight'].default_value=.6
    lathe('body',[(0,0),(.5,0),(.56,.03),(.86,.3),(1,.66),(.95,1.0),(.72,1.26),(.5,1.36),(.46,1.36)],m,e)
    lathe('lid',[(.49,1.35),(.47,1.4),(.36,1.47),(.2,1.52),(.1,1.55),(.085,1.6)],m,e)
    lathe('knob',[(.07,1.56),(.08,1.62),(.15,1.67),(.17,1.74),(.12,1.81),(0,1.83)],white,e)
    tube('spout',[(.7,0,.5,.27),(1.1,0,.58,.22),(1.32,0,.92,.15),(1.45,0,1.2,.115),(1.72,0,1.4,.1)],plain,e)
    tube('handle',[(-.78,0,1.12,.1),(-1.15,0,1.42,.1),(-1.62,0,1.2,.1),(-1.55,0,.7,.1),(-1.15,0,.42,.1),(-.85,0,.4,.1)],plain,e)
    tip=Vector((1.72,0,1.34)); cam.ortho_scale=4.8; R.resolution_x,R.resolution_y=880,460; out={}
    for f in range(start,end):
        e.rotation_euler=(0,math.radians(f*6.5),0); bpy.context.view_layer.update(); t=e.matrix_world@tip
        out[f]=round(t.x/4.8+.5,4)
        R.filepath=f'{HERE}/r_pot{f}.png'; bpy.ops.render.render(write_still=True)
    json.dump(out,open(f'{HERE}/tip{start}.json','w'))

"""Blender 4.5 scene builder. Coordinates are millimetres, +Z faces the viewer."""
import bpy, json, bmesh, math, os, sys, struct
from collections import Counter
from pathlib import Path
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
from math import pi, sin, cos, exp, sqrt
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
os.chdir(ROOT)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=.001
scene.unit_settings.length_unit='MILLIMETERS'
scene.render.fps=24
scene.frame_end=324
scene.render.resolution_x=1600
scene.render.resolution_y=900
scene.render.resolution_percentage=100
scene.render.engine='CYCLES'
scene.cycles.samples=16
scene.cycles.use_denoising=True
scene.view_settings.view_transform='AgX'
scene.world=bpy.data.worlds.new('Softbox')
scene.world.color=(.23,.24,.28)
src=json.loads(Path('model/palm.json').read_text())
stage=json.loads(Path('local/tmp/stage.json').read_text())
frames=json.loads(Path('local/tmp/poses.json').read_text())
materials={}
export=[]
rigs={}
def collection(name):
    c=bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c
def rgb(code):
    return tuple(((int(code[k:k+2],16)/255+.055)/1.055)**2.4 for k in (0,2,4))
def mat(name,hexcode,rough=.48,metal=0):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb(hexcode),1)
    m.use_nodes=True
    bs=m.node_tree.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value=m.diffuse_color
    bs.inputs['Roughness'].default_value=rough
    bs.inputs['Metallic'].default_value=metal
    materials[name]=(m,rough,metal)
    return m
def mesh(name,verts,faces,m,c,smooth=True):
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],faces)
    me.materials.append(m)
    me.update()
    if smooth: me.polygons.foreach_set('use_smooth',np.ones(len(me.polygons),dtype=np.bool_))
    o=bpy.data.objects.new(name,me)
    c.objects.link(o)
    return o
def active(o):
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=o
    o.select_set(True)
def apply(o,mod):
    active(o)
    bpy.ops.object.modifier_apply(modifier=mod.name)
def recalc(o):
    bm=bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(o.data)
    bm.free()
def bevel(o,w,n=3):
    if w>0:
        b=o.modifiers.new('Rounded edges','BEVEL')
        b.width=w
        b.segments=n
        b.harden_normals=True
        apply(o,b)
    return o
def subd(o,steps):
    mod=o.modifiers.new('Catmull-Clark','SUBSURF')
    mod.levels=steps
    apply(o,mod)
def weight(o,idx,name,w):
    g=o.vertex_groups.get(name) or o.vertex_groups.new(name=name)
    g.add([idx],w,'REPLACE')
def lathe(name,rows,count,m,c,ridge=0):
    vs=[];fs=[]
    for i,(cx,y,cz,rx,rz) in enumerate(rows):
        for j in range(count):
            a=j*2*pi/count
            r=1+ridge*cos(a*count/2)
            vs.append((cx+rx*r*cos(a),y,cz+rz*r*sin(a)))
            if i:
                k=(i-1)*count+j;n=(i-1)*count+(j+1)%count
                fs.append((k,k+count,n+count,n))
    fs.extend((tuple(range(count)),tuple(reversed(range(len(vs)-count,len(vs))))))
    o=mesh(name,vs,fs,m,c)
    recalc(o)
    return o
skin=mat('Skin','efb18d',.56)
nail=mat('Nail','f4c0ad',.36)
linen=mat('Indigo','293d54',.92)
rib=mat('Cuff','354e65',.9)
seam=mat('Seam','526a7a',.82)
# Skin tones are painted on the evaluated, subdivided mesh and travel with the skin.
bs=skin.node_tree.nodes['Principled BSDF']
vc=skin.node_tree.nodes.new('ShaderNodeVertexColor')
vc.layer_name='Tone'
skin.node_tree.links.new(vc.outputs['Color'],bs.inputs['Base Color'])
bs.inputs['Subsurface Weight'].default_value=.1
bs.inputs['Subsurface Scale'].default_value=1.8

def sculpt_hand(tag,sign):
    c=collection('01 • Fretting hand' if tag=='L' else '02 • Picking hand')
    def flip(p):return Vector((p[0]*sign,p[1],p[2]))
    joints={k:[flip(p) for p in v] for k,v in src['bones'].items()}
    arm=bpy.data.armatures.new('Finger bones '+tag)
    rig=bpy.data.objects.new('Performance '+tag,arm)
    c.objects.link(rig)
    rigs[tag]=rig
    active(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(a,b) in joints.items():
        bone=arm.edit_bones.new(name)
        bone.head=a
        bone.tail=b
        if name=='lowerarm02':continue
        if name=='wrist':parent='lowerarm02'
        elif name.startswith('metacarpal'):parent='wrist'
        else:
            i,j=int(name[6]),int(name[-1])
            parent=name[:-1]+str(j-1) if j>1 else ('wrist' if i==1 else 'metacarpal'+str(i-1))
        bone.parent=arm.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    arm.display_type='STICK'
    def bind(obj,static=False):
        if static:
            for vi in range(len(obj.data.vertices)):weight(obj,vi,'lowerarm02',1)
        mod=obj.modifiers.new('Joint deformation','ARMATURE')
        mod.object=rig
        obj.parent=rig
        export.append((obj,tag))
    # Continue the wrist's actual boundary edge loop into a tapered forearm.
    verts=[flip(p) for p in src['positions']]
    faces=[f if sign==1 else f[::-1] for f in src['faces']]
    edges=Counter(tuple(sorted((u,v))) for face in faces for u,v in zip(face,face[1:]+face[:1]))
    ids={i for edge,n in edges.items() if n==1 for i in edge}
    axis=joints['lowerarm02'][0].normalized()
    across=axis.cross(Vector((0,0,1))).normalized()
    dorsal=axis.cross(across)
    def theta(i):return math.atan2(dorsal.dot(verts[i]),across.dot(verts[i]))
    loop=sorted(ids,key=theta)
    angles=[theta(i) for i in loop]
    for t,w,r in [(145,36,39),(178,40,43),(213,42,45),(238,39,40),(256,38,39),(277,31,32),(291,16,17),(294,3,3)]:
        ring=[]
        for a in angles:
            ring.append(len(verts))
            verts.append(axis*t+across*(w*cos(a))+dorsal*(r*sin(a)))
        for j in range(len(ring)):
            faces.append((loop[j-1],loop[j],ring[j],ring[j-1]))
        loop=ring
    faces.append(loop)
    obj=mesh('Hand '+tag,verts,faces,skin,c)
    recalc(obj)
    for vi in range(len(src['positions']),len(verts)):weight(obj,vi,'lowerarm02',1)
    for i,items in enumerate(src['weights']):
        total=sum(items.values())
        for k,w in items.items():
            weight(obj,i,k,w/total)
    # Relax only the wrist section into a smooth transition into the forearm.
    for p in obj.data.vertices:
        x,y,z=p.co
        p.co.x*=1-.055*max(0,min(1,(-y-5)/56))
        p.co.z+=.6*exp(-((y-81)/14)**2)
    subd(obj,1)
    me=obj.data
    attr=me.color_attributes.new(name='Tone',type='FLOAT_COLOR',domain='POINT')
    tips=[joints['finger%d-3'%i] for i in range(1,6)]
    creases=[joints['finger%d-%d'%(i,j)][0] for i in range(1,6) for j in (1,2,3)]
    for vi,pt in enumerate(me.vertices):
        p=pt.co
        near=min((p-b).length_squared for a,b in tips)
        joint=min((p-b).length_squared for b in creases)
        blush=.59*exp(-joint/119)+.68*exp(-near/204)
        shadow=.03+.08*exp(-((p.y-46)/33)**2)
        base=Vector(rgb('efb18d')).lerp(Vector(rgb('e68b75')),min(.85,blush))
        attr.data[vi].color=(*(base*(1-shadow)),1)
    bind(obj)
    # Conform an oval nail plate to each individual fingertip, tracing only
    # that digit so the neighboring fingertip never affects its surface.
    for digit,(a,b) in enumerate(tips):
        t=(b-a).normalized()
        hint=Vector((0,0,1)) if digit else Vector((.9*sign,0,.44))
        across=t.cross(hint).normalized()
        normal=across.cross(t).normalized()
        width=[4.8,3.85,4.05,3.8,3.05][digit]
        length=[12,11.6,12,11.8,9.6][digit]
        bone='finger%d-3'%(digit+1)
        group=obj.vertex_groups[bone].index
        ids={vi.index for vi in me.vertices if any(g.group==group and g.weight>.36 for g in vi.groups)}
        tree=BVHTree.FromPolygons([p.co for p in me.vertices],[list(face.vertices) for face in me.polygons if all(k in ids for k in face.vertices)])
        origin=b-t*(length*.55+1.)
        def nail_point(u,w,r):
            start=origin+across*(width*u)+t*(length*.49*w)
            point,nn,_,_=tree.ray_cast(start+normal*15,-normal,20)
            if point is None: return start+normal*2.9
            return point+normal*(.13+.4*(1-r*r)-.24*max(0,(r-.92)/.08))
        sides=36
        vs=[nail_point(0,0,0)]
        fs=[]
        for layer,r in enumerate([.22,.43,.62,.77,.9,.96,1]):
            for k in range(sides):
                theta=2*pi*k/sides
                def arc(f):return math.copysign(abs(f)**.68,f)*r
                vs.append(nail_point(arc(cos(theta)),arc(sin(theta)),r))
                u=1+layer*sides+k
                w=1+layer*sides+(k+1)%sides
                fs.append((0,u,w) if layer==0 else (u-sides,u,w,w-sides))
        plate=mesh('Nail %d '%(digit+1)+tag,vs,fs,nail,c)
        for k in range(len(vs)):weight(plate,k,bone,1)
        bind(plate)
    print(tag,len(me.vertices),'skin vertices,',len(tips),'nail plates')
sculpt_hand('L',1)
sculpt_hand('R',-1)

# Parlor acoustic, 648 mm scale. Layers share an outline with a real open sound port.
body=collection('03 • Concert acoustic')
hardware=collection('04 • Strings, fretwire and tuners')
spruce=mat('Spruce','fffdf8',.34)
walnut=mat('Walnut','7c3a20',.43)
board=mat('Rosewood','ffffff',.47)
ivory=mat('Ivory','f9e5c4',.29)
brass=mat('Champagne','e1ad66',.26,.52)
steel=mat('Silver','f4edda',.29,.5)
copper=mat('Bronze','f5c67b',.33,.34)
ebony=mat('Ebony','281916',.38)
rubber=mat('Rubber','1c1917',.75)
black=mat('Dark interior','160c08',.85)
tortoise=mat('Tortoiseshell','ffffff',.32)
abalone=mat('Abalone','72b4ac',.22,.28)
pearl=mat('Mother of pearl','e0e5db',.3,.14)
pewter=mat('Capo','303437',.31,.38)
# Generate the bookmatched grain and pickguard mottling in Blender and pack the maps.
def grain(m,samples,box):
    h,w=samples.shape[:2]
    tex=bpy.data.images.new(m.name,width=w,height=h)
    pixels=np.ones((h,w,4),dtype=np.float32)
    pixels[:,:,:3]=np.clip(samples/255,0,1)
    tex.pixels.foreach_set(pixels.flatten())
    tex.filepath_raw=str(ROOT/'public'/(m.name+'.png'))
    tex.file_format='PNG'
    tex.save()
    tex.pack()
    nt=m.node_tree
    node=nt.nodes.new('ShaderNodeTexImage')
    node.image=tex
    node.location=(-500,100)
    nt.links.new(node.outputs['Color'],nt.nodes['Principled BSDF'].inputs['Base Color'])
    m['mapping']=box
rng=np.random.default_rng(571)
y,x=np.mgrid[-1:1:1024j,-1:1:1024j]
v=np.abs(y)+.003*np.sin(4*x+y*7)+.002*x
r=np.hypot((x-.05)*.86,y)
edge=np.clip((r-.61)*2.45,0,1)
v1=np.sin(434*v+np.sin(31*v)*2.4)+np.sin(897*v+np.cos(243*v))
noise=rng.normal(0,1,x.shape)
tone=3*v1+3.7*np.cos(v*183+np.cos(28*v))+noise*1.35
grain(spruce,np.array([239,183,116])+(tone-6*x)[:,:,None]-edge[:,:,None]*[79,103,74],(-866,-204,516,408))
y,x=np.mgrid[:1:256j,:1:1024j]
v=y+.012*np.sin(x*4+y*5)+.005*np.sin(x*6+y*29)
tone=4*np.sin(v*529)+4*np.sin(176*v+1.4*np.sin(25*x))+6*np.sin(v*68+x*2)+rng.normal(0,3,x.shape)
grain(board,np.array([67,39,29])+tone[:,:,None]*[1,.74,.54],(-440,-32,450,64))
y,x=np.mgrid[:1:512j,:1:512j]
tone=sum(np.sin(x*(3*i+5)+np.cos(y*(i*3+4)+i)+np.sin((x+y)*i*4)) for i in [1,3,7,13,23,30,43])
grain(tortoise,np.array([54,19,14])+np.maximum(0,tone)[:,:,None]*[25,12,4],(-622,-165,250,195))

def fixed(o,tag='static'):
    m=o.data.materials[0]
    if 'mapping' in m:
        x,y,w,h=m['mapping']
        uv=o.data.uv_layers.new()
        for l in o.data.loops:
            p=o.data.vertices[l.vertex_index].co
            uv.data[l.index].uv=((p.x-x)/w,(p.y-y)/h)
    export.append((o,tag))
    return o
def prism(name,outline,z,h,m,be=0,c=body,tag='static'):
    n=len(outline)
    vs=[(x,y,k) for k in [z,z+h] for x,y in outline]
    fs=[tuple(reversed(range(n))),tuple(range(n,n*2))]
    fs.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    o=mesh(name,vs,fs,m,c,False)
    recalc(o)
    return fixed(bevel(o,be),tag)
def block(name,loc,size,m,b=.5,tag='static'):
    x,y,z=loc
    w,h,d=[i/2 for i in size]
    return prism(name,[(x-w,y-h),(x+w,y-h),(x+w,y+h),(x-w,y+h)],z-d,d*2,m,b,hardware,tag)
def cylinder(name,a,b,r,m,count=16,tag='static'):
    y=Vector(b)-Vector(a)
    z=y.orthogonal().normalized()
    x=y.normalized().cross(z)
    vs=[Vector(p)+r*(x*cos(2*pi*i/count)+z*sin(2*pi*i/count)) for p in [a,b] for i in range(count)]
    fs=[(j,j+count,(j+1)%count+count,(j+1)%count) for j in range(count)]
    fs.extend([tuple(range(count)),tuple(reversed(range(count,2*count)))])
    o=mesh(name,vs,fs,m,hardware)
    o.data.polygons[-1].use_smooth=o.data.polygons[-2].use_smooth=False
    return fixed(o,tag)
def roundel(x,y,z,r,h,m,name='Inlay',tag='static'):
    return cylinder(name,(x,y,z),(x,y,z+h),r,m,32,tag)
def ring(name,x,y,z,r1,r2,m,n=192):
    vs=[(x+r*cos(i*2*pi/n),y+r*sin(i*2*pi/n),z) for r in [r1,r2] for i in range(n)]
    faces=[(i,n+i,n+(i+1)%n,(i+1)%n) for i in range(n)]
    return fixed(mesh(name,vs,faces,m,body))
def bezier(points,n=24):
    a,b,c,d=map(Vector,points)
    return [tuple(a*(1-u)**3+b*(3*u*(1-u)**2)+c*(3*u*u*(1-u))+d*u**3) for u in (i/n for i in range(n))]
top=bezier([(-354,0),(-354,110),(-426,177),(-511,134)])+bezier([(-511,134),(-581,96),(-590,150),(-661,181)])+bezier([(-661,181),(-782,232),(-863,148),(-863,0)])
edge=top+[(x,-y) for x,y in reversed(top+[(-863,0)])][:-1]
def inset(n):return [(-610+(x+610)*(1-n/255),y*(1-n/190)) for x,y in edge]
prism('Mahogany • back and sides',edge,-113,97,walnut,3)
prism('Back binding',inset(1),-113,4,ivory,1)
prism('Port interior',inset(1),-18,3,black)
# Open top with an annular soundboard, purfling strips along the perimeter.
def band(name,outer,inner,z,m):
    n=len(outer)
    faces=[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return fixed(mesh(name,[(x,y,z) for x,y in outer+inner],faces,m,body,False))
for j,(depth,material) in enumerate([(0,ivory),(3,ebony),(4,ivory),(4.8,ebony)]):
    band('Purfling',inset(depth),inset([3,4,4.8,5.5][j]),-9,material)
outer=inset(5.5)
inner=[tuple(Vector((-514,0))+Vector((x+514,y)).normalized()*50) for x,y in outer]
band('Bookmatched spruce soundboard',outer,inner,-9,spruce)
n=len(edge)
fixed(mesh('Bound rim',[(x,y,z) for z in [-17,-9] for x,y in edge],[(j,(j+1)%n,n+(j+1)%n,n+j) for j in range(n)],ivory,body))
for a,b,m in [(50,51,ebony),(52,52.7,ebony),(54,54.8,brass),(55,60.5,ebony),(60.8,61.5,brass),(62.4,63,ebony),(64.2,64.7,walnut)]:
    ring('Rosette',-514,0,-8.96,a,b,m)
for k in range(120):
    a=2*pi*k/120
    poly=[(-514+r*cos(a+t),r*sin(a+t),-8.85) for t,r in [(0,55.4),(.025,57.8),(0,60.1),(-.025,57.8)]]
    fixed(mesh('Mosaic',poly,[(3,2,1,0)],pearl if k%2 else abalone,body,False))
guard=bezier([(-454,-30),(-407,-99),(-596,-175),(-588,-50)])+bezier([(-588,-50),(-586,-23),(-578,-24),(-572,-33)])+bezier([(-572,-33),(-545,-81),(-480,-72),(-454,-30)])
prism('Tortoiseshell pickguard',guard,-8.9,1.25,tortoise,.24)
bridge=bezier([(-637,76),(-644,32),(-625,-28),(-637,-76)])+[(-637,-76)]+bezier([(-659,-76),(-661,-39),(-702,12),(-659,76)])+[(-659,76)]
prism('Carved bridge',bridge,-9,9,ebony,1.9)
block('Bone saddle',(-648,0,1.1),(3.4,68,3),ivory,.65)
def fx(f):return 648*(2**(-f/12)-1)
def sy(s,x):return (2.5-s)*(7.2-3.8*x/648)
cylinder('Neck carve',(-364,0,-14),(0,0,-14),19,walnut,40)
neck=export[-1][0]
for vert in neck.data.vertices:vert.co.z=-14+.54*(vert.co.z+14)
block('Heel',(-359,0,-44),(43,55,83),walnut,12)
for z,h,m,a in [(-8,7.7,ivory,4.7),(-6,6,board,4)]:
    x=fx(20)-3
    prism('Tapered fingerboard',[(0,18+a),(x,sy(0,x)+a),(x,sy(5,x)-a),(0,-18-a)],z,h,m,.26)
for i in range(1,21):
    x=fx(i)
    y=sy(0,x)+3.8
    cylinder('Fret %02d'%i,(x,-y,.38),(x,y,.38),.93,steel)
    if i in [3,5,7,9,12,15,17,19]:
        for yy in ([-9,9] if i==12 else [0]):
            xx=(x+fx(i-1))*.5
            poly=[(xx-3.6,yy),(xx,yy-2.4),(xx+3.6,yy),(xx,yy+2.4)]
            prism('Pearl diamond',poly,.01,.15,pearl)
            prism('Split diamond',[(xx-1.6,yy),(xx,yy-.92),(xx+1.6,yy),(xx,yy+.92)],.17,.05,abalone)
        cylinder('Side dot',(xx,y,-3),(xx,y+1.4,-3),1.2,ebony)
block('Nut',(2,0,-1.8),(5,44,8),ivory,.6)
head=bezier([(2,21),(21,21),(18,38),(45,36)],12)+[(45,36),(154,31),(158,24),(162,12),(168,0)]
head+= [(x,-y) for x,y in reversed(head[:-1])]
prism('Headstock',head,-24,15,walnut,1.9)
prism('Veneer line',head,-9,1.3,ivory,.32)
prism('Veneer',head,-7.7,2.4,ebony,.45)
for i,h in enumerate([7,13,21,13,7]):
    x=131+(i-2)*4
    cylinder('Signature',(x-1,-h/2,-5.3),(x+1,h/2,-5.3),1.1,pearl)
for s in range(6):
    y=sy(s,-648)
    roundel(-662,y,.1,3.65,1.55,ivory)
    roundel(-662,y,1.65,1.75,.25,ebony)
    k=min(s,5-s);sign=1 if s<3 else -1
    hx=43+34*k;hy=sign*(24-2*k)
    cylinder('Tuner shaft',(hx,hy,-16),(hx,sign*45,-16),2.45,brass)
    block('Machine head',(hx,sign*46,-16),(17,11,10),brass,4)
    roundel(hx,hy,-5.2,6.8,2,brass)
    roundel(hx,hy,-3.2,4.8,1.5,steel)
    roundel(hx,hy,-2,3.2,6.8,brass)
    for j in range(4):roundel(hx,hy,-1+j*1.2,3.9,.7,steel)
    m=copper if s<3 else steel
    radius=.635-.069*s
    cylinder('Tail',(-660,y,1),(-648,y,2.5),radius,m)
    cylinder('String %d'%(6-s),(-648,y,2.5),(1,sy(s,0),2.5),radius,m,12,'wire%d'%s)
    cylinder('Lead',(1,sy(s,0),2.5),(hx,hy,1.5),radius,m)
for name,loc,size,m,r in [('Pad',(0,0,4),(8,58,4),rubber,1.4),('Bar',(0,0,7.8),(10,60,5.7),pewter,2.5),('Clamp',(0,28,-6),(10,6,29),pewter,2),('Cam',(0,16,-24),(11,35,7),rubber,2.8)]:
    block('Capo '+name,loc,size,m,r,'capo')
roundel(0,25,10.8,2.5,1,brass,'Capo inset','capo')

# Plectrum in local tip coordinates. It is visible only for pick strokes.
plectrum=mat('Amber','ff883c',.31)
outline=bezier([(0,0),(-4,1),(-16,21),(-11,25)],10)+bezier([(-11,25),(-6,31),(6,31),(11,25)],10)+bezier([(11,25),(16,21),(4,1),(0,0)],10)
pick=prism('Plectrum',outline,-.65,1.3,plectrum,.32,hardware,'pick')
for vert in pick.data.vertices:
    x,y,z=vert.co
    vert.co=(x-.32*y,z,y)
recalc(pick)
sys.path.insert(0,str(ROOT/'model'))
from teacher import build
build(stage,rigs,export,mat,mesh,active,subd,lathe,recalc,collection)

# Interleaved local-space meshes. Static parts with the same finish share a draw call.
def pack_meshes():
    data={}
    for obj,tag in export:
        bone_list=list(stage['anatomy'] if tag=='body' else src['bones'])
        me=obj.data
        me.calc_loop_triangles()
        normals=me.corner_normals
        tint=me.color_attributes.get('Tone')
        for tr in me.loop_triangles:
            name=me.materials[tr.material_index].name
            verts,indices,mapping=data.setdefault((tag,name),([],[],{}))
            for li in tr.loops:
                index=me.loops[li].vertex_index
                vert=me.vertices[index]
                norm=normals[li].vector
                key=(obj.name,index,*(round(x,4) for x in norm))
                if key not in mapping:
                    attrs=[*vert.co,*norm]
                    if name=='Skin':attrs.extend(tint.data[index].color[:3])
                    if tag in ('L','R','body'):
                        inf=sorted([(bone_list.index(obj.vertex_groups[g.group].name),g.weight) for g in vert.groups if g.weight>1e-6],key=lambda x:-x[1])[:4]
                        total=sum(w for i,w in inf)
                        assert total>0
                        inf+=[(0,0)]*(4-len(inf))
                        attrs.extend(i for i,w in inf)
                        attrs.extend(w/total for i,w in inf)
                    mapping[key]=len(verts)
                    verts.append(attrs)
                indices.append(mapping[key])
    blob=bytearray()
    items=[]
    for (tag,name),(vs,ids,_) in data.items():
        m,r,metal=materials[name]
        mapping=list(m.get('mapping',[]))
        info=dict(tag=tag,name=name,offset=len(blob),count=len(vs),stride=len(vs[0]),indices=len(ids),base=list(m.diffuse_color[:3]),rough=r,metal=metal,uv=mapping)
        assert len(vs)<65535
        blob.extend(np.array(vs,dtype='<f4').tobytes())
        blob.extend(np.array(ids,dtype='<u2').tobytes())
        blob.extend(bytes(-len(blob)%4))
        items.append(info)
    header=json.dumps(dict(bones=list(src['bones']),bodyBones=list(stage['anatomy']),items=items),separators=(',',':')).encode()
    header+=b' '*(-len(header)%4)
    Path('public/performance.mesh').write_bytes(struct.pack('<I',len(header))+header+blob)
    print('Studio export',len(items),'batches,',sum(item['count'] for item in items),'vertices,',len(blob),'bytes')
pack_meshes()

if '--assets-only' not in sys.argv:
    # Key the same joint transforms used by the offline practice player.
    for obj,tag in export:
        if tag=='capo':obj.location.x=fx(3)+7
    def matrix(values):return Matrix([values[i::4] for i in range(4)])
    root=bpy.data.objects.new('Instrument mount',None)
    body.objects.link(root)
    root.matrix_world=matrix(stage['instrument'])
    for tag in ('L','R'):rigs[tag].parent=root
    for obj,tag in export:
        if tag=='pick':obj.hide_render=True;obj.hide_viewport=True
        if tag not in ('L','R','body','seat'):obj.parent=root
    for tag,rig in rigs.items():
        prev={}
        for f,row in enumerate(frames):
            deformations={k:matrix(m) for k,m in row[tag].items()}
            for bone in rig.pose.bones:
                bind=bone.bone.matrix_local
                parent=deformations[bone.parent.name] if bone.parent else Matrix.Identity(4)
                local=bind.inverted() @ parent.inverted() @ deformations[bone.name] @ bind
                loc,rotation,scale=local.decompose()
                if bone.name in prev and prev[bone.name].dot(rotation)<0:rotation.negate()
                prev[bone.name]=rotation
                bone.location=loc
                bone.rotation_quaternion=rotation
                bone.scale=scale
                if f and bone.name in ('metacarpal1','metacarpal2'): continue
                for prop in ['location','rotation_quaternion','scale']:
                    bone.keyframe_insert(prop,frame=f+1,group=bone.name)
    for f,n in [(1,'Em'),(82,'D5/A'),(163,'C'),(244,'D5/A')]:scene.timeline_markers.new(n,frame=f)
    lights=collection('07 • Studio')
    canvas=mat('Canvas','efe8dc',.83)
    rows=[(1600,-681),(-580,-681)]+[(-580-360*sin(t*pi/24),-321-360*cos(t*pi/24)) for t in range(1,13)]+[(-940,1700)]
    mesh('Cyclorama',[(x,y,z) for z,y in rows for x in (-2400,1800)],[(i,i+1,i+3,i+2) for i in range(0,len(rows)*2-2,2)],canvas,lights)
    def aim(obj,at):
        z=(obj.location-Vector(at)).normalized()
        x=Vector((0,1,0)).cross(z).normalized()
        y=z.cross(x)
        obj.rotation_euler=Matrix((x,y,z)).transposed().to_euler()
    def camera(name,pos,target,width):
        data=bpy.data.cameras.new(name)
        data.type='ORTHO'
        data.ortho_scale=width
        data.clip_end=5000
        obj=bpy.data.objects.new(name,data)
        lights.objects.link(obj)
        obj.location=pos
        aim(obj,target)
        data.passepartout_alpha=1
        return obj
    scene.camera=camera('Teacher • Seated',(-825,155,2150),(-375,-62,-108),2440)
    camera('Concert • Full',(-291,141,1740),(-352,24,0),1195)
    camera('Thumb • Reverse',(-130,100,-182),(-150,57,32),231)
    camera('Player • POV',(-410,387,-77),(-394,0,16),865)
    camera('Neck • Fretting hand',(-90,130,355),(-151,58,44),220)
    camera('Soundhole • Picking hand',(-420,-88,389),(-533,3,9),260)
    for n,pos,power,size in [('Softbox',(-740,1010,720),13200000,610),('Fill',(280,170,830),6300000,630),('Rim',(-220,810,-620),6200000,400)]:
        data=bpy.data.lights.new(n,'AREA')
        data.energy=power
        data.shape='DISK'
        data.size=size
        obj=bpy.data.objects.new(n,data)
        lights.objects.link(obj)
        obj.location=pos
        aim(obj,(-380,0,0))
    scene.frame_set(1)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active=rigs['L']
    for scr in bpy.data.screens:
        for area in scr.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.clip_end=9000
                space.region_3d.view_distance=980
                space.region_3d.view_location=(-350,0,0)
                space.region_3d.view_perspective='CAMERA'
                space.overlay.show_overlays=False
                space.shading.type='SOLID'
                space.shading.color_type='MATERIAL'
                space.shading.show_cavity=True
    bpy.context.preferences.filepaths.save_version=0
    (ROOT/'local/model').mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'local/model'/'弦序-吉他与双手.blend'),compress=True)
    if '--render' in sys.argv:
        scene.render.filepath=str(ROOT/'local/tmp'/'cycles.png')
        bpy.ops.render.render(write_still=True)

"""Seated teacher in millimetres. Y is up, face towards positive Z."""
import bpy
from mathutils import Vector, Matrix
from math import cos, sin, pi
from mathutils.geometry import interpolate_bezier

def build(stage, rigs, export, mat, mesh, active, subd, lathe, recalc, collection):
    c = collection('05 • Seated player')
    stool = collection('06 • Stool and carpet')
    structure = stage['anatomy']
    arm = bpy.data.armatures.new('Seated posture')
    rig = bpy.data.objects.new('Performance body',arm)
    c.objects.link(rig)
    rigs['body']=rig
    active(rig)
    bpy.ops.object.mode_set(mode='EDIT')
    for name,(a,b) in structure.items():
        bone=arm.edit_bones.new(name)
        bone.head=a
        bone.tail=b
        if name!='spine':bone.parent=arm.edit_bones['spine']
    bpy.ops.object.mode_set(mode='OBJECT')
    arm.display_type='STICK'

    skin=mat('Complexion','edac8a',.63)
    blush=mat('Warm accents','de8b72',.64)
    shade=mat('Lips','8e4d40',.75)
    hair=mat('Espresso','322325',.74)
    light=mat('Chestnut','463030',.68)
    trim=mat('Frames','292833',.39,.25)
    gold=mat('Pins','ce9953',.33,.5)
    shirt=mat('Cotton','f4ebd8',.89)
    collar=mat('Ribbed cotton','ded3bc',.94)
    accent=mat('Vermilion','ed5729',.62)
    jeans=mat('Ink denim','344559',.9)
    jeanRib=mat('Rolled denim','4e6277',.9)
    white=mat('Canvas white','f8f3e8',.65)
    sole=mat('Gum','b4784e',.7)
    oak=mat('Oak','ad7047',.62)
    cushion=mat('Saddle leather','81442f',.56)
    rug=mat('Oatmeal','d9c7b0',.88)
    edge=mat('Carpet border','c1ab90',.9)
    charcoal=mat('Rubber sole','36313a',.65)
    def finish(o,parent='spine',levels=0):
        if levels:subd(o,levels)
        if parent:
            g=o.vertex_groups.new(name=parent)
            g.add(list(range(len(o.data.vertices))),1.0,'REPLACE')
            mod=o.modifiers.new('Pose','ARMATURE')
            mod.object=rig
            o.parent=rig
        export.append((o,'body' if parent else 'seat'))
        return o
    def profile(name,rows,m,parent='spine',n=36,levels=1,wrinkle=0):
        obj=lathe(name,rows,n,m,c if parent else stool)
        if wrinkle:
            for i,v in enumerate(obj.data.vertices):
                u=2*pi*(i%n)/n
                f=(sin(u*7+v.co.y*.005)+.5*sin(u*11-v.co.y*.007))*wrinkle
                v.co.x+=cos(u)*f
                v.co.z+=sin(u)*f
        return finish(obj,parent,levels)
    def oval(name,p,r,m,parent='head',turn=(0,0,0),n=20):
        from mathutils import Euler
        rot=Euler(turn).to_matrix()
        rows=[]
        for j in range(13):
            a=-pi/2+.01+(pi-.02)*j/12
            rows.append((0,sin(a)*r[1],0,r[0]*cos(a),r[2]*cos(a)))
        o=lathe(name,rows,n,m,c if parent else stool)
        for v in o.data.vertices:v.co=Vector(p)+rot@v.co
        return finish(o,parent)
    def path(name,points,radii,m,parent='head',n=10):
        # Rotation-minimizing frames keep the swept profiles continuous.
        pts=list(map(Vector,points))
        vs=[];fs=[]
        ref=None
        for i,p in enumerate(pts):
            t=(pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)]).normalized()
            if ref is None:ref=t.orthogonal().normalized()
            b=t.cross(ref).normalized()
            ref=b.cross(t).normalized()
            r=radii[i] if isinstance(radii,list) else radii
            for j in range(n):
                u=j*2*pi/n
                vs.append(p+r*(cos(u)*ref+sin(u)*b))
                if i:
                    k=(i-1)*n+j
                    l=(i-1)*n+(j+1)%n
                    fs.append((k,l,l+n,k+n))
        fs+=[tuple(reversed(range(n))),tuple(range(len(vs)-n,len(vs)))]
        o=mesh(name,vs,fs,m,c if parent else stool)
        recalc(o)
        return finish(o,parent)
    def curve(name,p,w,m,parent='head',taper=False):
        pts=interpolate_bezier(*map(Vector,p),18)
        r=[w*(.12+.88*sin(pi*i/17)**.52) for i in range(18)] if taper else w
        return path(name,pts,r,m,parent)
    # The back hem touches the hip. The front follows the upper bout.
    profile('Jersey',[
        (-431,-239,-256,157,110),(-431,-218,-254,181,130),(-431,-185,-257,178,126),
        (-432,-169,-255,184,124),(-432,-152,-255,164,117),(-433,-125,-255,173,122),
        (-433,-39,-251,150,116),(-435,96,-246,167,111),(-437,179,-237,184,112),
        (-437,225,-230,206,105),(-437,250,-222,196,95),(-437,272,-218,138,84),
        (-437,293,-213,77,68),(-437,292,-213,66,61)],shirt,n=52,wrinkle=2.4)
    profile('Crew neck',[(-437,y,-213,w,h) for y,w,h in [(284,86,69),(289,89,72),(302,73,64),(302,66,57)]],collar,n=52)
    profile('Neck',[(-437,y,z,w,d) for y,z,w,d in [(265,-216,65,57),(307,-210,54,50),(360,-200,53,56),(396,-197,65,66)]],skin)
    for side,sign in [('L',1),('R',-1)]:
        key='upper'+side
        x,y,z=structure[key][0]
        def part(name,rows,m,wrinkle=0):
            return profile(name+' '+side,[(x+sign*dx,y-d,z,w,r) for d,dx,w,r in rows],m,key,36,1,wrinkle)
        part('Biceps',[(48,0,43,42),(108,0,51,52),(159,0,49,51),(218,0,46,50),(254,0,40,42),(284,0,38,39),(312,0,40,39),(337,0,22,21),(340,0,5,5)],skin)
        part('Sleeve',[(-55,-11,15,22),(-48,-9,46,53),(-5,-4,68,75),(48,1,68,72),(102,1,64,66),(127,0,66,67),(160,0,66,66),(164,0,56,58)],shirt,1.4)
        part('Rolled seam',[(149,0,66,66),(151,0,68,68),(166,0,67,67),(167,0,60,60)],collar)
    # Small embroidered sound-wave emblem on the chest.
    for i,w in enumerate([9,19,31,20,9]):
        x=-337+(i-2)*6
        path('Emblem',[(x-1.7,196-w/2,-138),(x+1.7,196+w/2,-138)],2.3,accent,'spine')
    # Tapered jaw, cheeks and brow. Face points are authored in head space.
    H=Vector((-437,429,-191))
    def pt(x,y,z):return H+Vector((x,y,z))
    profile('Portrait', [(*pt(0,y,z),rx,rz) for y,z,rx,rz in [
        (-105,40,17,25),(-101,31,37,47),(-87,18,59,71),(-54,6,79,90),
        (-28,2,87,94),(7,-1,89,94),(43,-4,89,96),(73,-8,78,85),
        (98,-8,51,57),(110,-11,6,8)]],skin,'head',52,2)
    for sign in [-1,1]:
        oval('Ear',pt(sign*86,-14,-2),(17,28,14),skin,turn=(0,0,-sign*.2))
        oval('Inner ear',pt(sign*90,-13,8),(9,17,5),blush)
        # Round graphite frames with brass hinges.
        pts=[pt(sign*36+29*cos(a*pi/24),-13+26*sin(a*pi/24),101-sign*6*cos(a*pi/24)) for a in range(49)]
        path('Frame',pts,2.65,trim)
        path('Temple',[pt(sign*64,-6,95),pt(sign*77,-4,81),pt(sign*87,1,22),pt(sign*90,0,-6)],2.4,trim)
        oval('Rivet',pt(sign*66,-6,96),(3.3,3.3,3),gold,n=12)
        def feature(name,points,w,m):
            curve(name,[pt(sign*x,y,z) for x,y,z in points],w,m,taper=True)
        feature('Lowered gaze',[(18,-13,91),(26,-20,92),(42,-20,83),(52,-11,76)],2.8,hair)
        feature('Eyebrow',[(14,19,93),(25,26,94),(45,26,84),(55,17,75)],4.7,hair)
    curve('Bridge',[pt(-8,-9,106),pt(-3,-3,111),pt(3,-3,111),pt(8,-9,106)],2.1,trim)
    oval('Nose',pt(0,-29,96),(11.2,15,12.7),blush)
    curve('Smile',[pt(-20,-56,94),pt(-10,-67,100),pt(10,-67,100),pt(20,-56,94)],2.65,shade,taper=True)
    # Sweep the crown back, framing the forehead with asymmetrical locks.
    oval('Crown',pt(-4,53,-29),(102,82,103),hair,n=36)
    oval('Nape',pt(0,5,-59),(92,89,60),hair,n=32)
    for s in [-1,1]:
        oval('Temple hair',pt(s*81,34,11),(17,55,41),hair,turn=(.24,0,s*.18))
    for i,(x,y,z,u,w,d,a,b) in enumerate([
        (-57,73,54,51,32,45,.94,.03),(-24,92,53,73,39,49,.57,.12),
        (18,97,59,69,39,46,.22,.18),(44,72,61,60,31,42,-.52,.22),
        (64,60,44,48,24,39,-.92,.08),(-71,49,51,40,21,31,1.13,.18),
        (-10,118,17,63,24,38,.21,-.2),(34,111,10,56,23,48,-.29,.1),
        (-63,92,10,50,29,39,.78,-.1)]):
        oval('Swept lock',pt(x,y,z),(u,w,d),light if i in (1,4,7) else hair,turn=(b,0,a),n=26)
    for k in [0,1,2]:
        curve('Quiff',[pt(-77+k*6,36,64),pt(-66+k*5,96,108),pt(-36+k*6,114,93),pt(4+k*10,108,92)],3.2,light,taper=True)
    # Trousers bend around the knees and terminate in folded cuffs.
    oval('Seat',(-431,-251,-266),(176,104,131),jeans,None,n=38)
    for sign in [-1,1]:
        hip=Vector((-431+sign*87,-248,-260))
        knee=Vector((-556 if sign<0 else -252,-236 if sign<0 else -223,104 if sign<0 else 68))
        ankle=Vector((-613 if sign<0 else -220,-597,97 if sign<0 else 19))
        path('Thigh',[hip.lerp(knee,t) for t in [0,.1,.3,.52,.77,.9,1,1.08,1.14]],[94,99,93,86,78,77,77,68,48],jeans,None,36)
        def leg(name,rings,m):
            profile(name,[(*knee.lerp(ankle,t),a,b) for t,a,b in rings],m,None,32,1,1.4)
        leg('Denim', [(-.18,20,25),(-.14,60,62),(-.03,76,80),(.08,79,78),(.17,69,70),(.26,72,72),(.38,68,70),(.67,56,57),(.81,50,50),(.85,54,53),(.89,50,50),(.94,51,52)],jeans)
        leg('Cuff',[(.87,54,56),(.88,56,56),(.94,53,54),(.95,49,49)],jeanRib)
        x,y,z=ankle
        def shoe(name,rows,m):
            profile(name,[(x+sign*t*.24,y+h,z+t,w,d) for h,t,w,d in rows],m,None,36)
        shoe('Trainer',[(28,0,42,45),(1,6,51,62),(-24,24,55,87),(-35,54,55,118),(-48,59,58,124),(-61,61,58,124)],white)
        shoe('Heel',[(20,0,44,46),(23,0,46,48),(28,0,44,46)],collar)
        shoe('Midsole',[(-53,60,58,125),(-54,60,61,128),(-70,60,61,128),(-71,60,57,126)],collar)
        shoe('Outsole',[(-68,60,60,128),(-70,60,61,128),(-76,60,59,126),(-76,60,54,119)],sole)
        for i in range(4):
            t=65+i*13
            path('Lace',[(x+sign*t*.24+j,y-1-7*i,z+t+3) for j in [-25,25]],3.6,collar,None)
    # Solid oak stool and an oval wool rug.
    for i in range(4):
        a=pi/4+i*pi/2
        def peg(r,y):return (-431+cos(a)*r,y,-269+sin(a)*r)
        path('Leg',[peg(125,-353),peg(134,-379),peg(182,-661),peg(183,-670)],[23,24,16,14],oak,None,20)
    for title,y,r,w,m in [('Foot rest',-542,160,12,oak),('Piping',-363,174,4,sole),('Border',-672,743,3,edge)]:
        path(title,[(-431+r*cos(k*pi/64),y,(-269 if m!=edge else -17)+r*sin(k*pi/64)*(.74 if m==edge else 1)) for k in range(129)],w,m,None,8)
    profile('Oak seat',[(-431,y,-269,r,r) for y,r in [(-393,159),(-390,176),(-361,176),(-360,173)]],oak,None,48)
    profile('Leather',[(-431,y,-269,r,r) for y,r in [(-368,173),(-357,180),(-339,169),(-336,152)]],cushion,None,48)
    profile('Rug',[(-431,y,-17,r,r*.74) for y,r in [(-681,755),(-678,780),(-672,778),(-672,751)]],rug,None,80)

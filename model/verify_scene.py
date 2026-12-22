import bpy,json
from pathlib import Path
from mathutils import Matrix
s=bpy.context.scene
assert s.frame_end==324 and s.render.fps==24
cams=[o.name for o in s.objects if o.type=='CAMERA']
maps=[x.name for x in bpy.data.images if x.packed_file]
assert len(cams)==6 and len(maps)>=3
print('Cameras',cams,'packed textures',maps)
data=json.loads((Path(bpy.data.filepath).parents[1]/'tmp/poses.json').read_text())
for tag in ['L','R','body']:
    rig=bpy.data.objects['Performance '+tag]
    assert len(rig.pose.bones)==(4 if tag=='body' else 21)
    error=0
    for f in [1,3,51,80,82,92,160,163,169,244,324]:
        s.frame_set(f)
        for k,m in data[f-1][tag].items():
            if tag!='body' and not k.endswith('-3'):continue
            p=rig.pose.bones[k]
            target=Matrix([m[i::4] for i in range(4)]) @ p.bone.tail_local
            error=max(error,(p.tail-target).length)
    print(tag,'sampled max target delta mm',error)

    assert error<0.1, "Fingertip mismatch between saved Blender animation and practice player"

import json,math
d=json.load(open('local/tmp/default.mhskel'))
v=[tuple(float(i)*100 for i in l.split()[1:]) for l in open('local/tmp/anatomy.obj') if l.startswith('v ')]
W=json.load(open('local/tmp/default_weights.mhw'))['weights']
sub=lambda a,b: [x-y for x,y in zip(a,b)]
dot=lambda a,b: sum(x*y for x,y in zip(a,b))
def norm(a):return [x/math.sqrt(dot(a,a)) for x in a]
def cross(a,b):return [a[i-2]*b[i-1]-a[i-1]*b[i-2] for i in range(3)]
def joint(k,n='head'):
 ids=d['joints'][d['bones'][k+'.L'][n]]
 return [sum(v[i][j] for i in ids)/len(ids) for j in range(3)]
o=joint('wrist')
Y=norm(sub(joint('finger3-1'),o))
Z=norm(cross(sub(joint('finger2-1'),joint('finger5-1')),Y))
X=norm(cross(Y,Z))
def local(p):return tuple(round(dot(axis,sub(p,o)),1) for axis in [X,Y,Z])
# Extract only the left hand and a section of forearm from MakeHuman's CC0 rest mesh.
from collections import defaultdict
from pathlib import Path
groups=defaultdict(dict)
names=['lowerarm02','wrist']+['metacarpal%d'%i for i in range(1,5)]+['finger%d-%d'%(i,j) for i in range(1,6) for j in range(1,4)]
for bone in names+['lowerarm01']:
 for i,w in W[bone+'.L']:
  name='lowerarm02' if bone=='lowerarm01' else bone
  groups[i][name]=groups[i].get(name,0)+w
faces=[]
for l in open('local/tmp/anatomy.obj'):
 if l.startswith('g '): group=l.rstrip()[2:]
 if l.startswith('f ') and group=='body':
  f=[int(p.split('/')[0])-1 for p in l.split()[1:]]
  if all(i in groups and local(v[i])[1]>-125 for i in f): faces.append(f)
keys=sorted(set(sum(faces,[])))
lookup={i:n for n,i in enumerate(keys)}
joints={k:[local(joint(k)),local(joint(k,'tail'))] for k in names}
out=dict(positions=[local(v[i]) for i in keys],weights=[groups[i] for i in keys],faces=[[lookup[i] for i in f] for f in faces],bones=joints)
print('Hand',len(keys),len(faces))
Path('model/palm.json').write_text(json.dumps(out,separators=(',',':')))
Path('model/joints.json').write_text(json.dumps(joints))

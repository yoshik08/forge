"""Generate Forge's compact, clothed, rank-morphable avatar.
Input: MakeHuman core CC0 basemesh + named macro targets (see README).
The mesh and all target data are CC0. Forge's masks and packaging are original.
"""
from pathlib import Path
import argparse, numpy as np, json, base64

arg=argparse.ArgumentParser()
arg.add_argument("assets", type=Path)
arg.add_argument("output", type=Path)
args=arg.parse_args()
root=args.assets

verts=[]; faces=[]; group=""
for line in (root/'base.obj').open():
    parts=line.split()
    if not parts: continue
    if parts[0]=='v': verts.append([float(x) for x in parts[1:4]])
    if parts[0]=='g': group=parts[1]
    if parts[0]=='f' and group in ('body','helper-l-eye','helper-r-eye'):
        ids=[int(x.split('/')[0])-1 for x in parts[1:]]
        for j in range(1,len(ids)-1): faces.append((ids[0],ids[j],ids[j+1],group))
verts=np.array(verts,dtype=np.float64)

def target(name):
    out=np.zeros_like(verts)
    for line in (root/(name+'.target')).open():
        p=line.split()
        if len(p)==4 and p[0].isdigit():
            out[int(p[0])]=[float(x) for x in p[1:]]
    return out

# Blended neutral adult male macro without using the user's ethnicity or biometrics.
male=sum(target(name+'-male-young') for name in ('african','asian','caucasian'))/3
low=target('universal-male-young-minmuscle-averageweight')
high=target('universal-male-young-maxmuscle-averageweight')
base=verts+male+low*.6
delta=(high-low*.6)*.9
GROUPS=['chest','frontdelts','sidedelts','reardelts','upperback','lats','biceps','triceps','forearms','core','quads','hamstrings','glutes','calves']
# Use raw basemesh landmarks so the masks remain stable across shape changes.
def smooth(a,b,x):
    t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def bell(x,c,w): return np.exp(-.5*((x-c)/w)**2)
x=np.abs(verts[:,0]);y=verts[:,1];z=verts[:,2]
arm=smooth(1.3,2.05,x)*smooth(1.95,2.75,y)*(1-smooth(5.45,6.2,y))
arm*=1-smooth(3.95,4.55,x)*smooth(1.9,3.0,3.0-y+.5)
# Hands and face do not grow with training.
arm*=1-smooth(4.15,4.55,x)
shoulder=arm*bell(x,1.92,.57)*bell(y,5.0,.65)
upperarm=arm*bell(x,2.63,.66)*bell(y,4.12,.64)
forearm=arm*bell(x,3.56,.63)*bell(y,3.09,.60)
torso=(1-smooth(1.45,2.22,x))*(1-smooth(5.4,6.0,y))*smooth(.1,.9,y)
front=smooth(-.05,.8,z)
back=1-front
leg=(1-smooth(.1,.9,y))*smooth(-8.03,-7.18,y)
thigh=leg*smooth(-4.25,-3.45,y)*(1-smooth(.1,.95,y))
lowleg=leg*(1-smooth(-4.1,-3.25,y))
legfront=smooth(.02,.72,z)
shoulderfront=smooth(.0,.65,z);shoulderback=1-shoulderfront
# Gaussian membership, with adjacent overlapping masks.
weights=np.stack([
 torso*bell(y,4.24,.76)*front*1.8,
 shoulder*shoulderfront*2.2,
 shoulder*bell(z,.22,.40)*bell(x,2.1,.4)*2.7,
 shoulder*shoulderback*2.2,
 torso*bell(y,4.65,.85)*back*1.7,
 torso*bell(y,2.95,1.07)*bell(x,1.08,.58)*back*2.4,
 upperarm*smooth(.0,.58,z)*2.65,
 upperarm*(1-smooth(.0,.58,z))*2.4,
 forearm*2.5,
 torso*bell(y,2.12,1.10)*(front+.27*back)*1.65,
 thigh*legfront*1.8,
 thigh*(1-legfront)*bell(y,-2.25,1.3)*1.9,
 leg*bell(y,-.45,.83)*(1-legfront)*2.5,
 lowleg*bell(y,-5.25,1.25)*2.1
],axis=1)
# Select the two strongest masks, normalize, and damp displacement at unmapped extremities.
order=np.argsort(weights,axis=1)[:,-2:][:,::-1]
picked=np.take_along_axis(weights,order,axis=1)
confidence=np.clip(picked.sum(1)*1.8,0,1)
mix=np.divide(picked[:,0],picked.sum(1),out=np.ones(len(verts)),where=picked.sum(1)>1e-8)
# Localize big muscle growth while keeping jaw, fingers, ankle, and feet stable.
confidence*=1-smooth(5.62,6.15,y)
confidence*=smooth(-7.7,-7.1,y)
confidence*=1-smooth(4.08,4.62,x)
delta*=confidence[:,None]
# Clothe the model in opaque high-waisted athletic shorts. Explicit genital helper geometry is excluded.
# The body basemesh has no genital helper faces in the rendered surface.
shorts=smooth(-2.6,-2.51,y)*(1-smooth(.75,.85,y))
shorts*=1-smooth(1.8,2.2,x)*(smooth(1.0,2.0,y))
waist=bell(y,.79,.09)*shorts
# Include the two eyes (neutral sculpted mannequin surface).
eye_indices=set(i for a,b,c,g in faces if g!='body' for i in (a,b,c))
material=np.where(shorts>.45,1,0).astype(np.uint8)
for i in eye_indices: material[i]=2
# Map only referenced surface vertices. Keep eye and body geometry separate.
used=sorted(set(i for a,b,c,g in faces for i in (a,b,c)))
remap=np.full(len(verts),-1,dtype=np.int32);remap[used]=np.arange(len(used))
tri=np.array([(remap[a],remap[b],remap[c]) for a,b,c,g in faces],dtype='<u2')
B=base[used];D=delta[used];center=(B[:,1].max()+B[:,1].min())/2
scale=1.82/(B[:,1].max()-B[:,1].min())
B[:,1]-=center;B[:,2]-=.42
B*=scale;D*=scale
# Quantization scale leaves sub-millimeter resolution at model size.
quant=10000
baseq=np.round(B*quant).astype('<i2');deltaq=np.round(D*quant).astype('<i2')
groups=np.column_stack((order[used],np.round(mix[used]*255).astype(np.uint8),np.round(confidence[used]*255).astype(np.uint8))).astype(np.uint8)
shade=np.column_stack((material[used],np.round(waist[used]*255).astype(np.uint8))).astype(np.uint8)
def enc(arr):return base64.b64encode(arr.tobytes()).decode()
out={'version':1,'quant':quant,'vertexCount':len(used),'triangles':len(tri),'groups':GROUPS,'base':enc(baseq),'delta':enc(deltaq),'masks':enc(groups),'materials':enc(shade),'indices':enc(tri),'credit':'MakeHuman core CC0 basemesh and macro morph targets. https://github.com/makehumancommunity/makehuman/blob/master/LICENSE.md'}
args.output.write_text(json.dumps(out,separators=(',',':')))
print(f"{len(used)} vertices, {len(tri)} triangles, {args.output.stat().st_size:,} bytes")
for j,g in enumerate(GROUPS):
    a=order[used,0]==j
    print(g, int(a.sum()), round(float(np.linalg.norm(D[a],axis=1).max())*1000,1) if a.any() else 0)

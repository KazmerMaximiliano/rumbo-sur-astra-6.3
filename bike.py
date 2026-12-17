import bpy,numpy as np,json,os
from collections import defaultdict
from mathutils import Vector
s=bpy.context.scene;s.frame_set(1)
oblist=[o for c in bpy.data.collections if c.name[:2].isnumeric() for o in c.objects if o.type in ['MESH','FONT','CURVE','SURFACE'] and not o.hide_render]
for o in oblist:
    for m in o.modifiers:
        if m.type=='BEVEL':m.segments=1
        if m.type=='SUBSURF':m.levels=min(1,m.levels)
    if o.type=='MESH' and len(o.data.vertices)>40:
        k=o.modifiers.new('Juego','DECIMATE')
        k.ratio=(.13 if len(o.data.vertices)>500 else .22)
        if 'Banda ·' in o.name or 'Depósito' in o.name:k.ratio=.22
        if any(t in o.name.lower() for t in ('rosca','cadena','estría','tornillo','arandela','perno')):k.ratio=.08
        if o.users_collection[0].name[:2] in ('14','15','16','18','19','20'):
            k.ratio=max(k.ratio,.45)
bpy.context.view_layer.update()
dg=bpy.context.evaluated_depsgraph_get()
print('R7',s.statistics(bpy.context.view_layer), [c.name for c in bpy.data.collections])
for o in oblist:
    if o.name.startswith(('Puño.005','Estribo · tacos','Banda · bloques','Tapizado acanalado','Piloto · lente','Agarradera · ala','Espejo ·')):
        print(o.name, [tuple(round(1000*v) for v in (min(col),max(col))) for col in zip(*[o.matrix_world@Vector(p) for p in o.bound_box])])
parts=defaultdict(list)
for orig in oblist:
    o=orig.evaluated_get(dg)
    a=o.to_mesh()
    if not a or not len(a.polygons):continue
    a.calc_loop_triangles()
    group=0
    if o.parent:
        if o.parent.name.startswith('Rueda delantera'):group=1
        if o.parent.name.startswith('Rueda trasera'):group=2
        if o.parent.name.startswith('Dirección'):group=3
    def attr(seq,key,n=3,dt=np.float32):
        A=np.empty(len(seq)*n,dtype=dt);seq.foreach_get(key,A);return A.reshape(-1,n)
    rot=np.array([[0,1,0],[0,0,1],[1,0,0]])
    M=np.asarray(o.matrix_world)
    P=(attr(a.vertices,'co')@M[:3,:3].T+M[:3,3])@rot.T - [.0,0,.7175]
    L=attr(a.loop_triangles,'loops',3,np.int32)
    V=attr(a.loops,'vertex_index',1,np.int32).ravel()[L]
    N=attr(a.corner_normals,'vector')@np.linalg.pinv(M[:3,:3])@rot.T
    N/=np.maximum(1e-8,np.linalg.norm(N,axis=1,keepdims=True))
    mats=attr(a.loop_triangles,'material_index',1,np.int32).ravel()
    for i in np.unique(mats):
        m=a.materials[i] if len(a.materials)>i else None
        if not m: continue
        n=next((n for n in m.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if not n:continue
        col=np.array(n.inputs['Base Color'].default_value[:3])
        metal=n.inputs['Metallic'].default_value
        rough=n.inputs['Roughness'].default_value
        kind=0
        if 'Barniz transparente' in m.name or 'Policarbonato óptico' in m.name:kind=6
        elif m.name.startswith('Piloto') and 'ABS' not in m.name: 
            kind=2 if any(key in m.name for key in ('Guía','Reflejos')) else 5
        elif 'Cúpula' in m.name or 'Cristal' in m.name: kind=1
        elif 'Freno' in m.name or 'Rubí' in m.name or 'Tulipa' in m.name: kind=2
        elif 'Lámina de reflexión' in m.name:kind=3
        elif metal>.61:kind=4
        elif rough<.38:kind=5
        if 'Azul Aurora' in m.name:col=[.008,.18,.50]
        if 'Plata satén' in m.name:col=[.52,.55,.60]
        if 'Oro' in m.name:col=[1,.49,.035]
        B=V[mats==i].ravel();C=L[mats==i].ravel()
        packed=np.rint(P[B]*21500)
        assert np.abs(packed).max() < 32767, orig.name
        pts=packed.astype('i2').view('u1').reshape(-1,6)
        norm=np.rint(N[C]*127).astype('i1').view('u1').reshape(-1,3)
        colors=np.broadcast_to(np.rint(np.sqrt(col)*255).astype('u1'),(len(B),3))
        parts[group,kind].append(np.concatenate((pts,norm,colors),axis=1))
    o.to_mesh_clear()
meta=[]
with open('moto.bin','wb') as f:
    for (g,k),l in sorted(parts.items()):
        arr=np.vstack(l)
        un,ii=np.unique(arr.view('V12').ravel(),return_inverse=True)
        meta.append([g,k,len(un),len(arr)])
        f.write(un.tobytes());f.write(ii.astype('u4').tobytes())
print('moto',meta,sum(a[-1]//3 for a in meta))
json.dump(meta,open('moto.json','w'))

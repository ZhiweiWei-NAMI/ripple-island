"""Editable low-poly papercraft geometry and armature assembly for Ripple Island."""
import math as m
import bpy, bmesh
from mathutils import Vector

PAPER={}
def pmat(name, hexcol, emission=0):
    if name in PAPER:return PAPER[name]
    key=hexcol.lstrip('#')
    def linear(n):
        x=int(n,16)/255
        return x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4
    rgb=[linear(key[i:i+2]) for i in (0,2,4)]
    mat=bpy.data.materials.new(name);mat.diffuse_color=(*rgb,1);mat.use_nodes=True
    n=mat.node_tree.nodes;l=mat.node_tree.links; b=n.get('Principled BSDF')
    b.inputs['Roughness'].default_value=.85
    b.inputs['Specular IOR Level'].default_value=.24
    n1=n.new('ShaderNodeTexNoise');n1.inputs['Scale'].default_value=42;n1.inputs['Detail'].default_value=2.2
    n1.inputs['Roughness'].default_value=.68
    t=n.new('ShaderNodeTexCoord');l.new(t.outputs['Generated'],n1.inputs['Vector'])
    ramp=n.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position=.16;ramp.color_ramp.elements[0].color=(*(min(1,x*.66) for x in rgb),1)
    ramp.color_ramp.elements[1].position=.84;ramp.color_ramp.elements[1].color=(*(min(1,x*1.22) for x in rgb),1)
    l.new(n1.outputs['Fac'],ramp.inputs['Fac']);l.new(ramp.outputs['Color'],b.inputs['Base Color'])
    bump=n.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.115;bump.inputs['Distance'].default_value=.029
    l.new(n1.outputs['Fac'],bump.inputs['Height']);l.new(bump.outputs['Normal'],b.inputs['Normal'])
    if emission:
        b.inputs['Emission Color'].default_value=(*rgb,1);b.inputs['Emission Strength'].default_value=emission
    PAPER[name]=mat
    return mat

def lerp(a,b,t):return a+(b-a)*t
def cols(points):return [Vector(x) for x in points]
def coll(name):
    c=bpy.data.collections.new(name);bpy.context.scene.collection.children.link(c);return c
def apply_rot(co, center, rx=0,ry=0,rz=0):
    from mathutils import Euler
    return Vector(center)+Euler(tuple(m.radians(v) for v in (rx,ry,rz))).to_matrix()@Vector(co)

class Craft:
    def __init__(self,key,label):
        self.key=key; self.label=label;self.bones={}; self.meshes=[];self.attach={}
        self.skin=coll('02  |  Editable papercraft parts')
        self.ctrl=coll('01  |  Armature and anchors')
        self.bone('root',(0,0,0),None)
        self.anchor('anchor.ground','root',(0,0,0))
    def bone(self,k,head,par='body',*, length=.22,deform=True):
        self.bones[k]=(tuple(head),par,length,deform);return k
    def anchor(self,name,bone,xyz):
        self.attach[name]=self.bone(name,xyz,bone,length=.09,deform=False);return name
    def mesh(self,name,verts,faces,mats,bone,face_mats=None,weights=None):
        d=bpy.data.meshes.new(name);d.from_pydata(verts,[],faces);d.update()
        for mat in mats:d.materials.append(mat)
        for i,f in enumerate(d.polygons):
            if face_mats:f.material_index=face_mats[i]
        bm=bmesh.new();bm.from_mesh(d);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        bm.to_mesh(d);bm.free()
        ob=bpy.data.objects.new(name,d);self.skin.objects.link(ob)
        self.meshes.append((ob,bone,weights));return ob
    def ico(self,n,center,scale,mat,bone,sub=2,rot=(0,0,0),cap=None):
        b=bmesh.new();bmesh.ops.create_icosphere(b,subdivisions=sub,radius=1)
        b.verts.ensure_lookup_table();b.verts.index_update()
        vs=[apply_rot([v.co[i]*scale[i] for i in range(3)],center,*rot) for v in b.verts]
        if cap is not None:
            for v in vs:v.z=max(v.z,cap)
        fs=[tuple(v.index for v in f.verts) for f in b.faces];b.free()
        return self.mesh(n,vs,fs,[mat],bone)
    def tube(self,n,p,rs,materials,bone,sides=7,weights=None, stripe=None,normal=None):
        p=cols(p);vs=[];fs=[];ms=[]
        for i,c in enumerate(p):
            axis=(p[min(i+1,len(p)-1)]-p[max(i-1,0)]).normalized()
            normal_ref=Vector(normal or (1,0,0))
            if abs(axis.dot(normal_ref))>.985:normal_ref=Vector((0,0,1))
            u=(normal_ref-axis*axis.dot(normal_ref)).normalized();v=axis.cross(u).normalized()
            r=rs[i];a,bb=r if isinstance(r,(list,tuple)) else (r,r)
            for k in range(sides):
                th=2*m.pi*k/sides
                vs.append(c+u*(a*m.cos(th))+v*(bb*m.sin(th)))
        fs.append(tuple(range(sides))[::-1]); ms.append(0)
        for j in range(len(p)-1):
            for k in range(sides):
                a=j*sides+k; b=j*sides+(k+1)%sides
                fs.append((a,b,b+sides,a+sides)); ms.append(stripe[j] if stripe is not None else (k%len(materials) if len(materials)>1 else 0))
        fs.append(tuple(range((len(p)-1)*sides,len(p)*sides))); ms.append(0)
        ww=None if weights is None else [w for w in weights for _ in range(sides)]
        return self.mesh(n,vs,fs,materials,bone,ms,ww)
    def fold(self,n,pts,ridge,depth,mats,bone):
        """Thick paper polygon with origami ridged face and beveled-looking back silhouette."""
        base=cols(pts);mid=sum(base,Vector((0,0,0)))/len(base)
        verts=base+[mid+Vector(ridge)]+[v+Vector(depth) for v in base]
        j=len(base);f=[];ma=[]
        for i in range(j):
            k=(i+1)%j
            f.extend([(i,k,j),(i,j+i+1,j+k+1,k)]);ma.extend([i%len(mats),min(1,len(mats)-1)])
        f.append(tuple(range(j+1,2*j+1)));ma.append(0)
        return self.mesh(n,verts,f,mats,bone,ma)
    def leaf(self,n,p,q,w,mats,bone,face=(0,-1,0),notch=False):
        p,q=Vector(p),Vector(q); axis=(q-p); d=Vector(face).normalized(); side=axis.cross(d).normalized()
        at=lambda t,z:p+axis*t+side*z*w
        if notch:
            pts=[p,at(.18,.52),at(.25,1.02),at(.38,.68),at(.56,1.),at(.62,.51),at(.81,.49),q,
                 at(.68,-.42),at(.57,-.92),at(.43,-.63),at(.25,-.98),at(.16,-.37)]
        else:
            pts=[p,at(.42,1.0),at(.72,.74),q,at(.65,-.84),at(.38,-.95)]
        return self.fold(n,pts,d*w*.23,-d*w*.17,mats,bone)
    def cyl(self,n,center,r,z,sides,mats,bone,top=None,rotation_deg=0):
        x,y,h=center; top=r if top is None else top
        v=[]
        for k,(level,rr) in enumerate([(h-z/2,r),(h+z/2,top)]):
            for i in range(sides):
                a=2*m.pi*i/sides+m.radians(rotation_deg)
                v.append((x+rr*m.cos(a),y+rr*m.sin(a),level))
        faces=[tuple(range(sides))[::-1],tuple(range(sides,sides*2))]
        ix=[0,0]
        for i in range(sides):
            j=(i+1)%sides
            faces.append((i,j,j+sides,i+sides));ix.append(i%len(mats))
        return self.mesh(n,v,faces,mats,bone,ix)
    def finish(self):
        d=bpy.data.armatures.new(self.label+' • Armature');a=bpy.data.objects.new(self.label+' • Pose Rig',d)
        self.ctrl.objects.link(a);a.show_in_front=True;d.display_type='STICK'
        a['rig_id']=self.key;a['rig_format']='ripple.character-rig.v1'
        a['game_front']='-Y / S';a['game_floor_z']=0.
        bpy.context.view_layer.objects.active=a;a.select_set(True)
        bpy.ops.object.mode_set(mode='EDIT')
        for k,(h,par,n,deform) in self.bones.items():
            b=d.edit_bones.new(k);b.head=h;b.tail=(h[0],h[1]+n,h[2]);b.roll=0
            if par:b.parent=d.edit_bones[par]
            b.use_deform=deform
        bpy.ops.object.mode_set(mode='OBJECT')
        for ob,k,weights in self.meshes:
            mod=ob.modifiers.new('Skin / normalized weights','ARMATURE');mod.object=a;mod.use_deform_preserve_volume=True
            ob.parent=a
            if weights is None:
                vg=ob.vertex_groups.new(name=k);vg.add(list(range(len(ob.data.vertices))),1,'REPLACE')
            else:
                grouping={}
                for i,v in enumerate(weights):
                    for key,x in v.items():grouping.setdefault(key,[]).append((i,x))
                for key,entries in grouping.items():
                    vg=ob.vertex_groups.new(name=key)
                    for i,x in entries:vg.add([i],x,'REPLACE')
        for k in self.bones:
            a.pose.bones[k].rotation_mode='XYZ'
        self.rig=a
        return a

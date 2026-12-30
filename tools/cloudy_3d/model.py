"""Cloudy, his hats and his clothes as Blender models. Shapes follow lib/cloudy-shape.ts."""
import bpy, bmesh, math, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene; s.render.engine='CYCLES'; s.cycles.device='CPU'
    s.cycles.use_denoising=True; s.cycles.denoiser='OPENIMAGEDENOISE'
    s.cycles.use_adaptive_sampling=True; s.cycles.adaptive_threshold=.03
    s.cycles.max_bounces=6; s.cycles.transparent_max_bounces=8
    s.view_settings.view_transform='Khronos PBR Neutral'; s.view_settings.exposure=0
    s.render.threads_mode='AUTO'
    return s
def hexc(h):
    h=h.lstrip('#'); c=[int(h[i:i+2],16)/255 for i in (0,2,4)]
    return tuple((v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for v in c)+(1,)
M={}
def mat(name,color='#ffffff',rough=.45,metal=0,sss=0,coat=0,emit=0,trans=0,alpha=1,sheen=0):
    k=(name,color,rough,metal,emit,alpha)
    if k in M:
        try: M[k].name; return M[k]
        except ReferenceError: pass
    m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; I=b.inputs
    I['Base Color'].default_value=hexc(color); I['Roughness'].default_value=rough; I['Metallic'].default_value=metal
    I['Subsurface Weight'].default_value=sss; I['Subsurface Radius'].default_value=(.3,.2,.12)
    I['Coat Weight'].default_value=coat; I['Coat Roughness'].default_value=.08
    I['Transmission Weight'].default_value=trans; I['Alpha'].default_value=alpha; I['Sheen Weight'].default_value=sheen
    if emit: I['Emission Color'].default_value=hexc(color); I['Emission Strength'].default_value=emit
    M[k]=m; return m
def finish(o,m=None,parent=None,smooth=True):
    if m: o.data.materials.clear(); o.data.materials.append(m)
    if smooth and o.type=='MESH':
        for p in o.data.polygons: p.use_smooth=True
    if parent: o.parent=parent
    return o
def empty(loc=(0,0,0),parent=None,scale=1,rot=(0,0,0)):
    e=bpy.data.objects.new('g',None); bpy.context.collection.objects.link(e); e.location=loc; e.scale=(scale,)*3; e.rotation_euler=rot; e.parent=parent; return e
def sphere(loc,r,m,parent=None,seg=48):
    r=r if isinstance(r,(tuple,list)) else (r,r,r)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg,ring_count=seg//2,radius=1,location=loc); o=bpy.context.object; o.scale=r; return finish(o,m,parent)
def cyl(loc,r,h,m,parent=None,r2=None,bevel=.03,rot=(0,0,0),v=96):
    bpy.ops.mesh.primitive_cone_add(vertices=v,radius1=r,radius2=r if r2 is None else r2,depth=h,location=loc,rotation=rot); o=bpy.context.object
    if bevel: b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=5; b.limit_method='ANGLE'
    finish(o,m,parent); o.modifiers.new('w','WEIGHTED_NORMAL'); return o
def box(loc,size,m,parent=None,bevel=.04,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot); o=bpy.context.object; o.scale=size
    bpy.context.view_layer.update(); o.data.transform(Matrix.Diagonal((*size,1))); o.scale=(1,1,1)
    if bevel: b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=5
    return finish(o,m,parent,smooth=bool(bevel)) 
def torus(loc,R,r,m,parent=None,rot=(0,0,0),scale=(1,1,1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R,minor_radius=r,major_segments=96,minor_segments=20,location=loc,rotation=rot); o=bpy.context.object; o.scale=scale; return finish(o,m,parent)
def tube(pts,r,m,parent=None,radii=None,bez=True,cyclic=False,res=12):
    c=bpy.data.curves.new('c','CURVE'); c.dimensions='3D'; c.bevel_depth=r; c.bevel_resolution=8; c.use_fill_caps=True; c.resolution_u=res
    s=c.splines.new('NURBS' if bez else 'POLY'); s.points.add(len(pts)-1)
    for i,p in enumerate(pts): s.points[i].co=(*p,1); s.points[i].radius=radii[i] if radii else 1
    if bez: s.use_endpoint_u=True; s.order_u=min(4,len(pts))
    s.use_cyclic_u=cyclic
    o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o); o.data.materials.append(m); o.parent=parent; return o
def extrude(pts,depth,m,parent=None,loc=(0,0,0),bevel=.03,scale=1):
    me=bpy.data.meshes.new('e'); bm=bmesh.new(); f=bm.faces.new([bm.verts.new((x*scale,0,z*scale)) for x,z in pts])
    r=bmesh.ops.extrude_face_region(bm,geom=[f]); bmesh.ops.translate(bm,vec=(0,depth,0),verts=[v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    o=bpy.data.objects.new('e',me); bpy.context.collection.objects.link(o); o.location=loc
    b=o.modifiers.new('b','BEVEL'); b.width=bevel; b.segments=5
    return finish(o,m,parent,smooth=False)
def star(R,r=.45,n=5): return [(math.sin(i*math.pi/n)*(R if i%2==0 else R*r),math.cos(i*math.pi/n)*(R if i%2==0 else R*r)) for i in range(2*n)]
def remesh(parts,m,parent=None,vox=.05,smooth=10,squash=None):
    bpy.ops.object.select_all(action='DESELECT')
    for p in parts: p.select_set(True)
    bpy.context.view_layer.objects.active=parts[0]
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True); bpy.ops.object.join(); o=bpy.context.object
    a=o.modifiers.new('r','REMESH'); a.mode='VOXEL'; a.voxel_size=vox
    a=o.modifiers.new('s','SMOOTH'); a.factor=.5; a.iterations=smooth
    bpy.ops.object.modifier_apply(modifier='r'); bpy.ops.object.modifier_apply(modifier='s')
    return finish(o,m,parent)
P=lambda x,y:((x-60)/20,(77-y)/20)
def cloudbody():
    parts=[]
    for x,y,r in ((49,39,25),(85,48,22),(102,62,15),(26,57,21),(60,56,20),(76,58,19)):
        X,Z=P(x,y); parts.append(sphere((X,0,Z),(r/20,r/20*.82,r/20),None,seg=40))
    bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.62,depth=3.7,location=(.02,0,.6),rotation=(0,math.pi/2,0)); parts.append(bpy.context.object)
    o=remesh(parts,None,vox=.045,smooth=14)
    for v in o.data.vertices:
        if v.co.z<.12: v.co.z=.12+(v.co.z-.12)*.35
    s=o.modifiers.new('ss','SUBSURF'); s.levels=1; s.render_levels=1
    return o
SKIN={'classic':('#fbfdff','#b4c6e2'),'dawn':('#ffe6d9','#f09a9a'),'candy':('#ffd6e6','#f089b6'),'lavender':('#e8defc','#a98fe0'),
 'sky':('#d4ebff','#74b2ec'),'mint':('#d6f6e5','#78c6a3'),'gold':('#fff0cd','#f6b765'),'night':('#6c7ec4','#2f3b74')}
def skinmat(skin):
    m=mat('skin'+skin,SKIN[skin][0],rough=.5,sss=.25,coat=.25,sheen=.3); n=m.node_tree; b=n.nodes['Principled BSDF']
    tc=n.nodes.new('ShaderNodeTexCoord'); sep=n.nodes.new('ShaderNodeSeparateXYZ'); n.links.new(tc.outputs['Object'],sep.inputs[0])
    mr=n.nodes.new('ShaderNodeMapRange'); mr.inputs[1].default_value=-.1; mr.inputs[2].default_value=1.5; n.links.new(sep.outputs[2],mr.inputs[0])
    mix=n.nodes.new('ShaderNodeMix'); mix.data_type='RGBA'; n.links.new(mr.outputs[0],mix.inputs[0]); mix.inputs[6].default_value=hexc(SKIN[skin][1]); mix.inputs[7].default_value=hexc(SKIN[skin][0]); last=mix.outputs[2]
    for cx in (30,92):
        X,Z=P(cx,58); d=n.nodes.new('ShaderNodeVectorMath'); d.operation='DISTANCE'; n.links.new(tc.outputs['Object'],d.inputs[0]); d.inputs[1].default_value=(X,-.82,Z)
        q=n.nodes.new('ShaderNodeMapRange'); q.interpolation_type='SMOOTHSTEP'; q.inputs[1].default_value=.12; q.inputs[2].default_value=.52; q.inputs[3].default_value=.75; q.inputs[4].default_value=0; n.links.new(d.outputs['Value'],q.inputs[0])
        x=n.nodes.new('ShaderNodeMix'); x.data_type='RGBA'; n.links.new(q.outputs[0],x.inputs[0]); n.links.new(last,x.inputs[6]); x.inputs[7].default_value=hexc('#ff7fa6'); last=x.outputs[2]
    n.links.new(last,b.inputs['Base Color']); return m
class Figure:
    """Cloudy split into parts, so every colour, hat and garment can be combined."""
    def __init__(self):
        self.g=empty(); self.body=finish(cloudbody(),None,self.g); me=self.body.data
        self.bvh=BVHTree.FromPolygons([v.co for v in me.vertices],[p.vertices for p in me.polygons])
    def front(self,x,y):
        X,Z=P(x,y); h=self.bvh.ray_cast(Vector((X,-5,Z)),Vector((0,1,0))); return Vector((X,h[0].y if h[0] else -.55,Z))
    def ring(self,z,out=.09,slope=.16,n=120):
        """Points around the body; the line rises towards the back like a collar."""
        pts=[]
        for a in range(n):
            t=a/n*2*math.pi; d=Vector((math.cos(t),math.sin(t),0)); q=z; h=None
            for _ in range(4):
                h=self.bvh.ray_cast(d*5+Vector((0,0,max(q,.2))),-d)
                if h[0]: q=z+slope*h[0].y
            if h[0]: pts.append((h[0].x+d.x*out,h[0].y+d.y*out,q))
        return pts
    def hands(self,skin):
        m=mat('hand'+skin,SKIN[skin][0],rough=.5,sss=.2,coat=.2)
        for x in (9,114): p=self.front(x,62); sphere((p.x+(-.1 if x<60 else .1),-.46,p.z),(.3,.28,.28),m,self.g)
    def marks(self,skin):
        """Stars and sprinkles of the special colours, set into the surface."""
        if skin=='night': items=[(24,49,.1,'#fff6c9'),(95,50,.09,'#fff6c9'),(42,30,.05,'#fff6c9'),(92,38,.06,'#fff6c9'),(62,33,.05,'#fff6c9'),(20,60,.05,'#fff6c9')]
        elif skin=='gold': items=[(33,38,.11,'#fffbe0'),(99,54,.09,'#fffbe0')]
        else: items=[]
        for x,y,s_,c in items: p=self.front(x,y); extrude(star(s_,.42,4),.05,mat('mark'+c,c,rough=.3,emit=.6),self.g,loc=(p.x,p.y-.03,p.z),bevel=.008)
        if skin=='candy':
            for x,y,a,c in ((46,30,.5,'#ffffff'),(63,30,2.1,'#8fd3ff'),(31,42,1.2,'#fff2a6'),(92,38,2.7,'#ffffff'),(20,56,.7,'#8fd3ff'),(103,57,2.1,'#fff2a6')):
                p=self.front(x,y); dx,dz=math.cos(a)*.08,math.sin(a)*.08; tube([(p.x-dx,p.y-.02,p.z-dz),(p.x,p.y-.02,p.z),(p.x+dx,p.y-.02,p.z+dz)],.035,mat('spr'+c,c,rough=.4),self.g)
    def eyes(self,part):
        white=mat('eye','#ffffff',rough=.12,coat=1); dark=mat('pupil','#17223f',rough=.08,coat=1); shine=mat('shine','#ffffff',emit=1.6)
        for x in (45,77):
            p=self.front(x,48)
            if part=='eyes': sphere((p.x,p.y+.06,p.z),(.43,.15,.48),white,self.g)
            else:
                sphere((p.x,p.y-.05,p.z-.02),(.255,.09,.335),dark,self.g); sphere((p.x+.09,p.y-.13,p.z+.13),(.095,.03,.095),shine,self.g,24); sphere((p.x-.09,p.y-.125,p.z-.14),(.045,.02,.045),shine,self.g,24)
    def lids(self,closed):
        ink=mat('ink','#232f4d',rough=.35); s_=-1 if closed else 1
        for x in (45,77): tube([(self.front(x,48).x+dx,self.front(x+dx*20,48-dz*20*s_).y-.03,self.front(x,48).z+dz*s_) for dx,dz in ((-.33,-.12),(-.2,.17),(0,.27),(.2,.17),(.33,-.12))],.065,ink,self.g)
    def mouth(self):
        p=self.front(61,62); tube([(p.x+dx,self.front(61+dx*20,62-dz*20).y-.02,p.z+dz) for dx,dz in ((-.3,.11),(-.13,-.08),(.13,-.08),(.3,.11))],.055,mat('ink','#232f4d',rough=.35),self.g)
    def moustache(self):
        br=mat('stache','#7a4526',rough=.38,coat=.4)
        for q in (-1,1):
            pts=[]
            for x,y in ((61,57),(66,54.5),(72,56),(77,60.5),(81,56.5)): p=self.front(61+(x-61)*q,y+1); pts.append((p.x,p.y-.08,p.z))
            tube(pts,.165,br,self.g,radii=[.75,1.2,1.1,.65,.12])
    def glasses(self):
        f=mat('frame','#1b1b22',rough=.15,coat=1); l=mat('lens','#27406e',rough=.04,coat=1)
        for x in (45,77): p=self.front(x,48); cyl((p.x,p.y-.2,p.z),.52,.08,l,self.g,rot=(math.pi/2,0,0)); torus((p.x,p.y-.2,p.z),.54,.075,f,self.g,rot=(math.pi/2,0,0))
        a,b=self.front(56,46),self.front(66,46); tube([(a.x,a.y-.24,a.z),((a.x+b.x)/2,min(a.y,b.y)-.27,a.z+.08),(b.x,b.y-.24,b.z)],.07,f,self.g)
        for x,q in ((34,-1),(88,1)): p=self.front(x,47); tube([(p.x,p.y-.2,p.z),(p.x+q*.35,p.y+.15,p.z+.04),(p.x+q*.7,p.y+.75,p.z+.02)],.06,f,self.g)
    def bow(self): p=self.front(92,30); bow(empty((p.x+.05,p.y+.15,p.z+.05),self.g,scale=.62,rot=(0,.25,0)))
    def balloon(self):
        red=mat('ball','#ef4a63',rough=.12,coat=1); x,z=3.3,4.55
        sphere((x,-.1,z),(.72,.72,.86),red,self.g); cyl((x,-.1,z-.93),.13,.16,red,self.g,r2=.03,bevel=0); tube([(x,-.1,z-1),(x+.12,-.15,z-1.7),(x-.2,-.3,z-2.4),(2.75,-.5,.85)],.022,mat('string','#f4f4f8',rough=.5),self.g)
def drawn(name,folder):
    """Front projection of the flat garment artwork in the shared art frame."""
    m=bpy.data.materials.new('drawn'+name); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']
    t=n.nodes.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(folder+'/'+name+'.png'); t.extension='CLIP'
    tc=n.nodes.new('ShaderNodeTexCoord'); mp=n.nodes.new('ShaderNodeMapping'); sep=n.nodes.new('ShaderNodeSeparateXYZ'); com=n.nodes.new('ShaderNodeCombineXYZ')
    n.links.new(tc.outputs['Object'],sep.inputs[0]); n.links.new(sep.outputs[0],com.inputs[0]); n.links.new(sep.outputs[2],com.inputs[1]); n.links.new(com.outputs[0],mp.inputs[0])
    mp.inputs['Scale'].default_value=(20/140,20/145,1); mp.inputs['Location'].default_value=(70/140,23/145,0); n.links.new(mp.outputs[0],t.inputs[0]); n.links.new(t.outputs[0],b.inputs['Base Color']); n.links.new(t.outputs[1],b.inputs['Alpha'])
    b.inputs['Roughness'].default_value=.62; b.inputs['Sheen Weight'].default_value=.35; return m
def shell(fig,out,m,keep=None,low=False):
    o=fig.body.copy(); o.data=fig.body.data.copy(); bpy.context.collection.objects.link(o); o.parent=fig.g; o.is_holdout=False; o.modifiers.clear()
    bm=bmesh.new(); bm.from_mesh(o.data)
    for v in bm.verts:
        v.co+=v.normal*out
        if low and v.co.z<.62: v.co.z=.62-(.62-v.co.z)*1.95
    if keep: bmesh.ops.delete(bm,geom=[v for v in bm.verts if not keep(v.co)],context='VERTS')
    bm.to_mesh(o.data); bm.free(); o.modifiers.new('ss','SUBSURF').render_levels=1; return finish(o,m)
def outfit(fig,name,folder):
    g=fig.g; c=lambda n,h,**k:mat(n,h,**k); gold=mat('gold','#f3b63f',rough=.22,metal=1); cloth=dict(rough=.75,sheen=.6)
    if name not in('wings','scarf','swimring'): shell(fig,.1,drawn(name,folder),keep=lambda v:v.z<1.05,low=True)
    if name in('hoodie','dino'):
        col={'hoodie':'#7fb4f2','dino':'#5aa765'}[name]; m=c('hood'+name,col,**cloth); o=shell(fig,.2,m,keep=lambda v:v.y>-.12); s=o.modifiers.new('so','SOLIDIFY'); s.thickness=.16; s.offset=0
    if name=='hoodie':
        for x in (51.5,70.5): p=fig.front(x,70); tube([(p.x,p.y-.2,.3),(p.x,p.y-.26,.05),(p.x,p.y-.24,-.2)],.045,c('cord','#f4f9ff',rough=.6),g); sphere((p.x,p.y-.24,-.24),.07,c('cordend','#33497a'),g,20)
    if name=='dino':
        sp=c('spike','#f9c548',rough=.35,coat=.4)
        for x,y,rr,a in ((26,57,20,-88),(26,57,20,-50),(49,39,25,-70),(49,39,25,48),(85,48,22,14),(85,48,22,46),(85,48,22,76)):
            t=math.radians(a); X,Z=P(x,y); d=Vector((math.sin(t),0,math.cos(t))); o=cyl(tuple(Vector((X,.12,Z))+d*(rr/20+.36)),.27,.5,sp,g,r2=.03,bevel=0); o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
        tube([(2.1,.5,.5),(3.0,.4,.35),(3.55,.3,.8),(3.6,.25,1.5)],.42,c('hooddino','#5aa765',**cloth),g,radii=[1.1,.9,.55,.08])
    if name=='robe':
        tube(fig.ring(.56,.13),.065,gold,g,bez=False,cyclic=True); p=fig.front(61,69); bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.2,location=(.05,p.y-.24,.16)); finish(bpy.context.object,c('gem','#5fe0ee',rough=.05,coat=1),g,smooth=False)
    if name=='scarf':
        m=drawn(name,folder); red=c('scarf','#e4495c',**cloth); white=c('scarfw','#fff3e2',**cloth); pts=fig.ring(.55,.13); tube(pts,.2,red,g,bez=False,cyclic=True)
        for i in range(0,len(pts),10): q=pts[i]; k=pts[(i+1)%len(pts)]; tube([q,k,pts[(i+2)%len(pts)]],.21,white,g,bez=False)
        p=fig.front(39,70); sphere((p.x,p.y-.22,.38),(.32,.24,.28),red,g)
        for j in range(5): box((p.x-.02+.015*j,p.y-.2,.12-.2*j),(.5,.14,.21),white if j%2 else red,g,bevel=.03,rot=(0,.06,0))
    if name=='swimring':
        pts=fig.ring(.36,.3,slope=.05); cor=c('ringc','#f4826b',rough=.18,coat=1); wh=c('ringw','#ffffff',rough=.18,coat=1); n=len(pts); k=20
        for i in range(k): a=i*n//k; tube([pts[(a+j)%n] for j in range(n//k+1)],.36,wh if i%2 else cor,g,bez=False)
        y=c('duck','#f9c548',rough=.25,coat=.8); sphere((3.05,-.45,1.0),(.42,.4,.42),y,g); tube([(2.75,-.35,.45),(2.95,-.4,.7),(3.05,-.45,1.0)],.24,y,g); sphere((3.42,-.55,.93),(.2,.16,.08),c('beak','#f0823c',rough=.3),g,24)
        for q in (-1,1): sphere((3.18+q*.03,-.45+q*.3-.08,1.14),.055,c('ink','#232f4d',rough=.35),g,16)
    if name=='cape':
        m=c('cape','#d8394f',**cloth); me=bpy.data.meshes.new('cape'); vs=[];fs=[]; w,h=40,14
        for j in range(h+1):
            for i in range(w+1): u=i/w*2-1; t=j/h; x=u*(2.35+1.0*t**.8); vs.append((x,.75-.25*u*u+.14*math.sin(i*1.05)*t,1.5-2.05*t+.08*math.sin(i*1.05+1)*t*t))
        for j in range(h):
            for i in range(w): a=j*(w+1)+i; fs.append((a,a+1,a+w+2,a+w+1))
        me.from_pydata(vs,[],fs); o=bpy.data.objects.new('cape',me); bpy.context.collection.objects.link(o); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.06; o.modifiers.new('ss','SUBSURF').render_levels=1; finish(o,m,g)
        tube(fig.ring(.5,.12),.12,m,g,bez=False,cyclic=True); p=fig.front(61,69); cyl((.05,p.y-.24,.2),.25,.1,gold,g,rot=(math.pi/2,0,0)); extrude([(-.02,.16),(-.11,-.02),(-.01,-.02),(-.05,-.16),(.12,.04),(.02,.04),(.08,.16)],.04,c('bolt','#a4591c'),g,loc=(.05,p.y-.32,.2),bevel=.005)
    if name=='astronaut':
        for q in (-1,1): cyl((q*2.72,.55,1.35),.42,1.7,c('tank','#a9b6ca',rough=.3,metal=.6),g,bevel=.2); cyl((q*2.72,.55,1.75),.43,.14,c('tankr','#ff8a72',rough=.4),g,bevel=.02)
        tube(fig.ring(.55,.14),.11,c('collar','#a9b6ca',rough=.25,metal=.7),g,bez=False,cyclic=True)
    if name=='wings':
        w=c('feather','#ffffff',rough=.7,sss=.2,sheen=.4)
        for q in (-1,1):
            for i,(a,l) in enumerate(((.62,1.75),(.3,1.8),(-.02,1.6),(-.36,1.2))):
                b=Vector((q*1.95,.45+.07*i,1.45-.12*i)); d=Vector((q*math.cos(a),0,math.sin(a))); o=sphere(tuple(b+d*l*.55),(l*.6,.09,.26-.02*i),w,g); o.rotation_euler=(0,-q*a if q>0 else a,0)
    if name in('sailor','tuxedo'):
        p=fig.front(61,69); bw=empty((.05,p.y-.24,.12),g,scale=.52); bow(bw,'#e4495c')
    if name in('sweater','rainbow','cape_'): 
        x={'sweater':61,'rainbow':91}[name]; p=fig.front(x,70); extrude(star(.26),.1,gold,g,loc=(p.x,p.y-.26,-.0 if name=='sweater' else .2),bevel=.02)
    if name=='poncho':
        for a in range(-9,10): x=a*.29; p=fig.front(60+x*20,72); tube([(x,p.y-.13,-.32),(x,p.y-.14,-.45),(x,p.y-.13,-.58)],.035,c('fringe','#b48fdf',**cloth),g)
def viking(g,s=1):
    steel=mat('steel','#aab6c8',rough=.25,metal=.9); gold=mat('gold','#f3b63f',rough=.22,metal=1); horn=mat('horn','#f4e3c0',rough=.35,coat=.4,sss=.1)
    o=sphere((0,0,.02),(1.04,.92,1.2),steel,g,64); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,0),plane_no=(0,0,1),clear_inner=True); bm.to_mesh(o.data); bm.free()
    torus((0,0,.05),1.02,.12,gold,g,scale=(1.02,.9,1.15)); tube([(0,-math.cos(a)*.98,.05+math.sin(a)*1.22) for a in [i/20*math.pi for i in range(21)]],.095,gold,g,bez=False)
    for i in range(14):
        a=i/14*6.283; sphere((math.cos(a)*1.15,math.sin(a)*1.02,.06),.045,mat('rivet','#fff0b8',rough=.2,metal=1),g,16)
    for q in (-1,1):
        tube([(q*.9,0,.35),(q*1.35,-.02,.4),(q*1.72,-.05,.8),(q*1.62,-.08,1.5)],.27,horn,g,radii=[1,1,.72,.04]); torus((q*1.0,0,.37),.27,.06,gold,g,rot=(0,math.pi/2,0))
def wizard(g):
    v=mat('wiz','#6a45c9',rough=.7,sheen=.6); gold=mat('gold','#f3b63f',rough=.22,metal=1)
    cyl((0,0,.03),1.45,.1,v,g,bevel=.05); tube([(0,0,.05),(0,0,.9),(.12,0,1.6),(.55,0,2.15),(.95,0,2.0)],1,v,g,radii=[.95,.62,.36,.16,.05]); torus((0,0,.22),.9,.13,gold,g,scale=(1,1,1.2))
    extrude(star(.27),.08,gold,g,loc=(.02,-.86,.8),bevel=.015); extrude(star(.14),.06,gold,g,loc=(-.36,-.72,.55),bevel=.01)
def crown(g):
    gold=mat('gold','#f3b63f',rough=.22,metal=1); red=mat('ruby','#e2304e',rough=.08,coat=1); n=80
    me=bpy.data.meshes.new('cr'); vs=[];fs=[]
    for i in range(n):
        a=i/n*6.283; h=.62+.62*abs(((i/n*5)%1)-.5)*2; vs+=[(math.cos(a)*.92,math.sin(a)*.92,0),(math.cos(a)*1.08,math.sin(a)*1.08,h)]
    for i in range(n): j=(i+1)%n; fs.append((2*i,2*j,2*j+1,2*i+1))
    me.from_pydata(vs,[],fs); o=bpy.data.objects.new('cr',me); bpy.context.collection.objects.link(o); s=o.modifiers.new('s','SOLIDIFY'); s.thickness=.09; b=o.modifiers.new('b','BEVEL'); b.width=.02; b.segments=3; finish(o,gold,g)
    torus((0,0,.06),.94,.1,gold,g)
    for i in range(5): a=i/5*6.283; sphere((math.cos(a)*1.08,math.sin(a)*1.08,1.3),.12,gold,g,24)
    for i in range(10): a=(i+.5)/10*6.283; sphere((math.cos(a)*1.0,math.sin(a)*1.0,.32),.1,red if i%2 else mat('gem','#5fe0ee',rough=.05,coat=1),g,20)
def tophat(g):
    b=mat('silk','#23232b',rough=.32,coat=.5,sheen=.4); cyl((0,0,.04),1.35,.1,b,g,bevel=.05); cyl((0,0,.75),.86,1.4,b,g,r2=.95,bevel=.08); cyl((0,0,.27),.9,.3,mat('band','#d23b52',rough=.5),g,bevel=.03)
def mushroom(g):
    r=mat('mush','#e23b3f',rough=.28,coat=.8); w=mat('dot','#fff6ea',rough=.5)
    o=sphere((0,0,.05),(1.4,1.3,1.25),r,g,64); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,-.02),plane_no=(0,0,1),clear_inner=True); bm.to_mesh(o.data); bm.free(); sphere((0,0,.04),(1.36,1.26,.14),w,g)
    for a,e,q in ((-1.57,.95,.26),(-2.3,.5,.23),(-.85,.45,.24),(-1.6,.25,.17),(-2.9,.75,.2),(-.2,.8,.2),(-2.2,1.2,.15)):
        d=Vector((math.cos(a)*math.cos(e),math.sin(a)*math.cos(e),math.sin(e))); o=sphere((d.x*1.38,d.y*1.28,.05+d.z*1.23),(q,q,.07),w,g,24); o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
def beanie(g):
    b=mat('knit','#f4826b',rough=.9,sheen=1); 
    for i in range(9): h=i/9; torus((0,0,.35+h*.95),max(.06,math.cos(h*1.45)*.93),.115,b,g)
    sphere((0,0,.3),(.95,.95,1.0),b,g); torus((0,0,.14),.95,.2,mat('cuff','#f2f5fb',rough=.9,sheen=1),g,scale=(1,1,1.25)); sphere((0,0,1.5),.34,mat('cuff','#f2f5fb',rough=.9,sheen=1),g)
def party(g):
    cyl((0,0,.95),.92,1.9,mat('party','#8f74e6',rough=.4,coat=.4),g,r2=.03,bevel=0)
    for z,c in ((.35,'#f9c548'),(.85,'#f9c548'),(1.3,'#f9c548')): torus((0,0,z),.92*(1-z/1.95)+.02,.07,mat('pt'+c,c,rough=.4),g)
    sphere((0,0,1.95),.24,mat('pom','#ff9dbd',rough=.8,sheen=1),g); torus((0,0,.03),.92,.09,mat('ptw','#ffffff',rough=.6),g)
def dome(g,r_,h,m,flat=.92,seg=64,z=0):
    o=sphere((0,0,z),(r_,r_*flat,h),m,g,seg); bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=(0,0,0),plane_no=(0,0,1),clear_inner=True); bm.to_mesh(o.data); bm.free(); return o
def cap(g):
    b=mat('capb','#7fb4f2',rough=.7,sheen=.5); n=mat('capn','#33497a',rough=.6,sheen=.4); dome(g,1.04,1.15,b); torus((0,0,.03),1.02,.05,n,g,scale=(1,.92,1)); sphere((0,0,1.14),(.14,.14,.09),n,g,24)
    o=dome(g,1.25,.22,n,flat=1.0); o.location=(.35,-.72,.02); o.scale=(1.0,.85,.16)
    for a in (-.9,0,.9): tube([(math.sin(a)*math.cos(t)*1.05,-math.cos(a)*math.cos(t)*.965,math.sin(t)*1.155) for t in [i/10*1.57 for i in range(11)]],.018,mat('seam','#4d83c9'),g,bez=False)
def beret(g):
    v=mat('beret','#8f74e6',rough=.85,sheen=1); o=sphere((.12,0,.42),(1.42,1.25,.52),v,g); o.rotation_euler=(0,.14,0); torus((0,0,.1),.95,.15,mat('beretb','#c9a5ec',rough=.8,sheen=.8),g,scale=(1,.92,1)); tube([(.1,0,.9),(.12,0,1.05),(.2,0,1.2)],.07,v,g)
def flower(g):
    gr=mat('stem','#4d8f5b',rough=.6); torus((0,0,.12),1.05,.08,gr,g,scale=(1,.92,1)); cs=['#ff9dbd','#ffffff','#c9a5ec','#ffffff','#ff9dbd']
    for i,a in enumerate((-2.75,-2.15,-1.57,-.99,-.39)):
        e=empty((math.cos(a)*1.08,math.sin(a)*1.0,.2),g,rot=(math.pi/2-.35,0,a+math.pi/2))
        for k in range(5): t=k/5*6.283; sphere((math.cos(t)*.19,math.sin(t)*.19,0),(.17,.17,.08),mat('petal'+cs[i],cs[i],rough=.5,sss=.2),e,24)
        sphere((0,0,.06),.12,mat('pollen','#f9c548',rough=.5),e,20)
    for a in (-2.45,-1.86,-1.28,-.7): o=sphere((math.cos(a)*1.12,math.sin(a)*1.04,.3),(.08,.05,.2),mat('leaf','#5aa765',rough=.5),g,20)
def pirate(g):
    k=mat('pir','#2c3245',rough=.6,sheen=.5); gold=mat('gold','#f3b63f',rough=.22,metal=1); w=mat('bone','#f6f8fc',rough=.4); dome(g,1.0,1.05,k)
    pts=[(-1.55,-.05),(-1.62,.5),(-1.05,.42),(-.5,.75),(-.25,1.25),(0,1.36),(.25,1.25),(.5,.75),(1.05,.42),(1.62,.5),(1.55,-.05),(.8,-.25),(0,-.32),(-.8,-.25)]
    extrude(pts,.14,k,g,loc=(0,-1.0,.05),bevel=.05); extrude(pts,.12,k,g,loc=(0,.75,.05),bevel=.05); tube([(x*.97,-1.05,z*.97+.05) for x,z in pts[1:10]],.045,gold,g,bez=False)
    for q in (-1,1): tube([(-.42*q,-1.08,.02),(0,-1.1,.2),(.42*q,-1.08,.38)],.06,w,g)
    sphere((0,-1.1,.5),(.27,.12,.26),w,g,32); box((0,-1.1,.26),(.26,.14,.16),w,g,bevel=.04)
    for q in (-1,1): sphere((q*.1,-1.2,.5),(.075,.04,.085),mat('hole','#20263a'),g,16)
def headphones(g):
    n=mat('hpn','#33497a',rough=.3,coat=.6); b=mat('hpb','#7fb4f2',rough=.35,coat=.6); st=mat('hps','#a9b6ca',rough=.25,metal=.8)
    e=empty((.55,0,-.1),g); tube([(math.cos(t)*2.42,.05,math.sin(t)*1.55-.9) for t in [math.pi*i/24 for i in range(25)]],.14,n,e,bez=False); tube([(math.cos(t)*2.3,.03,math.sin(t)*1.42-.9) for t in [math.pi*(.3+.4*i/16) for i in range(17)]],.16,b,e,bez=False)
    for q in (-1,1): cyl((q*2.42,-.05,-1.25),.58,.34,n,e,rot=(0,math.pi/2,0),bevel=.1); cyl((q*2.62,-.05,-1.25),.42,.16,b,e,rot=(0,math.pi/2,0),bevel=.06); torus((q*2.24,-.05,-1.25),.42,.13,b,e,rot=(0,math.pi/2,0))
def halo(g): torus((0,0,1.0),1.0,.12,mat('halo','#ffd766',rough=.2,emit=1.6),g,rot=(.12,0,0),scale=(1,.9,1))
def bunny(g):
    w=mat('bun','#ffffff',rough=.8,sheen=.8); p=mat('bunp','#ff9dbd',rough=.7,sheen=.5)
    for q in (-1,1): e=empty((q*.48,0,.05),g,rot=(0,q*.2,0)); sphere((0,0,.95),(.34,.18,1.0),w,e); sphere((0,-.12,.92),(.19,.1,.76),p,e)
    tube([(math.cos(t)*1.0,0,math.sin(t)*.26-.02) for t in [math.pi*i/16 for i in range(17)]],.1,w,g,bez=False)
def cat(g):
    s_=mat('cat','#a9b6ca',rough=.8,sheen=.8); p=mat('bunp','#ff9dbd',rough=.7,sheen=.5)
    for q in (-1,1): e=empty((q*.75,0,.05),g,rot=(0,q*.28,0)); extrude([(-.48,-.2),(-.3,.35),(0,.95),(.3,.35),(.48,-.2)],.26,s_,e,loc=(0,-.13,0),bevel=.11); extrude([(-.24,-.08),(0,.58),(.24,-.08)],.06,p,e,loc=(0,-.19,.05),bevel=.025)
    tube([(math.cos(t)*1.0,0,math.sin(t)*.26-.05) for t in [math.pi*i/16 for i in range(17)]],.09,s_,g,bez=False)
def chef(g):
    w=mat('chef','#ffffff',rough=.8,sss=.2); cyl((0,0,.3),.9,.62,mat('chefb','#f5e8d2',rough=.75),g,bevel=.06); parts=[sphere((math.cos(a)*.72,math.sin(a)*.6,1.05+.08*math.sin(a*3)),.55,None,seg=28) for a in [i/7*6.283 for i in range(7)]]+[sphere((0,0,1.35),.72,None,seg=28)]; o=remesh(parts,w,g,vox=.05,smooth=5)
def brim(g,R,m,curl=0,flat=.85):
    o=cyl((0,0,.03),R,.1,m,g,bevel=.045); o.scale=(1,flat,1)
    if curl:
        s_=o.modifiers.new('sub','SUBSURF'); s_.subdivision_type='SIMPLE'; bm=bmesh.new(); bm.free()
        me=bpy.data.meshes.new('b'); vs=[];fs=[]; n=64; k=10
        for j in range(k+1):
            for i in range(n): a=i/n*6.283; q=.6+(R-.6)*j/k; x=math.cos(a)*q; vs.append((x,math.sin(a)*q*flat,.03+curl*max(0,abs(x)/R-.45)**2*2.4))
        for j in range(k):
            for i in range(n): a=j*n+i; b_=j*n+(i+1)%n; fs.append((a,b_,b_+n,a+n))
        me.from_pydata(vs,[],fs); bpy.data.objects.remove(o); o=bpy.data.objects.new('b',me); bpy.context.collection.objects.link(o); t=o.modifiers.new('s','SOLIDIFY'); t.thickness=.09; t.offset=0; o.modifiers.new('ss','SUBSURF').render_levels=1; finish(o,m,g)
def felt(g,m,band):
    parts=[sphere((q*.36,0,.62),(.52,.7,.62),None,seg=32) for q in (-1,1)]+[cyl((0,0,.35),.88,.7,None,bevel=0)]; o=remesh(parts,m,g,vox=.05,smooth=7); o.scale=(1,.92,1); torus((0,0,.22),.9,.1,band,g,scale=(1,.92,1.5))
def explorer(g):
    t=mat('tan','#cfa670',rough=.8,sheen=.5); brim(g,1.5,t); felt(g,t,mat('brown','#8b5a3a',rough=.6)); o=sphere((.85,-.35,.75),(.12,.06,.52),mat('leaf','#5aa765',rough=.5),g,24); o.rotation_euler=(0,.45,0)
def cowboy(g):
    b=mat('brown','#8b5a3a',rough=.7,sheen=.5); brim(g,1.75,b,curl=.75); felt(g,b,mat('tan','#cfa670',rough=.8,sheen=.5)); extrude(star(.17),.06,mat('gold','#f3b63f',rough=.22,metal=1),g,loc=(0,-.98,.24),bevel=.01)
def sprout(g):
    gr=mat('leaf','#5aa765',rough=.4,coat=.4,sss=.1); tube([(-.05,0,-.05),(-.08,0,.4),(.05,0,.85)],.085,mat('stem','#4d8f5b',rough=.6),g)
    for q,l,a in ((-1,1.05,.42),(1,1.2,.55)): o=sphere((.05+q*l*.52*math.cos(a),-.02,.85+l*.52*math.sin(a)),(l*.6,.12,.3),gr,g); o.rotation_euler=(-.35,-q*a,0)
def graduate(g):
    n=mat('grad','#33497a',rough=.6,sheen=.5); gold=mat('gold','#f3b63f',rough=.22,metal=1); cyl((0,0,.25),.9,.5,n,g,bevel=.04); o=box((0,0,.58),(2.05,2.05,.1),n,g,bevel=.03,rot=(0,0,math.pi/4)); o.scale=(1,.75,1)
    sphere((0,0,.66),(.1,.1,.05),gold,g,20); tube([(0,0,.67),(.6,-.4,.67),(1.12,-.62,.6),(1.14,-.64,.2),(1.14,-.64,-.05)],.035,gold,g,bez=False); cyl((1.14,-.64,-.2),.11,.36,gold,g,r2=.05,bevel=.01)
HATS=dict(cap=cap,party=party,top=tophat,beanie=beanie,beret=beret,crown=crown,flower=flower,wizard=wizard,pirate=pirate,headphones=headphones,halo=halo,bunny=bunny,cat=cat,chef=chef,explorer=explorer,sprout=sprout,graduate=graduate,cowboy=cowboy,viking=viking,mushroom=mushroom)
def shirt(g,color='#7a5bd0'):
    pts=[(-.38,.95),(-.95,.72),(-1.35,.1),(-.95,-.12),(-.72,.2),(-.72,-1),(.72,-1),(.72,.2),(.95,-.12),(1.35,.1),(.95,.72),(.38,.95),(.2,.78),(0,.72),(-.2,.78)]
    extrude(pts,.36,mat('sh'+color,color,rough=.8,sheen=.8),g,loc=(0,-.18,0),bevel=.12); extrude(star(.32),.08,mat('gold','#f3b63f',rough=.22,metal=1),g,loc=(0,-.24,0),bevel=.015)
def glasses(g):
    f=mat('frame','#1b1b22',rough=.15,coat=1); l=mat('lens','#27406e',rough=.04,coat=1)
    for q in (-1,1):
        cyl((q*.62,0,0),.5,.1,l,g,rot=(math.pi/2,0,0)); torus((q*.62,0,0),.52,.075,f,g,rot=(math.pi/2,0,0)); tube([(q*1.12,0,.1),(q*1.22,.35,.12),(q*1.2,1.0,.05),(q*1.18,1.25,-.15)],.06,f,g)
    tube([(-.16,0,.1),(0,-.03,.2),(.16,0,.1)],.07,f,g)
def bow(g,color='#ef5b84'):
    r=mat('bow'+color,color,rough=.45,sheen=.6,coat=.2)
    for q in (-1,1): o=sphere((q*.55,0,0),(.55,.28,.42),r,g); sphere((q*.6,-.2,0),(.26,.14,.17),mat('bowd'+color,'#c83b66' if color=='#ef5b84' else '#9c1f39',rough=.6),g)
    sphere((0,-.08,0),(.2,.28,.24),r,g)
def arrow(pts,m,r=.075,head=.26):
    # Zickzack: eckige Knicke mit kleinem Radius
    out=[Vector(pts[0])]
    for a,b,c in zip(pts,pts[1:],pts[2:]):
        a,b,c=map(Vector,(a,b,c)); k=min(.28,(a-b).length/2,(c-b).length/2); p=b+(a-b).normalized()*k; q=b+(c-b).normalized()*k
        for i in range(7): t=i/6; out.append((1-t)**2*p+2*t*(1-t)*b+t*t*q)
    e=Vector(pts[-1]); d=(e-Vector(pts[-2])).normalized(); out.append(e-d*head*1.2)
    tube([tuple(p) for p in out],r,m,bez=False); c=cyl(tuple(e-d*head*.75),head,head*1.7,m,r2=0,bevel=.03); c.rotation_euler=d.to_track_quat('Z','Y').to_euler(); sphere(tuple(pts[0]),r*2.1,m,seg=24)
def puffcloud(loc,s=1,seed=0,m=None,flat=.8):
    random.seed(seed); parts=[]
    for i in range(26): x=random.uniform(-1.7,1.7); parts.append(sphere((x,random.uniform(-.5,.5),random.uniform(-.1,.75)*(1-abs(x)/2.1)),random.uniform(.26,.6)*(1-abs(x)/3.6),None,seg=28))
    o=remesh(parts,m or mat('puff','#ffffff',rough=.85,sss=.35),vox=.045,smooth=3); o.location=loc; o.scale=(s,s,s*flat); return o
def area(loc,target,size,power,color='#ffffff',shape='DISK'):
    l=bpy.data.lights.new('a','AREA'); l.energy=power; l.size=size; l.color=hexc(color)[:3]; l.shape=shape; o=bpy.data.objects.new('a',l); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); o.visible_camera=False; return o
def camera(loc,target,lens=50,fstop=None):
    c=bpy.data.cameras.new('c'); c.lens=lens; o=bpy.data.objects.new('c',c); bpy.context.collection.objects.link(o); o.location=loc; o.rotation_euler=(Vector(target)-Vector(loc)).to_track_quat('-Z','Y').to_euler(); bpy.context.scene.camera=o
    if fstop: c.dof.use_dof=True; c.dof.aperture_fstop=fstop; c.dof.focus_distance=(Vector(target)-Vector(loc)).length
    return o
def world(color,strength=1):
    w=bpy.data.worlds.new('w'); w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=hexc(color); w.node_tree.nodes['Background'].inputs[1].default_value=strength; bpy.context.scene.world=w
def skyworld(path,cam_strength=1,light=1,rotz=0):
    w=bpy.data.worlds.new('w'); w.use_nodes=True; n=w.node_tree; b=n.nodes['Background']; t=n.nodes.new('ShaderNodeTexEnvironment'); t.image=bpy.data.images.load(path)
    c=n.nodes.new('ShaderNodeTexCoord'); m=n.nodes.new('ShaderNodeMapping'); m.inputs['Rotation'].default_value=(0,0,rotz); n.links.new(c.outputs['Generated'],m.inputs[0]); n.links.new(m.outputs[0],t.inputs[0]); n.links.new(t.outputs[0],b.inputs[0])
    lp=n.nodes.new('ShaderNodeLightPath'); x=n.nodes.new('ShaderNodeMix'); n.links.new(lp.outputs['Is Camera Ray'],x.inputs[0]); x.inputs[2].default_value=light; x.inputs[3].default_value=cam_strength; n.links.new(x.outputs[0],b.inputs[1]); bpy.context.scene.world=w
def render(path,w,h,samples):
    s=bpy.context.scene; s.render.resolution_x=w; s.render.resolution_y=h; s.render.resolution_percentage=100; s.cycles.samples=samples; s.render.filepath=path; s.render.image_settings.file_format='PNG'; bpy.ops.render.render(write_still=True)
def project(points):
    from bpy_extras.object_utils import world_to_camera_view as f
    bpy.context.view_layer.update(); s=bpy.context.scene; return {k:[round(f(s,s.camera,Vector(p)).x,4),round(1-f(s,s.camera,Vector(p)).y,4)] for k,p in points.items()}

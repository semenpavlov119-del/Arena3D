import bpy, math, os, json
from mathutils import Vector
OUT=os.path.dirname(os.path.abspath(__file__))
bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
colors=[('Graphite',(0.065,.085,.11,1)),('Armor',(.16,.20,.24,1)),('Edge',(.28,.34,.38,1)),('Cyan',(.025,.85,.85,1)),('Sole',(.025,.035,.045,1))]
img=bpy.data.images.new('Scout_palette',width=80,height=16)
img.pixels=[v for y in range(16) for x in range(80) for v in colors[x//16][1]]
img.filepath_raw=os.path.join(OUT,'Scout_BaseColor.png'); img.file_format='PNG'; img.save()
mats=[]
for i,(name,col) in enumerate(colors):
 m=bpy.data.materials.new(name); m.diffuse_color=col; m.use_nodes=True
 n=m.node_tree.nodes; p=n.get('Principled BSDF'); p.inputs['Roughness'].default_value=.76
 t=n.new('ShaderNodeTexImage'); t.image=img; t.interpolation='Closest'; m.node_tree.links.new(t.outputs['Color'],p.inputs['Base Color'])
 if i==3: p.inputs['Emission Color'].default_value=col; p.inputs['Emission Strength'].default_value=.65
 mats.append(m)
bones={
 'Root':((0,0,0),(0,0,.18),None),'Hips':((0,0,.88),(0,0,1.02),'Root'),
 'Spine':((0,0,1.02),(0,0,1.22),'Hips'),'Chest':((0,0,1.22),(0,0,1.46),'Spine'),
 'Neck':((0,0,1.46),(0,0,1.53),'Chest'),'Head':((0,0,1.53),(0,0,1.78),'Neck')}
for side,s in [('L',1),('R',-1)]:
 bones.update({f'Clavicle.{side}':((s*.05,0,1.43),(s*.23,0,1.43),'Chest'),f'UpperArm.{side}':((s*.23,0,1.43),(s*.32,-.12,1.18),f'Clavicle.{side}'),f'Forearm.{side}':((s*.32,-.12,1.18),(s*.15,-.43,1.28),f'UpperArm.{side}'),f'Hand.{side}':((s*.15,-.43,1.28),(s*.12,-.54,1.28),f'Forearm.{side}'),f'Thigh.{side}':((s*.12,0,.92),(s*.13,0,.52),'Hips'),f'Shin.{side}':((s*.13,0,.52),(s*.13,0,.13),f'Thigh.{side}'),f'Foot.{side}':((s*.13,0,.13),(s*.13,-.18,.08),f'Shin.{side}')})
 for j in range(5):
  x=s*(.10+j*.022); bones[f'Finger{j}.{side}']=((x,-.49,1.28),(x,-.55,1.24),f'Hand.{side}')
ad=bpy.data.armatures.new('Scout_Humanoid'); rig=bpy.data.objects.new('Scout_Rig',ad); bpy.context.collection.objects.link(rig); bpy.context.view_layer.objects.active=rig; rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
for name,(a,b,parent) in bones.items():
 e=ad.edit_bones.new(name); e.head=a; e.tail=b
 if parent:e.parent=ad.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT'); rig.select_set(False)
parts=[]
def finish(o,name,mat,bone):
 o.name=name; o.data.materials.append(mats[mat]); bpy.context.view_layer.objects.active=o
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if not o.data.uv_layers:o.data.uv_layers.new()
 for uv in o.data.uv_layers.active.data:uv.uv=((mat+.5)/5,.5)
 if bone:
  g=o.vertex_groups.new(name=bone); g.add(list(range(len(o.data.vertices))),1,'REPLACE'); mod=o.modifiers.new('Humanoid skin','ARMATURE'); mod.object=rig; o.parent=rig; parts.append(o)
 return o
def box(name,loc,scale,mat,bone=None,bevel=.025):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object; o.scale=scale
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if bevel:
  mod=o.modifiers.new('Cut corners','BEVEL'); mod.width=bevel; mod.segments=1; bpy.ops.object.modifier_apply(modifier=mod.name)
 return finish(o,name,mat,bone)
def limb(name,a,b,r1,r2,mat,bone):
 d=Vector(b)-Vector(a); bpy.ops.mesh.primitive_cone_add(vertices=8,radius1=r1,radius2=r2,depth=d.length,location=(Vector(a)+Vector(b))/2)
 o=bpy.context.object; o.rotation_euler=d.to_track_quat('Z','Y').to_euler(); return finish(o,name,mat,bone)
box('Pelvis',(0,0,.94),(.33,.22,.21),0,'Hips')
box('Flexible abdomen',(0,0,1.125),(.30,.21,.25),0,'Spine')
box('Torso suit',(0,0,1.34),(.43,.245,.31),0,'Chest')
box('Chest plate',(0,-.139,1.35),(.37,.065,.25),1,'Chest')
box('Back plate',(0,.139,1.35),(.35,.07,.27),1,'Chest')
for x in [-.10,.10]:
 box('Chest identification',(x,-.18,1.39),(.035,.015,.12),3,'Chest',.005)
 box('Back identification',(x,.18,1.38),(.045,.015,.16),3,'Chest',.005)
limb('Neck seal',(0,0,1.44),(0,0,1.55),.075,.075,0,'Neck')
box('Closed helmet',(0,0,1.655),(.29,.29,.30),1,'Head',.065)
box('Wide turquoise visor',(0,-.145,1.69),(.255,.045,.105),3,'Head',.025)
box('Chin guard',(0,-.133,1.58),(.21,.065,.065),2,'Head',.018)
for side,s in [('L',1),('R',-1)]:
 for stem,r1,r2 in [('UpperArm',.073,.085),('Forearm',.065,.075),('Thigh',.088,.105),('Shin',.065,.085)]:
  name=f'{stem}.{side}'; a,b,_=bones[name]; limb(name+' suit',a,b,r1,r2,0,name)
 a,b,_=bones[f'Forearm.{side}']; limb('Forearm guard '+side,Vector(a).lerp(Vector(b),.23),Vector(a).lerp(Vector(b),.8),.079,.082,1,f'Forearm.{side}')
 box('Kneepad '+side,(s*.13,-.079,.52),(.14,.07,.15),1,f'Shin.{side}')
 box('Boot '+side,(s*.13,-.055,.10),(.18,.32,.19),1,f'Foot.{side}')
 box('Boot sole '+side,(s*.13,-.06,.025),(.185,.33,.045),4,f'Foot.{side}',.012)
 box('Glove '+side,(s*.15,-.47,1.28),(.11,.12,.08),0,f'Hand.{side}',.018)
 box('Glove knuckles '+side,(s*.15,-.48,1.325),(.095,.065,.02),2,f'Hand.{side}',.006)
 for j in range(5):
  a,b,_=bones[f'Finger{j}.{side}'];limb('Glove finger',a,b,.012,.014,0,f'Finger{j}.{side}')
# A replaceable prop attached to a socket beneath the right palm.
socket=bpy.data.objects.new('WeaponSocket',None); bpy.context.collection.objects.link(socket); socket.parent=rig; socket.parent_type='BONE'; socket.parent_bone='Hand.R'
weapon=[]
for name,loc,scale,mat in [('Rifle body',(0,-.59,1.31),(.105,.38,.12),1),('Rifle barrel',(0,-.88,1.33),(.055,.25,.055),2),('Rifle stock',(-.045,-.36,1.31),(.09,.17,.10),0),('Rifle grip',(-.12,-.49,1.245),(.055,.07,.12),0),('Rifle handguard',(.10,-.58,1.27),(.10,.16,.07),0),('Rifle sight',(0,-.61,1.40),(.035,.08,.04),3)]:
 weapon.append(box(name,loc,scale,mat,bevel=.012))
bpy.ops.object.select_all(action='DESELECT')
for o in weapon:o.select_set(True)
bpy.context.view_layer.objects.active=weapon[0]; bpy.ops.object.join(); gun=bpy.context.object; gun.name='Scout_Rifle'
world=gun.matrix_world.copy(); gun.parent=socket; gun.matrix_world=world
scene=bpy.context.scene; scene.render.fps=30
def action(name,length,fn):
 rig.animation_data_create(); rig.animation_data.action=None
 for f in range(1,length+1):
  for p in rig.pose.bones:p.rotation_mode='XYZ'; p.rotation_euler=(0,0,0); p.location=(0,0,0)
  fn((f-1)/(length-1))
  for p in rig.pose.bones:p.keyframe_insert('rotation_euler',frame=f,group=p.name); p.keyframe_insert('location',frame=f,group=p.name)
 a=rig.animation_data.action; a.name=name; a.use_fake_user=True
def locomotion(t,run=False):
 phase=math.tau*t; amp=.65 if run else .34
 for side,s in [('L',1),('R',-1)]:
  rig.pose.bones['Thigh.'+side].rotation_euler.x=s*amp*math.sin(phase)
  rig.pose.bones['Shin.'+side].rotation_euler.x=-max(0,s*math.sin(phase))*(.9 if run else .5)
 rig.pose.bones['Hips'].location.y=abs(math.sin(phase))*(.045 if run else .018)
def idle(t):rig.pose.bones['Chest'].rotation_euler.x=.012*math.sin(t*math.tau)
def jump(t):
 rig.pose.bones['Root'].location.y=.42*math.sin(math.pi*t)
 for s in ['L','R']:
  rig.pose.bones['Thigh.'+s].rotation_euler.x=.35*math.sin(math.pi*t); rig.pose.bones['Shin.'+s].rotation_euler.x=-.65*math.sin(math.pi*t)
def aim(t):idle(t); rig.pose.bones['Chest'].rotation_euler.x-=.04
def reload(t):
 v=math.sin(math.pi*t)**2; rig.pose.bones['Forearm.L'].rotation_euler.z=.7*v; rig.pose.bones['UpperArm.L'].rotation_euler.x=.5*v; rig.pose.bones['Hand.L'].rotation_euler.y=1.1*v; rig.pose.bones['Forearm.R'].rotation_euler.x=.15*v
for name,n,fn in [('Idle',61,idle),('Walk',31,locomotion),('Run',25,lambda t:locomotion(t,True)),('Jump',37,jump),('Aim',61,aim),('Reload',67,reload)]:action(name,n,fn)
rig.animation_data.action=None
for p in rig.pose.bones:p.rotation_euler=(0,0,0);p.location=(0,0,0)
scene.frame_set(1)
def select(obs):
 bpy.ops.object.select_all(action='DESELECT')
 for o in obs:o.select_set(True)
 bpy.context.view_layer.objects.active=rig
def export(stem,obs):
 select(obs)
 bpy.ops.export_scene.fbx(filepath=os.path.join(OUT,stem+'.fbx'),use_selection=True,add_leaf_bones=False,bake_anim=True,bake_anim_use_all_actions=True,bake_anim_use_nla_strips=False,path_mode='COPY',embed_textures=True,axis_forward='-Z',axis_up='Y')
 bpy.ops.export_scene.gltf(filepath=os.path.join(OUT,stem+'.glb'),use_selection=True,export_format='GLB',export_animations=True,export_animation_mode='ACTIONS')
export('Scout_Player',[rig]+parts+[socket,gun])
arms=[o for o in parts if any(g.name.startswith(('UpperArm','Forearm','Hand','Finger')) for g in o.vertex_groups)]
export('Scout_FirstPersonArms',[rig]+arms)
select([gun]); bpy.ops.export_scene.fbx(filepath=os.path.join(OUT,'Scout_Rifle.fbx'),use_selection=True,bake_anim=False,path_mode='COPY',embed_textures=True)
select([rig]+parts+[gun,socket]); bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,'Scout_Player.blend'))
# Studio preview, never included in the exported game assets.
box('Floor',(0,0,-.055),(200,200,.1),0,bevel=0)
world=bpy.data.worlds.new('Studio'); scene.world=world; world.use_nodes=True; world.node_tree.nodes['Background'].inputs[0].default_value=(.055,.075,.10,1)
for loc,power,size in [((3,-4,5),650,4),((-3,-1,3),450,3),((1,3,4),850,3)]:
 bpy.ops.object.light_add(type='AREA',location=loc); l=bpy.context.object; l.data.energy=power;l.data.shape='DISK';l.data.size=size;l.rotation_euler=(Vector((0,0,1))-l.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(2.6,-4.5,2.4)); cam=bpy.context.object;cam.rotation_euler=(Vector((0,-.1,.95))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=2.3;scene.camera=cam
scene.render.engine='CYCLES';scene.cycles.samples=24;scene.render.resolution_x=800;scene.render.resolution_y=900;scene.render.resolution_percentage=100;scene.render.filepath=os.path.join(OUT,'Scout_Preview.png');bpy.ops.render.render(write_still=True)
stats={'mesh_objects':len(parts)+1,'triangles':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in parts+[gun]),'bones':len(bones),'animations':[a.name for a in bpy.data.actions]}
with open(os.path.join(OUT,'validation.json'),'w') as f:json.dump(stats,f,indent=2)
print('SCOUT_DONE',stats)

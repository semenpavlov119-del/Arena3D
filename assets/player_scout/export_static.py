import bpy, os, json, sys, math
from mathutils import Vector
base=os.path.dirname(os.path.abspath(__file__))
ready='--weapon-ready' in sys.argv
out=os.path.join(base,'weapon_ready' if ready else 'static')
os.makedirs(out,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=os.path.join(base,'Scout_Player.blend'))
rig=bpy.data.objects.get('Scout_Rig')
rig.animation_data_clear()
for p in rig.pose.bones:
 p.rotation_mode='XYZ'; p.rotation_euler=(0,0,0); p.location=(0,0,0)
bpy.context.view_layer.update()
def point_bone(name,direction):
 p=rig.pose.bones[name]
 current=p.matrix.to_3x3() @ Vector((0,1,0))
 rotation=current.rotation_difference(direction.normalized()).to_matrix().to_4x4()
 m=p.matrix.copy(); loc=m.translation.copy(); m=rotation @ m; m.translation=loc; p.matrix=m
 bpy.context.view_layer.update()
for side,s in [('L',1),('R',-1)]:
 if ready:
  upper=rig.pose.bones['UpperArm.'+side]; fore=rig.pose.bones['Forearm.'+side]
  shoulder=upper.head.copy()
  target=Vector((.045 if side=='L' else -.045,-.58 if side=='L' else -.46,1.29))
  delta=target-shoulder; distance=delta.length; direction=delta.normalized()
  a=upper.length; b=fore.length
  along=(a*a-b*b+distance*distance)/(2*distance)
  bend=Vector((s,0,-.45));bend=(bend-direction*bend.dot(direction)).normalized()
  elbow=shoulder+direction*along+bend*math.sqrt(max(0,a*a-along*along))
  point_bone('UpperArm.'+side,elbow-shoulder)
  point_bone('Forearm.'+side,target-fore.head)
  point_bone('Hand.'+side,Vector((0,-1,0)))
 else:point_bone('Forearm.'+side,Vector((0,-.07,-1)))
meshes=[o for o in bpy.context.scene.objects if o.type=='MESH' and o.name!='Scout_Rifle']
for o in meshes:
 bpy.context.view_layer.objects.active=o
 for mod in list(o.modifiers):
  if mod.type=='ARMATURE':bpy.ops.object.modifier_apply(modifier=mod.name)
 world=o.matrix_world.copy(); o.parent=None; o.matrix_world=world
 o.vertex_groups.clear()
for o in list(bpy.context.scene.objects):
 if o not in meshes:bpy.data.objects.remove(o,do_unlink=True)
for a in list(bpy.data.actions):bpy.data.actions.remove(a)
bpy.ops.object.select_all(action='SELECT');bpy.context.view_layer.objects.active=meshes[0];bpy.ops.object.join()
model=bpy.context.object;model.name='Scout_Static'
img=bpy.data.images.new('Scout_Static_Texture',width=80,height=16)
colors=[(.065,.085,.11,1),(.16,.20,.24,1),(.28,.34,.38,1),(.025,.85,.85,1),(.025,.035,.045,1)]
img.pixels=[v for y in range(16) for x in range(80) for v in colors[x//16]]
for mat in bpy.data.materials:
 if mat.use_nodes:
  for node in mat.node_tree.nodes:
   if node.type=='TEX_IMAGE':node.image=img
img.filepath_raw=os.path.join(out,'Scout_BaseColor.png');img.file_format='PNG';img.save();img.pack()
bpy.ops.export_scene.fbx(filepath=os.path.join(out,'Scout_Static.fbx'),use_selection=True,bake_anim=False,path_mode='COPY',embed_textures=True,axis_forward='-Z',axis_up='Y')
bpy.ops.export_scene.gltf(filepath=os.path.join(out,'Scout_Static.glb'),use_selection=True,export_format='GLB',export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(out,'Scout_Static.blend'))
if ready:
 scene=bpy.context.scene
 scene.world=bpy.data.worlds.new('Studio');scene.world.use_nodes=True
 scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.065,.085,.11,1)
 for loc,energy in [((3,-4,5),650),((-3,-2,3),450),((1,3,4),850)]:
  bpy.ops.object.light_add(type='AREA',location=loc);l=bpy.context.object;l.data.energy=energy;l.data.size=4
  l.rotation_euler=(Vector((0,0,1))-l.location).to_track_quat('-Z','Y').to_euler()
 bpy.ops.object.camera_add(location=(2.6,-4.5,2.4));cam=bpy.context.object
 cam.rotation_euler=(Vector((0,-.1,.95))-cam.location).to_track_quat('-Z','Y').to_euler()
 cam.data.type='ORTHO';cam.data.ortho_scale=2.3;scene.camera=cam
 scene.render.engine='CYCLES';scene.cycles.samples=24
 scene.render.resolution_x=720;scene.render.resolution_y=800;scene.render.resolution_percentage=100
 scene.render.filepath=os.path.join(out,'Scout_Preview.png');bpy.ops.render.render(write_still=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=os.path.join(out,'Scout_Static.fbx'))
assert len([o for o in bpy.context.scene.objects if o.type=='MESH'])==1
assert not any(o.type=='ARMATURE' for o in bpy.context.scene.objects)
assert len(bpy.data.actions)==0
assert any(n.type=='TEX_IMAGE' and n.image for m in bpy.data.materials if m.use_nodes for n in m.node_tree.nodes)
print('STATIC_CHECK_PASSED: one mesh, no weapons, no rig, no animation, texture present')

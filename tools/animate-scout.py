import bpy, math, json
from mathutils import Vector
from pathlib import Path
root=Path(__file__).resolve().parent.parent
ob=bpy.data.objects['Scout_Static'];m=ob.data
adj=[[] for v in m.vertices]
for e in m.edges:
 a,b=e.vertices;adj[a].append(b);adj[b].append(a)
seen=set();components=[]
for v in m.vertices:
 if v.index in seen:continue
 stack=[v.index];seen.add(v.index);ids=[]
 while stack:
  i=stack.pop();ids.append(i)
  for j in adj[i]:
   if j not in seen:seen.add(j);stack.append(j)
 components.append(ids)
bones={'body':((0,0,.94),(0,0,1.45),None),'head':((0,0,1.49),(0,0,1.8),'body')}
for side,x in [('R',.13),('L',-.13)]:
 bones['thigh'+side]=((x,0,.91),(x,0,.52),'body')
 bones['shin'+side]=((x,0,.52),(x,0,.13),'thigh'+side)
 bones['arm'+side]=((.24 if side=='R' else -.25,0,1.43),(.23 if side=='R' else -.30,-.27,1.29),'body')
 bones['fore'+side]=((.23 if side=='R' else -.30,-.27,1.29),(.07 if side=='R' else -.05,-.59,1.29),'arm'+side)
assign={}
for i,ids in enumerate(components):
 name='body'
 if i in (10,11,12):name='head'
 for side,offset in [('R',13),('L',28)]:
  j=i-offset
  if 0<=j<=14:
   name=('arm'+side if j==0 else 'thigh'+side if j==2 else 'shin'+side if j in (3,5,6,7) else 'fore'+side)
 for idx in ids:assign[idx]=name
bpy.ops.object.select_all(action='DESELECT');armdata=bpy.data.armatures.new('Scout_Rig');rig=bpy.data.objects.new('Scout_Rig',armdata);bpy.context.collection.objects.link(rig);rig.select_set(True);bpy.context.view_layer.objects.active=rig;bpy.ops.object.mode_set(mode='EDIT')
for name,(head,tail,parent) in bones.items():
 b=armdata.edit_bones.new(name);b.head=head;b.tail=tail
 if parent:b.parent=armdata.edit_bones[parent]
bpy.ops.object.mode_set(mode='OBJECT')
for name in bones:
 group=ob.vertex_groups.new(name=name);group.add([i for i,n in assign.items() if n==name],1,'REPLACE')
mod=ob.modifiers.new('Scout skeleton','ARMATURE');mod.object=rig
parts={}
m.calc_loop_triangles()
for tri in m.loop_triangles:
 name=assign[m.loops[tri.loops[0]].vertex_index];key=(name,tri.material_index)
 p=parts.setdefault(key,{'bone':name,'material':tri.material_index,'materialName':ob.material_slots[tri.material_index].material.name,'position':[],'normal':[],'uv':[]})
 for li in tri.loops:
  vi=m.loops[li].vertex_index;p['position']+=list(ob.matrix_world@m.vertices[vi].co);p['normal']+=list((ob.matrix_world.to_3x3()@m.vertices[vi].normal).normalized());p['uv']+=list(m.uv_layers.active.data[li].uv)
clips={};durations={'idle':2,'walk':1,'run':.65,'jump':.8,'crouch':1.2,'shoot':.22,'reload':2,'throw':.7,'ladder':1.1,'rope':1.35,'ride':2.4,'lift':2}
rig.animation_data_create()
for clip,duration in durations.items():
 action=bpy.data.actions.new(clip);action.use_fake_user=True;rig.animation_data.action=action
 frames=[];count=round(duration*30)
 for frame in range(count+1):
  t=frame/count;phase=t*math.tau
  for b in rig.pose.bones:b.rotation_mode='XYZ';b.rotation_euler=(0,0,0);b.location=(0,0,0)
  def rot(name,x=0,y=0,z=0):rig.pose.bones[name].rotation_euler=(x,y,z)
  if clip in ('walk','run'):
   amp=.48 if clip=='walk' else .8
   for side,sign in [('L',1),('R',-1)]:
    swing=math.sin(phase)*sign;rot('thigh'+side,amp*swing);rot('shin'+side,-max(0,-swing)*amp*1.1);rot('arm'+side,-swing*.13)
   rig.pose.bones['body'].location.y=abs(math.sin(phase))*(.035 if clip=='walk' else .07)
  elif clip=='idle':rot('body',.012*math.sin(phase));rot('head',0,.025*math.sin(phase))
  elif clip in ('ladder','rope'):
   for side,sign in [('L',1),('R',-1)]:
    swing=math.sin(phase)*sign
    rot('arm'+side,-1.15+.28*swing,0,sign*(.08 if clip=='ladder' else -.16))
    rot('fore'+side,-.45-.25*swing)
    rot('thigh'+side,-.35-.3*swing)
    rot('shin'+side,.4+.3*swing)
   rot('body',.06,0,.025*math.sin(phase))
  elif clip in ('ride','lift'):
   rot('body',.015*math.sin(phase),0,.025*math.sin(phase))
   if clip=='ride':rot('armL',-.8,0,-.25);rot('foreL',-.7)
   for side in ('L','R'):rot('thigh'+side,-.08);rot('shin'+side,.12)
  elif clip=='shoot':rot('body',-.07*math.sin(math.pi*t));rot('armR',-.15*math.sin(math.pi*t));rot('armL',-.12*math.sin(math.pi*t))
  elif clip=='reload':
   a=math.sin(math.pi*t);rot('foreL',-.85*a,0,.35*a);rot('armL',.25*a);rot('foreR',-.18*a);rot('head',.14*a)
  elif clip=='throw':rot('armR',-1.6*math.sin(math.pi*t));rot('foreR',-.6*math.sin(math.pi*t))
  elif clip=='jump':
   a=math.sin(math.pi*t);rot('thighL',-.45*a);rot('thighR',-.3*a);rot('shinL',-.65*a);rot('shinR',-.6*a)
  elif clip=='crouch':
   for side in ('L','R'):rot('thigh'+side,-.65);rot('shin'+side,.95)
   rig.pose.bones['body'].location.y=-.25;rot('body',.15)
  for b in rig.pose.bones:b.keyframe_insert('rotation_euler',frame=frame+1);b.keyframe_insert('location',frame=frame+1)
  bpy.context.scene.frame_set(frame+1);bpy.context.view_layer.update()
  frames.append({b.name:[v for col in (b.matrix@b.bone.matrix_local.inverted()).transposed() for v in col] for b in rig.pose.bones})
 clips[clip]={'duration':duration,'frames':frames}
 track=rig.animation_data.nla_tracks.new();track.name=clip;track.strips.new(clip,1,action);track.mute=True
rig.animation_data.action=None;bpy.context.scene.frame_set(1)
for b in rig.pose.bones:b.rotation_euler=(0,0,0);b.location=(0,0,0)
bpy.ops.wm.save_as_mainfile(filepath=str(root/'Scout_Animated.blend'))
(root/'player-animation-data.js').write_text('const scoutAnimationData = '+json.dumps({'parts':list(parts.values()),'clips':clips},separators=(',',':'))+';',encoding='utf-8')
print('Exported',len(parts),'parts and',len(clips),'animations')

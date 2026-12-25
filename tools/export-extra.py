import bpy,json
from pathlib import Path
from mathutils import Vector
root=Path(__file__).resolve().parents[1]
out=root/'textures'/'hero'
hero=json.loads((out/'hero.js').read_text()[14:-1])
names=hero['names']
rest=dict(zip(names,map(Vector,hero['rest'])))

downloads=Path.home()/'Downloads'
clips={}
files=dict(walkBack='Walking Backwards',left='Strafe Left',strafe='Strafe',runBack='Run Backwards',runBackLeft='Run Backward Left',runRight='Run Right',aim='Rifle Aiming Idle',hit='Hit Reaction',death='Death From The Front',fall='Falling Idle',land='Falling To Landing',pickup='Picking Up',draw='Rifle Pull Out',victory='Victory')
for name,file in files.items():
 bpy.ops.wm.read_factory_settings(use_empty=True)
 scene=bpy.context.scene
 scene.render.fps=30
 bpy.ops.import_scene.fbx(filepath=str(downloads/(file+'.fbx')),use_image_search=False)
 rig=next(o for o in scene.objects if o.type=='ARMATURE')
 bones={b.name.split(':')[-1]:b for b in rig.pose.bones}
 def p(k):return rig.matrix_world@bones[k].head
 start,end=map(round,rig.animation_data.action.frame_range)
 scene.frame_set(start)
 first=p('Hips')
 scene.frame_set(end)
 scale=rest['Hips'].z/(rig.matrix_world@bones['Hips'].bone.head_local).z
 inv={k:(rig.matrix_world@b.bone.matrix_local).to_quaternion().inverted() for k,b in bones.items()}
 frames=[]
 for n in range(start,end+1):
  scene.frame_set(n)
  hip=p('Hips')
  offset=Vector((-hip.x,-hip.y,0))
  if name in ('rope','fall'):offset.z=1.6/scale-hip.z
  frame=[]
  for k in names:
   q=(rig.matrix_world@bones[k].matrix).to_quaternion()@inv[k]
   pos=(p(k)+offset)*scale
   frame.extend([*pos,q.x,q.y,q.z,q.w])
  frames.append([round(x,4) for x in frame])
 if name=='pickup':
  low=min(range(len(frames)),key=lambda i:frames[i][37])
  frames=frames[max(0,low-39):low+40]
 if name=='land':
  frames=frames[next(i for i,f in enumerate(frames) if f[2]<1.64):]
 print(name,len(frames),round(scale,2),round(frames[0][2],2),round(frames[0][37],2),flush=True)
 clips[name]=dict(duration=(len(frames)-1)/30,frames=frames[:-1:2]+frames[-1:])
(out/'extra.js').write_text('const extraHero='+json.dumps(clips,separators=(',',':'))+';')

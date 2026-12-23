import bpy,json,sys
from pathlib import Path
from mathutils import Vector,Matrix
root=Path(__file__).resolve().parents[1]
files=dict(idle='Idle',walk='Rifle Walk',walkAlt='Walk With Rifle (1)',run='Rifle Run',shoot='Firing Rifle (1)',jump='Rifle Jump',reload='Reload',throw='Grenade Throw',ladder='Climbing Ladder',ride='Hanging Idle',lift='Floating')
clips={}
for name,file in files.items():
 bpy.ops.wm.read_factory_settings(use_empty=True)
 scene=bpy.context.scene
 scene.render.fps=30
 bpy.ops.import_scene.fbx(filepath=str(Path.home()/'Downloads'/(file+'.fbx')),use_image_search=False)
 rig=next(o for o in scene.objects if o.type=='ARMATURE')
 bones={b.name.split(':')[-1]:b for b in rig.pose.bones}
 def p(k):return rig.matrix_world@bones[k].head
 start,end=map(round,rig.animation_data.action.frame_range)
 scene.frame_set(start)
 print(name,start,end,[(k,tuple(round(x,2) for x in p(k))) for k in ['Hips','RightArm','RightForeArm','RightHand','LeftHand','RightFoot','Head']],flush=True)
 # Scout uses +X for its right arm. Ladder faces the opposite direction.
 def point(k):
  x,y,z=p(k)
  return Vector((x,-y,z) if name=='ladder' else (-x,y,z))
 frames=[]
 for n in range(start,end+1):
  scene.frame_set(n)
  hip=point('Hips')
  up=(point('Neck')-hip).normalized()
  across=point('RightArm')-point('LeftArm')
  back=up.cross(across).normalized()
  torso=Matrix((back.cross(up),back,up)).transposed()
  transforms={}
  def put(key,origin,target,rotation):
   transforms[key]=Matrix.Translation(target)@rotation.to_4x4()@Matrix.Translation(-origin)
  center=Vector((0,0,.94))
  put('body',center,center,torso)
  neck=Vector((0,0,1.49))
  put('head',neck,transforms['body']@neck,Vector((0,0,1)).rotation_difference(point('Head')-point('Neck')).to_matrix())
  feet=[]
  for s,side,x in [('R','Right',1),('L','Left',-1)]:
   def chain(parent,labels,keys,coords):
    for i,label in enumerate(labels):
     origin,tip=map(Vector,coords[i:i+2])
     direction=point(side+keys[i+1])-point(side+keys[i])
     rotation=(tip-origin).rotation_difference(direction).to_matrix()
     put(label+s,origin,transforms[parent]@origin,rotation)
     parent=label+s
    return transforms[parent]@tip
   feet.append(chain('body',['thigh','shin'],['UpLeg','Leg','Foot'],[(.13*x,0,z) for z in (.91,.52,.13)]).z)
   chain('body',['arm','fore'],['Arm','ForeArm','Hand'],[(.24,0,1.43),(.23,-.27,1.29),(.07,-.59,1.29)] if x==1 else [(-.25,0,1.43),(-.30,-.27,1.29),(-.05,-.59,1.29)])
  dz=0 if name in ('ride','lift','jump','ladder') else .13-min(feet)
  for m in transforms.values():m[2][3]+=dz
  frames.append({k:[round(v,5) for row in m.transposed() for v in row] for k,m in transforms.items()})
 if name=='walk':
  name='walkBack'
  frames.reverse()
 elif name=='walkAlt':name='walk'
 clips[name]=dict(duration={'throw':.7,'reload':1.8,'shoot':.22}.get(name,(end-start)/30),frames=frames)
path=root/'player-animation-data.js'
prefix='const scoutAnimationData = '
data=json.loads(path.read_text().split(prefix,1)[1].strip().rstrip(';'))
data['clips'].update(clips)
path.write_text(prefix+json.dumps(data,separators=(',',':'))+';\n')
print('Baked',list(clips))

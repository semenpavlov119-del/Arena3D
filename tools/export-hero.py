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
 if name=='idle':
  names=list(bones)
  parts=[]
  out=root/'textures'/'hero'
  out.mkdir(exist_ok=True)
  for image in bpy.data.images:
   image.filepath_raw=str(out/(image.name+'.png'))
   image.file_format='PNG'
   image.save()
  for o in scene.objects:
   if o.type!='MESH': continue
   mesh=o.data
   mesh.calc_loop_triangles()
   for mi,mat in enumerate(mesh.materials):
    tex=next((n.image.name for n in mat.node_tree.nodes if n.type=='TEX_IMAGE' and n.image and 'baseColor' in n.image.name),None)
    part=dict(tex=tex,color=list(mat.diffuse_color[:3]),position=[],uv=[],normal=[],skinIndex=[],skinWeight=[])
    for tri in mesh.loop_triangles:
     if tri.material_index!=mi:continue
     for li in tri.loops:
      v=mesh.vertices[mesh.loops[li].vertex_index]
      part['position'].extend(o.matrix_world@v.co)
      part['normal'].extend((o.matrix_world.to_3x3()@mesh.corner_normals[li].vector).normalized())
      part['uv'].extend(mesh.uv_layers.active.data[li].uv if mesh.uv_layers.active else [0,0])
      weights=[]
      for g in v.groups:
       k=o.vertex_groups[g.group].name.split(':')[-1]
       if k in names and g.weight>0: weights.append((g.weight,names.index(k)))
      if not weights:weights=[(1,names.index('Hips'))]
      weights=(sorted(weights,reverse=True)+[(0,0)]*4)[:4]
      total=sum(w for w,i in weights)
      for w,i in weights:
       part['skinIndex'].append(i)
       part['skinWeight'].append(w/total)
    if part['position']:
     print(o.name,tex,len(part['position']),flush=True)
     parts.append(part)
  rest=[list(rig.matrix_world@bones[k].bone.head_local) for k in names]
 import math
 turn=Matrix.Rotation(math.pi if name=='ladder' else 0,3,'Z')
 inv={k:(rig.matrix_world@bones[k].bone.matrix_local).to_quaternion().inverted() for k in names}
 frames=[]
 for n in range(start,end+1):
  scene.frame_set(n)
  hip=turn@p('Hips')
  offset=Vector((-hip.x,-hip.y,0))
  if name in ('ladder','ride','lift','jump'):offset.z=1.6-hip.z
  frame=[]
  for k in names:
   q=turn.to_quaternion()@(rig.matrix_world@bones[k].matrix).to_quaternion()@inv[k]
   frame.extend([*(turn@p(k)+offset),q.x,q.y,q.z,q.w])
  frames.append(frame)
 if name=='walk':
  name='walkBack'
  frames.reverse()
 elif name=='walkAlt':name='walk'
 clips[name]=frames
def rounded(obj):
 if isinstance(obj,float):return round(obj,5)
 if isinstance(obj,list):return [rounded(x) for x in obj]
 if isinstance(obj,dict):return {k:rounded(v) for k,v in obj.items()}
 return obj
(out/'hero.js').write_text('const mixHero='+json.dumps(rounded(dict(names=names,rest=rest,parts=parts,clips=clips)),separators=(',',':'))+';')

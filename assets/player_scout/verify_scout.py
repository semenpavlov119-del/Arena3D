import bpy, os, json
out=os.path.dirname(os.path.abspath(__file__))
results={}
for stem in ['Scout_Player','Scout_FirstPersonArms','Scout_Rifle']:
 bpy.ops.wm.read_factory_settings(use_empty=True)
 bpy.ops.import_scene.fbx(filepath=os.path.join(out,stem+'.fbx'))
 rigs=[o for o in bpy.context.scene.objects if o.type=='ARMATURE']
 meshes=[o for o in bpy.context.scene.objects if o.type=='MESH']
 results[stem]={'meshes':len(meshes),'rigs':len(rigs),'actions':[a.name for a in bpy.data.actions],'triangles':sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in meshes),'bones':[len(r.data.bones) for r in rigs]}
 assert meshes
 if stem!='Scout_Rifle':
  assert rigs and len(bpy.data.actions)>=6
  assert all(any(m.type=='ARMATURE' for m in o.modifiers) for o in meshes if o.name!='Scout_Rifle')
with open(os.path.join(out,'import_check.json'),'w') as f:json.dump(results,f,indent=2)
print('IMPORT_CHECK_PASSED',results)

import bpy
ob=bpy.data.objects['Scout_Static'];m=ob.data
adj=[[] for v in m.vertices]
for e in m.edges:
 a,b=e.vertices;adj[a].append(b);adj[b].append(a)
seen=set()
for v in m.vertices:
 if v.index in seen:continue
 stack=[v.index];seen.add(v.index);ids=[]
 while stack:
  i=stack.pop();ids.append(i)
  for j in adj[i]:
   if j not in seen:seen.add(j);stack.append(j)
 coords=[ob.matrix_world@m.vertices[i].co for i in ids];lo=[round(min(v[k] for v in coords),3) for k in range(3)];hi=[round(max(v[k] for v in coords),3) for k in range(3)]
 print(len(ids),lo,hi)

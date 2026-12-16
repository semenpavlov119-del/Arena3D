"""Bake the static Scout GLB into a classic script for the game's offline loader."""
import json, struct, pathlib, base64
root = pathlib.Path(__file__).resolve().parent.parent
b = (root / 'Scout_Static.glb').read_bytes()
n = struct.unpack_from('<I', b, 12)[0]
g = json.loads(b[20:20+n]); binary = b[28+n:]
def accessor(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
    size = {'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
    fmt = {5126:'f',5123:'H',5125:'I'}[a['componentType']]
    offset = v.get('byteOffset',0)+a.get('byteOffset',0)
    stride = v.get('byteStride',struct.calcsize(fmt)*size)
    return [x for j in range(a['count']) for x in struct.unpack_from('<'+fmt*size,binary,offset+j*stride)]
parts=[]
for p in g['meshes'][0]['primitives']:
    parts.append({'position':accessor(p['attributes']['POSITION']),'normal':accessor(p['attributes']['NORMAL']),'uv':accessor(p['attributes']['TEXCOORD_0']),'indices':accessor(p['indices']),'material':p['material']})
v=g['bufferViews'][g['images'][0]['bufferView']]; tex=base64.b64encode(binary[v['byteOffset']:v['byteOffset']+v['byteLength']]).decode()
data={'parts':parts,'materials':g['materials'],'texture':'data:image/png;base64,'+tex}
js='// Generated from Scout_Static.glb by tools/bake-player.py.\nconst scoutPlayerData = '+json.dumps(data,separators=(',',':'))+';\n'
js+='''let scoutPlayerTemplate;
function createScoutPlayerModel(color) {
    if (!scoutPlayerTemplate) {
        const texture = new THREE.TextureLoader().load(scoutPlayerData.texture);
        texture.flipY = false;
        texture.encoding = THREE.sRGBEncoding;
        const materials = scoutPlayerData.materials.map(m => new THREE.MeshStandardMaterial({
            name: m.name, map: texture, roughness: m.pbrMetallicRoughness.roughnessFactor,
            metalness: 0, side: THREE.DoubleSide,
            emissive: new THREE.Color().fromArray(m.emissiveFactor || [0, 0, 0])
        }));
        scoutPlayerTemplate = new THREE.Group();
        for (const p of scoutPlayerData.parts) {
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(p.position, 3));
            geometry.setAttribute('normal', new THREE.Float32BufferAttribute(p.normal, 3));
            geometry.setAttribute('uv', new THREE.Float32BufferAttribute(p.uv, 2));
            geometry.setIndex(p.indices);
            const mesh = new THREE.Mesh(geometry, materials[p.material]);
            mesh.castShadow = mesh.receiveShadow = true;
            scoutPlayerTemplate.add(mesh);
        }
        const bounds = new THREE.Box3().setFromObject(scoutPlayerTemplate);
        const scale = 1.8 / (bounds.max.y - bounds.min.y);
        // Keep the existing player origin at mid-height and the face toward +Z.
        for (const mesh of scoutPlayerTemplate.children) {
            mesh.geometry.translate(0, -(bounds.min.y + bounds.max.y) / 2, 0);
            mesh.geometry.scale(scale, scale, scale);
        }
    }
    const model = scoutPlayerTemplate.clone(true);
    model.name = 'Scout_Player';
    model.traverse(mesh => {
        if (mesh.isMesh && mesh.material.name === 'Cyan') {
            mesh.material = mesh.material.clone();
            mesh.material.emissive.setHex(color);
        }
    });
    return model;
}
'''
(root/'player-model.js').write_text(js,encoding='utf-8')
print('Baked',len(parts),'parts')

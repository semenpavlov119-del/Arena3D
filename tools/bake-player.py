"""Package assets/player_model.glb into player-model-data.js for file:// WebGL fallback."""
import base64
import copy
import io
import json
import pathlib
import struct
from PIL import Image

root = pathlib.Path(__file__).resolve().parent.parent
glb_path = root / 'assets' / 'player_model.glb'
raw = glb_path.read_bytes()

json_len = struct.unpack_from('<I', raw, 12)[0]
gltf = json.loads(raw[20:20 + json_len])
binary = raw[28 + json_len:]

# Determine which images are actually referenced by active material channels.
textures = gltf.get('textures', [])
used_sources = set()
for mat in gltf.get('materials', []):
    pbr = mat.get('pbrMetallicRoughness', {})
    for info in (pbr.get('baseColorTexture'), pbr.get('metallicRoughnessTexture'),
                 mat.get('normalTexture'), mat.get('occlusionTexture')):
        if info and 'index' in info:
            used_sources.add(textures[info['index']]['source'])
    em = mat.get('emissiveFactor', [0, 0, 0])
    if any(v > 0 for v in em) and mat.get('emissiveTexture'):
        used_sources.add(textures[mat['emissiveTexture']['index']]['source'])

# Rebuild compact GLB preserving all geometry bufferViews while re-encoding used textures.
out_gltf = copy.deepcopy(gltf)
out_bin = bytearray()
bv_map = {}

image_bvs = {im['bufferView'] for im in gltf.get('images', []) if 'bufferView' in im}

def append_chunk(data: bytes) -> tuple[int, int]:
    while len(out_bin) % 4:
        out_bin.append(0)
    offset = len(out_bin)
    out_bin.extend(data)
    return offset, len(data)

new_bvs = []
for idx, bv in enumerate(gltf.get('bufferViews', [])):
    if idx in image_bvs:
        continue
    start = bv.get('byteOffset', 0)
    chunk = binary[start:start + bv['byteLength']]
    new_off, new_len = append_chunk(chunk)
    new_bv = dict(bv)
    new_bv['byteOffset'] = new_off
    new_bv['byteLength'] = new_len
    bv_map[idx] = len(new_bvs)
    new_bvs.append(new_bv)

for acc in out_gltf.get('accessors', []):
    if 'bufferView' in acc:
        acc['bufferView'] = bv_map[acc['bufferView']]

new_images = []
for idx, im in enumerate(gltf.get('images', [])):
    if idx not in used_sources:
        # Keep placeholder 1x1 entry so texture indices remain valid if referenced.
        tiny = io.BytesIO()
        Image.new('RGB', (1, 1), (0, 0, 0)).save(tiny, format='WEBP', quality=80)
        off, length = append_chunk(tiny.getvalue())
        bv_idx = len(new_bvs)
        new_bvs.append({'bufferView': None, 'byteOffset': off, 'byteLength': length})
        del new_bvs[-1]['bufferView']
        new_bvs[-1]['buffer'] = 0
        new_images.append({'mimeType': 'image/webp', 'bufferView': bv_idx})
        continue
    bv = gltf['bufferViews'][im['bufferView']]
    img_bytes = binary[bv.get('byteOffset', 0):bv.get('byteOffset', 0) + bv['byteLength']]
    pil_img = Image.open(io.BytesIO(img_bytes))
    if max(pil_img.size) > 512:
        pil_img = pil_img.resize((512, 512), Image.LANCZOS)
    buf = io.BytesIO()
    pil_img.save(buf, format='WEBP', quality=85)
    off, length = append_chunk(buf.getvalue())
    bv_idx = len(new_bvs)
    new_bvs.append({'buffer': 0, 'byteOffset': off, 'byteLength': length})
    new_images.append({'mimeType': 'image/webp', 'bufferView': bv_idx})

while len(out_bin) % 4:
    out_bin.append(0)

out_gltf['bufferViews'] = new_bvs
out_gltf['images'] = new_images
out_gltf['buffers'] = [{'byteLength': len(out_bin)}]

json_bytes = json.dumps(out_gltf, separators=(',', ':')).encode('utf-8')
while len(json_bytes) % 4:
    json_bytes += b' '

total_len = 12 + 8 + len(json_bytes) + 8 + len(out_bin)
packed = bytearray()
packed += struct.pack('<III', 0x46546C67, 2, total_len)
packed += struct.pack('<II', len(json_bytes), 0x4E4F534A)
packed += json_bytes
packed += struct.pack('<II', len(out_bin), 0x004E4942)
packed += out_bin

b64 = base64.b64encode(bytes(packed)).decode('ascii')
js = (
    '// Embedded compact GLB fallback for file:// WebGL; regenerate from assets/player_model.glb with tools/bake-player.py.\n'
    f'window.embeddedPlayerModelData = "{b64}";\n'
)
(root / 'player-model-data.js').write_text(js, encoding='utf-8')
print(f'Baked file:// fallback player-model-data.js: {len(packed)/1024/1024:.2f} MB GLB -> {len(js)/1024/1024:.2f} MB JS')

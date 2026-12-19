"""Package the active PNGs for WebGL when index.html is opened using file://."""
import base64
import json
from pathlib import Path

root = Path(__file__).resolve().parent.parent
names = ('asphalt', 'concrete', 'metal', 'grass', 'canyon', 'ruins', 'snow', 'wood', 'carpet',
         'bark', 'foliage', 'leaves', 'alloy', 'polymer', 'chitin', 'fabric')
data = {
    name: 'data:image/png;base64,' + base64.b64encode(
        (root / 'textures' / 'generated' / (name + '.png')).read_bytes()
    ).decode('ascii')
    for name in names
}
(root / 'surface-texture-data.js').write_text(
    '// Embedded PNGs for file:// WebGL: regenerate with tools/embed-surface-textures.py.\n'
    + 'window.gameSurfaceTextureData=' + json.dumps(data, separators=(',', ':')) + ';\n',
    encoding='utf-8',
)

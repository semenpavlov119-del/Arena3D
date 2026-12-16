"""Exercise every map with the same file:// entry point used by the player."""
import base64
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parent.parent
with sync_playwright() as p:
    browser = p.chromium.launch(
        executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',
        headless=True,
        args=['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    )
    page = browser.new_page(viewport={'width': 640, 'height': 400})
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if 'Shader Error' in m.text or 'THREE.WebGLProgram' in m.text else None)
    page.goto((root / 'index.html').as_uri(), wait_until='networkidle')
    page.wait_for_function("typeof MAPS!=='undefined' && Object.values(gameSurfaceTextures.textures).every(t=>t.image?.width>0)")
    maps = page.evaluate('Object.keys(MAPS)')
    page.evaluate('renderer.setSize(320,200,false); renderer.shadowMap.enabled=false; window.surfaceView=new THREE.PerspectiveCamera(70,1.6,.1,1000); surfaceView.position.set(45,28,45); surfaceView.lookAt(0,0,0)')
    for map_id in maps:
        result = page.evaluate('''id => {
            applyMap(id);
            scene.updateMatrixWorld(true);
            renderer.render(scene,surfaceView);
            const counts={};
            for(const root of mapDecorations) root.traverse(o=>{
                for(const m of (Array.isArray(o.material)?o.material:[o.material])) {
                    const kind=m?.userData.generatedSurface;
                    if(kind) counts[kind]=(counts[kind]||0)+1;
                }
            });
            return {profile:!!gameSurfaceTextures.profiles[id],floor:floor.material.userData.generatedSurface,visible:floor.visible,counts};
        }''', map_id)
        assert result['profile'] and result['floor'], (map_id, result)
        assert result['visible'] or result['counts'], (map_id, result)
        print(map_id, result, flush=True)
        if map_id in ['arctic','castle','backstage','aurora_9']:
            data = page.evaluate('renderer.render(scene,surfaceView); renderer.domElement.toDataURL().split(",")[1]')
            (root / 'tools' / ('surfaces-' + map_id + '.png')).write_bytes(base64.b64decode(data))
    assert not errors, errors
    print('PASS:', len(maps), 'maps rendered from file:// with textured floors and scenery; no JavaScript or shader errors')
    browser.close()

from playwright.sync_api import sync_playwright
from pathlib import Path
import base64,sys
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':800,'height':500})
 page.on('pageerror',lambda e: print(e))
 page.goto((Path('index.html').resolve().as_uri() if '--local' in sys.argv else 'http://localhost:8080/'),wait_until='networkidle')
 page.wait_for_function("typeof gameSurfaceTextures!=='undefined' && Object.values(gameSurfaceTextures.textures).every(t=>t.image?.width>0)")
 result=page.evaluate("""() => {
 applyMap('forest');renderer.setSize(800,500,false);renderer.shadowMap.enabled=false;
 const v=new THREE.PerspectiveCamera(70,1.6,.1,200);v.position.set(-15,2,10);v.lookAt(-15,0,1);
 scene.updateMatrixWorld(true);renderer.render(scene,v);
 return {image:renderer.domElement.toDataURL().split(',')[1], materials:mapDecorations.filter(o=>o.userData.deckSurface).map(o=>({map:o.material.map?.image?.width,color:o.material.color.getHexString(),shader:o.material.onBeforeCompile.toString().slice(0,100),kind:o.material.userData.generatedSurface}))};
 }""")
 Path('tools/forest-surface-local.png' if '--local' in sys.argv else 'tools/forest-surface-check.png').write_bytes(base64.b64decode(result.pop('image')))
 assert all(m['map'] and m['kind']=='grass' for m in result['materials'])
 print(result);b.close()

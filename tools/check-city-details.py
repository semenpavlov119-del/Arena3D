from pathlib import Path
import base64
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
 page=b.new_page(viewport={'width':800,'height':500});errors=[]
 page.on('pageerror',lambda e: errors.append(str(e)))
 page.on('console',lambda m: errors.append(m.text) if 'Shader Error' in m.text or 'THREE.WebGLProgram' in m.text else None)
 page.goto((root/'index.html').as_uri(),wait_until='networkidle')
 page.wait_for_function("typeof MAPS!=='undefined' && Object.values(gameSurfaceTextures.textures).every(t=>t.image?.width>0)")
 result=page.evaluate("""() => {
 applyMap('city');renderer.setSize(800,500,false);renderer.shadowMap.enabled=false;
 const facades=new Set();let numbers=0;
 for(const root of mapDecorations) root.traverse(o=>{if(o.name.startsWith('city-house-number-'))numbers++;if(o.material?.userData.cityFacade)facades.add(o.material.color.getHexString());});
 const generator=beacon(9,8,0,'generator');
 const off=cityPoweredWindows.every(m=>m.emissive.getHex()===0);
 setOperationPropActive(generator,true);
 const on=cityPoweredWindows.every(m=>m.emissive.getHex()!==0);
 const view=new THREE.PerspectiveCamera(70,1.6,.1,220);view.position.set(-5,2.4,-43);view.lookAt(-17,5,-29);
 scene.updateMatrixWorld(true);renderer.render(scene,view);
 const image=renderer.domElement.toDataURL().split(',')[1];
 const count=cityPoweredWindows.length;setOperationPropActive(generator,false);
 const reset=cityPoweredWindows.every(m=>m.emissive.getHex()===0);
 applyMap('forest');applyMap('city');
 const rebuilt=cityPoweredWindows.length===count && cityPoweredWindows.every(m=>m.emissive.getHex()===0);
 return {colors:[...facades],numbers,windows:count,off,on,reset,rebuilt,image};
 }""")
 (root/'tools/city-details.png').write_bytes(base64.b64decode(result.pop('image')))
 assert len(result['colors'])==3 and result['numbers']==6 and result['windows']>0,result
 assert all(result[k] for k in ['off','on','reset','rebuilt']),result
 assert not errors,errors
 print('PASS:',result);b.close()

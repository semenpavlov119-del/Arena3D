from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    page=browser.new_page(viewport={'width':1280,'height':720})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text) if m.type=='error' and ('THREE.WebGLProgram' in m.text or 'Shader Error' in m.text) else None)
    for name in ['surface-textures.js'] + ['textures/generated/'+n+'.png' for n in ['asphalt','concrete','metal','grass','canyon','ruins']]:
        response=page.request.get('http://localhost:8080/'+name)
        assert response.status==200, (name,response.status)
    page.goto('http://localhost:8080/',wait_until='networkidle')
    page.wait_for_function("typeof gameSurfaceTextures !== 'undefined' && typeof MAPS !== 'undefined'")
    page.wait_for_function("Object.values(gameSurfaceTextures.textures).every(t=>t.image?.width>0)",timeout=60000)
    results=page.evaluate("""() => {
        renderer.setSize(480,270,false); renderer.shadowMap.enabled=false;
        const result={}; const view=new THREE.PerspectiveCamera(70,1,.1,1000); view.position.set(65,65,65); view.lookAt(0,0,0);
        for(const id of ['city','forest','canyon','ruins','factory','default','forest']) {
            applyMap(id);
            scene.updateMatrixWorld(true);
            renderer.render(scene,view);
            const counts={};
            for(const root of mapDecorations) root.traverse(o=>{
                for(const m of (Array.isArray(o.material)?o.material:[o.material])) {
                    const kind=m?.userData.generatedSurface;
                    if(kind) counts[kind]=(counts[kind]||0)+1;
                }
            });
            result[id]=counts;
        }
        const prop=beacon(0,0,0,'generator');
        renderer.render(scene,view);
        result.images=Object.values(gameSurfaceTextures.textures).every(t=>t.image?.width>0);
        result.generator=prop.children.some(o=>o.material?.userData.generatedSurface==='metal');
        return result;
    }""")
    print(results)
    assert results['images'] and results['generator']
    assert results['forest'].get('grass',0)>=5 and 'earth' not in results['forest']
    assert all(results[m] for m in ['city','forest','canyon','ruins'])
    assert not errors,errors
    print('PASS: six images loaded, maps switched and shaders rendered, generator textured, no JavaScript exceptions or shader errors')
    browser.close()


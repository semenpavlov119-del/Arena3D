from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
 page=b.new_page()
 page.set_default_timeout(120000)
 page.on('pageerror',lambda e: print(e,flush=True))
 page.route('**/preview',lambda route:route.fulfill(content_type='text/html',body='<body></body>'))
 page.goto('http://localhost:8080/preview')
 page.set_content('<body></body>')
 for f in ['vendor/three/three.min.js','textures/hero/hero.js','textures/hero/mix-hero.js']:page.add_script_tag(path=f)
 page.evaluate("""async()=>{
 const scene=new THREE.Scene(),model=new THREE.Group(),camera=new THREE.PerspectiveCamera(36,1,.01,50),r=new THREE.WebGLRenderer({preserveDrawingBuffer:true});
 r.setSize(480,480);document.body.appendChild(r.domElement);scene.background=new THREE.Color(0x536170);
 scene.add(model,new THREE.HemisphereLight(0xffffff,0xddddff,2));
 const loaded=new Promise(res=>THREE.DefaultLoadingManager.onLoad=res);
 const hero=createMixHero(model);window.exotrooperScoutWrist=new THREE.Vector3();
 poseMixHero({hero,weaponSocket:new THREE.Group()},'idle',.3,.1);
 camera.position.set(1,.25,3.3);camera.lookAt(0,0,0);await loaded;r.render(scene,camera);
 }""")
 page.locator('canvas').screenshot(path='mixamo.png')
 b.close()

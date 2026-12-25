from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(channel='chrome',args=['--enable-unsafe-swiftshader'])
 page=b.new_page()
 page.set_default_timeout(120000)
 page.on('pageerror',lambda e: print(e,flush=True))
 page.route('**/preview',lambda route:route.fulfill(content_type='text/html',body='<body></body>'))
 page.goto('http://localhost:8080/preview')
 page.set_content('<body></body>')
 for f in ['vendor/three/three.min.js','textures/hero/hero.js','textures/hero/extra.js','textures/hero/mix-hero.js']:page.add_script_tag(path=f)
 game=Path('game.js').read_text(encoding='utf8')
 anim=Path('player-animation.js').read_text(encoding='utf8')
 for f in ['player-model.js','equipment-models.js','player-animation-data.js']:page.add_script_tag(path=f)
 page.add_script_tag(content="const gameSurfaceTextures={applyObject:m=>m};"+game[game.index('const weapons ='):game.index('\n}',game.index('function assembleWeapon'))+2]+";loadEquipmentModels();")
 page.add_script_tag(content=anim[:anim.index('let thirdPersonEnabled')])
 page.evaluate("""async all=>{
 const scene=new THREE.Scene(),model=createAnimatedScout(0xaaaaaa),camera=new THREE.PerspectiveCamera(29,1,.01,50),r=new THREE.WebGLRenderer({preserveDrawingBuffer:true});
 r.autoClear=false;r.setSize(1000,780);document.body.appendChild(r.domElement);scene.background=new THREE.Color(0x536170);
 scene.add(model,new THREE.HemisphereLight(0xffffff,0xddddff,1.3));
 const loaded=new Promise(res=>THREE.DefaultLoadingManager.onLoad=res);
 window.player1={model,weaponIndex:0,velocity:{x:0,z:0},speed:4,onGround:true,lastShot:-1};
 Object.assign(window,{player2:{},keyState1:{},gameMode:'solo'});
 animateScout(player1,.016);await loaded;
 for(let row=0;row<3;row++)for(let col=0;col<5;col++){
 player1.weaponIndex=2;
 const state=Object.keys(extraHero)[row*5+col];
 player1.traversalKind=state;player1.model.userData.animation=state;
 player1.model.userData.animationTime=extraHero[state].duration*(state==='death'?.95:.48)-.25;
 animateScout(player1,.25);
 camera.position.set(-2.2,.42,4.35);
 camera.lookAt(0,0,.12);r.setViewport(col*200,(2-row)*260,200,260);r.setScissorTest(true);r.setScissor(col*200,(2-row)*260,200,260);camera.aspect=200/260;camera.updateProjectionMatrix();r.render(scene,camera);
 }
 }""",len(sys.argv)>2 or sys.argv[1]=="weapons-check")
 page.locator('canvas').screenshot(path=sys.argv[1]+'.png')
 b.close()

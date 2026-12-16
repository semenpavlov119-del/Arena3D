"""Focused UI/model regressions; gallery uses an isolated scene setup, not gameplay."""
import base64
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,
        args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page(viewport={'width':1280,'height':720})
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://localhost:8080/',wait_until='domcontentloaded')
    page.wait_for_function("typeof operationPropTextures !== 'undefined' && !document.getElementById('main-menu').classList.contains('menu-hidden')")
    def run(code):return page.evaluate(code)
    run("document.getElementById('splash-screen').remove(); captureGamePointer=()=>{}; panelMode.value='off'; updatePanelMode(); currentLang='ru'; applyLanguage()")
    page.locator('#btn-tutorial').click()
    assert not page.locator('#training-skip').is_visible()
    page.keyboard.press('Escape')
    assert page.locator('#training-skip').is_visible()
    assert not page.locator('#tutorial-text').is_visible(), 'Pause heading must not be obscured by the tutorial panel'
    page.screenshot(path=str(Path(__file__).parent/'training-pause.png'))
    page.locator('#training-again').click()
    assert run("gameState==='playing' && trainingRoute.step===0 && pauseMenu.classList.contains('menu-hidden')")
    page.keyboard.press('Escape')
    page.locator('#training-advanced').click()
    page.wait_for_function('enemies.length===3')
    assert run("gameState==='playing' && !trainingRoute && pauseMenu.classList.contains('menu-hidden')")
    page.keyboard.press('Escape')
    page.locator('#training-skip').click()
    assert run("gameState==='menu' && sessionObjects.size===0")
    run("currentLang='en'; applyLanguage(); btnTutorial.click()")
    page.keyboard.press('Escape')
    assert page.locator('#training-advanced').inner_text()=='Boss practice'
    page.set_viewport_size({'width':390,'height':844})
    page.locator('#training-advanced').scroll_into_view_if_needed()
    box=page.locator('#training-advanced').bounding_box()
    assert box['height']>=44 and box['x']>=0 and box['x']+box['width']<=390
    page.locator('#training-advanced').click()
    assert run("gameState==='playing'")
    page.set_viewport_size({'width':1280,'height':720})
    run('showMenu(); startCampaign(0); setGameState("paused")')
    assert run("[operation.generator,operation.transmitter,operation.exit].map(m=>m.userData.propKind).join(',')==='generator,transmitter,evac'")
    assert run("[operation.generator,operation.transmitter,operation.exit].every(m=>m.children.length>8 && !new THREE.Box3().setFromObject(m).isEmpty())")
    run("setOperationPropActive(operation.generator); window.disposedParts=0; for(const root of sessionObjects) root.traverse(m=>m.geometry?.addEventListener('dispose',()=>disposedParts++)); showMenu()")
    assert run('disposedParts>30 && sessionObjects.size===0')
    for _ in range(3):run('startCampaign(0); showMenu()')
    assert run('operationPropTextures.size===3'), 'Shared textures must not accumulate on retry'
    # Render a gallery of the exact game models, without changing production game flow.
    gallery=run("""() => {
        applyMap('default');clearArenaCombat();
        const kinds=['generator','transmitter','console','evac','beacon'];
        for(let i=0;i<kinds.length;i++) beacon(-6+i*3,0,0,kinds[i]);
        const view=new THREE.PerspectiveCamera(48,1280/720,.1,100);
        view.position.set(7,6,17);view.lookAt(0,.7,0);
        renderer.setSize(1280,720,false);scene.updateMatrixWorld(true);renderer.render(scene,view);
        return renderer.domElement.toDataURL('image/png').split(',')[1];
    }""")
    (Path(__file__).parent/'props-gallery.png').write_bytes(base64.b64decode(gallery))
    assert not errors,errors
    print('PASS: desktop and narrow pause buttons, replay, boss practice, skip, RU/EN, models, disposal and texture reuse; no pageerror')
    browser.close()

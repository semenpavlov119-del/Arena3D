"""Browser integration tests. State setup is deliberate; this is not a manual playthrough."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe', headless=True,
        args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page(viewport={'width':1100,'height':750})
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto('http://localhost:8080/',wait_until='domcontentloaded')
    page.wait_for_function("typeof operationCopy !== 'undefined' && !document.getElementById('main-menu').classList.contains('menu-hidden')")
    page.evaluate("document.getElementById('splash-screen').remove(); captureGamePointer=()=>{}")
    def run(script): return page.evaluate(script)
    run('startCampaign(0,false,null,true)')
    page.wait_for_function('operation && enemies.length > 0')
    page.keyboard.down('s')
    page.wait_for_function("player1.model.userData.animation==='walkBack'",timeout=15000)
    page.keyboard.up('s')
    print(run("""() => {
      const player=player1, data=player.model.userData;
      const tested=[];
      for(const exo of [true,false]){
        useExotrooper=exo;
        syncPlayerAppearance(player);
        for(const state of Object.keys(scoutAnimationData.clips)){
          player.traversalKind=state;
          for(let i=0;i<30;i++){
            animateScout(player,.05);
            player.model.updateMatrixWorld(true);
            player.model.traverse(o=>{if(!o.matrixWorld.elements.every(Number.isFinite)) throw Error(state)});
          }
          tested.push(data.animation);
        }
      }
      player.traversalKind=null;
      return tested;
    }"""))
    print(errors)
    assert not errors
    browser.close()

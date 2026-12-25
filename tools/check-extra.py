"""Browser integration tests. State setup is deliberate; this is not a manual playthrough."""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe', headless=True,
        args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page(viewport={'width':1280,'height':800})
    page.set_default_timeout(180000)
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto('http://localhost:8080/',wait_until='domcontentloaded')
    page.wait_for_function("typeof operationCopy !== 'undefined' && !document.getElementById('main-menu').classList.contains('menu-hidden')")
    page.evaluate("document.getElementById('splash-screen').remove(); captureGamePointer=()=>{}")
    def run(script): return page.evaluate(script)
    run('startCampaign(0,false,null,true)')
    page.wait_for_function('operation && enemies.length > 0')
    print(run("""()=>{
      const p=player1,d=p.model.userData,seen=[];
      const check=name=>{
        for(let i=0;i<8;i++)animateScout(p,.03);
        if(d.animation!==name || !d.hero.bones.every(b=>b.position.toArray().concat(b.quaternion.toArray()).every(Number.isFinite)))throw Error(name+' got '+d.animation);
        seen.push(name);
      };
      p.lastShot=-1;p.lastThrow=-10;p.onGround=true;
      for(const [state,keys] of Object.entries({walkBack:'S',left:'A',strafe:'D',runBack:'S',runRight:'D',runLeft:'A',runBackLeft:'SA'})){
        for(const k of 'SAD')keyState1['Key'+k]=keys.includes(k);
        p.velocity.x=p.speed*(state.startsWith('run')?1.6:1);
        check(state);
      }
      p.velocity.set(0,0,0);p.aimHeld=true;check('aim');p.lastShot=performance.now()/1000;check('aim');p.aimHeld=false;check('idle');p.lastShot=-1;
      p.onGround=false;p.velocity.y=-4;check('fall');p.onGround=true;check('land');
      p.switchWeapon(2);check('draw');
      for(const state of ['hit','pickup','victory']){heroEvent(p,state);check(state)}
      p.alive=false;check('death');
      return seen;
    }"""))
    assert not errors,errors
    browser.close()

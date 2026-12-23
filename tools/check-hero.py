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
    page.wait_for_function('player1.model?.userData.hero?.ready')
    page.wait_for_timeout(1600)
    page.screenshot(path='hero-preview.png',timeout=120000)
    print(errors,run('player1.model.userData.style'))
    browser.close()

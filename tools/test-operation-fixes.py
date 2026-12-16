"""Regressions for repair rewards, legacy achievements, counter labels and CTA contrast.

Combat state is arranged explicitly; these are integration tests, not a playthrough.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,
        args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page(viewport={'width':1100,'height':750})
    errors=[]
    page.on('pageerror',lambda error:errors.append(str(error)))
    page.goto('http://localhost:8080/',wait_until='domcontentloaded')
    ready="typeof operationCopy !== 'undefined' && levelData && document.getElementById('campaign-select').options.length>0 && !document.getElementById('main-menu').classList.contains('menu-hidden')"
    page.wait_for_function(ready)
    def run(code,arg=None):return page.evaluate(code,arg)
    run("document.getElementById('splash-screen').remove(); captureGamePointer=()=>{}")
    for name in ['Ветеран операции','Стальные нервы','Холодный протокол пройден','campaign','hard','protocol']:
        run("name=>{localStorage.setItem(campaignProgressKey,JSON.stringify({current:3,unlocked:4}));localStorage.setItem('arena.achievements.v1',JSON.stringify({unlocked:[name],seconds:4321}));}",name)
        assert run('readCampaignProgress().complete && readCampaignProgress().unlocked===10 && readCampaignProgress().current===3'), name
        assert run("JSON.parse(localStorage.getItem('arena.achievements.v1')).seconds===4321")
    for value in [['Бессмертный'],[],None,'campaign']:
        run("value=>localStorage.setItem('arena.achievements.v1',JSON.stringify({unlocked:value}))",value)
        assert run('readCampaignProgress().unlocked===4 && !readCampaignProgress().complete')
    # Use the actual achievement writer for reload: its pagehide handler saves its
    # in-memory stats and would overwrite a localStorage-only fixture on unload.
    run("awards.campaign(0);difficulty='medium';awards.finishCampaign()")
    page.reload()
    page.wait_for_function(ready)
    run("document.getElementById('splash-screen').remove();captureGamePointer=()=>{}")
    assert page.locator('#campaign-select option').count()==11
    assert page.locator('#campaign-select').input_value()=='3'
    assert run("getComputedStyle(btnCampaign).color==='rgb(239, 255, 254)'")
    page.locator('#btn-campaign').hover()
    assert run("getComputedStyle(btnCampaign).color==='rgb(239, 255, 254)'"), 'Hover must retain light text'
    page.locator('#btn-campaign').focus()
    assert run("getComputedStyle(btnCampaign).color==='rgb(239, 255, 254)' && getComputedStyle(btnCampaign).outlineStyle==='solid'")
    page.screenshot(path=str(Path(__file__).parent/'campaign-button.png'))
    run("localStorage.removeItem('arena.achievements.v1');startCampaign(0);setGameState('paused');tickSession(.01);currentLang='ru';applyLanguage();updateMissionHUD()")
    assert run('enemies.length===1 && operation.queue.length===3')
    assert page.locator('[data-i18n="label_enemies"]').text_content()=='👾 Врагов на карте:'
    assert 'Осталось устранить: 4' in page.locator('#mission-objective').inner_text()
    page.set_viewport_size({'width':390,'height':844})
    assert run("[...getEl('hud1').children].filter(e=>e.getBoundingClientRect().width>0).every(e=>e.getBoundingClientRect().right<=390)"), 'Longer labels must fit a narrow HUD'
    page.screenshot(path=str(Path(__file__).parent/'counter-labels-mobile.png'))
    run("currentLang='en';applyLanguage();updateMissionHUD()")
    assert page.locator('[data-i18n="label_enemies"]').text_content()=='👾 Enemies on map:'
    assert 'Enemies remaining: 4' in page.locator('#mission-objective').inner_text()
    # Reach the third reward with two different perks already chosen.
    run("clearArenaCombat();operation.queue=[];operation.perks=new Set(['armor','reload']);operation.choices=2;operation.stage='hold';operation.hold=75;operation.wave=3;player1.health=40;tickSession(.01)")
    run("[...getEl('operation-choice').querySelectorAll('button')].find(b=>b.textContent===opText('heal')).click()")
    assert run("operation.stage==='evac' && operation.choices===3 && player1.health===75"), 'Third-choice repair must heal immediately'
    # Clear the last encounter away from the evacuation marker.
    run("clearArenaCombat();operation.queue=[];player1.camera.position.set(9,player1.height,24);player1.health=20;tickSession(.01)")
    assert run("operation.stage==='evac' && player1.health===55 && operation.evacCleared"), 'Final clearance must heal before reaching the exit'
    run('tickSession(.01);tickSession(.01)')
    assert run('player1.health===55'), 'Waiting in a cleared area must not repeatedly heal'
    run('player1.health=90;repairAfterClearance()')
    assert run('player1.health===100'), 'Repair must respect max health'
    # An early repair keeps working on subsequent major clearances.
    run("startCampaign(0);clearArenaCombat();operation.queue=[];player1.health=40;tickSession(.01);[...getEl('operation-choice').querySelectorAll('button')].find(b=>b.textContent===opText('heal')).click()")
    assert run("player1.health===75 && operation.stage==='generator'")
    run("operation.stage='route';operation.routeChosen='boulevard';operation.queue=[];player1.health=30;tickSession(.01)")
    assert run('player1.health===65 && !!operation.afterChoice')
    run("startCampaign(0);clearArenaCombat();operation.queue=[];operation.stage='evac';player1.health=20;tickSession(.01)")
    assert run('player1.health===20'), 'Runs without repair must not receive healing'
    assert not errors,errors
    print('PASS: third-choice and subsequent repair, final clearance once, health cap, legacy Russian saves and IDs, reload, RU/EN counters, narrow HUD, normal/hover/focus CTA; no pageerror')
    browser.close()

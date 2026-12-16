"""Combat freeze, automatic radio captions, pause ownership and caption placement."""
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,
        args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
    page=browser.new_page(viewport={'width':1100,'height':750})
    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://localhost:8080/',wait_until='domcontentloaded')
    page.wait_for_function("typeof campaignStory !== 'undefined' && levelData && document.getElementById('campaign-select').options.length>0")
    def run(code):return page.evaluate(code)
    run("document.getElementById('splash-screen').remove();captureGamePointer=()=>{};panelMode.value='off';updatePanelMode();currentLang='ru';applyLanguage();startCampaign(0)")
    assert run("gameState==='dialogue' && campaignStory.isBlocking()")
    assert run("CAMPAIGN_STORY.chapters.every(c=>c.clips.find(s=>s.id==='intro').blocking) && !CAMPAIGN_STORY.chapters[0].clips.find(s=>s.id==='power').blocking")
    run("spawnEnemy(false,'sniper');player1.mag=2;player1.reload();throwGrenade(player1)")
    snapshot="JSON.stringify({elapsed:operation.elapsed,health:player1.health,protection:missionProtectionUntil,reload:player1.reloadElapsed,enemy:enemies.map(e=>e.position.toArray()),grenades:thrownGrenades.map(g=>({pos:g.position.toArray(),age:g.userData.age}))})"
    before=run(snapshot)
    page.wait_for_timeout(1200)
    assert run(snapshot)==before, 'Intro must freeze damage, enemies, grenades, reload and operation time'
    assert run("getEl('mission-objective').textContent.split('\\n')[0]===getMissionName(0)")
    assert 'Город: восстановить питание' not in page.locator('#mission-objective').inner_text()
    assert page.locator('#story-subtitle button').count()==0
    # Escape pauses the scene itself; Resume must not let combat run behind it.
    page.keyboard.press('Escape')
    assert run("gameState==='paused' && !pauseMenu.classList.contains('menu-hidden')")
    text=page.locator('#story-subtitle .story-line').text_content()
    run('for(let i=1;i<200;i++)campaignStory.update(performance.now()+i*1000)')
    assert page.locator('#story-subtitle .story-line').text_content()==text
    run("openSettings('pause');closeSettings();togglePause()")
    assert run("gameState==='dialogue' && pauseMenu.classList.contains('menu-hidden')")
    run('handleYandexPlatformPause();for(let i=1;i<200;i++)campaignStory.update(performance.now()+i*1000)')
    assert page.locator('#story-subtitle .story-line').text_content()==text
    run('handleYandexPlatformResume()')
    assert run("gameState==='dialogue'")
    run('for(let i=1;i<200;i++)campaignStory.update(performance.now()+i*1000)')
    assert run("gameState==='playing' && !campaignStory.isBlocking()")
    page.wait_for_function('operation.elapsed>0')
    # Radio does not require confirmation and the simulation continues underneath.
    run("campaignStory.signal('power');campaignStory.update(performance.now())")
    assert run("gameState==='playing'")
    elapsed=run('operation.elapsed')
    page.wait_for_timeout(500)
    assert run('operation.elapsed')>elapsed
    assert page.locator('#story-subtitle button').count()==0
    run('for(let i=1;i<100;i++)campaignStory.update(performance.now()+i*1000)')
    assert not page.locator('#story-subtitle').is_visible()
    run("campaignStory.signal('recording');campaignStory.update(performance.now())")
    assert run("gameState==='dialogue' && campaignStory.isBlocking()")
    before=run(snapshot);page.wait_for_timeout(500)
    assert run(snapshot)==before
    # Caption placement: keep the center clear in narrow desktop and touch layouts.
    page.set_viewport_size({'width':390,'height':844})
    for touch in ['off','on']:
        run(f"panelMode.value='{touch}';updatePanelMode();startCampaign(0,false,null,true);campaignStory.signal('power');campaignStory.update(performance.now())")
        bounds=page.locator('#story-subtitle').bounding_box()
        assert bounds['y']>844/2+12 and bounds['y']+bounds['height']<=844
        assert run("getEl('hud1').getBoundingClientRect().bottom<=getEl('story-subtitle').getBoundingClientRect().top || getEl('hud1').getBoundingClientRect().top>=getEl('story-subtitle').getBoundingClientRect().bottom"), 'HUD and subtitles overlap'
        if touch in ['off','on']:
            assert run("getEl('hud1').getBoundingClientRect().top-getEl('story-subtitle').getBoundingClientRect().bottom>=12"), 'Narrow captions must sit at least 12px above HUD'
            run("getEl('hud1').style.paddingBlock='20px';player1.detectorActive=true;player1.detectorTimer=10;player1.updateHUD();updateMissionHUD();campaignStory.update(performance.now())")
            page.wait_for_timeout(100)
            assert run("getEl('hud1').getBoundingClientRect().top-getEl('story-subtitle').getBoundingClientRect().bottom>=12"), 'Gap must follow HUD height changes'
            run("getEl('hud1').style.paddingBlock='';player1.detectorActive=false;player1.updateHUD();updateMissionHUD();campaignStory.update(performance.now())")
        page.screenshot(path=str(Path(__file__).parent/f'story-radio-{touch}-mobile.png'))
    run('startCampaign(0);campaignStory.update(performance.now())')
    bounds=page.locator('#story-subtitle').bounding_box()
    assert bounds['y']>844/2+12
    page.screenshot(path=str(Path(__file__).parent/'story-intro-mobile.png'))
    page.set_viewport_size({'width':844,'height':390})
    run("panelMode.value='off';updatePanelMode();startCampaign(0,false,null,true);campaignStory.signal('power');campaignStory.update(performance.now())")
    assert run("getEl('story-subtitle').getBoundingClientRect().top>innerHeight/2"), 'Landscape center must stay clear'
    assert run("getEl('hud1').getBoundingClientRect().right<=getEl('story-subtitle').getBoundingClientRect().left || getEl('hud1').getBoundingClientRect().top>=getEl('story-subtitle').getBoundingClientRect().bottom"), 'Landscape HUD overlap'
    page.screenshot(path=str(Path(__file__).parent/'story-radio-landscape.png'))
    # A survival mission must retain all of its time during the briefing.
    run('startCampaign(1)')
    remaining=run('campaignMissions[1].timeLeft ?? campaignMissions[1].time')
    page.wait_for_timeout(500)
    assert run('campaignMissions[1].timeLeft ?? campaignMissions[1].time')==remaining
    run('for(let i=1;i<200;i++)campaignStory.update(performance.now()+i*1000)')
    page.wait_for_function('campaignMissions[1].timeLeft<campaignMissions[1].time')
    # Mode switch cannot retain a story-owned pause.
    run("startCampaign(0);startSolo('city')")
    assert run("gameState==='playing' && !campaignStory.isBlocking()")
    assert not errors,errors
    print('PASS: intro/story combat freeze, auto-resume, ordinary radio, Escape/settings/platform pause, timers, title, narrow desktop/touch placement, mode switch; no pageerror')
    browser.close()

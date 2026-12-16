"""Story data, authenticated admin preview, subtitles and lifecycle integration."""
import json
import subprocess
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parents[1]
server=subprocess.Popen(['node','admin-server.cjs'],cwd=root,stdout=subprocess.PIPE,stderr=subprocess.PIPE,
    text=True,encoding='utf-8',creationflags=subprocess.CREATE_NO_WINDOW)
try:
    server.stdout.readline()
    login=server.stdout.readline().strip()
    assert login.startswith('http://127.0.0.1:')
    origin=login.split('/login/')[0]
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe',headless=True,
            args=['--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'])
        context=browser.new_context(viewport={'width':1100,'height':750})
        assert context.request.get(origin).status==403
        page=context.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.goto(login,wait_until='domcontentloaded')
        page.wait_for_function("typeof campaignStory !== 'undefined' && levelData && document.getElementById('campaign-select').options.length>0")
        def run(code,arg=None):return page.evaluate(code,arg)
        run("document.getElementById('splash-screen').remove();captureGamePointer=()=>{};currentLang='ru';applyLanguage();panelMode.value='off';updatePanelMode()")
        counts=run("({chapters:CAMPAIGN_STORY.chapters.length,clips:CAMPAIGN_STORY.chapters.reduce((n,c)=>n+c.clips.length,0),lines:CAMPAIGN_STORY.chapters.reduce((n,c)=>n+c.clips.reduce((a,s)=>a+s.lines.length,0),0)})")
        assert counts=={'chapters':11,'clips':36,'lines':72},counts
        assert run("CAMPAIGN_STORY.chapters.every((c,i)=>c.map===campaignMissions[i].map && ['intro','outro'].every(id=>c.clips.some(s=>s.id===id)) && c.clips.every(s=>s.lines.every(l=>l.ru && l.en && CAMPAIGN_STORY.speakers[l.speaker])))")
        page.get_by_role('button',name='Админ-панель',exact=True).click()
        assert page.locator('#admin-story-mission option').count()==11
        assert page.locator('#admin-story-part option').count()==6
        snapshot=run("JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])))")
        page.locator('#admin-story-part').select_option('power')
        page.locator('#admin-story-watch').click()
        assert run("campaignStory.isPreview() && gameState==='paused' && !operation && enemies.length===0")
        assert 'Свет есть' in page.locator('#story-preview-line').inner_text()
        assert run("[...sessionObjects].some(m=>m.userData.propKind==='generator' && m.userData.active)")
        page.screenshot(path=str(root/'tools/story-preview-city.png'))
        page.locator('#story-tools-title').click()
        page.locator('#story-play').click()
        before=page.locator('#story-preview-line').inner_text()
        run('for(let i=1;i<50;i++)campaignStory.update(performance.now()+i*1000)')
        assert page.locator('#story-preview-line').inner_text()==before
        page.keyboard.press('Escape')
        assert page.locator('#arena-admin-panel').is_visible()
        assert run("JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k=>[k,localStorage.getItem(k)])))")==snapshot,'Preview changed saved progress'
        page.locator('#admin-story-mission').select_option('9')
        assert 'Последний рейс' in page.locator('#admin-story-mission option:checked').inner_text()
        page.locator('#admin-story-chapter').click()
        page.locator('#story-tools-title').click()
        assert page.locator('#story-line-select option').count()==6
        page.locator('#story-next').click()
        page.locator('#story-replay').click()
        assert page.locator('#story-line-select').input_value()=='0'
        page.keyboard.press('Escape')
        with page.expect_download() as downloaded:page.locator('#admin-story-export').click()
        srt=Path(downloaded.value.path()).read_text(encoding='utf-8')
        assert '00:00:00,000 --> ' in srt and 'Маяк:' in srt and 'Порт' in srt
        for language in ['ru','en']:
            run('language=>currentLang=language',language)
            for chapter in range(11):
                text=run('i=>campaignStory.srt(i)',chapter)
                assert text.startswith('1\n00:00:00,000 --> ') and 'undefined' not in text
        run("currentLang='ru';applyLanguage()")
        # Exercise all maps in readonly previews; data clips themselves are validated above.
        for chapter in range(11):
            run('i=>campaignStory.preview(i,"all",null)',chapter)
            assert run('campaignStory.isPreview() && !enemies.length')
            assert page.locator('#story-line-select option').count()>=6
            run('campaignStory.close()')
        run('startCampaign(0)')
        run('campaignStory.update(performance.now())')
        assert 'Противник захватил' in page.locator('#story-subtitle').inner_text()
        run('togglePause();for(let i=1;i<50;i++)campaignStory.update(performance.now()+i*1000)')
        assert not page.locator('#story-subtitle').is_visible()
        run('togglePause();campaignStory.update(performance.now())')
        assert 'Противник захватил' in page.locator('#story-subtitle').inner_text()
        run("showMenu();startSolo('city');campaignStory.update(performance.now())")
        assert not page.locator('#story-subtitle').is_visible()
        run('startCampaign(2);advanceCampaignMission()')
        assert run('campaignMission===3')
        run('campaignStory.update(performance.now())')
        assert 'резервный командный пункт' in page.locator('#story-subtitle').inner_text()
        run('startCampaign(10);advanceCampaignMission()')
        assert page.locator('#story-preview').is_visible()
        page.locator('#story-tools-title').click()
        page.locator('#story-line-select').select_option('3')
        page.locator('#story-tools-title').click()
        assert 'Сеть освобождена' in page.locator('#story-preview-line').inner_text()
        page.set_viewport_size({'width':390,'height':844})
        page.screenshot(path=str(root/'tools/story-ending-mobile.png'))
        assert page.locator('#story-close').bounding_box()['x']>=0
        page.keyboard.press('Escape')
        assert page.locator('#main-menu').is_visible()
        # An ended preview must offer a distinct action that starts its mission.
        run("campaignStory.preview(4,'intro',null);for(let i=1;i<220;i++)campaignStory.update(performance.now()+i*1000)")
        assert page.locator('#story-play').text_content()=='Повторить фрагмент'
        assert page.locator('#story-continue').inner_text()=='Продолжить к миссии'
        page.locator('#story-continue').click()
        assert run("gameMode==='campaign' && campaignMission===4 && gameState==='playing' && enemies.length>0 && !campaignStory.isPreview()")
        assert not page.locator('#story-preview').is_visible()
        run('campaignStory.update(performance.now())')
        assert not page.locator('#story-subtitle').is_visible(), 'Already viewed intro must not restart'
        run('window.startedEnemies=enemies.slice();getEl("story-continue").click()')
        assert run('enemies.length===startedEnemies.length && enemies.every((e,i)=>e===startedEnemies[i])'), 'Double activation must not start a second run'
        # Returning to the admin panel should still work independently of launching.
        run("showMenu();campaignStory.preview(0,'intro',null)")
        page.locator('#story-continue').click()
        assert run("campaignMission===0 && operation && gameState==='playing'")
        run("campaignStory.signal('power');campaignStory.update(performance.now())")
        assert 'Свет есть' in page.locator('#story-subtitle').inner_text()
        assert page.locator('#story-dismiss').count()==0
        run('for(let i=1;i<100;i++)campaignStory.update(performance.now()+i*1000)')
        assert run("gameState==='playing' && campaignMission===0 && !!operation")
        assert not page.locator('#story-subtitle').is_visible()
        run("campaignStory.signal('recording');campaignStory.update(performance.now())")
        assert page.locator('#story-subtitle').is_visible(), 'Later story events must remain available'
        assert run("gameState==='playing' && !campaignStory.isBlocking()")
        run('for(let i=1;i<150;i++)campaignStory.update(performance.now()+i*1000)')
        assert not page.locator('#story-subtitle').is_visible()
        assert run("gameState==='playing' && !campaignStory.isBlocking()")
        run("showMenu();currentLang='en';applyLanguage();campaignStory.preview(9,'intro',null)")
        assert page.locator('#story-continue').inner_text()=='Continue to mission'
        assert page.locator('#story-play').text_content()=='Pause dialogue'
        page.locator('#story-continue').click()
        assert run("campaignMission===9 && gameState==='playing'")
        run('campaignStory.ending()')
        assert page.locator('#story-continue').inner_text()=='Main menu'
        page.locator('#story-continue').click()
        assert run("gameState==='menu' && !campaignStory.isPreview()")
        assert not errors,errors
        print(json.dumps({'passed':counts,'preview_progress_unchanged':True,'srt_ru_en':True,'page_errors':errors}))
        browser.close()
finally:
    server.terminate();server.wait(timeout=10)

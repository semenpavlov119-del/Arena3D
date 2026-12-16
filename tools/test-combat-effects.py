"""Two real browser clients exercising multiplayer combat feedback."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = os.environ.get('ARENA_TEST_URL', 'http://127.0.0.1:8091/')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=r'C:\Program Files\Google\Chrome\Application\chrome.exe', headless=True,
        args=['--enable-webgl', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    contexts = [browser.new_context(viewport={'width': 960, 'height': 640}) for _ in range(2)]
    pages = [c.new_page() for c in contexts]
    errors = []
    for page in pages:
        print('Loading client', pages.index(page) + 1, url, flush=True)
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url, wait_until='domcontentloaded', timeout=90000)
        page.wait_for_function("typeof player1 !== 'undefined' && player1.feedbackLayer && typeof netMatch !== 'undefined'", timeout=90000)
        page.evaluate("document.getElementById('splash-screen').style.display = 'none'")
        print('Client ready', pages.index(page) + 1, flush=True)
    host, guest = pages
    host.evaluate("connectServer(true, { mode:'duel', mapId:'ruins', rounds:3 })")
    host.wait_for_function('netRoomCode.value.length === 8')
    code = host.evaluate('netRoomCode.value')
    guest.evaluate('(code) => { netJoinInput.value = code; connectServer(false); }', code)
    for page in pages:
        page.wait_for_function("netMatch?.phase === 'active' && gameState === 'playing'")
    print('Both players connected', flush=True)
    # Capture transient effects before the animation frame removes their meshes.
    guest.evaluate("""() => {
        window.receivedShots = [];
        const original = receiveNetShot;
        receiveNetShot = msg => { original(msg); receivedShots.push({weapon:msg.weapon,
            count:tracers.filter(t=>t.userData.isBullet).length,
            damaging:tracers.some(t=>t.userData.launchedGrenade)}); };
    }""")
    host.evaluate('player1.lastShot = -10; shoot(player1)')
    guest.wait_for_function('receivedShots.length === 1')
    assert guest.evaluate('receivedShots[0].count > 0')
    assert guest.evaluate('player2.lastShot > 0')
    host.wait_for_timeout(350)
    host.evaluate('player1.switchWeapon(1); player1.lastShot=-10; shoot(player1)')
    guest.wait_for_function('receivedShots.length === 2')
    assert guest.evaluate('receivedShots[1].count >= 5')
    host.wait_for_timeout(350)
    host.evaluate('player1.switchWeapon(6); player1.lastShot=-10; shoot(player1)')
    guest.wait_for_function('receivedShots.length === 3')
    assert not guest.evaluate('receivedShots[2].damaging'), 'Remote rocket must be visual only'
    # Damage confirmation crosses the websocket back to the shooter.
    guest.evaluate("""() => {
        window.damageSamples=[];
        const original=player1.damage.bind(player1);
        player1.damage=amount=>{original(amount); damageSamples.push({health:player1.health, flash:player1.damageFeedback});};
    }""")
    host.evaluate("netSend({type:'hit',damage:15,headshot:false})")
    guest.wait_for_function('damageSamples.length > 0')
    assert guest.evaluate('damageSamples.at(-1).health === 85 && damageSamples.at(-1).flash > 0')
    host.wait_for_function('player1.hitFeedbackUntil > 0')
    guest.evaluate('player1.damage(1); updateCombatFeedback(performance.now())')
    assert guest.evaluate("Number(player1.feedbackLayer.style.getPropertyValue('--damage-opacity')) > 0")
    guest.screenshot(path=str(Path(__file__).parent / 'combat-feedback.png'))
    guest.wait_for_timeout(900)
    assert guest.evaluate('player1.damageFeedback === 0')
    # Invalid coordinates and stale epochs cannot spawn visual effects.
    guest.evaluate("""() => {
        const before=tracers.length;
        receiveNetShot({weapon:'rifle',start:[0,0,0],ends:[[Infinity,0,0]]});
        if(tracers.length!==before) throw Error('Invalid shot accepted');
        handleNetMessage({type:'shot',epoch:netMatch.epoch-1,weapon:'rifle',start:[0,0,0],ends:[[1,0,0]]});
        if(tracers.length!==before) throw Error('Stale shot accepted');
        player1.health=20; updateCombatFeedback(performance.now());
        if(Number(player1.feedbackLayer.style.getPropertyValue('--damage-opacity'))<=0) throw Error('Missing low health vignette');
        respawnNetPlayer(player1,netLocalSeat()); updateCombatFeedback(performance.now());
        if(player1.damageFeedback!==0) throw Error('Feedback not reset');
    }""")
    assert not errors, errors
    print(json.dumps({'url':url,'passed':['room handshake','remote bullet and muzzle flash','shotgun pellets','cosmetic remote rocket',
        'damage and hit confirmation','red screen and fade','low health vignette','respawn reset','invalid and stale packets'], 'browser_errors':errors}))
    for page in pages:
        page.evaluate('netCleanup()')
    browser.close()

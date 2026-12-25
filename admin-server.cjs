// Private local arena. Start with node admin-server.cjs on the administrator's PC.
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs/promises');
const { createReadStream } = require('node:fs');
const { randomBytes } = require('node:crypto');

const ticket = randomBytes(32).toString('hex');
const session = randomBytes(32).toString('hex');
let ticketUsed = false;
const publicFiles = new Set(['index.html', 'game.js', 'enemy-ai.js', 'surface-textures.js', 'campaign-story.js', 'player-model.js', 'exotrooper-model.js', 'player-animation-data.js', 'player-animation.js', 'first-person-anim.js', 'enemy-model.js', 'enemy-model-data.js', 'textures/hero/hero.js', 'textures/hero/mix-hero.js', 'touch.css', 'touch.js', 'backstage.js', 'music/backstage-ambient.ogg', 'music/doppelganger-battle.ogg', 'equipment-models.js', 'mimic-models.js', 'kamikaze-model.js', 'special-enemy-models.js', 'indoor-arenas.js', 'lower-rooms.js', 'forest.js', 'shifting-maze.js', 'powerplant.js', 'terrain-sites.js', 'roofs.js', 'factory.js', 'city.js', 'castle.js', 'ruins.js', 'skyscraper.js', 'achievements.js', 'Достижения.txt', 'assets/enemies/enemy_soldier.glb', 'Alien.fbx', 'Explosion.fbx', 'Muzic.mp3', 'menu-music.mp3', 'textures/generated/snow.png', 'textures/generated/wood.png', 'textures/generated/carpet.png', 'textures/generated/asphalt.png', 'textures/generated/concrete.png', 'textures/generated/metal.png', 'textures/generated/grass.png', 'textures/generated/canyon.png', 'textures/generated/ruins.png', 'textures/grenade.png', 'textures/kamikaze.png', 'textures/kamikaze-glow.png']);
const types = { '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.png': 'image/png' };
const panel = `<script>
(() => {
const testMenu = document.createElement('div');
testMenu.className = 'menu-overlay menu-hidden';
testMenu.id = 'arena-admin-panel';
testMenu.style.justifyContent = 'flex-start';
testMenu.style.padding = '24px 12px';
const title = document.createElement('h2');
title.textContent = 'Полигон администратора';
const choices = document.createElement('select');
choices.setAttribute('aria-label', 'Противник');
choices.className = 'menu-btn';
choices.style.backgroundColor = '#101810';
for (const [id, label] of Object.entries({normal:'Обычный враг', sniper:'Снайпер', kamikaze:'Камикадзе', mimic:'Мимик', invisible:'Невидимка', shield:'Щитоносец', burrower:'Землерой', commander:'Командир', impostor:'Самозванец', aegis:'Эгида', rift:'Искривитель', warden:'Смотритель'})) {
    choices.add(new Option(label, id));
}
function testButton(parent, label, action) {
    const button = document.createElement('button');
    button.className = 'menu-btn';
    button.textContent = label;
    button.onclick = action;
    parent.append(button);
    return button;
}
testMenu.style.overflowY = 'auto';
testMenu.append(title, choices);
const catalog = [...weapons, ...powerWeapons];
const picker = document.createElement('select');
picker.className = 'menu-btn';
picker.style.backgroundColor = '#101810';
picker.setAttribute('aria-label', 'Оружие для осмотра');
catalog.forEach((weapon, index) => picker.add(new Option(weapon.name, index)));
const preview = document.createElement('canvas');
preview.style.cssText = 'width:min(360px,85vw);height:min(150px,20vh);touch-action:none;cursor:grab';
testMenu.append(picker, preview);
let viewer;
let displayed;
const showroom = new THREE.Scene();
showroom.background = new THREE.Color(0x26323b);
showroom.add(new THREE.HemisphereLight(0xffffff, 0xaaaabb, 2));
const lamp = new THREE.DirectionalLight(0xffffff, 2);
lamp.position.set(1,2,3);
showroom.add(lamp);
const eye = new THREE.PerspectiveCamera(32, 1, .01, 10);
function drawPreview() {
    const w = preview.clientWidth, h = preview.clientHeight;
    if (!w || !h) return;
    viewer.setSize(w, h, false);
    eye.aspect = w / h;
    eye.updateProjectionMatrix();
    viewer.render(showroom, eye);
}
function showWeapon() {
    if (!viewer) viewer = new THREE.WebGLRenderer({canvas:preview, antialias:true});
    if (displayed) {
        showroom.remove(displayed);
        displayed.traverse(part => {
            if (part.isMesh) { part.geometry.dispose(); part.material.dispose(); }
        });
    }
    displayed = new THREE.Group();
    const gun = new THREE.Group();
    assembleWeapon(gun, catalog[Number(picker.value)]);
    const bounds = new THREE.Box3().setFromObject(gun);
    gun.position.sub(bounds.getCenter(new THREE.Vector3()));
    displayed.add(gun);
    displayed.rotation.set(.12, 1.25, 0);
    showroom.add(displayed);
    eye.position.z = bounds.getSize(new THREE.Vector3()).length() * 1.6;
    drawPreview();
}
picker.onchange = showWeapon;
preview.onpointerdown = e => preview.setPointerCapture(e.pointerId);
preview.onpointermove = e => {
    if (!displayed || !preview.hasPointerCapture(e.pointerId)) return;
    displayed.rotation.y += e.movementX * .015;
    displayed.rotation.x += e.movementY * .015;
    drawPreview();
};
window.addEventListener('resize', () => { if (viewer) drawPreview(); });
document.body.append(testMenu);
testButton(mainMenu, 'Админ-панель', () => {
    mainMenu.classList.add('menu-hidden');
    testMenu.classList.remove('menu-hidden');
    refreshAdminMissions();
    refreshAdminStory();
    showWeapon();
    picker.focus();
});
testButton(testMenu, 'Начать проверку', () => {
    testMenu.classList.add('menu-hidden');
    if (headshotOnlyMode) headshotModeBtn.click();
    startSolo(currentMapId, choices.value);
});
const backstageProtection = document.createElement('input');
backstageProtection.type = 'checkbox';
backstageProtection.id = 'backstage-test-protection';
backstageProtection.checked = true;
const backstageProtectionLabel = document.createElement('label');
backstageProtectionLabel.append(backstageProtection, ' Бессмертие в тесте Двойника');
testMenu.append(backstageProtectionLabel);
function startBackstageCheck(fight) {
    testMenu.classList.add('menu-hidden');
    if (headshotOnlyMode) headshotModeBtn.click();
    startSolo(currentMapId, () => {
        backstageRun = {
            origin: currentMapId, index: 0, phase: 'explore', test: true,
            invulnerable: backstageProtection.checked
        };
        moveBackstagePlayer('backstage');
        announceMapName();
        if (fight) {
            player1.camera.position.set(0, player1.height, -18);
            spawnBackstageForm(backstageRun);
        } else {
            switchGameMusic(backstageMusic);
            setBackstageStatus(t('backstage_explore'));
        }
    });
}
testButton(testMenu, 'Осмотреть «Закулисье»', () => startBackstageCheck(false));
testButton(testMenu, 'Бой с Двойником', () => startBackstageCheck(true));
function addMissionPicker(parent) {
    const label = document.createElement('label');
    label.textContent = 'Миссия кампании ';
    const select = document.createElement('select');
    select.className = 'menu-btn';
    select.style.backgroundColor = '#101810';
    function refresh() {
        select.replaceChildren();
        campaignMissions.forEach((mission, index) => {
            select.add(new Option(getMissionName(index), index));
        });
        select.selectedIndex = gameMode === 'campaign' ? Math.min(campaignMission, campaignMissions.length - 1) : 0;
    }
    label.append(select);
    parent.append(label);
    testButton(parent, 'Перейти к миссии', () => {
        testMenu.classList.add('menu-hidden');
        startCampaign(Number(select.value));
    });
    refresh();
    return refresh;
}
const refreshAdminMissions = addMissionPicker(testMenu);
const pauseMissions = document.createElement('div');
pauseMenu.append(pauseMissions);
const refreshPauseMissions = addMissionPicker(pauseMissions);
new MutationObserver(() => {
    if (pauseMenu.classList.contains('menu-hidden')) return;
    pauseMissions.hidden = gameMode !== 'campaign';
    if (!pauseMissions.hidden) refreshPauseMissions();
}).observe(pauseMenu, { attributes: true, attributeFilter: ['class'] });

const storySection=document.createElement('section');storySection.className='admin-story';storySection.id='admin-story';
const storyTitle=document.createElement('h3'),storyDescription=document.createElement('p');
const storyMissionLabel=document.createElement('label'),storyPartLabel=document.createElement('label');
const storyMission=document.createElement('select'),storyPart=document.createElement('select');
storyMission.id='admin-story-mission';storyPart.id='admin-story-part';
storyMissionLabel.append(storyMission);storyPartLabel.append(storyPart);
const storyTranscript=document.createElement('pre');storyTranscript.id='admin-story-transcript';
storyTranscript.style.cssText='max-height:160px;overflow:auto;white-space:pre-wrap;font:14px/1.5 system-ui';
storySection.append(storyTitle,storyDescription,storyMissionLabel,storyPartLabel);
function showStory(part) {
    testMenu.classList.add('menu-hidden');
    campaignStory.preview(Number(storyMission.value),part,()=>{
        mainMenu.classList.add('menu-hidden');testMenu.classList.remove('menu-hidden');refreshAdminStory();
    });
}
const watchStory=testButton(storySection,'',()=>showStory(storyPart.value));watchStory.id='admin-story-watch';
const watchChapter=testButton(storySection,'',()=>showStory('all'));watchChapter.id='admin-story-chapter';
const exportStory=testButton(storySection,'',()=>campaignStory.exportSrt(Number(storyMission.value)));exportStory.id='admin-story-export';
storySection.append(storyTranscript);testMenu.append(storySection);
function refreshStoryParts() {
    storyPart.replaceChildren();
    const lang=currentLang==='ru'?'ru':'en';
    CAMPAIGN_STORY.chapters[Number(storyMission.value)].clips.forEach(clip=>storyPart.add(new Option(clip.title[lang],clip.id)));
    storyTranscript.textContent=campaignStory.transcript(Number(storyMission.value),storyPart.value);
}
function refreshAdminStory() {
    const selected=storyMission.value || '0',part=storyPart.value,lang=currentLang==='ru'?'ru':'en';
    storyTitle.textContent=CAMPAIGN_STORY.title[lang];storyDescription.textContent=campaignStory.ui('description');
    storyMissionLabel.firstChild?.nodeType===3 && storyMissionLabel.firstChild.remove();
    storyPartLabel.firstChild?.nodeType===3 && storyPartLabel.firstChild.remove();
    storyMissionLabel.prepend(document.createTextNode(campaignStory.ui('mission')));
    storyPartLabel.prepend(document.createTextNode(campaignStory.ui('part')));
    storyMission.setAttribute('aria-label',campaignStory.ui('mission'));storyPart.setAttribute('aria-label',campaignStory.ui('part'));
    storyMission.replaceChildren();CAMPAIGN_STORY.chapters.forEach((c,i)=>storyMission.add(new Option(getMissionName(i),i)));
    storyMission.value=selected;refreshStoryParts();
    if([...storyPart.options].some(o=>o.value===part))storyPart.value=part;
    storyTranscript.textContent=campaignStory.transcript(Number(storyMission.value),storyPart.value);
    watchStory.textContent=campaignStory.ui('watch');watchChapter.textContent=campaignStory.ui('chapter');exportStory.textContent=campaignStory.ui('export');
}
storyMission.onchange=refreshStoryParts;
storyPart.onchange=()=>storyTranscript.textContent=campaignStory.transcript(Number(storyMission.value),storyPart.value);
refreshAdminStory();
testButton(testMenu, 'Назад', () => {
    testMenu.classList.add('menu-hidden');
    mainMenu.classList.remove('menu-hidden');
});
})();
</script>`;

const server = http.createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    const host = '127.0.0.1:' + server.address().port;
    if (req.headers.host !== host || req.method !== 'GET') {
        res.writeHead(403).end();
        return;
    }
    const pathname = new URL(req.url, 'http://' + host).pathname;
    if (!ticketUsed && pathname === '/login/' + ticket) {
        ticketUsed = true;
        res.writeHead(303, { Location: '/', 'Set-Cookie': 'arena_admin=' + session + '; HttpOnly; SameSite=Strict; Path=/' }).end();
        return;
    }
    if (!(req.headers.cookie || '').split(/;\s*/).includes('arena_admin=' + session)) {
        res.writeHead(403).end();
        return;
    }
    const file = pathname === '/' ? 'index.html' : pathname === '/' + encodeURIComponent('Достижения.txt') ? 'Достижения.txt' : pathname.slice(1);
    if (!publicFiles.has(file) && !/^map-previews\/[a-z0-9_]+\.png$/.test(file) &&
        !/^sfx\/[a-z0-9-]+\.mp3$/.test(file) && !/^vendor\/(?:[\w.-]+\/)*[\w.-]+$/.test(file)) {
        res.writeHead(404).end();
        return;
    }
    try {
        const fullPath = path.join(__dirname, file);
        if (!(await fs.stat(fullPath)).isFile()) throw new Error('Missing file');
        res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
        if (file === 'index.html') {
            const html = await fs.readFile(fullPath, 'utf8');
            res.end(html.replace('</body>', panel + '</body>'));
        } else {
            createReadStream(fullPath).on('error', () => res.destroy()).pipe(res);
        }
    } catch {
        res.writeHead(404).end();
    }
});
server.listen(0, '127.0.0.1', () => {
    console.log('Открой одноразовую ссылку для входа на полигон:');
    console.log('http://127.0.0.1:' + server.address().port + '/login/' + ticket);
});

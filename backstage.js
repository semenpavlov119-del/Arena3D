const BACKSTAGE_ENTRY_SECONDS = 300;
const BACKSTAGE_ENTRY_CHANCE = .01;
const BACKSTAGE_REWARD_WAVES = 99;
const BACKSTAGE_FORM_RESERVE = 90;
const BACKSTAGE_AMMO_COOLDOWN = 8;
const backstageMaps = ['forest', 'ruins', 'castle', 'city', 'factory', 'powerplant',
    'canyon', 'arctic', 'skyscraper', 'reactor_core', 'dark_bay', 'harbor'];
const backstageEnemies = [
    null, 'sniper', 'kamikaze', 'mimic', 'mimic', 'invisible', 'shield', 'medic'
];
const backstageDisguises = { 3: 'health', 4: 'crate' };
const backstageStatus = document.getElementById('backstage-status');
let backstageRun = null;

function decorateBackstage() {
    const parts = [];
    function box(x, y, z, width, height, depth, color, decoration = false) {
        const material = new THREE.MeshStandardMaterial({ color, roughness: .88 });
        if (decoration && color === 0xffeaaa) {
            material.emissive.setHex(0xffdd85);
            material.emissiveIntensity = 1.5;
        }
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
        mesh.position.set(x, y, z);
        mesh.userData.noCollision = decoration;
        mesh.receiveShadow = !decoration;
        scene.add(mesh);
        parts.push(mesh);
    }
    function wall(x, z, width, depth) {
        box(x, 2.95, z, width, 5.9, depth, 0x9d864e);
        box(x, .13, z, width + .06, .26, depth + .06, 0x49371e, true);
    }
    for (const x of [-35, 35]) wall(x, 0, 1, 100);
    for (const z of [-49.5, 49.5]) wall(0, z, 69, 1);
    for (const [z, opening] of [[24, 14], [6, -14], [-12, 14]]) {
        const left = opening - 4, right = opening + 4;
        wall((-35 + left) / 2, z, left + 35, .9);
        wall((right + 35) / 2, z, 35 - right, .9);
    }
    for (const [x, z] of [[-18, 36], [0, 15], [20, -3], [-16, -25], [17, -34], [-13, -40]]) {
        wall(x, z, 2, 5);
    }
    box(0, 6, 0, 70, .2, 100, 0x766443, true);
    for (let z = -42; z <= 42; z += 12) {
        for (const x of [-18, 0, 18]) {
            box(x, 5.86, z, 4.2, .22, 1, 0x51452d, true);
            box(x, 5.73, z, 3.8, .08, .68, 0xffeaaa, true);
        }
    }
    return parts;
}

function setBackstageStatus(text = '') {
    backstageStatus.textContent = text;
    backstageStatus.hidden = !text;
}

function resetBackstage() {
    backstageRun = null;
    setBackstageStatus();
}

function endBackstageRun() {
    if (backstageRun?.phase && backstageRun.phase !== 'victory') {
        clearArenaCombat();
        applyMap(backstageRun.origin);
        updateEnemyCount();
    }
    resetBackstage();
}

function hasBackstageTestProtection(player) {
    return player === player1 && backstageRun?.test && backstageRun.invulnerable;
}

function resetBackstagePlayerPosition() {
    const {x, z, rotation} = getPlayerSpawn();
    const ground = terrainHeight(x, z);
    player1.camera.position.set(x, ground + player1.height, z);
    player1.velocity.set(0, 0, 0);
    player1.knockback.set(0, 0, 0);
    player1.yaw = rotation || 0;
    player1.pitch = 0;
    player1.onGround = true;
    player1.stepDistance = 0;
    setSniperScope(false);
}

function moveBackstagePlayer(map) {
    applyMap(map);
    applyLevelWalls();
    resetBackstagePlayerPosition();
    updateEnemyCount();
}

function refillBackstageAmmo(amount, threshold = amount - 1) {
    const reserve = player1.powerWeaponIndex >= 0 ? 'prevReserve' : 'reserve';
    if (player1[reserve] > threshold) return false;
    player1[reserve] = amount;
    player1.updateHUD();
    return true;
}

function spawnBackstageForm(run) {
    const boss = bossTypes[run.index - backstageEnemies.length];
    const special = boss ? null : backstageEnemies[run.index];
    const position = currentMapId === 'backstage' ? new THREE.Vector3(0, 0, -34) : null;
    const before = enemies.length;
    if (spawnEnemy(Boolean(boss), special, boss, { position, disguise: backstageDisguises[run.index] }) === false) return false;

    const form = enemies[before];
    run.form = form;
    run.phase = 'fight';
    run.ammoCooldown = 0;
    refillBackstageAmmo(BACKSTAGE_FORM_RESERVE);
    switchGameMusic(doppelgangerMusic);
    const data = form.userData;
    data.backstageForm = true;
    data.health = data.maxHealth = boss ? 60 + (run.index - backstageEnemies.length) * 4 : 16 + run.index * 2;
    data.speed *= 1.15;
    data.shootCooldown *= .8;
    const name = boss ? t('boss_' + boss).split(' · ')[0] : t('backstage_regular')[run.index];
    setBackstageStatus(t('backstage_form', run.index + 1, backstageEnemies.length + bossTypes.length, name));
    updateEnemyCount();
    return true;
}

function advanceBackstage(run) {
    clearArenaCombat();
    player1.heal(25);
    run.index++;
    if (run.index === backstageEnemies.length + bossTypes.length) {
        moveBackstagePlayer(run.origin);
        refillBackstageAmmo(BACKSTAGE_FORM_RESERVE);
        switchGameMusic(bgMusic);
        player1.wave = Math.max(player1.wave, BACKSTAGE_REWARD_WAVES);
        if (wave1) wave1.textContent = player1.wave;
        if (!run.test) {
            saveSurvivalBestWave(player1.wave);
            unlockHeadshotMode('survival', true);
        }
        awards.unlock('immortal');
        awards.reset();
        run.phase = 'victory';
        run.remaining = WAVE_DELAY;
        setBackstageStatus(t('backstage_victory'));
        return;
    }

    const maps = backstageMaps.filter(map => map !== currentMapId && map !== run.origin);
    while (maps.length) {
        const [map] = maps.splice(Math.floor(Math.random() * maps.length), 1);
        moveBackstagePlayer(map);
        if (spawnBackstageForm(run)) {
            announceMapName();
            return;
        }
        clearArenaCombat();
    }
    // Свободная площадка базовой арены оставляет место и для трассы Смотрителя.
    moveBackstagePlayer('default');
    spawnBackstageForm(run);
}

function tickBackstage(delta) {
    const run = backstageRun;
    if (!run || !player1.alive) return false;
    if (document.hidden) return run.phase === 'fall';
    if (!run.phase) {
        if (currentMapId !== run.origin) {
            run.origin = currentMapId;
            run.elapsed = 0;
        }
        run.elapsed += delta;
        if (run.elapsed < BACKSTAGE_ENTRY_SECONDS || !player1.onGround || transitRides.has(player1) ||
            mapClimbers.has(player1) || forestClimbers.has(player1)) return false;

        run.elapsed = 0;
        if (Math.random() >= BACKSTAGE_ENTRY_CHANCE) return false;

        stopEffects();
        ghostRunner.stop();
        clearArenaCombat();
        updateEnemyCount();
        switchGameMusic(backstageMusic);
        run.phase = 'fall';
        run.remaining = 1;
        player1.onGround = false;
        player1.velocity.set(0, -3, 0);
        const point = player1.camera.position.clone();
        point.y -= player1.height;
        spawnParticles(point, 0x9d864e, 35);
        if (announceEl) announceEl.style.display = 'none';
    }
    if (run.phase === 'fall') {
        player1.velocity.y -= player1.gravity * delta;
        player1.camera.position.y += player1.velocity.y * delta;
        run.remaining -= delta;
        if (run.remaining <= 0) {
            moveBackstagePlayer('backstage');
            run.phase = 'explore';
            run.index = 0;
            setBackstageStatus(t('backstage_explore'));
        }
        return true;
    }
    if (run.phase === 'explore' && player1.camera.position.z < -16) spawnBackstageForm(run);
    else if (run.phase === 'fight') {
        if (!enemies.includes(run.form)) advanceBackstage(run);
        else {
            run.ammoCooldown = Math.max(0, run.ammoCooldown - delta);
            if (run.ammoCooldown === 0 && refillBackstageAmmo(30, 10)) {
                run.ammoCooldown = BACKSTAGE_AMMO_COOLDOWN;
            }
        }
    } else if (run.phase === 'victory') {
        run.remaining -= delta;
        if (run.remaining <= 0) {
            if (run.test) showMenu();
            else {
                resetBackstage();
                startWave();
            }
        }
    }
    return false;
}

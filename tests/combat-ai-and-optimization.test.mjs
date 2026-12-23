import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { launchBrowser, startArenaServer, waitForGameReady } from './helpers/arena-harness.mjs';

let server;
let browser;
let page;

before(async () => {
    server = await startArenaServer();
    browser = await launchBrowser();
    page = await browser.newPage({ viewport: { width: 1100, height: 750 } });
    await page.goto(server.baseUrl);
    await waitForGameReady(page);
});

after(async () => {
    await browser?.close();
    await server?.close();
});

test('combat mechanics: wall occlusion, shield flank, cluster explode snapshot safety, and kamikaze single-kill', async () => {
    page.clearErrors();
    const res = await page.evalInPage(() => {
        // 1. Wall occlusion blocks shot on target behind wall
        document.getElementById('btn-tutorial').click();
        clearArenaCombat();
        spawnTrainingTarget();
        createLevelWall({ x: 0, z: -6, width: 8, height: 4, depth: 1 });
        const wallTarget = trainingRoute.target;
        const wallHealthBefore = wallTarget.userData.health;
        scene.updateMatrixWorld(true);
        const start = new THREE.Vector3(0, 1.4, 0);
        const dir = new THREE.Vector3(0, 0, -1);
        processShot(player1, new THREE.Raycaster(start, dir, 0, 30), 1);
        const wallHealthAfter = wallTarget.userData.health;

        // 2. Shield-bearer blocks frontal shots, dies on rear flank headshot
        showMenu();
        startSolo('default');
        clearArenaCombat();
        spawnEnemy(false, 'shield', null, { position: new THREE.Vector3(0, 0, -10) });
        const shielder = enemies[0];
        shielder.lookAt(new THREE.Vector3(0, shielder.position.y, 0));
        scene.updateMatrixWorld(true);
        const shieldHealthBefore = shielder.userData.health;
        processShot(player1, new THREE.Raycaster(new THREE.Vector3(0, 1.3, 0), new THREE.Vector3(0, 0, -1), 0, 30), 2);
        const shieldHealthAfterFront = shielder.userData.health;

        // Flank from behind targeting upper head region
        const box = new THREE.Box3().setFromObject(shielder);
        const headY = box.min.y + (box.max.y - box.min.y) * 0.92;
        player1.camera.position.set(0, headY, -16);
        scene.updateMatrixWorld(true);
        processShot(player1, new THREE.Raycaster(new THREE.Vector3(0, headY, -16), new THREE.Vector3(0, 0, 1), 0, 20), 2);
        const shielderAliveAfterFlank = enemies.includes(shielder);

        // 3. Clustered explode() must kill every enemy in radius without splice index-skipping
        clearArenaCombat();
        for (let i = 0; i < 6; i++) {
            spawnEnemy(false, null, null, { position: new THREE.Vector3(10 + (i % 2) * 0.5, 0, -10 - Math.floor(i / 2) * 0.5) });
        }
        const clusterCountBefore = enemies.length;
        explode(new THREE.Vector3(10.2, 1, -10.5), 20, 8);
        const clusterCountAfter = enemies.length;

        // 4. Kamikaze detonation kills itself once without double-counting kills
        clearArenaCombat();
        player1.kills = 0;
        spawnEnemy(false, 'kamikaze', null, { position: new THREE.Vector3(0, 0, -1.5) });
        const kami = enemies[0];
        const detonated = detonateKamikaze(kami, 1.5);
        const killsAfterKami = player1.kills;
        const enemiesAfterKami = enemies.length;

        showMenu();
        return {
            wallHealthBefore,
            wallHealthAfter,
            shieldHealthBefore,
            shieldHealthAfterFront,
            shielderAliveAfterFlank,
            clusterCountBefore,
            clusterCountAfter,
            detonated,
            killsAfterKami,
            enemiesAfterKami
        };
    });

    assert.equal(res.wallHealthAfter, res.wallHealthBefore, 'Wall must block shot on target behind it');
    assert.equal(res.shieldHealthAfterFront, res.shieldHealthBefore, 'Frontal shield must block damage');
    assert.equal(res.shielderAliveAfterFlank, false, 'Rear flank headshot must kill shield-bearer');
    assert.equal(res.clusterCountBefore, 6);
    assert.equal(res.clusterCountAfter, 0, 'explode() snapshot must kill all 6 clustered enemies');
    assert.equal(res.detonated, true);
    assert.equal(res.killsAfterKami, 1, 'Kamikaze detonation must count as exactly 1 kill');
    assert.equal(res.enemiesAfterKami, 0);
    page.assertNoErrors();
});

test('EnemyAI integration: sound alerts, faction conflicts, traps, dormant mimics, medkit seeking, and sniper aim delay', async () => {
    page.clearErrors();
    const res = await page.evalInPage(() => {
        startSolo('default');
        clearArenaCombat();
        player1.camera.position.set(0, player1.height, 25);
        player1.yaw = 0;

        // 1. Sound notification radius
        spawnEnemy(false, null, null, { position: new THREE.Vector3(0, 0, 0) });
        spawnEnemy(false, null, null, { position: new THREE.Vector3(45, 0, 0) });
        const [nearEnemy, farEnemy] = enemies;
        EnemyAI.initialize(nearEnemy);
        EnemyAI.initialize(farEnemy);
        EnemyAI.notifySound(new THREE.Vector3(2, 0, 2), 20, 'gunshot');
        const nearHeard = Boolean(nearEnemy.userData.heardPos);
        const farHeard = Boolean(farEnemy.userData.heardPos);

        // 2. Same-faction friendly-fire forgiveness vs grudge, and cross-faction rival conflict
        nearEnemy.userData.faction = 'sentinel';
        nearEnemy.userData.personality = 'cautious';
        farEnemy.userData.faction = 'sentinel';
        EnemyAI.onEnemyHitByEnemy(nearEnemy, farEnemy, 1, false);
        const grudgeAfter1Hit = Boolean(nearEnemy.userData.grudgeTarget);
        EnemyAI.onEnemyHitByEnemy(nearEnemy, farEnemy, 1, false);
        const grudgeAfter2Hits = nearEnemy.userData.grudgeTarget === farEnemy;

        farEnemy.userData.faction = 'raider';
        nearEnemy.userData.grudgeTarget = null;
        nearEnemy.userData.grudgeTimer = 0;
        nearEnemy.userData.lastPlayerHitTime = -99;
        farEnemy.position.set(5, farEnemy.position.y, 0);
        const wallBoxes = getCollisionBoxes();
        const conflictDecision = EnemyAI.decide(nearEnemy, player1.camera.position, 10, 0.016, wallBoxes);

        // 3. Traps: spacing, cap, mine blast kill, snare slow, and clear
        clearArenaCombat();
        spawnEnemy(false, 'sniper', null, { position: new THREE.Vector3(-12, 0, -12) });
        const sniperTrapper = enemies[0];
        EnemyAI.initialize(sniperTrapper);
        sniperTrapper.userData.faction = 'sentinel';
        sniperTrapper.userData.personality = 'trapper';
        // Sniper in cover places a snare trap
        sniperTrapper.userData.trapCooldown = 0;
        sniperTrapper.userData.aiState = 'cover';
        sniperTrapper.userData.health = sniperTrapper.userData.maxHealth * 0.4;
        sniperTrapper.userData.coverTimer = 2;
        EnemyAI.decide(sniperTrapper, new THREE.Vector3(45, 1.7, 45), 18, 0.016, wallBoxes);

        // Place additional traps across grid using regular enemies to test MAX_ENEMY_TRAPS=12 and mine detonation
        for (let i = 0; i < 15; i++) {
            const tx = -42 + (i % 4) * 20;
            const tz = -42 + Math.floor(i / 4) * 20;
            spawnEnemy(false, null, null, { position: new THREE.Vector3(tx, 0, tz) });
            const tr = enemies[enemies.length - 1];
            EnemyAI.initialize(tr);
            tr.userData.faction = 'sentinel';
            tr.userData.personality = 'trapper';
            tr.userData.trapCooldown = 0;
            tr.userData.aiState = 'cover';
            tr.userData.health = tr.userData.maxHealth * 0.4;
            tr.userData.coverTimer = 2;
            EnemyAI.decide(tr, new THREE.Vector3(45, 1.7, 45), 20 + i, 0.016, wallBoxes);
        }
        const trapsCountBeforeShot = EnemyAI.traps.length;
        const mineTrap = EnemyAI.traps.find(t => t.userData.kind === 'mine') || EnemyAI.traps[0];
        const snareTrap = EnemyAI.traps.find(t => t.userData.kind === 'snare');
        // Put an enemy right next to mineTrap and shoot the mine hitbox
        spawnEnemy(false, null, null, { position: new THREE.Vector3(mineTrap.position.x + 1.5, 0, mineTrap.position.z) });
        const blastVictim = enemies[enemies.length - 1];
        const victimHpBefore = blastVictim.userData.health;
        const hitHandled = EnemyAI.hitTrapObject(mineTrap.userData.hitbox);
        const trapsCountAfterShot = EnemyAI.traps.length;
        const victimAliveAfterTrap = enemies.includes(blastVictim);
        let snareApplied = false;
        if (snareTrap) {
            snareTrap.userData.age = snareTrap.userData.armTime + 0.1;
            player1.camera.position.set(snareTrap.position.x, snareTrap.position.y + player1.height, snareTrap.position.z);
            player1.snareTimer = 0;
            EnemyAI.updateTraps(0.016, 25);
            snareApplied = player1.snareTimer > 0;
            player1.snareTimer = 0;
            player1.camera.position.set(0, player1.height, 25);
        }

        // 4. Dormant mimic creeps only when player is looking away
        clearArenaCombat();
        spawnEnemy(false, 'mimic', null, { position: new THREE.Vector3(0, 0, -14), disguise: 'crate' });
        const mimic = enemies[0];
        EnemyAI.initialize(mimic);
        player1.camera.position.set(0, player1.height, 0);
        player1.yaw = 0; // Looking toward -Z (directly at mimic)
        const zLookingAt = mimic.position.z;
        EnemyAI.decide(mimic, player1.camera.position, 30, 0.5, wallBoxes);
        const zAfterLookingAt = mimic.position.z;
        player1.yaw = Math.PI; // Looking toward +Z (away from mimic)
        EnemyAI.decide(mimic, player1.camera.position, 30.5, 0.5, wallBoxes);
        const zAfterLookingAway = mimic.position.z;

        // 5. Wounded enemy seeks and consumes dropped medkit
        clearArenaCombat();
        spawnEnemy(false, null, null, { position: new THREE.Vector3(0, 0, -10) });
        const wounded = enemies[0];
        EnemyAI.initialize(wounded);
        wounded.userData.health = 2;
        dropHealth(new THREE.Vector3(4, 0, -10));
        const seekDecision = EnemyAI.decide(wounded, new THREE.Vector3(0, 1.7, 30), 40, 0.016, wallBoxes);
        wounded.position.set(4.5, wounded.position.y, -10);
        EnemyAI.decide(wounded, new THREE.Vector3(0, 1.7, 30), 41, 0.016, wallBoxes);
        const healedHp = wounded.userData.health;
        const medkitsLeft = droppedItems.length;

        showMenu();
        const trapsAfterClear = EnemyAI.traps.length;
        return {
            nearHeard,
            farHeard,
            grudgeAfter1Hit,
            grudgeAfter2Hits,
            conflictState: conflictDecision.aiState,
            conflictTarget: conflictDecision.targetEnemy === farEnemy,
            trapsCountBeforeShot,
            hitHandled,
            mineKind: mineTrap.userData.kind,
            snareApplied,
            trapsCountAfterShot,
            victimHpBefore,
            victimAliveAfterTrap,
            zLookingAt,
            zAfterLookingAt,
            zAfterLookingAway,
            seekState: seekDecision.aiState,
            healedHp,
            medkitsLeft,
            trapsAfterClear
        };
    });

    assert.equal(res.nearHeard, true);
    assert.equal(res.farHeard, false);
    assert.equal(res.grudgeAfter1Hit, false, 'Same-faction ally should forgive 1 stray hit');
    assert.equal(res.grudgeAfter2Hits, true, 'Same-faction ally should hold grudge after 2 hits');
    assert.equal(res.conflictState, 'conflict', 'Enemy should engage nearby cross-faction rival');
    assert.equal(res.conflictTarget, true);
    assert.ok(res.trapsCountBeforeShot > 0 && res.trapsCountBeforeShot <= 12, `Traps must respect cap 12, got ${res.trapsCountBeforeShot}`);
    assert.equal(res.hitHandled, true);
    assert.equal(res.trapsCountAfterShot, res.trapsCountBeforeShot - 1);
    if (res.mineKind === 'mine') {
        assert.equal(res.victimAliveAfterTrap, false, 'Detonating mine trap should kill nearby 5-HP enemy');
    }
    assert.equal(res.snareApplied, true, 'Walking into armed snare trap should apply snareTimer');
    assert.equal(res.zAfterLookingAt, res.zLookingAt, 'Dormant mimic must freeze while player looks at it');
    assert.ok(res.zAfterLookingAway > res.zAfterLookingAt, 'Dormant mimic must creep closer when player looks away');
    assert.equal(res.seekState, 'seek_heal');
    assert.ok(res.healedHp > 2, 'Wounded enemy must heal after consuming medkit');
    assert.equal(res.medkitsLeft, 0);
    assert.equal(res.trapsAfterClear, 0, 'showMenu/clearArenaCombat must clear all EnemyAI traps');
    page.assertNoErrors();
});

test('campaign operation stages, repair rewards, pause/platform lifecycle, mission retries, and mode cleanup', async () => {
    page.clearErrors();
    // Part A: Campaign mission 0 full lifecycle + pause isolation
    await page.evalInPage(() => {
        localStorage.clear();
        startCampaign(0, false, null, true);
    });
    await page.waitFor(() => Boolean(operation) && enemies.length > 0);

    const pauseCheck = await page.evalInPage(() => {
        player1.mag = 2;
        player1.reload();
        player1.designatorCharges = 1;
        useDesignator(player1);
        togglePause();
        return {
            elapsed: operation.elapsed,
            reload: player1.reloadElapsed || 0,
            strikes: airstrikeMarkers.size
        };
    });
    await page.wait(1100);
    const afterPause = await page.evalInPage(() => ({
        elapsed: operation.elapsed,
        reload: player1.reloadElapsed || 0,
        strikes: airstrikeMarkers.size,
        hudMatches: enemyCountEl.textContent === String(enemies.length),
        objectiveVisible: !getEl('mission-objective').hidden
    }));
    assert.equal(afterPause.elapsed, pauseCheck.elapsed, 'Operation timer must freeze during pause');
    assert.equal(afterPause.reload, pauseCheck.reload, 'Reload timer must freeze during pause');
    assert.equal(afterPause.strikes, pauseCheck.strikes);
    assert.equal(afterPause.hudMatches, true);
    assert.equal(afterPause.objectiveVisible, true);

    // Yandex platform pause/resume must not unpause a manual pause
    const platformPause = await page.evalInPage(() => {
        handleYandexPlatformPause();
        handleYandexPlatformResume();
        const stayedPaused = gameState === 'paused';
        togglePause(); // unpause manually
        handleYandexPlatformPause();
        const pausedByPlatform = gameState === 'paused';
        handleYandexPlatformResume();
        const resumedByPlatform = gameState === 'playing';
        return { stayedPaused, pausedByPlatform, resumedByPlatform };
    });
    assert.deepEqual(platformPause, { stayedPaused: true, pausedByPlatform: true, resumedByPlatform: true });

    // Progress through generator -> boulevard -> relay -> hold -> evac with heal perk verification
    const opResult = await page.evalInPage(() => {
        operation.queue = [];
        [...enemies].forEach(e => killEnemy(e));
        player1.health = 40;
        tickSession(0.01);
        // Select 'heal' perk on first choice
        const healBtn = [...getEl('operation-choice').querySelectorAll('button')].find(b => b.textContent === opText('heal'));
        healBtn.click();
        const hpAfterFirstHeal = player1.health;

        // Stage: generator -> route (boulevard)
        player1.camera.position.copy(operation.generator.position);
        useMissionDevice();
        const lightsOn = operation.lights.every(l => l.intensity > 0);
        player1.camera.position.set(9, player1.height, -1);
        tickSession(0.01);
        const routeBoulevard = operation.routeChosen;
        operation.queue = [];
        [...enemies].forEach(e => killEnemy(e));
        player1.health = 30;
        tickSession(0.01);
        const hpAfterRouteClear = player1.health;
        getEl('operation-choice').querySelector('button').click();

        // Stage: relay -> hold -> evac
        player1.camera.position.copy(operation.transmitter.position);
        useMissionDevice();
        operation.queue = [];
        [...enemies].forEach(e => killEnemy(e));
        operation.hold = 75;
        operation.wave = 3;
        tickSession(0.01);
        getEl('operation-choice').querySelector('button').click();

        // Evac clearance away from exit triggers final heal once
        operation.queue = [];
        [...enemies].forEach(e => killEnemy(e));
        player1.camera.position.set(9, player1.height, 24);
        player1.health = 20;
        tickSession(0.01);
        const hpAfterEvacClear = player1.health;
        tickSession(0.01);
        const hpRepeatedTick = player1.health;

        player1.camera.position.copy(operation.exit.position);
        tickSession(0.01);
        return {
            hpAfterFirstHeal,
            lightsOn,
            routeBoulevard,
            hpAfterRouteClear,
            hpAfterEvacClear,
            hpRepeatedTick,
            stage: operation.stage,
            perksCount: operation.perks.size,
            unlocked: readCampaignProgress().unlocked
        };
    });

    assert.equal(opResult.hpAfterFirstHeal, 75, 'Repair perk must immediately heal +35');
    assert.equal(opResult.lightsOn, true);
    assert.equal(opResult.routeBoulevard, 'boulevard');
    assert.equal(opResult.hpAfterRouteClear, 65, 'Repair perk must heal +35 on subsequent clearance');
    assert.equal(opResult.hpAfterEvacClear, 55, 'Final clearance must heal once away from exit');
    assert.equal(opResult.hpRepeatedTick, 55, 'Waiting in cleared evac must not double-heal');
    assert.equal(opResult.stage, 'done');
    assert.equal(opResult.perksCount, 3);
    assert.equal(opResult.unlocked, 1);

    // Part B: Failed mission spawn retry, all 11 missions launch, and mode switch cleanup
    const lifecycle = await page.evalInPage(() => {
        showMenu();
        // Spawn retry check on mission 3
        startCampaign(3, false, null, true);
        setGameState('paused');
        clearArenaCombat();
        campaignMissions[3].pendingSpawns = [];
        const origSpawn = spawnEnemy;
        spawnEnemy = () => false;
        spawnCampaignEnemy(false);
        spawnEnemy = origSpawn;
        const pendingBeforeRetry = campaignMissions[3].pendingSpawns.length;
        tickMissionSpawns(3);
        const pendingAfterRetry = campaignMissions[3].pendingSpawns.length;
        const enemiesAfterRetry = enemies.length;

        // Launch all 11 campaign missions & verify cleanup between them
        showMenu();
        const missionCounts = [];
        for (let m = 0; m < 11; m++) {
            startCampaign(m, false, null, true);
            missionCounts.push(enemies.length + (operation?.queue.length || 0));
            showMenu();
        }

        // Launch & exit every solo/defense/invasion/tutorial mode twice and verify zero leaked globals
        const modes = [
            () => startSolo('city'),
            () => startBaseDefense(),
            () => startInvasion('city'),
            () => document.getElementById('btn-tutorial').click()
        ];
        const cleanChecks = [];
        for (const launch of modes) {
            for (let i = 0; i < 2; i++) {
                launch();
                weapons.push({ ...powerWeapons[0] });
                player1.weaponIndex = 8;
                player1.powerWeaponIndex = 8;
                showMenu();
                cleanChecks.push(
                    enemies.length === 0 &&
                    enemyBullets.length === 0 &&
                    tracers.length === 0 &&
                    airstrikeMarkers.size === 0 &&
                    sessionObjects.size === 0 &&
                    EnemyAI.traps.length === 0 &&
                    !waveSpawnInterval &&
                    !operation &&
                    !trainingRoute &&
                    weapons.length === 8
                );
            }
        }
        return {
            pendingBeforeRetry,
            pendingAfterRetry,
            enemiesAfterRetry,
            missionCounts,
            cleanChecks
        };
    });

    assert.equal(lifecycle.pendingBeforeRetry, 1);
    assert.equal(lifecycle.pendingAfterRetry, 0);
    assert.ok(lifecycle.enemiesAfterRetry >= 1);
    assert.equal(lifecycle.missionCounts.length, 11);
    assert.ok(lifecycle.missionCounts.every(n => n > 0), 'Every campaign mission must have enemies/queue');
    assert.ok(lifecycle.cleanChecks.every(Boolean), 'Every mode exit must cleanly reset combat, timers, and weapons');
    page.assertNoErrors();
});

test('optimization: hot-path AI/collision simulation budget and transient combat resource cleanup', async () => {
    page.clearErrors();
    const perf = await page.evalInPage(() => {
        startSolo('city');
        clearArenaCombat();
        player1.camera.position.set(0, player1.height, 0);
        setGameState('playing');

        // Spawn 15 mixed enemies + 25 destructible walls
        for (let i = 0; i < 15; i++) {
            const type = i % 5 === 0 ? 'sniper' : i % 5 === 1 ? 'shield' : i % 5 === 2 ? 'medic' : null;
            spawnEnemy(false, type, null, {
                position: new THREE.Vector3(-24 + (i % 5) * 12, 0, -24 + Math.floor(i / 5) * 18)
            });
        }
        for (let i = 0; i < 20; i++) {
            createLevelWall({ x: -30 + (i % 5) * 15, z: -20 + Math.floor(i / 5) * 12, width: 3, height: 3, depth: 0.6 });
        }

        const stepTimes = [];
        let simNow = performance.now() / 1000;
        for (let step = 0; step < 25; step++) {
            const t0 = performance.now();
            simNow += 0.016;
            const wallBoxes = getCollisionBoxes();
            EnemyAI.updateTraps(0.016, simNow);
            for (const enemy of [...enemies]) {
                if (!enemies.includes(enemy)) continue;
                const d = EnemyAI.decide(enemy, player1.camera.position, simNow, 0.016, wallBoxes);
                const dir = EnemyAI.chooseMovement(enemy, d, simNow, 0.016, wallBoxes);
                EnemyAI.updateFacing(enemy, d, dir, 0.016);
                if (step % 5 === 0 && enemyBullets.length < MAX_ENEMY_BULLETS) {
                    fireEnemyBullet(enemy, player1.camera.position, d.dist, Boolean(enemy.userData.isSniper));
                }
            }
            stepTimes.push(performance.now() - t0);
        }

        const maxBulletsObserved = enemyBullets.length;
        const maxTrapsObserved = EnemyAI.traps.length;

        // Check particle + explosion cleanup cycle
        const geoBeforeBurst = renderer.info.memory.geometries;
        for (let i = 0; i < 3; i++) {
            grenadeBlast(new THREE.Vector3(i * 4, 0, 0));
            spawnParticles(new THREE.Vector3(0, 1, 0), 0xffaa00, 15);
            spawnTracer(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, -20));
        }
        clearArenaCombat();
        const geoAfterClear = renderer.info.memory.geometries;
        const childrenAfterClear = scene.children.length;

        // Run a second burst + clear and verify geometries do not ratchet up
        for (let i = 0; i < 3; i++) {
            grenadeBlast(new THREE.Vector3(i * 4, 0, 0));
            spawnParticles(new THREE.Vector3(0, 1, 0), 0xffaa00, 15);
            spawnTracer(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, -20));
        }
        clearArenaCombat();
        const geoAfterSecondClear = renderer.info.memory.geometries;
        const childrenAfterSecondClear = scene.children.length;

        showMenu();

        stepTimes.sort((a, b) => a - b);
        const avgMs = stepTimes.reduce((a, b) => a + b, 0) / stepTimes.length;
        const p95Ms = stepTimes[Math.floor(stepTimes.length * 0.95)];
        const nonFinitePositions = enemies.some(e => !Number.isFinite(e.position.x) || !Number.isFinite(e.position.z));
        return {
            avgMs,
            p95Ms,
            maxBulletsObserved,
            maxTrapsObserved,
            geoBeforeBurst,
            geoAfterClear,
            geoAfterSecondClear,
            childrenAfterClear,
            childrenAfterSecondClear,
            nonFinitePositions
        };
    });

    assert.ok(perf.maxBulletsObserved <= 30, `Bullet cap exceeded: ${perf.maxBulletsObserved}`);
    assert.ok(perf.maxTrapsObserved <= 12, `Trap cap exceeded: ${perf.maxTrapsObserved}`);
    assert.equal(perf.nonFinitePositions, false);
    assert.ok(perf.avgMs < 35, `Average 15-enemy AI+collision step too slow: ${perf.avgMs.toFixed(2)}ms`);
    assert.ok(perf.p95Ms < 60, `p95 15-enemy AI+collision step too slow: ${perf.p95Ms.toFixed(2)}ms`);
    assert.equal(
        perf.geoAfterSecondClear,
        perf.geoAfterClear,
        `Geometry leak across repeated explosion/combat bursts: after1=${perf.geoAfterClear}, after2=${perf.geoAfterSecondClear}`
    );
    assert.equal(
        perf.childrenAfterSecondClear,
        perf.childrenAfterClear,
        `Scene child leak across repeated bursts: after1=${perf.childrenAfterClear}, after2=${perf.childrenAfterSecondClear}`
    );
    page.assertNoErrors();
});

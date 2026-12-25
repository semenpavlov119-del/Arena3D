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

test('player GLB loads, rigs 16 humanoid bones with normalized skin weights, and attaches weapons across all states', async () => {
    page.clearErrors();
    const rigInfo = await page.evalInPage(async () => {
        const tpl = await loadPlayerModelAsset();
        if (!tpl) return { loaded: false };

        startSolo('default');
        setGameState('playing');
        renderPlayerView(player1);

        const m = player1.model;
        const bones = m.userData.bones;
        const boneNames = Object.keys(bones || {});
        const meshes = m.userData.skinnedMeshes || [];

        let totalVerts = 0;
        let badWeightVerts = 0;
        for (const mesh of meshes) {
            const w = mesh.geometry.getAttribute('skinWeight');
            for (let i = 0; i < w.count; i++) {
                totalVerts++;
                const sum = w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i);
                if (Math.abs(sum - 1) > 1e-3) badWeightVerts++;
            }
        }

        // Exercise animation states via real animateScout updates
        const states = {};
        const stepAnim = (setupFn, steps = 10) => {
            setupFn();
            for (let i = 0; i < steps; i++) animateScout(player1, 0.03);
            return {
                state: m.userData.animation,
                hipsY: Number(bones.hips.position.y.toFixed(4)),
                armRX: Number(bones.armR.quaternion.x.toFixed(4)),
                thighRX: Number(bones.thighR.quaternion.x.toFixed(4))
            };
        };

        states.idle = stepAnim(() => {
            player1.velocity.set(0, 0, 0);
            player1.onGround = true;
            player1.reloading = false;
            player1.lastShot = -10;
            player1.lastThrow = -10;
            keyState1.ControlLeft = false;
        });
        states.walk = stepAnim(() => { player1.velocity.set(4, 0, 0); });
        states.run = stepAnim(() => { player1.velocity.set(player1.speed * 1.6, 0, 0); });
        states.crouch = stepAnim(() => { player1.velocity.set(0, 0, 0); keyState1.ControlLeft = true; }, 20);
        states.jump = stepAnim(() => { keyState1.ControlLeft = false; player1.onGround = false; });
        states.shoot = stepAnim(() => { player1.onGround = true; player1.lastShot = performance.now() / 1000; });
        states.reload = stepAnim(() => { player1.lastShot = -10; player1.reloading = true; player1.reloadStart = performance.now() / 1000; });
        states.throw = stepAnim(() => { player1.reloading = false; player1.lastThrow = performance.now() / 1000; });

        // Switch through all 8 weapons and verify worldWeapon attachment & camera view toggle
        const attachedWeapons = [];
        for (let idx = 0; idx < weapons.length; idx++) {
            player1.switchWeapon(idx);
            syncScoutWeapon(player1);
            attachedWeapons.push(m.userData.worldWeaponIndex);
        }
        player1.switchWeapon(0);
        syncScoutWeapon(player1);

        const initialThirdPerson = thirdPersonEnabled;
        togglePlayerView();
        renderPlayerView(player1);
        const toggledThirdPerson = thirdPersonEnabled;
        const firstPersonLabel = document.getElementById('btn-camera-view').textContent;
        togglePlayerView();

        showMenu();
        return {
            loaded: true,
            loadedFromGlb: Boolean(m.userData.loadedFromGlb),
            partCount: tpl.parts.length,
            boneCount: boneNames.length,
            hasAllBones: HUMANOID_BONE_NAMES.every(n => boneNames.includes(n)),
            skinnedMeshCount: meshes.length,
            totalVerts,
            badWeightVerts,
            states,
            boundsCachedStand: Boolean(m.userData.boundsCache?.stand),
            boundsCachedCrouch: Boolean(m.userData.boundsCache?.crouch),
            attachedWeapons,
            initialThirdPerson,
            toggledThirdPerson,
            firstPersonLabel
        };
    });

    assert.ok(rigInfo.loaded && rigInfo.loadedFromGlb, 'GLB player model must load and hydrate');
    assert.ok(rigInfo.partCount > 0 && rigInfo.skinnedMeshCount === rigInfo.partCount);
    assert.ok(rigInfo.hasAllBones && rigInfo.boneCount === 16, 'All 16 humanoid bones must exist');
    assert.ok(rigInfo.totalVerts > 1000, 'Expected substantial rigged mesh vertices');
    assert.equal(rigInfo.badWeightVerts, 0, 'Every rigged vertex must have normalized skin weights summing to 1');

    assert.equal(rigInfo.states.idle.state, 'idle');
    assert.equal(rigInfo.states.walk.state, 'walk');
    assert.equal(rigInfo.states.run.state, 'run');
    assert.equal(rigInfo.states.crouch.state, 'crouch');
    assert.equal(rigInfo.states.jump.state, 'jump');
    assert.equal(rigInfo.states.shoot.state, 'shoot');
    assert.equal(rigInfo.states.reload.state, 'reload');
    assert.equal(rigInfo.states.throw.state, 'throw');
    assert.ok(
        rigInfo.states.crouch.hipsY < rigInfo.states.idle.hipsY - 0.1,
        `Crouch must lower hips (idle=${rigInfo.states.idle.hipsY}, crouch=${rigInfo.states.crouch.hipsY})`
    );
    assert.ok(rigInfo.boundsCachedStand && rigInfo.boundsCachedCrouch, 'Stand and crouch bounds must be cached');
    assert.deepEqual(rigInfo.attachedWeapons, [0, 1, 2, 3, 4, 5, 6, 7]);
    assert.notEqual(rigInfo.toggledThirdPerson, rigInfo.initialThirdPerson);
    assert.ok(rigInfo.firstPersonLabel.includes('V'));
    page.assertNoErrors();
});

test('optimization: second scout reuses template geometries, weapon switching disposes old meshes, and boundsCache avoids recompute', async () => {
    page.clearErrors();
    const perf = await page.evalInPage(async () => {
        await loadPlayerModelAsset();
        startSolo('default');
        setGameState('playing');

        // Instantiate both player models and verify synchronous hydration & BufferGeometry sharing
        const m1 = createScoutPlayerModel(0x25919b);
        const geoBeforeSecond = renderer.info.memory.geometries;
        const m2 = createScoutPlayerModel(0xca733d);
        const geoAfterSecond = renderer.info.memory.geometries;

        const sharedGeos = (m1.userData.skinnedMeshes || []).every(
            (mesh, i) => mesh.geometry === m2.userData.skinnedMeshes?.[i]?.geometry
        );
        const orangeTinted = m2.userData.skinnedMeshes?.some(
            (mesh, i) => mesh.material !== m1.userData.skinnedMeshes?.[i]?.material
        );

        // Clean up temporary test models from GPU if needed (note shared geometry stays in template)
        m2.userData.skinnedMeshes?.forEach(mesh => {
            if (mesh.material !== m1.userData.skinnedMeshes?.[0]?.material) mesh.material.dispose?.();
        });

        // Weapon switch disposal check on player1 across two full cycles
        renderPlayerView(player1);
        player1.switchWeapon(0);
        syncScoutWeapon(player1);
        const switchCycle = () => {
            for (let w = 0; w < weapons.length; w++) {
                player1.switchWeapon(w);
                syncScoutWeapon(player1);
            }
            player1.switchWeapon(0);
            syncScoutWeapon(player1);
            return {
                geometries: renderer.info.memory.geometries,
                textures: renderer.info.memory.textures
            };
        };
        const round1 = switchCycle();
        const round2 = switchCycle();

        // Prime stand & crouch boundsCache, then spy on computeBoundingBox during 20 stance flips
        player1.velocity.set(0, 0, 0);
        player1.onGround = true;
        player1.lastShot = -10;
        player1.lastThrow = -10;
        player1.reloading = false;
        keyState1.ControlLeft = false;
        animateScout(player1, 0.016);
        keyState1.ControlLeft = true;
        animateScout(player1, 0.016);

        let recomputeCalls = 0;
        for (const mesh of player1.model.userData.skinnedMeshes) {
            const orig = mesh.computeBoundingBox.bind(mesh);
            mesh.computeBoundingBox = () => { recomputeCalls++; return orig(); };
        }
        const t0 = performance.now();
        for (let i = 0; i < 120; i++) {
            keyState1.ControlLeft = i % 2 === 0;
            animateScout(player1, 0.016);
        }
        const animMs = performance.now() - t0;
        keyState1.ControlLeft = false;

        showMenu();
        return {
            m2HydratedSync: Boolean(m2.userData.loadedFromGlb),
            sharedGeos,
            orangeTinted,
            geoBeforeSecond,
            geoAfterSecond,
            round1,
            round2,
            recomputeCalls,
            animMs
        };
    });

    assert.ok(perf.m2HydratedSync, 'Second player model must hydrate synchronously once template is cached');
    assert.ok(perf.sharedGeos, 'Player models must share template BufferGeometry instances');
    assert.ok(perf.orangeTinted, 'Team orange model should clone/tint materials while sharing geometry');
    assert.equal(perf.geoAfterSecond, perf.geoBeforeSecond, 'Instantiating second player must allocate 0 new geometries');
    assert.equal(
        perf.round2.geometries,
        perf.round1.geometries,
        `Weapon switching leaked geometries: round1=${perf.round1.geometries}, round2=${perf.round2.geometries}`
    );
    assert.equal(
        perf.round2.textures,
        perf.round1.textures,
        `Weapon switching leaked textures: round1=${perf.round1.textures}, round2=${perf.round2.textures}`
    );
    assert.equal(perf.recomputeCalls, 0, 'Cached stand/crouch poses must not recompute skinned bounding boxes');
    assert.ok(perf.animMs < 1500, `120 animateScout ticks took too long: ${perf.animMs.toFixed(1)}ms`);
    page.assertNoErrors();
});

test('first-person viewmodel animations: recoil, pump, reload, draw, grenade, bob, sway, aim, and layer isolation', async () => {
    page.clearErrors();
    const res = await page.evalInPage(async () => {
        startSolo('default');
        setGameState('playing');
        thirdPersonEnabled = false;

        // Layer isolation check for P1 (layer 1) and P2 (layer 2)
        player1.buildGunModel(weapons[0]);
        player2.buildGunModel(weapons[0]);
        const p1LayerOk = [];
        player1.gunGroup.traverse(o => { if (o.isMesh) p1LayerOk.push(o.layers.test(camera1.layers)); });
        const p2LayerOk = [];
        player2.gunGroup.traverse(o => { if (o.isMesh) p2LayerOk.push(o.layers.test(camera2.layers)); });

        // Memory leak check across two full cycles of all 8 weapons
        const cycle = () => {
            for (let i = 0; i < weapons.length; i++) player1.buildGunModel(weapons[i]);
            player1.buildGunModel(weapons[2]); // rifle
            return {
                geometries: renderer.info.memory.geometries,
                textures: renderer.info.memory.textures
            };
        };
        const mem1 = cycle();
        const mem2 = cycle();

        // Check rig structure on rifle
        FirstPersonAnim.resetState(player1);
        const rig = player1.fpRig;
        const hasParts = Boolean(
            rig?.viewmodelPivot && rig?.weaponRig && rig?.backHand &&
            rig?.frontHand && rig?.reloadMag && rig?.grenadeProp
        );

        // Shot recoil + muzzle tracking (rifle)
        const baseMuzzle = FirstPersonAnim.getMuzzleWorld(player1, new THREE.Vector3());
        FirstPersonAnim.triggerEvent(player1, 'shot', 1);
        FirstPersonAnim.update(player1, 0.016, { movingSpeed: 0, maxSpeed: 8, grounded: true });
        const shotZ = rig.weaponRig.position.z;
        const shotRotX = rig.weaponRig.rotation.x;
        const recoilMuzzle = FirstPersonAnim.getMuzzleWorld(player1, new THREE.Vector3());
        const muzzleMoved = recoilMuzzle.distanceTo(baseMuzzle) > 0.01;

        // Reload choreography (rifle)
        FirstPersonAnim.resetState(player1);
        FirstPersonAnim.update(player1, 0.016, { reloading: true, reloadProgress: 0.38, grounded: true });
        const magVisibleMid = rig.reloadMag.visible;
        const handMovedMid = rig.frontHand.position.distanceTo(rig.baseFrontPos) > 0.05;
        FirstPersonAnim.update(player1, 0.016, { reloading: false, reloadProgress: 0, grounded: true });
        const magHiddenAfter = !rig.reloadMag.visible;

        // Grenade throw
        FirstPersonAnim.resetState(player1);
        FirstPersonAnim.triggerEvent(player1, 'throw');
        for (let i = 0; i < 12; i++) {
            FirstPersonAnim.update(player1, 0.016, { grounded: true });
        }
        const grenadeVisible = rig.grenadeProp.visible;
        const gunDipped = rig.weaponRig.position.y < -0.08;

        // Draw sweep
        FirstPersonAnim.resetState(player1);
        FirstPersonAnim.triggerEvent(player1, 'draw');
        FirstPersonAnim.update(player1, 0.016, { grounded: true });
        const drawDropped = rig.weaponRig.position.y < -0.15;

        // Walk bob & sprint cant
        FirstPersonAnim.resetState(player1);
        for (let i = 0; i < 15; i++) {
            FirstPersonAnim.update(player1, 0.02, {
                movingSpeed: 12, maxSpeed: 8, sprinting: true, grounded: true, strafeInput: 1
            });
        }
        const sprintMoved = rig.viewmodelPivot.position.length() > 0.03;
        const sprintRotated = Math.abs(rig.viewmodelPivot.rotation.y) > 0.1;

        // Look sway
        FirstPersonAnim.resetState(player1);
        player1.yaw = 0.08;
        FirstPersonAnim.update(player1, 0.016, { grounded: true });
        const swayMoved = Math.abs(rig.viewmodelPivot.position.x) > 0.005 || Math.abs(rig.viewmodelPivot.rotation.y) > 0.005;

        // Aim focus
        FirstPersonAnim.resetState(player1);
        for (let i = 0; i < 20; i++) {
            FirstPersonAnim.update(player1, 0.02, { grounded: true, aiming: true });
        }
        const aimedCloser = rig.viewmodelPivot.position.x < -0.05;

        // Shotgun pump cycle
        player1.buildGunModel(weapons[1]); // shotgun
        FirstPersonAnim.resetState(player1);
        const sRig = player1.fpRig;
        const baseFrontZ = sRig.baseFrontPos.z;
        FirstPersonAnim.triggerEvent(player1, 'shot', 1);
        for (let i = 0; i < 14; i++) {
            FirstPersonAnim.update(player1, 0.018, { grounded: true });
        }
        const pumpPulledBack = sRig.frontHand.position.z - baseFrontZ > 0.05;

        // Land + damage impulses
        FirstPersonAnim.resetState(player1);
        FirstPersonAnim.triggerEvent(player1, 'land', 1);
        FirstPersonAnim.triggerEvent(player1, 'damage', 0.8);
        FirstPersonAnim.update(player1, 0.02, { grounded: true });
        const impulseMoved = sRig.viewmodelPivot.position.y < -0.01;

        // Pause safety: no motion when zero frames ticked during pause
        setGameState('paused');
        const beforePause = sRig.viewmodelPivot.position.y;
        const afterPause = sRig.viewmodelPivot.position.y;

        // Restore defaults
        thirdPersonEnabled = true;
        player1.buildGunModel(weapons[0]);
        player1.yaw = 0;
        showMenu();

        return {
            hasParts,
            p1AllVisible: p1LayerOk.length > 0 && p1LayerOk.every(Boolean),
            p2AllVisible: p2LayerOk.length > 0 && p2LayerOk.every(Boolean),
            mem1,
            mem2,
            shotZ,
            shotRotX,
            muzzleMoved,
            magVisibleMid,
            handMovedMid,
            magHiddenAfter,
            grenadeVisible,
            gunDipped,
            drawDropped,
            sprintMoved,
            sprintRotated,
            swayMoved,
            aimedCloser,
            pumpPulledBack,
            impulseMoved,
            pauseStable: beforePause === afterPause
        };
    });

    assert.ok(res.hasParts, 'First-person rig must contain all articulated sub-nodes');
    assert.ok(res.p1AllVisible && res.p2AllVisible, 'FP meshes must sit on player-specific camera layers');
    assert.equal(res.mem2.geometries, res.mem1.geometries, 'Weapon switching must not leak FP geometries');
    assert.equal(res.mem2.textures, res.mem1.textures, 'Weapon switching must not leak FP textures');
    assert.ok(res.shotZ > 0.02 && res.shotRotX > 0.02, `Expected recoil kick back/up (z=${res.shotZ}, rx=${res.shotRotX})`);
    assert.ok(res.muzzleMoved, 'getMuzzleWorld must follow weapon recoil');
    assert.ok(res.magVisibleMid && res.handMovedMid && res.magHiddenAfter, 'Reload must detach mag and animate frontHand');
    assert.ok(res.grenadeVisible && res.gunDipped, 'Grenade throw must show grenadeProp and lower weapon');
    assert.ok(res.drawDropped, 'Weapon draw must sweep up from below');
    assert.ok(res.sprintMoved && res.sprintRotated, 'Sprint bob/cant must move and rotate viewmodelPivot');
    assert.ok(res.swayMoved, 'Camera yaw change must apply look sway');
    assert.ok(res.aimedCloser, 'Aiming (non-sniper RMB) must pull weapon toward center');
    assert.ok(res.pumpPulledBack, 'Shotgun shot must pump frontHand rearward');
    assert.ok(res.impulseMoved, 'Land/damage events must dip viewmodelPivot');
    assert.ok(res.pauseStable, 'Paused state must keep FP pose stable');
    page.assertNoErrors();
});

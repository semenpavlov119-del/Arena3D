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
    await page.waitFor(() =>
        typeof gameSurfaceTextures !== 'undefined' &&
        Object.values(gameSurfaceTextures.textures).every(t => t.image?.width > 0),
        20000
    );
});

after(async () => {
    await browser?.close();
    await server?.close();
});

test('all maps render cleanly with valid surface profiles, spawns, terrain heights, and collision bounds', async () => {
    page.clearErrors();
    const results = await page.evalInPage(() => {
        renderer.setSize(320, 200, false);
        const cam = new THREE.PerspectiveCamera(70, 1.6, 0.1, 1000);
        cam.position.set(45, 28, 45);
        cam.lookAt(0, 0, 0);

        const report = [];
        for (const mapId of Object.keys(MAPS)) {
            applyMap(mapId);
            scene.updateMatrixWorld(true);
            renderer.render(scene, cam);

            const spawn = getPlayerSpawn(false);
            const ground = terrainHeight(spawn.x, spawn.z, 0);
            const boxes = getCollisionBoxes();
            const surfaceCounts = {};
            for (const root of mapDecorations) {
                root.traverse(obj => {
                    for (const mat of (Array.isArray(obj.material) ? obj.material : [obj.material])) {
                        const kind = mat?.userData?.generatedSurface;
                        if (kind) surfaceCounts[kind] = (surfaceCounts[kind] || 0) + 1;
                    }
                });
            }

            // Exercise minimap drawing across single-layer and multi-layer maps
            gameState = 'playing';
            player1.camera.position.set(spawn.x, ground + player1.height, spawn.z);
            updateMinimap();
            gameState = 'menu';

            report.push({
                mapId,
                hasProfile: Boolean(gameSurfaceTextures.profiles[mapId]),
                floorSurface: floor.material.userData.generatedSurface,
                floorVisible: floor.visible,
                surfaceMeshCount: Object.values(surfaceCounts).reduce((a, b) => a + b, 0),
                spawnFinite: Number.isFinite(spawn.x) && Number.isFinite(spawn.z),
                groundFinite: Number.isFinite(ground) && ground > -100,
                boxCount: boxes.length,
                emptyBoxes: boxes.filter(b => b.isEmpty()).length
            });
        }
        return {
            count: report.length,
            programs: renderer.info.programs?.length ?? 0,
            report
        };
    });

    assert.ok(results.count >= 22, `Expected >= 22 maps, got ${results.count}`);
    for (const entry of results.report) {
        assert.ok(entry.hasProfile, `Missing surface profile for ${entry.mapId}`);
        assert.ok(entry.floorSurface, `Missing floor generatedSurface for ${entry.mapId}`);
        assert.ok(entry.floorVisible || entry.surfaceMeshCount > 0, `No visible floor or surface meshes on ${entry.mapId}`);
        assert.ok(entry.spawnFinite, `Non-finite spawn on ${entry.mapId}`);
        assert.ok(entry.groundFinite, `Invalid terrainHeight at spawn on ${entry.mapId}`);
        assert.equal(entry.emptyBoxes, 0, `Empty collision boxes found on ${entry.mapId}`);
    }

    // Optimization check: customProgramCacheKey keeps WebGL shader program count bounded across all 22 maps
    assert.ok(
        results.programs <= 25,
        `Shader program explosion detected (${results.programs} programs across ${results.count} maps)`
    );
    page.assertNoErrors();
});

test('dynamic map interactions: city power toggle and shifting_maze wall shift', async () => {
    page.clearErrors();
    const cityState = await page.evalInPage(() => {
        applyMap('city');
        setCityPower(false);
        const offHex = cityPoweredWindows[0]?.color.getHex();
        setCityPower(true);
        const onHex = cityPoweredWindows[0]?.color.getHex();
        return { count: cityPoweredWindows.length, offHex, onHex };
    });
    assert.ok(cityState.count > 0, 'City should register powered windows');
    assert.notEqual(cityState.offHex, cityState.onHex, 'setCityPower must visually update window materials');

    const mazeState = await page.evalInPage(() => {
        applyMap('shifting_maze');
        const beforeOpen = mazeFloors.map(f => [...f.open].sort((a, b) => a - b).join(','));
        mazeTimeLeft = 0.05;
        tickMaze(0.1);
        const afterOpen = mazeFloors.map(f => [...f.open].sort((a, b) => a - b).join(','));
        return {
            floors: mazeFloors.length,
            beforeOpen,
            afterOpen,
            timeReset: mazeTimeLeft > 10
        };
    });
    assert.equal(mazeState.floors, 3);
    assert.ok(mazeState.timeReset, 'tickMaze must reset mazeTimeLeft after shifting');
    assert.notDeepEqual(mazeState.beforeOpen, mazeState.afterOpen, 'tickMaze must alter open maze edges');
    page.assertNoErrors();
});

test('optimization: repeated map switches and operation prop textures do not leak GPU resources', async () => {
    page.clearErrors();
    const metrics = await page.evalInPage(() => {
        const heavyMaps = ['city', 'forest', 'skyscraper', 'aurora_9', 'shifting_maze', 'backstage'];
        const cam = new THREE.PerspectiveCamera(70, 1.6, 0.1, 1000);
        cam.position.set(20, 15, 20);
        cam.lookAt(0, 0, 0);

        const runCycle = () => {
            for (const id of heavyMaps) {
                applyMap(id);
                scene.updateMatrixWorld(true);
                renderer.render(scene, cam);
            }
            return {
                textures: renderer.info.memory.textures,
                geometries: renderer.info.memory.geometries,
                children: scene.children.length
            };
        };

        const cycle1 = runCycle();
        const cycle2 = runCycle();

        // Check operation prop texture caching & geometry disposal across retries
        startCampaign(0, false, null, true);
        showMenu();
        const propTextureCountInitial = operationPropTextures.size;
        for (let i = 0; i < 3; i++) {
            startCampaign(0, false, null, true);
            showMenu();
        }
        startCampaign(0, false, null, true);
        setGameState('paused');
        let disposedParts = 0;
        for (const root of sessionObjects) {
            root.traverse(m => m.geometry?.addEventListener('dispose', () => { disposedParts++; }));
        }
        showMenu();

        return {
            cycle1,
            cycle2,
            propTextureCountInitial,
            propTextureCount: operationPropTextures.size,
            disposedParts,
            remainingSessionObjects: sessionObjects.size
        };
    });

    assert.ok(
        metrics.cycle2.textures <= metrics.cycle1.textures,
        `Texture leak across map switches: cycle1=${metrics.cycle1.textures}, cycle2=${metrics.cycle2.textures}`
    );
    assert.ok(
        metrics.cycle2.children <= metrics.cycle1.children,
        `Scene child leak across map switches: cycle1=${metrics.cycle1.children}, cycle2=${metrics.cycle2.children}`
    );
    assert.ok(metrics.propTextureCountInitial >= 2 && metrics.propTextureCountInitial <= 3);
    assert.equal(
        metrics.propTextureCount,
        metrics.propTextureCountInitial,
        'Shared operation prop textures must not accumulate across retries'
    );
    assert.ok(metrics.disposedParts > 30, `Expected >30 disposed prop geometries, got ${metrics.disposedParts}`);
    assert.equal(metrics.remainingSessionObjects, 0, 'showMenu must clear all sessionObjects');
    page.assertNoErrors();
});

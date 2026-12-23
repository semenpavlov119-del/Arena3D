import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { REPO_ROOT, launchBrowser, startArenaServer, waitForGameReady } from './helpers/arena-harness.mjs';

let server;
let browser;

before(async () => {
    server = await startArenaServer();
    browser = await launchBrowser();
});

after(async () => {
    await browser?.close();
    await server?.close();
});

test('admin-server ticket auth, story preview isolation, SRT export, and blocking dialogue lifecycle', async () => {
    const adminProc = spawn(process.execPath, ['admin-server.cjs'], {
        cwd: REPO_ROOT,
        stdio: ['ignore', 'pipe', 'pipe']
    });

    let loginUrl;
    try {
        loginUrl = await new Promise((resolve, reject) => {
            let out = '';
            const timer = setTimeout(() => reject(new Error(`admin-server startup timeout: ${out}`)), 10000);
            adminProc.stdout.on('data', chunk => {
                out += chunk.toString();
                const match = out.match(/http:\/\/127\.0\.0\.1:\d+\/login\/[0-9a-f]+/);
                if (match) {
                    clearTimeout(timer);
                    resolve(match[0]);
                }
            });
            adminProc.once('exit', code => {
                clearTimeout(timer);
                reject(new Error(`admin-server exited early (${code}): ${out}`));
            });
        });

        const origin = loginUrl.split('/login/')[0];
        const unauthRes = await fetch(origin);
        assert.equal(unauthRes.status, 403, 'Unauthenticated request to admin-server must return 403');

        // Verify all local <script src> and <link href> assets in index.html are allowlisted by both servers
        const [indexHtml, adminSrc, pySrc] = await Promise.all([
            fs.readFile(path.join(REPO_ROOT, 'index.html'), 'utf8'),
            fs.readFile(path.join(REPO_ROOT, 'admin-server.cjs'), 'utf8'),
            fs.readFile(path.join(REPO_ROOT, 'arena_server.py'), 'utf8')
        ]);
        const fileOnlyBundles = new Set(['player-model-data.js', 'surface-texture-data.js']);
        const staticRefs = [
            ...[...indexHtml.matchAll(/<script[^>]+src="([^"]+)"/g)].map(m => m[1]),
            ...[...indexHtml.matchAll(/<link[^>]+href="([^"]+)"/g)].map(m => m[1])
        ]
            .map(ref => ref.split('?')[0])
            .filter(ref => !ref.startsWith('/') && !ref.startsWith('http') && !ref.startsWith('vendor/') && !fileOnlyBundles.has(ref));
        for (const asset of staticRefs) {
            assert.ok(adminSrc.includes(`'${asset}'`), `admin-server.cjs publicFiles is missing ${asset}`);
            assert.ok(pySrc.includes(asset), `arena_server.py PUBLIC is missing ${asset}`);
        }

        const page = await browser.newPage({ viewport: { width: 1100, height: 750 }, isolatedContext: true });
        try {
            await page.goto(loginUrl);
            await waitForGameReady(page);
            page.clearErrors();

            const storyIntegrity = await page.evalInPage(() => ({
                chapters: CAMPAIGN_STORY.chapters.length,
                clips: CAMPAIGN_STORY.chapters.reduce((n, c) => n + c.clips.length, 0),
                lines: CAMPAIGN_STORY.chapters.reduce((n, c) => n + c.clips.reduce((a, s) => a + s.lines.length, 0), 0),
                valid: CAMPAIGN_STORY.chapters.every((c, i) =>
                    c.map === campaignMissions[i].map &&
                    ['intro', 'outro'].every(id => c.clips.some(s => s.id === id)) &&
                    c.clips.every(s => s.lines.every(l => l.ru && l.en && CAMPAIGN_STORY.speakers[l.speaker]))
                )
            }));
            assert.deepEqual(storyIntegrity, { chapters: 11, clips: 36, lines: 72, valid: true });

            // Open admin panel and watch preview without mutating localStorage
            await page.evalInPage(() => {
                currentLang = 'ru';
                applyLanguage();
                panelMode.value = 'off';
                updatePanelMode();
            });
            const snapshotBefore = await page.evalInPage(() =>
                JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])))
            );

            await page.evalInPage(() => {
                [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Админ-панель').click();
                document.getElementById('admin-story-part').value = 'power';
                document.getElementById('admin-story-watch').click();
            });

            const previewState = await page.evalInPage(() => ({
                isPreview: campaignStory.isPreview(),
                gameState,
                hasOperation: Boolean(operation),
                enemiesCount: enemies.length,
                line: document.getElementById('story-preview-line').textContent,
                activeGen: [...sessionObjects].some(m => m.userData.propKind === 'generator' && m.userData.active)
            }));
            assert.equal(previewState.isPreview, true);
            assert.equal(previewState.gameState, 'paused');
            assert.equal(previewState.hasOperation, false);
            assert.equal(previewState.enemiesCount, 0);
            assert.ok(previewState.line.includes('Свет есть'));
            assert.equal(previewState.activeGen, true);

            await page.pressKey('Escape');
            const snapshotAfter = await page.evalInPage(() =>
                JSON.stringify(Object.fromEntries(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])))
            );
            assert.equal(snapshotAfter, snapshotBefore, 'Story preview must not mutate saved localStorage progress');

            // SRT export check across RU and EN for all 11 chapters
            const srtValid = await page.evalInPage(() => {
                const prevLang = currentLang;
                let ok = true;
                for (const lang of ['ru', 'en']) {
                    currentLang = lang;
                    for (let i = 0; i < 11; i++) {
                        const txt = campaignStory.srt(i);
                        if (!txt.startsWith('1\n00:00:00,000 --> ') || txt.includes('undefined')) ok = false;
                    }
                }
                currentLang = prevLang;
                return ok;
            });
            assert.equal(srtValid, true);

            // Blocking dialogue clip pauses combat until lines finish
            const dialogueCycle = await page.evalInPage(() => {
                startCampaign(0, false, null, true);
                for (let i = 0; i < 80; i++) campaignStory.update(performance.now() + i * 1000);
                campaignStory.signal('recording');
                campaignStory.update(performance.now());
                const blockingDuringRecording = gameState === 'dialogue' && campaignStory.isBlocking();
                for (let i = 1; i < 150; i++) campaignStory.update(performance.now() + i * 1000);
                const resumedAfterRecording = gameState === 'playing' && !campaignStory.isBlocking();
                showMenu();
                return { blockingDuringRecording, resumedAfterRecording };
            });
            assert.deepEqual(dialogueCycle, { blockingDuringRecording: true, resumedAfterRecording: true });
            page.assertNoErrors();
        } finally {
            await page.close();
        }
    } finally {
        adminProc.kill();
    }
});

test('legacy achievements migration, RU/EN counters, and mobile 390x844 touch firing + HUD fit', async () => {
    const page = await browser.newPage({ viewport: { width: 1100, height: 750 }, isolatedContext: true });
    try {
        await page.goto(server.baseUrl);
        await waitForGameReady(page);
        page.clearErrors();

        // Legacy Russian & ID achievements unlock full campaign without erasing current mission or seconds
        const migration = await page.evalInPage(() => {
            const results = [];
            for (const name of ['Ветеран операции', 'Стальные нервы', 'Холодный протокол пройден', 'campaign', 'hard', 'protocol']) {
                localStorage.setItem(campaignProgressKey, JSON.stringify({ current: 3, unlocked: 4 }));
                localStorage.setItem('arena.achievements.v1', JSON.stringify({ unlocked: [name], seconds: 4321 }));
                const p = readCampaignProgress();
                const ach = JSON.parse(localStorage.getItem('arena.achievements.v1'));
                results.push(p.complete && p.unlocked === 10 && p.current === 3 && ach.seconds === 4321);
            }
            localStorage.setItem('arena.achievements.v1', JSON.stringify({ unlocked: ['Бессмертный'] }));
            const nonComplete = readCampaignProgress();
            return { results, nonCompleteUnlocked: nonComplete.unlocked, nonCompleteFlag: nonComplete.complete };
        });
        assert.ok(migration.results.every(Boolean));
        assert.equal(migration.nonCompleteUnlocked, 4);
        assert.equal(migration.nonCompleteFlag, false);

        // Mobile viewport 390x844 + touch control pointer fire + HUD fit
        await page.setViewport(390, 844);
        await page.evalInPage(() => {
            currentLang = 'ru';
            applyLanguage();
            startCampaign(0, false, null, true);
            panelMode.value = 'on';
            updatePanelMode();
            updateMissionHUD();
        });
        await page.wait(150);

        const magBefore = await page.evalInPage(() => player1.mag);
        await page.clickSelector('[data-input="fire"]');
        const mobileState = await page.evalInPage(() => ({
            magAfter: player1.mag,
            hudOverflow: [...getEl('hud1').children]
                .filter(e => e.getBoundingClientRect().width > 0)
                .some(e => e.getBoundingClientRect().right > 390),
            objectiveText: getEl('mission-objective').innerText
        }));
        assert.ok(mobileState.magAfter < magBefore, 'Touch fire button must fire through real pointer event');
        assert.equal(mobileState.hudOverflow, false, 'HUD elements must fit within 390px mobile viewport');
        assert.ok(mobileState.objectiveText.includes('Первый свет'));

        await page.evalInPage(() => { showMenu(); });
        page.assertNoErrors();
    } finally {
        await page.close();
    }
});

test('two-client WebSocket multiplayer: room handshake, shots, damage confirmation, vignette reset, and invalid packet rejection', async () => {
    const host = await browser.newPage({ viewport: { width: 960, height: 640 }, isolatedContext: true });
    const guest = await browser.newPage({ viewport: { width: 960, height: 640 }, isolatedContext: true });
    try {
        await Promise.all([host.goto(server.baseUrl), guest.goto(server.baseUrl)]);
        await Promise.all([waitForGameReady(host), waitForGameReady(guest)]);
        host.clearErrors();
        guest.clearErrors();

        await host.evalInPage(() => connectServer(true, { mode: 'duel', mapId: 'ruins', rounds: 3 }));
        await host.waitFor(() => netRoomCode.value.length === 8, 10000);
        const roomCode = await host.evalInPage(() => netRoomCode.value);

        await guest.evalInPage(code => {
            netJoinInput.value = code;
            connectServer(false);
        }, roomCode);

        await Promise.all([
            host.waitFor(() => netMatch?.phase === 'active' && gameState === 'playing', 15000),
            guest.waitFor(() => netMatch?.phase === 'active' && gameState === 'playing', 15000)
        ]);

        // Instrument guest to capture transient remote shot effects
        await guest.evalInPage(() => {
            window.receivedShots = [];
            const original = receiveNetShot;
            window.receiveNetShot = msg => {
                original(msg);
                window.receivedShots.push({
                    weapon: msg.weapon,
                    count: tracers.filter(t => t.userData.isBullet).length,
                    damaging: tracers.some(t => t.userData.launchedGrenade)
                });
            };
        });

        // 1. Rifle shot
        await host.evalInPage(() => { player1.lastShot = -10; shoot(player1); });
        await guest.waitFor(() => window.receivedShots.length === 1);
        const shot1 = await guest.evalInPage(() => ({
            count: window.receivedShots[0].count,
            p2LastShot: player2.lastShot
        }));
        assert.ok(shot1.count > 0);
        assert.ok(shot1.p2LastShot > 0);

        // 2. Shotgun pellets (>= 5)
        await host.wait(320);
        await host.evalInPage(() => { player1.switchWeapon(1); player1.lastShot = -10; shoot(player1); });
        await guest.waitFor(() => window.receivedShots.length === 2);
        const shot2Count = await guest.evalInPage(() => window.receivedShots[1].count);
        assert.ok(shot2Count >= 5, `Shotgun must emit >= 5 pellets remotely, got ${shot2Count}`);

        // 3. Cosmetic-only remote rocket
        await host.wait(320);
        await host.evalInPage(() => { player1.switchWeapon(6); player1.lastShot = -10; shoot(player1); });
        await guest.waitFor(() => window.receivedShots.length === 3);
        const shot3Damaging = await guest.evalInPage(() => window.receivedShots[2].damaging);
        assert.equal(shot3Damaging, false, 'Remote rocket must be cosmetic-only');

        // 4. Damage & hit confirmation + low health vignette + respawn reset + invalid/stale packets
        await guest.evalInPage(() => {
            window.damageSamples = [];
            const original = player1.damage.bind(player1);
            player1.damage = amount => {
                original(amount);
                window.damageSamples.push({ health: player1.health, flash: player1.damageFeedback });
            };
        });
        await host.evalInPage(() => netSend({ type: 'hit', damage: 15, headshot: false }));
        await guest.waitFor(() => window.damageSamples.length > 0);
        await host.waitFor(() => player1.hitFeedbackUntil > 0);

        const combatChecks = await guest.evalInPage(() => {
            const sample = window.damageSamples.at(-1);
            updateCombatFeedback(performance.now());
            const damageOpacityOnHit = Number(player1.feedbackLayer.style.getPropertyValue('--damage-opacity'));

            const tracersBefore = tracers.length;
            receiveNetShot({ weapon: 'rifle', start: [0, 0, 0], ends: [[Infinity, 0, 0]] });
            const afterInvalidCoord = tracers.length;
            handleNetMessage({ type: 'shot', epoch: netMatch.epoch - 1, weapon: 'rifle', start: [0, 0, 0], ends: [[1, 0, 0]] });
            const afterStaleEpoch = tracers.length;

            player1.health = 20;
            updateCombatFeedback(performance.now());
            const lowHealthOpacity = Number(player1.feedbackLayer.style.getPropertyValue('--damage-opacity'));

            respawnNetPlayer(player1, netLocalSeat());
            updateCombatFeedback(performance.now());
            const resetFeedback = player1.damageFeedback;

            return {
                healthAfterHit: sample.health,
                flashAfterHit: sample.flash,
                damageOpacityOnHit,
                tracersBefore,
                afterInvalidCoord,
                afterStaleEpoch,
                lowHealthOpacity,
                resetFeedback
            };
        });

        assert.equal(combatChecks.healthAfterHit, 85);
        assert.ok(combatChecks.flashAfterHit > 0);
        assert.ok(combatChecks.damageOpacityOnHit > 0);
        assert.equal(combatChecks.afterInvalidCoord, combatChecks.tracersBefore, 'Invalid Infinity coordinates must be rejected');
        assert.equal(combatChecks.afterStaleEpoch, combatChecks.tracersBefore, 'Stale epoch packets must be rejected');
        assert.ok(combatChecks.lowHealthOpacity > 0, 'Low health vignette must activate');
        assert.equal(combatChecks.resetFeedback, 0, 'Respawn must reset damageFeedback');

        await host.evalInPage(() => netCleanup());
        await guest.evalInPage(() => netCleanup());
        host.assertNoErrors();
        guest.assertNoErrors();
    } finally {
        await host.close();
        await guest.close();
    }
});

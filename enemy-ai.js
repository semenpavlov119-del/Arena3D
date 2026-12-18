// ==================== Tactical Enemy AI, Traps & Faction Conflicts ====================
const EnemyAI = (() => {
    const enemyTraps = [];
    const MAX_ENEMY_TRAPS = 12;
    const TRAP_MIN_SPACING = 5.5;
    const CALLOUT_RADIUS = 18;
    const MEMORY_DURATION = 7.5;
    const GRUDGE_DURATION = 11;
    const RIVAL_SIGHT_RANGE = 21;
    const HAZARD_AVOID_RADIUS = 8.5;
    const MEDKIT_SEEK_RANGE = 16;

    const FACTION_FACTORS = {
        sentinel: 0,
        raider: 1,
        feral: 2
    };

    let trapIdCounter = 0;

    function isSpecialNonCombatant(enemy) {
        const d = enemy.userData;
        return Boolean(d.trainingDummy || d.summit || d.buried);
    }

    function canEngageInConflicts(enemy) {
        const d = enemy.userData;
        if (d.trainingDummy || d.backstageForm || d.summit || d.buried) return false;
        if (typeof gameMode !== 'undefined' && gameMode === 'tutorial') return false;
        if (typeof headshotOnlyMode !== 'undefined' && headshotOnlyMode) return false;
        if (d.isMimic && !d.revealed) return false;
        return true;
    }

    function assignFaction(data) {
        if (data.commander) return data.commander.userData.faction || 'sentinel';
        if (data.summoner) return data.summoner.userData.faction || 'sentinel';
        if (data.isKamikaze || data.isMimic) return 'feral';
        if (data.bossType === 'commander' || data.bossType === 'aegis' || data.bossType === 'warden') return 'sentinel';
        if (data.bossType === 'burrower' || data.bossType === 'rift' || data.bossType === 'impostor') return 'raider';
        if (data.isShielded) return Math.random() < 0.78 ? 'sentinel' : 'raider';
        if (data.isSniper) return Math.random() < 0.65 ? 'sentinel' : 'raider';
        if (data.isInvisible) return Math.random() < 0.75 ? 'raider' : 'sentinel';
        return Math.random() < 0.48 ? 'sentinel' : 'raider';
    }

    function assignPersonality(data) {
        if (data.isKamikaze) return 'berserker';
        if (data.isSniper) return Math.random() < 0.6 ? 'trapper' : 'cautious';
        if (data.isInvisible) return 'flanker';
        if (data.isShielded) return Math.random() < 0.55 ? 'cautious' : 'trapper';
        if (data.commander || data.bossType === 'commander') return 'support';
        const roll = Math.random();
        if (roll < 0.28) return 'flanker';
        if (roll < 0.56) return 'trapper';
        if (roll < 0.82) return 'cautious';
        return 'berserker';
    }

    function initialize(enemy) {
        const data = enemy.userData;
        if (data.aiInitialized) return data;

        let preferredRange = 9 + Math.random() * 3;
        let minimumRange = 5;
        let maximumRange = 15;
        if (data.isSniper) {
            preferredRange = (data.weapon?.range || 30) * 0.55;
            minimumRange = preferredRange * 0.65;
            maximumRange = preferredRange * 1.2;
        } else if (data.isKamikaze) {
            preferredRange = 0; minimumRange = 0; maximumRange = 2;
        } else if (data.isShielded) {
            preferredRange = 4; minimumRange = 2.2; maximumRange = 7;
        } else if (data.isInvisible) {
            preferredRange = 7; minimumRange = 4; maximumRange = 11;
        } else if (data.isBoss) {
            preferredRange = 10; minimumRange = 6; maximumRange = 14;
        }

        data.aiInitialized = true;
        data.preferredRange = preferredRange;
        data.minimumRange = minimumRange;
        data.maximumRange = maximumRange;
        data.strafeSide = Math.random() < 0.5 ? -1 : 1;
        data.wallSlideDir = Math.random() < 0.5 ? -1 : 1;
        data.wallSlideTimer = 0;
        data.nextTacticChange = 0;
        data.stuckTime = 0;
        data.lastPosition = enemy.position.clone();
        if (!data.targetDir) data.targetDir = new THREE.Vector3();

        data.faction = data.faction || assignFaction(data);
        data.personality = data.personality || assignPersonality(data);
        data.aiState = 'patrol';
        data.lastKnownPlayerPos = null;
        data.memoryTimer = 0;
        data.heardPos = null;
        data.heardTimer = 0;
        data.lastPlayerHitTime = -99;
        data.grudgeTarget = null;
        data.grudgeTimer = 0;
        data.friendlyHits = 0;
        data.patrolPoint = null;
        data.patrolPause = 0;
        data.unseenTime = 0;
        data.coverPoint = null;
        data.coverTimer = 0;
        data.ambushTimer = 0;
        data.ambushCooldown = 4 + Math.random() * 6;
        data.trapCooldown = 5 + Math.random() * 8;
        data.snareTimer = 0;
        data.nextCalloutTime = 0;
        data.nextHealSeekTime = 0;
        data.nextConflictSpark = 0;
        data.desiredHealTarget = null;
        return data;
    }

    function enemyCenter(enemy) {
        return new THREE.Vector3(enemy.position.x, enemy.position.y + 0.5, enemy.position.z);
    }

    function hasPlayerAwareness(enemy, targetPos, canSee, dist, currentTime) {
        if (canSee) {
            // Check approximate FOV unless close or recently alerted/shot
            const d = enemy.userData;
            if (dist < 13 || d.memoryTimer > 0 || d.heardTimer > 0 || (currentTime - d.lastPlayerHitTime) < 6) {
                return true;
            }
            const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(enemy.quaternion).setY(0).normalize();
            const toTarget = targetPos.clone().sub(enemy.position).setY(0);
            if (toTarget.lengthSq() < 0.001) return true;
            toTarget.normalize();
            // ~140 degree cone (dot > -0.34)
            return forward.dot(toTarget) > -0.34;
        }
        return false;
    }

    function alertNearbyAllies(spotter, playerPos, currentTime) {
        const d = spotter.userData;
        if (currentTime < (d.nextCalloutTime || 0)) return;
        d.nextCalloutTime = currentTime + 2.5;
        for (const other of enemies) {
            if (other === spotter) continue;
            const od = other.userData;
            if (!od.aiInitialized || od.trainingDummy || od.buried || (od.isMimic && !od.revealed)) continue;
            if (od.faction !== d.faction) continue;
            if (other.position.distanceTo(spotter.position) <= CALLOUT_RADIUS) {
                od.lastKnownPlayerPos = playerPos.clone();
                od.memoryTimer = Math.max(od.memoryTimer || 0, MEMORY_DURATION * 0.85);
            }
        }
    }

    function notifySound(position, radius = 28, sourceType = 'gunshot') {
        if (!position || typeof enemies === 'undefined') return;
        for (const enemy of enemies) {
            const d = initialize(enemy);
            if (d.trainingDummy || d.buried || (d.isMimic && !d.revealed)) continue;
            const dist = enemy.position.distanceTo(position);
            if (dist <= radius) {
                const wasUnaware = !d.lastKnownPlayerPos && !d.heardPos;
                d.heardPos = position.clone();
                d.heardTimer = sourceType === 'explosion' ? 9 : 6.5;
                if (wasUnaware && typeof spawnParticles === 'function' && Math.random() < 0.45) {
                    spawnParticles(enemy.position.clone().add(new THREE.Vector3(0, 1.3, 0)), 0xffd166, 4);
                }
            }
        }
    }

    function onPlayerDamagedEnemy(enemy, currentTime = performance.now() / 1000) {
        if (!enemy || !enemy.userData) return;
        const d = initialize(enemy);
        d.lastPlayerHitTime = currentTime;
        if (typeof player1 !== 'undefined' && player1.alive) {
            d.lastKnownPlayerPos = player1.camera.position.clone();
            d.memoryTimer = MEMORY_DURATION + 2;
        }
        // Focus back on player if only mildly distracted by a faction patrol rival
        if (d.grudgeTimer > 0 && d.grudgeTarget && d.health < d.maxHealth * 0.5) {
            d.grudgeTimer = Math.min(d.grudgeTimer, 2);
        }
        // Wounded intelligent enemies seek cover
        if (!d.isKamikaze && !d.isBoss && d.health > 0 && d.health <= d.maxHealth * 0.45 && d.coverTimer <= 0) {
            d.coverPoint = null;
            d.coverTimer = 2.6;
        }
    }

    function spawnConflictCue(enemy, currentTime) {
        const d = enemy.userData;
        if (currentTime < (d.nextConflictSpark || 0)) return;
        d.nextConflictSpark = currentTime + 1.8;
        if (typeof spawnParticles === 'function') {
            spawnParticles(enemy.position.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xff44cc, 7);
        }
    }

    function onEnemyHitByEnemy(victim, attacker, damage, isExplosive = false) {
        if (!victim || !attacker || victim === attacker) return;
        if (!enemies.includes(victim) || !enemies.includes(attacker)) return;
        if (!canEngageInConflicts(victim) || !canEngageInConflicts(attacker)) return;
        const vd = initialize(victim);
        const ad = initialize(attacker);
        if (vd.commander === attacker || ad.commander === victim) return;
        if (vd.summoner === attacker || ad.summoner === victim) return;

        const now = performance.now() / 1000;
        if (vd.faction === ad.faction && !isExplosive) {
            vd.friendlyHits = (vd.friendlyHits || 0) + 1;
            // Same-faction allies forgive a single stray bullet unless they're hot-headed raiders
            if (vd.friendlyHits < 2 && vd.personality !== 'berserker') return;
        }
        vd.grudgeTarget = attacker;
        vd.grudgeTimer = GRUDGE_DURATION;
        spawnConflictCue(victim, now);
    }

    function findNearbyHazard(enemy) {
        const pos = enemy.position;
        let closestPos = null;
        let closestDist = HAZARD_AVOID_RADIUS;

        if (typeof thrownGrenades !== 'undefined') {
            for (const nade of thrownGrenades) {
                const dist = pos.distanceTo(nade.position);
                if (dist < closestDist) {
                    closestDist = dist;
                    closestPos = nade.position;
                }
            }
        }
        if (typeof enemyBullets !== 'undefined') {
            for (const b of enemyBullets) {
                if (!b.userData?.explosive || b.userData.attacker === enemy) continue;
                const dist = pos.distanceTo(b.position);
                if (dist < closestDist) {
                    closestDist = dist;
                    closestPos = b.position;
                }
            }
        }
        if (typeof airstrikeMarkers !== 'undefined') {
            for (const marker of airstrikeMarkers) {
                const p = marker.userData?.strikePoint || marker.position;
                const dist = Math.hypot(pos.x - p.x, pos.z - p.z);
                if (dist < 10) {
                    closestDist = dist;
                    closestPos = p;
                }
            }
        }
        return closestPos;
    }

    function findNearbyMedkit(enemy) {
        const d = enemy.userData;
        if (d.isKamikaze || d.isBoss || (d.isMimic && !d.revealed)) return null;
        if (d.health >= d.maxHealth * 0.72) return null;
        if (typeof droppedItems === 'undefined') return null;

        let best = null;
        let bestDist = MEDKIT_SEEK_RANGE;
        for (const item of droppedItems) {
            if (item.userData?.type !== 'health') continue;
            if (Math.abs(item.position.y - enemy.position.y) > 2.5) continue;
            const dist = Math.hypot(item.position.x - enemy.position.x, item.position.z - enemy.position.z);
            if (dist < bestDist) {
                bestDist = dist;
                best = item;
            }
        }
        return best;
    }

    function tryConsumeMedkit(enemy, medkit) {
        const idx = droppedItems.indexOf(medkit);
        if (idx === -1) return false;
        const dist = Math.hypot(medkit.position.x - enemy.position.x, medkit.position.z - enemy.position.z);
        if (dist > 1.9) return false;

        const d = enemy.userData;
        const healAmount = Math.max(2, Math.ceil(d.maxHealth * 0.45));
        d.health = Math.min(d.maxHealth, d.health + healAmount);
        if (typeof applyEnemyDamageColor === 'function') applyEnemyDamageColor(enemy);
        if (typeof spawnParticles === 'function') spawnParticles(medkit.position, 0x44ff88, 10);
        if (typeof playEffect === 'function') playEffect('pickup', 0.16, medkit.position);
        scene.remove(medkit);
        medkit.geometry?.dispose?.();
        medkit.material?.dispose?.();
        droppedItems.splice(idx, 1);
        d.desiredHealTarget = null;
        d.coverTimer = 0;
        return true;
    }

    function findCoverPoint(enemy, threatPos, wallBoxes) {
        if (!wallBoxes || !wallBoxes.length) return null;
        const enemyPos = enemy.position;
        let bestPoint = null;
        let bestScore = Infinity;

        for (const box of wallBoxes) {
            const center = new THREE.Vector3();
            box.getCenter(center);
            if (Math.abs(center.y - enemyPos.y) > 4) continue;
            const distToWall = Math.hypot(center.x - enemyPos.x, center.z - enemyPos.z);
            if (distToWall > 15 || distToWall < 1.2) continue;

            const size = new THREE.Vector3();
            box.getSize(size);
            if (size.y < 1.3 || Math.max(size.x, size.z) < 0.8) continue;

            // Sample point on the side of the wall opposite the threat
            const away = new THREE.Vector3(center.x - threatPos.x, 0, center.z - threatPos.z);
            if (away.lengthSq() < 0.01) continue;
            away.normalize();
            const offset = Math.max(size.x, size.z) * 0.5 + 1.35;
            const candidate = new THREE.Vector3(
                center.x + away.x * offset,
                enemyPos.y,
                center.z + away.z * offset
            );
            if (Math.max(Math.abs(candidate.x), Math.abs(candidate.z)) > (typeof arenaLimit === 'function' ? arenaLimit(50) : 50)) continue;
            if (typeof terrainHeight === 'function') {
                const g = terrainHeight(candidate.x, candidate.z, enemyPos.y - enemy.userData.standingHeight);
                if (g <= -99 || Math.abs(g - (enemyPos.y - enemy.userData.standingHeight)) > 1.5) continue;
            }
            // Verify obstacle actually blocks LOS from threatPos to candidate
            const rayOrigin = new THREE.Vector3(threatPos.x, candidate.y + 0.4, threatPos.z);
            const rayTarget = new THREE.Vector3(candidate.x, candidate.y + 0.4, candidate.z);
            const rayDir = rayTarget.clone().sub(rayOrigin);
            const rayLen = rayDir.length();
            if (rayLen < 1) continue;
            const ray = new THREE.Ray(rayOrigin, rayDir.normalize());
            const hit = ray.intersectBox(box, new THREE.Vector3());
            if (!hit || hit.distanceTo(rayOrigin) >= rayLen) continue;

            const probeBox = new THREE.Box3().setFromCenterAndSize(
                new THREE.Vector3(candidate.x, candidate.y, candidate.z),
                new THREE.Vector3(1.2, 2.0, 1.2)
            );
            if (wallBoxes.some(b => b !== box && probeBox.intersectsBox(b))) continue;

            const travelDist = Math.hypot(candidate.x - enemyPos.x, candidate.z - enemyPos.z);
            if (travelDist < bestScore) {
                bestScore = travelDist;
                bestPoint = candidate;
            }
        }
        return bestPoint;
    }

    function pickPatrolWaypoint(enemy, anchorPos, wallBoxes) {
        const limit = typeof arenaLimit === 'function' ? arenaLimit(48) : 48;
        const feet = enemy.position.y - enemy.userData.standingHeight;
        // Slightly bias toward crates or arena landmarks if nearby
        if (typeof supplyCrates !== 'undefined' && supplyCrates.length && Math.random() < 0.35) {
            const crate = supplyCrates[Math.floor(Math.random() * supplyCrates.length)];
            if (Math.abs(crate.position.y - enemy.position.y) < 3) {
                const ang = Math.random() * Math.PI * 2;
                const pt = new THREE.Vector3(
                    THREE.MathUtils.clamp(crate.position.x + Math.cos(ang) * 4, -limit, limit),
                    enemy.position.y,
                    THREE.MathUtils.clamp(crate.position.z + Math.sin(ang) * 4, -limit, limit)
                );
                if (!wallBoxes.some(b => b.containsPoint(pt))) return pt;
            }
        }
        for (let attempt = 0; attempt < 10; attempt++) {
            const angle = Math.random() * Math.PI * 2;
            const dist = 6 + Math.random() * 14;
            let cx = enemy.position.x + Math.cos(angle) * dist;
            let cz = enemy.position.z + Math.sin(angle) * dist;
            // If enemy hasn't seen player for a long time, drift subtly toward anchor so waves don't stall
            if (anchorPos && (enemy.userData.unseenTime || 0) > 12) {
                cx = THREE.MathUtils.lerp(cx, anchorPos.x, 0.35);
                cz = THREE.MathUtils.lerp(cz, anchorPos.z, 0.35);
            }
            cx = THREE.MathUtils.clamp(cx, -limit, limit);
            cz = THREE.MathUtils.clamp(cz, -limit, limit);
            const g = typeof terrainHeight === 'function' ? terrainHeight(cx, cz, feet) : 0;
            if (g <= -99 || Math.abs(g - feet) > 1.8) continue;
            const candidate = new THREE.Vector3(cx, g + enemy.userData.standingHeight, cz);
            const probe = new THREE.Box3().setFromCenterAndSize(candidate, new THREE.Vector3(1.3, 2.0, 1.3));
            if (!wallBoxes.some(b => probe.intersectsBox(b))) return candidate;
        }
        return null;
    }

    // ==================== Traps ====================
    function createTrapMesh(kind, position, faction) {
        const isMine = kind === 'mine';
        const group = new THREE.Group();
        const baseColor = isMine ? 0x353942 : 0x283544;
        const glowColor = isMine ? 0xff3b30 : 0x38d9ff;

        const base = new THREE.Mesh(
            new THREE.CylinderGeometry(isMine ? 0.34 : 0.38, isMine ? 0.42 : 0.45, 0.1, isMine ? 8 : 6),
            new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.45, metalness: 0.7 })
        );
        base.position.y = 0.05;
        group.add(base);

        const core = new THREE.Mesh(
            new THREE.CylinderGeometry(0.14, 0.16, 0.08, 8),
            new THREE.MeshBasicMaterial({ color: glowColor })
        );
        core.position.y = 0.11;
        group.add(core);

        const ring = new THREE.Mesh(
            new THREE.RingGeometry(isMine ? 0.46 : 0.52, isMine ? 0.56 : 0.62, 20),
            new THREE.MeshBasicMaterial({ color: glowColor, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        group.add(ring);

        // Invisible larger hitbox for easier player shooting
        const hitbox = new THREE.Mesh(
            new THREE.CylinderGeometry(0.5, 0.5, 0.36, 8),
            new THREE.MeshBasicMaterial({ visible: false })
        );
        hitbox.position.y = 0.18;
        group.add(hitbox);

        group.position.copy(position);
        group.userData = {
            isEnemyTrap: true,
            trapId: ++trapIdCounter,
            kind,
            faction,
            core,
            ring,
            hitbox,
            age: 0,
            armTime: isMine ? 1.2 : 1.0,
            life: 40,
            triggerRadius: isMine ? 2.15 : 2.05,
            owner: null
        };
        group.traverse(part => {
            part.userData.enemyTrap = group;
        });
        return group;
    }

    function canPlaceTrapAt(pos, wallBoxes) {
        if (enemyTraps.length >= MAX_ENEMY_TRAPS) return false;
        if (Math.max(Math.abs(pos.x), Math.abs(pos.z)) > (typeof arenaLimit === 'function' ? arenaLimit(49) : 49)) return false;
        for (const trap of enemyTraps) {
            if (trap.position.distanceTo(pos) < TRAP_MIN_SPACING) return false;
        }
        const probe = new THREE.Box3().setFromCenterAndSize(
            new THREE.Vector3(pos.x, pos.y + 0.35, pos.z),
            new THREE.Vector3(0.9, 0.5, 0.9)
        );
        if (wallBoxes.some(b => probe.intersectsBox(b))) return false;
        return true;
    }

    function placeTrap(enemy, kind, pos) {
        const feet = typeof terrainHeight === 'function'
            ? terrainHeight(pos.x, pos.z, enemy.position.y - enemy.userData.standingHeight)
            : 0;
        if (feet <= -99) return null;
        const groundPos = new THREE.Vector3(pos.x, feet, pos.z);
        const trap = createTrapMesh(kind, groundPos, enemy.userData.faction);
        trap.userData.owner = enemy;
        scene.add(trap);
        enemyTraps.push(trap);
        if (typeof spawnParticles === 'function') {
            spawnParticles(groundPos.clone().add(new THREE.Vector3(0, 0.25, 0)), kind === 'mine' ? 0xff5533 : 0x44ddff, 6);
        }
        return trap;
    }

    function tryPlaceTrap(enemy, distToPlayer, wallBoxes) {
        const d = enemy.userData;
        if (d.isKamikaze || (d.isMimic && !d.revealed) || d.trainingDummy || d.summit || d.buried) return false;
        if (typeof gameMode !== 'undefined' && (gameMode === 'tutorial' || (typeof isNetCoop === 'function' && isNetCoop()))) return false;
        if (d.trapCooldown > 0 || enemyTraps.length >= MAX_ENEMY_TRAPS) return false;

        // Limit live traps per enemy to 2
        const ownTraps = enemyTraps.filter(t => t.userData.owner === enemy).length;
        if (ownTraps >= 2) return false;

        // Eligible moments: retreating to cover, trapper personality, near crate/medkit, or sniper guarding flank
        const nearLoot = (typeof supplyCrates !== 'undefined' && supplyCrates.some(c => c.position.distanceTo(enemy.position) < 6)) ||
            (typeof droppedItems !== 'undefined' && droppedItems.some(i => i.userData?.type === 'health' && i.position.distanceTo(enemy.position) < 6));
        const shouldPlace = d.aiState === 'cover' || nearLoot ||
            ((d.personality === 'trapper' || d.isSniper || d.isBoss) && distToPlayer > 7 && distToPlayer < 28 && Math.random() < 0.65);
        if (!shouldPlace) return false;

        if (!canPlaceTrapAt(enemy.position, wallBoxes)) return false;

        const kind = (d.isSniper || d.isInvisible || d.bossType === 'rift' || Math.random() < 0.42) ? 'snare' : 'mine';
        const placed = placeTrap(enemy, kind, enemy.position);
        if (placed) {
            d.trapCooldown = d.isBoss ? 11 : 15 + Math.random() * 7;
            return true;
        }
        return false;
    }

    function removeTrap(trap) {
        const idx = enemyTraps.indexOf(trap);
        if (idx === -1) return;
        enemyTraps.splice(idx, 1);
        scene.remove(trap);
        trap.traverse(child => {
            if (child.isMesh) {
                child.geometry?.dispose?.();
                child.material?.dispose?.();
            }
        });
    }

    function detonateTrap(trap, triggeredByEnemy = null) {
        const td = trap.userData;
        const pos = trap.position.clone();
        const kind = td.kind;
        const owner = td.owner;
        const trapFaction = td.faction;
        removeTrap(trap);

        const diffMult = (typeof DIFFICULTY_SETTINGS !== 'undefined' && DIFFICULTY_SETTINGS[difficulty]?.damageMult) || 1;

        if (kind === 'mine') {
            if (typeof explosionSound === 'function') explosionSound(pos);
            if (typeof spawnGrenadeFireEffect === 'function') spawnGrenadeFireEffect(pos, 5.5);
            if (typeof window.spawnExplosionEffect === 'function') window.spawnExplosionEffect(pos, 0xff5500, 5.5);
            if (typeof spawnParticles === 'function') spawnParticles(pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xff6622, 18);

            if (typeof player1 !== 'undefined' && player1.alive) {
                const pDist = player1.camera.position.distanceTo(pos);
                if (pDist < 5.5) {
                    const falloff = 1 - (pDist / 5.5) * 0.45;
                    player1.damage(Math.max(4, Math.round(16 * diffMult * falloff)));
                    const push = player1.camera.position.clone().sub(pos).setY(0);
                    if (push.lengthSq() > 0.001) {
                        player1.knockback.addScaledVector(push.normalize(), 7 * falloff);
                    }
                }
            }
            if (typeof baseObject !== 'undefined' && baseObject && baseObject.position.distanceTo(pos) < 5.5 && typeof damageBase === 'function') {
                damageBase(6);
            }
            // Also hurt enemies caught in the mine blast (useful when player shoots an enemy's mine!)
            for (const e of [...enemies]) {
                if (!enemies.includes(e)) continue;
                if (e.userData.trainingDummy || e.userData.warded || e.userData.orbit?.children.length) continue;
                if (e.position.distanceTo(pos) < 5.2) {
                    if (typeof headshotOnlyMode !== 'undefined' && headshotOnlyMode) continue;
                    e.userData.health -= 8;
                    if (typeof applyEnemyDamageColor === 'function') applyEnemyDamageColor(e);
                    if (typeof revealInvisible === 'function') revealInvisible(e);
                    if (owner && enemies.includes(owner) && e !== owner) {
                        onEnemyHitByEnemy(e, owner, 8, true);
                    }
                    if (e.userData.health <= 0 && typeof killEnemy === 'function') {
                        killEnemy(e, false, triggeredByEnemy === 'player' ? null : (owner || null));
                    }
                }
            }
            notifySound(pos, 32, 'explosion');
        } else {
            // Snare shock trap
            if (typeof playEffect === 'function') playEffect('plasma', 0.25, pos);
            if (typeof spawnParticles === 'function') spawnParticles(pos.clone().add(new THREE.Vector3(0, 0.5, 0)), 0x44eeff, 22);

            if (typeof player1 !== 'undefined' && player1.alive && player1.camera.position.distanceTo(pos) < 4.2) {
                player1.damage(Math.max(2, Math.round(6 * diffMult)));
                player1.snareTimer = Math.max(player1.snareTimer || 0, 2.2);
            }
            if (triggeredByEnemy && triggeredByEnemy !== 'player' && enemies.includes(triggeredByEnemy)) {
                triggeredByEnemy.userData.snareTimer = 2.6;
                if (owner && enemies.includes(owner)) onEnemyHitByEnemy(triggeredByEnemy, owner, 4, false);
            }
        }
        // Suppress unused warning
        void trapFaction;
    }

    function updateTraps(delta, currentTime) {
        for (let i = enemyTraps.length - 1; i >= 0; i--) {
            const trap = enemyTraps[i];
            const td = trap.userData;
            td.age += delta;
            if (td.age >= td.life) {
                removeTrap(trap);
                continue;
            }
            const armed = td.age >= td.armTime;
            const pulse = 0.5 + 0.5 * Math.sin(currentTime * (armed ? 7 : 3));
            td.ring.material.opacity = armed ? (0.28 + 0.45 * pulse) : 0.12;
            td.ring.scale.setScalar(armed ? (0.92 + 0.16 * pulse) : 0.7);
            if (!armed) continue;

            // Check player trigger
            if (typeof player1 !== 'undefined' && player1.alive) {
                const p = player1.camera.position;
                const hDist = Math.hypot(p.x - trap.position.x, p.z - trap.position.z);
                const vDist = Math.abs((p.y - player1.height) - trap.position.y);
                if (hDist <= td.triggerRadius && vDist <= 1.9) {
                    detonateTrap(trap, 'player');
                    continue;
                }
            }

            // Check rival enemy trigger (same-faction enemies recognize and avoid their own traps)
            let detonatedByEnemy = false;
            for (const e of [...enemies]) {
                const ed = e.userData;
                if (ed.trainingDummy || ed.buried || (ed.isMimic && !ed.revealed)) continue;
                if (ed.faction === td.faction) continue;
                const hDist = Math.hypot(e.position.x - trap.position.x, e.position.z - trap.position.z);
                const vDist = Math.abs((e.position.y - (ed.standingHeight || 1)) - trap.position.y);
                if (hDist <= td.triggerRadius * 0.85 && vDist <= 1.8) {
                    detonateTrap(trap, e);
                    detonatedByEnemy = true;
                    break;
                }
            }
            if (detonatedByEnemy) continue;
        }
    }

    function getTrapTargets() {
        return enemyTraps.map(t => t.userData.hitbox);
    }

    function hitTrapObject(obj) {
        const trap = obj?.userData?.enemyTrap;
        if (!trap || !enemyTraps.includes(trap)) return false;
        detonateTrap(trap, 'player');
        return true;
    }

    function explodeTraps(position, radius) {
        for (let i = enemyTraps.length - 1; i >= 0; i--) {
            const trap = enemyTraps[i];
            if (trap.position.distanceTo(position) < radius) {
                detonateTrap(trap, 'player');
            }
        }
    }

    function clearTraps() {
        for (const trap of [...enemyTraps]) removeTrap(trap);
    }

    // ==================== Mimic Stalking ====================
    function updateDormantMimic(enemy, playerPos, delta, wallBoxes) {
        const d = enemy.userData;
        if (!d.isMimic || d.revealed || d.bossType === 'impostor' || d.trainingDummy) return false;
        if (typeof player1 === 'undefined' || !player1.alive) return false;
        const dist = enemy.position.distanceTo(playerPos);
        if (dist < 6.5 || dist > 32) return false;

        // Only creep when the player is NOT looking toward the mimic
        const playerLook = new THREE.Vector3(-Math.sin(player1.yaw), 0, -Math.cos(player1.yaw)).normalize();
        const dirFromPlayer = enemy.position.clone().sub(playerPos).setY(0).normalize();
        if (playerLook.dot(dirFromPlayer) > 0.25) return false;

        // Creep slowly toward player or nearest supply/medkit
        const toward = playerPos.clone().sub(enemy.position).setY(0).normalize();
        const step = 1.45 * delta;
        if (typeof movementIsBlocked === 'function' && !movementIsBlocked(enemy, toward, step + 0.3, wallBoxes)) {
            enemy.position.addScaledVector(toward, step);
            if (typeof settleEnemyOnTerrain === 'function') settleEnemyOnTerrain(enemy);
            return true;
        }
        return false;
    }

    // ==================== Main Decision & Tactical Steering ====================
    function findRivalTarget(enemy, playerPos, distToPlayer, canSeePlayer, currentTime, wallBoxes) {
        if (!canEngageInConflicts(enemy)) return null;
        const d = enemy.userData;

        // Validate existing grudge
        if (d.grudgeTarget) {
            const gd = d.grudgeTarget.userData;
            if (!enemies.includes(d.grudgeTarget) || gd.buried || gd.trainingDummy || (gd.isMimic && !gd.revealed) || d.grudgeTimer <= 0) {
                d.grudgeTarget = null;
                d.grudgeTimer = 0;
            } else {
                const dist = enemy.position.distanceTo(d.grudgeTarget.position);
                if (dist < 38) return { enemy: d.grudgeTarget, dist, isGrudge: true };
            }
        }

        // Bosses don't get randomly sidetracked unless directly hit by a rival
        if (d.isBoss) return null;
        // If player just shot this enemy, prioritize player
        if (currentTime - (d.lastPlayerHitTime || -99) < 3.5) return null;

        let bestRival = null;
        let bestDist = RIVAL_SIGHT_RANGE;
        for (const other of enemies) {
            if (other === enemy) continue;
            const od = other.userData;
            if (!od.aiInitialized || od.trainingDummy || od.buried || (od.isMimic && !od.revealed)) continue;
            if (od.faction === d.faction) continue;
            if (od.isBoss && od.warded) continue;
            if (d.commander && od.commander === d.commander) continue;

            const dist = enemy.position.distanceTo(other.position);
            if (dist >= bestDist) continue;
            // If player is clearly visible and closer or equal, prefer player unless rival is right in their face
            if (canSeePlayer && dist > distToPlayer * 0.72) continue;

            if (typeof enemyHasLineOfSight === 'function' && enemyHasLineOfSight(enemy, enemyCenter(other), dist, wallBoxes)) {
                bestDist = dist;
                bestRival = other;
            }
        }
        if (bestRival) {
            spawnConflictCue(enemy, currentTime);
            return { enemy: bestRival, dist: bestDist, isGrudge: false };
        }
        return null;
    }

    function decide(enemy, defaultTarget, currentTime, delta, wallBoxes) {
        const d = initialize(enemy);
        d.trapCooldown = Math.max(0, (d.trapCooldown || 0) - delta);
        d.snareTimer = Math.max(0, (d.snareTimer || 0) - delta);
        d.memoryTimer = Math.max(0, (d.memoryTimer || 0) - delta);
        d.heardTimer = Math.max(0, (d.heardTimer || 0) - delta);
        d.grudgeTimer = Math.max(0, (d.grudgeTimer || 0) - delta);
        d.coverTimer = Math.max(0, (d.coverTimer || 0) - delta);
        d.wallSlideTimer = Math.max(0, (d.wallSlideTimer || 0) - delta);
        if (d.memoryTimer <= 0) d.lastKnownPlayerPos = null;
        if (d.heardTimer <= 0) d.heardPos = null;

        if (currentTime >= d.nextTacticChange) {
            d.nextTacticChange = currentTime + 1.2 + Math.random() * 2.1;
            if (Math.random() < 0.55) d.strafeSide *= -1;
        }

        const dormantMimic = d.isMimic && !d.revealed;
        if (dormantMimic) {
            updateDormantMimic(enemy, defaultTarget, delta, wallBoxes);
            d.aiState = 'ambush';
            return {
                target: defaultTarget,
                targetEnemy: null,
                isRival: false,
                canSee: false,
                dist: enemy.position.distanceTo(defaultTarget),
                aiState: 'ambush',
                moveGoal: null
            };
        }

        const dxP = defaultTarget.x - enemy.position.x;
        const dzP = defaultTarget.z - enemy.position.z;
        const distToPlayer = Math.hypot(dxP, dzP);
        const rawLosPlayer = typeof enemyHasLineOfSight === 'function'
            ? enemyHasLineOfSight(enemy, defaultTarget, distToPlayer, wallBoxes)
            : true;
        const awareOfPlayer = hasPlayerAwareness(enemy, defaultTarget, rawLosPlayer, distToPlayer, currentTime);

        if (awareOfPlayer) {
            d.lastKnownPlayerPos = defaultTarget.clone();
            d.memoryTimer = MEMORY_DURATION;
            d.unseenTime = 0;
            alertNearbyAllies(enemy, defaultTarget, currentTime);
        } else {
            d.unseenTime = (d.unseenTime || 0) + delta;
        }

        // 1. Immediate hazard evasion (grenades, airstrikes, incoming rockets)
        const hazard = !d.isKamikaze && !d.summit ? findNearbyHazard(enemy) : null;
        if (hazard) {
            d.aiState = 'evade';
            return {
                target: defaultTarget,
                targetEnemy: null,
                isRival: false,
                canSee: rawLosPlayer,
                dist: distToPlayer,
                aiState: 'evade',
                hazardPos: hazard,
                moveGoal: null
            };
        }

        // 2. Rival enemy conflict check
        const baseDefenseActive = typeof isBaseDefense === 'function' && isBaseDefense();
        const rival = (!baseDefenseActive || distToPlayer > 14)
            ? findRivalTarget(enemy, defaultTarget, distToPlayer, awareOfPlayer, currentTime, wallBoxes)
            : null;
        if (rival) {
            const rivalPos = enemyCenter(rival.enemy);
            const canSeeRival = typeof enemyHasLineOfSight === 'function'
                ? enemyHasLineOfSight(enemy, rivalPos, rival.dist, wallBoxes)
                : true;
            d.aiState = 'conflict';
            return {
                target: rivalPos,
                targetEnemy: rival.enemy,
                isRival: true,
                canSee: canSeeRival,
                dist: Math.hypot(rivalPos.x - enemy.position.x, rivalPos.z - enemy.position.z),
                aiState: 'conflict',
                moveGoal: rivalPos
            };
        }

        // 3. Medkit seeking when wounded
        if (!baseDefenseActive && (typeof gameMode === 'undefined' || gameMode !== 'tutorial') && currentTime >= (d.nextHealSeekTime || 0)) {
            const medkit = findNearbyMedkit(enemy);
            if (medkit) {
                if (tryConsumeMedkit(enemy, medkit)) {
                    // Healed! Continue normal evaluation
                } else {
                    d.desiredHealTarget = medkit;
                    d.aiState = 'seek_heal';
                    // Check if another non-allied enemy is also contesting this medkit
                    for (const other of enemies) {
                        if (other === enemy || other.userData.faction === d.faction) continue;
                        if (other.userData.desiredHealTarget === medkit &&
                            other.position.distanceTo(medkit.position) < 6 &&
                            canEngageInConflicts(enemy) && canEngageInConflicts(other)) {
                            d.grudgeTarget = other;
                            d.grudgeTimer = 6;
                            spawnConflictCue(enemy, currentTime);
                            break;
                        }
                    }
                    return {
                        target: defaultTarget,
                        targetEnemy: null,
                        isRival: false,
                        canSee: rawLosPlayer,
                        dist: distToPlayer,
                        aiState: 'seek_heal',
                        moveGoal: medkit.position
                    };
                }
            }
        }

        // 4. Independent Medic Drone support (heal wounded allies when not locked to Commander)
        if (!d.commander && d.isMedic) {
            // Medic drone heuristic: heal nearby wounded same-faction ally
            const hurtAlly = enemies.find(other => other !== enemy &&
                other.userData.faction === d.faction &&
                other.userData.health < other.userData.maxHealth &&
                other.position.distanceTo(enemy.position) < 15);
            if (hurtAlly) {
                d.medicHealTimer = (d.medicHealTimer || 0) - delta;
                if (hurtAlly.position.distanceTo(enemy.position) < 4.5 && d.medicHealTimer <= 0) {
                    hurtAlly.userData.health = Math.min(hurtAlly.userData.maxHealth, hurtAlly.userData.health + 2);
                    if (typeof applyEnemyDamageColor === 'function') applyEnemyDamageColor(hurtAlly);
                    if (typeof spawnParticles === 'function') {
                        spawnParticles(enemy.position, 0x55ffaa, 6);
                        spawnParticles(hurtAlly.position, 0x55ffaa, 8);
                    }
                    d.medicHealTimer = 3.2;
                }
                d.aiState = 'support';
                return {
                    target: defaultTarget,
                    targetEnemy: null,
                    isRival: false,
                    canSee: rawLosPlayer,
                    dist: distToPlayer,
                    aiState: 'support',
                    moveGoal: hurtAlly.position
                };
            }
        }

        // 5. Retreat to cover if wounded or suppressed
        if (!d.isKamikaze && !d.isBoss && !baseDefenseActive && d.coverTimer > 0 && d.health <= d.maxHealth * 0.5) {
            if (!d.coverPoint) {
                d.coverPoint = findCoverPoint(enemy, defaultTarget, wallBoxes);
            }
            if (d.coverPoint) {
                d.aiState = 'cover';
                tryPlaceTrap(enemy, distToPlayer, wallBoxes);
                const arrived = Math.hypot(d.coverPoint.x - enemy.position.x, d.coverPoint.z - enemy.position.z) < 1.35;
                return {
                    target: defaultTarget,
                    targetEnemy: null,
                    isRival: false,
                    canSee: rawLosPlayer,
                    dist: distToPlayer,
                    aiState: 'cover',
                    moveGoal: arrived ? null : d.coverPoint
                };
            }
        }

        // 6. Active combat when seeing target (or Base Defense objective)
        if (awareOfPlayer || baseDefenseActive) {
            tryPlaceTrap(enemy, distToPlayer, wallBoxes);
            // Decide between direct engage vs flanking
            let state = 'engage';
            if (!d.isSniper && !d.isShielded && !d.isBoss && !baseDefenseActive) {
                const engagingAllies = enemies.filter(o => o !== enemy &&
                    o.userData.faction === d.faction &&
                    (o.userData.aiState === 'engage' || o.userData.aiState === 'flank') &&
                    o.position.distanceTo(defaultTarget) < 22).length;
                if (d.isInvisible || d.personality === 'flanker' || (engagingAllies >= 2 && distToPlayer > 7)) {
                    state = 'flank';
                }
            }
            d.aiState = state;
            return {
                target: defaultTarget,
                targetEnemy: null,
                isRival: false,
                canSee: rawLosPlayer,
                dist: distToPlayer,
                aiState: state,
                moveGoal: defaultTarget
            };
        }

        // 7. Investigate last known player position or heard sound
        const investigatePos = d.lastKnownPlayerPos || d.heardPos;
        if (investigatePos) {
            const invDist = Math.hypot(investigatePos.x - enemy.position.x, investigatePos.z - enemy.position.z);
            if (invDist < 2.2) {
                d.lastKnownPlayerPos = null;
                d.heardPos = null;
                d.memoryTimer = 0;
                d.heardTimer = 0;
                d.patrolPause = 1.0 + Math.random() * 1.2;
            } else {
                d.aiState = 'investigate';
                tryPlaceTrap(enemy, distToPlayer, wallBoxes);
                return {
                    target: investigatePos,
                    targetEnemy: null,
                    isRival: false,
                    canSee: false,
                    dist: invDist,
                    aiState: 'investigate',
                    moveGoal: investigatePos
                };
            }
        }

        // 8. Patrol / Guard / Set traps when unaware
        d.aiState = 'patrol';
        tryPlaceTrap(enemy, distToPlayer, wallBoxes);
        if (d.patrolPause > 0) {
            d.patrolPause = Math.max(0, d.patrolPause - delta);
            return {
                target: d.patrolPoint || defaultTarget,
                targetEnemy: null,
                isRival: false,
                canSee: false,
                dist: distToPlayer,
                aiState: 'patrol',
                moveGoal: null
            };
        }
        if (!d.patrolPoint || Math.hypot(d.patrolPoint.x - enemy.position.x, d.patrolPoint.z - enemy.position.z) < 2.2) {
            d.patrolPoint = pickPatrolWaypoint(enemy, defaultTarget, wallBoxes);
            d.patrolPause = 0.6 + Math.random() * 1.4;
        }
        return {
            target: d.patrolPoint || defaultTarget,
            targetEnemy: null,
            isRival: false,
            canSee: false,
            dist: d.patrolPoint ? Math.hypot(d.patrolPoint.x - enemy.position.x, d.patrolPoint.z - enemy.position.z) : distToPlayer,
            aiState: 'patrol',
            moveGoal: d.patrolPoint
        };
    }

    function applyMapWaypoints(enemy, goal, distance, desired, data) {
        if (!goal) return;
        if (currentMapId === 'sky_islands' && distance > data.maximumRange) {
            const p = enemy.position;
            const outerX = Math.abs(p.x) > 13 || Math.abs(goal.x) > 13;
            const outerZ = p.z < -13 || goal.z < -13;
            let waypoint = null;
            if (Math.abs(p.x) > 13 && (Math.sign(p.x) !== Math.sign(goal.x) || Math.abs(goal.x) <= 13))
                waypoint = new THREE.Vector3(Math.abs(p.z) > 1 ? p.x : 0, p.y, 0);
            else if (p.z < -13 && goal.z >= -13)
                waypoint = new THREE.Vector3(0, p.y, Math.abs(p.x) > 1 ? p.z : 0);
            else if (outerX && Math.abs(p.x) <= 13 && Math.abs(goal.x) > 13)
                waypoint = new THREE.Vector3(Math.abs(p.z) > 1 ? p.x : goal.x, p.y, 0);
            else if (outerZ && p.z >= -13 && goal.z < -13)
                waypoint = new THREE.Vector3(0, p.y, Math.abs(p.x) > 1 ? p.z : goal.z);
            if (waypoint) desired.copy(waypoint).sub(p);
        }
        const climbMap = typeof climbMaps !== 'undefined' && climbMaps[currentMapId];
        if (climbMap) {
            const offset = goal === player1.camera.position ? player1.height : 0;
            const { layer, height, solids } = climbMap;
            const level = layer(goal, offset);
            const from = layer(enemy.position, data.standingHeight);
            const cable = needsSkyCable(enemy.position, goal, from, level);
            if (distance > data.maximumRange || from !== level || cable) {
                const access = mapClimbAccess(enemy.position, data.standingHeight, level, cable);
                const routeGoal = access ? new THREE.Vector3(access.from.x ?? access.x, access.from.y, access.from.z) : goal.clone();
                if (!access) routeGoal.y -= offset;
                const waypoint = plantRoute(enemy, routeGoal, height, layer, solids, true);
                if (waypoint) desired.set(waypoint.x - enemy.position.x, 0, waypoint.z - enemy.position.z).normalize();
            }
        }
        if (currentMapId === 'relay') {
            const direction = Math.sign(goal.x - enemy.position.x);
            const doors = direction > 0 ? [-78, -40, 40, 78] : [78, 40, -40, -78];
            const door = doors.find(x => (x - enemy.position.x) * direction >= -2 &&
                (goal.x - x) * direction > 2);
            if (door !== undefined) {
                const approach = Math.abs(enemy.position.z) > 2 ? -3 : 4;
                desired.set(door + approach * direction - enemy.position.x, 0, -enemy.position.z).normalize();
            }
        }
        if (currentMapId === 'shifting_maze') {
            const waypoint = mazeWaypoint(enemy, goal);
            if (waypoint) desired.set(waypoint.x - enemy.position.x, 0, waypoint.z - enemy.position.z).normalize();
        }
        if ((typeof terrainSites !== 'undefined' && terrainSites[currentMapId]) ||
            currentMapId === 'roofs' || currentMapId === 'factory' || currentMapId === 'powerplant' ||
            currentMapId === 'city' || currentMapId === 'ruins' || currentMapId === 'skyscraper' || currentMapId === 'forest') {
            const waypoint = terrainSites[currentMapId] ? plantRoute(enemy, goal, siteHeight, siteLayer, siteSolids) :
                currentMapId === 'roofs' ? plantRoute(enemy, goal, roofHeight, roofLayer, roofSolids) :
                currentMapId === 'factory' ? plantRoute(enemy, goal, factoryHeight, factoryLayer, factorySolids) :
                currentMapId === 'powerplant' ? plantRoute(enemy, goal) :
                currentMapId === 'city' ? cityWaypoint(enemy, goal) :
                currentMapId === 'ruins' ? ruinsWaypoint(enemy, goal) :
                currentMapId === 'forest' ? forestWaypoint(enemy, goal) :
                towerStairTarget(enemy, goal);
            if (waypoint) desired.set(waypoint.x - enemy.position.x, 0, waypoint.z - enemy.position.z).normalize();
        }
    }

    function chooseMovement(enemy, decision, currentTime, delta, wallBoxes) {
        const data = initialize(enemy);
        if (data.isMimic && !data.revealed) return new THREE.Vector3();

        const state = decision.aiState;
        const goal = decision.moveGoal;
        const desired = new THREE.Vector3();

        if (state === 'evade' && decision.hazardPos) {
            desired.copy(enemy.position).sub(decision.hazardPos).setY(0);
            if (desired.lengthSq() < 0.001) desired.set(data.strafeSide, 0, 1);
            desired.normalize();
        } else if (!goal) {
            return new THREE.Vector3();
        } else {
            const toward = goal.clone().sub(enemy.position).setY(0);
            const dist = toward.length();
            if (dist < 0.01) return new THREE.Vector3();
            toward.normalize();
            const sideways = new THREE.Vector3(-toward.z, 0, toward.x).multiplyScalar(data.strafeSide);

            if (state === 'patrol' || state === 'investigate' || state === 'cover' || state === 'seek_heal' || state === 'support') {
                desired.copy(toward);
                if (state === 'investigate') desired.addScaledVector(sideways, 0.25);
            } else if (data.isKamikaze) {
                desired.copy(toward);
                if (state === 'flank' && dist > 6) desired.addScaledVector(sideways, 0.55);
            } else if (dist < data.minimumRange) {
                desired.copy(toward).multiplyScalar(-1).addScaledVector(sideways, 0.7);
            } else if (dist > data.maximumRange) {
                const flankStrength = state === 'flank' ? 0.95 : (data.isSniper ? 0.25 : 0.45);
                desired.copy(toward).addScaledVector(sideways, flankStrength);
            } else {
                const rangeError = (dist - data.preferredRange) / Math.max(1, data.preferredRange);
                const flankBias = state === 'flank' ? 1.25 : 1.0;
                desired.copy(sideways).multiplyScalar(flankBias).addScaledVector(toward, THREE.MathUtils.clamp(rangeError, -0.55, 0.55));
            }

            applyMapWaypoints(enemy, goal, dist, desired, data);
        }

        // Separation from other enemies
        const separation = new THREE.Vector3();
        for (const other of enemies) {
            if (other === enemy) continue;
            const offset = enemy.position.clone().sub(other.position).setY(0);
            const gap = offset.length();
            if (gap > 0.001 && gap < 2.4) {
                separation.addScaledVector(offset.normalize(), (2.4 - gap) / 2.4);
            }
        }
        desired.addScaledVector(separation, data.isKamikaze ? 0.45 : 1.15);

        // Steer around armed friendly traps
        for (const trap of enemyTraps) {
            if (trap.userData.faction !== data.faction || trap.userData.age < trap.userData.armTime) continue;
            const offset = enemy.position.clone().sub(trap.position).setY(0);
            const gap = offset.length();
            if (gap > 0.001 && gap < 2.8) {
                desired.addScaledVector(offset.normalize(), (2.8 - gap) * 0.9);
            }
        }

        if (desired.lengthSq() < 0.0001) return new THREE.Vector3();
        desired.normalize();

        const probeDistance = Math.max(0.7, data.speed * delta * 3);
        const turn = data.wallSlideTimer > 0 ? data.wallSlideDir : data.strafeSide;
        const candidates = [
            desired,
            rotateFlatDirection(desired, turn * Math.PI / 5),
            rotateFlatDirection(desired, -turn * Math.PI / 5),
            rotateFlatDirection(desired, turn * Math.PI / 2),
            rotateFlatDirection(desired, -turn * Math.PI / 2),
            rotateFlatDirection(desired, turn * Math.PI * 0.78)
        ];
        const chosen = candidates.find(candidate => !movementIsBlocked(enemy, candidate, probeDistance, wallBoxes));
        if (chosen && chosen !== desired) {
            data.wallSlideDir = turn;
            data.wallSlideTimer = 1.1;
        }
        return chosen || new THREE.Vector3();
    }

    function hasFriendlyInLineOfFire(enemy, targetPos, distToTarget) {
        const d = enemy.userData;
        if (d.isBoss || d.isKamikaze) return false;
        const origin = enemyCenter(enemy);
        const dir = targetPos.clone().sub(origin);
        const len = dir.length();
        if (len < 0.5) return false;
        dir.normalize();
        for (const other of enemies) {
            if (other === enemy || other.userData.faction !== d.faction) continue;
            if (other.userData.buried || (other.userData.isMimic && !other.userData.revealed)) continue;
            const toOther = enemyCenter(other).sub(origin);
            const proj = toOther.dot(dir);
            if (proj > 0.5 && proj < distToTarget - 0.6) {
                const perpSq = toOther.lengthSq() - proj * proj;
                if (perpSq < 0.95 * 0.95) return true;
            }
        }
        return false;
    }

    function getSpeedMultiplier(enemy, decision) {
        const d = enemy.userData;
        let mult = 1;
        if (d.snareTimer > 0) mult *= 0.45;
        if (decision.aiState === 'patrol') mult *= 0.62;
        else if (decision.aiState === 'investigate') mult *= 0.8;
        else if (decision.aiState === 'evade' || decision.aiState === 'cover') mult *= 1.18;
        return mult;
    }

    function updateFacing(enemy, decision, moveDir, delta) {
        const d = enemy.userData;
        if (d.isMimic && !d.revealed) return;
        let lookPoint = decision.target;
        if (!decision.canSee && moveDir && moveDir.lengthSq() > 0.001 &&
            ['patrol', 'cover', 'seek_heal', 'evade', 'support'].includes(decision.aiState)) {
            lookPoint = enemy.position.clone().add(moveDir);
        }
        if (d.isShielded) {
            _shieldLookHelper.position.copy(enemy.position);
            _shieldLookHelper.lookAt(new THREE.Vector3(lookPoint.x, enemy.position.y, lookPoint.z));
            const turnSpeed = d.turnSpeed || 1.4;
            enemy.quaternion.slerp(_shieldLookHelper.quaternion, Math.min(1, turnSpeed * delta));
        } else {
            enemy.lookAt(new THREE.Vector3(lookPoint.x, enemy.position.y, lookPoint.z));
        }
    }

    return {
        initialize,
        notifySound,
        onPlayerDamagedEnemy,
        onEnemyHitByEnemy,
        decide,
        chooseMovement,
        getSpeedMultiplier,
        updateFacing,
        hasFriendlyInLineOfFire,
        updateTraps,
        getTrapTargets,
        hitTrapObject,
        explodeTraps,
        clearTraps,
        get traps() { return enemyTraps; }
    };
})();

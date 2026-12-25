// Procedural first-person viewmodel animation controller for Arena3D.
// Animates weapon recoil, pump/charge cycles, reload with removable mag/shell,
// draw/switch transitions, grenade throw, idle breathing, walk/sprint bob,
// look sway, strafe tilt, crouch/jump/land impulses, aim focus, and hit flinch.
// Zero external asset dependencies; pause-safe (delta-driven) and split-screen safe.
const FirstPersonAnim = (() => {
    const BASE_POS = new THREE.Vector3(0.23, -0.22, -0.55);

    const WEAPON_ANIM_PROFILES = {
        pistol: {
            frontZ: -0.09, frontY: -0.035, backX: 0, backY: -0.105, backZ: 0.03,
            pitch: 0.16, kickZ: 0.075, kickY: 0.018, roll: 0.03, recovery: 18,
            reloadStyle: 'mag', magOffset: [0, -0.13, 0.02], magSize: [0.042, 0.11, 0.06], magColor: 0x262c32,
            aimOffset: [-0.14, 0.045, 0.09], drawTime: 0.28, swayScale: 1.15
        },
        shotgun: {
            frontZ: -0.28, frontY: -0.03, backX: 0, backY: -0.085, backZ: 0.01,
            pitch: 0.21, kickZ: 0.14, kickY: 0.03, roll: 0.055, recovery: 11,
            reloadStyle: 'shell', magOffset: [-0.03, -0.09, -0.12], magSize: [0.028, 0.028, 0.07], magColor: 0xcc2b2b,
            aimOffset: [-0.11, 0.032, 0.07], drawTime: 0.36, swayScale: 0.9, pumpAfterShot: true
        },
        rifle: {
            frontZ: -0.27, frontY: -0.03, backX: 0, backY: -0.095, backZ: -0.01,
            pitch: 0.085, kickZ: 0.068, kickY: 0.012, roll: 0.022, recovery: 19,
            reloadStyle: 'mag', magOffset: [0, -0.11, -0.17], magSize: [0.045, 0.15, 0.075], magColor: 0x2c3238,
            aimOffset: [-0.12, 0.035, 0.085], drawTime: 0.34, swayScale: 0.95
        },
        lmg: {
            frontZ: -0.29, frontY: -0.04, backX: 0, backY: -0.10, backZ: 0.01,
            pitch: 0.075, kickZ: 0.06, kickY: 0.01, roll: 0.032, recovery: 16,
            reloadStyle: 'belt', magOffset: [-0.09, -0.09, -0.15], magSize: [0.11, 0.12, 0.14], magColor: 0x4b533b,
            aimOffset: [-0.09, 0.025, 0.06], drawTime: 0.44, swayScale: 0.72, buzz: true
        },
        sniper: {
            frontZ: -0.30, frontY: -0.03, backX: 0, backY: -0.095, backZ: 0.0,
            pitch: 0.24, kickZ: 0.16, kickY: 0.032, roll: 0.045, recovery: 8.5,
            reloadStyle: 'bolt', magOffset: [0, -0.10, -0.14], magSize: [0.045, 0.11, 0.08], magColor: 0x2c3530,
            aimOffset: [-0.12, 0.03, 0.08], drawTime: 0.42, swayScale: 0.78
        },
        plasma: {
            frontZ: -0.25, frontY: -0.035, backX: 0, backY: -0.10, backZ: 0.02,
            pitch: 0.055, kickZ: 0.052, kickY: 0.008, roll: 0.016, recovery: 20,
            reloadStyle: 'vent', magOffset: [0, -0.07, -0.15], magSize: [0.055, 0.09, 0.09], magColor: 0x22ddee,
            aimOffset: [-0.11, 0.035, 0.08], drawTime: 0.34, swayScale: 0.95
        },
        rocket: {
            frontZ: -0.27, frontY: -0.04, backX: 0, backY: -0.10, backZ: 0.02,
            pitch: 0.22, kickZ: 0.19, kickY: 0.025, roll: 0.04, recovery: 7.5,
            reloadStyle: 'rocket', magOffset: [0, 0.03, -0.45], magSize: [0.085, 0.085, 0.24], magColor: 0xd9481a,
            aimOffset: [-0.08, 0.02, 0.05], drawTime: 0.44, swayScale: 0.7
        },
        designator: {
            frontZ: -0.10, frontY: -0.035, backX: 0, backY: -0.11, backZ: 0.03,
            pitch: 0.04, kickZ: 0.03, kickY: 0.01, roll: 0.01, recovery: 18,
            reloadStyle: 'device', magOffset: [0, -0.08, -0.1], magSize: [0.04, 0.05, 0.05], magColor: 0xff2222,
            aimOffset: [-0.13, 0.04, 0.09], drawTime: 0.28, swayScale: 1.1
        },
        flamethrower: {
            frontZ: -0.26, frontY: -0.045, backX: 0, backY: -0.10, backZ: 0.02,
            pitch: 0.03, kickZ: 0.03, kickY: 0.006, roll: 0.014, recovery: 22,
            reloadStyle: 'vent', magOffset: [-0.08, -0.07, -0.12], magSize: [0.06, 0.12, 0.06], magColor: 0xff6600,
            aimOffset: [-0.08, 0.02, 0.05], drawTime: 0.38, swayScale: 0.78, buzz: true
        },
        plasmagun: {
            frontZ: -0.25, frontY: -0.04, backX: 0, backY: -0.10, backZ: 0.02,
            pitch: 0.065, kickZ: 0.06, kickY: 0.01, roll: 0.02, recovery: 18,
            reloadStyle: 'vent', magOffset: [0, -0.07, -0.14], magSize: [0.06, 0.09, 0.09], magColor: 0xaa33ff,
            aimOffset: [-0.10, 0.03, 0.07], drawTime: 0.36, swayScale: 0.88
        },
        minigun: {
            frontZ: -0.29, frontY: -0.05, backX: 0, backY: -0.10, backZ: 0.02,
            pitch: 0.045, kickZ: 0.045, kickY: 0.008, roll: 0.038, recovery: 20,
            reloadStyle: 'belt', magOffset: [-0.09, -0.09, -0.14], magSize: [0.11, 0.12, 0.13], magColor: 0x7a8088,
            aimOffset: [-0.07, 0.02, 0.04], drawTime: 0.46, swayScale: 0.65, buzz: true
        },
        railgun: {
            frontZ: -0.30, frontY: -0.035, backX: 0, backY: -0.095, backZ: 0.01,
            pitch: 0.20, kickZ: 0.14, kickY: 0.028, roll: 0.035, recovery: 9.5,
            reloadStyle: 'bolt', magOffset: [0, -0.07, -0.18], magSize: [0.055, 0.08, 0.11], magColor: 0x2299ff,
            aimOffset: [-0.11, 0.03, 0.075], drawTime: 0.42, swayScale: 0.8
        }
    };

    const STYLE_PALETTES = {
        Mixamo: { sleeve: 0x2e3b38, cuff: 0x1d2524, skin: 0xd9a066 },
        Exotrooper: { sleeve: 0x3b4858, cuff: 0x1f2833, skin: 0x2b3440 },
        Scout: { sleeve: 0x274d54, cuff: 0x182e33, skin: 0x2f3b44 }
    };

    // Scratch vars for zero-GC updates
    const _v = new THREE.Vector3();

    function getProfile(weapon) {
        if (!weapon) return WEAPON_ANIM_PROFILES.rifle;
        return WEAPON_ANIM_PROFILES[weapon.key]
            || WEAPON_ANIM_PROFILES[weapon.model]
            || WEAPON_ANIM_PROFILES.rifle;
    }

    function getPalette(style) {
        return STYLE_PALETTES[style] || STYLE_PALETTES.Mixamo;
    }

    function wrapAngle(a) {
        while (a > Math.PI) a -= Math.PI * 2;
        while (a < -Math.PI) a += Math.PI * 2;
        return a;
    }

    function smoothstep(edge0, edge1, x) {
        const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
        return t * t * (3 - 2 * t);
    }

    function createState() {
        return {
            bobTime: 0,
            idleTime: 0,
            bobBlend: 0,
            sprintBlend: 0,
            crouchBlend: 0,
            aimBlend: 0,
            reloadBlend: 0,
            airBlend: 0,
            swayX: 0,
            swayY: 0,
            swayRotY: 0,
            swayRotZ: 0,
            strafeRoll: 0,
            strafeX: 0,
            lastYaw: null,
            lastPitch: null,
            recoilPos: 0,
            recoilRot: 0,
            recoilRoll: 0,
            recoilSide: 1,
            shotAge: 99,
            pumpElapsed: 99,
            drawElapsed: 99,
            throwElapsed: 99,
            designatorElapsed: 99,
            landPos: 0,
            landVel: 0,
            damagePulse: 0,
            buzzPhase: 0,
            style: null
        };
    }

    function ensureState(player) {
        if (!player.fpState) player.fpState = createState();
        return player.fpState;
    }

    function resetState(player) {
        const s = createState();
        s.lastYaw = player.yaw ?? 0;
        s.lastPitch = player.pitch ?? 0;
        player.fpState = s;
        if (player.fpRig) {
            player.fpRig.viewmodelPivot.position.set(0, 0, 0);
            player.fpRig.viewmodelPivot.rotation.set(0, 0, 0);
            player.fpRig.weaponRig.position.set(0, 0, 0);
            player.fpRig.weaponRig.rotation.set(0, 0, 0);
            player.fpRig.reloadMag.visible = false;
            player.fpRig.grenadeProp.visible = false;
            const p = player.fpRig.profile;
            player.fpRig.backHand.position.set(p.backX, p.backY, p.backZ);
            player.fpRig.backHand.rotation.set(0.25, 0, 0);
            player.fpRig.frontHand.position.set(0, p.frontY, p.frontZ);
            player.fpRig.frontHand.rotation.set(0, 0, 0);
        }
        player.gunGroup?.position.copy(BASE_POS);
        if (player.gunGroup) player.gunGroup.rotation.set(0, 0, 0);
    }

    function orientAlong(mesh, start, end, offset) {
        const dir = end.clone().sub(start).normalize();
        mesh.position.copy(start).addScaledVector(dir, offset);
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    }

    function buildHands(profile, style) {
        const palette = getPalette(style);
        const skinMat = new THREE.MeshStandardMaterial({ color: palette.skin, roughness: 0.72, metalness: 0.06 });
        const sleeveMat = new THREE.MeshStandardMaterial({ color: palette.sleeve, roughness: 0.85, metalness: 0.05 });
        const cuffMat = new THREE.MeshStandardMaterial({ color: palette.cuff, roughness: 0.65, metalness: 0.2 });
        if (typeof gameSurfaceTextures !== 'undefined' && gameSurfaceTextures?.applyObject) {
            gameSurfaceTextures.applyObject(sleeveMat, 'fabric', 0.14);
        }

        // Right (shooting) hand + forearm angled cleanly down-right toward right shoulder
        const backHand = new THREE.Group();
        backHand.name = 'fpBackHand';
        const backPalm = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.08, 0.06), skinMat);
        backPalm.position.set(0, -0.01, 0.012);
        backHand.add(backPalm);
        const backFingers = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.044, 0.046), skinMat);
        backFingers.position.set(0, 0.02, -0.026);
        backHand.add(backFingers);
        const backThumb = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.044), skinMat);
        backThumb.position.set(0.038, 0.024, -0.008);
        backHand.add(backThumb);

        const rStart = new THREE.Vector3(0.006, -0.03, 0.035);
        const rEnd = new THREE.Vector3(0.16, -0.22, 0.38);
        const backCuff = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.084, 0.048), cuffMat);
        orientAlong(backCuff, rStart, rEnd, 0.032);
        backHand.add(backCuff);
        const backSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.098, 0.38), sleeveMat);
        orientAlong(backSleeve, rStart, rEnd, 0.24);
        backHand.add(backSleeve);
        backHand.position.set(profile.backX, profile.backY, profile.backZ);
        backHand.rotation.set(0.22, 0, 0);

        // Left (supporting) hand + forearm angled cleanly down-left toward left shoulder
        const frontHand = new THREE.Group();
        frontHand.name = 'fpFrontHand';
        const frontPalm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.048, 0.082), skinMat);
        frontPalm.position.set(0, -0.024, 0);
        frontHand.add(frontPalm);
        const frontFingers = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.044, 0.046), skinMat);
        frontFingers.position.set(0, 0.008, -0.04);
        frontFingers.rotation.x = -0.3;
        frontHand.add(frontFingers);

        const lStart = new THREE.Vector3(-0.016, -0.034, 0.032);
        const lEnd = new THREE.Vector3(-0.28, -0.24, 0.42);
        const frontCuff = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.08, 0.048), cuffMat);
        orientAlong(frontCuff, lStart, lEnd, 0.034);
        frontHand.add(frontCuff);
        const frontSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.096, 0.46), sleeveMat);
        orientAlong(frontSleeve, lStart, lEnd, 0.28);
        frontHand.add(frontSleeve);
        frontHand.position.set(0, profile.frontY, profile.frontZ);

        return { backHand, frontHand, sleeveMat, cuffMat, skinMat };
    }

    function buildReloadMag(profile) {
        const [sx, sy, sz] = profile.magSize;
        const mat = new THREE.MeshStandardMaterial({
            color: profile.magColor,
            roughness: 0.45,
            metalness: 0.35
        });
        if (profile.reloadStyle === 'vent') {
            mat.emissive = new THREE.Color(profile.magColor);
            mat.emissiveIntensity = 0.45;
        }
        const geo = profile.reloadStyle === 'shell' || profile.reloadStyle === 'rocket'
            ? new THREE.CylinderGeometry(sx * 0.5, sx * 0.5, sz, 10)
            : new THREE.BoxGeometry(sx, sy, sz);
        if (profile.reloadStyle === 'shell' || profile.reloadStyle === 'rocket') {
            geo.rotateX(Math.PI / 2);
        }
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = 'fpReloadMag';
        mesh.position.fromArray(profile.magOffset);
        mesh.visible = false;
        return mesh;
    }

    function buildGrenadeProp() {
        const group = new THREE.Group();
        group.name = 'fpGrenadeProp';
        const body = new THREE.Mesh(
            new THREE.SphereGeometry(0.042, 10, 8),
            new THREE.MeshStandardMaterial({ color: 0x3b4e32, roughness: 0.72, metalness: 0.25 })
        );
        body.scale.y = 1.25;
        group.add(body);
        const cap = new THREE.Mesh(
            new THREE.CylinderGeometry(0.016, 0.018, 0.024, 8),
            new THREE.MeshStandardMaterial({ color: 0x8b959e, roughness: 0.4, metalness: 0.7 })
        );
        cap.position.y = 0.056;
        group.add(cap);
        group.position.set(0, 0.042, -0.015);
        group.visible = false;
        return group;
    }

    function buildRig(player, weapon, assembleWeaponFn) {
        const profile = getProfile(weapon);
        const style = typeof playerStyle !== 'undefined' ? playerStyle : 'Mixamo';
        const state = ensureState(player);
        state.style = style;

        const gunGroup = player.gunGroup;
        gunGroup.position.copy(BASE_POS);
        gunGroup.rotation.set(0, 0, 0);

        const viewmodelPivot = new THREE.Group();
        viewmodelPivot.name = 'fpViewmodelPivot';
        gunGroup.add(viewmodelPivot);

        const weaponRig = new THREE.Group();
        weaponRig.name = 'fpWeaponRig';
        viewmodelPivot.add(weaponRig);

        const muzzleOffset = assembleWeaponFn(weaponRig, weapon);
        const flashMat = new THREE.MeshBasicMaterial({ color: 0xffaa00, transparent: true, opacity: 0 });
        const flash = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), flashMat);
        flash.name = 'muzzleFlash';
        flash.position.copy(muzzleOffset);
        weaponRig.add(flash);

        const flashPlane = new THREE.Mesh(
            new THREE.PlaneGeometry(0.12, 0.12),
            new THREE.MeshBasicMaterial({ color: 0xffff88, transparent: true, opacity: 0, side: THREE.DoubleSide })
        );
        flashPlane.name = 'muzzlePlane';
        flashPlane.position.copy(muzzleOffset);
        flashPlane.position.z -= 0.02;
        weaponRig.add(flashPlane);

        const reloadMag = buildReloadMag(profile);
        weaponRig.add(reloadMag);

        const { backHand, frontHand, sleeveMat, cuffMat, skinMat } = buildHands(profile, style);
        viewmodelPivot.add(backHand);
        viewmodelPivot.add(frontHand);

        const grenadeProp = buildGrenadeProp();
        frontHand.add(grenadeProp);

        const layer = player.isSecond ? 2 : 1;
        gunGroup.traverse(part => part.layers.set(layer));

        player.fpRig = {
            profile,
            viewmodelPivot,
            weaponRig,
            backHand,
            frontHand,
            reloadMag,
            grenadeProp,
            sleeveMat,
            cuffMat,
            skinMat,
            baseMagPos: new THREE.Vector3().fromArray(profile.magOffset),
            baseFrontPos: new THREE.Vector3(0, profile.frontY, profile.frontZ),
            baseBackPos: new THREE.Vector3(profile.backX, profile.backY, profile.backZ)
        };
        return muzzleOffset;
    }

    function syncStylePalette(rig, state, style) {
        if (!rig || !style || state.style === style) return;
        state.style = style;
        const p = getPalette(style);
        rig.sleeveMat.color.setHex(p.sleeve);
        rig.cuffMat.color.setHex(p.cuff);
        rig.skinMat.color.setHex(p.skin);
    }

    function triggerEvent(player, kind, strength = 1) {
        const s = ensureState(player);
        const rig = player.fpRig;
        const profile = rig?.profile || WEAPON_ANIM_PROFILES.rifle;
        switch (kind) {
            case 'shot':
                s.recoilPos = Math.min(1.6, s.recoilPos + strength);
                s.recoilRot = Math.min(1.5, s.recoilRot + strength);
                s.recoilSide = -s.recoilSide;
                s.recoilRoll = s.recoilSide * (0.45 + 0.35 * Math.random()) * strength;
                s.shotAge = 0;
                if (profile.pumpAfterShot) s.pumpElapsed = 0;
                player.recoil = Math.max(player.recoil || 0, profile.pitch * 0.55);
                break;
            case 'draw':
                s.drawElapsed = 0;
                s.pumpElapsed = 99;
                s.throwElapsed = 99;
                s.designatorElapsed = 99;
                s.recoilPos = 0;
                s.recoilRot = 0;
                s.recoilRoll = 0;
                s.shotAge = 99;
                break;
            case 'throw':
                s.throwElapsed = 0;
                break;
            case 'designator':
                s.designatorElapsed = 0;
                break;
            case 'land':
                s.landVel -= Math.min(1.2, strength) * 1.15;
                break;
            case 'damage':
                s.damagePulse = Math.min(1, s.damagePulse + Math.min(1, strength));
                break;
        }
    }

    function getMuzzleWorld(player, out = new THREE.Vector3()) {
        const target = player.fpRig?.weaponRig || player.gunGroup;
        if (!target || !player.muzzleOffset) return out;
        target.updateWorldMatrix(true, false);
        return target.localToWorld(out.copy(player.muzzleOffset));
    }

    function applyReloadPose(rig, p, outWPos, outWRot, outFPos, outFRot) {
        const profile = rig.profile;
        const style = profile.reloadStyle;
        const mag = rig.reloadMag;
        const baseM = rig.baseMagPos;

        // Overall weapon lift/tilt envelope during reload
        const env = smoothstep(0.0, 0.16, p) * (1 - smoothstep(0.84, 1.0, p));

        if (style === 'shell') {
            // Shotgun: cant up & right, insert two shells rhythmically, then rack pump
            outWPos.x -= 0.04 * env;
            outWPos.y += 0.04 * env;
            outWPos.z += 0.05 * env;
            outWRot.x += 0.28 * env;
            outWRot.y += 0.24 * env;
            outWRot.z += -0.45 * env;

            const shell1 = p > 0.16 && p < 0.48;
            const shell2 = p > 0.48 && p < 0.78;
            const active = shell1 || shell2;
            const sp = shell1 ? (p - 0.16) / 0.32 : shell2 ? (p - 0.48) / 0.30 : 0;

            if (active) {
                const lift = Math.sin(sp * Math.PI);
                outFPos.set(-0.08 + 0.07 * lift, -0.18 + 0.13 * lift, -0.05 - 0.06 * lift);
                outFRot.set(0.45 * lift, 0.25, 0.35);
                mag.visible = true;
                mag.position.set(baseM.x - 0.03 * (1 - lift), baseM.y - 0.11 * (1 - lift), baseM.z + 0.05 * (1 - lift));
                mag.rotation.set(0, 0, 0);
            } else if (p >= 0.78 && p < 0.96) {
                const rack = Math.sin(((p - 0.78) / 0.18) * Math.PI);
                outFPos.z += 0.13 * rack;
                outWPos.z += 0.025 * rack;
                mag.visible = false;
            } else {
                const reach = smoothstep(0.0, 0.16, p);
                outFPos.y -= 0.10 * reach;
                outFPos.z += 0.08 * reach;
                mag.visible = false;
            }
            return;
        }

        if (style === 'rocket') {
            outWPos.y -= 0.06 * env;
            outWPos.z += 0.09 * env;
            outWRot.x += -0.34 * env;
            outWRot.z += -0.22 * env;

            const load = smoothstep(0.20, 0.65, p);
            const drop = 1 - smoothstep(0.65, 0.85, p);
            if (p > 0.12 && p < 0.72) {
                mag.visible = true;
                const push = Math.sin(load * Math.PI * 0.5);
                mag.position.set(baseM.x, baseM.y + 0.06 * (1 - push), baseM.z - 0.28 * (1 - push));
                mag.rotation.set(0.15 * (1 - push), 0, 0);
                outFPos.set(-0.04, -0.02 + 0.05 * push, -0.45 + 0.16 * push);
                outFRot.set(0.15, -0.15, 0.3);
            } else {
                mag.visible = false;
                outFPos.y -= 0.05 * drop;
            }
            return;
        }

        // Standard mag / bolt / belt / vent / device reload choreography
        outWPos.x += -0.045 * env;
        outWPos.y += 0.03 * env;
        outWPos.z += 0.045 * env;
        outWRot.x += (style === 'vent' ? 0.16 : 0.26) * env;
        outWRot.y += 0.28 * env;
        outWRot.z += (style === 'belt' ? 0.32 : -0.38) * env;

        if (p < 0.22) {
            // Reach to magazine well (tracked in weaponRig tilted space)
            const t = smoothstep(0.0, 0.22, p);
            _v.copy(baseM).applyEuler(outWRot).add(outWPos);
            outFPos.lerp(_v, t);
            outFRot.z += 0.28 * t;
            mag.visible = false;
        } else if (p < 0.50) {
            // Pull magazine down and away — hand stays locked to mag position
            const t = smoothstep(0.22, 0.50, p);
            mag.visible = true;
            mag.position.set(baseM.x - 0.025 * t, baseM.y - 0.16 * t, baseM.z + 0.04 * t);
            mag.rotation.set(-0.24 * t, 0, -0.18 * t);
            outFPos.copy(mag.position).applyEuler(outWRot).add(outWPos);
            outFPos.y -= 0.02;
            outFRot.set(0.22 * t, 0.08 * t, 0.26);
        } else if (p < 0.74) {
            // Bring fresh magazine up & seat it with a crisp tap
            const t = smoothstep(0.50, 0.70, p);
            const tap = p >= 0.68 ? Math.sin(((p - 0.68) / 0.06) * Math.PI) : 0;
            mag.visible = p < 0.71;
            mag.position.set(baseM.x - 0.025 * (1 - t), baseM.y - 0.16 * (1 - t) + 0.015 * tap, baseM.z + 0.04 * (1 - t));
            mag.rotation.set(-0.24 * (1 - t), 0, -0.18 * (1 - t));
            outFPos.copy(mag.position).applyEuler(outWRot).add(outWPos);
            outFPos.y -= 0.02;
            outFRot.set(0.22 * (1 - t), 0, 0.24);
            outWPos.y += 0.022 * tap;
            outWRot.x += 0.045 * tap;
        } else {
            // Charge bolt / rack slide / vent energy, then return to foregrip
            mag.visible = false;
            const t = (p - 0.74) / 0.26;
            const reachBolt = smoothstep(0.0, 0.26, t);
            const pull = Math.sin(smoothstep(0.22, 0.54, t) * Math.PI * (1 - smoothstep(0.56, 0.85, t)));
            const back = smoothstep(0.62, 1.0, t);
            _v.copy(baseM).applyEuler(outWRot).add(outWPos);
            const bx = THREE.MathUtils.lerp(_v.x, -0.045, reachBolt);
            const by = THREE.MathUtils.lerp(_v.y, 0.02, reachBolt);
            const bz = THREE.MathUtils.lerp(_v.z, profile.frontZ * 0.45 + 0.11 * pull, reachBolt);
            outFPos.set(
                THREE.MathUtils.lerp(bx, 0, back),
                THREE.MathUtils.lerp(by, profile.frontY, back),
                THREE.MathUtils.lerp(bz, profile.frontZ, back)
            );
            outFRot.z = THREE.MathUtils.lerp(THREE.MathUtils.lerp(0.24, 0.2, reachBolt), 0, back);
            outWPos.z += 0.032 * pull;
            outWRot.z += -0.08 * pull;
        }
    }

    function update(player, delta, context = {}) {
        const rig = player.fpRig;
        if (!rig || !player.gunGroup) return;
        const dt = Math.min(Math.max(delta || 0, 0), 0.1);
        const s = ensureState(player);
        const profile = rig.profile;

        syncStylePalette(rig, s, context.style || (typeof playerStyle !== 'undefined' ? playerStyle : 'Mixamo'));

        // Reset temporary effects cleanly while in traversal or sniper scope
        if (context.traversal || context.scopeActive) {
            s.lastYaw = player.yaw ?? 0;
            s.lastPitch = player.pitch ?? 0;
            rig.reloadMag.visible = false;
            rig.grenadeProp.visible = false;
            return;
        }

        // Advance timers (purely delta-driven so pause freezes everything)
        s.idleTime += dt;
        s.shotAge = Math.min(99, s.shotAge + dt);
        s.pumpElapsed = Math.min(99, s.pumpElapsed + dt);
        s.drawElapsed = Math.min(99, s.drawElapsed + dt);
        s.throwElapsed = Math.min(99, s.throwElapsed + dt);
        s.designatorElapsed = Math.min(99, s.designatorElapsed + dt);
        s.damagePulse = Math.max(0, s.damagePulse - dt * 3.8);

        // Look sway from camera rotation delta
        const yaw = player.yaw ?? 0;
        const pitch = player.pitch ?? 0;
        if (s.lastYaw === null || s.lastPitch === null) {
            s.lastYaw = yaw;
            s.lastPitch = pitch;
        }
        const dYaw = THREE.MathUtils.clamp(wrapAngle(yaw - s.lastYaw), -0.18, 0.18);
        const dPitch = THREE.MathUtils.clamp(pitch - s.lastPitch, -0.18, 0.18);
        s.lastYaw = yaw;
        s.lastPitch = pitch;

        const aimSup = 1 - s.aimBlend * 0.65;
        const swayS = profile.swayScale * aimSup;
        const swayLerp = 1 - Math.exp(-dt * 12);
        s.swayX = THREE.MathUtils.lerp(s.swayX, THREE.MathUtils.clamp(dYaw * 0.65, -0.055, 0.055) * swayS, swayLerp);
        s.swayY = THREE.MathUtils.lerp(s.swayY, THREE.MathUtils.clamp(-dPitch * 0.6, -0.045, 0.045) * swayS, swayLerp);
        s.swayRotY = THREE.MathUtils.lerp(s.swayRotY, THREE.MathUtils.clamp(dYaw * 1.4, -0.12, 0.12) * swayS, swayLerp);
        s.swayRotZ = THREE.MathUtils.lerp(s.swayRotZ, THREE.MathUtils.clamp(-dYaw * 0.9, -0.08, 0.08) * swayS, swayLerp);

        // Smooth locomotion state blends
        const speed = context.movingSpeed || 0;
        const maxSpeed = Math.max(1, context.maxSpeed || player.speed || 8);
        const speedRatio = THREE.MathUtils.clamp(speed / maxSpeed, 0, 1.6);
        const grounded = context.grounded !== false;
        const moving = grounded && speedRatio > 0.08;
        const reloading = Boolean(context.reloading);
        const sprinting = Boolean(context.sprinting && moving && !reloading && s.shotAge > 0.2 && !context.aiming);
        const aiming = Boolean(context.aiming && !reloading && !sprinting && s.throwElapsed > 0.6);

        const blendFast = 1 - Math.exp(-dt * 12);
        const blendMed = 1 - Math.exp(-dt * 9);
        s.bobBlend = THREE.MathUtils.lerp(s.bobBlend, moving ? Math.min(1.25, speedRatio) : 0, blendMed);
        s.sprintBlend = THREE.MathUtils.lerp(s.sprintBlend, sprinting ? 1 : 0, blendMed);
        s.crouchBlend = THREE.MathUtils.lerp(s.crouchBlend, context.crouching ? 1 : 0, blendFast);
        s.aimBlend = THREE.MathUtils.lerp(s.aimBlend, aiming ? 1 : 0, blendFast);
        s.reloadBlend = THREE.MathUtils.lerp(s.reloadBlend, reloading ? 1 : 0, blendFast);
        s.airBlend = THREE.MathUtils.lerp(s.airBlend, grounded ? 0 : 1, blendMed);

        const strafeIn = THREE.MathUtils.clamp(context.strafeInput || 0, -1, 1);
        s.strafeRoll = THREE.MathUtils.lerp(s.strafeRoll, -strafeIn * 0.048 * aimSup, blendMed);
        s.strafeX = THREE.MathUtils.lerp(s.strafeX, -strafeIn * 0.018 * aimSup, blendMed);

        // Advance walk bob phase proportionally to speed
        if (moving) {
            s.bobTime += dt * (sprinting ? 12.2 : 8.6) * Math.max(0.6, Math.min(1.3, speedRatio));
        } else {
            s.bobTime += dt * 1.4;
        }

        // Landing spring damper
        const springK = 140;
        const damping = 16;
        const force = -springK * s.landPos - damping * s.landVel;
        s.landVel += force * dt;
        s.landPos = THREE.MathUtils.clamp(s.landPos + s.landVel * dt, -0.1, 0.06);
        if (Math.abs(s.landPos) < 0.0005 && Math.abs(s.landVel) < 0.002) {
            s.landPos = 0;
            s.landVel = 0;
        }

        // Recoil decay (per-weapon recovery rate)
        const recDecay = Math.exp(-dt * profile.recovery);
        s.recoilPos *= recDecay;
        s.recoilRot *= Math.exp(-dt * (profile.recovery * 0.85));
        s.recoilRoll *= recDecay;
        if (s.recoilPos < 0.001) s.recoilPos = 0;
        if (s.recoilRot < 0.001) s.recoilRot = 0;
        if (Math.abs(s.recoilRoll) < 0.001) s.recoilRoll = 0;
        player.recoil = s.recoilRot * profile.pitch * 0.55;

        // 1) ViewmodelPivot: idle breath + walk/sprint bob + sway + crouch + jump/land + aim + sprint cant + hit flinch
        const breathY = Math.sin(s.idleTime * 1.8) * 0.0045 * aimSup;
        const breathX = Math.cos(s.idleTime * 0.9) * 0.0022 * aimSup;
        const bobAmp = (sprinting ? 1.45 : 1.0) * s.bobBlend * aimSup;
        const bobX = Math.cos(s.bobTime) * 0.015 * bobAmp;
        const bobY = -Math.abs(Math.sin(s.bobTime)) * 0.018 * bobAmp;
        const bobRoll = Math.sin(s.bobTime) * 0.016 * bobAmp;

        const velY = THREE.MathUtils.clamp((player.velocity?.y || 0) * 0.006, -0.045, 0.045) * s.airBlend;
        const flinch = Math.sin(Math.min(1, s.damagePulse) * Math.PI * 0.5);

        const pivotPos = rig.viewmodelPivot.position;
        const pivotRot = rig.viewmodelPivot.rotation;
        pivotPos.set(
            breathX + bobX + s.swayX + s.strafeX - 0.04 * s.sprintBlend - 0.022 * s.crouchBlend + profile.aimOffset[0] * s.aimBlend - 0.028 * flinch,
            breathY + bobY + s.swayY + s.landPos - velY - 0.058 * s.sprintBlend - 0.025 * s.crouchBlend + profile.aimOffset[1] * s.aimBlend - 0.03 * flinch,
            0.035 * s.sprintBlend + profile.aimOffset[2] * s.aimBlend + 0.02 * flinch
        );
        pivotRot.set(
            -0.21 * s.sprintBlend - 0.06 * flinch + s.landPos * 0.9,
            s.swayRotY + 0.34 * s.sprintBlend,
            s.swayRotZ + s.strafeRoll + bobRoll + 0.14 * s.sprintBlend + 0.055 * s.crouchBlend + 0.08 * flinch
        );

        // 2) WeaponRig + Hands local transforms (defaults)
        const wPos = rig.weaponRig.position;
        const wRot = rig.weaponRig.rotation;
        const fPos = rig.frontHand.position;
        const fRot = rig.frontHand.rotation;
        const bPos = rig.backHand.position;
        const bRot = rig.backHand.rotation;

        wPos.set(0, 0, 0);
        wRot.set(0, 0, 0);
        fPos.copy(rig.baseFrontPos);
        fRot.set(0, 0, 0);
        bPos.copy(rig.baseBackPos);
        bRot.set(0.25, 0, 0);

        // Recoil kick (physically correct: +Z back, +X muzzle climb)
        const kickZ = s.recoilPos * profile.kickZ;
        const kickY = s.recoilPos * profile.kickY;
        const kickPitch = s.recoilRot * profile.pitch;
        const kickRoll = s.recoilRoll * profile.roll;
        wPos.z += kickZ;
        wPos.y += kickY;
        wRot.x += kickPitch;
        wRot.z += kickRoll;
        // Right hand shares partial recoil impulse for tactile grip
        bPos.z += kickZ * 0.58;
        bPos.y += kickY * 0.5;
        bRot.x += kickPitch * 0.45;
        // Heavy weapons buzz slightly during sustained fire
        if (profile.buzz && s.shotAge < 0.13) {
            s.buzzPhase += dt * 75;
            wPos.x += Math.sin(s.buzzPhase) * 0.005;
            wPos.y += Math.cos(s.buzzPhase * 1.3) * 0.004;
            wRot.z += Math.sin(s.buzzPhase * 0.8) * 0.015;
        }

        // Shotgun pump cycle on left hand
        if (profile.pumpAfterShot && s.pumpElapsed < 0.44 && !reloading) {
            const pt = s.pumpElapsed / 0.44;
            if (pt > 0.18) {
                const cycle = Math.sin(((pt - 0.18) / 0.82) * Math.PI);
                fPos.z += 0.13 * cycle;
                wRot.z += -0.06 * cycle;
                wPos.z += 0.02 * cycle;
            }
        }

        // Reload choreography (driven by exact reloadProgress so perk & pause work!)
        if (reloading) {
            const rp = THREE.MathUtils.clamp(context.reloadProgress || 0, 0, 1);
            applyReloadPose(rig, rp, wPos, wRot, fPos, fRot);
            // Back hand subtly follows weapon grip shift during reload
            bPos.x += wPos.x * 0.45;
            bPos.y += wPos.y * 0.45;
            bPos.z += wPos.z * 0.45;
            bRot.x += wRot.x * 0.35;
        } else {
            rig.reloadMag.visible = false;
        }

        // Grenade throw arc (overrides frontHand & lowers weapon)
        if (s.throwElapsed < 0.65) {
            const gt = s.throwElapsed / 0.65;
            const dip = smoothstep(0.0, 0.18, gt) * (1 - smoothstep(0.72, 1.0, gt));
            wPos.x += 0.11 * dip;
            wPos.y -= 0.19 * dip;
            wRot.x -= 0.38 * dip;
            wRot.z -= 0.25 * dip;
            bPos.x += 0.11 * dip;
            bPos.y -= 0.19 * dip;

            if (gt < 0.32) {
                const prep = smoothstep(0.0, 0.32, gt);
                rig.grenadeProp.visible = gt > 0.08;
                fPos.set(
                    THREE.MathUtils.lerp(rig.baseFrontPos.x, -0.14, prep),
                    THREE.MathUtils.lerp(rig.baseFrontPos.y, 0.13, prep),
                    THREE.MathUtils.lerp(rig.baseFrontPos.z, 0.08, prep)
                );
                fRot.set(0.4 * prep, 0.2 * prep, -0.25 * prep);
            } else if (gt < 0.48) {
                const toss = smoothstep(0.32, 0.48, gt);
                rig.grenadeProp.visible = gt < 0.39;
                fPos.set(
                    THREE.MathUtils.lerp(-0.14, -0.02, toss),
                    THREE.MathUtils.lerp(0.13, 0.08, toss),
                    THREE.MathUtils.lerp(0.08, -0.34, toss)
                );
                fRot.set(THREE.MathUtils.lerp(0.4, -0.55, toss), 0.1, 0);
            } else {
                const ret = smoothstep(0.48, 1.0, gt);
                rig.grenadeProp.visible = false;
                fPos.set(
                    THREE.MathUtils.lerp(-0.02, rig.baseFrontPos.x, ret),
                    THREE.MathUtils.lerp(0.08, rig.baseFrontPos.y, ret),
                    THREE.MathUtils.lerp(-0.34, rig.baseFrontPos.z, ret)
                );
                fRot.set(THREE.MathUtils.lerp(-0.55, 0, ret), 0, 0);
            }
        } else {
            rig.grenadeProp.visible = false;
        }

        // Designator activation raise & tap
        if (s.designatorElapsed < 0.45 && !reloading) {
            const dtPhase = Math.sin((s.designatorElapsed / 0.45) * Math.PI);
            wPos.x -= 0.07 * dtPhase;
            wPos.y += 0.055 * dtPhase;
            wRot.x += 0.08 * dtPhase;
            fPos.y += 0.075 * dtPhase;
            fPos.z += 0.04 * dtPhase;
        }

        // Draw / switch weapon sweep-in
        if (s.drawElapsed < profile.drawTime) {
            const raw = s.drawElapsed / profile.drawTime;
            // Smooth ease-out with subtle overshoot settle
            const inv = 1 - raw;
            const drop = inv * inv * inv;
            wPos.y -= 0.30 * drop;
            wPos.z += 0.08 * drop;
            wRot.x -= 0.62 * drop;
            wRot.z -= 0.34 * drop;
            bPos.y -= 0.30 * drop;
            bRot.x -= 0.4 * drop;
            fPos.y -= 0.32 * drop;
            fRot.x -= 0.4 * drop;
        }
    }

    return {
        WEAPON_ANIM_PROFILES,
        buildRig,
        resetState,
        triggerEvent,
        update,
        getMuzzleWorld,
        BASE_POS
    };
})();

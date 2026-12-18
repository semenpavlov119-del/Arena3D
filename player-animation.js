// Procedural humanoid IK posing, weapon attachment, and clip playback for player_model.glb.
const _ikMatA = new THREE.Matrix4();
const _ikMatB = new THREE.Matrix4();
const _ikMatC = new THREE.Matrix4();
const _ikVecX = new THREE.Vector3();
const _ikVecY = new THREE.Vector3();
const _ikVecZ = new THREE.Vector3();
const _ikQuatA = new THREE.Quaternion();
const _ikQuatB = new THREE.Quaternion();
const _ikQuatChest = new THREE.Quaternion();

function makeOrthoBasis(xDir, zHint) {
    _ikVecX.copy(xDir).normalize();
    _ikVecZ.copy(zHint).addScaledVector(_ikVecX, -zHint.dot(_ikVecX));
    if (_ikVecZ.lengthSq() < 1e-6) {
        _ikVecZ.set(0, 0, 1);
        if (Math.abs(_ikVecX.z) > 0.9) _ikVecZ.set(0, 1, 0);
        _ikVecZ.addScaledVector(_ikVecX, -_ikVecZ.dot(_ikVecX));
    }
    _ikVecZ.normalize();
    _ikVecY.crossVectors(_ikVecZ, _ikVecX).normalize();
    return new THREE.Matrix4().makeBasis(_ikVecX, _ikVecY, _ikVecZ);
}

function getArmRestData(landmarks, side) {
    const s = side === 'L' ? 1 : -1;
    const sh = new THREE.Vector3(s * landmarks.shoulderX, landmarks.shoulderY, landmarks.shoulderZ);
    const el = new THREE.Vector3(s * landmarks.elbowX, landmarks.elbowY, landmarks.elbowZ);
    const wr = new THREE.Vector3(s * landmarks.wristX, landmarks.wristY, landmarks.wristZ);
    const tip = new THREE.Vector3(s * landmarks.handTipX, landmarks.handTipY, landmarks.handTipZ);
    const zUp = new THREE.Vector3(0, 0, 1);
    const upperRest = makeOrthoBasis(el.clone().sub(sh), zUp);
    const foreRest = makeOrthoBasis(wr.clone().sub(el), zUp);
    const handRest = makeOrthoBasis(tip.clone().sub(wr), zUp);
    return {
        sh, el, wr, tip,
        upperLen: sh.distanceTo(el),
        foreLen: el.distanceTo(wr),
        palmOffset: tip.clone().sub(wr).multiplyScalar(0.42),
        upperRest,
        upperRestInv: upperRest.clone().transpose(),
        foreRest,
        foreRestInv: foreRest.clone().transpose(),
        handRest,
        handRestInv: handRest.clone().transpose()
    };
}

// Target combat-ready hand frame in chest-local space:
// Right hand: fingers wrap inward/forward around pistol grip, thumb along top receiver.
const RIGHT_HAND_TARGET = makeOrthoBasis(new THREE.Vector3(-0.72, -0.45, 0.53), new THREE.Vector3(0.15, 0.45, 0.88));
const RIGHT_HAND_TARGET_INV = RIGHT_HAND_TARGET.clone().transpose();
// Left hand: cradles underneath fore-end/handguard toward -X with thumb forward (+Z).
const LEFT_HAND_TARGET = makeOrthoBasis(new THREE.Vector3(-0.86, 0.34, 0.38), new THREE.Vector3(0.05, 0.35, 0.94));

function solveArmIK(bones, rest, targetWrist, poleHint, targetHandBasis, chestWorldQuat, outPose) {
    const shLocal = bones.arm.position;
    // Express shoulder in chest space (parent of arm is chest).
    const delta = _ikVecX.copy(targetWrist).sub(shLocal);
    const maxReach = (rest.upperLen + rest.foreLen) * 0.992;
    const minReach = Math.abs(rest.upperLen - rest.foreLen) + 0.015;
    const dist = THREE.MathUtils.clamp(delta.length(), minReach, maxReach);
    const dir = delta.clone().normalize();

    const cosA = THREE.MathUtils.clamp(
        (rest.upperLen * rest.upperLen + dist * dist - rest.foreLen * rest.foreLen) / (2 * rest.upperLen * dist),
        -1, 1
    );
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));

    const bendDir = poleHint.clone().addScaledVector(dir, -poleHint.dot(dir));
    if (bendDir.lengthSq() < 1e-6) bendDir.set(0, -1, 0);
    bendDir.normalize();

    const elbowTarget = shLocal.clone()
        .addScaledVector(dir, rest.upperLen * cosA)
        .addScaledVector(bendDir, rest.upperLen * sinA);

    const upperDir = elbowTarget.clone().sub(shLocal).normalize();
    const foreDir = targetWrist.clone().sub(elbowTarget).normalize();
    const poleZ = new THREE.Vector3().crossVectors(upperDir, bendDir).normalize();

    // Rotate upper arm from rest basis into chest-space target basis.
    const upperTargetMat = makeOrthoBasis(upperDir, poleZ.lengthSq() > 0.01 ? poleZ : new THREE.Vector3(0, 0, 1));
    _ikMatA.multiplyMatrices(upperTargetMat, rest.upperRestInv);
    outPose.arm.setFromRotationMatrix(_ikMatA);

    // Forearm relative to upper arm.
    const foreTargetMat = makeOrthoBasis(foreDir, poleZ.lengthSq() > 0.01 ? poleZ : new THREE.Vector3(0, 0, 1));
    _ikMatB.multiplyMatrices(foreTargetMat, rest.foreRestInv);
    _ikQuatA.setFromRotationMatrix(_ikMatB);
    outPose.fore.copy(outPose.arm).invert().multiply(_ikQuatA);

    // Hand relative to forearm, counter-rotating chest yaw so weapon stays aimed forward.
    _ikQuatChest.copy(chestWorldQuat).multiply(outPose.arm).multiply(outPose.fore);
    _ikMatC.multiplyMatrices(targetHandBasis, rest.handRestInv);
    _ikQuatB.setFromRotationMatrix(_ikMatC);
    outPose.hand.copy(_ikQuatChest).invert().multiply(_ikQuatB);
}

function ensureRigPoseData(model) {
    if (model.userData.poseHelper) return model.userData.poseHelper;
    const lm = model.userData.landmarks;
    if (!lm) return null;
    const helper = {
        armR: getArmRestData(lm, 'R'),
        armL: getArmRestData(lm, 'L'),
        hipsBasePos: model.userData.bones.hips.position.clone()
    };
    model.userData.poseHelper = helper;
    return helper;
}

function createEmptyPose() {
    const q = () => new THREE.Quaternion();
    return {
        hipsPos: new THREE.Vector3(),
        hips: q(), spine: q(), chest: q(), head: q(),
        armR: q(), foreR: q(), handR: q(),
        armL: q(), foreL: q(), handL: q(),
        thighR: q(), shinR: q(), footR: q(),
        thighL: q(), shinL: q(), footL: q()
    };
}

function setEulerQuat(q, x, y, z) {
    return q.setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
}

function getWeaponGripStyle(player) {
    const wp = typeof weapons !== 'undefined' ? weapons[player?.weaponIndex ?? 0] : null;
    const key = wp?.key || 'rifle';
    const isOneHandCompact = key === 'pistol' || key === 'designator';
    return { key, isOneHandCompact };
}

function computeTargetPose(model, state, t, duration, weaponStyle, outPose) {
    const helper = ensureRigPoseData(model);
    if (!helper) return;
    const phase = (t / Math.max(0.01, duration)) * Math.PI * 2;
    const arc = Math.sin(Math.PI * Math.min(1, t / Math.max(0.01, duration)));

    outPose.hipsPos.copy(helper.hipsBasePos);
    outPose.hips.identity();
    outPose.spine.identity();
    outPose.chest.identity();
    outPose.head.identity();
    outPose.thighR.identity(); outPose.shinR.identity(); outPose.footR.identity();
    outPose.thighL.identity(); outPose.shinL.identity(); outPose.footL.identity();

    // Default combat-ready torso & weapon-ready wrist targets (in chest-local space).
    let chestYaw = 0.18;
    let chestPitch = 0.04;
    let spinePitch = 0.03;
    let wristR = new THREE.Vector3(-0.14, -0.025, 0.26);
    let wristL = weaponStyle.isOneHandCompact
        ? new THREE.Vector3(-0.11, -0.06, 0.24)
        : new THREE.Vector3(-0.11, -0.035, 0.43);
    let poleR = new THREE.Vector3(-0.42, -0.82, -0.25);
    let poleL = new THREE.Vector3(0.45, -0.80, -0.15);
    let handRMat = RIGHT_HAND_TARGET;
    let handLMat = LEFT_HAND_TARGET;
    let useArmIK = true;

    if (state === 'idle') {
        const sway = Math.sin(phase);
        spinePitch = 0.02 + 0.012 * sway;
        setEulerQuat(outPose.head, 0.02 * sway, -chestYaw + 0.02 * Math.cos(phase), 0);
        wristR.y += 0.008 * sway;
        wristL.y += 0.008 * sway;
    } else if (state === 'walk' || state === 'run') {
        const isRun = state === 'run';
        const amp = isRun ? 0.68 : 0.44;
        const stride = Math.sin(phase);
        const bob = Math.abs(Math.sin(phase)) * (isRun ? 0.045 : 0.022);
        outPose.hipsPos.y -= bob;
        setEulerQuat(outPose.hips, 0, -0.06 * stride, 0);
        spinePitch = isRun ? 0.16 : 0.08;
        chestPitch = isRun ? 0.12 : 0.06;
        chestYaw = 0.14 + 0.06 * stride;
        setEulerQuat(outPose.head, -(spinePitch + chestPitch) * 0.7, -chestYaw * 0.85, 0);

        // Striding legs (note: positive X rotation swings leg forward toward +Z? Check: +X cross +Y = +Z, wait: -X rotates -Y toward +Z!).
        // In Three.js right-handed coords, rotating a downward vector (0, -1, 0) around +X by angle -theta moves it toward +Z!
        const rSwing = -stride * amp;
        const lSwing = stride * amp;
        const rKnee = Math.max(0, -rSwing) * (isRun ? 1.25 : 0.95) + (isRun ? 0.18 : 0.08);
        const lKnee = Math.max(0, -lSwing) * (isRun ? 1.25 : 0.95) + (isRun ? 0.18 : 0.08);
        setEulerQuat(outPose.thighR, rSwing, 0, 0);
        setEulerQuat(outPose.shinR, rKnee, 0, 0);
        setEulerQuat(outPose.footR, -(rSwing + rKnee) * 0.45, 0, 0);
        setEulerQuat(outPose.thighL, lSwing, 0, 0);
        setEulerQuat(outPose.shinL, lKnee, 0, 0);
        setEulerQuat(outPose.footL, -(lSwing + lKnee) * 0.45, 0, 0);

        const gunBob = Math.sin(phase * 2) * (isRun ? 0.022 : 0.01);
        wristR.y += gunBob;
        wristL.y += gunBob;
        if (isRun) {
            wristR.z -= 0.03;
            wristL.z -= 0.03;
        }
    } else if (state === 'crouch') {
        outPose.hipsPos.y -= 0.19;
        spinePitch = 0.14;
        chestPitch = 0.12;
        setEulerQuat(outPose.head, -0.22, -chestYaw, 0);
        setEulerQuat(outPose.thighR, -0.92, -0.10, -0.05);
        setEulerQuat(outPose.shinR, 1.50, 0, 0);
        setEulerQuat(outPose.footR, -0.58, 0, 0);
        setEulerQuat(outPose.thighL, -0.78, 0.12, 0.05);
        setEulerQuat(outPose.shinL, 1.36, 0, 0);
        setEulerQuat(outPose.footL, -0.58, 0, 0);
        wristR.set(-0.12, -0.05, 0.26);
        wristL.set(-0.10, -0.05, 0.42);
    } else if (state === 'jump') {
        outPose.hipsPos.y += 0.04 * arc;
        spinePitch = 0.10;
        setEulerQuat(outPose.head, -0.08, -chestYaw, 0);
        setEulerQuat(outPose.thighR, -0.45 * arc - 0.12, 0, 0);
        setEulerQuat(outPose.shinR, 0.78 * arc + 0.18, 0, 0);
        setEulerQuat(outPose.footR, 0.22 * arc, 0, 0);
        setEulerQuat(outPose.thighL, -0.28 * arc - 0.08, 0, 0);
        setEulerQuat(outPose.shinL, 0.55 * arc + 0.15, 0, 0);
        setEulerQuat(outPose.footL, 0.25 * arc, 0, 0);
    } else if (state === 'shoot') {
        chestPitch = 0.04 - 0.09 * arc;
        setEulerQuat(outPose.head, 0.05 * arc, -chestYaw, 0);
        wristR.z -= 0.05 * arc;
        wristR.y += 0.03 * arc;
        wristL.z -= 0.045 * arc;
        wristL.y += 0.03 * arc;
        handRMat = makeOrthoBasis(
            new THREE.Vector3(-0.72, -0.45 + 0.18 * arc, 0.53),
            new THREE.Vector3(0.15, 0.45 + 0.25 * arc, 0.88)
        );
    } else if (state === 'reload') {
        const magPhase = Math.sin(Math.PI * Math.min(1, t / duration));
        spinePitch = 0.08;
        setEulerQuat(outPose.head, 0.16 * magPhase, -chestYaw * 0.5, 0);
        wristR.set(-0.11, -0.04, 0.24);
        wristL.set(0.04 * magPhase, -0.18 * magPhase, 0.22);
    } else if (state === 'throw') {
        const p = Math.min(1, t / duration);
        const swing = p < 0.4 ? -p / 0.4 : (p - 0.4) / 0.6;
        chestYaw = 0.25 - 0.45 * swing;
        setEulerQuat(outPose.head, 0, -chestYaw, 0);
        wristR.set(-0.22, 0.14 - 0.10 * swing, 0.05 + 0.35 * Math.max(0, swing));
        wristL.set(0.18, -0.08, 0.28);
    } else if (state === 'ladder' || state === 'rope') {
        useArmIK = false;
        chestYaw = 0;
        spinePitch = 0.06;
        setEulerQuat(outPose.head, -0.15, 0, 0);
        const sL = Math.sin(phase);
        const sR = -sL;
        setEulerQuat(outPose.armL, -1.65 + 0.35 * sL, 0, 0.22);
        setEulerQuat(outPose.foreL, -0.75 - 0.25 * sL, 0, 0);
        setEulerQuat(outPose.handL, 0, 0, 0);
        setEulerQuat(outPose.armR, -1.65 + 0.35 * sR, 0, -0.22);
        setEulerQuat(outPose.foreR, -0.75 - 0.25 * sR, 0, 0);
        setEulerQuat(outPose.handR, 0, 0, 0);
        setEulerQuat(outPose.thighL, -0.45 - 0.35 * sL, 0, 0);
        setEulerQuat(outPose.shinL, 0.65 + 0.35 * sL, 0, 0);
        setEulerQuat(outPose.thighR, -0.45 - 0.35 * sR, 0, 0);
        setEulerQuat(outPose.shinR, 0.65 + 0.35 * sR, 0, 0);
    } else if (state === 'ride' || state === 'lift') {
        chestYaw = 0.05;
        spinePitch = 0.02 + 0.02 * Math.sin(phase);
        setEulerQuat(outPose.head, 0, 0.04 * Math.sin(phase), 0);
        if (state === 'ride') {
            wristL.set(0.08, 0.18, 0.20);
            wristR.set(-0.14, -0.06, 0.22);
        }
        setEulerQuat(outPose.thighR, -0.12, 0, 0);
        setEulerQuat(outPose.shinR, 0.18, 0, 0);
        setEulerQuat(outPose.thighL, -0.12, 0, 0);
        setEulerQuat(outPose.shinL, 0.18, 0, 0);
    }

    setEulerQuat(outPose.spine, spinePitch, 0, 0);
    setEulerQuat(outPose.chest, chestPitch, chestYaw, 0);

    if (useArmIK) {
        const chestWorld = new THREE.Quaternion().copy(outPose.hips).multiply(outPose.spine).multiply(outPose.chest);
        const bones = model.userData.bones;
        const armRPose = { arm: outPose.armR, fore: outPose.foreR, hand: outPose.handR };
        const armLPose = { arm: outPose.armL, fore: outPose.foreL, hand: outPose.handL };
        solveArmIK(
            { arm: bones.armR, fore: bones.foreR, hand: bones.handR },
            helper.armR, wristR, poleR, handRMat, chestWorld, armRPose
        );
        solveArmIK(
            { arm: bones.armL, fore: bones.foreL, hand: bones.handL },
            helper.armL, wristL, poleL, handLMat, chestWorld, armLPose
        );
    }
}

function applyPoseImmediate(model, pose) {
    const bones = model.userData.bones;
    if (!bones) return;
    bones.hips.position.copy(pose.hipsPos);
    for (const name of HUMANOID_BONE_NAMES) {
        bones[name].quaternion.copy(pose[name]);
    }
    model.updateMatrixWorld(true);
}

function cachePoseBounds(model, crouched) {
    const cache = model.userData.boundsCache || (model.userData.boundsCache = {});
    const key = crouched ? 'crouch' : 'stand';
    if (!cache[key]) {
        cache[key] = (model.userData.skinnedMeshes || []).map(mesh => {
            mesh.computeBoundingBox();
            mesh.computeBoundingSphere();
            return { box: mesh.boundingBox.clone(), sphere: mesh.boundingSphere.clone() };
        });
    }
    (model.userData.skinnedMeshes || []).forEach((mesh, i) => {
        mesh.boundingBox = cache[key][i].box;
        mesh.boundingSphere = cache[key][i].sphere;
    });
}

function applyInitialCombatPose(model) {
    if (!model.userData.bones) return;
    const pose = createEmptyPose();
    computeTargetPose(model, 'idle', 0, 2.0, { key: 'rifle', isOneHandCompact: false }, pose);
    applyPoseImmediate(model, pose);
    cachePoseBounds(model, false);
}

function createAnimatedScout(color) {
    const model = createScoutPlayerModel(color);
    model.userData.animation = 'idle';
    model.userData.animationTime = 0;
    model.userData.targetPose = createEmptyPose();
    return model;
}

function attachWeaponToRig(player) {
    const data = player.model?.userData;
    if (!data?.bones?.handR) return;
    if (data.worldWeaponIndex === player.weaponIndex && data.weaponSocket) return;

    if (data.weaponSocket) {
        data.weaponSocket.removeFromParent();
        const geometries = new Set(), materials = new Set();
        data.weaponSocket.traverse(part => {
            if (!part.isMesh) return;
            geometries.add(part.geometry);
            (Array.isArray(part.material) ? part.material : [part.material]).forEach(m => materials.add(m));
        });
        geometries.forEach(g => g.dispose());
        materials.forEach(m => m.dispose());
    }

    const helper = ensureRigPoseData(player.model);
    const socket = new THREE.Group();
    socket.name = 'WeaponSocket';
    // Orient socket in handR rest space so it aligns to model-space (+Z forward, +Y up) in combat grip.
    const socketLocalMat = new THREE.Matrix4().multiplyMatrices(helper.armR.handRest, RIGHT_HAND_TARGET_INV);
    socket.quaternion.setFromRotationMatrix(socketLocalMat);
    socket.position.copy(helper.armR.palmOffset);

    const gun = new THREE.Group();
    gun.name = 'ScoutWorldWeapon';
    gun.rotation.set(0, Math.PI, 0);
    gun.position.set(0, 0.04, 0.04);
    const muzzle = assembleWeapon(gun, weapons[player.weaponIndex]);
    gun.traverse(part => {
        part.layers.set(0);
        if (part.isMesh) part.castShadow = part.receiveShadow = true;
    });

    const flash = new THREE.Mesh(
        new THREE.SphereGeometry(0.055, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffc566, transparent: true, opacity: 0, depthWrite: false })
    );
    flash.position.copy(muzzle);
    gun.add(flash);

    socket.add(gun);
    data.bones.handR.add(socket);
    data.weaponSocket = socket;
    data.worldWeapon = gun;
    data.worldMuzzle = muzzle;
    data.worldFlash = flash;
    data.worldWeaponIndex = player.weaponIndex;
}

function syncScoutWeapon(player) {
    const data = player.model?.userData;
    if (!data) return;
    if (!data.bones?.handR) {
        if (!data.weaponReadyHooked) {
            data.weaponReadyHooked = true;
            const prevReady = data.onModelReady;
            data.onModelReady = model => {
                if (typeof prevReady === 'function') prevReady(model);
                attachWeaponToRig(player);
            };
        }
        return;
    }
    attachWeaponToRig(player);
}

function animateScout(player, delta) {
    const model = player.model;
    if (!model?.userData?.bones) return;
    syncScoutWeapon(player);

    const now = performance.now() / 1000;
    const data = model.userData;
    if (data.worldFlash) {
        data.worldFlash.material.opacity = now - player.lastShot < 0.06 ? 1 : 0;
    }

    const keys = player === player1 ? keyState1 : keyState2;
    const moving = Math.hypot(player.velocity.x, player.velocity.z);
    const state = player === player2 && gameMode === 'netplay' && player.remoteAnimation
        ? player.remoteAnimation
        : player.traversalKind || (player.reloading ? 'reload' : now - (player.lastThrow || -10) < 0.7 ? 'throw'
            : now - player.lastShot < 0.22 ? 'shoot' : !player.onGround ? 'jump'
            : keys.ControlLeft || keys.ControlRight ? 'crouch'
            : moving > player.speed * 1.2 ? 'run' : moving > 0.1 ? 'walk' : 'idle');

    if (data.weaponSocket) {
        data.weaponSocket.visible = !['ladder', 'rope', 'ride', 'lift'].includes(state);
    }
    if (data.animation !== state) {
        data.animation = state;
        data.animationTime = 0;
    }
    data.animationTime += delta;

    const clip = scoutAnimationData.clips[state] || scoutAnimationData.clips.idle;
    const looping = ['idle', 'walk', 'run', 'crouch', 'ladder', 'rope', 'ride', 'lift'].includes(state);
    let time = data.animationTime;
    if (state === 'reload' && !(player === player2 && gameMode === 'netplay')) {
        time = ((now - player.reloadStart) / RELOAD_DURATION) * clip.duration;
    }
    const animTime = looping ? (time % clip.duration) : Math.min(time, clip.duration);

    const targetPose = data.targetPose || (data.targetPose = createEmptyPose());
    computeTargetPose(model, state, animTime, clip.duration, getWeaponGripStyle(player), targetPose);

    const blend = 1 - Math.exp(-delta * 18);
    const bones = data.bones;
    bones.hips.position.lerp(targetPose.hipsPos, blend);
    for (const name of HUMANOID_BONE_NAMES) {
        bones[name].quaternion.slerp(targetPose[name], blend);
    }

    const crouched = state === 'crouch';
    if (data.cachedCrouchState !== crouched) {
        data.cachedCrouchState = crouched;
        const key = crouched ? 'crouch' : 'stand';
        if (!data.boundsCache?.[key]) {
            const savedPos = bones.hips.position.clone();
            const savedQuats = HUMANOID_BONE_NAMES.map(name => bones[name].quaternion.clone());
            applyPoseImmediate(model, targetPose);
            cachePoseBounds(model, crouched);
            bones.hips.position.copy(savedPos);
            HUMANOID_BONE_NAMES.forEach((name, i) => bones[name].quaternion.copy(savedQuats[i]));
            model.updateMatrixWorld(true);
        } else {
            cachePoseBounds(model, crouched);
        }
    }
}

let thirdPersonEnabled = true;
try { thirdPersonEnabled = localStorage.getItem('arena.thirdPerson') !== 'false'; } catch {}
function updateViewButton() {
    document.getElementById('btn-camera-view').textContent = document.documentElement.lang !== 'en'
        ? (thirdPersonEnabled ? 'Вид: 3-е лицо · V' : 'Вид: 1-е лицо · V')
        : (thirdPersonEnabled ? 'View: third person · V' : 'View: first person · V');
}
function togglePlayerView() {
    thirdPersonEnabled = !thirdPersonEnabled;
    try { localStorage.setItem('arena.thirdPerson', String(thirdPersonEnabled)); } catch {}
    updateViewButton();
}
document.getElementById('btn-camera-view').addEventListener('click', togglePlayerView);
window.addEventListener('keydown', event => {
    if (event.code === 'KeyV' && !event.repeat && !/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) {
        event.preventDefault();
        togglePlayerView();
    }
});
updateViewButton();

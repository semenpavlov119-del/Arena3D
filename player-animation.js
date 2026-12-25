// Runtime playback of bone transforms authored in Scout_Animated.blend.
function createAnimatedScout(color) {
    const source = createScoutPlayerModel(color);
    const materials = {};
    source.traverse(m => { if (m.isMesh) materials[m.material.name] = m.material; });
    const model = new THREE.Group();
    const body = new THREE.Group();
    body.rotation.x = -Math.PI / 2;
    body.position.y = -.9025;
    model.add(body);
    for (const part of scoutAnimationData.parts) {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(part.position, 3));
        geometry.setAttribute('normal', new THREE.Float32BufferAttribute(part.normal, 3));
        geometry.setAttribute('uv', new THREE.Float32BufferAttribute(part.uv.map((v, i) => i % 2 ? 1 - v : v), 2));
        const name = part.materialName;
        const mesh = new THREE.Mesh(geometry, materials[name]);
        mesh.userData.bone = part.bone;
        mesh.castShadow = mesh.receiveShadow = true;
        body.add(mesh);
    }
    model.userData.animatedBody = body;
    return model;
}

const scoutWeaponPosition = new THREE.Vector3(.06, -.65, 1.42);
const exotrooperParents = {
    head: 'body', armR: 'body', foreR: 'armR', armL: 'body', foreL: 'armL',
    thighR: 'body', shinR: 'thighR', thighL: 'body', shinL: 'thighL'
};
let exotrooperParts;

function createExotrooper(scoutBody) {
    const { joints, wrists, parts } = exotrooperModelData;
    const vector = values => new THREE.Vector3().fromArray(values);
    if (!exotrooperParts) {
        const loader = new THREE.TextureLoader();
        const decode = (value, Type) => new Type(Uint8Array.from(atob(value), ch => ch.charCodeAt(0)).buffer);
        exotrooperParts = parts.map(part => {
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.BufferAttribute(decode(part.positions, Float32Array), 3));
            geometry.setAttribute('normal', new THREE.BufferAttribute(decode(part.normals, Float32Array), 3));
            geometry.setAttribute('uv', new THREE.BufferAttribute(decode(part.uv, Float32Array), 2));
            geometry.setAttribute('skinIndex', new THREE.BufferAttribute(decode(part.joints, Uint8Array), 4));
            geometry.setAttribute('skinWeight', new THREE.BufferAttribute(decode(part.weights, Float32Array), 4));
            const map = loader.load(part.texture);
            map.colorSpace = THREE.SRGBColorSpace;
            return { geometry, material: new THREE.MeshStandardMaterial({ map, roughness: .76 }) };
        });
    }

    const group = new THREE.Group();
    group.name = 'Exotrooper';
    const scoutParts = scoutBody.children.filter(part => part.isMesh);
    const bones = {};
    const pose = Object.entries(joints).map(([name, values]) => {
        const bone = bones[name] = new THREE.Bone();
        bone.name = name;
        const rest = vector(values);
        bone.position.copy(rest);
        group.add(bone);
        const parentName = exotrooperParents[name];
        const offset = parentName ? rest.sub(vector(joints[parentName])) : rest;
        const source = scoutParts.find(part => part.userData.bone === name);
        return { bone, parent: bones[parentName], offset, source, alignment: new THREE.Quaternion() };
    });

    // Align each arm's bind direction with Scout's weapon-ready pose before applying its motion.
    for (const [side, elbow, wrist] of [
        ['R', [-.01, -.27, -.14], [-.16, -.32, 0]],
        ['L', [-.05, -.27, -.14], [.25, -.32, 0]]
    ]) {
        const upper = pose.find(joint => joint.bone.name === 'arm' + side);
        const forearm = pose.find(joint => joint.bone.name === 'fore' + side);
        upper.alignment.setFromUnitVectors(forearm.offset.clone().normalize(), vector(elbow).normalize());
        const restWrist = vector(wrists[side]).sub(vector(joints['fore' + side]));
        forearm.alignment.setFromUnitVectors(restWrist.normalize(), vector(wrist).normalize());
    }

    group.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(Object.values(bones));
    for (const { geometry, material } of exotrooperParts) {
        const mesh = new THREE.SkinnedMesh(geometry, material);
        group.add(mesh);
        mesh.bind(skeleton);
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        // Scout's geometry remains the hit target in PvP.
        mesh.raycast = () => {};
    }
    group.position.copy(scoutBody.position);
    group.quaternion.copy(scoutBody.quaternion);
    return {
        group, pose, scoutParts, forearm: bones.foreR,
        wristOffset: vector(wrists.R).sub(vector(joints.foreR))
    };
}

function updateExotrooperPose(exotrooper) {
    for (const { bone, parent, offset, source, alignment } of exotrooper.pose) {
        bone.quaternion.copy(source.quaternion).multiply(alignment);
        bone.position.copy(offset);
        if (parent) bone.position.applyQuaternion(parent.quaternion).add(parent.position);
        else bone.position.applyQuaternion(source.quaternion).add(source.position);
    }
}

function updateScoutWeaponPose(data) {
    const hand = data.animatedBody.children.find(part => part.isMesh && part.userData.bone === 'foreR');
    const socket = data.weaponSocket;
    socket.quaternion.copy(hand.quaternion);
    const exo = data.exotrooper;
    if (exo?.group.visible) {
        socket.position.copy(exotrooperScoutWrist).applyQuaternion(socket.quaternion).negate()
            .add(exo.forearm.position);
        socket.position.add(exotrooperWristPosition.copy(exo.wristOffset).applyQuaternion(exo.forearm.quaternion));
    } else socket.position.copy(hand.position);
    // Keep the barrel aligned with the aim while following the animated wrist.
    if (data.animation !== 'reload') {
        socket.position.add(exotrooperWristPosition.copy(exotrooperScoutWrist)
            .applyQuaternion(socket.quaternion)).sub(exotrooperScoutWrist);
        socket.quaternion.identity();
    }
}

const exotrooperScoutWrist = new THREE.Vector3(.07, -.59, 1.29);
const exotrooperWristPosition = new THREE.Vector3();
const playerStyles = ['Mixamo','Exotrooper','Scout'];
let playerStyle = 'Mixamo';
try {
    const saved = localStorage.getItem('arena.heroStyle');
    if (playerStyles.includes(saved)) playerStyle = saved;
} catch {}
let useExotrooper = playerStyle === 'Exotrooper';

function syncPlayerAppearance(player) {
    const model = player.model;
    const data = model?.userData;
    if (!data?.animatedBody || data.style === playerStyle) return;
    data.style = playerStyle;
    if (playerStyle === 'Mixamo' && !data.hero) data.hero = createMixHero(model);
    if (data.hero) data.hero.group.visible = playerStyle === 'Mixamo';
    for (const part of data.animatedBody.children) if (part.isMesh) part.visible = playerStyle === 'Scout';
    if (useExotrooper && !data.exotrooper) {
        data.exotrooper = createExotrooper(data.animatedBody);
        data.exotrooper.group.visible = false;
        model.add(data.exotrooper.group);
    }
    const exo = data.exotrooper;
    if (!exo || exo.group.visible === useExotrooper) return;
    exo.group.visible = useExotrooper;

    if (useExotrooper) updateExotrooperPose(exo);
    updateScoutWeaponPose(data);
}

// The socket uses the same Blender-space forearm transform as the right hand.
function syncScoutWeapon(player) {
    const data = player.model?.userData;
    if (!data?.animatedBody) return;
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
    const socket = new THREE.Group();
    socket.userData.bone = 'foreR';
    const gun = new THREE.Group();
    gun.name = 'ScoutWorldWeapon';
    gun.position.copy(scoutWeaponPosition);
    gun.rotation.set(-Math.PI / 2, 0, Math.PI);
    const muzzle = assembleWeapon(gun, weapons[player.weaponIndex]);
    gun.traverse(part => {
        part.layers.set(0);
        if (part.isMesh) part.castShadow = part.receiveShadow = true;
    });
    gun.traverse(part => {
        if (part.material?.isMeshStandardMaterial) {
            part.material.emissive.copy(part.material.color).multiplyScalar(.28);
            part.material.emissive.addScalar(.024);
        }
    });
    const flash = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffc566, transparent: true, opacity: 0, depthWrite: false }));
    flash.position.copy(muzzle);
    gun.add(flash);
    socket.add(gun);
    data.animatedBody.add(socket);
    data.weaponSocket = socket;
    data.worldWeapon = gun;
    data.weaponKey = weapons[player.weaponIndex].key;
    data.worldMuzzle = muzzle;
    data.worldFlash = flash;
    data.worldWeaponIndex = player.weaponIndex;
    updateScoutWeaponPose(data);
}
function heroMovement(player,keys,speed,data,now) {
    if (!player.onGround) {
        data.falling = player.velocity.y < -2;
        return data.falling ? 'fall' : 'jump';
    }
    if (data.falling) {
        data.falling = false;
        data.landUntil = now + .28;
    }
    if (now < data.landUntil) return 'land';
    if (keys.ControlLeft || keys.ControlRight) return 'crouch';
    if (player.aimHeld) return 'aim';
    if (speed <= .1) return 'idle';
    const back = keys.KeyS || keys.ArrowDown;
    const left = keys.KeyA || keys.ArrowLeft;
    const right = keys.KeyD || keys.ArrowRight;
    if (speed > player.speed * 1.2) {
        if (back) return left ? 'runBackLeft' : 'runBack';
        return left ? 'runLeft' : right ? 'runRight' : 'run';
    }
    return back ? 'walkBack' : left ? 'left' : right ? 'strafe' : 'walk';
}

function heroEvent(player,name) {
    const duration = {draw:.62,hit:.32,pickup:.95,victory:4.5,death:3.43}[name];
    player.heroEvent = {name,duration,until:performance.now()/1000+duration};
}

function animateScout(player, delta) {
    const model = player.model;
    if (!model?.userData.animatedBody) return;
    syncScoutWeapon(player);
    syncPlayerAppearance(player);
    const now = performance.now() / 1000;
    model.userData.worldFlash.material.opacity = now - player.lastShot < .06 ? 1 : 0;
    const keys = player === player1 ? keyState1 : keyState2;
    const moving = Math.hypot(player.velocity.x, player.velocity.z);
    const data = model.userData;
    const remote = player === player2 && gameMode === 'netplay';
    const mix = data.hero?.group.visible && typeof extraHero !== 'undefined';
    const movement = mix && !remote ? heroMovement(player,keys,moving,data,now) : !player.onGround ? 'jump' : keys.ControlLeft || keys.ControlRight ? 'crouch'
        : moving > player.speed * 1.2 ? 'run' : moving > .1 ? ((keys.KeyS || keys.ArrowDown) ? 'walkBack' : 'walk') : 'idle';
    const event = player.heroEvent;
    if (event && (event.until <= now || (event.name === 'victory' && (moving > .1 || now-player.lastShot < .22)))) player.heroEvent = null;
    const action = remote && player.remoteAnimation ? player.remoteAnimation : player.traversalKind ||
        (player.reloading ? 'reload' : now - (player.lastThrow || -10) < .7 ? 'throw'
        : now - player.lastShot < .22 ? 'shoot' : mix && player.heroEvent ? player.heroEvent.name : movement);
    // The imported firing take is crouched. Keep the current gait and recoil only the gun.
    const state = mix && player.alive === false ? 'death' : action === 'shoot' && data.hero?.group.visible ? (remote ? data.lastGait || 'idle' : movement) : action;
    if (['idle','run','walk','walkBack','jump','crouch'].includes(state)) data.lastGait = state;
    data.weaponSocket.visible = !['death','victory','pickup','throw','ladder','rope','ride','lift'].includes(state);
    if (data.animation !== state) { data.animation = state; data.animationTime = 0; }
    data.animationTime += delta;
    const clip = scoutAnimationData.clips[state] || scoutAnimationData.clips.idle;
    const extra = mix && extraHero[state];
    const looping = ['left','strafe','runLeft','runBack','runBackLeft','runRight','aim','fall','idle','walk','walkBack','run','crouch','ladder','rope','ride','lift'].includes(state);
    let time = data.animationTime;
    if (state === 'reload' && !(player === player2 && gameMode === 'netplay')) time = (now - player.reloadStart) / RELOAD_DURATION * clip.duration;
    const duration = extra ? (state === 'land' ? .28 : event?.name === state ? event.duration : extra.duration) : clip.duration;
    const fraction = THREE.MathUtils.clamp(looping ? (time % duration) / duration : time / duration,0,1);
    if (data.hero?.group.visible) poseMixHero(data,state,fraction,delta,now-player.lastShot);
    const index = Math.min(clip.frames.length-1, Math.max(0, fraction * (clip.frames.length-1)));
    const a = clip.frames[Math.floor(index)], b = clip.frames[Math.min(Math.floor(index)+1,clip.frames.length-1)];
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3();
    const positionB = new THREE.Vector3(), rotationB = new THREE.Quaternion(), scaleB = new THREE.Vector3();
    for (const mesh of data.animatedBody.children) {
        if (mesh === data.weaponSocket) continue;
        matrix.fromArray(a[mesh.userData.bone]).decompose(position,rotation,scale);
        matrix.fromArray(b[mesh.userData.bone]).decompose(positionB,rotationB,scaleB);
        const alpha = index-Math.floor(index);
        position.lerp(positionB,alpha);rotation.slerp(rotationB,alpha);
        const blend = 1-Math.exp(-delta*20);
        mesh.position.lerp(position,blend);mesh.quaternion.slerp(rotation,blend);
    }
    if (data.exotrooper?.group.visible) updateExotrooperPose(data.exotrooper);
    if (!data.hero?.group.visible) updateScoutWeaponPose(data);
}
let thirdPersonEnabled = true;
try { thirdPersonEnabled = localStorage.getItem('arena.thirdPerson') !== 'false'; } catch {}
function updateViewButton() {
    document.getElementById('btn-camera-view').textContent = document.documentElement.lang !== 'en'
        ? (thirdPersonEnabled ? 'Вид: 3-е лицо · V' : 'Вид: 1-е лицо · V')
        : (thirdPersonEnabled ? 'View: third person · V' : 'View: first person · V');
    const modelButton = document.getElementById('btn-player-model');
    const label = document.documentElement.lang === 'en' ? 'Player model' : 'Модель игрока';
    modelButton.textContent = `${label}: ${playerStyle}`;
}
function togglePlayerView() {
    thirdPersonEnabled = !thirdPersonEnabled;
    try { localStorage.setItem('arena.thirdPerson', String(thirdPersonEnabled)); } catch {}
    updateViewButton();
}
document.getElementById('btn-camera-view').addEventListener('click', togglePlayerView);
const playerModelButton = document.getElementById('btn-player-model');
playerModelButton.hidden = typeof exotrooperModelData === 'undefined';
playerModelButton.addEventListener('click', () => {
    playerStyle = playerStyles[(playerStyles.indexOf(playerStyle)+1)%playerStyles.length];
    useExotrooper = playerStyle === 'Exotrooper';
    try { localStorage.setItem('arena.heroStyle', playerStyle); } catch {}
    updateViewButton();
});
window.addEventListener('keydown', event => {
    if (event.code === 'KeyV' && !event.repeat && !/INPUT|TEXTAREA|SELECT/.test(event.target.tagName)) {
        event.preventDefault();togglePlayerView();
    }
});
updateViewButton();

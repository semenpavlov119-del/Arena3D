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
    gun.position.set(.06, -.65, 1.42);
    gun.rotation.set(-Math.PI / 2, 0, Math.PI);
    const muzzle = assembleWeapon(gun, weapons[player.weaponIndex]);
    gun.traverse(part => {
        part.layers.set(0);
        if (part.isMesh) part.castShadow = part.receiveShadow = true;
    });
    const flash = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffc566, transparent: true, opacity: 0, depthWrite: false }));
    flash.position.copy(muzzle);
    gun.add(flash);
    const hand = data.animatedBody.children.find(part => part.userData.bone === 'foreR');
    if (hand) { socket.position.copy(hand.position); socket.quaternion.copy(hand.quaternion); }
    socket.add(gun);
    data.animatedBody.add(socket);
    data.weaponSocket = socket;
    data.worldWeapon = gun;
    data.worldMuzzle = muzzle;
    data.worldFlash = flash;
    data.worldWeaponIndex = player.weaponIndex;
}
function animateScout(player, delta) {
    const model = player.model;
    if (!model?.userData.animatedBody) return;
    syncScoutWeapon(player);
    const now = performance.now() / 1000;
    model.userData.worldFlash.material.opacity = now - player.lastShot < .06 ? 1 : 0;
    const keys = player === player1 ? keyState1 : keyState2;
    const moving = Math.hypot(player.velocity.x, player.velocity.z);
    const state = player === player2 && gameMode === 'netplay' && player.remoteAnimation ? player.remoteAnimation : player.traversalKind || (player.reloading ? 'reload' : now - (player.lastThrow || -10) < .7 ? 'throw'
        : now - player.lastShot < .22 ? 'shoot' : !player.onGround ? 'jump'
        : keys.ControlLeft || keys.ControlRight ? 'crouch'
        : moving > player.speed * 1.2 ? 'run' : moving > .1 ? 'walk' : 'idle');
    const data = model.userData;
    data.weaponSocket.visible = !['ladder','rope','ride','lift'].includes(state);
    if (data.animation !== state) { data.animation = state; data.animationTime = 0; }
    data.animationTime += delta;
    const clip = scoutAnimationData.clips[state];
    const looping = ['idle','walk','run','crouch','ladder','rope','ride','lift'].includes(state);
    let time = data.animationTime;
    if (state === 'reload' && !(player === player2 && gameMode === 'netplay')) time = (now - player.reloadStart) / RELOAD_DURATION * clip.duration;
    const fraction = looping ? (time % clip.duration) / clip.duration : Math.min(time / clip.duration, 1);
    const index = Math.min(clip.frames.length-1, Math.max(0, fraction * (clip.frames.length-1)));
    const a = clip.frames[Math.floor(index)], b = clip.frames[Math.min(Math.floor(index)+1,clip.frames.length-1)];
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), rotation = new THREE.Quaternion(), scale = new THREE.Vector3();
    const positionB = new THREE.Vector3(), rotationB = new THREE.Quaternion(), scaleB = new THREE.Vector3();
    for (const mesh of data.animatedBody.children) {
        matrix.fromArray(a[mesh.userData.bone]).decompose(position,rotation,scale);
        matrix.fromArray(b[mesh.userData.bone]).decompose(positionB,rotationB,scaleB);
        const alpha = index-Math.floor(index);
        position.lerp(positionB,alpha);rotation.slerp(rotationB,alpha);
        const blend = 1-Math.exp(-delta*20);
        mesh.position.lerp(position,blend);mesh.quaternion.slerp(rotation,blend);
    }
    const hand = data.animatedBody.children.find(part => part.isMesh && part.userData.bone === 'foreR');
    if (hand && data.weaponSocket) {
        data.weaponSocket.position.copy(hand.position);
        data.weaponSocket.quaternion.copy(hand.quaternion);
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
        event.preventDefault();togglePlayerView();
    }
});
updateViewButton();

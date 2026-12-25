let heroAssets;
function createMixHero(model) {
    if (!heroAssets) {
        const loader = new THREE.TextureLoader(), textures = {};
        function texture(name) {
            if (!textures[name]) {
                const map = loader.load('textures/hero/' + name + '.png');
                if (name.endsWith('baseColor')) map.colorSpace = THREE.SRGBColorSpace;
                map.wrapS = map.wrapT = THREE.RepeatWrapping;
                textures[name] = map;
            }
            return textures[name];
        }
        heroAssets = mixHero.parts.map(part => {
            const geometry = new THREE.BufferGeometry();
            for (const [key,size] of Object.entries({position:3,normal:3,uv:2,skinWeight:4,skinIndex:4})) {
                const Attribute = key === 'skinIndex' ? THREE.Uint16BufferAttribute : THREE.Float32BufferAttribute;
                geometry.setAttribute(key,new Attribute(part[key],size));
            }
            const material = new THREE.MeshStandardMaterial(part.tex ? {
                map:texture(part.tex),emissive:0xffffff,emissiveIntensity:.42,
                emissiveMap:texture(part.tex),normalMap:texture(part.tex.replace('baseColor','normal')),roughness:.8
            } : {color:new THREE.Color(...part.color)});
            return {geometry,material};
        });
    }
    const group = new THREE.Group();
    group.name = 'Mixamo';
    const bones = mixHero.rest.map((v,i) => {
        const bone = new THREE.Bone();
        bone.name = mixHero.names[i];
        bone.position.fromArray(v);
        group.add(bone);
        return bone;
    });
    group.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    for (const {geometry,material} of heroAssets) {
        const mesh = new THREE.SkinnedMesh(geometry,material);
        group.add(mesh);
        mesh.bind(skeleton);
        mesh.frustumCulled = false;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.raycast = () => {};
    }
    group.rotation.x = -Math.PI/2;
    group.scale.setScalar(.60);
    group.position.y = -.9025;
    model.add(group);
    return {group,bones,hand:bones[mixHero.names.indexOf('RightHand')]};
}

function poseMixHero(data,state,fraction,delta,shotAge=Infinity) {
    const hero = data.hero;
    const frames = (typeof extraHero !== 'undefined' && extraHero[state]?.frames) || mixHero.clips[state] || mixHero.clips[state === 'rope' ? 'ladder' : 'idle'];
    const index = fraction*(frames.length-1), start = Math.floor(index);
    const a = frames[start], b = frames[Math.min(start+1,frames.length-1)];
    const blend = hero.ready ? 1-Math.exp(-delta*24) : 1;
    const pos = new THREE.Vector3(), end = new THREE.Vector3();
    const rot = new THREE.Quaternion(), target = new THREE.Quaternion();
    const armed = ['walkBack','left','strafe','runBack','runBackLeft','runRight','runLeft','fall','land','hit'].includes(state);
    hero.bones.forEach((bone,i) => {
        const j = i*7;
        pos.fromArray(a,j).lerp(end.fromArray(b,j),index-start);
        if (state === 'crouch') pos.z *= .74;
        rot.fromArray(a,j+3).slerp(target.fromArray(b,j+3),index-start);
        if (armed && /^(Left|Right)(Shoulder|Arm|ForeArm|Hand)/.test(bone.name)) {
            const ready = mixHero.clips.idle[0];
            pos.fromArray(ready,j);
            for (let d=0; d<3; d++) pos.setComponent(d,pos.getComponent(d)+THREE.MathUtils.lerp(a[21+d],b[21+d],index-start)-ready[21+d]);
            rot.fromArray(ready,j+3);
        }
        // Blend the captured pose before applying the grip correction.
        const source = bone.userData.sourcePosition ??= new THREE.Vector3();
        bone.position.copy(source.lerp(pos,blend));
        bone.quaternion.slerp(rot,blend);
    });
    hero.ready = true;
    if (!data.worldWeapon) return;
    const socket = data.weaponSocket;
    socket.quaternion.identity();
    const scale = hero.group.scale.x;
    const point = name => hero.bones[mixHero.names.indexOf(name)].position.clone().multiplyScalar(scale);
    const grip = point('RightHandMiddle1').lerp(point('RightHandMiddle4'),.5);
    const pistol = data.weaponKey === 'pistol';
    const depth = {pistol:-.055,rifle:.045,shotgun:.054,sniper:.09,lmg:.235,rocket:-.04,plasma:.035,designator:-.07}[data.weaponKey] ?? -.095;
    const height = {pistol:.028,shotgun:.045,sniper:.035,lmg:.092,rocket:.088,designator:.10}[data.weaponKey] ?? .061;
    const kick = shotAge >= 0 && shotAge < .16 ? Math.sin(Math.PI * shotAge/.16) : 0;
    socket.position.copy(grip).sub(data.worldWeapon.position);
    socket.position.x += .036;
    socket.position.y += depth + kick*.018;
    socket.position.z += height + kick*.012;
    if (socket.visible && !['reload','draw'].includes(state)) {
        const palm = point('LeftHandMiddle1').lerp(point('LeftHand'),.28);
        const shift = grip.clone().sub(palm);
        shift.y -= pistol ? .05 : .275;
        shift.z += pistol ? -.014 : height - .018;
        shift.x += pistol ? .06 : .053;
        shift.multiplyScalar(1/scale);
        for (const bone of hero.bones) {
            if (bone.name.startsWith('LeftHand')) bone.position.add(shift);
            if (bone.name === 'LeftForeArm') bone.position.addScaledVector(shift,.42);
        }
    }
}

// Mirror the lower body for the missing left sprint. Keep the rifle right-handed.
if (typeof extraHero !== 'undefined') {
    const indices = mixHero.names.map(name => mixHero.names.indexOf(name.replace(/^(Left|Right)/,side=>side==='Left'?'Right':'Left')));
    extraHero.runLeft = {duration:extraHero.runRight.duration,frames:extraHero.runRight.frames.map(frame=>
        indices.flatMap(i=>{
            const [x,y,z,qx,qy,qz,w] = frame.slice(i*7,i*7+7);
            return [-x,y,z,qx,-qy,-qz,w];
        }))};
}

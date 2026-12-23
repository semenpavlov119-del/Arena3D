// Animated rigged GLB loader and animation controller for ALL enemies (assets/enemies/enemy_soldier.glb).
// Shares a single BufferGeometry, Texture, and 6 AnimationClips across every spawned enemy.
// Does NOT touch the player model.
const EnemyModels = (() => {
    const MODEL_PATH = 'assets/enemies/enemy_soldier.glb';
    const CLIP_NAMES = ['idle', 'run', 'walkLeft', 'walkRight', 'shoot', 'climb'];

    const TYPE_PRESETS = {
        normal:     { height: 2.20, color: 0xffffff, emissive: 0x2b4b7a, emissiveIntensity: 0.45 },
        sniper:     { height: 2.20, color: 0xc2f2ff, emissive: 0x0088aa, emissiveIntensity: 0.55 },
        shield:     { height: 2.25, color: 0xffe4b8, emissive: 0x885511, emissiveIntensity: 0.42 },
        invisible:  { height: 2.20, color: 0xb8d8ff, emissive: 0x114466, emissiveIntensity: 0.45 },
        kamikaze:   { height: 2.05, color: 0xff7744, emissive: 0xff2200, emissiveIntensity: 0.78 },
        medic:      { height: 2.00, color: 0x99ffcc, emissive: 0x00aa55, emissiveIntensity: 0.60 },
        mimic:      { height: 2.00, color: 0xff99ee, emissive: 0xaa1188, emissiveIntensity: 0.65 },
        burrower:   { height: 3.50, color: 0xffcc77, emissive: 0xaa5500, emissiveIntensity: 0.55 },
        commander:  { height: 3.50, color: 0xff8888, emissive: 0xaa1111, emissiveIntensity: 0.60 },
        impostor:   { height: 3.50, color: 0xdd88ff, emissive: 0x7711bb, emissiveIntensity: 0.65 },
        aegis:      { height: 3.50, color: 0xffe8a8, emissive: 0x886611, emissiveIntensity: 0.50 },
        rift:       { height: 3.50, color: 0xbb99ff, emissive: 0x5522dd, emissiveIntensity: 0.70 },
        warden:     { height: 3.50, color: 0x99ffee, emissive: 0x11aa88, emissiveIntensity: 0.60 }
    };

    let template = null;
    let loadPromise = null;
    const pendingInstances = new Set();

    // Scratch vectors/quaternions for zero-GC per-frame animation updates
    const _fwd = new THREE.Vector3();
    const _left = new THREE.Vector3();
    const _vel = new THREE.Vector3();
    const _up = new THREE.Vector3(0, 1, 0);
    const _handPos = new THREE.Vector3();
    const _handQuat = new THREE.Quaternion();
    const _invEnemyQuat = new THREE.Quaternion();
    const _headPos = new THREE.Vector3();

    function decodeBase64(b64) {
        const raw = atob(b64);
        const bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        return bytes.buffer;
    }

    function parseGlb(buffer) {
        const dv = new DataView(buffer);
        if (dv.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67 || dv.getUint32(4, true) !== 2) {
            throw new Error('Invalid enemy GLB 2.0 header');
        }
        let offset = 12;
        let gltf = null;
        let bin = new Uint8Array(0);
        while (offset + 8 <= dv.byteLength) {
            const len = dv.getUint32(offset, true);
            const type = dv.getUint32(offset + 4, true);
            const start = offset + 8;
            if (type === 0x4e4f534a) {
                gltf = JSON.parse(new TextDecoder('utf-8').decode(new Uint8Array(buffer, start, len)));
            } else if (type === 0x004e4942) {
                bin = new Uint8Array(buffer, start, len);
            }
            offset = start + len;
        }
        if (!gltf) throw new Error('Enemy GLB missing JSON chunk');
        return { gltf, bin };
    }

    function readAccessor(gltf, bin, accIdx) {
        const acc = gltf.accessors[accIdx];
        const bv = gltf.bufferViews[acc.bufferView];
        const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[acc.type];
        const Ctors = {
            5120: Int8Array, 5121: Uint8Array,
            5122: Int16Array, 5123: Uint16Array,
            5125: Uint32Array, 5126: Float32Array
        };
        const Ctor = Ctors[acc.componentType];
        const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
        const total = acc.count * comps;
        if (byteOffset % Ctor.BYTES_PER_ELEMENT === 0) {
            return new Ctor(bin.buffer, bin.byteOffset + byteOffset, total).slice();
        }
        const copy = bin.slice(byteOffset, byteOffset + total * Ctor.BYTES_PER_ELEMENT);
        return new Ctor(copy.buffer, 0, total);
    }

    async function decodeImage(bytes, mimeType) {
        const blob = new Blob([bytes], { type: mimeType || 'image/webp' });
        if (typeof createImageBitmap === 'function') {
            try { return await createImageBitmap(blob); } catch { /* fall back */ }
        }
        const url = URL.createObjectURL(blob);
        try {
            return await new Promise((resolve, reject) => {
                const img = new Image();
                img.onload = () => resolve(img);
                img.onerror = reject;
                img.src = url;
            });
        } finally {
            URL.revokeObjectURL(url);
        }
    }

    async function parseTemplate(buffer) {
        const { gltf, bin } = parseGlb(buffer);
        const prim = gltf.meshes[0].primitives[0];
        const pos = readAccessor(gltf, bin, prim.attributes.POSITION);
        const nrm = readAccessor(gltf, bin, prim.attributes.NORMAL);
        const uv = readAccessor(gltf, bin, prim.attributes.TEXCOORD_0);
        const jntRaw = readAccessor(gltf, bin, prim.attributes.JOINTS_0);
        const wgt = readAccessor(gltf, bin, prim.attributes.WEIGHTS_0);
        const idx = readAccessor(gltf, bin, prim.indices);

        // Three.js BufferAttribute for skinIndex expects Uint16Array (or Float32Array)
        const jnt = new Uint16Array(jntRaw.length);
        for (let i = 0; i < jntRaw.length; i++) jnt[i] = jntRaw[i];

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geometry.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
        geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geometry.setAttribute('skinIndex', new THREE.BufferAttribute(jnt, 4));
        geometry.setAttribute('skinWeight', new THREE.BufferAttribute(wgt, 4));
        geometry.setIndex(new THREE.BufferAttribute(idx, 1));
        geometry.boundingBox = new THREE.Box3(new THREE.Vector3(-0.45, 0, -0.45), new THREE.Vector3(0.45, 1.0, 0.45));
        geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 1.15);

        // Decode shared WebP texture
        let texture = null;
        if (gltf.images && gltf.images.length > 0) {
            const imgDef = gltf.images[0];
            const bv = gltf.bufferViews[imgDef.bufferView];
            const bytes = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
            const img = await decodeImage(bytes, imgDef.mimeType);
            texture = new THREE.Texture(img);
            texture.colorSpace = THREE.SRGBColorSpace;
            texture.wrapS = THREE.RepeatWrapping;
            texture.wrapT = THREE.RepeatWrapping;
            texture.flipY = false;
            texture.needsUpdate = true;
        }

        // Build bone definitions from glTF nodes (node 0 is EnemyMesh, 1..N are bones)
        const nodes = gltf.nodes;
        const parentOf = new Map();
        for (let ni = 1; ni < nodes.length; ni++) {
            for (const ch of nodes[ni].children || []) parentOf.set(ch, ni);
        }
        const boneDefs = [];
        for (let ni = 1; ni < nodes.length; ni++) {
            const n = nodes[ni];
            const pNi = parentOf.get(ni);
            boneDefs.push({
                name: n.name,
                parentIndex: pNi !== undefined ? pNi - 1 : -1,
                position: n.translation || [0, 0, 0],
                quaternion: n.rotation || [0, 0, 0, 1],
                scale: n.scale || [1, 1, 1]
            });
        }

        const skin = gltf.skins[0];
        const jointIndices = skin.joints.map(ni => ni - 1);
        const ibmRaw = readAccessor(gltf, bin, skin.inverseBindMatrices);
        const inverseBindMatrices = [];
        for (let i = 0; i < jointIndices.length; i++) {
            const m = new THREE.Matrix4().fromArray(ibmRaw, i * 16);
            inverseBindMatrices.push(m);
        }

        // Build Three.js AnimationClips
        const clips = {};
        for (const a of gltf.animations || []) {
            const tracks = [];
            for (const ch of a.channels) {
                const sampler = a.samplers[ch.sampler];
                const boneNode = nodes[ch.target.node];
                if (!boneNode) continue;
                const times = readAccessor(gltf, bin, sampler.input);
                const values = readAccessor(gltf, bin, sampler.output);
                if (ch.target.path === 'translation') {
                    tracks.push(new THREE.VectorKeyframeTrack(`${boneNode.name}.position`, times, values));
                } else if (ch.target.path === 'rotation') {
                    tracks.push(new THREE.QuaternionKeyframeTrack(`${boneNode.name}.quaternion`, times, values));
                }
            }
            clips[a.name] = new THREE.AnimationClip(a.name, -1, tracks);
        }

        const clipMeta = gltf.extras?.enemyRig?.clipMeta || {};
        return { geometry, texture, boneDefs, jointIndices, inverseBindMatrices, clips, clipMeta };
    }

    async function load() {
        if (template) return template;
        if (loadPromise) return loadPromise;

        loadPromise = (async () => {
            let buffer = null;
            if (typeof location !== 'undefined' && location.protocol !== 'file:' && typeof fetch === 'function') {
                try {
                    const res = await fetch(MODEL_PATH);
                    if (res.ok) buffer = await res.arrayBuffer();
                } catch (err) {
                    console.warn('Could not fetch enemy GLB, trying embedded fallback:', err);
                }
            }
            if (!buffer && typeof window !== 'undefined' && window.embeddedEnemyModelData) {
                buffer = decodeBase64(window.embeddedEnemyModelData);
            }
            if (!buffer) {
                console.warn('Enemy GLB unavailable (no HTTP response and no embeddedEnemyModelData).');
                return null;
            }
            try {
                template = await parseTemplate(buffer);
                for (const holder of pendingInstances) {
                    hydrateRig(holder, holder.userData.enemyRigPreset, holder.userData.enemyRigOptions);
                }
                pendingInstances.clear();
                return template;
            } catch (err) {
                console.error('Failed to parse enemy GLB:', err);
                return null;
            }
        })();
        return loadPromise;
    }

    function hydrateRig(root, presetKey, options = {}) {
        if (!template || root.userData.rigHydrated) return root;
        const preset = TYPE_PRESETS[presetKey] || TYPE_PRESETS.normal;
        const height = options.height ?? preset.height;
        const standingOffset = options.standingOffset ?? (height * 0.5);

        // Clone lightweight bone hierarchy
        const bones = template.boneDefs.map(def => {
            const b = new THREE.Bone();
            b.name = def.name;
            b.position.fromArray(def.position);
            b.quaternion.fromArray(def.quaternion);
            b.scale.fromArray(def.scale);
            return b;
        });

        const rigRoot = new THREE.Group();
        rigRoot.name = 'EnemyRigRoot';
        rigRoot.scale.setScalar(height);
        rigRoot.position.y = -standingOffset;

        for (let i = 0; i < bones.length; i++) {
            const pIdx = template.boneDefs[i].parentIndex;
            if (pIdx >= 0) bones[pIdx].add(bones[i]);
            else rigRoot.add(bones[i]);
        }

        const jointBones = template.jointIndices.map(bi => bones[bi]);
        const skeleton = new THREE.Skeleton(jointBones, template.inverseBindMatrices.map(m => m.clone()));

        const material = new THREE.MeshStandardMaterial({
            name: `EnemyArmor_${presetKey}`,
            color: new THREE.Color(options.color ?? preset.color),
            map: template.texture || null,
            emissive: new THREE.Color(options.emissive ?? preset.emissive),
            emissiveMap: template.texture || null,
            emissiveIntensity: options.emissiveIntensity ?? preset.emissiveIntensity,
            roughness: options.roughness ?? 0.42,
            metalness: options.metalness ?? 0.38
        });
        if (options.opacity !== undefined && options.opacity < 1) {
            material.transparent = true;
            material.opacity = options.opacity;
        }

        const mesh = new THREE.SkinnedMesh(template.geometry, material);
        mesh.name = 'EnemySoldierMesh';
        // Pass explicit identity bindMatrix so Three.js r160 does NOT overwrite our baked inverseBindMatrices
        // with skeleton.calculateInverses()!
        mesh.bind(skeleton, new THREE.Matrix4());
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        // Raycasts use the lightweight hitProxy mesh instead of 18k skinned triangles
        mesh.raycast = () => {};
        // Keep Box3.setFromObject(enemy) tightly bounded to the actual character height (feet at y=0)
        mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-0.28, 0, -0.22), new THREE.Vector3(0.28, 1.0, 0.22));
        mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.75);
        mesh.computeBoundingBox = function () {
            if (!this.boundingBox) {
                this.boundingBox = new THREE.Box3(new THREE.Vector3(-0.28, 0, -0.22), new THREE.Vector3(0.28, 1.0, 0.22));
            }
        };
        mesh.computeBoundingSphere = function () {
            if (!this.boundingSphere) {
                this.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.5, 0), 0.75);
            }
        };
        rigRoot.add(mesh);

        // Bind AnimationMixer and pre-create actions for all 6 clips
        const mixer = new THREE.AnimationMixer(rigRoot);
        const actions = {};
        for (const name of CLIP_NAMES) {
            const clip = template.clips[name];
            if (!clip) continue;
            const action = mixer.clipAction(clip);
            action.loop = THREE.LoopRepeat;
            action.enabled = true;
            actions[name] = action;
        }

        // Start cleanly in idle pose with slight phase desync so groups don't move identically
        let activeName = 'idle';
        if (actions.idle) {
            actions.idle.play();
            const dur = template.clips.idle?.duration || 2.1;
            mixer.update(Math.random() * dur);
        }

        const boneMap = {};
        for (const b of bones) boneMap[b.name] = b;

        // Replace placeholder hitProxy dimensions if already created, else build one
        let hitProxy = root.userData.hitProxy;
        if (!hitProxy) {
            const radius = height * 0.24;
            const proxyGeo = new THREE.CylinderGeometry(radius, radius * 1.05, height, 6);
            const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
            hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
            hitProxy.name = 'EnemyHitProxy';
            hitProxy.userData.isHitProxy = true;
            hitProxy.position.y = height * 0.5 - standingOffset;
            root.add(hitProxy);
        }

        root.add(rigRoot);
        root.userData.rigHydrated = true;
        root.userData.enemyRig = {
            presetKey,
            height,
            standingOffset,
            rigRoot,
            mesh,
            material,
            baseColor: material.color.clone(),
            baseEmissive: material.emissive.clone(),
            baseEmissiveIntensity: material.emissiveIntensity,
            skeleton,
            bones: boneMap,
            rightHand: boneMap.mixamorigRightHand || null,
            headBone: boneMap.mixamorigHead || null,
            mixer,
            actions,
            activeName,
            hitProxy,
            lastAnimPos: null,
            smoothSpeed: 0,
            smoothFwd: 0,
            smoothLeft: 0,
            shootHoldTimer: 0
        };
        if (root.userData.bodyMaterials) {
            root.userData.bodyMaterials.push(material);
        }
        return root;
    }

    function createInstance(presetKey = 'normal', options = {}) {
        const preset = TYPE_PRESETS[presetKey] || TYPE_PRESETS.normal;
        const height = options.height ?? preset.height;
        const standingOffset = options.standingOffset ?? (height * 0.5);
        const root = new THREE.Group();
        root.name = `Enemy_${presetKey}`;
        root.userData.enemyRigPreset = presetKey;
        root.userData.enemyRigOptions = { height, standingOffset, ...options };
        root.userData.bodyMaterials = [];
        root.userData.modelHeight = height;

        // Always attach a lightweight hitProxy immediately so raycasting & Box3 work even pre-hydration
        const radius = height * 0.24;
        const proxyGeo = new THREE.CylinderGeometry(radius, radius * 1.05, height, 6);
        const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
        const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
        hitProxy.name = 'EnemyHitProxy';
        hitProxy.userData.isHitProxy = true;
        hitProxy.position.y = height * 0.5 - standingOffset;
        root.add(hitProxy);
        root.userData.hitProxy = hitProxy;

        if (template) {
            hydrateRig(root, presetKey, { height, standingOffset, ...options });
        } else {
            pendingInstances.add(root);
            load();
        }
        return root;
    }

    function switchAction(rig, nextName, fadeSec = 0.16) {
        if (rig.activeName === nextName) return;
        const next = rig.actions[nextName];
        if (!next) return;
        const prev = rig.actions[rig.activeName];
        next.reset();
        next.enabled = true;
        next.setEffectiveWeight(1);
        next.play();
        if (prev && prev !== next) {
            prev.crossFadeTo(next, fadeSec, false);
        }
        rig.activeName = nextName;
    }

    function updateInstance(enemy, delta, currentTime, flags = {}) {
        const data = enemy?.userData;
        const rig = data?.enemyRig;
        if (!rig || !rig.mixer) return;
        const dt = Math.min(0.1, Math.max(0, delta || 0));

        // Track actual displacement velocity in world space (works for AI, lifts, climbs, etc.)
        if (!rig.lastAnimPos) {
            rig.lastAnimPos = enemy.position.clone();
        }
        if (dt > 0.0001) {
            _vel.subVectors(enemy.position, rig.lastAnimPos).divideScalar(dt);
        } else {
            _vel.set(0, 0, 0);
        }
        rig.lastAnimPos.copy(enemy.position);

        // Project horizontal velocity onto enemy local forward (+Z) and left (+X)
        _fwd.set(0, 0, 1).applyQuaternion(enemy.quaternion).setY(0);
        if (_fwd.lengthSq() > 1e-5) _fwd.normalize();
        else _fwd.set(0, 0, 1);
        _left.crossVectors(_up, _fwd).normalize();

        const instFwd = _vel.x * _fwd.x + _vel.z * _fwd.z;
        const instLeft = _vel.x * _left.x + _vel.z * _left.z;
        const instSpeed = Math.hypot(instFwd, instLeft);
        const blend = Math.min(1, dt * 10);
        rig.smoothFwd += (instFwd - rig.smoothFwd) * blend;
        rig.smoothLeft += (instLeft - rig.smoothLeft) * blend;
        rig.smoothSpeed += (instSpeed - rig.smoothSpeed) * blend;

        // Track recent shooting so Gunplay plays visibly on every burst/shot
        if (data.lastShot > 0 && (currentTime - data.lastShot) < 0.42) {
            rig.shootHoldTimer = 0.42;
        } else {
            rig.shootHoldTimer = Math.max(0, rig.shootHoldTimer - dt);
        }

        const climbing = Boolean(flags.climbing);
        const aimingSniper = Boolean(data.isSniper && (data.aimTime || 0) > 0.25);
        const shooting = !data.isKamikaze && (rig.shootHoldTimer > 0 || aimingSniper);
        const moving = rig.smoothSpeed > 0.35;

        let targetClip = 'idle';
        let timeScale = 1.0;

        if (climbing) {
            targetClip = 'climb';
            timeScale = 1.05;
        } else if (shooting && !moving) {
            targetClip = 'shoot';
            timeScale = 1.0;
        } else if (moving) {
            const absFwd = Math.abs(rig.smoothFwd);
            const absLeft = Math.abs(rig.smoothLeft);
            if (absLeft > absFwd * 1.15) {
                targetClip = rig.smoothLeft > 0 ? 'walkLeft' : 'walkRight';
                timeScale = THREE.MathUtils.clamp(rig.smoothSpeed / 2.2, 0.75, 1.8);
            } else {
                targetClip = 'run';
                const speedRatio = THREE.MathUtils.clamp(rig.smoothSpeed / 3.2, 0.7, 1.9);
                timeScale = rig.smoothFwd < -0.25 ? -speedRatio : speedRatio;
            }
        } else if (shooting) {
            targetClip = 'shoot';
            timeScale = 1.0;
        }

        // If shooting while moving, still trigger brief crisp Gunplay snap when just fired
        if (rig.shootHoldTimer > 0.24 && !climbing && !data.isKamikaze) {
            targetClip = 'shoot';
            timeScale = 1.0;
        }

        switchAction(rig, targetClip, targetClip === 'shoot' ? 0.08 : 0.16);
        const activeAction = rig.actions[rig.activeName];
        if (activeAction) activeAction.timeScale = timeScale;
        rig.mixer.update(dt);

        // Keep hitProxy and SkinnedMesh vertical span synced with current animated stance (e.g. crouched run)
        const meta = template?.clipMeta?.[rig.activeName];
        if (meta && rig.hitProxy) {
            const scaleY = rig.activeName === 'climb' ? 1.0 : THREE.MathUtils.clamp(meta.height, 0.75, 1.05);
            rig.hitProxy.scale.y = scaleY;
            rig.hitProxy.position.y = (rig.height * scaleY) * 0.5 - rig.standingOffset;
            if (rig.mesh?.boundingBox) {
                rig.mesh.boundingBox.max.y = scaleY;
            }
        }

        // Hide weapon while climbing a rope so both hands grip cleanly
        if (data.gun) data.gun.visible = !climbing;

        // Sync held weapon to the animated right hand bone
        syncWeapon(enemy);
    }

    function syncWeapon(enemy) {
        const data = enemy?.userData;
        const gun = data?.gun;
        const rig = data?.enemyRig;
        if (!gun || !rig || !rig.rightHand || data.isKamikaze || data.isMimic) return;
        if (!gun.parent || !gun.visible) return;

        // Position weapon cleanly in front of the right hand in enemy local space
        rig.rigRoot.updateMatrixWorld(true);
        rig.rightHand.getWorldPosition(_handPos);
        enemy.worldToLocal(_handPos);

        // Offset slightly forward along +Z so weapon barrel clears forearm and aligns with aim
        const s = rig.height / 2.2;
        if (data.isShielded) {
            gun.position.set(_handPos.x + 0.18 * s, _handPos.y + 0.02 * s, _handPos.z + 0.16 * s);
        } else if (rig.activeName === 'shoot') {
            gun.position.set(_handPos.x, _handPos.y + 0.02 * s, _handPos.z + 0.16 * s);
        } else {
            gun.position.set(_handPos.x, _handPos.y + 0.04 * s, _handPos.z + 0.22 * s);
        }
        // Keep weapon aiming smoothly forward toward enemy's target facing
        gun.rotation.set(0, Math.PI, 0);
        if (data.isSniper && data.laser) {
            data.laser.position.x = gun.position.x;
            data.laser.position.y = gun.position.y + 0.05;
        }
    }

    function getHeadWorldY(enemy) {
        const rig = enemy?.userData?.enemyRig;
        if (rig?.headBone) {
            rig.headBone.getWorldPosition(_headPos);
            return _headPos.y;
        }
        return null;
    }

    function getPresetForBoss(bossType) {
        return TYPE_PRESETS[bossType] ? bossType : 'commander';
    }

    function getTemplateStats() {
        if (!template) return null;
        return {
            verts: template.geometry.attributes.position.count,
            tris: template.geometry.index.count / 3,
            bones: template.boneDefs.length,
            joints: template.jointIndices.length,
            clips: Object.keys(template.clips),
            clipMeta: template.clipMeta
        };
    }

    return {
        load,
        isReady: () => Boolean(template),
        createInstance,
        updateInstance,
        syncWeapon,
        getHeadWorldY,
        getPresetForBoss,
        getTemplateStats,
        CLIP_NAMES,
        TYPE_PRESETS
    };
})();

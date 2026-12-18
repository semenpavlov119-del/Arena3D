// Runtime GLB loader and procedural humanoid rigger for assets/player_model.glb.
const PLAYER_MODEL_PATH = 'assets/player_model.glb';
const PLAYER_MODEL_HEIGHT = 1.80;
const PLAYER_FEET_LOCAL_Y = -0.80;

const HUMANOID_BONE_NAMES = [
    'hips', 'spine', 'chest', 'head',
    'armR', 'foreR', 'handR',
    'armL', 'foreL', 'handL',
    'thighR', 'shinR', 'footR',
    'thighL', 'shinL', 'footL'
];

let playerModelTemplate = null;
let playerModelLoadPromise = null;
const pendingPlayerModels = new Set();

function decodeBase64Bytes(base64) {
    const raw = atob(base64);
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    return bytes.buffer;
}

function readGltfAccessor(gltf, binView, accessorIndex) {
    const acc = gltf.accessors[accessorIndex];
    const bv = acc.bufferView !== undefined ? gltf.bufferViews[acc.bufferView] : null;
    const compCounts = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
    const ncomp = compCounts[acc.type];
    const total = acc.count * ncomp;
    const TypedArrays = {
        5120: Int8Array, 5121: Uint8Array,
        5122: Int16Array, 5123: Uint16Array,
        5125: Uint32Array, 5126: Float32Array
    };
    const ArrayCtor = TypedArrays[acc.componentType];
    if (!bv) return new ArrayCtor(total);

    const elemBytes = ArrayCtor.BYTES_PER_ELEMENT;
    const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const stride = bv.byteStride || (elemBytes * ncomp);

    if (stride === elemBytes * ncomp && (byteOffset % elemBytes === 0)) {
        return new ArrayCtor(binView.buffer, binView.byteOffset + byteOffset, total);
    }

    const out = new ArrayCtor(total);
    const dv = new DataView(binView.buffer, binView.byteOffset, binView.byteLength);
    for (let i = 0; i < acc.count; i++) {
        const row = byteOffset + i * stride;
        for (let k = 0; k < ncomp; k++) {
            const off = row + k * elemBytes;
            switch (acc.componentType) {
                case 5120: out[i * ncomp + k] = dv.getInt8(off); break;
                case 5121: out[i * ncomp + k] = dv.getUint8(off); break;
                case 5122: out[i * ncomp + k] = dv.getInt16(off, true); break;
                case 5123: out[i * ncomp + k] = dv.getUint16(off, true); break;
                case 5125: out[i * ncomp + k] = dv.getUint32(off, true); break;
                case 5126: out[i * ncomp + k] = dv.getFloat32(off, true); break;
            }
        }
    }
    return out;
}

function toNormalizedFloatArray(arr, componentType, normalized) {
    if (arr instanceof Float32Array) return arr;
    const out = new Float32Array(arr.length);
    let scale = 1;
    if (normalized) {
        if (componentType === 5121) scale = 1 / 255;
        else if (componentType === 5123) scale = 1 / 65535;
        else if (componentType === 5120) scale = 1 / 127;
        else if (componentType === 5122) scale = 1 / 32767;
    }
    for (let i = 0; i < arr.length; i++) out[i] = arr[i] * scale;
    return out;
}

function parseGlbChunks(buffer) {
    const dv = new DataView(buffer);
    if (dv.byteLength < 20 || dv.getUint32(0, true) !== 0x46546C67 || dv.getUint32(4, true) !== 2) {
        throw new Error('Invalid GLB 2.0 header');
    }
    let offset = 12;
    let gltf = null;
    let bin = new Uint8Array(0);
    while (offset + 8 <= dv.byteLength) {
        const chunkLen = dv.getUint32(offset, true);
        const chunkType = dv.getUint32(offset + 4, true);
        const chunkStart = offset + 8;
        if (chunkType === 0x4E4F534A) {
            gltf = JSON.parse(new TextDecoder('utf-8').decode(new Uint8Array(buffer, chunkStart, chunkLen)));
        } else if (chunkType === 0x004E4942) {
            bin = new Uint8Array(buffer, chunkStart, chunkLen);
        }
        offset = chunkStart + chunkLen;
    }
    if (!gltf) throw new Error('GLB missing JSON chunk');
    return { gltf, bin };
}

async function decodeGlbImage(bytes, mimeType) {
    const blob = new Blob([bytes], { type: mimeType || 'image/png' });
    if (typeof createImageBitmap === 'function') {
        try {
            return await createImageBitmap(blob);
        } catch {
            // Fall through to HTMLImageElement if createImageBitmap rejects.
        }
    }
    const url = URL.createObjectURL(blob);
    try {
        const img = await new Promise((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = reject;
            el.src = url;
        });
        return img;
    } finally {
        URL.revokeObjectURL(url);
    }
}

function applyGltfSampler(tex, sampler) {
    const wrapMap = { 33071: THREE.ClampToEdgeWrapping, 33648: THREE.MirroredRepeatWrapping, 10497: THREE.RepeatWrapping };
    tex.wrapS = wrapMap[sampler?.wrapS] || THREE.RepeatWrapping;
    tex.wrapT = wrapMap[sampler?.wrapT] || THREE.RepeatWrapping;
    tex.flipY = false;
}

async function buildGltfMaterials(gltf, bin) {
    const mats = gltf.materials || [];
    const textures = gltf.textures || [];
    const images = gltf.images || [];
    const samplers = gltf.samplers || [];
    const cache = new Map();

    async function loadTex(texInfo, srgb) {
        if (!texInfo || texInfo.index === undefined) return null;
        const texDef = textures[texInfo.index];
        if (!texDef || texDef.source === undefined) return null;
        const key = `${texDef.source}:${texDef.sampler ?? -1}:${srgb ? 1 : 0}`;
        if (cache.has(key)) return cache.get(key);

        const imgDef = images[texDef.source];
        const bv = gltf.bufferViews[imgDef.bufferView];
        const bytes = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength);
        const bitmap = await decodeGlbImage(bytes, imgDef.mimeType);
        const tex = new THREE.Texture(bitmap);
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        applyGltfSampler(tex, samplers[texDef.sampler]);
        tex.needsUpdate = true;
        cache.set(key, tex);
        return tex;
    }

    const result = [];
    for (const m of mats) {
        const pbr = m.pbrMetallicRoughness || {};
        const bcFactor = pbr.baseColorFactor || [1, 1, 1, 1];
        const metallic = pbr.metallicFactor !== undefined ? pbr.metallicFactor : 1.0;
        const roughness = pbr.roughnessFactor !== undefined ? pbr.roughnessFactor : 1.0;
        const emFactor = m.emissiveFactor || [0, 0, 0];
        const hasEmissive = emFactor[0] > 0 || emFactor[1] > 0 || emFactor[2] > 0;

        // Many Sketchfab/OBJ-converted GLBs pack an AO map into emissiveTexture while leaving
        // emissiveFactor at default [0,0,0]. Per glTF 2.0 spec, skip emissiveMap when factor is 0.
        const [map, mrMap, normalMap, aoMap, emissiveMap] = await Promise.all([
            loadTex(pbr.baseColorTexture, true),
            loadTex(pbr.metallicRoughnessTexture, false),
            loadTex(m.normalTexture, false),
            loadTex(m.occlusionTexture, false),
            hasEmissive ? loadTex(m.emissiveTexture, true) : Promise.resolve(null)
        ]);

        const mat = new THREE.MeshStandardMaterial({
            name: m.name || '',
            color: new THREE.Color(bcFactor[0], bcFactor[1], bcFactor[2]).multiplyScalar(1.28),
            map,
            roughness: Math.min(1, roughness * 1.1),
            roughnessMap: mrMap,
            metalness: metallic,
            metalnessMap: metallic > 0 ? mrMap : null,
            normalMap,
            aoMap,
            aoMapIntensity: Math.min(0.35, m.occlusionTexture?.strength ?? 0.35),
            emissive: new THREE.Color(emFactor[0], emFactor[1], emFactor[2]),
            emissiveMap,
            side: m.doubleSided ? THREE.DoubleSide : THREE.FrontSide
        });
        if (m.alphaMode === 'MASK') {
            mat.alphaTest = m.alphaCutoff ?? 0.5;
        } else if (m.alphaMode === 'BLEND' || bcFactor[3] < 0.999) {
            mat.transparent = true;
            mat.opacity = bcFactor[3];
        }
        result.push(mat);
    }
    return result;
}

function getNodeLocalMatrix(node) {
    const m = new THREE.Matrix4();
    if (node.matrix) {
        m.fromArray(node.matrix);
        return m;
    }
    const t = node.translation ? new THREE.Vector3().fromArray(node.translation) : new THREE.Vector3();
    const q = node.rotation ? new THREE.Quaternion().fromArray(node.rotation) : new THREE.Quaternion();
    const s = node.scale ? new THREE.Vector3().fromArray(node.scale) : new THREE.Vector3(1, 1, 1);
    return m.compose(t, q, s);
}

function collectMeshPrimitives(gltf, bin) {
    const nodes = gltf.nodes || [];
    const meshes = gltf.meshes || [];
    const sceneIndex = gltf.scene ?? 0;
    const roots = gltf.scenes?.[sceneIndex]?.nodes || (nodes.length ? [0] : []);
    const entries = [];

    function walk(nodeIndex, parentMatrix) {
        const node = nodes[nodeIndex];
        if (!node) return;
        const world = parentMatrix.clone().multiply(getNodeLocalMatrix(node));
        if (node.mesh !== undefined && meshes[node.mesh]) {
            const meshDef = meshes[node.mesh];
            for (const prim of meshDef.primitives || []) {
                if (prim.attributes?.POSITION === undefined) continue;
                const posAcc = gltf.accessors[prim.attributes.POSITION];
                const posRaw = readGltfAccessor(gltf, bin, prim.attributes.POSITION);
                const pos = toNormalizedFloatArray(posRaw, posAcc.componentType, posAcc.normalized);

                let nrm = null;
                if (prim.attributes.NORMAL !== undefined) {
                    const acc = gltf.accessors[prim.attributes.NORMAL];
                    nrm = toNormalizedFloatArray(readGltfAccessor(gltf, bin, prim.attributes.NORMAL), acc.componentType, acc.normalized);
                }
                let uv = null;
                if (prim.attributes.TEXCOORD_0 !== undefined) {
                    const acc = gltf.accessors[prim.attributes.TEXCOORD_0];
                    uv = toNormalizedFloatArray(readGltfAccessor(gltf, bin, prim.attributes.TEXCOORD_0), acc.componentType, acc.normalized);
                }
                let tan = null;
                if (prim.attributes.TANGENT !== undefined) {
                    const acc = gltf.accessors[prim.attributes.TANGENT];
                    tan = toNormalizedFloatArray(readGltfAccessor(gltf, bin, prim.attributes.TANGENT), acc.componentType, acc.normalized);
                }
                let col = null;
                if (prim.attributes.COLOR_0 !== undefined) {
                    const acc = gltf.accessors[prim.attributes.COLOR_0];
                    col = toNormalizedFloatArray(readGltfAccessor(gltf, bin, prim.attributes.COLOR_0), acc.componentType, acc.normalized);
                }
                let indices = null;
                if (prim.indices !== undefined) {
                    indices = Array.from(readGltfAccessor(gltf, bin, prim.indices));
                } else {
                    const count = pos.length / 3;
                    indices = Array.from({ length: count }, (_, i) => i);
                }
                entries.push({
                    name: meshDef.name || node.name || `part_${entries.length}`,
                    materialIndex: prim.material ?? 0,
                    worldMatrix: world,
                    pos, nrm, uv, tan, col, indices
                });
            }
        }
        for (const child of node.children || []) walk(child, world);
    }

    const identity = new THREE.Matrix4();
    for (const root of roots) walk(root, identity);
    return entries;
}

function normalizeMeshEntries(entries) {
    const box = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const e of entries) {
        for (let i = 0; i < e.pos.length; i += 3) {
            v.set(e.pos[i], e.pos[i + 1], e.pos[i + 2]).applyMatrix4(e.worldMatrix);
            box.expandByPoint(v);
        }
    }
    const rawHeight = Math.max(0.01, box.max.y - box.min.y);
    const scale = PLAYER_MODEL_HEIGHT / rawHeight;
    const centerX = (box.min.x + box.max.x) * 0.5;

    // Center Z over the boots rather than backpack overhang so character pivots cleanly on feet.
    let footZSum = 0, footCount = 0;
    const footThresh = box.min.y + rawHeight * 0.08;
    for (const e of entries) {
        for (let i = 0; i < e.pos.length; i += 3) {
            v.set(e.pos[i], e.pos[i + 1], e.pos[i + 2]).applyMatrix4(e.worldMatrix);
            if (v.y <= footThresh) { footZSum += v.z; footCount++; }
        }
    }
    const centerZ = footCount ? footZSum / footCount : (box.min.z + box.max.z) * 0.5;
    const yOffset = PLAYER_FEET_LOCAL_Y - box.min.y * scale;
    const normMat = new THREE.Matrix4().makeTranslation(-centerX * scale, yOffset, -centerZ * scale)
        .multiply(new THREE.Matrix4().makeScale(scale, scale, scale));

    const nrmMat = new THREE.Matrix3();
    const linMat = new THREE.Matrix3();
    const t = new THREE.Vector3();

    for (const e of entries) {
        const combined = normMat.clone().multiply(e.worldMatrix);
        nrmMat.getNormalMatrix(combined);
        linMat.setFromMatrix4(combined);
        const detSign = linMat.determinant() < 0 ? -1 : 1;

        const outPos = new Float32Array(e.pos.length);
        for (let i = 0; i < e.pos.length; i += 3) {
            v.set(e.pos[i], e.pos[i + 1], e.pos[i + 2]).applyMatrix4(combined);
            outPos[i] = v.x; outPos[i + 1] = v.y; outPos[i + 2] = v.z;
        }
        e.pos = outPos;

        if (e.nrm) {
            const outNrm = new Float32Array(e.nrm.length);
            for (let i = 0; i < e.nrm.length; i += 3) {
                t.set(e.nrm[i], e.nrm[i + 1], e.nrm[i + 2]).applyMatrix3(nrmMat).normalize();
                outNrm[i] = t.x; outNrm[i + 1] = t.y; outNrm[i + 2] = t.z;
            }
            e.nrm = outNrm;
        }

        if (e.tan) {
            const outTan = new Float32Array(e.tan.length);
            for (let i = 0; i < e.tan.length; i += 4) {
                t.set(e.tan[i], e.tan[i + 1], e.tan[i + 2]).applyMatrix3(linMat).normalize();
                outTan[i] = t.x; outTan[i + 1] = t.y; outTan[i + 2] = t.z;
                outTan[i + 3] = e.tan[i + 3] * detSign;
            }
            e.tan = outTan;
        }
    }
}

function findConnectedComponents(pos, indices) {
    const vCount = pos.length / 3;
    const posMap = new Map();
    const canon = new Int32Array(vCount);
    for (let i = 0; i < vCount; i++) {
        const key = `${Math.round(pos[i * 3] * 10000)},${Math.round(pos[i * 3 + 1] * 10000)},${Math.round(pos[i * 3 + 2] * 10000)}`;
        let id = posMap.get(key);
        if (id === undefined) { id = posMap.size; posMap.set(key, id); }
        canon[i] = id;
    }
    const parent = new Int32Array(posMap.size);
    for (let i = 0; i < parent.length; i++) parent[i] = i;
    function find(x) {
        while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
        return x;
    }
    function unite(a, b) {
        const ra = find(a), rb = find(b);
        if (ra !== rb) parent[rb] = ra;
    }
    for (let i = 0; i < indices.length; i += 3) {
        const c0 = canon[indices[i]], c1 = canon[indices[i + 1]], c2 = canon[indices[i + 2]];
        unite(c0, c1);
        unite(c1, c2);
    }
    const groups = new Map();
    for (let i = 0; i < vCount; i++) {
        const root = find(canon[i]);
        let g = groups.get(root);
        if (!g) { g = []; groups.set(root, g); }
        g.push(i);
    }
    const comps = [];
    for (const verts of groups.values()) {
        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        let sx = 0, sy = 0, sz = 0;
        for (const vi of verts) {
            const x = pos[vi * 3], y = pos[vi * 3 + 1], z = pos[vi * 3 + 2];
            sx += x; sy += y; sz += z;
            if (x < minX) minX = x; if (x > maxX) maxX = x;
            if (y < minY) minY = y; if (y > maxY) maxY = y;
            if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
        }
        const n = verts.length;
        comps.push({
            verts,
            min: [minX, minY, minZ],
            max: [maxX, maxY, maxZ],
            center: [sx / n, sy / n, sz / n]
        });
    }
    return comps;
}

function detectHumanoidLandmarks(entries) {
    // Default proportions for a 1.80 m humanoid grounded at y = -0.80.
    const lm = {
        hipsY: 0.06, spineY: 0.22, chestY: 0.43, neckY: 0.69,
        shoulderX: 0.175, shoulderY: 0.565, shoulderZ: -0.045,
        elbowX: 0.395, elbowY: 0.365, elbowZ: -0.065,
        wristX: 0.542, wristY: 0.234, wristZ: -0.055,
        handTipX: 0.67, handTipY: 0.12, handTipZ: -0.05,
        hipX: 0.105, hipY: 0.03, hipZ: -0.01,
        kneeX: 0.135, kneeY: -0.305, kneeZ: 0.015,
        ankleX: 0.155, ankleY: -0.635, ankleZ: -0.02
    };

    // Refine arm axis (shoulder -> elbow -> wrist -> tip) directly from lateral arm vertices.
    const armVerts = [];
    for (const e of entries) {
        for (let i = 0; i < e.pos.length; i += 3) {
            const x = e.pos[i], y = e.pos[i + 1], z = e.pos[i + 2];
            if (Math.abs(x) > 0.28 && y > -0.15 && y < 0.75) {
                armVerts.push([Math.abs(x), y, z]);
            }
        }
    }
    if (armVerts.length > 40) {
        let maxAbsX = 0;
        for (const p of armVerts) if (p[0] > maxAbsX) maxAbsX = p[0];
        const avgSlice = (x0, x1) => {
            let sx = 0, sy = 0, sz = 0, c = 0;
            for (const p of armVerts) {
                if (p[0] >= x0 && p[0] <= x1) { sx += p[0]; sy += p[1]; sz += p[2]; c++; }
            }
            return c ? [sx / c, sy / c, sz / c] : null;
        };
        const outer = avgSlice(maxAbsX * 0.74, maxAbsX * 0.86);
        const mid = avgSlice(maxAbsX * 0.50, maxAbsX * 0.64);
        const tip = avgSlice(maxAbsX * 0.88, maxAbsX);
        if (outer && mid && outer[0] > mid[0] + 0.05) {
            lm.elbowX = mid[0]; lm.elbowY = mid[1]; lm.elbowZ = mid[2];
            lm.wristX = outer[0]; lm.wristY = outer[1]; lm.wristZ = outer[2];
            if (tip) { lm.handTipX = tip[0]; lm.handTipY = tip[1]; lm.handTipZ = tip[2]; }
            const tSh = (lm.shoulderX - mid[0]) / (outer[0] - mid[0]);
            lm.shoulderY = THREE.MathUtils.clamp(mid[1] + tSh * (outer[1] - mid[1]), 0.45, 0.66);
            lm.shoulderZ = mid[2] + tSh * (outer[2] - mid[2]);
        }
    }
    return lm;
}

function buildBoneData(lm) {
    const specs = [
        { name: 'hips', parent: null, pos: [0, lm.hipsY, 0] },
        { name: 'spine', parent: 'hips', pos: [0, lm.spineY, -0.02] },
        { name: 'chest', parent: 'spine', pos: [0, lm.chestY, -0.03] },
        { name: 'head', parent: 'chest', pos: [0, lm.neckY, 0.01] },
        { name: 'armR', parent: 'chest', pos: [-lm.shoulderX, lm.shoulderY, lm.shoulderZ] },
        { name: 'foreR', parent: 'armR', pos: [-lm.elbowX, lm.elbowY, lm.elbowZ] },
        { name: 'handR', parent: 'foreR', pos: [-lm.wristX, lm.wristY, lm.wristZ] },
        { name: 'armL', parent: 'chest', pos: [lm.shoulderX, lm.shoulderY, lm.shoulderZ] },
        { name: 'foreL', parent: 'armL', pos: [lm.elbowX, lm.elbowY, lm.elbowZ] },
        { name: 'handL', parent: 'foreL', pos: [lm.wristX, lm.wristY, lm.wristZ] },
        { name: 'thighR', parent: 'hips', pos: [-lm.hipX, lm.hipY, lm.hipZ] },
        { name: 'shinR', parent: 'thighR', pos: [-lm.kneeX, lm.kneeY, lm.kneeZ] },
        { name: 'footR', parent: 'shinR', pos: [-lm.ankleX, lm.ankleY, lm.ankleZ] },
        { name: 'thighL', parent: 'hips', pos: [lm.hipX, lm.hipY, lm.hipZ] },
        { name: 'shinL', parent: 'thighL', pos: [lm.kneeX, lm.kneeY, lm.kneeZ] },
        { name: 'footL', parent: 'shinL', pos: [lm.ankleX, lm.ankleY, lm.ankleZ] }
    ];
    const indexByName = Object.fromEntries(specs.map((s, i) => [s.name, i]));
    const worldPos = specs.map(s => new THREE.Vector3().fromArray(s.pos));
    const localPos = specs.map((s, i) => {
        if (!s.parent) return worldPos[i].clone();
        return worldPos[i].clone().sub(worldPos[indexByName[s.parent]]);
    });
    const inverses = worldPos.map(p => new THREE.Matrix4().makeTranslation(-p.x, -p.y, -p.z));
    return { specs, indexByName, worldPos, localPos, inverses };
}

function smoothstep(a, b, x) {
    const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
}

function computeSkinAttributes(entry, matName, lm, boneIdx) {
    const pos = entry.pos;
    const vCount = pos.length / 3;
    const skinIndices = new Uint16Array(vCount * 4);
    const skinWeights = new Float32Array(vCount * 4);
    const comps = findConnectedComponents(pos, entry.indices);

    const setVert = (vi, pairs) => {
        // Keep up to 4 non-zero weights, normalized to sum 1.
        pairs.sort((a, b) => b[1] - a[1]);
        let sum = 0;
        for (let k = 0; k < Math.min(4, pairs.length); k++) sum += pairs[k][1];
        if (sum <= 0) {
            skinIndices[vi * 4] = boneIdx.chest;
            skinWeights[vi * 4] = 1;
            return;
        }
        for (let k = 0; k < Math.min(4, pairs.length); k++) {
            skinIndices[vi * 4 + k] = pairs[k][0];
            skinWeights[vi * 4 + k] = pairs[k][1] / sum;
        }
    };

    const isHelmetMat = /helmet|head|visor|hair|face/i.test(matName);
    const isArmMat = /^material$|arm|glove|sleeve|hand/i.test(matName);
    const isPantsMat = /pant|leg|boot|shoe|trouser/i.test(matName);
    const isRigidGearMat = /gear|jumpjet|pack|vest|pouch/i.test(matName);

    const assignTorsoVert = (vi, y) => {
        if (y < lm.spineY - 0.06) {
            const t = smoothstep(lm.hipsY, lm.spineY - 0.06, y);
            setVert(vi, [[boneIdx.hips, 1 - t], [boneIdx.spine, t]]);
        } else if (y < lm.chestY - 0.04) {
            const t = smoothstep(lm.spineY - 0.06, lm.chestY - 0.04, y);
            setVert(vi, [[boneIdx.spine, 1 - t], [boneIdx.chest, t]]);
        } else {
            setVert(vi, [[boneIdx.chest, 1]]);
        }
    };

    for (const comp of comps) {
        const [cx, cy, cz] = comp.center;
        const [minX, minY] = comp.min;
        const [maxX, maxY] = comp.max;

        // 1. Head / Helmet (exclude rear backpack gear antennas behind z < -0.10 in gear material)
        const isHeadComp = isHelmetMat || (!isRigidGearMat && !isArmMat && cy > lm.neckY + 0.02 && Math.abs(cx) < 0.16 && cz > -0.10);
        if (isHeadComp) {
            for (const vi of comp.verts) {
                const y = pos[vi * 3 + 1];
                if (y >= lm.neckY + 0.03) {
                    setVert(vi, [[boneIdx.head, 1]]);
                } else {
                    const t = smoothstep(lm.neckY - 0.06, lm.neckY + 0.03, y);
                    setVert(vi, [[boneIdx.chest, 1 - t], [boneIdx.head, t]]);
                }
            }
            continue;
        }

        // 2. Arms (shoulder pads, sleeves, forearms, hands)
        const isArmComp = isArmMat || (!isRigidGearMat && !isPantsMat && Math.abs(cx) > 0.22 && cy > 0.0 && cy < lm.neckY + 0.02);
        if (isArmComp) {
            const isLeft = cx >= 0;
            const bArm = isLeft ? boneIdx.armL : boneIdx.armR;
            const bFore = isLeft ? boneIdx.foreL : boneIdx.foreR;
            const bHand = isLeft ? boneIdx.handL : boneIdx.handR;
            const sign = isLeft ? 1 : -1;

            // Shoulder armor plates stay semi-rigid so they float cleanly over the shoulder joint.
            const isShoulderPad = minY > lm.shoulderY - 0.06 && maxY > lm.shoulderY + 0.03 && Math.abs(cx) < lm.elbowX - 0.05;
            if (isShoulderPad) {
                for (const vi of comp.verts) setVert(vi, [[bArm, 0.72], [boneIdx.chest, 0.28]]);
                continue;
            }

            const sh = new THREE.Vector3(sign * lm.shoulderX, lm.shoulderY, lm.shoulderZ);
            const el = new THREE.Vector3(sign * lm.elbowX, lm.elbowY, lm.elbowZ);
            const wr = new THREE.Vector3(sign * lm.wristX, lm.wristY, lm.wristZ);
            const armDir = el.clone().sub(sh).normalize();
            const foreDir = wr.clone().sub(el).normalize();
            const upperLen = el.distanceTo(sh);
            const foreLen = wr.distanceTo(el);

            for (const vi of comp.verts) {
                const x = pos[vi * 3], y = pos[vi * 3 + 1], z = pos[vi * 3 + 2];
                const absX = Math.abs(x);
                const p = new THREE.Vector3(x, y, z);
                const sUpper = p.clone().sub(sh).dot(armDir);
                const sFore = p.clone().sub(el).dot(foreDir);

                if (absX < lm.shoulderX + 0.05) {
                    const t = smoothstep(lm.shoulderX - 0.06, lm.shoulderX + 0.05, absX);
                    setVert(vi, [[boneIdx.chest, 1 - t], [bArm, t]]);
                } else if (sUpper < upperLen - 0.045) {
                    setVert(vi, [[bArm, 1]]);
                } else if (sFore < 0.045) {
                    const t = smoothstep(-0.045, 0.045, sFore);
                    setVert(vi, [[bArm, 1 - t], [bFore, t]]);
                } else if (sFore < foreLen - 0.025) {
                    setVert(vi, [[bFore, 1]]);
                } else if (sFore < foreLen + 0.025) {
                    const t = smoothstep(foreLen - 0.025, foreLen + 0.025, sFore);
                    setVert(vi, [[bFore, 1 - t], [bHand, t]]);
                } else {
                    setVert(vi, [[bHand, 1]]);
                }
            }
            continue;
        }

        // 3. Legs & pelvis
        const isLegComp = isPantsMat || cy < lm.hipsY - 0.03;
        if (isLegComp) {
            const spansBothSides = minX < -0.05 && maxX > 0.05;
            const isKneepad = !spansBothSides && maxY < lm.hipY - 0.15 && minY > lm.ankleY + 0.15 && comp.verts.length < 150 && Math.abs(cy - lm.kneeY) < 0.12 && comp.min[2] > 0.02;
            if (isKneepad) {
                const bShin = cx >= 0 ? boneIdx.shinL : boneIdx.shinR;
                const bThigh = cx >= 0 ? boneIdx.thighL : boneIdx.thighR;
                for (const vi of comp.verts) setVert(vi, [[bShin, 0.72], [bThigh, 0.28]]);
                continue;
            }
            for (const vi of comp.verts) {
                const x = pos[vi * 3], y = pos[vi * 3 + 1];
                const isLeft = x >= 0;
                const bThigh = isLeft ? boneIdx.thighL : boneIdx.thighR;
                const bShin = isLeft ? boneIdx.shinL : boneIdx.shinR;
                const bFoot = isLeft ? boneIdx.footL : boneIdx.footR;

                if (y > lm.hipY + 0.02) {
                    setVert(vi, [[boneIdx.hips, 1]]);
                } else if (y > lm.hipY - 0.10) {
                    const wLeg = smoothstep(lm.hipY + 0.02, lm.hipY - 0.10, y);
                    const wSide = smoothstep(0.0, 0.04, Math.abs(x));
                    const wThigh = wLeg * (0.5 + 0.5 * wSide);
                    setVert(vi, [[boneIdx.hips, 1 - wThigh], [bThigh, wThigh]]);
                } else if (y > lm.kneeY + 0.055) {
                    setVert(vi, [[bThigh, 1]]);
                } else if (y > lm.kneeY - 0.055) {
                    const t = smoothstep(lm.kneeY + 0.055, lm.kneeY - 0.055, y);
                    setVert(vi, [[bThigh, 1 - t], [bShin, t]]);
                } else if (y > lm.ankleY + 0.03) {
                    setVert(vi, [[bShin, 1]]);
                } else if (y > lm.ankleY - 0.02) {
                    const t = smoothstep(lm.ankleY + 0.03, lm.ankleY - 0.02, y);
                    setVert(vi, [[bShin, 1 - t], [bFoot, t]]);
                } else {
                    setVert(vi, [[bFoot, 1]]);
                }
            }
            continue;
        }

        // 4. Rigid gear/jumpjet pieces stay undeformed on their nearest spine/chest/hip bone.
        if (isRigidGearMat) {
            const targetBone = cy < lm.spineY - 0.06 ? boneIdx.hips : cy < lm.chestY - 0.14 ? boneIdx.spine : boneIdx.chest;
            for (const vi of comp.verts) setVert(vi, [[targetBone, 1]]);
            continue;
        }

        // 5. Torso cloth/armor
        for (const vi of comp.verts) assignTorsoVert(vi, pos[vi * 3 + 1]);
    }

    return { skinIndices, skinWeights };
}

function buildRiggedTemplate(gltf, bin, materials) {
    const entries = collectMeshPrimitives(gltf, bin);
    if (!entries.length) throw new Error('GLB contains no mesh primitives');
    normalizeMeshEntries(entries);
    const landmarks = detectHumanoidLandmarks(entries);
    const boneData = buildBoneData(landmarks);

    const parts = entries.map(entry => {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(entry.pos, 3));
        if (entry.nrm) geometry.setAttribute('normal', new THREE.Float32BufferAttribute(entry.nrm, 3));
        if (entry.uv) geometry.setAttribute('uv', new THREE.Float32BufferAttribute(entry.uv, 2));
        if (entry.tan) geometry.setAttribute('tangent', new THREE.Float32BufferAttribute(entry.tan, 4));
        if (entry.col) geometry.setAttribute('color', new THREE.Float32BufferAttribute(entry.col, entry.col.length / (entry.pos.length / 3)));
        geometry.setIndex(entry.indices);
        if (!entry.nrm) geometry.computeVertexNormals();

        const mat = materials[entry.materialIndex] || materials[0] || new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.6 });
        if (entry.col && !mat.vertexColors) mat.vertexColors = true;

        const { skinIndices, skinWeights } = computeSkinAttributes(entry, mat.name, landmarks, boneData.indexByName);
        geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
        geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
        geometry.computeBoundingBox();
        geometry.computeBoundingSphere();
        return { name: entry.name, geometry, material: mat };
    });

    return { parts, landmarks, boneData };
}

function buildPlayerRigInstance(template, color) {
    const rigGroup = new THREE.Group();
    rigGroup.name = 'PlayerRigRoot';
    const { boneData, parts, landmarks } = template;

    const bones = boneData.specs.map((spec, i) => {
        const bone = new THREE.Bone();
        bone.name = spec.name;
        bone.position.copy(boneData.localPos[i]);
        return bone;
    });
    const boneMap = {};
    bones.forEach((b, i) => {
        boneMap[b.name] = b;
        const p = boneData.specs[i].parent;
        if (p) boneMap[p].add(b);
        else rigGroup.add(b);
    });

    rigGroup.updateMatrixWorld(true);
    const boneInverses = boneData.inverses.map(m => m.clone());
    const skeleton = new THREE.Skeleton(bones, boneInverses);
    const isOrangeTeam = color === 0xca733d;
    const teamWarm = isOrangeTeam ? new THREE.Color(color) : null;
    const meshes = [];
    const bindIdentity = new THREE.Matrix4();

    for (const part of parts) {
        let material = part.material;
        if (teamWarm) {
            material = material.clone();
            if (/helmet|torso|jumpjet/i.test(material.name)) {
                material.color.lerp(teamWarm, 0.35);
            }
        }
        const mesh = new THREE.SkinnedMesh(part.geometry, material);
        mesh.name = part.name;
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        rigGroup.add(mesh);
        mesh.bind(skeleton, bindIdentity);
        meshes.push(mesh);
    }

    return { rigGroup, skeleton, bones: boneMap, meshes, landmarks };
}

function hydratePlayerModel(target, color) {
    if (!playerModelTemplate) return;
    target.clear();
    const instance = buildPlayerRigInstance(playerModelTemplate, color);
    target.add(instance.rigGroup);
    target.userData.rigRoot = instance.rigGroup;
    target.userData.skeleton = instance.skeleton;
    target.userData.bones = instance.bones;
    target.userData.skinnedMeshes = instance.meshes;
    target.userData.landmarks = instance.landmarks;
    target.userData.loadedFromGlb = true;
    target.userData.boundsCache = {};
    if (typeof applyInitialCombatPose === 'function') applyInitialCombatPose(target);
    if (typeof target.userData.onModelReady === 'function') target.userData.onModelReady(target);
}

async function fetchPlayerModelBuffer(url) {
    if (location.protocol === 'file:' && typeof window.embeddedPlayerModelData === 'string') {
        return decodeBase64Bytes(window.embeddedPlayerModelData);
    }
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) throw new Error(`HTTP ${response.status} loading ${url}`);
    return response.arrayBuffer();
}

async function loadPlayerModelAsset(url = PLAYER_MODEL_PATH) {
    if (playerModelTemplate) return playerModelTemplate;
    if (playerModelLoadPromise) return playerModelLoadPromise;
    playerModelLoadPromise = (async () => {
        const buffer = await fetchPlayerModelBuffer(url);
        const { gltf, bin } = parseGlbChunks(buffer);
        const materials = await buildGltfMaterials(gltf, bin);
        playerModelTemplate = buildRiggedTemplate(gltf, bin, materials);
        for (const pending of pendingPlayerModels) {
            hydratePlayerModel(pending.model, pending.color);
        }
        pendingPlayerModels.clear();
        return playerModelTemplate;
    })().catch(error => {
        playerModelLoadPromise = null;
        console.error('Failed to load player model GLB:', error);
        return null;
    });
    return playerModelLoadPromise;
}

function createScoutPlayerModel(color) {
    const model = new THREE.Group();
    model.name = 'Scout_Player';
    model.userData.teamColor = color;
    if (playerModelTemplate) {
        hydratePlayerModel(model, color);
    } else {
        pendingPlayerModels.add({ model, color });
        loadPlayerModelAsset();
    }
    return model;
}

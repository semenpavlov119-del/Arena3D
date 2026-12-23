/**
 * Bake assets/enemies/fbx/*.fbx into:
 *   - assets/enemies/enemy_soldier.glb (compact indexed GLB 2.0 with 1024px WebP + 6 in-place animations)
 *   - enemy-model-data.js (embedded base64 GLB fallback with 512px WebP for file:// WebGL)
 *
 * Run with: node tools/bake-enemies.mjs
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../tests/helpers/arena-harness.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const FBX_DIR = path.join(REPO_ROOT, 'assets', 'enemies', 'fbx');
const OUT_GLB = path.join(REPO_ROOT, 'assets', 'enemies', 'enemy_soldier.glb');
const OUT_DATA_JS = path.join(REPO_ROOT, 'enemy-model-data.js');

const CLIP_DEFS = [
    { key: 'idle', file: 'idle.fbx', mode: 'inplace' },
    { key: 'run', file: 'crouched_run.fbx', mode: 'detrendZ' },
    { key: 'walkLeft', file: 'walk_left.fbx', mode: 'detrendX' },
    { key: 'walkRight', file: 'walk_right.fbx', mode: 'detrendX' },
    { key: 'shoot', file: 'gunplay.fbx', mode: 'inplace' },
    { key: 'climb', file: 'climbing_a_rope.fbx', mode: 'detrendClimb' }
];

function extractAndCompressTextures(fbxPath) {
    const buf = fs.readFileSync(fbxPath);
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const start = buf.indexOf(pngSig);
    if (start < 0) throw new Error('Embedded PNG not found in ' + fbxPath);
    const iend = buf.indexOf(Buffer.from('IEND'), start);
    if (iend < 0) throw new Error('Embedded PNG IEND not found in ' + fbxPath);
    const pngBytes = buf.subarray(start, iend + 8);

    const pyScript = `
import sys, io, json, base64
from PIL import Image
raw = sys.stdin.buffer.read()
img = Image.open(io.BytesIO(raw)).convert('RGB')
out = {}
for label, sz, q in [('hi', 1024, 84), ('lo', 512, 80)]:
    b = io.BytesIO()
    img.resize((sz, sz), Image.LANCZOS).save(b, format='WEBP', quality=q)
    out[label] = base64.b64encode(b.getvalue()).decode('ascii')
sys.stdout.write(json.dumps(out))
`;
    const result = execFileSync('python', ['-c', pyScript], { input: pngBytes, maxBuffer: 20 * 1024 * 1024 });
    const parsed = JSON.parse(result.toString('utf8'));
    return {
        hi: Buffer.from(parsed.hi, 'base64'),
        lo: Buffer.from(parsed.lo, 'base64')
    };
}

function buildGlb(payload, webpBytes) {
    const binParts = [];
    const bufferViews = [];
    const accessors = [];
    let byteOffset = 0;

    function pad4() {
        const rem = byteOffset % 4;
        if (rem !== 0) {
            const pad = Buffer.alloc(4 - rem);
            binParts.push(pad);
            byteOffset += pad.length;
        }
    }

    function addBufferView(buf, target) {
        pad4();
        const bvIndex = bufferViews.length;
        const bv = { buffer: 0, byteOffset, byteLength: buf.length };
        if (target !== undefined) bv.target = target;
        bufferViews.push(bv);
        binParts.push(buf);
        byteOffset += buf.length;
        return bvIndex;
    }

    function addAccessor(typedArr, componentType, type, count, target, includeMinMax = false) {
        const buf = Buffer.from(typedArr.buffer, typedArr.byteOffset, typedArr.byteLength);
        const bv = addBufferView(buf, target);
        const acc = { bufferView: bv, componentType, count, type };
        if (includeMinMax) {
            const width = type === 'VEC3' ? 3 : type === 'VEC4' ? 4 : type === 'VEC2' ? 2 : 1;
            const min = new Array(width).fill(Infinity);
            const max = new Array(width).fill(-Infinity);
            for (let i = 0; i < count; i++) {
                for (let k = 0; k < width; k++) {
                    const v = typedArr[i * width + k];
                    if (v < min[k]) min[k] = v;
                    if (v > max[k]) max[k] = v;
                }
            }
            acc.min = min;
            acc.max = max;
        }
        const idx = accessors.length;
        accessors.push(acc);
        return idx;
    }

    const posArr = new Float32Array(payload.positions);
    const nrmArr = new Float32Array(payload.normals);
    const uvArr = new Float32Array(payload.uvs);
    const jntArr = new Uint8Array(payload.skinIndices);
    const wgtArr = new Float32Array(payload.skinWeights);
    const idxArr = new Uint16Array(payload.indices);
    const ibmArr = new Float32Array(payload.inverseBindMatrices);

    const posAcc = addAccessor(posArr, 5126, 'VEC3', posArr.length / 3, 34962, true);
    const nrmAcc = addAccessor(nrmArr, 5126, 'VEC3', nrmArr.length / 3, 34962, false);
    const uvAcc = addAccessor(uvArr, 5126, 'VEC2', uvArr.length / 2, 34962, false);
    const jntAcc = addAccessor(jntArr, 5121, 'VEC4', jntArr.length / 4, 34962, false);
    const wgtAcc = addAccessor(wgtArr, 5126, 'VEC4', wgtArr.length / 4, 34962, false);
    const idxAcc = addAccessor(idxArr, 5123, 'SCALAR', idxArr.length, 34963, false);
    const ibmAcc = addAccessor(ibmArr, 5126, 'MAT4', ibmArr.length / 16, undefined, false);

    const imgBv = addBufferView(webpBytes, undefined);

    // Build glTF nodes: 0 = mesh node, 1..N = bone nodes
    const nodes = [{ name: 'EnemyMesh', mesh: 0, skin: 0 }];
    const boneNameToNode = new Map();
    for (let i = 0; i < payload.bones.length; i++) {
        const b = payload.bones[i];
        boneNameToNode.set(b.name, 1 + i);
        const node = {
            name: b.name,
            translation: b.position,
            rotation: b.quaternion,
            scale: b.scale
        };
        nodes.push(node);
    }
    const rootBoneNodes = [];
    for (let i = 0; i < payload.bones.length; i++) {
        const b = payload.bones[i];
        const nodeIdx = 1 + i;
        if (b.parentIndex >= 0) {
            const pNode = nodes[1 + b.parentIndex];
            if (!pNode.children) pNode.children = [];
            pNode.children.push(nodeIdx);
        } else {
            rootBoneNodes.push(nodeIdx);
        }
    }

    const jointNodes = payload.jointIndices.map(bi => 1 + bi);

    const animations = [];
    for (const clip of payload.clips) {
        const samplers = [];
        const channels = [];
        for (const tr of clip.tracks) {
            const nodeIdx = boneNameToNode.get(tr.boneName);
            if (nodeIdx === undefined) continue;
            const timeArr = new Float32Array(tr.times);
            const valArr = new Float32Array(tr.values);
            const inputAcc = addAccessor(timeArr, 5126, 'SCALAR', timeArr.length, undefined, true);
            const isPos = tr.property === 'position';
            const outputAcc = addAccessor(
                valArr,
                5126,
                isPos ? 'VEC3' : 'VEC4',
                tr.times.length,
                undefined,
                false
            );
            const samplerIdx = samplers.length;
            samplers.push({ input: inputAcc, interpolation: 'LINEAR', output: outputAcc });
            channels.push({
                sampler: samplerIdx,
                target: { node: nodeIdx, path: isPos ? 'translation' : 'rotation' }
            });
        }
        animations.push({ name: clip.name, samplers, channels });
    }

    pad4();
    const binBuf = Buffer.concat(binParts);

    const gltf = {
        asset: { version: '2.0', generator: 'Arena3D tools/bake-enemies.mjs' },
        extras: {
            enemyRig: {
                unitHeight: 1.0,
                clipMeta: payload.clipMeta
            }
        },
        scene: 0,
        scenes: [{ nodes: [0, ...rootBoneNodes] }],
        nodes,
        skins: [{ inverseBindMatrices: ibmAcc, joints: jointNodes, skeleton: rootBoneNodes[0] }],
        meshes: [{
            name: 'EnemySoldier',
            primitives: [{
                attributes: {
                    POSITION: posAcc,
                    NORMAL: nrmAcc,
                    TEXCOORD_0: uvAcc,
                    JOINTS_0: jntAcc,
                    WEIGHTS_0: wgtAcc
                },
                indices: idxAcc,
                material: 0
            }]
        }],
        materials: [{
            name: 'EnemyArmor',
            pbrMetallicRoughness: {
                baseColorTexture: { index: 0 },
                baseColorFactor: [1, 1, 1, 1],
                metallicFactor: 0.35,
                roughnessFactor: 0.45
            }
        }],
        textures: [{ source: 0, sampler: 0 }],
        samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }],
        images: [{ mimeType: 'image/webp', bufferView: imgBv }],
        animations,
        accessors,
        bufferViews,
        buffers: [{ byteLength: binBuf.length }]
    };

    let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
    const jsonPad = (4 - (jsonBuf.length % 4)) % 4;
    if (jsonPad) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(jsonPad, 0x20)]);

    const totalLen = 12 + 8 + jsonBuf.length + 8 + binBuf.length;
    const header = Buffer.alloc(12);
    header.writeUInt32LE(0x46546c67, 0); // 'glTF'
    header.writeUInt32LE(2, 4);
    header.writeUInt32LE(totalLen, 8);

    const jsonHeader = Buffer.alloc(8);
    jsonHeader.writeUInt32LE(jsonBuf.length, 0);
    jsonHeader.writeUInt32LE(0x4e4f534a, 4); // 'JSON'

    const binHeader = Buffer.alloc(8);
    binHeader.writeUInt32LE(binBuf.length, 0);
    binHeader.writeUInt32LE(0x004e4942, 4); // 'BIN\0'

    return Buffer.concat([header, jsonHeader, jsonBuf, binHeader, binBuf]);
}

async function extractFromFbxViaBrowser() {
    const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<script type="importmap">
{ "imports": { "three": "/vendor/three/three.module.js" } }
</script>
</head><body>
<script type="module">
import * as THREE from 'three';
import { FBXLoader } from '/vendor/three/examples/jsm/loaders/FBXLoader.js';

const loader = new FBXLoader();
const clipDefs = ${JSON.stringify(CLIP_DEFS)};

const loaded = [];
for (const def of clipDefs) {
    const obj = await loader.loadAsync('/assets/enemies/fbx/' + def.file);
    loaded.push({ def, obj });
}

const refObj = loaded[0].obj;
let refMesh = null;
refObj.traverse(o => { if (o.isSkinnedMesh) refMesh = o; });
if (!refMesh) throw new Error('No SkinnedMesh in idle.fbx');

// Measure exact deformed height in idle pose frame 0 so unitHeight === 1.0
refObj.updateMatrixWorld(true);
const idleMixer = new THREE.AnimationMixer(refObj);
idleMixer.clipAction(refObj.animations[0]).play();
idleMixer.update(0);
refObj.updateMatrixWorld(true);

const g = refMesh.geometry;
const posAttr = g.attributes.position;
const nrmAttr = g.attributes.normal;
const uvAttr = g.attributes.uv;
const siAttr = g.attributes.skinIndex;
const swAttr = g.attributes.skinWeight;

const tmpV = new THREE.Vector3();
let rawMinY = Infinity, rawMaxY = -Infinity;
for (let i = 0; i < posAttr.count; i += 4) {
    tmpV.fromBufferAttribute(posAttr, i);
    refMesh.applyBoneTransform(i, tmpV);
    tmpV.applyMatrix4(refMesh.matrixWorld);
    if (tmpV.y < rawMinY) rawMinY = tmpV.y;
    if (tmpV.y > rawMaxY) rawMaxY = tmpV.y;
}
const rawHeight = Math.max(1e-3, rawMaxY - rawMinY);
const S = 1.0 / rawHeight;

// Collect full bone tree starting from root bone (mixamorigHips)
const allBones = [];
const boneToIdx = new Map();
function collectBones(node, parentIdx) {
    if (node.isBone) {
        const idx = allBones.length;
        boneToIdx.set(node, idx);
        allBones.push({
            name: node.name,
            parentIndex: parentIdx,
            position: [node.position.x * S, node.position.y * S, node.position.z * S],
            quaternion: [node.quaternion.x, node.quaternion.y, node.quaternion.z, node.quaternion.w],
            scale: [node.scale.x, node.scale.y, node.scale.z]
        });
        for (const ch of node.children) collectBones(ch, idx);
    } else {
        for (const ch of node.children) collectBones(ch, parentIdx);
    }
}
// Use the bone tree rest pose (reload clean idle object so animation hasn't mutated rest bone poses)
const restObj = await loader.loadAsync('/assets/enemies/fbx/idle.fbx');
let restMesh = null;
restObj.traverse(o => { if (o.isSkinnedMesh) restMesh = o; });
restObj.updateMatrixWorld(true);
collectBones(restObj, -1);

// Note: map joint indices using bone names against restObj
const boneNameToIdx = new Map(allBones.map((b, i) => [b.name, i]));
const jointIndices = restMesh.skeleton.bones.map(b => {
    const idx = boneNameToIdx.get(b.name);
    if (idx === undefined) throw new Error('Missing bone in tree: ' + b.name);
    return idx;
});

// Scale inverseBindMatrices: S_mat * invBind * S_mat^-1 (scales translation elements 12..14 by S)
const inverseBindMatrices = [];
for (const m of restMesh.skeleton.boneInverses) {
    const e = m.elements.slice();
    e[12] *= S;
    e[13] *= S;
    e[14] *= S;
    for (let k = 0; k < 16; k++) inverseBindMatrices.push(Number(e[k].toFixed(6)));
}

// Bake vertices into normalized space: v' = S * (bindMatrix * v)
const bindMat = restMesh.bindMatrix;
const nrmMat = new THREE.Matrix3().getNormalMatrix(bindMat);
const vertMap = new Map();
const positions = [];
const normals = [];
const uvs = [];
const skinIndices = [];
const skinWeights = [];
const indices = [];
const vPos = new THREE.Vector3();
const vNrm = new THREE.Vector3();

for (let i = 0; i < posAttr.count; i++) {
    vPos.fromBufferAttribute(posAttr, i).applyMatrix4(bindMat).multiplyScalar(S);
    vNrm.fromBufferAttribute(nrmAttr, i).applyMatrix3(nrmMat).normalize();
    const u = uvAttr.getX(i);
    // Convert FBX bottom-left UV origin to standard glTF 2.0 top-left UV origin (flipY = false).
    const v = 1.0 - uvAttr.getY(i);
    const j0 = siAttr.getX(i), j1 = siAttr.getY(i), j2 = siAttr.getZ(i), j3 = siAttr.getW(i);
    let w0 = swAttr.getX(i), w1 = swAttr.getY(i), w2 = swAttr.getZ(i), w3 = swAttr.getW(i);
    const wSum = w0 + w1 + w2 + w3;
    if (wSum > 0) { w0 /= wSum; w1 /= wSum; w2 /= wSum; w3 /= wSum; }

    const key = [
        Math.round(vPos.x * 1e4), Math.round(vPos.y * 1e4), Math.round(vPos.z * 1e4),
        Math.round(vNrm.x * 1e3), Math.round(vNrm.y * 1e3), Math.round(vNrm.z * 1e3),
        Math.round(u * 1e4), Math.round(v * 1e4),
        j0, j1, j2, j3,
        Math.round(w0 * 1e3), Math.round(w1 * 1e3), Math.round(w2 * 1e3), Math.round(w3 * 1e3)
    ].join('|');

    let vi = vertMap.get(key);
    if (vi === undefined) {
        vi = positions.length / 3;
        vertMap.set(key, vi);
        positions.push(vPos.x, vPos.y, vPos.z);
        normals.push(vNrm.x, vNrm.y, vNrm.z);
        uvs.push(u, v);
        skinIndices.push(j0, j1, j2, j3);
        skinWeights.push(w0, w1, w2, w3);
    }
    indices.push(vi);
}

if (positions.length / 3 > 65535) throw new Error('Too many unique verts for uint16 indices: ' + (positions.length / 3));

// Measure per-clip deformed foot/head bounds & strip root motion cleanly
const clips = [];
const clipMeta = {};
const headBoneName = 'mixamorigHead';

for (const { def, obj } of loaded) {
    const clip = obj.animations[0];
    if (!clip) throw new Error('No animation in ' + def.file);
    let mesh = null;
    obj.traverse(o => { if (o.isSkinnedMesh) mesh = o; });
    const headBone = obj.getObjectByName(headBoneName);

    // Clone track data and strip root motion
    const tracks = [];
    for (const tr of clip.tracks) {
        const dotIdx = tr.name.lastIndexOf('.');
        const boneName = tr.name.slice(0, dotIdx);
        const prop = tr.name.slice(dotIdx + 1);
        if (prop !== 'position' && prop !== 'quaternion') continue;
        if (!boneNameToIdx.has(boneName)) continue;

        const times = Array.from(tr.times);
        const values = Array.from(tr.values);

        if (prop === 'position' && boneName === 'mixamorigHips') {
            const n = times.length;
            const dur = Math.max(1e-5, times[n - 1] - times[0]);
            const x0 = values[0], y0 = values[1], z0 = values[2];
            const x1 = values[(n - 1) * 3], y1 = values[(n - 1) * 3 + 1], z1 = values[(n - 1) * 3 + 2];

            // Scale positions to normalized space
            for (let i = 0; i < n; i++) {
                const a = (times[i] - times[0]) / dur;
                let x = values[i * 3];
                let y = values[i * 3 + 1];
                let z = values[i * 3 + 2];

                if (def.mode === 'detrendZ') {
                    z -= z0 + (z1 - z0) * a;
                    x -= (x0 + x1) * 0.5;
                } else if (def.mode === 'detrendX') {
                    x -= x0 + (x1 - x0) * a;
                    z -= (z0 + z1) * 0.5;
                } else if (def.mode === 'detrendClimb') {
                    y -= y0 + (y1 - y0) * a;
                    y += 106.0; // Anchor around standard standing hip height
                    x -= (x0 + x1) * 0.5;
                    // Keep natural climb reach motion relative to rope
                    z -= (z0 + z1) * 0.5;
                } else {
                    // In-place clips: center X/Z on mean
                    x -= (x0 + x1) * 0.5;
                    z -= (z0 + z1) * 0.5;
                }

                values[i * 3] = x * S;
                values[i * 3 + 1] = y * S;
                values[i * 3 + 2] = z * S;
            }
        }

        // Write cleaned track back temporarily so we can measure exact deformed foot/head Y
        if (prop === 'position' && boneName === 'mixamorigHips') {
            for (let k = 0; k < values.length; k++) tr.values[k] = values[k] / S;
        }
        tracks.push({ boneName, property: prop, times, values });
    }

    // Measure minY (lowest foot) and headY across 5 samples of the cleaned clip
    const mixer = new THREE.AnimationMixer(obj);
    mixer.clipAction(clip).play();
    let clipMinY = Infinity, clipMaxY = -Infinity, headYSum = 0;
    const samples = 5;
    for (let si = 0; si < samples; si++) {
        mixer.setTime((clip.duration * si) / samples);
        obj.updateMatrixWorld(true);
        for (let i = 0; i < mesh.geometry.attributes.position.count; i += 25) {
            tmpV.fromBufferAttribute(mesh.geometry.attributes.position, i);
            mesh.applyBoneTransform(i, tmpV);
            tmpV.applyMatrix4(mesh.matrixWorld);
            if (tmpV.y < clipMinY) clipMinY = tmpV.y;
            if (tmpV.y > clipMaxY) clipMaxY = tmpV.y;
        }
        const hp = headBone.getWorldPosition(new THREE.Vector3());
        headYSum += hp.y;
    }

    // Ground every non-climb clip so lowest foot sits at y = 0.0
    const yShift = def.mode === 'detrendClimb' ? 0 : -clipMinY * S;
    const hipTrack = tracks.find(t => t.boneName === 'mixamorigHips' && t.property === 'position');
    if (hipTrack && Math.abs(yShift) > 1e-5) {
        for (let i = 0; i < hipTrack.times.length; i++) {
            hipTrack.values[i * 3 + 1] += yShift;
        }
    }

    // For climb, keep Z centered near 0 so character hugs the rope nicely
    if (def.mode === 'detrendClimb' && hipTrack) {
        let zSum = 0;
        for (let i = 0; i < hipTrack.times.length; i++) zSum += hipTrack.values[i * 3 + 2];
        const zAvg = zSum / hipTrack.times.length;
        for (let i = 0; i < hipTrack.times.length; i++) hipTrack.values[i * 3 + 2] -= zAvg;
    }

    // Round values compactly
    for (const tr of tracks) {
        tr.times = tr.times.map(n => Number(n.toFixed(4)));
        tr.values = tr.values.map(n => Number(n.toFixed(5)));
    }

    clipMeta[def.key] = {
        duration: Number(clip.duration.toFixed(4)),
        height: Number(((clipMaxY - clipMinY) * S).toFixed(3)),
        headY: Number(((headYSum / samples) * S + yShift).toFixed(3)),
        yShift: Number(yShift.toFixed(4))
    };
    clips.push({ name: def.key, tracks });
}

// Compute right-hand rest offset info for verifying weapon grip
window.__BAKED = {
    rawHeight: Number(rawHeight.toFixed(4)),
    scale: Number(S.toFixed(6)),
    uniqueVerts: positions.length / 3,
    tris: indices.length / 3,
    bones: allBones,
    jointIndices,
    inverseBindMatrices,
    positions,
    normals,
    uvs,
    skinIndices,
    skinWeights,
    indices,
    clips,
    clipMeta
};
window.__DONE = true;
</script></body></html>`;

    const MIME = { '.js': 'text/javascript', '.fbx': 'application/octet-stream', '.html': 'text/html' };
    const server = http.createServer((req, res) => {
        const u = decodeURIComponent(req.url.split('?')[0]);
        if (u === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(html); return; }
        const fp = path.join(REPO_ROOT, u.slice(1));
        if (fs.existsSync(fp) && fs.statSync(fp).isFile()) {
            res.writeHead(200, { 'Content-Type': MIME[path.extname(fp).toLowerCase()] || 'application/octet-stream' });
            fs.createReadStream(fp).pipe(res);
        } else {
            res.writeHead(404).end();
        }
    });

    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const browser = await launchBrowser();
    try {
        const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
        await page.goto(`http://127.0.0.1:${port}/`);
        await page.evalInPage(async () => {
            for (let i = 0; i < 600; i++) {
                if (window.__DONE) return;
                await new Promise(r => setTimeout(r, 100));
            }
            throw new Error('Bake page timed out');
        });
        return await page.evalInPage(() => window.__BAKED);
    } finally {
        await browser.close();
        server.close();
    }
}

async function main() {
    console.log('Extracting & compressing embedded texture...');
    const textures = extractAndCompressTextures(path.join(FBX_DIR, 'idle.fbx'));
    console.log(`  1024px WebP: ${(textures.hi.length / 1024).toFixed(1)} KB`);
    console.log(`   512px WebP: ${(textures.lo.length / 1024).toFixed(1)} KB`);

    console.log('Loading & baking 6 FBX clips via Three.js FBXLoader...');
    const payload = await extractFromFbxViaBrowser();
    console.log(`  Raw idle height: ${payload.rawHeight} (scale ${payload.scale})`);
    console.log(`  Indexed mesh: ${payload.uniqueVerts} verts, ${payload.tris} tris, ${payload.bones.length} bones (${payload.jointIndices.length} skinned)`);
    console.log('  Clip metadata:', JSON.stringify(payload.clipMeta, null, 2));

    const glbHi = buildGlb(payload, textures.hi);
    fs.writeFileSync(OUT_GLB, glbHi);
    console.log(`Wrote ${OUT_GLB} (${(glbHi.length / 1024 / 1024).toFixed(2)} MB)`);

    const glbLo = buildGlb(payload, textures.lo);
    const js =
        '// Embedded compact GLB fallback for file:// WebGL; regenerate from assets/enemies/fbx/*.fbx with tools/bake-enemies.mjs.\n' +
        `window.embeddedEnemyModelData = "${glbLo.toString('base64')}";\n`;
    fs.writeFileSync(OUT_DATA_JS, js, 'utf8');
    console.log(`Wrote ${OUT_DATA_JS} (${(glbLo.length / 1024 / 1024).toFixed(2)} MB GLB -> ${(js.length / 1024 / 1024).toFixed(2)} MB JS)`);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});

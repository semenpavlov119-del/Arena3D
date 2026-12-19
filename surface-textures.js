// Generated base-color textures for scenery and moving models.
const gameSurfaceTextures = (() => {
    const loader = new THREE.TextureLoader();
    const textures = {};
    for (const name of ['asphalt','concrete','metal','grass','canyon','ruins','snow','wood','carpet',
        'bark','foliage','leaves','alloy','polymer','chitin','fabric']) {
        const texture = loader.load(window.gameSurfaceTextureData?.[name] || 'textures/generated/' + name + '.png');
        texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        textures[name] = texture;
    }
    function apply(material, name, metres = 4) {
        if (!material || material.userData.generatedSurface || !textures[name]) return material;
        // A dark solid-colour tint was hiding the base-colour detail.
        // Retain a little of the original palette while allowing the texture to show.
        material.color.lerp(new THREE.Color(0xffffff), material.userData.surfaceTintMix ?? .7);
        material.metalness = name === 'metal' ? Math.max(.35, material.metalness) : 0;
        material.roughness = name === 'metal' ? .65 : .9;
        return project(material, name, metres, 'world');
    }

    function applyObject(material, name, tileSize) {
        return project(material, name, tileSize, 'local');
    }

    // Sample along three axes so imported geometry works even without UVs.
    // Moving models sample in local space so the texture stays on the model.
    function project(material, name, tileSize, space) {
        material.map = textures[name];
        material.userData.generatedSurface = name;
        const world = space === 'world';
        material.onBeforeCompile = shader => {
            shader.uniforms.surfaceTileSize = {value: tileSize};
            shader.vertexShader = 'varying vec3 surfacePosition;\n' + shader.vertexShader;
            const position = world ? `
                vec4 projectedWorld = vec4(transformed, 1.0);
                #ifdef USE_INSTANCING
                    projectedWorld = instanceMatrix * projectedWorld;
                #endif
                surfacePosition = (modelMatrix * projectedWorld).xyz;
                ` : 'surfacePosition = transformed;';
            shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', position + '\n#include <project_vertex>');
            shader.fragmentShader = 'varying vec3 surfacePosition;\nuniform float surfaceTileSize;\n' + shader.fragmentShader;
            const chunk = THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', `(
                texture2D(map, surfacePosition.${world ? 'yz' : 'zy'} / surfaceTileSize) * surfaceBlend.x +
                texture2D(map, surfacePosition.xz / surfaceTileSize) * surfaceBlend.y +
                texture2D(map, surfacePosition.xy / surfaceTileSize) * surfaceBlend.z)`);
            const brightChunk = chunk.replace('diffuseColor *= sampledDiffuseColor;',
                world ? 'sampledDiffuseColor.rgb *= 1.5; diffuseColor *= sampledDiffuseColor;'
                    : 'sampledDiffuseColor.rgb = mix(vec3(1.0), sampledDiffuseColor.rgb * 1.5, 0.75); diffuseColor *= sampledDiffuseColor;');
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
                vec3 surfaceBlend = abs(normalize(cross(dFdx(surfacePosition), dFdy(surfacePosition))));
                surfaceBlend = pow(surfaceBlend, vec3(8.0));
                surfaceBlend /= max(dot(surfaceBlend, vec3(1.0)), 0.0001);
                ` + brightChunk);
        };
        material.customProgramCacheKey = () => 'generated-surfaces-' + space;
        material.needsUpdate = true;
        return material;
    }
    // Every playable map has an explicit floor, wall and construction palette.
    const profiles = {
        default: ['concrete','concrete','metal'],
        forest: ['grass','ruins','wood'],
        ruins: ['ruins','ruins','wood'],
        castle: ['ruins','ruins','wood'],
        city: ['asphalt','concrete','metal'],
        roofs: ['concrete','concrete','metal'],
        powerplant: ['metal','concrete','metal'],
        factory: ['concrete','concrete','metal'],
        canyon: ['canyon','canyon','wood'],
        arctic: ['snow','concrete','metal'],
        harbor: ['concrete','concrete','metal'],
        backstage: ['carpet','concrete','wood'],
        shifting_maze: ['metal','concrete','metal'],
        greenhouse: ['grass','concrete','wood'],
        aurora_9: ['metal','metal','metal'],
        relay: ['concrete','concrete','metal'],
        crossing: ['concrete','concrete','metal'],
        sky_islands: ['ruins','ruins','wood'],
        sky_hazard_deck: ['metal','concrete','metal'],
        reactor_core: ['metal','concrete','metal'],
        dark_bay: ['concrete','concrete','metal'],
        skyscraper: ['concrete','concrete','wood']
    };
    function floorSurface(map) { return (profiles[map] || profiles.default)[0]; }
    function decorate(objects, map) {
        const palette = profiles[map] || profiles.default;
        const natural = ['forest','greenhouse','sky_islands'].includes(map);
        const hsl = {};
        const size = new THREE.Vector3();
        const matrix = new THREE.Matrix4();
        for (const root of objects) root.traverse(object => {
            if (!object.isMesh || !object.geometry) return;
            object.updateWorldMatrix(true, false);
            if (!object.geometry.boundingBox) object.geometry.computeBoundingBox();
            matrix.copy(object.matrixWorld);
            if (object.isInstancedMesh && object.count) {
                const instance = new THREE.Matrix4();
                object.getMatrixAt(0, instance); matrix.multiply(instance);
            }
            object.geometry.boundingBox.clone().applyMatrix4(matrix).getSize(size);
            const horizontal = size.y < Math.min(size.x, size.z) * .35;
            for (const mat of Array.isArray(object.material) ? object.material : [object.material]) {
                if (!mat.isMeshStandardMaterial || mat.transparent || mat.userData.preserveSurface || mat.userData.generatedSurface ||
                    (mat.emissive && mat.emissive.getHex() !== 0)) continue;
                // Preserve displays and authored prop graphics; replace old level floor maps.
                if (mat.map && !Object.values(mapFloorTextures).includes(mat.map)) continue;
                const color = mat.color.getHex();
                mat.color.getHSL(hsl);
                const green = hsl.h > .19 && hsl.h < .46 && hsl.s > .18;
                const brown = hsl.h > .035 && hsl.h < .14 && hsl.s > .22;
                if (natural && green && !horizontal) continue; // Tree foliage and plants.
                let surface = horizontal ? palette[0] : palette[1];
                if (natural && brown) surface = 'wood';
                else if (natural && green && horizontal) surface = 'grass';
                else if (map === 'canyon' && [0xb77348,0x81503b].includes(color)) surface = 'canyon';
                else if (map === 'arctic' && [0xc2dce0,0x6593a5,0x86cede].includes(color)) surface = 'snow';
                else if (mat.metalness >= .45 || (mat.metalness >= .25 && !horizontal)) surface = 'metal';
                else if (map === 'city' && color === 0x646970) surface = 'asphalt';
                else if (map === 'city' && horizontal && color !== 0x646970) surface = 'concrete';
                else if (['castle','ruins','forest','canyon'].includes(map) && brown &&
                    !['ruins','canyon'].includes(map)) surface = 'wood';
                else if (!horizontal && Math.max(size.x,size.y,size.z) < 3) surface = palette[2];
                apply(mat, surface, surface === 'asphalt' ? 9 : surface === 'metal' ? 2 : 4);
            }
        });
    }
    return {textures, apply, applyObject, decorate, profiles, floorSurface};
})();

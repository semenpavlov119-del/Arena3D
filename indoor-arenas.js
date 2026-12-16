/* Indoor arena scenery. Only structural meshes participate in collision tests. */
const indoorArenas = {
    reactor_core: { accent:0xffa323, lamp:0xffe6aa, shell:0x454954, floor:0x686777,
        posts:[[-32,-32],[32,-32],[-32,32],[32,32]], flanks:[[-17,0],[17,0],[0,-19],[0,19]] },
    dark_bay: { accent:0xffaf52, lamp:0xffcd87, shell:0x494747, floor:0x746e64,
        posts:[[-38,-35],[38,-35],[-38,35],[38,35]], flanks:[[-20,9],[20,-9],[-36,9],[36,-9]] }
};

const facilityLevels = [-8,0,8];
const facilityLayouts = {
    reactor_core: {
        lower:[[0,0,48,54]],
        upper:[[0,-13,36,9],[0,13,36,9],[-14,0,8,17],[14,0,8,17]],
        connections:[...[-1,1].flatMap(side=>[
            {x:0,z:side*22,shaft:true,ends:[{y:-8,z:side*22},{y:0,z:side*25}]},
            {x:12,z:side*19,ends:[{y:0,z:side*21},{y:8,z:side*16}]}
        ])],
        openings:[[-5,5,-5,5]], solids:[]
    },
    dark_bay: {
        lower:[[0,0,30,44]],
        upper:[[0,0,32,36]],
        connections:[...[-1,1].flatMap(side=>[
            {x:0,z:side*18,shaft:true,ends:[{y:-8,z:side*18},{y:0,z:side*21}]},
            {x:side*5,z:side*19,ends:[{y:0,z:side*21},{y:8,z:side*16}]}
        ])],
        openings:[], solids:[]
    },
    harbor: {
        lower:[[-24,0,30,34]],
        upper:[[33,0,28,30],[40,18.5,11,7]],
        connections:[
            ...[-1,1].map(side=>({x:-24,z:side*13,shaft:true,ends:[{y:-8,z:side*13},{y:0,z:side*16}]})),
            {x:22,z:-17,ends:[{y:0,z:-19},{y:8,z:-13}]},
            {x:40,z:24,ends:[{y:0,z:25},{y:8,z:20}],cargoHatch:true}
        ],
        openings:[], solids:[]
    }
};

function onFacilityDeck(decks,x,z) {
    return decks.some(([cx,cz,w,d])=>Math.abs(x-cx)<=w/2 && Math.abs(z-cz)<=d/2);
}

function facilityOpenings(layout) {
    return [...layout.openings,...layout.connections.filter(link=>link.shaft).map(({x,z})=>[x-2.5,x+2.5,z-2,z+2])];
}

function insideOpening(openings,x,z) {
    return openings.some(([l,r,n,s])=>x>l && x<r && z>n && z<s);
}

function facilityHeight(id,x,z,feet=0) {
    const layout=facilityLayouts[id];
    if(feet>=7.75 && onFacilityDeck(layout.upper,x,z)) return 8;
    if(onFacilityDeck(layout.lower,x,z) && (feet<-.28 || insideOpening(layout.holes,x,z))) return -8;
    if(id==='harbor' && x>34 && !onFacilityDeck([[41,25,14,9]],x,z)) return -1.15;
    return 0;
}

function facilityLayer(position,offset=0) {
    const feet=position.y-offset;
    return feet<-3 ? 0 : feet>5 ? 2 : 1;
}

for(const layout of Object.values(facilityLayouts)) layout.holes=facilityOpenings(layout);

function drawFacilityPlan(ctx,size,id,level) {
    const layout=facilityLayouts[id];
    function rect(x,z,w,d,color) {
        const a=worldToMinimap({x:x-w/2,z:z+d/2},size);
        const b=worldToMinimap({x:x+w/2,z:z-d/2},size);
        ctx.fillStyle=color;
        ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    if(level===1) {
        rect(0,0,106,106,'#344451');
        if(id==='harbor') {
            rect(43,0,18,106,'#254a62');
            rect(41,25,14,9,'#667d87');
        }
        for(const [l,r,n,s] of layout.holes) rect((l+r)/2,(n+s)/2,r-l,s-n,'#172431');
    } else for(const deck of (level===0 ? layout.lower : layout.upper)) rect(...deck,'#607785');
    for(const {x,ends,cargoHatch} of layout.connections) for(const end of ends) {
        if(end.y===facilityLevels[level]) rect(x,end.z,2.7,2.7,cargoHatch ? '#70efff' : '#ffc478');
    }
}

let indoorPulse;
function decorateIndoor(id) {
    const {accent,lamp,shell} = indoorArenas[id];
    const parts = [];
    const steel = 0x303d48;
    function mesh(geometry,x,y,z,color,solid=true,glow=false) {
        const material = new THREE.MeshStandardMaterial({color, roughness:.74,
            emissive:glow ? color : 0, emissiveIntensity:.9});
        const obj = new THREE.Mesh(geometry,material);
        obj.position.set(x,y,z);
        obj.userData.noCollision = !solid;
        obj.receiveShadow = true;
        scene.add(obj);
        parts.push(obj);
        return obj;
    }
    function box(x,y,z,w,h,d,color,solid=true,glow=false) {
        return mesh(new THREE.BoxGeometry(w,h,d),x,y,z,color,solid,glow);
    }
    function drum(x,y,z,r,h,color,solid=true,glow=false) {
        return mesh(new THREE.CylinderGeometry(r,r,h,16),x,y,z,color,solid,glow);
    }
    indoorPulse = null;
    const ceiling=id==='reactor_core' ? 20 : 16;
    box(0,ceiling+.4,0,106,.8,106,shell);
    for (const sign of [-1,1]) {
        box(sign*52,ceiling/2,0,1,ceiling,105,shell);
        box(0,ceiling/2,sign*52,105,ceiling,1,shell);
        for (const z of [-32,0,32]) {
            box(sign*24,13.4,z,40,.8,1.3,steel,false);
            box(sign*24,12.9,z,8,.25,.8,lamp,false,true);
            box(sign*51.4,4,z,.2,.3,18,accent,false,true);
        }
    }
    for (const sign of [-1,1]) {
        const light = new THREE.PointLight(lamp,1.35,55);
        light.position.set(sign*24,11,0);
        parts.push(light);
        scene.add(light);
    }
    if (id === 'reactor_core') {
        indoorPulse = drum(0,13.4,0,6,6.6,accent,true,true);
        const glow = new THREE.PointLight(accent,2,46);
        glow.position.set(0,11,0);
        parts.push(glow);
        scene.add(glow);
        for (const y of [10.4,13,16.5]) drum(0,y,0,6.4,.42,steel,false);
        for (const x of [-6.5,6.5]) for (const z of [-6.5,6.5]) box(x,8.5,z,1,17,1,steel);
        for (const x of [-24,24]) {
            box(x,1.6,0,5,3.2,9,steel);
            for (const z of [-3,0,3]) drum(x,4,z,1.4,2,0xa47643,false);
            for (const z of [-14,14]) box(x*.5,.16,z,24,.32,4,0x889098);
            box(x,10,0,.65,.65,80,0x926940,false);
        }
    } else {
        for (const x of [-29,-11,11,29]) for (const z of [-25,-2,25]) {
            const h = Math.abs(x)===29 ? 6 : 3.4;
            const paint = z===-2 ? 0x495e62 : x<0 ? 0x945a41 : 0x84784c;
            box(x,h/2,z,7,h,15,paint);
            for (let i=-6;i<=6;i+=3) box(x,h/2,z+i,7.14,h,.2,steel,false);
        }
        for (const x of [-43,43]) {
            for (const y of [1,4]) {
                box(x,y,0,5,.25,17,steel);
                for (const z of [-5,0,5]) box(x,y+1.25,z,4,2.4,4,0x946c47);
            }
            box(x,1.1,21,3.6,2.2,5,0xc89034);
            box(x,2.8,18.3,3.5,5.6,.6,steel);
            for (const dx of [-1,1]) box(x+dx,.4,16,.5,.5,4,steel);
        }
    }
    return [...parts,...decorateFacility(id,parts)];
}

function decorateFacility(id,existing=[]) {
    const layout=facilityLayouts[id], parts=[];
    const steel=0x465968, dark=0x273745, cyan=0x70e2e8, amber=0xe6a751;
    const metal=0x8c9395, crate=0x8b6245;
    const mats=new Map();
    function mesh(geometry,x,y,z,color,solid=false,lit=false) {
        const key=lit ? -color : color;
        if(!mats.has(key)) mats.set(key,lit ? new THREE.MeshBasicMaterial({color}) :
            new THREE.MeshStandardMaterial({color,roughness:.72,metalness:.22}));
        const part=new THREE.Mesh(geometry,mats.get(key));
        part.position.set(x,y,z);
        part.receiveShadow=!lit;
        part.userData.noCollision=!solid;
        scene.add(part); parts.push(part);
        return part;
    }
    const box=(x,y,z,w,h,d,color,solid=false,lit=false)=>mesh(new THREE.BoxGeometry(w,h,d),x,y,z,color,solid,lit);
    const drum=(x,y,z,r,h,color,solid=false)=>mesh(new THREE.CylinderGeometry(r,r,h,18),x,y,z,color,solid);
    function light(x,y,z,color) {
        const lamp=new THREE.PointLight(color,3.8,24,1.35);
        lamp.position.set(x,y,z); scene.add(lamp); parts.push(lamp);
    }
    function limits(x,z,w,d,y,ceiling) {
        for(const side of [-1,1]) {
            box(x+side*(w/2+.24),y+ceiling/2,z,.48,ceiling,d+.96,dark,true);
            box(x,y+ceiling/2,z+side*(d/2+.24),w,ceiling,.48,dark,true);
        }
    }
    const floorTexture=id==='harbor' ? mapFloorTextures.harbor : mapFloorTextures.factory;
    function surface(l,r,n,s,y,color) {
        const tile=box((l+r)/2,y-.25,(n+s)/2,r-l,.5,s-n,color,true);
        tile.material.map=floorTexture;
        const p=tile.geometry.attributes.position, uv=tile.geometry.attributes.uv;
        for(let i=0;i<uv.count;i++) uv.setXY(i,(p.getX(i)+tile.position.x+60)/120,(p.getZ(i)+tile.position.z+60)/120);
    }
    const harbor=id==='harbor', floorRight=harbor ? 34 : 60;
    // Split the surface only along the openings needed by ladders and the reactor shaft.
    const cuts=[-60,...new Set(layout.holes.flatMap(([l,r])=>[l,r])),floorRight].sort((a,b)=>a-b);
    for(let i=0;i<cuts.length-1;i++) {
        const [l,r]=[cuts[i],cuts[i+1]];
        const holes=layout.holes.filter(([left,right])=>l>=left && r<=right).sort((a,b)=>a[2]-b[2]);
        let start=-60;
        for(const [,,n,s] of holes) {
            if(n>start) surface(l,r,start,n,0,0x939fa1);
            start=s;
        }
        surface(l,r,start,60,0,0x939fa1);
    }
    for(const [x,z,w,d] of layout.lower) {
        if(id==='dark_bay') {
            for(const [l,r] of [[-15,-11.6],[-6.3,6.3],[11.6,15]])
                surface(l,r,-22,22,-8,0x79878a);
            for(const [n,s] of [[-22,-15],[15,22]]) for(const x of [-9,9])
                surface(x-2.7,x+2.7,n,s,-8,0x79878a);
        } else surface(x-w/2,x+w/2,z-d/2,z+d/2,-8,0x79878a);
        limits(x,z,w,d,-8,7.5);
    }
    for(const [x,z,w,d] of layout.upper) surface(x-w/2,x+w/2,z-d/2,z+d/2,8,0x78919c);
    for(const {x,z,ends,shaft,cargoHatch} of layout.connections) {
        const [low,high]=ends;
        for(const side of [-1,1]) {
            box(x+side*.66,(low.y+high.y)/2,z,.16,high.y-low.y+.75,.24,steel);
            if(shaft) box(x+side*2.52,.38,z,.18,.76,4.2,steel,true);
        }
        for(let y=low.y+.24;y<high.y+.38;y+=.44) box(x,y,z,1.32,.1,.18,amber);
        for(const end of ends) box(x,end.y+.025,end.z,1.75,.05,.32,cargoHatch ? cyan : amber,false,true);
    }
    if(id==='reactor_core') {
        const ring=mesh(new THREE.TorusGeometry(11,.18,8,60),0,-7.85,0,cyan,false,true);
        ring.rotation.x=Math.PI/2;
        for(let i=0;i<8;i++) {
            const angle=i*Math.PI/4, x=15*Math.cos(angle),z=15*Math.sin(angle);
            box(x,-7.38,z,3.1,1.24,2.1,dark,true).rotation.y=-angle;
            box(x,-6.69,z,2.7,.12,1.5,cyan,false,true).rotation.y=-angle;
        }
        for(const side of [-1,1]) {
            for(const z of [-8,8]) {
                box(side*17,9.95,z,1.35,3.9,1.45,steel,true);
                box(side*15.3,11.3,z,3.6,.55,.55,cyan,false,true);
            }
            box(side*9.95,8.48,0,.18,.96,17,steel,true);
            box(0,8.48,side*8.55,20,.96,.18,steel,true);
            light(side*11,-4,0,0x9de8ef);
            light(side*13,12,0,0x94dcee);
        }
    } else if(id==='dark_bay') {
        for(const side of [-1,1]) {
            box(side*9,-11.25,0,5.5,.5,30,dark);
            for(const z of [-11,-4,4,11]) {
                box(side*9,-10,z,4.3,1.8,4.8,crate);
                box(side*9,-9.02,z,4.42,.16,4.95,metal);
            }
            for(const x of [6.4,11.55]) box(side*x,-7.44,0,.18,1.12,30,steel,true);
            for(let z=-14.7;z<15;z+=.52) box(side*9,-8.08,z,5.4,.15,.10,steel);
            box(side*13,-7.93,0,1.4,.14,40,amber,false,true);
            box(side*15.7,10.45,0,.55,4.9,35,dark,true);
            box(side*9,8.6,0,7,1.2,12,crate,true);
            for(const z of [-4,0,4]) {
                box(side*9,9.55,z,4.1,.7,2.9,0x796046,true);
                box(side*9,9.92,z,3.1,.05,.19,amber,false,true);
            }
            box(side*5,12.8,side*14,4.3,.24,4.8,metal,true).rotation.x=.32;
            light(side*8,-4,side*10,0xe9aa64);
            light(side*9,11.75,side*10,0xd28552);
        }
        box(0,13.1,0,31,.38,23,steel,true);
        for(const z of [-17.8,17.8]) {
            const openX=Math.sign(z)*5;
            box((openX-18.2)/2,8.48,z,openX+13.8,.96,.2,steel,true);
            box((openX+18.2)/2,8.48,z,13.8-openX,.96,.2,steel,true);
        }
    } else {
        surface(34,48,20.5,29.5,0,0x586f7c);
        box(73,-1.23,0,78,.16,116,0x245067,true);
        box(73,-.84,0,78,.06,116,0x2b758b);
        for(const z of [-39,-20,0,18,36]) {
            box(31.8,.45,z,.34,.9,1.2,steel,true);
            box(33,.025,z,.18,.05,12,amber,false,true);
            for(let i=0;i<3;i++) box(42+i*13,-.785,z+i*1.6,5+i*2,.03,.075,0x67a2af);
        }
        // Beam and lower operator's cabin share the same crane frame.
        for(const x of [-32,-16]) {
            box(x,4,0,.7,24,.7,amber,true);
            box(x,16,0,2,.65,2.4,amber,true);
        }
        box(-10,16,0,47,.65,1.1,amber);
        box(-24,-7.5,0,9,.9,6.4,dark,true);
        box(-24,-3.8,0,11,.48,8,steel,true);
        box(-24,-5.7,-2.8,6,.22,1.55,metal,true);
        box(-24,-5.55,-2.8,5.5,.1,1,cyan,false,true);
        const paneMat=new THREE.MeshStandardMaterial({color:0x5caac5,transparent:true,opacity:.31,depthWrite:false});
        for(const side of [-1,1]) {
            box(-24+side*5,-5.8,0,.36,4,7,steel,true);
            box(-24,-5.1,side*3.35,9.5,2.35,.17,metal).material=paneMat;
        }
        for(const z of [-11,11]) {
            box(-24,-7.98,z,17,.04,2,amber);
            light(-23,-4.5,z,0xffd49a);
        }
        // Customs warehouse stands inland, leaving both boarding points clear.
        box(-6,6.6,-30,29,.65,15,steel,true);
        box(-6,3.3,-37,29,6.6,.65,steel,true);
        for(const x of [-20,8]) box(x,3.3,-30,.65,6.6,14,steel,true);
        for(const x of [-15,-5,5]) for(const z of [-33,-28]) box(x,1.28,z,6,2.56,2.45,0x806349,true);
        for(const [x,z] of [[-32,32],[-15,33],[8,23],[16,8],[-14,-11]]) {
            box(x,1.25,z,6,2.5,2.8,0x815b4b,true);
            for(let n=-2;n<=2;n++) box(x+n,1.3,z+1.41,.08,2.27,.1,steel);
        }
        box(33,7,0,28,1.5,30,0x3c5968);
        box(33,13.2,0,28,.64,30,steel,true);
        for(const x of [19.25,46.75]) box(x,10.55,0,.5,5.1,30,dark,true);
        for(const z of [-14.75,14.75]) {
            const opening=z<0 ? 22 : 40;
            const l=opening-2.2,r=opening+2.2;
            box((19+l)/2,10.5,z,l-19,5,.5,dark,true);
            box((47+r)/2,10.5,z,47-r,5,.5,dark,true);
            box(opening,12.38,z,4.4,1.24,.5,steel,true);
            box(opening,8.09,z,4.4,.18,.32,cyan,false,true);
        }
        for(const x of [34.65,45.35]) box(x,8.5,18.55,.3,1,6.8,steel,true);
        for(const x of [38.45,41.55]) box(x,8.36,21.85,.2,.72,.28,cyan,false,true);
        for(const z of [-9,0,9]) {
            box(44,8.9,z,3.5,1.8,3,crate,true);
            box(25,8.9,z,3.5,1.8,3,crate,true);
        }
        for(const z of [-8,8]) light(34,11.6,z,0xffd8a0);
    }
    layout.solids.length=0;
    for(const part of [...existing,...parts]) {
        if(part.isMesh && !part.userData.noCollision) layout.solids.push(new THREE.Box3().setFromObject(part));
    }
    return parts;
}


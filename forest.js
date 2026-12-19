// Deck dimensions are shared by the scenery, movement and the overhead plan.
const forestDeckHeight = 7;
const forestDecks = [];
for (const x of [-22,22]) for (const z of [-18,18])
    forestDecks.push({x,z,w:16,d:14});
for (const x of [-22,22]) forestDecks.push({x,z:0,w:4.8,d:22});
for (const z of [-18,18]) forestDecks.push({x:0,z,w:28,d:4.8});

function forestDeckAt(x,z) {
    return forestDecks.some(r=>Math.abs(x-r.x)<=r.w/2 && Math.abs(z-r.z)<=r.d/2);
}

const forestRopeZ=26.5;
const forestLandingZ=24;
let forestClimbers=new WeakMap();
let forestRopeReadyAt=new WeakMap();
const forestRopeCooldownMs=4000;
function forestRopeWait(actor) {
    return Math.max(0,Math.ceil(((forestRopeReadyAt.get(actor)||0)-performance.now())/1000));
}

function forestRopeEnd(position,height) {
    const feet=position.y-height;
    const x=position.x<0?-22:22;
    const descending=Math.abs(feet-forestDeckHeight)<.65;
    const z=descending?forestLandingZ:forestRopeZ;
    if ((!descending && Math.abs(feet-terrainHeight(x,forestRopeZ))>.8) ||
        Math.hypot(position.x-x,position.z-z)>1.9) return null;
    return {x,descending};
}

function grabForestRope(player) {
    if((currentMapId!=='forest' && currentMapId!=='shifting_maze') || !player.alive) return false;
    if(forestClimbers.has(player)) return true;
    const end=currentMapId==='shifting_maze' ? mazeRopeEnd(player.camera.position,player.height) :
        forestRopeEnd(player.camera.position,player.height);
    if(!end) return false;
    if(forestRopeWait(player)) return true;
    forestClimbers.set(player,end);
    player.velocity.set(0,0,0);
    player.knockback.set(0,0,0);
    player.onGround=false;
    return true;
}

function advanceForestClimb(actor,position,height,delta) {
    const end=forestClimbers.get(actor);
    if(!end) return false;
    const goal=(end.goalHeight ?? (end.descending?terrainHeight(end.x,forestRopeZ):forestDeckHeight))+height;
    if(advanceClimbPath(actor,position,height,delta,end,
        {x:end.x,z:end.z ?? forestRopeZ},
        {x:end.x,y:goal-height,z:end.landingZ ?? (end.descending?forestRopeZ:forestLandingZ)},'rope')) {
        forestClimbers.delete(actor);
        forestRopeReadyAt.set(actor,performance.now()+forestRopeCooldownMs);
    }
    return true;
}

const mineDepth=10;
const mineXs=[-19,11,41], mineZs=[-14,0,14];
const mineSpawns=mineXs.flatMap(x=>mineZs.map(z=>({x,z})));
function mineRamp(x,z) {
    return Math.abs(x-41)<=4 && Math.abs(z)>=18 && Math.abs(z)<=40;
}
function minePassage(x,z,margin=0) {
    const gallery=mineXs.some(cx=>Math.abs(x-cx)<=4-margin) && Math.abs(z)<=18-margin;
    const crosscut=mineZs.some(cz=>Math.abs(z-cz)<=4-margin) && x>=-23+margin && x<=45-margin;
    return lowerRoomAt("forest",x,z) || gallery || crosscut || (Math.abs(x-41)<=4-margin && Math.abs(z)<=40);
}
function mineHeight(x,z,feet) {
    if (mineRamp(x,z)) return -mineDepth*THREE.MathUtils.clamp((39-Math.abs(z))/20,0,1);
    if (feet < -2) return -mineDepth;
    return null;
}

function forestSupport(x,z,feet) {
    if (forestDeckAt(x,z) && feet>=forestDeckHeight-.55) return forestDeckHeight;
    return 0;
}

function forestRadarFloor(position,eyeHeight=0) {
    if ((mineHeight(position.x,position.z,position.y-eyeHeight) ?? 0)<-2) return 2;
    return forestSupport(position.x,position.z,position.y-eyeHeight)>=forestDeckHeight/2 ? 1 : 0;
}

function drawForestPlan(ctx,size,level) {
    function rect(x,z,w,d,color) {
        const a=worldToMinimap({x:x-w/2,z:z+d/2},size);
        const b=worldToMinimap({x:x+w/2,z:z-d/2},size);
        ctx.fillStyle=color;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    if (level===2) {
        rect(0,0,104,104,'#172024');
        for(const x of mineXs) rect(x,0,8,36,'#798180');
        for(const z of mineZs) rect(11,z,60,8,'#798180');
        for(const sign of [-1,1]) rect(41,sign*29,8,22,'#bb9456');
        return;
    }
    rect(0,0,104,104,level?'#172926':'#263a2d');
    for (const r of forestDecks) rect(r.x,r.z,r.w,r.d,level?'#b38759':'#405549');
    for (const x of [-22,22]) {
        rect(x,forestRopeZ,3.8,3.8,'#ffcb78');
        if (level) for (const z of [-18,18]) rect(x+Math.sign(x)*5,z,5,8,'#76503b');
    }
    if (!level) {
        for(const sign of [-1,1]) rect(41,sign*29,8,22,'#bb9456');
    }
}

function decorateForest() {
    const parts=[], batches=new Map(), transform=new THREE.Object3D();
    const timber=0x714832, boards=0xaa8051, bark=0x513b2e, rope=0xc2a576, stone=0x666b66;
    const geometries={
        box:new THREE.BoxGeometry(), log:new THREE.CylinderGeometry(.5,.58,1,9),
        pine:new THREE.ConeGeometry(.5,1,9), rock:new THREE.IcosahedronGeometry(.55,0)
    };
    function part(shape,x,y,z,w,h,d,color,solid=false,rx=0,rz=0,lit=false) {
        const key=shape+'/'+color+'/'+lit;
        const material=()=>{
            const mat=new THREE.MeshStandardMaterial({color,roughness:.92,flatShading:true,emissive:lit?color:0});
            if (shape==='pine') return gameSurfaceTextures.apply(mat, 'foliage', 1.9);
            if (shape==='log' && color===bark) {
                mat.color.setHex(0xa27d62);
                return gameSurfaceTextures.applyObject(mat, 'bark', .75);
            }
            return mat;
        };
        transform.position.set(x,y,z);transform.rotation.set(rx,0,rz);
        transform.scale.set(w,h,d);transform.updateMatrix();
        if (solid) {
            const m=new THREE.Mesh(geometries[shape],material());
            transform.matrix.decompose(m.position,m.quaternion,m.scale);
            m.castShadow=m.receiveShadow=true;scene.add(m);parts.push(m);
        } else {
            if (!batches.has(key)) batches.set(key,{shape,mat:material(),matrices:[]});
            batches.get(key).matrices.push(transform.matrix.clone());
        }
    }
    function lamp(x,y,z) {
        part('box',x,y,z,.56,.82,.56,0xffbb60,false,0,0,true);
        for (const dy of [-.47,.47]) part('box',x,y+dy,z,.77,.15,.77,timber);
    }
    for (const {x,z,w,d} of forestDecks) {
        part('box',x,6.73,z,w,.54,d,boards,true);
        const alongX=w>d;
        const span=alongX?w:d;
        for(let i=1;i<span;i++) {
            const offset=i-span/2;
            part('box',x+(alongX?offset:0),7.012,z+(alongX?0:offset),
                alongX?.045:w,.02,alongX?d:.045,timber);
        }
        if (x!==0 && z!==0) continue;
        for(const side of [-1,1]) {
            const dx=alongX?0:side*(w/2-.15), dz=alongX?side*(d/2-.15):0;
            part('box',x+dx,8.17,z+dz,alongX?w:.14,.14,alongX?.14:d,rope,true);
            for(let n=-.5;n<=.5;n+=.25) part('log',x+dx+(alongX?w*n:0),7.65,
                z+dz+(alongX?0:d*n),.25,1.3,.25,bark);
        }
    }
    for (const x of [-22,22]) {
        part('log',x,4.35,forestRopeZ,.23,8.5,.23,rope);
        for(let y=.45;y<8.5;y+=.66) part('rock',x,y,forestRopeZ,.4,.32,.4,rope);
        part('box',x+1,8.1,24,.4,2.2,.4,timber);
        part('box',x+1,9.12,25.25,.36,.36,3.2,timber);
        part('box',x+.5,8.65,forestRopeZ,1.45,.38,.38,timber);
        lamp(x+1.55,8.48,24);
        for (const z of [-18,18]) {
            const side=Math.sign(x), cx=x+side*5;
            // Each cabin has an open doorway towards the main walkway and slit windows.
            part('box',cx,9,z-4,5.5,4,.32,timber,true);
            part('box',cx,8,z+4,5.5,2,.32,timber,true);
            part('box',cx,10.65,z+4,5.5,.7,.32,timber,true);
            part('box',cx+side*2.65,9,z,.32,4,8,timber,true);
            for(const end of [-1,1]) part('box',cx-side*2.65,9,z+end*3,.32,4,2,timber,true);
            for(const slope of [-1,1]) part('box',cx+slope*1.63,11.65,z,3.8,.34,9.3,
                z>0?0x56624a:0x805646,true,0,-slope*.33);
            part('box',cx+side*1.45,7.77,z,1.4,1.54,3.1,boards,true);
            lamp(cx+side*1.45,8.96,z+.6);
            for(let i=0;i<4;i++) part('box',cx+side*1.42,8.58+i*.09,z-.62,.8,.08,.72,i%2?boards:0x56654d);
            // The four workbenches tell the huts apart from the bridge.
            const shelfX=cx+side*1.45;
            if(x<0 && z<0) {
                for(let i=0;i<3;i++) {
                    part('log',shelfX,8.75,z-1+i*.7,.42,.4,.42,0x956442);
                    part('pine',shelfX,9.12,z-1+i*.7,.5,.75,.5,0x648849);
                }
            } else if(x>0 && z<0) {
                for(let i=0;i<4;i++) part('log',shelfX,8.69+i*.13,z-.75,.85,.14,.85,rope);
                part('box',cx,8.9,z-3.8,2.1,1.2,.09,0xbca780);
                for(let i=0;i<3;i++) part('box',cx-.64+i*.63,8.84,z-3.72,.1,.76,.08,stone);
            } else if(x<0) {
                part('box',cx,7.23,z-2.85,3.2,.46,1.42,0x657657,true);
                part('log',cx-side*1.12,7.62,z-2.85,.56,1.36,.56,rope,false,Math.PI/2);
            } else {
                part('box',cx,9.1,z-3.77,3,1.75,.12,0xbda577);
                for(let i=0;i<5;i++) part('box',cx-.95+i*.43,9.05+Math.sin(i)*.27,z-3.68,.54,.08,.04,0x52705d,false,0,Math.cos(i)*.45);
            }
            part('log',cx,3.5,z,2.4,7,2.4,bark,true);
            part('log',cx+side*3.4,8,z-4.9,1.5,16,1.5,bark,true);
            for(let i=0;i<3;i++) part('pine',cx+side*3.4,15+i*2.8,z-4.9,10-i*2.4,6.7,10-i*2.4,0x34563b);
            for(const end of [-1,1]) part('box',x,4.8,z+end*4,.45,5.4,.48,timber,false,end*.65);
        }
    }
    // Preserve the grass UVs across five surface panels, leaving two open cuts.
    for(const [x1,x2,z1,z2] of [[-60,37,-60,60],[45,60,-60,60],
        [37,45,-60,-40],[37,45,-18,18],[37,45,40,60]]) {
        const g=new THREE.PlaneGeometry(x2-x1,z2-z1);
        g.rotateX(-Math.PI/2);
        g.translate((x1+x2)/2,0,(z1+z2)/2);
        const pos=g.attributes.position;
        for(let i=0;i<pos.count;i++) g.attributes.uv.setXY(i,(60+pos.getX(i))/120,(60-pos.getZ(i))/120);
        const grass=new THREE.Mesh(g,floor.material.clone());
        grass.material.userData.generatedSurface = null;
        gameSurfaceTextures.apply(grass.material, 'grass');
        grass.userData.deckSurface=true;grass.userData.noCollision=true;
        grass.receiveShadow=true;scene.add(grass);parts.push(grass);
    }
    // Two galleries connected by three crosscuts. The uncut rock forms solid islands.
    part('box',11,-10.25,0,68,.5,36,stone,true);
    part('box',11,-3.6,0,68,1,36,0x434945,true);
    for(const x of [-23.5,45.5]) part('box',x,-7,0,1,6,36,stone,true);
    for(const z of [-18.5,18.5]) part('box',7,-7,z,60,6,1,stone,true);
    furnishLowerRooms('forest',(...args)=>part('box',...args));
    for(const sign of [-1,1]) {
        for(const x of [36.5,45.5]) part('box',x,-5,sign*29,1,10,22,stone,true);
        for(let i=0;i<44;i++) {
            const z=sign*(18.25+i*.5), h=mineHeight(41,z,-10);
            part('box',41,h-.16,z,8,.32,.5,boards);
        }
        for(const x of [37.6,44.4]) part('log',x,1.7,sign*39,.6,3.4,.6,timber,true);
        part('box',41,3.5,sign*39,8,.6,.7,timber,true);
        lamp(38,2.7,sign*39);
    }
    for(const z of mineZs) {
        for(const x of [15,25,35]) {
            for(const side of [-1,1]) part('box',x,-7.2,z+side*3.65,.48,5.6,.48,timber,true);
            part('box',x,-4.55,z,.55,.55,7.8,boards,true);
            lamp(x,-5.45,z+3.1);
        }
        for(const side of [-1,1]) part('box',26,-9.91,z+side,30,.14,.12,0x828b8a);
        for(let x=12;x<=40;x+=2) part('box',x,-9.98,z,.35,.08,3,boards);
    }
    for(const x of mineXs) for(const z of [-8,7]) {
        part('rock',x-3.2,-8.7,z,1.1,2.4,1.4,0x68a6a4,false,0,0,true);
        part('box',x+3,-9.4,z,1.2,1.2,1.6,boards,true);
    }
    const light=new THREE.PointLight(0xffc184,1.8,32);light.position.set(26,-6,0);
    scene.add(light);parts.push(light);
    for(let i=0;i<92;i++) {
        const x=49*Math.sin(i*37.41),z=49*Math.sin(i*17.27+.9);
        if(Math.hypot(x,z)<13 || (x>34 && x<48 && Math.abs(z)<44) ||
            forestDeckAt(x,z) || (Math.abs(Math.abs(x)-22)<5 && z>21)) continue;
        const h=4+(i%6),ground=terrainHeight(x,z);
        part('log',x,ground+h/2,z,.86,h,.86,bark,true);
        for(let j=0;j<3;j++) part('pine',x,ground+h*.75+j*1.45,z,5-j,4.8-j*.55,5-j, i%2?0x335939:0x406642);
        for(let j=0;j<3;j++) part('rock',x+j*.48,ground+.22,z+1.3,.7,.7,.8,0x697552);
    }
    for(const {shape,mat,matrices} of batches.values()) {
        const mesh=new THREE.InstancedMesh(geometries[shape],mat,matrices.length);
        matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));
        mesh.userData.noCollision=true;mesh.receiveShadow=mesh.castShadow=true;
        scene.add(mesh);parts.push(mesh);
    }
    return parts;
}
const forestCircuit = [[-22,18],[22,18],[22,-18],[-22,-18]];
function forestTrackPoint(pos,offset=0) {
    // Project onto the perimeter. Distances along it allow pursuit around either side.
    let bestDistance=Infinity, along=0, start=0;
    for(let i=0;i<4;i++) {
        const [x,z]=forestCircuit[i], [u,v]=forestCircuit[(i+1)%4];
        const length=Math.hypot(u-x,v-z);
        const t=THREE.MathUtils.clamp(((pos.x-x)*(u-x)+(pos.z-z)*(v-z))/(length*length),0,1);
        const distance=Math.hypot(pos.x-x-t*(u-x),pos.z-z-t*(v-z));
        if(distance<bestDistance) {bestDistance=distance;along=start+t*length;}
        start+=length;
    }
    const distance=(along+offset+160)%160;
    let remaining=distance;
    for(let i=0;i<4;i++) {
        const [x,z]=forestCircuit[i], [u,v]=forestCircuit[(i+1)%4], length=Math.hypot(u-x,v-z);
        if(remaining<=length) return {x:x+(u-x)*remaining/length,z:z+(v-z)*remaining/length,along};
        remaining-=length;
    }
}

function forestWaypoint(enemy,target) {
    const pos=enemy.position, feet=pos.y-enemy.userData.standingHeight;
    const below=feet<-2, targetBelow=target.y<-1;
    if (below || (targetBelow && !forestDeckAt(pos.x,pos.z)) || (targetBelow && feet<forestDeckHeight-.55)) {
        const sign=(below ? (targetBelow ? pos.z : target.z) : pos.z)<0?-1:1;
        if(!below) return Math.abs(pos.x-41)<2 && Math.abs(pos.z)>37 || mineRamp(pos.x,pos.z) ?
            {x:41,z:sign*14} : {x:41,z:sign*42};
        const goal=targetBelow ? target : {x:41,z:sign*42};
        if(mineRamp(pos.x,pos.z)) return {x:41,z:targetBelow ? (pos.z<0?-14:14) : (pos.z<0?-42:42)};
        const lane=mineXs.reduce((a,b)=>Math.abs(pos.x-a)<Math.abs(pos.x-b)?a:b);
        const destLane=mineXs.reduce((a,b)=>Math.abs(goal.x-a)<Math.abs(goal.x-b)?a:b);
        const cross=mineZs.reduce((a,b)=>Math.abs(goal.z-a)<Math.abs(goal.z-b)?a:b);
        if(Math.abs(pos.z-goal.z)<2 && Math.abs(pos.z-cross)<3) return goal;
        if(lane!==destLane || Math.abs(pos.x-lane)>3) {
            if(Math.abs(pos.z-cross)>1.5 && Math.abs(pos.x-lane)<=3) return {x:lane,z:cross};
            return {x:destLane,z:cross};
        }
        return goal;
    }
    const high=forestSupport(pos.x,pos.z,feet);
    const goal=forestSupport(target.x,target.z,target.y);
    const ropeX=pos.x<0?-22:22;
    if(high<6.9 && goal>3.5) return {x:ropeX,z:forestRopeZ};
    if(high<6.9) return null;
    const destination=goal<3.5?{x:ropeX,z:18}:target;
    if(goal<3.5 && Math.abs(pos.x-ropeX)<2 && pos.z>=16) return {x:ropeX,z:forestLandingZ};
    const delta=(forestTrackPoint(destination).along-forestTrackPoint(pos).along+240)%160-80;
    if(Math.abs(delta)<3) return destination;
    return forestTrackPoint(pos,Math.sign(delta)*Math.min(3,Math.abs(delta)));
}

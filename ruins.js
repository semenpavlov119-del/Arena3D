// Excavation, courtyard and temple share one continuous elevation profile.
const ruinsPit={x:24,z:-5,w:52,d:78};
const ruinsTemple={x:-27,z:-13,w:38,d:46};
const ruinsStairs=[
    {x:30,w:9,start:34,end:11,bottom:-10,top:0},
    {x:-27,w:9,start:32,end:10,bottom:0,top:8}
];
const buriedBuildings=[[19,-23],[40,-18],[18,2]];
const ruinsRooms=[-39,-27,-15];
const ruinsSpawns=[
    [[30,-24],[30,-5],[18,20],[42,18]],
    [[-5,-35],[-6,24],[-41,33],[24,42]],
    [[-38,4],[-16,4],[-39,-17],[-15,-17]]
];
function inRuinsRect(x,z,r) {
    return Math.abs(x-r.x)<=r.w/2 && Math.abs(z-r.z)<=r.d/2;
}
function ruinsHeight(x,z) {
    for(const [i,s] of ruinsStairs.entries()) {
        if(Math.abs(x-s.x)>s.w/2 || z<s.end || z>s.start) continue;
        const t=THREE.MathUtils.clamp((s.start-1-z)/(s.start-s.end-2),0,1);
        return i===0 ? -10*t : 8*t;
    }
    if(inRuinsRect(x,z,ruinsPit)) return -10;
    return inRuinsRect(x,z,ruinsTemple)?8:0;
}
function ruinsRadarFloor(pos) {
    const h=ruinsHeight(pos.x,pos.z);
    return h<-4?0:h>4?2:1;
}
function ruinsWaypoint(enemy,target) {
    const p=enemy.position,h=ruinsHeight(p.x,p.z),goal=ruinsHeight(target.x,target.z);
    if(Math.abs(h-goal)<.4) return null;
    const pit=h<-.2 || (h<1 && goal<-1);
    const s=ruinsStairs[pit?0:1];
    const towardsEnd=pit?goal<h:goal>h;
    const entry=towardsEnd?s.start+2:s.end-2,exit=towardsEnd?s.end-2:s.start+2;
    if(Math.abs(p.x-s.x)<3 && p.z>=s.end-3 && p.z<=s.start+3)
        return {x:s.x,z:exit};
    // Approach the cut or podium from a level landing.
    if(!pit && h<1 && p.z<12 && p.x>=-8) return {x:-4,z:34};
    if(Math.abs(p.z-entry)>1.5) return {x:p.x,z:entry};
    return {x:s.x,z:entry};
}

function drawRuinsPlan(ctx,size,level) {
    function rect(x,z,w,d,color) {
        const a=worldToMinimap({x:x-w/2,z:z+d/2},size),b=worldToMinimap({x:x+w/2,z:z-d/2},size);
        ctx.fillStyle=color;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    rect(0,0,104,104,level===1?'#574d40':'#232c2e');
    rect(24,-5,52,78,level===0?'#947557':'#423e39');
    rect(-27,-13,38,46,level===2?'#b29a71':'#504c43');
    if(level===0) for(const [x,z] of buriedBuildings) rect(x,z,10,12,'#584838');
    if(level===2) for(const x of [-33,-21]) rect(x,-23,1,18,'#615543');
    for(const s of ruinsStairs) {
        if(level===0 && s.x<0 || level===2 && s.x>0) continue;
        rect(s.x,(s.start+s.end)/2,s.w,s.start-s.end,'#d9b469');
        for(let z=s.end+2;z<s.start;z+=3) rect(s.x,z,s.w,.7,'#705e44');
    }
}

function decorateRuins() {
    const parts=[], batches=new Map(), transform=new THREE.Object3D();
    const stone=0xb39b74, shade=0x89765a, pale=0xd6c293, clay=0xa46343, jade=0x4f9487, gold=0xc6a558, wood=0x66503b;
    const shapes={block:new THREE.BoxGeometry(),pillar:new THREE.CylinderGeometry(.48,.53,1,12),
        bowl:new THREE.SphereGeometry(.5,12,8),rock:new THREE.IcosahedronGeometry(.55,0)};
    function part(x,y,z,w,h,d,color,solid=false,shape='block',tilt=0) {
        transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.rotation.set(0,0,tilt);transform.updateMatrix();
        if(solid) {
            const mesh=new THREE.Mesh(shapes[shape],new THREE.MeshStandardMaterial({color,roughness:.94}));
            transform.matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);
            mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);parts.push(mesh);
        } else {
            const key=shape+'/'+color;
            if(!batches.has(key)) batches.set(key,{shape,color,items:[]});
            batches.get(key).items.push(transform.matrix.clone());
        }
    }
    furnishLowerRooms("ruins",part);
    // Continuous slabs around the open cut expose stratified earth on its walls.
    for(const [l,r,n,s] of [[-60,-2,-60,60],[50,60,-60,60],[-2,50,-60,-44],[-2,50,34,60]]) {
        part((l+r)/2,-5.1,(n+s)/2,r-l,10.2,s-n,shade,true);
    }
    part(24,-10.25,-5,52,.5,78,0x927757,true);
    for(const x of [-1.92,49.92]) for(let i=0;i<5;i++)
        part(x,-1-i*1.9,-5,.12,.34,78,[shade,clay,stone][i%3]);
    part(-27,4,-13,38,8,46,stone,true);
    for(const [i,s] of ruinsStairs.entries()) {
        const n=44,dz=(s.start-s.end)/n,base=i?0:-10;
        for(let j=0;j<n;j++){
            const z=s.start-(j+.5)*dz,h=ruinsHeight(s.x,z);
            part(s.x,(base+h)/2-.09,z,s.w,h-base+.18,dz+.015,i?stone:wood);
            part(s.x,h+.015,z,s.w,.03,.09,i?pale:shade);
        }
    }
    function column(x,y,z,h) {
        part(x,y+.35,z,2.4,.7,2.4,shade,true);
        part(x,y+.7+h/2,z,1.56,h,1.56,stone,true,'pillar');
        for(let n=1;n<h;n+=1.35) part(x,y+.7+n,z,1.67,.1,1.67,pale,false,'pillar');
        part(x,y+h+.9,z,2.1,.4,2.1,pale);
    }
    // A roofless portico leads to three chambers along a shared gallery.
    for(const x of [-42,-34,-20,-12]) column(x,8,6,x===-20?2.2:5.7);
    part(-38,14.7,6,10,1,2.3,pale,true);
    for(const x of [-45,-33,-21,-9]) part(x,11.3,-23,1,6.6,24,shade,true);
    for(const x of ruinsRooms) {
        part(x,11.2,-35,11.5,6.4,1,stone,true);
        for(const side of [-1,1]) part(x+side*4,10.3,-11,3.8,4.6,.9,stone,true);
        part(x,8.85,-28,6,1.7,4,shade,true);
        for(let i=-3;i<=3;i++) part(x+i,12.5,-34.42,.48,1+.3*Math.cos(i),.13,gold,false,'block',i*.15);
    }
    // Pottery workshop, funerary chamber and astronomer's room.
    for(const dx of [-1.6,0,1.6]){
        part(-39+dx,10.55,-28,1.2,1.8,1.2,clay,false,'bowl');
        part(-39+dx,11.45,-28,.62,.48,.62,clay,false,'pillar');
    }
    part(-27,10.4,-28,4.7,1.4,2.3,pale,true);
    part(-27,11.25,-28,5,.34,2.6,gold);
    part(-28.5,11.53,-28,.85,.55,.72,jade,false,'bowl');
    part(-15,10.8,-28,2.7,2.7,2.7,jade,false,'bowl');
    for(let i=0;i<14;i++){const a=i*Math.PI/7;part(-15+1.65*Math.cos(a),10.85+.9*Math.sin(a),-28+1.65*Math.sin(a),.58,.15,.38,gold);}
    // Houses uncovered at different stages, all entered from the excavation floor.
    for(const [i,[x,z]] of buriedBuildings.entries()){
        const h=3.6+i*.8;
        part(x,-10+h/2,z-5.8,10,h,1,shade,true);
        for(const side of [-1,1]){
            part(x+side*4.8,-10+h*.36,z,1,h*.72,12,stone,true);
            part(x+side*3.65,-9,z+5.8,2.9,2,1,shade,true);
        }
        part(x,-9.4,z-3.8,4,1.2,2,wood,true);
        for(let j=0;j<4;j++) part(x-1.4+j*.88,-8.55,z-3.8,.72,.47,.64,j%2?jade:clay,false,'rock');
        for(let j=0;j<8;j++) part(x-4+j, -9.96,z+2, .8,.07,1.8,j%2?pale:clay);
    }
    for(const x of [14,45]) {
        part(x,-8.95,21,5,2.1,2.6,wood,true);
        for(let j=0;j<4;j++) part(x-1.7+j, -7.8,21,.78,.2,1.4,j%2?pale:clay);
        for(let j=0;j<5;j++) part(x+j*.7-1.4,-9.93,27,.08,.14,4,wood);
    }
    for(const [x,z,h] of [[-42,30,4],[-12,35,3],[2,-29,5],[2,-17,2],[0,9,3],[38,43,3.5]]) column(x,0,z,h);
    for(let i=0;i<38;i++){
        const x=-48+(i*17)%94,z=i%2?-44:47;
        part(x,.36,z+Math.sin(i)*2,1.3+(i%3)*.6,.9,1.5,shade,false,'rock');
    }
    for(const {shape,color,items} of batches.values()){
        const mesh=new THREE.InstancedMesh(shapes[shape],new THREE.MeshStandardMaterial({color,roughness:.9}),items.length);
        items.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.userData.noCollision=true;
        mesh.castShadow=mesh.receiveShadow=true;parts.push(mesh);scene.add(mesh);
    }
    return parts;
}

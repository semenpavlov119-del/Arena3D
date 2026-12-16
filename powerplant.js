const industrialScale=1.5;
function industrialPoint(x,z) {
    return {x:x*industrialScale,z:z*industrialScale};
}
// Turbine hall, overhead inspection circuit and the buried east-west cable run.
const plantDecks=[
    {x:0,z:-21,w:40,d:12},{x:0,z:21,w:32,d:6},
    {x:-13,z:1.5,w:6,d:33},{x:13,z:1.5,w:6,d:33}
];
function plantHeight(x,z,feet=0) {
    return plantLayoutHeight(x/industrialScale,z/industrialScale,feet);
}
function plantLayoutHeight(x,z,feet=0) {
    if(feet<-2 && Math.abs(z)<=11 && Math.abs(x)<=32) return -8;
    if(Math.abs(Math.abs(x)-13)<=3 && z>=24 && z<=44) {
        const ramp=8*THREE.MathUtils.clamp((43-z)/18,0,1);
        if(ramp<=feet+.6) return ramp;
    }
    if(feet>=7.4 && plantDecks.some(r=>Math.abs(x-r.x)<=r.w/2 && Math.abs(z-r.z)<=r.d/2)) return 8;
    return 0;
}
function plantLayer(p,offset=0) {
    const h=plantHeight(p.x,p.z,p.y-offset);
    return h<-3?0:h>4?2:1;
}
const plantPosts=[
    [[-27,0],[-13,0],[14,0],[27,0]],
    [[-36,-34],[36,34],[-36,33],[36,-33]],
    [[-13,-15],[13,-15],[-13,21],[13,21],[0,-21]]
];
function drawPlantPlan(ctx,size,level) {
    function rect(x,z,w,d,color) {
        const a=worldToMinimap(industrialPoint(x-w/2,z+d/2),size),b=worldToMinimap(industrialPoint(x+w/2,z-d/2),size);
        ctx.fillStyle=color;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    rect(0,0,104,104,level===1?'#36464b':'#19282c');
    if(level===0) rect(0,0,64,22,'#849b9b');
    if(level===2) for(const r of plantDecks) rect(r.x,r.z,r.w,r.d,'#889ca1');
    for(const side of [-1,1]) {
        if(level!==0) rect(13*side,34,6,20,'#dca255');
        if(level===1) for(const z of [-17,0,17]) rect(6*side,z,7,10,'#83979a');
    }
}
// Route around gaps using two-metre cells; ramps link cells on different levels.
function plantRoute(enemy,target,height=plantHeight,layer=plantLayer,solids=plantSolids,force=false) {
    const d=enemy.userData,p=enemy.position,from=layer(p,d.standingHeight),to=layer(target);
    if(!force && from===1 && to===1 && !d.plantPath) return null;
    const goalX=Math.round(target.x/2)*2,goalZ=Math.round(target.z/2)*2;
    const key=[goalX,goalZ,to].join('/');
    if(d.plantGoal!==key || !d.plantPath) {
        const sx=Math.round(p.x/2)*2,sz=Math.round(p.z/2)*2;
        const queue=[{x:sx,z:sz,h:height(sx,sz,p.y-d.standingHeight),prev:null}],seen=new Set();
        let best=queue[0],distance=Infinity;
        for(let i=0;i<queue.length;i++) {
            const n=queue[i], score=Math.hypot(n.x-goalX,n.z-goalZ)+3*Math.abs(n.h-height(goalX,goalZ,target.y));
            if(score<distance){distance=score;best=n;}
            if(score<1)break;
            for(const [dx,dz] of [[2,0],[-2,0],[0,2],[0,-2]]) {
                const x=n.x+dx,z=n.z+dz,h=height(x,z,n.h+.5),id=x+','+z+','+h;
                if(Math.abs(x)>46*industrialScale||Math.abs(z)>46*industrialScale||Math.abs(h-n.h)>1.1||seen.has(id))continue;
                seen.add(id);
                if(solids.some(b=>x+.7>b.min.x && x-.7<b.max.x && z+.7>b.min.z && z-.7<b.max.z &&
                    h+2.6>b.min.y && h+.06<b.max.y))continue;
                queue.push({x,z,h,prev:n});
            }
        }
        d.plantGoal=key;d.plantPath=[];
        for(let n=best;n.prev;n=n.prev)d.plantPath.push(n);
        d.plantPath.reverse();
    }
    while(d.plantPath.length && Math.hypot(p.x-d.plantPath[0].x,p.z-d.plantPath[0].z)<.85) d.plantPath.shift();
    if(!d.plantPath.length && from===1 && to===1) d.plantPath=null;
    return d.plantPath?.[0] || null;
}
const plantSolids=[];
function industrialScene(solids,scale=industrialScale) {
    const parts=[], details=new Map(),tmp=new THREE.Object3D();
    const horizontalScale=new THREE.Matrix4().makeScale(scale,1,scale);
    const shapes={box:new THREE.BoxGeometry(),drum:new THREE.CylinderGeometry(.5,.5,1,20)};
    function part(x,y,z,w,h,d,color,solid=false,shape='box',tilt=0,glow=false){
        const material=()=>new THREE.MeshStandardMaterial({color,roughness:.65,metalness:.25,emissive:glow?color:0});
        tmp.position.set(x,y,z);tmp.rotation.set(tilt,0,0);tmp.scale.set(w,h,d);tmp.updateMatrix();tmp.matrix.premultiply(horizontalScale);
        if(solid){
            const m=new THREE.Mesh(shapes[shape],material());tmp.matrix.decompose(m.position,m.quaternion,m.scale);
            m.castShadow=m.receiveShadow=true;scene.add(m);parts.push(m);
        }else{
            const key=[shape,color,glow].join('/');
            if(!details.has(key))details.set(key,{shape,mat:material(),items:[]});
            details.get(key).items.push(tmp.matrix.clone());
        }
    }
    function finish() {
        for(const {shape,mat,items} of details.values()){
            const mesh=new THREE.InstancedMesh(shapes[shape],mat,items.length);
            items.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.userData.noCollision=true;
            mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);parts.push(mesh);
        }
        solids.length=0;
        for(const m of parts)if(!m.userData.noCollision)solids.push(new THREE.Box3().setFromObject(m));
        return parts;
    }
    return {part,finish};
}
function decoratePowerplant() {
    const {part,finish}=industrialScene(plantSolids);
    const steel=0x495d67,silver=0x91a2a3,amber=0xe6a348,blue=0x559fc1;
    // Surface panels leave an opening next to each end generator.
    for(const [l,r,n,s] of [[-60,-32,-60,60],[-32,-24,-60,-27],[-32,-24,-4,60],[-24,24,-60,60],[24,32,-60,4],[24,32,27,60],[32,60,-60,60]])
        part((l+r)/2,-.25,(n+s)/2,r-l,.5,s-n,0x899093,true);
    part(0,-8.25,0,64,.5,22,steel,true);
    part(0,-2.5,0,48,.5,22,steel,true);
    for(const side of [-1,1]){
        part(0, -5,side*11.25,64,6,.5,steel,true);
        part(side*32.25,-5,0,.5,6,22,steel,true);
        part(side*28,-.25,side*15.5,8,.5,23,steel,true);
        for(const z of [-17,0,17]){
            const x=side*6;
            part(x,.55,z,7,1.1,10,steel,true);
            part(x,3.1,z,5,8,5,silver,true,'drum',Math.PI/2);
            for(const dz of [-3,-1.5,0,1.5,3])part(x,3.1,z+dz,5.25,.25,5.25,steel,false,'drum',Math.PI/2);
            part(x,3.1,z+4.13,3.7,.32,3.7,blue,false,'drum',Math.PI/2,true);
            part(x,5.55,z,1.4,.22,2.4,amber);
        }
        for(let j=0;j<40;j++){
            const z=24+(j+.5)*.5;
            part(side*13,plantLayoutHeight(side*13,z,8)-.14,z,6,.28,.5,silver);
        }
        for(const z of [-12,0,12]){
            part(side*15.5,4,z,.7,8,.8,steel,true);
            part(side*15.6,8.8,z,.2,1.6,.2,amber);
        }
        part(side*15.6,9.55,1.5,.15,.15,33,amber,true);
        part(side*10.4,9.55,1.5,.15,.15,33,amber,true);
        part(side*19.7,10,-21,.6,4,12,steel,true);
        for(const z of [-36,0,36]) {
            part(side*47,8,z,1.6,16,2,steel,true);
            part(0,16,z,95,.8,1.2,steel);
            part(side*23,15.4,z,15,.22,.52,0xffd69a,false,'box',0,true);
        }
        for(let i=0;i<4;i++)part(0,-6.7+i*.62,side*3.4,63,.32,.32,[amber,blue,steel,silver][i]);
        for(let x=-28;x<=28;x+=7) {
            part(x,-5.7,side*3.45,.3,3,.75,steel);
            part(x,-3.3,side*3,.9,.28,.4,0xffc27a,false,'box',0,true);
        }
    }
    for(const r of plantDecks)part(r.x,7.77,r.z,r.w,.46,r.d,steel,true);
    part(0,10.5,-26.7,40,5,.6,steel,true);
    part(0,13,-21,40,.4,12,steel,true);
    for(const x of [-14,-7,0,7,14]){
        part(x,8.9,-24,5.6,1.8,2,silver,true);
        part(x,10.25,-24.5,4.4,1.8,.26,steel);
        part(x,10.25,-24.3,4,1.45,.1,blue,false,'box',0,true);
        for(let j=0;j<5;j++)part(x-1.6+j*.8,10.1+Math.sin(j)*.25,-24.22,.55,.09,.05,0xb7ffe0);
    }
    for(const [l,h] of [[-51,0],[51,0]])part(l,1.3,h,1,2.6,103,steel,true);
    for(const z of [-51,51])part(0,1.3,z,103,2.6,1,steel,true);
    furnishLowerRooms("powerplant",part);
    return finish();
}

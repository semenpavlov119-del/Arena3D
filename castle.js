const castleTowers=[[-36,-36],[36,-36],[-36,36],[36,36]];
const castleDevices=[];
let castleCharge=0;
const castleRechargeSeconds=30;
let castleRechargeLeft=0;

function tickCastleRecharge(delta) {
    if(castleRechargeLeft<=0) return;
    castleRechargeLeft=Math.max(0,castleRechargeLeft-delta);
    if(castleRechargeLeft>0) return;
    castleCharge=0;
    for(const device of castleDevices) {
        device.active=false;
        device.light.material.emissive.setHex(0xce812d);
    }
}
function castleHeight(x,z,feet=0) {
    if(feet<-2 && Math.abs(x-16)<=18 && Math.abs(z)<12) return -8;
    if(Math.abs(x-16)<=5) {
        const a=Math.abs(z);
        if(a>=12 && a<=34) return -8*THREE.MathUtils.clamp((33-a)/19,0,1);
        if(a<12 && feet<-2) return -8;
    }
    const a=Math.abs(z);
    if(Math.abs(Math.abs(x)-36)<=6 && Math.abs(a-36)<=6) return 8;
    if(Math.abs(Math.abs(x)-36)<=3.5 && a>=10 && a<=30)
        return 8*THREE.MathUtils.clamp((a-11)/18,0,1);
    return 0;
}
function castleSheltered(enemy) {
    return enemy.userData.buried || (Math.abs(enemy.position.x-16)<=18 &&
        Math.abs(enemy.position.z)<=12 && enemy.position.y<-2);
}
function castleRollEscape(enemy) {
    if(castleCharge===3 && enemy.userData.castleFlee===undefined)
        enemy.userData.castleFlee=Math.random()<.5;
}
function castleNearbyDevice() {
    if(currentMapId!=='castle' || gameMode!=='basedefense' || castleRechargeLeft>0) return null;
    return castleDevices.find(d=>!d.active && d.light.position.distanceTo(player1.camera.position)<3);
}
function activateCastleDevice() {
    const d=castleNearbyDevice();
    if(!d || !player1.alive) return false;
    d.active=true;
    d.light.material.emissive.setHex(0x43f0ae);
    castleCharge++;
    if(castleCharge===3) enemies.forEach(castleRollEscape);
    if(castleCharge===4) {
        castleRechargeLeft=castleRechargeSeconds;
        for(const e of [...enemies]) {
            if(castleSheltered(e)) {
                e.userData.castleLeaving=!e.userData.buried;
                delete e.userData.castleFlee;
                delete e.userData.castlePath;
                continue;
            }
            killEnemy(e,true);
        }
        for(const device of castleDevices) spawnParticles(device.light.position,0x77ffd4,16);
    }
    return true;
}

function decorateCastle() {
    castleDevices.length=0;castleCharge=0;castleRechargeLeft=0;
    const parts=[], grey=0x808996, dark=0x48515f, brass=0xb88a52;
    function box(x,y,z,w,h,d,color,solid=true) {
        const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color,roughness:.82}));
        m.position.set(x,y,z);m.userData.noCollision=!solid;
        m.receiveShadow=m.castShadow=true;scene.add(m);parts.push(m);return m;
    }
    furnishLowerRooms("castle",box);
    // Surface slabs leave both stair mouths open above the vaulted cellar.
    for(const [l,r,n,s] of [[-60,11,-60,60],[21,60,-60,60],[11,21,-60,-34],[11,21,-12,12],[11,21,34,60]])
        box((l+r)/2,-.25,(n+s)/2,r-l,.5,s-n,0x9b9790);
    box(16,-8.25,0,10,.5,68,0x686b72);
    box(16,-8.25,0,36,.5,24,0x686b72);
    for(const x of [10.6,21.4])for(const z of [-23,23])box(x,-4,z,.8,8,22,dark);
    for(const x of [-2.4,34.4])box(x,-4,0,.8,8,24,dark);
    for(const x of [4.5,27.5])for(const z of [-12.4,12.4])box(x,-4,z,13,8,.8,dark);
    box(16,-2.75,0,36,.5,24,dark);
    for(const z of [-8,0,8]){
        for(const x of [11.6,20.4]) box(x,-5.7,z,.7,4.6,.9,grey);
        box(16,-3.3,z,9,.6,1,grey);
        box(12,-5.2,z,.36,.66,.36,brass,false).material.emissive.setHex(0xff9944);
    }
    for(const sign of [-1,1]) {
        box(sign*47,3,0,1.8,6,95,grey);
        box(0,3,sign*47,94,6,1.8,grey);
        for(let i=-44;i<=44;i+=5) {
            box(i,6.6,sign*47,2,1.2,2,dark,false);
            box(sign*47,6.6,i,2,1.2,2,dark,false);
        }
        for(let i=0;i<32;i++){
            const z=sign*(12+(i+.5)*22/32), y=castleHeight(16,z);
            box(16,y-.12,z,10,.24,22/32,grey,false);
        }
    }
    for(const [x,z] of castleTowers) {
        const side=Math.sign(z);
        box(x,4,z,12,8,12,grey);
        box(x,7.8,z,12.4,.4,12.4,dark);
        for(const dx of [-5,0,5]) box(x+dx,8.65,z+side*5.5,2,1.3,1.1,grey);
        for(const dx of [-5.5,5.5]) box(x+dx,8.65,z,1.1,1.3,3,grey);
        for(let i=0;i<32;i++){
            const sz=side*(10+(i+.5)*20/32), y=castleHeight(x,sz);
            box(x,y/2-.06,sz,7,y+.12,20/32,i%2?grey:0x89909a,false);
        }
        if(gameMode==='basedefense'){
            box(x+2.7,8.6,z,1.6,1.2,1.6,dark);
            const light=box(x+2.7,9.45,z,.9,.55,.9,brass,false);
            light.material.emissive.setHex(0xce812d);
            castleDevices.push({light,active:false});
        }
    }
    return parts;
}

// A two-metre grid distinguishes the cellar from the courtyard directly above it.
const castleBlockedBySnapshot=new WeakMap();
function castleEscapePath(enemy,leave,boxes) {
    // All refugees in this frame share the same collision snapshot.
    let blocked=castleBlockedBySnapshot.get(boxes);
    if(!blocked) castleBlockedBySnapshot.set(boxes,blocked=new Map());
    const p=enemy.position, data=enemy.userData;
    const height=castleHeight(p.x,p.z,p.y-data.standingHeight);
    const sx=Math.round(p.x/2)*2, sz=Math.round(p.z/2)*2;
    const start={x:sx,z:sz,y:castleHeight(sx,sz,height),prev:null};
    const queue=[start], seen=new Set(), obstacle=new THREE.Box3();
    const exitSign=p.z<0?-1:1;
    for(let i=0;i<queue.length;i++) {
        const n=queue[i];
        if(leave ? n.y===0 && Math.abs(n.z-exitSign*36)<=2 && Math.abs(n.x-16)<3 :
            n.y===-8 && Math.abs(n.z)<=8 && Math.abs(n.x-16)<=2) {
            const path=[];
            for(let step=n;step.prev;step=step.prev) path.push(step);
            return path.reverse();
        }
        for(const [dx,dz] of [[0,2],[0,-2],[2,0],[-2,0]]) {
            const x=n.x+dx,z=n.z+dz,y=castleHeight(x,z,n.y);
            const key=x+','+z+','+y;
            if(seen.has(key)||Math.abs(x)>44||Math.abs(z)>44||Math.abs(y-n.y)>1.1) continue;
            seen.add(key);
            if(!blocked.has(key)) {
                obstacle.min.set(x-.85,y+.04,z-.85);obstacle.max.set(x+.85,y+3.7,z+.85);
                blocked.set(key,Math.hypot(x,z)<5 || boxes.some(b=>obstacle.intersectsBox(b)));
            }
            if(blocked.get(key)) continue;
            queue.push({x,z,y,prev:n});
        }
    }
    return [];
}
function moveCastleRefugee(enemy,delta,boxes) {
    const d=enemy.userData;
    const leave=d.castleLeaving;
    if((!d.castleFlee && !leave) || d.buried) return false;
    if(!leave && castleSheltered(enemy)) return true;
    if(!d.castlePath) d.castlePath=castleEscapePath(enemy,leave,boxes);
    if(d.summit && d.castlePath.length) {
        clearParkourPlatforms();
        d.summit=null;
        d.warded=false;
        d.standingHeight=1.75;
    }
    const next=d.castlePath[0];
    if(!next) {
        if(leave) { delete d.castleLeaving; delete d.castlePath; }
        return false;
    }
    const p=enemy.position, dx=next.x-p.x,dz=next.z-p.z,dist=Math.hypot(dx,dz);
    const t=dist?Math.min(1,Math.max(3,d.speed||3)*delta/dist):1;
    p.x+=dx*t;p.z+=dz*t;
    p.y=castleHeight(p.x,p.z,next.y)+d.standingHeight;
    if(dist>.01) enemy.rotation.y=Math.atan2(dx,dz);
    if(t===1) d.castlePath.shift();
    return true;
}

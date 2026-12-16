// Rooms use local map coordinates. A positive door faces increasing Z.
function roomRows(xs,zs,w,d,door) {
    return zs.flatMap(z=>xs.map(x=>({x,z,w,d,door:door(z)})));
}
const lowerRoomLayouts={
    roofs:{y:-7,scale:1.5,wall:0x566776,accent:0xb69b77,rooms:roomRows([-28,-20,-12,-4,4,12,20,28],[-38],8,9,()=>1).concat(roomRows([-16,-8,0,8,16],[-12],8,9,()=>-1))},
    factory:{y:-6,scale:1.5,wall:0x636e70,accent:0xc38b51,rooms:roomRows([-6,6],[-6.5,6.5],10,6,z=>-Math.sign(z))},
    powerplant:{y:-8,scale:1.5,wall:0x526372,accent:0x74a7aa,rooms:roomRows([-16,-5,6,17],[-7.6,7.6],10,6,z=>-Math.sign(z))},
    castle:{y:-8,scale:1,wall:0x71777d,accent:0xc49b63,rooms:roomRows([4,28],[-7.5,7.5],10,8,z=>-Math.sign(z))},
    forest:{y:-10,scale:1,wall:0x64594b,accent:0xad8459,rooms:roomRows([-4,26],[-7,7],22,6,z=>-Math.sign(z))},
    ruins:{y:-10,scale:1,wall:0x997e60,accent:0xcfac73,rooms:roomRows([8,20,33,45],[-38],9,9,()=>1)},
    canyon:{y:-11,scale:1.5,wall:0x956444,accent:0xceaa78,rooms:roomRows([-38,-13,14,38],[-25,25],9,8,z=>-Math.sign(z))},
    arctic:{y:-9,scale:1.5,wall:0x7197a5,accent:0xbde2e2,rooms:roomRows([-35,-11,11,35],[-26,26],9,7,z=>-Math.sign(z))},
    relay:{y:-10,scale:1,wall:0x47565d,accent:0x83b4a2,rooms:roomRows([-31,-12,12,31],[-24,25],9,8,z=>-Math.sign(z))}
};
function lowerRoomAt(id,x,z) {
    return lowerRoomLayouts[id].rooms.some(r=>Math.abs(x-r.x)<=r.w/2 && Math.abs(z-r.z)<=r.d/2+.02);
}
function lowerRoomWalls(r,emit){
    const t=.32,gap=3.6,wing=(r.w-gap)/2;
    for(const s of [-1,1]){
        emit(r.x+s*(r.w-t)/2,r.z,t,r.d);
        emit(r.x+s*(gap+wing)/2,r.z+r.door*(r.d-t)/2,wing,t);
    }
    emit(r.x,r.z-r.door*(r.d-t)/2,r.w,t);
}
function furnishLowerRooms(id,part){
    const {y,wall,accent,rooms}=lowerRoomLayouts[id];
    rooms.forEach((r,i)=>{
        const {x,z,w,d,door}=r;
        const h=id==='ruins'?2.7:3.7;
        lowerRoomWalls(r,(cx,cz,width,depth)=>part(cx,y+h/2,cz,width,h,depth,wall,true));
        if(id==='roofs'){
            part(x,y-.2,z,w,.4,d,wall,true);
            part(x,y+h+.13,z,w,.26,d,wall,true);
        }
        const back=z-door*(d/2-1.25);
        if(i%3===0){
            // Shelves and stacked supply bins.
            for(const dx of [-1.6,1.6])part(x+dx,y+1.15,back,.18,2.3,1,accent,true);
            for(const shelf of [.35,1.3,2.25])part(x,y+shelf,back,3.5,.16,1.2,accent,true);
            for(const dx of [-1,.3])part(x+dx,y+.8,back,1,.75,.9,wall,false);
        }else if(i%3===1){
            part(x,y+.6,back,3.8,1.2,1.35,wall,true);
            part(x,y+1.28,back,4,.16,1.55,accent,false);
            for(const dx of [-1.2,.7])part(x+dx,y+1.55,back,.8,.4,.7,wall,false);
        }else{
            for(const dx of [-1.1,1.1]){
                part(x+dx,y+.72,back,1.8,1.44,1.5,accent,true);
                part(x+dx,y+1.5,back,1.9,.12,1.6,wall,false);
            }
        }
        part(x,y+h-.2,z+door*(d/2-.16),3.6,.24,.34,accent,false);
    });
}
function drawLowerRooms(ctx,size,id){
    const layout=lowerRoomLayouts[id];
    if(!layout)return;
    const rect=(x,z,w,d,color)=>{
        const a=worldToMinimap({x:(x-w/2)*layout.scale,z:(z+d/2)*layout.scale},size);
        const b=worldToMinimap({x:(x+w/2)*layout.scale,z:(z-d/2)*layout.scale},size);
        ctx.fillStyle=color;ctx.fillRect(a.x,a.y,Math.max(1,b.x-a.x),Math.max(1,b.y-a.y));
    };
    for(const r of layout.rooms){
        rect(r.x,r.z,r.w,r.d,'#7e7567');
        lowerRoomWalls(r,(x,z,w,d)=>rect(x,z,w,d,'#ccc0a7'));
    }
}
const undergroundStops={
    roofs:['lift',30,-25,-7,1.5],factory:['lift',0,1,-6,1.5],
    powerplant:['lift',19,0,-8,1.5],relay:['lift',18,8,-10,1],
    city:['hatch',8,14,-9,1],castle:['hatch',16,4,-8,1],
    arctic:['hatch',32,8,-9,1.5],canyon:['hoist',30,-5,-11,1.5]
};
let undergroundRide=null, transitRides=new WeakMap();
function buildUndergroundStop(id){
    const config=undergroundStops[id];
    undergroundRide=null;transitRides=new WeakMap();
    if(!config)return [];
    const [type,lx,lz,bottom,scale]=config,x=lx*scale,z=lz*scale;
    const group=new THREE.Group(), moving=new THREE.Group(),colliders=[];
    group.position.set(x,0,z);group.add(moving);group.userData.noCollision=true;
    function box(parent,a,y,b,w,h,d,color){
        const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshStandardMaterial({color}));
        m.position.set(a,y,b);parent.add(m);colliders.push(m);return m;
    }
    const steel=0x505e67,signal=0xffbd55;
    for(const y of [0,bottom]){
        box(group,1.55,y+1,0,.32,2,.48,steel);
        box(group,1.55,y+1.55,.27,.25,.35,.1,signal);
    }
    if(type==='hatch'){
        box(moving,0,.1,-1.05,2.2,.18,2.1,steel);
        moving.position.z=1.05;
        for(let y=bottom+.4;y<0;y+=.48)box(group,0,y,-1.12,1,.1,.18,signal);
        for(const a of [-.54,.54])box(group,a,bottom/2,-1.12,.1,-bottom,.13,steel);
    }else{
        box(moving,0,.08,0,2.8,.16,2.8,steel);
        for(const a of [-1.32,1.32]){
            box(moving,a,1.1,0,.12,.15,2.7,signal);
            for(const b of [-1.25,1.25])box(moving,a,.62,b,.12,1.2,.12,steel);
        }
        box(group,-1.56,bottom/2+1,0,.25,2-bottom,.32,steel);
    }
    scene.add(group);undergroundRide={type,x,z,bottom,moving,colliders,occupant:null};return [group];
}
function nearbyTransit(p){
    const s=undergroundRide;
    if(!s || !p.alive)return null;
    const pos=p.camera.position,feet=pos.y-p.height;
    return Math.hypot(pos.x-s.x,pos.z-s.z)<2.3 && Math.min(Math.abs(feet),Math.abs(feet-s.bottom))<.8?s:null;
}
function startTransit(p){
    const s=nearbyTransit(p);
    if(!s)return false;
    if(transitOccupied(s))return true;
    const down=p.camera.position.y-p.height>s.bottom/2;
    transitRides.set(p,{from:down?0:s.bottom,to:down?s.bottom:0,t:0});
    s.occupant=p;p.velocity.set(0,0,0);p.knockback.set(0,0,0);return true;
}
function tickTransit(p,dt,position=p.camera.position,height=p.height){
    const ride=transitRides.get(p),s=undergroundRide;
    if(!ride || s?.occupant!==p)return false;
    p.traversalKind=s.type==='hatch'?'ladder':'lift';
    if (!ride.boardingStart) ride.boardingStart=position.clone();
    ride.boarding=Math.min(1,(ride.boarding || 0)+dt/.4);
    if(ride.boarding<1){position.lerpVectors(ride.boardingStart,new THREE.Vector3(s.x,ride.from+height,s.z),THREE.MathUtils.smoothstep(ride.boarding,0,1));return true;}
    ride.t=Math.min(1,ride.t+dt/Math.max(2.2,Math.abs(ride.to-ride.from)/(s.type==='hatch'?2:3)));
    const k=ride.t*ride.t*(3-2*ride.t),feet=ride.from+(ride.to-ride.from)*k;
    position.set(s.x,feet+height+(s.type==='hatch'?0:.16),s.z);
    if(s.type==='hatch')s.moving.rotation.x=-1.42*Math.min(1,ride.t*8,(1-ride.t)*8);
    else s.moving.position.y=feet;
    p.onGround=ride.t===1;
    if(p.onGround){p.traversalKind=null;transitRides.delete(p);s.occupant=null;}
    return true;
}

// Cut the actual floor and soffit meshes so the rider has a clear shaft.
function carveTransitOpening(id,parts){
    const config=undergroundStops[id];
    if(!config)return;
    const [,lx,lz,bottom,scale]=config,x=lx*scale,z=lz*scale,r=1.5;
    for(let i=parts.length-1;i>=0;i--){
        const mesh=parts[i];
        if(mesh.geometry?.type!=='BoxGeometry' || mesh.isInstancedMesh || mesh.userData.noCollision ||
            mesh.rotation.x || mesh.rotation.y || mesh.rotation.z)continue;
        const {min:a,max:b}=new THREE.Box3().setFromObject(mesh);
        if(b.y<bottom+1.9 || b.y>.05 || b.y-a.y>1.5 || a.x>=x+r || b.x<=x-r || a.z>=z+r || b.z<=z-r)continue;
        const l=Math.max(a.x,x-r),h=Math.min(b.x,x+r);
        const replacements=[];
        for(const [left,right,near,far] of [[a.x,l,a.z,b.z],[h,b.x,a.z,b.z],[l,h,a.z,Math.max(a.z,z-r)],[l,h,Math.min(b.z,z+r),b.z]]){
            if(right-left<.001 || far-near<.001)continue;
            const piece=new THREE.Mesh(new THREE.BoxGeometry(right-left,b.y-a.y,far-near),mesh.material);
            piece.position.set((left+right)/2,(a.y+b.y)/2,(near+far)/2);
            piece.castShadow=mesh.castShadow;piece.receiveShadow=mesh.receiveShadow;
            scene.add(piece);replacements.push(piece);
        }
        scene.remove(mesh);parts.splice(i,1,...replacements);
    }
}

function transitOccupied(s){
    return s.occupant && (s.occupant.alive || enemies.includes(s.occupant));
}
function enemyLiftTravel(enemy,target,dt,boxes){
    const s=undergroundRide,d=enemy.userData,p=enemy.position;
    if(!s || s.type!=='lift')return false;
    if(tickTransit(enemy,dt,p,d.standingHeight)){
        if(!transitRides.has(enemy))p.z=s.z+2.55;
        return true;
    }
    const feet=p.y-d.standingHeight,below=feet<s.bottom/2;
    if(below===(target.y<s.bottom/2) || d.buried || d.summit || d.isMimic && !d.revealed)return false;
    const floor=below?s.bottom:0;
    if(Math.abs(feet-floor)<1 && Math.hypot(p.x-s.x,p.z-s.z)<3.1){
        if(!transitOccupied(s)){
            transitRides.set(enemy,{from:floor,to:below?0:s.bottom,t:0});
            s.occupant=enemy;d.plantGoal=null;d.plantPath=null;
        }
        return true;
    }
    const [height,layer,solids]=currentMapId==='factory'?[factoryHeight,factoryLayer,factorySolids]:
        currentMapId==='roofs'?[roofHeight,roofLayer,roofSolids]:
        currentMapId==='relay'?[siteHeight,siteLayer,siteSolids]:[plantHeight,plantLayer,plantSolids];
    const landing={x:s.x,y:floor,z:s.z+2.4};
    const waypoint=plantRoute(enemy,landing,height,layer,solids,true) || landing;
    const dir=new THREE.Vector3(waypoint.x-p.x,0,waypoint.z-p.z);
    const step=Math.min(dir.length(),dt*d.speed);
    dir.normalize();
    if(!movementIsBlocked(enemy,dir,step,boxes)){
        p.addScaledVector(dir,step);settleEnemyOnTerrain(enemy);
    }
    return true;
}

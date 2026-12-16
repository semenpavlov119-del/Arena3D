// A full-height window wall wraps three occupied floors above the city.
const towerStorey = 12;
const towerFlights = [{x:38,base:0},{x:-38,base:towerStorey}];
indoorArenas.skyscraper = {lamp:0xffe6c1,shell:0x75889b,floor:0xa1a8ac,
    posts:[[-30,-33],[30,-33],[-31,32],[31,32]],flanks:[[-20,31],[20,31],[-30,-16],[30,-16]]};

function towerGround(x,z,feet=0) {
    let height = 0;
    for (const {x:cx,base} of towerFlights) {
        const inFlight = Math.abs(x-cx)<=5 && Math.abs(z)<=18;
        if (inFlight) {
            const ramp = base + towerStorey*THREE.MathUtils.clamp((z+15)/30,0,1);
            if (ramp<=feet+.65) height=Math.max(height,ramp);
        } else if (base+towerStorey<=feet+.65) height=base+towerStorey;
    }
    return height;
}

// Use the supporting storey so jumping on furniture keeps the same plan.
function towerRadarFloor(position,eyeHeight=0) {
    return Math.round(towerGround(position.x,position.z,position.y-eyeHeight)/towerStorey);
}

const towerRadarPlans = [];
function towerRadarPlan(level,size) {
    if (towerRadarPlans[level]?.width===size) return towerRadarPlans[level];
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=size;
    const ctx=canvas.getContext('2d');
    function footprint(x1,z1,x2,z2,color) {
        const a=worldToMinimap({x:x1,z:z2},size), b=worldToMinimap({x:x2,z:z1},size);
        ctx.fillStyle=color;
        ctx.fillRect(a.x,a.y,Math.max(1,b.x-a.x),Math.max(1,b.y-a.y));
    }
    footprint(-52,-52,52,52,'#233841');
    const base=level*towerStorey;
    for(const obj of mapDecorations) {
        if (!obj.isMesh || obj.userData.noCollision || obj.position.y<=base ||
            obj.position.y>=base+towerStorey) continue;
        const b=new THREE.Box3().setFromObject(obj);
        footprint(b.min.x,b.min.z,b.max.x,b.max.z,'#80969a');
    }
    footprint(-6,-47,6,-41,'#c48579');
    for(const flight of towerFlights) {
        if (flight.base!==base && flight.base+towerStorey!==base) continue;
        footprint(flight.x-5,-17,flight.x+5,17,'#876a3d');
        for(let z=-14;z<=14;z+=4) footprint(flight.x-4,z,flight.x+4,z+.55,'#eed0a0');
        const point=worldToMinimap({x:flight.x,z:0},size);
        ctx.fillStyle='#19232b';
        ctx.fillRect(point.x-7,point.y-7,14,14);
        ctx.fillStyle='#ffda91';
        ctx.font='bold 14px sans-serif';ctx.textAlign='center';
        ctx.fillText(flight.base===base?'↑':'↓',point.x,point.y+5);
    }
    towerRadarPlans[level]=canvas;
    return canvas;
}

function towerStairTarget(enemy,target) {
    const position=enemy.position, data=enemy.userData;
    if (data.stairExit && Math.abs(position.z-data.stairExit.z)>1) return data.stairExit;
    data.stairExit=null;
    const feet = position.y-data.standingHeight;
    const goal = towerGround(target.x,target.z,target.y);
    if (Math.abs(goal-feet)<.5) return null;
    const ascending = goal>feet;
    const flight = ascending ? towerFlights.find(f=>f.base+towerStorey>feet+.05) :
        [...towerFlights].reverse().find(f=>f.base<feet-.05);
    if (!flight) return null;
    const sign = ascending ? 1 : -1;
    const aligned = Math.abs(position.x-flight.x)<3;
    const ramp = flight.base+towerStorey*THREE.MathUtils.clamp((position.z+15)/30,0,1);
    if (aligned && Math.abs(position.z)<=22 && Math.abs(feet-ramp)<.75) {
        data.stairExit=new THREE.Vector3(flight.x,0,sign*22);
        return data.stairExit;
    }
    const entry = -sign*21;
    const otherShaft = towerFlights.some(f=>f!==flight && Math.abs(position.x-f.x)<7);
    if (otherShaft && Math.abs(position.z)>18)
        return new THREE.Vector3(0,0,position.z);
    if (!aligned && Math.abs(position.z-entry)>2) return new THREE.Vector3(position.x,0,entry);
    return new THREE.Vector3(flight.x,0,entry);
}

function decorateSkyscraper() {
    const parts=[], batches=new Map();
    const transform=new THREE.Object3D();
    const steel=0x314453, wood=0xb98055, brass=0xcb9e68, paper=0xf5ebd6;
    // Decorative details share instanced draws. Gameplay solids keep individual hit boxes.
    function piece(x,y,z,w,h,d,color,options={}) {
        const {solid=false,shape='box',glow=false,alpha=1,tilt=0,turn=0}=options;
        const key=[shape,color,glow,alpha].join('/');
        const geometry=()=>shape==='round' ? new THREE.CylinderGeometry(.5,.5,1,16) :
            shape==='oval' ? new THREE.SphereGeometry(.5,12,8) : new THREE.BoxGeometry(1,1,1);
        const material=()=>new THREE.MeshStandardMaterial({color,roughness:.65,
            emissive:glow?color:0,emissiveIntensity:.75,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1});
        transform.position.set(x,y,z); transform.rotation.set(tilt,turn,0);
        transform.scale.set(w,h,d); transform.updateMatrix();
        if (solid) {
            const mesh=new THREE.Mesh(geometry(),material());
            transform.matrix.decompose(mesh.position,mesh.quaternion,mesh.scale);
            parts.push(mesh);scene.add(mesh);return mesh;
        }
        if (!batches.has(key)) batches.set(key,{geometry:geometry(),material:material(),matrices:[]});
        batches.get(key).matrices.push(transform.matrix.clone());
    }
    const solid={solid:true}, lit={glow:true};
    function table(x,y,z,w=5,d=2.6) {
        piece(x,y+1.65,z,w,.3,d,wood,solid);
        for (const side of [-1,1]) piece(x+side*(w/2-.4),y+.77,z,.28,1.54,d-.45,steel,solid);
    }
    function computer(x,y,z) {
        piece(x,y+.67,z,1.86,1.12,.15,steel);
        piece(x,y+.68,z+.085,1.67,.9,.03,0x297487,lit);
        for (let i=0;i<3;i++) piece(x-.35,y+.9-i*.18,z+.11,.7-i*.11,.05,.02,0x9fe0d1,lit);
        piece(x,y+.1,z,.35,.3,.3,steel);
        piece(x,y+.045,z+.72,1.22,.09,.43,0x374656);
        piece(x+.91,y+.06,z+.71,.2,.12,.32,steel,{shape:'oval'});
    }
    function chair(x,y,z,executive=false) {
        const c=executive?0x553b32:0x375667;
        piece(x,y+.98,z,1.45,.3,1.45,c,solid);
        piece(x,y+1.68,z+.62,1.45,executive?1.95:1.35,.24,c,solid);
        piece(x,y+.5,z,.23,.85,.23,steel);
        for (const angle of [0,1.05,2.1]) piece(x,y+.12,z,1.5,.15,.13,steel,{turn:angle});
    }
    function deskPapers(x,y,z) {
        for(let i=0;i<5;i++) {
            piece(x+i*.09,y+i*.018,z+i*.04,1.1,.015,.78,paper,{turn:i*.08});
        }
        for(let i=0;i<3;i++) piece(x+.38,y+.088,z+.05+i*.13,.68,.009,.025,steel);
    }
    for (let level=0;level<3;level++) {
        const y=level*towerStorey;
        if(level) {
            const cx=towerFlights[level-1].x;
            for (const [left,right] of [[-52,cx-5],[cx+5,52]])
                piece((left+right)/2,y-.25,0,right-left,.5,104,0x798692,solid);
            for(const sign of [-1,1]) piece(cx,y-.25,sign*35,10,.5,34,0x798692,solid);
        }
        for (const sign of [-1,1]) {
            for(const axis of ['x','z']) {
                function facade(along,up,w,h,d,color,opts) {
                    const isX=axis==='x';
                    piece(isX?sign*52:along,y+up,isX?along:sign*52,isX?d:w,h,isX?w:d,color,opts);
                }
                facade(0,6,104,12,.28,0x94cfe3,{solid:true,alpha:.13});
                for(const up of [.5,9.3,11.6]) facade(0,up,104,up===.5?1:.35,.58,steel);
                for(let n=-48;n<=48;n+=8) facade(n,6,.24,12,.58,steel);
            }
            for(const z of [-32,0,32]) {
                piece(sign*18,y+11.5,z,16,.22,.62,brass);
                piece(sign*18,y+11.34,z,15.8,.07,.45,0xffe4b7,lit);
            }
        }
        // Sealed lift doors and a dark call panel on every landing.
        piece(0,y+3,-44,12,6,6,steel,solid);
        for(const x of [-1.52,1.52]) piece(x,y+2.35,-40.93,2.98,4.7,.12,0x89969f);
        piece(4,y+1.7,-40.88,.5,1,.16,0x202c36);
        piece(4,y+1.8,-40.77,.16,.16,.04,0xdc5143,lit);
        for(const angle of [-.8,.8]) {
            const bar=piece(0,y+3,-40.78,4.8,.22,.07,0xd7a64e,{solid:true});
            bar.rotation.z=angle;
            bar.userData.noCollision=true;
        }
        for(let n=0;n<=level;n++) piece(-level*.35+n*.7,y+5.25,-40.9,.26,.56,.16,brass,lit);
    }
    piece(0,36.25,0,104,.5,104,0x798692,solid);
    for(const {x,base} of towerFlights) {
        for(let i=0;i<40;i++) {
            const z=-15+(i+.5)*.75, h=(i+1)*.3;
            piece(x,base+h-.18,z,10,.36,.75,0x768894);
            piece(x,base+h+.01,z-.34,10,.02,.08,brass);
        }
        piece(x,base+11.8,16.5,10,.4,3,0x768894);
        for(const side of [-1,1]) {
            const railX=x+side*4.85;
            piece(railX,base+7.35,0,.2,.18,Math.hypot(30,12),brass,{tilt:-Math.atan2(12,30)});
            for(let i=0;i<=10;i++) piece(railX,base+.7+i*1.2,-15+i*3,.13,1.4,.13,steel);
        }
    }
    // Ground floor: four desk banks separated by full-width circulation aisles.
    for(const x of [-23,-10,10,23]) for(const z of [-26,-11,6,22]) {
        table(x,0,z);computer(x,1.8,z-.45);chair(x,0,z+2.2);
        piece(x-1.6,.65,z,.7,1.3,1.55,steel);
        if(z<0)deskPapers(x+1.65,1.82,z+.25);
    }
    // The broken meeting room and the aquarium lounge.
    const y=towerStorey;
    for(const x of [-19,15]) {
        piece(x,y+1.25,2,7,.35,3.8,wood,{solid:true,tilt:.88});
        for(const dx of [-2.7,2.7]) piece(x+dx,y+1.6,.6,.35,.4,3,steel);
        piece(x+4,y+.62,6,1.45,1.1,1.4,steel,{solid:true,tilt:1.2});
        deskPapers(x-1,y+.04,6);
    }
    piece(-8,y+1.05,-18,1.55,2.1,1.5,0xe3e6dc,solid);
    piece(-8,y+2.76,-18,1.22,1.45,1.22,0x69bbd5,{shape:'round',alpha:.72});
    piece(-8,y+1.4,-17.2,.82,.6,.15,steel);
    piece(-7.3,y+.035,-15.8,4.3,.06,2.7,0x65b8c5,{shape:'oval',alpha:.65});
    piece(16,y+.8,-20,11,1.6,3.8,steel,solid);
    piece(16,y+3.4,-20,10.8,3.6,3.6,0x54cdd6,{solid:true,alpha:.36});
    piece(16,y+5.3,-20,11,.22,3.8,steel);
    for(let i=0;i<12;i++){
        const x=11.6+i*.8,z=-20+Math.sin(i)*.95;
        piece(x,y+1.95,z,.25,.8+i%3*.25,.26,0x397d65,{shape:'oval'});
        piece(x,y+3.4+Math.sin(i*2)*.65,z,.65,.29,.26,i%2?0xffba57:0x80e4e6,{shape:'oval'});
        piece(x-.36,y+3.4+Math.sin(i*2)*.65,z,.19,.32,.13,brass);
    }
    // A fallen filing cabinet has spilled its binders beside the meeting tables.
    piece(-19,y+.82,15,4.4,1.64,2.4,0x697b80,solid);
    for(let i=0;i<3;i++){
        piece(-20.4+i*1.35,y+.85,16.3,1.15,1.25,.25,0x80939a);
        piece(-20.4+i*1.35,y+.98,16.46,.42,.09,.07,steel);
        piece(-19+i*1.2,y+.13,18+Math.sin(i),.84,.22,1.3,
            [0x995745,0x355d6c,0xa38d5e][i],{turn:i*.7});
    }
    for(const x of [-10.2,-9.6,-9]) piece(x,y+.14,-16.9,.26,.28,.26,paper,{shape:'round',tilt:1.15});
    // Executive suite, with a central doorway and a low credenza behind the desk.
    for(const side of [-1,1]){
        piece(side*12.5,27,-4,17,6,.35,0x99c3cb,{solid:true,alpha:.32});
        piece(side*21,27,-20,.45,6,32,wood,solid);
        piece(side*12.5,30,-4,17,.24,.46,brass);
        piece(side*10,25,-35,7,2,2.6,wood,solid);
    }
    table(0,24,-22,10,4); computer(-1.4,25.8,-22.6); chair(0,24,-19,true);
    deskPapers(2.2,25.82,-22); deskPapers(.7,25.82,-20.9);
    for(const x of [-12,12]) chair(x,24,7);
    function planter(x,y,z) {
        piece(x,y+.66,z,2.4,1.32,2.4,steel,{solid:true,shape:'round'});
        piece(x,y+1.35,z,2,.12,2,0x514638,{shape:'round'});
        for(let i=0;i<7;i++) {
            const a=i*2.4;
            piece(x+Math.sin(a)*.58,y+2.25,z+Math.cos(a)*.58,.5,2.6,.65,
                i%2?0x47755b:0x688758,{shape:'oval',tilt:.44,turn:a});
        }
    }
    function storage(x,y,z) {
        piece(x,y+1.8,z,6,3.6,2.3,steel,solid);
        for(let row=0;row<2;row++) {
            piece(x,y+.42+row*1.52,z+1.23,6,.12,.55,wood);
            for(let i=0;i<9;i++) {
                const bx=x-2.55+i*.56;
                piece(bx,y+1+row*1.52,z+1.22,.44,1.1,.42,
                    [0x536e76,0x926450,0x777e5c][(row+i)%3]);
                piece(bx,y+1.17+row*1.52,z+1.44,.27,.15,.025,paper);
            }
        }
    }
    function sofa(x,y,z) {
        piece(x,y+.65,z,6.6,1.3,2.45,0x49606a,solid);
        piece(x,y+1.55,z-1,6.6,1.55,.54,0x375667,solid);
        for(const dx of [-2,0,2]) piece(x+dx,y+1.34,z+.1,1.92,.24,1.65,0x657a80);
        for(const dx of [-3,3]) piece(x+dx,y+1.4,z,.48,.8,2.4,wood);
    }
    for(let level=0;level<3;level++) {
        const base=level*towerStorey;
        for(const sign of [-1,1]) {
            planter(sign*44,base,39);
            planter(sign*45,base,-35);
            // Convectors follow the window line, away from the stair openings.
            for(const z of [-25,0,25]) {
                piece(sign*50,base+.56,z,1.35,1.12,8,steel,solid);
                for(let i=-3;i<=3;i++) piece(sign*50,base+1.14,z+i,1,.05,.22,0x869399);
            }
        }
    }
    // Print stations and a reception counter at the ends of the open office.
    for(const x of [-16,16]) {
        storage(x,0,-46);
        piece(x,.86,39,3,1.72,2.4,0xbcc5c6,solid);
        piece(x,1.82,39,3.1,.25,2.5,steel);
        piece(x,1.99,39,2.4,.15,1.8,0x99acb3);
        for(const h of [.46,.94]) piece(x,h,40.22,2.3,.09,.06,steel);
        deskPapers(x-1,2.08,39);
    }
    table(0,0,32,8,2.8);computer(-1.5,1.8,31.6);deskPapers(1.7,1.82,32);
    // Break room kitchenette, coffee machine and a pair of rolling service carts.
    piece(-19,13.2,40,13,2.4,3.4,wood,solid);
    piece(-19,14.48,40,13.3,.18,3.6,paper);
    for(const x of [-23,-19,-15]) piece(x,13.7,38.24,1.25,.12,.18,brass);
    piece(-22,15.26,40,1.9,1.4,1.6,steel);
    for(const x of [-19,-18,-17]) piece(x,14.8,39.5,.46,.5,.46,paper,{shape:'round'});
    for(const x of [-8,24]) {
        table(x,12,25,4,2.3);
        piece(x,12.42,25,3.8,.15,2.2,steel);
        for(const dx of [-1.6,1.6]) for(const dz of [-.8,.8])
            piece(x+dx,12.22,25+dz,.45,.45,.34,steel,{shape:'oval'});
        deskPapers(x-.8,13.83,25);
    }
    storage(18,12,-44); sofa(1,12,36);
    // Waiting areas face the windows on the executive floor.
    for(const x of [-21,21]) {
        piece(x,24.025,20,13,.05,12,0x556871);
        sofa(x,24,17);table(x,24,23,4.6,2.3);deskPapers(x-.7,25.82,23);
        planter(x+5,24,15);
        storage(x,24,42);
    }
    table(0,24,40,9,3);
    for(const x of [-2.7,0,2.7]) {
        piece(x,26.01,40,.98,.42,.8,steel);
        piece(x,26.7,40,.68,1.1,.68,brass,{shape:'oval'});
    }
    // Buildings extend below the windows, so the first floor already overlooks the skyline.
    for(let i=0;i<48;i++) {
        const a=i*Math.PI/24,r=75+(i%5)*8,h=30+(i*17)%65;
        const x=Math.cos(a)*r,z=Math.sin(a)*r;
        piece(x,-63+h/2,z,7+i%6,h,8,0x394b60+i%3*0x080908);
        for(let k=4;k<h;k+=5)piece(x,-63+k,z,7.1+i%6,.45,8.1,i%3?0xb49b77:0x88afba,lit);
    }
    for(const {geometry,material,matrices} of batches.values()){
        const mesh=new THREE.InstancedMesh(geometry,material,matrices.length);
        matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
        mesh.userData.noCollision=true;parts.push(mesh);scene.add(mesh);
    }
    return parts;
}

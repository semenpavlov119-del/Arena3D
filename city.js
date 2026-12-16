// Six walk-up buildings along a shared boulevard, four flats per upper landing.
const cityBlocks=[-28,28].flatMap(x=>[-32,0,32].map(z=>({x,z})));
function cityBlockAt(x,z) {
    return cityBlocks.find(b=>Math.abs(x-b.x)<=13 && Math.abs(z-b.z)<=12);
}
// The same connected cells define the masonry, radar and enemy routes.
const sewerCells=new Map();
for(let row=-2;row<=2;row++) for(let col=-5;col<=5;col++) {
    const gallery=Math.abs(col)<=4 && (row%2===0 || col%2===0);
    const chamber=Math.abs(col)===5;
    if(!gallery && !chamber) continue;
    const north=row===-2?-18:row*7-3.5, south=row===2?18:row*7+3.5;
    sewerCells.set(col+','+row,{x:col*8,z:row*7,col,row,north,south,next:new Map()});
}
for(const side of [-1,1]) for(const col of [-4,-2,2,4]) {
    for(const step of [3,4,5,6]) {
        const row=side*step, z=row*7;
        sewerCells.set(col+','+row,{x:col*8,z,col,row,north:step===3 && side===1?18:z-3.5,
            south:step===3 && side===-1?-18:z+3.5,next:new Map()});
    }
}
function sewerCellAt(x,z) {
    if(Math.abs(z)>45.5) return null;
    const col=Math.floor((x+4)/8), row=Math.abs(z)<=18?Math.max(-2,Math.min(2,Math.floor((z+3.5)/7))):Math.sign(z)*Math.min(6,Math.floor((Math.abs(z)+3.5)/7));
    return sewerCells.get(col+','+row);
}
for(const origin of sewerCells.values()) {
    const queue=[origin];
    origin.next.set(origin,origin);
    for(let i=0;i<queue.length;i++) {
        const c=queue[i];
        for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            const n=sewerCells.get((c.col+dx)+','+(c.row+dz));
            if(!n || origin.next.has(n)) continue;
            origin.next.set(n,c===origin?n:origin.next.get(c));
            queue.push(n);
        }
    }
}
function cityHeight(x,z,feet=0) {
    const a=Math.abs(z);
    if(Math.abs(x)<=4 && a>=18 && a<=40) return -9*THREE.MathUtils.clamp((39-a)/20,0,1);
    if(feet<-2 && sewerCellAt(x,z)) return -9;
    const b=cityBlockAt(x,z);
    if(!b) return 0;
    const dz=z-b.z;
    if(Math.abs(x-b.x)<=2.5 && dz>=-9 && dz<=10) {
        const h=6*THREE.MathUtils.clamp((9-dz)/16,0,1);
        return h<=feet+.6?h:0;
    }
    return feet>=5.4?6:0;
}
function cityLayer(p,height=0) {
    const y=cityHeight(p.x,p.z,p.y-height);
    return y<-3?0:y>3?2:1;
}
function citySpawnPoints(target) {
    const layer=cityLayer(target);
    if(layer===0) return [[0,-14],[0,14],[-32,-14],[32,14],[-40,7],[40,-7],[-24,0],[24,0]].map(([x,z])=>({x,z}));
    return cityBlocks.map(b=>layer===2?{x:b.x+4,z:b.z-8}:{x:b.x*.42,z:b.z});
}
function cityWaypoint(enemy,target) {
    const p=enemy.position,h=cityHeight(p.x,p.z,p.y-enemy.userData.standingHeight);
    const goal=cityHeight(target.x,target.z,target.y), here=cityBlockAt(p.x,p.z), there=cityBlockAt(target.x,target.z);
    if(h<=-8.9) {
        const from=sewerCellAt(p.x,p.z);
        const to=goal<-3 && sewerCellAt(target.x,target.z) ||
            sewerCellAt(0,(goal<-3?target.z:p.z)<0?-14:14);
        if(from && to && from!==to) return from.next.get(to);
        if(from && goal<-3 && sewerCellAt(target.x,target.z)) return null;
        if(from) return {x:0,z:(to.z<0?-42:42)};
    }
    const dest=h>0 && (here!==there || goal<h-.5)?here:goal>h+.5?there:null;
    if(dest) {
        const up=dest===there && goal>h;
        if(here!==dest) {
            if(here) return Math.abs(p.x-here.x)>2?{x:here.x,z:p.z}:{x:here.x,z:here.z+14};
            if(Math.abs(p.z-dest.z-15)>2) return {x:Math.sign(dest.x)*11,z:dest.z+15};
            return {x:dest.x,z:dest.z+13};
        }
        const entry=dest.z+(up?10:-10);
        if(Math.abs(p.x-dest.x)<2 && (h>.2 && h<5.9 || Math.abs(p.z-entry)<3))
            return {x:dest.x,z:dest.z+(up?-11:11)};
        return Math.abs(p.z-entry)>1?{x:p.x,z:entry}:{x:dest.x,z:entry};
    }
    if(goal<-3 && h>=0 || h<-.1 && goal>=0 || h<0 && Math.abs(p.z)>18) {
        const sign=p.z<0?-1:1;
        if(h<0 || Math.abs(p.x)<2 && Math.abs(p.z)>37) return {x:0,z:sign*(goal<-3?15:42)};
        if(Math.abs(p.z-sign*42)>2) return {x:Math.sign(p.x||1)*9,z:sign*42};
        return {x:0,z:sign*40};
    }
    return null;
}
function drawCityPlan(ctx,size,level) {
    function rect(x,z,w,d,c) {
        const a=worldToMinimap({x:x-w/2,z:z+d/2},size),b=worldToMinimap({x:x+w/2,z:z-d/2},size);
        ctx.fillStyle=c;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    rect(0,0,104,104,level===1?'#41494f':'#1c292e');
    if(level===0) {
        for(const c of sewerCells.values()) {
            rect(c.x,(c.north+c.south)/2,8,c.south-c.north,Math.abs(c.row)>2 || Math.abs(c.col)===5?'#b59c70':'#8a9490');
            if(Math.abs(c.row)===2) rect(c.x,c.z,8,1.8,'#477462');
        }
        rect(0,0,2.4,36,'#477462');
    } else for(const b of cityBlocks) {
        rect(b.x,b.z,26,24,'#ac947e');
        if(level===2 || level===1) for(const side of [-1,1]) {
            rect(b.x+side*9,b.z,8,1,'#564d4d');
            for(const z of [-11,0,11]) rect(b.x+side*5.5,b.z+z,1,3,'#564d4d');
        }
        rect(b.x,b.z,5,18,'#d7bd75');
    }
    if(level!==2) for(const sign of [-1,1]) rect(0,sign*29,8,22,'#bb9456');
}

const cityPoweredWindows = [];
function setCityPower(active) {
    for (const material of cityPoweredWindows) {
        material.color.setHex(active ? 0xf2cf89 : 0x26343e);
        material.emissive.setHex(active ? 0xffc674 : 0x000000);
        material.emissiveIntensity = active ? .85 : 0;
    }
}

function decorateCity() {
    cityPoweredWindows.length = 0;
    const parts=[],batches=new Map(),tmp=new THREE.Object3D();
    const shapes={box:new THREE.BoxGeometry(),oval:new THREE.SphereGeometry(.5,12,8),round:new THREE.CylinderGeometry(.5,.5,1,16)};
    const wood=0x9b704d,iron=0x384854,cream=0xe0cfa8,water=0x426953;
    function add(x,y,z,w,h,d,color,solid=false,shape='box',glow=false,tilt=0) {
        const key=[shape,color,glow].join('/');
        const material=()=>{
            const mat=new THREE.MeshStandardMaterial({color,roughness:.72,emissive:glow?color:0,emissiveIntensity:.65});
            if ([0xb17b65,0xa69678,0x86939a].includes(color)) {
                mat.userData.surfaceTintMix=.16;
                mat.userData.cityFacade=true;
            }
            if(color===0xa3bdc6) mat.userData.preserveSurface=true;
            return mat;
        };
        tmp.position.set(x,y,z);tmp.rotation.set(tilt,0,0);tmp.scale.set(w,h,d);tmp.updateMatrix();
        if(solid) {
            const m=new THREE.Mesh(shapes[shape],material());tmp.matrix.decompose(m.position,m.quaternion,m.scale);
            m.castShadow=m.receiveShadow=true;scene.add(m);parts.push(m);
        } else {
            if(!batches.has(key)) batches.set(key,{shape,mat:material(),items:[]});
            batches.get(key).items.push(tmp.matrix.clone());
        }
    }
    function windowPane(x,y,z,w,h,d,seed) {
        const style=Math.abs(seed)%5;
        const mat=new THREE.MeshStandardMaterial({color:style===0?0x18232e:style===1?0x8eaabb:0x426071,
            roughness:style===1?.22:.48,metalness:style===1?.55:.12});
        mat.userData.preserveSurface=true;
        if(style===3) cityPoweredWindows.push(mat);
        const pane=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);
        pane.position.set(x,y,z);pane.receiveShadow=true;scene.add(pane);parts.push(pane);
        if(style===1) {
            // A muted sky reflection in the upper portion of selected panes.
            add(x,y+h*.28,z,w+.012,h*.12,d+.012,0xa3bdc6);
        }
    }
    function houseNumber(x,z,side,number) {
        const canvas=document.createElement('canvas');canvas.width=128;canvas.height=96;
        const ctx=canvas.getContext('2d');ctx.fillStyle='#283c49';ctx.fillRect(0,0,128,96);
        ctx.strokeStyle='#c8c0a3';ctx.lineWidth=5;ctx.strokeRect(4,4,120,88);
        ctx.fillStyle='#fff0c8';ctx.font='bold 62px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(number),64,50);
        const texture=new THREE.CanvasTexture(canvas);texture.colorSpace=THREE.SRGBColorSpace;
        const mat=new THREE.MeshStandardMaterial({map:texture,roughness:.8});mat.userData.preserveSurface=true;
        mat.addEventListener('dispose',()=>texture.dispose());
        const sign=new THREE.Mesh(new THREE.PlaneGeometry(.85,.64),mat);
        sign.position.set(x,3.55,z);sign.rotation.y=side*Math.PI/2;sign.name='city-house-number-'+number;
        scene.add(sign);parts.push(sign);
    }
    // Raised sidewalk edges remain outside the central sewer entrances.
    for(const side of [-1,1]) {
        add(side*13.15,.045,0,3.2,.09,116,0xb0aaa0);
        for(let z=-57;z<58;z+=3) add(side*11.5,.13,z,.22,.26,2.88,0xc0b8a9);
    }
    for(const [l,r,n,s] of [[-60,-4,-60,60],[4,60,-60,60],[-4,4,-60,-40],[-4,4,-18,18],[-4,4,40,60]])
        add((l+r)/2,-.25,(n+s)/2,r-l,.5,s-n,0x646970,true);
    for(const [i,b] of cityBlocks.entries()) {
        const {x,z}=b,brick=[0xb17b65,0xa69678,0x86939a][i%3];
        for(const side of [-1,1]) {
            add(x+side*7.75,5.8,z,10.5,.4,24,wood,true);
            add(x+side*13,5.6,z,.45,11.2,24,brick,true);
            for(const dz of [-8,-3,3,8]) for(const y of [2.8,8.6]){
                add(x+side*13.26,y,z+dz,.12,2.5,2.9,cream);
                windowPane(x+side*13.34,y,z+dz,.1,2.15,2.56,i*17+dz+(y>5?9:0));
                add(x+side*13.4,y,z+dz,.08,2.15,.12,cream);
            }
            add(x+side*7.8,2.85,z+12,10.4,5.7,.45,brick,true);
            add(x+side*7.8,2.85,z-12,10.4,5.7,.45,brick,true);
            {
                const dz=side*12;
                add(x,8.9,z+dz,26,5.8,.4,brick,true);
                for(const dx of [-8,-3,3,8]) windowPane(x+dx,8.9,z+dz+Math.sign(dz)*.27,2.6,2.4,.1,i*13+dx+side);
            }
            add(x+side*9.3,8.5,z,7.4,5,.36,cream,true);
            for(const dz of [-10.3,0,10.3]) add(x+side*5.6,8.5,z+dz,.35,5,dz===0?6:3.4,cream,true);
            for(const end of [-1,1]) {
                const cx=x+side*10,cz=z+end*6, upholstery=[0x658583,0xa06155,0x797297][(i+(end+1)/2)%3];
                add(cx,6.6,cz+end*2.7,3.8,1.2,2,wood,true);
                add(cx,7.23,cz+end*2.7,3.6,.15,1.9,upholstery);
                add(cx+side*1.25,7.38,cz+end*2.7,.8,.24,1.45,cream);
                add(cx+side,7,cz-end*2,2.8,2,1.35,wood,true);
                add(cx+side,8.06,cz-end*2,2.9,.12,1.4,cream);
                add(cx+side-.6,8.19,cz-end*2,.68,.14,.68,iron,false,'round');
                add(cx-side*1.5,6.025,cz,2.4,.05,2.7,upholstery);
            }
            // Four street-level rooms open onto the passage along the central stair.
            add(x+side*9.3,2.7,z,7.4,5.4,.36,cream,true);
            for(const end of [-1,1]){
                for(const offset of [2,10]) add(x+side*5.6,2.7,z+end*offset,.35,5.4,4,cream,true);
                const cx=x+side*9,cz=z+end*8;
                if(end>0){
                    add(cx,.58,cz,3.8,1.16,1.6,wood,true);
                    add(cx,1.48,cz+.6,3,.6,.24,0x688887);
                }else add(cx,2.05,cz,2.8,.18,1,cream,false);
            }
            add(x+side*9,.65,z-8,5,1.3,1.6,wood,true);
            for(let k=0;k<5;k++) add(x+side*9-1.6+k*.8,2.35,z-11.65,.68,.64,.25,iron);
        }
        const streetSide=-Math.sign(x), face=x+streetSide*13.35;
        // Door sits against an existing solid facade; the central access passage stays open.
        add(face,1.55,z-6,.18,3.1,1.9,0x384854);
        for(const offset of [-.47,.47]) add(face+streetSide*.12,1.7,z-6+offset,.08,1.9,.7,0x815e45);
        add(face+streetSide*.19,1.45,z-5.73,.09,.13,.25,0xc5ac78);
        add(face,3.25,z-6,.7,.15,2.3,brick);
        houseNumber(face+streetSide*.17,z-4.45,streetSide,12+i*2+(x>0?1:0));
        add(face,2.7,z+5,.42,1.55,2.4,iron);
        for(let k=0;k<6;k++) add(face+streetSide*.24,2.13+k*.22,z+5,.08,.08,2.05,0x819099);
        add(x,5.8,z-10.5,5,.4,3,wood,true);add(x,5.8,z+11,5,.4,2,wood,true);
        add(x,12,z,26.8,.45,24.8,0x48525c,true);
        for(let j=0;j<36;j++){const dz=10-(j+.5)*19/36,h=cityHeight(x,z+dz,6);
            add(x,h-.12,z+dz,5,.24,19/36,wood);}
        for(const dz of [-11,11]) add(x,5.15,z+dz,2.4,.12,.65,0xffcb82,false,'box',true);
    }
    for(const sign of [-1,1]) {
        for(let z=-44;z<=44;z+=8) add(sign*8,.025,z,.18,.05,4,cream);
        // A storm drain descends under the boulevard alongside a wet central channel.
        const tilt=-sign*Math.atan2(9,20),run=Math.hypot(20,9);
        add(0,-4.64,sign*29,8,.26,run,0x7d817c,false,'box',false,tilt);
        add(0,-4.5,sign*29,2.4,.04,run,water,false,'box',false,tilt);
        for(const x of [-3.6,3.6]){
            add(x,-3.85,sign*29,.15,.15,run,iron,false,'box',false,tilt);
            for(const z of [21,29,37])add(x,cityHeight(0,z)+.34,z*sign,.14,.72,.14,iron);
        }
        for(const [z,y] of [[18.5,-9],[39.5,0]])add(0,y-.13,z*sign,8,.26,1,0x7d817c);
    }
    // Continuous floors and soffits; only exposed cell edges need solid walls.
    add(0,-9.27,0,88,.54,36,0x595c52,true);
    add(0,-2.5,0,88,.5,36,0x474b49,true);
    for(const c of sewerCells.values()) {
        const mid=(c.north+c.south)/2,depth=c.south-c.north;
        for(const side of [-1,1]) {
            if(!sewerCells.has((c.col+side)+','+c.row))
                add(c.x+side*4,-5.7,mid,.45,6.6,depth,0x675e55,true);
            if(!sewerCells.has(c.col+','+(c.row+side)) && !(c.col===0 && c.row===side*2))
                add(c.x,-5.7,side>0?c.south:c.north,8,6.6,.45,0x675e55,true);
        }
        if(Math.abs(c.row)>=3) {
            add(c.x,-9.27,mid,8,.54,depth,0x595c52,true);
            add(c.x,-2.5,mid,8,.5,depth,0x474b49,true);
            if([3,5].includes(Math.abs(c.row))) for(const side of [-1,1])
                add(c.x+side*2.9,-6,Math.sign(c.row)*(Math.abs(c.row)===3?18:31.5),2.2,6,.45,iron,true);
            if([4,6].includes(Math.abs(c.row))) {
                const end=c.z+Math.sign(c.row)*1.6, fixture=c.x+(Math.abs(c.row)===4?2.45:0);
                if(Math.abs(c.col)===4) {
                    add(fixture,-7.95,end,3,2.1,2.2,iron,true,'round');
                    add(fixture,-6.8,end,2.8,.22,2.1,0xce9b57,false,'round');
                } else {
                    add(fixture,-8.4,end,2.5,1.2,1.7,wood,true);
                    for(const dx of [-1,0,1]) add(fixture+dx,-7.5,end,.7,.6,.7,cream);
                }
            }
        }
        if(Math.abs(c.row)===2) {
            add(c.x,-8.96,c.z,8,.08,1.85,water);
            add(c.x,-4,c.z+2.9,8,.6,.6,0x84644a);
            add(c.x,-4,c.z+2.9,.27,.76,.76,iron);
        }
        if((c.col+c.row)%2===0) add(c.x,-2.9,c.z+2.5,1.12,.25,.5,0xffcb82,false,'box',true);
    }
    for(const sign of [-1,1]) {
        add(0,-9.27,sign*29,8,.54,22,0x595c52,true);
        for(const x of [-4.3,4.3]) add(x,-5,sign*29,.6,10,22,0x675e55,true);
    }
    add(0,-8.92,0,2.4,.08,36,water);
    // West pump station and east settling tanks flank the two loop routes.
    for(const z of [-6,0,6]) {
        add(-42,-7.95,z,2.6,2.1,2.8,iron,true,'round');
        add(-42,-6.82,z,2.8,.26,2.8,0x967649,false,'round');
        add(-42,-5.45,z,.72,2.6,.72,0x84644a);
        add(42,-8.58,z,2.9,.84,3.8,iron,true);
        add(42,-8.11,z,2.5,.1,3.4,water);
    }
    add(8,-8.15,-2,4.4,1.7,2.4,wood,true);
    add(8,-7.24,-2,2.5,.12,2.1,cream);add(8,-7.1,-2,1.85,.17,1.85,0xc28b46,false,'round');
    add(8,-6.99,-2,1.6,.09,1.6,0xe7be58,false,'round');
    for(let i=0;i<6;i++)add(8+.52*Math.cos(i),-6.92,-2+.52*Math.sin(i),.32,.08,.32,0xb2523b,false,'round');
    for(const [x,z,c] of [[-7,1,0x47683d],[-9,-2,0x4e7251],[5,3,0x687a42],[1,-10,0x506048]]) {
        add(x,-8.58,z,1.35,.8,1.8,c,false,'oval');add(x,-8.48,z+.98,.54,.48,.62,0x809952,false,'oval');
        for(const side of [-1,1]) {add(x+side*.17,-8.37,z+1.18,.08,.09,.09,iron,false,'oval');
            for(const dz of [-.51,.51])add(x+side*.64,-8.81,z+dz,.48,.26,.42,0x809952,false,'oval');}
        add(x,-8.16,z,.56,.11,.73,0x837d4e,false,'oval');
    }
    const light=new THREE.PointLight(0xffbf79,1.3,26);light.position.set(6,-4,0);parts.push(light);scene.add(light);
    for(const {shape,mat,items} of batches.values()){
        const mesh=new THREE.InstancedMesh(shapes[shape],mat,items.length);
        items.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.userData.noCollision=true;mesh.receiveShadow=mesh.castShadow=true;
        parts.push(mesh);scene.add(mesh);
    }
    return parts;
}

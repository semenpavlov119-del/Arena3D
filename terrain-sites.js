const terrainSites={
    canyon:{scale:1.5,depth:11,upper:9,rock:0xb77348,trim:0x81503b,accent:0xeac079,span:48,back:-25,bridge:0},
    arctic:{scale:1.5,depth:9,upper:8,rock:0xc2dce0,trim:0x6593a5,accent:0xf58d49,span:44,back:-18,bridge:6},
    relay:{scale:1,depth:10,upper:5.5,rock:0x57646a,trim:0x34434b,accent:0x69c6ac,span:37,back:-21,bridge:0}
};
const siteSolids=[];
function siteDecks(c){
    return [{x:-13,z:c.back,w:12,d:10},{x:13,z:c.back,w:12,d:10},
        {x:0,z:c.back,w:14,d:5}];
}
function siteLayoutHeight(c,x,z,feet){
    const a=Math.abs(x);
    if(c!==terrainSites.relay && Math.abs(a-24)<=4 && z*Math.sign(x)>=6 && z*Math.sign(x)<=30)
        return -c.depth*THREE.MathUtils.clamp((29-z*Math.sign(x))/22,0,1);
    if(feet>=c.upper-.65 && siteDecks(c).some(r=>Math.abs(x-r.x)<=r.w/2 && Math.abs(z-r.z)<=r.d/2))return c.upper;
    const run=c.upper*2+2,edge=c.back+5;
    if(Math.abs(a-13)<=3 && z>=edge && z<=edge+run){
        const h=c.upper*THREE.MathUtils.clamp((edge+run-1-z)/(run-2),0,1);
        if(h<=feet+.65)return h;
    }
    const below=a<=c.span && Math.abs(z)<=31;
    if(below && feet<-2)return -c.depth;
    if(c===terrainSites.canyon && a<9 && Math.abs(z)<31 && Math.abs(z)>3)return -c.depth;
    return 0;
}
function siteHeight(x,z,feet=0){
    const c=terrainSites[currentMapId];return siteLayoutHeight(c,x/c.scale,z/c.scale,feet);
}
function siteLayer(p,offset=0){
    const h=siteHeight(p.x,p.z,p.y-offset);
    return h<-3?0:h>2.8?2:1;
}
function sitePosts(p){
    const c=terrainSites[currentMapId],layer=siteLayer(p);
    const pts=layer===0?[[-31,-24],[31,22],[-10,19],[9,-14]]:layer===2?[[-13,c.back],[13,c.back],[0,c.back]]:[[-33,23],[33,-23],[-16,22],[16,18]];
    return pts.map(([x,z])=>({x:x*c.scale,z:z*c.scale}));
}
function drawSitePlan(ctx,size,level){
    const c=terrainSites[currentMapId];
    function rect(x,z,w,d,color){
        const a=worldToMinimap({x:(x-w/2)*c.scale,z:(z+d/2)*c.scale},size),b=worldToMinimap({x:(x+w/2)*c.scale,z:(z-d/2)*c.scale},size);
        ctx.fillStyle=color;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    if(level===0){
        rect(0,0,c.span*2,62,'#837d70');
        if(currentMapId==='relay')for(const x of [-32,-12,12,32])for(const z of [-14,0,14])rect(x,z,4,4,'#424d50');
        if(currentMapId==='arctic')for(const s of [-1,1])rect(s*17,s*1.5,23,3,'#91bacb');
        if(currentMapId==='canyon')rect(0,-13,15,6,'#a28564');
    }
    if(level===1){
        if(currentMapId==='relay')for(const [x,z,w,d] of relayRooms)rect(x,z,w,d,'#415259');
        else rect(0,0,104,104,'#526169');
        if(currentMapId==='canyon'){rect(0,0,18,62,'#302f30');rect(0,0,18,6,'#a79174');}
    }
    if(level===2)for(const r of siteDecks(c))rect(r.x,r.z,r.w,r.d,'#b1aa94');
    for(const s of [-1,1]){
        if(currentMapId!=='relay' && level!==2)rect(s*24,s*18,8,24,'#d7ad71');
        if(level!==0)rect(s*13,c.back+6+c.upper,6,2*c.upper+2,'#d7ad71');
    }
}
function buildTerrainSite(id) {
    const c=terrainSites[id],{part,finish}=industrialScene(siteSolids,c.scale);
    const relay=id==='relay',ice=id==='arctic',canyon=id==='canyon',old=relay?decorateRelay():[];
    const holes=relay?[]:[[-28,-20,-30,-6],[20,28,6,30]];
    if(canyon)holes.push([-9,9,-31,-3],[-9,9,3,31]);
    const limit=relay?120:53;
    const edges=(axis)=>[...new Set([-limit,limit,...holes.flatMap(r=>r.slice(axis,axis+2))])].sort((a,b)=>a-b);
    const xs=edges(0),zs=edges(2);
    for(let i=1;i<xs.length;i++)for(let j=1;j<zs.length;j++){
        const x=(xs[i]+xs[i-1])/2,z=(zs[j]+zs[j-1])/2;
        if(!holes.some(([l,r,n,s])=>x>l && x<r && z>n && z<s))
            part(x,-.3,z,xs[i]-xs[i-1],.6,zs[j]-zs[j-1],c.rock,true);
    }
    part(0,-c.depth-.3,0,c.span*2,.6,62,c.trim,true);
    for(const side of [-1,1]){
        part(side*(c.span+.3),-c.depth/2,0,.6,c.depth,62,c.rock,true);
        part(0,-c.depth/2,side*31.3,c.span*2,c.depth,.6,c.rock,true);
        if(!relay)for(let i=0;i<48;i++){
            const along=6+(i+.5)*.5,h=siteLayoutHeight(c,side*24,side*along,0);
            part(side*24,h-.14,side*along,8,.28,.5,c.trim);
        }
        const run=2*c.upper+2;
        for(let i=0;i<40;i++){
            const z=c.back+5+(i+.5)*run/40;
            part(side*13,siteLayoutHeight(c,side*13,z,c.upper)-.14,z,6,.28,run/40,c.trim);
        }
        part(side*13,c.upper/2,c.back,2,c.upper,2,c.trim,true);
        for(let k=0;k<5;k++)part(side*13-4+k*2,c.upper+.7,c.back-4.8,.22,1.4,.22,c.trim);
        part(side*13,c.upper+1.35,c.back-4.8,10,.16,.18,c.accent);
    }
    for(const r of siteDecks(c))part(r.x,c.upper-.22,r.z,r.w,.44,r.d,c.trim,true);
    if(canyon){
        for(const s of [-1,1]){
            for(const z of [-37,-12,14,38]){
                const x=s*(36+Math.sin(z)*4);
                for(let k=0;k<4;k++)part(x,k*2+1,z,10-k,2.1,8-k*.9,k%2?c.trim:c.rock,k===0,'drum');
            }
            for(let i=0;i<6;i++)part(s*(10+i*4),-c.depth+.48,s*12+Math.sin(i)*3,2+i%3,.96,2,c.rock,true,'drum');
            part(s*6,-c.depth+4,-13,2.4,8,4,c.rock,true);
        }
        part(0,-c.depth+8,-13,15,2.4,6,c.trim,true);
        for(let i=-9;i<=9;i++)part(i,.07,0,.93,.14,5.6,0xb49269);
        for(const z of [-2.7,2.7])part(0,1.25,z,19,.14,.14,c.trim,true);
    }else if(ice){
        for(const s of [-1,1]){
            for(const z of [-32,18]){
                part(s*36,2,z,10,4,8,0x829baa,true);
                part(s*36,4.2,z,11,.4,9,c.rock);
                part(s*36,2.3,z+4.1,5,1.4,.16,0x86c8dd,false,'box',0,true);
            }
            for(let k=0;k<7;k++){
                const x=s*(8+k*3),z=s*1.5+Math.cos(k)*2;
                part(x,-c.depth+1.4,z,1.3,2.8+k%3,1.6,0x86cede,true,'drum');
            }
        }
        for(const s of [-1,1]) {
            for(const z of [-20,17]) {
                part(s*9,-c.depth+2.7,z,16,5.4,2.2,0x83b4c7,true);
                part(s*9,-c.depth+5.8,z,18,1,3.8,0xc0e1e6,false);
            }
            part(s*13,c.upper+2,c.back-4.7,10,4,.65,c.trim,true);
            part(s*13,c.upper+2.1,c.back-4.28,7,2.3,.16,0x8bc4da,false,'box',0,true);
        }
        part(16,c.upper+5,c.back-2,1,10,1,0x566879,true);
        part(16,c.upper+9,c.back-2,6,.25,.3,c.accent);
        for(const x of [-15,-11])part(x,-c.depth+.6,0,2.8,1.2,5,0xa58458,true);
        part(-13,-c.depth+2,0,7,.6,5.5,c.accent);
    }else{
        for(const x of [-32,-12,12,32])for(const z of [-14,0,14]){
            part(x,-c.depth+2.25,z,4,4.5,4,c.trim,true);
            for(let j=0;j<5;j++)part(x,-c.depth+.7+j*.75,z+2.05,3,.14,.12,c.accent,false,'box',0,true);
        }
        for(const s of [-1,1]){
            part(s*13,c.upper+.8,c.back-2,5,1.6,1.7,c.trim,true);
            part(s*13,c.upper+1.65,c.back-2,4.3,.16,1.3,c.accent,false,'box',0,true);
        }
    }
    furnishLowerRooms(id,part);
    const parts=finish();for(const m of old)if(m.isMesh && !m.userData.noCollision)siteSolids.push(new THREE.Box3().setFromObject(m));
    return parts.concat(old);
}

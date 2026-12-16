const factorySolids=[];
const factoryDecks=[
    {x:-33,z:0,w:6,d:56},{x:33,z:0,w:6,d:56},
    {x:0,z:-8,w:60,d:6},{x:0,z:-2,w:10,d:6}
];
function factoryHeight(x,z,feet=0) {
    return factoryLayoutHeight(x/industrialScale,z/industrialScale,feet);
}
function factoryLayoutHeight(x,z,feet=0) {
    const a=Math.abs(z);
    if(Math.abs(Math.abs(x)-33)<=3 && z>=28 && z<=48) {
        const h=9*THREE.MathUtils.clamp((47-z)/18,0,1);
        if(h<=feet+.65) return h;
    }
    if(feet>=8.4 && factoryDecks.some(r=>Math.abs(x-r.x)<=r.w/2 && Math.abs(z-r.z)<=r.d/2)) return 9;
    if(feet<-2 && Math.abs(Math.abs(x)-16)<=4 && a<=36)return -6;
    if(feet<-2 && Math.abs(x)<=16 && a<=10) return -6;
    return 0;
}
function factoryLayer(pos,offset=0) {
    const h=factoryHeight(pos.x,pos.z,pos.y-offset);
    return h<-2?0:h>4.5?2:1;
}
const factoryPosts=[
    [[-16,-14],[-16,14],[16,-14],[16,14],[0,0]],
    [[-25,35],[25,-35],[-5,32],[5,-32]],
    [[-33,-20],[33,20],[33,-20],[-33,20],[0,-8]]
];
function drawFactoryPlan(ctx,size,level) {
    function rect(x,z,w,d,color) {
        const a=worldToMinimap(industrialPoint(x-w/2,z+d/2),size),b=worldToMinimap(industrialPoint(x+w/2,z-d/2),size);
        ctx.fillStyle=color;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    rect(0,0,104,104,level===1?'#514940':'#252a2b');
    if(level===0) rect(0,0,32,20,'#939593');
    if(level===2) for(const r of factoryDecks) rect(r.x,r.z,r.w,r.d,'#c9a04e');
    for(const sign of [-1,1]) {
        if(level!==2){
            rect(sign*16,0,8,72,'#858983');
            if(level===1) rect(sign*16,0,5,32,'#393938');
        }
        if(level!==0) rect(sign*33,38,6,20,'#c9a04e');
    }
}
function decorateFactory() {
    const {part,finish}=industrialScene(factorySolids);
    const steel=0x46525a,rust=0xa85835,ochre=0xe0a642,concrete=0x938a7f,rubber=0x343a3b;
    for(const [l,r,n,s] of [[-60,-20,-60,60],[-12,12,-60,60],[20,60,-60,60],
        [-20,-12,-60,-36],[-20,-12,36,60],[12,20,-60,-36],[12,20,36,60]])
        part((l+r)/2,-.25,(n+s)/2,r-l,.5,s-n,concrete,true);
    part(0,-6.25,0,32,.5,20,steel,true);
    part(0,-1.8,0,24,.4,20,steel,true);
    for(const sign of [-1,1]){
        const x=sign*16;
        part(x,-.25,0,8,.5,72,concrete,true);
        part(x,-6.25,0,8,.5,72,steel,true);
        part(sign*20.3,-3,0,.6,6,72,concrete,true);
        for(const end of [-1,1]){
            part(sign*11.7,-3,end*23,.6,6,26,concrete,true);
            part(0,-3,end*10.25,24,6,.5,steel,true);
            part(x,.95,end*8,6,1.9,14,steel,true);
            part(x,2,end*8,5.6,.2,14,rubber);
            for(let i=0;i<12;i++)part(x,2.13,end*(2+i),5.5,.07,.12,concrete);
            for(const dx of [-2.9,2.9])part(x+dx,2.2,end*8,.15,.4,14,ochre);
            part(x,2.55,end*5,2.8,.8,2,rust);
            // Press gantries straddle the belt; inspection lights face the pit below.
            for(const dx of [-4.7,4.7])part(x+dx,2.8,end*11,1.2,5.6,2.4,rust,true);
            part(x,5.9,end*11,10.6,.8,2.4,rust,true);
            part(x,4.7,end*11,2.5,1.8,1.7,steel);
            part(x,-.18,end*8,3,.12,.65,0xffc777,false,'box',0,true);
        }
        part(x+sign*3.5,-4.8,0,.57,.57,30,ochre);
        for(const z of [-14,-6,6,14]){
            part(x+sign*3.45,-4.8,z,.8,.82,.22,steel);
            part(x-sign*3,-5.24,z,1.2,1.52,2.4,rust,true);
        }
        for(let i=0;i<40;i++){const z=28+(i+.5)*.5;
            part(sign*33,factoryLayoutHeight(sign*33,z,9)-.13,z,6,.26,.5,steel);}
        part(sign*35.7,10.2,0,.16,.16,56,ochre,true);
        for(const z of [-25,-12,4,24]){
            part(sign*35.7,9.6,z,.18,1.2,.18,ochre);
            part(sign*35.4,4.4,z,1,8.8,1,steel,true);
        }
        for(const z of [-33,0,33]){
            part(sign*48,8,z,2,16,2,rust,true);
            part(sign*24,15.8,z,48,.8,1.6,steel);
            part(sign*22,15.25,z,12,.25,.6,0xffdfae,false,'box',0,true);
        }
        part(sign*51,1.35,0,1,2.7,102,concrete,true);
        part(0,1.35,sign*51,102,2.7,1,concrete,true);
        for(const z of [-38,38]){
            part(sign*7,1.15,z,4.2,2.3,3.8,0x976f48,true);
            for(const dx of [-1.4,1.4])part(sign*7+dx,1.17,z,.18,2.38,3.86,steel);
        }
    }
    for(const r of factoryDecks)part(r.x,8.76,r.z,r.w,.48,r.d,steel,true);
    for(const z of [-10.8,-5.2]){
        for(const side of [-1,1])part(side*17,8.25,z,26,1.1,.42,ochre);
        for(let x=-28;x<=28;x+=4)part(x,9.6,z,.15,1.2,.15,ochre);
        if(z< -8)part(0,10.2,z,59,.16,.16,ochre,true);
    }
    // Operator's cab opens directly onto the crane bridge.
    for(const x of [-4.8,4.8])part(x,10.7,-2,.35,3.4,6,ochre,true);
    part(0,9.65,.85,9.6,1.3,.32,ochre,true);
    part(0,12.6,-2,10,.35,6.2,ochre,true);
    part(0,9.8,-.25,4,1.6,1.2,steel,true);
    for(const x of [-1.2,1.2])part(x,10.9,-.35,.17,.68,.17,rubber,false,'drum');
    part(6,7.95,-8,3.5,1.6,3,rust);
    for(const dx of [-.5,.5])part(6+dx,6.05,-8,.1,3.2,.1,steel);
    part(6,4.5,-8,1.3,.48,.65,ochre);
    furnishLowerRooms("factory",part);
    return finish();
}

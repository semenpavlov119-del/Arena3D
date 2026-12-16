const roofSolids=[];
const roofPosts=[
    [[-24,-20],[24,-20],[-14,-20],[14,-20]],
    [[-34,-31],[34,-31],[-14,31],[14,31]],
    [[-32,15],[32,15],[-10,15],[10,15]]
];
function roofHeight(x,z,feet=0) {
    x/=industrialScale;z/=industrialScale;
    const ax=Math.abs(x);
    if(feet>=7.4 && (Math.abs(z-15)<=2.8 && ax<=34 || Math.abs(ax-32)<=6 && Math.abs(z-15)<=7))return 8;
    if(Math.abs(ax-32)<=3 && z>=22 && z<=42){
        const h=8*THREE.MathUtils.clamp((41-z)/18,0,1);
        if(h<=feet+.6)return h;
    }
    const lower=Math.abs(z+25)<=8.5 && ax<=32 || lowerRoomAt("roofs",x,z);
    if(lower && (feet<-1 || ax<6))return -7;
    if(feet>=-.9 && ((ax>=6 && ax<=42 && Math.abs(z)<=45) || (ax<=6 && Math.abs(z)<=2.5)))return 0;
    return lower?-7:-100;
}
function roofLayer(p,offset=0){
    const h=roofHeight(p.x,p.z,p.y-offset);
    return h<-3?0:h>4?2:1;
}
function drawRoofPlan(ctx,size,level){
    function rect(x,z,w,d,c){
        const a=worldToMinimap(industrialPoint(x-w/2,z+d/2),size),b=worldToMinimap(industrialPoint(x+w/2,z-d/2),size);
        ctx.fillStyle=c;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
    }
    rect(0,0,104,104,'#182133');
    if(level===0)rect(0,-25,64,17,'#84909b');
    if(level===2)rect(0,15,64,5.6,'#d58d85');
    if(level===1)rect(0,0,12,5,'#8e98a1');
    for(const s of [-1,1]){
        if(level===1)rect(s*24,0,36,90,'#63707b');
        if(level===2)rect(s*32,15,12,14,'#9396a8');
        if(level!==0)rect(s*32,32,6,20,'#cdac77');
    }
}
function decorateRoofs(){
    const {part,finish}=industrialScene(roofSolids);
    const brick=0x8c6860,metal=0x526070, zinc=0x91a0ad, lamp=0xf4cb87;
    part(0,-.25,0,12,.5,5,metal,true);
    part(0,-7.25,-25,64,.5,17,metal,true);
    part(0,-2.5,-25,12,.4,17,metal,true);
    for(const sign of [-1,1]){
        const x=sign*24;
        for(const [dx,w,z,d] of [[-10.75,14.5,0,90],[10.75,14.5,0,90],[0,7,-31,28],[0,7,25,40]])
            part(x+dx,-.25,z,w,.5,d,0x777d86,true);
        // The facade stops at the enclosed service bridge on the inner wall.
        for(const [z,d] of [[-43.75,2.5],[15,45]])
            part(sign*6,-16,z,.6,31,d,brick,true);
        part(sign*42,-16,0,.7,31,90,brick,true);
        for(const end of [-1,1])part(x,-16,end*45,36,31,.6,brick,true);
        part(x,-.25,-6,7,.5,22,zinc,true);
        part(x,-4,-16.35,8,6,.3,metal,true);
        // The north-wing doors open onto the gallery.
        part(sign*30,-4,-16.35,4,6,.3,metal,true);
        part(sign*32,-4,-25,.4,6,17,metal,true);
        part(sign*32,7.77,15,12,.46,14,brick,true);
        for(const dx of [-5,5])part(sign*32+dx,4,14,.9,8,.9,brick,true);
        part(sign*37.6,10,15,.55,4,14,brick,true);
        part(sign*32,10,8.3,12,4,.55,brick,true);
        for(let i=0;i<40;i++){const z=22+(i+.5)*.5;
            part(sign*32,roofHeight(sign*32*industrialScale,z*industrialScale,8)-.13,z,6,.26,.5,metal);}
        for(const z of [-32,6,30]){
            part(sign*15,1.2,z,5,2.4,4,metal,true);
            part(sign*15,2.54,z,2.7,.25,2.7,zinc,false,'drum');
            for(let j=-2;j<=2;j++)part(sign*15+j*.55,1.2,z+2.03,.22,1.5,.07,zinc);
        }
        // Open-ended rooftop greenhouse: vents along the ridge and two planted beds.
        for(const dx of [-3.6,3.6]) {
            for(const z of [-33,-26,-19])part(sign*36+dx,2.4,z,.18,4.8,.18,zinc,true);
            part(sign*36+dx,4.7,-26,.2,.2,14.4,zinc);
        }
        for(const z of [-33,-26,-19])part(sign*36,4.7,z,7.4,.2,.22,zinc);
        for(const z of [-31,-26,-21]) {
            part(sign*36,.55,z,4.2,1.1,3,brick,true);
            for(const dx of [-1,0,1])part(sign*36+dx,1.8,z,1.1,1.6,1.3,0x587753,false,'drum');
        }
        for(const dx of [-2,2])for(const dz of [-2,2])part(x+dx,2.4,34+dz,.35,4.8,.35,metal,true);
        part(x,6.6,34,6,3.8,6,0x685e55,true,'drum');
    }
    part(0,7.77,15,52,.46,5.6,metal,true);
    for(const s of [-1,1]){
        part(0,9.3,15+s*2.7,51,.18,.18,zinc,true);
        for(let x=-24;x<=24;x+=4)part(x,8.7,15+s*2.7,.18,1.4,.18,zinc);
    }
    part(0,6.45,17.6,40,2.5,.4,0x45495f);
    for(let i=-8;i<=8;i++)part(i*2.1,6.48,17.85,1.24,1.45,.12,i%3?0xde7672:0x78b8cf,false,'box',0,true);
    for(let i=0;i<32;i++){
        const a=i*Math.PI/16,r=78+i%4*10,h=32+(i*17)%47,x=Math.cos(a)*r,z=Math.sin(a)*r;
        part(x,-50+h/2,z,8+i%6,h,10,0x40495b);
        for(let y=-46;y<h-50;y+=5)part(x,y,z,8.1+i%6,.33,10.1,i%3?0xb89c79:0x809bb2);
    }
    furnishLowerRooms("roofs",part);
    const parts=finish();
    for(const s of [-1,1]) {
        const glass=new THREE.Mesh(new THREE.BoxGeometry(7.4*industrialScale,.09,14.4*industrialScale),
            new THREE.MeshStandardMaterial({color:0xb8ded9,transparent:true,opacity:.35,depthWrite:false}));
        glass.position.set(s*36*industrialScale,4.84,-26*industrialScale);
        scene.add(glass);parts.push(glass);
    }
    return parts;
}

// Future Strike • models in metres. The weapon origin is the top of the grip.
// Batches use vertex colours so each rigid part takes one draw call.
import * as T from './vendor/three.module.min.js';
const PI=Math.PI, {sin,cos,max,min,abs}=Math, vec=(...p)=>new T.Vector3(...p);
const clamp=(x,a=0,b=1)=>max(a,min(b,x)), mix=(a,b,t)=>a+(b-a)*t;
const core=0x20272d, parker=0x343d42, dark=0x141a20, black=0x090e13, light=0x606d73,
    edge=0x96a2a2, paint=0xd06028, gold=0xc1a267, green=0xbafe71, oxide=0x534b40;
const cache=new Map(), partCache=new Map();
const move=(object,x,y,z,rx=0,ry=0,rz=0)=>{
    object.position.set(x,y,z);object.rotation.set(rx,ry,rz);return object;
};
function add(root,...args){let child=new T.Group();root.add(child);return move(child,...args)}
function grain(fabric=false){
    const v=new Uint8Array(128*128*4);
    let seed=801;
    for(let i=0;i<v.length;i+=4){
        seed=(16807*seed)%2147483647;
        const x=(i/4)%128,y=Math.floor(i/512);
        // A two-scale, seamless digital weave for equipment and fatigues.
        let c=210+Math.floor(seed/2147483647*45);
        if(fabric){
            const u=Math.floor(x/4)*PI/16,v=Math.floor(y/4)*PI/16;
            const band=sin(2*u+cos(v*3))+cos(4*v+sin(u)*4)+sin(3*(u-v));
            c=clamp(c+(x+y)%2*11-(band>1.5?88:band>.3?49:band<-.9?-17:5),0,255);
        }
        v[i]=v[i+1]=v[i+2]=c;v[i+3]=255;
    }
    const tex=new T.DataTexture(v,128,128);
    tex.generateMipmaps=true;tex.needsUpdate=true;
    tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;return tex;
}
const grainMap=grain();
const metal=new T.MeshPhongMaterial({vertexColors:true,map:grainMap,shininess:32,specular:0x373535});
const textile=new T.MeshPhongMaterial({vertexColors:true,map:grain(true),shininess:8,specular:0x121417});
const plane=new T.PlaneGeometry(),box=new T.BoxGeometry(),roundBox=new T.BoxGeometry(1,1,1,3,3,3);
const ball=new T.SphereGeometry(1,12,8), smallBall=new T.SphereGeometry(1,8,5);
class Batch {
    constructor(){this.p=[];this.c=[];this.uv=[];this.n=[];this.i=[];}
    put(g,col,x,y,z,rx=0,ry=0,rz=0){
        const {position:p,normal:n,uv}=g.attributes, start=this.p.length/3;
        const rot=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)), v=vec(), q=vec(), c=new T.Color(col);
        let size=.25;
        if(g.boundingBox===null) g.computeBoundingBox();
        size=clamp(g.boundingBox.getSize(q).length()*5,.15,2.4);
        for(let i=0;i<p.count;i++){
            v.fromBufferAttribute(p,i).applyQuaternion(rot);
            q.fromBufferAttribute(n,i).applyQuaternion(rot);
            this.p.push(v.x+x,v.y+y,v.z+z);
            this.c.push(c.r,c.g,c.b);
            this.n.push(q.x,q.y,q.z);
            this.uv.push(uv.getX(i)*size,uv.getY(i)*size);
        }
        if(g.index)for(let i of g.index.array)this.i.push(i+start);
        else for(let i=0;i<p.count;i++)this.i.push(start+i);
    }
    b(c,x,y,z,w,h,d,r=0,...angles){
        if(!r)return this.put(box.clone().scale(w,h,d),c,x,y,z,...angles);
        r=min(r,w*.495,h*.495,d*.495);
        const g=roundBox.clone(), {position:p,normal:n}=g.attributes;
        let v=vec(),q=vec();
        for(let i=0;i<p.count;i++){
            v.fromBufferAttribute(p,i);
            q.set(Math.sign(v.x)*(w/2-r), Math.sign(v.y)*(h/2-r),Math.sign(v.z)*(d/2-r));
            v.set(abs(v.x)>.4?Math.sign(v.x):0,abs(v.y)>.4?Math.sign(v.y):0,abs(v.z)>.4?Math.sign(v.z):0).normalize();
            n.setXYZ(i,v.x,v.y,v.z);
            q.addScaledVector(v,r);p.setXYZ(i,q.x,q.y,q.z);
        }
        this.put(g,c,x,y,z,...angles);
    }
    o(c,x,y,z,w,h,d,...a){this.put((w<.04?smallBall:ball).clone().scale(w,h,d),c,x,y,z,...a)}
    cy(c,x,y,z,r,len,axis='y',s=12,r2=r){
        this.put(new T.CylinderGeometry(r,r2,len,s,1),c,x,y,z,axis==='z'?PI/2:0,0,axis==='x'?-PI/2:0);
    }
    // [z,y] contour with a bevel on each side
    profile(c,w,points,bevel=.001){
        const shape=new T.Shape(points.map(([z,y])=>new T.Vector2(-z,y)));
        const g=new T.ExtrudeGeometry(shape,{depth:w-2*bevel,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,steps:1});
        g.translate(0,0,-w/2+bevel);
        this.put(g,c,0,0,0,0,PI/2);
    }
    mesh(material){
        const g=new T.BufferGeometry();
        for(const [name,array,size] of [['position',this.p,3],['color',this.c,3],['normal',this.n,3],['uv',this.uv,2]])
            g.setAttribute(name,new T.Float32BufferAttribute(array,size));
        g.setIndex(this.i);return new T.Mesh(g,material);
    }
}
function built(key,fn,material=metal){
    if(!partCache.has(key)){
        const b=new Batch();fn(b);partCache.set(key,b.mesh(material));
    }
    return partCache.get(key).clone();
}
function typePlate(text,side,w,h,color='#e3dcc5'){
    const k=text+color;
    if(!cache.has(k)){
        const canvas=document.createElement('canvas');canvas.width=512;canvas.height=96;
        const ctx=canvas.getContext('2d');
        ctx.fillStyle=color;ctx.font='bold 72px monospace';ctx.textBaseline='middle';
        ctx.fillText(text,10,51,500);
        const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
        cache.set(k,new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false}));
    }
    const p=new T.Mesh(plane,cache.get(k));p.rotation.y=side*PI/2;p.scale.set(w,h,1);return p;
}
function plate(root,text,x,y,z,w,h,color){
    for(let sign of [-1,1]){
        const p=typePlate(text,sign,w,h,color);
        p.position.set(x*sign,y,z);root.add(p);
    }
}
function screw(g,y,z,x,r=.004){
    for(let s of [-1,1]){
        g.cy(light,s*x,y,z,r,.003,'x',8);
        g.cy(black,s*(x+.0016),y,z,r*.51,.001,'x',6);
    }
}
function irons(g,z,y,front){
    g.b(core,0,y,z,.026,.012,.022,.002);
    if(front){
        g.b(black,0,y+.014,z,.005,.022,.005);
        g.b(green,0,y+.022,z+.003,.004,.006,.001);
        for(let s of [-1,1])g.b(dark,.011*s,y+.014,z,.004,.024,.012,.001,0,0,-s*.13);
    }else{
        g.b(dark,0,y+.01,z,.032,.009,.012,.001);
        for(let s of [-1,1]){
            g.b(core,.011*s,y+.017,z,.01,.017,.015,.002);
            g.b(green,.0105*s,y+.021,z+.008,.004,.004,.001);
        }
    }
}
function rail(g,z,y,len){
    g.b(dark,0,y,z,.018,.008,len);
    const n=Math.floor(len/.011);
    for(let i=0;i<n;i++)g.b(parker,0,y+.005,z-len*.5+.006+i*.011,.024,.004,.006);
}
function grip(g,pistol=false){
    const wide=pistol ? 0.032:.034;
    g.b(dark,0,-.080,.012,wide,.101,.052,.006,-.24);
    g.b(core,0,-.084,.013,wide+.002,.078,.05,.003,-.24);
    for(let k=0;k<9;k++){
        g.b(parker,0,-.056-k*.007,.005+k*.00165,wide+.0026,.002,.047,0,-.24);
    }
    g.b(black,0,-.135,.025,.038,.013,.057,.002,-.24);
    g.b(core,0,-.067,-.043,.014,.006,.055,.001);
    g.b(core,0,-.054,-.067,.014,.029,.005,.001,-.18);
    g.b(light,0,-.051,-.036,.006,.025,.006,.001,.23);
}
function rear(g,sniper,smg){
    if(smg){
        for(let s of [-1,1])g.cy(parker,.018*s,-.01,.148,.005,.19,'z');
        g.b(dark,0,-.039,.242,.037,.095,.018,.005,.08);
        g.b(core,0,.003,.202,.039,.019,.08,.004);
    }else{
        g.cy(dark,0,0,.106,.017,.126,'z',16);
        g.cy(light,0,0,.067,.019,.012,'z',16);
        g.profile(sniper?oxide:core,.037,[[.11,.015],[.25,.022],[.26,-.079],[.229,-.065],[.114,-.019]],.003);
        g.b(dark,0,-.026,.259,.044,.114,.023,.005,.065);
        g.b(sniper?core:parker,0,.013,.186,.045,.023,.13,.005);
        g.b(black,0,-.014,.189,.038,.013,.075,.002);
        g.b(oxide,0,-.027,.196,.038,.005,.049,.001,.32);
        screw(g,-.034,.235,.019);
    }
}
function optic(g){
    for(let z of [-.098,.015]){
        g.b(dark,0,.049,z,.041,.028,.021,.003);
        g.cy(black,0,.076,z,.025,.017,'z',18);
        screw(g,.05,z,.021);
    }
    const ring=(c,r,z,len,r2=r)=>g.cy(c,0,.076,z,r,len,'z',24,r2);
    ring(parker,.02,-.055,.251);
    ring(core,.019,-.166,.056,.033);
    ring(core,.033,-.216,.051);
    ring(paint,.0335,-.213,.005);
    ring(black,.034,-.243,.009);
    ring(0x24536c,.03,-.248,.001);
    ring(dark,.023,.068,.075);
    ring(black,.024,.055,.018);
    ring(paint,.0245,.067,.003);
    ring(core,.025,.103,.027);
    ring(black,.024,.117,.012);
    ring(0x1b3955,.021,.123,.001);
    ring(0x42667d,.017,.124,.001);
    ring(0x192c33,.014,.125,.001);
    g.b(core,0,.076,-.041,.052,.05,.04,.005);
    g.cy(dark,0,.106,-.041,.019,.022,'y',20);
    g.cy(light,0,.116,-.041,.017,.002);
    g.cy(core,0,.118,-.041,.014,.004);
    g.cy(dark,0,.076,-.041,.018,.076,'x',20);
    for(let i=0;i<16;i++){
        const a=i*PI/8;
        g.b(parker,.019*cos(a),.109,-.041+.019*sin(a),.003,.013,.003,0,0,-a);
        g.b(light,.024*cos(a),.076+.024*sin(a),.104,.001,.001,.016,0,0,0,a);
    }
}
const gunData={
    pistol:{muzzle:-.162,hand:-.035,label:'K9',width:.032},
    rifle:{muzzle:-.553,hand:-.269,label:'AR-41',width:.048},
    smg:{muzzle:-.424,hand:-.192,label:'VIPER',width:.045},
    sniper:{muzzle:-.826,hand:-.295,label:'LYNX',width:.051},
    knife:{muzzle:-.268,hand:0,label:'FACA'}
};
function barrel(g,id){
    const smg=id==='smg', sn=id==='sniper', z=gunData[id].muzzle,
        back=sn?-.36:smg?-.235:-.345, r=smg ? 0.024:sn ? 0.019:.016;
    g.cy(parker,0,0,(z+back)/2,.011,back-z,'z',16);
    g.cy(core,0,0,back-.028,.016,.047,'z');
    const d=smg ? 0.161:sn ? 0.089:.055;
    g.cy(dark,0,0,z+d*.5,r,d,'z',16);
    g.cy(light,0,0,z+d+.005,r*.87,.009,'z',16);
    g.cy(core,0,0,z+.006,r+.001,.012,'z',16);
    g.cy(black,0,0,z-.001,r*.62,.002,'z',16);
    for(let i=0;i<4;i++){
        const k=z+.014+i*d*.21;
        if(smg)g.cy(i===2?paint:parker,0,0,k,r+.0005,.0015,'z',16);
        else for(let s of [-1,1])g.b(black,(r-.0003)*s,0,k,.0014,.011,.006);
    }
}
function rifle(g,id){
    const smg=id==='smg',sn=id==='sniper',w=gunData[id].width;
    const shell=sn?oxide:smg?0x3e4748:parker, nose=smg?-.235:sn?-.381:-.362;
    barrel(g,id);rear(g,sn,smg);
    grip(g);
    g.b(shell,0,-.017,-.04,w,.048,.196,.005);
    g.b(dark,0,.012,-.041,w*.95,.031,.205,.005);
    g.b(core,0,.014,-.043,w*.91,.027,.202,.004);
    g.b(black,0,-.002,-.048,w+.0004,.002,.185);
    g.b(shell,0,-.045,-.101,w-.002,.035,.069,.004,.04);
    g.b(dark,0,-.059,-.102,w,.011,.072,.002);
    for(let s of [-1,1]){
        g.b(black,(w/2-.001)*s,.01,-.083,.002,.014,.083,.001);
        g.b(light,(w/2+.0001)*s,.01,-.088,.001,.009,.059);
        g.b(core,s*.017,.027,.05,.024,.012,.012,.002);
        g.b(black,(w*.5+.001)*s,-.021,.011,.006,.009,.027,.002,0,0,.15);
        g.cy(paint,(w*.5+.004)*s,-.021,.018,.003,.001,'x');
        g.b(paint,s*w*.5,-.032,-.11,.001,.004,.026);
        for(let k=0;k<5;k++)g.b(light,s*w*.5,-.024,-.127+.004*k,.001,.007,.0016);
    }
    screw(g,-.01,.038,w/2);screw(g,-.011,-.049,w/2,.003);screw(g,-.032,-.072,w/2);
    g.b(core,0,0,-.141,.058,.069,.018,.005);
    const len=-nose-.15, hz=nose+len/2;
    g.b(shell,0,-.004,hz,.048,.059,len,.008);
    g.b(dark,0,-.031,hz,.035,.013,len-.015,.003);
    g.b(dark,0,0,nose,.052,.059,.015,.004);
    const count=Math.floor(len/.026);
    for(let k=0;k<count;k++)for(let s of [-1,1]){
        const z=nose+.019+k*.026;
        g.b(black,.0242*s,.011,z,.001,.009,.018,.0004);
        g.b(black,.0242*s,-.011,z,.001,.007,.018,.0004);
    }
    rail(g,(nose+.04)/2,.029,.04-nose);
    if(sn){
        optic(g);
        g.cy(core,.045,.004,.007,.006,.055,'x');g.o(black,.07,.004,.007,.014,.014,.017);
        for(let s of [-1,1]){
            g.cy(dark,s*.024,-.033,-.437,.007,.173,'z');
            g.cy(parker,s*.024,-.033,-.507,.009,.037,'z');
            g.cy(core,s*.024,-.033,-.347,.014,.015,'x');
        }
    }else{
        irons(g,.02,.04,false);irons(g,nose+.009,.04,true);
        if(!smg){
            g.b(core,0,0,-.404,.026,.038,.022,.003);
            g.cy(core,0,.016,-.391,.005,.069,'z');
            g.b(dark,0,.029,-.398,.012,.04,.013,.003,-.17);
        }
    }
}
function pistol(g){
    grip(g,true);
    g.b(core,0,-.026,-.055,.032,.028,.168,.004);
    g.b(dark,0,-.01,-.058,.034,.006,.174);
    g.b(parker,0,.004,-.065,.032,.03,.185,.003);
    g.b(core,0,.017,-.065,.026,.008,.177,.002);
    g.cy(black,0,.003,-.15,.009,.025,'z',16);
    g.cy(light,0,.003,-.163,.007,.003,'z',16);
    g.cy(black,0,.003,-.165,.005,.001,'z');
    g.b(black,0,.02,-.065,.022,.004,.041);
    g.b(light,0,.021,-.065,.019,.003,.037);
    for(let s of [-1,1])for(let i=0;i<7;i++)g.b(dark,.016*s,.004,-.007+i*.0045,.001,.023,.002,0,-.21);
    g.b(light,-.017,-.013,-.009,.003,.004,.021,.001);
    for(let i=0;i<5;i++)g.b(black,0,-.04,-.09-.011*i,.028,.002,.005);
    for(let s of [-1,1]){
        g.b(dark,.009*s,.026,.013,.009,.011,.012,.001);
        g.b(green,.009*s,.027,.0195,.004,.004,.001);
    }
    g.b(dark,0,.026,-.142,.005,.011,.009,.001);
    g.b(paint,0,.027,-.137,.004,.005,.001);
    screw(g,-.021,-.023,.016,.0035);
}
function blade(g){

    g.profile(0xaebec6,.006,[[-.085,.019],[-.194,.019],[-.26,.003],[-.222,-.014],[-.085,-.014]],.001);
    g.profile(parker,.0065,[[-.089,.018],[-.186,.018],[-.245,.003],[-.204,-.004],[-.089,-.004]],.0004);
    for(let k=0;k<6;k++)g.b(core,0,.018,-.104-k*.006,.006,.003,.002);
    for(let s of [-1,1])g.b(dark,s*.0034,.008,-.14,.001,.005,.083);
    g.b(parker,0,0,-.08,.032,.07,.008,.003,.09);
    g.b(paint,0,0,-.072,.023,.032,.008,.003);
    g.b(dark,0,0,-.006,.026,.033,.126,.006);
    for(let i=0;i<11;i++)g.b(core,0,0,-.059+i*.011,.027,.034,.005,.002);
    g.b(light,0,0,.061,.025,.03,.013,.003);
}
function magazine(g,id){
    if(id==='pistol'){
        g.b(dark,0,-.092,.017,.025,.116,.038,.002,-.24);
        g.b(parker,0,-.146,.029,.039,.012,.05,.002,-.24);return;
    }
    const h=id==='sniper' ? 0.065:id==='smg' ? 0.158:.141,
          d=id==='smg' ? 0.036:.057, tilt=id==='smg'?-.046:.14;
    const z=-.102-h*.5*sin(tilt);
    g.b(0x30383b,0,-.055-h*.5,z,.034,h,d,.005,tilt);
    for(let s of [-1,1])for(let k=-1;k<=1;k++){
        g.b(dark,s*.017,-.056-h*.5,z+k*d*.22,.0015,h*.73,d*.11,0,tilt);
    }
    g.b(black,0,-.054-h*.98,z-h*.5*sin(tilt),.039,.013,d+.003,.002,tilt);
    g.b(id==='rifle'?paint:parker,0,-.054-h*.83,z-h*.33*sin(tilt),.036,.009,d+.001,.002,tilt);
}
export function createWeapon(id){
    if(!gunData[id])id='rifle';
    const root=new T.Group(), gun=gunData[id];
    root.add(built(id,g=>id==='pistol'?pistol(g):id==='knife'?blade(g):rifle(g,id)));
    if(id!=='knife'){
        const mag=built('mag'+id,g=>magazine(g,id));mag.name='mag';root.add(mag);
        if(id==='pistol')plate(root,'K9   //  09',.0162,.003,-.063,.075,.011);
        else {
            plate(root,gun.label+'   //   FS',gun.width/2+.0006,-.023,-.031,.051,.011);
            plate(root,'■  40169',.0245,.0002,id==='smg'?-.187:-.183,.05,.009,'#ded0af');
        }
    }
    return root;
}

// First-person cuffs, articulated support hand and trigger hand.
const cloth=0x383d39, pad=0x454c48, leather=0x232929;
function glove(g,side,left,knife){
    const s=side;
    // Local glove wrist at +Z, fingertips curve over the grip at -Z.
    g.b(leather,s*.019,-.003,0,.047,.078,.077,.016,0,-s*.21);
    g.o(cloth,s*.025,-.003,.006,.027,.043,.048,0,-s*.1);
    g.b(pad,s*.042,0,.009,.01,.046,.041,.004,.03,-s*.19);
    for(let i=-1;i<=1;i++)g.b(black,s*.047,i*.009,.012,.001,.002,.031);
    for(let k=0;k<4;k++){
        const y=.028-k*.018;
        const z=-.028+(k-1)**2*.002, len=(!left&&k===0&&!knife) ? 0.051:.028;
        g.o(leather,.022*s,y,z,.017,.012,len,-.08,s*.11);
        g.o(core,.037*s,y,z+.008,.01,.009,.014);
        if(left||k>0||knife){
            g.o(cloth,0,y,z-.016,.027,.011,.012,0,-s*.11);
            g.o(leather,-s*.018,y,z,.011,.01,.021,0,-s*.08);
        }
    }
    g.o(cloth,-s*.01,.027,.015,.016,.015,.036,.38,-s*.47);
    g.o(pad,-s*.024,.036,-.005,.012,.012,.027,.04,s*.08);
}
function firstArm(g,s){
    g.cy(cloth,0,0,.051,.036,.062,'z',12,.041);
    g.cy(black,0,0,.082,.041,.032,'z');
    g.b(leather,.027*s,.011,.076,.022,.043,.034,.005);
    if(s===-1){
        g.b(0x161d20,-.035,.016,.078,.023,.043,.046,.007,0,0,-.32);
        g.b(parker,-.044,.019,.078,.01,.032,.035,.004,0,0,-.32);
        g.b(0x475f55,-.049,.02,.078,.003,.026,.028,.002,0,0,-.32);
        for(let k=0;k<4;k++)g.b(0xa5b8a2,-.051,.021,.069+k*.006,.001,.009,.003,.0003,0,0,-.32);
    }
    g.b(paint,.039*s,.015,.076,.002,.023,.006);
    g.cy(0x41433f,0,0,.238,.063,.3,'z',14,.042);
    for(let i=0;i<5;i++){
        const r=.048+i*.0048;
        g.o(i%2?0x4c5049:0x575a50,0,0,.111+.041*i,r,r*.98,.041,i%2 ? 0.21:-.24,s*.06);
    }
    g.b(dark,s*.053,0,.257,.021,.081,.124,.01,0,s*.1);
    g.b(core,s*.062,0,.257,.009,.06,.102,.003,0,s*.1);
    g.b(paint,s*.067,0,.275,.003,.05,.008);
}
function makeFlash(){
    if(!cache.has('flash')){
        const cv=document.createElement('canvas');cv.width=cv.height=128;
        const c=cv.getContext('2d'),rad=c.createRadialGradient(64,64,1,64,64,64);
        for(const [t,v] of [[0,'#fffedc'],[.1,'#ffdc74'],[.29,'#fb8326cc'],[1,'#f2460000']])rad.addColorStop(t,v);
        c.fillStyle=rad;c.fillRect(0,0,128,128);
        c.translate(64,64);
        for(let i=0;i<11;i++){
            c.rotate(PI*2/11);c.fillStyle=i%2?'#ffaf35ac':'#ffed9de5';
            c.beginPath();c.moveTo(-6,-5);c.lineTo(i%3-1,i%2?45:30);c.lineTo(6,0);c.fill();
        }
        const tex=new T.CanvasTexture(cv);tex.colorSpace=T.SRGBColorSpace;cache.set('flash',tex);
    }
    const f=new T.Sprite(new T.SpriteMaterial({map:cache.get('flash'),depthWrite:false,transparent:true,blending:T.AdditiveBlending}));
    f.visible=false;return f;
}
function flame(flash,id,strength){
    const s=clamp((strength-.5)*2);
    flash.visible=s>0&&id!=='knife';
    if(!flash.visible)return;
    const r=(id==='sniper' ? 0.55:id==='pistol' ? 0.18:.3)*(.55+Math.random()*.55);
    flash.scale.setScalar(r);flash.material.opacity=clamp(s*2);flash.material.rotation=Math.random()*PI;
    flash.position.set(0,0,gunData[id].muzzle-.048);
}
function smooth(a,b,t){
    const x=clamp((t-a)/(b-a));return x*x*(3-2*x);
}
export function createViewModel(){
    const root=new T.Group(), pivot=add(root,0,0,0), left=add(pivot,0,0,0), right=add(pivot,0,0,0),
        flash=makeFlash(), light=new T.PointLight(0xffaa58,0,1.4);
    pivot.add(flash,light);
    for(const [arm,s] of [[left,-1],[right,1]]){
        arm.add(built('hand'+s,g=>glove(g,s,s===-1,false),textile));
        arm.add(built('arm'+s,g=>firstArm(g,s),textile));
    }
    const weapons={};
    let last='',gun,mag,ads=0,walk=0,step=0,jump=0,dx=0,dy=0,draw=0,prior=0,slash=0;
    root.userData.update=({time=0,dt=.016,weapon,speed=0,flash:f=0,reload=-1,aim=false,swayX=0,swayY=0,grounded=true})=>{
        const id=gunData[weapon]?weapon:'rifle', spec=gunData[id], knife=id==='knife', pistol=id==='pistol';
        if(last!==id){
            if(gun)pivot.remove(gun);
            gun=weapons[id]??(weapons[id]=createWeapon(id));pivot.add(gun);mag=gun.getObjectByName('mag');
            draw=last ? 0.18:0;last=id;prior=slash=ads=0;
        }
        if(knife&&f>prior+.1)slash=.36;
        prior=f;
        const d=min(.06,dt), a=1-Math.exp(-d*15);
        step+=d*clamp(speed,0,6)*2.9;
        walk+=a*(clamp(speed/5)-walk);jump+=a*((grounded?0:1)-jump);
        dx+=a*(clamp(swayX,-24,24)*.00048-dx);dy+=a*(clamp(swayY,-24,24)*.00044-dy);
        ads+=a*((aim&&reload<0&&!knife?1:0)-ads);draw=max(0,draw-d);slash=max(0,slash-d);
        const walking=walk*(1-ads*.8), bx=sin(step)*.011*walking+sin(time*2.05)*.0018,
            by=cos(step*2)*.009*walking+sin(time*2.45)*.0023-.025*jump,
            pull=smooth(.07,.28,reload)-smooth(.64,.92,reload),
            reach=smooth(.05,.29,reload)-smooth(.68,.98,reload),
            slot=smooth(.31,.48,reload)-smooth(.56,.72,reload),
            reloadWiggle=sin((reload-.22)*10)*pull,
            swipe=sin(slash/.36*PI), bladeArc=sin(slash/.36*2*PI)*swipe,
            recoil=knife?0:f*f, tilt=draw/.18;
        const x=pistol ? 0.125:knife ? 0.191:.135, y=pistol?-.117:knife?-.167: id==='sniper'?-.167:-.148,
            z=pistol?-.405:knife?-.367:-.284;
        move(pivot,
            mix(x,0,ads)+bx-dx-.017*pull-.21*swipe,
            mix(y,pistol?-.029:-.069,ads)+by+dy+.029*pull-reloadWiggle*.016-.159*tilt+.085*swipe,
            z+.042*recoil+.026*pull+.066*ads-.12*swipe,
            mix(knife ? 0.68:.038,0,ads)+.015*walking*sin(step)+recoil*(pistol ? 0.223:.089)-.43*tilt+.23*pull+.16*bladeArc,
            mix(knife ? 0.72:.092,0,ads)+.017*walking*cos(step)-.31*pull-.9*bladeArc-recoil*.02,
            mix(knife?-.55:-.067,0,ads)+dx*3+.021*walking*sin(step)+.43*pull+.45*tilt+1.1*swipe);
        if(mag)mag.position.set(0,-slot*.225,slot*.025);
        if(knife){
            move(right,0,0,0,-.12,0,0);
            move(left,-.232,-.187,-.411,.51,-.48,-.14);
            left.children[0].rotation.set(-.16,.11,.08);
            right.children[0].rotation.set(-.03,.04,.09);
        }else{
            move(right,.008,-.077,.014,.5,.54,-.18);
            right.children[0].rotation.set(-.29,-.47,.16);
            const support=pistol?-.029:spec.hand;
            move(left,mix(pistol?-.029:-.004,-.036,reach),mix(pistol?-.086:-.036,pistol?-.125:-.138,reach)-slot*.225,
                mix(support,pistol ? 0.021:-.102,reach)+slot*.025,
                .47+.19*reach,-.49-.35*reach,pistol ? 0.24:1.06-.88*reach);
            left.children[0].rotation.set(-.31,.33,-.12);
        }
        flame(flash,id,f);light.position.set(-.04,.06,spec.muzzle+.065);light.intensity=flash.visible ? 0.26*f:0;
    };
    return root;
}

const kits={
    atk:{cloth:0xc99562,pants:0x716351,armor:0x57493c,rig:0x392f2a,marker:0xff711a,glass:0x985524,cap:0x705035},
    def:{cloth:0x405678,pants:0x364659,armor:0x202834,rig:0x2a3443,marker:0x32bbff,glass:0x26547a,cap:0x303f50}
};
function torso(g,k){
    g.o(k.pants,0,.013,0,.203,.144,.13);
    g.b(k.cloth,0,.347,-.013,.426,.39,.249,.078,.075);
    g.b(k.pants,0,.15,-.002,.383,.28,.252,.056);
    g.o(k.cloth,0,.213,-.01,.208,.134,.132);
    g.b(black,0,.097,0,.383,.075,.268,.027);
    g.b(light,0,.097,-.137,.104,.063,.011,.004);
    g.b(black,0,.097,-.144,.077,.031,.005);
    g.b(k.armor,0,.348,-.012,.411,.384,.317,.046,.068);
    g.b(k.rig,0,.35,.133,.286,.334,.126,.035,.075);
    g.b(k.armor,0,.379,.187,.26,.198,.085,.018);
    for(let i=0;i<4;i++)g.b(k.rig,0,.313+i*.047,.231,.224,.022,.009);
    g.b(k.marker,0,.461,.236,.15,.028,.007);
    for(let i=0;i<3;i++)g.b(0xebe3d1,(i-1)*.028,.458,.241,.012,.038,.006,0,0,-.28);
    g.b(k.rig,0,.399,-.17,.229,.165,.037,.012,.09);
    g.b(k.marker,0,.441,-.194,.139,.04,.01);
    for(let i=0;i<3;i++)g.b(0xede2d0,(i-1)*.026,.442,-.2,.011,.049,.005,0,0,-.28);
    for(let s of [-1,1]){
        g.b(k.rig,.13*s,.442,-.036,.065,.246,.304,.02,0,0,-.14*s);
        g.b(k.armor,.119*s,.42,-.194,.074,.05,.024,.004);
        g.b(k.rig,.207*s,.108,0,.087,.106,.132,.011);
        g.b(k.armor,.247*s,.133,.002,.02,.051,.128,.008);
        g.b(black,.23*s,.116,.004,.038,.025,.14);
        g.b(k.rig,.123*s,.085,.141,.095,.099,.043,.005);
    }
    for(let i=-1;i<3;i++){
        const x=(i-.5)*.085;
        g.b(k.rig,x,.28,-.172,.08,.141,.085,.012,.08);
        g.b(k.armor,x,.314,-.21,.081,.074,.023,.004,.08);
        g.b(k.rig,x,.288,-.224,.035,.028,.006);
    }
    g.b(dark,-.152,.47,.124,.067,.179,.072,.008);
    g.cy(black,-.161,.604,.119,.008,.167);
    g.cy(k.armor,0,.573,-.039,.111,.164);
}
function head(g,k,def){
    g.o(def?dark:0x383535,0,0,0,.131,.165,.151);
    g.b(def?core:0x746351,0,-.054,-.095,.194,.159,.119,.039,.04);
    g.b(black,0,.017,-.101,.251,.089,.123,.027);
    g.b(k.rig,0,.036,.036,.265,.058,.24,.023);
    g.b(black,0,.001,-.152,.044,.03,.039,.009);
    for(let s of [-1,1]){
        g.b(k.glass,.059*s,.015,-.161,.102,.055,.025,.013,0,-s*.115,.08*s);
        g.b(black,.061*s,-.01,-.171,.09,.012,.01,.005,0,-s*.115,.06*s);
        g.b(def?0x91d4f5:0xffc174,.056*s,.03,-.175,.067,.009,.003,0,0,-.075*s);
        g.b(black,.117*s,.008,.013,.043,.101,.084,.017);
        g.b(k.armor,.14*s,.009,.005,.027,.083,.07,.009);
        g.b(k.marker,.154*s,.007,.005,.004,.012,.04);
    }
    if(def){
        g.o(k.cap,0,.09,.016,.152,.117,.168);
        g.b(k.cap,0,.091,0,.294,.076,.345,.026);
        g.b(k.armor,0,.065,-.148,.26,.022,.079,.007);
        g.b(core,0,.119,-.161,.069,.075,.041,.01);
        g.b(black,0,.119,-.177,.043,.041,.021,.005);
        g.b(k.marker,0,.1,.171,.131,.025,.014);
        for(let s of [-1,1]){
            g.b(k.armor,.131*s,.113,.008,.026,.057,.169,.008);
            g.b(black,.144*s,.113,.017,.009,.035,.133);
            for(let i=0;i<4;i++)g.b(parker,.15*s,.113,-.027+i*.028,.009,.027,.012);
        }
        g.b(core,0,-.074,-.147,.112,.116,.091,.024,-.21);
        for(let i=0;i<4;i++)g.b(black,0,-.046-i*.016,-.197+i*.003,.073,.008,.005);
    }else{
        g.o(k.cap,0,.095,.018,.143,.093,.159);
        g.b(k.rig,0,.074,.007,.285,.052,.321,.024);
        g.b(k.cap,0,.066,-.142,.256,.023,.162,.011,-.084);
        g.b(k.armor,0,.118,-.124,.086,.052,.021,.006,.27);
        for(let i=-1;i<=1;i++)g.b(k.marker,.019*i,.116,-.138,.011,.038,.003,0,0,-.27);
        g.b(k.marker,0,.076,.166,.192,.019,.012);
        g.o(k.cloth,0,-.132,-.002,.158,.071,.165,.11);
        g.b(k.cap,0,-.086,-.12,.22,.118,.086,.03,.1);
        for(let i=0;i<4;i++)g.b(k.rig,0,-.057-i*.018,-.165,.173,.006,.006,0,0,-.085+i*.042);
    }
}
function limb(g,k,bicep,side){
    if(bicep){
        g.o(k.cloth,0,-.085,0,.103,.161,.097);
        g.cy(k.cloth,0,-.16,0,.09,.237,'y',10,.076);
        g.o(k.cloth,0,-.216,0,.088,.077,.09);
        g.cy(k.marker,0,-.128,0,.098,.071,'y',12);
        g.b(k.rig,.088*side,-.127,0,.028,.108,.089,.007);
        g.b(k.marker,.104*side,-.127,0,.007,.064,.061);
        g.cy(k.pants,0,-.239,0,.087,.037);
    }else{
        g.o(k.pants,0,0,0,.087,.09,.089);
        g.cy(k.cloth,0,-.121,0,.082,.212,'y',10,.057);
        g.cy(k.armor,0,-.191,0,.072,.105,'y',10,.065);
        g.cy(black,0,-.215,0,.072,.031);
        g.b(leather,0,-.274,0,.11,.118,.1,.035);
        for(let i=0;i<4;i++)g.o(dark,(i-1.5)*.023,-.305,-.03,.014,.041,.024);
    }
}
function thigh(g,k,s){
    g.cy(k.pants,0,-.217,0,.112,.405,'y',10,.083);
    g.o(k.pants,0,-.281,0,.105,.131,.107);
    g.cy(k.rig,0,-.197,0,.114,.051,'y',10);
    g.b(k.armor,s*.111,-.195,0,.068,.172,.132,.011);
    g.b(k.rig,s*.143,-.153,0,.021,.075,.139,.01);
    g.cy(k.rig,0,-.344,0,.103,.026);
}
function shin(g,k){
    g.o(k.pants,0,0,0,.095,.09,.102);
    g.cy(k.pants,0,-.151,0,.093,.285,'y',10,.068);
    g.b(k.rig,0,-.012,-.074,.141,.153,.083,.022);
    g.b(k.armor,0,-.012,-.114,.102,.098,.029,.012);
    g.cy(k.rig,0,-.091,0,.097,.041);
    g.o(k.pants,0,-.18,0,.095,.132,.094);
    g.cy(dark,0,-.324,0,.084,.17,'y',10,.076);
    g.cy(k.rig,0,-.243,0,.095,.035,'y',12,.091);
    for(let i=0;i<3;i++)g.b(k.rig,0,-.252-i*.039,-.075,.083,.016,.015);
}
function boots(g){
    g.b(leather,0,.003,-.032,.156,.139,.233,.04);
    g.b(dark,0,-.023,-.101,.168,.094,.182,.027);
    g.b(black,0,-.061,-.058,.17,.037,.278,.008);
}
function shadow(r){
    if(!cache.has('shade')){
        const c=document.createElement('canvas');c.width=c.height=64;
        const ctx=c.getContext('2d'),grad=ctx.createRadialGradient(32,32,3,32,32,32);
        grad.addColorStop(0,'#141b24aa');grad.addColorStop(.57,'#151b2260');grad.addColorStop(1,'#131a2000');
        ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);
        cache.set('shade',new T.MeshBasicMaterial({map:new T.CanvasTexture(c),transparent:true,depthWrite:false}));
    }
    const m=move(new T.Mesh(plane,cache.get('shade')),0,.018,0,-PI/2);
    m.scale.set(r,r,1);return m;
}
function weaponAtDistance(id){
    return built('world'+id,g=>{
        if(id==='knife'){blade(g);return}
        if(id==='pistol'){pistol(g);return}
        const z=gunData[id].muzzle,width=gunData[id].width;
        g.b(core,0,-.013,-.042,width,.075,.214,.005);
        g.b(parker,0,0,-.21,.05,.061,.142,.006);
        g.b(dark,0,-.065,.008,.033,.12,.05,.004,-.22);
        g.b(dark,0,-.014,.155,.04,.061,.205,.006);
        g.cy(dark,0,0,(z-.18)*.5,.014,-z-.18,'z');
        g.cy(core,0,0,z+.042,.022,.09,'z');magazine(g,id);
        if(id==='sniper'){
            g.b(black,0,.037,-.045,.03,.049,.094);
            g.cy(core,0,.068,-.062,.028,.306,'z');
            g.cy(0x4886a4,0,.068,-.216,.023,.003,'z');
        }else{
            g.b(dark,0,.034,-.25,.016,.057,.019);
            g.b(core,0,.042,.008,.028,.037,.039);
        }
    });
}
// Aiming with two-bone arms. Hands anchor to their weapon sockets.
const down=vec(0,-1,0),axis=vec(),bend=vec(),elbow=vec(),dir=vec(),wrist=vec();
function segment(mesh,from,to){
    dir.subVectors(to,from);
    mesh.scale.y=dir.length()/.29;mesh.position.copy(from);
    mesh.quaternion.setFromUnitVectors(down,dir.normalize());
}
function pointArm({s,sh,upper,lower},w){
    axis.subVectors(w,sh);
    const d=axis.length();axis.normalize();
    bend.set(s*.63,-1,.12);bend.addScaledVector(axis,-bend.dot(axis)).normalize();
    elbow.copy(sh).lerp(w,.5).addScaledVector(bend,Math.sqrt(max(.013,.297*.297-d*d/4)));
    segment(upper,sh,elbow);segment(lower,elbow,w);
}
export function createSoldier(team){
    const k=kits[team]||kits.def, root=new T.Group(), fall=add(root,0,0,0), hips=add(fall,0,.904,0),
        neck=built(team+'head',g=>head(g,k,team==='def'),textile),
        upperBody=built(team+'torso',g=>torso(g,k),textile),
        weaponPivot=add(hips,.089,.528,-.099),flash=makeFlash();
    root.add(shadow(1.18));hips.add(neck,upperBody);weaponPivot.add(flash);
    const limbs=[-1,1].map(s=>{
        const upper=built(team+'upper'+s,g=>limb(g,k,true,s),textile),
              lower=built(team+'lower',g=>limb(g,k,false,s),textile),
              leg=built(team+'thigh'+s,g=>thigh(g,k,s),textile),
              calf=built(team+'shin',g=>shin(g,k),textile),boot=built('boot',boots,textile);
        hips.add(upper,lower,leg);leg.add(calf);calf.add(boot);
        leg.position.set(s*.112,0,.003);calf.position.y=boot.position.y=-.427;
        return {s,sh:vec(.223*s,.479,-.012),upper,lower,leg,calf,boot};
    });
    let phase=0,walk=0,duck=0,drop=0,last='',gun;
    const guns={};
    root.userData.update=({time=0,dt=.016,weapon,speed=0,crouch=false,pitch=0,flash:f=0,dead=false})=>{
        const id=gunData[weapon]?weapon:'rifle', knife=id==='knife', pistol=id==='pistol';
        if(id!==last){
            if(gun)weaponPivot.remove(gun);
            gun=guns[id]??(guns[id]=weaponAtDistance(id));weaponPivot.add(gun);last=id;
        }
        const d=min(.075,dt),a=1-Math.exp(-d*16);
        phase+=speed*d*3.62;
        walk+=a*((dead?0:clamp(speed/4.5))-walk);
        duck+=(1-Math.exp(-d*28))*((crouch?1:0)-duck);
        drop=dead?min(1,drop+d*2.5):0;
        const dying=smooth(0,1,drop), h=.9-.51*duck-.049*walk+.024*walk*cos(phase*2)+.003*sin(time*2);
        fall.position.y=dying*.178;fall.rotation.x=dying*1.57;fall.rotation.z=dying*.14;
        hips.position.y=h;hips.rotation.y=.07*walk*sin(phase);
        move(neck,-.007,.725,-.064+.012*duck,clamp(pitch,-.75,.76),-.04,.052);
        const swing=knife?sin(f*PI):0;
        gun.visible=!dead;
        move(weaponPivot,.085,.517+.012*walk*cos(phase*2),-.068,
           clamp(pitch,-1.15,1.19)+f*.069,knife?-.32+swing*.94:0,knife?-.52:.015);
        move(gun,0,knife?-.066:.045,(knife?-.417:pistol?-.43:-.214)+f*.029,knife ? 0.59:0);
        flame(flash,id,dead?0:f);flash.position.y+=gun.position.y;flash.position.z+=gun.position.z;
        for(const l of limbs){
            const s=l.s;
            // Leg IK holds soles at floor level during the support half of the gait.
            const footZ=s*(.12+walk*(.31*sin(phase)-.1))-.041*duck,
                reach=h-.082-.157*walk*max(0,s*cos(phase)),
                knee=Math.acos(clamp(Math.hypot(reach,footZ)/.854)),
                hipAngle=Math.atan2(-footZ,reach)+knee;
            l.leg.rotation.x=hipAngle*(1-dying)+dying*(s<0 ? 0.28:.04);
            l.leg.rotation.z=s*(.091+dying*.14+.18*duck);
            l.calf.rotation.x=-2*knee*(1-dying)-(s<0 ? 0.52:.04)*dying;
            l.boot.rotation.x=(2*knee-hipAngle)*(1-dying)-.46*dying;l.boot.rotation.y=-s*.12;
            if(s===1)wrist.set(0,knife?0:-.069,.009);
            else if(knife)wrist.set(-.344,-.229,-.248);
            else wrist.set(-.023,pistol?-.081:-.047,gunData[id].hand);
            if(!(knife&&s<0))wrist.applyQuaternion(gun.quaternion).add(gun.position);
            wrist.applyQuaternion(weaponPivot.quaternion).add(weaponPivot.position);
            if(dead){
                wrist.x=mix(wrist.x,s<0?-.586:.454,dying);
                wrist.y=mix(wrist.y,s<0 ? 0.157:.051,dying);
                wrist.z=mix(wrist.z,.012,dying);
            }
            pointArm(l,wrist);
        }
    };
    return root;
}
export function createBomb(){
    const root=new T.Group(), body=built('bomb',g=>{
        g.b(0x575746,0,.062,0,.405,.122,.286,.021);
        g.b(0x8b794e,0,.121,0,.4,.079,.282,.015);
        for(let s of [-1,1]){
            g.b(core,s*.136,.082,0,.045,.171,.302,.008);
            g.b(light,s*.136,.17,.066,.057,.012,.052,.005);
            g.b(black,s*.136,.176,.066,.036,.004,.026);
        }
        g.b(dark,0,.184,0,.195,.056,.227,.011);
        g.b(black,0,.212,-.042,.166,.008,.073,.002);
        for(let i=0;i<4;i++)for(let j=0;j<3;j++)
            g.b(i===3?paint:light,(i-1.5)*.038,.216,.016+.034*j,.029,.011,.023,.002);
    });
    root.add(body,shadow(.71));
    if(!cache.has('bombLED'))cache.set('bombLED',new T.MeshBasicMaterial({color:0xff3811}));
    const marker=new T.Mesh(ball,cache.get('bombLED'));marker.scale.setScalar(.022);
    marker.name='led';marker.position.set(.164,.17,-.074);root.add(marker);
    const digits=new T.Group();
    root.add(digits);
    const glyph=[0x7d,0x50,0x37,0x57,0x5a,0x4f,0x6f,0x51,0x7f,0x5f];
    let prior=-1;
    root.userData.update=seconds=>{
        const time=clamp(Math.ceil(seconds),0,5999);
        if(!Number.isFinite(time)||time===prior)return;
        prior=time;
        const code=String(Math.floor(time/60)).padStart(2,'0')+String(time%60).padStart(2,'0');
        digits.clear();
        for(let j=0;j<4;j++){
            const digit=built('digit'+code[j],g=>{
                for(let i=0;i<7;i++)if((glyph[code[j]]>>i)&1){
                    const horizontal=i<3,t=i-3;
                    g.b(0xff3918,horizontal?0:t%2 ? 0.011:-.011,.218,-.042+(horizontal?(i-1)*.024:t>1 ? 0.012:-.012),
                        horizontal ? 0.019:.004,.003,horizontal ? 0.003:.021);
                }
            });
            digit.position.x=(j-1.5)*.034+(j<=1?-.004:.004);digits.add(digit);
        }
    };
    root.userData.update(30);
    return root;
}

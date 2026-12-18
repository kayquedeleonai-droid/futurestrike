// Future Strike • models in metres. The weapon origin is the top of the grip.
// Batches use vertex colours so each rigid part takes one draw call.
import * as T from './vendor/three.module.min.js';
const PI=Math.PI, {sin,cos,max,min,abs}=Math, vec=(...p)=>new T.Vector3(...p);
const clamp=(x,a=0,b=1)=>max(a,min(b,x)), mix=(a,b,t)=>a+(b-a)*t;
const core=0x20272d, parker=0x343d42, dark=0x141a20, black=0x090e13, light=0x606d73,
    edge=0x96a2a2, paint=0xad854c, gold=0xc1a267, green=0xd4dda8, oxide=0x534b40;
const cache=new Map(), partCache=new Map();
const move=(object,x,y,z,rx=0,ry=0,rz=0)=>{
    object.position.set(x,y,z);object.rotation.set(rx,ry,rz);return object;
};
function add(root,...args){let child=new T.Group();root.add(child);return move(child,...args)}
// Original seamless surface maps. Textures are shared by all the weapons and kits.
function grain(kind){
    const size=kind==='metal'||kind==='wood'?512:256;
    const v=new Uint8Array(size*size*4);
    let seed=801;
    const noise=()=>((seed=(16807*seed)%2147483647)/2147483647);
    for(let y=0;y<size;y++){
        const brush=noise();
        for(let x=0;x<size;x++){
            const i=(x+size*y)*4,n=noise();
            const u=2*PI*x/size,t=2*PI*y/size;
            let c=179+58*n;
            if(kind==='metal'){
                const clouds=sin(u*5+sin(t*8))+cos(t*14+u*4)+sin(t*8-u*13);
                c+=14*clouds+26*brush-14;
                c-=n<.016?80:0;
            }else if(kind==='wood'){
                const ripple=t+sin(3*u+2*sin(t))*.022+.048*cos(6*t+u)+.08*sin(4*t+cos(u));
                c=177+54*n+20*sin(7*ripple)+29*sin(26*ripple+sin(u*3+t))+
                    26*sin(83*ripple)+25*cos(112*ripple+cos(u*2));
                if(sin(47*ripple+sin(2*u))>.975)c-=45;
            }else if(kind==='skin'){
                const shade=4*sin(u*3+cos(3*t))+4*cos(5*t+sin(4*u))+3*sin(12*u+t*6);
                c=177+44*n+shade;
                if(n<.08)c-=31;
            }else if(kind==='weave'){
                const folds=sin(3*u+sin(t*3))+cos(6*t+sin(u)*2)+sin(5*(u-t));
                c=154+46*n+16*((x+y)%2)+21*((x&3)===0)+16*((y&3)===0)+15*folds;
            }else{
                const band=sin(3*u+cos(t*5))+cos(6*t+sin(u)*3)+sin(5*(u-t)+cos(8*u));
                const micro=sin(10*u+sin(15*t))+cos(t*19)*sin(14*u);
                c=96+50*n+((x+y)%2)*21+(band>.91?96:band>.1?53:band<-.85?-30:5)+(micro>1.2?-44:0);
            }
            v[i]=v[i+1]=v[i+2]=clamp(c,0,255);v[i+3]=255;
        }
    }
    if(kind==='metal'||kind==='wood'){
        for(let j=0;j<420;j++){
            const x=noise()*size,y=noise()*size,len=2+noise()**4*72;
            const slope=(noise()-.5)*(j%3===0?2:.31);
            for(let k=0;k<len;k++){
                const at=((Math.floor(x+k)&511)+512*(Math.floor(y+k*slope)&511))*4;
                const val=noise()>.3?(j%2?251:44):133;
                v[at]=v[at+1]=v[at+2]=val;
            }
        }
    }
    const tex=new T.DataTexture(v,size,size);
    tex.generateMipmaps=true;tex.needsUpdate=true;tex.anisotropy=4;
    tex.magFilter=T.LinearFilter;tex.minFilter=T.LinearMipmapLinearFilter;
    tex.wrapS=tex.wrapT=T.RepeatWrapping;return tex;
}
const grainMap=grain('metal');
const metal=new T.MeshPhongMaterial({vertexColors:true,map:grainMap,shininess:25,specular:0x4c5155});
const wood=new T.MeshPhongMaterial({vertexColors:true,map:grain('wood'),shininess:27,specular:0x423025});
const textile=new T.MeshPhongMaterial({vertexColors:true,map:grain('weave'),shininess:9,specular:0x161813});
const field=new T.MeshPhongMaterial({vertexColors:true,map:grain('field'),shininess:6,specular:0x121417});
const forearm=new T.MeshPhongMaterial({vertexColors:true,map:grain('skin'),shininess:16,specular:0x232018});
const silver=new T.MeshPhongMaterial({vertexColors:true,map:grainMap,shininess:13,specular:0x77818a});
const plane=new T.PlaneGeometry(),box=new T.BoxGeometry(),roundBox=new T.BoxGeometry(1,1,1,3,3,3);
const ball=new T.SphereGeometry(1,12,8), smallBall=new T.SphereGeometry(1,8,5);
class Batch {
    constructor(){this.p=[];this.c=[];this.uv=[];this.n=[];this.i=[];}
    put(g,col,x,y,z,rx=0,ry=0,rz=0){
        const {position:p,normal:n,uv}=g.attributes, start=this.p.length/3;
        const rot=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)), v=vec(), q=vec(), c=new T.Color(col);
        if(g.boundingBox===null)g.computeBoundingBox();
        const size=clamp(g.boundingBox.getSize(q).length()*5,.15,2.4);
        for(let i=0;i<p.count;i++){
            v.fromBufferAttribute(p,i).applyQuaternion(rot);
            q.fromBufferAttribute(n,i).applyQuaternion(rot);
            this.p.push(v.x+x,v.y+y,v.z+z);
            // Slight abrasion on machined rims and dark undercuts without dynamic shadows.
            const rim=g.userData.bevel&&max(abs(q.x),abs(q.y),abs(q.z))<.82;
            const gain=1+.12*q.y+(rim ? 0.16:0),brite=rim ? 0.016:0;
            this.c.push(c.r*gain+brite,c.g*gain+brite,c.b*gain+brite);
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
        g.userData.bevel=true;this.put(g,c,x,y,z,...angles);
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
        if(material===wood||material===metal||material===silver){
            for(let i=0,j=0;i<this.p.length;i+=3,j+=2){
                const x=this.p[i],y=this.p[i+1],z=this.p[i+2];
                // Longitudinal milling marks follow the slide and fore-end.
                this.uv[j]=z*3.5+x*1.8;
                this.uv[j+1]=(x*.74+y)*(material===wood?3.2:5.2);
            }
        }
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
    carbine:{muzzle:-.631,hand:-.245,label:'C-16',width:.046},
    shotgun:{muzzle:-.704,hand:-.32,label:'P-12',width:.05},
    he:{muzzle:0,hand:0,throwable:true},flash:{muzzle:0,hand:0,throwable:true},
    smoke:{muzzle:0,hand:0,throwable:true},c4:{muzzle:0,hand:0},
    pistol:{muzzle:-.194,hand:-.035,label:'K9',width:.039},
    rifle:{muzzle:-.588,hand:-.228,label:'AR-41',width:.047},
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
function carry(g){
    g.b(core,0,.025,-.046,.026,.012,.164,.002);
    g.b(0x353c40,0,.045,.02,.026,.041,.035,.003,-.05);
    g.b(0x353c40,0,.046,-.119,.015,.048,.018,.002,.47);
    g.b(0x3b4349,0,.065,-.046,.022,.012,.163,.002);
    g.b(0x1b2227,0,.073,-.046,.014,.004,.135);
    for(let s of [-1,1]){
        g.b(0x404950,.009*s,.072,-.046,.005,.012,.157,.001);
        g.b(core,.009*s,.082,.019,.006,.013,.021,.002);
        g.b(0x808583,.0115*s,.074,-.047,.001,.001,.132);
    }
    g.cy(black,0,.073,.02,.011,.038,'x',14);
    g.cy(0x535956,-.019,.073,.02,.009,.006,'x',14);
    screw(g,.073,.02,.022,.0045);
    // Two sides of the sloping front post.
    g.b(core,0,.038,-.364,.014,.078,.016,.002,.29);
    g.b(core,0,.033,-.391,.014,.067,.012,.002,-.32);
    g.b(dark,0,.064,-.376,.02,.016,.022,.002);
    g.b(black,0,.077,-.376,.003,.018,.004);
    for(let s of [-1,1])g.b(0x353a3e,s*.009,.077,-.376,.003,.022,.015,.001,0,0,-s*.19);
}
function carbine(g){
    grip(g);
    // Telescoping stock, milled receiver, carry handle and a circular ribbed shroud.
    g.cy(0x323638,0,.003,.129,.018,.149,'z',18);
    g.cy(0x565c5c,0,.003,.075,.019,.012,'z',16);
    g.b(dark,0,-.013,.124,.012,.017,.091);
    g.profile(0x232828,.039,[[.12,.022],[.256,.022],[.261,-.086],[.21,-.07],[.183,-.04],[.12,-.023]],.004);
    g.b(core,0,.013,.195,.043,.026,.123,.004);
    g.b(black,0,-.033,.258,.046,.119,.016,.003,.05);
    g.b(core,0,-.041,.16,.035,.01,.067,.002,.13);
    g.b(0x373c3e,0,-.017,-.046,.046,.051,.223,.004);
    g.b(dark,0,-.005,-.045,.047,.008,.223,.002);
    g.b(0x23282b,0,.004,-.047,.045,.023,.225,.004);
    g.cy(0x31393a,0,.01,-.045,.021,.219,'z',16);
    g.b(core,0,.016,.06,.067,.012,.018,.003);
    for(let s of [-1,1]){
        g.b(black,s*.022,.006,-.077,.003,.018,.099,.001);
        g.b(0x454a4b,s*.023,.007,-.077,.003,.014,.09,.001);
        g.b(core,s*.024,.006,-.077,.006,.012,.079,.001);
        g.cy(dark,s*.025,-.011,.019,.01,.004,'x',16);
        g.b(0x41474c,s*.029,-.012,.009,.006,.008,.023,.002,.2);
        g.cy(0xb24a27,s*.024,-.024,.027,.002,.002,'x',8);
        g.b(black,s*.024,-.013,-.025,.007,.033,.012,.001);
        for(let k=0;k<4;k++)g.b(light,s*.028,-.003-k*.004,-.025,.002,.001,.009);
    }
    g.b(0x3b4144,0,-.048,-.1,.044,.041,.077,.003,.095);
    g.b(0x232929,0,-.067,-.103,.046,.009,.083,.001,.095);
    for(const z of [.051,-.014,-.127,-.147])screw(g,-.012,z,.023,.0035);
    carry(g);
    g.cy(0x17191b,0,0,-.254,.033,.19,'z',20,.03);
    for(let i=0;i<13;i++){
        const z=-.168-i*.014;
        g.cy(i%4?0x2a2f32:0x33383a,0,0,z,.036-i*.00023,.007,'z',18);
        g.b(black,0,.031-i*.00023,z,.013,.006,.008,.001);
    }
    g.cy(0x4b5356,0,0,-.158,.037,.009,'z',20);
    g.cy(0x2a3034,0,0,-.349,.033,.012,'z',20);
    g.cy(0x343d42,0,0,-.407,.012,.113,'z',16);
    for(let z of [-.373,-.398,-.447])g.cy(dark,0,0,z,.017,.016,'z',16);
    g.cy(0x43494e,0,0,-.463,.021,.021,'z',16);
    g.cy(0x1f2428,0,0,-.545,.024,.161,'z',20);
    for(const z of [-.478,-.483,-.488,-.608,-.616])g.cy(0x383d41,0,0,z,.0248,.003,'z',20);
    g.cy(0x303437,0,0,-.626,.023,.006,'z',20);
    g.cy(black,0,0,-.629,.009,.002,'z',16);
}
function pump(g){
    // One rigid moving part, also used for support-hand alignment.
    g.cy(0x2b2f31,0,-.035,-.319,.033,.158,'z',18);
    g.b(core,0,-.032,-.319,.056,.063,.153,.008);
    for(let i=0;i<13;i++){
        const z=-.249-i*.0115;
        g.cy(0x414645,0,-.035,z,.036,.005,'z',16);
    }
    for(let z of [-.241,-.396])g.cy(0x1e2021,0,-.035,z,.038,.013,'z',18);
}
function shotgun(g){
    grip(g);
    g.profile(0x2b2c2b,.043,[[.037,.008],[.08,.012],[.141,.005],[.175,.019],[.277,.013],[.283,-.094],[.25,-.09],[.129,-.048],[.05,-.037]],.004);
    g.b(black,0,-.04,.283,.052,.115,.017,.003,.033);
    g.b(0x303539,0,-.011,-.071,.05,.072,.247,.007);
    g.cy(0x424648,0,.006,-.069,.025,.227,'z',20);
    g.b(dark,0,-.009,-.191,.051,.063,.016,.004);
    g.b(black,0,-.046,-.1,.042,.006,.13,.002);
    g.b(0x444849,0,-.05,-.11,.026,.003,.09,.001);
    for(let s of [-1,1]){
        g.b(black,.025*s,.001,-.096,.003,.029,.112,.001);
        g.b(light,.026*s,.001,-.097,.002,.025,.102,.001);
        g.b(parker,.027*s,.001,-.101,.002,.021,.083,.001);
        g.b(core,.025*s,-.028,-.055,.004,.009,.044,.001);
    }
    for(let z of [-.172,.028,-.023])screw(g,-.026,z,.025,.0035);
    g.cy(0x4c5253,0,.007,-.443,.016,.52,'z',22);
    g.b(core,0,.027,-.437,.008,.009,.517,.001);
    for(let i=0;i<8;i++)g.b(0x171b1e,0,.031,-.221-i*.062,.009,.002,.043);
    g.cy(0x353b3e,0,-.032,-.41,.015,.436,'z',16);
    g.b(core,0,-.009,-.585,.034,.063,.019,.004);
    g.cy(dark,0,-.032,-.628,.017,.023,'z',18);
    g.cy(parker,0,.007,-.699,.017,.013,'z',18);
    g.cy(black,0,.007,-.706,.011,.002,'z',16);
    g.b(dark,0,.034,-.006,.03,.011,.034,.002);
    for(let s of [-1,1])g.b(black,s*.009,.04,-.004,.007,.011,.023,.001);
    g.b(0xe76827,0,.034,-.68,.004,.01,.012,.001);
    // Elastic shell carrier with three spare brass-capped rounds.
    g.b(black,-.027,-.007,.124,.012,.061,.089,.003);
    for(let i=0;i<3;i++){
        const z=.093+i*.027;
        g.cy(0x982c1c,-.037,-.008,z,.012,.061,'y',12);
        g.cy(0xe5bd68,-.037,.02,z,.0125,.014,'y',12);
        g.cy(0x886236,-.037,.028,z,.004,.003);
        g.cy(0x171a1c,-.037,-.01,z,.013,.027,'y',12);
    }
}
function grenade(g,id){
    const he=id==='he', flash=id==='flash';
    const body=he?0x666439:flash?0xacac9e:0x506955;
    const band=he?0xd44927:flash?0x316088:0xd3d2b8;
    if(he){
        g.o(body,0,-.005,0,.039,.051,.039);
        for(let i=0;i<5;i++)g.cy(0x474932,0,-.028+i*.013,0,.039-abs(i-2)*.003,.002,'y',16);
        g.cy(band,0,.021,0,.034,.008,'y',18);
    }else{
        g.cy(body,0,-.006,0,.033,.116,'y',18);
        for(let i=-1;i<=1;i+=2){
            g.cy(0x404343,0,-.006+i*.057,0,.035,.006,'y',18);
            g.cy(band,0,-.006+i*.045,0,.034,.013,'y',18);
        }
        if(flash)for(let i=0;i<10;i++){
            const a=i*PI/5;
            for(let k=0;k<3;k++)g.o(dark,.032*cos(a),.016-k*.021,.032*sin(a),.006,.006,.006);
        }else g.cy(0x303e32,0,.014,0,.034,.012,'y',18);
    }
    const h=he ? 0.045:.057;
    g.cy(parker,0,h,0,.021,.021);
    g.cy(0x898375,0,h+.011,0,.016,.009);
    g.b(0x555952,0,h+.02,.002,.029,.019,.044,.003);
    g.b(0x9a9987,.012,h+.03,.001,.056,.005,.024,.001,-.09,0,-.06);
    g.b(0x818075,.037,h-.005,.002,.006,.073,.017,.001,0,0,.13);
    g.cy(light,0,h+.015,.025,.005,.016,'z',12);
    g.put(new T.TorusGeometry(.018,.0024,6,20),0xe0d2a4,-.018,h+.012,.034,0,-.36,.2);
}
function pack(g){
    // The prop faces +Z, with the top of the keypad towards +Y.
    g.b(0x5d593f,0,0,0,.243,.18,.084,.017);
    g.b(0x817252,0,.003,.032,.228,.159,.039,.011);
    g.b(0x45432e,0,.005,-.04,.214,.165,.022,.01);
    for(let s of [-1,1]){
        g.b(0x36372c,s*.089,0,0,.026,.184,.113,.008);
        g.b(0x77746a,s*.089,-.012,.059,.03,.033,.008,.002);
        g.b(0x242420,s*.089,-.012,.063,.022,.022,.004);
    }
    g.b(black,.001,0,.057,.094,.13,.024,.005);
    g.b(0x45493b,.001,0,.071,.083,.119,.008,.002);
    g.b(0x141914,.001,.038,.076,.075,.03,.003);
    g.b(0x839660,.001,.038,.078,.069,.023,.003);
    for(let i=0;i<7;i++)g.b(0x272c22,-.026+i*.009,.038,.08,.005,.002,.001);
    for(let i=0;i<4;i++)for(let j=0;j<3;j++){
        g.b(0x10130f,(j-1)*.022,.01-i*.019,.076,.021,.016,.005,.001);
        g.b(i===3&&j===2?0xad3822:0x939383,(j-1)*.022,.01-i*.019,.08,.017,.013,.004,.001);
    }
    for(let s of [-1,1]){
        const a=s===-1?0xb02e1e:0x312c27;
        const path=new T.CatmullRomCurve3([vec(s*.035,.045,.065),vec(s*.057,.086,.072),vec(s*.072,.088,.078),vec(s*.067,.007,.073),vec(s*.036,-.032,.069)]);
        g.put(new T.TubeGeometry(path,18,.003,6,false),a,0,0,0);
    }
    g.o(0xe35939,.046,.046,.07,.004,.004,.005);
}

function rifle(g,id){
    if(id==='carbine')return carbine(g);
    if(id==='shotgun')return shotgun(g);
    const smg=id==='smg',sn=id==='sniper',w=gunData[id].width;
    const shell=sn?oxide:smg?0x3e4748:parker, nose=smg?-.235:sn?-.381:-.362;
    if(id==='rifle')return vintage(g);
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
// AR-41 blued steel assembly. Walnut is batched separately for the finish.
function vintage(g){
    grip(g);
    barrel(g,'rifle');
    const blued=0x363a3e;
    g.b(blued,0,-.019,-.045,.047,.062,.214,.003);
    g.b(black,0,-.048,-.042,.048,.004,.21,.001);
    g.b(dark,0,.01,-.04,.05,.006,.216,.001);
    g.cy(blued,0,.013,-.046,.023,.207,'z',20);
    g.b(blued,0,.005,-.045,.046,.024,.211,.003);
    g.cy(core,0,.012,.058,.0238,.012,'z',20);
    g.b(blued,0,.006,.06,.047,.025,.011,.003);
    g.b(black,0,.015,.065,.016,.011,.004,.001);
    g.b(light,0,.015,.068,.013,.008,.006,.001);
    for(let i=0;i<4;i++){
        g.cy(0x4a5056,0,.013,.025-i*.044,.0238,.003,'z',20);
    }
    g.b(core,0,-.016,-.149,.054,.071,.028,.005);
    g.b(dark,0,-.019,-.166,.053,.068,.013,.003);
    g.b(dark,0,-.017,.066,.048,.062,.016,.002);
    g.b(black,0,-.024,-.356,.048,.057,.015,.005);
    g.cy(core,0,.02,-.362,.022,.015,'z',16);
    g.b(core,0,.003,-.377,.026,.062,.03,.003,-.2);
    g.cy(blued,0,.019,-.386,.012,.05,'z');
    g.cy(parker,0,-.019,-.434,.003,.17,'z');
    // Ramp sight, tangent scale and hooded front post.
    g.b(core,0,.037,-.146,.031,.021,.086,.004,.068);
    g.b(0x44484a,0,.019,-.137,.042,.031,.04,.003);
    g.b(0x4a4d50,0,.015,-.361,.035,.046,.017,.003);
    g.b(blued,0,.04,-.49,.026,.016,.022,.002);
    g.b(black,0,.048,-.144,.022,.004,.079,.001,.068);
    g.b(blued,0,.053,-.119,.036,.011,.012,.002);
    for(let s of [-1,1]){
        for(let i=0;i<7;i++)g.b(0xb1aca0,.007*s,.052,-.123-i*.007,.004,.002,.001);
        g.b(dark,.009*s,.06,-.119,.012,.01,.01,.001);
        g.b(0xb6aaa1,.005*s,.062,-.113,.002,.004,.001);
    }
    g.b(core,0,.023,-.499,.018,.061,.026,.003,-.24);
    g.cy(dark,0,0,-.507,.015,.029,'z',12);
    g.b(black,0,.052,-.493,.004,.022,.006);
    g.b(0xe1c58b,0,.061,-.49,.003,.004,.002);
    for(let s of [-1,1]){
        g.b(blued,.012*s,.057,-.49,.005,.032,.012,.001,0,0,-.17*s);
        g.b(0x687074,.014*s,.072,-.49,.005,.002,.012);
        g.b(dark,s*.024,-.005,-.08,.002,.016,.08,.001);
        g.b(0x42494d,s*.025,-.005,-.081,.003,.012,.075,.001);
        g.b(black,s*.024,-.03,-.087,.002,.018,.047,.001);
        g.b(0x454a4b,s*.025,-.03,-.087,.002,.014,.042,.001);
        g.b(parker,s*.025,-.017,.009,.005,.009,.067,.002,.16);
        g.b(core,s*.028,-.022,-.022,.009,.013,.012,.002);
        g.cy(parker,.0285*s,-.011,.038,.009,.005,'x');
        g.b(dark,.029*s,-.01,.026,.003,.006,.014,.001);
        g.b(0x939a98,.0275*s,-.025,-.084,.001,.001,.027);
    }
    for(const z of [.052,.026,-.012,-.124,-.136])screw(g,-.038,z,.024,.0034);
    for(const z of [.041,-.126,-.109])screw(g,-.009,z,.024,.003);
    // Heel and butt plate
    g.b(dark,0,-.047,.307,.048,.125,.021,.005,.045);
    g.b(0x161b1b,0,-.047,.318,.044,.119,.005,.002,.045);
    screw(g,-.069,.263,.021);
}
function walnut(g){
    g.profile(0x8a4020,.044,[[.073,.003],[.12,-.001],[.162,.009],[.296,.013],[.299,-.101],[.26,-.091],[.156,-.052],[.125,-.04],[.073,-.045]],.004);
    g.b(0xb96630,0,-.019,-.261,.05,.055,.18,.009);
    g.b(0xa34c20,0,.022,-.265,.041,.034,.154,.01);
    g.b(0xb25c2f,0,.006,-.275,.045,.009,.148,.003);
    for(const s of [-1,1]){
        g.b(0xc56c35,.024*s,-.023,-.262,.009,.022,.156,.004);
        g.b(0x783316,.021*s,-.011,-.261,.009,.006,.156,.002);
        for(let i=0;i<4;i++)g.b(0x35160c,.022*s,.008,-.205-i*.035,.004,.012,.022,.002);
    }
}
function charging(g){
    g.cy(parker,.032,.006,-.063,.005,.026,'x',10);
    g.b(core,.044,.006,-.054,.009,.013,.024,.003,0,.28);
}
function pistol(g){
    grip(g,true);
    g.b(0x4e5453,0,-.026,-.064,.036,.033,.192,.004);
    g.b(black,0,-.009,-.077,.039,.006,.215,.002);
    g.b(parker,0,-.023,-.159,.032,.024,.059,.003);
    g.cy(dark,0,.005,-.175,.012,.037,'z',16);
    g.cy(0xa6a8a6,0,.005,-.193,.009,.003,'z',16);
    g.cy(black,0,.005,-.195,.0065,.002,'z');
    g.b(black,0,-.031,.027,.035,.022,.036,.003,.13);
    g.b(dark,0,-.004,.033,.014,.035,.013,.002,.24);
    g.cy(0x7c8484,0,.008,.039,.0075,.015,'x');
    g.cy(black,0,.008,.039,.004,.016,'x');
    for(let s of [-1,1]){
        g.b(black,.019*s,-.013,-.009,.005,.007,.027,.001);
        g.b(0x939b98,.02*s,-.011,-.008,.003,.002,.022,.001);
    }
    for(let i=0;i<4;i++)g.b(dark,0,-.04,-.105-.011*i,.031,.004,.005);
    screw(g,-.021,-.023,.018,.0035);
}
function slide(g){
    const steel=0x949b9e;
    g.b(steel,0,.007,-.081,.04,.031,.222,.003);
    g.b(0xbfc1bd,0,.019,-.081,.036,.017,.219,.004);
    g.b(0x626867,0,.027,-.081,.025,.003,.217,.001);
    g.b(0x42474a,0,.029,-.081,.013,.002,.212,.001);
    g.b(black,0,.028,-.076,.026,.005,.047,.001);
    g.b(0xa5a6a0,0,.029,-.077,.024,.004,.042,.001);
    g.b(0xd1d4ce,0,.032,-.076,.017,.001,.04);
    for(let s of [-1,1]){
        g.b(0xb2b8b4,.0202*s,.003,-.101,.001,.014,.153);
        g.b(0xd4d6cc,.0202*s,.009,-.086,.001,.001,.177);
        for(let i=0;i<8;i++)g.b(0x4b5051,.0201*s,.006,-.011+i*.0048,.001,.022,.0024,0,-.27);
        g.b(0x252628,.018*s,.016,.012,.006,.009,.019,.001,-.19);
        g.cy(0x363736,.021*s,.018,.02,.006,.005,'x',10);
        g.cy(0x742012,.022*s,.015,-.004,.0025,.001,'x');
        g.b(0x33383a,.011*s,.033,.013,.012,.013,.015,.002);
        g.b(0xc8ceb1,.01*s,.035,.021,.003,.003,.001);
    }
    g.b(0x25272b,0,.032,.013,.029,.006,.012,.001);
    g.b(0x36383a,0,.034,-.172,.005,.011,.009,.001);
    g.b(0xe1984b,0,.035,-.167,.004,.005,.001);
    g.b(0x303238,0,.008,.03,.024,.023,.003,.002);
    g.cy(0x777c7e,0,.008,.032,.008,.004,'z',16);
    g.cy(black,0,.008,.035,.004,.003,'z',8);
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
    if(id==='rifle'){
        const curve=[[-.043,-.101],[-.068,-.105],[-.092,-.112],[-.12,-.123],[-.143,-.136],[-.164,-.151],[-.183,-.169]];
        g.profile(0x30373a,.035,[...curve.map(([y,z])=>[z-.031,y]),...curve.slice().reverse().map(([y,z])=>[z+.031,y-.016])],.002);
        for(let j=0;j<curve.length-1;j++){
            const [y,z]=curve[j],[y2,z2]=curve[j+1], tilt=Math.atan2(z-z2,y-y2),length=Math.hypot(y2-y,z2-z);
            for(const s of [-1,1])for(let k=-1;k<=1;k++){
                g.b(0x1e2224,s*.018,(y+y2)*.5-.008,(z+z2)*.5+k*.012,.003,length+.003,.005,0,tilt);
            }
        }
        g.b(black,0,-.191,-.169,.039,.012,.068,.002,.25);
        return;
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
function keypad(g){
    const digits=[0o26227,0o71747,0o71717,0o55711,0o74717,0o74757,0o71111,0o75757,0o75717,0o50205,0o75557,0o00124];
    for(let k=0;k<12;k++){
        for(let j=0;j<15;j++){
            if((digits[k]>>(14-j))&1)g.b(k===11?0xf0d0a0:0x16191a,
                (k%3-1)*.022+(j%3-1)*.00165,.01-Math.floor(k/3)*.019+(2-Math.floor(j/3))*.00167,
                .0821,.00169,.00171,.0003);
        }
    }
}
export function createWeapon(id){
    if(!gunData[id])id='rifle';
    const root=new T.Group(), gun=gunData[id];
    if(gun.throwable){root.add(built(id,g=>grenade(g,id)));return root;}
    if(id==='c4'){root.add(built(id,pack,textile),built('keypad',keypad));return root;}
    if(id==='shotgun'){
        const part=built('pump',pump);part.name='pump';root.add(part,built(id,shotgun));
        plate(root,'P-12',.0257,-.026,-.119,.041,.01,'#c4bcac');
        return root;
    }
    root.add(built(id,g=>id==='pistol'?pistol(g):id==='knife'?blade(g):rifle(g,id)));
    if(id!=='knife'){
        const mag=built('mag'+id,g=>magazine(g,id));mag.name='mag';root.add(mag);
        if(id==='pistol'){
            const part=built('k9slide',slide,silver);part.name='slide';root.add(part);
            plate(part,'K9  •  09',.0209,.002,-.075,.057,.009,'#272928');
        }else if(id==='rifle'){
            root.add(built('wood',walnut,wood));
            const part=built('arbolt',charging);part.name='slide';root.add(part);
            plate(root,'AR-41',.0262,-.03,-.087,.034,.008,'#b5b4a4');
        }
        else {
            plate(root,gun.label+'   //   FS',gun.width/2+.0006,-.023,-.031,.051,.011);
            if(id!=='carbine')plate(root,'■  40169',.0245,.0002,id==='smg'?-.187:-.183,.05,.009,'#ded0af');
        }
    }
    return root;
}

// First-person cuffs, articulated support hand and trigger hand.
const cloth=0x343735, pad=0x484740, leather=0x222322, skin=0xca9066,almond=0xe5b483, shadowSkin=0x8c5236;
function glove(g,side,left,knife){
    const s=side;
    // Local glove wrist at +Z, fingertips curve over the grip at -Z.
    g.b(leather,s*.019,-.003,0,.047,.078,.077,.016,0,-s*.21);
    g.b(leather,0,-.003,.017,.051,.062,.054,.012);
    g.o(cloth,s*.025,-.003,.006,.027,.043,.048,0,-s*.1);
    g.b(pad,s*.042,0,.009,.01,.046,.041,.004,.03,-s*.19);
    for(let i=-1;i<=1;i++)g.b(black,s*.047,i*.009,.012,.001,.002,.031);
    for(let k=0;k<4;k++){
        const y=.028-k*.018;
        const z=-.028+(k-1)**2*.002, len=(!left&&k===0&&!knife) ? 0.051:.028;
        g.o(leather,.022*s,y,z,.017,.012,len,-.08,s*.11);
        g.o(core,.037*s,y,z+.008,.01,.009,.014);
        if(left||k>0||knife){
            g.o(skin,0,y,z-.016,.027,.011,.012,0,-s*.11);
            g.o(skin,-s*.018,y,z,.011,.01,.021,0,-s*.08);
            g.o(almond,-s*.026,y+.002,z+.008,.003,.006,.008,0,-s*.08);
        }
    }
    // Glove seam ends just below the knuckles.
    g.o(cloth,-s*.01,.027,.015,.016,.015,.036,.38,-s*.47);
    g.o(shadowSkin,-s*.022,.036,-.002,.014,.014,.016,.04,s*.08);
    g.o(skin,-s*.024,.036,-.015,.014,.014,.023,.04,s*.08);
    g.o(almond,-s*.024,.046,-.022,.008,.003,.01,.04,s*.08);
    for(let i=0;i<7;i++)g.b(0x877f69,s*.046,-.019+i*.006,.021,.0017,.003,.002);
}
function firstArm(g,s){
    // Fingerless glove, canvas wrist strap, exposed forearm, rolled-up sleeve.
    g.cy(cloth,0,0,.044,.038,.052,'z',16,.043);
    g.cy(black,0,0,.076,.044,.036,'z',16);
    g.cy(0x413f37,0,0,.085,.045,.008,'z',16);
    g.cy(0x55514c,0,0,.06,.044,.003,'z',16);
    g.b(leather,.027*s,.011,.076,.022,.043,.034,.005);
    if(s===-1){
        g.b(0x13181a,-.035,.016,.078,.023,.043,.046,.007,0,0,-.32);
        g.b(parker,-.044,.019,.078,.01,.032,.035,.004,0,0,-.32);
        g.b(0x475f55,-.049,.02,.078,.003,.026,.028,.002,0,0,-.32);
        for(let k=0;k<4;k++)g.b(0xa5b8a2,-.051,.021,.069+k*.006,.001,.009,.003,.0003,0,0,-.32);
    }
    g.cy(0x343430,0,0,.227,.064,.027,'z',16,.059);
    g.cy(0x565348,0,0,.254,.07,.037,'z',16,.066);
    g.cy(0x666458,0,0,.241,.067,.011,'z',16,.065);
    g.cy(0x47453b,0,0,.344,.084,.159,'z',14,.064);
    for(let i=0;i<3;i++)g.o(i%2?0x4c5049:0x575a50,0,0,.274+.041*i,.072,.074,.041,i%2 ? .21:-.24,s*.06);
}
function bareArm(g){
    // Sleeves stop at the forearm. Blend the watch's shadow onto the wrist.
    const section=new T.CylinderGeometry(.06,.042,.13,18,12);
    const p=section.attributes.position;
    for(let i=0;i<p.count;i++){
        const t=(p.getY(i)+.065)/.13;
        p.setX(i,p.getX(i)*(.94+.068*sin(t*PI)));
        p.setZ(i,p.getZ(i)*(.96+.091*sin(t*PI)));
    }
    section.computeVertexNormals();
    g.put(section,0xbd7e55,0,0,.156,PI/2);
    for(let i=2;i<g.p.length;i+=3){
        const z=g.p[i], gain=.49+.51*smooth(.09,.127,z)-.29*smooth(.185,.22,z);
        g.c[i-2]*=gain;g.c[i-1]*=gain;g.c[i]*=gain;
    }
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
    flash.visible=s>0&&id!=='knife'&&gunData[id].muzzle!==0;
    if(!flash.visible)return;
    const r=(id==='carbine' ? 0.07:id==='shotgun' ? 0.46:id==='sniper' ? 0.55:id==='pistol' ? 0.18:.3)*(.55+Math.random()*.55);
    flash.scale.setScalar(r);flash.material.opacity=clamp(s*2);flash.material.rotation=Math.random()*PI;
    flash.position.set(0,0,gunData[id].muzzle-.048);
}
function smooth(a,b,t){
    const x=clamp((t-a)/(b-a));return x*x*(3-2*x);
}
export function createViewModel(){
    const root=new T.Group(), pivot=add(root,0,0,0), left=add(pivot,0,0,0), right=add(pivot,0,0,0),
        flash=makeFlash(), light=new T.PointLight(0xffaa58,0,1.4);
    // Loose round for the P-12 reload and the objective's progress display.
    const shell=built('looseShell',g=>{
        g.cy(0xc34126,0,0,0,.012,.055,'z',12);
        g.cy(0xd4ab58,0,0,.024,.0127,.014,'z',12);
        g.cy(0x76532c,0,0,.032,.004,.003,'z',8);
    });
    const bar=built('packProgress',g=>g.b(0x162717,.032,0,0,.064,.004,.002));
    shell.visible=bar.visible=false;
    bar.position.set(-.031,.031,.08);
    pivot.add(flash,light,shell,bar);
    for(const [arm,s] of [[left,-1],[right,1]]){
        arm.add(built('hand'+s,g=>glove(g,s,s===-1,false),textile));
        arm.add(built('arm'+s,g=>firstArm(g,s),textile),built('bareArm',bareArm,forearm));
    }
    const weapons={};
    let last='',gun,mag,bolt,pumpPart,pumpTime=0,tossTime=0,ads=0,walk=0,step=0,jump=0,dx=0,dy=0,draw=0,prior=0,slash=0;
    root.userData.update=({time=0,dt=.016,weapon,speed=0,progress=0,flash:f=0,reload=-1,aim=false,swayX=0,swayY=0,grounded=true})=>{
        const id=gunData[weapon]?weapon:'rifle', spec=gunData[id], knife=id==='knife', pistol=id==='pistol';
        if(last!==id){
            if(gun)pivot.remove(gun);
            gun=weapons[id]??(weapons[id]=createWeapon(id));pivot.add(gun);mag=gun.getObjectByName('mag');bolt=gun.getObjectByName('slide');
            pumpPart=gun.getObjectByName('pump');pumpTime=tossTime=0;
            draw=last ? 0.18:0;last=id;prior=slash=ads=0;
        }
        if(knife&&f>prior+.1)slash=.36;
        if(id==='shotgun'&&f>prior+.1)pumpTime=.59;
        if(spec.throwable&&f>prior+.1)tossTime=.43;
        prior=f;
        const d=min(.06,dt), a=1-Math.exp(-d*15);
        pumpTime=max(0,pumpTime-d);tossTime=max(0,tossTime-d);
        const rack=.084*(smooth(.07,.21,.59-pumpTime)-smooth(.285,.455,.59-pumpTime));
        if(pumpPart)pumpPart.position.z=rack;
        step+=d*clamp(speed,0,6)*2.9;
        walk+=a*(clamp(speed/5)-walk);jump+=a*((grounded?0:1)-jump);
        dx+=a*(clamp(swayX,-24,24)*.00048-dx);dy+=a*(clamp(swayY,-24,24)*.00044-dy);
        ads+=a*((aim&&id==='sniper'&&reload<0?1:0)-ads);draw=max(0,draw-d);slash=max(0,slash-d);
        const walking=walk*(1-ads*.8), bx=sin(step)*.011*walking+sin(time*2.05)*.0018,
            by=cos(step*2)*.009*walking+sin(time*2.45)*.0023-.025*jump,
            pull=smooth(.07,.28,reload)-smooth(.64,.92,reload),
            reach=smooth(.05,.29,reload)-smooth(.68,.98,reload),
            slot=id==='shotgun'?reach*(.44+.44*cos(12*PI*reload)):
                smooth(.31,.48,reload)-smooth(.56,.72,reload),
            reloadWiggle=sin((reload-.22)*10)*pull,
            swipe=sin(slash/.36*PI), bladeArc=sin(slash/.36*2*PI)*swipe,
            recoil=knife?0:f*f, tilt=draw/.18;
        shell.visible=id==='shotgun'&&reload>.2&&reload<.78;
        bar.visible=id==='c4'&&progress>.02;
        if(bar.visible)bar.scale.x=clamp(progress/.88);
        if(spec.throwable||id==='c4'){
            flash.visible=false;light.intensity=0;
            const t=1-tossTime/.43, reach=sin(PI*t),wind=sin(2*PI*t);
            if(id==='c4'){
                const typing=smooth(0,.11,progress)-smooth(.78,.91,progress);
                const lower=smooth(.87,1,progress), tap=typing*sin(progress*PI*22);
                move(pivot,.015+bx-dx-.035*typing,-.147+by+dy-.2*tilt+.013*typing-.31*lower,
                    -.447-.097*lower,-.38-.36*tilt-.43*lower,.103,-.092+typing*.09);
                move(right,.12-typing*(.076+.02*cos(progress*PI*6)),
                    -.036+.019*typing*sin(progress*PI*11),.029+.076*typing+.011*tap,.616,.448,-.19);
                move(left,-.119,-.041,.023,.63,-.541,.174);
                right.children[0].rotation.set(-.42+.28*typing,-.52+.28*typing,.09);
                left.children[0].rotation.set(-.38,.49,-.12);
                left.children[1].rotation.z=-.647;
                gun.visible=true;
            }else{
                move(pivot,.151+bx-dx-.132*reach,-.135+by+dy-.2*tilt+.172*reach,-.37-.16*reach+.098*wind,
                   -.136-.62*tilt+.9*wind,.283+.41*reach,-.14+.25*reach);
                move(right,.015,-.019,.024,.61,.411,-.21);
                move(left,-.328,-.058,-.194,.41,-.36,.013);
                right.children[0].rotation.set(-.41,-.17,-.075);
                left.children[0].rotation.set(-.07,.16,.05);
                left.children[1].rotation.z=-.58;
                gun.visible=t<.33||t>.88;
            }
            return;
        }
        const x=pistol ? 0.175:knife ? 0.204:.162, y=pistol?-.111:knife?-.168:id==='sniper'?-.171:id==='carbine'?-.151:-.135,
            z=pistol?-.362:knife?-.367:id==='sniper'?-.303:-.277;
        move(pivot,
            mix(x,0,ads)+bx-dx-.047*pull-.21*swipe,
            mix(y,pistol?-.036:id==='rifle'?-.062:-.069,ads)+by+dy+.055*pull-reloadWiggle*.016-.159*tilt+.085*swipe,
            z+.033*recoil+.026*pull+(id==='rifle'?-.088:.058)*ads-.12*swipe,
            mix(knife ? 0.68:.038,0,ads)+.015*walking*sin(step)+recoil*(pistol ? 0.223:id==='shotgun' ? 0.189:.089)-.43*tilt+.168*pull+.16*bladeArc,
            mix(knife ? 0.72:pistol ? 0.304:id==='sniper' ? 0.158:.203,0,ads)+.017*walking*cos(step)+.226*pull-.9*bladeArc-recoil*.02,
            mix(knife?-.55:-.109,0,ads)+dx*3+.021*walking*sin(step)-.384*pull+.45*tilt+1.1*swipe);
        if(bolt){
            const cycle=sin(PI*clamp((1-f)*2.04)), rack=smooth(.69,.77,reload)-smooth(.77,.85,reload);
            bolt.position.z=(pistol ? 0.035:.066)*(cycle+rack);
        }
        if(mag)mag.position.set(0,-slot*.225,slot*.025);
        if(knife){
            move(right,0,0,0,-.12,0,0);
            move(left,-.232,-.187,-.411,.51,-.48,-.14);
            left.children[0].rotation.set(-.16,.11,.08);
            right.children[0].rotation.set(-.03,.04,.09);
        }else{
            move(right,.008,-.077,.014,.5,.54,-.18);
            right.children[0].rotation.set(-.29,-.47,.16);
            const pump=id==='shotgun', support=pistol?-.029:spec.hand+rack;
            move(left,
                mix(pistol?-.029:-.004,pump?-.015:-.036,reach),
                mix(pistol?-.086:pump?-.063:-.036,pistol?-.125:pump?-.089:-.138,reach)-slot*.225,
                mix(support,pistol ? 0.021:-.102,reach)+slot*.025,
                .47+.19*reach,-.49-.35*reach,pistol ? 0.24:1.06-.88*reach);
            if(shell.visible){
                move(shell,left.position.x+.01,left.position.y+.035,left.position.z-.023,slot*.61);
                shell.visible=slot>.006;
            }
            left.children[0].rotation.set(-.31,.33,-.12);
        }
        left.children[1].rotation.z=knife||pistol?0:-1.53+1.3*reach;
        flame(flash,id,f);light.position.set(-.04,.06,spec.muzzle+.065);light.intensity=flash.visible ? 0.26*f:0;
    };
    return root;
}

const kits={
    atk:{cloth:0xc19a6d,pants:0xa7926d,armor:0x504735,rig:0x3e392f,marker:0xba5426,glass:0x985524,cap:0x393730},
    def:{cloth:0x354763,pants:0x32425a,armor:0x1c2433,rig:0x28303b,marker:0x527299,glass:0x26547a,cap:0x243040}
};
function torso(g,k){
    g.o(k.pants,0,.013,0,.207,.153,.138);
    g.b(k.cloth,0,.347,-.013,.426,.39,.249,.078,.075);
    g.o(k.rig,0,.498,-.007,.219,.082,.136,-.016);
    g.b(k.cloth,0,.161,-.002,.383,.22,.256,.056);
    for(let i=0;i<3;i++)g.o(i===1?k.cloth:k.pants,0,.131+.027*i,-.001,.206,.046,.139,0,0,(i-1)*.046);
    g.o(k.cloth,0,.205,-.01,.205,.106,.126);
    g.b(0x241f1c,0,.094,0,.422,.071,.297,.022);
    g.b(black,0,.094,0,.425,.043,.299,.018);
    g.b(light,0,.097,-.153,.104,.063,.011,.004);
    g.b(black,0,.097,-.16,.077,.031,.005);
    for(let side of [-1,1]){
        g.b(k.rig,.17*side,.092,-.113,.059,.088,.078,.007);
        g.b(k.armor,.17*side,.112,-.148,.061,.042,.026,.006);
    }
    g.b(k.armor,0,.348,-.012,.411,.384,.317,.046,.068);
    g.b(k.rig,0,.351,.136,.333,.328,.086,.029,.074);
    if(k===kits.atk){
        // Waxed canvas rucksack held closed with buckled straps.
        g.b(k.armor,0,.328,.18,.301,.346,.131,.039,.08);
        g.b(0x6e5f47,0,.409,.231,.308,.144,.063,.024,.13);
        g.b(k.rig,0,.222,.239,.264,.106,.05,.011);
        g.b(k.armor,0,.249,.264,.265,.056,.021,.008);
        for(let j of [-1,1]){
            g.b(0x352d25,.104*j,.371,.259,.029,.241,.02,.004,.1);
            g.b(0x887a62,.104*j,.335,.267,.045,.043,.017,.003);
            g.b(0x282823,.104*j,.339,.274,.031,.023,.009,.002);
            g.b(k.rig,.164*j,.32,.191,.055,.146,.102,.018);
        }
    }else{
        g.b(0x151919,0,.412,.183,.279,.113,.025,.006);
        for(let i=0;i<3;i++){
            g.b(0x121820,0,.219+i*.049,.183,.281,.024,.014);
            for(let j=-2;j<=2;j++)g.b(0x323a44,j*.056,.219+i*.049,.19,.046,.022,.008);
        }
        // Back-patch lettering, painted directly in the gear batch.
        const letters=[
            '1100'+'1110'+'1110'+'1110'+'1110'+'0100',
            '1010'+'1000'+'1000'+'1000'+'1000'+'1010',
            '1010'+'1100'+'1100'+'1100'+'1110'+'1110',
            '1010'+'1000'+'1000'+'1000'+'0010'+'1010',
            '1100'+'1110'+'1000'+'1110'+'1110'+'1010'
        ];
        for(let i=0;i<5;i++)for(let j=0;j<24;j++)if(letters[i][j]==='1')g.b(0xc6c6b2,(j-11.5)*.0095,.437-i*.012,.199,.0096,.0121,.002);
    }
    g.b(k.rig,0,.399,-.17,.229,.165,.037,.012,.09);
    g.b(0x171a1c,0,.444,-.194,.14,.043,.012);
    g.b(0x868278,0,.444,-.201,.107,.015,.003);
    g.b(0x292522,.018,.444,-.204,.008,.024,.002);
    for(let s of [-1,1]){
        g.b(k.rig,.13*s,.442,-.036,.065,.246,.304,.02,0,0,-.14*s);
        g.b(k.armor,.119*s,.42,-.194,.074,.05,.024,.004);
        g.b(k.rig,.207*s,.108,0,.087,.106,.132,.011);
        g.b(k.armor,.247*s,.133,.002,.02,.051,.128,.008);
        g.b(black,.23*s,.116,.004,.038,.025,.14);
        g.b(k.rig,.123*s,.085,.141,.095,.099,.043,.005);
        g.b(k.armor,.123*s,.108,.165,.095,.043,.018,.004);
        g.b(black,.123*s,.074,.168,.026,.028,.008);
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
    // Woven balaclava. The two kits use distinct silhouettes at range.
    g.o(0x252728,0,.001,-.003,.123,.169,.146);
    g.o(0x1b1d1d,0,-.068,-.059,.106,.109,.085,.12);
    g.cy(0x232424,0,-.146,.011,.096,.081);
    if(def){
        g.o(k.cap,0,.09,.009,.148,.109,.167);
        g.b(k.cap,0,.091,-.001,.283,.077,.341,.029);
        g.b(k.armor,0,.063,-.142,.249,.02,.077,.009);
        g.b(k.armor,0,.071,.148,.221,.037,.044,.008);
        for(let s of [-1,1]){
            g.b(k.rig,.129*s,.077,.035,.037,.114,.195,.016,.07);
            g.b(k.armor,.138*s,.061,.016,.025,.031,.201,.009);
            g.cy(0x696a65,.151*s,.061,-.023,.008,.006,'x',8);
            g.b(0x191b1e,.112*s,.013,.003,.05,.098,.094,.019);
            g.b(k.armor,.136*s,.012,.006,.027,.081,.061,.01);
            g.b(0x1b1e1f,.114*s,.007,-.064,.028,.032,.119,.007,.19);
        }
        g.o(0x282b2e,0,-.029,-.105,.108,.124,.088);
        for(let s of [-1,1]){
            g.o(0x13171a,.06*s,.009,-.143,.063,.066,.057);
            g.cy(0x4b4b47,.058*s,.016,-.178,.052,.036,'z',16);
            g.cy(0x12191e,.058*s,.016,-.192,.047,.018,'z',16);
            g.cy(0x2c4651,.058*s,.016,-.202,.039,.004,'z',16);
            g.cy(0x172733,.058*s,.011,-.205,.033,.002,'z',16);
            g.o(0x6f969d,.058*s,.032,-.207,.029,.011,.002,0,0,.28);
            g.o(0xa0b3ab,.071*s,.033,-.209,.007,.006,.002);
        }
        g.cy(k.armor,0,-.073,-.183,.057,.062,'z',16);
        g.cy(0x666560,0,-.073,-.213,.05,.012,'z',16);
        g.cy(black,0,-.073,-.224,.044,.019,'z',16);
        for(let i=-2;i<=2;i++)g.b(core,0,-.073-i*.013,-.234,.075-abs(i)*.008,.007,.004);
        g.cy(0x292e2b,-.077,-.086,-.115,.064,.103,'x',14);
        g.cy(0x414740,-.12,-.086,-.115,.068,.063,'x',14);
        g.cy(black,-.151,-.086,-.115,.061,.012,'x',14);
        for(let j=-2;j<=2;j++)g.b(parker,-.158,-.086+j*.017,-.115,.006,.009,.088);
    }else{
        g.o(0x131617,0,.009,-.102,.111,.061,.047);
        g.o(0x191c1c,0,.039,-.067,.124,.083,.084);
        for(let s of [-1,1]){
            g.o(0x936548,.044*s,.011,-.139,.045,.016,.014,0,-s*.16);
            g.o(0x1c1917,.044*s,.022,-.146,.044,.008,.009,0,-s*.125,.069*s);
            g.o(0x211915,.045*s,.009,-.151,.026,.007,.006);
            g.o(0xcbb6a0,.045*s,.008,-.155,.019,.004,.003);
            g.o(black,.043*s,.007,-.158,.007,.006,.002);
            g.o(0x121617,.107*s,-.001,.001,.017,.042,.03);
        }
        g.o(0x232524,0,-.029,-.123,.037,.049,.043,-.13);
        g.o(0x242424,0,-.039,-.094,.107,.044,.057);
        g.o(0x242424,0,.054,-.104,.107,.032,.049);
        g.o(0x30302c,0,-.076,-.089,.096,.079,.074);
        g.o(0x1a1c1c,0,-.079,-.162,.031,.007,.003);
        g.o(0x4b3930,0,-.078,-.164,.024,.005,.002);
        for(let i=0;i<3;i++)g.o(0x282a29,0,-.123-i*.019,.002,.104+i*.008,.04,.107+i*.007,.08+(i-1)*.16);
        g.o(k.cap,0,-.179,.001,.137,.047,.149,.02);
        g.o(0x272b28,0,-.163,-.025,.126,.054,.145,.18);
        g.o(0x242729,0,.111,.013,.121,.072,.136);
    }
}
function limb(g,k,bicep,side){
    if(bicep){
        g.o(k.cloth,0,-.085,0,.1,.154,.098);
        g.cy(k.cloth,0,-.16,0,.09,.237,'y',10,.076);
        g.o(k.cloth,0,-.216,0,.088,.077,.09);
        g.cy(k.marker,0,-.128,0,.099,.045,'y',14);
        g.b(k.rig,.088*side,-.127,0,.028,.091,.083,.008);
        g.b(k.marker,.104*side,-.127,0,.007,.049,.058);
        g.b(0xc0af8c,.108*side,-.117,0,.003,.006,.042);
        g.cy(k.cloth,0,-.201,0,.093,.04,'y',10,.081);
        g.cy(k.pants,0,-.239,0,.087,.037);
    }else{
        g.o(k.pants,0,0,0,.087,.09,.089);
        g.cy(k.cloth,0,-.121,0,.082,.212,'y',10,.057);
        g.cy(k.armor,0,-.191,0,.072,.105,'y',10,.065);
        for(let j=0;j<3;j++)g.o(k.cloth,0,-.057-j*.04,0,.089-j*.004,.057,.087-j*.004,(j%2-.5)*.52);
        g.cy(black,0,-.215,0,.072,.031);
        g.b(leather,0,-.274,0,.11,.118,.1,.035);
        for(let i=0;i<4;i++)g.o(dark,(i-1.5)*.023,-.305,-.03,.014,.041,.024);
    }
}
function thigh(g,k,s){
    g.cy(k.pants,0,-.217,0,.11,.405,'y',10,.079);
    g.o(k.pants,0,-.281,0,.105,.131,.107);
    g.cy(k.rig,0,-.197,0,.114,.051,'y',10);
    g.b(k.armor,s*.111,-.195,0,.068,.172,.132,.011);
    for(let j=0;j<3;j++)g.o(k.pants,0,-.275-j*.026,0,.106-j*.002,.047,.11-j*.003,(j%2-.5)*.54,.02,j%2===0 ? 0.07:-.1);
    g.b(k.rig,s*.143,-.221,0,.013,.092,.111,.006);
    g.b(k.armor,s*.143,-.225,0,.015,.091,.017);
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
    g.b(leather,0,.003,-.032,.148,.139,.229,.04);
    for(let i=0;i<4;i++)g.b(0x484840,0,.074-i*.009,-.069-i*.017,.094,.008,.01,0,.1,(i%2-.5)*.29);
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
        if(gunData[id].throwable){grenade(g,id);return}
        if(id==='c4'){pack(g);return}
        if(id==='knife'){blade(g);return}
        if(id==='pistol'){pistol(g);slide(g);return}
        const z=gunData[id].muzzle,width=gunData[id].width;
        g.b(core,0,-.013,-.042,width,.075,.214,.005);
        g.b(id==='rifle'?0xae572a:parker,0,0,-.237,.05,.061,.194,.006);
        g.b(dark,0,-.065,.008,.033,.12,.05,.004,-.22);
        g.b(id==='rifle'?0x89401d:dark,0,-.014,.155,.04,.061,.205,.006);
        g.cy(dark,0,0,(z-.18)*.5,.014,-z-.18,'z');
        if(id==='shotgun'){
            g.cy(parker,0,-.029,-.398,.016,.434,'z');
            g.cy(core,0,-.031,-.312,.036,.142,'z');
            g.b(dark,0,.024,-.394,.011,.017,.58);
            g.b(0xca4727,0,.031,-.673,.005,.008,.014);return;
        }
        g.cy(core,0,0,z+.042,.022,.09,'z');magazine(g,id);
        if(id==='carbine'){
            g.cy(core,0,0,-.554,.025,.152,'z');
            g.b(core,0,.068,-.049,.02,.017,.175);
            for(const z of [-.118,.02])g.b(parker,0,.043,z,.024,.052,.028);
            g.b(black,0,.036,-.354,.013,.081,.022,.003,.29);
            return;
        }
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
    neck.scale.set(.91,.92,.91);upperBody.scale.set(.98,1,.93);upperBody.rotation.x=-.066;
    const limbs=[-1,1].map(s=>{
        const upper=built(team+'upper'+s,g=>limb(g,k,true,s),textile),
              lower=built(team+'lower',g=>limb(g,k,false,s),textile),
              leg=built(team+'thigh'+s,g=>thigh(g,k,s),team==='atk'?field:textile),
              calf=built(team+'shin',g=>shin(g,k),team==='atk'?field:textile),boot=built('boot',boots,textile);
        hips.add(upper,lower,leg);leg.add(calf);calf.add(boot);
        leg.position.set(s*.112,0,.003);calf.position.y=boot.position.y=-.427;
        return {s,sh:vec(.223*s,.479,-.012),upper,lower,leg,calf,boot};
    });
    let phase=0,walk=0,duck=0,drop=0,last='',gun,prior=0,toss=0,pumpTime=0;
    const guns={};
    root.userData.update=({time=0,dt=.016,weapon,speed=0,crouch=false,pitch=0,flash:f=0,dead=false})=>{
        const id=gunData[weapon]?weapon:'rifle', knife=id==='knife', pistol=id==='pistol';
        if(id!==last){
            if(gun)weaponPivot.remove(gun);
            gun=guns[id]??(guns[id]=weaponAtDistance(id));weaponPivot.add(gun);last=id;
        }
        if(gunData[id].throwable&&f>prior+.1)toss=.43;
        if(id==='shotgun'&&f>prior+.1)pumpTime=.59;
        prior=f;
        const d=min(.075,dt),a=1-Math.exp(-d*16);
        toss=max(0,toss-d);pumpTime=max(0,pumpTime-d);
        phase+=speed*d*3.62;
        walk+=a*((dead?0:clamp(speed/4.5))-walk);
        duck+=(1-Math.exp(-d*28))*((crouch?1:0)-duck);
        drop=dead?min(1,drop+d*2.5):0;
        const dying=smooth(0,1,drop), h=.892-.504*duck-.049*walk+.024*walk*cos(phase*2)+.003*sin(time*2);
        fall.position.y=dying*.178;fall.rotation.x=dying*1.57;fall.rotation.z=dying*.14;
        hips.position.y=h;hips.rotation.y=.07*walk*sin(phase);
        move(neck,-.007,.725,-.087+.012*duck,clamp(pitch,-.75,.76),-.04,.052);
        const swing=knife?sin(f*PI):0;
        gun.visible=!dead;
        move(weaponPivot,.085,.517+.012*walk*cos(phase*2),-.068,
           clamp(pitch,-1.15,1.19)+f*.069,knife?-.32+swing*.94:0,knife?-.52:.015);
        move(gun,0,knife?-.066:.045,(knife?-.417:pistol?-.43:-.214)+f*.029,knife ? 0.59:0);
        const carryBomb=id==='c4',throwable=gunData[id].throwable;
        if(carryBomb){
            move(weaponPivot,.012,.39,-.091,clamp(pitch,-.5,.5));
            move(gun,0,-.019,-.31,-.53);
        }else if(throwable){
            const t=1-toss/.43;
            move(weaponPivot,.199,.456,-.121,clamp(pitch,-.65,.65)+sin(PI*t)*1.25);
            move(gun,.012,-.053,-.336,.06,-.14,-.24);
            gun.visible=!dead&&(t<.33||t>.88);
        }
        flame(flash,id,dead?0:f);
        if(flash.visible)flash.position.add(gun.position);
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
            if(carryBomb)wrist.set(s*.131,-.024,.008);
            else if(throwable)wrist.set(s===1 ? 0.011:-.371,s===1?-.025:-.132,.044);
            else if(s===1)wrist.set(0,knife?0:-.069,.009);
            else if(knife)wrist.set(-.344,-.229,-.248);
            else wrist.set(-.023,pistol?-.081:-.047,gunData[id].hand);
            if(id==='shotgun'&&s<0)wrist.z+=.084*(smooth(.07,.21,.59-pumpTime)-smooth(.285,.455,.59-pumpTime));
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

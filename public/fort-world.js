// Fortaleza do Sol. The whole scene is generated from its collision plan.
// Static geometry receives a single baked directional shadow map, independent
// of renderer.shadowMap, with material noise and contact darkening below.
import * as T from './vendor/three.module.min.js'
const {sin,cos,PI,max,min,ceil,floor,abs,hypot}=Math
const TAU=2*PI
function context(w=512,h=w){
  const can=document.createElement('canvas')
  can.width=w;can.height=h
  return can.getContext('2d',{willReadFrequently:true})
}
function tex(c){
  const t=new T.CanvasTexture(c.canvas)
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=4
  t.wrapS=t.wrapT=T.RepeatWrapping
  return t
}
function fill(c,k,...p){c.fillStyle=k;c.fillRect(...p)}
function path(c,k,t,...p){
  c.beginPath()
  for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
  c.lineWidth=t;c.strokeStyle=k;c.stroke()
}
function speckle(c,r,strength,eraser=0){
  const {width:w,height:h}=c.canvas,img=c.getImageData(0,0,w,h),b=img.data
  for(let i=0;i<b.length;i+=4){
    const v=(r()+r()-1)*strength
    b[i]+=v;b[i+1]+=v;b[i+2]+=v
    if(eraser&&r()<eraser)b[i+3]=0
  }
  c.putImageData(img,0,0)
}
function surface(id,r){
  const c=context()
  fill(c,'#f3eee4',0,0,512,512)
  if(id==='stone'||id==='paver'){
    const row=id==='stone'?64:80
    for(let j=0;j<512;j+=64)for(let i=-190+r()*150;i<512;){
      const d=67+floor(r()*row*1.65)
      fill(c,'#664e3b',i,j,d,64)
      fill(c,'#97765a',i+1,j+2,d-2,61)
      fill(c,'#ffffee',i+2,j+2,d-2,61)
      fill(c,'#f4ede2',i+3,j+4,d-5,58)
      c.globalAlpha=r()*.2
      fill(c,r()>.25?'#563825':'#f18953',i+2,j+4,d-4,59)
      c.globalAlpha=1
      for(let k=0;k<95;k++){
        const u=i+r()*d,v=j+r()*3+(k%2?59:0)
        fill(c,r()>.47?'#66402865':'#fff7db77',u,v,r()*4,r()*4)
      }
      if(r()>.7){
        const u=i+d*r()
        path(c,'#65412871',1.7,u,j+2,u+4,j+12,u-4,j+28,u+5,j+37)
      }
      i+=d
    }
  }else if(id==='wood'){
    for(let i=0;i<512;i+=64){
      fill(c,'#180d08',i,0,64,512)
      fill(c,'#d4ae87',i+2,0,60,512)
      fill(c,'#fff2cc',i+3,0,2,512)
      for(let k=0;k<420;k++){
        const x=i+2+r()*60,y=r()*512
        fill(c,r()>.33?'#3f1f0c21':'#fff5db26',x,y,r()*2,r()*105)
      }
      for(const y of [28,485]){
        fill(c,'#351e13',i+30,y,7,7)
        fill(c,'#fff1cb',i+30,y+5,7,2)
      }
    }
  }else if(id==='tile'){
    fill(c,'#0a4e51',0,0,512,512)
    for(let y=0;y<=512;y+=128)for(let x=0;x<=512;x+=128){
      for(let k=0;k<2;k++){
        c.save();c.translate(x,y);c.rotate(k*PI/4)
        c.lineWidth=6;c.strokeStyle='#e4d29d';c.strokeRect(-39,-39,78,78)
        fill(c,'#34968b',-21,-21,42,42)
        c.restore()
      }
    }
  }else if(id==='leaf'){
    c.clearRect(0,0,512,512)
    path(c,'#9d9f53',6,256,0,256,512)
    for(let s of [-1,1])for(let y=8;y<507;y+=6+r()*8){
      const x=256+s*(135+50*r())*Math.pow(sin(PI*y/512),.63)
      path(c,r()>.55?'#85943d':'#647c31',7,256,y,x,y-37-r()*55)
    }
    return tex(c)
  }
  if(id!=='tile'){
    for(let size of [96,36,16,6]){
      for(let i=0;i<116000/size;i++){
        const x=r()*512,y=r()*512
        c.fillStyle=r()>.6?'#faf7ed21':'#6f4f390c'
        c.beginPath();c.ellipse(x,y,r()*size*.66,r()*size*.3,r()*2,0,TAU);c.fill()
      }
    }
    for(let i=0;i<4900;i++){
      const x=r()*512,y=r()*512
      fill(c,'#70503850',x,y,r()*5,r()*3)
      fill(c,'#fffadc70',x,y+2,r()*4,1)
    }
  }
  speckle(c,r,id==='plaster'?52:36)
  return tex(c)
}
function graffiti(text,r){
  const c=context()
  c.lineCap='round';c.lineJoin='round'
  const col=text.startsWith('A')?'#ad3119':'#204457'
  const dir=text.endsWith('>')?1:-1
  c.translate(256,256);c.rotate((r()-.5)*.19)
  c.translate(text.length===1?0:-dir*82,0)
  if(text[0]==='A'){
    path(c,col,44,-108,137,-7,-139,16,-128,105,127)
    path(c,col,33,-99,29,100,19)
  }else{
    path(c,col,41,-79,-123,-91,137)
    c.beginPath();c.moveTo(-84,-116)
    c.bezierCurveTo(138,-185,132,-5,-71,-5)
    c.bezierCurveTo(159,-58,137,161,-93,124)
    c.strokeStyle=col;c.lineWidth=43;c.stroke()
  }
  if(text.length>1){
    c.scale(dir,1)
    path(c,col,30,141,1,302,-7,244,-55)
    path(c,col,30,298,-8,236,54)
  }
  for(let i=0;i<2300;i++){
    const x=(r()-.5)*280,y=(r()-.5)*286
    fill(c,col+'88',x,y,r()*6,r()*5)
  }
  for(let i=0;i<11;i++)fill(c,col+'af',-91+r()*15,118,r()*4,r()*90)
  speckle(c,r,44,.075)
  return tex(c)
}
function sky(scene,r){
  const c=context(2048,1024)
  const g=c.createLinearGradient(0,0,0,520)
  for(const [p,k] of [[0,'#154889'],[.53,'#387ab8'],[.83,'#84b8e2'],[.96,'#efdac1'],[1,'#ffdfa8']])g.addColorStop(p,k)
  fill(c,g,0,0,2048,1024)
  for(let i=0;i<75;i++){
    const x=r()*2048,y=262+r()*214
    for(let j=0;j<36;j++){
      const w=r()*53+5
      c.save();c.translate(x+r()*240,y+r()*10);c.scale(1,.1+r()*.36)
      const g=c.createRadialGradient(0,0,0,0,0,w)
      g.addColorStop(0,'#fffef037');g.addColorStop(1,'#fffef000')
      fill(c,g,-w,-w,w*2,w*2);c.restore()
    }
  }
  const can=context(2048,1024)
  can.drawImage(c.canvas,0,0)
  for(let i=0;i<2048;i++){
    const d=sin(i*.013)*4+sin(i*.034)*3+sin(i*.083)*1.9+sin(i*.17)*.8+sin(i*.38)*.4
    can.drawImage(c.canvas,i,150,1,340,i,150+d,1,340)
  }
  const globe=new T.Mesh(new T.SphereGeometry(85,48,28),new T.MeshBasicMaterial({side:T.BackSide,fog:false,depthWrite:false,map:tex(can)}))
  globe.renderOrder=-4;globe.frustumCulled=false
  globe.onBeforeRender=(_,scene,cam)=>globe.matrixWorld.makeScale(cam.far/100,cam.far/100,cam.far/100).setPosition(cam.position)
  scene.add(globe)
}
// Rasterize the highest world Y along each sun ray, using the actual facade
// and roof silhouettes. A small bias keeps the map independent of camera depth.
function bake(groups){
  const N=1792,k=N/92
  const depth=new Uint8Array(N*N)
  for(const [tag,b] of groups){
    if(tag==='floor'||tag==='leaf'||tag.startsWith('graffiti'))continue
    const p=b.pos
    for(let i=0;i<p.length;i+=9){
      const a=p[i+1],b=p[i+4],c=p[i+7]
      const x=(p[i]+a*.69+46)*k,z=(p[i+2]-a*.48+46)*k
      const X=(p[i+3]+b*.69+46)*k,Z=(p[i+5]-b*.48+46)*k
      const u=(p[i+6]+c*.69+46)*k,v=(p[i+8]-c*.48+46)*k
      const det=(Z-v)*(x-u)+(u-X)*(z-v)
      if(abs(det)<.25)continue
      const x0=max(0,ceil(min(x,X,u))),x1=min(N-1,floor(max(x,X,u)))
      const z0=max(0,ceil(min(z,Z,v))),z1=min(N-1,floor(max(z,Z,v)))
      const ax=(Z-v)/det,az=(u-X)/det,bx=(v-z)/det,bz=(x-u)/det
      for(let j=z0;j<=z1;j++){
        let A=(x0-u)*ax+(j-v)*az,B=(x0-u)*bx+(j-v)*bz
        for(let n=x0;n<=x1;n++,A+=ax,B+=bx){
          if(A<0||B<0||A+B>1)continue
          const H=(a*A+b*B+c*(1-A-B))*10
          depth[n+N*j]=min(255,max(H,depth[n+N*j]))
        }
      }
    }
  }
  const t=new T.DataTexture(depth,N,N,T.RedFormat)
  t.needsUpdate=true;return t
}

const vertexShader=`
varying vec3 vP,vN,vC;
varying vec2 vUv;
void main(){
  vP=position;vC=color;vN=normal;vUv=uv;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
}`
const fragmentShader=`
uniform sampler2D albedo,depthMap,contact;
uniform float ground;
varying vec3 vP,vN,vC;
varying vec2 vUv;
float check(vec2 coord){
  return step(texture2D(depthMap,coord).r*25.5,vP.y+.135);
}
void main(){
  vec4 col=texture2D(albedo,vUv);
  if(col.a<.41)discard;
  vec2 sh=(vP.xz+vP.y*vec2(.69,-.48)+46.)/92.*1792.;
  vec2 dir=fract(sh);
  vec2 uv=(floor(sh)+.5)/1792.;
  vec2 px=vec2(1./1792.,0.);
  float l=mix(mix(check(uv),check(uv+px.xy),dir.x),mix(check(uv+px.yx),check(uv+px.yy),dir.x),dir.y);
  if(max(abs(vP.x),abs(vP.z))>34.)l=1.;
  float diffuse=max(0.,dot(normalize(vN),normalize(vec3(-.69,1.,.48))));
  float f=smoothstep(0.,1.5,vP.y);
  vec3 m=vec3(.388,.381,.431)+vec3(1.47,1.31,1.02)*l*diffuse;
  m+=vec3(.026,.062,.103)*max(0.,vN.y);
  if(ground>.5)m*=texture2D(contact,vP.xz/68.+.5).rgb;
  else m*=.56+.44*f;
  vec3 base=col.rgb*vC*m;
  float fog=smoothstep(8.,105.,length(vP-cameraPosition));
  gl_FragColor=vec4(mix(base,vec3(.89,.68,.48),fog*.82),1.);
  #include <colorspace_fragment>
}`

export function buildFort(scene,map){
  let seed=31415
  const r=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  scene.background=new T.Color(0x95b3c7)
  scene.fog=new T.FogExp2(0xe9c5a0,.009)
  scene.add(new T.HemisphereLight(0xeef5ff,0xf8c789,1.96))
  const sun=new T.DirectionalLight(0xffe5bd,2.08)
  sun.position.set(-.69,1,.48)
  scene.add(sun)
  sky(scene,r)
  const groups=new Map(),sheets={},tint=new T.Color()
  const base=context(4);fill(base,'white',0,0,4,4);sheets.flat=tex(base)
  for(const kind of ['stone','plaster','paver','wood','tile','leaf'])sheets[kind]=surface(kind,r)
  sheets.floor=sheets.paver
  const ao=context(1536)
  fill(ao,'white',0,0,1536,1536);ao.translate(768,768);ao.scale(1536/68,1536/68)
  for(const b of map.boxes){
    for(let i=1;i<=12;i++){
      const a=i*(b.h>2?.115:.053)
      fill(ao,'#432e2811',b.x-b.w/2-a,b.z-b.d/2-a,b.w+2*a,b.d+2*a)
    }
  }
  for(const g of map.archways){
    for(let i=0;i<13;i++){
      const d=i*.11
      fill(ao,'#3125320e',g.x-g.span/2,g.z-g.depth/2-d,g.span,g.depth+d*2)
    }
  }
  for(let i=0;i<6800;i++){
    ao.beginPath();ao.ellipse(r()*68-34,r()*68-34,r()*.87,r()*.36,r()*PI,0,TAU)
    ao.fillStyle=r()>.5?'#6c43190c':'#f3bd7a19';ao.fill()
  }
  for(const s of map.sites){
    ao.save();ao.translate(s.x,s.z)
    for(let i=0;i<80;i++){
      ao.beginPath();ao.arc(0,0,s.r-.04+.08*r(),TAU*i/80,TAU*(i+1)/80+.01);ao.strokeStyle='#a53516';ao.lineWidth=.16+r()*.09;ao.stroke()
    }
    ao.strokeStyle='#ad3718';ao.lineWidth=.32;ao.lineJoin='round'
    if(s.name==='A')path(ao,'#b4381a',.35,-1.35,1.74,0,-1.85,1.35,1.74)
    if(s.name==='A')path(ao,'#b4381a',.35,-.92,.54,.92,.54)
    else{
      path(ao,'#a12f0e',.35,-1,1.7,-1,-1.7)
      ao.beginPath();ao.moveTo(-1,-1.65);ao.bezierCurveTo(1.6,-2.1,1.9,-.1,-1,0)
      ao.bezierCurveTo(1.8,-.43,1.9,2,-1,1.6);ao.stroke()
    }
    ao.restore()
  }
  const contact=tex(ao);contact.flipY=false
  function batch(kind){
    if(!groups.has(kind))groups.set(kind,{pos:[],uv:[],normal:[],color:[]})
    return groups.get(kind)
  }
  const cube=new T.BoxGeometry(),plane=new T.PlaneGeometry(),pole=new T.CylinderGeometry(.5,.5,1,10)
  const v=new T.Vector3(),n=new T.Vector3()
  function emit(geo,x,y,z,w,h,d,col,kind='flat',tile=0,q=null){
    const b=batch(kind),g=geo.attributes,index=geo.index
    tint.set(col)
    for(let j=0;j<(index?index.count:g.position.count);j++){
      const i=index?index.getX(j):j
      v.fromBufferAttribute(g.position,i);n.fromBufferAttribute(g.normal,i)
      v.set(v.x*w,v.y*h,v.z*d)
      const u=tile?(abs(n.x)>.5?d:w)/tile:1,vv=tile?(abs(n.y)>.5?d:h)/tile:1
      if(q){v.applyQuaternion(q);n.applyQuaternion(q)}
      b.pos.push(x+v.x,y+v.y,z+v.z)
      b.normal.push(n.x,n.y,n.z);b.color.push(tint.r,tint.g,tint.b)
      b.uv.push(g.uv.getX(i)*u,g.uv.getY(i)*vv)
    }
  }
  function box(...args){emit(cube,...args)}
  function face(a,b,c,d,col,kind='flat',w=1,h=1){
    const g=batch(kind);tint.set(col)
    const u=new T.Vector3().fromArray(b).sub(v.fromArray(a))
    n.fromArray(c).sub(v).cross(u).normalize().negate()
    for(const pt of [a,b,d,b,c,d]){
      g.pos.push(...pt);g.normal.push(n.x,n.y,n.z);g.color.push(tint.r,tint.g,tint.b)
    }
    g.uv.push(0,0,w,0,0,h,w,0,w,h,0,h)
  }
  function beam(a,b,radius,col,round=false){
    const vec=new T.Vector3().fromArray(b).sub(v.fromArray(a)),length=vec.length()
    const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),vec.normalize())
    emit(round?pole:cube,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,radius,length,radius,col,'flat',0,q)
  }
  const chalk=0xf4deba,stone=0xe8c89f,trim=0xaf8052,wood=0x895835,dark=0x3a2b23,iron=0x302a22,olive=0x32635c
  const styles=[0xebb273,0xefcca0,0xd5926c,0xffe5c1]
  emit(plane,0,0,0,64,60,1,0xd4b68b,'floor',5,new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-PI/2))
  function decal(text,x,y,z,size,angle=0){
    const tag='graffiti'+text
    if(!sheets[tag])sheets[tag]=graffiti(text,r)
    emit(plane,x,y,z,size,size,1,0xffffff,tag,0,new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),angle))
  }
  function facade(b,fn){
    for(let i=0;i<4;i++){
      const ax=[0,1,0,-1][i],az=[1,0,-1,0][i],W=i%2?b.d:b.w,D=i%2?b.w:b.d
      function at(u,y,t){return [b.x+az*u+ax*(t+D/2),y,b.z-ax*u+az*(t+D/2)]}
      function part(u,y,t,w,h,d,col,kind='flat',tile=0){
        if((d<.073||d<.115&&t<.26)&&kind==='flat'&&abs(t)<.3)
          face(at(u-w/2,y-h/2,t+d/2),at(u+w/2,y-h/2,t+d/2),at(u+w/2,y+h/2,t+d/2),at(u-w/2,y+h/2,t+d/2),col)
        else box(...at(u,y,t),i%2?d:w,h,i%2?w:d,col,kind,tile)
      }
      fn(W,at,part,i)
    }
  }
  function battlements(x,y,z,w,d,shade=stone){
    const n=ceil(w/1.22)
    for(let i=0;i<n;i++){
      const X=x+w*((i+.5)/n-.5)
      box(X,y+.31,z,w/n*.56,.65,d,shade,'stone',3)
      box(X,y+.66,z,w/n*.56+.06,.11,d+.06,chalk,'plaster',2)
    }
  }
  function gateway(g){
    const {x,z,span,side,depth,height:H,style}=g
    const R=span/2,D=depth/2,L=span+2*side
    const count=21,base=3.16,rx=R+.46
    // A real barrel vault: separate soffit, spandrel and crown stones.
    for(let i=0;i<count;i++){
      const angle=i*PI/count,next=(i+1)*PI/count
      const X=x+R*cos(angle),Y=base+R*.84*sin(angle),U=x+R*cos(next),V=base+R*.84*sin(next)
      face([X,Y,z-D],[X,Y,z+D],[U,V,z+D],[U,V,z-D],0xb29777,'stone',depth/2.83,.17)
      for(const s of [-1,1]){
        const Z=z+s*D
        face([X,Y,Z],[U,V,Z],[U,H,Z],[X,H,Z],styles[style],'plaster',(U-X)/3,(H-Y)/3)
        const key=i===10,stoneColor=key?chalk:[stone,0xc79661,0xeac590,0xd5a474][i%4]
        const p=(a,r,t)=>[x+cos(a)*r,base+sin(a)*r*.84,Z+s*t]
        const x0=angle+.0015,x1=next-.0015,out=rx+(key?.23:0),t=key?.29:.15
        face(p(x0,R,t),p(x1,R,t),p(x1,out,t),p(x0,out,t),stoneColor,'stone',.22,.17)
        face(p(x0,out,t),p(x1,out,t),p(x1,out,0),p(x0,out,0),trim)
        face(p(x1,R,t),p(x0,R,t),p(x0,R,0),p(x1,R,0),trim)
        for(const a of [x0,x1])face(p(a,R,t),p(a,out,t),p(a,out,0),p(a,R,0),dark)
      }
    }
    for(const s of [-1,1]){
      const v=x+s*(R+side/2)
      for(const sign of [-1,1]){
        const Z=z+sign*D
        for(const dir of [-1,1]){
          const xx=v+dir*(side/2-.21)
          for(let i=0;i<7;i++)box(xx,(i+.5)*.445,Z,.43,.439,.31,i%2?stone:0xd7b185,'plaster',2)
          box(xx,base-.02,Z,.59,.21,.45,chalk,'stone',2)
          box(xx,.28,Z,.56,.57,.42,trim,'stone',2)
        }
        for(const d of [-1,0,1]){
          const u=v+d*(side/2-.6)
          box(u,H-1.56,Z,.22,.97,.12,0x453121)
          box(u,H-2.08,Z,.39,.105,.29,trim)
        }
        box(v,base+.44,Z,side-.8,.16,.14,stone)
        // A wrought-iron lantern on each jamb.
        if(side>3){
          const u=v+s*(side/2-.7)
          box(u,3,Z+.2*sign,.06,.06,.51,iron)
          box(u,2.65,Z+.4*sign,.24,.54,.21,0xffd589)
          for(const e of [-1,1]){
            box(u,2.65+e*.29,Z+.4*sign,.31,.08,.29,iron)
            box(u+.11*e,2.65,Z+.52*sign,.022,.54,.03,iron)
          }
        }
      }
      // Open, studded oak doors rest along the inside of the reveal.
      box(x+s*(R-.046),1.64,z,.12,3.26,depth-.42,wood,'wood',1.88)
      for(let j=0;j<4;j++){
        const Y=.38+j*.81
        box(x+s*(R-.112),Y,z,.046,.13,depth-.36,iron)
        for(let k=-D+.36;k<D-.22;k+=.39)
          box(x+s*(R-.145),Y,k+z,.045,.064,.067,0xa58554)
      }
    }
    const top=style===2?0xa4542d:trim
    box(x,H-.14,z,L+.07,.46,depth+.11,top,'stone',3.5)
    box(x,H-.51,z,L+.11,.25,depth+.16,0xfed9ae,'tile',1.6)
    box(x,H-.74,z,L+.33,.19,depth+.32,chalk,'plaster',3)
    box(x,H+.13,z,L+.43,.22,depth+.48,chalk,'stone',3.5)
    for(const s of [-1,1])battlements(x,H+.19,z+s*(D-.28),L,.55)
    const near=g.z>0?1:-1
    if(side>3){
      for(const s of [-1,1]){
        const label=s<0?'A':'B',dir=s*near<0?'<':'>'
        decal(label+dir,x+s*(R+side/2),1.64,z+near*(D+.028),3.18,near===1?0:PI)
      }
    }
  }
  function windowBay(at,part,u,y,shutters,balcony){
    part(u,y,.034,1.53,2.01,.11,0x906443,'stone',3)
    part(u,y,.10,1.3,1.8,.05,0x1d2023)
    part(u,y,.175,.074,1.81,.042,dark)
    part(u,y+.23,.164,1.25,.078,.06,dark)
    part(u,y+.93,.14,1.65,.13,.29,chalk,'stone',2.1)
    part(u,y-.94,.155,1.66,.12,.36,stone,'stone',2.1)
    for(const s of [-1,1]){
      if(shutters){
        part(u+.89*s,y,.102,.49,1.65,.105,olive,'wood',1.55)
        for(let k=-.59;k<.8;k+=.57)part(u+.89*s,y+k,.177,.52,.08,.075,0x213731)
      }else for(let k=1;k<4;k++)part(u+.172*s*k,y,.194,.039,1.86,.055,iron)
    }
    if(balcony){
      part(u,y-1,.59,2.62,.2,1.2,dark,'wood',2)
      for(const s of [-1,1]){
        beam(at(u+.93*s,y-1.83,.06),at(u+.93*s,y-1.05,1.05),.115,wood)
        part(u+1.24*s,y-.06,.59,.087,.09,1.2,dark)
        for(let i=0;i<5;i++)part(u+1.24*s,y-.5,.27+.205*i,.045,.87,.057,dark)
      }
      part(u,y-.06,1.18,2.54,.09,.1,dark)
      for(let i=-6;i<=6;i++)part(u+i*.2,y-.51,1.18,.065,.84,.066,dark)
      if(r()>.4)part(u,y-.63,1.24,1.05,1.21,.02,r()>.5?0xc25b34:0x1e5760,'tile',1.75)
    }
  }
  function home(b){
    const {x,z,w,d,h,style}=b
    box(x,h/2,z,w,h,d,styles[style],'plaster',4.36)
    box(x,.67,z,w+.035,1.34,d+.035,0xd1aa7b,'stone',3)
    box(x,1.335,z,w+.071,.093,d+.071,trim,'stone',2)
    box(x,h-.44,z,w+.10,.15,d+.1,trim,'stone',2.5)
    box(x,h-.18,z,w+.22,.35,d+.22,style===1?0xb14f2a:chalk,'stone',2.65)
    box(x,h+.047,z,w+.46,.15,d+.46,stone,'plaster',2.65)
    for(const s of [-1,1])for(const t of [-1,1]){
      box(x+(w/2-.135)*s,h/2,z+(d/2-.135)*t,.34,h,.34,0xf2d1a1,'stone',2.75)
    }
    facade(b,(width,at,part,i)=>{
      const count=max(1,floor((width-.48)/2.74))
      if(width>2.45)for(let j=0;j<count;j++){
        const u=((j+.5)/count-.5)*(width-.48)
        windowBay(at,part,u,h-2.08,r()>.29,(j===0||j===2)&&h>6.9&&r()>.39)
      }
      for(let k=-width/2+.43;k<width/2-.25;k+=.74)part(k,h-.49,.165,.165,.21,.53,dark)
      const spot=r()>.5?-1:1
      const occupied=(x===-13&&i===3)||(x===16.4&&i===1)||(x===28.75&&i===0)||(x===-12.9&&i===0)||(x===12&&i===0)
      if(width>4.6&&!occupied){
        const u=(width/2-1.91)*spot
        part(u,1.37,.052,2.16,2.78,.10,0x986641,'stone',2.4)
        part(u,1.31,.12,1.91,2.61,.09,0x73402a,'wood',1.91)
        for(const s of [-1,1]){
          part(u+s*.45,1.45,.21,.105,.29,.068,iron)
          part(u,1.33+.86*s,.17,1.94,.11,.07,iron)
        }
        part(u,1.28,.19,.052,2.57,.07,dark)
        part(u,2.79,.18,2.5,.22,.59,stone,'stone',2)
        if(width>7&&r()>.45){
          const v=-u
          part(v,1.82,.04,1.58,1.55,.12,dark)
          part(v,1.8,.13,1.38,1.32,.08,0x403830)
          for(let k=-3;k<=3;k++)part(v+.18*k,1.84,.2,.054,1.49,.04,iron)
        }
      }
      if(i===style&&h>7.1){
        for(let k=0;k<3;k++)part(0,h+.55+k*.26,-.5,1.4,.25,1.32,stone,'stone',2.5)
        part(0,h+1.22,-.5,1.52,.11,1.45,trim)
      }
    })
  }
  function crate(b){
    const {x,z,w,h,d}=b
    box(x,h/2,z,w,h,d,0xb6854d,'wood',1.73)
    facade(b,(length,at,part)=>{
      for(let s of [-1,1]){
        part(s*(length/2-.078),h/2,.012,.16,h,.072,wood,'wood',1.76)
        part(0,h/2+s*(h/2-.09),.024,length,.17,.067,wood,'wood',1.62)
        for(const t of [-1,1]){
          part(s*(length/2-.1),h/2+t*(h/2-.1),.063,.19,.19,.042,iron)
          part(s*(length/2-.1),h/2+t*(h/2-.1),.09,.052,.052,.021,0xbfa579)
        }
      }
      beam(at(-length*.45,.12,.02),at(length*.45,h-.12,.02),.127,0x965b2c)
      part(-.29,h*.69,.04,.38,.24,.015,0xd2b989)
      for(let k=0;k<4;k++)part(-.29,h*.65+k*.038,.051,.27,.012,.016,dark)
    })
  }
  function spire(x,y,z,w,h,shade,wide=false){
    box(x,y+h*.5,z,w,h,w,shade,'plaster',3.4)
    for(const [k,S] of [[h-3.6,1.08],[h-3.1,1.04],[h,1.12],[h+.41,1.17]])box(x,y+k,z,w*S,.32,w*S,stone,'stone',2.6)
    box(x,y+h-.24,z,w+.083,.51,w+.083,0xffefd5,'tile',2.4)
    facade({x,z,w,d:w},(width,at,part)=>{
      for(let v=-1;v<=1;v++){
        const U=v*w*.26
        part(U,y+h-1.72,.08,w*.166,1.98,.21,dark)
        part(U,y+h-1.73,.196,w*.122,1.86,.031,0x201a14)
        part(U,y+h-2.73,.173,w*.203,.18,.35,stone)
      }
    })
    const dome=new T.SphereGeometry(.5,14,7,0,TAU,0,PI/2)
    emit(dome,x,y+h+.52,z,w,w*(wide?.72:1.07),w,wide?0x508b83:0xad6235,'plaster',2)
    const top=y+h+.5+w*(wide?.36:.54)
    emit(pole,x,top+.66,z,.09,1.45,.09,dark)
    emit(new T.SphereGeometry(.5,8,6),x,top+.34,z,.44,.44,.44,0xf19a2a)
  }
  for(const b of map.boxes){
    const {x,z,w,h,d,style,kind}=b
    if(kind==='case')crate(b)
    else if(kind==='home')home(b)
    else if(kind==='tower'){home(b);spire(x,h,z,4.6,4.98,chalk,true)}
    else if(kind==='pier'){
      box(x,h/2,z,w,h,d,styles[style],'plaster',3.1)
      box(x,.51,z,w+.02,1.02,d+.02,trim,'stone',2.6)
    }else{
      box(x,h/2,z,w,h,d,0xe5be90,'stone',3.57)
      box(x,h-.11,z,w+.08,.22,d+.08,chalk,'plaster',2.5)
      if(kind==='rampart'){
        box(x,h-.41,z,w+.11,.25,d+.11,trim,'stone',2.53)
        if(w>d)battlements(x,h,z,w,.77)
        else for(let i=-d*.5;i<d*.5;i+=1.29)box(x,h+.33,z+i,.88,.67,.71,stone,'stone',2.4)
      }
    }
  }
  map.archways.forEach(gateway)
  function palm(x,z,h,s=1){
    const crown=[x+s*1.07,h,z]
    for(let i=0;i<19;i++){
      const p=t=>[x+s*1.07*t*t,h*t,z]
      beam(p(i/19),p((i+1.03)/19),.49-i*.011,i%2===0?0x836847:0x67472a,true)
    }
    for(let i=0;i<16;i++){
      const a=i*TAU/16+r()*.29,length=2.4+r()*2,up=r()*1.3
      const p=(k,d)=>[crown[0]+cos(a)*k*length-sin(a)*d,h+sin(k*PI)*1.1+up*k-(1.25-r()*.16)*k*k,z+sin(a)*k*length+cos(a)*d]
      let A=p(0,-.57),B=p(0,.57)
      for(let j=0;j<5;j++){
        const C=p((j+1)/5,.57),D=p((j+1)/5,-.57)
        const g=batch('leaf')
        face(A,B,C,D,0xffebc8,'leaf',1,.2)
        for(let l=g.uv.length-1;l>g.uv.length-12;l-=2)g.uv[l]+=.2*j
        A=D;B=C
      }
    }
  }
  function cable(a,b,amount,clothes=false){
    const p=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t-amount*sin(PI*t),a[2]+(b[2]-a[2])*t]
    for(let i=0;i<16;i++)beam(p(i/16),p((i+1)/16),.034,iron)
    if(clothes)for(let j=1;j<6;j++){
      const t=j*.14,u=p(t),v=p(t+.079),h=.75+r()*.83
      const d=pt=>[pt[0]+.17,pt[1]-h,pt[2]+.13]
      face(u,v,d(v),d(u),[stone,0x934732,0xe9ebce,0xc3783b,0x486c68,0xe9d9ad][j],'plaster')
    }
  }
  for(const s of [-1,1]){
    cable([-11.7,6.65,21.5+s*.3],[3.1,5.47,21.4+s*.11],1.27+.18*s)
    cable([-15,6.3,22+s],[ -21,5.8,13+s],.84,s===1)
    cable([11.2,6.66,-15+s],[18,6,-20+s],.84,s===1)
    cable([-14.2,6,-2+s],[1,6.8,3+s],1.03,s===1)
  }
  cable([-4.2,5.1,-25.7],[14,6.7,-24.4],1.36)
  cable([-3.2,4.8,-25.6],[14,6.1,-24.6],1.54)
  palm(-18.8,14,9.03,1)
  palm(8.6,13.8,10.4,-1)
  palm(-13.2,-12.3,11.9,1)
  palm(16.6,-19,10.1,-1)
  palm(-28.55,-15.9,9.08,1)
  palm(26,-23,8.98,1)
  palm(13.7,1.8,8.87,1)
  spire(-13.8,4,4.9,3.5,10.1,stone)
  spire(22,3,6.3,3.9,10.4,styles[0],true)
  spire(-24,0,-36,5.7,17.5,chalk)
  spire(32,0,-36,7.6,14.75,stone,true)
  spire(-3.9,0,41,7.6,14.85,stone,true)
  for(let i=0;i<66;i++){
    const a=TAU*i/66,v=45+r()*16,x=cos(a)*v,z=sin(a)*v,w=5+8*r(),h=6+11*r()
    box(x,h/2,z,w,h,w,styles[i%4],'stone',3.4)
    box(x,h,z,w+.3,.32,w+.3,chalk)
    if(i%3===0)box(x,h+1.3,z,w*.71,2.6,w*.68,stone,'plaster',3.6)
  }
  const ridge=[]
  for(let i=0;i<140;i++){
    const a=TAU*i/140,dist=73+r()*9
    const y=13+abs(9*sin(a*5.5))+4.5*sin(a*13)+r()*5
    ridge.push([dist*sin(a),y,dist*cos(a)])
  }
  for(let i=0;i<ridge.length;i++){
    const [x,y,z]=ridge[i],[X,Y,Z]=ridge[(i+1)%ridge.length]
    face([x*.77,-4,z*.77],[X*.77,-4,Z*.77],[X,Y,Z],[x,y,z],0xa17e64,'stone',2,2)
  }
  // Each objective is also visible from its entry lanes.
  decal('A',-22.7,1.86,-29.97,3.8)
  decal('A',-17.96,1.86,-11.88,3.42,-PI/2)
  decal('A',-31.92,2.02,-9.6,4.45,PI/2)
  decal('B',19.55,1.88,-18.55,3.82,PI/2)
  decal('B',31.94,2.2,-11,4.6,-PI/2)
  decal('B',28.24,1.76,-16.64,3.64)
  decal('A<',-12.9,1.84,6.56,2.8)
  decal('B>',12,1.82,3.41,2.84)
  const depthMap=bake(groups)
  for(const [kind,b] of groups){
    const geom=new T.BufferGeometry()
    for(const [name,src,size] of [['position',b.pos,3],['normal',b.normal,3],['color',b.color,3],['uv',b.uv,2]])
      geom.setAttribute(name,new T.Float32BufferAttribute(src,size))
    const uniforms={albedo:{value:sheets[kind]},depthMap:{value:depthMap},contact:{value:contact},ground:{value:kind==='floor'?1:0}}
    scene.add(new T.Mesh(geom,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,side:T.DoubleSide,vertexColors:true})))
  }
  groups.clear()
}

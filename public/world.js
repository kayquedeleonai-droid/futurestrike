import {buildFort} from './fort-world.js'
// The visual world is generated from the same boxes as the simulation.
// One geometry batch per surface, one static directional shadow bake.
import * as T from './vendor/three.module.min.js'

const TAU = Math.PI * 2
function seeded(n) {
  return () => (n = (Math.imul(n,1664525) + 1013904223) >>> 0) / 4294967296
}
function canvas(w,h=w) {
  const el = document.createElement('canvas')
  el.width=w
  el.height=h
  return el.getContext('2d',{willReadFrequently:true})
}
function texture(c,repeat=true) {
  const t = new T.CanvasTexture(c.canvas)
  t.colorSpace=T.SRGBColorSpace
  if (repeat) t.wrapS=t.wrapT=T.RepeatWrapping
  t.anisotropy=4
  return t
}
function rect(c,color,x,y,w,h) {
  c.fillStyle=color
  c.fillRect(x,y,w,h)
}
function line(c,color,w,...points) {
  c.beginPath()
  for (let i=0;i<points.length;i+=2) c.lineTo(points[i],points[i+1])
  c.lineWidth=w
  c.strokeStyle=color
  c.stroke()
}
function text(c,s,color,size,x,y,max,align='left',weight=900) {
  c.fillStyle=color
  c.font=weight+' '+size+'px Arial, sans-serif'
  c.textAlign=align
  c.fillText(s,x,y,max)
}
function grain(c,R,amount) {
  const {width:w,height:h}=c.canvas
  const img=c.getImageData(0,0,w,h)
  const d=img.data
  for (let i=0;i<d.length;i+=4) {
    const n=(R()+R()-1)*amount
    d[i]+=n; d[i+1]+=n; d[i+2]+=n
  }
  c.putImageData(img,0,0)
}
function surface(type,R) {
  const c=canvas(512)
  rect(c,'#e9e8e5',0,0,512,512)
  if (type==='tin' || type==='cargo') {
    const step=type==='tin'?32:64
    const g=c.createLinearGradient(0,0,step,0)
    for (const [p,v] of [[0,216],[.23,208],[.26,148],[.39,161],[.42,196],[.72,185],[.75,246],[.88,248],[.91,224],[1,216]])
      g.addColorStop(p,'rgb('+[v,v,v].join(',')+')')
    for (let i=0;i<512;i+=step) {
      c.save()
      c.translate(i,0)
      rect(c,g,0,0,step,512)
      c.restore()
      for (let j=32;j<512;j+=224) {
        rect(c,'#0006',i+2,j,3,4)
        rect(c,'#fff9',i+2,j,3,1)
      }
    }
  } else if (type==='hazard') {
    rect(c,'#ffac1d',0,0,512,512)
    for (let i=0;i<1024;i+=128) line(c,'#202328',45,i,0,i-512,512)
  } else if(type==='wood') {
    for(let i=0;i<4000;i++) rect(c,'#58291010',R()*512,R()*512,1+R()*2,R()*124)
    for(let i=0;i<512;i+=64) {
      rect(c,'#291c11a8',i,0,3,512)
      rect(c,'#fff9',i+3,0,3,512)
    }
  } else if(type==='stone') {
    for(let i=0;i<512;i+=128) {
      rect(c,'#0003',0,i,512,2)
      rect(c,'#fffa',0,i+2,512,2)
      for(let j=0;j<512;j+=256) {
        const x=j+(i%256)
        rect(c,'#0003',x,i,2,128)
        rect(c,'#fff9',x+2,i,2,128)
        rect(c,'#4432220b',x,i,256,128)
      }
    }
  }
  for(let i=0;i<1400;i++) {
    const x=R()*512,y=R()*512
    rect(c,'#3720210e',x,y,R()*6,R()*52)
    rect(c,'#1e182542',x,y,R()*6,R()*4)
    rect(c,'#ffffff68',x+1,y+3,R()*5,R()*3)
  }
  if(type==='stone'||type==='cargo'||type==='tin') {
    for(let k=0;k<145;k++) {
      const x=R()*512,y=R()*512,w=.4+R()*8,h=R()*89
      rect(c,'#361e0f14',x,y,w,h*.75)
      rect(c,'#361e0f14',x,y,w,h*.42)
      rect(c,'#421d0b33',x,y,w,h*.08)
    }
  }
  grain(c,R,type==='stone'?42:23)
  return texture(c)
}

// Ground markings and soft occlusion are drawn once, independent of frame rate.
function apron(map,R,cold) {
  const [x0,z0,x1,z1]=map.bounds
  const W=x1-x0,D=z1-z0
  const c=canvas(2048)
  const scale=2048/W
  rect(c,cold?'#c4d3db':'#bda98d',0,0,2048,2048)
  for(let i=0;i<7000;i++) {
    c.beginPath()
    c.ellipse(R()*2048,R()*2048,2+R()*75,2+R()*36,R()*TAU,0,TAU)
    c.fillStyle=R()>.5?'#fff1e61a':'#300f1010'
    c.fill()
  }
  c.scale(scale,2048/D)
  c.translate(-x0,-z0)
  for(let x=x0;x<x1;x+=3.8) for(let z=z0;z<z1;z+=4.2) {
    const w=3.8,d=4.2
    c.lineWidth=.034
    c.strokeStyle=cold?'#10274622':'#2d23186b'
    c.strokeRect(x,z,w,d)
    rect(c,R()>.5?'#fff7ee10':'#2318190a',x,z,w,d)
    line(c,'#fff5',.037,x+.03,z+d,x+.03,z+.04,x+w,z+.04)
    if(R()>.55) {
      const path=[x+R()*3.8,z]
      for (let j=0;j<6;j++) path.push(path[path.length-2]+R()-.46,path[path.length-1]+R()*.55)
      line(c,'#45392d69',.029,...path)
    }
  }
  for (const x of [-21,1,18]) {
    const color=cold?'#f29c30bb':'#ffcb57c9'
    for(let k of [-1,1]) {
      line(c,color,.105,x+3*k,z0,x+3*k,z1)
      for(let i=z0;i<z1;i+=4)
        line(c,'#fff5d883',.14,x+.16*k,i,x+.16*k,i+1.7)
    }
    for(let i=0;i<9;i++) {
      c.save()
      c.translate(x+(R()-.5)*3,z0)
      c.rotate((R()-.5)*.18)
      for(let k of [-1,1]) line(c,'#130e1e0c',.25,k,0,k,D+2)
      c.restore()
    }
  }
  for (const site of map.sites) {
    const {x,z,r}=site
    const col=cold?'#fc4d1a':'#dc360b'
    c.save()
    c.translate(x,z)
    c.beginPath()
    c.arc(0,0,r,0,TAU)
    c.fillStyle=col+'33'
    c.fill()
    c.strokeStyle=col
    c.lineWidth=.18
    c.stroke()
    for(let i=0;i<40;i++) {
      c.rotate(TAU/40)
      line(c,col,.15,0,r-.16,-.17,r-.49)
    }
    text(c,site.name,col,4.2,0,1.4,3.5,'center')
    c.restore()
  }
  // Salt patches, tire scratches and joints where the pavement meets walls.
  for(const b of map.boxes) {
    if(b.h<2.2 || b.kind==='cargo') continue
    for(const sign of [-1,1]) {
      for(let i=0;i<100;i++) {
        const rx=R()-.5,rz=R()-.5
        const x=b.x+(i%2?rx*b.w:sign*(b.w*.5+rx*1.5))
        const z=b.z+(i%2?sign*(b.d*.5+rz*1.5):rz*b.d)
        c.beginPath()
        c.ellipse(x,z,R()*.81,R()*.48,R()*TAU,0,TAU)
        c.fillStyle=cold?'#eef6ff51':'#93663622'
        c.fill()
      }
    }
  }
  for(let i=0;i<19000;i++) {
    const x=x0+R()*W,z=z0+R()*D
    rect(c,R()>.5?'#24191332':'#fff7e144',x,z,R()*.09,R()*.12)
  }
  // Project the footprint of the sun-facing top edges.
  c.save()
  c.fillStyle='#252439'
  c.beginPath()
  for(const p of map.boxes) {
    let x=p.x-p.w/2,X=x+p.w,z=p.z-p.d/2,Z=z+p.d
    const u=p.h*.77,v=-p.h*.53
    c.moveTo(x,z);c.lineTo(x+u,z+v);c.lineTo(X+u,z+v)
    c.lineTo(X+u,Z+v);c.lineTo(X,Z);c.lineTo(x,Z);c.closePath()
  }
  c.shadowBlur=5
  c.shadowColor='#24263b'
  c.globalAlpha=cold?.35:.41
  c.fill()
  c.restore()
  for(const p of map.boxes) {
    for(let i=1;i<=10;i++) {
      const d=(p.h>2.1?.115:.065)*i
      rect(c,'#241f3010',p.x-p.w/2-d,p.z-p.d/2-d,p.w+d*2,p.d+d*2)
    }
  }
  grain(c,R,cold?16:24)
  return texture(c,false)
}

function skyline(scene,R,cold) {
  const c=canvas(2048,1024)
  const g=c.createLinearGradient(0,120,0,545)
  g.addColorStop(0,cold?'#184675':'#4989ab')
  g.addColorStop(.61,cold?'#6299bf':'#89b2c6')
  g.addColorStop(.91,cold?'#ddf1ff':'#fae0bd')
  g.addColorStop(1,cold?'#f2f9ff':'#ebbe8d')
  rect(c,g,0,0,2048,1024)
  for(let n=0;n<40;n++) {
    const x=R()*2048,y=305+R()*181
    for(let i=0;i<36;i++) {
      const px=x+R()*175,py=y+R()*16
      const radius=4+R()*75
      c.save()
      c.translate(px,py)
      c.scale(1,.14+R()*.35)
      const gg=c.createRadialGradient(0,0,0,0,0,radius)
      gg.addColorStop(0,'#ffffff3a')
      gg.addColorStop(1,'#ffffff00')
      rect(c,gg,-radius,-radius,radius*2,radius*2)
      c.restore()
    }
  }
  const warped=canvas(2048,1024)
  warped.drawImage(c.canvas,0,0)
  for(let i=0;i<2048;i++) {
    const dy=Math.sin(i*.021)*4+Math.sin(i*.057)*2+Math.sin(i*.122)*1.1+Math.sin(i*.236)*.43
    warped.drawImage(c.canvas,i,200,1,360,i,200+dy,1,360)
  }
  const sky=new T.Mesh(new T.SphereGeometry(156,48,24),new T.MeshBasicMaterial({
    side:T.BackSide,depthWrite:false,map:texture(warped),fog:false
  }))
  sky.renderOrder=-4
  sky.frustumCulled=false
  // Center the skydome on the eye so even short camera far planes work.
  sky.onBeforeRender=(renderer,scene,camera)=>{
    sky.matrixWorld.makeScale(camera.far/180,camera.far/180,camera.far/180)
      .setPosition(camera.position)
  }
  scene.add(sky)
}

// Non-indexed batches avoid thousands of draw calls for small fittings.
function batches(scene) {
  const buckets = new Map()
  const color = new T.Color()
  function triangles(mat,geo,x,y,z,w,h,d,tint,rot=null,uvSize=null,ao=false) {
    if(!buckets.has(mat)) buckets.set(mat,{pos:[],normal:[],uv:[],col:[]})
    const {pos,normal,uv,col}=buckets.get(mat)
    const P=geo.attributes.position,N=geo.attributes.normal,U=geo.attributes.uv
    const L=geo.index?.count||P.count
    const p=new T.Vector3(),n=new T.Vector3()
    color.set(tint)
    for(let i=0;i<L;i++) {
      const j=geo.index?geo.index.getX(i):i
      p.fromBufferAttribute(P,j)
      n.fromBufferAttribute(N,j)
      const groundShade=Math.min(1,Math.max(0,(p.y+.5)*h*1.15))
      const corniceShade=p.y>.47?.77:1
      const k=ao ? (.32+.68*groundShade)*corniceShade : 1
      p.x*=w;p.y*=h;p.z*=d
      n.x/=w;n.y/=h;n.z/=d;n.normalize()
      const su=Math.abs(n.x)>.5?d:w,sv=Math.abs(n.y)>.5?d:h
      if(rot) {p.applyQuaternion(rot); n.applyQuaternion(rot)}
      pos.push(x+p.x,y+p.y,z+p.z)
      normal.push(n.x,n.y,n.z)
      col.push(color.r*k,color.g*k,color.b*k)
      uv.push(U.getX(j)*(uvSize?su/uvSize:1),U.getY(j)*(uvSize?sv/uvSize:1))
    }
  }
  function finish() {
    for(const [mat,{pos,normal,uv,col}] of buckets) {
      const g=new T.BufferGeometry()
      for(const [key,data,size] of [['position',pos,3],['normal',normal,3],['uv',uv,2],['color',col,3]])
        g.setAttribute(key,new T.Float32BufferAttribute(data,size))
      scene.add(new T.Mesh(g,mat))
    }
    buckets.clear()
  }
  return {triangles,finish}
}

export function buildWorld(scene,map) {
  if(map.id==='fort')return buildFort(scene,map)
  const cold=map.id==='polar'
  const R=seeded(cold?8721:1717)
  const {triangles,finish}=batches(scene)
  const box=new T.BoxGeometry(1,1,1,1,4,1)
  const small=new T.BoxGeometry()
  const plane=new T.PlaneGeometry()
  const cylinder=new T.CylinderGeometry(.5,.5,1,12)
  const up=new T.Vector3(0,1,0)
  const paint=new T.MeshLambertMaterial({vertexColors:true})
  const mats={paint}
  function mat(kind) {
    if (!mats[kind]) mats[kind]=new T.MeshLambertMaterial({map:surface(kind,R),vertexColors:true})
    return mats[kind]
  }
  const metal=cold?0x445b69:0x505450
  const dark=0x272f34
  const ice=cold?0xe6f2f7:0xe9d9b8
  const yellow=cold?0xfc6521:0xfdb129
  const cargoColors=cold?[0xf5902f,0x314969,0x247a96]:[0xde5421,0x317991,0xdca239]
  const halls=cold?[0x25587b,0x45869f,0xc2d3d9]:[0xccaa7d,0x8c5943,0x6a8689]
  function solid(x,y,z,w,h,d,color,kind='paint',tile=3.1,ao=false) {
    triangles(mat(kind),ao?box:small,x,y,z,w,h,d,color,null,tile,ao)
  }
  function beam(a,b,r,tint,tube=false) {
    const v=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const len=v.length()
    const rot=new T.Quaternion().setFromUnitVectors(up,v.normalize())
    triangles(paint,tube?cylinder:small,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,len,r,tint,rot)
  }
  function pole(x,y,z,d,h,tint) {
    triangles(paint,cylinder,x,y,z,d,h,d,tint)
  }
  const signs=new Map()
  function label(id,textColor,background='') {
    const key=id+'_'+textColor+'_'+background
    if (signs.has(key)) return signs.get(key)
    const c=canvas(512,256)
    if(background) rect(c,background,0,0,512,256)
    if(id==='AB'||id==='BA') {
      rect(c,'#202c34',0,0,512,256)
      rect(c,'#ecf1ec',6,8,500,240)
      rect(c,'#202c34',12,17,488,222)
      line(c,'#fc6725',20,252,49,252,207)
      for(const n of [-1,1]) {
        const xx=256+n*128
        text(c,id[n===-1?0:1],'#ffefe0',138,xx-36*n,175,120,'center')
        line(c,'#ff6821',21,xx+13*n,127,xx+77*n,127)
        line(c,'#ff6821',21,xx+40*n,87,xx+80*n,127,xx+40*n,167)
      }
    } else if(id==='ARGO' || id==='POLAR') {
      for(let i=0;i<3;i++) line(c,textColor,22,24+i*35,170,86+i*35,70)
      text(c,id,textColor,124,175,167,307)
      text(c,cold?'E X P E D I Ç Ã O   /   0 7':'L O G Í S T I C A   /   B R',textColor,23,180,204,302)
    } else if(id==='serial') {
      text(c,'F S U  277 204',textColor,63,12,69,485)
      text(c,'22 G1',textColor,58,12,132,480)
      text(c,'NET  26.600   KG',textColor,39,12,199,480)
      rect(c,textColor,15,218,377,6)
    } else if(id==='A'||id==='B') {
      c.beginPath(); c.arc(256,128,120,0,TAU);c.fillStyle='#ff5719'; c.fill()
      c.strokeStyle='#fff6de';c.lineWidth=8;c.stroke()
      text(c,id,'#fff6de',183,256,193,210,'center')
    } else {
      text(c,id,textColor,220,256,206,470,'center')
    }
    const sign=new T.MeshLambertMaterial({map:texture(c,false),vertexColors:true,alphaTest:.4})
    signs.set(key,sign)
    return sign
  }
  function decal(x,y,z,w,h,angle,m) {
    triangles(m,plane,x,y,z,w,h,1,0xffffff,new T.Quaternion().setFromAxisAngle(up,angle))
  }
  // Facade coordinates: horizontal U, world Y and outward depth T.
  function faces(b,callback) {
    for(let i=0;i<4;i++) {
      const a=i*Math.PI*.5, nx=Math.round(Math.sin(a)), nz=Math.round(Math.cos(a))
      const length=i%2?b.d:b.w,depth=i%2?b.w:b.d
      const at=(u,y,t)=>[b.x+nx*(depth/2+t)+u*nz,y,b.z+nz*(depth/2+t)-u*nx]
      const rotation=new T.Quaternion().setFromAxisAngle(up,a)
      const part=(u,y,t,w,h,d,tint,kind,tile)=>{
        // Thin strips, rivets and painted details only expose a front face.
        if(!kind && d<.05) triangles(paint,plane,...at(u,y,t+d/2),w,h,1,tint,rotation)
        else solid(...at(u,y,t),i%2?d:w,h,i%2?w:d,tint,kind,tile)
      }
      const sign=(u,y,w,h,m,t=.024)=>decal(...at(u,y,t),w,h,a,m)
      callback(length,part,sign,at,i)
    }
  }
  scene.background=new T.Color(cold?0xdaebff:0xf2d5ad)
  scene.fog=new T.FogExp2(cold?0xb3d3eb:0xfad6ad,cold?.014:.011)
  scene.add(new T.HemisphereLight(cold?0xd8edff:0xe3f0ff,cold?0xb3c9da:0xddbea8,1.96))
  const sun=new T.DirectionalLight(cold?0xfff7e6:0xffe1b9,2.12)
  sun.position.set(-.77,1,.53)
  scene.add(sun)
  skyline(scene,R,cold)
  const [x0,z0,x1,z1]=map.bounds
  const floor=new T.Mesh(new T.PlaneGeometry(x1-x0,z1-z0),new T.MeshBasicMaterial({map:apron(map,R,cold)}))
  floor.rotation.x=-Math.PI/2
  scene.add(floor)

  // Assign site badges before decorating to keep decals and signs separate.
  const reserved = new Map()
  for(const site of map.sites) {
    const best=[null,null,null,null]
    for(const b of map.boxes) {
      if(b.h<2.7) continue
      faces(b,(len,part,sign,at,i)=>{
        const [x,,z]=at(0,0,0)
        const [fx,,fz]=at(0,0,1), [sx,,sz]=at(1,0,0)
        const dist=(fx-x)*(site.x-x)+(fz-z)*(site.z-z)
        const u=(sx-x)*(site.x-x)+(sz-z)*(site.z-z)
        const score=dist+Math.max(0,Math.abs(u)-len*.5)
        if(dist<1||score>10||Math.abs(u)>len*.5+1.8||best[i]?.score<=score) return
        const pos=Math.max(-len/2+1.02, Math.min(len/2-1.02,u))
        best[i]={b,i,score,draw:()=>sign(pos,Math.min(2.1,b.h-1),3.56,1.78,label(site.name,'#fff'),.135)}
      })
    }
    for(const side of best) if(side) {
      if(!reserved.has(side.b)) reserved.set(side.b,new Set())
      reserved.get(side.b).add(side.i)
      side.draw()
    }
  }
  function warehouse(b) {
    const {x,z,w,d,h,tint,tag}=b
    const col=halls[tint]
    const belt=cold?yellow:(tint===0?0xaf532e:ice)
    const base=cold?0x8596a0:0xcbb595
    solid(x,h/2,z,w,h,d,col,'tin',3.1,true)
    solid(x,1.74,z,w+.02,3.48,d+.02,base,'stone',3.1,true)
    solid(x,3.5,z,w+.07,.24,d+.07,belt)
    solid(x,.19,z,w+.09,.38,d+.09,metal,'stone',3,true)
    solid(x,3.31,z,w+.026,.13,d+.026,cold?0x728096:0xaf9271,'stone')
    solid(x,h-.33,z,w+.045,.16,d+.045,metal,'tin')
    solid(x,h-.14,z,w+.25,.3,d+.25,dark)
    solid(x,h+.09,z,w+.44,.19,d+.44,cold?ice:metal)
    for(let i of [-1,1]) for(let j of [-1,1])
      solid(x+i*(w/2-.08),h/2,z+j*(d/2-.08),.26,h,.26,metal)
    faces(b,(len,part,sign,at,i)=>{
      if(h>5.3) {
        const n=Math.max(1,Math.floor((len-1.4)/1.3)),ww=(len-1.25)/n
        const y=h-1.16
        part(0,y,.025,len-.95,1.14,.07,dark)
        for(let k=0;k<n;k++) {
          const ax=(k-n*.5+.5)*ww
          part(ax,y,.066,ww-.08,.94,.025,R()>.17?0x314550:0x6c8895)
          part(ax,y+.26,.08,ww-.08,.25,.016,0x697e85)
          part(ax,y-.42,.08,ww-.08,.058,.016,0x495763)
          if(k%3===2) part(ax,y,.092,.04,.95,.02,dark)
        }
        part(0,y-.61,.065,len-.79,.09,.19,metal)
        part(0,y-.70,.008,len-.79,.09,.08,dark,'tin')
      }
      const onSite=reserved.get(b)?.has(i)
      if (len>=6.2 && i%2===0) {
        const side=i===0?1:-1
        const u=side*(len/2-2.39)
        part(u,1.58,.024,3.81,3.16,.07,dark)
        part(u,1.45,.068,3.5,2.89,.035,metal,'stone')
        for(let j=0;j<17;j++) {
          part(u,j*.166+.1,.1,3.45,.034,.04,0x758084)
          part(u,j*.166+.07,.093,3.44,.021,.023,0x232e35)
        }
        if (Number(tag)%2===0) {
          for(const du of [-.89,0,.89]) {
            part(u+du,2.08,.122,.79,.39,.03,0x293032)
            part(u+du,2.08,.139,.70,.29,.022,0x172024)
            part(u+du,2.18,.153,.68,.052,.012,0x47545c)
          }
        }
        part(u,.072,.131,3.52,.14,.055,dark)
        part(u,.127,.145,3.39,.045,.041,0x8e8a76)
        part(u,2.896,.14,3.47,.163,.04,dark)
        for(const s of [-1,1]) part(u+s*1.8,.5,.076,.17,1,.12,yellow)
        part(u,3.17,.15,4,.16,.49,dark)
        part(u,3.2,.4,3.99,.09,.02,ice)
        for(const q of [-1,1]) {
          beam(at(u+q*1.92,2.65,.02),at(u+q*1.92,3.13,.39),.068,dark)
        }
        const route=tag==='02'&&i===0?'AB':(tag==='08'&&i===2?'BA':'')
        if(route) {
          sign(-side*(len/2-2.45),2.18,3.42,1.22,label(route,'#fff'),.083)
          sign(-side*(len/2-2.45),.96,1.45,.96,label(tag,'#394950'))
        } else if(!onSite) {
          sign(-side*(len/2-1.34),2.22,2,1.54,label(tag,'#394950'))
          part(-side*(len/2-1.34),1.24,.027,1.4,.085,.03,belt)
        }
        part(u,3.04,.3,1.21,.095,.095,0xfaf2c9)
        part(u,3.04,.22,1.34,.18,.15,dark)
        for(const q of [-1,1]) {
          part(u+q*1.8,.6,.151,.16,.12,.04,dark)
          part(u+q*1.8,.83,.151,.16,.12,.04,dark)
        }
      } else {
        if(i===2 && tag==='17') sign(0,2.06,3.75,1.39,label('BA','#fff'),.09)
        else if(!onSite && (i+Number(tag))%3===0)
          sign(0,2.09,Math.min(len-.65,3.85),1.54,label(cold?'POLAR':'ARGO','#314852'))
        else if(!onSite&&len>4.5) {
          const u=-len/2+1.2
          part(u,1.61,.048,1.38,2.85,.08,dark)
          part(u,1.56,.09,1.23,2.68,.03,metal)
          part(u,2.23,.11,.79,.49,.03,dark)
          part(u+.43,1.37,.13,.21,.06,.06,ice)
          part(u+.98,1.68,.11,.35,.47,.12,0x655d56)
          part(u+.98,1.72,.19,.17,.16,.05,yellow)
          part(u+.98,2.59,.08,.05,1.33,.06,dark)
          if(len>6) {
            part(1,2.1,.081,1.3,.9,.08,dark)
            for(let n=0;n<7;n++) part(1,1.72+n*.125,.129,1.24,.06,.07,0x888e8c)
          }
        }
        if (len>6) {
          const u=len/2-.47
          beam(at(u,.2,.11),at(u,h-.2,.11),.14,metal,true)
          for(let n=.8;n<h;n+=1.9) part(u,n,.11,.21,.11,.2,dark)
        }
      }
    })
    // A stepped roof silhouette, ventilation grills and a narrow flue.
    solid(x,h+.66,z,2.45,1.23,1.88,0x8e9491,'tin')
    solid(x,h+1.31,z,2.6,.13,2.07,cold?ice:metal)
    for(let s of [-1,1]) {
      solid(x,h+.73,z+s*.95,1.74,.67,.07,dark)
      for(let i=0;i<5;i++) solid(x,h+.49+i*.12,z+s*1.01,1.77,.047,.12,metal)
    }
    pole(x+w*.28,h+.99,z+.64,.35,2,metal)
    pole(x+w*.28,h+2,z+.64,.47,.19,dark)
  }
  function cargo(b) {
    const {x,z,w,d}=b
    for(let j=0;j<b.h/2.8;j++) {
      const y=2.8*j
      const col=cargoColors[(b.tint+j)%3]
      solid(x,y+1.4,z,w-.045,2.76,d-.045,col,'cargo',3.25,j===0)
      for(const k of [.1,2.7])
        solid(x,y+k,z,w,.17,d,col)
      for(const s of [-1,1]) for(const t of [-1,1]) {
        solid(x+s*(w/2-.08),y+1.4,z+t*(d/2-.08),.18,2.8,.18,col)
        solid(x+s*(w/2-.08),y+2.7,z+t*(d/2-.08),.186,.11,.186,metal)
      }
      faces(b,(len,part,sign,at,i)=>{
        if(len>5.2) {
          for(let u=-len*.5+.22;u<len*.5;u+=.95) {
            part(u,y+2.70,.005,.063,.074,.012,dark)
            part(u,y+.105,.005,.063,.074,.012,dark)
          }
          const route=cold&&x===7&&z===20&&i===0?'AB':''
          if(route) sign(-.35,y+1.54,3.5,1.26,label(route,'#fff'))
          else if(!reserved.get(b)?.has(i) || j>0) sign(-.35,y+1.54,3.96,1.58,label(cold?'POLAR':'ARGO','#fbf8e6'))
          sign(len/2-.77,y+2.19,.89,.51,label('serial','#fff6dc'))
          for(let u of [-1,1]) part(u*(len/2-.39),y+2.69,.007,.34,.13,.017,ice)
        } else {
          part(0,y+1.39,0,.06,2.5,.04,dark)
          for(const s of [-1,1]) {
            for(let v of [.17,.72]) {
              const u=s*len*v*.5
              part(u,y+1.4,.02,.044,2.53,.075,0xadb1a8)
              part(u,y+.97,.046,.16,.08,.074,metal)
            }
            part(s*len*.24,y+1.41,.036,len*.38,.052,.03,metal)
          }
          sign(len*.22,y+1.98,len*.19,.34,label('serial','#fff9e9'),.044)
        }
      })
    }
  }
  for(const b of map.boxes) {
    const {x,z,w,d,h,kind}=b
    if(kind==='hall') warehouse(b)
    else if(kind==='cargo') cargo(b)
    else if(kind==='crate') {
      const edge=cold?0x607782:0x865b36
      solid(x,h/2,z,w-.05,h-.04,d-.05,cold?0xb9cacf:0xd1a26e,cold?'tin':'wood',1.8,true)
      faces(b,(len,part,sign,at)=>{
        for(const s of [-1,1]) {
          part(s*(len/2-.085),h/2,0,.14,h,.06,edge)
          part(0,h/2+s*(h/2-.08),0,len,.15,.065,edge)
        }
        beam(at(-len*.42,h*.08,.01),at(len*.42,h*.92,.01),.13,edge)
        for(const side of [-1,1]) for(const t of [.125,h-.125]) {
          part(side*(len/2-.11),t,.036,.196,.162,.068,metal)
          part(side*(len/2-.11),t,.071,.046,.046,.018,0xd1c9ad)
        }
        sign(-len*.23,h*.73,.47,.29,label('serial','#272a2c','#f4e4c4'))
      })
    } else if(kind==='block') {
      solid(x,h/2,z,w,h,d,0xadaa9d,'stone',3,true)
      solid(x,h-.23,z,w+.01,.23,d+.01,0xffffff,'hazard',1.82)
      solid(x,.1,z,w+.055,.2,d+.055,metal)
    } else if(kind==='fence') {
      solid(x,h/2,z,w,h,d,cold?0x899fad:0xb9a88f,'stone',4,true)
      solid(x,h-.05,z,w+.07,.18,d+.07,metal)
      solid(x,h-.65,z,w+.04,.23,d+.04,cold?0x22617e:0xad5036)
      const horiz=w>d
      for(let i=-Math.max(w,d)/2+.1;i<Math.max(w,d)/2;i+=4.3) {
        const X=horiz?x+i:x,Z=horiz?z:z+i
        solid(X,h/2,Z,horiz?.24:1.1,h,horiz?1.1:.24,0x797a71)
        solid(X,h+.52,Z,.09,1.08,.09,metal)
      }
      for(let i=.27;i<1.1;i+=.24) solid(x,h+i,z,horiz?w:.032,.032,horiz?.032:d,metal)
    }
  }

  // Beyond the boundary, silhouettes help players orient themselves.
  function crane(cx,cz,h,dir) {
    const rust=0xcd5424
    const p=(u,v,w=0)=>[cx+dir*u,v,cz+w]
    for(const s of [-1,1]) {
      for(const t of [-1,1]) {
        beam(p(5.1*s,0,4*t),p(2*s,h,2*t),.83,rust)
        beam(p(4.3*s,h*.3,3*t),p(-1.8*s,h,2*t),.35,rust)
      }
      beam(p(-11,h,1.6*s),p(24,h,1.6*s),.54,rust)
      beam(p(-6,h,1.6*s),p(-2,h+7,1.6*s),.52,rust)
      beam(p(1,h,1.6*s),p(-2,h+7,1.6*s),.37,rust)
      for(let i=0;i<3;i++)
        beam(p(-2,h+7,1.6*s),p(11+i*6,h,1.6*s),.096,dark)
      beam(p(-2,h+7,1.6*s),p(-11,h,1.6*s),.14,dark)
      beam(p(14,h,1.2*s),p(14,h-4.8,1.2*s),.08,dark)
      for(let j=-10;j<23;j+=1.5)
        beam(p(j,h+.18,1.6*s),p(j+1.5,h+1.1,1.6*s),.15,rust)
      beam(p(-11,h+1.1,1.6*s),p(24,h+1.1,1.6*s),.22,rust)
    }
    solid(...p(14,h-5.1),5.4,.64,3.2,yellow)
    solid(...p(2,h-1.62),3,3,3,ice)
    solid(...p(2,h-1.24),3.15,1.28,3.05,dark)
    solid(...p(-8,h+.8),5.85,2.8,4.9,metal)
    solid(...p(-2,h+7),1,.8,4.5,rust)
  }
  function mast(x,z,h) {
    for(let k=0;k<3;k++) {
      const a=k*TAU/3
      const p=(t,angle=a)=>[x+(1.54-t)*Math.cos(angle),h*t,z+(1.54-t)*Math.sin(angle)]
      for(let i=0;i<10;i++) {
        const tint=i%4<2?0xfe481d:0xe4f0ed
        beam(p(i/10),p((i+1)/10),.19,tint)
        beam(p(i/10),p((i+1)/10,a+TAU/3),.105,tint)
        beam(p(i/10),p(i/10,a+TAU/3),.095,tint)
      }
      solid(...p(.9),.4,3.3,.4,ice)
    }
    solid(x,h,z,1.4,.15,1.4,metal)
    pole(x,h+1.32,z,.09,2.65,metal)
    pole(x,h+2.64,z,.18,.26,0xff3814)
  }
  for(let i=0;i<7;i++) {
    const x=(i-3)*15+R()*5
    const z=39+R()*7,h=7+R()*6
    for(const s of [-1,1]) {
      solid(x,h/2,z*s,9,h,9,halls[i%3],'tin')
      solid(x,h+.15,z*s,9.4,.3,9.4,metal)
      for(let k=3;k<h-1.2;k+=3) {
        solid(x,k,z*s,9.06,.86,9.06,0x474e58)
        solid(x,k-.47,z*s,9.14,.14,9.14,metal)
      }
      if(i%3===1) {
        solid(x,h+1,z*s,4,2.2,5,metal)
        pole(x+1,h+3,z*s,.116,3.5,metal)
      }
    }
  }
  if (cold) {
    const dome=new T.IcosahedronGeometry(.5,2)
    for (const [x,z,h,r] of [[-6,-38,11,12],[23,41,13,13],[-32,2,10,9],[2.25,3.75,9.6,8.3]]) {
      pole(x,h/2,z,r*.78,h,metal)
      for(let j=4;j<h-1;j+=3.6) pole(x,j,z,r*.79,.29,0xb6c9d8)
      pole(x,h-.2,z,r*.87,.64,yellow)
      triangles(paint,dome,x,h+r*.245,z,r,r,r,0xf8fcff)
    }
    mast(-16,-35,22)
    mast(33,22,20)
    mast(-30,31,18)
    // A layered range of snowy peaks.
    const peak=new T.ConeGeometry(.5,1,6,1,true)
    for(let i=0;i<38;i++) {
      const a=i*TAU/38,x=75*Math.cos(a),z=75*Math.sin(a)
      const w=39+R()*35,h=15+R()*29
      const tip=-.22+R()*.44
      const p=peak.clone(),verts=p.attributes.position
      for(let q=0;q<verts.count;q++) if(verts.getY(q)>.4) verts.setX(q,tip)
      p.computeVertexNormals()
      triangles(paint,p,x,h/2-7,z,w,h,w,0x597286)
      const k=.2+.58*R()
      triangles(paint,p,x+tip*w*(1-k),h*(1-k/2)-7,z,w*k*1.025,h*k,w*k*1.025,0xf4f7f8)
    }
  } else {
    for(let i=0;i<60;i++) {
      const a=TAU*i/60,r=70+R()*18,h=5+R()*15
      const x=r*Math.sin(a),z=r*Math.cos(a),w=5+12*R()
      solid(x,h/2,z,w,h,w,0x98836e)
      solid(x,h+.63,z,w*.6,1.26,w*.6,0x796959)
      if (i%7===1) {
        pole(x,h,z,1.75,h*2,0xb38e79)
        for(let j=0;j<3;j++) pole(x,h*2-1-2*j,z,1.79,.9,0xad4f28)
      }
    }
    crane(9,-37,18,-1)
    crane(-13,39,19,1)
    crane(42,7,16,-1)
    mast(-27,-33,24)
    mast(24,32,16)
    for(let i=0;i<8;i++) {
      const x=(i<4?-1:1)*37,z=(i%4)*7-11,h=11+R()*5
      pole(x,h/2,z,5.95,h,0xcec5af)
      pole(x,h-.8,z,6.05,.98,0xad4727)
      pole(x,h,z,6.16,.3,dark)
      pole(x,h+.4,z,.67,1.55,metal)
    }
  }
  for (const [x,z] of [[x0+6,z0-.7],[x1-7,z0-.7],[x0+9,z1+.7],[x1-3,z1+.7]]) {
    pole(x,7.25,z,.21,14.5,metal)
    solid(x,14.5,z,3.5,1.3,.39,dark)
    for(let i=0;i<5;i++) for(let j=0;j<2;j++)
      solid(x+(.66*i-1.32),14.21+j*.62,z-Math.sign(z)*.21,.54,.49,.12,0xffefaf)
  }
  const links=cold?[[1,9],[4,5],[6,8],[5,7]]:[[0,2],[1,2],[3,4],[3,5],[6,8],[7,8]]
  const buildings=map.boxes.filter(b=>b.kind==='hall')
  for(const [i,k] of links) {
    const a=buildings[i],b=buildings[k]
    for(const p of [a,b]) solid(p.x,p.h+1.35,p.z+1.2,.094,2.8,.094,metal)
    for(const delta of [0,.33]) {
      const curve=t=>[a.x+(b.x-a.x)*t,a.h+(b.h-a.h)*t+2.6-delta-(1+delta)*Math.sin(Math.PI*t),a.z+(b.z-a.z)*t+1.2]
      for(let n=0;n<12;n++) beam(curve(n/12),curve((n+1)/12),.03,dark)
    }
  }
  finish()
}

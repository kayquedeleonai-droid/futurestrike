import * as T from './vendor/three.module.min.js'

const TAU=Math.PI*2
const pose=new T.Object3D(),ink=new T.Color(),pos=new T.Vector3()
const clamp=v=>Math.min(1,Math.max(0,v))
const fraction=v=>v-Math.floor(v)
const hash=(x,y)=>fraction(Math.sin(129.1*x+313.7*y)*43758.5453)
const mix=(a,b,v)=>a+(b-a)*v
function noise(x,y){
  const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v
  const s=a*a*(3-2*a)
  return mix(mix(hash(u,v),hash(u+1,v),s),mix(hash(u,v+1),hash(u+1,v+1),s),b*b*(3-2*b))
}

// Reusable clouds with turbulent edges. The material is visible at different
// scales, so the texture contains both broad lobes and a small grain pattern.
function halo(smoke){
  const size=128,rgba=new Uint8Array(size*size*4)
  for(let i=0;i<size*size;i++){
    const x=((i%size)+.5)/64-1,y=((i/size|0)+.5)/64-1
    let r=Math.hypot(x,y),c=255,a
    if(smoke){
      const n=noise(3*x,3*y)*.54+noise(8*x,8*y)*.25+noise(21*x,21*y)*.14+noise(56*x,56*y)*.07
      r*=1.2-n*.4
      c=126+126*n
      a=clamp((1-r)*1.75)*clamp((1-r)*1.85)
    }else a=Math.max(0,1-r)**3
    rgba.set([c,c,c,255*a],i*4)
  }
  const texture=new T.DataTexture(rgba,size,size)
  texture.magFilter=T.LinearFilter
  texture.minFilter=T.LinearMipmapLinearFilter
  texture.generateMipmaps=true
  texture.colorSpace=T.SRGBColorSpace
  texture.needsUpdate=true
  return texture
}

function body(type){
  const round=type==='he'
  const profile=[[0,-.066],[.042,-.066],[round?.057:.046,-.045],[round?.062:.046,-.012],
    [round?.061:.046,.015],[round?.054:.046,.039],[.043,.051],[.039,.058],[.022,.059],[.022,.076],[0,.076]]
  const geo=new T.LatheGeometry(profile.map(t=>new T.Vector2(...t)),10)
  const c=[],paint=round?0x535633:type==='flash'?0x38454e:0x838265
  const stripe=round?0xe9b037:type==='flash'?0xa5d8db:0x7eb354
  for(let i=0;i<geo.attributes.position.count;i++){
    const j=i%profile.length
    ink.set(j===4||j===5?stripe:j>7||j===0?0x292c2a:paint)
    c.push(ink.r,ink.g,ink.b)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(c,3))
  return geo
}

function particles(size,fog){
  const geo=new T.PlaneGeometry(1,1)
  geo.setAttribute('color',new T.InstancedBufferAttribute(new Float32Array(4*size),4).setUsage(T.DynamicDrawUsage))
  const mat=new T.MeshBasicMaterial({map:halo(fog),vertexColors:true,transparent:true,depthWrite:false,
    blending:fog?T.NormalBlending:T.AdditiveBlending,fog:false})
  if(fog)mat.onBeforeCompile=shader=>{
    // Feather each billboard into the ground instead of clipping a hard line.
    shader.vertexShader='varying float cloudHeight;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\ncloudHeight=(modelMatrix*instanceMatrix*vec4(transformed,1.0)).y;')
    shader.fragmentShader='varying float cloudHeight;\n'+shader.fragmentShader.replace(
      '#include <color_fragment>',
      '#include <color_fragment>\ndiffuseColor.a*=smoothstep(0.0,0.42,cloudHeight);')
  }
  const obj=new T.InstancedMesh(geo,mat,size)
  obj.renderOrder=fog?5:4
  obj.instanceMatrix.setUsage(T.DynamicDrawUsage)
  obj.frustumCulled=false
  obj.count=0
  return obj
}

function puff(batch,cam,x,y,z,w,h,roll,tint,opacity){
  if(opacity<=.001||batch.count>=batch.instanceMatrix.count)return
  pose.position.set(x,y,z)
  pose.quaternion.copy(cam.quaternion)
  pose.rotateZ(roll)
  pose.scale.set(w,h,1)
  pose.updateMatrix()
  ink.set(tint)
  batch.geometry.attributes.color.setXYZW(batch.count,ink.r,ink.g,ink.b,opacity)
  batch.setMatrixAt(batch.count++,pose.matrix)
}

export class GrenadeFX {
  constructor(arena){
    this.arena=arena
    this.live=new Map()
    this.fog=particles(192,true)
    this.fire=particles(224,false)
    this.models={}
    this.mat=new T.MeshPhongMaterial({vertexColors:true,shininess:24,specular:0x706b53})
    for(const type of ['he','flash','smoke'])this.models[type]=body(type)
    this.time=0
    this.bursts=[]
    arena.add(this.fog,this.fire)
  }
  event(e){
    if(e.type!=='detonate')return
    const {weapon,x,y,z}=e
    if(weapon==='smoke')return
    this.bursts.push({weapon,x,y,z,age:0})
    if(this.bursts.length>16)this.bursts.shift()
  }
  update(s,dt,cam){
    this.time+=dt
    const items=s.grenades||[],clouds=s.smokes||[]
    for(const [key,item] of this.live)if(!items.some(g=>g.key===key)){
      item.removeFromParent()
      this.live.delete(key)
    }
    for(const g of items){
      let m=this.live.get(g.key)
      if(!m){
        m=new T.Mesh(this.models[g.weapon],this.mat)
        m.position.set(g.x,g.y,g.z)
        this.live.set(g.key,m)
        this.arena.add(m)
      }
      m.position.lerp(pos.set(g.x,g.y,g.z),1-Math.exp(-dt*55))
      m.rotation.set(g.t*15,g.key+g.t*5,g.t*7)
    }

    const {fog,fire}=this
    fog.count=fire.count=0
    for(let j=this.bursts.length-1;j>=0;j--){
      const b=this.bursts[j],t=b.age,flash=b.weapon==='flash'
      b.age+=dt
      if(t>(flash?.23:1.14)){this.bursts.splice(j,1);continue}
      const light=clamp(1-t/(flash?.23:.38))
      const diameter=(flash?7:6)*(1-.48*light)
      puff(fire,cam,b.x,b.y+.18,b.z,diameter,diameter,0,flash?0xe5f4ff:0xff9a3a,light)
      puff(fire,cam,b.x,b.y+.11,b.z,diameter*.66,diameter*.66,0,0xfff8dc,light)
      if(flash)continue
      for(let k=0;k<9;k++){
        const angle=k*2.4,dx=Math.sin(angle),dz=Math.cos(angle)
        const distance=t*(1.3+k*.22)
        const y=b.y+t*(1.1+(k%4)*.77)
        if(t<.36){
          puff(fire,cam,b.x+3.5*dx*distance,y+t*1.6,b.z+3.5*dz*distance,
            .18,1.6,angle,0xffb95c,light)
          if(k%2===0)puff(fire,cam,b.x+dx*distance*1.9,y,b.z+dz*distance*1.9,
            1.85,1.75,angle,0xff6121,light)
        }
        const d=.36+t*1.65
        puff(fog,cam,b.x+dx*distance*.59,y,b.z+dz*distance*.59,d,d,angle+t,
          k%2?0x585145:0x8b7d69,.67*clamp((t-.115)*5.2)*clamp(1-t/1.12))
      }
    }
    let inside=0
    for(const c of clouds){
      const {x,y,z,r,t,key}=c
      if(!r)continue
      const angle=key*9.1+this.time*.085
      const opacity=clamp(t/.84)
      const proximity=Math.hypot(x-cam.position.x,(y-cam.position.y)*1.35,z-cam.position.z)/r
      inside=Math.max(inside,clamp((1.14-proximity)*4)*opacity)
      // Depth-tested billboards distributed through the authoritative smoke volume.
      for(let j=0;j<13;j++){
        const a=angle+TAU*j/6.5
        const ring=j<3?.21:.57
        const q=angle+(j%3)*2.12
        const w=r*(j<3?2.46:1.63)
        const tint=j%3===0?0xbebcba:j%3===1?0x999b96:0xc9c6be
        puff(fog,cam,x+Math.sin(a)*ring*r,y+r*.29*Math.sin(q+a*3),z+Math.cos(a)*ring*r,
          w,w*.98,.32*Math.sin(a)+q,tint,opacity*(j<3?.98:.89))
      }
    }
    if(inside>0){
      // Without a near-plane layer a camera inside the volume could see through
      // all its distant billboards on the side facing out of the cloud.
      const d=cam.near*1.05
      pos.set(0,0,-d).applyQuaternion(cam.quaternion).add(cam.position)
      const size=d*Math.max(8,cam.aspect*6)*Math.max(1,Math.tan(cam.fov*Math.PI/360))
      puff(fog,cam,pos.x,pos.y,pos.z,size,size,this.time*.031,0xc6c7c3,inside)
    }
    for(const batch of [fog,fire])if(batch.count){
      batch.instanceMatrix.needsUpdate=true
      batch.geometry.attributes.color.needsUpdate=true
    }
  }
  reset(){
    for(const m of this.live.values())m.removeFromParent()
    this.live.clear()
    this.bursts.length=this.fog.count=this.fire.count=0
  }
  dispose(){
    this.reset()
    for(const geo of Object.values(this.models))geo.dispose()
    this.mat.dispose()
    for(const m of [this.fog,this.fire]){
      m.removeFromParent()
      m.geometry.dispose()
      m.material.map.dispose()
      m.material.dispose()
      m.dispose()
    }
  }
}

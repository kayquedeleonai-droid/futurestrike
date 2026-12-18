// Cosmetic effects only. The shot endpoint and hit are supplied by the simulation.
import * as T from './vendor/three.module.min.js'

const range=(a,b)=>a+Math.random()*(b-a)
const tau=2*Math.PI
const up=new T.Vector3(0,1,0),front=new T.Vector3(0,0,1)
const transform=new T.Object3D(),dir=new T.Vector3(),color=new T.Color()
const v=()=>new T.Vector3()

// Single procedurally generated stamp per material, varied by instance rotation.
function stamp(dust){
  const N=64, bytes=new Uint8Array(4*N*N)
  let seed=234
  for(let i=0;i<N*N;i++){
    const x=((i%N)+.5)/32-1, y=((i/N|0)+.5)/32-1
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    const grain=seed/4294967296, a=Math.atan2(y,x)
    const r=Math.hypot(x,y)*(1+.1*Math.sin(5*a)+.08*Math.cos(8*a)+.05*Math.sin(11*a)+.24*(grain-.5))
    const ring=r<.37?17+19*grain:r<.56?87+77*grain+57*y:41+32*grain
    const c=dust?255:ring
    const alpha=dust?Math.max(0,1-r*r)**2*(.53+.47*grain)
                     :r<.38?1:r<.56?.6+.37*grain:Math.max(0,1-r)**2*2
    bytes.set([c,c,dust?c:c*.94,255*alpha],4*i)
  }
  const map=new T.DataTexture(bytes,N,N)
  map.colorSpace=T.SRGBColorSpace
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.generateMipmaps=true
  map.needsUpdate=true
  return map
}

// A compact lathed shell, including extractor groove, mouth and hollow interior.
function casing(){
  const profile=[[0,-.023],[.007,-.023],[.007,-.021],[.0058,-.021],
    [.0058,-.019],[.0068,-.018],[.006,.013],[.0049,.017],[.0049,.023],
    [.0042,.023],[.0042,.016],[0,.016]]
  const geo=new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),9)
  const tint=[]
  for(let i=0;i<geo.attributes.position.count;i++){
    const j=i%profile.length
    const c=j>8?.11:j===2||j===7?1:j===3?.34:.78
    tint.push(c,c,c)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(tint,3))
  return geo
}

// Identify the struck collider face at the exact point, ignoring shots into the sky.
// This avoids a second, expensive raycast against all of the scenery meshes.
function face(boxes,e,n){
  const {tx:x,ty:y,tz:z}=e, eps=.002
  if(Math.abs(y)<eps){n.copy(up);return 'ground'}
  for(const b of boxes){
    const dx=x-b.x, dz=z-b.z
    if(y>b.h+eps||y<0||Math.abs(dx)>b.w*.5+eps||Math.abs(dz)>b.d*.5+eps)continue
    if(Math.abs(y-b.h)<eps&&e.y>y)n.copy(up)
    else if(Math.abs(Math.abs(dx)-b.w*.5)<eps&&(e.x-x)*dx>0)n.set(Math.sign(dx),0,0)
    else if(Math.abs(Math.abs(dz)-b.d*.5)<eps&&(e.z-z)*dz>0)n.set(0,0,Math.sign(dz))
    else continue
    // The warehouse shutters and navigation boards stand proud of the wall.
    if(b.kind==='hall'&&n.z&&b.w>=6.2){
      if(y<3.2&&Math.abs(dx-b.w*.5+2.39)<1.88)return 'shutter'
      if((b.tag==='02'||b.tag==='08')&&Math.abs(y-2.18)<.63&&Math.abs(dx+b.w*.5-2.45)<1.73)return 'sign'
    }
    return b.kind||'stone'
  }
  return null
}

export class ShotEffects {
  constructor(arena,map){
    this.arena=arena
    this.map=map
    this.normal=v()
    this.tmp=v()
    this.batches=[]
    const batch=(geo,mat,max)=>{
      const mesh=new T.InstancedMesh(geo,mat,max)
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
      mesh.frustumCulled=false
      mesh.count=0
      arena.add(mesh)
      this.batches.push(mesh)
      return mesh
    }
    this.marks=batch(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({
      map:stamp(false),transparent:true,alphaTest:.028,depthWrite:false,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1
    }),128)
    this.marks.renderOrder=1
    this.cases=batch(casing(),new T.MeshPhongMaterial({
      color:0xd4993c,specular:0xffe4a1,shininess:31,vertexColors:true
    }),24)
    this.chips=batch(new T.BoxGeometry(1,1,1),new T.MeshBasicMaterial(),144)
    this.chips.setColorAt(0,color.set(0xffffff))
    this.chips.instanceColor.setUsage(T.DynamicDrawUsage)
    // RGBA instance colors let each dusty puff dissipate on its own schedule.
    const puffGeo=new T.PlaneGeometry(1,1)
    this.tint=new T.InstancedBufferAttribute(new Float32Array(48*4),4)
    this.tint.setUsage(T.DynamicDrawUsage)
    puffGeo.setAttribute('color',this.tint)
    this.dust=batch(puffGeo,new T.MeshBasicMaterial({
      map:stamp(true),vertexColors:true,transparent:true,depthWrite:false
    }),48)
    this.dust.renderOrder=2
    const pool=m=>Array.from({length:m.instanceMatrix.count},()=>({p:v(),vel:v(),spin:v(),rot:v(),life:0}))
    this.bits=pool(this.chips)
    this.puffs=pool(this.dust)
    this.brass=pool(this.cases)
    this.reset()
  }
  reset(){
    for(const m of this.batches)m.count=0
    for(const pool of [this.bits,this.puffs,this.brass])for(const p of pool)p.life=0
    this.mi=this.bi=this.di=this.ci=0
  }
  shot(e,own,cam,velocity){
    if(e.weapon==='knife')return
    if(own&&cam){
      const q=this.brass[this.ci++%this.brass.length]
      const small=e.weapon==='pistol'||e.weapon==='smg'
      q.p.set(.142,-.106,small?-.44:-.385).applyQuaternion(cam.quaternion).add(cam.position)
      q.vel.set(range(1.55,2.2),range(.9,1.46),range(-.52,.1)).applyQuaternion(cam.quaternion)
      if(velocity)q.vel.add(dir.set(velocity.vx||0,velocity.vy||0,velocity.vz||0))
      q.rot.set(range(0,tau),range(0,tau),range(0,tau))
      q.spin.set(range(9,23),range(-14,14),range(7,18))
      q.life=1.8
      q.size=small?.62:1
    }
    if(e.hit)return
    const n=this.normal,kind=face(this.map.boxes,e,n)
    if(!kind)return
    const pt=this.tmp.set(e.tx,e.ty,e.tz)
    const metal=kind==='cargo'||kind==='metal'||kind==='shutter'||kind==='sign'
    const wood=kind==='wood'||kind==='case'||kind==='crate'&&this.map.id!=='polar'
    const side=kind==='shutter'?.123:kind==='sign'?.086:kind==='hall'?.027:wood?.038:.012
    pt.addScaledVector(n,n.y?.006:side)
    const size=(e.weapon==='sniper'?.20:.14)*range(.82,1.14)
    transform.position.copy(pt)
    transform.quaternion.setFromUnitVectors(front,n)
    transform.rotateZ(range(0,tau))
    transform.scale.set(size,size*range(.75,1),1)
    transform.updateMatrix()
    const marks=this.marks
    marks.setMatrixAt(this.mi++%marks.instanceMatrix.count,transform.matrix)
    marks.count=Math.min(this.mi,marks.instanceMatrix.count)
    marks.instanceMatrix.needsUpdate=true
    if(!own&&cam&&cam.position.distanceToSquared(pt)>32*32)return
    for(let i=0;i<6;i++){
      const q=this.bits[this.bi++%this.bits.length]
      q.glint=metal?i<4:!wood&&kind!=='ground'&&i===0
      q.p.copy(pt)
      q.vel.set(range(-1.25,1.25),range(-.4,1.7),range(-1.25,1.25))
      q.vel.addScaledVector(n,range(.45,1.8)-q.vel.dot(n))
      if(q.glint)q.vel.multiplyScalar(2.2)
      q.size=q.glint?range(.006,.013):range(.014,.036)
      q.life=q.span=q.glint?range(.065,.14):range(.15,.35)
      q.color=q.glint?0xffd36a:wood?0xb97a38:this.map.id==='polar'?0xc3ccd2:0xab8b65
    }
    for(let i=0;i<2;i++){
      const q=this.puffs[this.di++%this.puffs.length]
      q.p.copy(pt).addScaledVector(n,.048)
      q.vel.set(range(-.2,.2),range(.13,.49),range(-.2,.2)).addScaledVector(n,range(.18,.44))
      q.life=q.span=range(.29,.49)
      q.size=range(.46,.72)
      q.roll=range(0,tau)
      q.cam=cam
      q.color=metal?0xcac9be:wood?0xd3a467:this.map.id==='polar'?0xe5eef2:0xefd8b4
    }
  }
  update(dt){
    const t=Math.min(.1,Math.max(0,dt))
    const {chips,brass,cases,dust}=this
    cases.count=chips.count=dust.count=0
    for(const q of brass){
      if(q.life<=0)continue
      q.vel.y-=9.81*t
      q.p.addScaledVector(q.vel,t)
      q.rot.addScaledVector(q.spin,t)
      if(q.p.y<.007){
        q.p.y=.007
        q.vel.y*=-.32
        q.vel.multiplyScalar(.7)
        q.spin.multiplyScalar(.58)
        if(q.vel.y<.38){q.rot.set(0,q.rot.y,Math.PI/2);q.vel.setScalar(0);q.spin.setScalar(0)}
      }
      transform.position.copy(q.p)
      transform.rotation.set(q.rot.x,q.rot.y,q.rot.z,'YXZ')
      transform.scale.set(1,q.size,1).multiplyScalar(Math.min(1,q.life*5))
      transform.updateMatrix()
      cases.setMatrixAt(cases.count++,transform.matrix)
      q.life-=t
    }
    for(const q of this.bits){
      if(q.life<=0)continue
      const k=q.life/q.span,r=q.size*Math.sqrt(k)
      transform.position.copy(q.p).addScaledVector(q.vel,t*.35)
      transform.quaternion.setFromUnitVectors(up,dir.copy(q.vel).normalize())
      transform.scale.set(r,r*(q.glint?10:1.6),r*.62)
      transform.updateMatrix()
      chips.setMatrixAt(chips.count,transform.matrix)
      chips.setColorAt(chips.count++,color.set(q.color).multiplyScalar(q.glint?1.35*k:.88))
      q.p.addScaledVector(q.vel,t)
      q.vel.y-=t*8
      q.life=q.p.y<0?0:q.life-t
    }
    for(const q of this.puffs){
      if(q.life<=0)continue
      const k=q.life/q.span
      transform.position.copy(q.p)
      if(q.cam)transform.quaternion.copy(q.cam.quaternion)
      else transform.quaternion.identity()
      transform.rotateZ(q.roll)
      transform.scale.setScalar(q.size*(1.15-.9*k))
      transform.updateMatrix()
      dust.setMatrixAt(dust.count,transform.matrix)
      color.set(q.color)
      this.tint.setXYZW(dust.count++,color.r,color.g,color.b,.57*k*k)
      q.p.addScaledVector(q.vel,t)
      q.life-=t
    }
    if(dust.count)this.tint.needsUpdate=true
    if(chips.count)chips.instanceColor.needsUpdate=true
    for(const m of [chips,cases,dust])if(m.count)m.instanceMatrix.needsUpdate=true
  }
  dispose(){
    for(const m of this.batches){
      m.removeFromParent()
      m.material.map?.dispose()
      m.material.dispose()
      m.geometry.dispose()
      m.dispose()
    }
    this.batches.length=0
  }
}

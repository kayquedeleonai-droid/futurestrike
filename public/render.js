import * as T from './vendor/three.module.min.js'
import {buildWorld} from './world.js'
import {createWeapon,createSoldier,createViewModel,createBomb} from './models.js'
import {ShotEffects} from './effects.js'
import {GrenadeFX} from './grenade-fx.js'
import {recoil,eyeHeight} from './shared.js'

const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const temp=new T.Vector3()
let renderer,arena,showcase,model,gunCam,arms,cam,world,armScene,bomb
let w=0,h=0,sc=0,bob=0,cameraHeight=1.6
const soldiers=new Map(),loot=new Map(),cache=new Map()
let effects,grenades,bag
export function clearRound(){
  effects?.reset();grenades?.reset()
  for(const mesh of loot.values())arena.remove(mesh)
  loot.clear()
}
export function grenadeEvent(e){grenades?.event(e)}
// Classic FOV is the horizontal angle in 4:3. Wider screens reveal the sides.
const vertical=angle=>360/Math.PI*Math.atan(.75*Math.tan(angle*Math.PI/360))
function lights(scene){
  scene.add(new T.HemisphereLight(0xe3f1ff,0xe1c9b0,2.05))
  const a=new T.DirectionalLight(0xffe3c3,2.25),b=new T.DirectionalLight(0xc5deff,1.3)
  a.position.set(-3,5,-2);b.position.set(3,2,3);scene.add(a,b)
}
export function initRenderer(){
  if(renderer)return
  renderer=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'})
  renderer.setClearColor(0,0);renderer.autoClear=false
  cam=new T.PerspectiveCamera(72,1,.04,330)
  cam.rotation.order='YXZ'
  gunCam=new T.PerspectiveCamera(62,1,.01,8)
  armScene=new T.Scene();lights(armScene)
  arms=createViewModel();armScene.add(arms)
  showcase=new T.Scene();lights(showcase)
}
export function showroom(parent,id){
  initRenderer()
  parent.appendChild(renderer.domElement)
  if(model)showcase.remove(model)
  const gun=createWeapon(id),box=new T.Box3().setFromObject(gun)
  const size=box.getSize(new T.Vector3()),len=Math.max(size.z,size.y)
  gun.position.copy(box.getCenter(temp)).multiplyScalar(-1)
  model=new T.Group();model.name=id;model.add(gun);model.scale.setScalar(2.4/len);showcase.add(model)
  w=0
}
export function showFrame(parent,time){
  const x=parent.clientWidth,y=parent.clientHeight
  if(x===0||!model)return
  if(x!==w||y!==h){
    w=x;h=y;renderer.setSize(x,y,false)
    cam.aspect=x/y;cam.fov=36;cam.updateProjectionMatrix()
    cam.position.set(0,0,Math.max(2.45,4.7/cam.aspect));cam.rotation.set(0,0,0,'YXZ')
  }
  model.rotation.set(-.03,(model.name==='c4'?0:1.24)+Math.sin(time*.55)*.35,.1,'YXZ')
  renderer.clear();renderer.render(showcase,cam)
}
export function loadWorld(parent,map){
  initRenderer()
  w=0;bob=0;cameraHeight=1.6;cam.fov=72
  parent.appendChild(renderer.domElement)
  effects?.dispose();grenades?.dispose();loot.clear()
  if(arena)world.remove(arena)
  if(!cache.has(map.id)){
    const scene=new T.Scene()
    buildWorld(scene,map)
    cache.set(map.id,scene)
  }
  world=cache.get(map.id)
  arena=new T.Group();world.add(arena)
  bomb=createBomb();arena.add(bomb)
  bomb.visible=false
  soldiers.clear()
  effects=new ShotEffects(arena,map)
  grenades=new GrenadeFX(arena)
  bag=createBomb()
  bag.visible=false;arena.add(bag)
}
export function tracer(e,own,player){
  if(!effects||e.weapon==='knife')return
  effects.shot(e,own,cam,player)
  for(const pellet of e.pellets||[])effects.shot({...e,...pellet},false,cam)
}
function groundItems(s){
  bag.visible=!!s.drop
  if(s.drop)bag.position.set(s.drop.x,s.drop.y||0,s.drop.z)
  const active=new Set()
  for(const item of s.weapons||[]){
    active.add(item.id)
    let model=loot.get(item.id)
    if(!model){
      model=createWeapon(item.weapon)
      model.rotation.set(0,(item.id%12)*.57,Math.PI/2,'YXZ')
      arena.add(model);loot.set(item.id,model)
    }
    model.position.set(item.x,(item.y||0)+.065,item.z)
  }
  for(const [id,model] of loot)if(!active.has(id)){arena.remove(model);loot.delete(id)}
}
export function drawScene(g,dt,time){
  const {s,view,flashes}=g
  const W=g.W,H=g.H,scale=g.cfg.quality
  if(W!==w||H!==h||sc!==scale){
    w=W;h=H;sc=scale
    renderer.setSize(Math.floor(W*scale),Math.floor(H*scale),false)
    cam.aspect=gunCam.aspect=W/H;gunCam.updateProjectionMatrix()
  }
  const playing=view.id===g.id&&view.hp>0
  const yaw=playing?g.yaw:view.yaw,pitch=playing?g.pitch:view.pitch
  const aim=playing&&g.aim&&view.weapon==='sniper'&&view.reload<0
  const scoped=g.scoped=aim&&view.weapon==='sniper'
  const flash=flashes.get(view.id)||0
  bob+=dt*view.speed*2.6
  const [side,up]=recoil(view.weapon,view.burst,view.crouch)
  const impulse={shotgun:.056,rifle:.021,carbine:.016,smg:.009,sniper:.033,pistol:.024}
  const kick=flash*flash*(impulse[view.weapon]||0)
  cameraHeight+=(eyeHeight(view)-cameraHeight)*(1-Math.exp(-dt*26))
  cam.position.set(view.x,view.y+cameraHeight+.014*Math.sin(bob*2)*clamp(view.speed/5,0,1),view.z)
  cam.rotation.set(pitch+kick+up*.75,yaw+side*.72,side*.18,'YXZ')
  const target=scoped?19:vertical(g.cfg.fov)
  cam.fov+=(target-cam.fov)*(1-Math.exp(-dt*29))
  cam.updateProjectionMatrix()
  const have=new Set()
  for(const p of s.players){
    have.add(p.id)
    let m=soldiers.get(p.id)
    if(!m){
      m=createSoldier(p.team);arena.add(m);soldiers.set(p.id,m);m.position.set(p.x,p.y,p.z)
    }
    m.visible=p.id!==view.id&&Math.hypot(view.x-p.x,view.z-p.z)>.31
    temp.set(p.x,p.y,p.z)
    if(m.position.distanceToSquared(temp)>4)m.position.copy(temp)
    else m.position.lerp(temp,1-Math.exp(-dt*31))
    m.rotation.y=p.yaw
    if(m.visible)m.userData.update({...p,dt,time,dead:!p.hp,flash:flashes.get(p.id)||0})
  }
  for(const [id,m] of soldiers)if(!have.has(id)){arena.remove(m);soldiers.delete(id)}
  bomb.visible=!!s.bomb
  if(s.bomb){bomb.userData.update?.(s.remaining);bomb.position.set(s.bomb.x,0,s.bomb.z);bomb.getObjectByName('led').visible=Math.sin(10*time)>0}
  groundItems(s)
  effects.update(dt)
  grenades.update(s,dt,cam)
  renderer.clear();renderer.render(world,cam)
  if(view.hp&&!scoped){
    renderer.clearDepth()
    if(gunCam.fov!==g.cfg.gunFov){gunCam.fov=g.cfg.gunFov;gunCam.updateProjectionMatrix()}
    const handed=g.cfg.left?-1:1
    arms.scale.x=handed
    arms.position.set(handed*g.cfg.offset*.001,g.cfg.height*.001,0)
    arms.rotation.y=handed*g.cfg.angle*Math.PI/180
    arms.userData.update({...view,time,dt,flash,aim,swayX:g.mx,swayY:g.my})
    renderer.render(armScene,gunCam)
  }
  g.mx=g.my=0
  g.labels=[]
  for(const p of s.players){
    if(p.id===view.id||p.team!==view.team||!p.hp)continue
    const pt=soldiers.get(p.id).position
    temp.copy(pt);temp.y+=eyeHeight(p)+.49
    const distance=temp.distanceTo(cam.position)
    temp.project(cam)
    if(temp.z>0&&temp.z<1&&Math.abs(temp.x)<1&&Math.abs(temp.y)<1)
      g.labels.push({name:p.name,id:p.id,c4:p.c4,u:(temp.x+1)*.5,v:(1-temp.y)*.5,distance})
  }
}

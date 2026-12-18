// Shared simulation for the server and offline matches. All quantities are game units.
import {eyeHeight,WEAPONS} from './shared.js'

const specs = Object.freeze({
  he:    {delay:1.55},
  flash: {delay:1.28},
  smoke: {delay:1.75}
})
const R=.085, SMOKE_TIME=13
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
const round=v=>Math.round(v*1000)/1000
const eyes=p=>(p.y||0)+eyeHeight(p)

export function buyGrenade(p,id){
  if(!Object.hasOwn(specs,id))return 'Item indisponível.'
  if(p.grenades?.[id])return 'Você já tem essa granada.'
  if(p.money<WEAPONS[id].price)return 'Saldo insuficiente.'
  p.grenades??={he:0,flash:0,smoke:0}
  p.grenades[id]=1
  p.money-=WEAPONS[id].price
  return ''
}

function event(game,g,type){
  const {id,weapon,key,x,y,z}=g
  game.events.push({type,id,weapon,key,x,y,z})
}

export function toss(game,p){
  const weapon=p.weapon
  if(!Object.hasOwn(specs,weapon)||p.grenades?.[weapon]!==1||p.hp<=0)return 'Granada indisponível.'
  p.grenades[weapon]=0
  const key=game.projectileSerial=(game.projectileSerial||0)+1
  const yaw=p.yaw||0, pitch=clamp((p.pitch||0)+.17,-1.45,1.54)
  const speed=17.5, forward=speed*Math.cos(pitch)
  const g={key,id:p.id,team:p.team,weapon,x:p.x,y:eyes(p)-.11,z:p.z,
    vx:-Math.sin(yaw)*forward+(p.vx||0)*.65,
    vy:Math.sin(pitch)*speed+(p.vy||0)*.48,
    vz:-Math.cos(yaw)*forward+(p.vz||0)*.65,
    t:specs[weapon].delay,rest:false}
  game.projectiles.push(g)
  event(game,g,'throw')
  return ''
}

// Resolve each axis independently, including the top of low cover. The game
// clock is subdivided to prevent a fast projectile skipping thin corners.
function advance(g,map,dt){
  if(g.rest)return
  const [left,near,right,far]=map.bounds
  const count=Math.ceil(dt*Math.max(100,Math.hypot(g.vx,g.vy,g.vz)/.11))
  const h=dt/count
  for(let n=0;n<count;n++){
    g.vy-=18*h
    let floor=R
    for(const b of map.boxes){
      if(g.y>=b.h+R-.0001&&Math.abs(g.x-b.x)<b.w*.5+R&&Math.abs(g.z-b.z)<b.d*.5+R)
        floor=Math.max(floor,b.h+R)
    }
    g.y+=g.vy*h
    if(g.y<=floor){
      g.y=floor
      g.vy=g.vy<-.95?-g.vy*.38:0
      const drag=g.vy===0?Math.exp(-h*6.4):.71
      g.vx*=drag;g.vz*=drag
      if(!g.vy&&Math.hypot(g.vx,g.vz)<.14){g.vx=g.vz=0;g.rest=true;return}
    }
    let x=g.x+g.vx*h,z=g.z+g.vz*h
    if(x<left+R||x>right-R){x=clamp(x,left+R,right-R);g.vx*=-.52}
    if(z<near+R||z>far-R){z=clamp(z,near+R,far-R);g.vz*=-.52}
    for(const b of map.boxes){
      if(g.y>=b.h+R-.0001)continue
      const w=b.w*.5+R,d=b.d*.5+R
      if(Math.abs(x-b.x)>=w||Math.abs(z-b.z)>=d)continue
      if(Math.abs(g.x-b.x)>=w-.0001){
        x=b.x+Math.sign(g.x-b.x)*(w+.00001)
        g.vx*=-.55;g.vz*=.86;g.vy*=.9
      }else{
        z=b.z+Math.sign(g.z-b.z)*(d+.00001)
        g.vz*=-.55;g.vx*=.86;g.vy*=.9
      }
    }
    g.x=x;g.z=z
  }
}

// A 3D segment test lets low cover shield a player below the top of the obstacle.
function covered(map,g,p,y){
  const ix=1/(p.x-g.x||1e-9),iz=1/(p.z-g.z||1e-9),dy=y-g.y
  for(const b of map.boxes){
    const a=(b.x-b.w*.5-g.x)*ix, c=(b.x+b.w*.5-g.x)*ix
    const d=(b.z-b.d*.5-g.z)*iz, f=(b.z+b.d*.5-g.z)*iz
    const start=Math.max(0,Math.min(a,c),Math.min(d,f))
    const end=Math.min(1,Math.max(a,c),Math.max(d,f))
    if(start<end&&g.y+dy*(dy>=0?start:end)<b.h)return true
  }
  return false
}

export function smokeBlocked(game,p,q){
  if(!game.smokes?.length)return false
  const y=eyes(p),dx=q.x-p.x,dy=(eyes(q)-y)*1.35,dz=q.z-p.z
  const len=dx*dx+dy*dy+dz*dz
  for(const cloud of game.smokes){
    const x=cloud.x-p.x,h=(cloud.y-y)*1.35,z=cloud.z-p.z
    const u=clamp((x*dx+h*dy+z*dz)/(len||1),0,1)
    if((x-u*dx)**2+(h-u*dy)**2+(z-u*dz)**2<cloud.r**2)return true
  }
  return false
}

function burst(game,g){
  event(game,g,'detonate')
  if(g.weapon==='smoke'){
    game.smokes.push({key:g.key,id:g.id,x:g.x,y:g.y+1.12,z:g.z,r:.32,t:SMOKE_TIME})
    return
  }
  const flash=g.weapon==='flash'
  for(const p of game.players){
    if(!p.hp||(!flash&&p.team===g.team&&p.id!==g.id))continue
    const y=eyes(p)-(flash?0:.62)
    const x=g.x-p.x,dy=g.y-y,z=g.z-p.z
    const d=Math.hypot(x,dy,z)
    if(d>=(flash?21:7.8)||covered(game.map,g,p,y))continue
    if(flash){
      const yaw=p.yaw||0,pitch=p.pitch||0
      const facing=((-x*Math.sin(yaw)-z*Math.cos(yaw))*Math.cos(pitch)+dy*Math.sin(pitch))/(d||1)
      if(facing<.54||smokeBlocked(game,p,{x:g.x,y:g.y-1.6,z:g.z}))continue
      const duration=round(3.3*clamp((facing-.5)*2,0,1)*clamp((21-d)/14,0,1))
      if(duration<.08)continue
      p.blindUntil=Math.max(p.blindUntil||0,game.clock+duration)
      game.events.push({type:'blind',id:p.id,duration})
    }else{
      const amount=Math.round(119*(1-d/7.8))
      if(amount>0)game.blastDamage(g.id,p,amount,'he')
    }
  }
}

export function tickGrenades(game,dt){
  for(let i=game.smokes.length-1;i>=0;i--){
    const s=game.smokes[i]
    s.t-=dt
    if(s.t<=0){game.smokes.splice(i,1);continue}
    const growth=Math.min(1,(SMOKE_TIME-s.t)/.82)
    s.r=(.32+3.28*(1-(1-growth)**2))*Math.min(1,s.t/1.8)
  }
  for(let i=game.projectiles.length-1;i>=0;i--){
    const g=game.projectiles[i]
    advance(g,game.map,Math.min(dt,g.t))
    g.t-=dt
    if(g.t>1e-7)continue
    game.projectiles.splice(i,1)
    burst(game,g)
  }
}

export function grenadeState(game){
  const position=g=>({key:g.key,id:g.id,x:round(g.x),y:round(g.y),z:round(g.z),t:round(g.t)})
  return {grenades:game.projectiles.map(g=>({...position(g),weapon:g.weapon})),
    smokes:game.smokes.map(s=>({...position(s),r:round(s.r)}))}
}

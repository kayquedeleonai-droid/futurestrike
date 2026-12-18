// Shared by the authoritative server, offline simulation and client prediction.
export const THROWABLES=['he','flash','smoke']
const utility={mag:1,reserve:0,damage:0,interval:1,reload:0,range:0,spread:0,auto:false,speed:5.8}
export const WEAPONS = {
  he:{...utility,name:'Granada HE',price:300},
  flash:{...utility,name:'Granada de luz',price:200},
  smoke:{...utility,name:'Fumaça',price:300},
  c4:{...utility,name:'C4',price:0},
  shotgun:{name:'P-12',price:1650,mag:8,reserve:32,damage:21,interval:.87,reload:2.6,range:45,spread:.053,auto:false,speed:5.25},
  carbine:{name:'C-16',price:2950,mag:30,reserve:90,damage:32,interval:.09,reload:2.16,range:90,spread:.004,auto:true,speed:5.18},
  knife: {name:'Faca', price:0, mag:1,reserve:0,damage:58,interval:.46,reload:0,range:2.15,spread:0,auto:true,speed:6.2},
  pistol:{name:'K9',price:0,mag:15,reserve:60,damage:34,interval:.21,reload:1.48,range:65,spread:.006,auto:false,speed:5.85},
  smg:{name:'Viper',price:1250,mag:30,reserve:120,damage:23,interval:.071,reload:1.86,range:61,spread:.016,auto:true,speed:5.65},
  rifle:{name:'AR-41',price:2700,mag:30,reserve:90,damage:36,interval:.103,reload:2.22,range:90,spread:.0045,auto:true,speed:5.15},
  sniper:{name:'Lynx',price:3450,mag:5,reserve:25,damage:123,interval:1.18,reload:2.7,range:105,spread:.001,auto:false,speed:4.6}
}
export const eyeHeight=p=>p.crouch?1.08:1.6
const clamp=(a,b,c)=>Math.min(c,Math.max(a,b))
const R=.34
export function move(p,cmd,map,dt){
  const {yaw,pitch}=cmd
  p.yaw=yaw; p.pitch=pitch
  p.crouch=!!cmd.crouch
  if(cmd.jump&&p.grounded){p.vy=6.94;p.grounded=false}
  const l=Math.hypot(cmd.f,cmd.s)||1
  const speed=(WEAPONS[p.weapon]?.speed||5.15)*(p.crouch?.43:cmd.walk?.52:cmd.aim&&p.weapon==='sniper'?.68:1)/Math.max(1,l)
  const c=Math.cos(yaw),s=Math.sin(yaw)
  const blend=1-Math.exp(-(p.grounded?26:4.2)*dt)
  p.vx+=((cmd.s*c-cmd.f*s)*speed-p.vx)*blend
  p.vz+=((-cmd.f*c-cmd.s*s)*speed-p.vz)*blend
  p.vy-=20*dt
  const old=p.y
  p.y+=dt*p.vy
  let floor=0
  p.x+=p.vx*dt; p.z+=p.vz*dt
  // Rounded corners allow sliding past cover. A descending player may
  // land on top of low cover, but cannot walk through its sides.
  for(let i=0;i<map.boxes.length;i++){
    const b=map.boxes[i],w=b.w*.5,d=b.d*.5
    if(Math.abs(p.x-b.x)>w+R||Math.abs(p.z-b.z)>d+R)continue
    const dx=p.x-clamp(p.x,b.x-w,b.x+w),dz=p.z-clamp(p.z,b.z-d,b.z+d)
    const rr=dx*dx+dz*dz
    if(rr>R*R)continue
    if(old>=b.h-.001){floor=Math.max(floor,b.h); continue}
    if(p.y>=b.h)continue
    if(rr>0){
      const dist=Math.sqrt(rr),nx=dx/dist,nz=dz/dist
      p.x+=nx*(R-dist);p.z+=nz*(R-dist)
      const into=Math.min(0,nx*p.vx+nz*p.vz)
      p.vx-=nx*into;p.vz-=nz*into
    }
  }
  p.grounded=p.y<=floor&&p.vy<=0
  if(p.grounded){p.y=floor;p.vy=0}
  p.speed=Math.hypot(p.vx,p.vz)
}

// Direction of the next shot, in radians. Same curve for the player camera
// and the server. The simulation decays burst strength between shots.
export function recoil(id,burst=0,crouch=false){
  const weight=({rifle:1,carbine:.76,pistol:.62,smg:.51})[id]||0
  const n=Math.min(8,burst)
  const v=weight*(crouch?.74:1)
  return [v*.013*Math.sin(n*1.13)*Math.min(1,n/4),v*(.0049*n+.008*Math.min(1,n/5))]
}
export const radio=['Vamos pelo A!','Vamos pelo B!','Preciso de cobertura!','Posição segura.']

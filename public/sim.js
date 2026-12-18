// Authoritative match simulation. The LAN server and practice mode share this
// implementation. Clients submit intent only; all hits and purchases resolve here.
import { WEAPONS, move, eyeHeight } from './shared.js'

const BUY = 10, LIVE = 95, PLANTED = 30, PLANT = 2.5, DISARM = 4
const END = 4, MATCH = 8, GOAL = 5, SLOTS = 5
const TEAMS = ['atk', 'def']
const NICKS = ['Tuca', 'Caju', 'Onça', 'Faísca', 'Baiano', 'Lince', 'Gaia', 'Bento', 'Nina', 'Sombra']
const TAU = Math.PI * 2
const clamp = (v, a, b) => Math.max(a, Math.min(b, v))
const rnd = (min,max) => min + (max-min)*Math.random()
const finite = x => Number.isFinite(x) ? x : 0
const dist = (a,b) => Math.hypot(b.x-a.x, b.z-a.z)
const turn = (from, to) => Math.atan2(Math.sin(to-from), Math.cos(to-from))
const height = p => p.y + eyeHeight(p)
const money = (p,amount) => { p.money=clamp(p.money+amount,0,16000) }
const primary = w => w==='smg' || w==='rifle' || w==='sniper'

// Slab intersections. Returns distance along the ray, or limit on a miss.
// Navigation casts use unit segments with a clearance margin and a fixed height.
function trace(boxes,x,y,z,dx,dy,dz,limit,pad=0) {
  const ix=1/(dx || 1e-12), iy=1/(dy || 1e-12), iz=1/(dz || 1e-12)
  const floor = dy<0 ? -y/dy : Infinity
  limit=Math.min(limit,floor)
  for (const b of boxes) {
    const a=(b.x0-pad-x)*ix, c=(b.x1+pad-x)*ix
    let lo=Math.max(0,Math.min(a,c)), hi=Math.min(limit,Math.max(a,c))
    if (hi<lo) continue
    const d=(b.z0-pad-z)*iz, e=(b.z1+pad-z)*iz
    lo=Math.max(lo,Math.min(d,e))
    hi=Math.min(hi,Math.max(d,e))
    if (hi<lo) continue
    if (dy>=0 && y>b.h) continue
    if (dy) {
      const g=(b.h-y)*iy
      if (dy<0) lo=Math.max(lo,g)
      else hi=Math.min(hi,g)
    }
    if (hi>=lo) limit=lo
  }
  return limit
}

// Each map is constant. Build a visibility graph once, with routes around
// expanded obstacle corners so movement uses the same clearance as players.
const cache = new WeakMap()
function navigation(map) {
  if (cache.has(map)) return cache.get(map)
  const boxes=map.boxes.map(b=>({x0:b.x-b.w/2,x1:b.x+b.w/2,z0:b.z-b.d/2,z1:b.z+b.d/2,h:b.h}))
  const [x0,z0,x1,z1]=map.bounds
  const open=(a,b,pad=.4) => trace(boxes,a.x,.1,a.z,b.x-a.x,0,b.z-a.z,1,pad)>=1
  const valid=p=>p.x>x0 && p.x<x1 && p.z>z0 && p.z<z1 && open(p,p)
  const nodes=[]
  for (const b of boxes) for (const x of [b.x0-.72,b.x1+.72]) for (const z of [b.z0-.72,b.z1+.72]) {
    if (valid({x,z})) nodes.push({x,z,i:nodes.length})
  }
  const n=nodes.length
  const lengths=Array.from({length:n},()=>new Float64Array(n).fill(Infinity))
  const next=Array.from({length:n},()=>new Int16Array(n).fill(-1))
  for (const a of nodes) for (const b of nodes) if (open(a,b)) {
    lengths[a.i][b.i]=dist(a,b)
    next[a.i][b.i]=b.i
  }
  for (let k=0;k<n;k++) for (let i=0;i<n;i++) {
    const t=lengths[i][k]
    if (t===Infinity) continue
    for (let j=0;j<n;j++) if (t+lengths[k][j]<lengths[i][j]) {
      lengths[i][j]=t+lengths[k][j]
      next[i][j]=next[i][k]
    }
  }
  function route(a,b) {
    if (open(a,b,.34)) return [b]
    let best=Infinity, start=-1, end=-1
    const arrivals=nodes.filter(v=>open(v,b,.34))
    for (const u of nodes) if (open(a,u,.335)) {
      const begin=dist(a,u)
      for (const v of arrivals) {
        const d=begin+lengths[u.i][v.i]+dist(v,b)
        if (d<best) { best=d; start=u.i; end=v.i }
      }
    }
    const path=[]
    if (start>=0) for (let i=start; i>=0 && path.length<n;i=next[i][end]) {
      path.push(nodes[i])
      if (i===end) break
    }
    path.push(b)
    return path
  }
  function near(p,min,max) {
    for (let i=0;i<20;i++) {
      const angle=rnd(0,TAU), r=rnd(min,max)
      const point={x:p.x+r*Math.cos(angle),z:p.z+r*Math.sin(angle)}
      if (valid(point) && open(point,p,.1)) return point
    }
    return {x:p.x,z:p.z}
  }
  const nav={boxes,open,route,near}
  cache.set(map,nav)
  return nav
}

// The head and body have separate hit volumes. A wall hit always wins if nearer.
function hitActor(p,x,y,z,dx,dy,dz,limit,melee) {
  const ax=p.x-x, az=p.z-z, ay=height(p)+.025-y
  const radial=ax*dx+az*dz, dot=radial+ay*dy
  const headRadius=melee?.32:.2
  const delta=dot*dot-(ax*ax+ay*ay+az*az-headRadius*headRadius)
  if (delta>=0 && dot>0 && dot-Math.sqrt(delta)<limit)
    return {t:Math.max(0,dot-Math.sqrt(delta)),head:!melee}
  const radius=melee?.52:.315
  const a=dx*dx+dz*dz
  const b=radial*radial-a*(ax*ax+az*az-radius*radius)
  if (b<0) return null
  const s=Math.sqrt(b)
  let lo=Math.max(.001,(radial-s)/(a||1e-12)), hi=Math.min(limit,(radial+s)/(a||1e-12))
  if (hi<lo) return null
  const top=ay-.10, bottom=p.y-y
  if (dy!==0) {
    lo=Math.max(lo,Math.min(top/dy,bottom/dy))
    hi=Math.min(hi,Math.max(top/dy,bottom/dy))
  } else if (bottom>0 || top<0) return null
  if (hi>=lo) return {t:lo,head:false}
  return null
}

function input(yaw=0) {
  return {f:0,s:0,yaw,pitch:0,fire:false,jump:false,crouch:false,walk:false,use:false,aim:false,seq:0}
}
function give(p,w) {
  p.stock[w]={mag:WEAPONS[w].mag,reserve:WEAPONS[w].reserve}
  if (primary(w)) p.primary=w
}
function equip(p,w) {
  if (w===p.weapon) return
  p.weapon=w
  p.reloadLeft=0
  p.cooldown=Math.max(p.cooldown,.19)
  p.burst=0
  p.trigger=false
}
function reload(p) {
  const w=WEAPONS[p.weapon], ammo=p.stock[p.weapon]
  if (!p.reloadLeft && p.weapon!=='knife' && ammo.mag<w.mag && ammo.reserve>0) p.reloadLeft=w.reload
}
function fresh(p) {
  p.kills=0
  p.deaths=0
  p.money=4200
  p.armor=0
  p.primary=null
  p.stock={}
}
function spawn(p,map,keep=false) {
  const pos=map.spawns[p.team][p.slot], yaw=p.team==='atk'?0:Math.PI
  if (!keep) { p.primary=null; p.armor=0; p.stock={} }
  give(p,'pistol')
  give(p,'knife')
  if (p.primary) give(p,p.primary)
  Object.assign(p,{x:pos.x,z:pos.z,y:0,vx:0,vy:0,vz:0,speed:0,yaw,pitch:0,
    grounded:true,crouch:false,hp:100,weapon:p.primary||'pistol',reloadLeft:0,cooldown:0,burst:0,
    trigger:false,press:false,leap:false,cmd:input(yaw),seq:0,silence:0,progress:0,using:null,brain:null})
}
function purchase(p,w) {
  if (w==='armor') {
    if (p.armor>=100) return 'Seu colete já está completo.'
    if (p.money<650) return 'Saldo insuficiente.'
    p.armor=100
    money(p,-650)
  } else if (primary(w)) {
    if (p.primary===w) return 'Você já tem essa arma.'
    const price=WEAPONS[w].price
    if (p.money<price) return 'Saldo insuficiente.'
    money(p,-price)
    if (p.primary) delete p.stock[p.primary]
    give(p,w)
    equip(p,w)
  } else return 'Item indisponível.'
  return ''
}

function damage(p,v,head,w) {
  let amount=WEAPONS[w].damage
  if (head) amount*=4
  if (v.armor && w!=='knife') {
    const absorbed=Math.min(v.armor,amount*(w==='sniper'?.12:.25))
    v.armor=Math.max(0,v.armor-Math.ceil(absorbed))
    amount-=absorbed
  }
  v.hp=Math.max(0,v.hp-Math.round(amount))
  if (!v.hp) {
    v.deaths++
    p.kills++
    money(p,w==='knife'?900:300)
    v.armor=0
    v.reloadLeft=v.speed=v.progress=v.vx=v.vy=v.vz=0
    v.using=null
  }
}

export class Game {
  constructor(map,bots=true) {
    this.map=map
    this.nav=navigation(map)
    this.bots=!!bots
    this.players=[]
    this.events=[]
    this.clock=0
    this.reset()
    if (bots) for (const team of TEAMS) for (let slot=0;slot<SLOTS;slot++) this.addBot(team,slot)
  }
  reset() {
    this.phase='waiting'
    this.remaining=0
    this.round=1
    this.score={atk:0,def:0}
    this.winner=null
    this.reason=''
    this.bomb=null
    this.planter=null
    for (const p of this.players) { fresh(p); spawn(p,this.map) }
  }
  addBot(team,slot,old) {
    const i=slot+(team==='atk'?0:SLOTS)
    const p={team,slot,id:'bot-'+i,bot:true,name:NICKS[i]}
    if (old) {
      Object.assign(p,{...old,...p,kills:0,deaths:0,cmd:input(old.yaw),press:false,leap:false,seq:0,brain:null,progress:0,using:null})
    } else {
      fresh(p)
      spawn(p,this.map)
    }
    this.players.push(p)
  }
  add(id,name,team='auto') {
    if (this.players.some(p=>p.id===id)) return false
    const humans=this.players.filter(p=>!p.bot)
    const count=t=>humans.filter(p=>p.team===t).length
    if (!TEAMS.includes(team)) team=count('atk')<=count('def')?'atk':'def'
    if (count(team)>=SLOTS) return false
    let p=this.players.filter(x=>x.team===team&&x.bot).sort((a,b)=>b.hp-a.hp)[0]
    if (!p) {
      let slot=0
      while (this.players.some(x=>x.team===team&&x.slot===slot)) slot++
      p={team,slot}
      this.players.push(p)
      fresh(p)
      spawn(p,this.map)
      // Do not add a fresh life halfway through a live human-only round.
      if (this.phase==='planted' || this.phase==='live') p.hp=0
    } else if (this.phase==='buy') {
      fresh(p)
      spawn(p,this.map)
    }
    Object.assign(p,{id,name,bot:false,kills:0,deaths:0,seq:0,cmd:input(p.yaw),
      press:false,leap:false,trigger:false,brain:null,progress:0,using:null,silence:0})
    if (this.phase==='waiting' && this.ready()) this.begin()
    return true
  }
  remove(id) {
    const i=this.players.findIndex(p=>p.id===id&&!p.bot)
    if (i<0) return
    const [p]=this.players.splice(i,1)
    if (this.bots) this.addBot(p.team,p.slot,p)
    if (!this.ready()) this.reset()
  }
  ready() {
    return this.players.some(p=>!p.bot) && TEAMS.every(t=>this.players.some(p=>p.team===t))
  }
  begin() {
    this.phase='buy'
    this.remaining=BUY
    this.winner=null
    this.reason=''
    this.bomb=null
    this.planter=null
    this.main=Math.random()<.5?0:1
    this.events.push({type:'round'})
    for (const p of this.players) {
      spawn(p,this.map,p.hp>0)
      if (p.bot) {
        if (!p.primary) {
          const w=p.slot===4?'sniper':Math.random()<.25?'smg':'rifle'
          if (purchase(p,w)) purchase(p,'smg')
        }
        if (p.armor<50) purchase(p,'armor')
      }
    }
  }
  input(id,cmd) {
    const p=this.players.find(p=>p.id===id&&!p.bot)
    if (!p || !cmd || typeof cmd!=='object') return
    if (cmd.fire && !p.cmd.fire) p.press=true
    if (cmd.jump && !p.cmd.jump) p.leap=true
    p.cmd={f:clamp(finite(cmd.f),-1,1),s:clamp(finite(cmd.s),-1,1),
      yaw:finite(cmd.yaw)%TAU,pitch:clamp(finite(cmd.pitch),-1.55,1.55),
      fire:!!cmd.fire,jump:!!cmd.jump,crouch:!!cmd.crouch,walk:!!cmd.walk,use:!!cmd.use,aim:!!cmd.aim,
      seq:Number.isSafeInteger(cmd.seq)?cmd.seq:0}
    p.silence=0
  }
  action(id,type,value) {
    const p=this.players.find(q=>q.id===id&&!q.bot)
    if (!p || p.hp<=0) return 'Aguarde a próxima rodada.'
    if (this.phase==='end'||this.phase==='match') return 'Rodada encerrada.'
    if (type==='buy') {
      if (this.phase!=='buy' && this.phase!=='waiting') return 'Tempo de compra encerrado.'
      return purchase(p,value)
    }
    if (type==='reload') reload(p)
    if (type==='equip' && (value==='knife'||value==='pistol'||(value&&value===p.primary))) equip(p,value)
    return ''
  }
  sight(a,b) {
    return trace(this.nav.boxes,a.x,height(a),a.z,b.x-a.x,height(b)-height(a),b.z-a.z,1)>=1
  }
  bot(p,dt) {
    const t=this.clock, bomb=this.bomb, attack=p.team==='atk'
    const brain=p.brain ||= {target:null,scan:0,fireAt:t,strafing:0,path:[],tactic:'',retry:0,stuck:t+.5}
    const cmd=input(p.yaw)
    const available=w=>w&&(p.stock[w].mag||p.stock[w].reserve)
    if (p.weapon==='knife'||!available(p.weapon)) {
      equip(p,available(p.primary)?p.primary:available('pistol')?'pistol':'knife')
    }
    const {mag}=p.stock[p.weapon]
    if (!mag || (mag<WEAPONS[p.weapon].mag*.4&&!brain.target)) reload(p)
    if (t>=brain.scan) {
      brain.scan=t+rnd(.12,.22)
      let best=null, cost=Infinity
      for (const enemy of this.players) {
        if (!enemy.hp || enemy.team===p.team) continue
        const d=dist(p,enemy)
        const angle=turn(p.yaw,Math.atan2(p.x-enemy.x,p.z-enemy.z))
        // Running or shooting behind the bot can alert it at close range.
        if (Math.abs(angle)>1.3 && d>5 && !(d<17 && (enemy.cooldown>0 || enemy.speed>3.5))) continue
        const score=d+(enemy!==brain.target?4:0)
        if (score<cost && this.sight(p,enemy)) { cost=score; best=enemy }
      }
      if (best!==brain.target) {
        brain.target=best
        brain.fireAt=t+rnd(.45,1.05)
        brain.n=0
      }
    }
    const e=brain.target
    if (e && e.hp && !(p.progress>.4 && !attack) && this.sight(p,e)) {
      const dx=e.x-p.x,dz=e.z-p.z,d=Math.hypot(dx,dz)
      const yaw=Math.atan2(-dx,-dz)
      const pitch=Math.atan2(height(e)-height(p)-.32,d)
      cmd.yaw+=clamp(turn(p.yaw,yaw),-dt*6,dt*6)
      cmd.pitch=p.pitch+clamp(pitch-p.pitch,-dt*5,dt*5)
      if (brain.strafing<t) {
        brain.strafing=t+rnd(.4,1.25)
        brain.dodge=Math.random()<.4?0:rnd(-.6,.6)
      }
      cmd.s=brain.dodge
      cmd.f=p.weapon==='knife' ? 1 : d<3 ? -.4 : 0
      cmd.aim=p.weapon==='sniper'
      if (t>=brain.fireAt && !p.cooldown && !p.reloadLeft && Math.abs(turn(cmd.yaw,yaw))<.02) {
        cmd.fire=true
        if (++brain.n>=4) { brain.n=0; brain.fireAt=t+rnd(.4,.85) }
      }
      brain.retry=0
      return cmd
    }
    const site=this.map.sites[attack?(p.slot<4 ? this.main : 1-this.main):p.slot%2]
    const action=this.interact(p)
    const covered=this.players.some(q=>q!==p && q.team===p.team && q.progress>0)
    if (action && !covered) {
      cmd.use=true
      cmd.pitch=-.7
      return cmd
    }
    // Attackers split into a main force and a flanker. Defenders patrol
    // each site, sending one scout to check the far lanes mid-round.
    // The scout has no information about the actual opponents' positions.
    const scout=!attack&&!bomb&&this.remaining<LIVE-24&&this.remaining>25&&
      p===this.players.find(q=>q.team==='def'&&q.hp&&q.bot)
    const objective=bomb||(scout?this.map.spawns.atk[0]:site)
    const push=bomb?!attack:attack
    const force=push && !covered
    const tactic=scout?'scout':(bomb?'bomb':'site')+(force?'rush':'hold')
    if (brain.tactic!==tactic || brain.retry<t) {
      const goal=force?this.nav.near(objective,0,1.15):this.nav.near(objective,3,8)
      brain.path=this.nav.route(p,goal)
      brain.tactic=tactic
      brain.retry=t+rnd(4,7)
    }
    const path=brain.path
    while (path.length>1 && this.nav.open(p,path[1],.39)) path.shift()
    if (path.length && dist(p,path[0])<.19) path.shift()
    const dest=path[0]
    if (dest) {
      const dx=dest.x-p.x,dz=dest.z-p.z,d=Math.hypot(dx,dz)||1
      const yaw=Math.atan2(-dx,-dz)
      cmd.yaw+=clamp(turn(p.yaw,yaw),-dt*5,dt*5)
      let vx=dx/d,vz=dz/d
      for (const q of this.players) if (q!==p && q.hp && q.team===p.team) {
        const gap=dist(p,q)
        if (gap<1.25 && gap>.01) {
          const k=.55*(1.25-gap)/gap
          vx+=(p.x-q.x)*k; vz+=(p.z-q.z)*k
        }
      }
      cmd.f=-Math.sin(cmd.yaw)*vx-Math.cos(cmd.yaw)*vz
      cmd.s=Math.cos(cmd.yaw)*vx-Math.sin(cmd.yaw)*vz
      if (p.speed<.6 && brain.stuck<t) {
        brain.retry=0
        brain.stuck=t+.5
      }
      if (p.speed>.6) brain.stuck=t+.5
    } else {
      const watch=(attack?0:Math.PI)+.9*Math.sin(t+p.slot)
      cmd.yaw+=clamp(turn(p.yaw,watch),-dt*3,dt*3)
    }
    return cmd
  }
  shoot(p,cmd) {
    const weapon=p.weapon, w=WEAPONS[weapon], knife=weapon==='knife'
    if (!knife && !p.stock[weapon].mag) return reload(p)
    if (!knife) p.stock[weapon].mag--
    p.cooldown=w.interval
    const x=p.x,y=height(p),z=p.z
    let spread=w.spread*(p.crouch?.65:1)*(cmd.aim?.6:1)
    if (!knife) {
      spread+=p.speed*.0033 + (p.grounded?0:.055)
      if (weapon==='sniper'&&!cmd.aim) spread+=.043
      if (p.bot) {
        const range=p.brain?.target ? dist(p,p.brain.target) : 15
        spread+=.72/Math.max(range,4)+.012
      } else {
        spread+=.002*p.burst
      }
    }
    const angle=Math.random()*TAU,k=Math.sqrt(Math.random())*spread
    const yaw=p.yaw+Math.cos(angle)*k
    const pitch=p.pitch+Math.sin(angle)*k+(p.bot||knife?0:p.burst*.0017)
    p.burst=Math.min(p.burst+1,8)
    const dx=-Math.sin(yaw)*Math.cos(pitch),dy=Math.sin(pitch),dz=-Math.cos(yaw)*Math.cos(pitch)
    let length=trace(this.nav.boxes,x,y,z,dx,dy,dz,w.range)
    let victim=null,head=false
    for (const q of this.players) {
      if (!q.hp || q.team===p.team) continue
      const hit=hitActor(q,x,y,z,dx,dy,dz,length,knife)
      if (hit && hit.t<length) { victim=q; head=hit.head; length=hit.t }
    }
    this.events.push({type:'shot',id:p.id,weapon,x,y,z,tx:x+length*dx,ty:y+length*dy,tz:z+length*dz,hit:victim?.id??null,head})
    if (victim) {
      damage(p,victim,head,weapon)
      if (!victim.hp) this.events.push({type:'kill',id:p.id,victim:victim.id,weapon,head})
    }
  }
  interact(p) {
    if (!p.hp || !p.grounded || p.y>.05) return null
    if (this.phase==='live' && p.team==='atk' && this.map.sites.some(s=>dist(s,p)<=s.r)) return 'plant'
    if (this.phase==='planted' && p.team==='def' && dist(this.bomb,p)<=2.25 && this.nav.open(p,this.bomb,0)) return 'defuse'
    return null
  }
  use(p,action,dt) {
    if (p.using!==action) { p.using=action; p.progress=0 }
    if (!action) return
    p.reloadLeft=0
    p.progress+=dt/(action==='plant'?PLANT:DISARM)
    if (p.progress<1-1e-8) return
    for (const q of this.players) { q.progress=0; q.using=null }
    if (action==='plant') {
      const site=this.map.sites.find(s=>dist(s,p)<=s.r).name
      this.bomb={site,x:p.x,z:p.z}
      this.planter=p.id
      this.phase='planted'
      this.remaining=PLANTED
      this.events.push({type:'plant',id:p.id,...this.bomb})
      money(p,300)
    } else {
      this.events.push({type:'defuse',id:p.id,...this.bomb})
      money(p,300)
      this.bomb=null
      this.finish('def','Bomba desarmada')
    }
  }
  finish(team,reason) {
    this.winner=team
    this.reason=reason
    const won=++this.score[team]>=GOAL
    this.phase=won?'match':'end'
    this.remaining=won?MATCH:END
    for (const p of this.players) {
      p.speed=p.progress=p.reloadLeft=p.vx=p.vy=p.vz=0
      money(p,p.team===team?3250:1950)
    }
  }
  tick(dt) {
    this.clock+=dt
    if (this.phase!=='waiting') this.remaining=Math.max(0,this.remaining-dt)
    if (this.phase==='end'||this.phase==='match') {
      if (this.remaining<=1e-8) {
        if (this.phase==='match') this.reset()
        else this.round++
        if (this.ready()) this.begin()
      }
      return
    }
    if (this.phase==='buy' && this.remaining<=1e-8) {
      this.phase='live'
      this.remaining=LIVE
    }
    const freeze=this.phase==='buy'||this.phase==='waiting'
    for (const p of this.players) {
      if (!p.hp) continue
      p.cooldown=Math.max(0,p.cooldown-dt)
      p.burst=Math.max(0,p.burst-dt*4)
      if (p.reloadLeft>0) {
        p.reloadLeft=Math.max(0,p.reloadLeft-dt)
        if (!p.reloadLeft) {
          const ammo=p.stock[p.weapon]
          const take=Math.min(WEAPONS[p.weapon].mag-ammo.mag,ammo.reserve)
          ammo.mag+=take
          ammo.reserve-=take
        }
      }
      if (!p.bot && (p.silence+=dt)>1) {
        const {yaw,pitch,seq}=p.cmd
        p.cmd={...input(yaw),pitch,seq}
        p.silence=0
      }
      const cmd=p.bot && !freeze ? this.bot(p,dt) : p.cmd
      p.seq=cmd.seq
      const pressed=p.press || (cmd.fire&&!p.trigger)
      p.trigger=cmd.fire
      p.press=false
      if (freeze) {
        p.leap=false
        p.yaw=cmd.yaw
        p.pitch=cmd.pitch
        continue
      }
      move(p,p.leap?{...cmd,jump:true}:cmd,this.map,dt)
      p.leap=false
      const action=cmd.use&&!cmd.fire&&p.speed<.7?this.interact(p):null
      this.use(p,action,dt)
      if (this.winner) return
      if (!action && !p.reloadLeft && !p.cooldown &&
          (pressed || (cmd.fire && WEAPONS[p.weapon].auto))) this.shoot(p,cmd)
    }
    if (freeze) return
    const alive=team=>this.players.some(p=>p.team===team&&p.hp)
    if (!alive('def')) return this.finish('atk','Defesa eliminada')
    if (!this.bomb && !alive('atk')) return this.finish('def','Ataque eliminado')
    if (this.remaining<=1e-8) {
      if (this.bomb) {
        this.events.push({type:'explode',id:this.planter,...this.bomb})
        this.bomb=null
        this.finish('atk','Bomba detonada')
      } else this.finish('def','Tempo esgotado')
    }
  }
  drain() {
    const list=this.events
    this.events=[]
    return list
  }
  state() {
    const {phase,remaining,round,score,winner,reason,bomb}=this
    const r=v=>Math.round(v*1000)/1000
    return {phase,remaining:r(remaining),round,score:{...score},winner,reason,bomb,players:this.players.map(p=>{
      const {id,name,team,bot,hp,armor,money,weapon,primary,crouch,grounded,kills,deaths,seq}=p
      const {mag,reserve}=p.stock[weapon]
      return {id,name,team,bot,x:r(p.x),y:r(p.y),z:r(p.z),vx:r(p.vx),vy:r(p.vy),vz:r(p.vz),
        yaw:r(p.yaw),pitch:r(p.pitch),hp,armor,money,weapon,primary,ammo:mag,reserve,
        reload:p.reloadLeft?r(1-p.reloadLeft/WEAPONS[weapon].reload):-1,speed:r(p.speed),crouch,
        grounded,kills,deaths,progress:r(p.progress),interact:this.interact(p),seq}
    })}
  }
}

// Authoritative match simulation. The LAN server and practice mode share this
// implementation. Clients submit intent only; all hits and purchases resolve here.
import { WEAPONS, move, eyeHeight, recoil } from './shared.js'
import { buyGrenade, toss, tickGrenades, grenadeState, smokeBlocked } from './throwables.js'

const BUY = 10, LIVE = 95, PLANTED = 30, PLANT = 3, DISARM = 8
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
const primary = w => w==='smg' || w==='rifle' || w==='sniper' || w==='carbine' || w==='shotgun'
const grenade = w => w==='he' || w==='flash' || w==='smoke'
const emptyPouch=()=>({he:0,flash:0,smoke:0})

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
  if (p.using) { p.using=null; p.progress=0 }
  p.weapon=w
  p.reloadLeft=0
  p.cooldown=Math.max(p.cooldown,.19)
  p.burst=0
  p.trigger=false
}
function reload(p) {
  if (p.weapon==='c4'||grenade(p.weapon)||p.progress) return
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
  p.kit=false
  p.grenades=emptyPouch()
}
function spawn(p,map,keep=false) {
  const pos=map.spawns[p.team][p.slot], yaw=p.team==='atk'?0:Math.PI
  if (!keep) { p.primary=null; p.armor=0; p.stock={}; p.kit=false; p.grenades=emptyPouch() }
  give(p,'pistol')
  give(p,'knife')
  if (p.primary) give(p,p.primary)
  Object.assign(p,{x:pos.x,z:pos.z,y:0,vx:0,vy:0,vz:0,speed:0,yaw,pitch:0,
    grounded:true,crouch:false,hp:100,weapon:p.primary||'pistol',reloadLeft:0,cooldown:0,burst:0,
    trigger:false,press:false,leap:false,cmd:input(yaw),seq:0,silence:0,progress:0,using:null,brain:null,
    c4:false,restore:null,throwLeft:0,waitRelease:false,blindUntil:0})
}
function purchase(p,w) {
  if (grenade(w)) return buyGrenade(p,w)
  if (w==='armor') {
    if (p.armor>=100) return 'Seu colete já está completo.'
    if (p.money<650) return 'Saldo insuficiente.'
    p.armor=100
    money(p,-650)
  } else if (w==='kit') {
    if (p.team!=='def') return 'O kit de desarme é exclusivo dos CTs.'
    if (p.kit) return 'Você já tem o kit de desarme.'
    if (p.money<400) return 'Saldo insuficiente.'
    p.kit=true
    money(p,-400)
  } else if (primary(w)) {
    if (w==='rifle' && p.team!=='atk') return 'O fuzil é exclusivo dos TRs.'
    if (w==='carbine' && p.team!=='def') return 'A carabina é exclusiva dos CTs.'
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

function damage(game,p,v,head,w,amount=WEAPONS[w].damage,owner=p?.id) {
  if (!v.hp || !Number.isFinite(amount) || amount<=0 || (p && p!==v && p.team===v.team)) return
  if (head) amount*=4
  if (v.armor && w!=='knife') {
    const absorbed=Math.min(v.armor,amount*(w==='sniper'?.12:.25))
    v.armor=Math.max(0,v.armor-Math.ceil(absorbed))
    amount-=absorbed
  }
  v.hp=Math.max(0,v.hp-Math.round(amount))
  if (!v.hp) {
    v.deaths++
    if (p && p!==v) {
      p.kills++
      money(p,w==='knife'?900:300)
    }
    game.dropGear(v,false)
    v.armor=0
    v.kit=false
    v.grenades=emptyPouch()
    v.reloadLeft=v.speed=v.progress=v.vx=v.vy=v.vz=v.throwLeft=0
    v.using=null
    game.events.push({type:'kill',id:owner,victim:v.id,weapon:w,head})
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
    this.clearWorld()
    for (const p of this.players) { fresh(p); spawn(p,this.map) }
  }
  clearWorld() {
    this.bomb=this.planter=this.drop=this.dropLock=null
    this.weapons=[]
    this.serial=0
    this.projectiles=[]
    this.smokes=[]
  }
  assignC4() {
    if (this.drop || this.phase!=='buy') return
    const tr=this.players.filter(p=>p.team==='atk'&&p.hp)
    const current=tr.find(p=>p.c4)
    const next=tr.find(p=>!p.bot)||tr[0]
    if (!next || current===next || (current&&!current.bot)) return
    if (current) this.disarmCarrier(current)
    next.c4=true
  }
  disarmCarrier(p) {
    p.c4=false
    if (p.weapon==='c4') p.waitRelease=!!p.cmd.fire
    if (p.weapon==='c4') equip(p,p.restore||p.primary||'pistol')
    p.restore=null
  }
  // Find a reachable floor position, including when a carrier dies on
  // top of low, jumpable cover. No toss can go through a wall.
  landing(p,manual) {
    const pos=(angle,d)=>({x:p.x-d*Math.sin(angle),y:0,z:p.z-d*Math.cos(angle)})
    if (manual) for(let d=1.7;d>.4;d-=.25) {
      const a=pos(p.yaw,d)
      if(this.nav.open(p,a,.35)) return a
    }
    if (this.nav.open(p,p,.31)) return {x:p.x,y:0,z:p.z}
    for(let d=.3;d<=4;d+=.3) for(let i=0;i<16;i++){
      const a=pos(i*TAU/16,d)
      if (this.nav.open(a,a,.38) &&
        trace(this.nav.boxes,p.x,p.y+.3,p.z,a.x-p.x,0,a.z-p.z,1)>=1) return a
    }
    return {x:p.x,y:p.y,z:p.z}
  }
  dropGear(p,manual) {
    if (p.c4 && (!manual||p.weapon==='c4')) {
      this.drop=this.landing(p,manual)
      this.dropLock=manual?{id:p.id,until:this.clock+1.2}:null
      this.disarmCarrier(p)
      if (manual) return ''
    }
    if (p.primary && (!manual||p.weapon===p.primary)) {
      const weapon=p.primary
      this.weapons.push({...this.landing(p,manual),weapon,id:++this.serial,
        ...p.stock[weapon],owner:p.id,until:this.clock+1.2})
      delete p.stock[weapon]
      p.primary=null
      if (p.weapon===weapon) equip(p,'pistol')
      return ''
    }
    return manual?'Equipe a C4 ou a arma principal para soltá-la.':''
  }
  pickup(p) {
    const close=item=>dist(item,p)<=1.05 && Math.abs(item.y-p.y)<1.2 && this.nav.open(p,item,0)
    if (this.drop && p.team==='atk' && close(this.drop) &&
        (this.dropLock?.id!==p.id || this.clock>=this.dropLock.until)) {
      p.c4=true
      this.drop=this.dropLock=null
    }
    if (p.primary || !this.weapons.length || p.throwLeft) return
    const i=this.weapons.findIndex(w=>(w.owner!==p.id||this.clock>=w.until)&&close(w))
    if (i<0) return
    const [{weapon,mag,reserve}]=this.weapons.splice(i,1)
    p.primary=weapon
    p.stock[weapon]={mag,reserve}
    if (!p.using && (p.weapon==='knife'||p.weapon==='pistol')) equip(p,weapon)
  }
  blastDamage(ownerId,victim,amount,weapon='he') {
    const owner=this.players.find(p=>p.id===ownerId)
    damage(this,owner,victim,false,weapon,amount,ownerId)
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
    else if (this.phase==='buy') this.assignC4()
    return true
  }
  remove(id) {
    const i=this.players.findIndex(p=>p.id===id&&!p.bot)
    if (i<0) return
    const [p]=this.players.splice(i,1)
    if (this.bots) this.addBot(p.team,p.slot,p)
    else if (p.hp && (this.phase==='live'||this.phase==='planted')) this.dropGear(p,false)
    if (!this.ready()) this.reset()
    else if (this.phase==='buy') this.assignC4()
  }
  ready() {
    return this.players.some(p=>!p.bot) && TEAMS.every(t=>this.players.some(p=>p.team===t))
  }
  begin() {
    this.phase='buy'
    this.remaining=BUY
    this.winner=null
    this.reason=''
    this.clearWorld()
    this.main=Math.random()<.5?0:1
    this.events.push({type:'round'})
    for (const p of this.players) {
      spawn(p,this.map,p.hp>0)
      if (p.bot) {
        if (!p.primary) {
          const w=p.slot===4?'sniper':Math.random()<.25?'smg':p.team==='atk'?'rifle':'carbine'
          if (purchase(p,w)) purchase(p,'smg')
        }
        if (p.team==='def' && p.slot%2===0 && !p.kit) purchase(p,'kit')
        if (p.armor<50) purchase(p,'armor')
      }
    }
    this.assignC4()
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
    if (p.throwLeft>0) return ''
    if (type==='buy') {
      if (this.phase!=='buy' && this.phase!=='waiting') return 'Tempo de compra encerrado.'
      return purchase(p,value)
    }
    if (type==='drop') {
      if (this.phase==='waiting') return 'Aguarde o início da rodada.'
      return this.dropGear(p,true)
    }
    if (type==='reload') reload(p)
    if (type==='equip') {
      if (value==='c4' && !p.c4) return 'Você não está com a C4.'
      if (grenade(value) && !p.grenades[value]) return 'Você não tem essa granada.'
      if (value==='knife'||value==='pistol'||value==='c4'||grenade(value)||(value&&value===p.primary)) {
        p.restore=null
        equip(p,value)
      }
    }
    return ''
  }
  sight(a,b) {
    return this.clock>=(a.blindUntil||0) && !smokeBlocked(this,a,b) &&
      trace(this.nav.boxes,a.x,height(a),a.z,b.x-a.x,height(b)-height(a),b.z-a.z,1)>=1
  }
  bot(p,dt) {
    const t=this.clock, bomb=this.bomb, attack=p.team==='atk'
    const brain=p.brain ||= {target:null,scan:0,fireAt:t,strafing:0,path:[],tactic:'',retry:0,stuck:t+.5}
    const cmd=input(p.yaw)
    const available=w=>w&&(p.stock[w]?.mag||p.stock[w]?.reserve)
    if (!p.using && (p.weapon==='knife'||!available(p.weapon))) {
      equip(p,available(p.primary)?p.primary:available('pistol')?'pistol':'knife')
    }
    const mag=p.stock[p.weapon]?.mag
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
    if (e && e.hp && p.progress<.4 && this.sight(p,e)) {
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
    const recover=attack&&this.drop
    const objective=recover||bomb||(scout?this.map.spawns.atk[0]:site)
    const push=bomb?!attack:attack&&(recover||p.c4)
    const force=push && !covered
    const tactic=recover?'recover':scout?'scout':(bomb?'bomb':'site')+(force?'rush':'hold')
    if (brain.tactic!==tactic || brain.retry<t) {
      const goal=recover?this.nav.near(objective,0,.4):
        force?this.nav.near(objective,0,1.15):this.nav.near(objective,3,8)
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
    let spread=w.spread*(p.crouch?.65:1)*(cmd.aim && weapon==='sniper'?.6:1)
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
    const [horizontal,vertical]=p.bot?[0,0]:recoil(weapon,p.burst,p.crouch)
    p.burst=Math.min(p.burst+1,8)
    // Trace all pellets against the same snapshot before applying damage.
    // A single shot event prevents the client playing eight sounds.
    const rays=[],hits=[]
    const count=weapon==='shotgun'?8:1
    for (let n=0;n<count;n++) {
      const angle=Math.random()*TAU,k=Math.sqrt(Math.random())*spread
      const yaw=p.yaw+Math.cos(angle)*k+horizontal
      const pitch=p.pitch+Math.sin(angle)*k+vertical
      const dx=-Math.sin(yaw)*Math.cos(pitch),dy=Math.sin(pitch),dz=-Math.cos(yaw)*Math.cos(pitch)
      let length=trace(this.nav.boxes,x,y,z,dx,dy,dz,w.range)
      let victim=null,head=false
      for (const q of this.players) {
        if (!q.hp || q.team===p.team) continue
        const hit=hitActor(q,x,y,z,dx,dy,dz,length,knife)
        if (hit && hit.t<length) { victim=q; head=hit.head; length=hit.t }
      }
      rays.push({tx:x+length*dx,ty:y+length*dy,tz:z+length*dz,hit:victim?.id??null,head})
      if (victim) hits.push({victim,head})
    }
    const index=Math.max(0,rays.findIndex(ray=>ray.hit))
    const event={type:'shot',id:p.id,weapon,x,y,z,...rays.splice(index,1)[0]}
    if (rays.length) event.pellets=rays
    this.events.push(event)
    for (const hit of hits) damage(this,p,hit.victim,hit.head,weapon)
  }
  interact(p) {
    if (!p.hp || !p.grounded || p.y>.05) return null
    if (this.phase==='live' && p.team==='atk' && p.c4 && this.map.sites.some(s=>dist(s,p)<=s.r)) return 'plant'
    if (this.phase==='planted' && p.team==='def' && dist(this.bomb,p)<=2.25 && this.nav.open(p,this.bomb,0)) return 'defuse'
    return null
  }
  use(p,action,dt) {
    if (p.using!==action) {
      if (action==='plant' && p.weapon!=='c4') {
        p.restore=p.weapon
        equip(p,'c4')
      } else if (p.using==='plant' && !action && p.restore) {
        equip(p,p.restore)
        p.restore=null
      }
      p.using=action
      p.progress=0
    }
    if (!action) return
    p.reloadLeft=0
    p.progress+=dt/(action==='plant'?PLANT:p.kit?DISARM/2:DISARM)
    if (p.progress<1-1e-8) return
    for (const q of this.players) { q.progress=0; q.using=null }
    if (action==='plant') {
      const site=this.map.sites.find(s=>dist(s,p)<=s.r).name
      this.disarmCarrier(p)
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
    if (!freeze) tickGrenades(this,dt)
    for (const p of this.players) {
      if (!p.hp) continue
      p.cooldown=Math.max(0,p.cooldown-dt)
      if (p.throwLeft && (p.throwLeft-=dt)<=1e-8) {
        p.throwLeft=0
        equip(p,p.primary||'pistol')
      }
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
      if (!cmd.fire) p.waitRelease=false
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
      this.pickup(p)
      if (p.throwLeft>0) continue
      const use=cmd.use&&!cmd.fire || (p.weapon==='c4'&&cmd.fire)
      const action=use&&p.speed<.7?this.interact(p):null
      this.use(p,action,dt)
      if (this.winner) return
      if (action || p.waitRelease || p.weapon==='c4' || p.cooldown || p.reloadLeft) continue
      if (grenade(p.weapon)) {
        if ((pressed||cmd.fire) && !toss(this,p)) {
          p.throwLeft=.25
          p.waitRelease=true
        }
      } else if (pressed || (cmd.fire && WEAPONS[p.weapon].auto)) this.shoot(p,cmd)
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
    const weapons=this.weapons.map(({id,x,y,z,weapon})=>({id,x:r(x),y:r(y),z:r(z),weapon}))
    return {phase,remaining:r(remaining),round,score:{...score},winner,reason,
      bomb:bomb&&{...bomb},drop:this.drop&&{...this.drop},
      weapons,...grenadeState(this),players:this.players.map(p=>{
      const {id,name,team,bot,hp,armor,money,weapon,primary,crouch,grounded,kills,deaths,seq}=p
      const {mag,reserve}=p.stock[weapon]||{mag:weapon==='c4'?1:(p.grenades[weapon]||0),reserve:0}
      return {id,name,team,bot,c4:p.c4,kit:p.kit,burst:r(p.burst),grenades:{...p.grenades},x:r(p.x),y:r(p.y),z:r(p.z),vx:r(p.vx),vy:r(p.vy),vz:r(p.vz),
        yaw:r(p.yaw),pitch:r(p.pitch),hp,armor,money,weapon,primary,ammo:mag,reserve,
        reload:p.reloadLeft?r(1-p.reloadLeft/WEAPONS[weapon].reload):-1,speed:r(p.speed),crouch,
        grounded,kills,deaths,progress:r(p.progress),interact:this.interact(p),seq}
    })}
  }
}

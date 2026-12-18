import {maps} from './maps.js'
import {Game} from './sim.js'
import {move,WEAPONS} from './shared.js'
import {sound} from './sound.js'
import {drawHUD,shop} from './hud.js'
import {drawScene,loadWorld,tracer} from './render.js'

const clamp=(v,min,max)=>Math.max(min,Math.min(max,v))
const $=id=>document.getElementById(id)
const angles=(p,x,z,yaw)=>{
  const a=x-p.x,b=z-p.z,d=Math.hypot(a,b)
  return [Math.max(.05,d),clamp((a*Math.cos(yaw)-b*Math.sin(yaw))/Math.max(.01,d),-1,1)]
}

export class Match {
  constructor(send,notify,cfg){
    this.send=send;this.note=notify;this.cfg=cfg
    this.active=false;this.paused=false
    this.keys=new Set()
    this.events()
  }
  enter(info,practice=null){
    this.local=practice
    this.id=info.id;this.room=info.room;this.map=maps[info.room.map]
    this.lockSince=performance.now();this.active=true;this.paused=false;this.s=this.me=this.pred=this.view=null;this.scale=1
    this.flashes=new Map();this.steps={};this.feed=[]
    this.seq=this.acc=this.time=this.lastSend=this.hurt=this.hit=this.mx=this.my=this.blast=this.beep=0
    this.board=this.shop=false;this.clearInput()
    this.update(info.s,[])
    $('playingRoom').textContent=this.room.title
    $('matchText').textContent=this.map.name+'  /  '+(this.me.team==='atk'?'Ataque':'Defesa')+(this.local?'  /  Treino pausado':'  /  A partida continua em rede')
    $('resume').hidden=true;$('game').classList.remove('paused')
    $('menu').hidden=true;$('game').hidden=false
    this.transmit()
  }
  prepare(map){loadWorld($('display'),maps[map])}
  practice(map,name,team){
    const game=new Game(maps[map],true)
    game.add('local',name,team)
    this.enter({id:'local',room:{title:'Treino com bots',map},s:game.state()},game)
  }
  close(){
    this.active=false;this.local=null;this.paused=false;this.clearInput()
    if(document.pointerLockElement)document.exitPointerLock()
    $('resume').hidden=true;$('game').hidden=true;$('menu').hidden=false
  }
  clearInput(){this.keys.clear();this.aim=this.fire=this.board=false}
  lock(){
    const el=$('display')
    if(document.pointerLockElement||!el.requestPointerLock)return
    try{el.requestPointerLock()?.catch(()=>{})}catch{}
  }
  pause(){
    if(!this.active||this.paused)return
    this.paused=true;this.shop=false;this.clearInput();this.transmit()
    $('resume').hidden=false;$('game').classList.add('paused')
    if(document.pointerLockElement)document.exitPointerLock()
  }
  resume(){
    this.paused=false;this.clearInput()
    $('resume').hidden=true;$('game').classList.remove('paused');this.lock()
  }
  get running(){return this.active&&!this.paused}
  cmd(){
    const down=k=>Number(this.keys.has(k))
    const rest=this.paused||this.shop||this.me.hp<=0
    return {t:'i',seq:this.seq,yaw:this.yaw,pitch:this.pitch,
      fire:!rest&&this.fire,aim:!rest&&this.aim,
      f:rest?0:down('KeyW')-down('KeyS'),s:rest?0:down('KeyD')-down('KeyA'),
      jump:!rest&&!!down('Space'),use:!rest&&!!down('KeyE'),
      crouch:!rest&&!!(down('ControlLeft')||down('KeyC')),
      walk:!rest&&!!down('ShiftLeft')}
  }
  transmit(){
    if(!this.active)return
    this.seq++
    const cmd=this.cmd()
    if(this.local)this.local.input(this.id,cmd)
    else this.send(cmd)
    this.lastSend=this.time
  }
  action(type,value=''){
    if(!this.running)return
    if(this.local){
      const msg=this.local.action(this.id,type,value)
      if(msg)this.note(msg)
      else if(type==='buy')this.bought(value)
    }else this.send({t:'a',type,value})
  }
  bought(id){
    sound.buy()
    this.note((id==='armor'?'Colete':WEAPONS[id].name)+' equipado')
  }
  toggleShop(){
    if(!this.me.hp||!['buy','waiting'].includes(this.s.phase))return this.note('A loja abre no início de cada rodada.')
    this.shop=!this.shop;this.clearInput()
    this.cursor={x:innerWidth/(2*this.scale),y:innerHeight/(2*this.scale)}
    this.transmit()
  }
  events(){
    document.addEventListener('pointerlockchange',()=>{
      if(document.pointerLockElement)this.lockSince=performance.now()
      else if(this.running)this.pause()
    })
    window.addEventListener('blur',()=>{if(this.running)this.pause()})
    window.addEventListener('keydown',e=>{
      if(!this.running||!$('layer').hidden)return
      if(e.code==='F11'||e.code==='F12'||e.metaKey||e.altKey)return
      if(e.code==='Escape'){this.pause();return}
      e.preventDefault()
      if(e.repeat)return
      const key=e.code
      if(key==='KeyB'){this.toggleShop();return}
      if(this.shop){
        const digit=Number(key.replace(/^(Digit|Numpad)/,''))
        if(digit>=1&&digit<=4)this.action('buy',shop[digit-1])
        return
      }
      this.keys.add(key)
      if(key==='Tab')this.board=true
      if(key==='KeyR')this.action('reload')
      if(key==='Digit1'&&this.me.primary)this.action('equip',this.me.primary)
      if(key==='Digit2')this.action('equip','pistol')
      if(key==='Digit3')this.action('equip','knife')
      if(key==='KeyQ')this.action('equip',this.me.weapon===this.me.primary?'pistol':this.me.primary||'pistol')
      this.transmit()
    })
    window.addEventListener('keyup',e=>{
      this.keys.delete(e.code)
      if(e.code==='Tab')this.board=false
      if(this.running)this.transmit()
    })
    document.addEventListener('mousemove',e=>{
      if(!this.running)return
      if(this.shop){
        if(!document.pointerLockElement){
          this.cursor={x:e.clientX/this.scale,y:e.clientY/this.scale}
        }else{
          this.cursor.x=clamp(this.cursor.x+e.movementX/this.scale,0,innerWidth/this.scale)
          this.cursor.y=clamp(this.cursor.y+e.movementY/this.scale,0,innerHeight/this.scale)
        }
        return
      }
      // Some browsers synthesize a large pointer move when centering the cursor.
      if(!this.me.hp||performance.now()-this.lockSince<140||Math.abs(e.movementY)>.4*innerHeight||Math.abs(e.movementX)>.45*innerWidth)return
      const k=this.cfg.sensitivity*.001*(this.aim?(this.me.weapon==='sniper'?.32:.69):1)
      this.yaw=(this.yaw-e.movementX*k)%(2*Math.PI)
      this.pitch=clamp(this.pitch-e.movementY*k,-1.55,1.55)
      this.mx+=e.movementX;this.my+=e.movementY
    })
    $('display').addEventListener('mousedown',e=>{
      if(!this.running)return
      if(this.shop){
        const {x,y}=this.cursor
        const i=this.buyRects?.findIndex(([x0,y0,x1,y1])=>x>=x0&&x<=x1&&y>=y0&&y<=y1)
        if(i>=0)this.action('buy',shop[i])
        return
      }
      if(!document.pointerLockElement)this.lock()
      if(!this.me.hp){
        const alive=this.s.players.filter(p=>p.hp&&p.team===this.me.team)
        if(alive.length)this.follow=alive[(alive.findIndex(p=>p.id===this.follow)+1)%alive.length].id
        return
      }
      if(e.button===0)this.fire=true
      if(e.button===2)this.aim=true
      this.transmit()
    })
    window.addEventListener('mouseup',e=>{
      if(e.button===0)this.fire=false
      if(e.button===2)this.aim=false
      if(this.running)this.transmit()
    })
    window.addEventListener('contextmenu',e=>{if(this.active)e.preventDefault()})
    window.addEventListener('wheel',e=>{
      if(!this.running||this.shop||!this.me.hp)return
      const order=[this.me.primary,'pistol','knife'].filter(Boolean)
      this.action('equip',order[(order.indexOf(this.me.weapon)+Math.sign(e.deltaY)+order.length)%order.length])
    })
  }
  update(s,events){
    const was=this.s,old=this.me
    this.s=s
    const me=this.me=s.players.find(p=>p.id===this.id)
    if(!me)return
    const spawn=!was||s.round!==was.round||(was.phase!=='buy'&&s.phase==='buy')||(old.hp===0&&me.hp)
    if(spawn){
      this.yaw=me.yaw;this.pitch=me.pitch;this.pred={...me};this.feed=[]
      this.hurt=this.hit=0;this.follow=null;this.shop=false
      this.clearInput();this.flashes.clear();this.beep=0;this.steps={}
    }else{
      if(me.reload>=0&&old.reload<0)sound.reload(me.weapon)
      if(me.hp<old.hp)this.hurt=1
      if(!me.hp||!['buy','waiting'].includes(s.phase))this.shop=false
      if(s.phase!==was.phase&&s.phase==='live')sound.start()
      if(s.winner&&!was.winner)sound.round(s.winner===me.team)
      // Reconcile short-term predicted movement with the server's position.
      const pr=this.pred
      if(!this.local&&me.hp&&['live','planted'].includes(s.phase)){
        const gap=Math.hypot(me.x-pr.x,me.y-pr.y,me.z-pr.z)
        const blend=gap>.65||me.speed<.05?1:.34
        const advance=Math.min(.055,.015+(this.ping||0)/2000)
        for(const k of ['x','y','z']){
          pr[k]+=((me[k]+me['v'+k]*advance)-pr[k])*blend
          pr['v'+k]=me['v'+k]
        }
        pr.grounded=me.grounded;pr.weapon=me.weapon
      }else Object.assign(pr,me)
    }
    for(const e of events){
      if(e.type==='shot'){
        const own=e.id===me.id
        const [d,pan]=angles(this.view||me,e.x,e.z,this.yaw)
        sound.shot(e.weapon,own?0:d,pan)
        this.flashes.set(e.id,1)
        if(own&&e.hit){this.hit=.19;this.head=e.head;sound.hit(e.head)}
        tracer(e,own)
      }
      if(e.type==='kill'){
        const a=s.players.find(p=>p.id===e.id),b=s.players.find(p=>p.id===e.victim)
        if(!a||!b)continue
        this.feed.unshift({killer:a.name,victim:b.name,t1:a.team,t2:b.team,gun:WEAPONS[e.weapon].name,head:e.head,own:e.id===this.id||e.victim===this.id,until:this.time+4})
        this.feed.length=Math.min(this.feed.length,5)
        if(e.id===this.id)sound.kill()
      }
      if(e.type==='explode'){this.blast=1;sound.explode()}
    }
  }
  frame(dt){
    if(!this.active||!this.me)return
    if(this.local&&this.paused)return
    this.time+=dt
    if(this.time-this.lastSend>.032)this.transmit()
    if(this.local){
      this.acc+=dt
      while(this.acc>=1/60){this.local.tick(1/60);this.acc-=1/60}
      this.update(this.local.state(),this.local.drain())
    }
    const me=this.me
    if(!this.local&&['live','planted'].includes(this.s.phase)&&me.hp){
      const cmd=this.cmd()
      for(let t=dt;t>0;t-=1/60)move(this.pred,cmd,this.map,Math.min(t,1/60))
    }
    this.view=me
    if(me.hp&&!this.local)this.view={...me,x:this.pred.x,y:this.pred.y,z:this.pred.z}
    if(!me.hp){
      const alive=this.s.players.filter(p=>p.hp&&p.team===me.team)
      this.view=alive.find(p=>p.id===this.follow)||alive[0]||me
      this.follow=this.view.id
    }
    for(const p of this.s.players){
      if(!p.hp||p.speed<3.15||!p.grounded)continue
      if(this.time<(this.steps[p.id]||0))continue
      this.steps[p.id]=this.time+1.85/p.speed
      const [d,pan]=angles(this.view,p.x,p.z,this.yaw)
      if(p.id===this.view.id)sound.step(0,0)
      else if(d<18)sound.step(d,pan)
    }
    if(this.s.phase==='planted'&&this.time>this.beep){
      this.beep=this.time+.13+this.s.remaining*.029;sound.beep()
    }
    this.feed=this.feed.filter(a=>a.until>this.time)
    drawScene(this,dt,this.time)
    drawHUD(this)
    for(const [id,v] of this.flashes)if(v>0)this.flashes.set(id,Math.max(0,v-dt/.14))
    this.hurt=Math.max(0,this.hurt-dt*2.6);this.hit-=dt;this.blast=Math.max(0,this.blast-dt*1.4)
  }
}

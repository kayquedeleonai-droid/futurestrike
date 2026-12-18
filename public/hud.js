import {WEAPONS} from './shared.js'

const canvas=document.getElementById('hud'),c=canvas.getContext('2d')
const orange='#ff782d',white='#fffaf1',soft='#d6d9da',ink='#101419da',blue='#85c8ff',green='#a2f5bd',red='#ff5c46'
const tint={atk:orange,def:blue}
const team={atk:'ATAQUE',def:'DEFESA'}
const pad=x=>String(x).padStart(2,'0')
function clock(t){t=Math.max(0,Math.ceil(t));return pad(t/60|0)+':'+pad(t%60)}
function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function text(t,x,y,size=18,color=white,align='left',font='Cond'){
  c.font=(font==='Cond'?'700 ':'')+size+'px '+font+', sans-serif'
  c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y)
}
function poly(color,...pts){
  c.fillStyle=color;c.beginPath();c.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();c.fill()
}
function dot(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
function radar(g,x,y,size){
  const m=g.map,p=g.view,[x0,z0,x1,z1]=m.bounds
  const k=(size-13)/Math.max(x1-x0,z1-z0),X=v=>x+size/2+v*k,Z=v=>y+size/2+v*k
  rect(x,y,size,size,ink)
  c.lineWidth=1;c.strokeStyle='#ffffff60';c.strokeRect(x+.5,y+.5,size-1,size-1)
  rect(X(x0),Z(z0),(x1-x0)*k,(z1-z0)*k,'#45494c')
  for(const b of m.boxes)rect(X(b.x-b.w/2),Z(b.z-b.d/2),b.w*k,b.d*k,b.h<1.3?'#303437':'#14191e')
  for(const site of m.sites){
    const sx=X(site.x),sz=Z(site.z)
    dot(sx,sz,10,'#e86923cc')
    text(site.name,sx,sz,16,white,'center')
  }
  for(const q of g.s.players)if(q.team===p.team&&q.hp&&q.id!==p.id){
    dot(X(q.x),Z(q.z),3.6,'#040707');dot(X(q.x),Z(q.z),2.7,tint[p.team])
  }
  if(g.s.bomb)dot(X(g.s.bomb.x),Z(g.s.bomb.z),5,Math.sin(g.time*11)>0?red:white)
  c.save();c.translate(X(p.x),Z(p.z));c.rotate(p.id===g.id?-g.yaw:-p.yaw)
  poly('#fcffff37',0,0,-14,-20,14,-20)
  poly('#111719',0,-9,7,6,0,4,-7,6);poly(white,0,-7,5,4,0,2,-5,4);c.restore()
  rect(x,y+size,size,25,'#080d12d9');text(m.name.toUpperCase(),x+9,y+size+12,14)
  text('$'+g.me.money,x+size-9,y+size+12,16,green,'right')
}
function score(g,W,H){
  const cx=W/2,cy=H/2,y=cy-208
  rect(0,0,W,H,'#080b0f87')
  rect(cx-311,y,622,422,'#11161af5')
  text(g.room.title.toUpperCase(),cx-285,y+32,23)
  text(g.ping!=null?g.ping+' ms':'TREINO',cx+285,y+32,14,soft,'right','Mono')
  for(const [i,t] of ['atk','def'].entries()){
    const a=y+60+i*174
    rect(cx-292,a,584,27,'#ffffff12');rect(cx-292,a,3,27,tint[t])
    text(team[t]+'    '+g.s.score[t],cx-278,a+13,17,tint[t])
    ;['ABATES','MORTES','VIDA'].forEach((v,j)=>text(v,cx+105+j*84,a+13,12,soft,'right','Mono'))
    const group=g.s.players.filter(p=>p.team===t).sort((a,b)=>b.kills-a.kills)
    group.forEach((p,n)=>{
      const h=a+42+n*25
      if(p.id===g.id)rect(cx-292,h-12,584,24,'#ff7d1a24')
      text(p.name+(p.id===g.id?'   •   VOCÊ':''),cx-278,h,16,p.hp?white:'#959ca1')
      if(p.bot)text('BOT',cx+10,h,11,'#adb0b4','right','Mono')
      ;[p.kills,p.deaths,p.hp||'—'].forEach((v,j)=>text(v,cx+105+j*84,h,15,white,'right','Mono'))
    })
  }
}
export const shop=['smg','rifle','sniper','armor']
function buy(g,W,H){
  const x=W/2-258,y=H/2-165
  rect(0,0,W,H,'#07080980');rect(x,y,516,330,'#111519f7')
  rect(x,y,516,3,orange)
  text('COMPRAR',x+24,y+36,32)
  text('$'+g.me.money,x+492,y+36,26,green,'right')
  const type=['Submetralhadora','Fuzil de assalto','Fuzil de precisão','Proteção corporal']
  g.buyRects=[]
  shop.forEach((id,i)=>{
    const item=WEAPONS[id]||{name:'Colete',price:650}
    const a=y+66+i*54
    const own=g.me.primary===id||id==='armor'&&g.me.armor===100
    const ok=g.me.money>=item.price&&!own
    const over=g.cursor&&Math.abs(g.cursor.x-W/2)<235&&g.cursor.y>=a&&g.cursor.y<=a+48
    rect(x+20,a,476,48,over?'#514131':'#ffffff0f')
    rect(x+30,a+10,28,28,ok?orange:'#ffffff30')
    text(i+1,x+44,a+24,18,ok?'#18191a':soft,'center')
    text(item.name.toUpperCase(),x+74,a+24,21)
    text(type[i],x+193,a+24,15,soft,'left','Barlow')
    text(own?'EQUIPADO':'$'+item.price,x+480,a+24,18,own?soft:ok?green:red,'right')
    g.buyRects.push([x+20,a,x+496,a+48])
  })
  text('1–4   Comprar       •       B   Fechar',x+258,y+303,15,soft,'center','Mono')
}
export function drawHUD(g){
  const W0=innerWidth,H0=innerHeight
  if(canvas.width!==W0||canvas.height!==H0){canvas.width=W0;canvas.height=H0}
  const scale=Math.max(.48,Math.min(H0/768,W0/1080,1.75))
  const W=W0/scale,H=H0/scale,cx=W/2,cy=H/2
  g.scale=scale
  c.setTransform(scale,0,0,scale,0,0)
  c.clearRect(0,0,W,H)
  const {s,me,view:p}=g
  const buyTime=s.phase==='buy',waiting=s.phase==='waiting'
  if(g.scoped){
    const r=Math.min(W,H)*.462
    c.fillStyle='#040506';c.beginPath();c.rect(0,0,W,H);c.arc(cx,cy,r,0,Math.PI*2,true);c.fill('evenodd')
    rect(cx-r,cy-1,r*2,2,'#000d');rect(cx-1,cy-r,2,r*2,'#000d')
    dot(cx,cy,2,red)
  }else if(me.hp&&!s.winner){
    const a=4+me.speed*.75+(g.flashes.get(me.id)||0)*4
    c.save();c.translate(cx,cy)
    for(let i=0;i<4;i++){rect(a-1,-2,9,4,'#10191b9c');rect(a,-1,7,2,'#87ff8c');c.rotate(Math.PI/2)}
    c.restore()
  }
  if(g.hurt>0){
    const r=c.createRadialGradient(cx,cy,cy*.35,cx,cy,Math.max(cx,cy))
    r.addColorStop(0,'transparent');r.addColorStop(1,'rgba(216,40,18,'+g.hurt*.85+')')
    rect(0,0,W,H,r)
  }
  if(g.blast>0)rect(0,0,W,H,'rgba(255,184,98,'+g.blast+')')
  if(g.hit>0){
    c.save();c.translate(cx,cy);c.rotate(Math.PI/4)
    for(let i=0;i<4;i++){rect(8,-1.3,9,2.6,g.head?orange:white);c.rotate(Math.PI/2)}
    c.restore()
  }
  for(const a of g.labels){
    const x=a.u*W,y=a.v*H
    if(Math.abs(x-cx)<34&&Math.abs(y-cy)<18)continue
    poly(tint[p.team],x-5,y-5,x+5,y-5,x,y+1)
    if(a.distance<13){c.shadowColor='#000';c.shadowBlur=4;text(a.name,x,y-17,14,white,'center');c.shadowBlur=0}
  }
  radar(g,22,22,160)
  rect(cx-147,18,294,50,ink)
  rect(cx-147,18,4,50,orange);rect(cx+143,18,4,50,blue)
  text(s.score.atk,cx-115,42,33,orange,'center');text(s.score.def,cx+115,42,33,blue,'center')
  for(const [i,t] of ['atk','def'].entries()){
    const x=cx+(i?1:-1)*72
    const alive=s.players.filter(q=>q.hp&&q.team===t).length
    text(alive,x,40,21,white,'center')
    text(alive===1?'VIVO':'VIVOS',x,56,9,soft,'center','Mono')
  }
  text(waiting?'--:--':clock(s.remaining),cx,42,26,s.bomb?red:white,'center','Mono')
  rect(cx-59,68,118,21,ink)
  text('RODADA '+pad(s.round),cx,78,12,soft,'center','Mono')
  if((buyTime||waiting)&&!g.shop){
    const label=waiting?'AGUARDANDO ADVERSÁRIO':team[me.team]+'    /    FASE DE COMPRA'
    rect(cx-157,110,314,62,ink);text(label,cx,127,19,tint[me.team],'center')
    text(waiting?'Esc  •  Convidar equipe':'B  •  Comprar armas',cx,153,15,white,'center','Mono')
  }else if(s.bomb&&!s.winner){
    rect(cx-105,101,210,30,'#95291ce8');text('BOMBA ATIVADA   /   '+s.bomb.site,cx,116,17,white,'center')
  }
  if(me.hp&&me.interact&&!s.winner){
    rect(cx-158,cy+75,316,48,ink);text(me.interact==='plant'?'SEGURE E PARA PLANTAR':'SEGURE E PARA DESARMAR',cx,cy+97,19,white,'center')
    rect(cx-158,cy+119,316*me.progress,4,orange)
  }
  if(p.reload>=0){
    rect(cx-60,cy+48,120,5,ink);rect(cx-60,cy+48,120*p.reload,5,white)
  }else if(p.weapon!=='knife'&&!p.ammo&&me.hp)text('R   RECARREGAR',cx,cy+54,18,white,'center')
  if(!me.hp&&!s.winner){
    rect(cx-180,H-91,360,65,ink)
    text(p.hp?'ASSISTINDO   /   '+p.name:'VOCÊ FOI ELIMINADO',cx,H-71,20,white,'center')
    text('Aguarde a próxima rodada',cx,H-45,14,soft,'center','Mono')
  }
  const y=H-86
  rect(22,y,224,62,ink);rect(22,y,4,62,tint[p.team])
  rect(42,y+26,20,7,white);rect(49,y+19,7,21,white)
  text(p.hp,74,y+30,33,p.hp<=25?red:white)
  poly(blue,150,y+20,160,y+17,170,y+20,168,y+33,160,y+40,152,y+33)
  text(p.armor,181,y+30,29)
  rect(22,y-24,87,24,tint[p.team]);text(team[p.team],65,y-12,15,'#091119','center')
  rect(W-236,y,214,62,ink);rect(W-26,y,4,62,orange)
  text(WEAPONS[p.weapon].name.toUpperCase(),W-218,y+29,23)
  if(p.weapon!=='knife'){
    text(p.ammo,W-111,y+28,34,p.ammo<=4?orange:white,'center')
    text('/ '+p.reserve,W-43,y+31,17,soft,'right','Mono')
  }
  for(let i=0;i<g.feed.length;i++){
    const f=g.feed[i],Y=23+i*33
    c.font='700 16px Cond'
    const width=c.measureText(f.killer).width+c.measureText(f.victim).width+123
    rect(W-22-width,Y,width,29,ink)
    if(f.own)rect(W-22-width,Y,3,29,white)
    text(f.killer,W-10-width,Y+14,16,tint[f.t1])
    text(f.victim,W-33,Y+14,16,tint[f.t2],'right')
    text(f.gun+(f.head?'  ⊕':''),W-22-width+62+c.measureText(f.killer).width,Y+14,13,soft,'center','Mono')
  }
  if(s.winner){
    rect(cx-226,cy-73,452,116,'#101418f0');rect(cx-226,cy-73,452,3,tint[s.winner])
    text((s.phase==='match'?'PARTIDA':'RODADA')+'   /   '+team[s.winner],cx,cy-51,15,tint[s.winner],'center','Mono')
    text(s.winner===me.team?'VITÓRIA':'DERROTA',cx,cy-11,40,white,'center','Anton')
    text(s.reason,cx,cy+23,17,soft,'center')
  }
  if(g.shop){buy(g,W,H);if(g.cursor){const {x,y}=g.cursor;poly(white,x,y,x+15,y+12,x+6,y+13,x,y+19)}}
  if(g.board)score(g,W,H)
}

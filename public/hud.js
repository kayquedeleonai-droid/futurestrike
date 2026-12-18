import {WEAPONS,THROWABLES,radio} from './shared.js'

const canvas=document.getElementById('hud'),c=canvas.getContext('2d')
const gold='#ffce5c',white='#fffde8',soft='#dedfc8',dark='#161c16e6',red='#ff8071',blue='#8bd1ff',green='#a9ef8c'
const tint={atk:red,def:blue},team={atk:'TR',def:'CT'}
const pad=x=>String(x).padStart(2,'0')
const clock=t=>pad(Math.ceil(t)/60|0)+':'+pad(Math.ceil(t)%60)
function rect(x,y,w,h,color){c.fillStyle=color;c.fillRect(x,y,w,h)}
function font(size,type='Barlow'){c.font=(type==='Mono'?'':'700 ')+size+'px '+type+', sans-serif'}
function text(t,x,y,size=17,color=white,align='left',type='Barlow'){
  font(size,type);c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y)
}
function poly(color,...pts){
  c.fillStyle=color;c.beginPath();c.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();c.fill()
}
function dot(x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
function ring(x,y,r,color,w=1){c.lineWidth=w;c.strokeStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.stroke()}
function shade(on=true){
  c.shadowColor=on?'#15130ce3':'transparent';c.shadowOffsetY=on?1.3:0;c.shadowOffsetX=on?1:0;c.shadowBlur=on?3:0
}
function radar(g,x,y,r,large=false){
  const m=g.map,p=g.view,k=r/(large?47:31),rot=large?0:(p.id===g.id?g.yaw:p.yaw)
  const ox=large?0:p.x,oz=large?0:p.z
  const X=a=>(a-ox)*k,Z=a=>(a-oz)*k
  c.save();c.translate(x,y)
  dot(0,0,r,large?'#0b190fe8':'#0d271bd0')
  ring(0,0,r,'#a5dca2bf',1.5)
  c.save();c.clip();c.rotate(rot)
  for(const b of m.boxes)rect(X(b.x-b.w/2),Z(b.z-b.d/2),b.w*k,b.d*k,b.h<1.3?'#749d6855':'#6d9c727b')
  c.restore()
  rect(-r,0,r*2,1,'#aeec9e44');rect(0,-r,1,2*r,'#aeec9e44')
  ring(0,0,.51*r,'#aae7824a');ring(0,0,r-4,'#c1f7a133')
  const pos=(q,inset=9)=>{
    let dx=X(q.x),dz=Z(q.z)
    const l=Math.max(1,Math.hypot(dx,dz)/(r-inset))
    return [(dx*Math.cos(rot)-dz*Math.sin(rot))/l,(dx*Math.sin(rot)+dz*Math.cos(rot))/l]
  }
  for(const site of m.sites){
    const [u,v]=pos(site,11)
    dot(u,v,large?19:9,'#192916ac')
    text(site.name,u,v,large?25:15,gold,'center')
  }
  for(const q of g.s.players)if(q.team===p.team&&q.hp&&q.id!==p.id){
    const [u,v]=pos(q,5),call=g.calls.some(a=>a.id===q.id)
    if(call)ring(u,v,6+Math.sin(g.time*10)*2,white,2)
    dot(u,v,large?6:3.6,q.c4?gold:green)
    if(large)text(q.name,u,v-15,14,white,'center')
  }
  const device=g.s.bomb||(p.team==='atk'&&g.s.drop)
  if(device){
    const [u,v]=pos(device)
    rect(u-5,v-5,10,10,Math.sin(g.time*10)>0?red:gold)
    if(large)text('C4',u,v+18,18,gold,'center')
  }
  const [u,v]=pos(p)
  c.translate(u,v)
  if(large)c.rotate(-(p.id===g.id?g.yaw:p.yaw))
  poly('#bef4a944',0,0,-18,-29,18,-29)
  poly(white,0,-7,5,5,0,3,-5,5);c.restore()
}
// Compact numeric display built from angular strokes, independent of system fonts.
const digit=[
'M3 1H13L15 3V21L13 23H3L1 21V3Z',
'M3 5L8 1H10V23M4 23H15',
'M1 4L3 1H13L15 3V10L13 12H3L1 14V23H15',
'M1 1H13L15 3V10L13 12H5M13 12L15 14V21L13 23H1',
'M13 23V1M2 1V15H16',
'M15 1H1V12H13L15 14V21L13 23H1',
'M15 1H3L1 3V21L3 23H13L15 21V14L13 12H1',
'M1 1H15V5L6 17V23',
'M3 1H13L15 3V10L13 12H3L1 10V3ZM3 12L1 14V21L3 23H13L15 21V14L13 12',
'M1 23H13L15 21V3L13 1H3L1 3V10L3 12H15'
].map(d=>new Path2D(d))
function number(value,x,y,color=gold,size=1,align='left'){
  const t=String(value),len=[...t].reduce((s,d)=>s+(d===':'?10:22),0)-6
  c.save();c.translate(x,y);c.scale(size,size);c.translate(align==='right'?-len:align==='center'?-len/2:0,-12)
  c.strokeStyle=color;c.lineWidth=3.6;c.lineJoin='bevel';c.lineCap='square'
  for(const d of t){
    if(d===':'){rect(2,5,4,4,color);rect(2,16,4,4,color);c.translate(10,0)}
    else if(d==='-'){rect(1,11,14,3,color);c.translate(22,0)}
    else {if(digit[+d])c.stroke(digit[+d]);c.translate(22,0)}
  }
  c.restore()
}
function display(g,W,H){
  const p=g.view,s=g.s,y=H-35,x=W/2
  const hp=p.hp>25?gold:red
  const grad=c.createLinearGradient(0,H-110,0,H);grad.addColorStop(0,'#080a0900');grad.addColorStop(1,'#080a0960')
  rect(0,H-110,W,110,grad)
  shade()
  poly(hp,25,y-4,34,y-4,34,y-13,43,y-13,43,y-4,52,y-4,52,y+5,43,y+5,43,y+14,34,y+14,34,y+5,25,y+5)
  number(p.hp,64,y,hp)
  poly(gold,151,y-12,158,y-14,162,y-9,169,y-9,173,y-14,180,y-12,179,y-4,182,y+1,178,y+13,153,y+13,149,y+1,152,y-4)
  number(p.armor,192,y)
  if(p.kit||p.c4)text(p.kit?'KIT':'C4',274,y,23,p.c4&&p.interact?green:gold,'left','Cond')
  const hot=s.bomb||s.phase==='live'&&s.remaining<11
  const hue=hot?red:gold
  ring(x-65,y,11,hue,2.5);rect(x-66,y-7,2.4,8,hue);rect(x-66,y,7,2.4,hue)
  number(s.phase==='waiting'?'--:--':clock(s.remaining),x+14,y,hue,.93,'center')
  text('$',W-33-String(g.me.money).length*17,y-49,26,gold,'right','Cond')
  number(g.me.money,W-28,y-49,gold,.8,'right')
  if(WEAPONS[p.weapon]?.reserve){
    for(let j=0;j<3;j++){
      const b=W-49+j*9
      poly(gold,b,y+11,b,y-6,b+3,y-13,b+6,y-6,b+6,y+11)
    }
    number(p.ammo,W-146,y,p.ammo<=4?red:gold,1,'right')
    rect(W-134,y-13,2,27,gold)
    number(p.reserve,W-65,y,gold,.91,'right')
  }else text(WEAPONS[p.weapon]?.name.toUpperCase(),W-26,y,25,gold,'right')
  const items=THROWABLES.filter(k=>p.grenades?.[k])
  if(items.length)text(items.map(k=>({he:'HE',flash:'LUZ',smoke:'FUMAÇA'})[k]).join('  '),W-28,y-81,15,gold,'right')
  if(g.changed&&g.time-g.changed<1.8)text(WEAPONS[p.weapon]?.name,W-27,H*.51,24,gold,'right','Cond')
  shade(false)
}
function board(g,W,H){
  const x=W/2-316,y=H/2-220
  rect(x,y,632,437,'#141c1aee');rect(x,y,632,2,gold)
  text(g.map.name,x+22,y+27,23,gold)
  text(g.ping!=null?g.ping+' ms':'Treino local',x+610,y+29,15,soft,'right','Mono')
  for(const [i,t] of ['atk','def'].entries()){
    const a=y+53+i*184
    rect(x+14,a,604,27,'#ffffff10')
    text((t==='atk'?'TR   /   Ataque':'CT   /   Defesa')+'     '+g.s.score[t],x+22,a+13,17,tint[t])
    ;['ABATES','MORTES','VIDA'].forEach((v,j)=>text(v,x+431+j*87,a+13,13,soft,'right','Mono'))
    g.s.players.filter(p=>p.team===t).sort((a,b)=>b.kills-a.kills).forEach((p,n)=>{
      const h=a+44+n*27
      if(p.id===g.id)rect(x+14,h-12,604,24,'#ffde7028')
      text(p.name,x+23,h,17,p.hp?tint[t]:'#9c9e98')
      if(p.team===g.me.team&&(p.c4||p.kit))text(p.c4?'C4':'KIT',x+254,h,14,gold)
      if(p.bot)text('BOT',x+341,h,12,soft,'right','Mono')
      ;[p.kills,p.deaths,p.hp||'—'].forEach((v,j)=>text(v,x+431+j*87,h,15,white,'right','Mono'))
    })
  }
}
export const shop=p=>['smg',p.team==='atk'?'rifle':'carbine','sniper','armor','shotgun','he','flash','smoke',...(p.team==='def'?['kit']:[])]
const categories={smg:'Submetralhadora',rifle:'Fuzil TR',carbine:'Carabina CT',sniper:'Precisão',shotgun:'Escopeta',he:'Explosiva',flash:'Luz',smoke:'Fumaça',kit:'Desarme',armor:'Proteção'}
function buy(g,W,H){
  const p=g.me,list=shop(p),x=40,y=H*.5-205
  const bg=c.createLinearGradient(0,0,570,0)
  bg.addColorStop(0,'#11170edb');bg.addColorStop(.77,'#11170ec0');bg.addColorStop(1,'#11170e00')
  rect(0,y-15,570,475,bg)
  text('COMPRAR   /   '+team[p.team],x,y+15,26,gold,'left','Cond')
  text('$'+p.money,x+396,y+15,22,green,'right')
  rect(x,y+36,398,1,'#fff5bc8a')
  g.buyRects=[]
  list.forEach((id,i)=>{
    const item=WEAPONS[id]||(id==='armor'?{name:'Colete',price:650}:{name:'Kit de desarme',price:400})
    const a=y+44+i*39
    const own=p.primary===id||id==='armor'&&p.armor===100||id==='kit'&&p.kit||p.grenades?.[id]
    const ok=p.money>=item.price&&!own
    const over=g.cursor&&g.cursor.x>x-8&&g.cursor.x<x+407&&g.cursor.y>=a&&g.cursor.y<=a+37
    if(over)rect(x-8,a,415,37,'#c8d1933e')
    text(i+1+'.',x,a+18,18,gold)
    text(item.name,x+31,a+18,18,over?gold:white)
    text(categories[id],x+184,a+18,15,soft)
    text(own?'Equipado':'$'+item.price,x+396,a+18,17,own?soft:ok?gold:red,'right')
    g.buyRects.push([x-8,a,x+407,a+37])
  })
  text('B   Fechar',x,y+list.length*39+75,16,gold)
  text(Math.ceil(g.s.remaining)+' s',x+396,y+list.length*39+75,16,soft,'right')
  if(g.cursor){const {x,y}=g.cursor;poly(white,x,y,x+15,y+12,x+6,y+13,x,y+19)}
}
function killSymbol(id,x,y){
  c.save();c.translate(x,y)
  if(id==='knife'){poly(gold,-22,-2,-7,-2,-7,-5,22,-3,11,3,-7,3,-7,1,-22,1)}
  else if(id==='he'){dot(0,1,7,gold);rect(-3,-9,8,4,gold);ring(6,-8,3,gold)}
  else if(id==='pistol'){poly(gold,-13,-7,15,-7,15,-1,-3,-1,-6,8,-13,8,-10,-1,-13,-1)}
  else{
    poly(gold,-24,-3,-16,0,-12,-4,14,-4,14,1,6,1,9,8,3,8,0,2,-6,2,-9,8,-14,8,-11,2,-24,5)
    rect(13,-3,13,2,gold)
    if(id==='sniper'){rect(-10,-9,19,4,gold);rect(24,-3,5,2,gold)}
    if(id==='shotgun')rect(10,0,12,3,gold)
  }
  c.restore()
}
export function drawHUD(g){
  const W0=g.W,H0=g.H
  if(canvas.width!==W0||canvas.height!==H0){canvas.width=W0;canvas.height=H0}
  const scale=Math.max(.42,Math.min(H0/760,W0/995,1.8)),W=W0/scale,H=H0/scale,cx=W*.5,cy=H*.5
  g.scale=scale
  c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,W,H)
  const {s,me,view:p}=g
  const buyTime=s.phase==='buy',waiting=s.phase==='waiting'
  if(g.scoped){
    const r=Math.min(W,H)*.468
    c.fillStyle='#030403';c.beginPath();c.rect(0,0,W,H);c.arc(cx,cy,r,0,Math.PI*2,true);c.fill('evenodd')
    ring(cx,cy,r-3,'#171711',6)
    rect(cx-r,cy-1,r*2,2,'#000d');rect(cx-1,cy-r,2,r*2,'#000d')
    for(let i=-6;i<=6;i++){
      if(!i)continue
      rect(cx+34*i,cy-4,1.6,8,'#000d');rect(cx-4,cy+i*34,8,1.6,'#000d')
    }
    dot(cx,cy,1.8,red)
  }else if(me.hp&&!s.winner&&p.weapon!=='c4'){
    const a=Math.round(4.5+(me.crouch?-1:0)+me.speed*.87+(me.burst||0)*1.7+(me.grounded?0:6)+(g.flashes.get(me.id)||0)*4)
    c.save();c.setTransform(1,0,0,1,Math.round(W0/2),Math.round(H0/2))
    const gap=Math.round(a*scale),thickness=Math.max(1,Math.round(1.7*scale)),l=Math.round(9*scale)
    for(let i=0;i<4;i++){
      rect(gap-1,-Math.floor(thickness/2)-1,l+2,thickness+2,'#11231587')
      rect(gap,-Math.floor(thickness/2),l,thickness,'#68ff37');c.rotate(Math.PI/2)
    }c.restore()
  }
  if(g.hurt>0){
    const r=c.createRadialGradient(cx,cy,cy*.35,cx,cy,Math.max(cx,cy))
    r.addColorStop(0,'transparent');r.addColorStop(1,'rgba(210,34,10,'+g.hurt*.8+')');rect(0,0,W,H,r)
  }
  if(g.blast>0)rect(0,0,W,H,'rgba(255,180,95,'+g.blast+')')
  for(const a of g.labels){
    const x=a.u*W,y=a.v*H
    if(Math.abs(x-cx)<32&&Math.abs(y-cy)<20)continue
    shade()
    poly(a.c4?gold:green,x-4,y-4,x+4,y-4,x,y+1)
    if(a.distance<10)text(a.name,x,y-16,14,white,'center')
    shade(false)
  }
  radar(g,91,91,72)
  display(g,W,H)
  const grad=c.createLinearGradient(0,0,0,108)
  grad.addColorStop(0,'#0d110a60');grad.addColorStop(1,'#11190000')
  rect(0,0,W,108,grad)
  shade()
  text('TR  '+s.score.atk,cx-25,29,18,red,'right')
  text('CT  '+s.score.def,cx+25,29,18,blue)
  text('×',cx,29,16,soft,'center','Mono')
  if((buyTime||waiting)&&!g.shop){
    text(waiting?'Aguardando adversário':team[me.team]+'   •   Preparação',cx,61,20,gold,'center')
    text(waiting?'Esc  ·  Convidar equipe':'B   Comprar armas e equipamento',cx,86,17,white,'center')
  }else if(s.bomb&&!s.winner)text('C4 ativada no ponto '+s.bomb.site,cx,64,21,gold,'center')
  if(me.hp&&me.interact&&!s.winner){
    const msg=me.interact==='plant'?'Segure E para plantar a C4':'Segure E para desarmar a C4'
    text(me.progress>0?(me.interact==='plant'?'Plantando...':'Desarmando...'):msg,cx,cy+82,20,gold,'center')
    rect(cx-108,cy+102,216,5,dark);rect(cx-108,cy+102,216*me.progress,5,gold)
  }else if(me.weapon==='c4'&&me.hp&&!s.winner)text('Leve a C4 até o ponto A ou B',cx,cy+86,18,gold,'center')
  if(p.reload>=0)text('Recarregando...',cx,cy+50,16,gold,'center')
  else if(WEAPONS[p.weapon]?.reserve&&!p.ammo&&me.hp)text('R   Recarregar',cx,cy+54,17,gold,'center')
  if(!me.hp&&!s.winner){
    text(p.hp?'Assistindo a '+p.name:'Você foi eliminado',cx,H-112,19,gold,'center')
    text('Aguarde a próxima rodada',cx,H-88,15,white,'center')
  }
  g.feed.forEach((f,i)=>{
    const y=26+i*26
    font(17);const x=W-22-c.measureText(f.victim).width
    text(f.victim,W-22,y,17,tint[f.t2],'right')
    if(f.head)text('⊕',x-16,y,19,gold,'center')
    const iconX=x-(f.head?63:38);killSymbol(f.gun,iconX,y)
    text(f.killer,iconX-38,y,17,tint[f.t1],'right')
  })
  if(!g.shop){
    if(me.team==='atk'&&s.drop)text('C4 no chão   •   Recupere a bomba',25,H-82,17,gold)
    else if(buyTime||waiting){
      const line=me.team==='def'?'CT   Defenda os pontos A e B.':me.c4?'TR   Você está com a C4. Use 5 para equipar.':'TR   Proteja o portador da C4.'
      text(line,25,H-82,17,gold)
    }
    g.calls.forEach((line,i)=>text(line.t,25,H-113-i*22,16,green))
  }
  if(s.winner){
    text(team[s.winner]+' venceu a '+(s.phase==='match'?'partida':'rodada'),cx,cy-56,30,gold,'center')
    text(s.reason,cx,cy-20,18,white,'center')
  }
  shade(false)
  if(g.radio){
    rect(30,cy-113,295,210,dark);text('RÁDIO  /  '+team[me.team],49,cy-86,20,gold)
    radio.forEach((v,i)=>text((i+1)+'.   '+v,49,cy-50+31*i,17))
    text('Z   Fechar',49,cy+74,14,gold)
  }
  if(g.keys.has('KeyM'))radar(g,cx,cy,Math.min(W,H)*.405,true)
  if(g.shop)buy(g,W,H)
  if(g.board)board(g,W,H)
  if(g.blind>0)rect(0,0,W,H,'rgba(249,249,235,'+Math.min(.98,g.blind/1.26)+')')
}

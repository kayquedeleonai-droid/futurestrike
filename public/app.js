import {maps} from './maps.js'
import {WEAPONS} from './shared.js'
import {icon} from './icons.js'
import {showroom,showFrame} from './render.js'
import {Match} from './match.js'
import {sound} from './sound.js'

const $=id=>document.getElementById(id)
const all=q=>[...document.querySelectorAll(q)]
const offline=location.protocol==='file:'||!!window.FUTURE_PRACTICE
const art=window.FUTURE_MAPS||{porto:'porto.png',polar:'polar.png'}
const cfg={name:'Operador '+(10+Math.floor(Math.random()*90)),volume:.64,sensitivity:2.2,fov:72,quality:1,map:'porto'}
try{Object.assign(cfg,JSON.parse(localStorage.getItem('future-strike-cfg')||'{}'))}catch{}
function save(){try{localStorage.setItem('future-strike-cfg',JSON.stringify(cfg))}catch{}}
function safe(value){const t=document.createElement('span');t.textContent=value;return t.innerHTML}
let noteTimer,tab='home',socket,online=false,rooms=[],links=[],pending=false,inviteSeen=false,ping
function note(msg){
  clearTimeout(noteTimer);$('notice').textContent=msg;$('notice').hidden=false
  noteTimer=setTimeout(()=>$('notice').hidden=true,2300)
}
function send(msg){if(socket?.readyState===1)socket.send(JSON.stringify(msg))}
const game=new Match(send,note,cfg)
function updateAudio(){
  sound.volume(cfg.volume)
  $('mute').innerHTML='<i>'+icon(cfg.volume>0?'sound':'quiet')+'</i>'
  $('mute').title=cfg.volume>0?'Silenciar':'Ativar som'
}
function setMap(id){
  cfg.map=id
  $('mapName').textContent=maps[id].name
  $('thumb').style.backgroundImage='url("'+art[id]+'")'
  save()
}
function switchTab(next){
  if(game.active)return
  tab=next
  $('menu').classList.toggle('sub',tab!=='home')
  all('.page').forEach(el=>el.hidden=el.id!==tab)
  all('nav button').forEach(el=>el.classList.toggle('active',el.dataset.tab===tab))
  if(tab==='rooms'){send({t:'lobby'});listRooms()}
  if(tab==='arsenal')selectGun('rifle')
}
function modal(title,body,wide=false){
  $('layer').hidden=false
  $('dialog').classList.toggle('wide',wide)
  $('dialogTitle').textContent=title
  $('content').innerHTML=body
}
function dismiss(){$('layer').hidden=true;$('content').replaceChildren()}
const bindings=[
  ['Mover','W A S D'],['Olhar','Mouse'],['Disparar','Clique esquerdo'],['Mirar','Clique direito'],
  ['Pular','Espaço'],['Agachar','C ou Ctrl'],['Andar devagar','Shift'],['Recarregar','R'],
  ['Arma primária, pistola e faca','1 2 3'],['Trocar arma','Q ou roda'],['Comprar na preparação','B e 1–4'],['Plantar ou desarmar','Segure E'],
  ['Placar','Tab'],['Menu da partida','Esc']
]
const guide='<div class="guideGrid">'+bindings.map(([a,b])=>'<div class="bind">'+a+'<kbd>'+b+'</kbd></div>').join('')+'</div><div class="mission"><b>Ataque</b> &nbsp; Plante a bomba em A ou B. Fique parado e segure E por 2,5 segundos.<br><b>Defesa</b> &nbsp; Proteja os dois pontos. Após o plantio, aproxime-se da bomba e segure E por 4 segundos.<br>Vence a primeira equipe a ganhar cinco rodadas. Quem for eliminado volta na rodada seguinte.</div>'
$('guide').innerHTML=guide
$('how').onclick=()=>modal('Controles',guide,true)
function settings(){
  const sliders=[['volume','Volume',0,1,.01],['sensitivity','Sensibilidade do mouse',.3,6,.1],['fov','Campo de visão vertical',60,89,1]]
  modal('Configurações',sliders.map(([k,label,min,max,step])=>'<label for="'+k+'">'+label+' &nbsp; <output id="'+k+'Value"></output></label><input type="range" id="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+cfg[k]+'">').join('')+
    '<label for="quality">Resolução 3D</label><select id="quality"><option value="1">Nativa · 100%</option><option value="0.8">Equilibrada · 80%</option><option value="0.65">Desempenho · 65%</option></select><button id="done" class="primary">Concluir</button>')
  for(const [k] of sliders){
    const set=()=>{$(k+'Value').textContent=k==='volume'?Math.round(cfg[k]*100)+'%':cfg[k]+(k==='fov'?'°':'')}
    set()
    $(k).oninput=()=>{cfg[k]=+$(k).value;set();if(k==='volume')updateAudio();save()}
  }
  $('quality').value=cfg.quality
  $('quality').onchange=()=>{cfg.quality=+$('quality').value;save()}
  $('done').onclick=dismiss
}
$('config').onclick=$('setGame').onclick=settings
$('who').onclick=()=>{
  modal('Perfil','<form id="profile"><label for="name">Apelido</label><input id="name" maxlength="18" required autocomplete="nickname"><button class="primary" type="submit">Salvar</button></form>')
  $('name').value=cfg.name;$('name').select()
  $('profile').onsubmit=e=>{
    e.preventDefault()
    const name=$('name').value.replace(/[^\p{L}\p{N} _+.\-]/gu,'').trim().slice(0,18)
    if(!name)return note('Digite um apelido.')
    cfg.name=name;$('nickname').textContent=name;save();dismiss()
  }
}
$('fullscreen').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
  catch{note('Use F11 para alternar a tela cheia.')}
}
let oldVol=.64
$('mute').onclick=()=>{if(cfg.volume>0){oldVol=cfg.volume;cfg.volume=0}else cfg.volume=oldVol;updateAudio();save()}
function selectGun(id){
  const labels={rifle:'Fuzil de assalto',sniper:'Fuzil de precisão',pistol:'Pistola',smg:'Submetralhadora',knife:'Corpo a corpo'}
  const w=WEAPONS[id]
  $('armList').innerHTML=Object.keys(labels).map(k=>'<button data-gun="'+k+'" class="'+(k===id?'sel':'')+'">'+WEAPONS[k].name+'</button>').join('')
  all('[data-gun]').forEach(b=>b.onclick=()=>selectGun(b.dataset.gun))
  $('gunName').textContent=w.name;$('gunType').textContent=labels[id]
  $('stats').innerHTML=[['Custo',w.price?'$'+w.price:'Inicial'],['Dano',w.damage],['Munição',id==='knife'?'—':w.mag+' / '+w.reserve]].map(([a,b])=>'<span>'+a+'<strong>'+b+'</strong></span>').join('')
  try{showroom($('armVisual'),id)}catch{note('Ative a aceleração de hardware e o WebGL 2 no navegador.')}
}
function status(label,on){
  $('status').classList.toggle('on',on)
  $('connectText').textContent=label
}
function addresses(){
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))return [location.origin]
  return links.length?links:[]
}
async function copyLink(url){
  try{await navigator.clipboard.writeText(url);note('Link copiado.');return}catch{}
  const field=document.createElement('textarea')
  field.value=url;field.style.position='fixed';document.body.append(field);field.select()
  let ok=false
  try{ok=document.execCommand('copy')}catch{}
  field.remove();note(ok?'Link copiado.':'Selecione e copie o endereço da sala.')
}
function invite(){
  const urls=addresses().map(url=>url+'/#sala='+game.room.id)
  modal('Convidar equipe',urls.length?'<p>Envie o link da rede do estúdio para os outros jogadores. A sala fica aberta enquanto houver alguém nela.</p>'+urls.map((u,i)=>'<input aria-label="Endereço da sala" readonly id="url'+i+'"><button class="primary" data-link="'+i+'">Copiar link</button>').join(''):'<p>Use o IP local deste computador e a porta '+location.port+'. Peça à equipe para abrir Salas e entrar em <b>'+safe(game.room.title)+'</b>.</p>')
  urls.forEach((u,i)=>{$('url'+i).value=u;$('url'+i).onclick=()=>$('url'+i).select()})
  all('[data-link]').forEach(b=>b.onclick=()=>copyLink(urls[b.dataset.link]))
}
function listRooms(){
  const phases={buy:'Preparação',waiting:'Aguardando jogadores',live:'Em jogo',planted:'Bomba ativada',end:'Fim de rodada',match:'Fim de partida'}
  const urls=addresses()
  $('addresses').innerHTML=urls.length?'Acesso pela rede &nbsp; '+urls.map((u,i)=>'<button data-copy="'+i+'">'+safe(u)+'</button>').join(' &nbsp; '):'Servidor local &nbsp; '+safe(location.host)
  all('[data-copy]').forEach(b=>b.onclick=()=>copyLink(urls[b.dataset.copy]))
  const target=$('roomList')
  target.replaceChildren()
  if(!rooms.length)target.innerHTML='<div class="empty"><strong>Nenhuma sala aberta</strong>Crie uma sala para jogar com a equipe ou treinar com bots.</div>'
  for(const r of rooms){
    const el=document.createElement('div');el.className='room'
    el.innerHTML='<div class="mapShot"></div><div><strong>'+safe(r.title)+'</strong><span>'+maps[r.map].name+' &nbsp; / &nbsp; '+(r.bots?'Com bots':'Sem bots')+'</span></div><div class="spacer"></div><div>'+phases[r.phase]+'<span>'+r.count+' / 10 jogadores</span></div><button class="ghost">'+(r.count===10?'Lotada':'Entrar')+'</button>'
    el.querySelector('.mapShot').style.backgroundImage='url("'+art[r.map]+'")'
    const button=el.querySelector('button');button.disabled=r.count===10;button.onclick=()=>setup(r)
    target.append(el)
  }
}
function setup(room=null){
  let team='auto'
  const title=room?'Entrar na sala':offline?'Configurar treino':'Criar sala'
  const mapOptions=Object.values(maps).map(m=>'<option value="'+m.id+'">'+m.name+'</option>').join('')
  const prefix=room?'<p>'+safe(room.title)+' &nbsp; / &nbsp; '+maps[room.map].name+'</p>':
    (offline?'':'<label for="roomTitle">Nome da sala</label><input maxlength="28" id="roomTitle">')+
    '<label for="map">Mapa</label><select id="map">'+mapOptions+'</select>'
  modal(title,prefix+'<div class="rowLabel">Equipe</div><div class="seg"><button data-team="auto" class="sel">Automática</button><button data-team="atk">Ataque</button><button data-team="def">Defesa</button></div>'+
    (!room&&!offline?'<label class="checkbox"><input type="checkbox" id="bots" checked>Completar equipes com bots</label>':'')+
    '<button class="primary" id="enter">'+(room?'Entrar':offline?'Iniciar treino':'Criar e entrar')+'</button>')
  if(!room){$('map').value=cfg.map;if(!offline)$('roomTitle').value='Sala de '+cfg.name}
  all('[data-team]').forEach(b=>b.onclick=()=>{team=b.dataset.team;all('[data-team]').forEach(el=>el.classList.toggle('sel',el===b))})
  $('enter').onclick=()=>{
    if(!room)setMap($('map').value)
    join({id:room?.id,map:room?.map||cfg.map,team,bots:$('bots')?.checked??true,title:$('roomTitle')?.value||''})
  }
}
function join(data){
  if(pending||game.active)return
  if(!offline&&!online)return note('Conectando ao servidor. Aguarde um instante.')
  try{game.prepare(data.map)}catch(e){console.error(e);note('O jogo requer WebGL 2. Ative a aceleração de hardware no navegador.');return}
  dismiss();game.lock();document.activeElement?.blur()
  if(offline){game.practice(data.map,cfg.name,data.team);return}
  pending=true;send({...data,t:'join',name:cfg.name})
}
function leave(){
  if(!offline)send({t:'leave'})
  game.close();dismiss();switchTab('home')
}
function pingNow(){send({t:'ping',v:performance.now()})}
function connect(){
  socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/play')
  socket.onopen=()=>{online=true;status('Servidor online',true);pingNow()}
  socket.onmessage=event=>{
    const m=JSON.parse(event.data)
    if(m.t==='pong'){
      ping=Math.max(0,Math.round(performance.now()-m.v))
      game.ping=ping;$('ping').textContent=ping+' ms'
    }
    if(m.t==='lobby'){
      rooms=m.rooms;links=m.links||[]
      if(tab==='rooms')listRooms()
      if(!inviteSeen&&location.hash.startsWith('#sala=')){
        inviteSeen=true
        const r=rooms.find(r=>r.id===location.hash.slice(6))
        switchTab('rooms');if(r)setup(r);else note('Essa sala foi encerrada.')
      }
    }
    if(m.t==='joined'){pending=false;game.enter(m)}
    if(m.t==='s'&&game.active)game.update(m.s,m.e)
    if(m.t==='note'){if(pending){pending=false;if(document.pointerLockElement)document.exitPointerLock()}note(m.message)}
    if(m.t==='bought'&&game.active)game.bought(m.value)
  }
  socket.onclose=()=>{
    status('Reconectando',false);$('ping').textContent=''
    online=pending=false;rooms=[]
    if(game.active){leave();note('Servidor desconectado. A partida foi interrompida.')}
    else if(document.pointerLockElement)document.exitPointerLock()
    if(tab==='rooms')listRooms()
    setTimeout(connect,1800)
  }
}
$('quick').onclick=()=>join({map:cfg.map,quick:true,team:'auto'})
$('make').onclick=$('newRoom').onclick=()=>setup()
$('leave').onclick=leave;$('invite').onclick=invite
$('backGame').onclick=()=>game.resume()
$('prev').onclick=$('next').onclick=()=>setMap(cfg.map==='porto'?'polar':'porto')
$('close').onclick=dismiss
$('layer').onclick=e=>{if(e.target===$('layer'))dismiss()}
window.addEventListener('keydown',e=>{
  if(e.code!=='Escape')return
  if(!$('layer').hidden)dismiss()
  else if(!game.active&&tab!=='home')switchTab('home')
})
all('[data-tab]').forEach(b=>b.onclick=()=>switchTab(b.dataset.tab))
all('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i))
document.addEventListener('pointerdown',e=>{
  sound.unlock()
  if(e.target.closest('button')&&!e.target.closest('#mute'))sound.click()
},{capture:true})
for(let i=0;i<21;i++){
  const el=document.createElement('span')
  el.className='spark'
  el.style.cssText='left:'+Math.random()*92+'%;animation-duration:'+(7+Math.random()*11)+'s;animation-delay:-'+Math.random()*14+'s;width:'+(1+Math.random()*2)+'px;height:2px'
  $('dust').append(el)
}
if(offline){
  document.body.classList.add('offline');status('Treino offline',false)
  $('make').querySelector('span').textContent='Ajustar treino'
}else{connect();setInterval(pingNow,2500)}
setMap(maps[cfg.map]?cfg.map:'porto')
$('nickname').textContent=cfg.name;updateAudio()
let last=performance.now()
function frame(ms){
  const dt=Math.min(.1,(ms-last)*.001)
  last=ms
  if(game.active)game.frame(dt)
  else if(tab==='arsenal')showFrame($('armVisual'),ms*.001)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

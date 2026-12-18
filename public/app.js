import {maps} from './maps.js'
import {WEAPONS} from './shared.js'
import {icon} from './icons.js'
import {showroom,showFrame} from './render.js'
import {Match} from './match.js'
import {sound} from './sound.js'

const $=id=>document.getElementById(id)
const all=q=>[...document.querySelectorAll(q)]
const offline=location.protocol==='file:'||!!window.FUTURE_PRACTICE
const art=window.FUTURE_MAPS||{fort:'fort.png',porto:'porto.png',polar:'polar.png'}
const cfg={name:'Operador '+(10+Math.floor(Math.random()*90)),volume:.64,sensitivity:2.2,fov:90,gunFov:62,offset:0,height:0,angle:0,left:false,quality:1,map:'fort',edition:0,fourThree:false}
try{Object.assign(cfg,JSON.parse(localStorage.getItem('future-strike-cfg')||'{}'))}catch{}
if(cfg.edition!==2){cfg.map='fort';cfg.edition=2;cfg.fov=90}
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
  if(tab==='home')mark($('quick'))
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
  ['Mover','W A S D'],['Olhar','Mouse'],['Disparar','Clique esquerdo'],['Luneta da Lynx','Botão direito'],
  ['Pular','Espaço'],['Agachar','C ou Ctrl'],['Andar devagar','Shift'],['Recarregar','R'],
  ['Arma primária, pistola e faca','1 2 3'],['Trocar arma','Q ou roda'],['Comprar na preparação','B e 1–9'],['Plantar ou desarmar','Segure E'],
  ['Alternar granadas','4'],['C4 ou soltar item','5 ou G'],['Rádio da equipe','Z e 1–4'],['Mapa ampliado','M'],['Placar','Tab'],['Menu da partida','Esc']
]
const guide='<div class="guideGrid">'+bindings.map(([a,b])=>'<div class="bind">'+a+'<kbd>'+b+'</kbd></div>').join('')+'</div><div class="mission"><b>TR</b> &nbsp; Leve a C4 até A ou B. Pare e segure E por 3 segundos ou selecione 5 e mantenha o botão esquerdo pressionado.<br><b>CT</b> &nbsp; Proteja os dois pontos. Segure E junto à bomba por 8 segundos ou 4 com o kit.<br>Vence a primeira equipe a ganhar cinco rodadas. Quem for eliminado volta na rodada seguinte.</div>'
$('guide').innerHTML=guide
$('how').onclick=()=>modal('Controles',guide,true)
function settings(){
  const sliders=[['volume','Volume',0,1,.01],['sensitivity','Sensibilidade do mouse',.3,6,.1],['fov','Campo de visão (base 4∶3)',75,110,1],['gunFov','Campo de visão da arma',53,74,1],['angle','Ângulo da arma',-10,10,1],['offset','Posição lateral',-50,50,1],['height','Altura da arma',-45,35,1]]
  modal('Opções','<div class="sliders">'+sliders.map(([k,label,min,max,step])=>'<label for="'+k+'">'+label+' &nbsp; <output id="'+k+'Value"></output></label><input type="range" id="'+k+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+cfg[k]+'">').join('')+
    '</div><label for="quality">Resolução 3D</label><select id="quality"><option value="1">Nativa · 100%</option><option value="0.8">Equilibrada · 80%</option><option value="0.65">Desempenho · 65%</option></select><label class="checkbox"><input type="checkbox" id="aspect"> Enquadramento clássico 4∶3</label><label class="checkbox"><input type="checkbox" id="left"> Arma na mão esquerda</label><div class="menuBottom"><button id="classicReset" class="ghost">Restaurar câmera</button><button id="done" class="primary">Concluir</button></div>')
  for(const [k] of sliders){
    const set=()=>{$(k+'Value').textContent=k==='volume'?Math.round(cfg[k]*100)+'%':cfg[k]+(['fov','gunFov','angle'].includes(k)?'°':'')}
    set()
    $(k).oninput=()=>{cfg[k]=+$(k).value;set();if(k==='volume')updateAudio();save()}
  }
  $('quality').value=cfg.quality
  $('quality').onchange=()=>{cfg.quality=+$('quality').value;save()}
  $('aspect').checked=cfg.fourThree
  $('aspect').onchange=()=>{cfg.fourThree=$('aspect').checked;save()}
  $('left').checked=cfg.left
  $('left').onchange=()=>{cfg.left=$('left').checked;save()}
  $('classicReset').onclick=()=>{Object.assign(cfg,{fov:90,gunFov:62,angle:0,offset:0,height:0,left:false});save();settings()}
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
  const labels={rifle:'Fuzil de assalto · TR',carbine:'Carabina · CT',sniper:'Fuzil de precisão',pistol:'Pistola',smg:'Submetralhadora',shotgun:'Escopeta',knife:'Corpo a corpo',he:'Explosiva',flash:'Luz',smoke:'Fumaça',c4:'Objetivo · TR'}
  const w=WEAPONS[id]
  $('armList').innerHTML=Object.keys(labels).map(k=>'<button data-gun="'+k+'" class="'+(k===id?'sel':'')+'">'+WEAPONS[k].name+'</button>').join('')
  all('[data-gun]').forEach(b=>b.onclick=()=>selectGun(b.dataset.gun))
  $('gunName').textContent=w.name;$('gunType').textContent=labels[id]
  $('stats').innerHTML=[['Custo',w.price?'$'+w.price:'Inicial'],['Dano',id==='shotgun'?'8 × 21':id==='he'?'Área':w.damage||'—'],['Munição',!w.reserve?'—':w.mag+' / '+w.reserve]].map(([a,b])=>'<span>'+a+'<strong>'+b+'</strong></span>').join('')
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
  modal(title,prefix+'<div class="rowLabel">Equipe</div><div class="seg"><button data-team="auto" class="sel">Automática</button><button data-team="atk">TR · Ataque</button><button data-team="def">CT · Defesa</button></div>'+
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
  socket.onopen=()=>{online=true;status('Conectado à LAN',true);pingNow()}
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
    if(m.t==='radio'&&game.active)game.receiveRadio(m.id,m.n)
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
function stepMap(by){
  const ids=Object.keys(maps)
  setMap(ids[(ids.indexOf(cfg.map)+by+ids.length)%ids.length])
}
$('prev').onclick=()=>stepMap(-1);$('next').onclick=()=>stepMap(1)
$('mapOpen').onclick=()=>{
  modal('Escolher mapa',Object.values(maps).map(m=>'<button class="mapRow" data-choice="'+m.id+'"><span class="mapShot"></span>'+m.name+'</button>').join(''))
  all('.mapRow').forEach(b=>{
    const id=b.dataset.choice
    b.querySelector('span').style.backgroundImage='url("'+art[id]+'")'
    b.classList.toggle('sel',id===cfg.map)
    b.onclick=()=>{setMap(id);dismiss()}
  })
}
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
const navButtons=all('#mainNav button')
function mark(btn){
  navButtons.forEach(b=>b.classList.toggle('selected',b===btn))
}
navButtons.forEach(b=>{
  b.onmouseenter=()=>{mark(b);sound.hover()}
  b.onfocus=()=>mark(b)
})
window.addEventListener('keydown',e=>{
  if(!game.active&&tab==='home'&&$('layer').hidden){
    if(['ArrowDown','ArrowUp'].includes(e.key)){
      e.preventDefault()
      const options=navButtons.filter(b=>b.offsetHeight)
      const i=options.findIndex(b=>b.classList.contains('selected'))
      const d=e.key==='ArrowDown'?1:-1
      const b=options[(i+d+options.length)%options.length];b.focus();mark(b);sound.hover()
    }else if(['ArrowLeft','ArrowRight'].includes(e.key)){
      e.preventDefault();stepMap(e.key==='ArrowLeft'?-1:1)
    }else if(e.key==='Enter'&&document.activeElement===document.body){
      e.preventDefault();document.querySelector('#mainNav .selected')?.click()
    }
  }
})
if(offline){
  document.body.classList.add('offline');status('Treino offline',false)
  $('make').querySelector('span').textContent='Configurar treino'
}else{connect();setInterval(pingNow,2500)}
setMap(maps[cfg.map]?cfg.map:'fort')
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

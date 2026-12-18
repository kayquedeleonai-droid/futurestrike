// Future Strike | dedicated LAN server. Only public/ is served.
import http from 'node:http'
import {networkInterfaces} from 'node:os'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {randomBytes} from 'node:crypto'
import {spawn} from 'node:child_process'
import {WebSocketServer} from 'ws'
import {maps} from './public/maps.js'
import {Game} from './public/sim.js'
import {radio} from './public/shared.js'

const TYPES={html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css',woff2:'font/woff2',png:'image/png',svg:'image/svg+xml',txt:'text/plain; charset=utf-8'}
const addresses=port=>Object.values(networkInterfaces()).flat().filter(i=>i.family==='IPv4'&&!i.internal).map(i=>'http://'+i.address+':'+port)
const clean=(text,max)=>typeof text==='string'?text.normalize('NFC').replace(/[^\p{L}\p{N} _+.\-]/gu,'').trim().slice(0,max):''
function send(ws,data){if(ws.readyState===1 && ws.bufferedAmount<262144) ws.send(typeof data==='string'?data:JSON.stringify(data))}
function note(ws,message){send(ws,{t:'note',message})}
export async function startServer(port=27015,host='0.0.0.0'){
  const server=http.createServer(async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Cache-Control','no-cache')
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; frame-ancestors 'none'")
    let path=req.url.split('?')[0]
    if(path==='/') path='/index.html'
    const type=TYPES[path.split('.').at(-1)]
    if(!['GET','HEAD'].includes(req.method)||!type||!/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)+$/.test(path)){
      res.writeHead(404).end();return
    }
    try{
      const bytes=await readFile(new URL('./public'+path,import.meta.url))
      res.writeHead(200,{'Content-Type':type,'Content-Length':bytes.length})
      res.end(req.method==='HEAD'?undefined:bytes)
    }catch{res.writeHead(404).end()}
  })
  const rooms=new Map()
  let counter=0, links=[]
  const sockets=new WebSocketServer({noServer:true,maxPayload:2048,perMessageDeflate:false})
  server.on('upgrade',(req,socket,head)=>{
    const origin=req.headers.origin
    if(req.url!=='/play'||(origin&&origin!=='http://'+req.headers.host&&origin!=='https://'+req.headers.host)||sockets.clients.size>=100){
      socket.destroy();return
    }
    sockets.handleUpgrade(req,socket,head,ws=>sockets.emit('connection',ws))
  })
  function summary(room){return {id:room.id,title:room.title,map:room.game.map.id,bots:room.game.bots,count:room.clients.size,phase:room.game.phase,score:room.game.score}}
  function lobby(ws){send(ws,{t:'lobby',rooms:[...rooms.values()].map(summary),links})}
  function refresh(){for(const ws of sockets.clients)if(!ws.room)lobby(ws)}
  function leave(ws){
    const room=ws.room
    if(!room)return
    room.clients.delete(ws)
    room.game.remove(ws.id)
    ws.room=null
    if(!room.clients.size)rooms.delete(room.id)
    refresh()
  }
  function join(ws,m){
    if(ws.room)return
    const name=clean(m.name,18)||'Operador'
    const team=['atk','def'].includes(m.team)?m.team:'auto'
    let room
    if(m.id){
      room=rooms.get(m.id)
      if(!room){note(ws,'A sala já foi encerrada.');return}
    }else{
      const map=typeof m.map==='string'&&Object.hasOwn(maps,m.map)?maps[m.map]:maps.porto
      if(m.quick)room=[...rooms.values()].find(r=>r.quick&&r.game.map===map&&r.clients.size<10)
      if(!room){
        if(rooms.size>=12){note(ws,'O servidor atingiu o limite de salas.');return}
        const id=randomBytes(4).toString('hex')
        room={id,title:m.quick?'Partida rápida · '+map.name:clean(m.title,28)||'Sala de '+name,quick:!!m.quick,
              game:new Game(map,m.quick||m.bots!==false),clients:new Set()}
        rooms.set(id,room)
      }
    }
    if(room.clients.size>=10||!room.game.add(ws.id,name,team)){
      note(ws,'Equipe lotada. Escolha outra ou use a seleção automática.');return
    }
    ws.room=room
    room.clients.add(ws)
    send(ws,{t:'joined',id:ws.id,room:summary(room),s:room.game.state()})
    refresh()
  }
  sockets.on('connection',ws=>{
    ws.id='u'+(++counter);ws.room=null;ws.active=true;ws.tokens=140
    ws.on('error',()=>ws.terminate())
    ws.on('pong',()=>ws.active=true)
    ws.on('close',()=>leave(ws))
    ws.on('message',(raw,binary)=>{
      if(binary||--ws.tokens<0)return
      let m
      try{m=JSON.parse(raw.toString())}catch{return}
      if(!m||typeof m!=='object')return
      if(m.t==='ping'){send(ws,{t:'pong',v:Number.isFinite(m.v)?m.v:0});return}
      if(m.t==='lobby'){lobby(ws);return}
      if(m.t==='leave'){leave(ws);return}
      if(m.t==='join'){join(ws,m);return}
      if(!ws.room)return
      const g=ws.room.game
      if(m.t==='i')g.input(ws.id,m)
      if(m.t==='radio' && Number.isInteger(m.n) && radio[m.n] && (!ws.sent||Date.now()-ws.sent>1200)){
        const speaker=g.players.find(p=>p.id===ws.id)
        if(!speaker?.hp)return
        ws.sent=Date.now()
        for(const peer of ws.room.clients){
          if(g.players.find(p=>p.id===peer.id)?.team===speaker.team)
            send(peer,{t:'radio',id:ws.id,n:m.n})
        }
      }
      if(m.t==='a'&&['buy','equip','reload','drop'].includes(m.type)){
        const err=g.action(ws.id,m.type,typeof m.value==='string'?m.value:'')
        if(err)note(ws,err)
        else if(m.type==='buy')send(ws,{t:'bought',value:m.value})
      }
    })
    lobby(ws)
  })
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,host,ok)})
  port=server.address().port
  try { links=addresses(port) } catch { links=[] }
  let last=performance.now(),debt=0,frame=0
  const tick=setInterval(()=>{
    const now=performance.now()
    debt+=Math.min(200,now-last)
    last=now
    while(debt>=1000/60){
      debt-=1000/60
      frame++
      for(const room of rooms.values()){
        room.game.tick(1/60)
        if(frame%2===0){
          const msg=JSON.stringify({t:'s',s:room.game.state(),e:room.game.drain()})
          for(const ws of room.clients)send(ws,msg)
        }
      }
      if(frame%60===0){
        for(const ws of sockets.clients)ws.tokens=140
        if(frame%180===0)refresh()
        if(frame%600===0)for(const ws of sockets.clients){
          if(!ws.active)ws.terminate()
          else{ws.active=false;ws.ping()}
        }
      }
    }
  },1000/120)
  return {server,port,links,close:async()=>{
    clearInterval(tick)
    for(const ws of sockets.clients)ws.terminate()
    sockets.close()
    server.closeAllConnections()
    await new Promise(resolve=>server.close(resolve))
  }}
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||27015)
  try{
    const game=await startServer(port,process.env.HOST||'0.0.0.0')
    const local='http://localhost:'+game.port
    console.log('\n   FUTURE STRIKE     /     SERVIDOR LAN\n')
    console.log('   Neste computador  '+local)
    console.log('   Compartilhe com a equipe na mesma rede:')
    for(const ip of game.links)console.log('                      '+ip)
    if(!game.links.length)console.log('   Use o endereço IPv4 do anfitrião e a porta '+game.port+' nos outros computadores.')
    console.log('\n   Mantenha esta janela aberta. Ctrl+C encerra o servidor.\n')
    if(process.argv.includes('--open')&&process.platform==='win32'){
      spawn('explorer.exe',[local],{stdio:'ignore',detached:true}).on('error',()=>{}).unref()
    }
  }catch(err){
    console.error(err.code==='EADDRINUSE'?'Porta em uso. Verifique se o Future Strike já está rodando em http://localhost:'+port:err.message)
    process.exitCode=1
  }
}

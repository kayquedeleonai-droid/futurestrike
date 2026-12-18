import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import WebSocket from 'ws'
import {startServer} from '../server.js'
import {WEAPONS} from '../public/shared.js'

// Use a temporary port and the same wire protocol used by the desktop clients.
// Messages may arrive while the test is inspecting the other socket.
async function fixture(t) {
  const service = await startServer(0, '127.0.0.1')
  t.after(() => service.close())
  const host = '127.0.0.1:' + service.port
  const origin = 'http://' + host
  async function client() {
    const ws = new WebSocket('ws://' + host + '/play', {origin})
    const inbox = []
    ws.on('message', bytes => inbox.push(JSON.parse(bytes.toString())))
    const send = message => ws.send(JSON.stringify(message))
    async function read(type, check = () => true) {
      const signal = AbortSignal.timeout(2000)
      while (true) {
        while (inbox.length) {
          const msg = inbox.shift()
          if (msg.t === type && check(msg)) return msg
        }
        await once(ws, 'message', {signal})
      }
    }
    const state = async check => (await read('s', m => check(m.s))).s
    const lobby = await read('lobby')
    return {ws, send, read, state, lobby}
  }
  return {origin, client}
}

test('static assets are available, server files stay private', async t => {
  const {origin} = await fixture(t)
  for(const path of ['/','/app.js','/vendor/three.module.min.js','/vendor/three.core.min.js','/fonts/anton-400.woff2','/cover.png','/fort.png','/fort-world.js','/throwables.js','/fonts/stencil.woff2']) {
    const file=await fetch(origin+path,{method:'HEAD'})
    assert.equal(file.status,200,path)
  }
  const get = await fetch(origin + '/shared.js?v=1')
  assert.equal(get.status, 200)
  assert.match(get.headers.get('content-type'), /javascript/)
  assert.match(await get.text(), /export const WEAPONS/)
  const head = await fetch(origin + '/shared.js', {method: 'HEAD'})
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('content-length'), get.headers.get('content-length'))
  assert.equal(await head.text(), '')
  for (const path of ['/server.js', '/package.json', '/test/server.test.js']) {
    const response = await fetch(origin + path)
    assert.equal(response.status, 404)
    assert.equal(await response.text(), '')
  }
})

test('two clients share round state, inventories and room lifecycle', async t => {
  const {client} = await fixture(t)
  const [a, b] = await Promise.all([client(), client()])
  assert.deepEqual(a.lobby.rooms, [])
  a.send({t:'join', title:'Estúdio', name:'Téo', map:'polar', team:'atk', bots:false})
  const first = await a.read('joined')
  const room = first.room.id
  assert.equal(first.s.phase, 'waiting')
  assert.equal(first.s.players.length, 1)
  const listing = await b.read('lobby')
  assert.equal(listing.rooms[0].id, room)
  assert.equal(listing.rooms[0].title, 'Estúdio')
  assert.equal(listing.rooms[0].map, 'polar')
  assert.equal(listing.rooms[0].count, 1)
  b.send({t:'join', id:room, name:'Luz', team:'auto'})
  const second = await b.read('joined')
  assert.notEqual(second.id, first.id)
  assert.equal(second.room.id, room)
  assert.equal(second.s.phase, 'buy')
  const both = await a.state(s => s.phase === 'buy')
  assert.deepEqual(both.players, second.s.players)
  const atk = s => s.players.find(p => p.id === first.id)
  const def = s => s.players.find(p => p.id === second.id)
  assert.equal(atk(both).team, 'atk')
  assert.equal(def(both).team, 'def')
  const initial = atk(both).money
  a.send({t:'a', type:'buy', value:'rifle'})
  assert.equal((await a.read('bought')).value, 'rifle')
  const seen = await b.state(s => atk(s).weapon === 'rifle')
  assert.equal(atk(seen).money, initial - WEAPONS.rifle.price)
  assert.equal(def(seen).weapon, 'pistol')
  assert.equal(def(seen).money, initial)

  a.send({t:'a', type:'buy', value:'unknown'})
  assert.match((await a.read('note')).message, /indisponível/i)
  a.send({t:'i', seq:42, money:99999, hp:200, x:999, yaw:0.5, pitch:0.25})
  a.send({t:'a', type:'buy', value:'sniper', money:99999, price:0})
  assert.match((await a.read('note')).message, /insuficiente/i)
  a.send({t:'a', type:'equip', value:'pistol'})
  const equipped = s => atk(s).seq === 42 && atk(s).weapon === 'pistol'
  const [own, remote] = await Promise.all([a.state(equipped), b.state(equipped)])
  assert.deepEqual(atk(own), atk(remote))
  assert.equal(atk(own).primary, 'rifle')
  assert.equal(atk(own).yaw, 0.5)
  assert.equal(atk(own).x, atk(both).x)
  assert.equal(atk(own).hp, 100)
  assert.equal(atk(own).money, atk(seen).money)
  b.send({t:'leave'})
  const waiting = await a.state(s => s.phase === 'waiting')
  assert.deepEqual(waiting.players.map(p => p.id), [first.id])
  await b.read('lobby', m => m.rooms.length === 1 && m.rooms[0].count === 1)
  a.ws.close()
  await b.read('lobby', m => m.rooms.length === 0)
  b.send({t:'join', id:room})
  assert.match((await b.read('note')).message, /encerrada/i)
})

test('quick play shares bots by map and replaces a departing player', async t => {
  const {client} = await fixture(t)
  const [a, b, c] = await Promise.all([client(), client(), client()])
  const quick = {t:'join', map:'porto', quick:true}
  a.send({...quick, name:'A'})
  const first = await a.read('joined')
  assert.equal(first.s.players.length, 10)
  assert.equal(first.s.players.filter(p => p.bot).length, 9)
  assert.equal(first.s.phase, 'buy')
  b.send({...quick, name:'B'})
  const second = await b.read('joined')
  assert.equal(second.room.id, first.room.id)
  assert.equal(second.room.count, 2)
  const both = await a.state(s => s.players.some(p => p.id === second.id))
  assert.equal(both.players.filter(p => p.bot).length, 8)
  for (const team of ['atk','def']) {
    const players = both.players.filter(p => p.team === team)
    assert.equal(players.length, 5)
    assert.equal(players.filter(p => !p.bot).length, 1)
  }
  c.send({...quick, map:'polar', name:'C'})
  const separate = await c.read('joined')
  assert.notEqual(separate.room.id, first.room.id)
  assert.equal(separate.room.map, 'polar')
  assert.equal(separate.room.count, 1)
  b.ws.close()
  const solo = await a.state(s => s.players.every(p => p.id !== second.id))
  assert.equal(solo.players.length, 10)
  assert.equal(solo.players.filter(p => p.bot).length, 9)
  assert.equal(solo.phase, 'buy')
  c.send({t:'ping', v:12345})
  assert.equal((await c.read('pong')).v, 12345)
})

test('a sixth attacker can switch to defense, but an eleventh player cannot join', async t => {
  const {client} = await fixture(t)
  const clients = await Promise.all(Array.from({length:11}, client))
  clients[0].send({t:'join', team:'atk', bots:false})
  const {room} = await clients[0].read('joined')
  const join = (i, team) => clients[i].send({t:'join', id:room.id, team, name:'P'+i})
  for (let i=1; i<5; i++) {
    join(i, 'atk')
    const joined = await clients[i].read('joined')
    assert.equal(joined.s.phase, 'waiting')
  }
  join(5, 'atk')
  await clients[5].read('note')
  for (let i=5; i<10; i++) {
    join(i, 'auto')
    const joined = await clients[i].read('joined')
    assert.equal(joined.s.phase, 'buy')
    assert.equal(joined.s.players.find(p => p.id === joined.id).team, 'def')
    assert.equal(joined.room.count, i+1)
  }
  join(10, 'auto')
  await clients[10].read('note')
  clients[10].send({t:'lobby'})
  const listing = await clients[10].read('lobby')
  assert.equal(listing.rooms[0].count, 10)
})

test('fortress radio messages reach teammates only and respect cooldown', async t => {
  const {client} = await fixture(t)
  const [a,b,c] = await Promise.all([client(),client(),client()])
  a.send({t:'join',team:'atk',name:'Azul',map:'fort',bots:false})
  const {id, room} = await a.read('joined')
  assert.equal(room.map,'fort')
  b.send({t:'join',id:room.id,team:'def',name:'Verde'})
  await b.read('joined')
  c.send({t:'join',id:room.id,team:'atk',name:'Rosa'})
  await c.read('joined')
  const collect = peer => {
    const list = []
    peer.ws.on('message', bytes => {
      const m = JSON.parse(bytes.toString())
      if(m.t==='radio') list.push(m)
    })
    return list
  }
  const enemy=collect(b), ally=collect(c)
  a.send({t:'radio',n:99})
  a.send({t:'radio',n:0})
  a.send({t:'radio',n:3})
  // Confirm processing and delivery on all three sockets without a fixed delay.
  for(const peer of [a,b,c]){
    peer.send({t:'ping',v:17})
    await peer.read('pong',m=>m.v===17)
  }
  assert.deepEqual(ally,[{t:'radio',id,n:0}])
  assert.deepEqual(enemy,[])
})

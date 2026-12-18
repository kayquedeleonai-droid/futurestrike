// Deterministic rules tests. Fixture dimensions keep aiming and site occupancy
// exact without depending on any particular scenery.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Game} from '../public/sim.js'
import {maps} from '../public/maps.js'
import {WEAPONS} from '../public/shared.js'

function field(wall=false) {
  return {bounds:[-20,-20,20,20],boxes:wall?[{x:0,z:0,w:5,d:1,h:3}]:[],
    sites:[{x:0,z:1,r:3,name:'A'},{x:12,z:-5,r:3,name:'B'}],
    spawns:{atk:[{x:0,z:1}],def:[{x:0,z:-1}]}}
}
function start(wall=false) {
  const g=new Game(field(wall),false)
  assert.ok(g.add('a','Jogador A','atk'))
  assert.ok(g.add('b','Jogador B','def'))
  return g
}
function frames(g,n) {
  for(let i=0;i<n;i++) g.tick(1/60)
}
function hold(g,id,cmd,n) {
  for(let i=0;i<n;i++){
    if(i%3===0) g.input(id,cmd)
    g.tick(1/60)
  }
}
function get(g,id='a') {
  return g.state().players.find(p=>p.id===id)
}

test('Teams, buy freeze, money, stock and return to lobby',()=>{
  const g=new Game(field(),false)
  assert.ok(g.add('a','Ana','auto'))
  assert.equal(g.state().phase,'waiting')
  assert.equal(g.action('a','buy','rifle'),'')
  assert.ok(g.action('a','buy','sniper'))
  assert.ok(g.action('a','buy','rifle'))
  assert.ok(g.add('b','Bruno','auto'))
  assert.equal(g.state().phase,'buy')
  assert.equal(g.action('a','buy','armor'),'')
  assert.ok(g.action('a','buy','armor'))
  assert.equal(get(g).money,4200-WEAPONS.rifle.price-650)
  hold(g,'a',{fire:true,f:1,jump:true},300)
  assert.equal(get(g).z,1)
  assert.equal(get(g).y,0)
  assert.equal(get(g).ammo,WEAPONS.rifle.mag)
  frames(g,300)
  assert.equal(g.phase,'live')
  assert.ok(g.action('b','buy','armor'))
  g.remove('b')
  assert.equal(g.phase,'waiting')
  assert.equal(get(g).money,4200)
})

test('Input cannot set health or position, click shorter than a tick, cover and reload',()=>{
  const g=start(true)
  frames(g,600)
  g.input('a',{x:500,hp:500,yaw:Infinity,pitch:NaN,fire:true})
  g.input('a',{fire:false,seq:9})
  frames(g,1)
  assert.equal(get(g).hp,100)
  assert.equal(get(g).x,0)
  assert.equal(get(g).seq,9)
  const shots=g.drain().filter(e=>e.type==='shot')
  assert.equal(shots.length,1)
  assert.ok(Math.abs(shots[0].tz-.5)<.0001)
  assert.equal(get(g,'b').hp,100)
  assert.equal(get(g).ammo,WEAPONS.pistol.mag-1)
  g.action('a','reload')
  frames(g,15)
  assert.ok(get(g).reload>0)
  g.action('a','equip','knife')
  g.action('a','equip','pistol')
  assert.equal(get(g).reload,-1)
  g.action('a','reload')
  frames(g,120)
  assert.equal(get(g).ammo,WEAPONS.pistol.mag)
  assert.equal(get(g).reserve,WEAPONS.pistol.reserve-1)
  hold(g,'a',{f:1},60)
  assert.ok(get(g).z>=.839)
})

test('Death, headshot, round, win by five and fresh match',()=>{
  const g=start()
  for(let i=1;i<=5;i++){
    frames(g,600)
    g.input('a',{fire:true})
    frames(g,1)
    const kills=g.drain().filter(e=>e.type==='kill')
    assert.deepEqual(kills,[{type:'kill',id:'a',victim:'b',weapon:'pistol',head:true}])
    assert.equal(g.score.atk,i)
    assert.equal(g.winner,'atk')
    assert.equal(get(g,'b').hp,0)
    assert.equal(get(g).kills,i)
    if(i<5) frames(g,240)
  }
  assert.equal(g.phase,'match')
  frames(g,480)
  assert.equal(g.phase,'buy')
  assert.equal(g.round,1)
  assert.equal(get(g).kills,0)
  assert.deepEqual(g.score,{atk:0,def:0})
})

test('Interrupted plant, planted bomb after attacker death and defuse',()=>{
  const g=start()
  frames(g,600)
  assert.equal(get(g).interact,'plant')
  hold(g,'a',{use:true},90)
  assert.ok(get(g).progress>.5)
  hold(g,'a',{},1)
  assert.equal(get(g).progress,0)
  hold(g,'a',{use:true},150)
  assert.equal(g.state().bomb.site,'A')
  assert.equal(get(g,'b').interact,'defuse')
  hold(g,'b',{fire:true,yaw:Math.PI},1)
  assert.equal(get(g).hp,0)
  assert.equal(g.phase,'planted')
  hold(g,'b',{use:true},240)
  assert.equal(g.winner,'def')
  assert.ok(g.drain().some(e=>e.type==='defuse'))
})

test('Plant clock and explosion, time-out without a plant',()=>{
  const g=start()
  frames(g,600)
  hold(g,'a',{use:true},150)
  frames(g,1800)
  assert.equal(g.winner,'atk')
  assert.ok(g.drain().some(e=>e.type==='explode'))
  frames(g,240+600+95*60)
  assert.equal(g.winner,'def')
  assert.equal(g.reason,'Tempo esgotado')
})

for (const map of Object.values(maps)) {
  test(map.id+' – bots, server capacity and paths to both objectives',()=>{
    const g=new Game(map,true)
    for(let i=0;i<10;i++) {
      assert.ok(g.add('u'+i,'Visitante '+i,'auto'))
      assert.equal(g.state().players.length,10)
      assert.equal(g.state().players.filter(p=>p.bot).length,9-i)
    }
    assert.equal(g.add('u10','Visitante 10','auto'),false)
    frames(g,610)
    for(let i=0;i<9;i++) g.remove('u'+i)
    frames(g,60)
    assert.equal(g.state().players.filter(p=>p.bot).length,9)
    assert.ok(g.state().players.some(p=>p.bot&&p.speed>0))
    assert.equal(new Set(g.state().players.map(p=>p.id)).size,10)
    for (const spawn of [...map.spawns.atk,...map.spawns.def]) for (const site of map.sites) {
      let last=spawn
      for (const waypoint of g.nav.route(spawn,site)) {
        assert.ok(g.nav.open(last,waypoint,.34))
        last=waypoint
      }
      assert.equal(last,site)
    }
  })
}

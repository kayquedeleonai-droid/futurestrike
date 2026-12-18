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
    spawns:{atk:[{x:0,z:1},{x:2,z:1}],def:[{x:0,z:-1}]}}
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
  assert.equal(get(g).progress,.5)
  assert.equal(get(g).weapon,'c4')
  hold(g,'a',{},1)
  assert.equal(get(g).progress,0)
  hold(g,'a',{use:true},180)
  assert.equal(g.state().bomb.site,'A')
  assert.equal(get(g,'b').interact,'defuse')
  hold(g,'b',{fire:true,yaw:Math.PI},1)
  assert.equal(get(g).hp,0)
  assert.equal(g.phase,'planted')
  hold(g,'b',{use:true},240)
  assert.equal(get(g,'b').progress,.5)
  hold(g,'b',{use:true},240)
  assert.equal(g.winner,'def')
  assert.ok(g.drain().some(e=>e.type==='defuse'))
})

test('Plant clock and explosion, time-out without a plant',()=>{
  const g=start()
  frames(g,600)
  hold(g,'a',{use:true},180)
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

test('Exclusive kit and team rifles, manual C4 plant with fire and 4s kit defuse',()=>{
  const g=start()
  assert.ok(g.action('a','buy','kit'))
  assert.ok(g.action('a','buy','carbine'))
  assert.ok(g.action('b','buy','rifle'))
  assert.equal(g.action('b','buy','carbine'),'')
  assert.equal(g.action('b','buy','kit'),'')
  assert.ok(g.action('b','buy','kit'))
  assert.equal(get(g,'b').money,4200-WEAPONS.carbine.price-400)
  assert.ok(get(g,'b').kit)
  assert.equal(g.action('a','equip','c4'),'')
  assert.ok(g.action('b','equip','c4'))
  frames(g,600)
  hold(g,'a',{fire:true},179)
  assert.equal(g.phase,'live')
  hold(g,'a',{fire:true},1)
  assert.equal(g.phase,'planted')
  assert.equal(get(g).c4,false)
  assert.equal(get(g).weapon,'pistol')
  hold(g,'b',{use:true},239)
  assert.equal(g.phase,'planted')
  hold(g,'b',{use:true},1)
  assert.equal(g.winner,'def')
})

test('C4 handed to an arriving human in buy, bot fills vacated slot',()=>{
  const g=new Game(maps.porto,true)
  g.add('b','B','def')
  const holder=()=>g.state().players.filter(p=>p.c4)
  assert.equal(holder().length,1)
  assert.equal(holder()[0].bot,true)
  g.add('a','A','atk')
  g.add('c','C','atk')
  assert.equal(holder().length,1)
  assert.equal(holder()[0].id,'a')
  g.remove('a')
  assert.equal(holder().length,1)
  assert.equal(holder()[0].id,'c')
  frames(g,600)
  g.remove('c')
  assert.equal(holder().length,1)
  assert.equal(holder()[0].bot,true)
})

test('TR recovers dropped C4 after manual drop, elimination or disconnect',()=>{
  for (const mode of ['drop','kill','leave']) {
    const g=start()
    g.add('c','C','atk')
    frames(g,600)
    assert.equal(get(g,'c').interact,null)
    if (mode==='drop') {
      g.action('a','equip','c4')
      assert.equal(g.action('a','drop'),'')
      assert.equal(get(g).weapon,'pistol')
    } else if (mode==='kill') {
      hold(g,'b',{fire:true,yaw:Math.PI},1)
      assert.equal(get(g).hp,0)
    } else g.remove('a')
    const drop=g.state().drop
    assert.ok(drop)
    assert.equal(g.state().players.filter(p=>p.c4).length,0)
    const p=get(g,'c')
    hold(g,'c',{f:1,yaw:Math.atan2(p.x-drop.x,p.z-drop.z)},20)
    assert.equal(get(g,'c').c4,true)
    assert.equal(g.state().drop,null)
    assert.equal(get(g,'b').c4,false)
  }
})

test('Shotgun shell produces eight pellet traces and the dropped primary retains ammunition',()=>{
  const g=start()
  assert.equal(g.action('a','buy','shotgun'),'')
  frames(g,600)
  hold(g,'a',{fire:true,pitch:.8},1)
  const shots=g.drain().filter(e=>e.type==='shot')
  assert.equal(shots.length,1)
  assert.equal(shots[0].pellets.length,7)
  assert.equal(get(g).ammo,WEAPONS.shotgun.mag-1)
  assert.equal(g.action('a','drop'),'')
  assert.equal(g.state().weapons[0].weapon,'shotgun')
  frames(g,1)
  assert.equal(get(g).primary,null)
  assert.equal(get(g,'b').weapon,'shotgun')
  assert.equal(get(g,'b').ammo,WEAPONS.shotgun.mag-1)
  assert.equal(g.state().weapons.length,0)
})

test('Grenade inventory, smoke occlusion, single throw and automatic switch',()=>{
  const g=start()
  assert.equal(g.action('a','buy','smoke'),'')
  assert.ok(g.action('a','buy','smoke'))
  assert.equal(g.action('a','equip','smoke'),'')
  frames(g,600)
  hold(g,'a',{fire:true,pitch:-1.52},1)
  assert.equal(g.state().grenades.length,1)
  assert.equal(get(g).grenades.smoke,0)
  assert.equal(get(g).weapon,'smoke')
  hold(g,'a',{fire:true,pitch:-1.52},15)
  assert.equal(get(g).weapon,'pistol')
  hold(g,'a',{fire:true,pitch:-1.52},150)
  assert.equal(g.state().smokes.length,1)
  assert.equal(g.sight(g.players[0],g.players[1]),false)
  assert.equal(g.drain().filter(e=>e.type==='shot').length,0)
  frames(g,820)
  assert.equal(g.state().smokes.length,0)
})

test('HE can eliminate the C4 carrier; friendly damage is disabled',()=>{
  const g=start()
  g.add('c','C','atk')
  g.action('a','buy','rifle')
  frames(g,600)
  g.blastDamage('c',g.players[0],119,'he')
  assert.equal(get(g).hp,100)
  g.blastDamage('b',g.players[0],119,'he')
  assert.equal(get(g).hp,0)
  assert.equal(get(g,'b').kills,1)
  assert.ok(g.state().drop)
  assert.equal(g.state().weapons[0].weapon,'rifle')
  assert.equal(g.drain().find(e=>e.type==='kill').weapon,'he')
})

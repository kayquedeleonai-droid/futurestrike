import test from 'node:test'
import assert from 'node:assert/strict'
import {buyGrenade,toss,tickGrenades,smokeBlocked,grenadeState} from '../public/throwables.js'

function field(boxes=[]){
  return {
    map:{boxes,bounds:[-35,-35,35,35]},projectiles:[],smokes:[],clock:0,
    players:[],events:[],hits:[],
    blastDamage(id,p,amount,weapon){this.hits.push({id,target:p.id,amount,weapon})}
  }
}
function actor(id,x,z,team='atk'){
  return {id,team,hp:100,x,y:0,z,yaw:0,pitch:0,money:800}
}
function step(g,n){
  for(let i=0;i<n;i++){g.clock+=1/60;tickGrenades(g,1/60)}
}
function at(g,weapon){
  g.projectiles.push({weapon,key:1,id:'thrower',team:'atk',x:0,y:1.2,z:0,t:.015,rest:true})
  step(g,1)
  assert.equal(g.projectiles.length,0)
}
test('One of each throwable, money is charged only on success, snapshots are detached',()=>{
  const g=field(),p=actor('a',0,10)
  assert.ok(buyGrenade(p,'constructor'))
  for(const w of ['he','smoke','flash']){
    assert.equal(buyGrenade(p,w),'')
    assert.ok(buyGrenade(p,w))
    p.weapon=w
    assert.equal(toss(g,p),'')
    assert.ok(toss(g,p))
  }
  assert.equal(p.money,0)
  assert.ok(buyGrenade(p,'he'))
  assert.equal(g.events.filter(e=>e.type==='throw').length,3)
  assert.equal(g.projectiles.length,3)
  const snap=grenadeState(g)
  assert.equal(snap.grenades[0].z,10)
  step(g,12)
  assert.ok(g.projectiles[0].z<10)
  assert.equal(snap.grenades[0].z,10)
  step(g,100)
  assert.deepEqual(g.events.filter(e=>e.type==='detonate').map(e=>e.weapon),['flash','he','smoke'])
  assert.equal(g.projectiles.length,0)
})
test('Thrown object cannot tunnel through a thin wall or a floor on large steps',()=>{
  const g=field([{x:0,z:0,h:5,w:32,d:.05}])
  const p=actor('a',0,1)
  buyGrenade(p,'he');p.weapon='he'
  toss(g,p)
  tickGrenades(g,.15)
  const obj=g.projectiles[0]
  assert.ok(obj.z>.11&&obj.vz>0)
  for(let i=0;i<80;i++){step(g,1);assert.ok(obj.y>=.085&&obj.z>.1)}
})
test('HE respects solid cover, friendlies and distance falloff',()=>{
  const g=field([{x:0,z:-1,h:3,w:5,d:.25}])
  g.players=[actor('thrower',0,1),actor('friend',1,0),actor('behind',0,-2,'def'),
    actor('near',1.4,1.1,'def'),actor('far',5,1,'def'),actor('outside',11,1,'def')]
  at(g,'he')
  assert.deepEqual(g.hits.map(h=>h.target),['thrower','near','far'])
  assert.ok(g.hits.every(h=>h.id==='thrower'&&h.weapon==='he'))
  assert.ok(g.hits[1].amount>g.hits[2].amount)
})
test('Flash uses 3D cover and viewing direction and sets bot blind time',()=>{
  const g=field([{x:0,z:5,h:3,w:4,d:.5}])
  g.players=[{...actor('sees',0,3),bot:true},actor('back',0,-3),actor('blocked',0,6),actor('far',0,25)]
  at(g,'flash')
  const blinded=g.events.filter(e=>e.type==='blind')
  assert.deepEqual(blinded.map(e=>e.id),['sees'])
  assert.ok(blinded[0].duration>2&&blinded[0].duration<=3.3)
  assert.equal(g.players[0].blindUntil,g.clock+blinded[0].duration)
})
test('Smoke blocks intersecting views during its active period and then disperses',()=>{
  const g=field()
  at(g,'smoke')
  step(g,60)
  const a=actor('a',0,6),b=actor('b',0,-6)
  assert.equal(grenadeState(g).smokes.length,1)
  assert.equal(smokeBlocked(g,a,b),true)
  assert.equal(smokeBlocked(g,a,actor('c',0,5)),false)
  assert.equal(smokeBlocked(g,{...a,y:7},{...b,y:7}),false)
  step(g,721)
  assert.equal(grenadeState(g).smokes.length,0)
  assert.equal(smokeBlocked(g,a,b),false)
})

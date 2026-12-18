// Fortaleza do Sol. All elevations in metres. The bell tower separates the
// market's three northbound approaches from the patrol's two receiving courts.
const boxes=[]
const add=(kind,x,z,w,d,h,style=0)=>boxes.push({kind,x,z,w,d,h,style})
const archways=[]
function gate(x,z,span,depth,side,height,style=0){
  // Only the piers reach playable height. The soffit starts above a full jump.
  for(const s of [-1,1])add('pier',x+s*(span+side)/2,z,side,depth,height,style)
  archways.push({x,z,span,depth,side,height,style})
}
function spawn(x,z){
  return [[0,0],[-2.4,-3.8],[2.4,-3.8],[-4.4,-.4],[4.4,-.4]]
     .map(([a,b])=>({x:x+a,z:z+b*Math.sign(z)}))
}
for(const s of [-1,1]){
  add('rampart',s*32.5,0,1,61,4.55)
  add('rampart',0,s*30.5,66,1,4.2)
}
// South approach. An outer street bypasses each end of the palace gate.
gate(-3.6,14.4,6.6,3.7,4.25,7.5)
add('home',-15.7,25.5,8,9,8,1)
add('home',7,25.5,7.8,9,6.45,2)
add('case',-10.65,22.1,1.75,1.75,1.8)
add('case',2,24.25,1.85,1.85,1.8)
add('home',-20.8,14,10.8,5.6,6.15,0)
add('home',10.7,13,5.5,9.6,8.4,3)
add('case',-17.3,10.1,2,2,2.1)
add('parapet',-25.1,21.5,4.8,1.2,1.05)
add('home',27,24,10,12,8,1)
add('parapet',17.8,21.9,1.4,5.2,1.05)
add('case',21,19.8,1.8,1.8,1.75)
// Bazaar, covered west lane and the central clock tower.
gate(-22.7,2.7,4.5,5.5,2.35,6.35,1)
add('home',-12.9,2,6,9,7.5,2)
add('parapet',-6,6.9,4.6,1.05,1.04)
add('tower',1.6,.2,6.8,7.15,8.3,1)
add('case',-2.8,-2.4,1.7,1.7,1.88)
add('home',12,-1,7,8.7,6.4,0)
add('case',14.4,4.4,1.92,1.92,1.95)
add('home',23.5,7,10,5.2,7.25,1)
add('parapet',26.7,-.2,1.2,4.2,1.02)
add('case',-30.8,-4.7,2.1,2.1,2.18)
// Defensive positions around the garden passage and both courts.
gate(22.25,-4.55,5,2.2,1.65,6.4,2)
add('home',-13,-14.6,9.8,9,8.95,3)
add('case',-18.95,-13.7,1.8,1.8,2.08)
add('home',-28.5,-19,7,9,7.3,1)
add('case',-26.9,-13.4,1.82,1.82,1.8)
add('case',-19.2,-4.6,2,2,2)
add('parapet',-27.3,-7,1.25,4.3,1.01)
add('parapet',-3.75,-9.2,1.34,4.85,1.06)
gate(4.8,-15.2,5.85,3.4,4.35,7.3,1)
add('home',16.4,-21.5,6.2,9.4,7.8,2)
add('case',14.5,-15.7,1.82,1.82,1.84)
add('case',25.4,-10.6,2.05,2.05,2)
add('home',28.75,-21.8,6.5,10.2,6.35,0)
add('parapet',22.8,-19.5,1.1,4.4,1.04)
add('home',-9.9,-27,13.5,6,6.45,0)
add('case',-2.02,-25.1,1.8,1.8,1.75)
add('case',11.9,-22.9,2.05,2.05,2.05)

export const fort={
  id:'fort',name:'Fortaleza do Sol',bounds:[-32,-30,32,30],boxes,archways,
  sites:[{x:-22.5,z:-9.3,r:3.72,name:'A'},{x:20.6,z:-12.15,r:3.86,name:'B'}],
  spawns:{atk:spawn(-4.3,28.2),def:spawn(5.85,-28.2)}
}

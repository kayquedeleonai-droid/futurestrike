import {fort} from './fort.js'
// Meters. The center, X width and Z depth here define both the server's
// physical world and the client's scenery. All boxes sit on the ground.
function yard(id, name, width, depth, a, b) {
  const x = width / 2, z = depth / 2
  const boxes = []
  const add = (kind,X,Z,w,d,h,tint=0,tag='') => boxes.push({x:X,z:Z,w,d,h,kind,tint,tag})
  for (const s of [-1,1]) {
    add('fence', s*(x+.5), 0, 1, depth+2, 4.25)
    add('fence', 0, s*(z+.5), width, 1, 4.25)
  }
  const sites = [a,b].map(([x,z,r],i)=>({name:i?'B':'A',x,z,r}))
  const spawns = {}
  function team(side,cx,cz) {
    spawns[side] = [ [0,0],[-2.25,-3.55],[2.25,-3.55],[-4,0],[4,0] ]
      .map(([x,z])=>({x:x+cx,z:cz+z*Math.sign(cz)}))
  }
  const map = {id,name,bounds:[-x,-z,x,z],boxes,sites,spawns}
  return {map,team,add}
}
function portoSeco() {
  const {map,add,team} = yard('porto','Porto Seco',62,58,[-21,-10,3.45],[20,-11,3.8])
  team('atk',-2,25)
  team('def',2,-25)
  // Export yard. A broad loading apron forks at the bonded warehouse.
  add('hall',-24,23,14,12,7,0,'04')
  add('hall',23.5,22.5,15,13,6.4,2,'03')
  add('cargo',-12,17,2.6,8.6,2.8,1)
  add('hall',-1,14.5,10,6.5,6.8,1,'02')
  add('cargo',10.5,14,2.6,9,5.6,0)
  add('crate',5,18.6,1.75,1.75,1.75)
  add('block',-17,12.4,4.5,1,1)
  add('cargo',-25.5,8.5,8,2.6,2.8,0)
  add('crate',-21,6,1.9,1.9,1.9)
  add('cargo',23,11.5,6.5,2.6,2.8,1)
  add('crate',20,9.2,1.65,1.65,1.65)
  // Three offset cuts through the center. The dock office faces the silo.
  add('hall',-14,-.5,8.5,12,7.8,2,'01')
  add('cargo',-5,.8,2.6,8.5,2.8,0)
  add('crate',-3.1,4.2,1.9,2,1.9)
  add('block',2,-1,3.2,1.1,1)
  add('hall',10,0,7.5,11,5.8,0,'05')
  add('cargo',22,1.5,8,2.6,5.6,2)
  add('crate',17,-.3,1.8,1.8,1.8)
  add('hall',-28.5,-2,5,8,4.8,1,'07')
  add('block',-23.3,-3,1.2,3.65,1.05)
  add('cargo',29,-5,4,9,2.8,0)
  // West manifest point, customs access and east inspection point.
  add('cargo',-24,-16,9.5,2.6,2.8,1)
  add('crate',-16,-12.1,2,2,2)
  add('hall',-24.5,-25,13,8,8.5,1,'06')
  add('cargo',-10,-16.8,2.6,8.6,5.6,0)
  add('crate',-12.1,-18.9,1.75,1.75,1.75)
  add('hall',-.5,-13.6,8.4,9.4,6.6,0,'08')
  add('block',5.8,-14,3.2,1.2,1)
  add('cargo',11.7,-14.8,2.6,10.5,2.8,1)
  add('crate',14,-10.5,2,2,2)
  add('cargo',22,-17,8.6,2.6,2.8,0)
  add('hall',25,-25.5,12,7,7.3,2,'09')
  add('crate',25,-12,1.75,1.75,1.75)
  return map
}
function estacaoPolar() {
  const {map,add,team} = yard('polar','Estação Polar',56,64,[-19,-6.25,3.6],[18.5,-15.6,3.45])
  team('atk',5,28)
  team('def',-6,-28)
  // Runway and service area
  add('hall',-19,28,18,8,6,1,'11')
  add('cargo',-6,24.5,2.6,8,2.8,0)
  add('hall',24,24,8,16,6,2,'12')
  add('cargo',7,20,10,2.6,2.8,2)
  add('crate',11.5,22.4,1.75,1.75,1.75)
  add('hall',-11,13,14,8,6.25,0,'13')
  add('crate',-19.5,14,1.8,1.8,1.8)
  add('block',-22.5,20,5,1,1)
  add('cargo',-25.5,7,5,2.6,2.8,1)
  add('cargo',-15,3,9,2.6,2.8,2)
  // The observatory splits a wide central plaza
  add('hall',2.25,3.75,10,14.5,7.1,2,'14')
  add('cargo',5,12,7,2.6,2.8,1)
  add('block',-5.75,4.5,1,4,1)
  add('crate',-4,-2.5,1.75,1.75,1.75)
  add('cargo',14,9,2.6,10.5,2.8,0)
  add('hall',22.5,-.65,11,9.5,5.6,1,'15')
  add('block',16,2.75,1.15,3,1)
  add('cargo',11,-6,2.6,9,2.8,2)
  // Crosslinks around the two radar stations
  add('hall',-26,-10,4,12,5.5,0,'16')
  add('hall',-10.5,-10,6,13.5,7,1,'17')
  add('cargo',-20.5,-13.25,7,2.6,2.8,2)
  add('crate',-22.8,-10.8,1.75,1.75,1.75)
  add('hall',-23,-26.5,10,11,7,2,'18')
  add('block',-12,-22,4.6,1.2,1)
  add('cargo',0,-19,2.6,8.6,5.6,1)
  add('cargo',.5,-10.6,8.6,2.6,2.8,0)
  add('hall',9,-20.25,6.5,13,6.3,0,'19')
  add('crate',14,-18.2,1.75,1.75,1.75)
  add('cargo',18.5,-10,8,2.6,2.8,2)
  add('hall',22,-27,12,10,5,1,'20')
  add('crate',22.5,-19.8,2,2,2)
  return map
}
export const maps = {fort,porto:portoSeco(), polar:estacaoPolar()}

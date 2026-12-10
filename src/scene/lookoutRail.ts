import {ARCHIPELAGO,groundHeight} from '../islands/world.ts';
import {Paper,beam,box,type Vec} from './paperGeometry.ts';
const island='lighthouse-center',room=ARCHIPELAGO[island].rooms.find(r=>r.id==='rail')!;
// Two short canted bays hug the seaward side of the existing deck; not the
// bench backrest or the two open mouths to the square and ramp.
export const railFeet=[174,212,252,289].map(a=>{
  const t=a*Math.PI/180,r=room.r*.895,x=room.at.x+Math.cos(t)*r,z=room.at.z+Math.sin(t)*r;
  return {x,z,y:groundHeight(island,{x,z})};
});
export function lookoutRail(b:Paper) {
  const oak='#715e4d', shade='#514d45', top='#b79d76', end='#d6c29a';
  for(const [i,p] of railFeet.entries()) {
    const a=(i-1)*.31;
    box(b,p.x,p.y-.036,p.z,.12,.465,.115,oak,top,a);
    box(b,p.x,p.y+.418,p.z,.153,.056,.143,shade,end,a);
    // Light linen binding makes the spacing read even at native low render scale.
    box(b,p.x,p.y+.275,p.z,.125,.054,.119,'#aa977b','#ceb68b',a);
  }
  for(let i=1;i<railFeet.length;i++){
    const a=railFeet[i-1],c=railFeet[i],at=(u:number,y:number):Vec=>[a.x+(c.x-a.x)*u,a.y+(c.y-a.y)*u+y,a.z+(c.z-a.z)*u];
    // A cap rail and a sagging single rope, never a horizontal seat plane.
    beam(b,at(.005,.406),at(.995,.406),.049,.048,'#a58b68','#71624e',5);
    beam(b,at(.045,.225),at(.50,.163),.018,.017,'#aa9875','#766c56',4);
    beam(b,at(.50,.163),at(.955,.225),.017,.018,'#aa9875','#766c56',4);
  }
}

import * as T from 'three';
import {Paper,beam,type Vec} from './paperGeometry.ts';

function morph(shapes:Paper[]){
  const [g,...other]=shapes.map(x=>x.geom());
  g.morphAttributes.position=other.map(x=>x.getAttribute('position'));
  g.morphAttributes.normal=other.map(x=>x.getAttribute('normal'));
  g.computeBoundingSphere();return g;
}

const sparX=.13, sparZ=.62;
export function skiffSpar(){
  const p=new Paper();
  beam(p,[sparX,-.01,sparZ],[sparX,2.15,sparZ],.042,.025,'#896244','#714f3d',6);
  for(const y of [.19,.25,.68,1.85,1.90])
    beam(p,[sparX,y,sparZ],[sparX,y+.028,sparZ],.047,.045,'#c3ad78','#8b7454',7);
  // The forestay terminates on the actual bow, not on the pilot or a second hull.
  beam(p,[sparX,2.02,sparZ],[.00,.15,.89],.011,.011,'#a79371','#776650',4);
  return p.geom();
}

/** A small outboard lug ahead of the helm preserves the child's silhouette.
 * Creased cloth, reef band and hems are THE SAME topology in all three poses. */
export function skiffLug(){
  const shapes=[0,.5,1].map(stage=>{
    const p=new Paper();
    const point=(u:number,v:number):Vec=>{
      const pleat=Math.sin(u*Math.PI*3.7+v*.38);
      const closed:Vec=[sparX+.012+.066*u+.034*pleat, .65+.67*v+.052*Math.sin(u*3.1), sparZ+.015+.058*pleat-.043*u];
      const mid:Vec=[sparX+.012+.57*u*(1-.54*v), .71+1.01*v+.047*u, sparZ-.38*u+.128*pleat*Math.sin(Math.PI*u)];
      const open:Vec=[sparX+.012+1.16*u*(1-.51*v), .75+1.38*v+.05*u-.17*u*v, sparZ-.77*u+.38*u*v+.16*Math.sin(Math.PI*u)*(.55+.45*v)];
      return stage===0?closed:stage===.5?mid:open;
    };
    const us=[0,.16,.39,.67,1],vs=[0,.10,.235,.58,1];
    const palette=[['#9d6744','#af7048','#b5754a','#ad704b'],['#d68d59','#de9965','#e7a573','#d59163'],['#e9d19b','#efd8a5','#e5c795','#eed4a2'],['#efdcad','#f4e3ba','#efdaaa','#e7ce9e']];
    for(let r=0;r<4;r++)for(let c=0;c<4;c++){
      const a=point(us[c],vs[r]),b=point(us[c+1],vs[r]),d=point(us[c],vs[r+1]),e=point(us[c+1],vs[r+1]),ink=palette[r][c];
      p.tri(a,b,e,ink);p.tri(a,e,d,ink,c%2?.98:1.02);
    }
    return p;
  });
  return morph(shapes);
}
export function setLug(m:T.Mesh,fill:number){
  const w=m.morphTargetInfluences;if(!w)return;
  const t=Math.max(0,Math.min(1,fill));w[0]=2*t*(1-t);w[1]=t*t;
}

/** Authored half of a moving bow wave, mirrored at the second shoulder.
 * Its leading edge stays in contact with the stem. A low green face leads
 * into a short broken ivory crest; the lee slivers move out and fall back. */
export function splitFoam(){
 const shapes=[0,1].map(beat=>{
   const p=new Paper();
   // [beam, forward, surface breadth, crest height]; +Z is the actual prow.
   const stations=[[.075,.94,.009,.016],[.18,.87,.052,.04],[.32,.70,.091,.079],[.485,.49,.12,.118],[.63,.27,.12,.106],[.735,.048,.09,.075],[.805,-.14,.055,.038],[.875,-.245,.009,.010]];
   const rail=stations.map(([x,z,b,h],i)=>{
     const swell=Math.sin(Math.PI*i/7),dx=beat*.045*swell,back=beat*.061*swell;
     return [[x-b*.66+dx,.008,z-back],[x+dx,h*(.78+beat*.42),z+.011-back],[x+b*.51+dx,h*.68+.006,z+.004-back],[x+b+dx,.005,z-.022-back]] as Vec[];
   });
   for(let i=1;i<rail.length;i++)for(let k=0;k<3;k++)p.quad(rail[i-1][k],rail[i][k],rail[i][k+1],rail[i-1][k+1],['#529f9f',i===4||i===6?'#b9e1d7':'#e8f2db','#9acfc4'][k]);
   // Three small spray flecks. All remain abreast of the bow, not in the stern wake.
   for(const [n,x,z,r] of [[0,.43,.71,.038],[1,.64,.52,.053],[2,.82,.18,.039]]){
     const u=x+beat*(.04+.017*n),y=.091+.045*n+beat*(n===1?.099:-.043),v=z-.095*beat;
     const a:Vec=[u-r*.55,y-.023,v+.043],b:Vec=[u+r*.75,y+.031,v],c:Vec=[u+r*.40,y+.025,v-.065],d:Vec=[u-r*.55,y-.017,v-.014];
     p.quad(a,b,c,d,n===1?'#e9f4e1':'#c7e8d8');
   }
   return p;
 });
 return morph(shapes);
}

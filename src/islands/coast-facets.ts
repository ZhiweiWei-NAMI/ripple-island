// One triangulation for the paper cap and its local contact queries.
import {ShapeUtils,Vector2} from 'three';
type Pt=[number,number];
const ccw=(p:Pt[])=>p.reduce((s,v,i)=>s+v[0]*p[(i+1)%p.length][1]-v[1]*p[(i+1)%p.length][0],0)>0?p:p.reverse();
const mid=(a:Pt,b:Pt):Pt=>[(a[0]+b[0])*.5,(a[1]+b[1])*.5],dist=(a:Pt,b:Pt)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
export function visitCoastFacets(rings:Pt[][],visit:(a:Pt,b:Pt,c:Pt)=>void){
 const out=ccw([...rings[0]]),holes=rings.slice(1).map(h=>ccw([...h]).reverse()),verts=[out,...holes].flat();
 const tris=ShapeUtils.triangulateShape(out.map(p=>new Vector2(...p)),holes.map(h=>h.map(p=>new Vector2(...p))));
 const split=(a:Pt,b:Pt,c:Pt,i:number)=>{const A=dist(a,b),B=dist(b,c),C=dist(c,a),l=Math.max(A,B,C);
  if(l<=1.38||i===9){visit(a,b,c);return;}
  if(l===A){const p=mid(a,b);split(a,p,c,i+1);split(p,b,c,i+1);}
  else if(l===B){const p=mid(b,c);split(a,b,p,i+1);split(a,p,c,i+1);}
  else {const p=mid(c,a);split(a,b,p,i+1);split(p,b,c,i+1);}
 };
 for(const [i,j,k] of tris)split(verts[i],verts[j],verts[k],0);
}

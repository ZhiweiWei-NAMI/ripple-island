import { Paper, arc, type Pt, type Vec } from './paperGeometry';
/** A splintered root print, with NO trunk or shin-height blocking geometry. Foot can cross the area's true center. */
export function cutStumpPrint(b:Paper, x:number,z:number,r:number){
 const edge:Pt[]=[[-.75,-.08],[-.64,-.43],[-.24,-.66],[.21,-.59],[.64,-.47],[.78,.09],[.56,.38],[.33,.58],[-.09,.69],[-.60,.50]];
 const split= (q:Pt, i:number):Vec=>[x+q[0]*r,.046+(i%4)*.006,z+q[1]*r];const crown=edge.map(split);
 for(let i=0;i<edge.length;i++){let j=(i+1)%edge.length,a=crown[i],d=crown[j];b.quad([a[0],.009,a[2]],[d[0],.009,d[2]],d,a,i%2?'#766251':'#6c574b');b.tri(a,d,[x-.027,.053,z+.01],i%3?'#b39c72':'#c3ac82');}
 for(let k=0;k<2;k++)arc(b,x-.022,.067+k*.002,z+.009,.111+k*.096,.076+k*.082,.09+k*.27,4.27+k*.28,.021,'#8c765c',14);
 const splinter=(dx:number,dz:number,s:number,yaw:number)=>{const a=Math.cos(yaw),d=Math.sin(yaw),v=(u:number,y:number,w:number):Vec=>[x+dx+(u*a-w*d)*s,y,z+dz+(u*d+w*a)*s];let p=v(-.22,.037,-.044),q=v(.182,.026,-.044),end=v(.30,.027,.002),top=v(-.14,.091,.002),gap=v(-.206,.037,.052);b.tri(p,q,top,'#a18663');b.tri(top,q,end,'#dbc499');b.tri(gap,top,end,'#ba9b74');b.tri(p,top,gap,'#826c56');};
 splinter(-.23,.23,.99,.49);splinter(.33,.09,.81,-.64);splinter(.10,-.36,.67,-.89);splinter(-.48,-.09,.67,-.11);
}

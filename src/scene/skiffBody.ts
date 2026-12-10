// Geometry shared unchanged with the displayed skiff: the pilot's narrow
// footboard, benches, and folded rim are finite, not an infinite deck.
import {Paper,beam,box,strips,type Pt,type Vec} from './paperGeometry.ts';
export function coil(b:Paper,x:number,y:number,z:number,s:number){let prev:Vec=[x+.05*s,y,z];for(let j=1;j<72;j++){let f=j/72,a=f*6.28*2.7,rr=s*(.05+f*.21);let p:Vec=[x+Math.cos(a)*rr,y+.014*Math.sin(f*5),z+Math.sin(a)*rr*.8];beam(b,prev,p,.021*s,.021*s,'#b4a083','#81735b',4);prev=p;}}
export function skiff(b:Paper,x:number,y:number,z:number,scale:number,ang=-.30){
 let px=(u:number,h:number,v:number):Vec=>[x+scale*(u*Math.cos(ang)-v*Math.sin(ang)),y+scale*h,z+scale*(u*Math.sin(ang)+v*Math.cos(ang))];
 let outline:Pt[]=[[-1.08,0],[-.72,-.34],[-.25,-.44],[.52,-.4],[.88,-.25],[.91,.26],[.44,.40],[-.24,.43],[-.74,.31]],lo=outline.map(([a,w])=>px(a*.79,-.10,w*.38)),hi=outline.map(([a,w])=>px(a,.13+Math.max(0,-a-.50)*.23,w)),inner=outline.map(([a,w])=>px(a*.90,.10,w*.78));strips(b,lo,hi,['#5c5348','#705e4d','#81705a','#514f47'],49);strips(b,hi,inner,['#cbb997','#bea789']);b.surface(inner,'#66584b');for(let v of [-.38,.27]){let a=px(v,.14,-.32),c=px(v,.14,.32);beam(b,a,c,.048*scale,.047*scale,'#a68c6d','#8f7a60',4);}let q=px(.04,.17,0);coil(b,q[0],q[1],q[2],scale*.73);
}

export function pilotHull(b:Paper){
 skiff(b,0,-.105,0,.89,-Math.PI*.5);for(let k=1;k<b.p.length;k+=3)b.p[k]*=1.78;
 box(b,0,-.068,0,.53,.053,.44,'#795f48','#a18565');
}

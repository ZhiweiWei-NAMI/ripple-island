import * as T from 'three';
import {WORLD, FIELD, type WorldMode} from '../game/contract';
import {Paper,V,arc,beam,box,ccw,cleanLoop,drum,ellipse,isoline,lineDist,normal,rand,ribbon,sdf,strips,tile,type Pt,type Vec} from './paperGeometry';
export const TIDE=-2.38;
export type Hull={poly:Pt[];water:Pt[];bb:[number,number,number,number]};
export type Flag={at:Vec; length:number;drop:number;role:'ochre'|'red'|'cream';angle?:number};
export type LightSpot=[number,number,number,number];
export type Sign={x:number;y:number;z:number;text:'trial'|'look'|'return';width:number};
export type Coast={openedRange?:{id:string;wholeStart:number;brokenEnd:number;end:number};land:T.BufferGeometry;greens:T.BufferGeometry;warm:T.BufferGeometry;wet:T.BufferGeometry;hulls:Hull[];flags:Flag[];lights:LightSpot[];signs:Sign[];seaY:number;marsh:Pt;fog:Vec[];floor:Pt[]};
const stone=['#b4a48b','#cfba99','#b7a48d','#d6c4a5'],slate=['#434651','#4f505a','#39434f','#514e52','#41434d'],brown=['#554343','#694b43','#74584b'],brass=['#8e6741','#d2a56a','#72543e'];const front=['#302f35','#33383f','#494344','#272d34','#524942','#36363c'],nearSea=['#25333b','#263d44','#39444b','#29353b','#323c44'];
const minmax=(p:Pt[]):[number,number,number,number]=>[Math.min(...p.map(q=>q[0])),Math.max(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[1]))];
function shelf(b:Paper,hulls:Hull[],p:Pt[],topY:number,upper:string,seed:number,opts:{tall?:number;distant?:boolean;capBand?:number}={}){
 let r=rand(seed),N=p.length,yBase=opts.tall??(topY-TIDE+.60);const h=yBase;
 const depths=[0,.018,.058,.091,.162,.237,.605,.663,.870,1], outs=[0,.011,.018,-.033,.017,-.045,-.097,-.082,-.17,-.22];
 const co=[['#dfcbaa','#c8b899','#d2c09a'],['#958779','#b9a384','#b3a08a'],['#b9aa91','#cfbd9a','#a8997d'],['#655d58','#766c61','#575458'],['#978878','#877b72','#776f67'],front,front,['#726f68','#655e5d','#545458'],nearSea];
 let ns=p.map((_,i)=>normal(p,i)),waves=p.map(([x,z])=>Math.sin(x*1.5+.8*z)*.065+Math.sin(x*.65-1.9*z)*.09),fac=p.map(()=>.7+r()*.64);
 let rings=depths.map((fr,l)=>p.map(([x,z],i):Vec=>{let n=ns[i],bend=waves[i]*(fr/.36>1?1:fr/.36)*.43,dist=outs[l]*(h*.58)+bend+((l>4)?(r()-.55)*.17:0);return [x+n[0]*dist,topY-fr*h+(l>0?waves[i]*fac[i]*(l<4?.20:1):0),z+n[1]*dist]}));
 b.cap(p,topY,upper);
 const distant=opts.distant??false;
 for(let l=0;l<rings.length-1;l++){
  for(let i=0;i<N;i++){let j=(i+1)%N, a=rings[l][i],aa=rings[l][j], d=rings[l+1][i],dd=rings[l+1][j],cp=co[l],k=cp[Math.floor(r()*cp.length)];
  if(!distant&&l===5&&r()>.24){let n=ns[i],t=.18+r()*.42;let m:Vec=[a[0]+(dd[0]-a[0])*t+n[0]*.08,a[1]+(dd[1]-a[1])*t,a[2]+(dd[2]-a[2])*t+n[1]*.08];b.tri(a,aa,m,front[Math.floor(r()*front.length)]);b.tri(m,dd,d,k,.75);b.tri(a,m,d,front[Math.floor(r()*front.length)]);b.tri(aa,dd,m,k,.89);}else b.quad(a,aa,dd,d,k);
  if(!distant&&l>4&&r()>.89){let n=ns[i],a0:Vec=[a[0]+n[0]*.014,a[1]-.08,a[2]+n[1]*.014],a1:Vec=[a0[0]+(aa[0]-a[0])*.8,a0[1]-.07,a0[2]+(aa[2]-a[2])*.8];b.tri(a0,a1,[a0[0]+(aa[0]-a[0])*.4,a0[1]-.12,a0[2]+(aa[2]-a[2])*.4],'#807970');}
 }}
 let topR=rings.length-2;while(topR>0&&rings[topR][0][1]<TIDE)topR--;let wat=p.map((_,i):Pt=>{let a=rings[topR][i],d=rings[Math.min(topR+1,rings.length-1)][i],f=Math.max(0,Math.min(1,(TIDE-a[1])/(d[1]-a[1]||1)));return [a[0]+f*(d[0]-a[0]),a[2]+f*(d[2]-a[2])];});hulls.push({poly:p,water:wat,bb:minmax(wat)});
}
function roadSurface(b:Paper,p:Pt[],seed:number,mode:WorldMode){
 let r=rand(seed),n=p.length,outer:Vec[]=p.map(([x,z])=>V(x,.003,z)),inner:Vec[]=[],edge:Vec[]=[];let isA=mode==='arena';
 for(let i=0;i<n;i++){let [x,z]=p[i],q=normal(p,i),w=isA?(.47+.38*Math.max(0,Math.sin(x*1.34+z*.58))+.13*r()):(.25+.14*Math.sin(x*1.76+z*.55)+.07*r());
 inner.push(V(x-q[0]*w,.006,z-q[1]*w));edge.push(V(x-q[0]*(w+.12),.007,z-q[1]*(w+.12)));
 }
 // Three real surfaces: warm exposed cap, narrow paper incision and dark worked basalt.
 for(let i=0;i<n;i++){let j=(i+1)%n,cs=stone[Math.floor(r()*stone.length)];b.quad(outer[i],outer[j],inner[j],inner[i],cs);b.quad(inner[i],inner[j],edge[j],edge[i],isA?'#7a7770':'#82796f');}
 b.cap(edge.map(t=>[t[0],t[2]]),.008,isA?'#43546b':'#4a5869');
 // Hand-laid weathering: long low-contrast bedding interrupted before reaching actors; no false tell.
 for(let i=0;i<(isA?128:60);i++){let x=r()*19-9.5,z=r()*12.5-6.3,d=sdf(p,x,z);if(d>-.32||d<-(isA?5:.98))continue;let a=.14+r()*.55,w=.18+r()*.78,kk=isA?['#495a70','#45556b','#4e5c6e','#42536a']:['#515f70','#536273','#505969'];tile(b,x,.009+r()*.001,z,w,.04+r()*.14,a,kk[Math.floor(r()*kk.length)],r);}
 // Edge grit exists only on the stone lip, never across the playable lane.
 for(let i=0;i<n;i++){if(i%2&&r()>.32)continue;let q=normal(p,i),[x,z]=p[i],wx=x-q[0]*(.1+r()*.15),wz=z-q[1]*(.1+r()*.15),a=Math.atan2(q[0],-q[1]);tile(b,wx,.013,wz,.08+r()*.36,.04+r()*.08,a,['#8e877a','#b7ae90','#a7a584','#d9cbae'][i%4],r);}
}
function grass(b:Paper,x:number,y:number,z:number,size:number,seed:number,colset=0){
 let r=rand(seed),palette=[['#737f6a','#9d9e76','#b8b189','#818963'],['#7e907d','#b4b995','#9aa98a','#81936c'],['#a9986c','#c5b486','#797e65','#a6a780']][colset];for(let i=0;i<7+Math.floor(size*4);i++){let a=r()*6.28,dx=Math.cos(a),dz=Math.sin(a),w=size*(.06+.09*r()),h=size*(.3+.59*r()),u=x+(r()-.5)*size*.36,v=z+(r()-.5)*size*.38,off=size*(.14+.33*r()),tip:Vec=[u+dx*off+.17*size,y+h,v+dz*off],fold:Vec=[u+dx*off*.37,y+h*.43,v+dz*off*.37];b.tri([u-w*dz,y,v+w*dx],fold,tip,palette[i%4]);b.tri(fold,[u+w*dz,y,v-w*dx],tip,palette[(i+1)%4],.91);}}
function crag(b:Paper,x:number,y:number,z:number,rx:number,rz:number,h:number,seed:number,colors:string[],cap?:string){
 let r=rand(seed),a=ellipse(x,z,rx,rz,7+Math.floor(r()*3),seed,.32),n=a.length;
 let low=a.map(([u,v]):Vec=>[u,y,v]),mid=a.map(([u,v]):Vec=>[x+(u-x)*(.80+r()*.24),y+h*(.36+r()*.25),z+(v-z)*(.87+r()*.16)]),top=a.map(([u,v]):Vec=>[x+(u-x)*.70-.09*rx,y+h*(.77+.24*r()),z+(v-z)*.63+.16*rz]);for(let i=0;i<n;i++){let j=(i+1)%n;b.quad(low[i],low[j],mid[j],mid[i],colors[i%colors.length]);b.tri(mid[i],mid[j],top[j],colors[(i+2)%colors.length]);b.tri(mid[i],top[j],top[i],colors[(i+1)%colors.length]);}for(let i=0;i<n;i++)b.tri(top[i],top[(i+1)%n],[x-.09*rx,y+h,z+.18*rz],cap||colors[(i+3)%colors.length]);
}
function lantern(b:Paper,g:Paper,x:number,y:number,z:number,size:number){let u=size*.49;drum(b,x,z,[y,y+size*.11,y+size*.19],[u*.77,u,u*.84],[brass],6,.2);drum(g,x,z,[y+size*.18,y+size*.72],[u*.69,u*.57],[['#ffe2a3','#fff4c4','#ffbd66']],6,.2);drum(b,x,z,[y+size*.70,y+size*.8,y+size*.96],[u*.8,u*.95,u*.12],[brass,['#7e5f46','#ad7e4f']],6,.2);for(let j=0;j<6;j++){let a=.2+j*Math.PI/3,px=Math.cos(a),pz=Math.sin(a);beam(b,[x+u*.76*px,y+size*.15,z+u*.76*pz],[x+u*.65*px,y+size*.73,z+u*.65*pz],size*.026,size*.021,'#7a5d45','#52473e',4)}}
function tower(b:Paper,g:Paper,flags:Flag[],lights:LightSpot[],x:number,y:number,z:number,s:number){
 const n=10,R=(v:number)=>s*v,Y=(v:number)=>y+s*v;
 const lev=(a:number[],d:number[],p:string[][])=>drum(b,x,z,a.map(Y),d.map(R),p,n,Math.PI*.05);
 lev([0,.11,.23,.38],[.91,.94,.79,.78],[stone,['#786e61'],stone]);lev([.37,.50,1.38,1.46,2.13,2.20,2.36],[.78,.72,.61,.61,.52,.51,.51],[['#634943','#725347'],['#8f574b','#a76956','#825245','#b66e57'],['#d0ab8a','#b39c83'],['#895348','#966250','#a86e5b'],['#c4a688'],['#895f4e']]);
 // Masonry is made of narrow inset paper cuts, rather than an undifferentiated cone.
 for(let k=0;k<7;k++){let yy=.62+k*.20,rr=.715-(yy-.50)*.12;for(let j=0;j<n;j++){let a=.15+(j+(k%2)*.43)*2*Math.PI/n;let ac=a+.21;let mid=(a+ac)*.5;let e:Vec=[x+R(rr)*Math.cos(a),Y(yy),z+R(rr)*Math.sin(a)];let q:Vec=[x+R(rr)*Math.cos(ac),Y(yy+.007),z+R(rr)*Math.sin(ac)];let v:Vec=[x+R(rr+.007)*Math.cos(mid),Y(yy+.022),z+R(rr+.007)*Math.sin(mid)];b.tri(e,v,q,k%2?'#b58268':'#6f4a44');}}
 // Two protected lantern windows face inland, on the lit clay tower.
 for(let k=0;k<2;k++){let ay=k?1.58:.72,rr=.76-(ay-.36)*.13,xx=x+(k?.09:-.09)*s,zz=z+rr*s;box(b,xx,Y(ay-.032),zz,R(.25),R(.395),R(.056),'#594441','#d2b18d');box(g,xx,Y(ay),zz+R(.036),R(.141),R(.282),R(.016),'#ffd282','#ffe6a9');box(b,xx,Y(ay+.125),zz+R(.05),R(.164),R(.028),R(.025),'#765646','#d4ae81');}
 lev([2.25,2.34,2.43,2.49],[.52,.72,.75,.67],[['#775c4f'],['#d6ba99'],['#8c755e']]);
 for(let j=0;j<n;j++){let a=.157+j*2*Math.PI/n,aa=.157+(j+1)*2*Math.PI/n;let xx=x+R(.69)*Math.cos(a),zz=z+R(.69)*Math.sin(a);beam(b,[xx,Y(2.45),zz],[xx,Y(2.73),zz],R(.023),R(.024),'#64594e','#5e5348',4);beam(b,[xx,Y(2.73),zz],[x+R(.69)*Math.cos(aa),Y(2.73),z+R(.69)*Math.sin(aa)],R(.021),R(.021),'#998469','#74624e',4);}
 lev([2.47,2.56],[.50,.52],[['#755b49']]);drum(g,x,z,[Y(2.55),Y(3.10)],[R(.43),R(.44)],[['#fff0b6','#ffd383','#fff5cd','#edac66']],8,.10);
 for(let j=0;j<8;j++){let a=.1+j*2*Math.PI/8,px=x+R(.482)*Math.cos(a),pz=z+R(.482)*Math.sin(a);beam(b,[px,Y(2.54),pz],[px,Y(3.11),pz],R(.032),R(.028),'#775540','#705546',5);}
 lev([3.07,3.17,3.23,3.60,3.71],[.50,.65,.60,.15,.033],[['#704f41'],['#be875d'],['#8b5148','#a36956','#794d44','#bd785b'],['#70534a']]);beam(b,[x,Y(3.70),z],[x,Y(3.93),z],R(.020),R(.014),'#82664d');flags.push({at:[x,Y(3.91),z],length:R(.68),drop:R(.19),role:'red'});lights.push([x,Y(2.83),z,3.3*s]);
}
function clothGate(b:Paper,g:Paper,flags:Flag[],x:number,z:number){
 const z0=z-.36;for(let j of [-1,1]){let px=x+j*.74;crag(b,px,0,z0,.21,.22,.17,Math.round(88+j),stone);beam(b,[px,.1,z0],[px+j*.10,1.24,z0-.08],.095,.07,'#716051','#a48766',7);drum(b,px,z0,[.34,.395],[.093,.094],[['#bbaf94']],8);beam(b,[px+j*.08,1.15,z0-.06],[px+j*.03,1.49,z0-.09],.058,.035,'#897963','#796d58',6);flags.push({at:[px+j*.07,1.33,z0-.09],length:.5+.13*(j+1),drop:.12,role:j===1?'red':'cream'});}
 const ring:Vec[]=[];for(let j=0;j<=12;j++){let t=j/12;ring.push([x-.76+t*1.52,1.16-.17*Math.sin(t*Math.PI),z0-.07]);}for(let j=1;j<ring.length;j++)beam(b,ring[j-1],ring[j],.018,.018,'#a39379','#776a57',4);
 for(let j=0;j<5;j++){let t=(j+1)/6,px=x-.76+t*1.52,yy=1.16-.17*Math.sin(t*Math.PI);b.quad([px-.04,yy,z0-.06],[px+.075,yy,z0-.06],[px+.13,yy-.16,z0-.025],[px+.005,yy-.20,z0-.02],j%2?'#c29a70':'#dad1af');}lantern(b,g,x-.76,1.22,z0,.28);
}
function sign(b:Paper,signs:Sign[],x:number,z:number,mode:WorldMode){
 const zs=z+.018;
 beam(b,[x,.015,z],[x-.023,1.27,z-.016],.066,.057,'#7a6350','#554d43',6);crag(b,x,0,z,.15,.13,.12,46,['#978c79','#897f72','#b3a28b']);let rows=mode==='approach'?[{y:1.02,width:1.10,text:'trial' as const,col:'#794f3b',dir:-1},{y:.77,width:1.00,text:'look' as const,col:'#48656a',dir:1}]:[{y:1.10,width:1.1,text:'return' as const,col:'#4e6668',dir:-1}];for(const a of rows){let dx=a.dir,u=x+dx*.12,ww=a.width,yy=a.y;let vs:Vec[]=[[u-dx*ww*.48,yy-.111,zs],[u+dx*ww*.28,yy-.111,zs],[u+dx*ww*.53,yy,zs],[u+dx*ww*.28,yy+.111,zs],[u-dx*ww*.48,yy+.111,zs]];let back:Vec[]=vs.map(([xx,hh,zz])=>[xx,hh,zz-.086]);for(let i=0;i<5;i++)b.quad(vs[i],vs[(i+1)%5],back[(i+1)%5],back[i],'#bdac87');b.surface(vs,a.col);signs.push({x:u-dx*.045,y:yy,z:zs+.012,text:a.text,width:ww*.68});}}
function foldedSail(b:Paper,flags:Flag[],x:number,y:number,z:number,s:number){
 let p=(u:number,v:number,w:number):Vec=>[x+u*s,y+v*s,z+w*s];for(let [u,w] of [[-.8,.22],[.64,.13]])beam(b,p(u,0,w),p(u+.10,1.23,w-.14),s*.046,s*.034,'#7d6854','#72654e',6);beam(b,p(-.62,1.32,.01),p(.82,.96,-.19),s*.030,s*.022,'#9a8166','#766851',5);
 let A=p(-.69,1.27,-.01),B=p(.70,.99,-.17),C=p(-.45,.43,-.25),D=p(-.10,.85,.055);b.tri(A,B,D,'#e2d3ad');b.tri(A,D,C,'#cfbd99');b.tri(C,D,B,'#e8dcba');beam(b,C,p(-.85,.05,-.51),.013*s,.013*s,'#928168');flags.push({at:p(.73,1.00,-.18),length:s*.41,drop:s*.12,role:'cream'});
}
function coil(b:Paper,x:number,y:number,z:number,s:number){let prev:Vec=[x+.05*s,y,z];for(let j=1;j<72;j++){let f=j/72,a=f*6.28*2.7,rr=s*(.05+f*.21);let p:Vec=[x+Math.cos(a)*rr,y+.014*Math.sin(f*5),z+Math.sin(a)*rr*.8];beam(b,prev,p,.021*s,.021*s,'#b4a083','#81735b',4);prev=p;}}
function skiff(b:Paper,x:number,y:number,z:number,scale:number,ang=-.30){
 let px=(u:number,h:number,v:number):Vec=>[x+scale*(u*Math.cos(ang)-v*Math.sin(ang)),y+scale*h,z+scale*(u*Math.sin(ang)+v*Math.cos(ang))];
 let outline:Pt[]=[[-1.08,0],[-.72,-.34],[-.25,-.44],[.52,-.4],[.88,-.25],[.91,.26],[.44,.40],[-.24,.43],[-.74,.31]],lo=outline.map(([a,w])=>px(a*.79,-.10,w*.38)),hi=outline.map(([a,w])=>px(a,.13+Math.max(0,-a-.50)*.23,w)),inner=outline.map(([a,w])=>px(a*.90,.10,w*.78));strips(b,lo,hi,['#5c5348','#705e4d','#81705a','#514f47'],49);strips(b,hi,inner,['#cbb997','#bea789']);b.surface(inner,'#66584b');for(let v of [-.38,.27]){let a=px(v,.14,-.32),c=px(v,.14,.32);beam(b,a,c,.048*scale,.047*scale,'#a68c6d','#8f7a60',4);}let q=px(.04,.17,0);coil(b,q[0],q[1],q[2],scale*.73);
}
function moor(b:Paper,g:Paper,flags:Flag[],x:number,z:number,seed:number){
 for(let i of [-1,1]){let px=x,zz=z+i*.79;crag(b,px,0,zz,.22,.23,.13,seed+i,stone);beam(b,[px,.05,zz],[px+.035,.80,zz-.02],.108,.081,'#776253','#564b42',7);drum(b,px+.02,zz,[.49,.54,.58],[.11,.112,.104],[['#b1a383'],['#817363']],8);lantern(b,g,px+.035,.75,zz-.02,.32);if(i===-1)flags.push({at:[px+.05,.71,zz],length:.65,drop:.13,role:'ochre'});}
}
function well(b:Paper,x:number,z:number){
 // Face cut by a winch, not a generic ring around the battle. Inlaid increments stop at the old quay.
 for(let j=0;j<11;j++){let a=.1+j*.127;arc(b,x,.016,z,1.12,.89,a,a+.085,.034,j%3?'#848480':'#c2af8f',3);if(j%3===0){let u=Math.cos(a),v=Math.sin(a);ribbon(b,[[x+u*.95,.016,z+v*.77],[x+u*1.12,.016,z+v*.89]],.027,'#a39a86');}}
}
function wetDisk(b:Paper,p:Pt[],y:number){b.cap(p,y,'#ffffff');}
export function buildCoast(mode:WorldMode):Coast{
 let b=new Paper(),g=new Paper(),w=new Paper(),grassB=new Paper(),flags:Flag[]=[],hulls:Hull[]=[],lights:LightSpot[]=[],signs:Sign[]=[],fog:Vec[]=[];
 const A=WORLD.approach,H=WORLD.arena,q=mode==='approach',rs=rand(q?695:103),terrain:Pt[]=q?isoline((x,z)=>Math.min(lineDist(A.path,x,z)-A.pathRadius-.15,lineDist(A.spur,x,z)-A.spurRadius-.10),-10,9,-4.5,4,.18):cleanLoop(H.outline.map(t=>[t[0],t[1]] as Pt),.55,789,.086);
 shelf(b,hulls,terrain,0,'#c5b79c',q?297:894); roadSurface(b,terrain,122,mode);
 let smallout=(p:Pt[],top:number,k:string,seed:number,sc=.64,f=0)=>{let s=cleanLoop(p,.71,seed,.08);shelf(b,hulls,s,top,k,seed,{distant:f===1});let r=rand(seed);let maxi=s.length;for(let j=0;j<maxi;j+=4+Math.floor(r()*4)){let t=s[j],n=normal(s,j);grass(grassB,t[0]-n[0]*(.12+r()*.14),top,t[1]-n[1]*(.10+r()*.15),sc*(.33+.38*r()),seed+j,seed%3);}};
 // Broad backing headlands are real quiet geology beyond an unambiguously blue channel.
 let back=q?[[-24,-10.5],[-18,-9.1],[-13.2,-8.6],[-12,-7.9],[-10.5,-8.6],[-6.8,-8.85],[-4.7,-9.8],[-2.5,-9.9],[-1.45,-11.3],[3.8,-10.0],[6,-8.95],[8.2,-9.3],[9.6,-8.5],[14.4,-8.6],[16,-7.35],[23,-7.72],[25,-21],[-24,-21]]:[[-27,-13],[-18,-11.5],[-12.7,-10.8],[-9.6,-11.7],[-7,-10.2],[-4.8,-10.4],[-3.6,-10.8],[-1.5,-12.1],[4,-12.3],[7.5,-10.9],[11,-11.2],[13.2,-9.8],[21,-10.5],[26,-11.9],[26,-24],[-27,-24]];
 smallout(back as Pt[],q?.57:1.01,'#c4bda0',17,.85,1);
 if(q){
 // Left lighthouse on its own striated bed, not planted across the navigation lane.
 let lampRock:Pt[]=[[-10.9,2.96],[-10.23,2.43],[-9.40,2.29],[-8.71,2.71],[-8.50,3.43],[-8.94,4.05],[-9.98,4.42],[-10.74,4.06]];smallout(lampRock,.19,'#b5ae87',271,.85);
 tower(b,g,flags,lights,-9.60,.19,3.28,1.17);
 // Fishers' pale sail and notched landing in the distance triangulate the safe point, branch and lighthouse.
 let chalk:Pt[]=[[3.35,-4.5],[3.79,-5.83],[6.65,-6.39],[8.31,-5.92],[9.0,-4.68],[8.16,-3.37],[6.18,-3.48],[5.7,-3.10],[4.50,-3.48]];smallout(chalk,.55,'#d3c6a2',45,.91);foldedSail(b,flags,6.21,.55,-4.62,.96);
 const cBright=rand(450);for(let j=0;j<5;j++){let xx=-7.28+j*.175,zz=1.26+(xx+7.1)*.26;tile(b,xx,.017,zz,.11,.50+j*.043,-.22,['#9d8d79','#847d74','#a89b83'][j%3],cBright);}
 carriedWay(b,terrain,'approach');
 // Guided, actual branch stepping stones and step heights match FIELD instead of faking stairs.
 for(let j=0;j<3;j++){let z=.43-j*.42,x=-2.30+j*.18;tile(b,x,.016,z,.56,.29,-.22,'#999185',rs);}
 FIELD.steps.forEach((a,i)=>{stepSlab(b,a.x,a.z,a.hw,a.hz,a.h,i);ribbon(b,[[a.x-a.hw+.035,a.h+.002,a.z+a.hz-.035],[a.x-.06,a.h+.002,a.z+a.hz-.048],[a.x+a.hw-.03,a.h+.002,a.z+a.hz-.036]],.043,i?'#dbceac':'#c7bda1');});
 const s=FIELD.sugar; // Visible crackle folds are inside the slippery sugar slab, not a transparent floor over solid ground.
 box(b,s.x,.0,s.z,s.hw*2,s.h*.88,s.hz*2,'#77a5a0','#b2c4ae');let sh:Pt[]=[[s.x-s.hw+.06,s.z-s.hz+.075],[s.x+s.hw-.06,s.z-s.hz+.075],[s.x+s.hw-.06,s.z+s.hz-.07],[s.x-s.hw+.06,s.z+s.hz-.07]];wetDisk(w,sh,s.h+.005);for(let i of [-1,1])ribbon(b,[[s.x-s.hw,s.h+.012,s.z+i*s.hz-.025*i],[s.x+s.hw,s.h+.012,s.z+i*s.hz-.025*i]],.065,'#d0d4af');
 for(let i=0;i<3;i++){let xx=s.x-.7+i*.59,z0=s.z-s.hz+.11;ribbon(b,[[xx,s.h+.012,z0],[xx+.25,s.h+.012,s.z+.04],[xx+.18,s.h+.012,s.z+.28]],.013,'#e1dcbd');}
 clothGate(b,g,flags,A.gate.x,A.gate.z);sign(b,signs,A.sign.x-.014,A.sign.z,mode);
 // Mooring/downwind lookout lane: an open varnished wood bench and small semaphore are fixed outside the footpath.
 let x=A.lookout.x,z=A.lookout.z-.26;for(let j of [-.34,.34]){beam(b,[x+j,0,z],[x+j,.34,z],.055,.05,'#665a4a');beam(b,[x+j,.02,z-.24],[x+j,.57,z-.27],.045,.035,'#6e6353');}
 box(b,x,.31,z-.07,.93,.075,.31,'#74604f','#ad8d69');box(b,x,.49,z-.27,.91,.12,.054,'#7b6251','#bb9c78');crag(b,6.96,0,1.23,.25,.26,.17,202,stone);beam(b,[6.96,.09,1.23],[7.01,1.52,1.205],.055,.029,'#80735d');flags.push({at:[7.00,1.48,1.21],length:.79,drop:.27,role:'ochre'});
 let sx=-6.84,sz=2.53;crag(b,sx,0,sz,.24,.22,.14,14,stone);beam(b,[sx,.11,sz],[sx-.055,.77,sz],.092,.075,'#736353');lantern(b,g,sx-.055,.75,sz,.37);lights.push([sx-.055,.95,sz,.61]);coil(b,sx+.36,.037,sz-.02,.70);
 for(let j=0;j<4;j++){let x=-9.72+j*.39,z=3.64+.15*j;crag(b,x,TIDE-.19,z,.27,.24,.25+j*.11,112+j,nearSea,'#576568');}
 skiff(b,-6.70,TIDE+.025,4.97,.90,-.19);let mooring:Vec[]=[[-6.84,.55,2.53],[-6.91,-.39,3.13],[-6.90,-1.47,3.79],[-6.78,TIDE+.17,4.72]];for(let j=1;j<mooring.length;j++)beam(b,mooring[j-1],mooring[j],.020,.019,'#ae9d7e','#877b64',5);
 fog=[[-5.5,-.95,-2.35],[-.25,-1.25,-3.85],[3.3,-1.36,-1.96],[-1.9,-1.03,4.36],[4.4,-1.35,3.92]];
 }else{
 let watch:Pt[]=[[-7.56,-7.60],[-6.85,-8.48],[-5.32,-8.79],[-4.15,-8.30],[-3.95,-7.38],[-4.53,-6.73],[-5.64,-6.78],[-6.20,-6.49],[-7.3,-6.76]];smallout(watch,.32,'#c2b498',283,.73);foldedSail(b,flags,-6.02,.32,-7.77,1.02);
 let lampSteps:Pt[]=[[-9.15,4.48],[-8.92,3.76],[-8.28,3.32],[-7.55,3.51],[-7.02,4.09],[-6.99,4.90],[-7.61,5.53],[-8.66,5.55],[-9.12,5.09]];smallout(lampSteps,.08,'#b7b091',126,.76);tower(b,g,flags,lights,-8.14,.08,4.62,1.14);
 let right:Pt[]=[[9.68,-4.06],[10.1,-5.83],[12.74,-6.87],[15.01,-6.29],[16.32,-4.62],[14.45,-3.00],[12.31,-2.54],[11.53,-3.01]];smallout(right,.68,'#cdc09f',414,1);foldedSail(b,flags,12.43,.68,-4.85,1.14);
 carriedWay(b,terrain,'arena');northSpur(b,H.covers[0].x,H.covers[0].z,H.covers[0].r,H.covers[0].h);const c=H.covers[0];
 crag(b,c.x+c.r*.33,0,c.z+.29,c.r*.42,c.r*.37,c.h*.36,63,front,'#8a8d81');grass(grassB,c.x-.15,c.h*.90,c.z-.04,.19,9,1);
 const d=H.covers[1];driftStump(b,d.x,d.z,d.r,d.h);
 const sh=H.shallows;let wet=shorePool(sh.x,sh.z,sh.rx,sh.rz),mud:Pt[]=wet.map(([x,z])=>[sh.x+(x-sh.x)*1.035,sh.z+(z-sh.z)*1.08]);b.cap(mud,.020,'#626e70');wetDisk(w,wet,.027);
 // Runoff trickles are shineless wet basalt, distinct from the slowdown water and tied to the seaward rim.
 let channel:Vec[]=[[-2.81,.022,3.81],[-2.55,.022,4.20],[-3.23,.022,4.48],[-3.66,.021,4.76],[-3.42,.021,5.22]];ribbon(b,channel,.205,'#636c6e');ribbon(b,channel,.081,'#71827e');
 for(let jj=0;jj<9;jj++){let aa=1.08+jj*.18,xx=sh.x+Math.cos(aa)*(sh.rx+.04),zz=sh.z+Math.sin(aa)*(sh.rz+.09);if(jj%3!==1)tile(b,xx,.024,zz,.30+.21*rs(),.035+.06*rs(),-.25,'#9d9e8e',rs);}
 for(let [xx,zz,rr] of [[-3.27,3.33,.095],[-3.54,3.12,.055],[-2.39,3.73,.067],[-.33,3.07,.073]])crag(b,xx,.019,zz,rr*1.4,rr,rr*.85,Math.round(rr*190),['#808c87','#6c7776','#62716f'],'#a4a793');
 // Warm, low, inactive stone. The removable tide seal is a state-driven mesh, never baked into this rock.
 let rw=H.reward;let rp=ellipse(rw.x,rw.z,.37,.31,8,129,.22);let bb0=rp.map(([xx,zz]):Vec=>[xx,.011,zz]),bb1=rp.map(([xx,zz]):Vec=>[rw.x+(xx-rw.x)*.87,.108,rw.z+(zz-rw.z)*.83]);strips(b,bb0,bb1,['#766b62','#91806d','#756d66'],59);b.surface([...bb1].reverse(),'#aa9576');

 // Embedded rail ends and elliptical range markings show the work that gave this place its shape.
 let t=H.exit;moor(b,g,flags,t.x+.22,t.z,915);sign(b,signs,t.x+.37,t.z-1.05,mode);for(let j=0;j<5;j++)tile(b,t.x+.18+j*.28,.014,t.z,.18,1.3-j*.11,-.10,['#8a8075','#797675'][j%2],rs);lights.push([t.x+.25,.90,t.z+.81,.82]);well(b,H.reward.x,H.reward.z);folioCrane(b,flags,3.85,-5.92);
 for(let j=0;j<3;j++){let xx=-4.71+j*.37,zz=-3.75-.05*j;tile(b,xx,.018,zz,.25,.071,-.17,'#878d88',rs);}
 for(let j=0;j<4;j++){let x=5.20+j*.36,z=-2.71-j*.05;tile(b,x,.014,z,.23,.65+.17*j,.19,'#72767a',rs);}
 for(let j=0;j<3;j++){let xx=6.37+j*.28,zz=3.46-j*.44;crag(b,xx,0,zz,.21,.18,.11+j*.05,738+j,front,'#8f8e83');}
 skiff(b,-10.63,TIDE+.025,-.11,.87,1.51);
 fog=[[-3.0,.15,3.95],[-5.9,-.87,4.81],[3.93,-.85,6.23],[.69,-1.13,-7.03],[6.94,-1.06,-6.12],[-10.12,-1.02,2.75]];
 }
 // Geology at the waterline shifts through a few families, not evenly spaced round islands.
 for(let [x,z,rx,rz,hh,k] of (q?[[-3.9,4.82,.49,.69,.60,80],[-3.38,5.35,.27,.34,.34,82],[-.84,-4.94,.58,.51,.73,57],[8.1,3.78,.70,.53,.82,121],[-11.05,1.46,.72,.58,.83,61],[3.36,6.73,.68,.42,.45,81]]:[[-6.96,5.59,.51,.63,.65,51],[-6.44,5.96,.32,.38,.40,53],[3.68,7.67,1.04,.58,.72,85],[4.63,7.32,.31,.39,.42,123],[-9.83,-4.56,.51,.42,.71,64],[9.84,1.22,.67,.63,1.0,71]])){let h=ellipse(x,z,rx,rz,8,k,.23);shelf(b,hulls,h,TIDE+hh,'#797d75',k,{tall:hh+.46});}
 // Deliberately interrupted coastal oats; the central sparring lane has no particle foliage.
 let n=terrain.length;for(let i=0;i<n;i++){let [x,z]=terrain[i],vn=normal(terrain,i),p=rs();if(p>(q?.37:.25)||(!q&&x<-7&&Math.abs(z)<1.8))continue;let sz=(.20+rs()*.30)*(q?1:1.1);grass(grassB,x-vn[0]*.09,.018,z-vn[1]*.09,sz,i*7+36,rs()>.45?0:2);if(rs()>.48)grass(grassB,x-vn[0]*.24+.07,.018,z-vn[1]*.24,sz*.7,i*2+449,1);if(rs()>.69)rosette(grassB,x-vn[0]*.19,.019,z-vn[1]*.19,sz*.69,i+22);}
 return {land:b.geom(),greens:grassB.geom(),warm:g.geom(),wet:w.geom(),hulls,flags,lights,signs,seaY:TIDE,marsh:q?[FIELD.sugar.x,FIELD.sugar.z]:[H.shallows.x,H.shallows.z],fog,floor:terrain};
}

function clipped(points:Pt[],f:(p:Pt)=>number):Pt[]{let o:Pt[]=[];for(let i=0;i<points.length;i++){let a=points[i],d=points[(i+1)%points.length],fa=f(a),fd=f(d);if(fa>=0)o.push(a);if((fa<0)!==(fd<0)){let t=fa/(fa-fd);o.push([a[0]+(d[0]-a[0])*t,a[1]+(d[1]-a[1])*t]);}}return o;}
function carriedWay(b:Paper,floor:Pt[],mode:WorldMode){
 const q=mode==='approach',r=rand(q?502:5411),n=floor.length,inner=floor.map(([x,z],i):Pt=>{let v=normal(floor,i),k=q?.36:.60;return[x-v[0]*k,z-v[1]*k]});
 if(q){
  // Foot-worn return rail is interrupted at the split. No road lane marks/painted arrows.
  const actual=WORLD.approach.path;const loc=(x:number)=>{let k=0;while(k+1<actual.length-1&&actual[k+1][0]<x)k++;let a=actual[k],d=actual[k+1];return a[1]+(d[1]-a[1])*(x-a[0])/(d[0]-a[0]);};
  for(let xx=-8.63;xx<7.52;){let l=.40+r()*1.5,gap=.05+r()*.15;for(let side of [-1,1]){if(side===-1&&xx>-3.6&&xx<-.9)continue;let z0=loc(xx)+side*(.78+.05*Math.sin(xx*.77));let p:Vec[]=[];for(let j=0;j<5;j++){let x=xx+l*j/4,z=z0+loc(x)-loc(xx)+(.020*Math.sin(x*4.4));if(sdf(floor,x,z)<-.31)p.push([x,.018,z]);}
    if(p.length>1){ribbon(b,p,side>0?.045:.032,side>0?'#303f50':'#59646b');if(side===1&&r()>.24)ribbon(b,p.map(([x,y,z])=>[x,y+.0008,z+.026]),.019,'#a3a093');}}
   xx+=l+gap;}
  // Shallow slate inset joints, a readable worn coherent surface even without actor motion.
  for(let k=0;k<22;k++){let u=-8.1+k*.66+(r()-.5)*.19,v=loc(u),v0=v+(.15+r()*.77)*(k%3?1:-1);let p:Vec[]=[[u-.29,.017,v0-.16],[u+.01,.017,v0-.105],[u+.16,.017,v0+.008],[u+.33,.017,v0+.027]];p=p.filter(p=>sdf(floor,p[0],p[2])<-.47);if(p.length>1)ribbon(b,p,.016,'#3f4e5d');}
  return;
 }
 // A retired diagonal slipway cuts across natural salt shale. Split surfaces follow the physical boundary.
 const u=(a:number)=>.27*a-.73, dist=([x,z]:Pt)=>z-u(x),lo=-1.77,hi=1.59;
 let north=clipped(inner,t=>lo-dist(t)),south=clipped(inner,t=>dist(t)-hi),core=clipped(clipped(inner,t=>dist(t)-lo),t=>hi-dist(t));
 if(north.length>3)b.cap(north,.011,'#68736f');if(south.length>3)b.cap(south,.011,'#606972');if(core.length>3)b.cap(core,.012,'#39495f');
 // Gently variegated slate bed spread in broad, interlocking leaves, not floating identical rectangles.
 for(let flank of [-1,1]){for(let j=0;j<27;j++){let x=-8.2+r()*16.4,z=u(x)+flank*(1.68+r()*3.56);if(sdf(floor,x,z)>-1.25)continue;let pal=flank<0?['#737d77','#63716e','#6c7771','#7a8078']:['#66737a','#647079','#707a7d','#5c6871'];tile(b,x,.014,z,1.0+r()*1.95,.1+r()*.34,.26+(r()-.5)*.44,pal[j%4],r);}}
 // Every cap is genuinely flat, cut to the batten and backed by a soft dark joint. Uneven seams,
 // herringbone scars and turned-up insert corners reveal why this place exists rather than tracing the outer bowl.
 let at=-9.2,k=0;while(at<9.2){let end=at+1.14+r()*1.18;for(let row=0;row<3;row++){
  let p=clipped(core,([x])=>x-at-.010);p=clipped(p,([x])=>end-x-.008);let zl=lo+(hi-lo)*row/3,zh=lo+(hi-lo)*(row+1)/3;p=clipped(p,t=>dist(t)-zl-.010);p=clipped(p,t=>zh-dist(t)-.008);
  if(p.length<3)continue;let cols=['#45576e','#42546d','#495b70','#46586e','#43556c','#465970'];b.cap(p,.015,cols[(k+2*row+Math.floor(r()*3))%cols.length]);
  if(r()>.18){let x=at+.04,za=u(x)+zl+.03,zb=u(x)+zh-.04;let v:Vec[]=[[x,.017,za],[x+.015,.017,za+(zb-za)*.43],[x+.029,.017,zb]];if(v.every(v=>sdf(floor,v[0],v[2])<-.60))ribbon(b,v,.017,'#68717b');}
 }at=end;k++;}
 for(let side of [lo,hi]){let xx=-8.6;while(xx<8.1){let l=.36+r()*1.30,p:Vec[]=[];for(let j=0;j<=5;j++){let x=xx+l*j/5,z=u(x)+side+.025*Math.sin(1.43*x)+.009*Math.sin(x*7);if(sdf(floor,x,z)<-.66)p.push([x,.020,z]);}if(p.length>1){ribbon(b,p,.104,side===hi?'#535d65':'#6e7575');ribbon(b,p.map(([x,y,z])=>[x,y+.001,z-.023]),side===hi?.029:.043,side===hi?'#998d77':'#b2ae99');}xx+=l+(r()>.57?.16+r()*.23:.039);}}
 // Weathered recessed marine staples; their iron and sandblasted edges are not luminous hazards.
 for(let j=0;j<6;j++){let x=-6+j*2.21,z=u(x)+(j%2?lo+.23:hi-.24);if(sdf(floor,x,z)>-.8)continue;tile(b,x,.023,z,.23,.085,.22,'#787975',r);for(let a of [-1,1])b.cap(ellipse(x+a*.073,z+a*.015,.018,.018,5,8),.025,'#a29d88');}
}
function stepSlab(b:Paper,x:number,z:number,hw:number,hz:number,h:number,k:number){let shape:Pt[]=[[-1,-.73],[-.87,-1],[.78,-.97],[1,-.56],[.97,.62],[.73,1],[-.81,.94],[-1,.63]].map(([a,v]):Pt=>[x+a*hw,z+v*hz]);let a=shape.map(([xx,zz]):Vec=>[xx,-.002,zz]),d=shape.map(([xx,zz]):Vec=>[xx,h-.034,zz]),u=shape.map(([xx,zz]):Vec=>[x+(xx-x)*.958,h,z+(zz-z)*.93]);strips(b,a,d,['#657078','#758080','#68767a'],43+k);strips(b,d,u,['#a4aaa0','#b0b5a5']);b.surface([...u].reverse(),k?'#acb2a0':'#9ea598');let r=rand(153+k);for(let i=0;i<4;i++)tile(b,x+(r()-.5)*hw*1.45,h+.001,z+(r()-.5)*hz*1.25,.18+r()*.29,.021,0,'#8e9a92',r);}
function shorePool(x:number,z:number,rx:number,rz:number):Pt[]{let r=rand(156);return Array.from({length:37},(_,i):Pt=>{let a=i*6.2831853/37,scale=.97+.037*Math.sin(3*a+.5)+.082*Math.sin(5*a+1.1)+.032*Math.cos(7*a)+.021*(r()-.5);return[x+rx*scale*Math.cos(a),z+rz*scale*Math.sin(a)];});}
function northSpur(b:Paper,x:number,z:number,r:number,h:number){
 let ring:Pt[]=[[-.95,-.08],[-.70,-.68],[-.18,-.87],[.47,-.66],[.85,-.31],[.97,.18],[.62,.65],[.15,.81],[-.60,.62],[-.91,.37]];
 const bands=[[-.01,1.0],[.16,.99],[.23,.88],[.29,.91],[.48,.77],[.52,.80],[.71,.71],[.77,.69],[1,.56]],pal=[['#565b66','#696f78','#575f69'],['#86908e','#788580'],['#58636c','#626b73'],['#616e77','#53606b'],['#8e9591','#a2a39a'],['#66737b','#606a71'],['#9eaa9c','#858f88'],['#7d8b84','#949f93','#75837f']];
 const rows=bands.map(([v,q])=>ring.map(([xx,zz],i):Vec=>[x+xx*r*q-(v*.21)*r,h*(v*(.91-.30*xx+.035*Math.sin(i*3.3))),z+zz*r*q+v*.07]));for(let i=1;i<rows.length;i++)strips(b,rows[i-1],rows[i],pal[i-1],i*3+16);let apex:Vec=[x-.16*r,h,z+.10*r];for(let i=0;i<ring.length;i++)b.tri(rows[8][i],rows[8][(i+1)%ring.length],apex,i%3?'#a6ab99':'#b4b5a4');
 let rr=rand(320);for(let i=0;i<5;i++)tile(b,x+(rr()-.5)*r*.54,.025,z+r*.72,.13+rr()*.09,.055,-.36,'#777f80',rr);
}
function driftStump(b:Paper,x:number,z:number,r:number,h:number){
 let a:Pt[]=[[-.92,0],[-.78,-.49],[-.46,-.73],[.05,-.91],[.54,-.72],[.85,-.43],[.96,.08],[.78,.54],[.28,.85],[-.14,.82],[-.61,.67],[-.90,.39]],n=a.length,rs=rand(52),ringH=a.map((_,i)=>i===1?.20:i===2?.15:i===9?-.12:rs()*.06),bands=[[-.005,.99],[.12,.86],[.36,.60],[.72,.61],[.91,.54]];let rows=bands.map(([y,q],j)=>a.map(([u,v],i):Vec=>[x+u*r*q+y*.075+(j===2?(rs()-.5)*.038:0),h*y+(j>2?ringH[i]*(j===4?1:.34):0),z+v*r*q-.08*y]));let pals=['#705750','#765c50','#846b59','#76645a','#614f48','#92755e'];for(let j=1;j<rows.length;j++){for(let i=0;i<n;i++){let k=(i+1)%n;b.quad(rows[j-1][i],rows[j-1][k],rows[j][k],rows[j][i],pals[(i+Math.floor(j*.35))%pals.length]);}}
 let center:Vec=[x+.032,h*.91,z-.06];for(let i=0;i<n;i++){let k=(i+1)%n;b.tri(rows[4][i],rows[4][k],center,i===1?'#786858':i%3?'#a48667':'#af9577');}for(let j=0;j<2;j++){let rr=.095+j*.105;arc(b,center[0]-.035,center[1]+.012,center[2]+.055,rr,rr*.70,.42,4.96,.014,'#806950',16);}
 for(let i of [1,3,5,9,10]){let d=a[i],e=a[(i+1)%n],px=x+d[0]*r*.63,pz=z+d[1]*r*.64,top=rows[4][i];b.tri([px-.024,.23,pz],top,[x+e[0]*r*.58,h*.52,z+e[1]*r*.58],'#584c43');}
 let rope:Vec[]=[];for(let j=0;j<=36;j++){let f=j/36,t=.62+f*8.35;rope.push([x+.033+Math.cos(t)*r*.66,.45+.072*f+.06*Math.cos(t+.5),z-.03+Math.sin(t)*r*.59]);}for(let j=1;j<rope.length;j++)beam(b,rope[j-1],rope[j],.022,.022,j%3?'#b4a489':'#9b8e76','#8e7c68',4);
}
function folioCrane(b:Paper,flags:Flag[],x:number,z:number){let p=(dx:number,y:number,dz:number):Vec=>[x+dx,y,z+dz];crag(b,x,.0,z,.26,.24,.13,77,stone);
 beam(b,p(-.58,.02,-.07),p(.12,1.54,-.085),.07,.046,'#756758','#5b564d',7);beam(b,p(.37,.02,-.13),p(.10,1.47,-.095),.068,.05,'#83705c','#635748',7);beam(b,p(-.17,.96,-.04),p(.95,1.65,-.20),.059,.034,'#917b64','#655e52',7);beam(b,p(.19,1.08,-.08),p(.65,1.43,-.18),.035,.030,'#796e5d','#615a4f',5);
 let points:Vec[]=[p(-.47,.16,.01),p(.03,1.42,-.07),p(.81,1.55,-.17),p(.86,.77,-.17)];for(let j=1;j<points.length;j++)beam(b,points[j-1],points[j],.014,.013,'#a6997f','#6f6a5c',4);
 drum(b,x+.86,z-.17,[.47,.5,.68,.78],[.15,.16,.084,.04],[brass],8);flags.push({at:p(.93,1.59,-.18),length:.79,drop:.13,role:'red'});
}
function rosette(b:Paper,x:number,y:number,z:number,r:number,seed:number){const rr=rand(seed);for(let j=0;j<9;j++){let a=rr()*6.28,dx=Math.cos(a),dz=Math.sin(a),l=r*(.47+rr()*.56),w=r*.15,mid:Vec=[x+dx*l*.55,y+l*.42,z+dz*l*.55],tip:Vec=[x+dx*l,y+l*.58,z+dz*l];b.tri([x+dz*w,y,z-dx*w],mid,tip,j%2?'#869d8a':'#a7b59b');b.tri(mid,[x-dz*w,y,z+dx*w],tip,j%2?'#738e82':'#829789');}}
// Shared original paper kit. Campaign scenery reuses these authored forms instead of shipping duplicate art.
export {shelf,grass,lantern,tower,skiff,foldedSail,crag,folioCrane,driftStump,stepSlab,rosette,coil,clothGate,northSpur};

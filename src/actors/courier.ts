import {PaperRig,P,W,av,mul,mix,ve,bw} from './PaperRig';
const p=(x:number,y:number,z:number):P=>[x,y,z];
const side=['R','L'] as const;export const HERO_SCALE=.788;
export function makeCourier(){
 const r=new PaperRig('moss.hero'),b=(n:string,pa:string|null,x:number,y:number,z:number)=>r.bone(n,pa,p(x,y,z)); 
 b('ground',null,0,0,0);b('roll','ground',0,.90,0);b('hips','roll',0,.78,0);b('spine','hips',0,.88,0);b('chest','spine',0,1.22,.008);b('head','chest',0,1.46,.024);
 b('capeShoulder','chest',0,1.30,-.075);b('capeMid','capeShoulder',0,1.04,-.175);b('capeTip','capeMid',0,.75,-.28);
 for(const s of side){const t=s==='L'?1:-1;b('thigh'+s,'hips',t*.123,.785,0);b('shin'+s,'thigh'+s,t*.14,.443,.022);b('boot'+s,'shin'+s,t*.15,.132,0);
  b('arm'+s,'chest',t*.22,1.322,.015);b('elbow'+s,'arm'+s,t*.278,1.075,.022);b('hand'+s,'elbow'+s,t*.311,.848,.089);b('cape'+s,'capeMid',t*.20,.875,-.20);b('lapel'+s,'chest',t*.174,1.30,.080);
 }
 b('blade','handR',-.326,.801,.127);b('bladeLeaf','blade',-.309,.811,.845);
 const row=(c:P,rx:number,rz:number,w:W)=>({c,rx,rz,w});
 const ink='#293e43',teal='#286970',fern='#4a8e86',cuff='#c88941',gold='#e7a941',sun='#ffcd62',clay='#ab652d',olive='#a87535',cream='#f4ddaf',skin='#e7ae78';
 r.loft([row(p(0,.72,0),.235,.159,'hips'),row(p(0,.88,.001),.218,.174,'spine'),row(p(0,1.11,.006),.209,.153,'spine'),row(p(0,1.276,.004),.262,.168,'chest'),row(p(0,1.37,.015),.126,.119,'chest')],10,[teal,'#397c79','#32686c','#457f73']);
 r.loft([row(p(0,.745,0),.221,.159,'hips'),row(p(0,.83,0),.227,.156,'hips')],11,['#674d37','#785438']);
 r.shape([p(-.061,.794,.158),p(.042,.804,.163),p(.052,.748,.162),p(-.051,.744,.161)],'hips','#d4b376',p(0,.772,.18));
 r.oval(p(0,1.39,.025),.086,.13,.092,'chest',[skin,'#c7865a'],8,4);
 // Weighted trousers and integrated turned, layered leather boots. Steel-blue lower edge remains readable on gold ground.
 for(const s of side){const t=s==='L'?1:-1,th='thigh'+s,sh='shin'+s,bt='boot'+s,up='arm'+s,lo='elbow'+s,h='hand'+s;
  r.tube([row(p(t*.123,.802,0),.103,.106,th),row(p(t*.13,.641,.006),.087,.084,th),row(p(t*.14,.447,.022),.084,.076,bw(th,sh,.45)),row(p(t*.149,.30,.018),.070,.065,sh),row(p(t*.15,.158,0),.06,.058,sh)],9,['#3e4142','#4a4545','#37393c']);
  r.loft([row(p(t*.15,.069,.03),.09,.112,bt),row(p(t*.15,.17,.008),.093,.085,sh),row(p(t*.149,.29,.018),.088,.077,sh)],8,['#64452f','#725238','#503e33']);
  r.loft([row(p(t*.149,.258,.018),.094,.077,sh),row(p(t*.149,.299,.021),.094,.08,sh)],8,['#a97748','#855c39']);
  r.loft([row(p(t*.15,.008,.048),.093,.163,bt),row(p(t*.15,.037,.051),.096,.166,bt),row(p(t*.15,.114,.04),.092,.141,bt),row(p(t*.15,.154,.003),.062,.081,bt)],9,['#594135','#6e4c34','#76543b']);
  r.loft([row(p(t*.15,.006,.051),.094,.166,bt),row(p(t*.15,.026,.051),.098,.168,bt)],9,['#3d3836','#4c4035']);
  r.tube([row(p(t*.209,1.342,.013),.096,.097,up),row(p(t*.246,1.225,.028),.090,.078,up),row(p(t*.278,1.069,.022),.064,.065,bw(up,lo,.62)),row(p(t*.294,.956,.056),.058,.058,lo),row(p(t*.311,.846,.088),.044,.041,lo)],9,[teal,'#315e60','#488379']);
  r.tube([row(p(t*.288,1.008,.036),.064,.063,lo),row(p(t*.301,.89,.07),.064,.062,lo),row(p(t*.31,.851,.087),.048,.046,lo)],8,[cuff,'#b47837','#d09648']);
  r.oval(p(t*.321,.811,.113),.050,.068,.05,h,[skin,'#d79562','#f0b987'],9,5);
  r.oval(p(t*.292,.824,.150),.024,.038,.021,h,['#edb078'],7,4);
 }
 // A continuous bell cut from one sheet. Its seven pleats are creased into the surface, then
 // separately hinged lap panels are sewn on top. This reads as a single ochre cape even in profile.
 const capeSect=20,capeRows=[0,.19,.47,.73,1],capePal=['#cc923e','#e6ae4c','#d69d42','#e6b356','#e5ab48'];
 const edge=(i:number,u:number)=>{const th=(-112+224*i/capeSect)*Math.PI/180,si=Math.sin(th),co=Math.cos(th),g=Math.abs(si),
  valley=Math.cos(i*Math.PI*.76),hem=.020*Math.cos(i*1.64)+.017*Math.sin(i*.78),sign=si<0?'R':'L',sidebone=g>.53?'cape'+sign:'capeTip';
  const shape=p(si*(.226+.178*u)*(1+.040*u*valley),1.317-u*(.72-.105*g)+hem*u**3,-co*(.143+.249*u)*(1+.082*u*valley)-.079*u);
  const bone=u<=.42?bw('capeShoulder','capeMid',u/.42):bw('capeMid',sidebone,Math.min(1,(u-.42)/.46));
  return ve(shape,bone)};
 for(let j=1;j<capeRows.length;j++)for(let i=0;i<capeSect;i++){const u=capeRows[j-1],v=capeRows[j],a=edge(i,u),b=edge(i+1,u),c=edge(i+1,v),d=edge(i,v);
  r.quad(a,b,c,d,capePal[(i*3+Math.floor(i/3))%5],.97+.021*(j%3));
  if(j===capeRows.length-1){const cc=ve(av(c.p,[0,.014,.010]),c.w),dd=ve(av(d.p,[0,.014,.010]),d.w);r.quad(d,c,cc,dd,'#a3783d')}
 }
 // Independently articulated outside pleats. Blunt deckled hems and broad negative space frame the boots.
 const ang=[-102,-73,-42,-13,16,45,76,103];
 for(let i=0;i<ang.length;i++){const a=ang[i]*Math.PI/180,si=Math.sin(a),co=Math.cos(a),s=si<0?'R':'L',u=p(si*.212,1.322,-co*.135),v=p(si*.306,1.029,-co*.284-.015),w=p(si*(.360+(i%2)*.024),.535+.095*Math.abs(si)+(i%3)*.037,-co*.446-.088);
  r.sheet(u,v,w,p(co,0,si),.111-Math.pow(Math.abs(si),2)*.012,p(si*.024,.001,-co*.039),[i%3===0?'#bb802f':gold,i%2===0?'#ebba50':sun,'#a47435'],z=>z<.42?bw('capeShoulder','capeMid',z/.42):bw('capeMid',Math.abs(si)>.50?'cape'+s:'capeTip',Math.min(1,(z-.42)/.48)),.48);
 }
 // Mantle collar and two asymmetric front folds keep the swinging arms and boots outside the silhouette.
 r.loft([row(p(0,1.207,.001),.257,.171,'chest'),row(p(0,1.262,.005),.293,.192,'chest'),row(p(0,1.341,.014),.153,.119,'chest')],12,[gold,'#d69b3c','#e8ae4b']);
 for(const s of side){const t=s==='L'?1:-1;r.sheet(p(t*.15,1.317,.117),p(t*.238,1.13,.154),p(t*(s==='R'?.197:.261),.929,.152),p(.79,0,-t*.22),.052,p(t*.018,0,.036),[sun,'#c48b39',clay],u=>bw('chest','lapel'+s,u))}
 r.oval(p(.06,1.26,.19),.03,.032,.014,'chest',['#cf7755','#fdcc7a'],8,4);
 // Folded hood with an actual large front aperture. Front triangles physically stop at the opening; back never exposes a fake face.
 const hp=(theta:number,a:number,ex=0):P=>{
  const sx=Math.sin(theta)*Math.cos(a),yy=Math.sin(theta)*Math.sin(a),front=Math.cos(theta),peak=Math.max(0,-front)*Math.max(0,yy+.18);
  return p((.302+ex)*sx*(1-.08*Math.max(yy,0)),1.687+(.293+ex)*yy+.025*Math.max(0,yy)**2,.032+(.316+ex)*front-.12*peak);
 };const N=18,ts=[0,.085,.25,.46,.68,.88,1],ap=(a:number)=>(57+5*Math.cos(a)+12*Math.max(0,-Math.sin(a)))*Math.PI/180;
 for(let j=0;j<ts.length-1;j++)for(let i=0;i<N;i++){const a=i*2*Math.PI/N,b=(i+1)*2*Math.PI/N,c=(t:number,q:number)=>hp(ap(q)+(Math.PI-ap(q))*t,q);
  r.quad(ve(c(ts[j],a),'head'),ve(c(ts[j],b),'head'),ve(c(ts[j+1],b),'head'),ve(c(ts[j+1],a),'head'),Math.sin(a)>.45?(j<2?'#43a4a4':'#3b9396'):Math.sin(a)<-.45?'#205661':(i%4===1?'#3f8f94':'#347f88'),1+.018*((i+j)%3));
  if(j===0){const a0=hp(ap(a)-.038,a,.004),b0=hp(ap(b)-.038,b,.004);r.quad(ve(a0,'head'),ve(b0,'head'),ve(hp(ap(b)+.045,b,.006),'head'),ve(hp(ap(a)+.045,a,.006),'head'),'#76b7a7');
   r.quad(ve(a0,'head'),ve(b0,'head'),ve(hp(ap(b)-.035,b,-.024),'head'),ve(hp(ap(a)-.035,a,-.024),'head'),'#244e56')}
 }
 r.shape([p(-.14,1.928,-.12),p(.053,1.964,-.24),p(.018,1.920,-.464),p(-.108,1.839,-.337),p(-.175,1.863,-.19)],'head','#4a999b',p(-.065,1.944,-.265),'#245861');
 r.sheet(p(.04,1.969,-.052),p(.017,1.981,-.190),p(.018,1.919,-.43),p(1,0,0),.019,p(0,.007,0),['#84bdaf','#5fa79d','#376c71'],()=> 'head',.2);
 r.oval(p(0,1.647,.134),.220,.227,.191,'head',['#e9ac75','#e6a870','#edb681'],16,9);
 r.oval(p(0,1.821,.138),.222,.102,.165,'head',['#493a36','#634339','#51392f'],13,5);
 for(const s of side){const t=s==='L'?1:-1;
  r.shape([p(t*.065,1.828,.304),p(t*.182,1.809,.267),p(t*.201,1.691,.234),p(t*.150,1.696,.287),p(t*.119,1.756,.31)],'head',s==='R'?'#4d3931':'#674838',p(t*.131,1.775,.307));
  r.oval(p(t*.097,1.675,.303),.022,.032,.012,'head',['#332f2a'],8,5);r.oval(p(t*.093-.003,1.689,.315),.006,.008,.005,'head',['#ffedca'],6,3);
  r.shape([p(t*.062,1.724,.295),p(t*.139,1.729,.276),p(t*.140,1.741,.274),p(t*.069,1.733,.298)],'head','#674638');
 }
 r.shape([p(-.11,1.858,.27),p(.054,1.847,.30),p(.095,1.785,.294),p(.015,1.796,.324),p(-.064,1.726,.314)],'head','#674839',p(-.018,1.81,.321));
 r.oval(p(.005,1.630,.324),.034,.027,.028,'head',['#df9a64','#f6c18a'],7,4);
 r.shape([p(-.038,1.591,.311),p(.027,1.592,.312),p(.015,1.583,.313),p(-.026,1.582,.309)],'head','#936448');
 // Asymmetric left hip courier pouch, bearing a folded coral tab; side/back are legible by real occlusion.
 r.loft([row(p(.192,.792,-.086),.072,.06,'hips'),row(p(.207,.907,-.078),.075,.059,'hips')],6,['#8c5b37','#965e3d']);
 r.sheet(p(.21,.921,-.105),p(.238,.873,-.147),p(.245,.831,-.144),p(1,0,0),.043,p(.004,.012,-.013),['#bc7952','#d3905e','#644837'],()=> 'hips',.45);
 // Hilt and alive, folded-shell blade are one bound piece. Blade rest axis is +Z where palm meets the grip.
 const root=r.station.blade;r.tube([row(av(root,[0,0,-.108]),.024,.024,'blade'),row(av(root,[0,0,.09]),.022,.022,'blade')],7,['#694a36','#a27b4d']);
 r.oval(av(root,[0,0,-.127]),.031,.032,.027,'blade',['#e7bd72','#ab783e'],7,4);
 const h=av(root,[0,0,.085]);r.shape([av(h,[-.102,.010,-.025]),av(h,[-.104,.015,.010]),av(h,[.055,.014,.038]),av(h,[.101,.02,.018]),av(h,[.076,.012,-.018])],'blade','#679e94',av(h,[0,.03,.017]),'#a37c43');
 const a=av(root,[0,0,.100]),t1=av(root,[.011,.003,.432]),t2=av(root,[.018,.009,.748]);
 const pt=(p:P)=>ve(p,'blade');r.quad(pt(av(a,[-.036,0,0])),pt(av(t1,[-.032,0,0])),pt(av(t1,[0,.021,0])),pt(av(a,[0,.024,0])),'#c0d9c3');
 r.quad(pt(av(a,[0,.024,0])),pt(av(t1,[0,.021,0])),pt(av(t1,[.032,0,0])),pt(av(a,[.039,0,0])),'#fff0c8');
 r.tri(pt(av(t1,[-.032,0,0])),pt(t2),pt(av(t1,[0,.021,0])),'#d2e7da');r.tri(pt(av(t1,[0,.021,0])),pt(t2),pt(av(t1,[.032,0,0])),'#fff3d3');
 // Real hinged distal leaf: compact carried silhouette; opens into a full-length paper sabre before the collision window.
 const hinge=r.station.bladeLeaf,end=av(root,[.058,.018,1.498]),mid=av(hinge,[.016,.012,.374]),v=(x:P)=>ve(x,'bladeLeaf');
 r.quad(v(av(hinge,[-.031,.005,-.025])),v(av(mid,[-.029,0,0])),v(av(mid,[0,.013,0])),v(av(hinge,[0,.021,-.025])),'#d1dfc5');
 r.quad(v(av(hinge,[0,.021,-.025])),v(av(mid,[0,.013,0])),v(av(mid,[.032,0,0])),v(av(hinge,[.037,.004,-.025])),'#ffedbf');
 r.tri(v(av(mid,[-.029,0,0])),v(end),v(av(mid,[0,.013,0])),'#d0e7d9');r.tri(v(av(mid,[0,.013,0])),v(end),v(av(mid,[.032,0,0])),'#fff2d4');
 const lower=(sap:P,col:string,bb:string,oa:P,ob:P,width0:number,width1:number)=>{
  const wa=(x:P)=>ve(x,bb);for(const k of [-1,1]){const A=av(oa,[k*width0,0,0]),B=av(ob,[k*width1,0,0]);r.quad(wa(A),wa(B),wa(av(B,[0,-.012,0])),wa(av(A,[0,-.012,0])),col)}
 };
 lower(root,'#a49972','blade',a,t1,.037,.032);lower(root,'#c1b496','blade',t1,t2,.032,.001);
 lower(root,'#a99e76','bladeLeaf',hinge,mid,.033,.03);lower(root,'#baaf8c','bladeLeaf',mid,end,.03,.001);
 r.oval(av(hinge,[0,.018,0]),.034,.015,.034,'blade',['#c49b5b','#9f7946'],8,4);
 r.mount('moss.hero.knife.hilt','blade',root);r.mount('moss.hero.knife.fold','blade',hinge);r.mount('moss.hero.knife.tip','bladeLeaf',end);
 // These are actual wearable attachment points, not camera-space markers. The same garment/palms
 // receive authored replacements through the actor adapter; the world supplies the hull/parasol, not this rig.
 for(const s of side){const t=s==='L'?1:-1,palm=p(t*.326,.801,.127);
  r.mount('moss.hero.palm.'+s,'hand'+s,palm);
  r.mount('moss.hero.travel.helm.'+s,'hand'+s,palm);r.mount('moss.hero.travel.glide.'+s,'hand'+s,palm);r.mount('moss.hero.cape.edge.'+s,'cape'+s,p(t*.366,.644,-.060))}
 r.mount('moss.hero.gear.hat','head',p(0,1.946,.033));r.mount('moss.hero.gear.mantle','capeShoulder',p(0,1.317,-.072));
 r.mount('moss.hero.gear.charm','chest',p(.052,1.243,.166));
 r.mount('moss.hero.travel.sheath','hips',p(-.204,.846,-.087));r.mount('moss.hero.travel.shoulders','chest',p(0,1.329,.004));
 for(const s of side){const t=s==='L'?1:-1;r.mount('moss.hero.sole.'+s,'boot'+s,p(t*.15,.008,.045));r.mount('moss.hero.toe.'+s,'boot'+s,p(t*.15,.008,.199));r.mount('moss.hero.heel.'+s,'boot'+s,p(t*.15,.008,-.099))}
 return r.finish();
}

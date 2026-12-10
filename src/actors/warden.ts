/**
 * The Lamplighter. Narrow split porcelain mask, shoulder shawl and a train of
 * separately hinged, overlapping rice-paper slips. It hovers by design; no fake walking feet.
 */
import {PaperRig,type P,type W,ve,av,mul,mix,bw} from './PaperRig.ts';
const P3=(x:number,y:number,z:number):P=>[x,y,z],row=(c:P,rx:number,rz:number,w:W)=>({c,rx,rz,w});
const card=['#e0d7bf','#ffebca','#a79e8d'];
export const WARDEN_SCALE=.958;
export function makeWarden(){
 const r=new PaperRig('moss.warden'),b=(n:string,pa:string|null,x:number,y:number,z:number)=>r.bone(n,pa,P3(x,y,z));
 b('ground',null,0,0,0);b('core','ground',0,1.12,0);b('waist','core',0,1.46,.015);b('sternum','waist',0,1.84,.04);b('neck','sternum',0,2.20,.079);b('mask','neck',0,2.40,.17);
 b('hem','core',0,1.14,-.08);b('train','hem',0,.73,-.25);b('crown','mask',0,2.62,.028);
 for(const ss of ['L','R']){const t=ss==='L'?1:-1;b('shoulder'+ss,'sternum',t*.35,2.061,.033);b('forearm'+ss,'shoulder'+ss,t*.51,1.727,.126);b('palm'+ss,'forearm'+ss,t*.55,1.422,.257);
  b('shoulderFold'+ss,'sternum',t*.40,2.145,.014);b('mantle'+ss,'shoulderFold'+ss,t*.494,1.88,-.17);b('outerWing'+ss,'mantle'+ss,t*.568,1.57,-.40);
  b('locks'+ss,'mask',t*.19,2.57,.02);b('longLock'+ss,'locks'+ss,t*.342,2.39,-.27);
  b('skirt'+ss,'hem',t*.246,1.02,-.08);b('skirtTail'+ss,'skirt'+ss,t*.344,.63,-.24);
 }
 b('hook','palmR',-.593,1.423,.312);b('wick','hook',-.593,.976,.312);
 const pearl='#e6dfcd',chalk='#f4ecd6',grey='#b0b0a7',fold='#a19783',ochre='#bc9251',dark='#504e49',mauve='#807d74';
 // Slender core is physically visible only in the gaps between the three shawl levels.
 r.loft([row(P3(0,.79,-.029),.227,.181,'core'),row(P3(0,1.15,-.012),.294,.207,'core'),row(P3(0,1.47,.015),.227,.177,'waist'),row(P3(0,1.87,.046),.338,.231,'sternum'),row(P3(0,2.101,.051),.402,.204,'sternum'),row(P3(0,2.215,.076),.138,.134,'neck')],10,['#a9a493','#c7bdab','#b5ad9a','#cbc3ad']);
 r.loft([row(P3(0,1.24,0),.286,.211,'core'),row(P3(0,1.327,.01),.277,.221,'waist')],11,['#ae8a52','#c4a665','#847057']);

 // The lantern keeper is wearing paper, not a plume of isolated feathers. Two cut sheets beneath
 // the loose strips span the back and shoulders and still open around the extended warm lantern.
 const cloak=(mantle:boolean)=>{
  const N=mantle?24:26,rows=mantle?[0,.17,.41,.70,1]:[0,.22,.52,.79,1];
  const eps=(i:number,u:number)=>{const a=mantle?(-112+224*i/N)*Math.PI/180:i/N*2*Math.PI,si=Math.sin(a),co=Math.cos(a),side=si<0?'R':'L',abs=Math.abs(si),pl=Math.cos(i*1.53),fl=(Math.sin(i*1.29)+.7*Math.cos(i*2.05))*.031;
   let p:P,wt:W;
   if(mantle){
    // Wide dorsal fluke swept *behind* the mask. Short sides leave both elbow and wrist readable.
    p=P3(si*(.305+.406*u)*(1+pl*.055*u),2.178-u*(.932-.166*abs)+fl*u**3,
      -.111*co-u*(.390+.360*Math.max(0,co))*(1+pl*.080*u)-.10*u);
    wt=u<.36?bw('sternum','shoulderFold'+side,u/.36):u<.72?bw('shoulderFold'+side,'mantle'+side,(u-.36)/.36):bw('mantle'+side,'outerWing'+side,(u-.72)/.28)
   }else{
    // Tapered front apron and a deeper, split wake to the rear. This is a skirt, not legs:
    // torso plunge/weight is distributed continuously into this sheet, then into each tail.
    const back=(1+co)*.5,slit=Math.max(0,(-co-.46)/.54),tip=.14*(1-Math.min(1,abs/.38))*slit;
    const radX=(.275+.09*Math.sin(Math.PI*u)-.064*u)*(1+.06*u*pl);
    p=P3(si*radX,1.33-u*(.71+.44*back)+tip*u*u+fl*u**3,-co*(.197+.075*u)*(1+.07*u*pl)-.032-u*(.20+.262*back));
    wt=u<.36?bw('core','skirt'+side,u/.36):bw('skirt'+side,'skirtTail'+side,Math.min(1,(u-.36)/.54))
   }
   return ve(p,wt)};
  const pal=mantle?['#d8d0bd','#eee3cd','#d5cbb6','#e4dbca','#c5bdaa']:['#bbae95','#d2c6ae','#dcd0b6','#cabda3','#d3c9b2'];
  for(let j=1;j<rows.length;j++)for(let i=0;i<N;i++){const u=rows[j-1],v=rows[j],a=eps(i,u),b=eps(i+1,u),c=eps(i+1,v),d=eps(i,v);
   r.quad(a,b,c,d,pal[(i*3+Math.floor(i/3))%5],1+.015*Math.cos(i+j));
   if(j===rows.length-1){r.quad(d,c,ve(av(c.p,[0,.020,.017]),c.w),ve(av(d.p,[0,.020,.017]),d.w),mantle?'#a49b85':'#95886e')}
  }
 };
 cloak(false);cloak(true);
 // Tapered folded head, diamond brow, twin dark recessed eye slits; not a bird or a floating circle.
 r.loft([row(P3(0,2.20,.19),.061,.106,'mask'),row(P3(0,2.284,.21),.127,.142,'mask'),row(P3(0,2.427,.167),.218,.187,'mask'),row(P3(0,2.565,.138),.239,.201,'mask'),row(P3(0,2.694,.095),.160,.152,'mask'),row(P3(0,2.733,.067),.064,.061,'mask')],10,[pearl,'#d4d1c4',chalk,'#c7c6b8']);
 r.shape([P3(-.061,2.55,.335),P3(0,2.595,.358),P3(.063,2.55,.334),P3(.031,2.351,.381),P3(0,2.285,.365),P3(-.033,2.381,.363)],'mask','#e0cda6',P3(0,2.463,.404),'#b0a48f');
 for(const s of ['L','R']){const t=s==='L'?1:-1,a='shoulder'+s,l='forearm'+s,h='palm'+s;
  r.shape([P3(t*.028,2.496,.356),P3(t*.161,2.556,.320),P3(t*.196,2.546,.286),P3(t*.148,2.495,.324),P3(t*.040,2.465,.355)],'mask','#404c47',P3(t*.096,2.51,.342));
  r.glowOn(true);r.shape([P3(t*.057,2.491,.358),P3(t*.127,2.516,.342),P3(t*.113,2.492,.351),P3(t*.066,2.480,.360)],'mask','#edc27a');r.glowOn(false);
  r.sheet(P3(t*.035,2.573,.332),P3(t*.193,2.63,.244),P3(t*.276,2.605,.099),P3(0,.94,.17),.041,P3(t*.008,.014,.031),[chalk,'#c1bba7',ochre],()=> 'mask',.10);
  // Mask fins and swept paper hair, dark undersides separate the white streamers on a pale landscape.
  r.sheet(P3(t*.136,2.668,.085),P3(t*.32,2.789,-.105),P3(t*.37,2.956,-.398),P3(.80,0,t*.38),.093,P3(t*.031,.045,-.026),[chalk,'#b9b5a9',ochre],u=>bw('mask','locks'+s,u),.01);
  for(let j=0;j<3;j++){const k=j/2;r.sheet(P3(t*(.108+.129*k),2.64-.165*k,.105-.145*k),P3(t*(.343+.075*k),2.68-.219*k,-.245-.084*k),P3(t*(.374+.11*k),2.60-.378*k,-.79+.056*j),P3(.83,.35,-t*.36),.080+.022*k,P3(t*.017,.049,-.015),[j%2?pearl:chalk,j%2?'#b3afa2':'#cfccbe','#817e70'],u=>u<.43?bw('mask','locks'+s,u/.43):bw('locks'+s,'longLock'+s,(u-.43)/.57),.19)}
  // Skeleton drives the elbow's two-tone layered bell sleeve and a visible hook hand.
  r.tube([row(P3(t*.315,2.087,.05),.152,.159,a),row(P3(t*.427,1.913,.065),.129,.122,a),row(P3(t*.511,1.723,.13),.115,.115,bw(a,l,.51)),row(P3(t*.537,1.585,.195),.108,.106,l),row(P3(t*.55,1.449,.246),.075,.071,l)],9,['#dad2be','#eee1c8','#c4beab']);
  r.loft([row(P3(t*.548,1.475,.231),.128,.121,l),row(P3(t*.532,1.627,.168),.122,.107,l),row(P3(t*.504,1.735,.123),.095,.095,l)],9,[chalk,'#d8ccb0','#bdb397']);r.loft([row(P3(t*.55,1.458,.238),.130,.122,l),row(P3(t*.55,1.501,.223),.134,.123,l)],9,[ochre,'#d5b575','#998359']);
  r.oval(P3(t*.573,1.407,.279),.073,.091,.065,h,['#b6a788','#d7c5a1'],8,5);r.oval(P3(t*.528,1.407,.317),.029,.049,.026,h,['#d2b990'],7,4);
  for(let j=0;j<4;j++){const k=(j-1.5)*.033;r.sheet(P3(t*(.572+k),1.41,.29+k*.18),P3(t*(.587+k),1.342,.337),P3(t*(.57+k),1.354,.39),P3(1,0,0),.015,P3(.002,.022,.009),['#bbad8e','#e5cfa9','#938974'],()=>h,.19)}
  // Hierarchical shoulder coat: upper row, middle ridges, independently curling lower tails. Physical gaps give a serrated silhouette from the back.
  for(let j=0;j<6;j++){const k=j/5;const ax=t*(.166+.223*k),z=.093-.223*k;
   r.sheet(P3(ax,2.177-.092*k,z),P3(t*(.47+.16*k),1.963-.16*k,-.22-.37*k),P3(t*(.57+.17*k),1.765-.41*k,-.62-.46*k),P3(.80,.38,-t*.34),.119-.012*k,P3(t*.041,.050,-.021),[j%3===0?'#f2e7cc':pearl,j%2?'#c4bdab':'#d8cfba','#998e79'],u=>u<.35?bw('sternum','shoulderFold'+s,u/.35):bw('shoulderFold'+s,'mantle'+s,(u-.35)/.65),.39);
   if(j<4)r.sheet(P3(t*(.255+.21*k),1.979-.089*k,-.053-.21*k),P3(t*(.49+.18*k),1.56-.195*k,-.36-.35*k),P3(t*(.58+.18*k),1.13-.335*k,-.82-.49*k),P3(.76,.43,-t*.38),.116,P3(t*.041,.044,-.026),[j%2?'#d6cebc':'#e9dfc9',j%2?'#b9b19e':'#cac3ae',fold],u=>u<.45?bw('shoulderFold'+s,'mantle'+s,u/.45):bw('mantle'+s,'outerWing'+s,(u-.45)/.55),.34);
  }
  // Front stole (lighter) and the darker underlying train split in motion/open on a back view.
  r.sheet(P3(t*.14,2.058,.195),P3(t*.257,1.71,.274),P3(t*.242,1.222,.272),P3(.9,0,-t*.17),.116,P3(t*.02,.011,.043),[chalk,'#cec5ad',ochre],u=>bw('sternum','waist',u),.32);
  for(let j=0;j<5;j++){const k=j/4,a=(-.34+k*1.81),si=Math.sin(a),co=Math.cos(a);
   r.sheet(P3(t*(.13+.154*si),1.34,.034-.113*co),P3(t*(.169+.163*si),.864,-.24-.145*co),P3(t*(.22+.17*si),.082+.186*k+(j%2)*.082,-.523-.31*co),P3(.82,.25,-t*.38),.087+.030*k,P3(t*.023,.015,-.048),[j%2?'#d2c8b0':'#e8dcc2',j%2?'#aa9f87':'#c8bba1','#857963'],u=>u<.34?bw('core','skirt'+s,u/.34):bw('skirt'+s,'skirtTail'+s,(u-.34)/.66),.44);
  }
 }
 // A front-suspended lantern: articulated steel handle, copper collars, pale paper vents, six brass ribs, light emissive paper only.
 const cx=-.593,cz=.312,n=6,point=(i:number,y:number,rad:number):P=>P3(cx+Math.cos(i*2*Math.PI/n+Math.PI/6)*rad,y,cz+Math.sin(i*2*Math.PI/n+Math.PI/6)*rad);
 r.tube([row(P3(cx-.052,1.263,cz),.019,.018,'hook'),row(P3(cx-.064,1.371,cz),.018,.017,'hook'),row(P3(cx-.043,1.431,cz),.019,.018,'hook'),row(P3(cx+.020,1.446,cz),.019,.018,'hook'),row(P3(cx+.055,1.385,cz),.017,.016,'hook'),row(P3(cx+.052,1.265,cz),.019,.018,'hook')],6,['#5e5544','#9e8456']);
 const lampRows=[[1.269,.065],[1.234,.153],[1.196,.210],[1.162,.175],[.921,.155],[.881,.179],[.837,.111],[.82,.078]];
 for(let j=0;j<lampRows.length-1;j++){const [yy,rad]=lampRows[j],[by,br]=lampRows[j+1];const lit=j===3;if(lit)r.glowOn(true);
  for(let i=0;i<n;i++)r.quad(ve(point(i,yy,rad),'hook'),ve(point(i+1,yy,rad),'hook'),ve(point(i+1,by,br),'hook'),ve(point(i,by,br),'hook'),lit?(i%2?'#ffdc7b':'#ffefab'):[dark,ochre,'#cba35d','#7d6c4e'][(i+j)%4]);if(lit)r.glowOn(false);
 }
 for(let i=0;i<n;i++)r.tube([row(point(i,1.196,.211),.013,.013,'hook'),row(point(i,.952,.165),.012,.012,'hook'),row(point(i,.866,.153),.015,.015,'hook')],5,['#675a44','#ae8d4c']);
 r.mount('moss.warden.lamp.wick','hook',P3(cx,.997,cz));r.mount('moss.warden.lamp.grip','palmR',r.station.hook);r.mount('moss.warden.mask','mask',P3(0,2.47,.363));r.mount('moss.warden.mantle.L','outerWingL',P3(.61,.98,-1.02));r.mount('moss.warden.mantle.R','outerWingR',P3(-.61,.98,-1.02));
 return r.finish();
}

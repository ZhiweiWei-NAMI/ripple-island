/**
 * Runtime clothing for earned equipment. Four reviewed paper originals replace
 * their approved visual slots; every other item still uses its old draw path.
 * Original hero vertices, hinge endpoints, weights and controllers remain intact.
 */
import * as T from 'three';import {gearSurfaces} from './gearSurfaces';import {SelectedWearables} from './selectedWearables';import {nativeAccessory} from './creatures';import type {ActorAdapter} from './assetAdapter';import type {Journey} from '../game/campaign-types';import type {GameState} from '../game/contract';
const A=[['#a97433','#ffce68'],['#355145','#9bba66'],['#946f65','#f2d9ae'],['#494257','#ad91c9'],['#813a2a','#e58146'],['#37747b','#c4dfc7']],B=[['#91784d','#fff2ce'],['#287980','#b4ebe0'],['#ab8076','#ffead1'],['#635784','#deceff'],['#af4332','#ffc570'],['#4e9eab','#e2faf1']],C=['#83a55e','#d4bf9b','#a590bd','#ca7753','#78acac','#78a665'];
const bare='#e8d4a4';
function lit(g:T.BufferGeometry,tint?:string){if(!g.getAttribute('color')){const p=g.getAttribute('position'),c=new T.Color(tint||'#ffffff'),a=new Float32Array(p.count*3);for(let i=0;i<p.count;i++)a.set([c.r,c.g,c.b],i*3);g.setAttribute('color',new T.BufferAttribute(a,3))}g.computeVertexNormals();return g}
function stack(parts:T.BufferGeometry[]){const p:number[]=[],col:number[]=[],no:number[]=[];for(const orig of parts){const g=orig.index?orig.toNonIndexed():orig;const t=lit(g);p.push(...Array.from(t.attributes.position.array));col.push(...Array.from(t.attributes.color.array));no.push(...Array.from(t.attributes.normal.array));if(g!==orig)g.dispose();orig.dispose()}
 const out=new T.BufferGeometry();out.setAttribute('position',new T.Float32BufferAttribute(p,3));out.setAttribute('color',new T.Float32BufferAttribute(col,3));out.setAttribute('normal',new T.Float32BufferAttribute(no,3));out.computeBoundingSphere();return out;}
const giz=(g:T.BufferGeometry,c:string,s:[number,number,number],p:[number,number,number]=[0,0,0],q:[number,number,number]=[0,0,0])=>{g.scale(...s);g.rotateX(q[0]);g.rotateY(q[1]);g.rotateZ(q[2]);g.translate(...p);return lit(g,c)};
const src=(l:string,sel:string[],s:[number,number,number],p:[number,number,number]=[0,0,0],q:[number,number,number]=[0,0,0])=>giz(nativeAccessory(l,sel),bare,s,p,q);
const cylinder=(ru:number,rd:number,h:number,n=10)=>new T.CylinderGeometry(ru,rd,h,n,1);
const loop=(r:number,t:number)=>new T.TorusGeometry(r,t,5,11);
/** A057 field scale: folded ivory belly, salt-teal dip/lid and tied cane bail.
 * The spout opens at the very same physical lip used by the courier's existing mouth IK. */
function travelKettle(){
 type P=[number,number,number];
 const parts:T.BufferGeometry[]=[], c=.168, dip='#437c78', cream='#fff0cc', cane='#946236';
 const stage=(ru:number,rd:number,h:number,y:number,color:string)=>
  parts.push(giz(cylinder(ru,rd,h,8),color,[.90,1,1],[0,y,c]));
 const span=(a:P,b:P,ra:number,rb:number,color:string,open=false)=>{
  const u=new T.Vector3(...a),v=new T.Vector3(...b),dir=v.clone().sub(u);
  const g=new T.CylinderGeometry(rb,ra,dir.length(),6,1,open);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.normalize()));
  g.translate(...u.lerp(v,.5).toArray());parts.push(lit(g,color));
 };
 stage(.117,.073,.054,-.087,dip);        // dipped foot and broad lower fold
 stage(.128,.117,.053,-.0335,'#eed9ac'); // belly widest below its shoulder
 stage(.125,.128,.017,.0015,'#bd8d4c');
 stage(.082,.125,.048,.034,cream);
 stage(.075,.086,.016,.065,dip);stage(.036,.075,.021,.083,'#75a89b');stage(.020,.020,.020,.103,'#c79451');
 // Hollow hexagonal spout; a dark recessed opening, never a solid painted end cap.
 const root:P=[0,-.050,.070],bend:P=[-.001,-.019,-.018],neck:P=[-.005,.043,-.063],tip:P=[-.006,.061,-.073];
 span(root,bend,.051,.032,'#d5b783');span(bend,neck,.034,.025,cream,true);
 span(neck,tip,.029,.032,'#ae7543',true);
 const back:P=[-.006,.052,-.068];span(back,[-.006,.053,-.0685],.025,.025,'#554735');
 // High open bail over the lid with a contrasting cord sleeve and a clear gap at field zoom.
 const a:P=[0,.021,.050],b:P=[0,.154,.052],g:P=[0,.212,.106],j:P=[0,.212,.220],k:P=[0,.154,.277],m:P=[0,.021,.279];
 span(a,b,.017,.017,cane);span(b,g,.017,.017,cane);span(g,j,.021,.021,'#9d493b');
 span(j,k,.017,.017,cane);span(k,m,.017,.018,cane);
 // Enlarge about the mouth opening, not the hand pivot: the existing physical contact stays put.
 const out=stack(parts);out.translate(-tip[0],-tip[1],-tip[2]);out.scale(1.43,1.43,1.43);return out.translate(...tip);
}
function hat(id:number):T.BufferGeometry{switch(id){
 case 0:return stack([src('moss-hopper',['mantle.FRONT','mantle.BACK','mantle.L','mantle.R'],[.72,.24,.66],[0,-.18,-.014]),src('moss-hopper',['sprout.A','sprout.B'],[.34,.32,.23],[.02,.01,-.04])]);
 case 1:return stack([src('bubble-shell',['hinge.upper'],[.74,.33,.64],[0,-.14,0],[0,Math.PI,.10])]);
 case 2:return stack([src('bell-shell',['shell.hinge'],[.63,.43,.55],[0,-.15,0]),giz(loop(.075,.018),'#d7ac68',[1,1,1],[0,.30,0])]);
 default:return stack([ // Cup and loop use the existing low-poly cylinder and loop, not new painted artwork.
  giz(cylinder(.248,.293,.29,10),'#af6350',[1,1,1],[0,.018,-.015]),giz(cylinder(.322,.300,.051,10),'#e6b38d',[1,1,1],[0,-.121,-.015]),giz(cylinder(.255,.267,.033,10),'#f1d5ae',[1,1,1],[0,.168,-.015]),
  giz(loop(.101,.030),'#dcaa82',[1.06,.92,1],[.279,.034,-.01]),src('leaf-tanuki',['ear.L'],[.145,.126,.115],[-.036,.168,.04],[0,.2,-.32])]);}}
function charm(id:number):T.BufferGeometry {const tint=C[id]||C[0],part=(g:T.BufferGeometry,s:[number,number,number],p:[number,number,number]=[0,0,0],q:[number,number,number]=[0,0,0])=>giz(g,tint,s,p,q);
 let pieces:T.BufferGeometry[]=[];switch(id){
 case 0:case 5:{for(let i=0;i<4;i++){const a=i*Math.PI/2;pieces.push(src('moss-hopper',['sprout.A'],[.062,.106,.032],[Math.sin(a)*.055,Math.cos(a)*.055,.011],[0,0,-a]));}if(id===5)pieces.push(part(loop(.083,.013),[1,1,1]));break}
 case 1:pieces=[src('bubble-shell',['hinge.upper'],[.159,.120,.077],[0,-.055,.02],[.7,0,0])];break;
 case 2:pieces=[part(new T.BoxGeometry(),[.033,.15,.034],[0,-.02,.01]),part(new T.BoxGeometry(),[.093,.026,.034],[0,.012,.01]),part(new T.BoxGeometry(),[.023,.085,.03],[-.04,.044,.01]),part(new T.BoxGeometry(),[.023,.085,.03],[.04,.044,.01])];break;
 case 3:pieces=[part(new T.OctahedronGeometry(1),[.095,.100,.048]),giz(loop(.070,.008),'#f2cd83',[1,1,1],[0,0,.02])];break;
 case 4:pieces=[src('paper-kite',['body','rim.L','rim.R','nose','tail.base'],[.145,.147,.055],[0,-.08,.02],[.26,0,-.20])];break;}
 pieces.push(giz(loop(.026,.007),'#e4c291',[1,1,1],[0,.10,0]));return stack(pieces)}
function teaSteamWisp(seed:number):T.BufferGeometry{
 const s=seed%2?1:-1;
 return stack([
  giz(cylinder(.016,.007,.13,5),'#faf6ee',[1.15,1,.62],[s*.012,.065,0],[.08,seed*.5,-s*.18]),
  giz(cylinder(.011,.016,.12,5),'#fff7e4',[1.05,1,.58],[-s*.010,.175,.006],[-.06,seed*.5+.3,s*.22]),
 ]);
}
type CachedSlots=Pick<Journey['equipment'],'hat'|'charm'|'armor'|'weapon'>;
export class CourierEquipment{
 private selectedGear:SelectedWearables;private mesh:T.SkinnedMesh|undefined;private cols:T.BufferAttribute|undefined;private original:Float32Array|undefined;private categories:Uint8Array|undefined;
 private cup:T.Mesh|undefined;private restSteam:T.Group|undefined;private steamMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,flatShading:true,side:T.DoubleSide,transparent:true,opacity:.88,emissive:new T.Color('#faf6ee'),emissiveIntensity:.16});private mats=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,flatShading:true,side:T.DoubleSide});private objects=new Map<string,T.Mesh>();private selected:CachedSlots={hat:-99,charm:-99,armor:-99,weapon:-99};
 constructor(private owner:ActorAdapter){this.selectedGear=new SelectedWearables(owner.world);const w=owner.world,o=w.getObjectByName('moss.hero.folded-and-bound') as T.SkinnedMesh;if(o?.isSkinnedMesh){this.mesh=o;this.cols=o.geometry.getAttribute('color') as T.BufferAttribute;
 const base=this.original=Float32Array.from(this.cols.array),kind=this.categories=new Uint8Array(this.cols.count),si=o.geometry.getAttribute('skinIndex'),p=o.geometry.getAttribute('position');
 const surfaces=gearSurfaces(o);if(surfaces?.tint){for(const [a,b]of surfaces.tint.mantle)kind.fill(1,a,b);for(const [a,b]of surfaces.tint.weapon)kind.fill(2,a,b);}else if(surfaces?.kind==='original')for(let i=0;i<kind.length;i++){const bone=o.skeleton.bones[si.getX(i)]?.name.split('.').pop()||'',x=i*3;const collar=bone==='chest'&&p.getY(i)>1.18&&p.getY(i)<1.36&&base[x]>base[x+1]*1.36&&base[x+1]>base[x+2]*1.5;
 if(collar||bone.startsWith('cape')||bone.startsWith('lapel'))kind[i]=1;
 else if(bone==='bladeLeaf'||bone==='blade'&&p.getZ(i)>.24)kind[i]=2;}}
 }
 // Preview and field use the very same cached mesh, material and head socket.
 // A catalogue selection can instantiate an invisible hat without equipping it.
 private piece(group:'hat'|'charm',id:number){const slot='moss.hero.gear.'+group,parent=this.owner.world.getObjectByName(slot);if(!parent||id<0||group==='charm'&&this.selectedGear.overridesCharm(id))return;
 const key=group+':'+id;let mesh=this.objects.get(key);if(!mesh){mesh=new T.Mesh(group==='hat'?hat(id):charm(id),this.mats);mesh.name=slot+'.'+id;mesh.castShadow=true;mesh.receiveShadow=true;mesh.visible=false;
 if(group==='charm'){mesh.position.set(.018,-.060,.061);mesh.rotation.set(-.06,0,.09)}
 if(group==='hat'&&this.mesh&&gearSurfaces(this.mesh)?.kind==='labelled'){
  // The old moss fit is unchanged. Lift only the small bell's flared lip over
  // the sewn hood; the bell shell and its original brass loop are not reshaped.
  if(id===0){mesh.position.set(0,.10,.014);mesh.scale.set(1.22,1,1.22)}
  if(id===2){mesh.position.set(0,.145,-.016);mesh.scale.set(1.40,1,1.39)}
 }parent.add(mesh);this.objects.set(key,mesh)}return mesh;}
 fittingHat(id:number){return Number.isInteger(id)&&id>=0&&id<4?this.piece('hat',id):undefined;}
 private mount(group:'hat'|'charm',id:number){
 if(this.selected[group]===id)return;for(const [k,w]of this.objects)if(k.startsWith(group+':'))w.visible=false;
 const mesh=this.piece(group,id);if(mesh)mesh.visible=true;}
 update(eq:CachedSlots){if(this.selected.hat===eq.hat&&this.selected.charm===eq.charm&&this.selected.armor===eq.armor&&this.selected.weapon===eq.weapon)return;
 this.selectedGear.update(eq);this.mount('hat',eq.hat);this.mount('charm',eq.charm);
 if(this.original&&this.cols&&this.categories&&(eq.armor!==this.selected.armor||eq.weapon!==this.selected.weapon)){
 const lo=new T.Color(),hi=new T.Color(),cc=new T.Color(),buf=this.cols.array,base=this.original;for(const [type,id,pal] of [[1,eq.armor,A],[2,eq.weapon,B]] as const){if(!pal[id])continue;lo.set(pal[id][0]);hi.set(pal[id][1]);for(let i=0;i<this.categories.length;i++)if(this.categories[i]===type){const j=3*i;if(!id){buf[j]=base[j];buf[j+1]=base[j+1];buf[j+2]=base[j+2];continue}const lum=base[j]*.2126+base[j+1]*.7152+base[j+2]*.0722,t=type===1?Math.max(0,Math.min(1,(lum-.13)*2.1)):Math.max(0,Math.min(1,(lum-.25)*1.5));cc.lerpColors(lo,hi,t);buf[j]=cc.r;buf[j+1]=cc.g;buf[j+2]=cc.b;}}
 this.cols.needsUpdate=true;}
 this.selected={...eq};this.owner.world.userData.equipment={...eq};}
 action(s:GameState){this.selectedGear.step(s.tick,s.journey?.awakened===true);const h=s.hero,age=s.tick-(h.drinkTick??-10000),sip=this.owner.world.userData.motion?.sip??0,actual=age>=0&&age<24;
  if(!this.cup&&sip>.001){const palm=this.owner.world.getObjectByName('moss.hero.palm.L');if(palm){this.cup=new T.Mesh(travelKettle(),this.mats);this.cup.name='moss.hero.travel.tea';this.cup.position.set(.018,.081,.047);palm.add(this.cup)}}
  if(this.cup){this.cup.visible=sip>.001;this.cup.rotation.x=-.30*sip}const cupHat=this.objects.get('hat:3');if(cupHat&&this.selected.hat===3){const q=actual?Math.sin(Math.PI*Math.min(1,age/23)):0;cupHat.scale.set(1+q*.11,1-q*.31,1+q*.09);}
  const resting=h.phase==='rest';
  if(resting&&!this.restSteam){
   const headAnchor=this.owner.world.getObjectByName('moss.hero.gear.hat')??this.owner.world;
   const grp=new T.Group();grp.name='moss.hero.rest-steam';
   for(let i=0;i<3;i++){const w=new T.Mesh(teaSteamWisp(i),this.steamMat);w.name='moss.hero.rest-steam.'+i;grp.add(w);}
   headAnchor.add(grp);this.restSteam=grp;
  }
  if(this.restSteam){
   this.restSteam.visible=resting;
   if(resting){
    const env=Math.min(1,Math.max(.18,Math.sin(Math.PI*Math.min(1,Math.max(.08,h.progress||.25)))*1.25));
    for(let i=0;i<this.restSteam.children.length;i++){
     const w=this.restSteam.children[i],cyc=((s.elapsed*.85+i*.33)%1);
     const swell=Math.sin(Math.PI*cyc)*env;
     w.position.set((i-1)*.075+Math.sin(s.elapsed*2.4+i*2.1)*.018,.22+cyc*.26,.02+Math.cos(s.elapsed*2.0+i)*.015);
     w.rotation.y=s.elapsed*1.1+i*2.09;
     w.scale.setScalar(.65+.55*swell);
    }
    this.owner.world.userData.restSteam={active:true,wisps:this.restSteam.children.length,strength:env};
   }else this.owner.world.userData.restSteam={active:false,wisps:this.restSteam.children.length,strength:0};
  }else this.owner.world.userData.restSteam={active:false,wisps:0,strength:0};}
 dispose(){this.selectedGear.dispose();if(this.cup){this.cup.parent?.remove(this.cup);this.cup.geometry.dispose()}if(this.restSteam){this.restSteam.parent?.remove(this.restSteam);for(const c of this.restSteam.children)if((c as T.Mesh).geometry)(c as T.Mesh).geometry.dispose();this.restSteam=undefined;}this.steamMat.dispose();for(const m of this.objects.values()){m.parent?.remove(m);m.geometry.dispose()}this.objects.clear();this.mats.dispose()}
}

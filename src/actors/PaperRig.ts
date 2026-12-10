/**
 * Procedural, editable folded-paper skin authoring. Vertices are rest-space 3-D, never billboards.
 * Surface, backs, deckled rims and articulated strands share real weighted Three.Bone transforms.
 * Source meshes and colors drawn for this project; no sampled images or generated-image dependency.
 */
import * as T from 'three';
export type P=[number,number,number];export type W=string|ReadonlyArray<readonly [string,number]>;
type V={p:P,w:W};type Skin={p:number[],c:number[],i:number[],w:number[]};
const col=new T.Color();const fill=():Skin=>({p:[],c:[],i:[],w:[]});
export const av=(a:P,b:P):P=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
export const sub=(a:P,b:P):P=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
export const mul=(a:P,t:number):P=>[a[0]*t,a[1]*t,a[2]*t];
export const mix=(a:P,b:P,t:number):P=>av(mul(a,1-t),mul(b,t));
const s3=(a:P,b:P,c:P,t:number):P=>av(av(mul(a,(1-t)**2),mul(b,2*t*(1-t))),mul(c,t*t));
export const v3=(v:P)=>new T.Vector3(...v),p3=(v:T.Vector3):P=>[v.x,v.y,v.z];
export const ve=(p:P,w:W):V=>({p,w});
const cross=(a:P,b:P):P=>p3(v3(a).cross(v3(b)));
const unit=(a:P):P=>p3(v3(a).normalize());
export const bw=(a:string,b:string,t:number):W=>[[a,1-t],[b,t]];
const cbuf=new Map<string,P>();
function linear(c:string):P{let v=cbuf.get(c);if(!v){col.set(c);v=[col.r,col.g,col.b];cbuf.set(c,v)}return v}
export class PaperRig{
 world=new T.Group();b:Record<string,T.Bone>={};station:Record<string,P>={};index:Record<string,number>={};nodes:T.Bone[]=[];private solid=fill();private glow=fill();private active=this.solid;
 skin!:T.SkinnedMesh; luminous:T.SkinnedMesh|null=null; mat!:T.MeshStandardMaterial; glowMat:T.MeshBasicMaterial|null=null; 
 hit={value:0};brk={value:0};hitWhite={value:0};hitAt={value:new T.Vector3(0,-10,0)};braceAt={value:new T.Vector3(0,-10,0)};named:Record<string,T.Object3D>={};private root:T.Bone|null=null;
 constructor(public label:string){this.world.name=label}
 bone(name:string,parent:string|null,pos:P){
  const bone=new T.Bone();bone.name=this.label+'.'+name;this.index[name]=this.nodes.length;this.nodes.push(bone);
  this.station[name]=pos;this.b[name]=bone;
  if(parent){bone.position.set(...sub(pos,this.station[parent]));this.b[parent].add(bone)}else{bone.position.set(...pos);this.root=bone}
  return bone;
 }
 mount(full:string,bone:string,p:P){const o=new T.Object3D();o.name=full;o.position.set(...sub(p,this.station[bone]));this.b[bone].add(o);this.named[full]=o;return o}
 glowOn(v:boolean){this.active=v?this.glow:this.solid}
 tri(a:V,b:V,c:V,color:string,tint=1){const d=this.active,cc=linear(color);for(const v of [a,b,c]){
  d.p.push(...v.p);d.c.push(cc[0]*tint,cc[1]*tint,cc[2]*tint);
  if(typeof v.w==='string'){if(this.index[v.w]===undefined)throw Error('unbound '+v.w);d.i.push(this.index[v.w],0,0,0);d.w.push(1,0,0,0)}
  else{let sum=0;for(const a of v.w)sum+=a[1];for(let j=0;j<4;j++){const w=v.w[j];d.i.push(w?this.index[w[0]]:0);d.w.push(w?w[1]/sum:0)}}
 }}
 quad(a:V,b:V,c:V,d:V,color:string,tint=1){this.tri(a,b,c,color,tint);this.tri(a,c,d,color,tint)}
 shape(points:P[],weights:W,color:string,crease?:P,edge?:string){
  if(points.length<3)return;const mid=crease??mul(points.reduce((a,b)=>av(a,b),[0,0,0] as P),1/points.length),center=ve(mid,weights);
  for(let i=0;i<points.length;i++){this.tri(center,ve(points[i],weights),ve(points[(i+1)%points.length],weights),color,1+((i%4)-1.4)*.033);
   if(edge){this.quad(ve(points[i],weights),ve(points[(i+1)%points.length],weights),ve(av(points[(i+1)%points.length],[0,-.009,-.007]),weights),ve(av(points[i],[0,-.009,-.007]),weights),edge)}}
 }
 /** Cross-sections around vertical Y. Vary radii, centres and per-row bone weights. */
 loft(rows:{c:P;rx:number;rz:number;w:W}[],N:number,pal:string[],phase=0,stripe=-1){
  const rings=rows.map((r,j)=>Array.from({length:N},(_,i)=>{const a=(i+.5)*2*Math.PI/N+phase;return ve(av(r.c,[r.rx*Math.sin(a),0,r.rz*Math.cos(a)]),r.w)}));
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<N;i++){const m=(i+1)%N,ci=(stripe>=0&&i===stripe&&pal.length>1)?1:(i*3+j*5)%pal.length;this.quad(rings[j][i],rings[j][m],rings[j+1][m],rings[j+1][i],pal[ci],1+(((i+j*3)%5)-2)*.027)}
  for(const j of [0,rows.length-1])for(let i=0;i<N;i++)this.tri(ve(rows[j].c,rows[j].w),rings[j][i],rings[j][(i+1)%N],pal[0],j===0?.77:1.08)
 }
 /** Rigid/flexibly weighted tube along arbitrary stations. */
 tube(rows:{c:P;rx:number;rz:number;w:W}[],N:number,pal:string[],side:P=[1,0,0]){
  const rings=rows.map((r,j)=>{const g=unit(sub(rows[Math.min(j+1,rows.length-1)].c,rows[Math.max(0,j-1)].c));let vv=cross(g,side);if(v3(vv).lengthSq()<1e-5)vv=cross(g,[0,0,1]);vv=unit(vv);const uu=unit(cross(vv,g));return Array.from({length:N},(_,i)=>{const a=2*Math.PI*(i+.35)/N;return ve(av(r.c,av(mul(uu,r.rx*Math.cos(a)),mul(vv,r.rz*Math.sin(a)))),r.w)})});
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<N;i++)this.quad(rings[j][i],rings[j][(i+1)%N],rings[j+1][(i+1)%N],rings[j+1][i],pal[(i+2*j)%pal.length],.96+.025*((i+j)%4));
  for(const j of [0,rows.length-1])for(let i=0;i<N;i++)this.tri(ve(rows[j].c,rows[j].w),rings[j][i],rings[j][(i+1)%N],pal[0])
 }
 oval(c:P,rx:number,ry:number,rz:number,w:W,pal:string[],N=10,H=6){
  this.loft(Array.from({length:H+1},(_,j)=>{const a=-Math.PI/2+j*Math.PI/H;return{c:av(c,[0,ry*Math.sin(a),0]),rx:Math.max(.0005,rx*Math.cos(a)),rz:Math.max(.0005,rz*Math.cos(a)),w}}),N,pal)
 }
 /** Angular tapered paper leaf/strand, central ridge, two sides and physically extruded ochre cut edges. */
 sheet(a:P,b:P,c:P,side:P,width:number,fold:P,pal:string[],weights:(u:number)=>W,tip=.035){
  const us=[0,.17,.43,.70,.87,1],ws=[.26,.78,1,.79,.48,tip],rings:V[][]=[];
  for(let i=0;i<us.length;i++){const u=us[i],p=s3(a,b,c,u),h=ws[i]*width,ww=weights(u),ridge=av(p,mul(fold,(.34+.66*Math.sin(Math.PI*u))*ws[i]));
   rings.push([ve(av(p,mul(side,-h)),ww),ve(ridge,ww),ve(av(p,mul(side,h)),ww)])}
  for(let i=0;i<rings.length-1;i++){
   let r=rings[i],n=rings[i+1];this.quad(r[0],n[0],n[1],r[1],pal[0],.96+i*.008);this.quad(r[1],n[1],n[2],r[2],pal[1]||pal[0],1.02);
   for(const k of [0,2])this.quad(r[k],n[k],ve(av(n[k].p,mul(fold,-.18)),n[k].w),ve(av(r[k].p,mul(fold,-.18)),r[k].w),pal[2]||pal[0],.9)
  }
 }
 private mesh(d:Skin,mat:T.Material){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(d.p,3));g.setAttribute('color',new T.Float32BufferAttribute(d.c,3));g.setAttribute('skinIndex',new T.Uint16BufferAttribute(d.i,4));g.setAttribute('skinWeight',new T.Float32BufferAttribute(d.w,4));g.computeVertexNormals();g.computeBoundingSphere();
  const m=new T.SkinnedMesh(g,mat);m.frustumCulled=false;return m;
 }
 finish(){
  this.mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true,roughness:.94,metalness:0});
  this.mat.name=this.label+'.dyed-card';this.mat.onBeforeCompile=shader=>{
   shader.uniforms.uHitFlash=this.hit;shader.uniforms.uPaperDamageWhite=this.hitWhite;shader.uniforms.uBreakPulse=this.brk;shader.uniforms.uPaperContact=this.hitAt;shader.uniforms.uPaperBrace=this.braceAt;
   shader.vertexShader='varying vec3 vDyedWorld;\n'+shader.vertexShader;
   shader.vertexShader=shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\nvDyedWorld=(modelMatrix*vec4(transformed,1.0)).xyz;');
   shader.fragmentShader='varying vec3 vDyedWorld;uniform vec3 uPaperContact;uniform vec3 uPaperBrace;uniform float uHitFlash;uniform float uPaperDamageWhite;uniform float uBreakPulse;\n'+shader.fragmentShader;
   // Keep the printed pressure crease after the independent warm-paper hit pulse falls away.
   // The separate cool guard reflex surrounds only the braced wrist. Pigment and facet lighting survive both.
   shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>', `
vec3 pr=vDyedWorld-uPaperContact;float nearHit=(1.-smoothstep(.10,.73,length(pr)))*min(.82,uHitFlash);
float foldLine=1.-smoothstep(.010,.041,abs(dot(pr,vec3(.57,.70,.43))));
outgoingLight=mix(outgoingLight,outgoingLight*vec3(1.10,.75,.48)+vec3(.13,.025,.005),nearHit*(.36+.48*foldLine));
float brace=(1.-smoothstep(.04,.35,length(vDyedWorld-uPaperBrace)))*min(1.,uBreakPulse);
outgoingLight=mix(outgoingLight,outgoingLight*vec3(.61,1.04,1.04)+vec3(.008,.036,.028),brace*.46);
if(uPaperDamageWhite>.001)outgoingLight=mix(outgoingLight,vec3(1.22,1.15,1.085),uPaperDamageWhite);
#include <opaque_fragment>`);
  };
  this.skin=this.mesh(this.solid,this.mat);this.skin.name=this.label+'.folded-and-bound';this.skin.add(this.root!);this.world.add(this.skin);this.world.updateMatrixWorld(true);const skel=new T.Skeleton(this.nodes);this.skin.bind(skel);this.skin.castShadow=true;this.skin.receiveShadow=true;
  if(this.glow.p.length){this.glowMat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,toneMapped:false});this.luminous=this.mesh(this.glow,this.glowMat);this.luminous.name=this.label+'.lantern-fire';this.world.add(this.luminous);this.luminous.bind(skel,new T.Matrix4());}
  this.skin.userData={authoredSource:'Original recipe / vertices in rest space',joints:this.nodes.length,triangles:this.solid.p.length/9,weights:'real skinIndex/skinWeight per vertex'};
  return this;
 }
 dispose(){this.skin.geometry.dispose();this.mat.dispose();this.skin.skeleton.dispose();if(this.luminous){this.luminous.geometry.dispose();this.glowMat?.dispose()}}
}

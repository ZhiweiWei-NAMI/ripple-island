import {campaignWashShader,washShader,washUniforms} from './liveWash';
import {shoreDepth} from './shoreDepth';
import {seaLensShader} from './beaconOptics';
import * as T from 'three';
import {type Coast} from './coastLand';
import {sdf,hash2,rand,type Vec} from './paperGeometry';
import {SIGN_DATA,SIGN_W,SIGN_H} from './signAtlas';
export function paperMaps(){
 const N=64,rr=rand(91),he=new Float32Array(N*N),rough=new Uint8Array(N*N*4),norm=new Uint8Array(N*N*4);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){let i=y*N+x;he[i]=rr()*.26+.09*Math.sin(6.28*(x*3+y)/N)+.05*Math.sin(6.28*(y*3-x)/N);}
 // Short directional pulp threads; camera minifies them, rather than scintillating on motion.
 for(let j=0;j<210;j++){let x=Math.floor(rr()*N),y=Math.floor(rr()*N),len=2+Math.floor(rr()*7),a=rr()*3.14,h=(rr()-.5)*.35;for(let k=0;k<len;k++){let xx=(x+Math.round(Math.cos(a)*k)+N)%N,yy=(y+Math.round(Math.sin(a)*k)+N)%N;he[yy*N+xx]+=h;}}
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){let i=y*N+x,k=i*4,l=he[y*N+(x+N-1)%N]-he[y*N+(x+1)%N],m=he[((y+N-1)%N)*N+x]-he[((y+1)%N)*N+x],v=new T.Vector3(l,m,1).normalize();norm[k]=(v.x*.5+.5)*255;norm[k+1]=(v.y*.5+.5)*255;norm[k+2]=(v.z*.5+.5)*255;norm[k+3]=255;rough[k]=222;rough[k+1]=Math.max(143,Math.min(252,195+he[i]*96));rough[k+2]=226;rough[k+3]=255;}
 const make=(a:Uint8Array)=>{let t=new T.DataTexture(a,N,N,T.RGBAFormat);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t};return {normal:make(norm),rough:make(rough)};
}
export function bathymetry(model:Coast){const x0=-19,z0=-15,w=38,h=29,W=192,H=144,u=shoreDepth(model.hulls,x0,z0,w,h,W,H);
 let tex=new T.DataTexture(u,W,H,T.RedFormat,T.UnsignedByteType);tex.magFilter=tex.minFilter=T.LinearFilter;tex.unpackAlignment=1;tex.needsUpdate=true;
 return {tex,map:new T.Vector4(x0,z0,w,h)};
}
export function signMat(role:keyof typeof SIGN_DATA){let s=atob(SIGN_DATA[role]),a=new Uint8Array(SIGN_W*SIGN_H),i=0;for(let j=0;j<s.length;j+=2){let n=s.charCodeAt(j),v=s.charCodeAt(j+1);a.fill(v,i,i+n);i+=n;}const t=new T.DataTexture(a,SIGN_W,SIGN_H,T.RedFormat,T.UnsignedByteType);t.magFilter=t.minFilter=T.LinearFilter;t.unpackAlignment=1;t.needsUpdate=true;let mat=new T.ShaderMaterial({uniforms:{field:{value:t}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`varying vec2 vUv;uniform sampler2D field;void main(){float f=texture2D(field,vec2(vUv.x,1.-vUv.y)).r;float a=smoothstep(.49-fwidth(f)*.6,.51+fwidth(f)*.6,f);if(a<.025)discard;gl_FragColor=vec4(.91,.82,.62,a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,side:T.DoubleSide,transparent:true,depthWrite:false});return {mat,tex:t};}
export const noiseGL=`
float h2(vec2 a){vec3 p=fract(vec3(a.xyx)*vec3(.1031,.1030,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
float valueNoise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
`;
const vert=`uniform float time;uniform float isWet;uniform mat4 mirrorMatrix;varying vec3 vW;varying vec4 vMir;void main(){vec4 w=modelMatrix*vec4(position,1.);
 if(isWet<.5)w.y+=.021*sin(w.x*.94+w.z*.37+time*.77)+.013*sin(-w.x*.47+w.z*1.04-time*.62);
 vW=w.xyz;vMir=mirrorMatrix*w;gl_Position=projectionMatrix*viewMatrix*w;}`;
const shade=(wash:string,sweep=false)=>`
uniform float time,isWet,useMirror,approach;uniform sampler2D depthField,mirrorSurface;uniform vec4 depthMap;uniform vec4 pulses[4];uniform vec3 beacon;varying vec3 vW;varying vec4 vMir;
`+wash+noiseGL+(sweep?seaLensShader:'')+`
void main(){
 vec2 p=vW.xz,uv=(p-depthMap.xy)/depthMap.zw;float inMap=step(.001,uv.x)*step(.001,uv.y)*step(uv.x,.999)*step(uv.y,.999);
 float depth=mix(1.8,texture2D(depthField,clamp(uv,.002,.998)).r*1.8,inMap);
 float n=valueNoise(p*1.04+vec2(-.22,.09)*time),mf=valueNoise(p*3.5-vec2(.16,.1)*time);
 float ribbons=sin(p.x*2.1+p.y*2.87-time*1.16+(n-.5)*3.2);
 float ir=.0;for(int i=0;i<4;i++){vec4 e=pulses[i];float age=time-e.z;float d=length((p-e.xy)*vec2(.92,1.08));float ok=step(0.,age)*(1.-smoothstep(.22,1.4,age))*e.w;float w=d-age*1.95;ir+=ok*exp(-w*w*88.)*(.5+.5*sin(12.*d-time*4.));}
 vec2 distort=vec2((n-.5)*.014+sin(p.y*3.+time)*.0024,(mf-.5)*.012+ribbons*.0015+ir*.007);
 vec2 muv=clamp(vMir.xy/max(.001,vMir.w)+distort,vec2(.005),vec2(.995));vec3 mirror=texture2D(mirrorSurface,muv).rgb;
 vec3 deep=vec3(.019,.112,.164),blue=vec3(.047,.209,.281),near=vec3(.087,.321,.350);
 vec3 c=mix(deep,blue,.22+.48*n+.15*smoothstep(.68,.91,ribbons));c=mix(c,near,1.-smoothstep(.05,.82,depth));
 // Thin overlapping facets, not global white sine stripes. Band widths use the bed depth field.
 float tip=.13+.037*sin(p.y*3.1+p.x*.77+time*.92)+.095*n+.035*mf;
 float broken=smoothstep(.23,.52,n+mf*.22);float foam=(1.-smoothstep(tip-.025,tip+.029,depth))*(.48+.5*smoothstep(.24,.56,n*.7+mf*.4));
 float lip=(1.-smoothstep(.019,.045,abs(depth-tip-.077)))*broken;
 c=mix(c,mirror,mix(.0,.23,useMirror)*(1.-foam)*(.72+.23*n));
 c=mix(c,vec3(.54,.68,.64),foam*.93);c=mix(c,vec3(.76,.78,.68),lip*.58);
 float shard=smoothstep(.89,.96,ribbons)*smoothstep(.61,.73,mf)*smoothstep(.5,.91,n);c+=shard*vec3(.08,.12,.10);
 if(isWet>.5){
   vec3 base=mix(vec3(.068,.130,.152),vec3(.155,.211,.219),.35+.45*n);if(approach>.5)base=mix(vec3(.258,.412,.386),vec3(.415,.524,.439),.35+.45*n);
   float sliver=smoothstep(.83,.95,sin(p.y*6.1+p.x*1.34+n*2.9-time*.62))*smoothstep(.5,.78,n);
   // The low tier fits the same wet footprint, with a damp diffuse base and a view-dependent brushed shine.
   vec3 eye=normalize(cameraPosition-vW);float fres=pow(1.-max(0.,eye.y),1.7);
   c=mix(base,mirror,useMirror*(.20+.32*fres));c+=sliver*vec3(.042,.048,.039)+ir*vec3(.20,.27,.23);
 }else{
   // A physically placed lens contributes a restrained waterline shimmer, only near its plan projection.
   ${sweep?'c=sweptWater(c,p,ribbons,time);c+=ir*vec3(.17,.22,.16);':`float bdx=p.x-beacon.x;float bd=p.y-beacon.z;float gl=exp(-bdx*bdx*.83)*exp(-abs(bd-1.4)*1.10)*max(0.,ribbons)*.11;
   c+=gl*vec3(1.,.54,.17)+ir*vec3(.17,.22,.16);`}
 }
 gl_FragColor=vec4(liveWaterWash(c,vW,ribbons),1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
const frag=shade(washShader),expeditionFrag=shade(campaignWashShader,true);
export function waterMat(wet:boolean,approach:boolean,depth:T.DataTexture,map:T.Vector4,empty:T.Texture,beacon:Vec,campaign=false){return new T.ShaderMaterial({uniforms:{...washUniforms(),...(campaign?{beamFoot:{value:new T.Vector4(1e4,1e4,0,0)}}:{}),time:{value:0},isWet:{value:wet?1:0},approach:{value:approach?1:0},depthField:{value:depth},depthMap:{value:map},mirrorMatrix:{value:new T.Matrix4()},mirrorSurface:{value:empty},useMirror:{value:0},pulses:{value:Array.from({length:4},()=>new T.Vector4(200,200,-1e4,0))},beacon:{value:new T.Vector3(...beacon)}},vertexShader:vert,fragmentShader:campaign?expeditionFrag:frag,side:T.DoubleSide});}
export function mistMat(){return new T.ShaderMaterial({uniforms:{time:{value:0},pulses:{value:Array.from({length:4},()=>new T.Vector4(200,200,-1e4,0))}},vertexShader:`uniform float time;uniform vec4 pulses[4];varying vec2 vUv;varying float con;varying float seed;
 void main(){vUv=uv;vec4 anchor=modelMatrix*vec4(0.,0.,0.,1.);seed=fract(sin(anchor.x*21.17+anchor.z)*7464.1);
 vec4 w=modelMatrix*vec4(position,1.);float disperse=0.;vec2 push=vec2(0.);for(int i=0;i<4;i++){vec4 e=pulses[i];float age=time-e.z;float t=step(0.,age)*(1.-smoothstep(.36,1.35,age))*min(1.,age*5.)*e.w;vec2 d=w.xz-e.xy;float q=(1.-smoothstep(.33,2.6,length(d)))*t;disperse=max(disperse,q);push+=d/(length(d)+.1)*q*.54;}w.xz+=push;w.y+=disperse*(.12+.19*vUv.y);w.x+=.12*sin(.53*time+anchor.z*1.2)+.12*vUv.x*sin(vUv.y*1.6+.65*time+seed*8.);con=1.-disperse;gl_Position=projectionMatrix*viewMatrix*w;}`,
 fragmentShader:`varying vec2 vUv;varying float con;varying float seed;uniform float time;`+noiseGL+`void main(){vec2 p=vUv;float y=.50+.09*sin(p.x*7.+seed*5.+time*.23);float t=clamp(p.x,0.,1.);float env=pow(max(0.,sin(t*3.14159)),.7);float marks=mix(.07,.14,valueNoise(vec2(t*9.,seed*8.)));float d=abs(p.y-y)-env*marks;float aa=max(fwidth(d),.004);float a=(1.-smoothstep(-aa,aa,d))*.34*con*con;float n=valueNoise(p*vec2(17.,4.)+seed);a*=smoothstep(.12,.38,n+con*.22);if(a<.012)discard;vec3 c=mix(vec3(.53,.58,.49),vec3(.79,.77,.63),smoothstep(-.06,.07,p.y-y));gl_FragColor=vec4(c,a);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,transparent:true,depthTest:true,depthWrite:false,side:T.DoubleSide});}
export function simplifyWater(mat:T.ShaderMaterial,sweep=false){
 // Low tier never even samples a mirror or computes an idle four-pulse reflection distortion.
 mat.fragmentShader=(sweep?seaLensShader:'')+`varying vec3 vW;uniform float time,isWet;uniform sampler2D depthField;uniform vec4 depthMap;uniform vec4 pulses[4];void main(){vec2 p=vW.xz,q=clamp((p-depthMap.xy)/depthMap.zw,vec2(.002),vec2(.998));float d=texture2D(depthField,q).r*1.8;
 float s=sin(dot(p,vec2(1.81,2.71))-time*.82),v=sin(dot(p,vec2(.73,-1.01))+time*.48),t=.116+.043*s+.037*v;float foam=(1.-smoothstep(t-.021,t+.035,d))*(.62+.22*v);float rim=(1.-smoothstep(.011,.064,abs(d-t-.087)))*(.43+.23*s);
 vec3 c=mix(vec3(.024,.130,.183),vec3(.065,.236,.297),.41+.24*s+.13*v);c=mix(c,vec3(.53,.65,.59),foam);c=mix(c,vec3(.71,.73,.62),rim);if(isWet>.5){c=vec3(.131,.207,.208)+(.025+.023*s)*vec3(.8,1.,.88);}
 for(int i=0;i<4;i++){vec4 e=pulses[i];float age=time-e.z;if(e.w>0.&&age>0.&&age<1.3){float w=abs(length((p-e.xy)*vec2(.96,1.03))-age*1.88);c+=vec3(.17,.23,.18)*(1.-smoothstep(.022,.10,w))*(1.-age/1.3)*e.w;}}
 ${sweep?'if(isWet<.5)c=sweptWater(c,p,s,time);':''}
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`;mat.needsUpdate=true;return mat;
}

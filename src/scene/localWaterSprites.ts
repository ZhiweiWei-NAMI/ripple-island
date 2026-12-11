import * as T from 'three';
import {LOW_STAMP_RLE} from './lowStampAtlas.ts';
import {
  REFLECTION_LINEAR_LUMA_MAX,
  REFLECTION_LINEAR_LUMA_MIN,
  REFLECTION_MAX_OPACITY,
  resolveReflectionWeatherTint,
} from './reflection-weather-tint.ts';
const BASE=48,COLS=4,ROWS=2,W=BASE*COLS,H=BASE*ROWS,CAP=2304,QUAD=[0,1,2,0,2,3];
const DEFAULT_TINT=resolveReflectionWeatherTint({island:'morning-moss',region:'land',quality:'low'});
const TINT_GLSL=`
vec3 weatherTintSprite(vec3 col){
 vec3 tinted=mix(col,washTint.rgb,clamp(washTint.a,0.,.58));
 float luma=dot(tinted,vec3(.2126,.7152,.0722));
 if(luma<${REFLECTION_LINEAR_LUMA_MIN.toFixed(3)}){
  tinted+=vec3(${REFLECTION_LINEAR_LUMA_MIN.toFixed(3)}-luma)*mix(vec3(.75),washTint.rgb,.45);
 }else if(luma>${REFLECTION_LINEAR_LUMA_MAX.toFixed(3)}){
  tinted*=${REFLECTION_LINEAR_LUMA_MAX.toFixed(3)}/luma;
 }
 return clamp(tinted,vec3(.012),vec3(.72));
}`;
let stock:T.DataTexture|undefined;
function atlas(){if(stock)return stock;const raw=atob(LOW_STAMP_RLE),data=new Uint8Array(W*H*4);let n=0;for(let j=0;j<raw.length;){const tag=raw.charCodeAt(j++),count=tag&127;if(tag&128)n+=count*4;else for(let i=0;i<count*4;i++)data[n++]=raw.charCodeAt(j++);}if(n!==data.length)throw Error('Invalid local reflection atlas');stock=new T.DataTexture(data,W,H);stock.magFilter=T.LinearFilter;stock.minFilter=T.LinearFilter;stock.generateMipmaps=false;stock.needsUpdate=true;return stock;}
const landCache=new WeakMap<T.BufferGeometry,Float32Array>();
function getTris(g:T.BufferGeometry){let d=landCache.get(g);if(d)return d;const v=g.getAttribute('position'),ind=g.index,n=ind?.count??v.count;d=new Float32Array(n*3);for(let i=0;i<n;i++){const j=ind?ind.getX(i):i;d[3*i]=v.getX(j);d[3*i+1]=v.getY(j);d[3*i+2]=v.getZ(j);}if(n&&!g.boundingBox)g.computeBoundingBox();landCache.set(g,d);return d;}
function tile(hi:T.Vector4,ink:T.Vector4){if(hi.w<0)return 7;if(ink.w>.5)return 0;if(ink.x<.23&&ink.y>.27)return 1;if(ink.x>.39)return ink.y>.24?4:3;if(ink.x<.28&&ink.z>.24)return 5;return 2;}
/** One tight batch of real-surface-clipped triangles. No fullscreen samples or mirrored draw
 * in the cheap preset. Each of eight pre-feathered paper swatches is baked before packaging. */
export function createLocalWaterSprites(expedition=false){
 const pos=new Float32Array(CAP*3),uv=new Float32Array(CAP*2),opacity=new Float32Array(CAP),geo=new T.BufferGeometry(),pa=new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage),ua=new T.BufferAttribute(uv,2).setUsage(T.DynamicDrawUsage),oa=new T.BufferAttribute(opacity,1).setUsage(T.DynamicDrawUsage);if(expedition)geo.setAttribute('fade',oa);geo.setAttribute('position',pa);geo.setAttribute('uv',ua);geo.setDrawRange(0,0);
 const tintUniform=new T.Vector4(DEFAULT_TINT.ambientLinear[0],DEFAULT_TINT.ambientLinear[1],DEFAULT_TINT.ambientLinear[2],DEFAULT_TINT.blendWeight);
 const mat=new T.ShaderMaterial(expedition?{name:'one-local-soft-water-wash',uniforms:{atlas:{value:atlas()},clock:{value:0},washTint:{value:tintUniform}},vertexShader:'attribute float fade;varying vec2 q;varying vec2 waterXZ;varying float a;void main(){q=uv;a=fade;waterXZ=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform sampler2D atlas;uniform float clock;uniform vec4 washTint;varying vec2 q;varying vec2 waterXZ;varying float a;${TINT_GLSL}void main(){vec2 ripple=vec2(.0012,.0026)*sin(waterXZ.x*9.+waterXZ.y*5.+clock*2.1);vec4 c=texture2D(atlas,q+ripple);c.rgb=weatherTintSprite(c.rgb);c.a=min(c.a*a,${REFLECTION_MAX_OPACITY.toFixed(2)});if(c.a<.006)discard;gl_FragColor=c;
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,transparent:true,side:T.DoubleSide,depthTest:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}:{name:'one-local-soft-water-wash',uniforms:{atlas:{value:atlas()},washTint:{value:tintUniform}},vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform sampler2D atlas;uniform vec4 washTint;varying vec2 q;${TINT_GLSL}void main(){vec4 c=texture2D(atlas,q);c.rgb=weatherTintSprite(c.rgb);c.a=min(c.a,${REFLECTION_MAX_OPACITY.toFixed(2)});if(c.a<.006)discard;gl_FragColor=c;
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,transparent:true,side:T.DoubleSide,depthTest:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
 const mesh=new T.Mesh(geo,mat);mesh.name='local.current-reflections-only';mesh.frustumCulled=false;mesh.renderOrder=-2;mesh.visible=false;
 let n=0,ax=0,az=0,xx=0,xz=0,tx=0,tz=0,ww=0,hh=0,cx=0,cz=0,l=0,inkA=1,tileX=0,tileY=0;
 const ca=new Float64Array(24),cb=new Float64Array(24);
 function emit(x:number,z:number,y:number,u:number,v:number){if(n>=CAP)return;pos[n*3]=x;pos[n*3+1]=y;pos[n*3+2]=z;uv[2*n]=(tileX*BASE+1+u*(BASE-2))/W;uv[2*n+1]=(tileY*BASE+1+v*(BASE-2))/H;if(expedition)opacity[n]=inkA;n++;}
 function set(lo:T.Vector4,hi:T.Vector4,ink:T.Vector4,view:T.Vector2,y:number){
   ax=lo.x+(lo.y-y)*view.x;az=lo.z+(lo.y-y)*view.y;const bx=hi.x+(hi.y-y)*view.x,bz=hi.z+(hi.y-y)*view.y;tx=bx-ax;tz=bz-az;l=Math.hypot(tx,tz);if(l<.02){tx=0;tz=1;l=.02}else{tx/=l;tz/=l}xx=tz;xz=-tx;
   ww=lo.w*2.86;hh=l+2.3*lo.w;cx=(ax+bx)*.5;cz=(az+bz)*.5;if(expedition)inkA=Math.min(REFLECTION_MAX_OPACITY,Math.abs(hi.w)*.76);const h=tile(hi,ink);tileX=h%COLS;tileY=Math.floor(h/COLS);
 }
 function xyUV(a:Float64Array,i:number,x:number,z:number){x-=cx;z-=cz;a[i]=(x*xx+z*xz)/ww+.5;a[i+1]=(x*tx+z*tz)/hh+.5;}
 function poly(a:Float64Array,b:Float64Array,k:number,component:number,edge:number,sign:number){let j=0,px=a[(k-1)*2],pz=a[(k-1)*2+1],pd=((component?pz:px)-edge)*sign;for(let t=0;t<k;t++){const x=a[t*2],z=a[t*2+1],d=((component?z:x)-edge)*sign;if((d>=0)!==(pd>=0)){const f=pd/(pd-d);b[j++]=px+(x-px)*f;b[j++]=pz+(z-pz)*f;}if(d>=0){b[j++]=x;b[j++]=z}px=x;pz=z;pd=d;}return j/2;}
 function vertexUV(u:number,v:number,y:number){const px=(u-.5)*ww,py=(v-.5)*hh;emit(cx+px*xx+py*tx,cz+px*xz+py*tz,y+.0022,u,v);}
 function overWet(wet:T.ShaderMaterial,geometries:readonly T.BufferGeometry[]){const u=wet.uniforms;for(let i=0;i<u.washCount.value;i++){const lo=u.washLow.value[i],hi=u.washHigh.value[i],ink=u.washInk.value[i],view=u.washView.value;
  for(const geo of geometries){const d=getTris(geo);if(!d.length)continue;const b=geo.boundingBox!;set(lo,hi,ink,view,b.max.y);const ex=(Math.abs(xx)*ww+Math.abs(tx)*hh)*.5,ez=(Math.abs(xz)*ww+Math.abs(tz)*hh)*.5;if(cx+ex<b.min.x||cx-ex>b.max.x||cz+ez<b.min.z||cz-ez>b.max.z)continue;
   for(let j=0;j<d.length;j+=9){const y=d[j+1];if(y!==b.max.y)set(lo,hi,ink,view,y);xyUV(ca,0,d[j],d[j+2]);xyUV(ca,2,d[j+3],d[j+5]);xyUV(ca,4,d[j+6],d[j+8]);let k=3;k=poly(ca,cb,k,0,0,1);if(k<3)continue;k=poly(cb,ca,k,0,1,-1);if(k<3)continue;k=poly(ca,cb,k,1,0,1);if(k<3)continue;k=poly(cb,ca,k,1,1,-1);if(k<3)continue;for(let z=1;z<k-1;z++){vertexUV(ca[0],ca[1],y);vertexUV(ca[z*2],ca[z*2+1],y);vertexUV(ca[(z+1)*2],ca[(z+1)*2+1],y);}}
  }}}
 const wave=(x:number,z:number,t:number)=>.021*Math.sin(x*.94+z*.37+t*.77)+.013*Math.sin(-x*.47+z*1.04-t*.62);
 function seaY(m:T.Mesh,px:number,pz:number,t:number){const pars=(m.geometry as T.PlaneGeometry).parameters;if(!pars)return m.position.y;const dx=pars.width/pars.widthSegments,dz=pars.height/pars.heightSegments,gx=(px-m.position.x+pars.width/2)/dx,gz=(pz-m.position.z+pars.height/2)/dz,j=Math.floor(gx),k=Math.floor(gz),a=gx-j,b=gz-k,x0=m.position.x-pars.width/2+j*dx,z0=m.position.z-pars.height/2+k*dz;
 return m.position.y+(a+b<=1?(1-a-b)*wave(x0,z0,t)+a*wave(x0+dx,z0,t)+b*wave(x0,z0+dz,t):(a+b-1)*wave(x0+dx,z0+dz,t)+(1-b)*wave(x0+dx,z0,t)+(1-a)*wave(x0,z0+dz,t));}
 function overSea(sea:T.ShaderMaterial,plane:T.Mesh|null,t:number){if(!plane)return;const u=sea.uniforms;for(let i=0;i<u.washCount.value;i++){set(u.washLow.value[i],u.washHigh.value[i],u.washInk.value[i],u.washView.value,plane.position.y);for(const idx of QUAD){const du=idx===1||idx===2?1:0,dv=idx>=2?1:0,px=(du-.5)*ww,py=(dv-.5)*hh,x=cx+px*xx+py*tx,z=cz+px*xz+py*tz;emit(x,z,seaY(plane,x,z,t)+.0022,du,dv)}}}
 return{mesh,dispose(){geo.dispose();mat.dispose()},update(sea:T.ShaderMaterial,wet:T.ShaderMaterial,planes:readonly T.BufferGeometry[],ocean:T.Mesh|null,time:number){if(expedition)mat.uniforms.clock.value=time;if(sea.uniforms.washTint?.value)(mat.uniforms.washTint.value as T.Vector4).copy(sea.uniforms.washTint.value as T.Vector4);n=0;overWet(wet,planes);overSea(sea,ocean,time);mesh.visible=n>0;geo.setDrawRange(0,n);if(n){pa.clearUpdateRanges();pa.addUpdateRange(0,n*3);pa.needsUpdate=true;ua.clearUpdateRanges();ua.addUpdateRange(0,n*2);ua.needsUpdate=true;if(expedition){oa.clearUpdateRanges();oa.addUpdateRange(0,n);oa.needsUpdate=true;}}}};
}

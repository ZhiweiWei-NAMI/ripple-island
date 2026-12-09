import * as T from 'three';import {Paper,type Vec} from './paperGeometry';import type {Flag} from './coastLand';
export function flagsMesh(flags:Flag[]){let b=new Paper(),w:number[]=[];for(const f of flags){let pal=f.role==='red'?['#a95147','#bb6e56','#d9a07d']:f.role==='cream'?['#d4c6a1','#e5d3ab','#b7ac91']:['#ad8554','#c79f64','#d8bb84'],h=f.drop,l=f.length,a=f.angle??.06;let xy=(t:number,v:number):Vec=>[f.at[0]+Math.cos(a)*l*t,f.at[1]-h*(v*(1-.60*t)+.27*t+.30*Math.sin(t*3.15)),f.at[2]+Math.sin(a)*t*l+.048*Math.sin(t*7)*v];for(let k=0;k<8;k++){let t=k/8,u=(k+1)/8,vb=k===7?.40:1;let p=xy(t,0),q=xy(u,0),r=xy(u,vb),s=xy(t,1);b.tri(p,q,r,pal[k%4===2?1:0]);w.push(t,u,u);b.tri(p,r,s,pal[k%4===2?0:1]);w.push(t,u,t);if(k===2||k===3){let i=xy(t,.82),j=xy(u,.82);i[2]+=.004;j[2]+=.004;r[2]+=.004;s[2]+=.004;b.quad(i,j,r,s,pal[2]);w.push(t,u,u,t,u,t);}}}let geo=b.geom();geo.setAttribute('flex',new T.Float32BufferAttribute(w,1));return geo}

export function breezeMaterial(mat:T.MeshStandardMaterial|T.MeshLambertMaterial,clock:{value:number},flag:boolean){
 mat.onBeforeCompile=(shader)=>{shader.uniforms.sceneWindTime=clock;shader.vertexShader=(flag?'#define FLYING_CLOTH\n':'')+'attribute float flex; uniform float sceneWindTime;\n'+shader.vertexShader;shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',`
 #include <begin_vertex>
 float ph=sceneWindTime*2.9+position.x*2.7+position.z*1.18;
 #ifdef FLYING_CLOTH
 transformed.z+=(sin(ph-5.*flex)*.073+.023*sin(2.4*ph))*flex;transformed.y+=.046*cos(ph*1.12-4.*flex)*flex;transformed.x+=.015*cos(ph*1.45)*flex;
 #else
 transformed.x+=flex*.044*(.24+sin(ph*.76));transformed.z+=flex*.025*cos(ph*.61);
 #endif
 `);};mat.customProgramCacheKey=()=>flag?'wind-flag-02':'wind-oats-02';}

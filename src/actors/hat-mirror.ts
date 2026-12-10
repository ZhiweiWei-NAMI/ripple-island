import * as T from "three";
import type { CourierEquipment } from "./wearables";

type Ticket={canvas:HTMLCanvasElement;hat:number;side:boolean;width:number;height:number};
let next:Ticket|null=null;
/** The backpack requests one exposure when selection, view or size changes.
 * No render target, second WebGL context, timer, or idle preview scene. */
export function requestHatMirror(canvas:HTMLCanvasElement,hat:number,side:boolean){
 const width=canvas.clientWidth,height=canvas.clientHeight;
 if(width>1&&height>1)next={canvas,hat,side,width,height};
}
export function dismissHatMirror(canvas:HTMLCanvasElement){if(next?.canvas===canvas)next=null;}

/** One small photograph between gameplay frames. Mirrors the LIVE skin, bones
 * and currently worn kit. Draw proxies borrow GPU resources and have no joint
 * children; the live rig is neither cloned, reparented nor temporarily changed.
 * The one candidate hat is borrowed at its production bone-space transform. */
export function paintHatMirror(gl:T.WebGLRenderer,hero:T.Group,gear:CourierEquipment){
 const shot=next;if(!shot||gl.getRenderTarget())return;
 next=null;
 const {canvas,hat,side,width,height}=shot, socket=hero.getObjectByName("moss.hero.gear.hat");
 if(!canvas.isConnected||!socket)return;
 const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)return;
 const source=gl.domElement, ratio=gl.getPixelRatio();
 const ss=Math.min(1.65,source.width/width,source.height/height,420/Math.max(width,height));
 const w=Math.max(1,Math.floor(width*ss)),h=Math.max(1,Math.floor(height*ss));
 const view=new T.Scene();view.name="paper-hat-fitting";view.background=new T.Color("#d8e8cf");
 const current=gear.fittingHat(hat);
 hero.updateWorldMatrix(true,true);
 const draw=(m:T.Mesh)=>{
   // In particular SkinnedMesh.copy shares its *actual* source skeleton and bind
   // matrices. Nothing in this temporary scene owns the geometry or material.
   const part=m.clone(false);part.visible=true;part.matrix.copy(m.matrixWorld);
   part.matrixAutoUpdate=false;part.frustumCulled=false;part.castShadow=false;part.receiveShadow=false;
   view.add(part);
 };
 hero.traverseVisible(o=>{const m=o as T.Mesh;if(m.isMesh&&m.parent!==socket)draw(m);});
 if(current)draw(current);
 const center=socket.localToWorld(new T.Vector3(0,-.15,0)),rotation=socket.getWorldQuaternion(new T.Quaternion());
 const scale=socket.getWorldScale(new T.Vector3()).y, aspect=w/h,half=Math.max(.80,.56/aspect)*scale;
 const cam=new T.OrthographicCamera(-half*aspect,half*aspect,half,-half,.01,14);
 const theta=side?1.33:.10, offset=new T.Vector3(Math.sin(theta)*3.8,.56,Math.cos(theta)*3.8);
 cam.position.copy(center).add(offset.applyQuaternion(rotation));
 cam.up.set(0,1,0).applyQuaternion(rotation);cam.lookAt(center);cam.updateMatrixWorld();
 view.add(new T.HemisphereLight("#fffae8","#d9d8b4",1.65));
 const key=new T.DirectionalLight("#fff1da",2.1);
 key.position.copy(center).add(new T.Vector3(-2.6,4.2,3.3).applyQuaternion(rotation));
 key.target.position.copy(center);view.add(key,key.target);
 // Render into a bounded scissor of the EXISTING GL canvas. Copy before R3F
 // draws its ordinary world frame, restoring all renderer state even on loss.
 const vp=gl.getViewport(new T.Vector4()),sc=gl.getScissor(new T.Vector4());
 const test=gl.getScissorTest(),shadow=gl.shadowMap.enabled,clear=gl.autoClear;
 try{
   gl.shadowMap.enabled=false;gl.autoClear=true;gl.setScissorTest(true);
   gl.setViewport(0,0,w/ratio,h/ratio);gl.setScissor(0,0,w/ratio,h/ratio);
   gl.render(view,cam);
   if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;
   ctx.drawImage(source,0,source.height-h,w,h,0,0,w,h);
 }finally{
   gl.setViewport(vp);gl.setScissor(sc);gl.setScissorTest(test);
   gl.shadowMap.enabled=shadow;gl.autoClear=clear;view.clear();
 }
}

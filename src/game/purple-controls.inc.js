/* Moon control semantics; same four physical buttons. Space is attack alias. */
function slide(e){
 const x=e.clientX-joyX,y=e.clientY-joyY,l=Math.hypot(x,y),s=Math.min(1,l/joyDrive),mag=s<=.09?0:Math.pow((s-.09)/.91,.87);
 joy.x=l?x/l*mag:0;joy.y=l?y/l*mag:0;$('knob').style.transform='translate('+(l?x/l*s*joyTravel:0)+'px,'+(l?y/l*s*joyTravel:0)+'px)';
}
cv.addEventListener('pointerdown',e=>{
 if(mode!=='play'||tid.has('move')||e.clientX>=innerWidth*.46)return;
 e.preventDefault();warm();tid.set('move',e.pointerId);
 const a=$('joy'),r=a.getBoundingClientRect(),cx=r.left+r.width*.5,cy=r.top+r.height*.5;
 joyTravel=r.width*.30;joyDrive=clamp(joyTravel,19,37);
 if(Math.hypot(e.clientX-cx,e.clientY-cy)<r.width*.57){joyX=cx;joyY=cy}
 else{const h=$('hud').getBoundingClientRect();joyX=e.clientX;joyY=e.clientY;
   a.style.left=(joyX-h.left)+'px';a.style.top=(joyY-h.top)+'px';a.style.bottom='auto';a.style.transform='translate(-50%,-50%)';}
 try{cv.setPointerCapture(e.pointerId)}catch(err){}slide(e);
});
cv.addEventListener('pointermove',e=>{if(tid.get('move')===e.pointerId){e.preventDefault();slide(e)}});
for(const v of ['pointerup','pointercancel','lostpointercapture'])cv.addEventListener(v,e=>{
 if(tid.get('move')===e.pointerId){tid.delete('move');joy.x=joy.y=0;const a=$('joy');
 a.style.left=a.style.top=a.style.bottom=a.style.transform='';$('knob').style.transform=''}
});
for(const [id,k] of [['atk','attack'],['roll','dash'],['use','act'],['guard','guard']]){
 const b=$(id);
 b.addEventListener('pointerdown',e=>{if(mode!=='play')return;e.preventDefault();e.stopPropagation();warm();
  tid.set(k,e.pointerId);edge[k]=true;b.classList.add('on');try{b.setPointerCapture(e.pointerId)}catch(err){}});
 for(const z of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(z,e=>{
  if(tid.get(k)===e.pointerId){tid.delete(k);b.classList.remove('on')}});
 b.addEventListener('click',e=>{if(mode==='play'&&!e.detail)edge[k]=true});
}
const commands={KeyJ:'attack',Space:'attack',KeyK:'dash',ShiftLeft:'dash',ShiftRight:'dash',KeyL:'guard',KeyE:'act',KeyH:'tea'};
addEventListener('keydown',e=>{
 if(e.code==='Escape'&&!e.repeat){if(mode==='play')pause();else if(mode==='pause'||mode==='chart')resume();return}
 if(mode!=='play')return;
 if(!(/^Arrow|^Key[WASD]$/.test(e.code)||commands[e.code]))return;
 e.preventDefault();keys.add(e.code);if(commands[e.code]&&!e.repeat){warm();edge[commands[e.code]]=true}
});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',clearInput);addEventListener('pagehide',()=>{if(mode!=='title')game.persist()});
D.addEventListener('visibilitychange',()=>{if(D.hidden){clearInput();if(mode==='play')pause()}});
function sample(){
 const use=(a,b)=>+(keys.has(a)||keys.has(b));
 const x=tid.has('move')?joy.x:use('KeyD','ArrowRight')-use('KeyA','ArrowLeft');
 const y=tid.has('move')?joy.y:use('KeyS','ArrowDown')-use('KeyW','ArrowUp');
 const z={x,y,attack:!!edge.attack||tid.has('attack')||(keys.has('KeyJ')||keys.has('Space')),dash:!!edge.dash,act:!!edge.act&&!!current.focus,guard:!!edge.guard||keys.has('KeyL')||tid.has('guard'),guardEdge:!!edge.guard,tea:!!edge.tea||!!edge.act&&!current.focus};
 for(const k of Object.keys(edge))delete edge[k];return z;
}

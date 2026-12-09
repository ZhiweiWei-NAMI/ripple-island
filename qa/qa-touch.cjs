const assert=require('node:assert/strict');
async function controls(page, canvas){
 const s=await page.context().newCDPSession(page);let pts=[];
 const point=(id,x,y)=>({id,x,y,radiusX:3,radiusY:3,force:1});
 async function change(type){
  await s.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
 }
 const px=(r,f)=>Math.round(r.x+r.width*f), py=(r,f)=>Math.round(r.y+r.height*f);
 const cv=await canvas.boundingBox();assert(cv);
 return {
  cv,
  async down(id,fx,fy){assert(!pts.some(p=>p.id===id));pts.push(point(id,px(cv,fx),py(cv,fy)));await change('touchStart')},
  async move(id,fx,fy){assert(pts.some(p=>p.id===id));pts=pts.map(p=>p.id===id?point(id,px(cv,fx),py(cv,fy)):p);await change('touchMove')},
  async up(id){assert(pts.some(p=>p.id===id));pts=pts.filter(p=>p.id!==id);await change('touchEnd')},
  async cancel(){pts=[];await change('touchCancel')},
  async tap(id,x,y){await this.down(id,x,y);await this.up(id)},
  get active(){return pts.length}
 };
}
module.exports=controls;

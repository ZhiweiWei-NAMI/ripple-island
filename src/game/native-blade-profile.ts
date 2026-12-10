/** Physical folded-paper blade (without the hilt, guard, pin or trinkets).
 * A027 replaces it; items 0, 1, 2, 4 and 5 keep its two bound leaves and only change pigment.
 * These are the original triangles and side strips in grip-relative bind units, not an enclosing solid.
 * Both leaves have identity relative rotation and full ordinary longitudinal stretch at ages 6..11. */
type P=[number,number,number];
export const NATIVE_ROOT:P=[-.326,.801,.127],NATIVE_FOLD:P=[.017,.010,.718],NATIVE_TIP:P=[.058,.018,1.498];
export const COURIER_SCALE=.788;
type Bone='blade'|'bladeLeaf';type Face={bone:Bone;paint:string;xyz:[P,P,P]};
const add=(a:P,b:P):P=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const faces:Face[]=[];
const tri=(bone:Bone,paint:string,a:P,b:P,c:P)=>{faces.push({bone,paint,xyz:[a,b,c]})};
const quad=(bone:Bone,paint:string,a:P,b:P,c:P,d:P)=>{tri(bone,paint,a,b,c);tri(bone,paint,a,c,d);};
const base:P=[0,0,.100],mid:P=[.011,.003,.432],point:P=[.018,.009,.748],hinge=NATIVE_FOLD,foldMid=add(hinge,[.016,.012,.374]);
const off=(p:P,x:number,y:number,z=0)=>add(p,[x,y,z]);
function top(bone:Bone,a:P,m:P,e:P,l:P,r:P,ridge:P,lm:P,rm:P,mridge:P,palette:string[]){
 quad(bone,palette[0],add(a,l),add(m,lm),add(m,mridge),add(a,ridge));
 quad(bone,palette[1],add(a,ridge),add(m,mridge),add(m,rm),add(a,r));
 tri(bone,palette[2],add(m,lm),e,add(m,mridge));tri(bone,palette[3],add(m,mridge),e,add(m,rm));
}
top('blade',base,mid,point,[-.053,0,0],[.052,0,0],[0,.024,0],[-.046,0,0],[.046,0,0],[0,.021,0],['#c0d9c3','#fff0c8','#d2e7da','#fff3d3']);
top('bladeLeaf',hinge,foldMid,NATIVE_TIP,[-.047,.005,-.025],[.052,.004,-.025],[0,.021,-.025],[-.042,0,0],[.046,0,0],[0,.013,0],['#d1dfc5','#ffedbf','#d0e7d9','#fff2d4']);
function sides(b:Bone,col:string,a:P,m:P,w:number,v:number){for(const s of [-1,1]){
 const p=off(a,s*w,0),q=off(m,s*v,0);quad(b,col,p,q,off(q,0,-.012),off(p,0,-.012));}}
sides('blade','#a49972',base,mid,.053,.046);sides('blade','#c1b496',mid,point,.046,.001);
sides('bladeLeaf','#a99e76',hinge,foldMid,.047,.042);sides('bladeLeaf','#baaf8c',foldMid,NATIVE_TIP,.042,.001);
export const NATIVE_BLADE:readonly Face[]=faces;

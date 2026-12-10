import { MAPLE_DECK as d, MAPLE_LITTER, MAPLE_PAPER, MAPLE_FOLD, MAPLE_VEIN } from "../islands/world-data/maple-footbridge.ts";
import { Paper, box, drum, type Vec } from "./paperGeometry.ts";

// An actual folded, five-lobed maple cutout, used for fallen sheets and lifted scraps.
export function mapleLeaf(b:Paper,x:number,y:number,z:number,r:number,a:number,face:string,fold:string,vein:string) {
  const c=Math.cos(a),s=Math.sin(a);
  const p=(u:number,v:number,h=0):Vec=>[x+r*(c*u-s*v),y+h*r,z+r*(s*u+c*v)];
  const outline=[[-.11,.55],[-.66,.56],[-.54,.32],[-.99,-.04],[-.59,-.10],[-.80,-.58],[-.27,-.36],[-.06,-1.0],[.20,-.40],[.61,-.78],[.54,-.22],[.94,-.29],[.77,.11],[.94,.22],[.28,.50],[.13,.48]] as const;
  const mid=p(.01,.18,.13);
  for(let i=0;i<outline.length;i++){const u=outline[i],v=outline[(i+1)%outline.length];b.tri(mid,p(v[0],v[1]),p(u[0],u[1]),i<8?face:fold);}
  b.tri(p(-.040,.70,.064),p(.014,-.83,.075),p(.054,.56,.116),vein);
  b.tri(p(-.045,.47,.042),p(.11,.48,.052),p(.17,1.04,.024),vein);
}
export function makeMapleBridge(b:Paper){
  const x=(d.minX+d.maxX)/2,z=(d.minZ+d.maxZ)/2, w=d.maxX-d.minX, len=d.maxZ-d.minZ,y=d.y;
  // The tiny face separation is a paper/ink layer, never a collider gap.
  box(b,x,y+.0005,z,w,.0035,len,"#805545","#805545");
  const colors=["#d59768","#e2af7b","#cd895d","#dca270","#e7b786"];
  const n=11,pitch=len/n;
  for(let i=0;i<n;i++){
    const zz=d.minZ+(i+.5)*pitch,top=colors[(i*3+1)%5];
    box(b,x,y+.004,zz,w-.045,.004,pitch-.015,"#9c674d",top);
    // Dark join and tiny uneven end-grain marks: broad pale boards read apart
    // from the narrow grey-brown timber planks at the distant mooring.
    for(const side of [-1,1]){
      const xx=x+side*(w*.5-.105);
      b.tri([xx,y+.009,zz-.028],[xx-side*.15,y+.009,zz-.013],[xx,y+.009,zz-.009],"#b07857");
    }
  }
  for (const side of [-1,1]) {
    const xx=x+side*(w*.5-.026);
    box(b,xx,y+.008,z,.055,.020,len+.02,"#9f4d3e","#cb6948");
    for(const end of [-1,1]) {
      // Flush ochre corner bindings, no invisible upright on the open turn.
      box(b,xx,y+.029,z+end*(len*.5-.09),.076,.009,.105,"#a86c42","#f0c886");
    }
  }
  const q=d.cheek;
  box(b,q.x,y,q.z,q.w,q.h,q.d,"#a64438","#d6764c");
  box(b,q.x,y+q.h-.035,q.z,q.w+.024,.035,q.d+.035,"#934334","#e99859");
  // Folded gold wave/diamond inlay on the true solid shoulder, not an invisible rail.
  for(const at of [-.56,0,.56]) {
    const xx=q.x+q.w/2+.001,zz=q.z+at;
    b.quad([xx,.31,zz-.105],[xx,.383,zz],[xx,.31,zz+.105],[xx,.246,zz],"#f2c584");
    b.tri([xx+.001,.31,zz-.044],[xx+.001,.347,zz],[xx+.001,.31,zz+.049],"#bb583b");
  }
  for(const end of [-1,1]){const zz=q.z+end*(q.d/2-.075);
    box(b,q.x,y+.018,zz,q.w+.021,q.h-.04,.09,"#8a4639","#d28755");
    box(b,q.x,y+q.h-.029,zz,q.w+.030,.038,.105,"#b77847","#edbf79");}
  // Rivets and terminal leaf print form a clear start/end to the span.
  for(const end of [-1,1])for(const side of [-1,1])
    drum(b,x+side*.57,z+end*1.37,[y+.009,y+.014],[.025,.022],[["#ad764b"]],6);
  for(const l of MAPLE_LITTER)mapleLeaf(b,l.x,y+.012,l.z,l.r,l.spin,MAPLE_PAPER[l.ink],MAPLE_FOLD[l.ink],MAPLE_VEIN[l.ink]);
}

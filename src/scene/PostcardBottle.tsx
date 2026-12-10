import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as T from "three";
import type { Runtime } from "../game/contract";
import {presentPostcardBounds,forgetPostcardBounds} from "../presentation/projection";
import { Paper, beam, box, drum, type Vec } from "./paperGeometry";

const color = { ink:"#3e514b", cedar:"#916c50", pale:"#d7ad7c", rope:"#d0ae73", cream:"#fff1c6", sea:"#498f8a", edge:"#81b9a9", coral:"#c56950" };
const fac=8,angle=Math.PI/8, X=-.19;
function loop(b:Paper,y:number,r:number,gauge:number,shade:string) {
  for(let i=0;i<fac;i++){
    const a=angle+i*Math.PI*2/fac,c=angle+(i+1)*Math.PI*2/fac;
    beam(b,[X+Math.cos(a)*r,y,Math.sin(a)*r*.84],[X+Math.cos(c)*r,y,Math.sin(c)*r*.84],gauge,gauge,shade,shade,4);
  }
}
function makeParts() {
  const stand=new Paper(),glass=new Paper(),clearEdge=new Paper(),cork=new Paper(),roll=new Paper(),card=new Paper(),flag=new Paper();
  // Low quayside rack. The two brackets support the bottle and the opened card.
  for(const x of [-.42,.37])for(const z of [-.16,.16])beam(stand,[x,.018,z],[x,.285,z],.037,.029,"#765e49","#5b5748",5);
  for(let k=0;k<3;k++)box(stand,-.016,.26,-.15+k*.15,1.02,.067,.137,k%2?"#a17b59":"#956e51",k%2?"#d0aa7b":"#c49d70");
  box(stand,-.18,.328,0,.57,.050,.39,"#75624d","#b18e65");
  for(const i of [-1,1])beam(stand,[X+i*.25,.33,.005],[X+i*.218,.52,-.01],.042,.035,"#b18c61","#826549",5);
  beam(stand,[.38,.31,-.11],[.47,.78,-.17],.026,.023,"#ae875e","#736451",5);
  beam(stand,[.32,.59,-.10],[.55,.59,-.10],.023,.023,"#d6b181","#957351",5);
  // Sea glass, modelled as a thick-lipped eight-sided flask, not a flat icon.
  const ys=[.362,.39,.49,.704,.826,.886,.958,1.022],rs=[.148,.207,.243,.253,.207,.103,.10,.122];
  const ring=(j:number)=>Array.from({length:fac},(_,i):Vec=>{const a=angle+i*2*Math.PI/fac;return[X+rs[j]*Math.cos(a),ys[j],rs[j]*.84*Math.sin(a)]});
  const palette=["#9fd3b9","#7db7a3","#8dceb8","#65aaa4","#599b97","#7cb4a6","#7dbbae","#a9d7be"];
  for(let j=1;j<ys.length;j++){const p=ring(j-1),q=ring(j);for(let i=0;i<fac;i++){const k=(i+1)%fac;glass.quad(p[k],p[i],q[i],q[k],palette[i]);}}
  loop(clearEdge,.39,.20,.011,"#5d9690");loop(clearEdge,.971,.102,.011,"#467c78");loop(clearEdge,1.021,.120,.016,"#98d3bb");
  // Front-left glints use real, separated faces; leave a clear window for the scroll.
  beam(clearEdge,[X-.15,.50,.155],[X-.17,.67,.153],.012,.013,"#d4e5cb","#b3d5c1",4);
  beam(clearEdge,[X-.17,.70,.153],[X-.12,.80,.145],.011,.006,"#d4e5cb","#b3d5c1",4);
  drum(cork,0,0,[-.008,.025,.099,.118],[.087,.106,.104,.09],[["#8b6648","#aa7751"],["#c69965","#ad8259"],["#d2ac77"]],7,.27);
  drum(cork,0,0,[.025,.045],[.111,.110],[["#bd6250","#a65649"]],7,.27);
  // A folded ochre tag hangs from the red fastening, clearly distinct from the note.
  cork.quad([.065,.042,.071],[.14,.018,.075],[.13,-.06,.085],[.071,-.045,.078],"#d28b5c");
  drum(roll,0,0,[-.13,-.092,.115,.14],[.058,.060,.059,.052],[["#efdbaa","#d9bc85"],["#fff2c3","#e7d19a"],["#f5e2b2"]],7,.15);
  drum(roll,0,0,[-.037,-.016],[.064,.064],[["#bc7055"]],8,.061);
  // One cream postcard, not a UI billboard. Bare edge, fold, stamp and two address strokes.
  const v=(x:number,y:number,d=.0):Vec=>[x,y,d]; const q=(x:number,y:number,w:number,h:number,z:number,c:string)=>card.quad(v(x,y,z),v(x+w,y,z),v(x+w,y+h,z),v(x,y+h,z),c);
  card.quad(v(-.321,-.184,-.006),v(.326,-.178,-.006),v(.328,.174,-.006),v(-.317,.188,-.006),"#aa895e");
  card.quad(v(-.314,-.17),v(.312,-.167),v(.314,.17),v(-.311,.183),color.cream);
  q(-.246,-.12,.062,.018,.005,"#74a8a1");q(-.163,-.121,.060,.018,.005,"#bd7962");q(-.082,-.122,.064,.018,.005,"#74a8a1");q(.001,-.123,.061,.018,.005,"#bd7962");
  q(-.226,.033,.194,.016,.006,"#9d9e82");q(-.226,-.014,.137,.014,.006,"#adab8e");q(.084,.024,.005,.103,.005,"#d7c99f");
  q(.169,.056,.09,.083,.005,"#6a9a90");card.tri(v(.175,.063,.009),v(.21,.12,.009),v(.251,.062,.009),"#eee3b0");
  // Once the real journal command sends the card this small outgoing flag is raised; the sheet is gone.
  beam(flag,[0,0,0],[0,.263,0],.011,.010,"#75614d","#75614d",4);
  flag.quad([0,.218,.002],[.16,.188,.012],[.13,.121,.017],[0,.147,.002],"#cf7257");
  const result={stand:stand.geom(),clear:glass.geom(),rim:clearEdge.geom(),cork:cork.geom(),roll:roll.geom(),card:card.geom(),flag:flag.geom()};
  Object.values(result).forEach(g=>g.computeBoundingBox());return result;
}
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const smooth=(x:number)=>{const t=clamp(x);return t*t*(3-2*t)};

export function PostcardBottle({runtime,x,y,z}:{runtime:Runtime;x:number;y:number;z:number}) {
  const bits=useMemo(makeParts,[]);const mats=useMemo(()=>({
    solid:new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),
    glass:new T.MeshLambertMaterial({vertexColors:true,side:T.FrontSide,transparent:true,opacity:.52,depthWrite:false}),
  }),[]);
  useEffect(()=>()=>{Object.values(bits).forEach(g=>g.dispose());Object.values(mats).forEach(m=>m.dispose())},[bits,mats]);
  const cork=useRef<T.Mesh>(null),roll=useRef<T.Mesh>(null),sheet=useRef<T.Mesh>(null),flag=useRef<T.Mesh>(null);
  const holder=useRef<T.Group>(null);
  const sight=useMemo(()=>({all:new T.Box3(),part:new T.Box3(),box:[{minX:0,minY:0,minZ:0,maxX:0,maxY:0,maxZ:0}],epoch:-1,level:-10}),[]);
  useEffect(()=>()=>forgetPostcardBounds(runtime.state,sight.box),[runtime,sight]);
  const seen=useRef({epoch:-1,target:-1,from:0,level:0,start:0});
  useFrame(()=>{const s=runtime.state,j=s.journey;if(!j || !cork.current||!roll.current||!sheet.current||!flag.current)return;
    // Light alone never opens it. Neither a nearby hero, an E key nor a decorative clock can send the card.
    const target=j.ending==="postcard"&&j.flags.includes("postcard-sent")?2:
      j.ending==="lit"&&j.flags.includes("postcard-open")?1:0;const d=seen.current;
    if(d.epoch!==s.epoch||d.target<0){d.target=target;d.from=target;d.level=target;d.epoch=s.epoch;d.start=s.tick}
    if(d.target!==target){d.from=d.level;d.target=target;d.start=s.tick}
    d.level=d.from+(target-d.from)*smooth((s.tick-d.start)/(target===1?30:23));
    const a=clamp(d.level),sent=clamp(d.level-1),uncork=smooth(a/.52);
    cork.current.position.set(X-.30*uncork,1.017-.65*uncork+.16*Math.sin(uncork*Math.PI),.11*uncork);
    cork.current.rotation.z=.98*uncork;
    const rise=smooth((a-.08)/.50);roll.current.visible=a<.69;roll.current.position.set(X+.12*rise,.635+.53*rise,.011);
    roll.current.rotation.z=.21-.23*rise;roll.current.scale.setScalar(1-.66*smooth((a-.50)/.20));
    const unfold=smooth((a-.40)/.60),sink=smooth(sent/.78);
    sheet.current.visible=a>.40&&sent<.78;sheet.current.position.set(X+.10+.578*unfold,.99+.23*Math.sin(Math.PI*unfold)-.22*unfold-.29*sink,.025+.09*unfold);
    sheet.current.rotation.set(-.36-.55*sink,-.04,.10-.14*unfold);
    sheet.current.scale.set(-(.16+.84*unfold)*(1-.65*sink),.32+.68*unfold,.8);
    flag.current.visible=sent>.10;flag.current.scale.y=smooth((sent-.10)/.70);
    if(holder.current && j.region==="land"&&j.island==="lighthouse-center"&&s.context?.id==="postcard"){
      if(sight.epoch!==s.epoch||sight.level!==d.level){
        holder.current.updateWorldMatrix(true,true);sight.all.makeEmpty();
        for(const part of holder.current.children){const n=part as T.Mesh<T.BufferGeometry>;
          if(n.isMesh&&n.visible&&n.geometry.boundingBox)sight.all.union(sight.part.copy(n.geometry.boundingBox).applyMatrix4(n.matrixWorld));}
        const {min,max}=sight.all,b=sight.box[0];
        b.minX=min.x;b.minY=min.y;b.minZ=min.z;b.maxX=max.x;b.maxY=max.y;b.maxZ=max.z;
        sight.epoch=s.epoch;sight.level=d.level;
      }
      presentPostcardBounds(s,sight.box);
    }
  },-92); // This is the same frame in which the actual camera projects other protected site bodies.
  return <group ref={holder} name="echo-post.mooring-rack" position={[x,y,z-.14]} scale={[-1,1,1]} dispose={null}>
    <mesh name="echo-post.driftwood" geometry={bits.stand} material={mats.solid} castShadow receiveShadow/>
    <mesh name="echo-post.flask" geometry={bits.clear} material={mats.glass} renderOrder={2}/>
    <mesh name="echo-post.glass-lip" geometry={bits.rim} material={mats.solid}/>
    <mesh ref={cork} name="echo-post.cork" geometry={bits.cork} material={mats.solid}/>
    <mesh ref={roll} name="echo-post.scroll" geometry={bits.roll} material={mats.solid}/>
    <mesh ref={sheet} visible={false} name="echo-post.unfolded-card" geometry={bits.card} material={mats.solid}/>
    <mesh ref={flag} visible={false} name="echo-post.outgoing-flag" geometry={bits.flag} material={mats.solid} position={[.47,.75,-.17]}/>
  </group>;
}

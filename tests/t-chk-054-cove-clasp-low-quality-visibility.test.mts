import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {CampaignGame} from '../src/game/campaign.ts';
import {readyPhysics} from '../src/game/physics.ts';
import {WORLD} from '../src/game/contract.ts';
import {ARCHIPELAGO,signedLand,siteOf,walkable} from '../src/islands/world.ts';
import {openDay,paperDaybook} from '../src/scene/daylight-palette.ts';
import {
 MOSS_CLASP_AJAR_ANGLE,
 MOSS_CLASP_OPEN_ANGLE,
 MOSS_CLASP_OPEN_TICKS,
 MOSS_COVE_CLASP,
 MOSS_COVE_CLASP_PALETTE,
 mossCoveClaspFrame,
 mossCoveClaspPaper,
} from '../src/scene/mossCoveClaspPaper.ts';
import {button,fight,goSite,input,route} from './route-tools.ts';

await readyPhysics();

/** Exact Three.js r179 MeshLambertMaterial + openDay (no rim light, no shadow) + ACESFilmicToneMapping(1.04) evaluator. */
const hemiSky=new T.Color(openDay.fill);
const hemiBounce=new T.Color(openDay.bounce);
const sunColor=new T.Color(openDay.sun);
const sunDir=new T.Vector3(-6.5,11.3,4.9).normalize();
const ACES_IN=new T.Matrix3().set(
 0.59719,0.35458,0.04823,
 0.07600,0.90834,0.01566,
 0.02840,0.13383,0.83777,
);
const ACES_OUT=new T.Matrix3().set(
 1.60475,-0.53108,-0.07367,
 -0.10208,1.10813,-0.00605,
 -0.00327,-0.07276,1.07602,
);

function shadeLowQualityLambertLinear(linearAlbedo:T.Color,normal:T.Vector3,exposure=1.04){
 const n=normal.clone().normalize();
 const hemiWeight=0.5*n.y+0.5;
 const irr=hemiBounce.clone().lerp(hemiSky,hemiWeight).multiplyScalar(openDay.fillPower)
  .add(sunColor.clone().multiplyScalar(openDay.keyPower*Math.max(0,n.dot(sunDir))));
 const v=new T.Vector3(
  (linearAlbedo.r/Math.PI)*irr.r,
  (linearAlbedo.g/Math.PI)*irr.g,
  (linearAlbedo.b/Math.PI)*irr.b,
 ).multiplyScalar(exposure/0.6).applyMatrix3(ACES_IN);
 const a=v.clone().multiply(v.clone().addScalar(0.0245786)).subScalar(0.000090537);
 const b=v.clone().multiply(v.clone().multiplyScalar(0.983729).addScalar(0.4329510)).addScalar(0.238081);
 const mapped=a.divide(b).applyMatrix3(ACES_OUT);
 const lin=new T.Color(
  Math.max(0,Math.min(1,mapped.x)),
  Math.max(0,Math.min(1,mapped.y)),
  Math.max(0,Math.min(1,mapped.z)),
 );
 const luminance=0.2126*lin.r+0.7152*lin.g+0.0722*lin.b;
 const srgb=lin.clone().convertLinearToSRGB();
 return {linear:lin,srgb,luminance};
}

function shadeLowQualityHex(hex:string,normal=new T.Vector3(0,1,0)){
 return shadeLowQualityLambertLinear(new T.Color(hex),normal);
}

function wcagContrast(lumA:number,lumB:number){
 const hi=Math.max(lumA,lumB),lo=Math.min(lumA,lumB);
 return (hi+0.05)/(lo+0.05);
}

/** CIE 1976 L*a*b* Delta-E from linear RGB (D65) for perceptual color-difference verification. */
function deltaELab(a:T.Color,b:T.Color){
 const toLab=(c:T.Color)=>{
  const x=(0.4124564*c.r+0.3575761*c.g+0.1804375*c.b)/0.95047;
  const y=(0.2126729*c.r+0.7151522*c.g+0.0721750*c.b)/1.00000;
  const z=(0.0193339*c.r+0.1191920*c.g+0.9503041*c.b)/1.08883;
  const f=(t:number)=>t>0.008856?Math.cbrt(t):7.787*t+16/116;
  const fx=f(x),fy=f(y),fz=f(z);
  return [116*fy-16,500*(fx-fy),200*(fy-fz)] as const;
 };
 const [L1,a1,b1]=toLab(a),[L2,a2,b2]=toLab(b);
 return Math.hypot(L1-L2,a1-a2,b1-b2);
}

function localBox(root:T.Object3D,meshes:readonly T.Mesh[]){
 root.updateMatrixWorld(true);
 const box=new T.Box3();
 const v=new T.Vector3();
 for(const mesh of meshes){
  const pos=mesh.geometry.getAttribute('position');
  for(let i=0;i<pos.count;i++){
   v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
   root.worldToLocal(v);
   box.expandByPoint(v);
  }
 }
 return box;
}

function postureStats(root:T.Object3D,meshes:readonly T.Mesh[]){
 root.updateMatrixWorld(true);
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 const ab=new T.Vector3(),ac=new T.Vector3(),n=new T.Vector3();
 let totalArea=0,weightedY=0,weightedAbsNy=0,groundFlatArea=0,elevatedWallArea=0;
 for(const mesh of meshes){
  const pos=mesh.geometry.getAttribute('position');
  for(let i=0;i<pos.count;i+=3){
   a.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);root.worldToLocal(a);
   b.fromBufferAttribute(pos,i+1).applyMatrix4(mesh.matrixWorld);root.worldToLocal(b);
   c.fromBufferAttribute(pos,i+2).applyMatrix4(mesh.matrixWorld);root.worldToLocal(c);
   ab.subVectors(b,a);ac.subVectors(c,a);
   n.crossVectors(ab,ac);
   const area=n.length()*0.5;
   if(area<1e-8)continue;
   n.normalize();
   const cy=(a.y+b.y+c.y)/3;
   totalArea+=area;
   weightedY+=cy*area;
   weightedAbsNy+=Math.abs(n.y)*area;
   if(cy<0.12&&Math.abs(n.y)>0.75)groundFlatArea+=area;
   if(cy>0.20&&(Math.abs(n.x)>0.65||Math.abs(n.z)>0.65))elevatedWallArea+=area;
  }
 }
 const meanAbsNy=weightedAbsNy/Math.max(1e-8,totalArea);
 return {
  totalArea,
  meanY:weightedY/Math.max(1e-8,totalArea),
  meanAbsNy,
  tiltDeg:(Math.acos(Math.min(1,Math.max(0,meanAbsNy)))*180)/Math.PI,
  groundFlatRatio:groundFlatArea/Math.max(1e-8,totalArea),
  elevatedWallArea,
 };
}

function makeGameOrthoCamera(focus:T.Vector3,widthPx:number,heightPx:number){
 const aspect=widthPx/heightPx;
 const frameWidth=Math.max(12.1,aspect*6.35);
 const halfH=frameWidth/(aspect*2);
 const cam=new T.OrthographicCamera(-frameWidth/2,frameWidth/2,halfH,-halfH,0.1,110);
 cam.position.set(focus.x,focus.y+8.2,focus.z+11.15);
 cam.lookAt(focus);
 cam.updateProjectionMatrix();
 cam.updateMatrixWorld(true);
 return {cam,frameWidth};
}

test('T-CHK-054 Positive 1: low=true & low=false quantitative 3-state geometry, lid-top clearance, maxY drop, ground spread, posture shift & 844x390 >=2.5px projection',t=>{
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const lowModel=mossCoveClaspPaper(mat,{low:true});
 const highModel=mossCoveClaspPaper(mat,{low:false});
 try{
  // Low-quality tier explicitly boosts sash silhouette width, border liners, cord radius & bow height
  assert.ok(lowModel.spec.coreHalfWidth>highModel.spec.coreHalfWidth,'low tier widens vermilion core against aliasing');
  assert.ok(lowModel.spec.grooveHalfWidth>highModel.spec.grooveHalfWidth,'low tier widens unshadowed contact liner');
  assert.ok(lowModel.spec.cordRadius>highModel.spec.cordRadius,'low tier thickens waterfall braided cord');

  for(const model of [lowModel,highModel]){
   const tier=model.low?'low':'high';
   const tightParcel=localBox(model.root,[model.boundSashMesh,model.bowKnotMesh]);
   const looseParcel=localBox(model.root,[model.looseSashMesh]);
   const tightFull=localBox(model.root,[model.boundSashMesh,model.bowKnotMesh,model.tautCordMesh,model.sealKnotMesh]);
   const looseFull=localBox(model.root,[model.looseSashMesh,model.looseCordMesh,model.severedEndMesh]);
   const lidClosed=localBox(model.root,[model.lidMesh]);

   // 1. Bow knot stands prominently above closed lid top (>= 18cm clearance above lid slats)
   const bowBox=localBox(model.root,[model.bowKnotMesh]);
   assert.ok(bowBox.max.y-lidClosed.max.y>=0.18,`${tier}: 3D bow must rise >=18cm above lid top`);

   // 2. Highest vertex height maxY drops >= 35% from tight to loosened (both parcel-local and full rig)
   const parcelDrop=(tightParcel.max.y-looseParcel.max.y)/tightParcel.max.y;
   const fullDrop=(tightFull.max.y-looseFull.max.y)/tightFull.max.y;
   assert.ok(parcelDrop>=0.35,`${tier}: parcel maxY drop ${parcelDrop.toFixed(3)} must be >= 0.35`);
   assert.ok(fullDrop>=0.35,`${tier}: full assembly maxY drop ${fullDrop.toFixed(3)} must be >= 0.35`);

   // 3. Horizontal ground spread spanX and spanZ increase >= 40% from tight to loosened
   const tightSpanX=tightParcel.max.x-tightParcel.min.x;
   const looseSpanX=looseParcel.max.x-looseParcel.min.x;
   const tightSpanZ=tightParcel.max.z-tightParcel.min.z;
   const looseSpanZ=looseParcel.max.z-looseParcel.min.z;
   const gainX=(looseSpanX-tightSpanX)/tightSpanX;
   const gainZ=(looseSpanZ-tightSpanZ)/tightSpanZ;
   assert.ok(gainX>=0.40,`${tier}: spanX gain ${gainX.toFixed(3)} must be >= 0.40`);
   assert.ok(gainZ>=0.40,`${tier}: spanZ gain ${gainZ.toFixed(3)} must be >= 0.40`);
   // Bilateral ground pooling on BOTH -X and +X sides outside the coffer width
   assert.ok(looseParcel.min.x<-0.80&&looseParcel.max.x>0.80,`${tier}: loose ribbons must drape wide on both -X and +X floor`);

   // Every loose floor vertex stays strictly inside morning-moss solid cove land (no cliff overhang)
   const v=new T.Vector3();
   for(const mesh of [model.looseSashMesh,model.looseCordMesh,model.severedEndMesh]){
    const pos=mesh.geometry.getAttribute('position');
    for(let i=0;i<pos.count;i++){
     v.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
     const sl=signedLand(ARCHIPELAGO['morning-moss'],{x:v.x,z:v.z});
     assert.ok(sl<-0.15,`${tier}: loose vertex (${v.x.toFixed(2)},${v.z.toFixed(2)}) must sit on solid cove floor (sl=${sl.toFixed(3)})`);
    }
   }

   // 4. Central lid-top coverage: high in tight (>= 60%, 100% on cross center), exact 0% in loosened
   const ray=new T.Raycaster();
   let hitsTight=0,hitsLoose=0,total=0;
   for(let ix=-6;ix<=6;ix++){
    for(let iz=-4;iz<=6;iz++){
     total++;
     const origin=model.root.localToWorld(new T.Vector3((ix/6)*0.36,1.4,0.085+(iz/6)*0.23));
     ray.set(origin,new T.Vector3(0,-1,0));
     const ht=ray.intersectObjects([model.boundSashMesh,model.bowKnotMesh],false);
     if(ht.length>0&&model.root.worldToLocal(ht[0].point.clone()).y>0.43)hitsTight++;
     const hl=ray.intersectObjects([model.looseSashMesh,model.looseCordMesh,model.severedEndMesh],false);
     if(hl.length>0&&model.root.worldToLocal(hl[0].point.clone()).y>0.30)hitsLoose++;
    }
   }
   const tightCoverage=hitsTight/total;
   const looseCoverage=hitsLoose/total;
   assert.ok(tightCoverage>=0.60,`${tier}: tight central lid-top coverage ${tightCoverage.toFixed(3)} must be >= 0.60`);
   assert.equal(looseCoverage,0,`${tier}: loosened central lid-top coverage must be exact 0% to expose lid seam`);

   // 5. Normal & posture angle difference between tight clamping and loosened ground pooling
   const tightPosture=postureStats(model.root,[model.boundSashMesh,model.bowKnotMesh]);
   const loosePosture=postureStats(model.root,[model.looseSashMesh]);
   assert.ok(tightPosture.meanY>0.40&&loosePosture.meanY<0.06,`${tier}: ribbon centroid must drop >85% to ground level`);
   assert.ok(tightPosture.elevatedWallArea>0.40&&loosePosture.elevatedWallArea===0,`${tier}: vertical side-wall clamping vanishes when untied`);
   assert.ok(loosePosture.groundFlatRatio>0.70&&tightPosture.groundFlatRatio<0.01,`${tier}: >70% of loose sash area lies flat on floor vs <1% when tight`);
   assert.ok(tightPosture.tiltDeg-loosePosture.tiltDeg>=15,`${tier}: mean facet posture tilt must flatten by >=15 deg when untied`);

   // 6. Orthographic screen projection on small mobile viewport 844x390 (and softwareRenderer 0.7 DPR 590x273)
   const focus=new T.Vector3(model.site.x,model.base+0.46,model.site.z);
   for(const [vw,vh,label] of [[844,390,'844x390@1x'],[590,273,'844x390@0.7x-sw']] as const){
    const {cam}=makeGameOrthoCamera(focus,vw,vh);
    const toScreen=(localPt:T.Vector3)=>{
     const ndc=model.root.localToWorld(localPt.clone()).project(cam);
     return new T.Vector2((ndc.x*0.5+0.5)*vw,(ndc.y*0.5+0.5)*vh);
    };
    // Longitudinal sash width (projected in X)
    const longW=toScreen(new T.Vector3(model.spec.coreHalfWidth,0.47,0.085))
     .distanceTo(toScreen(new T.Vector3(-model.spec.coreHalfWidth,0.47,0.085)));
    // Transverse sash width (worst-case Z-foreshortened + 3D crest height)
    const transW=toScreen(new T.Vector3(0.22,0.451,0.085+model.spec.coreHalfWidth))
     .distanceTo(toScreen(new T.Vector3(0.22,0.451+model.spec.crestHeight,0.085-model.spec.coreHalfWidth)));
    // Braided waterfall cord diameter in screen pixels (worst-case Z-foreshortened perpendicular)
    const cordW=toScreen(new T.Vector3(0.53,0.27+model.spec.cordRadius,0.87-model.spec.cordRadius))
     .distanceTo(toScreen(new T.Vector3(0.53,0.27-model.spec.cordRadius,0.87+model.spec.cordRadius)));
    // Bow overall pixel span on 844x390
    const bowPxW=toScreen(new T.Vector3(bowBox.max.x,0.56,0.085))
     .distanceTo(toScreen(new T.Vector3(bowBox.min.x,0.56,0.085)));

    assert.ok(longW>=2.5,`${tier} ${label}: longitudinal ribbon core width ${longW.toFixed(2)}px must be >= 2.5px`);
    assert.ok(transW>=2.5,`${tier} ${label}: transverse foreshortened ribbon width ${transW.toFixed(2)}px must be >= 2.5px`);
    assert.ok(cordW>=2.5,`${tier} ${label}: waterfall cord width ${cordW.toFixed(2)}px must be >= 2.5px`);
    if(vw===844)assert.ok(bowPxW>=30,`${tier} 844x390: 3D bow wingspan ${bowPxW.toFixed(1)}px must be >= 30px`);

    if(model.low&&vw===844){
     t.diagnostic(JSON.stringify({
      tier,
      parcelMaxY:[+tightParcel.max.y.toFixed(3),+looseParcel.max.y.toFixed(3),`-${(parcelDrop*100).toFixed(1)}%`],
      spanX:[+tightSpanX.toFixed(3),+looseSpanX.toFixed(3),`+${(gainX*100).toFixed(1)}%`],
      spanZ:[+tightSpanZ.toFixed(3),+looseSpanZ.toFixed(3),`+${(gainZ*100).toFixed(1)}%`],
      lidTopCoverage:[`${(tightCoverage*100).toFixed(1)}%`,`${(looseCoverage*100).toFixed(1)}%`],
      postureTiltDeg:[+tightPosture.tiltDeg.toFixed(1),+loosePosture.tiltDeg.toFixed(1)],
      px844x390:{longW:+longW.toFixed(2),transW:+transW.toFixed(2),cordW:+cordW.toFixed(2),bowPxW:+bowPxW.toFixed(1)},
     }));
    }
   }
  }
 }finally{
  lowModel.dispose();
  highModel.dispose();
  mat.dispose();
 }
});

test('T-CHK-054 Positive 2: Morning Moss low-quality unshadowed Lambert + ACES contrast >= 3.5:1 & high Delta-E against lid, moss floor & dark wet rock',t=>{
 const P=MOSS_COVE_CLASP_PALETTE;
 const day=paperDaybook('morning-moss');
 const up=new T.Vector3(0,1,0);
 const front=new T.Vector3(0,0,1);

 // Also verify the built BufferGeometry actually authors these exact vertex colors
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const model=mossCoveClaspPaper(mat,{low:true});
 try{
  const authoredHexes=new Set<string>();
  const col=new T.Color();
  for(const mesh of [model.boundSashMesh,model.bowKnotMesh,model.looseSashMesh]){
   const attr=mesh.geometry.getAttribute('color');
   for(let i=0;i<attr.count;i++){
    col.fromBufferAttribute(attr,i);
    authoredHexes.add('#'+col.getHexString());
   }
  }
  for(const required of [P.vermilionCore,P.vermilionCrest,P.warmPaperTrim,P.darkGrooveLiner]){
   assert.ok(authoredHexes.has('#'+new T.Color(required).getHexString()),`geometry must contain swatch ${required}`);
  }
 }finally{
  model.dispose();
  mat.dispose();
 }

 for(const [dirName,n] of [['top-up',up],['front-face',front]] as const){
  const redCore=shadeLowQualityHex(P.vermilionCore,n);
  const redShade=shadeLowQualityHex(P.vermilionShade,n);
  const redCrest=shadeLowQualityHex(P.vermilionCrest,n);
  const warmTrim=shadeLowQualityHex(P.warmPaperTrim,n);
  const darkGroove=shadeLowQualityHex(P.darkGrooveLiner,n);

  const lidLight=shadeLowQualityHex(P.lidTopLight,n);
  const lidMid=shadeLowQualityHex(P.lidTopMid,n);
  const mossGrass=shadeLowQualityHex(day.paper[0],n);
  const mossWalk=shadeLowQualityHex(day.walk,n);
  const darkWetRock=shadeLowQualityHex('#39474d',n);
  const darkInterior=shadeLowQualityHex(P.darkInterior,n);

  const cRedLidLight=wcagContrast(redCore.luminance,lidLight.luminance);
  const cRedLidMid=wcagContrast(redCore.luminance,lidMid.luminance);
  const cRedGrass=wcagContrast(redCore.luminance,mossGrass.luminance);
  const cRedWalk=wcagContrast(redCore.luminance,mossWalk.luminance);
  const cRedTrim=wcagContrast(redCore.luminance,warmTrim.luminance);
  const cTrimDarkRock=wcagContrast(warmTrim.luminance,darkWetRock.luminance);
  const cCrestGroove=wcagContrast(redCrest.luminance,darkGroove.luminance);
  const cCrestInterior=wcagContrast(redCrest.luminance,darkInterior.luminance);
  const cGrooveLid=wcagContrast(darkGroove.luminance,lidMid.luminance);
  const cGrooveGrass=wcagContrast(darkGroove.luminance,mossGrass.luminance);

  assert.ok(cRedLidLight>=3.5,`${dirName}: vermilion vs lid light contrast ${cRedLidLight.toFixed(2)} must be >= 3.5`);
  assert.ok(cRedLidMid>=3.5,`${dirName}: vermilion vs lid mid contrast ${cRedLidMid.toFixed(2)} must be >= 3.5`);
  assert.ok(cRedGrass>=3.5,`${dirName}: vermilion vs moss grass contrast ${cRedGrass.toFixed(2)} must be >= 3.5`);
  assert.ok(cRedWalk>=3.5,`${dirName}: vermilion vs moss walk contrast ${cRedWalk.toFixed(2)} must be >= 3.5`);
  assert.ok(cRedTrim>=3.5,`${dirName}: vermilion vs warm-paper border contrast ${cRedTrim.toFixed(2)} must be >= 3.5`);
  assert.ok(cTrimDarkRock>=3.5,`${dirName}: warm-paper border vs dark wet rock contrast ${cTrimDarkRock.toFixed(2)} must be >= 3.5`);
  assert.ok(cCrestGroove>=3.5,`${dirName}: cinnabar crest vs dark groove contrast ${cCrestGroove.toFixed(2)} must be >= 3.5`);
  assert.ok(cCrestInterior>=3.5,`${dirName}: cinnabar crest vs dark coffer interior contrast ${cCrestInterior.toFixed(2)} must be >= 3.5`);
  assert.ok(cGrooveLid>=3.5&&cGrooveGrass>=3.5,`${dirName}: dark groove liner vs lid/floor contrast must be >= 3.5`);
  assert.ok(redShade.luminance<redCore.luminance&&redCore.luminance<redCrest.luminance,`${dirName}: 3-tone origami facet gradient preserved`);

  // Chromatic Delta-E*ab separation well above human unmistakable threshold (>= 45)
  const dELid=deltaELab(redCore.linear,lidMid.linear);
  const dEGrass=deltaELab(redCore.linear,mossGrass.linear);
  const dERock=deltaELab(redCore.linear,darkWetRock.linear);
  assert.ok(dELid>=45&&dEGrass>=45&&dERock>=40,`${dirName}: CIE Lab Delta-E must be >= 40 (lid=${dELid.toFixed(1)}, grass=${dEGrass.toFixed(1)}, rock=${dERock.toFixed(1)})`);

  if(dirName==='top-up'){
   t.diagnostic(JSON.stringify({
    contrasts:{
     redVsLidLight:+cRedLidLight.toFixed(2),
     redVsLidMid:+cRedLidMid.toFixed(2),
     redVsMossGrass:+cRedGrass.toFixed(2),
     redVsMossWalk:+cRedWalk.toFixed(2),
     redVsWarmTrim:+cRedTrim.toFixed(2),
     warmTrimVsDarkRock:+cTrimDarkRock.toFixed(2),
     crestVsDarkGroove:+cCrestGroove.toFixed(2),
     grooveVsLid:+cGrooveLid.toFixed(2),
    },
    deltaELab:{vsLid:+dELid.toFixed(1),vsMossGrass:+dEGrass.toFixed(1),vsDarkRock:+dERock.toFixed(1)},
   }));
  }
 }
});

test('T-CHK-054 Negative Guards & Live Low-Quality Campaign Flow: no pre-wind slack rope, non-clipping opened lid, prefers-reduced-motion & zero per-frame geometry/material allocations',t=>{
 const g=new CampaignGame('low');
 const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
 const rig=mossCoveClaspPaper(mat,{low:true});
 const calmRig=mossCoveClaspPaper(mat,{low:true});

 const captureAllocSnapshot=(r:typeof rig)=>{
  const geoms=new Set<string>(),mats=new Set<string>(),arrays=new Set<ArrayLike<number>>();
  r.root.traverse(obj=>{
   if(obj instanceof T.Mesh){
    geoms.add(obj.geometry.uuid);
    arrays.add(obj.geometry.getAttribute('position').array);
    const ms=Array.isArray(obj.material)?obj.material:[obj.material];
    for(const m of ms)mats.add(m.uuid);
   }
  });
  return {geoms,mats,arrays};
 };

 try{
  g.start();
  const snap0=captureAllocSnapshot(rig);
  assert.equal(rig.root.name,MOSS_COVE_CLASP.root);

  // 1. Walk to Morning Moss waterfall cove chest BEFORE earning/casting Wind
  goSite(g,'chest');
  const fTight=rig.present(g.state,false);
  assert.equal(fTight.phase,'tight');
  assert.equal(rig.tiedGroup.visible,true,'tight sash + bow must be visible before wind');
  assert.equal(rig.bowKnotMesh.visible,true,'3D bow knot must be visible before wind');
  assert.equal(rig.sealGroup.visible,true,'waterfall knot seal must be visible before wind');
  assert.equal(rig.slackGroup.visible,false,'NEGATIVE GUARD: loose ground ribbons must NEVER render before wind hits');
  assert.equal(rig.hingeGroup.rotation.x,0,'closed lid must sit flush at 0 rad when tightly bound');

  // Pressing E while locked never loosens rope or opens lid
  const crystalsLocked=g.journey.crystals;
  button(g,'interact');
  rig.present(g.state,false);
  assert.equal(g.journey.crystals,crystalsLocked);
  assert.equal(rig.slackGroup.visible,false,'locked E must not expose slack ribbons');
  assert.equal(rig.hingeGroup.rotation.x,0);

  // 2. Defeat Morning Moss guardian, claim Wind seal, return to waterfall puzzle & cast real Wind slash
  goSite(g,'boss');
  button(g,'interact');
  fight(g);
  for(let i=0;i<46;i++)g.step(input());
  route(g,WORLD.arena.reward,0.38);
  button(g,'interact');
  button(g,'interact');
  assert.ok(g.journey.skills.includes('wind'));
  route(g,WORLD.arena.exit,0.36);
  button(g,'interact');
  assert.equal(g.journey.region,'land');

  const puzzle=siteOf('morning-moss','puzzle')!;
  const spots=Array.from({length:16},(_,k)=>({
   x:puzzle.x+Math.sin((k*Math.PI)/8),
   z:puzzle.z+Math.cos((k*Math.PI)/8),
  })).filter(p=>walkable('morning-moss',p,0.36,g.journey.flags));
  route(g,spots[0],0.1);
  for(let swing=0;swing<8&&!g.journey.flags.includes('puzzle:morning-moss');swing++){
   const dx=puzzle.x-g.state.hero.x,dz=puzzle.z-g.state.hero.z,d=Math.hypot(dx,dz)||1;
   g.step(input({x:dx/d,z:dz/d,edges:new Set(['attack']),heldAttack:true}));
   for(let k=0;k<35;k++){
    g.step(input());
    rig.present(g.state,false);
    calmRig.present(g.state,true);
   }
  }
  assert.ok(g.journey.flags.includes('puzzle:morning-moss'),'real wind slash must untie waterfall cord');
  assert.ok(!g.journey.flags.includes('chest:morning-moss'),'coffer must remain unopened until player presses E at chest');

  // State 2: Loosened / Untied, Lid Closed ("绳松但盖没开")
  const fLoose=rig.present(g.state,false);
  const fLooseCalm=calmRig.present(g.state,true);
  assert.equal(fLoose.phase,'loosened');
  assert.equal(fLooseCalm.phase,'loosened');
  assert.equal(rig.tiedGroup.visible,false,'top knot & crossed straps must vanish when loosened');
  assert.equal(rig.sealGroup.visible,false,'waterfall knot seal must vanish when loosened');
  assert.equal(rig.slackGroup.visible,true,'draped side & floor ribbons must appear immediately when loosened');
  assert.equal(rig.hingeGroup.rotation.x,MOSS_CLASP_AJAR_ANGLE,'lid stays closed with slight unlatched seam crack (-0.048 rad)');

  // 3. Walk to chest and press E -> State 3: Opened ("开盖取走")
  goSite(g,'chest');
  assert.equal(g.state.context?.label,'开启纸匣');
  const crystalsBeforeOpen=g.journey.crystals;
  button(g,'interact');
  assert.ok(g.journey.flags.includes('chest:morning-moss'));
  assert.equal(g.journey.crystals,crystalsBeforeOpen+7);

  // On tick 0 of opening: calm (prefers-reduced-motion) settles immediately to full open, normal animates smoothly
  const fOpen0=rig.present(g.state,false);
  const fOpen0Calm=calmRig.present(g.state,true);
  assert.equal(fOpen0.phase,'opened');
  assert.equal(fOpen0.openingAge,0);
  assert.ok(fOpen0.lidAngle<MOSS_CLASP_AJAR_ANGLE&&fOpen0.lidAngle>MOSS_CLASP_OPEN_ANGLE,'normal motion interpolates hinge smoothly');
  assert.equal(fOpen0Calm.lidAngle,MOSS_CLASP_OPEN_ANGLE,'prefers-reduced-motion snaps lid cleanly without motion tween');

  let prevAngle=fOpen0.lidAngle;
  for(let step=1;step<=MOSS_CLASP_OPEN_TICKS+5;step++){
   g.step(input());
   const cur=rig.present(g.state,false);
   calmRig.present(g.state,true);
   assert.ok(cur.lidAngle<=prevAngle+1e-12,'lid opening angle must be monotonic without bounce');
   prevAngle=cur.lidAngle;
   // NEGATIVE GUARD: throughout and after lid opening, tight ribbons never reappear and loose ribbons stay grounded
   assert.equal(rig.tiedGroup.visible,false);
   assert.equal(rig.slackGroup.visible,true);
  }
  assert.equal(rig.hingeGroup.rotation.x,MOSS_CLASP_OPEN_ANGLE);

  // NEGATIVE GUARD: Opened lid (-1.86 rad) never intersects or clips any loosened ribbon/cord geometry
  rig.root.updateMatrixWorld(true);
  const pLid=rig.lidMesh.geometry.getAttribute('position');
  const vL=new T.Vector3(),vR=new T.Vector3();
  let minClearance=Infinity;
  for(let i=0;i<pLid.count;i++){
   vL.fromBufferAttribute(pLid,i).applyMatrix4(rig.lidMesh.matrixWorld);
   rig.root.worldToLocal(vL);
   for(const rMesh of [rig.looseSashMesh,rig.looseCordMesh,rig.severedEndMesh]){
    const pR=rMesh.geometry.getAttribute('position');
    for(let j=0;j<pR.count;j++){
     vR.fromBufferAttribute(pR,j).applyMatrix4(rMesh.matrixWorld);
     rig.root.worldToLocal(vR);
     minClearance=Math.min(minClearance,vL.distanceTo(vR));
    }
   }
  }
  assert.ok(minClearance>0.25,`NEGATIVE GUARD: opened lid must maintain >25cm clearance from loose ground ribbons (actual=${minClearance.toFixed(3)}m)`);

  // Cold-loaded diary starts already settled open without replaying lid motion
  const cold=new CampaignGame('low');
  try{
   assert.ok(cold.load(g.diary()));
   cold.start();
   const fCold=mossCoveClaspFrame(cold.state,false);
   assert.equal(fCold.phase,'opened');
   assert.equal(fCold.openingAge,Infinity);
   assert.equal(fCold.lidAngle,MOSS_CLASP_OPEN_ANGLE);
   assert.equal(fCold.tiedVisible,false);
   assert.equal(fCold.slackVisible,true);
  }finally{
   cold.dispose();
  }

  // NEGATIVE GUARD: Zero BufferGeometry / BufferAttribute array / Material allocations across all frames & transitions
  const snapEnd=captureAllocSnapshot(rig);
  assert.deepEqual([...snapEnd.geoms],[...snap0.geoms],'zero new BufferGeometry UUIDs allocated across frame updates');
  assert.deepEqual([...snapEnd.mats],[...snap0.mats],'zero new Material UUIDs allocated across frame updates');
  assert.equal(snapEnd.arrays.size,snap0.arrays.size);
  for(const arr of snapEnd.arrays)assert.ok(snap0.arrays.has(arr),'zero new vertex typed arrays allocated across frame updates');
  t.diagnostic(JSON.stringify({
   openedLidClearanceM:+minClearance.toFixed(3),
   geometryCount:snapEnd.geoms.size,
   materialCount:snapEnd.mats.size,
   allocationsDuringFrames:0,
  }));
 }finally{
  rig.dispose();
  calmRig.dispose();
  mat.dispose();
  g.dispose();
 }
});

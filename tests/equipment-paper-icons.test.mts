import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import {ITEMS,OUTER,RESOURCES,TRADES,type ItemSlot} from "../src/game/campaign-types.ts";
import {EQUIPMENT_ART,equipmentArtKey} from "../src/presentation/equipment-art.ts";

const read=(loc:string)=>fs.readFileSync(new URL("../src/"+loc,import.meta.url),"utf8");
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
function prop(s:string,name:string){return s.match(new RegExp('(?:^|\\s)'+name+'="([^"]*)"'))?.[1];}
function sourceVector(s:string){
  // Comments, palette, and decoration-only title metadata do not make an
  // existing contour a new drawing. Include order and transforms, not paint.
  return s.replace(/<!--[\s\S]*?-->/g,"").replace(/<defs[\s\S]*?<\/defs>/g,"")
    .match(/<(?:g|path|polygon|polyline|ellipse|circle|rect|line)\b[^>]*>/g)
    ?.map(t=>[t.match(/^<([a-z]+)/)![1],...["d","points","x","y","x1","y1","x2","y2","rx","ry","r","cx","cy","width","height","transform"].map(k=>prop(t,k)??"")]).filter(x=>x[0]!=="g"||x.at(-1))??[];
}
const asset=(key:string)=>read(key==="weatherleaf-pendant"?"content/shared/item-symbols/"+key+".svg":"content/shared/items/"+key+"/icon.svg");
const picture=(key:string)=>read("content/shared/item-symbols/"+key+".svg");
const iconSource=read("presentation/item-symbol.tsx");
function assigned(name:string){return Array.from(iconSource.match(new RegExp("const "+name+'=\\[([^\\]]+)\\]'))?.[1].matchAll(/"([^"]+)"/g)??[],m=>m[1]);}
const every: [string,string][]=[];
const gearSource=read("presentation/equipment.tsx");

test("each existing weapon, armor, accessory and hat gets its standalone SVG by gameplay index",()=>{
  for(const [slot,keys] of Object.entries(EQUIPMENT_ART) as [ItemSlot,readonly string[]][]){
    assert.equal(keys.length,ITEMS[slot].length,slot);
    for(const [i,k] of keys.entries()){
      assert.equal(k,equipmentArtKey(slot,i));assert.notEqual(k,"");
      const svg=asset(k);
      const file=k==="weatherleaf-pendant"?"item-symbols/weatherleaf-pendant.svg":"items/"+k+"/icon.svg";
      assert.ok(gearSource.includes(file+"?raw"),k);
      const draw=svg.replace(/<defs[\s\S]*?<\/defs>/g,"").replace(/<!--[\s\S]*?-->/g,"");
      const plates=Array.from(draw.matchAll(/\bfill="([^"]+)"/g),m=>m[1].toLowerCase()).filter(x=>x!=="none");
      assert.ok(new Set(plates).size>=2,k+" must have multiple filled planes; outline strokes do not count");
      every.push([slot+":"+i,svg]);
    }
    assert.equal(equipmentArtKey(slot,-1),undefined);
    assert.equal(equipmentArtKey(slot,0.5),undefined);
    assert.equal(equipmentArtKey(slot,keys.length),undefined);
  }
  assert.equal(every.length,22);
});
test("plan: 39 real catalog identities and one deliberate same-object image; no recolor clones",()=>{
  const material=assigned("mats"),trade=assigned("trades"),seals=assigned("seals");
  assert.equal(material.length,RESOURCES.length);assert.equal(seals.length,OUTER.length);assert.equal(trade.length,TRADES.length);
  assert.equal(TRADES[5],ITEMS.charm[5]);
  assert.equal(trade[5],EQUIPMENT_ART.charm[5]);assert.equal(picture(trade[5]),asset(EQUIPMENT_ART.charm[5]));
  const inventory:[string,string][]=[
    ...every,...material.map((id,i):[string,string]=>["material:"+i,picture(id)]),
    ...trade.map((id,i):[string,string]=>["trade:"+i,picture(id)]),
    ...seals.map((id,i):[string,string]=>["seal:"+i,picture(id)]),
    ["tea",picture("sea-salt-lemon-tea")],
  ];
  assert.equal(inventory.length,39);
  const uniqueBytes=new Map<string,string>(),shapeOnly=new Map<string,string>();
  for(const [id,svg] of inventory){
    assert.match(svg,/<svg\b[^>]*viewBox="0 0 128 128"/,id);
    assert.doesNotMatch(svg,/<\s*(image|script|foreignObject)\b|(?:href|src)\s*=\s*["']\s*(?!#)|@import/i,id);
    const rawSVG=digest(svg),shapes=sourceVector(svg);assert.ok(shapes.length>2,id);
    const shapeHash=digest(JSON.stringify(shapes));
    if(id==="trade:5"){
      assert.equal(uniqueBytes.get(rawSVG),"charm:5",id);assert.equal(shapeOnly.get(shapeHash),"charm:5",id);
    }else{
      assert.equal(uniqueBytes.get(rawSVG),undefined,id);assert.equal(shapeOnly.get(shapeHash),undefined,id);
      uniqueBytes.set(rawSVG,id);shapeOnly.set(shapeHash,id);
    }
  }
  assert.equal(uniqueBytes.size,38);assert.equal(shapeOnly.size,38);
});
test("the 17 additions have a project source, license and byte fingerprint, with adaptation disclosed",()=>{
  const origins=JSON.parse(read("content/shared/items/equipment-icon-provenance.json"));
  assert.equal(origins.length,17);
  assert.equal(new Set(origins.map((x:{id:string})=>x.id)).size,17);
  for(const a of origins){
    assert.equal(a.license,"Apache-2.0"); assert.equal(a.sourceRepository,"ZhiweiWei-NAMI/ripple-island");
    assert.match(a.pin,/^[\da-f]{40}$/);assert.match(a.originalBlob,/^[\da-f]{40}$/);
    const data=asset(a.slug);
    assert.equal(digest(data),a.runtimeSHA256);assert.equal(Buffer.byteLength(data),a.runtimeBytes);
    if(a.modification){assert.notEqual(a.originalSHA256,a.runtimeSHA256);assert.match(data,/<!-- Modified:/);}
    else assert.equal(a.originalSHA256,a.runtimeSHA256);
  }
});

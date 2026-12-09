/* Verifies exact embedded source plus read-only object interfaces in Node; never pretends to paint. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),path=require('node:path');
const [f,m2,mk,mm]=process.argv.slice(2),root=path.resolve(__dirname,'../..');
const read=f=>fs.readFileSync(f,'utf8'), sha=b=>crypto.createHash('sha256').update(b).digest('hex'),h=read(f);
const lock=h.match(/globalThis\.RIPPLE_MOON_LAYOUT=(\{.*\});\n/)[1],atlas=h.match(/globalThis\.RIPPLE_MOON_ATLASES=(\{.*\});\n/)[1];
const bridge=read(path.join(root,'dist/moon-shell-visual-bridge.js')),sources=[m2,mk,mm].map(read);
for(const s of [...sources,bridge])assert(h.includes(s.trim()),'native compiled source diverged');
const context=vm.createContext({Image:class{},OffscreenCanvas:class{getContext(){return {}}}});
for(const s of [...sources,bridge,'globalThis.World='+lock+';\nglobalThis.Assets='+atlas+';\n'])new vm.Script(s).runInContext(context);
const proof=new vm.Script(`(()=>{const w=createMoonMechanics(World),brid=createMoonShellActors(World,Assets),water=createMoonShellTideVisual(World);
 const s=w.stage(), pin=World.pins.frog.xy,original=s.tide.level,p={id:'frog',x:pin[0],y:pin[1],z:0,dirX:0,dirY:1,action:'idle'};
 const a=brid.pick(p,s.t,s),b=brid.pick({...p,action:'story',actionProgress:.6,dirX:-1,dirY:0},s.t,s),tap=water.sample(s);
 return {frogFoot:a.plan.ground,phase:a.kind,absentWestStory:b.kind,tide:tap.tide.level,v:tap.wet.mode,original,missing:brid.missing};
 })()`).runInContext(context);
assert.equal(proof.phase,'motion');assert.equal(proof.absentWestStory,'legacy-required');assert.equal(proof.tide,proof.original);
assert.equal(proof.v,'world-polygon');assert.equal(proof.missing.length,0);assert.equal(String(proof.frogFoot),'319,923');
const report={candidateSha256:sha(h),mechanicsBytesEmbedded:true,visualModuleBytesEmbedded:true,adapterAgainstRealWorldStatus:proof,claim:'Node seam only; Chromium dry route and combat overlay tested separately'};
fs.writeFileSync(path.join(root,'qa/animation/moon/compiled-seam-check.json'),JSON.stringify(report,null,2)+'\n');console.log(report);

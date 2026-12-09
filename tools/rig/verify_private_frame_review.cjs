/* For the PRIVATE comparison HTML on a local authorized computer.
   CHROMIUM_EXE=/path/to/chromium node tools/rig/verify_private_frame_review.cjs private-review.html result.json
   Optional RIPPLE_SPARTICUZ_MODULE accepts an absolute file path for container Chromium. */
const {chromium}=require('playwright'),path=require('node:path'),{pathToFileURL}=require('node:url'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 let opt={headless:true,executablePath:process.env.CHROMIUM_EXE,args:JSON.parse(process.env.CHROMIUM_ARGS_JSON||'[]')};
 if(process.env.RIPPLE_SPARTICUZ_MODULE){
   const {default:m}=await import(pathToFileURL(process.env.RIPPLE_SPARTICUZ_MODULE).href);
   opt={...opt,executablePath:await m.executablePath(),args:m.args};
 }
 const b=await chromium.launch(opt);
 try{
  const q=await b.newContext({offline:true,hasTouch:true,isMobile:true,viewport:{width:390,height:844}}),p=await q.newPage(),errors=[],network=[],counts={};
  p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url());});
  await p.goto(pathToFileURL(path.resolve(process.argv[2])).href);
  await p.waitForFunction(()=>document.querySelector('#review').getContext('2d').getImageData(10,10,1,1).data[3]===255);
  for(const clip of ['dock','arena']){
   await p.locator('#'+clip).tap();
   const h=new Set();
   for(let i=0;i<30;i++){
    await p.locator('#timeline').evaluate((e,i)=>{e.value=String(i);e.dispatchEvent(new Event('input'));},i);
    assert.equal(await p.locator('#review').getAttribute('data-frame'),String(i));
    h.add(await p.locator('#review').evaluate(e=>e.toDataURL()));
   }
   assert.equal(h.size,30);counts[clip]=h.size;
  }
  assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
  const doc=JSON.stringify({state:'PASS',pairedUniqueCompositeFrames:counts,errors,network},null,2)+'\n';
  if(process.argv[3])fs.writeFileSync(process.argv[3],doc);
  console.log(doc);
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

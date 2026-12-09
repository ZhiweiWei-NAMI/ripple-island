const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{pathToFileURL}=require('node:url'),pw=require('playwright');
(async()=>{const chromium=require('./chromium-options.cjs');const opt={...await chromium(),headless:true,viewport:{width:980,height:580},offline:true};const root=fs.mkdtempSync(path.join(os.tmpdir(),'ripple-reopen-'));const url=pathToFileURL(path.resolve(process.argv[2])).href;let ctx, errors=[];
 try{
  const open=async()=>{ctx=await pw.chromium.launchPersistentContext(root,opt);const p=ctx.pages()[0]||await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(url);return p};
  let p=await open();
  await p.getByRole('button',{name:'踏上晨苔岛'}).click();
  await p.keyboard.down('s');await p.waitForTimeout(210);await p.keyboard.up('s');await p.keyboard.down('d');await p.waitForFunction(()=>document.getElementById('message').textContent.includes('采晨苔露珠'),{},{timeout:14000});await p.keyboard.up('d');await p.keyboard.press('e');
  await p.waitForFunction(()=>Number(document.getElementById('shardCount').textContent)>=4,{},{timeout:3800});
  const n=await p.locator('#shardCount').innerText();await ctx.close();ctx=null;
  p=await open();await p.getByRole('button',{name:'继续冒险'}).click();
  assert.equal(await p.locator('#shardCount').innerText(),n);
  assert((await p.locator('#roomTag').innerText()).includes('码头营地'));assert.deepEqual(errors,[]);
  console.log(JSON.stringify({pass:'actual Chromium process closed and relaunched: same local HTML continues save',shards:Number(n)}));
 }finally{if(ctx)await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

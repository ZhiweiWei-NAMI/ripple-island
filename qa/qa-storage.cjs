const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
const pw=require('playwright');const src=path.resolve(process.argv[2]);const base=fs.mkdtempSync(path.join(os.tmpdir(),'ripple-storage-'));
(async()=>{
 const chromium=require('./chromium-options.cjs');
 const ctx=await pw.chromium.launchPersistentContext(path.join(base,'p'),{...await chromium(),headless:true,viewport:{width:844,height:390},isMobile:true,hasTouch:true,acceptDownloads:true});
 try{
  await ctx.addInitScript(()=>{for(const k of ['localStorage','sessionStorage'])Object.defineProperty(window,k,{configurable:true,get(){throw new DOMException('blocked for testing','SecurityError')}})});
  await ctx.setOffline(true);
  const p=ctx.pages()[0], errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(pathToFileURL(src).href); await p.getByRole('button',{name:'踏上晨苔岛'}).click();
  await p.getByRole('button',{name:'暂停游戏'}).click();
  await p.getByRole('button',{name:'存档与备份',exact:true}).click();
  const area=p.getByRole('textbox',{name:'存档码'});const raw=await area.inputValue(), start=JSON.parse(raw);
  assert.equal(start.room,'dock');assert.equal(start.shards,0);
  assert(await p.getByText(/仅本次有效|手动备份/).count());
  const wait=p.waitForEvent('download',{timeout:10000});
  await p.getByRole('button',{name:'导出 JSON',exact:true}).click();
  const d=await wait;const exported=path.join(base,'export.json');await d.saveAs(exported);
  assert.deepEqual(JSON.parse(fs.readFileSync(exported,'utf8')),start);
  await area.fill('{"version":2,"room":"../bad"}');
  await p.getByRole('button',{name:'导入粘贴的码',exact:true}).click();
  assert(await p.getByText(/不是有效的晨苔岛存档/).count());
  await p.getByRole('button',{name:'返回',exact:true}).click();
  await p.getByRole('button',{name:'存档与备份',exact:true}).click();
  assert.deepEqual(JSON.parse(await area.inputValue()),start);
  const next={...start,room:'mist',x:322,y:335,shards:7,nodes:['n1','n2'],grove:true,clover:true};
  await area.fill(JSON.stringify(next));
  await p.getByRole('button',{name:'导入粘贴的码',exact:true}).click();
  await p.getByRole('button',{name:'使用这份存档',exact:true}).click();
  await p.locator('#roomTag').getByText('纸雾小径',{exact:false}).count();
  assert((await p.locator('#roomTag').innerText()).includes('纸雾小径'));
  assert.equal(await p.locator('#shardCount').innerText(),'7');assert.deepEqual(errors,[]);
  console.log(JSON.stringify({pass:['blocked localStorage and sessionStorage (SecurityError) still plays','JSON downloaded and matches in-memory save','invalid import rejected and prior save preserved','confirmed import restores room and resources in memory','no page error'],file:path.basename(src)}))
 }finally{await ctx.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

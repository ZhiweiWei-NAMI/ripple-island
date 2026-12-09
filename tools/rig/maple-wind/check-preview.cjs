/* Independent offline Canvas smoke test. Node + Playwright Chromium; optional known browser executable. */
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), {pathToFileURL}=require('node:url');
const pw=require('playwright');
(async()=>{
const here=path.resolve(__dirname,'../../..');
const file=path.join(here,'qa/rig/maple-wind/maple-wind-preview.html');
const mod=process.env.RIPPLE_SPARTICUZ_MODULE;
let options=process.env.RIPPLE_CHROMIUM?{executablePath:process.env.RIPPLE_CHROMIUM}:{};
if(mod){const {default:c}=await import(pathToFileURL(mod).href);options={executablePath:await c.executablePath(),args:c.args};}
const browser=await pw.chromium.launch({headless:true,...options}), ctx=await browser.newContext({viewport:{width:915,height:550},hasTouch:true,isMobile:true});
try{
 await ctx.setOffline(true);
 const page=await ctx.newPage();let errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().startsWith('http'))external.push(r.url());});
 await page.goto(pathToFileURL(file).href); await page.waitForFunction(()=>document.getElementById('who').options.length>0);
 const names=await page.locator('#who option').evaluateAll(os=>os.map(o=>o.value));
 const result={};
 for(const name of names){
    await page.selectOption('#who',name);
    const resultForName=await page.evaluate(async name=>{
      const $=x=>document.getElementById(x);
      if(Array.from($('clip').options).length<2)throw Error(name+' lacks clips');
      await Promise.all((name==='duet'?['red-fox','gold-fox']:[name]).flatMap(k=>Object.values(sets[k])).map(im=>im.decode()));
      const c=$('canvas'), p=c.getContext('2d');
      const signature=()=>{
        // Full canvas sampled on a 2x3 lattice. The paper grid and ground are constant over a clip.
        const dat=p.getImageData(0,0,c.width,c.height).data;
        let h=2166136261;
        for(let y=0;y<c.height;y+=3)for(let x=0;x<c.width;x+=2){
          const i=(y*c.width+x)*4;h=Math.imul(h^dat[i],16777619);h=Math.imul(h^dat[i+1],16777619);h=Math.imul(h^dat[i+2],16777619);
        }
        return h>>>0;
      };
      const dispatch=id=>$(id).dispatchEvent(new Event('change'));
      $('clip').value='facing';dispatch('clip');
      const ds=[];
      for(let i=0;i<8;i++){
        $('dirrow').children[i].click();ds.push(signature());
      }
      const keys=Array.from($('clip').options,x=>x.value).filter(x=>x!=='facing');
      const byclip={};
      for(const clip of keys){
        $('clip').value=clip;dispatch('clip');
        const n=Number($('scrub').max)+1, result=[];
        for(let i=0;i<n;i++){result.push(signature());$('next').click();}
        byclip[clip]=new Set(result).size;
      }
      return {uniqueEightFacingCanvasRenders:new Set(ds).size,clipCanvasUniqueCounts:byclip};
    },name);
    assert.equal(resultForName.uniqueEightFacingCanvasRenders,8,name+' facing renders');
    assert(Object.values(resultForName.clipCanvasUniqueCounts).every(n=>n>=3),name+' distinct clip draws');
    result[name]=resultForName;
  }
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
 console.log(JSON.stringify({file:'maple-wind-preview.html',offline:true,assets:result},null,2));
}finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

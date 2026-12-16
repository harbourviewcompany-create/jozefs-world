/* Jozef's World HQ // interactive globe cross-browser and phone smoke. */
'use strict';
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{
 const loc=new URL(req.url,'http://localhost');
 const file=path.resolve(root,'.'+decodeURIComponent(loc.pathname),(loc.pathname.endsWith('/')?'index.html':''));
 if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
 fs.readFile(file,(e,body)=>{res.writeHead(e?404:200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});res.end(e?'Missing':body);});
});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const url='http://127.0.0.1:'+server.address().port+'/';
 try{
  for(const engine of (process.env.HQ_BROWSERS||'chromium,webkit').split(',')){
   const browser=await ({chromium,webkit})[engine].launch();
   try{
    for(const viewport of [{width:320,height:568},{width:390,height:844},{width:844,height:390},{width:1440,height:900}]){
     const page=await browser.newPage({viewport,reducedMotion:'reduce',hasTouch:true});
     const errors=[];page.on('pageerror',e=>errors.push(e.message));
     await page.goto(url,{waitUntil:'domcontentloaded'});
     await page.waitForFunction(()=>Boolean(window.JozefWorldCore?.progress),null,{timeout:15000});
     const world=page.locator('#jw-worldcore');
     assert.ok(await world.isVisible(),'new HQ is the first usable game surface');
     const box=await world.boundingBox();
     assert.ok(box.width<=viewport.width+1,'3D HQ fits viewport');
     assert.ok(box.y<160,'globe starts above the fold; top='+box.y+' viewport='+viewport.width+'x'+viewport.height);
     assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal scroll');
     const state=await page.evaluate(()=>window.JozefWorldCore.progress());
     assert.equal(state.selected,'video-chat');
     assert.equal(await page.locator('.studio-hero').isVisible(),false,'old marketing hero remains optional');
     assert.ok(state.webgl||state.fallback,'game is usable even without graphics support');
     const gpuAvailable=await page.evaluate(()=>{
       try{return Boolean(document.createElement('canvas').getContext('webgl'));}catch(_){return false;}
     });
     if(gpuAvailable)assert.equal(state.webgl,true,'WebGL renderer failed: '+(state.rendererError||'unknown'));

     if(viewport.width<=700){
      const fits=await page.evaluate(()=>{
       const p=document.querySelector('#jw-worldcore-detail').getBoundingClientRect();
       return ['jw-worldcore-prev','jw-worldcore-next'].every(id=>{const r=document.getElementById(id).getBoundingClientRect();return r.left>=p.left-1&&r.right<=p.right+1&&r.width>=44&&r.height>=44;});
      });
      assert.ok(fits,'both destination arrows fit panel with 44px touch targets');
      await page.locator('#jw-explore').click();
      const dialog=page.locator('.studio-command[open]');
      assert.ok(await dialog.isVisible(),'Explore opens usable navigation');
      const scroll=await page.locator('.studio-command-options').evaluate(el=>({height:el.clientHeight,full:el.scrollHeight,overflow:getComputedStyle(el).overflowY}));
      assert.ok(scroll.height>0&&scroll.full>scroll.height&&/auto|scroll/.test(scroll.overflow),'long menu scrolls independently');
      await page.locator('.studio-command-close').click();
      await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
      const clear=await page.evaluate(()=>{const foot=document.querySelector('body>footer'),dock=document.querySelector('#jw-family-dock:not([hidden])');return !foot||!dock||foot.getBoundingClientRect().bottom<=dock.getBoundingClientRect().top+2});
      assert.ok(clear,'footer can scroll completely clear of fixed dock');
      await page.evaluate(()=>window.scrollTo(0,0));
     }
     await page.locator('#jw-worldcore-next').click();
     assert.equal(await page.locator('#jw-worldcore-selected-title').textContent(),'Together','next plate previews without navigating');
     await page.locator('#jw-worldcore-prev').click();
     assert.equal(await page.locator('#jw-worldcore-selected-title').textContent(),'Video Chat');
     const nextBox=await page.locator('#jw-worldcore-enter').boundingBox();
     assert.ok(nextBox.height>=40,'primary CTA stays tappable');
     await page.locator('#jw-worldcore-list-toggle').click();
     assert.equal(await page.locator('#jw-worldcore-index button').count(),12,'all plates in the accessible index');
     const indexDebug=await page.evaluate(()=>{
       const box=document.querySelector('#jw-worldcore-index');
       const button=box.querySelector('button[data-world="1"]');
       return {hidden:box.hidden,display:getComputedStyle(box).display,
         buttonDisplay:getComputedStyle(button).display,
         buttonVisibility:getComputedStyle(button).visibility,
         parentOverflow:getComputedStyle(document.querySelector('#jw-worldcore')).overflow,
         rect:button.getBoundingClientRect().toJSON()};
     });
     assert.ok(await page.locator('#jw-worldcore-index button[data-world="1"]').isVisible(),'index tile visible: '+JSON.stringify(indexDebug));
     await page.locator('#jw-worldcore-index button[data-world="1"]').click();
     assert.equal(await page.locator('#jw-worldcore-selected-title').textContent(),'Together');
     await page.locator('#jw-worldcore-index button[data-world="0"]').click();
     assert.equal(await page.locator('#jw-worldcore-selected-title').textContent(),'Video Chat');
     if(!state.fallback){
      const canvas=page.locator('#jw-worldcore-canvas');
      await canvas.focus();
      await page.keyboard.press('ArrowRight');
      await page.keyboard.press('ArrowUp');
      assert.ok(await canvas.isVisible(),'webgl canvas still interactive');
      assert.ok((await canvas.boundingBox()).width>140,'touch target is usefully sized');
     }
     await Promise.all([page.waitForURL('**/family-video.html'),page.locator('#jw-worldcore-enter').click()]);
     assert.equal(new URL(page.url()).pathname,'/family-video.html','Video Chat opens its real full-screen route');
     await page.goBack({waitUntil:'domcontentloaded'});
     await page.waitForFunction(()=>document.querySelector('#home').classList.contains('active'),null,{timeout:7000});
     await page.locator('#jw-worldcore-dashboard').click();
     assert.ok(await page.locator('.hq-launchpad').isVisible(),'legacy launchpad remains accessible behind dashboard');
     assert.equal(await page.locator('.hq-launchpad a').count(),6);
     assert.ok(await page.locator('.hq-details').isVisible());
     await page.locator('#jw-worldcore-dashboard').click();
     assert.equal(await page.locator('.hq-launchpad').isVisible(),false);
     assert.deepEqual(errors,[],'no JavaScript crashes');
     console.log(engine+' '+viewport.width+'x'+viewport.height+' WORLD CORE PASS');
     await page.close();
     if(viewport.width===390){
      const stadium=await browser.newPage({viewport,hasTouch:true});
      const arenaErrors=[];stadium.on('pageerror',e=>arenaErrors.push(e.message));
      await stadium.addInitScript(()=>{
       window.__fieldMarks=[];
       const proto=CanvasRenderingContext2D.prototype;
       for(const name of ['strokeRect','fillRect','ellipse']){
        const original=proto[name];
        proto[name]=function(...args){if(this.canvas.id==='field'){
         const marks=window.__fieldMarks;if(marks.length>=6000)marks.shift();
         marks.push({name,args:args.slice(0,4)});
        }return original.apply(this,args)};
       }
      });
      await stadium.goto(new URL('jozefworld-sports.html?sport=football',url).href);
      await stadium.waitForFunction(()=>window.__fieldMarks.some(m=>m.name==='fillRect'&&m.args[0]===.035&&m.args[2]===.09));
      const football=await stadium.evaluate(()=>window.__fieldMarks.slice());
      assert.ok(!football.some(m=>m.name==='strokeRect'&&m.args[0]===.035&&m.args[2]===.11),'football does not draw soccer penalty boxes');
      assert.ok(!football.some(m=>m.name==='ellipse'&&m.args[0]===.5&&m.args[1]===.5&&m.args[2]===.12),'football does not draw soccer center circle');
      const headerClear=await stadium.evaluate(()=>{const link=document.querySelector('#jw-universe-link'),reset=document.querySelector('#reset');if(!link||!reset)return false;const a=link.getBoundingClientRect(),b=reset.getBoundingClientRect();return link.parentElement.tagName==='HEADER'&&(a.bottom<=b.top||a.top>=b.bottom||a.right<=b.left||a.left>=b.right)});
      assert.ok(headerClear,'family hub and restart do not overlap');
      await stadium.locator('[data-sport="soccer"]').click();
      await stadium.waitForFunction(()=>window.__fieldMarks.some(m=>m.name==='strokeRect'&&m.args[0]===.035&&m.args[2]===.11));
      assert.deepEqual(arenaErrors,[],'stadium has no page errors');
      await stadium.close();
     }
    }
   }finally{await browser.close();}
  }
 }finally{await new Promise(resolve=>server.close(resolve));}
})().catch(e=>{console.error(e);process.exitCode=1;});

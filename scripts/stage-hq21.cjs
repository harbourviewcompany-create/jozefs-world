// Explicit artifact migration. Source game pages remain intact for existing regression suites.
'use strict';
const fs=require('node:fs'),path=require('node:path');
function replaceOnce(s,a,b){if(s.split(a).length!==2)throw Error('Unexpected source anchor: '+a);return s.replace(a,b);}
function stage({launcher,script,classic,world,worker}){
 if(classic!==world)throw Error('Legacy entrypoint divergence');
 const ids=[...classic.matchAll(/<section\s+id="([^"]+)"[^>]*class="[^"]*\bsection\b/g)].map(m=>m[1]).filter(id=>id!=='home');
 const categories=['play','world','club','family'];
 if(!ids.includes('arena')||!ids.includes('versus')||!ids.includes('club'))throw Error('Legacy route set incomplete');
 let page=launcher.replaceAll('href="index.html#','href="classic.html#');
 for(const id of categories)page=replaceOnce(page,'href="#'+id+'" data-category','href="#hq-'+id+'" data-category');
 page=replaceOnce(page,'<script src="hq21.js" defer></script>','<link rel="manifest" href="manifest.webmanifest"><script src="hq21-entry.js"></script><script src="hq21.js" defer></script>');
 // Explicit primary home and classic links remain native anchors.
 // Old deep links keep their exact hash and query when routed to the classic app.
 const entry='(()=>{const legacy='+JSON.stringify(ids)+';const hash=location.hash.slice(1);if(legacy.includes(hash)){const target=new URL("classic.html",location.href);target.search=location.search;target.hash=hash;location.replace(target.href);}})();\n';
 let stagedScript=replaceOnce(script,"const raw=location.hash.slice(1),id=categories.includes(raw)?raw:'play';","const raw=location.hash.slice(1).replace(/^hq-/,''),id=categories.includes(raw)?raw:'play';");
 stagedScript=replaceOnce(stagedScript," const concept=new URLSearchParams(location.search).get('concept');if(['library','posters','rail','atlas'].includes(concept))document.body.dataset.concept=concept;"," // Development layouts are not shipped.");
 stagedScript=replaceOnce(stagedScript,"window.addEventListener('pageshow',activate);","window.addEventListener('pageshow',activate);\n if('serviceWorker' in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>{}),{once:true});");
 // Add a return link only on the old HQ surface, avoiding game control overlays.
 const archived=replaceOnce(classic,"<div class=\"nav-brand\"><span class=\"studio-brand-mark\" aria-hidden=\"true\">J<span>11</span></span><span class=\"studio-brand-title\">JOZEF <b>FC</b><small>THE FUTURE IS OURS</small></span></div>","<a class=\"nav-brand\" id=\"hq21-return\" href=\"./index.html#hq-play\" aria-label=\"Return to new HQ\" style=\"min-height:44px;text-decoration:none\"><span class=\"studio-brand-mark\" aria-hidden=\"true\">J<span>11</span></span><span class=\"studio-brand-title\">JOZEF <b>FC</b><small>BACK TO HQ</small></span></a>");
 let cache=replaceOnce(worker,"const CACHE='jozef-fc-app-shell-v194';","const CACHE='jozef-fc-app-shell-v196';");
 cache=replaceOnce(cache,"'./','./index.html','./world.html',","'./','./index.html','./world.html','./classic.html','./hq21.html','./hq21.js','./hq21.css','./hq21-pitch.svg','./hq21-entry.js',");
 return {'index.html':page,'world.html':page,'hq21.html':page,'classic.html':archived,'hq21.js':stagedScript,'hq21-entry.js':entry,'sw.js':cache};
}
function run(root){const read=name=>fs.readFileSync(path.join(root,name),'utf8');const outputs=stage({launcher:read('hq21.html'),script:read('hq21.js'),classic:read('index.html'),world:read('world.html'),worker:read('sw.js')});for(const [name,data] of Object.entries(outputs))fs.writeFileSync(path.join(root,name),data);fs.rmSync(path.join(root,'hq21-concepts.html'),{force:true});if(!fs.existsSync(path.join(root,'jozefworld-shared.html')))throw Error('Secure entry missing from staged artifact');return Object.keys(outputs);}
if(require.main===module){const root=path.resolve(process.argv[2]||'');if(root===path.resolve(__dirname,'..')||!process.argv[2])throw Error('Use an isolated staged artifact directory, not repository root');console.log(run(root));}
module.exports={stage,run};

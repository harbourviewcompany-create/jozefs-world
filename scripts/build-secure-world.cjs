// Generate the actual private shared-world page from the classic game's markup.
// The production route and local acceptance tests use this same function.
const fs=require('node:fs'),path=require('node:path');
function renderSharedPage(source){
 if(!source.includes('id="game"')||!source.includes('id="bw-adventure"'))throw Error('Unexpected game markup');
 const markup=source.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<head(?:\s[^>]*)?>/i,head=>head+'\n<script>(function(){let value=new URLSearchParams(location.hash.slice(1)).get("join");if(location.hash)history.replaceState(null,"",location.pathname+location.search);window.JWConsumeInvitation=function(){const token=value;value=null;delete window.JWConsumeInvitation;return /^[a-f0-9]{64}$/.test(token||"")?token:null;};})();</script>');
 const sharedMarkup=markup.replace('href="./block-world-select.html" aria-label="Choose 2D or 3D mode">MODE','href="./block-world-select.html" aria-label="Open separate classic game modes">CLASSIC MODES').replace('href="./jozefworld-sports.html">⚽ SPORTS STADIUMS','href="./jozefworld-sports.html?from=shared">⚽ SEPARATE STADIUM').replace('href="./block-world-3d.html" aria-label="Play JozefWorld in full 3D">▣ PLAY 3D','href="./block-world-3d.html" aria-label="Open separate 3D world">▣ 3D PREVIEW');
 const journey='<details id="jw-journey" class="bw-menu-panel"><summary>OUR WORLD · JOURNEY</summary><p id="jw-journey-team">Connecting private world…</p><h3 id="jw-journey-objective">Continue your adventure</h3><p id="jw-journey-mission"></p><p id="jw-journey-settlement"></p><p id="jw-journey-pitch"></p><p id="jw-journey-rewards" role="status"></p><button id="jw-journey-journal" type="button">OPEN ADVENTURE JOURNAL</button><button id="jw-journey-play" type="button" disabled>PLAY VILLAGE CUP TOGETHER</button><a class="bw-hq-link" href="./shared-world-lodge.html">FAMILY LODGE · SAVE AND LEAVE</a><p id="jw-journey-travel" role="status"></p><small>Village Cup is part of your private world. Standalone stadium games have separate saves and rewards.</small></details>';
 if(!sharedMarkup.includes('<div id="toolbar-extra" hidden>'))throw Error('Shared-world journey mount missing');
 const withJourney=sharedMarkup.replace('<div id="toolbar-extra" hidden>','<div id="toolbar-extra" hidden>'+journey);
 const entry=[
 '<script>window.JWSecureOnly=true;window.JWSharedEntrypoint=true;</script>',
 '<style>#jw-shared-gate{position:fixed;inset:0;z-index:100000;background:#071d31;display:grid;place-items:center;padding:24px;color:white;font:16px system-ui}#jw-shared-gate[hidden]{display:none!important}#jw-shared-gate article{max-width:400px;border:1px solid #6198bd;border-radius:16px;padding:24px;background:#10364c}#jw-shared-gate button{display:block;margin:12px 0;min-height:44px}#bw-role-chooser,#coop-open,#coop-host,#coop-join,#coop-share,#coop-disconnect,#bw-cloud-login,#bw-cloud-restore,#bw-cloud-panel button[onclick],#reset,#btn-switch,#bw-backup-import,#bw-backup-now,#bw-backup-export{display:none!important}</style>',
 '<section id="jw-shared-gate" role="dialog" aria-modal="true" aria-label="Private shared world"><article><h1>JozefWorld</h1><p id="jw-shared-gate-status" role="status">Connecting your private world…</p><button id="jw-shared-retry" type="button">Try again</button><a href="./index.html">Return to HQ</a><p id="jw-travel-status" role="status" aria-live="polite"></p></article></section>',
 '<script src="./secure-world-config.js"></script>',
 '<script src="./vendor/jw-supabase-2.118.0.js"></script>',
 '<script src="./block-world-art-engine.js"></script>',
 '<script src="./block-world-construction.js"></script>',
 '<script src="./block-world-engine.js"></script>',
 '<script src="./block-world-coop.js"></script>',
 '<script src="./block-world-ui.js"></script>',
 '<script src="./block-world-adventure.js"></script>',
 '<script type="module" src="./src/secure-world-entry.mjs"></script>'
 ].join('\n');
 return withJourney.replace('</body>',entry+'\n</body>');
}
if(require.main===module){const root=path.resolve(__dirname,'..');const out=process.argv[2]?path.resolve(process.argv[2]):path.join(root,'jozefworld-shared.html');fs.writeFileSync(out,renderSharedPage(fs.readFileSync(path.join(root,'block-world.html'),'utf8')));}
module.exports={renderSharedPage};

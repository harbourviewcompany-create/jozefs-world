// World20 PP1: static dependency audit; no browser, credentials, or player data.
// Lexical inventory only; not a complete JS/HTML parser or network trace.
function resolveRef(owner,raw,tracked,generated){
 if(/^(https?:)?\/\//i.test(raw)){const m=raw.match(/^(https?:)?\/\/([^/?#]+)([^?#]*)/i);if(!m||m[2].includes('@'))return {kind:'unresolved',target:'redacted-url'};return {kind:'external',target:(m[1]||'https:')+'//'+m[2]+m[3]};}
 if(/^(data:|blob:|mailto:|tel:|#)/i.test(raw))return {kind:'non-file',target:raw.startsWith('#')?'same-page':raw.split(':')[0]};
 const clean=raw.split(/[?#]/)[0];if(!clean)return {kind:'non-file',target:'same-page'};
 const bits=clean.startsWith('/')?[]:owner.split('/').slice(0,-1);
 for(const bit of clean.split('/')){if(!bit||bit==='.')continue;if(bit==='..'){if(!bits.length)return {kind:'unresolved',target:'outside-root'};bits.pop();}else bits.push(bit);}
 let target=bits.join('/');if(!target||clean.endsWith('/'))target=(target?target+'/':'')+'index.html';
 return {kind:tracked.has(target)?'tracked':generated.has(target)?'generated':'unresolved',target};
}
function scanFile(owner,source,tracked,generated){
 const rows=[];const add=(type,raw,pos)=>{if(!raw||raw.length>2048)return;const x=resolveRef(owner,raw,tracked,generated);rows.push({source:owner,line:source.slice(0,pos).split('\n').length,type,...x});};
 if(/\.(html|js|mjs|cjs|ts)$/.test(owner)){
  for(const m of source.matchAll(/<(script|link|img|audio|video|source|a)\b[^>]*?\b(src|href|poster)\s*=\s*["']([^"']+)["']/gi))add(m[1].toLowerCase()==='a'?'navigation':'markup-'+m[1].toLowerCase(),m[3],m.index);
  for(const m of source.matchAll(/\b(?:import\s*(?:[^;\n]*?\s+from\s*)?|export\s+[^;\n]*?\s+from\s*|import\s*\(\s*)["']([^"']+)["']/g)){
   if(/^(?:\.|\/|https?:)/.test(m[1]))add('module',m[1],m.index);else rows.push({source:owner,line:source.slice(0,m.index).split('\n').length,type:'module',kind:'package',target:m[1]});
  }
 }
 if(/\.(css|html)$/.test(owner))for(const m of source.matchAll(/url\(\s*["']?([^"')\s]+)["']?\s*\)/gi))add('css-url',m[1],m.index);
 const seen=new Set();return rows.filter(x=>{const k=JSON.stringify(x);if(seen.has(k))return false;seen.add(k);return true;});
}
if(typeof module!=='undefined')module.exports={resolveRef,scanFile};

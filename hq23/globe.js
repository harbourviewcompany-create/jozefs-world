/* Isolated textured renderer derived from native world-core.js at d14a2edbc60b8d2993fa79ca1762ae5d7b300f8b. */
(function(root){
'use strict';
const PHI=(1+Math.sqrt(5))/2;
const V=[
 [-1,PHI,0],[1,PHI,0],[-1,-PHI,0],[1,-PHI,0],
 [0,-1,PHI],[0,1,PHI],[0,-1,-PHI],[0,1,-PHI],
 [PHI,0,-1],[PHI,0,1],[-PHI,0,-1],[-PHI,0,1]
];
const norm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l)};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const add=(a,b,s=1)=>[a[0]+b[0]*s,a[1]+b[1]*s,a[2]+b[2]*s];
const DESTINATIONS=root.HQ23Routes.routes.map((entry,i)=>({...entry,normal:norm(V[i]),color:'#c7f33b'}));
/* Truncated icosahedron: 12 pentagons + 20 hexagons, shared edge vertices. */
function buildFaces(){
 const edges=V.map((a,i)=>V.map((b,j)=>({j,d:Math.hypot(...add(a,b,-1))})).filter(x=>x.j!==i));
 const edgeLength=Math.min(...edges.flat().map(x=>x.d));
 const adj=edges.map(a=>a.filter(x=>Math.abs(x.d-edgeLength)<1e-5).map(x=>x.j));
 const q=(i,j)=>norm(add(V[i].map(x=>2*x),V[j]));
 const sorted=(vertices,n)=>{const pole=Math.abs(n[1])>.93?[1,0,0]:[0,1,0],u=norm(cross(pole,n)),v=norm(cross(n,u));return [...vertices].sort((a,b)=>Math.atan2(dot(a,v),dot(a,u))-Math.atan2(dot(b,v),dot(b,u)));};
 const faces=V.map((a,i)=>({normal:norm(a),vertices:sorted(adj[i].map(j=>q(i,j)),norm(a)),route:i}));
 for(let i=0;i<V.length;i++)for(const j of adj[i])if(j>i)for(const k of adj[j])if(k>j&&adj[i].includes(k)){
  const n=norm(add(add(V[i],V[j]),V[k]));
  // Deterministic artwork inheritance from one adjacent destination.
  const route=[i,j,k][faces.length%3];
  faces.push({normal:n,vertices:sorted([q(i,j),q(j,i),q(j,k),q(k,j),q(k,i),q(i,k)],n),route});
 }
 if(faces.length!==32||faces.filter(f=>f.vertices.length===5).length!==12)throw Error('Invalid football topology');
 return faces;
}
const FACES=buildFaces();
// Art-directed front hemisphere: central hexagonal town, voxel left, football
// upper-left, castle upper-right, arena right, club lower-right, valley lower-left.
const HERO_FACE=28;
for(const [index,route] of [[HERO_FACE,0],[29,1],[5,3],[17,5],[9,7],[25,9],[4,4]])FACES[index].route=route;
// Keep every genuine route reachable even when the front composition is curated.
const unused=FACES.map((_,i)=>i).filter(i=>![HERO_FACE,29,5,17,9,25,4].includes(i));
for(let r=0;r<DESTINATIONS.length;r++)if(!FACES.some(f=>f.route===r)){
 const i=unused.find(i=>FACES.filter(f=>f.route===FACES[i].route).length>1);
 if(i===undefined)throw Error('No spare globe face');FACES[i].route=r;
}
const PRIMARY_FACE=DESTINATIONS.map((_,r)=>r===0?HERO_FACE:FACES.findIndex(f=>f.route===r&&f.vertices.length===6)>=0?FACES.findIndex(f=>f.route===r&&f.vertices.length===6):FACES.findIndex(f=>f.route===r));
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const rotate=(v,yaw,pitch)=>{
 const x=v[0]*Math.cos(yaw)+v[2]*Math.sin(yaw),
       z=v[2]*Math.cos(yaw)-v[0]*Math.sin(yaw);
 return [x,v[1]*Math.cos(pitch)-z*Math.sin(pitch),v[1]*Math.sin(pitch)+z*Math.cos(pitch)];
};
const unrotate=(v,yaw,pitch)=>{
 const y=v[1]*Math.cos(pitch)+v[2]*Math.sin(pitch),
       z=v[2]*Math.cos(pitch)-v[1]*Math.sin(pitch);
 return [v[0]*Math.cos(yaw)-z*Math.sin(yaw),y,v[0]*Math.sin(yaw)+z*Math.cos(yaw)];
};
function hitTest(nx,ny,yaw,pitch){
 const rr=nx*nx+ny*ny;if(rr>1)return -1;
 const ray=unrotate([nx,ny,Math.sqrt(1-rr)],yaw,pitch);
 let best=-1,score=0;
 for(let i=0;i<FACES.length;i++){
  const s=dot(ray,FACES[i].normal);
  if(s>score){score=s;best=i;}
 }
 return best;
}
function plateGeometry(face,sculpted=null){
 const {normal,vertices:corners}=face;
 const point=(corner,r,height)=>norm(add(normal.map(x=>x*(1-r)),corner,r)).map(x=>x*height);
 const rings=[[.991,1.008,.04],[.964,1.032,.15],[.928,1.052,.42],[.895,1.064,.65],[.86,1.073,.82],[.823,1.08,.98],[.805,1.081,1]];
 const positions=[],normals=[],tints=[];
 function triangle(a,b,c,fa,fb,fc){let n=norm(cross(add(b,a,-1),add(c,a,-1)));if(dot(n,normal)<0)n=n.map(x=>-x);for(const [p,t] of [[a,fa],[b,fb],[c,fc]]){positions.push(...p);normals.push(...n);tints.push(t);}}
 for(let k=0;k<rings.length-1;k++){const [r1,h1,f1]=rings[k],[r2,h2,f2]=rings[k+1];for(let i=0;i<corners.length;i++){const a=corners[i],b=corners[(i+1)%corners.length],p1=point(a,r1,h1),p2=point(b,r1,h1),q1=point(a,r2,h2),q2=point(b,r2,h2);triangle(p1,p2,q1,f1,f1,f2);triangle(p2,q2,q1,f1,f2,f2);}}
 if(sculpted){
  for(let i=0;i<sculpted.positions.length;i+=3){
   positions.push(sculpted.positions[i],sculpted.positions[i+1],sculpted.positions[i+2]);
   normals.push(sculpted.normals[i],sculpted.normals[i+1],sculpted.normals[i+2]);tints.push(1);
  }
 }else for(let i=0;i<corners.length;i++)triangle(point(corners[i],.805,1.081),point(corners[(i+1)%corners.length],.805,1.081),normal.map(x=>x*1.088),1,1,1);
 return {positions:new Float32Array(positions),normals:new Float32Array(normals),tints:new Float32Array(tints)};
}
function sphereGeometry(){
 const vertices=[],normals=[],tints=[],r=.975,lat=28,lon=48;
 for(let y=0;y<lat;y++)for(let x=0;x<lon;x++){
  const sample=(row,col)=>{const t=row/lat*Math.PI,p=col/lon*Math.PI*2;
   return [Math.sin(t)*Math.cos(p),Math.cos(t),Math.sin(t)*Math.sin(p)];};
  const a=sample(y,x),b=sample(y+1,x),c=sample(y,x+1),d=sample(y+1,x+1);
  for(const p of [a,b,c,c,b,d]){vertices.push(...p.map(v=>v*r));normals.push(...p);tints.push(1);}
 }
 return {positions:new Float32Array(vertices),normals:new Float32Array(normals),tints:new Float32Array(tints)};
}
function glRenderer(canvas,onTexture){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,powerPreference:'low-power'})
 ||canvas.getContext('experimental-webgl',{alpha:true,antialias:true,depth:true});
 if(!gl)return null;
 const vertex=`attribute vec3 p;attribute vec3 n;attribute float bevel;
 uniform vec2 rotation;uniform float scale;uniform mediump float selected;uniform vec3 plateU;uniform vec3 plateV;uniform vec2 plateExtent;varying mediump vec2 artUV;
 varying mediump vec3 normal;varying mediump vec3 point;varying mediump float finish;
 void main(){
 float cy=cos(rotation.x),sy=sin(rotation.x),cx=cos(rotation.y),sx=sin(rotation.y);
 vec3 position=p*(1.0+selected*.018);
 vec3 a=vec3(position.x*cy+position.z*sy,position.y,position.z*cy-position.x*sy);
 vec3 b=vec3(a.x,a.y*cx-a.z*sx,a.y*sx+a.z*cx);
 vec3 nn=vec3(n.x*cy+n.z*sy,n.y,n.z*cy-n.x*sy);
 normal=normalize(vec3(nn.x,nn.y*cx-nn.z*sx,nn.y*sx+nn.z*cx));
 point=b;finish=bevel;artUV=vec2(.5)+vec2(dot(p,plateU),dot(p,plateV))/plateExtent*.48;
 gl_Position=vec4(b.xy*scale,-b.z*.24,1.);
 }`;
 const fragment=`precision mediump float;
 uniform vec3 color;uniform float core;uniform float selected;uniform float time;uniform sampler2D art;uniform float hasArt;uniform float sculpted;varying vec2 artUV;
 varying vec3 normal;varying vec3 point;varying float finish;
 void main(){
  vec3 n=normalize(normal);
  vec3 keyDir=normalize(vec3(-.58,.76,1.08));
  vec3 fillDir=normalize(vec3(.79,-.32,.62));
  float key=max(dot(n,keyDir),0.);
  float fill=max(dot(n,fillDir),0.);
  float fresnel=pow(1.-clamp(n.z,0.,1.),3.);
  float specA=pow(max(dot(reflect(-keyDir,n),vec3(0.,0.,1.)),0.),31.);
  float specB=pow(max(dot(reflect(-fillDir,n),vec3(0.,0.,1.)),0.),84.);
  float reflection=pow(max(1.-abs(point.y*.95+point.x*.42),0.),8.);
  float grain=sin(point.x*312.+sin(point.y*198.)*.9)*sin(point.y*347.)*.011;
  vec3 metal=vec3(.035,.083,.116)*(0.45+key*.9+fill*.25);
  metal+=vec3(.20,.42,.56)*fresnel*.62+vec3(.6,.84,.92)*specA*.55;
  metal+=vec3(.21,.34,.38)*specB*.34+reflection*vec3(.035,.083,.11);
  vec3 result;
  if(core>.5){
   float longitude=atan(point.x,point.z);
   float parallel=acos(clamp(point.y,-1.,1.));
   float seams=pow(abs(sin(longitude*17.)),65.)*.24
              +pow(abs(sin(parallel*22.)),80.)*.18;
   float micro=sin(longitude*138.)*sin(parallel*122.)*.017;
   vec3 carbon=vec3(.009,.027,.042)+metal*.44;
   carbon+=vec3(micro+grain);
   carbon=mix(carbon,vec3(.018,.078,.106),clamp(seams,0.,.65));
   carbon+=vec3(.036,.10,.12)*fresnel+vec3(.12,.31,.42)*specA*.48;
   result=carbon;
  }else{
   float gasket=1.-smoothstep(.10,.29,finish);
   float frame=smoothstep(.17,.36,finish)*(1.-smoothstep(.76,.98,finish));
   float edge=exp(-pow((finish-.67)*13.,2.));
   float face=smoothstep(.85,.99,finish);
   float machining=sin(point.x*240.+point.y*75.)*.011;
   vec3 titanium=metal*.66+vec3(.19,.185,.155)*(.45+key*.55)+vec3(.30,.26,.18)*specA*.35;
   vec3 enamel=vec3(.045,.085,.115)+color*.30;
   enamel*=.62+key*.54+fill*.16;
   enamel+=vec3(.12,.21,.24)*specA*.24+vec3(grain+machining);
   vec3 scene=texture2D(art,clamp(artUV,0.,1.)).rgb;float artLight=mix(.75+key*.30,.57+key*.49+fill*.12,sculpted);enamel=mix(enamel,scene*artLight,hasArt);result=mix(titanium,enamel,face);
   result=mix(result,vec3(.006,.017,.025),gasket);
   result+=frame*vec3(.065,.11,.135)*specB;
   result+=edge*mix(vec3(.39,.38,.29),color,selected)*(0.38+selected*1.15);result=mix(result,vec3(.68,.93,.10),frame*selected*.77);
   result+=face*color*selected*(.095+.055*sin(time*2.2));
   result+=fresnel*color*.05;
  }
  result+=grain*.35;
  gl_FragColor=vec4(clamp(result,0.,1.),1.);
 }`;
 function shader(type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)||'Shader compile failed');return sh;}
 const prog=gl.createProgram();gl.attachShader(prog,shader(gl.VERTEX_SHADER,vertex));gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,fragment));gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error('Unable to link world-core shader');
 gl.useProgram(prog);
 const attr={p:gl.getAttribLocation(prog,'p'),n:gl.getAttribLocation(prog,'n'),bevel:gl.getAttribLocation(prog,'bevel')};
 const uniforms={rotation:gl.getUniformLocation(prog,'rotation'),scale:gl.getUniformLocation(prog,'scale'),color:gl.getUniformLocation(prog,'color'),core:gl.getUniformLocation(prog,'core'),selected:gl.getUniformLocation(prog,'selected'),time:gl.getUniformLocation(prog,'time'),plateU:gl.getUniformLocation(prog,'plateU'),plateV:gl.getUniformLocation(prog,'plateV'),plateExtent:gl.getUniformLocation(prog,'plateExtent'),art:gl.getUniformLocation(prog,'art'),hasArt:gl.getUniformLocation(prog,'hasArt'),sculpted:gl.getUniformLocation(prog,'sculpted')};
 const createMesh=geo=>{
  const make=data=>{const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);return buffer;};
  return {b:[make(geo.positions),make(geo.normals),make(geo.tints)],count:geo.tints.length};
 };


 // Build-generated palette textures are independent of browser image/canvas conversion.
 // Decode only integer bytes; no driver-dependent CanvasImageSource or mipmap upload.
 let disposed=false;const textures=new Map();const blank=gl.createTexture();let textureLoadComplete=false;
 function configureTexture(texture,width,height,bytes){
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
  const error=gl.getError();if(error!==gl.NO_ERROR)throw Error('Texture upload GL error '+error);
 }
 configureTexture(blank,1,1,new Uint8Array([0,0,0,255]));
 const textureNames=[...new Set(DESTINATIONS.map(d=>d.art))];
 for(const name of textureNames)textures.set(name,{texture:gl.createTexture(),ready:false,error:null,sourceMean:0,sourceRange:0});
 async function loadTexturePack(){
  try{
   const url=new URL('hq23/art/textures.json',document.baseURI);
   const response=await fetch(url,{cache:'default'});if(!response.ok)throw Error('Texture manifest HTTP '+response.status);
   const manifest=await response.json();
   if(manifest.version!==1||manifest.width!==128||manifest.height!==128||!manifest.assets)throw Error('Invalid texture manifest');
   await Promise.all(textureNames.map(async name=>{
    const entry=textures.get(name);
    try{
     const info=manifest.assets[name];if(!info||info.bytes!==17160||!/^[a-f0-9]{64}$/.test(info.sha256))throw Error('Invalid manifest entry');
     const result=await fetch(new URL(name+'.hqt',url));if(!result.ok)throw Error('Texture HTTP '+result.status);
     const bytes=new Uint8Array(await result.arrayBuffer());
     if(bytes.length!==17160||String.fromCharCode(...bytes.subarray(0,4))!=='HQ23'||bytes[4]!==128||bytes[5]!==128||bytes[6]!==0||bytes[7]!==1)throw Error('Invalid palette texture header');
     if(!root.crypto?.subtle)throw Error('Secure context required for texture integrity');
     const digest=new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes));
     const hash=Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('');
     if(hash!==info.sha256)throw Error('Texture SHA-256 mismatch');
     const rgba=new Uint8Array(128*128*4);let min=255,max=0,sum=0;
     for(let i=0;i<128*128;i++){
      const p=8+bytes[776+i]*3,k=i*4;
      const r=bytes[p],g=bytes[p+1],b=bytes[p+2];rgba[k]=r;rgba[k+1]=g;rgba[k+2]=b;rgba[k+3]=255;
      const l=(r+g+b)/3;min=Math.min(min,l);max=Math.max(max,l);sum+=l;
     }
     entry.sourceMean=sum/(128*128);entry.sourceRange=max-min;
     if(entry.sourceMean<12||entry.sourceRange<20)throw Error('Source raster is blank or uniform');
     if(disposed||gl.isContextLost())return;
     configureTexture(entry.texture,128,128,rgba);entry.ready=true;
    }catch(e){entry.error=String(e.message||e);}
   }));
  }catch(e){for(const entry of textures.values())if(!entry.ready)entry.error=String(e.message||e);}
  finally{textureLoadComplete=true;if(!disposed)onTexture();}
 }
 loadTexturePack();

 const globe=createMesh(sphereGeometry());
 const panels=FACES.map(face=>createMesh(plateGeometry(face)));
 const sculptures=FACES.map(face=>{
  const surface=root.HQ23Relief.sculptSurface({...face,art:DESTINATIONS[face.route].art});
  return {mesh:createMesh(plateGeometry(face,surface)),vertices:surface.positions.length/3,maxHeight:surface.maxHeight};
 });
 const totalSculptedVertices=sculptures.reduce((sum,p)=>sum+p.vertices,0);
 const maxHeight=Math.max(...sculptures.map(p=>p.maxHeight));
 let reliefEnabled=true,sculptureFrame={drawnFaces:0,vertices:0};
 const colors=FACES.map(face=>DESTINATIONS[face.route].color.match(/[a-f\d]{2}/gi).map(x=>parseInt(x,16)/255));
 const rgb=hex=>hex.match(/[a-f\d]{2}/gi).map(x=>parseInt(x,16)/255);
 const frames=FACES.map(face=>{
  const n=face.normal,pole=Math.abs(n[1])>.93?[1,0,0]:[0,1,0],u=norm(cross(pole,n)),v=norm(cross(n,u));
  const inner=face.vertices.map(c=>norm(add(n.map(x=>x*.195),c,.805)).map(x=>x*1.081));
  return {u,v,extent:[Math.max(...inner.map(p=>Math.abs(dot(p,u)))),Math.max(...inner.map(p=>Math.abs(dot(p,v))))]};
 });
 const drawMesh=(mesh,color,core,selected,rotation,scale,time,d)=>{ const {u,v,extent}=d?.frame||{u:[1,0,0],v:[0,1,0],extent:[1,1]},tex=d&&textures.get(d.art);gl.uniform3fv(uniforms.plateU,u);gl.uniform3fv(uniforms.plateV,v);gl.uniform2fv(uniforms.plateExtent,extent);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex?.ready?tex.texture:blank);gl.uniform1i(uniforms.art,0);gl.uniform1f(uniforms.hasArt,tex?.ready?1:0);gl.uniform1f(uniforms.sculpted,d?.sculpted?1:0);
  gl.uniform3fv(uniforms.color,color);gl.uniform1f(uniforms.core,core);gl.uniform1f(uniforms.selected,selected);gl.uniform2fv(uniforms.rotation,rotation);gl.uniform1f(uniforms.scale,scale);gl.uniform1f(uniforms.time,time);
  [attr.p,attr.n,attr.bevel].forEach((location,i)=>{
   gl.bindBuffer(gl.ARRAY_BUFFER,mesh.b[i]);gl.enableVertexAttribArray(location);gl.vertexAttribPointer(location,i===2?1:3,gl.FLOAT,false,0,0);
  });gl.drawArrays(gl.TRIANGLES,0,mesh.count);
 };

 const render=(yaw,pitch,scale,selected,time)=>{
  if(gl.isContextLost())return false;
  gl.useProgram(prog);gl.viewport(0,0,canvas.width,canvas.height);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.disable(gl.CULL_FACE);
  const rotation=[yaw,pitch];
  drawMesh(globe,rgb('#112935'),1,0,rotation,scale,time);
  sculptureFrame={drawnFaces:0,vertices:0};
  for(let i=0;i<panels.length;i++){
   const front=rotate(FACES[i].normal,yaw,pitch)[2]>.12;
   const sculpted=reliefEnabled&&front,detail=sculptures[i];
   drawMesh(sculpted?detail.mesh:panels[i],colors[i],0,i===selected?1:0,rotation,scale,time,{...DESTINATIONS[FACES[i].route],frame:frames[i],sculpted});
   if(sculpted){sculptureFrame.drawnFaces++;sculptureFrame.vertices+=detail.vertices;}
  }
  return true;
 };
 const dispose=()=>{disposed=true;for(const t of textures.values())gl.deleteTexture(t.texture);gl.deleteTexture(blank);[globe,...panels,...sculptures.map(s=>s.mesh)].forEach(mesh=>mesh.b.forEach(b=>gl.deleteBuffer(b)));gl.deleteProgram(prog);};
 function inspectCenter(){
  // Synchronous, opt-in acceptance diagnostic only; never read back every animation frame.
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,size=Math.max(8,Math.floor(Math.min(w,h)*.12)),data=new Uint8Array(size*size*4);
  gl.readPixels(Math.floor((w-size)/2),Math.floor((h-size)/2),size,size,gl.RGBA,gl.UNSIGNED_BYTE,data);
  const error=gl.getError();let count=0,sum=0,square=0,opaque=0;
  for(let i=0;i<data.length;i+=4){const l=(data[i]+data[i+1]+data[i+2])/3;sum+=l;square+=l*l;count++;if(data[i+3]>240)opaque++;}
  const mean=sum/count;
  return {mean,standardDeviation:Math.sqrt(Math.max(0,square/count-mean*mean)),opaqueFraction:opaque/count,error};
 }
 return {render,dispose,gl,inspectCenter,reliefStatus:()=>({...sculptureFrame,totalVertices:totalSculptedVertices,maxHeight,mode:reliefEnabled?'art-registered-sculpture':'eco-flat'}),setReliefEnabled:value=>{reliefEnabled=value;},textureStatus:()=>({ready:[...textures.values()].filter(t=>t.ready).length,total:textures.size,complete:textureLoadComplete,errors:[...textures].filter(([,t])=>t.error).map(([name,t])=>({name,error:t.error})),sources:[...textures].map(([name,t])=>({name,mean:t.sourceMean,range:t.sourceRange}))})};
}

let instance=null;function mount(canvas,opts){let renderer=null,frame=0,last=0,yaw=0,pitch=0,selected=0,selectedFace=HERO_FACE,target=null,velocity=[0,0],pointer=null,visible=true,quality=opts.quality,motion=opts.motion,failed=false,intersect=true;const wrap=(a,c)=>a+Math.PI*2*Math.round((c-a)/(Math.PI*2));function active(){return visible&&intersect&&!document.hidden&&!failed&&!!renderer;}function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;}function request(){if(active()&&!frame)frame=requestAnimationFrame(paint);}function fail(){stop();failed=true;renderer?.dispose();renderer=null;opts.onFallback();}function resize(){const size=Math.max(180,Math.min(quality==='eco'?400:760,Math.round(canvas.clientWidth*Math.min(devicePixelRatio||1,quality==='eco'?1:1.65))));if(canvas.width!==size||canvas.height!==size)canvas.width=canvas.height=size;}function paint(t){frame=0;if(!active())return;const dt=last?Math.min(.05,(t-last)/1000):.016;last=t;if(target){const k=motion?1:1-Math.exp(-dt*9);yaw+=(target[0]-yaw)*k;pitch+=(target[1]-pitch)*k;if(Math.abs(target[0]-yaw)+Math.abs(target[1]-pitch)<.003){[yaw,pitch]=target;target=null;}}else if(!pointer&&!motion){yaw+=velocity[0]*dt;pitch+=velocity[1]*dt;velocity=velocity.map(v=>v*Math.exp(-dt*5));if(Math.abs(velocity[0])+Math.abs(velocity[1])<.02)velocity=[0,0];}try{resize();if(!renderer.render(yaw,pitch,.86,selectedFace,t/1000)){fail();return;}}catch{fail();return;}if(target||(!pointer&&Math.abs(velocity[0])+Math.abs(velocity[1])>.02))request();else last=0;}function focus(i,immediate=false,faceIndex=PRIMARY_FACE[i]){selected=i;selectedFace=faceIndex;const n=FACES[faceIndex].normal;target=[wrap(-Math.atan2(n[0],n[2]),yaw),wrap(Math.atan2(n[1],Math.hypot(n[0],n[2])),pitch)];velocity=[0,0];if(immediate||motion){[yaw,pitch]=target;target=null;}request();}function init(){try{renderer=glRenderer(canvas,request);if(!renderer){fail();return;}renderer.setReliefEnabled(quality!=='eco');focus(selected,true,selectedFace);}catch{fail();}}canvas.addEventListener('pointerdown',e=>{if(pointer||!active()||(e.pointerType==='mouse'&&e.button!==0))return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,travel:0};target=null;velocity=[0,0];canvas.setPointerCapture?.(e.pointerId);});canvas.addEventListener('pointermove',e=>{if(pointer?.id!==e.pointerId)return;const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;pointer.travel+=Math.hypot(dx,dy);const k=3.6/Math.max(180,canvas.clientWidth);yaw+=dx*k;pitch+=dy*k;velocity=motion?[0,0]:[dx*k*30,dy*k*30];pointer.x=e.clientX;pointer.y=e.clientY;request();});canvas.addEventListener('pointerup',e=>{if(pointer?.id!==e.pointerId)return;const travel=pointer.travel;pointer=null;if(travel<9){const b=canvas.getBoundingClientRect(),i=hitTest((e.clientX-b.left-b.width/2)/(b.width*.43),-(e.clientY-b.top-b.height/2)/(b.height*.43),yaw,pitch);if(i>=0){opts.onSelect(FACES[i].route);focus(FACES[i].route,false,i);}}request();});for(const event of ['pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{pointer=null;velocity=[0,0];});canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();fail();});canvas.addEventListener('webglcontextrestored',()=>{if(!failed)return;failed=false;opts.onRestore?.();init();});document.addEventListener('visibilitychange',()=>{if(active())request();else stop();});root.addEventListener('resize',request,{passive:true});root.addEventListener('pagehide',()=>{stop();if(renderer){renderer.dispose();renderer=null;}});root.addEventListener('pageshow',e=>{if(e.persisted&&!failed&&!renderer)init();});if(typeof IntersectionObserver==='function')new IntersectionObserver(entries=>{intersect=entries[0].isIntersecting;if(active())request();else stop();}).observe(canvas);init();instance={focus,preferences(q,m){quality=q;motion=m;renderer?.setReliefEnabled(q!=='eco');if(m)velocity=[0,0];request();},setVisible(v){visible=v;if(v)request();else stop();},status:()=>failed?'fallback':renderer?'webgl':'inactive',reliefStatus:()=>renderer?.reliefStatus()||{drawnFaces:0,vertices:0},inspectSurface:()=>{if(!renderer||!active())return null;renderer.render(yaw,pitch,.86,selectedFace,performance.now()/1000);return renderer.inspectCenter();},textureStatus:()=>renderer?.textureStatus()||{ready:0,total:0}};return instance;}root.HQ23Globe={mount,setVisible:v=>instance?.setVisible(v),topology:()=>FACES.map(f=>({route:f.route,vertices:f.vertices.length})),heroFace:HERO_FACE};})(window);
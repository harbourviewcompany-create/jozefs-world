/* Original, low-cost dimensional dioramas layered over the approved scene textures.
   This is genuine extruded geometry, not the full photoreal relief in the concept. */
(function(root,factory){const api=factory();if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.HQ23Relief=api;})(typeof window!=='undefined'?window:globalThis,function(){
'use strict';
const norm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((x,i)=>x-b[i]);
const color=h=>h.match(/../g).map(x=>parseInt(x,16)/255);
const C=Object.fromEntries(Object.entries({stone:'c5aa79',plaster:'d6c59a',roof:'99502f',roofLight:'bd7343',glass:'355d65',wood:'755039',pine:'36532d',leaf:'6f9137',grass:'719448',darkGrass:'4c702c',field:'4d8935',white:'efe5c4',steel:'789099',darkSteel:'394b53',gold:'ceae63',rock:'79868a',rockDark:'53656b',snow:'e4e8e3',water:'4696aa',crystal:'66cde0',amber:'d39b46',shadow:'535045'}).map(([k,v])=>[k,color(v)]));
function scene(kind,seed=1){
 const triangles=[];
 let state=(seed+1)>>>0;
 const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
 const tri=(a,b,c,m)=>triangles.push({a,b,c,color:C[m]||C.stone});
 const quad=(a,b,c,d,m)=>{tri(a,b,c,m);tri(a,c,d,m);};
 function box(x,y,z,w,d,h,m,top=m){
  const a=[x-w/2,y-d/2,z],b=[x+w/2,y-d/2,z],c=[x+w/2,y+d/2,z],e=[x-w/2,y+d/2,z];
  const t=p=>[p[0],p[1],z+h],A=t(a),B=t(b),D=t(c),E=t(e);
  quad(a,b,B,A,m);quad(b,c,D,B,m);quad(c,e,E,D,m);quad(e,a,A,E,m);quad(A,B,D,E,top);
 }
 function roof(x,y,z,w,d,h,m='roof'){
  const a=[x-w/2,y-d/2,z],b=[x+w/2,y-d/2,z],c=[x+w/2,y+d/2,z],e=[x-w/2,y+d/2,z],p=[x,y-d/2,z+h],q=[x,y+d/2,z+h];
  tri(a,b,p,'plaster');tri(c,e,q,'plaster');quad(a,p,q,e,m);quad(p,b,c,q,'roofLight');
 }
 function tree(x,y,s,voxel=false){
  box(x,y,0,s*.20,s*.20,s*.65,'wood');
  if(voxel){box(x,y,s*.32,s*.82,s*.72,s*.68,'pine','leaf');box(x,y,s*.91,s*.54,s*.50,s*.25,'leaf');return;}
  const cone=(z,r,h,m)=>{for(let k=0;k<5;k++){const a=k*Math.PI*2/5,b=(k+1)*Math.PI*2/5;tri([x+Math.cos(a)*r,y+Math.sin(a)*r,z],[x+Math.cos(b)*r,y+Math.sin(b)*r,z],[x,y,z+h],m);}};
  cone(s*.25,s*.42,s*.65,'pine');cone(s*.55,s*.32,s*.54,'leaf');
 }
 function house(x,y,w,d,h,tower=false){
  box(x,y,0,w,d,h,tower?'stone':'plaster');
  roof(x,y,h,w*1.08,d*1.08,tower?h*.40:h*.35);
  // Window and door faces are separate, shallow geometry, not painted blocks.
  for(const k of [-1,1])box(x+k*w*.23,y-d*.5-.002,h*.45,w*.14,.009,h*.22,'glass');
  box(x,y-d*.5-.004,0,w*.19,.012,h*.38,'wood');
 }
 function rock(x,y,r,h,snow=false){
  const p=[x+r*.09,y-r*.07,h],ring=Array.from({length:6},(_,i)=>[x+Math.cos(i*Math.PI/3)*r,y+Math.sin(i*Math.PI/3)*r*.78,0]);
  for(let i=0;i<ring.length;i++){
   const a=ring[i],b=ring[(i+1)%ring.length],mid=v=>v.map((z,j)=>z*.52+p[j]*.48);
   if(snow){const A=mid(a),B=mid(b);quad(a,b,B,A,i%2?'rock':'rockDark');tri(A,B,p,'snow');}else tri(a,b,p,i%2?'rock':'rockDark');
  }
 }
 function oval(rx,ry,inner,outer,z0,z1,m){
  const n=20;
  for(let i=0;i<n;i++){
   const a=i*Math.PI*2/n,b=(i+1)*Math.PI*2/n,pt=(q,r,z)=>[Math.cos(q)*rx*r,Math.sin(q)*ry*r,z];
   quad(pt(a,inner,z0),pt(b,inner,z0),pt(b,outer,z1),pt(a,outer,z1),m);
  }
 }
 function stadium(){
  // Recessed pitch, concentric seating, rim and light pylons.
  box(0,0,.003,.64,.38,.018,'darkGrass','field');
  for(let i=-2;i<=2;i++)box(i*.108,0,.023,.05,.35,.002,i%2?'grass':'field');
  oval(.68,.50,.65,.79,.025,.085,'darkSteel');
  oval(.68,.50,.80,.91,.086,.14,'steel');
  oval(.68,.50,.92,1,.14,.155,'white');
  box(0,0,.026,.009,.35,.002,'white');
  for(const y of [-.19,.19])box(0,y,.026,.61,.009,.002,'white');
  for(const x of [-.30,.30])box(x,0,.026,.008,.38,.002,'white');
  for(const x of [-.42,.42])for(const y of [-.27,.27]){
   box(x,y,.10,.022,.022,.16,'darkSteel');box(x,y,.26,.095,.04,.022,'white');
  }
 }
 if(kind==='town'||kind==='castle'){
  house(-.30,.06,.20,.23,.15);house(.27,-.12,.24,.22,.18);
  house(.12,.27,.19,.18,kind==='castle'?.34:.27,true);
  house(-.25,-.28,.17,.15,.12);house(.34,.25,.14,.14,.12);
  if(kind==='castle'){
   box(0,.08,0,.57,.12,.16,'stone');
   for(const x of [-.25,-.125,0,.125,.25])box(x,.08,.16,.066,.12,.045,'stone');
   for(const x of [-.31,.31]){
    box(x,.11,0,.13,.14,.25,'stone');
    for(const dx of [-.04,.04])for(const dy of [-.045,.045])box(x+dx,.11+dy,.25,.04,.04,.035,'stone');
   }
  }
  tree(-.46,.23,.16);tree(.44,-.27,.17);tree(.04,-.43,.12);
 }else if(kind==='block'){
  for(let i=0;i<7;i++){const x=(i%3-1)*.24,y=Math.floor(i/3)*.20-.23;box(x,y,0,.22,.19,.045+(i%3)*.025,'wood','grass');}
  tree(-.29,.20,.29,true);tree(.28,.21,.25,true);tree(.34,-.21,.18,true);
  box(-.06,-.22,.025,.14,.23,.012,'water');box(.07,-.32,.028,.13,.12,.012,'water');
 }else if(kind==='stadium')stadium();
 else if(kind==='arena'){
  // The Prime Arena is a glazed, enclosed pavilion rather than a duplicate football pitch.
  const segments=16, rx=.48, ry=.36, base=.085, rings=3;
  const pt=(a,t)=>[Math.cos(a)*rx*Math.cos(t),Math.sin(a)*ry*Math.cos(t),base+.24*Math.sin(t)];
  for(let i=0;i<segments;i++){
   const a=i*2*Math.PI/segments,b=(i+1)*2*Math.PI/segments;
   const ground=q=>[Math.cos(q)*rx,Math.sin(q)*ry,0];
   quad(ground(a),ground(b),pt(b,0),pt(a,0),i%2?'darkSteel':'gold');
   for(let j=0;j<rings;j++){
    const t=j*Math.PI/(2*rings),u=(j+1)*Math.PI/(2*rings);
    if(j===rings-1)tri(pt(a,t),pt(b,t),[0,0,base+.24],i%2?'glass':'steel');
    else quad(pt(a,t),pt(b,t),pt(b,u),pt(a,u),i%2?'glass':'steel');
   }
  }
 }
 else if(kind==='mountain'){
  rock(-.27,.15,.23,.26,true);rock(.16,.16,.27,.36,true);rock(.38,-.08,.16,.19,true);
  for(let i=0;i<6;i++)tree(-.43+i*.15,-.25-random()*.10,.12+random()*.05);
 }else if(kind==='club'){
  box(0,.04,0,.53,.27,.13,'wood','darkSteel');roof(0,.04,.13,.57,.30,.10,'darkSteel');
  for(const x of [-.19,0,.19])box(x,-.10,.04,.11,.015,.07,'gold');
  tree(-.42,-.19,.16);tree(.42,-.19,.16);
 }else if(kind==='cave'){
  for(let i=0;i<6;i++){
   const a=i*Math.PI/3,x=Math.cos(a)*(.26+random()*.08),y=Math.sin(a)*(.22+random()*.07),r=.07+random()*.035,h=.18+random()*.10;
   const p=[x+.02,y,h];for(let k=0;k<5;k++){const u=k*Math.PI*2/5,v=(k+1)*Math.PI*2/5;tri([x+Math.cos(u)*r,y+Math.sin(u)*r,0],[x+Math.cos(v)*r,y+Math.sin(v)*r,0],p,i%2?'crystal':'amber');}
  }
 }
 return triangles;
}
// Match the exact triangulated inner surface used by plateGeometry(), instead
// of assuming the inset is a perfect sphere. Share the face coordinate frame.
function surfaceFrame(face){
 const n=face.normal,pole=Math.abs(n[1])>.93?[1,0,0]:[0,1,0],u=norm(cross(pole,n)),v=norm(cross(n,u));
 const corners=face.vertices.map(c=>norm(c.map((x,i)=>x*.805+n[i]*.195)).map(x=>x*1.081));
 const projected=corners.map(c=>[dot(c,u),dot(c,v),dot(c,n)]);
 const radius=Math.min(...face.vertices.map(c=>Math.hypot(dot(c,u),dot(c,v))))*.72;
 function depth(x,y){
  for(let i=0;i<projected.length;i++){
   const [ax,ay,az]=projected[i],[bx,by,bz]=projected[(i+1)%projected.length],det=ax*by-ay*bx;
   if(Math.abs(det)<1e-10)continue;
   const a=(x*by-y*bx)/det,b=(ax*y-ay*x)/det;
   if(a>=-1e-6&&b>=-1e-6&&a+b<=1+1e-6)return (1-a-b)*1.088+a*az+b*bz;
  }
  throw Error('Relief coordinate outside inset face');
 }
 return {n,u,v,radius,depth};
}
function mesh(face,index){
 const {n,u,v,radius,depth}=surfaceFrame(face);
 const map=([x,y,z])=>{
  const a=x*radius,b=y*radius;
  // Embed the base slightly below the panel; only real raised geometry protrudes.
  const h=depth(a,b)+z*radius*.70-.0018;
  return n.map((q,i)=>q*h+u[i]*a+v[i]*b);
 };
 const verts=[];
 for(const t of scene(face.art,index)){
  const p=[t.a,t.b,t.c].map(map),normal=norm(cross(sub(p[1],p[0]),sub(p[2],p[0])));
  for(const q of p)verts.push(...q,...normal,...t.color);
 }
 return new Float32Array(verts);
}
function createRenderer(gl,faces){
 const vs='attribute vec3 p;attribute vec3 n;attribute vec3 c;uniform vec2 rot;uniform float scale;uniform float lift;varying mediump vec3 N;varying lowp vec3 C;void main(){float cy=cos(rot.x),sy=sin(rot.x),cx=cos(rot.y),sx=sin(rot.y);vec3 q=p*(1.+lift*.018);vec3 a=vec3(q.x*cy+q.z*sy,q.y,q.z*cy-q.x*sy);vec3 b=vec3(a.x,a.y*cx-a.z*sx,a.y*sx+a.z*cx);vec3 nn=vec3(n.x*cy+n.z*sy,n.y,n.z*cy-n.x*sy);N=normalize(vec3(nn.x,nn.y*cx-nn.z*sx,nn.y*sx+nn.z*cx));C=c;gl_Position=vec4(b.xy*scale,-b.z*.24,1.);}';
 const fs='precision mediump float;varying mediump vec3 N;varying lowp vec3 C;void main(){vec3 n=normalize(N);float sun=max(dot(n,normalize(vec3(-.58,.76,1.08))),0.);float fill=max(dot(n,normalize(vec3(.79,-.32,.62))),0.);vec3 lit=C*(.47+.57*sun+.15*fill);gl_FragColor=vec4(lit,1.);}';
 function shader(type,source){const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const message=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error('Relief shader: '+message);}return s;}
 const prog=gl.createProgram(),sv=shader(gl.VERTEX_SHADER,vs),sf=shader(gl.FRAGMENT_SHADER,fs);gl.attachShader(prog,sv);gl.attachShader(prog,sf);gl.linkProgram(prog);gl.deleteShader(sv);gl.deleteShader(sf);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS)){const message=gl.getProgramInfoLog(prog);gl.deleteProgram(prog);throw Error('Relief link: '+message);}
 const attrs=['p','n','c'].map(a=>gl.getAttribLocation(prog,a)),rotation=gl.getUniformLocation(prog,'rot'),size=gl.getUniformLocation(prog,'scale'),lift=gl.getUniformLocation(prog,'lift');
 const geometries=faces.map((f,i)=>{const data=mesh(f,i),buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);return{buffer,count:data.length/9,normal:f.normal,index:i};});
 let frame={drawnFaces:0,vertices:0},disposed=false;
 function draw(yaw,pitch,scale,selectedFace){
  if(disposed||gl.isContextLost())return;
  frame={drawnFaces:0,vertices:0};gl.useProgram(prog);gl.uniform2fv(rotation,[yaw,pitch]);gl.uniform1f(size,scale);
  const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch);
  for(const geo of geometries){
   const [x,y,z]=geo.normal,front=y*sx+(z*cy-x*sy)*cx;
   if(front<.12||!geo.count)continue;
   gl.uniform1f(lift,geo.index===selectedFace?1:0);gl.bindBuffer(gl.ARRAY_BUFFER,geo.buffer);
   attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,36,i*12);});
   gl.drawArrays(gl.TRIANGLES,0,geo.count);frame.drawnFaces++;frame.vertices+=geo.count;
  }
 }
 return {draw,resetFrame:()=>{frame={drawnFaces:0,vertices:0};},status:()=>({...frame,totalVertices:geometries.reduce((a,g)=>a+g.count,0)}),dispose:()=>{if(disposed)return;disposed=true;geometries.forEach(g=>gl.deleteBuffer(g.buffer));gl.deleteProgram(prog);}};
}
return Object.freeze({scene,mesh,surfaceFrame,createRenderer});
});

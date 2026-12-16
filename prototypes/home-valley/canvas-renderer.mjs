import {SIZE,TREES,ROCKS,LANDMARKS,cameraFor} from './model.mjs';
// Original vector greybox, not final art.
export function makeRenderer(canvas){
 const g=canvas.getContext('2d',{alpha:false});if(!g)throw Error('Canvas2D unavailable');let w=1,h=1,dpr=1;
 function resize(){const r=canvas.getBoundingClientRect();w=Math.max(1,r.width);h=Math.max(1,r.height);dpr=Math.min(1.5,window.devicePixelRatio||1);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);}
 const circle=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()};
 const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
 const line=(x,y,x2,y2,c,width)=>{g.strokeStyle=c;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()};
 function house(x,y,built){rect(x-1.25,y-.75,2.5,1.7,built?'#a87c52':'#756f61');g.fillStyle=built?'#714d36':'#555a52';g.beginPath();g.moveTo(x-1.5,y-.65);g.lineTo(x,y-1.65);g.lineTo(x+1.5,y-.65);g.fill();rect(x-.26,y+.2,.52,.75,'#46392c');if(built)rect(x+.6,y-.15,.42,.42,'#eed8a1');}
 function actor(p,color){circle(p.x+.12,p.y+.22,.43,'#1a322f66');circle(p.x,p.y,.40,color);circle(p.x,p.y-.30,.23,'#e4bc91');}
 function render(s,now=0){const c=cameraFor(s,w,h),z=c.scale;g.setTransform(dpr,0,0,dpr,0,0);rect(0,0,w,h,'#66875b');g.translate(w/2-c.x*z,h/2-c.y*z);g.scale(z,z);
 rect(0,0,SIZE,SIZE,'#75966a');rect(22.5,0,4,SIZE,'#b8ba8a');rect(23,0,3,SIZE,'#427e93');
 for(let i=0;i<24;i++){const y=(i*2+now/1800)%48;line(23.3,y,25.7,y,'#80b2b7',.035);}
 line(14,22,22.5,24,'#c0a77c',.95);line(26.5,24,35,24,'#c0a77c',.95);
 rect(22.5,22.5,4,3,'#a87c52');for(let x=22.6;x<26.5;x+=.3)line(x,22.5,x,25.5,'#805a40',.04);
 for(const t of TREES){const cut=s.gathered.includes(t.id);circle(t.x+.15,t.y+.2,cut ? .22 : .8,'#315c4866');rect(t.x-.13,t.y-.07,.26,.38,'#79563d');if(!cut){circle(t.x,t.y-.34,.68,'#315c48');circle(t.x-.18,t.y-.55,.43,'#4a7852');}}
 for(const r of ROCKS){circle(r.x,r.y,.32,'#92958a');circle(r.x-.08,r.y-.12,.18,'#bcc0b0');}
 house(14,21,s.cabin);house(18,25,true);actor({x:19,y:22},'#e1b663');
 rect(31,20,8,8,'#c6ae83');rect(31.3,20.3,7.4,7.4,'#42754b');g.strokeStyle='#e5e8d3';g.lineWidth=.065;g.strokeRect(31.6,20.6,6.8,6.8);line(35,20.6,35,27.4,'#e5e8d3',.065);g.beginPath();g.arc(35,24,1.15,0,Math.PI*2);g.stroke();
 actor(s.partner,'#72b9d1');actor(s.player,'#f4d98d');
 g.setTransform(dpr,0,0,dpr,0,0);
 for(const l of LANDMARKS.filter(l=>['home','workshop','pitch'].includes(l.id))){const x=(l.x-c.x)*z+w/2,y=(l.y-c.y)*z+h/2-2*z;if(x<20||x>w-20||y<20||y>h-20)continue;g.font='600 12px system-ui';g.textAlign='center';g.fillStyle='#172b2d';const title={home:'Cabin',workshop:'Workshop',pitch:'Football ground'}[l.id];const tw=g.measureText(title).width;g.fillRect(x-tw/2-5,y-13,tw+10,19);g.fillStyle='#f4e8cb';g.fillText(title,x,y+1);}
 }
 return {resize,render,dispose(){canvas.width=1;canvas.height=1}};
}

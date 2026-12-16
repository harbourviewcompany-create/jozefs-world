'use strict';
// Deterministic source overlay; compressed source and save schema remain unchanged.
module.exports=function patchInput(source){
 const anchor='  remoteInput:{left:false,right:false,jump:false},';
 if(source.split(anchor).length!==2)throw Error('Input API anchor changed');
 return source.replace(anchor,anchor+"\n  readLocalInput:()=>{\n   if(document.hidden)return {left:false,right:false,jump:false};\n   const keys=active===1?['ArrowLeft','ArrowRight','ArrowUp']:['KeyA','KeyD','KeyW'];\n   return {left:!!(touch.left||down.has(keys[0])),right:!!(touch.right||down.has(keys[1])),jump:!!(touch.jump||down.has(keys[2]))};\n  },\n  clearLocalInput:()=>{down.clear();touch.left=touch.right=touch.jump=false;},");
};

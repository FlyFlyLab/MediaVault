let running=false;
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(sender.id!==chrome.runtime.id||sender.tab)return;
 if(msg.type==='pinvault-offscreen-release'){if(typeof msg.blob==='string'&&msg.blob.startsWith('blob:'))URL.revokeObjectURL(msg.blob);return}
 if(!['pinvault-offscreen-hls','mv-offscreen-hls'].includes(msg.type))return;
 if(running){reply({ok:false,error:'另一个流式视频正在准备，请稍后再试'});return}
 running=true;
 (msg.type==='mv-offscreen-hls'?retrieveUniversalHLS:retrieveHLS)(msg.url,250*1024*1024,undefined,msg.audioURL).then(({data,ext})=>{
  const blob=URL.createObjectURL(new Blob([data],{type:ext==='ts'?'video/mp2t':'video/mp4'}));
  // Keep the object URL available to the browser download task.
  setTimeout(()=>URL.revokeObjectURL(blob),600000);
  reply({ok:true,blob,ext});
 },e=>reply({ok:false,error:e.message||String(e)})).finally(()=>running=false);
 return true;
});

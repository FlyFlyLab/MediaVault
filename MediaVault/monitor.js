// Local, per-page observation of publicly exposed media URLs, from document_start.
(() => {
 if(globalThis.__pinvaultEarlyMonitor)return;
 globalThis.__pinvaultEarlyMonitor=true;
 const media=globalThis.__pinvaultPublicMediaURLs ||= new Set();
 const playerMedia=globalThis.__pinvaultPlayerMedia ||= new WeakMap();
 let playerEpoch=0,activePlayer=null;
 for(const event of ['loadstart','play','playing','loadedmetadata'])document.addEventListener(event,e=>{
  if(e.target?.tagName!=='VIDEO')return;
  activePlayer=e.target;playerEpoch=performance.now();
  if(event==='loadstart')playerMedia.delete(activePlayer);
 },true);
 function bindPlayer(url){
  const videos=[...document.querySelectorAll('video')],playing=videos.filter(v=>!v.paused&&!v.ended);
  const target=playing.length===1?playing[0]:videos.length===1?videos[0]:activePlayer&&performance.now()-playerEpoch<1200&&playing.length===0?activePlayer:null;
  if(!target)return;
  let record=playerMedia.get(target);if(!record||record.src!==target.currentSrc){record={src:target.currentSrc,urls:new Set()};playerMedia.set(target,record)}
  if(record.urls.size<150)record.urls.add(url);
 }

 let timer=0,last=0,href=location.href;
 function navigation(){if(location.href!==href){href=location.href;media.clear();globalThis.__pinvaultNavigationTime=performance.now();dirty()}}

 function dirty(){if(location.href!==href){href=location.href;media.clear();globalThis.__pinvaultNavigationTime=performance.now()}if(timer)return;timer=setTimeout(()=>{timer=0;last=Date.now();chrome.runtime.sendMessage({type:'pinvault-dirty'}).catch(()=>{})},Math.max(120,400-(Date.now()-last)))}
 try{new MutationObserver(records=>{for(const r of records){if(r.type==='attributes'||[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.('img,video,source,a,script')||n.querySelector?.('img,video,source,a[href*="/pin/"],script')))){dirty();break}}}).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['src','srcset','poster','href']})}catch{}
 addEventListener('popstate',dirty);

 function add(raw){navigation();
  try{const u=new URL(raw);if(u.protocol==='https:'&&u.hostname.endsWith('.pinimg.com')&&/\.(mp4|webm|mov|m4v|m3u8|gif)$/i.test(u.pathname)&&media.size<2000){bindPlayer(u.href);if(!media.has(u.href)){media.add(u.href);dirty()}}}catch{}
 }
 try{
  for(const e of performance.getEntriesByType('resource'))add(e.name);
  const observer=new PerformanceObserver(list=>{for(const e of list.getEntries())add(e.name)});
  observer.observe({type:'resource',buffered:true});
  globalThis.__pinvaultObserver=observer;
 }catch{}
 chrome.runtime.onMessage.addListener((msg,sender)=>{if(sender.id===chrome.runtime.id&&msg?.type==='pinvault-media')add(msg.url)});
})();

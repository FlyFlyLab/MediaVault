chrome.action.onClicked.addListener(tab => {
  chrome.tabs.create({url:chrome.runtime.getURL('universal.html')+'?source='+encodeURIComponent(tab.id ?? '')});
});
// Observe only completed successful Pinterest CDN media requests; no headers, cookies, or response bodies.
chrome.webRequest.onCompleted.addListener(details=>{
 try{
  if(details.tabId<0||details.statusCode<200||details.statusCode>=300||!details.initiator)return;
  const origin=new URL(details.initiator),u=new URL(details.url);
  if(origin.protocol!=='https:'||!/(^|\.)pinterest\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/i.test(origin.hostname))return;
  if(!u.hostname.endsWith('.pinimg.com')||!/\.(mp4|webm|mov|m4v|m3u8|gif)$/i.test(u.pathname))return;
  chrome.tabs.sendMessage(details.tabId,{type:'pinvault-media',url:u.href}).catch(()=>{});
 }catch{}
},{urls:['https://*.pinimg.com/*']});

// Clicked material only. Never ask for private API responses, credentials, or decryption.
importScripts('detail.js');
const isCDN=raw=>{try{const u=new URL(raw);return u.protocol==='https:'&&u.hostname.endsWith('.pinimg.com')}catch{return false}};
const isPinOrigin=raw=>{try{const u=new URL(raw);return u.protocol==='https:'&&/(^|\.)pinterest\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/i.test(u.hostname)}catch{return false}};
const extOf=raw=>{try{return new URL(raw).pathname.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()||''}catch{return ''}};
function mediaOK(raw,kind){if(!isCDN(raw))return false;const ext=extOf(raw),p=new URL(raw).pathname;
 if(kind==='video')return ['mp4','webm','mov','m4v','m3u8'].includes(ext)&&!/(?:^|[\/_-])(?:audio|aac|sound)(?:[\/_\-.]|$)/i.test(p)&&!/(?:\/segments?\/|\/fragments?\/|\/chunks?\/|\/hls\/.*\.(?:mp4|m4v)$|_\d{1,5}\.(?:mp4|m4v)$)/i.test(p);
 if(kind==='gif')return ext==='gif';
 return ['jpg','jpeg','png','webp','avif','bmp','gif'].includes(ext);
}
function fileName(raw,override=''){
 let n='';try{n=decodeURIComponent(new URL(raw).pathname.split('/').pop())}catch{}
 n=(n||'asset').replace(/[^\p{L}\p{N}._-]/gu,'_').slice(-100);
 return 'PinVault/'+(override?n.replace(/\.[^.]+$/,'')+'.'+override:n);
}
async function bestImage(raw){
 const a=new URL(raw);
 if(!/^\/\d+x(?:\d+)?(?:_RS)?\//i.test(a.pathname)||!/^i\.pinimg\.com$/i.test(a.hostname))return raw;
 a.pathname=a.pathname.replace(/^\/[^/]+\//,'/originals/');
 try{const r=await fetch(a.href,{method:'HEAD',credentials:'omit',signal:AbortSignal.timeout(2000),redirect:'error'});if(r.ok&&/^image\//i.test(r.headers.get('content-type')||''))return a.href}catch{}
 return raw;
}
let creatingOffscreen=null;
async function ensureOffscreen(){
 const url=chrome.runtime.getURL('offscreen.html');
 const open=await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT'],documentUrls:[url]});
 if(open.length)return;
 if(!creatingOffscreen)creatingOffscreen=chrome.offscreen.createDocument({url:'offscreen.html',reasons:['BLOBS'],justification:'Prepare requested non-encrypted media file for direct browser download'}).finally(()=>creatingOffscreen=null);
 await creatingOffscreen;
}
async function downloadStream(url,audioURL){
 await ensureOffscreen();
 const result=await chrome.runtime.sendMessage({type:'pinvault-offscreen-hls',url,audioURL});
 if(!result?.ok)throw Error(result?.error||'该流式视频暂时无法下载');
 try{const id=await chrome.downloads.download({url:result.blob,filename:fileName(url,result.ext),conflictAction:'uniquify',saveAs:false});return id}
 catch(e){chrome.runtime.sendMessage({type:'pinvault-offscreen-release',blob:result.blob}).catch(()=>{});throw e}
}
async function directClick(msg,sender){
 if(!sender.tab?.id||!isPinOrigin(sender.url||sender.tab.url))throw Error('只允许在 Pinterest 页面使用');
 const kind=['image','gif','video'].includes(msg.kind)?msg.kind:'image';
 let urls=(Array.isArray(msg.urls)?msg.urls:[]).slice(0,30).filter(u=>mediaOK(u,kind));
 // Exact Pin detail is only fetched when clicked media has no directly usable URL.
 if(!urls.length&&msg.pin&&kind!=='image'){
  const pinURL=new URL(msg.pin.url);
  const senderURL=new URL(sender.url||sender.tab.url);
  if(pinURL.origin===senderURL.origin&&/^\/pin\/\d+\/$/.test(pinURL.pathname)){
   const pin={...msg.pin,id:pinURL.pathname.split('/')[2]};
   const found=await resolvePinDetail(pin,new AbortController().signal);
   const matches=found.filter(x=>x.type===kind);if(matches.length>1)throw Error('该 Pin 包含多个媒体，请在工作台选择具体视频');
   urls=matches.flatMap(x=>[x.url,...(x.altURLs||[])]).filter(u=>mediaOK(u,kind));
  }
 }
 urls=[...new Set(urls)];if(!urls.length)throw Error(kind==='video'?'当前播放器尚未暴露可识别的下载资源':'暂无可下载的素材地址');
 // Prefer progressive video over stream; fallback only to another candidate of this same material.
 const chosen=(msg.preferStream?urls.find(u=>extOf(u)==='m3u8'):urls.find(u=>extOf(u)!=='m3u8'))||urls[0];
 if(extOf(chosen)==='m3u8')return downloadStream(chosen,isCDN(msg.audioURL)&&extOf(msg.audioURL)==='m3u8'?msg.audioURL:null);
 const url=kind==='image'||kind==='gif'?await bestImage(chosen):chosen;
 return chrome.downloads.download({url,filename:fileName(url),conflictAction:'uniquify',saveAs:false});
}
chrome.runtime.onMessage.addListener((msg,sender,respond)=>{
 if(msg?.type!=='pinvault-direct-download')return;
 directClick(msg,sender).then(id=>respond({ok:true,id}),e=>respond({ok:false,error:e.message||String(e)}));return true;
});

importScripts('universal-background.js');

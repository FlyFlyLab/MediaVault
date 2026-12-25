// Runs only on explicit site permission or activeTab injection. No third-party service.
const MV_ORIGINS=['https://*/*','http://*/*'];
const MV_REGISTER='mediavault-general';
const MV_PINS=chrome.runtime.getManifest().content_scripts[0].matches;
const mvURL=raw=>{try{const u=new URL(raw);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}};
const mvType=(raw,mime='')=>{
 const u=mvURL(raw);if(!u)return '';
 const path=new URL(u).pathname.toLowerCase(),m=mime.toLowerCase().split(';')[0];
 if(/\.(?:m4s|ts|aac|mpd)$/.test(path)||/\/(?:segments?|fragments?|chunks?)\//.test(path))return '';
 if(/\.gif$/.test(path)||m==='image/gif')return 'gif';
 if(/\.svg$/.test(path)||m==='image/svg+xml')return 'svg';
 if(/\.m3u8$/.test(path)||/mpegurl/.test(m))return 'video';
 if(/\.(?:mp4|webm|mov|m4v|ogv)$/.test(path)||m.startsWith('video/'))return 'video';
 if(/\.(?:jpg|jpeg|png|webp|avif|bmp|ico|apng|tiff?)$/.test(path)||m.startsWith('image/'))return 'image';
 return '';
};
function mvName(item,url=item.url,extension=''){
 const u=new URL(url);let n;try{n=decodeURIComponent(u.pathname.split('/').pop()||'')}catch{n=''}n=(n||'media').replace(/[^\p{L}\p{N}._-]/gu,'_').slice(-110);
 const ex=extension||({'video':'mp4',gif:'gif',svg:'svg',image:'jpg'}[item.type]||'bin');
 if(extension)n=n.replace(/\.[^.]+$/,'')+'.'+extension;else if(!/\.[a-z0-9]{2,5}$/i.test(n))n+='.'+ex;
 return 'MediaVault/'+n;
}
const MV_SWITCH='mvEnabled';
async function mvIsEnabled(){const s=await chrome.storage.local.get(MV_SWITCH);return s[MV_SWITCH]!==false}
async function mvBadge(enabled){await chrome.action.setBadgeBackgroundColor({color:'#54647c'});await chrome.action.setBadgeText({text:enabled?'':'OFF'});await chrome.action.setTitle({title:enabled?'MediaVault · 下载按钮已开启':'MediaVault · 下载按钮已关闭'})}
async function mvSetEnabled(enabled){if(typeof enabled!=='boolean')throw Error('无效的开关状态');await chrome.storage.local.set({[MV_SWITCH]:enabled});await mvBadge(enabled);if(enabled)mvEnable().catch(()=>{});return {enabled}}
async function mvStart(){const enabled=await mvIsEnabled();await mvBadge(enabled);if(enabled)await mvEnable()}
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes[MV_SWITCH]){const enabled=changes[MV_SWITCH].newValue!==false;mvBadge(enabled).catch(()=>{});if(enabled)mvEnable().catch(()=>{})}});
let mvEnabling=null;
function mvEnable(){if(!mvEnabling)mvEnabling=mvEnableImpl().finally(()=>mvEnabling=null);return mvEnabling}
async function injectTab(t){
 if(!t.id||!mvURL(t.url))return false;
 const pin=/(^|\.)pinterest\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/i.test(new URL(t.url).hostname);
 if(!await mvIsEnabled())return false;
 const files=pin?['mv-state.js','monitor.js','detail.js','overlay.js']:['mv-state.js','universal-page.js'];
 try{await chrome.scripting.executeScript({target:{tabId:t.id,allFrames:!pin},files});return true}
 catch{try{await chrome.scripting.executeScript({target:{tabId:t.id},files});return true}catch{return false}}
}
async function mvEnableImpl(){
 if(!await mvIsEnabled())return {count:0,total:0};
 // Static, manifest-declared scripts now cover newly opened pages. Clean up the former optional dynamic registration.
 try{await chrome.scripting.unregisterContentScripts({ids:[MV_REGISTER]})}catch{}
 const tabs=await chrome.tabs.query({}),allowed=tabs.filter(t=>mvURL(t.url));
 let count=0;for(let i=0;i<allowed.length;i+=6){const results=await Promise.all(allowed.slice(i,i+6).map(injectTab));count+=results.filter(Boolean).length}
 return {count,total:allowed.length};
}
chrome.runtime.onStartup.addListener(()=>mvStart().catch(()=>{}));
chrome.runtime.onInstalled.addListener(()=>mvStart().catch(()=>{}));
chrome.permissions.onAdded.addListener(()=>mvStart().catch(()=>{}));
// Repair an already-open tab when it becomes active; no need to click the workbench.
chrome.tabs.onActivated.addListener(async ({tabId})=>{try{await injectTab(await chrome.tabs.get(tabId))}catch{}});
chrome.tabs.onUpdated.addListener((id,change,tab)=>{if(change.status==='complete')injectTab(tab).catch(()=>{})});
function mvNotify(d,mime=''){
 if(d.tabId<0||d.statusCode<200||d.statusCode>=400||!mvURL(d.url)||!mvURL(d.initiator))return;
 const type=mvType(d.url,mime);if(!type)return;
 chrome.tabs.sendMessage(d.tabId,{type:'mv-resource',item:{url:d.url,type,mime}},{frameId:Math.max(0,d.frameId)}).catch(()=>{});
}
chrome.webRequest.onCompleted.addListener(d=>mvNotify(d),{urls:MV_ORIGINS,types:['image','media','xmlhttprequest','other']});
chrome.webRequest.onHeadersReceived.addListener(d=>{const mime=(d.responseHeaders||[]).find(h=>h.name.toLowerCase()==='content-type')?.value||'';if(mime)mvNotify(d,mime)},{urls:MV_ORIGINS,types:['image','media','xmlhttprequest','other']},['responseHeaders']);
async function mvDownload(item){
 if(!mvURL(item.url)||!['image','svg','gif','video'].includes(item.type))throw Error('素材地址不受支持');
 if(item.stream||/\.m3u8(?:[?#]|$)/i.test(item.url)){
  if(!await chrome.permissions.contains({origins:[new URL(item.url).origin+'/*']}))throw Error('流式视频需要开启全站权限');
  await ensureOffscreen();const r=await chrome.runtime.sendMessage({type:'mv-offscreen-hls',url:item.url});if(!r?.ok)throw Error(r?.error||'流式视频下载失败');
  return chrome.downloads.download({url:r.blob,filename:mvName(item,item.url,r.ext),conflictAction:'uniquify',saveAs:false});
 }
 return chrome.downloads.download({url:item.url,filename:mvName(item),conflictAction:'uniquify',saveAs:false});
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(!m?.type?.startsWith('mv-')||s.id!==chrome.runtime.id)return;
 const extensionPage=s.url?.startsWith(chrome.runtime.getURL(''));
 let task;
 if(m.type==='mv-enable'&&extensionPage)task=mvSetEnabled(true).then(()=>mvEnable());
 else if(m.type==='mv-set-enabled'&&extensionPage)task=mvSetEnabled(m.enabled);

 else if(m.type==='mv-download'&&(extensionPage||s.tab&&mvURL(s.url)))task=mvDownload(m.item||{});
 else return;
 Promise.resolve(task).then(value=>reply({ok:true,value}),e=>reply({ok:false,error:e.message||String(e)}));return true;
});

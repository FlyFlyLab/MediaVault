'use strict';
const $=id=>document.getElementById(id);
const sourceId=Number(new URLSearchParams(location.search).get('source'));
const items=new Map(),selected=new Set();
let filter='all',busy=false,sourceOrigin='',scanning=false,autoEnabled=true;
const coverCache=new Map(),framePending=new Map(),frameQueue=[];
let frameActive=0,pageGeneration=0,pageKey='',detailController=new AbortController(),detailQueue=[],detailSeen=new Set(),detailActive=0,detailDone=0,detailTotal=0,renderTimer=0,dirtyTimer=0;
function deferRender(){if(!renderTimer)renderTimer=setTimeout(()=>{renderTimer=0;render()},100)}
function pageChanged(url){
 const u=new URL(url),key=u.origin+u.pathname+u.search;
 if(key===pageKey)return false;if(pageKey){pageGeneration++;detailController.abort();detailController=new AbortController();detailQueue=[];detailSeen.clear();detailDone=0;detailTotal=0;items.clear();selected.clear();frameQueue.length=0;framePending.clear();coverCache.clear();}
 pageKey=key;return true;
}
function pumpFrames(){
 while(frameActive<3&&frameQueue.length){
  const job=frameQueue.shift();if(job.gen!==pageGeneration)continue;frameActive++;
  extractPinFirstFrame(job.item).then(frame=>{if(job.gen!==pageGeneration)return;framePending.set(job.item.key,frame?'done':'failed');if(!frame){for(const area of document.querySelectorAll('[data-video-key]'))if(area.dataset.videoKey===job.item.key){const label=area.querySelector('.video-empty small');if(label)label.textContent='暂未获取画面'}return}if(frame){coverCache.set(job.item.key,frame);for(const area of document.querySelectorAll('[data-video-key]'))if(area.dataset.videoKey===job.item.key){const img=node('img');img.src=frame;img.alt='视频第一帧';const old=area.querySelector('img,video,.video-empty');if(old)old.replaceWith(img);else area.prepend(img);for(const e of area.querySelectorAll('.video-empty,video'))e.remove()}}}).catch(()=>{}).finally(()=>{frameActive--;pumpFrames()});
 }
}
function scheduleFrame(item){
 if(item.type!=='video'||safeCover(item.preview)||coverCache.has(item.key)||framePending.has(item.key))return;
 framePending.set(item.key,'pending');frameQueue.push({item,gen:pageGeneration});pumpFrames();
}
function enqueueDetails(links){
 if(!autoEnabled)return;
 for(const pin of links||[]){if(detailSeen.has(pin.id))continue;detailSeen.add(pin.id);detailQueue.push({pin,gen:pageGeneration});detailTotal++}
 pumpDetails();
}
function pumpDetails(){
 while(autoEnabled&&detailActive<5&&detailQueue.length){
  const job=detailQueue.shift();if(job.gen!==pageGeneration)continue;detailActive++;
  resolvePinDetail(job.pin,detailController.signal).then(found=>{if(job.gen===pageGeneration){if(mergeItems(found))deferRender()}}).catch(()=>{}).finally(()=>{detailActive--;if(job.gen===pageGeneration){detailDone++;if(!busy)status('已识别 '+items.size+' 项 · 公开详情补扫 '+detailDone+'/'+detailTotal+' · '+(detailDone===detailTotal?'当前已加载 Pin 检查完成':'后台补齐视频与动图…'))}pumpDetails()})
 }
}
function mergeItems(list){
 let changed=0;
 for(const x of list||[]){
  if(!allowed(x.url)||!['image','gif','video'].includes(x.type))continue;
  const old=items.get(x.key);
  if(!old){items.set(x.key,x);changed++;scheduleFrame(x);continue}
  const best=x.score>old.score?x:old;
  const incomingCover=(x.coverRank||0)>(old.coverRank||0)||(!old.preview&&x.preview);
  const next={...best,preview:incomingCover?x.preview:old.preview,coverRank:incomingCover?x.coverRank:old.coverRank,title:best.title||x.title||old.title,altURLs:[...new Set([...(old.altURLs||[]),...(x.altURLs||[]),old.url,x.url])].filter(u=>u!==best.url).slice(0,12)};
  if(next.url!==old.url||next.preview!==old.preview||next.title!==old.title||next.altURLs.join()!==(old.altURLs||[]).join()){items.set(x.key,next);changed++;if(old.url!==next.url&&!coverCache.has(next.key)){framePending.delete(next.key);scheduleFrame(next)}}
 }
 return changed;
}

const isPinterest=url=>{try {const x=new URL(url);return x.protocol==='https:'&&/(^|\.)pinterest\.(com|ca|co\.uk|com\.au|co\.nz|com\.mx|com\.br|com\.ar|com\.pt|com\.tr|co\.kr|de|fr|it|es|pt|nl|se|dk|no|fi|ch|at|be|ie|jp|kr|ph|cl|co|in|ru|nz|au|za|co\.za)$/i.test(x.hostname)}catch{return false}};
const allowed=url=>{try {const u=new URL(url);return u.protocol==='https:'&&(u.hostname==='pinimg.com'||u.hostname.endsWith('.pinimg.com'))}catch{return false}};
function status(msg){$('status').textContent=msg}
function visible(){const q=$('search').value.trim().toLowerCase();return [...items.values()].filter(x=>(filter==='all'||x.type===filter)&&(!q||(x.title+' '+x.url).toLowerCase().includes(q)))}
function setBusy(value){busy=value;$('scan').disabled=value;renderSelection()}
function renderSelection(){
 const visibleItems=visible();
 $('selected').textContent='已选 '+selected.size+' 项';
 $('download').disabled=$('pack').disabled=busy||!selected.size;
 $('selectAll').disabled=busy||!visibleItems.length;
 $('selectAll').checked=!!visibleItems.length&&visibleItems.every(x=>selected.has(x.key));
 $('selectAll').indeterminate=visibleItems.some(x=>selected.has(x.key))&&!$('selectAll').checked;
}
function node(tag,cls,txt){const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n}
const safeCover=u=>allowed(u)||(typeof u==='string'&&u.startsWith('data:image/jpeg;base64,')&&u.length<350000);
function videoCover(item,area){
 area.dataset.videoKey=item.key;scheduleFrame(item);
 const placeholder=node('div','video-empty','▷');
 placeholder.append(node('small','',framePending.get(item.key)==='failed'?'暂未获取画面':'正在尝试提取第一帧'));
 const src=coverCache.get(item.key)||item.preview;
 const direct=[item.url,...(item.altURLs||[])].find(u=>allowed(u)&&/\.(mp4|webm|mov|m4v)(?:[?#]|$)/i.test(u));
 function still(url){
  const img=node('img');img.src=url;img.alt='视频封面';img.loading='lazy';
  img.onerror=()=>{img.remove();scene()};
  area.prepend(img);
 }
 function scene(){
  if(!direct){if(!placeholder.isConnected)area.prepend(placeholder);return}
  const video=node('video','video-frame');video.muted=true;video.playsInline=true;video.preload='none';
  video.setAttribute('aria-label','视频画面');area.prepend(video);area.prepend(placeholder);
  const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();video.src=direct;video.preload='auto';video.load();}},{rootMargin:'160px'});
  observer.observe(area);
  
  const show=()=>{if(video.readyState<2)return;placeholder.remove();try{video.pause();const canvas=document.createElement('canvas');canvas.width=Math.min(360,video.videoWidth);canvas.height=Math.round(canvas.width*video.videoHeight/video.videoWidth);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);const frame=canvas.toDataURL('image/jpeg',.75);if(frame.length<350000)coverCache.set(item.key,frame)}catch{}};
  video.addEventListener('loadeddata',show);video.addEventListener('seeked',show);
  video.onerror=()=>{observer.disconnect();video.remove();if(!placeholder.isConnected)area.prepend(placeholder)};
 }
 if(safeCover(src))still(src);else if(framePending.get(item.key)==='failed')scene();else area.prepend(placeholder);
}
function preview(item){
 const area=$('previewContent');area.replaceChildren();
 if(item.stream){
  if(safeCover(item.preview)){const img=node('img');img.src=item.preview;img.alt='视频封面';area.append(img);}
  if(!safeCover(item.preview)&&coverCache.has(item.key)){const img=node('img');img.src=coverCache.get(item.key);img.alt='视频第一帧';area.append(img)}
  area.append(node('p','fallback','HLS 流式视频：支持符合条件的非加密完整视频下载，浏览器内不提供播放预览。'));
  $('previewLabel').textContent=item.title||filename(item);$('preview').showModal();return;
 }
 const el=node(item.type==='video'?'video':'img');el.src=item.type==='video'?item.url:item.url;
 if(item.type==='video'){el.controls=true;el.preload='metadata'}else{el.alt=item.title||'素材预览'}
 el.onerror=()=>area.replaceChildren(node('p','fallback','此素材暂时无法预览。'));
 area.append(el);$('previewLabel').textContent=item.title||filename(item);$('preview').showModal();
}
function filename(item,url=item.url){
 let name;try{name=decodeURIComponent(new URL(url).pathname.split('/').pop())}catch{name='asset'}
 name=(name||'asset').replace(/[^\p{L}\p{N}._-]/gu,'_').slice(-120);
 if(!/\.[a-z0-9]{2,5}$/i.test(name))name+='.'+(item.type==='video'?'mp4':item.type==='gif'?'gif':'jpg');
 return name;
}
function render(){
 $('total').textContent=items.size;
 for(const [type,id] of [['image','images'],['gif','gifs'],['video','videos']])$(''+id).textContent=[...items.values()].filter(x=>x.type===type).length;
 const list=visible(),gallery=$('gallery'),frag=document.createDocumentFragment();
 for(const item of list){
  const tile=node('article','tile'+(selected.has(item.key)?' chosen':''));
  const area=node('div','media');
  if(item.type==='video'){videoCover(item,area)}
  else{const media=node('img');media.src=allowed(item.preview)?item.preview:item.url;media.loading='lazy';media.alt=item.title||'素材';media.onerror=()=>media.replaceWith(node('div','fallback','无法加载预览'));area.append(media)}
  const tick=node('label','pick'),input=node('input');input.type='checkbox';input.checked=selected.has(item.key);input.setAttribute('aria-label','选择素材');
  input.addEventListener('change',()=>{if(input.checked)selected.add(item.key);else selected.delete(item.key);tile.classList.toggle('chosen',input.checked);renderSelection()});
  tick.append(input);area.append(tick,node('span','kind',item.stream?'HLS':item.type==='video'?'VIDEO':item.type==='gif'?'GIF':'IMG'));
  const info=node('div','tileinfo'),meta=node('div','meta');
  meta.append(node('strong','',item.title||filename(item)),node('small','',item.width&&item.height?item.width+' × '+item.height:'尺寸未知'));
  const view=node('button','','↗');view.title='预览';view.addEventListener('click',()=>preview(item));
  const get=node('button','','↓');get.title='下载此素材';get.addEventListener('click',()=>{if(!busy)downloadMany([item],false)});
  info.append(meta,view,get);tile.append(area,info);frag.append(tile);
 }
 gallery.replaceChildren(frag);$('empty').hidden=!!list.length;renderSelection();
}
async function scan(automatic=false){
 if(busy||scanning||(!autoEnabled&&automatic))return;
 const scanStart=performance.now();scanning=true;if(!automatic){$('scan').disabled=true;status('正在读取 Pinterest 当前页面…')}
 try {
  if(!Number.isInteger(sourceId)||sourceId<=0)throw Error('没有找到来源页面，请在 Pinterest 页面点击插件图标。');
  const tab=await chrome.tabs.get(sourceId);
  if(!isPinterest(tab.url))throw Error('请打开 Pinterest 页面，再点击插件图标。');
  if(sourceOrigin&&sourceOrigin!==new URL(tab.url).origin)throw Error('来源站点已变化，请重新打开插件。');
  sourceOrigin=new URL(tab.url).origin;
  const [{result}]=await chrome.scripting.executeScript({target:{tabId:sourceId},files:['scan.js']});
  if(!result)return;
  $('pageTitle').textContent=result.title||'Pinterest';
  const fresh=pageChanged(result.pageURL||tab.url),startCount=items.size;
  const changed=mergeItems(result.items),added=items.size-startCount;
  if(changed||fresh||!automatic)render();
  enqueueDetails(result.pinLinks);
  if(!automatic||added||fresh)status('已识别 '+items.size+' 项 · 扫描耗时 '+Math.round(performance.now()-scanStart)+' ms。'+(detailTotal?' 公开详情补扫 '+detailDone+'/'+detailTotal+'。':' 自动监听中。'));
 }catch(e){if(!automatic||!items.size)status('扫描提示：'+e.message+' 若权限失效，请回到 Pinterest 再点击插件。');if(!automatic)render()}
 finally{scanning=false;$('scan').disabled=busy}
}
function originalCandidate(url){
 try{const u=new URL(url);if(/(^|\.)i\.pinimg\.com$/.test(u.hostname)&&/^\/(?:\d+x(?:\d+)?(?:_RS)?)\//i.test(u.pathname)){u.pathname=u.pathname.replace(/^\/[^/]+\//,'/originals/');return u.href}}catch{}return null
}
function candidates(item){const a=$('original').checked&&item.type!=='video'?originalCandidate(item.url):null;return [...new Set([a,item.url].filter(x=>x&&allowed(x)))]}
function mimeOK(type,contentType){const t=(contentType||'').split(';')[0].toLowerCase();return !t||t==='application/octet-stream'||(type==='gif'?t==='image/gif':type==='video'?t.startsWith('video/'):t.startsWith('image/'))}
async function probe(item){
 for(const u of candidates(item)){
  if(u===item.url)return u;
  try{const r=await fetch(u,{method:'HEAD',credentials:'omit',signal:AbortSignal.timeout(9000)});if(r.ok&&mimeOK(item.type,r.headers.get('content-type')))return u}catch{}
 }
 return item.url;
}
async function fetchMedia(item,limit){
 if(item.stream){
  const result=await retrieveHLS(item.url,limit,(i,n)=>status('正在下载视频片段 '+i+' / '+n));
  return {data:result.data,name:filename(item).replace(/\.[^.]+$/i,'.'+result.ext)};
 }
 let last;
 for(const u of candidates(item)){
  try{
   const r=await fetch(u,{credentials:'omit',signal:AbortSignal.timeout(90000)});
   if(!r.ok||!mimeOK(item.type,r.headers.get('content-type')))throw Error('素材不可读取');
   if(Number(r.headers.get('content-length'))>limit){await r.body?.cancel();throw Error('超过 ZIP 容量限制')}
   if(!r.body)throw Error('素材没有数据');
   const reader=r.body.getReader(),chunks=[];let n=0;
   try{while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>limit){await reader.cancel();throw Error('超过 ZIP 容量限制')}chunks.push(value)}}finally{reader.releaseLock()}
   if(!n)throw Error('素材为空');const data=new Uint8Array(n);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.length}
   return {data,name:filename(item,u)};
  }catch(e){last=e}
 }
 throw last||Error('没有可下载地址');
}
async function downloadMany(list,zip){
 if(busy||!list.length)return;
 setBusy(true);let success=0;const failures=[];let size=0;const files=[];const seen=new Map();
 const unique=n=>{let count=(seen.get(n)||0)+1;seen.set(n,count);if(count===1)return n;const i=n.lastIndexOf('.');return n.slice(0,i)+'_'+count+n.slice(i)};
 const max=250*1024*1024;
 try{
  for(const [i,item] of list.entries()){
   status((zip?'正在打包':'正在提交下载')+' '+(i+1)+' / '+list.length+' · '+filename(item));
   try{
    if(zip){const file=await fetchMedia(item,max-size);size+=file.data.length;file.name=unique(file.name);files.push(file)}
    else if(item.stream){
      const f=await fetchMedia(item,max);
      const u=URL.createObjectURL(new Blob([f.data],{type:f.name.endsWith('.ts')?'video/mp2t':'video/mp4'}));
      try {
       const id=await chrome.downloads.download({url:u,filename:'PinVault/'+f.name,conflictAction:'uniquify',saveAs:false});
       setTimeout(()=>URL.revokeObjectURL(u),300000);
      } catch(e){URL.revokeObjectURL(u);throw e}
    }
    else{const url=await probe(item);await chrome.downloads.download({url,filename:'PinVault/'+filename(item,url),conflictAction:'uniquify',saveAs:false})}
    success++;
   }catch(e){failures.push(filename(item)+'（'+e.message+'）')}
  }
  if(zip&&files.length){
   const blob=makeZip(files),u=URL.createObjectURL(blob);
   try{const id=await chrome.downloads.download({url:u,filename:'PinVault/PinVault-'+new Date().toISOString().replace(/[:.]/g,'-')+'.zip',saveAs:false,conflictAction:'uniquify'});
    const release=delta=>{if(delta.id===id&&delta.state){if(['complete','interrupted'].includes(delta.state.current)){URL.revokeObjectURL(u);chrome.downloads.onChanged.removeListener(release)}}};chrome.downloads.onChanged.addListener(release);
    setTimeout(()=>{URL.revokeObjectURL(u);chrome.downloads.onChanged.removeListener(release)},300000);
    status('ZIP 已提交下载：'+success+' 项，'+(size/1024/1024).toFixed(1)+' MB。'+(failures.length?' 跳过 '+failures.length+' 项：'+failures.slice(0,3).join('；'):' 请在浏览器下载记录中查看完成状态。'));
   }catch(e){URL.revokeObjectURL(u);throw e}
  }else status((zip?'未生成 ZIP':'已提交 '+success+' 项下载')+'。'+(failures.length?' 失败 '+failures.length+' 项：'+failures.slice(0,3).join('；'):' 请在浏览器下载记录中查看最终状态。'));
 }catch(e){status('下载操作失败：'+e.message)}
 finally{setBusy(false)}
}
$('scan').onclick=()=>scan(false);
$('autoScan').onchange=()=>{autoEnabled=$('autoScan').checked;if(autoEnabled){scan(true);pumpDetails()}else status('自动监听已暂停，可手动点击深度扫描。')};
setInterval(()=>scan(true),1500);
chrome.runtime.onMessage.addListener((msg,sender)=>{if(msg?.type==='pinvault-dirty'&&sender.tab?.id===sourceId&&!dirtyTimer)dirtyTimer=setTimeout(()=>{dirtyTimer=0;scan(true)},180)});
chrome.tabs.onUpdated.addListener((id,change)=>{if(id===sourceId&&(change.url||change.status==='complete'))scan(true)});

document.addEventListener('visibilitychange',()=>{if(!document.hidden)scan(true)});
$('source').onclick=async()=>{try {const t=await chrome.tabs.get(sourceId);await chrome.tabs.update(sourceId,{active:true});await chrome.windows.update(t.windowId,{focused:true})}catch{status('来源标签页已关闭，请重新打开 Pinterest。')}};
for(const b of document.querySelectorAll('[data-filter]')) b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));render()};
$('search').addEventListener('input',render);
$('selectAll').onchange=()=>{for(const x of visible())if($('selectAll').checked)selected.add(x.key);else selected.delete(x.key);render()};
$('download').onclick=()=>downloadMany([...items.values()].filter(x=>selected.has(x.key)),false);
$('pack').onclick=()=>downloadMany([...items.values()].filter(x=>selected.has(x.key)),true);
$('closePreview').onclick=()=>$('preview').close();$('preview').addEventListener('close',()=>$('previewContent').replaceChildren());
scan();

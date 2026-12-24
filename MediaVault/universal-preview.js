'use strict';
// Only public/authorized media already identified by the scanner is previewed.
const MVPreview=(()=>{
 const cache=new Map(),queue=[];let active=0;
 const LIMIT=12*1024*1024,MAX_CACHE=150;
 const valid=x=>{try{const u=new URL(x);return /^https?:$/.test(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}};
 const candidates=item=>[...new Set([item.preview,...(item.previewCandidates||[]),...(item.type==='video'?[]:[item.url])].map(valid).filter(Boolean))].filter(u=>item.type!=='video'||!(/\.(mp4|webm|mov|m4v|ogv|m3u8|mpd)(?:[?#]|$)/i.test(u)||u===item.url)).slice(0,6);
 const key=item=>JSON.stringify([item.key||item.url,item.tabId,item.frameId,item.type,...candidates(item)]);
 const problem=(code,message)=>Object.assign(Error(message),{code});
 function enqueue(fn){return new Promise((resolve,reject)=>{queue.push({fn,resolve,reject});pump()})}
 function pump(){while(active<5&&queue.length){const {fn,resolve,reject}=queue.shift();active++;Promise.resolve().then(fn).then(resolve,reject).finally(()=>{active--;pump()})}}
 function decode(src){return new Promise((resolve,reject)=>{const im=new Image(),timer=setTimeout(()=>finish('timeout'),4500);function finish(code){clearTimeout(timer);im.onload=im.onerror=null;if(code){im.removeAttribute('src');reject(problem(code,code==='timeout'?'图片加载超时':'图片加载或解码失败'))}else resolve(im)}im.onload=()=>finish(im.naturalWidth?null:'decode');im.onerror=()=>finish('decode');im.src=src})}
 async function bytes(u){
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),6500);
  try{
   const r=await fetch(u,{credentials:'omit',signal:ctrl.signal});
   if(!r.ok)throw problem('http'+r.status,'图片服务器返回 HTTP '+r.status);
   const mime=(r.headers.get('content-type')||'').split(';')[0].trim();
   if(mime&&!/^image\//i.test(mime)&&!/^application\/octet-stream$/i.test(mime))throw problem('notImage','返回内容不是图片');
   if(Number(r.headers.get('content-length'))>LIMIT)throw problem('large','预览文件超过 12 MB');
   const rd=r.body?.getReader();if(!rd)throw problem('empty','返回内容为空');
   let length=0,parts=[];while(true){const {done,value}=await rd.read();if(done)break;length+=value.byteLength;if(length>LIMIT){await rd.cancel();throw problem('large','预览文件超过 12 MB')}parts.push(value)}
   if(!length)throw problem('empty','返回内容为空');
   const objectURL=URL.createObjectURL(new Blob(parts,{type:mime||'application/octet-stream'}));
   try{const im=await decode(objectURL),scale=Math.min(1,960/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(im.naturalWidth*scale));c.height=Math.max(1,Math.round(im.naturalHeight*scale));c.getContext('2d').drawImage(im,0,0,c.width,c.height);const data=c.toDataURL('image/webp',0.85);if(!/^data:image\/(?:webp|png|jpeg);base64,/.test(data))throw problem('decode','图片无法转换');return data}finally{URL.revokeObjectURL(objectURL)}
  }catch(e){if(e.code)throw e;if(ctrl.signal.aborted)throw problem('timeout','请求图片超时');throw problem('network','图片请求失败（网络或浏览器策略）')}finally{clearTimeout(timer)}
 }
 // Executed in the original authorized frame. No playback, no seeking and no canvas restrictions bypass.
 function sourceThumbnail(urls,mediaURL,kind){
  const resolve=x=>{try{return x?new URL(x,location.href).href:''}catch{return ''}};
  const set=new Set(urls),matchedVideo=new Set([mediaURL]);let reason='页面未找到已加载的对应素材';
  function capture(el,w,h,label){
   try{const ratio=Math.min(1,768/Math.max(w,h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*ratio));c.height=Math.max(1,Math.round(h*ratio));c.getContext('2d').drawImage(el,0,0,c.width,c.height);const src=c.toDataURL('image/webp',0.86);if(/^data:image\/(?:webp|png|jpeg);base64,/.test(src)&&src.length<1500000)return {src,label};reason='页面缩略图无法转换'}catch(e){reason=e.name==='SecurityError'?'网页像素受跨域读取限制':'页面图像无法转换'}return null
  }
  for(const img of document.images){
   const attrs=['data-src','data-original','data-lazy-src','data-src-original','data-url','data-image','data-full-src','data-thumbnail','data-thumb','data-lazy'];
   const variants=[img.currentSrc,img.src,...attrs.map(k=>img.getAttribute(k))];
   for(const e of [img,...(img.closest('picture')?.querySelectorAll('source')||[])])for(const k of ['srcset','data-srcset'])for(const c of (e.getAttribute(k)||'').split(','))variants.push(c.trim().split(/\s+/)[0]);
   if(!variants.some(u=>set.has(resolve(u))))continue;
   if(!img.complete||!img.naturalWidth||!img.naturalHeight){reason='原网页图片还未加载完成';continue}
   const result=capture(img,img.naturalWidth,img.naturalHeight,'原网页缩略图');if(result)return result
  }
  if(kind==='video')for(const v of document.querySelectorAll('video')){
   if(v.mediaKeys)continue;
   const variants=[v.currentSrc,v.src,...[...v.querySelectorAll('source')].map(s=>s.src)];
   if(!variants.some(u=>matchedVideo.has(resolve(u)))&&!(v.poster&&set.has(resolve(v.poster))))continue;
   if(v.readyState<2||!v.videoWidth||!v.videoHeight){reason='原网页视频尚未解码画面';continue}
   const result=capture(v,v.videoWidth,v.videoHeight,'原网页已加载画面');if(result)return result
  }
  return {reason}
 }
 async function source(item,urls){
  if(!Number.isInteger(item.tabId)||!Number.isInteger(item.frameId))return {reason:'原网页未关联'};
  try{const [{result}]=await chrome.scripting.executeScript({target:{tabId:item.tabId,frameIds:[item.frameId]},func:sourceThumbnail,args:[urls,item.url,item.type]});
   if(result?.src&&/^data:image\/(?:webp|png|jpeg);base64,/.test(result.src)){await decode(result.src);return result}return {reason:result?.reason||'原网页暂无可用画面'}
  }catch{return {reason:'原网页无法访问或已关闭'}}
 }
 function diagnostic(errors,page,video){
  const specific=errors.find(e=>/^http(401|403|404|410|429|5\d\d)$/.test(e.code))||errors.find(e=>['notImage','large','empty'].includes(e.code))||errors.find(e=>e.code==='timeout')||errors.find(e=>e.code==='network');
  if(video)return page?.reason||specific?.message||'没有可用视频封面';
  return specific?.message||page?.reason||'图片加载或解码失败';
 }
 async function load(item){
  const urls=candidates(item),errors=[];let page;
  // Preserve animated GIF and vector SVG previews when the real format loads.
  if(item.type==='gif'||item.type==='svg')for(const u of urls.slice(0,1)){try{await decode(u);return {src:u,label:'原格式预览'}}catch(e){errors.push(e)}}
  // Poster preferred over a current playback frame. For still images, prioritize page pixels.
  if(item.type==='video'&&urls.length){try{await decode(urls[0]);return {src:urls[0],label:'视频原封面'}}catch(e){errors.push(e)}}
  page=await source(item,urls);if(page.src)return page;
  for(const u of urls){try{await decode(u);return {src:u,label:'素材地址预览'}}catch(e){errors.push(e)}}
  for(const u of urls){try{return {src:await bytes(u),label:'本地图片预览'}}catch(e){errors.push(e)}}
  throw problem('preview',diagnostic(errors,page,item.type==='video'));
 }
 function get(item,retry=false){
  const k=key(item),old=cache.get(k);if(old&&(!retry||!old.failed)&&(!old.failed||Date.now()-old.at<30000))return old.promise;
  if(old)cache.delete(k);
  const entry={failed:false,promise:null};entry.promise=enqueue(()=>load(item)).catch(e=>{entry.failed=true;entry.at=Date.now();throw e}).finally(()=>{entry.settled=true});cache.set(k,entry);
  if(cache.size>MAX_CACHE)for(const [k,v] of cache){if(v.settled){cache.delete(k);if(cache.size<=MAX_CACHE)break}}
  return entry.promise
 }
 function show(item,img,success,failure,retry=false){
  get(item,retry).then(result=>{if(!img.isConnected)return;img.onload=()=>{img.classList.remove('preview-loading');success(result.label)};img.onerror=()=>{cache.delete(key(item));failure('图片显示时重新加载失败')};img.src=result.src}).catch(e=>{if(img.isConnected)failure(e.message||'预览失败')});
 }
 return {show,candidates,key};
})();

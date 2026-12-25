// PinVault floating download controls, isolated in a Shadow DOM. No Pinterest layout changes.
(() => {
 if(globalThis.__pinvaultOverlay)return;globalThis.__pinvaultOverlay=true;
 document.getElementById('pinvault-floating-controls')?.remove();const host=document.createElement('div');host.id='pinvault-floating-controls';
 Object.assign(host.style,{position:'fixed',inset:'0',zIndex:'2147483000',pointerEvents:'none',display:'none'});
 const root=host.attachShadow({mode:'closed'});
 const css=document.createElement('style');css.textContent=`
 :host{all:initial}
 .layer{position:fixed;inset:0;pointer-events:none;font-family:Arial,"Microsoft YaHei",sans-serif}
 button{pointer-events:auto;position:absolute;display:flex;align-items:center;gap:6px;border:1px solid #ffffff70;background:#fff;color:#253043;border-radius:9px;font:600 12px/1.2 Arial,"Microsoft YaHei",sans-serif;padding:9px 11px;box-shadow:0 3px 14px #17233230;cursor:pointer;white-space:nowrap;transition:opacity .12s,background .12s;opacity:0;transform:translateZ(0)}
 button:hover,button:focus-visible,button.visible{opacity:1}
 button:hover{background:#fdf3f6;color:#bf284a}
 button:not(.visible):not(:focus-visible){pointer-events:none}
 button.video{background:#bf284a;color:#fff;border-color:#fff9}
 button.video:hover{background:#a7193a}
 button:disabled{cursor:wait;opacity:.9}
 .symbol{font-size:16px;font-weight:800;line-height:12px}
 .toast{position:absolute;right:22px;bottom:25px;padding:13px 18px;border-radius:12px;background:#253043;color:#fff;font:13px/1.5 Arial,"Microsoft YaHei",sans-serif;box-shadow:0 8px 24px #0003;max-width:340px;pointer-events:none;display:none}
 .toast.on{display:block}
 `;
 const layer=document.createElement('div');layer.className='layer';
 const toast=document.createElement('div');toast.className='toast';toast.setAttribute('role','status');
 root.append(css,layer,toast);document.documentElement.append(host);
 let disabled=true,toastTimer=0,scheduled=false,mouse={x:-1000,y:-1000},lastPath=location.href,records=new Map();
 const touch=matchMedia('(hover: none)').matches;
 const CDN=raw=>{try{const u=new URL(raw,location.href);return u.protocol==='https:'&&u.hostname.endsWith('.pinimg.com')?u.href:''}catch{return ''}};
 const ext=url=>{try{return new URL(url).pathname.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase()||''}catch{return ''}};
 const videoURL=url=>{const u=CDN(url);return u&&['mp4','webm','mov','m4v','m3u8'].includes(ext(u))?u:''};
 const imageURL=url=>{const u=CDN(url);return u&&['jpg','jpeg','png','webp','avif','bmp','gif'].includes(ext(u))?u:''};
 const pinId=url=>{try{const u=new URL(url,location.href);if(u.origin!==location.origin)return '';return u.pathname.match(/^\/pin\/(?:[^/]*--)?(\d+)\/?$/)?.[1]||''}catch{return ''}};
 function tell(text){toast.textContent=text;toast.classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('on'),4200)}
 function boxOf(el){return el.closest('[data-test-id="pin"],[data-test-id="pinWrapper"],[data-test-id="pin-closeup-image"]')||el.closest('a[href*="/pin/"]')||el.parentElement}
 function linkId(el,box){return pinId((el.closest('a[href*="/pin/"]')||box?.querySelector('a[href*="/pin/"]'))?.href)}
 function pinFor(el,box,isPrimary){
  const link=el.closest('a[href*="/pin/"]')||box?.querySelector('a[href*="/pin/"]');
  let id=pinId(link?.href);if(!id&&isPrimary)id=pinId(location.href);
  if(!id)return null;
  return {id,url:location.origin+'/pin/'+id+'/',cover:imageURL(el.poster||el.currentSrc||el.src),title:el.alt||el.getAttribute('aria-label')||''}
 }
 function imageSources(img){
  const src=[{u:img.currentSrc||img.src,w:img.naturalWidth||0}];
  for(const el of [img,...(img.closest('picture')?.querySelectorAll('source')||[])]){
   for(const k of ['srcset','data-srcset'])for(const term of (el.getAttribute(k)||'').split(',')){const [u,size]=term.trim().split(/\s+/);if(u)src.push({u,w:parseFloat(size)||0})}
   if(el.getAttribute('data-src'))src.push({u:el.getAttribute('data-src'),w:0})
  }
  return [...new Set(src.sort((a,b)=>b.w-a.w).map(x=>imageURL(x.u)).filter(Boolean))]
 }
 function videoSources(v){return [...new Set([v?.currentSrc,v?.src,v?.getAttribute('data-src'),...(v?.querySelectorAll('source')||[])].map(x=>typeof x==='string'?x:x?.src).map(videoURL).filter(Boolean))]}
 function localPinMedia(pin,primary,kind){
  if(!pin)return [];
  let html='';
  if(primary)for(const el of document.querySelectorAll('meta[property],meta[name]'))html+=el.outerHTML;
  // Restrict page metadata to exact Pin ID, avoid picking other videos from the feed.
  for(const script of document.querySelectorAll('script:not([src])')){
   const text=script.textContent||'';if(text.length<8000000&&text.includes(pin.id))html+='<script>'+text+'</'+'script>';
   if(html.length>10000000)break;
  }
  try{const found=parsePinDetail(html,pin).filter(x=>x.type===kind);return found.length===1?[found[0].url,...(found[0].altURLs||[])]:[]}catch{return []}
 }
 function matchingLoaded(info){
  const v=info.el?.tagName==='VIDEO'?info.el:info.box?.querySelector('video');
  const own=v&&globalThis.__pinvaultPlayerMedia?.get(v);
  const primary=info.primary&&document.querySelectorAll('video').length===1;
  const collection=own?.src===v?.currentSrc&&own?.urls?.size?[...own.urls]:primary?[...(globalThis.__pinvaultPublicMediaURLs||[])]:[];
  const audio=collection.map(videoURL).filter(u=>u&&ext(u)==='m3u8'&&/(?:^|[\/_-])(?:audio|aac|sound)(?:[\/_\-.]|$)/i.test(new URL(u).pathname));
  const audioURL=own?.src===v?.currentSrc&&own?.urls?.size&&audio.length===1?audio[0]:null;
  const urls=collection.map(videoURL).filter(Boolean).filter(u=>{
    const p=new URL(u).pathname;
    return !/(?:^|[\/_-])(?:audio|aac|sound)(?:[\/_\-.]|$)/i.test(p)&&!(/\/(?:segments?|fragments?|chunks?)\//i.test(p)||/\/hls\/.*\.(mp4|m4v)$/i.test(p)||/_\d{1,5}\.(mp4|m4v)$/i.test(p))
  });
  const master=urls.filter(u=>/\.m3u8(?:[?#]|$)/i.test(u)&&/(?:master|index|playlist)(?:[_.-]|\/)/i.test(new URL(u).pathname));
  if(master.length===1)return {urls:master,audioURL};
  const group=new Map();
  for(const u of urls){const p=new URL(u).pathname;
   const key=p.split('/').pop().match(/[a-f0-9]{24,64}/i)?.[0]||p.replace(/\.(mp4|webm|m3u8)$/i,'');
   if(!group.has(key))group.set(key,[]);group.get(key).push(u)
  }
  if(group.size===1){const choices=[...group.values()][0];return {urls:choices.sort((a,b)=>Number(ext(b)==='m3u8')-Number(ext(a)==='m3u8')),audioURL}}
  const manifests=urls.filter(u=>ext(u)==='m3u8');
  if(manifests.length===1)return {urls:manifests,audioURL};
  return {urls:[],audioURL:null};
 }
 function rectOf(el){const r=el.getBoundingClientRect();if(r.width<130||r.height<110||r.bottom<45||r.top>innerHeight-25||r.right<60||r.left>innerWidth-40)return null;return r}
 function videoMarked(box){
  if(!box)return false;
  if(box.querySelector('video,[data-test-id*="video"],[data-test-id*="duration"],[aria-label*="Play video" i],[aria-label*="播放视频"]'))return true;
  const label=(box.textContent||'').trim().slice(0,100);
  return /(?:^|\s)\d{1,2}:\d{2}(?:\s|$)/.test(label)
 }
 function build(){
  if(disabled)return;
  if(!host.isConnected)document.documentElement.append(host);
  if(lastPath!==location.href){lastPath=location.href;for(const r of records.values())r.button.remove();records.clear()}
  const candidates=[],used=new Set(),vs=[...document.querySelectorAll('video')],imgList=[...document.querySelectorAll('img')];
  const primaryEl=[...vs,...imgList].filter(e=>pinId(location.href)&&rectOf(e)).sort((a,b)=>{const r=a.getBoundingClientRect(),s=b.getBoundingClientRect();return s.width*s.height-r.width*r.height})[0];
  for(const el of vs){
   const rect=rectOf(el);if(!rect)continue;
   const box=boxOf(el);if(box)used.add(box);const primary=el===primaryEl&&!!pinId(location.href)&&(!linkId(el,box)||linkId(el,box)===pinId(location.href));
   candidates.push({el,rect,box,kind:'video',primary,pin:pinFor(el,box,primary),direct:videoSources(el)});
  }
  for(const el of imgList){
   const rect=rectOf(el);if(!rect)continue;
   const urls=imageSources(el);if(!urls.length)continue;
   const box=boxOf(el);if(used.has(box)||box?.querySelector('video'))continue;
   const primary=el===primaryEl&&!!pinId(location.href)&&(!linkId(el,box)||linkId(el,box)===pinId(location.href)),pin=pinFor(el,box,primary);
   // Exclude avatar/logo images and unrelated page chrome.
   if(!pin&&!primary)continue;
   let kind=urls.some(u=>ext(u)==='gif')?'gif':videoMarked(box)?'video':'image';
   if(kind==='video'&&!pin)kind='image';
   if(box)used.add(box);
   candidates.push({el,rect,box,kind,primary,pin,direct:kind==='video'?[]:kind==='gif'?urls.filter(u=>ext(u)==='gif'):urls});
  }
  const keep=new Set();
  for(const c of candidates.slice(0,80)){
   keep.add(c.el);let record=records.get(c.el);
   if(!record){const button=document.createElement('button');button.type='button';const icon=document.createElement('span');icon.className='symbol';icon.textContent='↓';const label=document.createElement('span');button.append(icon,label);
    record={button,label,candidate:c,busy:false};records.set(c.el,record);layer.append(button);
    button.addEventListener('pointerdown',e=>{e.stopPropagation()});
    button.addEventListener('click',async e=>{e.preventDefault();e.stopPropagation();if(disabled||record.busy)return;const info=record.candidate;record.busy=true;button.disabled=true;label.textContent='正在获取…';
     try{
      let urls=info.kind==='video'?videoSources(info.el).concat(info.direct):info.direct;
      let preferStream=false,audioURL=null;
      if(info.kind==='video'&&!urls.length){const loaded=matchingLoaded(info);urls=loaded.urls;audioURL=loaded.audioURL;preferStream=urls.some(u=>ext(u)==='m3u8')}
      if((info.kind==='video'||info.kind==='gif')&&!urls.length)urls=localPinMedia(info.pin,info.primary,info.kind);
      const r=await chrome.runtime.sendMessage({type:'pinvault-direct-download',kind:info.kind,urls:[...new Set(urls)],pin:info.pin,preferStream,audioURL});
      if(!r?.ok)throw Error(r?.error||'下载请求失败');
      label.textContent='已提交下载';tell('已提交下载，请在浏览器下载记录中查看进度。');
     }catch(err){label.textContent='重试下载';tell(err.message+'。若暂不可用，可稍后重试或使用工作台。')}
     finally{record.busy=false;button.disabled=false;setTimeout(schedule,1400)}
    });
   }
   record.candidate=c;const b=record.button;
   b.classList.toggle('video',c.kind==='video');
   if(!record.busy)record.label.textContent=c.kind==='video'?'下载视频':c.kind==='gif'?'下载 GIF':'下载图片';
   b.setAttribute('aria-label',record.label.textContent);b.title='PinVault · '+record.label.textContent;
   const r=c.rect,visible=true;
   b.classList.toggle('visible',visible);
   const bw=c.kind==='video'?97:92;
   b.style.left=Math.max(4,Math.min(innerWidth-bw-7,r.right-bw-9))+'px';
   b.style.top=Math.max(5,Math.min(innerHeight-35,r.top+9))+'px';
  }
  for(const [el,r] of records)if(!keep.has(el)){r.button.remove();records.delete(el)}
 }
 function schedule(){if(disabled||scheduled)return;scheduled=true;setTimeout(()=>{scheduled=false;requestAnimationFrame(build)},70)}
 addEventListener('pointermove',e=>{mouse={x:e.clientX,y:e.clientY};for(const {button,candidate,busy} of records.values()){const r=candidate.rect;button.classList.add('visible')}},{passive:true,capture:true});
 addEventListener('scroll',schedule,{capture:true,passive:true});addEventListener('resize',schedule,{passive:true});addEventListener('popstate',schedule);
 new MutationObserver(list=>{if(list.some(m=>m.target!==host))schedule()}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['src','srcset','poster','href']});
 setInterval(schedule,1200);
 globalThis.MVOverlayState.subscribe(enabled=>{
  disabled=!enabled;host.style.setProperty('display',enabled?'block':'none','important');
  if(disabled){for(const r of records.values())r.button.remove();records.clear();toast.classList.remove('on');clearTimeout(toastTimer)}
  else schedule()
 });
})();

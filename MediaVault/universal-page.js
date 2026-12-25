(() => {
 if(globalThis.__mvInstalled)return;globalThis.__mvInstalled=true;
 if(!/^https?:$/.test(location.protocol)||/(^|\.)pinterest\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/i.test(location.hostname))return;
 const resources=globalThis.__mvResources ||= new Map();
 let disabled=true,host,layer,toast,observer,raf=0,mouseX=-999,mouseY=-999;
 const records=new Map();
 const url=raw=>{try{if(!raw)return '';const a=new URL(raw,location.href);return ['http:','https:'].includes(a.protocol)&&!a.username&&!a.password?a.href:''}catch{return ''}};
 const type=u=>{try{const p=new URL(u).pathname.toLowerCase();if(/\.gif$/.test(p))return 'gif';if(/\.svg$/.test(p))return 'svg';if(/\.(mp4|webm|mov|m4v|ogv|m3u8)$/.test(p)&&!/(?:\/segments?\/|\/chunks?\/|\/fragments?\/|_\d{1,5}\.mp4$)/.test(p))return 'video';if(/\.(jpe?g|png|webp|avif|bmp|apng|tiff?)$/.test(p))return 'image';return ''}catch{return ''}};
 let page=location.href;
 function remember(raw,kind,mime=''){if(disabled)return;const u=url(raw);if(!u||!kind)return;if(page!==location.href){page=location.href;resources.clear()}if(resources.size<1500)resources.set(u,{url:u,type:kind,mime,stream:/\.m3u8(?:[?#]|$)/i.test(u)||/mpegurl/i.test(mime)})}
 try{observer=new PerformanceObserver(list=>{for(const e of list.getEntries()){const u=url(e.name);remember(u,type(u))}});observer.observe({type:'resource',buffered:true})}catch{}
 chrome.runtime.onMessage.addListener((m,s)=>{
  if(s.id!==chrome.runtime.id)return;
  if(m.type==='mv-resource')remember(m.item?.url,m.item?.type,m.item?.mime);
  
 });
 const lazyAttrs=['data-src','data-original','data-original-src','data-lazy-src','data-lazyload-src','data-image','data-image-src','data-img','data-ks-lazyload','data-lazy','data-src-original'];
 function candidates(img){
  const out=[{u:img.currentSrc||img.src,w:img.naturalWidth||0}];
  for(const k of lazyAttrs){const u=img.getAttribute(k);if(u&&url(u))out.push({u,w:1})}
  for(const e of [img,...(img.closest('picture')?.querySelectorAll('source')||[])])for(const k of ['srcset','data-srcset','data-lazy-srcset'])for(const c of (e.getAttribute(k)||'').split(',')){const [u,w]=c.trim().split(/\s+/);out.push({u,w:parseFloat(w)||0})}
  return [...new Set(out.sort((a,b)=>b.w-a.w).map(x=>url(x.u)).filter(Boolean))];
 }
 function backgroundURL(el){
  try{const value=getComputedStyle(el).backgroundImage||'';for(const m of value.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*))\s*\)/gi)){const u=url(m[1]||m[2]||m[3]);if(u)return u}}catch{}
  for(const k of lazyAttrs){const u=url(el.getAttribute(k));if(u&&['image','gif','svg'].includes(type(u)))return u}
  return '';
 }
 function rectOverlap(a,b){const w=Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left)),h=Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));return w*h/Math.min(a.width*a.height,b.width*b.height)}
 function videoItem(v){
  if(v.mediaKeys)return null;
  const known=[v.currentSrc,v.src,...[...v.querySelectorAll('source')].map(x=>x.src)].map(url).filter(Boolean);
  if(known.length){const u=known[0];return {url:u,type:'video',stream:/\.m3u8(?:[?#]|$)/i.test(u)}}
  // A Blob-backed player can be matched only when there's one player and an unambiguous loaded manifest.
  if(document.querySelectorAll('video').length!==1)return null;
  const matches=[...resources.values()].filter(x=>x.type==='video'&&x.stream);
  return matches.length===1?matches[0]:null;
 }
 function notify(msg){if(toast){toast.textContent=msg;toast.classList.add('on');setTimeout(()=>toast?.classList.remove('on'),3500)}}
 function schedule(){if(disabled||raf)return;raf=setTimeout(()=>{raf=0;requestAnimationFrame(draw)},80)}
 function rect(el){const r=el.getBoundingClientRect();return r.width>=90&&r.height>=80&&r.bottom>15&&r.right>40&&r.top<innerHeight-15&&r.left<innerWidth-40?r:null}
 function init(){
  if(disabled||host||!document.documentElement)return;
  document.getElementById('mediavault-controls')?.remove();host=document.createElement('div');host.id='mediavault-controls';
  for(const [k,val] of Object.entries({position:'fixed',inset:'0','z-index':'2147483000','pointer-events':'none',display:'block',width:'100vw',height:'100vh',margin:'0',padding:'0',border:'0',visibility:'visible',opacity:'1'}))host.style.setProperty(k,val,'important');const root=host.attachShadow({mode:'closed'});
  const css=document.createElement('style');css.textContent=`
  :host{all:initial}
  .layer{position:fixed;inset:0;pointer-events:none;font-family:Arial,"Microsoft YaHei",sans-serif}
  button{position:absolute;pointer-events:auto;white-space:nowrap;border:1px solid #ffffff80;border-radius:8px;background:#fff;color:#27354a;font:600 12px Arial,"Microsoft YaHei",sans-serif;padding:9px 11px;box-shadow:0 3px 15px #0003;opacity:1;cursor:pointer;box-sizing:border-box;line-height:1.2}
  button.show,button:focus-visible{opacity:1}button:hover{color:#176dcc;background:#eef6ff}button.video{background:#166cce;color:white}button:disabled{opacity:.8;cursor:wait}
  .toast{display:none;position:absolute;right:15px;bottom:18px;background:#253043;color:white;font:13px/1.5 Arial,"Microsoft YaHei",sans-serif;padding:12px 16px;border-radius:10px;max-width:300px}.toast.on{display:block}
  `;
  layer=document.createElement('div');layer.className='layer';toast=document.createElement('div');toast.className='toast';root.append(css,layer,toast);document.documentElement.append(host);
  new MutationObserver(schedule).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['src','srcset','poster','style','class',...lazyAttrs]});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule()});
  setInterval(()=>{if(!document.hidden)schedule()},1400);
  addEventListener('scroll',schedule,{capture:true,passive:true});addEventListener('resize',schedule,{passive:true});
  addEventListener('pointermove',e=>{mouseX=e.clientX;mouseY=e.clientY;for(const rec of records.values())visibility(rec)},{capture:true,passive:true});schedule();
 }
 function visibility(r){r.button.classList.add('show')}
 function draw(){
  if(disabled||!layer)return;if(!host.isConnected)document.documentElement.append(host);const keep=new Set(),list=[];
  for(const v of document.querySelectorAll('video')){const r=rect(v);if(r&&!v.mediaKeys)list.push({el:v,rect:r,kind:'video'})}
  for(const img of document.querySelectorAll('img')){const r=rect(img),u=candidates(img)[0];if(r&&u&&!list.some(x=>rectOverlap(x.rect,r)>.95&&x.kind==='video'))list.push({el:img,rect:r,kind:type(u)||'image',asset:u})}
  // Product grids frequently use CSS background images instead of IMG elements.
  const selectors='[style*=background],[data-src],[data-original],[data-lazy-src],[data-image],[class*=image],[class*=Image],[class*=thumbnail],[class*=picture],[class*=photo],[class*=media]';
  const bgNodes=[...document.querySelectorAll(selectors)].slice(0,2500);
  for(const el of bgNodes){if(el===host||['IMG','VIDEO','SOURCE','PICTURE','BODY','HTML'].includes(el.tagName))continue;const r=rect(el);if(!r||list.some(x=>rectOverlap(x.rect,r)>.88))continue;const u=backgroundURL(el);if(u)list.push({el,rect:r,kind:type(u)||'image',asset:u,background:true})}
  for(const e of list.slice(0,100)){
   keep.add(e.el);let r=records.get(e.el);
   if(!r){const b=document.createElement('button');b.type='button';r={...e,button:b};records.set(e.el,r);layer.append(b);
    b.addEventListener('pointerdown',ev=>ev.stopPropagation());b.addEventListener('click',async ev=>{ev.preventDefault();ev.stopPropagation();if(disabled||r.busy)return;
     const item=r.kind==='video'?videoItem(r.el):{url:r.background?backgroundURL(r.el)||r.asset:candidates(r.el)[0]||r.asset,type:r.kind};
     if(!item?.url){notify('该播放器暂未公开完整媒体地址，试试素材工作台。');return}
     r.busy=true;r.button.disabled=true;r.button.textContent='准备下载…';
     try{const result=await chrome.runtime.sendMessage({type:'mv-download',item});if(!result?.ok)throw Error(result?.error||'下载失败');notify('已提交下载，请查看浏览器下载记录。')}catch(e){notify(e.message)}finally{r.busy=false;r.button.disabled=false;schedule()}
    })
   }
   Object.assign(r,e);r.button.classList.toggle('video',e.kind==='video');if(!r.busy)r.button.textContent='↓ 下载'+({video:'视频',gif:' GIF',svg:' SVG',image:'图片'}[e.kind]||'素材');
   const bw=r.button.offsetWidth||94;r.button.style.left=Math.max(4,Math.min(innerWidth-bw-5,e.rect.right-bw-7))+'px';r.button.style.top=Math.max(5,Math.min(innerHeight-30,e.rect.top+8))+'px';visibility(r)
  }
  for(const [el,r] of records)if(!keep.has(el)){r.button.remove();records.delete(el)}
 }
 function applyEnabled(enabled){
  disabled=!enabled;
  if(disabled){if(host)host.style.setProperty('display','none','important');for(const r of records.values())r.button.remove();records.clear();resources.clear();if(toast)toast.classList.remove('on');return}
  if(host)host.style.setProperty('display','block','important');
  try{for(const e of performance.getEntriesByType('resource')){const u=url(e.name);remember(u,type(u))}}catch{}
  if(document.readyState!=='loading')init();
  schedule();
 }
 globalThis.MVOverlayState.subscribe(applyEnabled);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{if(!disabled)init()},{once:true});
})();

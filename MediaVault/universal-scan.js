(() => {
 const items=new Map(),blocked=document.querySelectorAll('video').length;
 const url=raw=>{try{if(!raw)return '';const u=new URL(raw,location.href);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}};
 function type(u,hint='',mime=''){const p=new URL(u).pathname.toLowerCase();if(/\.(m4s|ts|aac|mpd)$/.test(p)||/\/(?:segments?|fragments?|chunks?)\//.test(p))return '';if(/\.gif$/.test(p)||mime==='image/gif')return 'gif';if(/\.svg$/.test(p)||mime==='image/svg+xml')return 'svg';if(/\.m3u8$/.test(p)||/mpegurl/i.test(mime))return 'video';if(/\.(mp4|webm|mov|m4v|ogv)$/.test(p)||hint==='video'||mime.startsWith('video/'))return 'video';if(/\.(jpg|jpeg|png|webp|avif|bmp|apng|tiff?)$/.test(p)||hint==='image'||mime.startsWith('image/'))return 'image';return ''}
 function add(raw,hint='',w=0,h=0,preview='',title='',mime='',alternates=[]){
  const u=url(raw);if(!u)return;const t=type(u,hint,mime);if(!t)return;
  if(t==='video'&&/\/(?:hls|dash)\/.*\.(?:mp4|m4v)$|_\d{1,5}\.mp4$/i.test(new URL(u).pathname))return;
  const key=u.split('#')[0],old=items.get(key),p=url(preview);
  const previewCandidates=[...new Set([p,...alternates.map(url),...(t==='video'?[]:[u])].filter(Boolean))].slice(0,10);
  const item={key,url:u,type:t,previewCandidates,width:w,height:h,preview:t==='video'?p:p||u,title:String(title||'').slice(0,160),mime,stream:/\.m3u8(?:[?#]|$)/i.test(u)||/mpegurl/i.test(mime),page:location.href,sourceTitle:document.title};
  if(!old||(!old.preview&&item.preview)||w*h>old.width*old.height){if(old)item.previewCandidates=[...new Set([...item.previewCandidates,...old.previewCandidates])].slice(0,10);items.set(key,item)}else old.previewCandidates=[...new Set([...old.previewCandidates,...item.previewCandidates])].slice(0,10);
 }
 for(const img of document.querySelectorAll('img')){
  const w=img.naturalWidth||img.width||0,h=img.naturalHeight||img.height||0;if(w&&h&&(w<32||h<32))continue;
  const list=[{u:img.currentSrc||img.src,w},{u:img.getAttribute('src'),w:0}];for(const k of ['data-src','data-lazy-src','data-original','data-url','data-image','data-full-src','data-src-original','data-thumbnail','data-thumb','data-lazy']){const u=img.getAttribute(k);if(u)list.push({u,w:0})}for(const e of [img,...(img.closest('picture')?.querySelectorAll('source')||[])])for(const k of ['srcset','data-srcset'])for(const c of (e.getAttribute(k)||'').split(',')){const [u,sz]=c.trim().split(/\s+/);if(u)list.push({u,w:parseFloat(sz)||0})}
  const best=list.sort((a,b)=>b.w-a.w).find(x=>url(x.u));if(best)add(best.u,'image',w,h,img.currentSrc||img.src,img.alt,'',list.map(x=>x.u));
 }
 for(const v of document.querySelectorAll('video'))if(!v.mediaKeys)for(const u of [v.currentSrc,v.src,...[...v.querySelectorAll('source')].map(e=>e.src)])add(u,'video',v.videoWidth,v.videoHeight,v.poster,v.getAttribute('aria-label'));
 for(const e of document.querySelectorAll('a[href],meta[property],meta[name]')){
  if(e.tagName==='A')add(e.href);
  else {const k=e.getAttribute('property')||e.name||'';if(/^og:image(?::url|:secure_url)?$/.test(k))add(e.content,'image');if(/^og:video(?::url|:secure_url)?$/.test(k))add(e.content,'video')}
 }
 for(const e of [...document.querySelectorAll('[style*="background"],[class*="bg-"],[class*="background"]')].slice(0,500)){
  const s=getComputedStyle(e).backgroundImage;if(!s||s==='none')continue;for(const m of s.matchAll(/url\(["']?(.*?)["']?\)/g))add(m[1],'image',e.clientWidth,e.clientHeight);
 }
 for(const e of performance.getEntriesByType('resource'))add(e.name);
 for(const x of (globalThis.__mvResources||new Map()).values())add(x.url,x.type,0,0,'','',x.mime);
 // Include Pinterest's own observed URLs when its dedicated monitor is active.
 for(const u of (globalThis.__pinvaultPublicMediaURLs||new Set()))add(u);
 return {items:[...items.values()].slice(0,1200),title:document.title,page:location.href,players:blocked};
})()

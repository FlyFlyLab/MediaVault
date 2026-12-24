// Isolated-world scan. No private API calls. Group variants by a stable CDN asset fingerprint.
(() => {
 const items=new Map(),players=[];
 const cached=globalThis.__pinvaultParsedScripts ||= new WeakMap();
 const mediaSet=globalThis.__pinvaultPublicMediaURLs ||= new Set();
 const allowed=raw=>{try{if(typeof raw!=='string'||!raw)return null;const u=new URL(raw,location.href);return u.protocol==='https:'&&u.hostname.endsWith('.pinimg.com')?u.href:null}catch{return null}};
 const imgURL=raw=>{const u=allowed(raw);return u&&/\.(?:jpe?g|png|webp|avif|bmp|gif)(?:[?#]|$)/i.test(u)?u:null};
 const fingerprint=u=>{const p=new URL(u).pathname;const base=p.split('/').pop();return base.match(/(?:^|[^a-f0-9])([a-f0-9]{24,64})(?=$|[^a-f0-9])/i)?.[1]?.toLowerCase()||p.match(/\/([a-f0-9]{24,64})\//i)?.[1]?.toLowerCase()||''};
 function typeFor(u,hint){const p=new URL(u).pathname.toLowerCase();if(/\.gif$/.test(p))return 'gif';if(/\.(mp4|webm|mov|m4v|m3u8)$/.test(p))return 'video';if(/\.(jpe?g|png|webp|avif|bmp)$/.test(p)||hint==='image'&&!/\.(mpd|m4s|ts)$/.test(p))return 'image';return null}
 function segment(u){const p=new URL(u).pathname.toLowerCase();return /\/(?:segments?|fragments?|chunks?)\//.test(p)||/\/(?:hls|dash)\/.*\.(?:mp4|m4v)$/.test(p)||/(?:^|[._-])(?:init|seg(?:ment)?|chunk|frag(?:ment)?)[_-]?\d*\.(?:mp4|m4v)$/.test(p)||/_[0-9]{1,5}\.(?:mp4|m4v)$/.test(p)}
 function put(raw,hint,w=0,h=0,cover='',title='',strength=0){
  const u=allowed(raw);if(!u)return;const type=typeFor(u,hint);if(!type||type==='video'&&segment(u))return;
  const p=new URL(u),stream=/\.m3u8$/i.test(p.pathname),hash=fingerprint(u);
  const key=type==='video'?'video:'+ (hash||p.pathname.replace(/(?:[_-](?:\d{3,4}p|\d{3,4}x\d{3,4}|hd|sd))?\.(mp4|webm|mov|m4v|m3u8)$/i,'')):p.pathname.replace(/^\/(?:originals|\d+x(?:\d+)?(?:_RS)?)\//i,'/');
  const pathSize=Number(p.pathname.match(/(?:\/|[_-])(\d{3,4})(?:p|x)(?:\/|[._-]|\d|$)/i)?.[1]||0);
  w=Number(w)||0;h=Number(h)||0;
  const score=(type==='video'&&!stream?1e12:0)+(p.pathname.startsWith('/originals/')?1e12:0)+Math.max(w*h,pathSize*pathSize);
  const poster=imgURL(cover)||(typeof cover==='string'&&cover.startsWith('data:image/jpeg;base64,')&&cover.length<350000?cover:'');
  const old=items.get(key);
  const next={url:u,type,width:w,height:h,preview:type==='video'?poster:(imgURL(cover)||u),title:String(title||'').slice(0,160),score,key,stream,coverRank:poster?strength:0,hash};
  if(!old){items.set(key,next);return}
  const best=score>old.score?next:old,other=best===next?old:next;
  const coverBest=next.coverRank>old.coverRank?next:old;
  const altURLs=[...new Set([...(old.altURLs||[]),old.url,u])].filter(x=>x!==best.url).slice(0,12);
  items.set(key,{...best,preview:type==='video'?coverBest.preview:best.preview,coverRank:coverBest.coverRank,title:best.title||other.title,width:best.width||other.width,height:best.height||other.height,altURLs});
 }
 function variants(el){const list=[el.currentSrc,el.src,el.getAttribute('data-src')];for(const s of [el.getAttribute('srcset'),el.getAttribute('data-srcset')])if(s)for(const c of s.split(','))list.push(c.trim().split(/\s+/)[0]);return list.filter(Boolean)}
 for(const img of document.querySelectorAll('img')){
  const w=img.naturalWidth||img.width||0,h=img.naturalHeight||img.height||0;if(w&&h&&(w<120||h<120))continue;
  for(const u of variants(img))put(u,'image',w,h,img.currentSrc||img.src,img.alt,1);
  const pic=img.closest('picture');if(pic)for(const src of pic.querySelectorAll('source'))for(const u of variants(src))put(u,'image',w,h,img.currentSrc||img.src,img.alt,1);
 }
 function playerCover(v){
  const own=imgURL(v.poster);if(own)return {url:own,rank:5};
  const box=v.closest('[data-test-id="pin"],[data-test-id="pinWrapper"],[data-test-id="pin-closeup-image"],a[href*="/pin/"]')||v.parentElement?.parentElement;
  const pic=box?.querySelector('img');const u=imgURL(pic?.currentSrc||pic?.src);if(u)return {url:u,rank:4};
  if(v.readyState>=2&&v.videoWidth>0){try{const c=document.createElement('canvas');c.width=Math.min(v.videoWidth,360);c.height=Math.round(c.width*v.videoHeight/v.videoWidth);c.getContext('2d').drawImage(v,0,0,c.width,c.height);return {url:c.toDataURL('image/jpeg',.76),rank:3}}catch{}}
  return {url:'',rank:0};
 }
 for(const v of document.querySelectorAll('video')){
  const cover=playerCover(v),urls=[v.currentSrc,v.src,...[...v.querySelectorAll('source')].map(s=>s.src)].filter(Boolean),title=v.getAttribute('aria-label')||'';
  players.push({cover,urls,title,w:v.videoWidth,h:v.videoHeight,active:!v.paused});
  for(const u of urls)put(u,'video',v.videoWidth,v.videoHeight,cover.url,title,cover.rank);
 }
 const og=imgURL(document.querySelector('meta[property="og:image"]')?.content);
 for(const meta of document.querySelectorAll('meta[property],meta[name]')){
  const k=meta.getAttribute('property')||meta.name;if(/^og:video(?::(?:url|secure_url))?$/.test(k))put(meta.content,'video',0,0,og,document.title,5);
  if(/^og:image(?::(?:url|secure_url))?$/.test(k))put(meta.content,'image',0,0,meta.content,document.title,1);
 }
 // Parse page-provided JSON, matching a video's local metadata to its own cover.
 function pickImage(o,depth=0){
  if(depth>4||!o)return '';if(typeof o==='string')return imgURL(o)||'';
  if(typeof o!=='object')return '';
  if(Array.isArray(o)){for(const v of o){const r=pickImage(v,depth+1);if(r)return r}return ''}
  for(const k of ['url','src','contentUrl','orig','original','736x','564x','base','large','medium','small']){const r=pickImage(o[k],depth+1);if(r)return r}
  for(const v of Object.values(o)){const r=pickImage(v,depth+1);if(r)return r}return '';
 }
 function directCover(o){for(const k of ['thumbnailUrl','thumbnail_url','thumbnail','thumbnail_image','cover_image_url','cover_image','coverImage','poster','poster_url','image_url','image','images','image_large_url']){const c=pickImage(o[k]);if(c)return c}return ''}
 function parseObject(o,out,depth=0,scope=null){
  if(!o||typeof o!=='object'||depth>25||out.length>4000)return;
  if(Array.isArray(o)){for(const v of o)parseObject(v,out,depth+1,scope);return}
  const ownCover=directCover(o);
  const title=typeof o.title==='string'?o.title:typeof o.grid_title==='string'?o.grid_title:typeof o.name==='string'?o.name:'';
  const local=ownCover?{cover:ownCover,title,rank:6}:scope;
  for(const [k,v] of Object.entries(o)){
   if(typeof v==='string'){
    const u=allowed(v);if(u&&/\.(mp4|webm|mov|m4v|m3u8|gif)(?:[?#]|$)/i.test(u))out.push([u,Number(o.width)||0,Number(o.height)||0,local?.cover||'',title||local?.title||'',local?.rank||0]);
   }else if(v&&typeof v==='object'){
    // Only propagate cover through explicitly video-related subtrees, never an entire feed.
    const next=/^(?:videos?|video_list|videoList|video_data|videoData|video_urls|videoUrl|V_[\w-]+|url_list|sources|variants|renditions|formats|media)$/i.test(k)?local:scope&&/^(?:[A-Z]_\w+|\d+x\d+|[0-9]+p)$/i.test(k)?scope:null;
    parseObject(v,out,depth+1,next);
   }
  }
 }
 function rawMatches(raw,out){const decoded=raw.replace(/\\u002[fF]/g,'/').replace(/\\u003[aA]/g,':').replace(/\\u0026/g,'&').replace(/\\\//g,'/').replace(/&amp;/g,'&');for(const url of decoded.match(/https:\/\/(?:[a-z0-9-]+\.)*pinimg\.com\/[^\s"'<>\\]+/gi)||[]){const u=url.replace(/[),;\]}]+$/,'');if(/\.(mp4|webm|mov|m4v|m3u8|gif)(?:[?#]|$)/i.test(u))out.push([u,0,0,'','',0])}}
 for(const script of document.querySelectorAll('script:not([src])')){
  const raw=script.textContent||'';if(!raw||raw.length>16000000)continue;
  let parsed=cached.get(script);if(!parsed||parsed.length!==raw.length){const found=[];try{parseObject(JSON.parse(raw),found)}catch{}rawMatches(raw,found);parsed={length:raw.length,found};cached.set(script,parsed)}
  for(const a of parsed.found)put(a[0],'',...a.slice(1));
 }
 for(const a of document.querySelectorAll('a[href]'))if(/\.(gif|mp4|webm|mov|m4v|m3u8)(?:[?#]|$)/i.test(a.href||''))put(a.href,'',0,0,'',a.textContent);
 for(const el of document.querySelectorAll('[data-src],[data-url],[data-video-url],[data-pin-media],[data-video-src]'))for(const attr of ['data-src','data-url','data-video-url','data-pin-media','data-video-src']){const found=[];rawMatches(el.getAttribute(attr)||'',found);for(const a of found)put(a[0],'',...a.slice(1))}
 try{for(const r of performance.getEntriesByType('resource'))if(r.startTime>=(globalThis.__pinvaultNavigationTime||0)&&/\.(mp4|webm|mov|m4v|m3u8|gif)(?:[?#]|$)/i.test(r.name))mediaSet.add(r.name)}catch{}
 for(const u of mediaSet)put(u,'');
 const videos=[...items.values()].filter(x=>x.type==='video');
 // Match captured player cover only when association is unambiguous.
 if(videos.length===1&&players.length===1){const p=players[0],v=videos[0];if(p.cover.url&&p.cover.rank>v.coverRank)put(v.url,'video',p.w,p.h,p.cover.url,p.title,p.cover.rank)}
 if(videos.length===1&&og&&/\/pin\//.test(location.pathname||'')&&!videos[0].preview)put(videos[0].url,'video',0,0,og,document.title,4);
 // Match cover filename fingerprint, when CDN names really coincide.
 const stills=new Map([...items.values()].filter(x=>x.type==='image'&&x.hash).map(x=>[x.hash,x]));
 for(const v of videos)if(!items.get(v.key).preview&&v.hash&&stills.has(v.hash))put(v.url,'video',0,0,stills.get(v.hash).preview,'',3);
 const pinLinks=new Map();
 for(const a of document.querySelectorAll('a[href*="/pin/"]')){
  try{const u=new URL(a.href,location.href),m=u.pathname.match(/^\/pin\/(?:[^/]*--)?(\d+)\/?$/);if(!m||u.origin!==location.origin)continue;const box=a.closest('[data-test-id="pin"],[data-test-id="pinWrapper"]')||a;const img=box.querySelector('img');const label=(box.getAttribute('aria-label')||'')+' '+(a.getAttribute('aria-label')||'')+' '+(box.textContent||'').slice(0,100);const priority=box.querySelector('video,[data-test-id*="video"],[data-test-id*="duration"]')||/\b(?:video|gif|\d{1,2}:\d{2})\b|视频|动图/ig.test(label)?1:0;pinLinks.set(m[1],{id:m[1],url:u.origin+'/pin/'+m[1]+'/',cover:imgURL(img?.currentSrc||img?.src)||'',title:img?.alt||'',priority});}catch{}
 }
 return {pageURL:location.href,pinLinks:[...pinLinks.values()].sort((a,b)=>b.priority-a.priority).slice(0,200),items:[...items.values()].sort((a,b)=>Number(b.type!=='image')-Number(a.type!=='image')).slice(0,600),streamCount:players.filter(v=>v.urls.some(u=>u.startsWith('blob:'))).length,title:document.title};
})()

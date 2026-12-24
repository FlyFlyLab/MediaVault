// Resolve only the public HTML of Pin links already present on the current page; never authenticated APIs.
(function(root){
 const mediaURL=u=>{try{const a=new URL(u);return a.protocol==='https:'&&a.hostname.endsWith('.pinimg.com')?a.href:''}catch{return ''}};
 const img=u=>{const a=mediaURL(u);return /\.(jpg|jpeg|png|webp|avif|gif)(?:[?#]|$)/i.test(a)?a:''};
 const pick=(o,d=0)=>{if(d>4||!o)return '';if(typeof o==='string')return img(o);if(typeof o!=='object')return '';for(const k of ['url','orig','original','736x','src','thumbnailUrl']){const r=pick(o[k],d+1);if(r)return r}for(const v of Object.values(o)){const r=pick(v,d+1);if(r)return r}return ''};
 function parseDetail(html,pin){
  const found=new Map();
  let cover=pin.cover||'',title=pin.title||'';
  function put(raw,w=0,h=0,poster=cover,name=title){
   const u=mediaURL(raw);if(!u||!/\.(?:mp4|webm|mov|m4v|m3u8|gif)(?:[?#]|$)/i.test(u))return;
   const p=new URL(u).pathname,stream=/\.m3u8$/i.test(p),type=/\.gif$/i.test(p)?'gif':'video';
   if(type==='video'&&(/\/(?:segments?|fragments?|chunks?)\//i.test(p)||/\/(?:hls|dash)\/.*\.(?:mp4|m4v)$/i.test(p)||/_(?:init|seg\d+|chunk\d+|\d{1,5})\.(?:mp4|m4v)$/i.test(p)))return;
   const hash=p.split('/').pop().match(/(?:^|[^a-f0-9])([a-f0-9]{24,64})(?=$|[^a-f0-9])/i)?.[1]?.toLowerCase()||p.match(/\/([a-f0-9]{24,64})\//i)?.[1]?.toLowerCase()||'';
   const key=type==='video'?'video:'+(hash||p.replace(/(?:[_-](?:\d{3,4}p|\d{3,4}x\d{3,4}|hd|sd))?\.(mp4|webm|mov|m4v|m3u8)$/i,'')):p.replace(/^\/(?:originals|\d+x(?:\d+)?(?:_RS)?)\//i,'/');
   const pathSize=Number(p.match(/(?:\/|[_-])(\d{3,4})(?:p|x)(?:\/|[._-]|\d|$)/i)?.[1]||0);
   const score=(type==='video'&&!stream?1e12:0)+(p.startsWith('/originals/')?1e12:0)+Math.max(Number(w)*Number(h)||0,pathSize*pathSize);
   const next={url:u,key,type,stream,width:Number(w)||0,height:Number(h)||0,title:String(name||title).slice(0,160),preview:type==='gif'?u:img(poster),coverRank:img(poster)?6:0,score,hash,pinId:pin.id};
   const prev=found.get(key);if(!prev||next.score>prev.score)found.set(key,{...next,preview:next.preview||prev?.preview||'',altURLs:prev?[prev.url,...(prev.altURLs||[])]:[]});else if(u!==prev.url)prev.altURLs=[...new Set([...(prev.altURLs||[]),u])].slice(0,12);
  }
  const meta=new Map();
  for(const match of html.matchAll(/<meta\b[^>]*>/gi)){const tag=match[0],attrs={};for(const a of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))attrs[a[1].toLowerCase()]=(a[2]??a[3]??a[4]).replace(/&amp;/g,'&');if(attrs.property||attrs.name)meta.set(attrs.property||attrs.name,attrs.content||'')}
  cover=img(meta.get('og:image'))||cover;title=meta.get('og:title')||title;
  for(const k of ['og:video','og:video:url','og:video:secure_url','twitter:player:stream'])put(meta.get(k));
  function walk(o,depth=0,matched=false,poster=cover,name=title){
   if(!o||typeof o!=='object'||depth>24||found.size>80)return;
   if(Array.isArray(o)){for(const v of o)walk(v,depth+1,matched,poster,name);return}
   const ownId=String(o.id||o.pin_id||o.pinId||'');
   const isPin=Object.hasOwn(o,'id')&&(o.images||o.videos||o.grid_title||o.pin_id);
   if(isPin&&ownId&&ownId!==String(pin.id))matched=false;
   if(ownId===String(pin.id))matched=true;
   if(o['@type']==='VideoObject'&&!ownId&&depth<3)matched=true;
   if(matched){
    const own=pick(o.thumbnailUrl||o.thumbnail_url||o.cover_image||o.poster||o.images||o.image)||poster;
    const t=o.title||o.grid_title||o.name||name;
    for(const [k,v] of Object.entries(o)){
     if(typeof v==='string')put(v,o.width,o.height,own,t);
     else if(v&&typeof v==='object'&&/^(?:videos?|video_list|videoList|video_data|videoData|sources|renditions|V_[\w-]+|\d+x\d+|media|images|image|thumbnail|thumbnailUrl|orig|original|story_pin_data|pages|blocks|video_urls|\d+)$/i.test(k))walk(v,depth+1,true,own,t);
    }
   }else for(const v of Object.values(o))if(v&&typeof v==='object')walk(v,depth+1,false,poster,name);
  }
  for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)){const raw=m[1].trim();if(raw[0]!=='{'&&raw[0]!=='[')continue;try{walk(JSON.parse(raw))}catch{}}
  return [...found.values()];
 }
 async function resolveDetail(pin,signal){
  const u=new URL(pin.url);if(u.protocol!=='https:'||!/(^|\.)pinterest\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/i.test(u.hostname)||!/^\/pin\/\d+\/$/.test(u.pathname))return [];
  const r=await fetch(u.href,{credentials:'omit',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(8500)]),headers:{Accept:'text/html'}});
  if(!r.ok||!r.body)return [];
  const reader=r.body.getReader(),chunks=[];let n=0;
  try{while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>4*1024*1024){await reader.cancel();break}chunks.push(value)}}finally{reader.releaseLock()}
  const data=new Uint8Array(chunks.reduce((n,c)=>n+c.length,0));let off=0;for(const c of chunks){data.set(c,off);off+=c.length}
  return parseDetail(new TextDecoder().decode(data),pin);
 }
 root.parsePinDetail=parseDetail;root.resolvePinDetail=resolveDetail;
})(globalThis);

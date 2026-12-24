// Only plain, complete VOD playlists. Supports lossless fMP4 audio/video remux. Never fetch keys or bypass restrictions.
(function(root){
 const allowed=u=>{try{const x=new URL(u);return ['http:','https:'].includes(x.protocol)&&!x.username&&!x.password}catch{return false}};
 const resolve=(p,base)=>{const u=new URL(p,base).href;if(!allowed(u)||new URL(u).origin!==new URL(base).origin)throw Error('跨站分片需单独授权，暂不合并');return u};
 function parseHLS(text,url){
  const lines=text.replace(/^\uFEFF/,'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
  if(lines[0]!=='#EXTM3U')throw Error('不是有效的 HLS 播放列表');
  if(lines.some(l=>/^#EXT-X-(?:SESSION-KEY|KEY):/.test(l)&&!/^#EXT-X-KEY:METHOD=NONE\s*$/.test(l)))throw Error('加密或受保护的 HLS 不支持');
  if(lines.some(l=>/^#EXT-X-(?:DISCONTINUITY|I-FRAMES-ONLY|GAP|DEFINE|PART|PRELOAD-HINT|SKIP)(?::|$)/.test(l)))throw Error('不支持这种分段格式');
  const attr=(line,key)=>{const start=line.indexOf(':')+1;for(const m of line.slice(start).matchAll(/(?:^|,)\s*([A-Z0-9-]+)=("[^"]*"|[^,]*)/g))if(m[1]===key)return m[2].replace(/^"|"$/g,'');return ''};
  const audio=lines.filter(l=>l.startsWith('#EXT-X-MEDIA:')&&attr(l,'TYPE')==='AUDIO').map(l=>({group:attr(l,'GROUP-ID'),uri:attr(l,'URI'),default:attr(l,'DEFAULT')==='YES'}));
  const variants=[];
  for(let i=0;i<lines.length;i++)if(lines[i].startsWith('#EXT-X-STREAM-INF:')){
    const l=lines[i],next=lines[i+1],group=attr(l,'AUDIO');
    if(attr(l,'VIDEO')||!next||next.startsWith('#'))continue;
    const candidates=audio.filter(x=>x.group===group),selected=candidates.find(x=>x.default)||candidates[0];
    if(group&&!selected)continue;
    variants.push({url:resolve(next,url),rate:Number(attr(l,'BANDWIDTH'))||0,audio:selected?.uri?resolve(selected.uri,url):null});
  }
  if(lines.some(l=>l.startsWith('#EXT-X-STREAM-INF:'))){
    if(!variants.length)throw Error('该播放列表的轨道布局不支持');
    const selected=variants.sort((a,b)=>b.rate-a.rate)[0];return {variant:selected.url,audio:selected.audio};
  }
  if(!lines.includes('#EXT-X-ENDLIST'))throw Error('直播或未结束的 HLS 不支持');
  const segments=[];let init=null,pending=false,range=null,lastRange=null,lastURL=null;
  const makeRange=(raw,u,prior,priorURL)=>{const m=String(raw).match(/^(\d+)(?:@(\d+))?$/);if(!m)throw Error('分片范围无效');const length=Number(m[1]),start=m[2]!==undefined?Number(m[2]):prior&&priorURL===u?prior.end+1:NaN;if(!Number.isSafeInteger(length)||!Number.isSafeInteger(start)||length<=0||start<0||!Number.isSafeInteger(start+length-1))throw Error('分片范围无效');return {url:u,start,end:start+length-1}};
  for(const l of lines){
    if(l.startsWith('#EXT-X-MAP:')){const map=l.match(/URI="([^"]+)"/)?.[1];if(!map)throw Error('初始化片段不可用');const u=resolve(map,url),br=l.match(/BYTERANGE="([^"]+)"/)?.[1];const next=br?makeRange(br,u,null,null):u;if(init&&JSON.stringify(init)!==JSON.stringify(next))throw Error('多个初始化片段不支持');if(segments.length)throw Error('中途切换初始化片段不支持');init=next}
    else if(l.startsWith('#EXT-X-BYTERANGE:'))range=l.slice('#EXT-X-BYTERANGE:'.length);
    else if(l.startsWith('#EXTINF:'))pending=true;
    else if(!l.startsWith('#')){if(!pending)throw Error('无法识别片段');const u=resolve(l,url),part=range?makeRange(range,u,lastRange,lastURL):u;segments.push(part);lastRange=range?part:null;lastURL=u;pending=false;range=null}
  }
  if(!segments.length||pending||segments.length>1500)throw Error('片段不足或过多');
  const ext=init?'mp4':'ts';
  if(!init && segments.some(u=>!new URL(typeof u==='string'?u:u.url).pathname.toLowerCase().endsWith('.ts')))throw Error('无法判断完整视频封装格式');
  return {parts:init?[init,...segments]:segments,ext};
 }
 async function resolvePlan(url){
  let audio=null,plan;
  for(let depth=0;depth<4;depth++){
   if(!allowed(url))throw Error('不支持的媒体站点');
   const r=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
   if(!r.ok)throw Error('播放列表不可访问');
   if(Number(r.headers.get('content-length'))>2*1024*1024)throw Error('播放列表体积过大');
   const text=await r.text();if(text.length>2*1024*1024)throw Error('播放列表体积过大');
   plan=parseHLS(text,url);if(!plan.variant)break;if(plan.audio)audio=plan.audio;url=plan.variant;
  }
  if(!plan?.parts)throw Error('播放列表嵌套过多');return {...plan,audio};
 }
 async function retrieveParts(plan,limit,update){
  const chunks=[];let size=0;
  for(let i=0;i<plan.parts.length;i++){
   update?.(i+1,plan.parts.length);
   const partInfo=plan.parts[i],isRange=typeof partInfo!=='string',partURL=isRange?partInfo.url:partInfo;
   const r=await fetch(partURL,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(45000),...(isRange?{headers:{Range:'bytes='+partInfo.start+'-'+partInfo.end}}:{})});
   if(isRange&&(r.status!==206||!String(r.headers.get('content-range')||'').startsWith('bytes '+partInfo.start+'-'+partInfo.end+'/')))throw Error('服务器未返回要求的媒体范围');
   if(!r.ok||!r.body)throw Error('视频片段不可访问');
   const type=r.headers.get('content-type')||'';
   if(/text\/|application\/json|image\//i.test(type))throw Error('视频片段格式错误');
   if(Number(r.headers.get('content-length'))>limit-size){await r.body.cancel();throw Error('视频超过容量限制')}
   const reader=r.body.getReader();let part=0;
   try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;part+=value.length;if(size>limit){await reader.cancel();throw Error('视频超过容量限制')}chunks.push(value)}}finally{reader.releaseLock()}
   if(!part||isRange&&part!==partInfo.end-partInfo.start+1)throw Error('视频片段不完整');
  }
  const data=new Uint8Array(size);let offset=0;for(const c of chunks){data.set(c,offset);offset+=c.length}
  return {data,ext:plan.ext};
 }
 async function retrieveHLS(url,limit,update,audioOverride){
  const plan=await resolvePlan(url);const video=await retrieveParts(plan,limit,update);
  if(plan.audio||audioOverride){
   if(!plan.audio&&video.ext==='mp4'&&pinMP4HasAudio(video.data))return video;
   const audioPlan=await resolvePlan(plan.audio||audioOverride);
   if(plan.ext!=='mp4'||audioPlan.ext!=='mp4')throw Error('分轨 TS/AAC 格式暂不支持无损合并');
   const audio=await retrieveParts(audioPlan,limit-video.data.length,update);
   return {data:mergePinFMP4(video.data,audio.data),ext:'mp4'};
  }
  if(video.ext==='mp4'&&!pinMP4HasVideo(video.data))throw Error('该播放列表仅含音频，未下载');
  return video;
 }
 root.parseUniversalHLS=parseHLS;root.retrieveUniversalHLS=retrieveHLS;
})(globalThis);

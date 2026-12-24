// First decoded frame, no playback, no audio. Bounded fetch and decode for thumbnails only.
(function(root){
 const allowed=u=>{try{const a=new URL(u);return a.protocol==='https:'&&a.hostname.endsWith('.pinimg.com')}catch{return false}};
 async function readLimited(url,limit,range){
  if(!allowed(url))throw Error('unsupported');
  const r=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(6500),...(range?{headers:{Range:'bytes=0-'+(limit-1)}}:{})});
  if(!r.ok||!r.body)throw Error('unavailable');
  const parts=[];const reader=r.body.getReader();let n=0;
  try{while(true){const {value,done}=await reader.read();if(done)break;const left=limit-n;if(left<=0){await reader.cancel();break}parts.push(value.subarray(0,left));n+=Math.min(left,value.length);if(n>=limit){await reader.cancel();break}}}finally{reader.releaseLock()}
  return new Blob(parts);
 }
 function frame(url,cors=true,timeout=4500){
  return new Promise((resolve,reject)=>{
   const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';if(cors)v.crossOrigin='anonymous';
   let finished=false;const release=()=>{clearTimeout(timer);v.removeAttribute('src');v.load()};
   const done=(err,value)=>{if(finished)return;finished=true;release();err?reject(err):resolve(value)};
   const timer=setTimeout(()=>done(Error('frame timeout')),timeout);
   v.addEventListener('error',()=>done(Error('decode error')),{once:true});
   v.addEventListener('loadeddata',()=>{
    try{if(!v.videoWidth||!v.videoHeight)throw Error('no frame');const c=document.createElement('canvas');c.width=Math.min(400,v.videoWidth);c.height=Math.max(1,Math.round(c.width*v.videoHeight/v.videoWidth));c.getContext('2d').drawImage(v,0,0,c.width,c.height);done(null,c.toDataURL('image/jpeg',.82))}catch(e){done(e)}
   },{once:true});
   v.src=url;v.load();
  });
 }
 async function blobFrame(blob,type){
  const u=URL.createObjectURL(new Blob([blob],{type}));try{return await frame(u,false,3500)}finally{URL.revokeObjectURL(u)}
 }
 async function streamFrame(url){
  for(let i=0;i<4;i++){
   const raw=await readLimited(url,512*1024,false),p=parseHLS(await raw.text(),url);
   if(p.variant){url=p.variant;continue}
   // Decode only the first complete segment (with initialization for fMP4).
   const partCount=p.ext==='mp4'?2:1, parts=await Promise.all(p.parts.slice(0,partCount).map(u=>typeof u==='string'?readLimited(u,8*1024*1024,false):Promise.reject(Error('ranged frame not supported'))));
   return blobFrame(new Blob(parts),p.ext==='mp4'?'video/mp4':'video/mp2t');
  }
  throw Error('playlist nesting');
 }
 async function firstFrame(item){
  const urls=[item.url,...(item.altURLs||[])].filter(allowed);
  const direct=urls.find(u=>/\.(mp4|webm|mov|m4v)(?:[?#]|$)/i.test(u));
  if(direct){
   try{return await frame(direct,true)}catch{}
   try{const b=await readLimited(direct,12*1024*1024,true);return await blobFrame(b,/\.webm(?:[?#]|$)/i.test(direct)?'video/webm':'video/mp4')}catch{}
  }
  const hls=urls.find(u=>/\.m3u8(?:[?#]|$)/i.test(u));
  if(hls)try{return await streamFrame(hls)}catch{}
  return '';
 }
 root.extractPinFirstFrame=firstFrame;
})(globalThis);

// Lossless remux of two non-encrypted single-track fragmented MP4 renditions.
// No codec synthesis, decoding, encryption handling, or reconstruction of missing data.
(function(root){
 const dv=b=>new DataView(b.buffer,b.byteOffset,b.byteLength),u32=(b,o)=>dv(b).getUint32(o),str=(b,o)=>String.fromCharCode(...b.subarray(o,o+4));
 function cat(parts){const n=parts.reduce((s,b)=>s+b.length,0),out=new Uint8Array(n);let o=0;for(const b of parts){out.set(b,o);o+=b.length}return out}
 function boxes(b){let off=0,out=[];while(off+8<=b.length){let n=u32(b,off),h=8;const type=str(b,off+4);if(n===1){if(off+16>b.length)throw Error('MP4 box size');n=Number(dv(b).getBigUint64(off+8));h=16}else if(n===0)n=b.length-off;if(n<h||off+n>b.length)throw Error('MP4 文件不完整');out.push({type,raw:b.subarray(off,off+n),data:b.subarray(off+h,off+n),head:h,off});off+=n}if(off!==b.length)throw Error('MP4 尾部不完整');return out}
 const get=(b,t)=>boxes(b).find(x=>x.type===t);
 const wrap=(type,data)=>{const b=new Uint8Array(8+data.length);dv(b).setUint32(0,b.length);for(let i=0;i<4;i++)b[4+i]=type.charCodeAt(i);b.set(data,8);return b};
 function patch(b,off,value){if(off+4>b.length)throw Error('MP4 metadata invalid');const o=b.slice();dv(o).setUint32(off,value);return o}
 const idOff=b=>b[0]===1?20:12;
 function trackInfo(trak){
  const tkhd=get(trak.data,'tkhd'),mdia=get(trak.data,'mdia');if(!tkhd||!mdia)throw Error('视频轨道无效');
  const mdhd=get(mdia.data,'mdhd'),hdlr=get(mdia.data,'hdlr');if(!mdhd||!hdlr)throw Error('轨道信息缺失');
  const id=u32(tkhd.data,idOff(tkhd.data)),scale=u32(mdhd.data,idOff(mdhd.data)),kind=str(hdlr.data,8);
  if(!scale||!id)throw Error('轨道信息无效');
  const minf=get(mdia.data,'minf'),stbl=minf&&get(minf.data,'stbl'),stsd=stbl&&get(stbl.data,'stsd');
  if(!stsd)throw Error('缺少编码描述');
  for(const entry of boxes(stsd.data.subarray(8)))if(['encv','enca','drms','drmi'].includes(entry.type))throw Error('加密轨道不支持');
  return {id,scale,kind,trak,tkhd}
 }
 function inspect(data){
  const top=boxes(data),moov=top.find(x=>x.type==='moov');if(!moov)throw Error('缺少 MP4 初始化信息');
  const children=boxes(moov.data),tracks=children.filter(x=>x.type==='trak').map(trackInfo),mvex=children.find(x=>x.type==='mvex');
  if(children.some(x=>x.type==='pssh'))throw Error('加密轨道不支持');
  return {top,moov,children,tracks,mvex,ftyp:top.find(x=>x.type==='ftyp')};
 }
 function fragments(top,oldId,newId,scale){
  const out=[];
  for(let i=0;i<top.length;i++){
   const m=top[i];if(m.type!=='moof')continue;
   const kids=boxes(m.data),trafs=kids.filter(x=>x.type==='traf');if(trafs.length!==1)throw Error('不支持复合分片');
   const tr=trafs[0],tk=boxes(tr.data),tfhd=tk.find(x=>x.type==='tfhd'),tfdt=tk.find(x=>x.type==='tfdt');
   if(!tfhd||!tfdt||u32(tfhd.data,4)!==oldId)throw Error('分片轨道不匹配');
   const flags=u32(tfhd.data,0)&0xffffff;if(flags&1)throw Error('不支持绝对分片偏移');
   if(tk.some(x=>['senc','saiz','saio'].includes(x.type)))throw Error('加密分片不支持');
   const time=(tfdt.data[0]===1?Number(dv(tfdt.data).getBigUint64(4)):u32(tfdt.data,4))/scale;
   const changed=patch(m.raw,m.head+tr.off+tr.head+tfhd.off+tfhd.head+4,newId);
   const parts=[changed];let j=i+1;
   while(j<top.length&&top[j].type==='mdat'){parts.push(top[j].raw);j++}
   if(parts.length===1)throw Error('分片缺少媒体内容');
   out.push({time,parts});
  }
  if(!out.length)throw Error('缺少媒体分片');return out
 }
 function mergeFMP4(video,audio){
  const v=inspect(video),a=inspect(audio);
  if(v.tracks.length!==1||a.tracks.length!==1||v.tracks[0].kind!=='vide'||a.tracks[0].kind!=='soun'||!v.mvex||!a.mvex||!v.ftyp)throw Error('该分轨编码格式暂不支持合并');
  const vt=v.tracks[0],at=a.tracks[0],aid=vt.id===at.id?vt.id+1:at.id;
  const audioTrak=wrap('trak',cat(boxes(at.trak.data).map(x=>x.type==='tkhd'?patch(x.raw,x.head+idOff(x.data),aid):x.raw)));
  const atrex=boxes(a.mvex.data).find(x=>x.type==='trex'&&u32(x.data,4)===at.id);
  if(!atrex)throw Error('缺少音轨分片信息');
  const mergedMvex=wrap('mvex',cat([...boxes(v.mvex.data).filter(x=>x.type!=='mehd').map(x=>x.raw),patch(atrex.raw,atrex.head+4,aid)]));
  const mergedMoov=wrap('moov',cat([...v.children.map(x=>x.type==='mvhd'?patch(x.raw,x.raw.length-4,Math.max(vt.id,aid)+1):x.type==='mvex'?mergedMvex:x.raw),audioTrak]));
  const merged=[...fragments(v.top,vt.id,vt.id,vt.scale),...fragments(a.top,at.id,aid,at.scale)].sort((x,y)=>x.time-y.time);
  for(let i=0;i<merged.length;i++){const m=merged[i].parts[0],mfhd=get(m.subarray(8),'mfhd');if(mfhd)merged[i].parts[0]=patch(m,8+mfhd.off+mfhd.head+4,i+1)}
  return cat([v.ftyp.raw,mergedMoov,...merged.flatMap(x=>x.parts)])
 }
 root.mergePinFMP4=mergeFMP4;
 root.pinMP4HasVideo=b=>inspect(b).tracks.some(t=>t.kind==='vide');
 root.pinMP4HasAudio=b=>inspect(b).tracks.some(t=>t.kind==='soun');
})(globalThis);

'use strict';
const $=id=>document.getElementById(id);
const source=Number(new URLSearchParams(location.search).get('source'));
const permissions={origins:['http://*/*','https://*/*']};
let allAllowed=false,scope='current',filter='all',busy=false,scanning=false,items=new Map(),selected=new Set(),sites=new Map();
const url=x=>{try{const u=new URL(x);return ['http:','https:'].includes(u.protocol)&&!u.username&&!u.password?u.href:''}catch{return ''}};
const host=x=>{try{return new URL(x).hostname}catch{return ''}};
const status=x=>$('status').textContent=x;
const node=(tag,cls,text)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x};
function name(item){let s;try{s=decodeURIComponent(new URL(item.url).pathname.split('/').pop())}catch{}s=(s||'素材').replace(/[^\p{L}\p{N}._-]/gu,'_').slice(-110);return /\.[a-z0-9]{2,5}$/i.test(s)?s:s+'.'+({video:'mp4',gif:'gif',svg:'svg',image:'jpg'}[item.type]||'bin')}
function list(){const q=$('search').value.trim().toLowerCase(),site=$('siteFilter').value;return [...items.values()].filter(x=>(filter==='all'||x.type===filter)&&(site==='all'||x.hosts.has(site))&&(!q||(x.title+' '+x.url+' '+[...x.hosts].join(' ')).toLowerCase().includes(q)))}
function selection(){const x=list();$('selected').textContent='已选 '+selected.size+' 项';$('download').disabled=$('pack').disabled=busy||!selected.size;$('selectAll').checked=!!x.length&&x.every(i=>selected.has(i.key));$('selectAll').indeterminate=x.some(i=>selected.has(i.key))&&!$('selectAll').checked}
const previewJobs=new WeakMap(),previewObserve=new IntersectionObserver(entries=>{for(const e of entries)if(e.isIntersecting){previewObserve.unobserve(e.target);previewJobs.get(e.target)?.()}},{rootMargin:'200px'});
function media(item,area,full=false){
 const container=node('div','preview-body');area.append(container);
 const load=(retry=false)=>{
  container.replaceChildren();const pending=node('div','preview-note','正在获取预览…');container.append(pending);
  const img=node('img','preview-loading');img.alt=item.title||'素材预览';container.append(img);
  const ready=label=>{pending.remove();const badge=node('small','preview-origin',label);container.append(badge)};
  const unavailable=reason=>{container.replaceChildren();const box=node('div','fallback preview-failed'),msg=node('strong','','暂时无法预览'),why=node('small','preview-reason',reason),button=node('button','','重试预览');button.onclick=()=>load(true);box.append(msg,why,button);container.append(box)};
  const firstFrame=reason=>{
   if(item.type!=='video'||item.stream){unavailable(item.stream?reason+' · 流式视频无可用封面':reason);return}
   img.remove();pending.textContent='正在获取视频首帧…';
   const v=node('video','preview-loading');v.muted=true;v.playsInline=true;v.preload='auto';v.controls=!!full;container.append(v);
   let finished=false;const timer=setTimeout(()=>fail('视频首帧加载超时'),9000);
   function fail(why){if(finished)return;finished=true;clearTimeout(timer);v.onloadeddata=v.onerror=null;v.removeAttribute('src');v.load();if(v.isConnected)unavailable(why)}
   v.onerror=()=>fail(v.error?.code===4?'视频格式不支持或地址不可用':v.error?.code===3?'视频无法解码':'视频画面加载失败');
   v.onloadeddata=()=>{if(finished)return;finished=true;clearTimeout(timer);v.pause();if(!v.isConnected)return;v.classList.remove('preview-loading');ready('视频首帧（未播放）')};
   v.src=item.url;
  };
  MVPreview.show(item,img,ready,firstFrame,retry)
 };
 if(full)load();else{container.append(node('div','preview-note','正在等待加载…'));previewJobs.set(container,load);previewObserve.observe(container)}
 if(full&&item.type==='video'&&!item.stream){const play=node('button','preview-play','打开视频播放器');play.onclick=()=>{container.replaceChildren();const v=node('video');v.controls=true;v.muted=true;v.playsInline=true;v.preload='metadata';v.src=item.url;container.append(v);play.remove()};area.append(play)}
}
function showPreview(item){const a=$('previewContent');a.replaceChildren();media(item,a,true);$('previewLabel').textContent=item.title||name(item);$('preview').showModal()}
function render(){
 $('total').textContent=items.size;$('images').textContent=[...items.values()].filter(x=>x.type!=='video').length;$('videos').textContent=[...items.values()].filter(x=>x.type==='video').length;$('sites').textContent=sites.size;
 const prev=$('siteFilter').value,hosts=new Set([...items.values()].flatMap(x=>[...x.hosts]));$('siteFilter').replaceChildren(new Option('全部网站','all'),...[...hosts].sort().map(h=>new Option(h,h)));$('siteFilter').value=hosts.has(prev)?prev:'all';
 const found=list(),frag=document.createDocumentFragment();
 for(const item of found){const tile=node('article','tile'+(selected.has(item.key)?' chosen':'')),area=node('div','media');media(item,area);
  const label=node('label','pick'),check=node('input');check.type='checkbox';check.checked=selected.has(item.key);check.onchange=()=>{if(check.checked)selected.add(item.key);else selected.delete(item.key);tile.classList.toggle('chosen',check.checked);selection()};label.append(check);area.append(label,node('span','kind',item.stream?'HLS':item.type.toUpperCase()));
  const info=node('div','tileinfo'),meta=node('div','meta'),txt=node('strong','',item.title||name(item));txt.title=item.title||name(item);meta.append(txt,node('small','',item.width&&item.height?item.width+' × '+item.height:name(item)),node('div','source-label',[...item.hosts].join(' · ')));
  const view=node('button','','↗');view.title='预览';view.onclick=()=>showPreview(item);
  const get=node('button','','↓');get.title='下载';get.onclick=()=>download([item],false);info.append(meta,view,get);tile.append(area,info);frag.append(tile)
 }
 for(const p of $('gallery').querySelectorAll('.preview-body'))previewObserve.unobserve(p);$('gallery').replaceChildren(frag);$('empty').hidden=!!found.length;selection()
}
async function syncPermission(){allAllowed=await chrome.permissions.contains(permissions);$('permissionTitle').textContent=allAllowed?'全站自动运行':'网站访问权限受限';$('permissionText').textContent=allAllowed?'无需打开工作台：所有获授权的普通网页自动显示下载按钮。':'请在浏览器扩展程序管理中，将 MediaVault 的网站访问权限设为“在所有网站上”。';if(!allAllowed&&scope==='all')setScope('current')}
function setScope(next){if(next==='all'&&!allAllowed){status('请先点击“开启全站权限”');return}scope=next;for(const b of document.querySelectorAll('[data-scope]'))b.classList.toggle('active',b.dataset.scope===scope);scan()}
async function scan(){
 if(busy||scanning)return;scanning=true;$('scan').disabled=true;const started=performance.now(),next=new Map(),nextSites=new Map();let failures=0;
 try{
  const tabs=scope==='all'&&allAllowed?(await chrome.tabs.query({})).filter(t=>url(t.url)):[await chrome.tabs.get(source)];
  $('pageTitle').textContent=scope==='all'?'扫描全部已打开的普通网页':tabs[0].title||'当前网页';
  $('pinMode').hidden=!/(^|\.)pinterest\./i.test(host(tabs[0]?.url))||scope!=='current';
  const work=async tab=>{
   if(!url(tab.url))return;
   try{
    // First install hover controls in the explicitly authorized tab, then scan its accessible frames.
    try{await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},files:['mv-state.js','universal-page.js']})}catch{await chrome.scripting.executeScript({target:{tabId:tab.id},files:['mv-state.js','universal-page.js']})}
    let results;try{results=await chrome.scripting.executeScript({target:{tabId:tab.id,allFrames:true},files:['universal-scan.js']})}catch{results=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['universal-scan.js']})}
    nextSites.set(tab.id,tab.title||host(tab.url));
    for(const {result,frameId} of results)for(const x of result?.items||[]){
     if(!url(x.url))continue;const k=x.url.split('#')[0],h=host(result.page||tab.url),old=next.get(k);
     if(old){old.hosts.add(h);if(!old.preview&&x.preview)old.preview=x.preview;old.previewCandidates=[...new Set([...(old.previewCandidates||[]),...(x.previewCandidates||[])])].slice(0,10);continue}
     next.set(k,{...x,key:k,tabId:tab.id,frameId,hosts:new Set([h])})
    }
    if(/(^|\.)pinterest\./i.test(host(tab.url))){
     try{const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},files:['scan.js']});for(const x of result?.items||[]){if(!url(x.url))continue;const k=x.url.split('#')[0],h=host(tab.url);if(!next.has(k))next.set(k,{...x,key:k,tabId:tab.id,frameId:0,hosts:new Set([h])});else if(x.preview)next.get(k).preview=x.preview}}catch{}
    }
   }catch{failures++}
  };
  for(let i=0;i<tabs.length;i+=5)await Promise.all(tabs.slice(i,i+5).map(work));
  const oldSignature=[...items.values()].map(x=>x.key+'|'+x.preview+'|'+(x.previewCandidates||[]).join('|')+'|'+[...x.hosts].join()).join('\n'),newSignature=[...next.values()].map(x=>x.key+'|'+x.preview+'|'+(x.previewCandidates||[]).join('|')+'|'+[...x.hosts].join()).join('\n');items=next;sites=nextSites;for(const k of selected)if(!items.has(k))selected.delete(k);
  if(oldSignature!==newSignature||!$('gallery').children.length)render();else $('sites').textContent=sites.size;
  status('扫描 '+sites.size+' 个网页 · '+items.size+' 项 · 耗时 '+Math.round(performance.now()-started)+' ms'+(failures?' · '+failures+' 个网页无法访问':''));
 }catch(e){status('扫描失败：'+e.message+'。请从希望扫描的网页打开插件。')}finally{scanning=false;$('scan').disabled=busy}
}
async function zipFile(item,limit){
 if(item.stream){const r=await retrieveUniversalHLS(item.url,limit);return {data:r.data,name:name(item).replace(/\.[^.]+$/,'.'+r.ext)}}
 const r=await fetch(item.url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(60000)});if(!r.ok||!r.body)throw Error('资源不可直接读取');
 const ct=(r.headers.get('content-type')||'').toLowerCase();if(/text\/html|application\/json/.test(ct))throw Error('不是媒体文件');
 if(Number(r.headers.get('content-length'))>limit){await r.body.cancel();throw Error('超过 ZIP 容量限制')}
 const reader=r.body.getReader(),parts=[];let n=0;try{while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>limit){await reader.cancel();throw Error('超过 ZIP 容量限制')}parts.push(value)}}finally{reader.releaseLock()}
 if(!n)throw Error('空文件');const data=new Uint8Array(n);let p=0;for(const b of parts){data.set(b,p);p+=b.length}return {data,name:name(item)}
}
async function download(list,zip){
 if(busy||!list.length)return;busy=true;selection();$('scan').disabled=true;
 let done=0,size=0,errors=[],files=[],used=new Set();
 try{
  for(const item of list){status((zip?'正在打包':'正在提交下载')+' '+(done+errors.length+1)+' / '+list.length);
   try{if(zip){const f=await zipFile(item,250*1024*1024-size);size+=f.data.length;let n=f.name,i=2;while(used.has(n))n=f.name.replace(/(\.[^.]+)$/,'_'+i+++'$1');used.add(n);files.push({...f,name:n})}
   else{const {url,type,stream}=item,r=await chrome.runtime.sendMessage({type:'mv-download',item:{url,type,stream}});if(!r?.ok)throw Error(r?.error||'下载失败')}done++}
   catch(e){errors.push(name(item)+'：'+e.message)}
  }
  if(zip&&files.length){const u=URL.createObjectURL(makeZip(files));await chrome.downloads.download({url:u,filename:'MediaVault/MediaVault-'+Date.now()+'.zip',saveAs:false,conflictAction:'uniquify'});setTimeout(()=>URL.revokeObjectURL(u),300000)}
  status('已提交 '+done+' 项'+(errors.length?' · 跳过 '+errors.length+' 项：'+errors.slice(0,2).join('；'):'')+'。请在浏览器下载记录确认。')
 }catch(e){status('下载失败：'+e.message)}finally{busy=false;$('scan').disabled=false;selection()}
}
$('grant').onclick=async()=>{try{status('正在布置全部已打开网页的下载按钮…');const r=await chrome.runtime.sendMessage({type:'mv-enable'});if(!r?.ok)throw Error(r?.error||'启用失败');await syncPermission();status('已开启网页下载按钮，并尝试向 '+(r.value?.count||0)+' 个获授权网页布置。')}catch(e){status('启动失败：'+e.message)}};
$('scan').onclick=scan;$('source').onclick=async()=>{try{const t=await chrome.tabs.get(source);await chrome.tabs.update(source,{active:true});await chrome.windows.update(t.windowId,{focused:true})}catch{status('原网页已关闭')}};
$('pinMode').onclick=()=>chrome.tabs.create({url:chrome.runtime.getURL('manager.html')+'?source='+source});
for(const b of document.querySelectorAll('[data-scope]'))b.onclick=()=>setScope(b.dataset.scope);
for(const b of document.querySelectorAll('[data-filter]'))b.onclick=()=>{filter=b.dataset.filter;for(const x of document.querySelectorAll('[data-filter]'))x.classList.toggle('active',x===b);render()};
$('siteFilter').onchange=render;$('search').oninput=render;$('selectAll').onchange=()=>{for(const x of list())if($('selectAll').checked)selected.add(x.key);else selected.delete(x.key);render()};
$('download').onclick=()=>download([...items.values()].filter(x=>selected.has(x.key)),false);$('pack').onclick=()=>download([...items.values()].filter(x=>selected.has(x.key)),true);
$('closePreview').onclick=()=>$('preview').close();$('preview').addEventListener('close',()=>$('previewContent').replaceChildren());
setInterval(()=>{if($('autoScan').checked&&!document.hidden)scan()},3000);
syncPermission().then(scan);

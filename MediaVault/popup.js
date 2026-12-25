'use strict';
const toggle=document.getElementById('toggle'),state=document.getElementById('state'),msg=document.getElementById('message'),workbench=document.getElementById('workbench');
let enabled=true,busy=false,revision=0;
function render(){toggle.setAttribute('aria-checked',String(enabled));state.textContent=enabled?'已开启':'已关闭';state.classList.toggle('on',enabled);toggle.disabled=busy}
chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes.mvEnabled){revision++;enabled=changes.mvEnabled.newValue!==false;render()}});
async function load(){let rev=revision;try{const s=await chrome.storage.local.get('mvEnabled');if(rev===revision)enabled=s.mvEnabled!==false;render()}catch(e){state.textContent='无法读取设置';toggle.disabled=true;msg.textContent=e.message}}
toggle.addEventListener('click',async()=>{if(busy)return;busy=true;const next=!enabled;render();try{const r=await chrome.runtime.sendMessage({type:'mv-set-enabled',enabled:next});if(!r?.ok)throw Error(r?.error||'设置失败');enabled=r.value.enabled;msg.textContent=enabled?'已开启：网页下载按钮将恢复显示。':'已关闭：所有网页下载按钮已隐藏。'}catch(e){msg.textContent='切换失败：'+e.message;await load()}finally{busy=false;render()}});
workbench.addEventListener('click',async()=>{workbench.disabled=true;try{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});await chrome.tabs.create({url:chrome.runtime.getURL('universal.html')+'?source='+encodeURIComponent(tab?.id??'')});window.close()}catch(e){msg.textContent='无法打开工作台：'+e.message;workbench.disabled=false}});
load();

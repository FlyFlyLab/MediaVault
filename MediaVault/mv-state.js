// Per-document persistent overlay setting for both general and Pinterest pages.
(()=>{
 if(globalThis.MVOverlayState)return;
 let enabled=false,ready=false,revision=0;const listeners=new Set();
 const set=value=>{enabled=value!==false;ready=true;for(const fn of listeners)try{fn(enabled)}catch(e){console.warn('MediaVault switch:',e)}};
 globalThis.MVOverlayState={subscribe(fn){listeners.add(fn);if(ready)fn(enabled);return()=>listeners.delete(fn)},get enabled(){return ready&&enabled}};
 chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&Object.hasOwn(changes,'mvEnabled')){revision++;set(changes.mvEnabled.newValue)}});
 const initial=revision;
 chrome.storage.local.get('mvEnabled').then(s=>{if(initial===revision)set(s.mvEnabled)}).catch(()=>{if(initial===revision)set(false)});
})();

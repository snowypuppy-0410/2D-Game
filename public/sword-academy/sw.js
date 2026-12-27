// Confined to this game's own entry point and 3 metadata files.
const base=new URL('./',self.location.href),prefix='yanshan-moon:'+base.pathname+':',active=prefix+'bebc1b6ab2d9';
const files=['index.html','manifest.webmanifest','icon-192.png','icon-512.png'].map(f=>new URL(f,base).href);
self.addEventListener('install',ev=>ev.waitUntil((async()=>{
 const cache=await caches.open(active);
 await cache.addAll(files.map(url=>new Request(url,{cache:'reload'})));
 await self.skipWaiting();
})()));
self.addEventListener('activate',ev=>ev.waitUntil((async()=>{
 const names=await caches.keys();
 await Promise.all(names.filter(k=>k.startsWith(prefix)&&k!==active).map(k=>caches.delete(k)));
 await self.clients.claim()
})()));
self.addEventListener('fetch',ev=>{
 const r=ev.request;if(r.method!=='GET')return;
 const u=new URL(r.url);u.search='';u.hash='';
 const canonical=u.href===base.href?files[0]:u.href;
 if(!files.includes(canonical))return;
 ev.respondWith((async()=>{
  try{
   const response=await fetch(r);
   if(response.ok)return response;
   return (await caches.open(active)).match(canonical).then(hit=>hit||response)
  }catch{
   return (await caches.open(active)).match(canonical).then(hit=>hit||Response.error())
  }
 })())
});

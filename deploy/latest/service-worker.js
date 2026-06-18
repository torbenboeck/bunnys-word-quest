const CACHE='bwq-runtime-v1';
self.addEventListener('install',e=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
// Runtime cache-on-fetch (network-first, fall back to cache offline). The authoring tree
// assets/_src/ is never requested by the running game, but guard it explicitly so the SW
// can never cache anything under _src/ — only the shipped runtime tree is ever stored
// (T-034: "ship/cache all of assets/ EXCEPT assets/_src/").
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;if(/\/_src\//.test(e.request.url))return;e.respondWith(fetch(e.request).then(r=>{const c=r.clone();caches.open(CACHE).then(ca=>ca.put(e.request,c));return r;}).catch(()=>caches.match(e.request)));});

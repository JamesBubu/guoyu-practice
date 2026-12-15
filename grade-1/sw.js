const CACHE='classwords-g1-v1';
const files=['./','./index.html','./style.css','./app.mjs','./guide.mjs','./words.mjs','./pad.js','./manifest.webmanifest','./assets/hero.jpg','./assets/abu.jpg','./assets/icon.png','./assets/tw-kai.woff'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(c=>c.addAll(files)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('classwords-g1-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 const {request}=event,url=new URL(request.url);
 if(request.method!=='GET'||url.origin!==self.location.origin||!files.some(f=>new URL(f,self.registration.scope).href===url.href))return;
 event.respondWith(caches.match(request,{cacheName:CACHE}).then(hit=>hit||fetch(request)));
});

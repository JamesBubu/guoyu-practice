// 自動產生（tools/make_sw.py）。所有路徑相對於 sw.js 所在位置。
const VERSION = 'v0.2.0-dev-1';
const PRECACHE = ["./", "NOTICE.md", "audio/ui/check_hint.mp3", "audio/ui/cheer01.mp3", "audio/ui/cheer02.mp3", "audio/ui/cheer03.mp3", "audio/ui/cheer04.mp3", "audio/ui/cheer05.mp3", "audio/ui/cheer06.mp3", "audio/ui/cheer07.mp3", "audio/ui/cheer08.mp3", "audio/ui/cheer09.mp3", "audio/ui/cheer10.mp3", "audio/ui/home_hello.mp3", "audio/ui/hunt_done.mp3", "audio/ui/hunt_intro.mp3", "audio/ui/listen_write.mp3", "audio/ui/retry.mp3", "audio/ui/retry2.mp3", "audio/ui/see_write.mp3", "audio/ui/self_check.mp3", "audio/ui/session_done.mp3", "audio/ui/skip_ok.mp3", "audio/ui/stroke_hint.mp3", "audio/ui/welcome_back.mp3", "audio/words/L10-W01.mp3", "audio/words/L10-W02.mp3", "audio/words/L10-W03.mp3", "audio/words/L10-W04.mp3", "audio/words/L10-W05.mp3", "audio/words/L10-W06.mp3", "audio/words/L10-W07.mp3", "audio/words/L10-W08.mp3", "audio/words/L10-W09.mp3", "audio/words/L9-W01.mp3", "audio/words/L9-W02.mp3", "audio/words/L9-W03.mp3", "audio/words/L9-W04.mp3", "audio/words/L9-W05.mp3", "audio/words/L9-W06.mp3", "audio/words/L9-W07.mp3", "audio/words/L9-W08.mp3", "audio/words/L9-W09.mp3", "audio/words/L9-W10.mp3", "audio/words/L9-W11.mp3", "audio/words/L9-W12.mp3", "css/style.css", "data/words.json", "fonts/TWKai-subset.woff2", "img/apple-touch-icon.png", "img/creatures.jpg", "img/hero_happy.jpg", "img/hero_pet_scene.jpg", "img/icon-192.png", "img/icon-512.png", "img/pet_orange.jpg", "img/pet_purple.jpg", "img/pet_stage1.jpg", "img/pet_stage2.jpg", "img/pet_stage3.jpg", "img/pet_teal.jpg", "index.html", "js/app.js", "js/icons.js", "js/leitner.js", "js/pad.js", "js/report.js", "js/store.js", "js/util.js", "manifest.webmanifest"];
const SCOPE = self.registration.scope;
const PREFIX = 'guoyu-cache:' + SCOPE + ':';
const CACHE = PREFIX + VERSION;
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIX) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// 只讀本站、此安裝範圍的已知資產，避免和同網域其他練習互相拿錯快取。
const assets = new Set(PRECACHE.map(path => new URL(path, SCOPE).href));
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || !url.href.startsWith(SCOPE)) return;
  url.search = ''; url.hash = '';
  if (!assets.has(url.href)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(url.href);
    if (!hit) return fetch(req);
    const range = req.headers.get('range');
    if (!range || !url.pathname.endsWith('.mp3')) return hit;
    // Safari 等媒體播放器會先要部分位元組；離線也回傳正確的 206。
    return audioRange(hit, range);
  })());
});

async function audioRange(hit, range) {
  const blob=await hit.blob(), size=blob.size;
  const m=/^bytes=(\d*)-(\d*)$/i.exec(range.trim());
  const invalid=()=>new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});
  if (!m || (!m[1]&&!m[2]) || !size) return invalid();
  const start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
  const end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
  if (!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start>end||start>=size) return invalid();
  return new Response(blob.slice(start,end+1),{status:206,headers:{
    'Content-Type':hit.headers.get('Content-Type')||'audio/mpeg','Accept-Ranges':'bytes',
    'Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':String(end-start+1)
  }});
}

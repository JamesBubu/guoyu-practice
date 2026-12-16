// 自動產生（tools/make_sw.py）。所有路徑相對於 sw.js 所在位置。
const VERSION = 'guoyu-d5ca5bb7d7';
const PRECACHE = ["./", "NOTICE.md", "audio/ui/check_hint.mp3", "audio/ui/cheer01.mp3", "audio/ui/cheer02.mp3", "audio/ui/cheer03.mp3", "audio/ui/cheer04.mp3", "audio/ui/cheer05.mp3", "audio/ui/cheer06.mp3", "audio/ui/cheer07.mp3", "audio/ui/cheer08.mp3", "audio/ui/cheer09.mp3", "audio/ui/cheer10.mp3", "audio/ui/home_hello.mp3", "audio/ui/hunt_done.mp3", "audio/ui/hunt_intro.mp3", "audio/ui/listen_write.mp3", "audio/ui/retry.mp3", "audio/ui/retry2.mp3", "audio/ui/see_write.mp3", "audio/ui/self_check.mp3", "audio/ui/session_done.mp3", "audio/ui/skip_ok.mp3", "audio/ui/stroke_hint.mp3", "audio/ui/welcome_back.mp3", "audio/words/L10-W01.mp3", "audio/words/L10-W02.mp3", "audio/words/L10-W03.mp3", "audio/words/L10-W04.mp3", "audio/words/L10-W05.mp3", "audio/words/L10-W06.mp3", "audio/words/L10-W07.mp3", "audio/words/L10-W08.mp3", "audio/words/L10-W09.mp3", "audio/words/L11-W01.mp3", "audio/words/L11-W02.mp3", "audio/words/L11-W03.mp3", "audio/words/L11-W04.mp3", "audio/words/L11-W05.mp3", "audio/words/L11-W06.mp3", "audio/words/L11-W07.mp3", "audio/words/L11-W08.mp3", "audio/words/L11-W09.mp3", "audio/words/L11-W10.mp3", "audio/words/L11-W11.mp3", "audio/words/L9-W01.mp3", "audio/words/L9-W02.mp3", "audio/words/L9-W03.mp3", "audio/words/L9-W04.mp3", "audio/words/L9-W05.mp3", "audio/words/L9-W06.mp3", "audio/words/L9-W07.mp3", "audio/words/L9-W08.mp3", "audio/words/L9-W09.mp3", "audio/words/L9-W10.mp3", "audio/words/L9-W11.mp3", "audio/words/L9-W12.mp3", "css/style.css", "data/stroke_standard.json", "data/words.json", "fonts/TWKai-subset.woff2", "img/apple-touch-icon.png", "img/creatures.jpg", "img/hero_happy.jpg", "img/hero_pet_scene.jpg", "img/icon-192.png", "img/icon-512.png", "img/pet_orange.jpg", "img/pet_purple.jpg", "img/pet_stage1.jpg", "img/pet_stage2.jpg", "img/pet_stage3.jpg", "img/pet_teal.jpg", "index.html", "js/app.js", "js/icons.js", "js/leitner.js", "js/pad.js", "js/report.js", "js/store.js", "js/util.js", "manifest.webmanifest"];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('guoyu-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.match(req, {ignoreSearch: true}).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const cp = res.clone(); caches.open(VERSION).then(c => c.put(req, cp)); }
    return res;
  }).catch(() => req.mode === 'navigate' ? caches.match('./') : Response.error())));
});

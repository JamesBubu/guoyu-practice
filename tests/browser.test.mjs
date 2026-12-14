import {test,after,before} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = new URL('../',import.meta.url);
const types = {html:'text/html',js:'text/javascript',json:'application/json',webmanifest:'application/manifest+json',css:'text/css',mp3:'audio/mpeg',woff2:'font/woff2',jpg:'image/jpeg',png:'image/png'};
let server, browser, addr;
before(async()=>{
 server=createServer(async(req,res)=>{
  try{
   const n=new URL(req.url,'http://localhost').pathname;
   if(!n.startsWith('/guoyu-practice/')){res.writeHead(404).end();return;}
   const path=n.slice('/guoyu-practice/'.length)||'index.html';
   const file=new URL(path,root);
   if(!file.href.startsWith(root.href)){res.writeHead(403).end();return;}
   res.writeHead(200,{'Content-Type':types[path.split('.').at(-1)]||'application/octet-stream'}).end(await readFile(fileURLToPath(file)));
  }catch(e){if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 addr='http://127.0.0.1:'+server.address().port+'/guoyu-practice/';
 browser=await pw.chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined});
});
after(async()=>{await browser?.close();server?.closeAllConnections();server?.close();});
async function app(t,viewport={width:1024,height:768}){
 const context=await browser.newContext({viewport});
 t.after(()=>context.close());
 const page=await context.newPage();
 const errors=[];page.on('pageerror',err=>errors.push(err.message));
 t.after(()=>assert.deepEqual(errors,[]));
 await page.addInitScript(()=>{window.__fakeNow=Date.parse('2026-12-14T04:00:00Z');});
 await page.goto(addr);
 await page.locator('.greet').waitFor();
 await page.evaluate(()=>{window.__app.state.settings.auto_voice=false;});
 return {page,context};
}
async function daily(p){await p.locator('[data-act=daily]').click();if(await p.locator('[data-no]').count())await p.locator('[data-no]').click();}
async function write(p,index=0){
 const rect=await p.locator('#pad').boundingBox();
 const n=await p.evaluate(()=>window.__app.pad.n);
 const x=rect.x+rect.width/n*(index+.32), y=rect.y+rect.height*.32;
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+9,y+16,{steps:3});await p.mouse.up();
}
const state=p=>p.evaluate(()=>{const s=window.__app.state;return {records:s.event_log.length,idx:s.current?.idx,attempt:s.current?.resume?.attempt,energy:s.pet.energy,type:s.current?.type,planned:s.current?.queue.length};});
test('pen strokes survive rest and reload; submitting with a blank cell does not grade',async t=>{
 const {page:p}=await app(t,{width:320,height:720});
 await p.locator('[data-act=hunt]').click();
 await write(p);await p.locator('[data-check]').click();
 assert.match(await p.locator('#fb').innerText(),/還有空白/);
 assert.equal((await state(p)).records,0);
 await p.locator('[data-act=rest]').click();await p.locator('.greet').waitFor();await p.reload();await p.locator('[data-act=resume]').click();
 assert.equal(await p.evaluate(()=>window.__app.pad.strokes.length),1);
 await write(p,1);await p.locator('[data-check]').click();
 await p.locator('[data-side]').click();await p.locator('#side').waitFor();
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
});
test('submitted feedback resumes without another answer or energy reward',async t=>{
 const {page:p}=await app(t);
 await p.locator('[data-act=hunt]').click();await p.locator('[data-skip]').click();
 const prev=await state(p);assert.equal(prev.records,1);
 await p.locator('[data-act=rest]').click();await p.locator('.greet').waitFor();await p.reload();await p.locator('[data-act=resume]').click();
 await p.locator('[data-next]').waitFor();assert.deepEqual(await state(p),prev);
 await p.locator('[data-next]').click();assert.equal((await state(p)).idx,1);
 assert.equal((await state(p)).records,1);
});
test('retry resumes as second attempt and does not count twice',async t=>{
 const {page:p}=await app(t);
 await daily(p);await p.locator('[data-go]').click();await write(p,0);await write(p,1);
 await p.locator('[data-check]').click();await p.locator('[data-diff]').click();await p.locator('[data-again]').click();await write(p,0);
 await p.locator('[data-act=rest]').click();await p.locator('.greet').waitFor();await p.reload();await p.locator('[data-act=resume]').click();
 assert.equal(await p.evaluate(()=>window.__app.R.attempt),2);
 await p.locator('[data-skip]').click();
 assert.deepEqual(await p.evaluate(()=>window.__app.state.event_log.map(e=>e.attempt)),[1,2]);
 assert.equal(await p.evaluate(()=>{const a=window.__app;return a.state.words[a.R.w.id].hw_total;}),1);
});
test('exam required run ends at 15 and remaining words are optional',async t=>{
 const {page:p}=await app(t);
 await daily(p);
 assert.equal((await state(p)).planned,15);
 for(let i=0;i<15;i++){if(await p.locator('[data-go]').count())await p.locator('[data-go]').click();
 await p.locator('[data-skip]').click();await p.locator('[data-next]').click();}
 await p.locator('[data-home]').click();
 assert.match(await p.locator('[data-act=bonus]').innerText(),/6 個詞/);
 await daily(p);
 assert.equal((await state(p)).type,'extra'); assert.equal((await state(p)).planned,5);
});
test('after first online load PWA reopens and practices offline under GitHub Pages-style path',async t=>{
 const {page:p,context}=await app(t);
 await p.waitForFunction(()=>navigator.serviceWorker.controller!==null,{},{timeout:10000});
 await context.setOffline(true);
 await p.reload();
 await p.locator('.greet').waitFor();
 assert.match(await p.locator('.offline-note').innerText(),/沒有網路/);
 await p.locator('[data-act=hunt]').click();
 await write(p);await p.locator('[data-check]').click();assert.match(await p.locator('#fb').innerText(),/還有空白/);
 const range=await p.evaluate(async()=>{const r=await fetch(window.__app.R.w.audio,{headers:{Range:'bytes=0-99'}}); return [r.status,r.headers.get('Content-Range'),(await r.arrayBuffer()).byteLength];});
 assert.equal(range[0],206);assert.match(range[1],/^bytes 0-99\/\d+$/);assert.equal(range[2],100);
});
test('zoomed handwriting contains the child’s ink, not the answer overlay',async t=>{
 const {page:p}=await app(t,{width:360,height:780});
 await p.locator('[data-act=hunt]').click();
 await write(p,0);await write(p,1);await p.locator('[data-check]').click();
 await p.locator('[data-same]').click();await p.locator('[data-ok]').click();
 await p.locator('[data-zu]').waitFor();
 const stats=await p.locator('[data-zu]').evaluate(c=>{
   const px=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
   let ink=0,teal=0;
   for(let i=0;i<px.length;i+=4){const [r,g,b]=[px[i],px[i+1],px[i+2]];if(r<150&&g<150&&b<150&&r>=g)ink++;if(g-r>25&&b-r>22)teal++;}
   return {ink,teal};
 });
 assert.ok(stats.ink>0);assert.equal(stats.teal,0);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
});

test('pet rename upgrades the old default without replacing custom names or progress',async t=>{
 const {page}=await app(t);
 await page.evaluate(async()=>{
  const {save}=await import('./js/store.js');
  const s=window.__app.state;
  s.profile.pet_name='阿噗';
  delete s.profile.pet_name_revision;
  s.pet.energy=41;
  await save(true);
 });
 await page.reload();
 await page.locator('.greet').waitFor();
 assert.deepEqual(await page.evaluate(()=>[window.__app.state.profile.pet_name,window.__app.state.pet.energy]),['阿嘟',41]);
 await page.evaluate(async()=>{
  const {save}=await import('./js/store.js');
  window.__app.state.profile.pet_name='小星星';
  delete window.__app.state.profile.pet_name_revision;
  await save(true);
 });
 await page.reload();
 await page.locator('.greet').waitFor();
 assert.deepEqual(await page.evaluate(()=>[window.__app.state.profile.pet_name,window.__app.state.pet.energy]),['小星星',41]);
});
test('solo practice: spoken help, resume, and no daily scheduling changes',async t=>{
 const {page:p}=await app(t,{width:360,height:760});
 await p.evaluate(()=>{ window.soloAudio=[]; Audio.prototype.play=function(){window.soloAudio.push(this.src);return Promise.resolve();}; });
 await p.getByRole('button',{name:/自己練/}).click();
 await p.getByRole('button',{name:'聽怎麼做'}).click();
 assert.match((await p.evaluate(()=>window.soloAudio)).at(-1),/listen_write\.mp3$/);
 await p.getByRole('button',{name:'開始練'}).click();
 const saved=await p.evaluate(()=>JSON.stringify(Object.values(window.__app.state.words).map(({box,next_due,last_answered})=>[box,next_due,last_answered])));
 assert.equal((await state(p)).planned,5);
 await p.getByRole('button',{name:'聽指示',exact:true}).click();
 assert.match((await p.evaluate(()=>window.soloAudio)).at(-1),/(listen|see)_write\.mp3$/);
 await write(p,0);
 await p.locator('[data-act=rest]').click();await p.locator('.greet').waitFor();await p.reload();await p.locator('[data-act=resume]').click();
 assert.equal(await p.evaluate(()=>window.__app.pad.strokes.length),1);
 await write(p,1); await p.locator('[data-check]').click();
 await p.getByRole('button',{name:'聽怎麼對答案'}).waitFor();
 await p.locator('[data-diff]').click();await p.locator('[data-again]').click();
 for(let i=0;i<5;i++){await p.locator('[data-skip]').click();await p.locator('[data-next]').click();}
 await p.getByRole('heading',{name:'自己練完成了！'}).waitFor();
 assert.equal(await p.evaluate(()=>JSON.stringify(Object.values(window.__app.state.words).map(({box,next_due,last_answered})=>[box,next_due,last_answered]))),saved);
 await p.locator('[data-home]').click();
 assert.equal(await p.getByText('今天完成了',{exact:true}).count(),0);
});

import { units,lessons,words,byId,book,choose } from './words.mjs';
import { guideSteps,guideVoice,ruby,guideStrip } from './guide.mjs';
import { Pad,setPenSeen } from './pad.js';
const root=document.querySelector('#app'), key='classwords.public.grade1.v1';
let storageOK=true;
function restore(){try{return JSON.parse(localStorage.getItem(key)||'null')}catch{storageOK=false;return null}}
const data=restore()||{};
let stats=data.stats||{}, session=(data.session?.q?.length&&data.session.q.every(id=>byId[id])&&Number.isInteger(data.session.index)&&data.session.index>=0&&data.session.index<data.session.q.length)?data.session:null;
let scope=data.scope==='all'||(Number.isInteger(+data.scope)&&+data.scope>=0&&+data.scope<lessons.length)?data.scope:'0';
let view='home',pad=null,speechId=0,resizeId;
function save(){try{localStorage.setItem(key,JSON.stringify({scope,stats,session}))}catch{storageOK=false}}
const current=()=>byId[session?.q[session.index]];
const top=(label,exit='home')=>`<div class="head"><span class="label">${label}</span><button class="ghost" data-act="${exit}">${exit==='rest'?'先休息':'回首頁'}</button></div>`;
const msg=(s)=>{const el=root.querySelector('.statusline');if(el)el.textContent=s;};
const btn=(id,label,variant='')=>`<button class="${variant}" data-act="${id}">${label}</button>`;
const voiceButton=()=>btn('guideVoice','<span aria-hidden="true">🔊</span> '+ruby('聽指示','ㄊㄧㄥ ㄓˇ ㄕˋ'),'teal guide-voice');
const guidedLabel=(icon,text,zh)=>session?.guided?`<span aria-hidden="true">${icon}</span> ${ruby(text,zh)}`:text;
const credits=`<details class="foot"><summary>教材與使用說明</summary><p>依康軒公開的一年級下冊課次主題設計，非康軒官方產品。詞卡、情境提示為自編補充，不是課文、逐課生字表或考試範圍。</p><p><a href="https://digitalmaster.knsh.com.tw/e/chinese/" target="_blank" rel="noreferrer">康軒國語教材入口</a>・<a href="https://pedia.cloud.edu.tw/Bookmark/Textword?category=%E5%9C%8B%E8%AA%9E&amp;degree=1&amp;press=%E5%BA%B7%E8%BB%92%E7%89%88&amp;year=113_2" target="_blank" rel="noreferrer">教育百科課次對照</a>・<a href="https://dict.concised.moe.edu.tw/" target="_blank" rel="noreferrer">教育部國語辭典</a>・<a href="https://data.gov.tw/dataset/5961" target="_blank" rel="noreferrer">全字庫楷體來源</a></p><p>沒有帳號、廣告或分析追蹤；練習紀錄只在這個瀏覽器儲存。首次連線載入後，若瀏覽器保留快取，認詞和手寫可離線。聽寫使用裝置上的中文語音，視裝置而定。</p></details>`;
function stopVoice(){speechId++;try{window.speechSynthesis?.cancel()}catch{}}
function render(next,{focus=false}={}){
 const scroll=view!==next;view=next;pad=null;
 if(next==='home')goHome();
 else if(next==='learn')learn();
 else if(next==='compare')compare();
 else if(next==='parents')parents();
 else if(next==='done')done();
 if(scroll)window.scrollTo(0,0);
 if(focus)root.querySelector('h1,h2')?.focus({preventScroll:true});
}
function title(t){return `<h2 tabindex="-1">${t}</h2>`;}
function goHome(){
 root.innerHTML=`<div class="head"><span class="label">國語圈詞練習｜一年級下</span><div class="toolbar">${btn('parents','家長區','ghost')}</div></div>
 <section class="panel hero"><img src="./assets/hero.jpg" alt="小女孩在書桌寫字，阿哺在一旁陪伴"><div><h1 tabindex="-1">阿哺陪你<br>練圈詞</h1><p>認一個詞，寫兩個字。一次最多四題，累了就休息。</p>${session?btn('resume','接著練習','primary'):''}</div></section>
 <section class="panel block"><label for="scope">今天要練哪一課？</label><br><select id="scope"><option value="all">跨課輪流練</option>${lessons.map(([n],i)=>`<option value="${i}">第 ${i+1} 課｜${n}</option>`).join('')}</select>
 <section class="solo-start" aria-label="自己練">${guideStrip(-1)}<div class="actions">${btn('solo','<span aria-hidden="true">▶</span> '+ruby('自己練','ㄗˋ ㄐㄧˇ ㄌㄧㄢˋ'),'primary')}${voiceButton()}</div></section>
 <div class="modegrid">${btn('read','先認詞<small>看一看、想一想、說一說</small>')}${btn('see','看注音寫<small>先寫，再自己對照</small>')}${btn('listen','聽詞寫<small>可以按了再聽一次</small>')}</div>
 <div class="toolbar caps">${btn('review','再練幾個需要幫忙的詞','ghost')}</div><p class="statusline" role="status">${storageOK?'':'瀏覽器不允許存進度，這次關掉就不會保留。'}</p></section>${credits}`;
 root.querySelector('#scope').value=scope;root.querySelector('#scope').onchange=e=>{scope=e.target.value;save()};
}
function start(mode,review=false,guided=false){
 if(session&&guided&&session.guided){return render(session.stage,{focus:true})}
 if(session){msg('還有一輪沒寫完，請先接著練習。想換練習，可在原本那輪選「結束這輪」。');return}
 let q=choose(scope,review,stats);
 if(review&&!q.length)q=choose('all',true,stats);
 if(!q.length){msg('現在沒有要加練的詞。可以先從「先認詞」開始。');return}
 session={q,mode,guided,index:0,counts:{read:0,own:0,hinted:0,more:0,skip:0},stage:'learn',hint:false,usedHint:false,ink:[]};
 save();render('learn',{focus:true});
}
const step=()=>`<div class="session"><span>第 ${session.index+1}／${session.q.length} 題</span><progress aria-label="這輪進度" value="${session.index}" max="${session.q.length}"></progress></div>`;
const sounds=(w)=>`<button data-act="speak" class="teal" aria-label="${session.mode==='listen'?'播放聽寫詞':'播放這個詞'}">聽一聽</button>`;
const glyph=(w)=>`<div class="word">${w.word}</div><div class="zh">${w.zh}</div>`;
function learn(){
 const w=current();if(!w){session=null;save();return render('home')}
 const reading=session.mode==='read', listening=session.mode==='listen';
 root.innerHTML=`${top('我的練習簿','rest')}<section class="panel learn">${step()}${session.guided?guideStrip(1):''}${title(reading?'今天這個詞':listening?'聽一聽，寫一寫':'看注音，寫一寫')}
 ${reading?glyph(w):session.hint?glyph(w):listening?'<p>按「聽一聽」，再把詞寫在下面。</p>':`<div class="zh">${w.zh}</div>`}
 ${session.guided?`<div class="solo-cue"><span aria-hidden="true">👀→✏️</span> ${ruby(guideSteps[1].cue,guideSteps[1].cueZh)} ${voiceButton()}</div>`:''}
 <div class="actions">${sounds(w)}${listening?btn('toSee','改看注音寫','ghost'):''}${!reading?btn('hint',session.hint?'收起字樣':guidedLabel('💡','看一下怎麼寫','ㄎㄢˋ ㄧˊ ㄒㄧㄚˋ ㄗㄣˇ ㄇㄜ˙ ㄒㄧㄝˇ'),'ghost'):''}</div>
 ${reading?`<p class="clue">${w.clue}</p><p class="muted">你能用這個詞說一句話嗎？</p>`:`<p class="clue muted">${session.hint?'可以先看字形，再試著寫寫看。':'每格寫一個字。寫完再自己對照。'}</p><div class="frame"><canvas id="pad" aria-label="兩格手寫田字格，可用手指或觸控筆"></canvas></div><div class="actions">${btn('undo','退一筆','ghost')}${btn('finger','用手指','ghost')}</div>`}
 <p class="statusline" role="status"></p><div class="actions">${reading?btn('readDone','我讀過了','primary'):btn('check',guidedLabel('✅','寫好了，來對照','ㄒㄧㄝˇ ㄏㄠˇ ㄌㄜ˙，ㄌㄞˊ ㄉㄨㄟˋ ㄓㄠˋ'),'primary')}${btn('skip',guidedLabel('⏭','先跳過','ㄒㄧㄢ ㄊㄧㄠˋ ㄍㄨㄛˋ'),'ghost')}${btn('finishEarly','結束這輪','ghost')}</div></section>`;
 if(!reading)makePad();
}
function makePad(){
 const canvas=root.querySelector('#pad'); if(!canvas)return;
 const n=Array.from(current().word).length;
 const cell=Math.floor(Math.min(206,(root.querySelector('.learn').clientWidth-32)/n));
 pad=new Pad(canvas,{chars:Array.from(current().word),cell,onChange:p=>{session.ink=p.snapshot();save()}});pad.restore(session.ink);
 if(session.hint){document.fonts.load('48px "G1 Kai"').then(()=>pad?.render()).catch(()=>{});}
}
function compare(){
 const w=current();if(!w)return render('home');
 root.innerHTML=`${top('看一看，自己對照','rest')}<section class="panel learn">${step()}${session.guided?guideStrip(2):''}${title('哪裡一樣？哪裡可以再試？')}<p>先比左右，再看有沒有少寫一點或一筆。</p>
 ${session.guided?`<div class="solo-cue"><span aria-hidden="true">🔍</span> ${ruby(guideSteps[2].cue,guideSteps[2].cueZh)} ${voiceButton()}</div>`:''}<div class="compare"><section><h3>我寫的</h3><div class="cells">${Array.from(w.word,(_,i)=>`<canvas width="132" height="132" class="inkcell" aria-label="第 ${i+1} 個手寫字"></canvas>`).join('')}</div></section>
 <section><h3>楷體字樣</h3><div class="cells">${Array.from(w.word,c=>`<span class="model">${c}</span>`).join('')}</div></section></div>
 <p class="clue">${w.clue}</p><p class="muted">這是你自己對照，網站不判斷寫對或寫錯。</p><div class="actions">${btn('own',session.usedHint?guidedLabel('👍','跟著字樣寫好了','ㄍㄣ ㄓㄜ˙ ㄗˋ ㄧㄤˋ ㄒㄧㄝˇ ㄏㄠˇ ㄌㄜ˙'):guidedLabel('👍','跟字樣一樣','ㄍㄣ ㄗˋ ㄧㄤˋ ㄧˊ ㄧㄤˋ'),'primary')}${btn('retry',guidedLabel('✏️','我想再寫一次','ㄨㄛˇ ㄒㄧㄤˇ ㄗㄞˋ ㄒㄧㄝˇ ㄧˊ ㄘˋ'),'teal')}${btn('more',guidedLabel('⏭','下次再練','ㄒㄧㄚˋ ㄘˋ ㄗㄞˋ ㄌㄧㄢˋ'),'ghost')}</div><p class="statusline" role="status"></p></section>`;
 const C=document.createElement('canvas');const temp=new Pad(C,{chars:Array.from(w.word),cell:160}); temp.restore(session.ink);
 root.querySelectorAll('.inkcell').forEach((target,i)=>temp.drawInkCell(target,i));
}
function finish(kind){
 const w=current(),s=stats[w.id]||{seen:0,own:0,hinted:0,more:0,read:0,skip:0};stopVoice();
 if(kind==='own'&&session.usedHint)kind='hinted';
 if(kind!=='skip')s.seen++;s[kind]=(s[kind]||0)+1;
 if(['hinted','more'].includes(kind))s.needsReview=true;
 if(kind==='own')s.needsReview=false;
 stats[w.id]=s;session.counts[kind]++;
 session.index++;if(session.index>=session.q.length){complete();return}
 Object.assign(session,{stage:'learn',hint:false,usedHint:false,ink:[]});save();render('learn',{focus:true});
}
let last={};function complete(){last=session?.counts||{};session=null;save();stopVoice();render('done',{focus:true});}
function done(){
 const n=(last.read||0)+(last.hinted||0)+(last.own||0)+(last.more||0);
 root.innerHTML=`${top('這輪完成')}<section class="panel learn">${title(n?'阿哺陪你練完了！':'今天先到這裡')}<img class="pet" src="./assets/abu.jpg" alt="阿哺"><p>${n?`這輪練了 ${n} 個詞。`:'想練的時候，再回來就好。'}</p><p class="clue">休息一下，也可以挑一個記得的詞說給家人聽。</p>${btn('home','回首頁','primary')}</section>`;
}
function parents(){
 const seen=words.filter(w=>stats[w.id]?.seen>0).length,review=words.filter(w=>stats[w.id]?.needsReview);
 root.innerHTML=`${top('家長區')}<section class="panel">${title('這台裝置的練習紀錄')}<p>已碰過 ${seen}／${words.length} 個詞。記錄來自孩子自評，不是測驗成績。</p><h3>下次先練</h3>${review.length?`<ul class="list">${review.map(w=>`<li><strong>${w.word}</strong> <small>第 ${w.lesson+1} 課</small></li>`).join('')}</ul>`:'<p>還沒有孩子標記需要再練的詞。</p>'}<h3>如何陪練</h3><p>先用生活例子談詞意，再讓孩子自己寫、自己找出一個差異。一次留意一個部件就好。提示後寫出來是練習，不算獨立寫出。</p><div class="actions a-left">${btn('export','下載本機紀錄','ghost')}<a href="../grade-4/">開啟四年級新版</a></div></section>${credits}`;
}
function speak(w,guide=false){
 const fallback=guide?'還沒有語音，可以跟著圖示和注音練。':'可以改用看注音或字樣。';
 stopVoice();let id=speechId;const synth=window.speechSynthesis;
 if(!synth||!window.SpeechSynthesisUtterance){return msg('這個瀏覽器沒有讀音。'+fallback)}
 const v=synth.getVoices().find(v=>v.localService&&/^zh[-_]TW$/i.test(v.lang));
 if(!v){return msg('找不到裝置上的台灣華語語音。'+fallback)}
 const u=new SpeechSynthesisUtterance(guide?w:w.word);u.voice=v;u.lang='zh-TW';u.rate=.78;
 u.onstart=()=>{if(id===speechId)msg('正在唸。')};u.onend=()=>{if(id===speechId)msg('可以再聽一次。')};
 u.onerror=()=>{if(id===speechId)msg('這次沒有播出聲音。'+fallback)};
 try{synth.speak(u)}catch{msg('這次沒有播出聲音。'+fallback);}
}
root.addEventListener('click',e=>{
 const act=e.target.closest('[data-act]')?.dataset.act;if(!act)return;
 if(act==='home'||act==='rest'){stopVoice();return render('home',{focus:true})}
 if(act==='parents')return render('parents',{focus:true});
 if(act==='export'){const a=document.createElement('a');const u=URL.createObjectURL(new Blob([JSON.stringify({book,stats},null,2)],{type:'application/json'}));a.href=u;a.download='一年級圈詞練習紀錄.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);return}
 if(act==='guideVoice')return speak(guideVoice[view]||guideVoice.home,true);
 if(act==='solo'){stopVoice();return start('see',false,true)}
 if(['read','see','listen','review'].includes(act))return start(act==='review'?'see':act,act==='review');
 if(!session||!current())return;
 switch(act){
 case 'resume':return render(session.stage,{focus:true});
 case 'speak':return speak(current());
 case 'toSee':stopVoice();session.mode='see';save();return render('learn',{focus:true});
 case 'hint':stopVoice();session.hint=!session.hint;if(session.hint)session.usedHint=true;save();return render('learn');
 case 'finger':setPenSeen(false);return msg('可以用手指寫了。');
 case 'undo':return pad?.undo();
 case 'check':if(!pad||pad.countsPerCell().some(a=>a===0))return msg('還有空格。先把兩個字各寫一格，或選「先跳過」。');session.stage='compare';save();stopVoice();return render('compare',{focus:true});
 case 'retry':stopVoice();Object.assign(session,{stage:'learn',hint:true,usedHint:true,ink:[]});save();return render('learn',{focus:true});
 case 'own':return finish('own');
 case 'more':return finish('more');
 case 'skip':return finish('skip');
 case 'readDone':return finish('read');
 case 'finishEarly':return complete();
 }
});
window.addEventListener('resize',()=>{clearTimeout(resizeId);resizeId=setTimeout(()=>{if(view==='learn'&&pad)makePad()},120)});
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
render('home');

import { icon } from './icons.js';
import { today, isoTaipei, nowMs, addDays, weekdayZh, shuffle, esc, ymdCompact, pad2 } from './util.js';
import * as store from './store.js';
import { Pad, setPenSeen, isPenMode, FONT as KAI } from './pad.js';
import { applyResult, boxCounts, planModes, examActive, planSession } from './leitner.js';
import { makeSessionReport, makeWeekReport, makeText } from './report.js';

const app = document.getElementById('app');
let W = [], byId = {}, S = null, R = null, pad = null, pendingLead = null;
const VERSION = '0.2.2-dev';
const PET_STAGES = [0, 15, 40, 80, 140];

/* ---------- 小工具 ---------- */
const $ = s => app.querySelector(s);
function on(sel, fn) { const e = typeof sel === 'string' ? $(sel) : sel; if (e) e.onclick = fn; return e; }
let aud = null, seqGen = 0;
function audioClip(path) {
  const clip = new Audio();
  clip.crossOrigin = 'anonymous';
  clip.src = path;
  return clip;
}
function play(path) {
  stopAudio();
  try {
    aud = audioClip(path);
    aud.play().catch(() => {});
    return aud;
  } catch { return null; }
}
/** 任何新操作都能取消舊的語音序列；播不了的旁白不會卡住後面的題目。 */
function playSeq(paths) {
  const gen = ++seqGen, queue = paths.filter(Boolean);
  const step = () => {
    if (seqGen !== gen || !queue.length) return;
    if (aud) aud.pause();
    let clip;
    try { clip = audioClip(queue.shift()); } catch { return step(); }
    aud = clip;
    let finished = false;
    const advance = () => {
      if (finished) return;
      finished = true;
      if (aud === clip && seqGen === gen) step();
    };
    clip.addEventListener('ended', advance, {once: true});
    clip.addEventListener('error', advance, {once: true});
    clip.play().catch(advance);
  };
  if (aud && !aud.paused && !aud.ended && /\/audio\/ui\//.test(aud.src)) {
    const prev = aud;
    const after = () => { if (seqGen === gen && aud === prev) step(); };
    prev.addEventListener('ended', after, {once: true});
    prev.addEventListener('error', after, {once: true});
  } else step();
}
const ui = n => `audio/ui/${n}.mp3`;
function guides() { S.guides ||= { writes: 0, checks: 0, home_day: null }; return S.guides; }
/** 歡呼語音和畫面對應：畫面文字＝語音內容。 */
function cheerFor(attempt) {
  const w = R.w, st = S.words[w.id];
  if (attempt === 2) return { audio: 'cheer10', text: '繼續加油！' };
  if (st.box >= 5) return { audio: 'cheer07', text: '這個詞收服了！' };
  if (st.box === 4) return { audio: 'cheer05', text: '越來越熟了！' };
  const opts = [{ audio: 'cheer02', text: '寫得真好！' }, { audio: 'cheer08', text: '漂亮！' }, { audio: 'cheer01', text: '好棒喔！' }, { audio: 'cheer03', text: '你做到了！' }];
  return opts[(S.current?.seq || 0) % opts.length];
}
function boxState(id) { const w = S.words[id]; if (!w.seen || w.box === 0) return 'todo'; if (w.box >= 5) return 'gold'; if (w.box === 4) return 'known'; return 'prac'; }
const STATE_LABEL = { todo: '待收服', prac: '練習中', known: '記得了', gold: '已收服' };
// 阿嘟的成長：第 1 階寶寶、第 2–3 階長大、第 4–5 階戴星星和圍巾
const PET_IMG = ['img/pet_stage1.jpg', 'img/pet_stage2.jpg', 'img/pet_stage2.jpg', 'img/pet_stage3.jpg', 'img/pet_stage3.jpg'];
function petImg() { return PET_IMG[Math.min(petStage(), PET_IMG.length - 1)]; }
function petFace(size = 90) { return `<img class="petimg bounce" src="${petImg()}" style="width:${size}px;height:${size}px;object-fit:cover;border-radius:20px;margin:8px" alt="">`; }
function petStage() { const e = S.pet.energy; let st = 0; PET_STAGES.forEach((t, i) => { if (e >= t) st = i; }); return st; }
function sparkles(n = 5) { let h = ''; for (let i = 0; i < n; i++) h += `<span class="spark" style="left:${8 + Math.random() * 84}%;top:${5 + Math.random() * 60}%;animation-delay:${(Math.random() * .5).toFixed(2)}s">${icon('sparkle')}</span>`; return h; }
function download(name, text, type = 'application/json') {
  const blob = new Blob([text], { type }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
}
async function share(name, text, type) {
  try { const f = new File([text], name, { type }); if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: name }); return true; } } catch (e) { /* 取消 */ }
  return false;
}
function modal(html, { onclose } = {}) {
  const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="card pop">${html}</div>`; document.body.appendChild(m);
  m.close = () => { m.remove(); onclose && onclose(); }; return m;
}
function toast(msg) { const t = modal(`<div class="center" style="font-size:22px">${esc(msg)}</div><div class="center" style="margin-top:14px"><button class="btn" data-x>好</button></div>`); t.querySelector('[data-x]').onclick = () => t.close(); return t; }

/* ---------- 首頁 ---------- */
function home() {
  R = null; pad = null;
  const ids = W.map(w => w.id), bc = boxCounts(ids, S.words), t = today();
  const gold = ids.filter(i => boxState(i) === 'gold').length;
  const st = petStage(), nextT = PET_STAGES[st + 1];
  const doneToday = requiredDone(t);
  const cur = S.current;
  const huntLeft = S.hunt.done ? 0 : (S.hunt.order ? S.hunt.order.length - S.hunt.pos : W.length);
  const sunday = weekdayZh(t) === '日' && (!S.last_export || S.last_export.slice(0, 10) < t);
  app.innerHTML = `
  <div class="home">
    <div style="position:relative"><img class="scene" src="img/hero_pet_scene.jpg" alt="${esc(S.profile.hero_name)}和${esc(S.profile.pet_name)}在寫字"></div>
    <div class="menu">
      <div class="greet">嗨，${esc(S.profile.hero_name)}！</div>
      <div class="row"><span class="chip">${icon('star')} 已收服 ${gold} / ${W.length} 個詞${(() => { const k = ids.filter(i => boxState(i) === 'known').length; return k ? `　記得了 ${k} 個` : ''; })()}</span>${doneToday ? `<span class="chip">${icon('check')} 今天完成了</span>` : ''}${examActive(S.settings, t) ? `<span class="chip">考前複習：小考 ${S.settings.exam_date.slice(5).replace('-', '/')}，兩種寫法都會練到</span>` : ''}</div>
      <div class="card pet-card"><img class="petimg" src="${petImg()}" alt="${esc(S.profile.pet_name)}"><div class="grow"><b style="font-size:22px">${esc(S.profile.pet_name)}</b> <span class="muted">第 ${st + 1} 階</span>
        <div class="energy" style="margin:8px 0"><i style="width:${nextT ? Math.min(100, (S.pet.energy - PET_STAGES[st]) / (nextT - PET_STAGES[st]) * 100) : 100}%"></i></div>
        <span class="muted" style="font-size:16px">${doneToday ? `${esc(S.profile.pet_name)}說：今天好棒！` : `${esc(S.profile.pet_name)}說：我們來練習圈詞吧！`}</span></div></div>
      ${cur ? `<button class="btn primary" data-act="resume">${icon('pencil')} 繼續剛剛的練習</button>` : (!S.hunt.done
        ? `<button class="btn primary" data-act="hunt">${icon('chest')} ${S.hunt.pos > 0 ? '繼續尋寶' : '先來尋寶！'}</button><button class="btn" data-act="daily">${icon('pencil')} 直接練習幾個詞</button>`
        : `<button class="btn primary" data-act="daily">${icon('pencil')} ${doneToday ? '再練習一下' : '開始今天的練習'}</button>`)}
      ${!cur ? `<button class="btn teal" data-act="solo">${icon('pencil')} 自己練（5 個詞）</button>` : ''}
      ${!cur && bonusLeft().length ? `<button class="btn teal" data-act="bonus">${icon('chest')} 加碼挑戰（還有 ${bonusLeft().length} 個詞）</button>` : ''}
      <div class="row"><button class="btn small" data-act="box">${icon('book')} 詞語寶盒</button>
        ${S.hunt.done ? `<button class="btn small" data-act="hunt">${icon('chest')} 再尋寶一次</button>` : ''}
        <span class="grow"></span><button class="btn small ghost" data-act="parent">${icon('lock')} 家長區</button></div>
      ${sunday ? `<div class="chip">今天是週日：請家長到「家長區」備份進度</div>` : ''}
      <div class="offline-note">${navigator.onLine ? '' : '目前沒有網路，練習仍可使用。'}</div>
    </div>
  </div>`;
  on('[data-act=resume]', () => nextItem());
  on('[data-act=hunt]', () => startHunt());
  on('[data-act=daily]', () => {
    if (S.hunt.done) return startDaily();
    const m = modal(`<div class="center"><h3>先把尋寶做完吧！</h3><p>${esc(S.profile.pet_name)}想先知道哪些詞你已經記得了，這樣每天的練習才會挑對詞。</p><div class="row center"><button class="btn" data-no>還是先練習</button><button class="btn primary" data-yes>去尋寶</button></div></div>`);
    m.querySelector('[data-no]').onclick = () => { m.close(); startDaily(); };
    m.querySelector('[data-yes]').onclick = () => { m.close(); startHunt(); };
  });
  on('[data-act=box]', wordBox);
  on('[data-act=solo]', soloIntro);
  on('[data-act=bonus]', startBonus);
  on('[data-act=parent]', parentGate);
  if (S.settings.auto_voice && !home._said) {
    home._said = true; const g = guides();
    const returning = S.sessions.length > 0 && S.sessions.some(x => x.date < t);
    play(ui(returning && g.home_day !== t ? 'welcome_back' : 'home_hello'));
    g.home_day = t; store.save();
  }
}

/* ---------- 詞語寶盒 ---------- */
function wordBox() {
  stopAudio();
  app.innerHTML = `<div class="topbar"><button class="btn small" data-act="back">${icon('back')} 回首頁</button><h2 class="grow">詞語寶盒</h2></div>
  <p class="muted" style="margin:0 0 10px">金色的是已經收服的詞，藍色的是「記得了」。點一下可以看標準字、聽聲音。</p>
  <div class="grid">${W.map(w => { const st = boxState(w.id); return `<button type="button" class="card wcard ${st}" data-id="${w.id}"><span class="tag">${STATE_LABEL[st]}</span><div class="w">${esc(w.word)}</div><div class="z zy">${esc(w.zhuyin)}</div><div class="muted" style="font-size:14px">第 ${w.lesson} 課</div></button>`; }).join('')}</div>`;
  on('[data-act=back]', home);
  app.querySelectorAll('.wcard').forEach(c => c.onclick = () => wordDetail(c.dataset.id));
}
function wordDetail(id) {
  const w = byId[id];
  const tips = [...new Set(w.chars.flatMap(c => c.tips.map(t => `「${c.ch}」${t.desc}`)))];
  const m = modal(`<div class="center"><div class="big-word">${esc(w.word)}</div><div class="zhuyin-big zy" style="font-size:40px">${esc(w.zhuyin)}</div>
    ${tips.map(t => `<div class="tip">${esc(t)}</div>`).join('')}
    <div class="row center" style="margin-top:14px"><button class="btn teal" data-p>${icon('speaker')} 聽一聽</button><button class="btn" data-x>關起來</button></div></div>`);
  m.querySelector('[data-p]').onclick = () => play(w.audio); m.querySelector('[data-x]').onclick = () => m.close(); play(w.audio);
}

/* ---------- 開始練習 ---------- */
function newSid(d) { S.counters[d] = (S.counters[d] || 0) + 1; return `${d}-${S.counters[d]}`; }
// 題型：看注音寫 60%、聽詞寫 40%（見 leitner.js planModes）
function startSession(type, items) {
  if (!items.length) { toast('現在沒有要練習的詞囉！'); return; }
  const d = today(), sid = newSid(d), modes = planModes(items.length);
  S.sessions.push({ session_id: sid, date: d, session_type: type, started_at: isoTaipei(), ended_at: null, duration_sec: null, planned: items.length });
  S.current = { session_id: sid, type, queue: items.map((it, i) => ({ ...it, mode: modes[i] })), idx: 0, seq: 0, started_ms: nowMs(), active_ms: 0 };
  store.save(); store.requestPersist(); nextItem();
}
function soloIntro() {
  stopAudio();
  app.innerHTML = `<div class="topbar"><button class="btn small ghost" data-back>${icon('home')} 回首頁</button></div>
    <div class="center card" style="max-width:640px;margin:auto">
      <h1>自己練</h1><p class="say">聽詞或看注音，在格子裡寫。寫完，按「對答案」。</p>
      <p>一次 5 個詞，不卡時間。想不起來可以先跳過。這一輪不改動每日練習的安排。</p>
      <div class="row center"><button class="btn teal" data-guide>${icon('speaker')} 聽怎麼做</button><button class="btn primary" data-start>開始練</button></div>
    </div>`;
  on('[data-back]', () => { stopAudio(); home(); });
  on('[data-guide]', () => { stopAudio(); playSeq([ui('listen_write'), ui('see_write'), ui('self_check')]); });
  on('[data-start]', () => {
    stopAudio();
    if (S.current) return nextItem();
    const weak = shuffle(W.filter(w => S.words[w.id].last_wrong || (S.words[w.id].seen && S.words[w.id].box <= 2)));
    const picked = new Set(weak.map(w => w.id));
    const rest = shuffle(W.filter(w => !picked.has(w.id)));
    startSession('solo', [...weak, ...rest].slice(0, 5).map(w => ({id:w.id, study:false})));
  });
}
function startHunt() {
  if (!S.hunt.order || S.hunt.done) {                                 // 第 9、10 課交錯排列
    const a = W.filter(w => w.lesson === 9).map(w => w.id), b = W.filter(w => w.lesson === 10).map(w => w.id), o = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) { if (a[i]) o.push(a[i]); if (b[i]) o.push(b[i]); }
    S.hunt = { done: false, order: o, pos: 0 };
  }
  const per = Math.ceil((S.hunt.order.length - S.hunt.pos) / 2) || 11, ids = S.hunt.order.slice(S.hunt.pos, S.hunt.pos + per);   // 剩下的平均分成兩次以內
  S.hunt.batch = ids.length; pendingLead = ui('hunt_intro');
  startSession('placement', ids.map(id => ({ id, study: false })));
}
function requiredDone(t) { return S.sessions.some(s => s.date === t && ['exam', 'weekday'].includes(s.session_type) && s.ended_at); }
function startDaily() {
  const t = today(), ids = W.map(w => w.id);
  const answered = new Set(Object.entries(S.words).filter(([, w]) => w.last_answered === t).map(([id]) => id));
  const pick = planSession(ids, S.words, t, S.settings, { answeredToday: answered, allowUnseen: S.hunt.done, fixedRequired: fixedFor(t) });
  let items = [...pick.review.map(id => ({ id, study: false })), ...pick.learn.map(id => ({ id, study: !S.words[id].seen }))];
  let type = pick.exam ? 'exam' : 'weekday';
  if (requiredDone(t) || !items.length) {                            // 每個學習日只做一回必做；加練不改盒子
    const weak = ids.filter(id => S.words[id].seen && S.words[id].box <= 3).sort((a, b) => S.words[a].box - S.words[b].box).slice(0, 5);
    items = weak.map(id => ({ id, study: false })); type = 'extra';
    if (!items.length) items = shuffle(ids).slice(0, 5).map(id => ({ id, study: false }));
  } else if (!pick.exam) items = shuffle(items.filter(i => !i.study)).concat(items.filter(i => i.study));
  if (pick.guaranteeDay && !fixedFor(t) && type === 'exam') { S.exam_required = { date: t, ids: items.map(i => i.id) }; store.save(); }
  startSession(type, items);
}
function fixedFor(t) { return S.exam_required && S.exam_required.date === t ? S.exam_required.ids : null; }

/* ---------- 單題流程 ---------- */
function nextItem() {
  const c = S.current; if (!c) return home();
  if (c.idx >= c.queue.length) return endSession();
  const it = c.queue[c.idx];
  const saved = c.resume?.idx === c.idx ? c.resume : null;
  const old = !saved && S.event_log.findLast(e => e.session_id === c.session_id && e.word_id === it.id);
  const finished = saved?.feedback || (old ? {correct: old.result === 'correct', skipped: old.result === 'skipped', attempt: old.attempt, placement: c.type === 'placement'} : null);
  R = { item: it, w: byId[it.id], attempt: saved?.attempt || finished?.attempt || 1, t0: nowMs(), hint: !!saved?.hint, phase: 'write', flagged: new Set(), done: false, studied: !!saved?.studied };
  if (finished) {
    R.done = true;
    app.innerHTML = `${topbar()}<div class="feedback" id="fb"></div>`;
    bindRest(); feedback(finished, {silent: true});
  } else if (it.study && !R.studied) studyCard(); else writeScreen(saved?.ink);
}
function topbar() {
  const c = S.current, n = c.queue.length;
  return `<div class="topbar"><button class="btn small ghost" data-act="rest">${icon('home')} 先休息</button><div class="progress"><i style="width:${(c.idx) / n * 100}%"></i></div><b style="font-size:22px">${Math.min(c.idx + 1, n)} / ${n}</b></div>`;
}
function stopAudio() { seqGen++; if (aud) aud.pause(); pendingLead = null; }
function bindRest() { on('[data-act=rest]', async e => { e.currentTarget.disabled = true; stopAudio(); await store.save(true); home(); }); }
function rememberAnswer(ink, feedback = null) {
  const c = S.current;
  c.resume = {idx: c.idx, attempt: R.attempt, hint: R.hint, studied: R.studied, ink, feedback};
  store.save(!!feedback);
}

function studyCard() {
  const w = R.w, tips = [...new Set(w.chars.flatMap(c => c.tips.map(t => `「${c.ch}」${t.desc}`)))];
  app.innerHTML = `${topbar()}<div class="center card" style="flex:1"><div class="muted" style="font-size:22px">新的詞，先看一看、聽一聽</div>
    <div class="big-word pop" style="margin-top:8px">${esc(w.word)}</div><div class="zhuyin-big zy">${esc(w.zhuyin)}</div>
    ${tips.map(t => `<div class="tip">${esc(t)}</div>`).join('')}
    <div class="row center" style="margin-top:16px"><button class="btn teal" data-p>${icon('speaker')} 聽一聽</button><button class="btn primary" data-go>我看好了，換我寫 ${icon('next')}</button></div></div>`;
  bindRest(); on('[data-p]', () => play(w.audio)); on('[data-go]', () => { R.t0 = nowMs(); R.studied = true; rememberAnswer(null); writeScreen(); });
  if (S.settings.auto_voice) play(w.audio);
}

function cellSize(n) { const aw = Math.min(app.clientWidth - 40, 1060), ah = window.innerHeight - 470; return Math.max(54, Math.min(260, Math.floor(aw / n), Math.max(150, ah))); }
function writeScreen(ink = null) {
  const w = R.w, chars = w.chars.map(c => c.ch), mode = R.item.mode, a2 = R.attempt === 2;
  R.phase = 'write'; R.flagged = new Set();
  const solo = S.current.type === 'solo';
  const promptHtml = mode === 'audio'
    ? `<div class="say muted">聽一聽，把整個詞寫在格子裡</div><button class="btn teal" data-p>${icon('speaker')} 再聽一次</button> <button class="btn small ghost" data-hint>${icon('eye')} 也看注音</button><div class="zhuyin-big zy ${R.hint ? '' : 'hide'}" data-zy>${esc(w.zhuyin)}</div>`
    : `<div class="say muted">看著注音，把整個詞寫在格子裡</div><div class="zhuyin-big zy">${esc(w.zhuyin)}</div><button class="btn small teal" data-p>${icon('speaker')} 聽一聽</button>`;
  app.innerHTML = `${topbar()}<div class="prompt">${promptHtml}${solo ? ` <button class="btn small ghost" data-guide>${icon('speaker')} 聽指示</button>` : ''}${a2 ? `<div class="bubble" style="margin-top:6px">再試一次！看清楚剛剛的標準字，再寫一次。 <button class="btn small ghost" data-peek>${icon('eye')} 偷看一下</button></div>` : ''}</div>
    <div class="padwrap"><canvas id="pad" aria-label="圈詞手寫田字格"></canvas></div>
    <div class="pad-actions"><button class="btn" data-undo>${icon('undo')} 上一筆</button><button class="btn" data-clear>${icon('eraser')} 全部擦掉</button><button class="btn primary" data-check disabled>${icon('check')} 對答案</button></div>
    <div class="pad-actions"><button class="btn small ghost" data-skip>${icon('skip')} 先跳過</button></div>
    <div class="feedback" id="fb"></div>`;
  bindRest();
  pad = new Pad($('#pad'), { chars, cell: cellSize(chars.length), onChange: p => { $('[data-check]').disabled = p.strokes.length === 0; rememberAnswer(p.snapshot()); } });
  if (ink) pad.restore(ink);
  $('[data-check]').disabled = pad.strokes.length === 0;
  on('[data-p]', () => play(w.audio));
  on('[data-guide]', () => play(ui(mode === 'audio' ? 'listen_write' : 'see_write')));
  on('[data-hint]', e => { R.hint = true; $('[data-zy]').classList.remove('hide'); rememberAnswer(pad.snapshot()); });
  on('[data-peek]', () => { pad.setGhost(!pad.ghost); });
  on('[data-undo]', () => pad.undo()); on('[data-clear]', () => pad.clear());
  on('[data-check]', checkPhase); on('[data-skip]', () => { R.skippedByUser = true; finalize({ skipped: true }); });
  // 「聽詞寫」才自動播字音；「看注音寫」不自動播，只留「聽一聽」按鈕
  if (solo) { stopAudio(); return; } // 自己練只按鈕播放，不和字音重疊。
  const seq = [];
  if (pendingLead && S.settings.auto_voice) seq.push(pendingLead);
  pendingLead = null;
  const g = guides();
  if (S.settings.auto_voice && R.attempt === 1 && g.writes < 3) { seq.push(ui(mode === 'audio' ? 'listen_write' : 'see_write')); g.writes++; store.save(); }
  if (S.settings.auto_voice && R.attempt === 1 && mode === 'audio') seq.push(w.audio);
  if (seq.length) playSeq(seq); else if (aud && !aud.paused) stopAudio();
}

function expectedList() { return R.w.chars.map(c => c.strokes); }
function checkPhase() {
  R.phase = 'check'; pad.enabled = false; pad.setOverlay(true); app.querySelector('.prompt')?.classList.add('hide');
  const w = R.w, counts = pad.countsPerCell(), exp = expectedList();
  R.counts = counts; R.short = counts.map((n, i) => exp[i] != null && n < exp[i] ? i : -1).filter(i => i >= 0);
  const fb = $('#fb');
  stopAudio();
  if (counts.some(n => n === 0)) {
    R.phase = 'write'; pad.enabled = true; pad.setOverlay(false); app.querySelector('.prompt')?.classList.remove('hide');
    pad.setFlags(new Set(counts.flatMap((n,i)=>n===0?[i]:[])));
    fb.innerHTML = '<div class="bubble" role="status">還有空白的格子，先把整個詞寫完；想不起來也可以先跳過。</div>';
    return;
  }
  $('.pad-actions').innerHTML = `<button class="btn" data-ov>${icon('eye')} 只看我的字</button><button class="btn" data-side>${icon('book')} 並排對照</button>`; $('.pad-actions').nextElementSibling.innerHTML = '';
  if (!$('#side')) $('.padwrap').insertAdjacentHTML('afterend', '<div id="side" class="side hide"></div>');
  fb.innerHTML = `<div class="bubble">藍綠色是標準字。你寫的，跟標準字一樣嗎？<br><span class="muted" style="font-size:18px">哪一格不一樣，可以點一下那一格。</span></div>
    <div class="row center" style="margin-top:10px"><button class="btn primary" data-same>${icon('check')} 一模一樣</button><button class="btn" data-diff>有一點不一樣</button></div>`;
  let ov = true;
  on('[data-ov]', e => { ov = !ov; pad.setOverlay(ov); e.currentTarget.innerHTML = ov ? `${icon('eye')} 只看我的字` : `${icon('eye')} 疊上標準字`; });
  on('[data-side]', e => {                       // 並排對照：不疊圖，標準字另外並排顯示
    const side = $('#side'); const show = side.classList.contains('hide');
    side.classList.toggle('hide', !show);
    if (show) { side.innerHTML = `<div class="muted" style="font-size:18px;margin-bottom:4px">標準字</div><div class="side-cells">${w.chars.map(c => `<div class="side-cell kai">${esc(c.ch)}</div>`).join('')}</div>`; pad.setOverlay(false); ov = false; }
    else { pad.setOverlay(true); ov = true; }
    e.currentTarget.innerHTML = show ? `${icon('book')} 疊圖對照` : `${icon('book')} 並排對照`;
    $('[data-ov]').innerHTML = ov ? `${icon('eye')} 只看我的字` : `${icon('eye')} 疊上標準字`;
  });
  pad.c.onclick = ev => { const r = pad.c.getBoundingClientRect(); const i = Math.max(0, Math.min(pad.n - 1, Math.floor((ev.clientX - r.left) / r.width * pad.n))); R.flagged.has(i) ? R.flagged.delete(i) : R.flagged.add(i); pad.setFlags(R.flagged); };
  if (S.current.type === 'solo') {
    fb.insertAdjacentHTML('beforeend', `<div class="center"><button class="btn small ghost" data-check-guide>${icon('speaker')} 聽怎麼對答案</button></div>`);
    on('[data-check-guide]', () => play(ui('self_check')));
  } else if (S.settings.auto_voice) { const g = guides(); if (g.checks < 1) { g.checks++; store.save(); playSeq([ui('check_hint'), ui('self_check')]); } else play(ui('self_check')); }
  on('[data-same]', () => {
    if (R.short.length && !R.overrideOk) {
      markShort();
      fb.innerHTML = `<div class="bubble" style="border-color:var(--coral)">橘色那一格，好像少了一筆。對照看看哪裡不一樣？</div>
       <div class="row center" style="margin-top:10px"><button class="btn primary" data-look>我再對照看看</button><button class="btn small ghost" data-ok>我看過了，真的一樣</button></div>`;
      if (S.settings.auto_voice) play(ui('stroke_hint'));
      on('[data-look]', () => { R.flagged = new Set(R.short); markShort(); checkPhaseUI(); });
      on('[data-ok]', () => { R.overrideOk = true; if (needsZoom(w) && !R.zoomDone) { R.pendingOverride = true; zoomCheck(w); return; } finalize({ correct: true, countOverride: true }); });
      return;
    }
    if (needsZoom(w) && !R.zoomDone) { zoomCheck(w); return; }
    finalize({ correct: true });
  });
  on('[data-diff]', () => finalize({ correct: false }));
}
/* 只標真正少筆的格：粗橘框＋「這一格少了約 N 筆」 */
function markShort() {
  const exp = expectedList(), notes = {};
  for (const i of R.short || []) notes[i] = `這一格少了約 ${exp[i] - R.counts[i]} 筆`;
  pad.setFlags(new Set([...(R.short || []), ...R.flagged]), notes);
}
/* 有易錯點的詞：按「一模一樣」前，先放大標準字，逐字問「你的字這裡有這一點嗎？」 */
function needsZoom(w) { return w.chars.some(c => c.tips && c.tips.length); }
function zoomCheck(w, k = 0) {
  const idx = w.chars.map((c, i) => (c.tips && c.tips.length) ? i : -1).filter(i => i >= 0);
  if (k >= idx.length) { R.zoomDone = true; finalize({ correct: true, countOverride: !!R.pendingOverride }); return; }
  const i = idx[k], ch = w.chars[i], tip = ch.tips[0];
  const dot = ch.tips.some(t => t.type === '漏點');
  const q = dot ? '你的字這裡有這一點嗎？' : '你的字這裡，和標準字一樣嗎？';
  const fb = $('#fb');
  // 從孩子的畫布裁出這一格，放大並排

  fb.innerHTML = `<div class="bubble" style="border-color:var(--coral)"><b>放大看看「${esc(ch.ch)}」</b><br>${esc(tip.desc)}</div>
    <div class="zoom-row"><div class="zoom-box"><div class="muted">標準字</div><canvas data-zc width="300" height="300"></canvas></div>
    <div class="zoom-box"><div class="muted">你寫的</div><canvas data-zu width="300" height="300"></canvas></div></div>
    <div class="bubble" style="font-size:26px;font-weight:700">${q}</div>
    <div class="row center"><button class="btn primary" data-zoom-yes>${dot ? '有' : '一樣'}</button><button class="btn" data-zn>${dot ? '沒有' : '不一樣'}</button></div>`;
  const zc = fb.querySelector('[data-zc]'), zu = fb.querySelector('[data-zu]');

  { const ctx = zc.getContext('2d'); ctx.fillStyle = '#fffdf6'; ctx.fillRect(0, 0, 300, 300); ctx.fillStyle = '#2f858a'; ctx.font = `250px ${KAI}`; ctx.textAlign = 'center'; ctx.fillText(ch.ch, 150, 150 + 90); }
  pad.drawInkCell(zu, i);
  fb.scrollIntoView({ block: 'nearest' });
  on('[data-zoom-yes]', () => zoomCheck(w, k + 1));
  on('[data-zn]', () => { R.flagged.add(i); R.zoomMissed = tip; finalize({ correct: false }); });
}
function checkPhaseUI() {      // 再對照一次：回到比對畫面（保留標記）
  const fb = $('#fb');
  fb.innerHTML = `<div class="bubble">對照看看，點一下不一樣的格子。</div><div class="row center" style="margin-top:10px"><button class="btn primary" data-diff>有一點不一樣</button><button class="btn small ghost" data-same2>還是一樣</button></div>`;
  on('[data-diff]', () => finalize({ correct: false })); on('[data-same2]', () => { R.overrideOk = true; if (needsZoom(R.w) && !R.zoomDone) { R.pendingOverride = true; zoomCheck(R.w); return; } finalize({ correct: true, countOverride: true }); });
}

function errorInfo(skipped) {
  const w = R.w, counts = R.counts || [], exp = expectedList();
  const cells = w.chars.map((c, i) => ({ char: c.ch, expected_strokes: exp[i], written_strokes: counts[i] ?? null, flag: R.flagged.has(i) || R.short?.includes(i) || false, short: R.short?.includes(i) || false }));
  if (skipped) return { error_type: '想不起來', error_detail: { component: null, stroke_index: null, expected_strokes: exp.reduce((a, b) => a + (b || 0), 0), written_strokes: 0, self_check: '跳過', cells } };
  const shortCells = cells.filter(c => c.short);
  let type = '字形不同（自評）', comp = null;
  if (R.zoomMissed) { type = R.zoomMissed.type + '（自評）'; comp = R.zoomMissed.target; }
  else if (shortCells.length) type = '估計筆畫數較少（自評）';
  return { error_type: type, error_detail: { component: comp, stroke_index: null, expected_strokes: exp.reduce((a, b) => a + (b || 0), 0), written_strokes: counts.reduce((a, b) => a + b, 0), self_check: '不一樣', cells } };
}

function finalize({ correct = false, skipped = false, countOverride = false }) {
  if (R.done) return; R.done = true;
  const c = S.current, w = R.w, st = S.words[w.id], d = today(), placement = c.type === 'placement';
  const attempt = R.attempt, t_spent = Math.max(1, Math.round((nowMs() - R.t0) / 1000));
  let box_before = st.seen ? st.box : null, box_after = box_before, e = {};
  if (!correct) e = errorInfo(skipped);
  else e = { error_type: null, error_detail: R.counts ? { component: null, stroke_index: null, expected_strokes: expectedList().reduce((a, b) => a + (b || 0), 0), written_strokes: R.counts.reduce((a, b) => a + b, 0), self_check: '一樣', count_override: countOverride || undefined, cells: w.chars.map((ch, i) => ({ char: ch.ch, expected_strokes: expectedList()[i], written_strokes: R.counts[i], flag: false })) } : null };
  if (attempt === 1) {
    const practiceOnly = c.type === 'solo' || c.type === 'extra' || (c.type === 'bonus' && st.last_answered === d);
    if (practiceOnly) { st.hw_total++; if (correct) st.hw_correct++; }
    else {
      const r = applyResult(st, correct, d, { kind: placement ? 'placement' : 'review', helped: R.hint, examDate: S.settings.exam_mode ? S.settings.exam_date : null });
      box_before = r.box_before; box_after = r.box_after;
      if (r.counted) st.last_wrong = !correct;
    }
    if (!correct) st.errors.push(e.error_type);
  }
  const seq = ++c.seq, mode = R.item.mode;
  S.event_log.push({
    session_id: c.session_id, word_id: w.id, seq, timestamp: isoTaipei(), segment: placement ? 'placement' : (R.item.study ? 'new' : 'review'),
    activity: placement ? 'placement' : (mode === 'audio' ? 'juanci_write' : 'write_from_zhuyin'), prompt_mode: mode,
    lesson: w.lesson, target: w.word, target_type: 'word', prompt: mode === 'audio' ? '聽詞語音' : w.zhuyin,
    result: skipped ? 'skipped' : (correct ? 'correct' : 'wrong'), error_type: e.error_type, error_detail: e.error_detail, child_text: null,
    attempt, time_spent_sec: t_spent, box_before: attempt === 1 ? box_before : st.box, box_after: attempt === 1 ? box_after : st.box, hint_used: R.hint || undefined,
  });
  if (attempt === 1) {
    const flaggedCells = (e.error_detail?.cells || []).map((cl, i) => ({ cl, i })).filter(x => x.cl.flag);
    const wrongCells = !correct ? (skipped ? w.chars.map((_, i) => i) : (flaggedCells.length ? flaggedCells.map(x => x.i) : w.chars.map((_, i) => i))) : [];
    recordChars(w, correct, skipped ? '想不起來' : (e.error_type || '字形不同（自評）'), wrongCells, mode, c.session_id, attempt);
  }
  if (correct) S.pet.energy += attempt === 1 ? 2 : 1;
  c.active_ms += Math.max(0, nowMs() - R.t0);
  const result = {correct, skipped, attempt, placement};
  pad && (pad.enabled = false); rememberAnswer(null, result);
  feedback(result);
}

function feedback({ correct, skipped, attempt, placement }, {silent = false} = {}) {
  stopAudio();
  const voiced = S.current.type !== 'solo' && S.settings.auto_voice && !silent;
  const w = R.w;
  const nextBtn = `<button class="btn primary" data-next>${icon('next')} 下一個</button>`;
  const fb = $('#fb') || (() => { app.insertAdjacentHTML('beforeend', '<div class="feedback" id="fb"></div>'); return $('#fb'); })();
  const pa = app.querySelectorAll('.pad-actions'); pa.forEach(x => x.innerHTML = ''); app.querySelector('.prompt')?.classList.add('hide');
  const goNext = () => { S.current.idx++; delete S.current.resume; store.save(true); nextItem(); };
  if (correct) {
    const ch = cheerFor(attempt);
    if (voiced) play(ui(ch.audio));
    fb.innerHTML = `<div style="position:relative"><div class="cheer pop">${ch.text}</div>${sparkles(6)}${petFace(90)}</div>${nextBtn}`;
    on('[data-next]', goNext); return;
  }
  // 不正確：不用紅叉；顯示標準字＋易錯點
  const flaggedCells = R.w.chars.map((c, i) => ({ c, i })).filter(({ i }) => R.flagged.has(i) || R.short?.includes(i));
  const tips = flaggedCells.flatMap(({ c }) => c.tips.map(t => `「${c.ch}」${t.desc}`));
  const allTips = [...new Set(tips.length ? tips : R.w.chars.flatMap(c => c.tips.map(t => `「${c.ch}」${t.desc}`)))];
  const std = `<div style="font-size:34px"><span class="kai" style="font-size:64px">${esc(w.word)}</span>　<span class="zy zhuyin-big" style="font-size:34px">${esc(w.zhuyin)}</span></div>`;
  if (skipped || placement || attempt === 2) {
    if (voiced) { if (skipped && R.skippedByUser) playSeq([ui('skip_ok'), ui(attempt === 2 ? 'retry2' : 'retry')]); else play(ui(attempt === 2 ? 'retry2' : 'retry')); }
    const msg = placement ? `${esc(S.profile.pet_name)}把這個詞收進「待收服」，我們之後再一起練習。` : (attempt === 2 ? '看了又寫了一次，很棒！我們之後還會再見面。' : '沒關係，我們之後再練習。');
    fb.innerHTML = `<div class="bubble">${msg}</div>${std}${allTips.slice(0, 2).map(t => `<div class="tip">${esc(t)}</div>`).join('')}<div class="row center" style="margin-top:10px"><button class="btn teal" data-p>${icon('speaker')} 聽一聽</button>${nextBtn}</div>`;
    on('[data-p]', () => play(w.audio)); on('[data-next]', goNext); return;
  }
  if (voiced) play(ui('retry'));
  fb.innerHTML = `<div class="bubble">差一點點，我們再看一次。</div>${std}${allTips.slice(0, 2).map(t => `<div class="tip">${esc(t)}</div>`).join('')}
    <div class="row center" style="margin-top:10px"><button class="btn teal" data-p>${icon('speaker')} 聽一聽</button><button class="btn primary" data-again>${icon('pencil')} 再寫一次</button></div>`;
  on('[data-p]', () => play(w.audio));
  on('[data-again]', () => { R = { ...R, attempt: 2, t0: nowMs(), phase: 'write', done: false, flagged: new Set(), counts: null, short: null, overrideOk: false, zoomDone: false, pendingOverride: false, zoomMissed: null }; rememberAnswer(null); writeScreen(); });
}

/** 以「字」為單位的錯誤索引（家長查詢用）。和詞的盒子分開；生字模式的紀錄之後放在 S.chars。 */
function recordChars(w, correct, errType, wrongIdx, mode, sid, attempt) {
  S.char_index ||= {};
  w.chars.forEach((ch, i) => {
    const e = S.char_index[ch.ch] ||= { char: ch.ch, attempts: 0, correct: 0, wrong: 0, errors: {}, words: [], lessons: [] };
    e.attempts++;
    if (!e.lessons.includes(w.lesson)) e.lessons.push(w.lesson);
    if (!e.words.some(x => x.word === w.word)) e.words.push({ word: w.word, lesson: w.lesson, index: i });
    if (correct) { e.correct++; return; }
    if (!wrongIdx.includes(i)) return;                         // 該字所在的格沒有被標出問題，不算這個字錯
    e.wrong++; e.errors[errType] = (e.errors[errType] || 0) + 1;
    e.last = { date: today(), word: w.word, error_type: errType, mode };
  });
}

/* ---------- 結束一個練習 ---------- */
function endSession() {
  const c = S.current, s = S.sessions.find(x => x.session_id === c.session_id), d = today();
  s.ended_at = isoTaipei(); s.duration_sec = Math.max(1, Math.round(c.active_ms / 1000));
  if (c.type === 'placement') { S.hunt.pos += S.hunt.batch || c.queue.length; if (S.hunt.pos >= S.hunt.order.length) S.hunt.done = true; }
  if (c.type !== 'solo' && c.type !== 'extra' && c.type !== 'bonus') {
    if (S.streak.last_date !== d) { S.streak.current = S.streak.last_date === addDays(d, -1) ? S.streak.current + 1 : 1; S.streak.best = Math.max(S.streak.best, S.streak.current); S.streak.last_date = d; }
  }
  S.pet.energy += 3; if (c.type === 'bonus') S.pet.energy += 3;   // 加碼挑戰：阿嘟多得能量
  const sid = c.session_id; S.current = null; store.save(true);
  const items = S.event_log.filter(e => e.session_id === sid && e.attempt === 1);
  const good = items.filter(i => i.result === 'correct').length;
  const gold = W.filter(w => boxState(w.id) === 'gold').length, todo = W.filter(w => boxState(w.id) === 'todo').length;
  if (c.type !== 'solo' && S.settings.auto_voice) play(ui(c.type === 'placement' ? 'hunt_done' : 'session_done'));
  app.innerHTML = `<div class="center card" style="margin:auto;position:relative;max-width:760px">${sparkles(8)}
    <img src="img/hero_happy.jpg" alt="" style="width:240px;border-radius:30px;border:3px solid var(--line)" class="pop">
    <h1 style="font-size:40px">${c.type === 'placement' ? '尋寶完成了！' : c.type === 'solo' ? '自己練完成了！' : '今天的練習完成了！'}</h1>
    ${c.type === 'placement' ? `<p style="font-size:24px">這次尋寶寫對了 <b>${good}</b> 個詞。<br>寶箱裡現在有 <b>${gold}</b> 個已收服的詞。</p>` : `<p style="font-size:24px">今天寫對了 <b>${good}</b> 個詞，${esc(S.profile.pet_name)}得到了能量。</p>`}
    ${c.type === 'placement' && !S.hunt.done ? `<p class="muted">還有 ${S.hunt.order.length - S.hunt.pos} 個詞沒有尋寶，下次再繼續。</p>` : ''}
    ${bonusOffer()}
    <div class="row center"><button class="btn primary" data-rep>${icon('book')} 把今天的紀錄給爸爸媽媽看</button><button class="btn" data-home>${icon('home')} 回首頁</button></div></div>`;
  on('[data-rep]', () => reportView(sid, home)); on('[data-home]', home);
  on('[data-bonus]', startBonus);
}

/* ---------- 12/14 加碼挑戰（自願；跳過不顯示任何負面訊息） ---------- */
function bonusLeft() {
  const t = today(), ids = W.map(w => w.id);
  const answered = new Set(Object.entries(S.words).filter(([, w]) => w.last_answered === t).map(([id]) => id));
  const fixed = fixedFor(t);
  if (!fixed) return [];                       // 今天的必做還沒開始
  const pick = planSession(ids, S.words, t, S.settings, { answeredToday: answered, allowUnseen: S.hunt.done, fixedRequired: fixed });
  if (!pick.guaranteeDay) return [];
  // 必做還沒做完就不提供加碼
  if (pick.review.length + pick.learn.length) return [];
  return pick.bonus || [];
}
function bonusOffer() {
  const n = bonusLeft().length;
  return n ? `<div class="row center" style="margin-bottom:10px"><button class="btn teal" data-bonus>${icon('chest')} 加碼挑戰（還有 ${n} 個詞）</button></div>` : '';
}
function startBonus() {
  const ids = bonusLeft();
  if (ids.length) startSession('bonus', ids.map(id => ({ id, study: !S.words[id].seen })));
}

/* ---------- 報告 ---------- */
function reportView(sid, back) {
  const r = makeSessionReport(S, sid, W), txt = makeText(r), day = ymdCompact(r.session.date);
  app.innerHTML = `<div class="topbar"><button class="btn small" data-back>${icon('back')} 回去</button><h2 class="grow">給爸爸媽媽的紀錄</h2></div>
    <pre class="report" id="rt">${esc(txt)}</pre>
    <div class="row" style="margin-top:12px"><button class="btn small" data-copy>${icon('copy')} 複製文字</button><button class="btn small" data-txt>${icon('download')} 下載 .txt</button><button class="btn small" data-json>${icon('download')} 下載 .json</button><button class="btn small ghost" data-share>分享／存到檔案</button></div>`;
  on('[data-back]', back);
  on('[data-copy]', async () => { try { await navigator.clipboard.writeText(txt); toast('已複製'); } catch (e) { const rg = document.createRange(); rg.selectNodeContents($('#rt')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(rg); toast('請按「拷貝」'); } });
  const n = sid.split('-').pop();
  on('[data-txt]', () => download(`guoyu_report_${day}_session${n > 1 ? n : ''}.txt`, txt, 'text/plain'));
  on('[data-json]', () => download(`guoyu_report_${day}_session${n > 1 ? n : ''}.json`, JSON.stringify(r, null, 2)));
  on('[data-share]', () => share(`guoyu_report_${day}_session${n > 1 ? n : ''}.json`, JSON.stringify(r, null, 2), 'application/json'));
}
function weekReportView(back) {
  const r = makeWeekReport(S, today(), W), txt = makeText(r), day = ymdCompact(r.week.end);
  app.innerHTML = `<div class="topbar"><button class="btn small" data-back>${icon('back')} 回去</button><h2 class="grow">本週紀錄</h2></div><pre class="report">${esc(txt)}</pre>
    <div class="row" style="margin-top:12px"><button class="btn small" data-txt>${icon('download')} 下載 .txt</button><button class="btn small" data-json>${icon('download')} 下載 .json</button></div>`;
  on('[data-back]', back); on('[data-txt]', () => download(`guoyu_report_${day}_week.txt`, txt, 'text/plain')); on('[data-json]', () => download(`guoyu_report_${day}_week.json`, JSON.stringify(r, null, 2)));
}

/* ---------- 以字查詢（家長） ---------- */
function charIndexView(back) {
  const all = Object.values(S.char_index || {}).sort((a, b) => b.wrong - a.wrong || b.attempts - a.attempts);
  const row = c => `<tr><td class="kai" style="font-size:30px">${esc(c.char)}</td><td>${c.words.map(x => `${esc(x.word)}（第${x.lesson}課）`).join('、')}</td><td>${c.attempts}</td><td>${c.wrong}</td><td>${Object.entries(c.errors).map(([k, v]) => `${esc(k)}×${v}`).join('、') || '—'}</td><td>${c.last ? `${c.last.date} ${esc(c.last.word)}` : '—'}</td></tr>`;
  app.innerHTML = `<div class="topbar"><button class="btn small" data-back>${icon('back')} 回去</button><h2 class="grow">以字查詢（圈詞裡的字）</h2></div>
   <p class="muted">圈詞是以「詞」記錄複習；這裡把每一格的字另外累計，方便找出詞裡哪一個字常寫不好。${Object.keys(S.chars || {}).length ? '' : '生字模式（以字複習）還沒有開始。'}</p>
   ${all.length ? `<table class="t"><tr><th>字</th><th>出現在</th><th>出現次數</th><th>有問題次數</th><th>類型</th><th>最近</th></tr>${all.map(row).join('')}</table>` : '<p class="muted">還沒有紀錄。</p>'}`;
  on('[data-back]', back);
}

/* ---------- 家長區 ---------- */
async function sha(pin, salt) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
function pinPad(title, sub, onDone) {
  let v = '';
  const m = modal(`<div class="center"><h2>${esc(title)}</h2><div class="muted">${esc(sub)}</div><div class="dots" data-d></div><div class="keypad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button class="btn" data-n="${n}">${n}</button>`).join('')}<button class="btn ghost" data-c>取消</button><button class="btn" data-n="0">0</button><button class="btn ghost" data-b>刪</button></div></div>`);
  const upd = () => { m.querySelector('[data-d]').textContent = '●'.repeat(v.length) + '○'.repeat(4 - v.length); }; upd();
  m.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { if (v.length < 4) { v += b.dataset.n; upd(); if (v.length === 4) { const x = v; m.close(); onDone(x); } } });
  m.querySelector('[data-b]').onclick = () => { v = v.slice(0, -1); upd(); }; m.querySelector('[data-c]').onclick = () => m.close();
}
function parentGate() {
  const s = S.settings;
  if (!s.pin_hash) { pinPad('設定家長 PIN', '請家長輸入 4 位數（只存在這台裝置）', p1 => pinPad('再輸入一次', '確認 PIN', async p2 => { if (p1 !== p2) { toast('兩次不一樣，請再試一次'); return; } s.pin_salt = crypto.randomUUID(); s.pin_hash = await sha(p1, s.pin_salt); store.save(true); parentHome(); })); return; }
  pinPad('家長區', '請輸入 PIN', async p => { if (await sha(p, s.pin_salt) === s.pin_hash) parentHome(); else toast('PIN 不對'); });
}
async function parentHome() {
  const persisted = await store.persisted();
  const sess = S.sessions.filter(s => s.ended_at).slice().reverse().slice(0, 12);
  const exportAge = S.last_export ? `上次備份：${S.last_export.slice(0, 16).replace('T', ' ')}` : '還沒有備份過';
  app.innerHTML = `<div class="topbar"><button class="btn small" data-back>${icon('back')} 回首頁</button><h2 class="grow">家長區</h2></div>
   <div class="card"><h3>練習紀錄</h3>${sess.length ? `<table class="t"><tr><th>日期</th><th>類型</th><th>題數</th><th></th></tr>${sess.map(s => `<tr><td>${s.date}（${weekdayZh(s.date)}）</td><td>${{ weekday: '每日', placement: '尋寶', extra: '加練', solo: '自己練', bonus: '加碼挑戰', exam: '考前複習' }[s.session_type] || s.session_type}</td><td>${S.event_log.filter(e => e.session_id === s.session_id && e.attempt === 1).length}</td><td><button class="btn small" data-rep="${s.session_id}">看報告</button></td></tr>`).join('')}</table>` : '<p class="muted">還沒有練習紀錄。</p>'}
     <div class="row"><button class="btn small" data-week>本週報告</button><button class="btn small" data-chars>${icon('book')} 以字查詢</button></div></div>
   <div class="card" style="margin-top:12px"><h3>延伸查詢</h3><p class="muted" style="font-size:16px">給家長使用的外部網站連結，會開新分頁。</p>
     <a class="btn small" href="https://stroke-order.learningweb.moe.edu.tw/" target="_blank" rel="noopener noreferrer">到教育部筆順網查詢</a></div>
   <div class="card" style="margin-top:12px"><h3>備份與還原（進度只存在這台 iPad）</h3><p class="muted">${exportAge}。瀏覽器可能在長期不用時清除資料，請定期備份；備份檔不會上傳到任何地方。<br>儲存狀態：${persisted ? '已要求持久儲存' : '一般儲存（可能被系統清除）'}</p>
     <div class="row"><button class="btn small primary" data-export>${icon('download')} 匯出進度</button><button class="btn small" data-share>分享／存到「檔案」</button><label class="btn small">${icon('upload')} 匯入進度<input type="file" accept="application/json,.json" data-import hidden></label><button class="btn small ghost" data-persist>要求持久儲存</button></div></div>
   <div class="card" style="margin-top:12px"><h3>設定</h3>
     <label class="f">主角名字（只存在這台裝置）<input type="text" data-hero value="${esc(S.profile.hero_name)}" maxlength="8"></label>
     <label class="f">寵物名字<input type="text" data-pet value="${esc(S.profile.pet_name)}" maxlength="8"></label>
     <label class="f">報告上的稱呼（可留白，建議不要寫真實姓名）<input type="text" data-nick value="${esc(S.profile.child_nickname)}" maxlength="10"></label>
     <label class="f">小考日期<input type="date" data-exam value="${esc(S.settings.exam_date || '')}"></label>
     <label class="f">考前複習開始日<input type="date" data-examfrom value="${esc(S.settings.exam_from || '')}"></label>
     <label class="f"><span><input type="checkbox" data-examon ${S.settings.exam_mode ? 'checked' : ''}> 考前模式：優先複習弱詞，必做題數有上限</span></label>
     <label class="f"><span><input type="checkbox" data-auto ${S.settings.auto_voice ? 'checked' : ''}> 進入畫面自動播放語音</span></label>
     <div class="row"><button class="btn small primary" data-savecfg>儲存設定</button><button class="btn small ghost" data-setpin>更換 PIN</button></div></div>
   <div class="card" style="margin-top:12px"><h3>關於</h3><p class="muted" style="font-size:16px">版本 ${VERSION}。沒有廣告、沒有追蹤、不收集孩子的姓名、照片或聲音；進度只存在這台裝置，只有你按「匯出」才會產生檔案。<br>
     注音、詞語：教育部《國語辭典簡編本》。字形：數位發展部「全字庫 CNS11643」正楷體（政府資料開放授權條款／OFL-1.1）。筆畫數：全字庫。語音：預先產生的 zh-TW 神經網路語音（Microsoft 曉臻）。插圖：AI 生成的原創角色。</p>
     <div class="row" style="margin-top:8px"><button class="btn small" data-restore>還原上一次的備份</button><button class="btn small ghost" data-reset>清除全部進度</button></div></div>`;
  on('[data-back]', home);
  app.querySelectorAll('[data-rep]').forEach(b => b.onclick = () => reportView(b.dataset.rep, parentHome));
  on('[data-week]', () => weekReportView(parentHome));
  on('[data-chars]', () => charIndexView(parentHome));
  // 匯出保留答題與續練位置，但不包含孩子尚未送出的手寫筆跡。
  const exportText = () => {
    const current = S.current?.resume ? {...S.current, resume: {...S.current.resume, ink:null}} : S.current;
    return JSON.stringify({ export_version: 1, app: 'guoyu-juanci', exported_at: isoTaipei(), state: {...S,current} }, null, 1);
  };
  const fname = () => `guoyu_progress_${ymdCompact(today())}.json`;
  on('[data-export]', () => { download(fname(), exportText()); S.last_export = isoTaipei(); store.save(true); setTimeout(parentHome, 300); });
  on('[data-share]', async () => { if (await share(fname(), exportText(), 'application/json')) { S.last_export = isoTaipei(); store.save(true); } else toast('這台裝置不支援分享，請改按「匯出進度」'); });
  on('[data-persist]', async () => { toast((await store.requestPersist()) ? '已要求持久儲存' : '瀏覽器沒有答應（加到主畫面後通常比較不會被清除）'); });
  $('[data-import]').onchange = ev => importFile(ev.target.files[0]);
  on('[data-savecfg]', () => { S.profile.hero_name = $('[data-hero]').value.trim() || '小蕓'; S.profile.pet_name = $('[data-pet]').value.trim() || store.DEFAULT_PET_NAME; S.profile.child_nickname = $('[data-nick]').value.trim(); const cfg = {exam_date: $('[data-exam]').value || null, exam_from: $('[data-examfrom]').value || null, exam_mode: $('[data-examon]').checked};
    if (Object.keys(cfg).some(k => S.settings[k] !== cfg[k])) delete S.exam_required;
    Object.assign(S.settings,cfg); S.settings.auto_voice = $('[data-auto]').checked; store.save(true); toast('已儲存'); });
  on('[data-setpin]', () => { S.settings.pin_hash = null; store.save(true); parentGate(); });
  on('[data-restore]', () => restoreFlow(parentHome));
  on('[data-reset]', () => { const m = modal(`<div class="center"><h3>清除全部進度？</h3><p>會先把目前資料放進一份「還原備份」，但建議先匯出。</p><div class="row center"><button class="btn" data-no>不要</button><button class="btn primary" data-yes>清除</button></div></div>`); m.querySelector('[data-no]').onclick = () => m.close(); m.querySelector('[data-yes]').onclick = async () => { m.close(); S = await store.resetAll(W); home(); }; });
}
/** 匯入前檢查備份內容，避免壞資料讓程式開不起來。回傳錯誤說明，沒問題回傳 null。 */
function validateImport(st) {
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  for (const [id, w] of Object.entries(st.words)) {
    if (!isObj(w)) return `詞語紀錄 ${id} 的格式不對`;
    if (w.box != null && (!Number.isInteger(w.box) || w.box < 0 || w.box > 5)) return `詞語紀錄 ${id} 的盒子資料不對`;
  }
  for (const k of ['sessions', 'event_log']) if (st[k] != null && !Array.isArray(st[k])) return `${k} 的格式不對`;
  if (Array.isArray(st.event_log) && st.event_log.some(e => !isObj(e))) return '作答紀錄裡有壞掉的資料';
  if (Array.isArray(st.sessions) && st.sessions.some(e => !isObj(e))) return '練習紀錄裡有壞掉的資料';
  for (const k of ['settings', 'profile', 'pet', 'streak', 'chars', 'char_index', 'counters']) if (st[k] != null && !isObj(st[k])) return `${k} 的格式不對`;
  if (st.hunt != null && !isObj(st.hunt)) return '尋寶紀錄的格式不對';
  if (st.current != null) {
    const c = st.current;
    if (!isObj(c) || !Array.isArray(c.queue) || !Number.isInteger(c.idx) || c.idx < 0 || c.idx > c.queue.length
        || c.queue.some(q => !isObj(q) || !byId[q.id] || !['audio','zhuyin'].includes(q.mode))
        || !st.sessions?.some(x => x.session_id === c.session_id)) return '進行中的練習資料不對';
  }
  return null;
}
async function restoreFlow(after) {
  const b = await store.getBackup();
  if (!b) { toast('沒有可以還原的備份'); return; }
  const m = modal(`<div class="center"><h3>還原上一次的備份？</h3><p>備份時間：${esc((b.at || '').slice(0, 16).replace('T', ' '))}<br>會回到匯入或清除之前的進度。</p><div class="row center"><button class="btn" data-no>取消</button><button class="btn primary" data-yes>還原</button></div></div>`);
  m.querySelector('[data-no]').onclick = () => m.close();
  m.querySelector('[data-yes]').onclick = async () => { m.close(); const r = await store.restoreBackup(W); if (r) { S = r; toast('已還原'); } after(); };
}
async function importFile(f) {
  if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    if (!j || typeof j !== 'object' || j.app !== 'guoyu-juanci' || !store.rawIsValid(j.state)) throw new Error('不是這個程式的備份檔');
    const problem = validateImport(j.state); if (problem) throw new Error(problem);
    const st = j.state, m = modal(`<div class="center"><h3>要匯入這份進度嗎？</h3><table class="t" style="max-width:420px;margin:auto"><tr><td>檔案日期</td><td>${esc((typeof j.exported_at === 'string' ? j.exported_at : '?').slice(0, 16).replace('T', ' '))}</td></tr><tr><td>詞數（已練習）</td><td>${Object.values(st.words).filter(w => w.seen).length}</td></tr><tr><td>紀錄筆數</td><td>${(st.event_log || []).length}</td></tr></table>
      <p class="muted">匯入前會先把目前的資料另存一份還原備份。</p><div class="row center"><button class="btn" data-no>取消</button><button class="btn primary" data-yes>匯入</button></div></div>`);
    m.querySelector('[data-no]').onclick = () => m.close();
    m.querySelector('[data-yes]').onclick = async () => { m.close(); S = await store.replaceState(st, W); toast('匯入完成'); home(); };
  } catch (e) { toast('這個檔案不能匯入：' + (e instanceof SyntaxError ? '不是正確的 JSON 檔' : e.message) + '。目前的進度沒有改變。'); }
}

/* ---------- 開機失敗：資料壞掉時給還原／重設 ---------- */
async function recoveryScreen(err) {
  console.warn('load failed', err);
  const b = await store.getBackup().catch(() => null);
  app.innerHTML = `<div class="center card" style="margin:auto;max-width:640px"><h2>進度資料讀取時出了問題</h2>
    <p>可以還原上一次的備份，或重新開始。已經匯出過的備份檔也可以之後從家長區匯入。</p>
    <div class="row center">${b ? `<button class="btn primary" data-rb>還原上一次的備份（${esc((b.at || '').slice(0, 16).replace('T', ' '))}）</button>` : ''}<button class="btn" data-rs>重新開始（清除這台裝置上的進度）</button></div></div>`;
  on('[data-rb]', async () => { S = await store.restoreBackup(W); if (!S) S = await store.resetAll(W); home(); });
  on('[data-rs]', async () => {
    try { localStorage.removeItem('classwords_public_g4_v1'); } catch (e) { /* ignore */ }
    S = store.freshState(W); await store.save(true); home();
  });
}

/* ---------- 啟動 ---------- */
async function boot() {
  let data;
  try {
    const response = await fetch('data/words.json');
    if (!response.ok) throw Error('題庫未載入');
    data = await response.json();
  } catch {
    app.innerHTML = '<div class="center card" style="margin:auto"><h2>暫時讀不到題庫</h2><p>第一次開啟需要網路。連上網路後再試，既有進度不會被清除。</p><button class="btn primary" data-reload>重新載入</button></div>';
    on('[data-reload]', () => location.reload()); return;
  }
  W = data.words; byId = Object.fromEntries(W.map(w => [w.id, w]));
  try { S = await store.load(W); } catch (e) { return recoveryScreen(e); }
  try { await document.fonts.load('40px TWKai', W.map(w => w.word).join('')); } catch (e) { /* 字型載入失敗時退回系統楷體 */ }
  if (S.settings.reduce_motion) document.body.classList.add('reduce');
  window.__app = { get state() { return S; }, get pad() { return pad; }, get R() { return R; }, words: W, home, startHunt, startDaily, store, setNow: ms => { window.__fakeNow = ms; } };   // 測試用
  home();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => { });
  window.addEventListener('online', () => { if ($('.home')) home(); }); window.addEventListener('offline', () => { if ($('.home')) home(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) store.save(true); });
}
boot();

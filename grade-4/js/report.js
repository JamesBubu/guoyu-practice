// 家長報告（對應 spec 第 15 章）：JSON（schema 1.0）＋文字版。全部由 event_log 產生。
import { isoTaipei, weekdayZh, hhmm, addDays } from './util.js';
import { boxCounts } from './leitner.js';

const SESSION_LABEL = { weekday: '平日任務', placement: '尋寶測驗', extra: '加練', solo: '自己練', bonus: '加碼挑戰', weekend: '週末小考', exam: '考前複習' };
const MODE_LABEL = { audio: '聽詞寫', zhuyin: '看注音寫' };
const ACT_LABEL = { juanci_write: '聽詞寫整個詞', write_from_zhuyin: '看注音寫整個詞', placement: '尋寶（聽詞寫）', placement_zhuyin: '尋寶（看注音寫）' };

export function sessionItems(state, sid) { return state.event_log.filter(e => e.session_id === sid); }


/** 以「字」索引：從報告的題目（每題第一次作答）推算，每個字出現在哪個詞、第幾格、錯了幾次。 */
export function charIndexOf(items, words) {
  const idx = {};
  const byId = Object.fromEntries(words.map(w => [w.id, w]));
  for (const it of items) {
    if (it.attempt && it.attempt !== 1) continue;
    if (!['correct', 'wrong', 'skipped'].includes(it.result)) continue;
    const w = byId[it.word_id] || words.find(x => x.word === it.target); if (!w) continue;
    const cells = it.error_detail?.cells || [];
    const flagged = cells.map((c, i) => c.flag ? i : -1).filter(i => i >= 0);
    const wrong = it.result === 'correct' ? [] : (it.result === 'skipped' || !flagged.length ? w.chars.map((_, i) => i) : flagged);
    w.chars.forEach((ch, i) => {
      const e = idx[ch.ch] ||= { char: ch.ch, attempts: 0, correct: 0, wrong: 0, errors: {}, words: [] };
      e.attempts++;
      if (!e.words.some(x => x.word === w.word)) e.words.push({ word: w.word, lesson: w.lesson, index: i });
      if (it.result === 'correct') e.correct++;
      else if (wrong.includes(i)) { e.wrong++; const t = it.result === 'skipped' ? '想不起來' : (it.error_type || '字形不同（自評）'); e.errors[t] = (e.errors[t] || 0) + 1; }
    });
  }
  return Object.values(idx).sort((a, b) => b.wrong - a.wrong || a.char.localeCompare(b.char, 'zh-Hant'));
}
function modeCounts(items) { const c = { zhuyin: { total: 0, correct: 0 }, audio: { total: 0, correct: 0 } };
  for (const i of items) { if (i.attempt && i.attempt !== 1) continue; if (!['correct', 'wrong', 'skipped'].includes(i.result)) continue; const k = i.prompt_mode || (i.activity === 'write_from_zhuyin' ? 'zhuyin' : 'audio'); if (!c[k]) continue; c[k].total++; if (i.result === 'correct') c[k].correct++; }
  return c; }

export function makeSessionReport(state, sid, words) {
  const s = state.sessions.find(x => x.session_id === sid); if (!s) return null;
  const items = sessionItems(state, sid).map(e => { const { session_id, word_id, ...rest } = e; return rest; });
  const wordIds = words.map(w => w.id);
  const per = items.filter(i => i.activity !== 'study');
  const scored = per.filter(i => i.result === 'correct' || i.result === 'wrong' || i.result === 'skipped');
  const correct = scored.filter(i => i.result === 'correct').length;
  const hw = scored, hwc = correct;
  const errCounts = {};
  for (const i of per) if (i.result !== 'correct' && i.error_type) errCounts[i.error_type] = (errCounts[i.error_type] || 0) + 1;
  const newWords = [...new Set(items.filter(i => i.box_before === null && i.segment !== 'placement').map(i => i.target))];
  const masteredToday = [...new Set(items.filter(i => i.box_after === 5 && i.box_before !== 5).map(i => i.target))];
  const segs = {};
  for (const i of items) { const g = segs[i.segment] ||= { segment: i.segment, done_items: 0, duration_sec: 0 }; g.done_items++; g.duration_sec += i.time_spent_sec || 0; }
  const bc = boxCounts(wordIds, state.words);
  return {
    schema_version: '1.1', report_type: 'session', unit: 'word', child: state.profile.child_nickname || state.profile.hero_name || '小蕓',
    generated_at: isoTaipei(),
    session: {
      session_id: s.session_id, date: s.date, session_type: s.session_type, started_at: s.started_at, ended_at: s.ended_at || null,
      duration_sec: s.duration_sec ?? (s.ended_at ? Math.max(0, Math.round((Date.parse(s.ended_at) - Date.parse(s.started_at)) / 1000)) : null),
      segments: Object.values(segs),
    },
    items,
    summary: {
      items_total: scored.length, items_correct: correct, accuracy: scored.length ? Math.round(correct / scored.length * 100) / 100 : null,
      handwriting_total: hw.length, handwriting_correct: hwc, error_type_counts: errCounts,
      new_chars: [], new_words: newWords, mastered_today: masteredToday,
      pending_words: [], sentences: [], reading: null, streak_days: state.streak.current,
      modes: modeCounts(items),
    },
    char_index_session: charIndexOf(sessionItems(state, sid), words),
    char_index_all: Object.values(state.char_index || {}).sort((a, b) => b.wrong - a.wrong),
    char_mode: { unit: 'char', chars: state.chars || {} },
    state_snapshot: {
      boxes: bc,
      per_word: words.filter(w => state.words[w.id].seen).map(w => ({ word: w.word, box: state.words[w.id].box, next_due: state.words[w.id].next_due, errors: state.words[w.id].errors.slice(-5) })),
    },
  };
}

export function makeWeekReport(state, endDate, words) {
  const start = addDays(endDate, -6);
  const sess = state.sessions.filter(s => s.date >= start && s.date <= endDate);
  const sids = new Set(sess.map(s => s.session_id));
  const items = state.event_log.filter(e => sids.has(e.session_id)).map(e => { const { session_id, word_id, ...r } = e; return { session_id, ...r }; });
  const scored = items.filter(i => ['correct', 'wrong', 'skipped'].includes(i.result));
  const errCounts = {};
  for (const i of scored) if (i.result !== 'correct' && i.error_type) errCounts[i.error_type] = (errCounts[i.error_type] || 0) + 1;
  const days = {};
  for (const s of sess) { const d = days[s.date] ||= { date: s.date, sessions: 0, duration_sec: 0 }; d.sessions++; d.duration_sec += s.duration_sec || 0; }
  const wordIds = words.map(w => w.id);
  return {
    schema_version: '1.1', report_type: 'week', unit: 'word', child: state.profile.child_nickname || state.profile.hero_name || '小蕓', generated_at: isoTaipei(),
    week: { start, end: endDate, days: Object.values(days) },
    items,
    summary: { items_total: scored.length, items_correct: scored.filter(i => i.result === 'correct').length, error_type_counts: errCounts, streak_days: state.streak.current, modes: modeCounts(items) },
    char_index_week: charIndexOf(state.event_log.filter(e => sids.has(e.session_id)), words),
    char_index_all: Object.values(state.char_index || {}).sort((a, b) => b.wrong - a.wrong),
    char_mode: { unit: 'char', chars: state.chars || {} },
    state_snapshot: { boxes: boxCounts(wordIds, state.words), per_word: words.filter(w => state.words[w.id].seen).map(w => ({ word: w.word, box: state.words[w.id].box, next_due: state.words[w.id].next_due, errors: state.words[w.id].errors.slice(-5) })) },
  };
}

function dur(sec) { if (sec == null) return '未結束'; return `${Math.floor(sec / 60)} 分 ${sec % 60} 秒`; }
export function makeText(r) {
  if (r.report_type === 'week') return makeWeekText(r);
  const s = r.session, sm = r.summary, L = [];
  L.push(`【國語冒險紀錄】${s.date}（${weekdayZh(s.date)}）${SESSION_LABEL[s.session_type] || s.session_type}　用時 ${dur(s.duration_sec)}`);
  L.push(`今天新學：${sm.new_words.length ? sm.new_words.join('、') : '無'}`);
  L.push(`今天收服：${sm.mastered_today.length ? sm.mastered_today.join('、') : '無'}`);
  const rev = r.items.filter(i => i.segment === 'review' || i.segment === 'placement');
  L.push(`${s.session_type === 'placement' ? '尋寶' : '複習'} ${sm.items_total} 題：對 ${sm.items_correct} 題`);
  L.push(`手寫 ${sm.handwriting_total} 次：對 ${sm.handwriting_correct} 次`);
  if (sm.modes) L.push(`題型：看注音寫 ${sm.modes.zhuyin.total} 題（對 ${sm.modes.zhuyin.correct}）；聽詞寫 ${sm.modes.audio.total} 題（對 ${sm.modes.audio.correct}）`);
  L.push('需要注意：');
  const notes = r.items.filter(i => i.result !== 'correct' && i.result !== 'not_scored' && i.error_type);
  if (!notes.length) L.push('- 無');
  const grouped = {};
  for (const i of notes) { const k = `${i.target}（第${i.lesson}課）${i.error_type}`; (grouped[k] ||= { n: 0, d: new Set() }).n++; const cells = i.error_detail?.cells || []; for (const c of cells) if (c.flag) grouped[k].d.add(c.char); }
  for (const [k, v] of Object.entries(grouped)) L.push(`- ${k} ×${v.n}${v.d.size ? `：${[...v.d].join('、')}` : ''}`);
  const ci = (r.char_index_session || []).filter(c => c.wrong > 0);
  L.push('以字查詢（這個詞裡沒寫好的字）：');
  if (!ci.length) L.push('- 無');
  for (const c of ci) L.push(`- ${c.char}：錯 ${c.wrong} 次／出現 ${c.attempts} 次，出現在 ${c.words.map(x => x.word).join('、')}（${Object.entries(c.errors).map(([k, v]) => `${k}×${v}`).join('、')}）`);
  L.push('造詞待審：無'); L.push('造句：無'); L.push('閱讀：無');
  L.push(`連續天數：${sm.streak_days} 天`);
  L.push('---'); L.push('逐題紀錄');
  for (const i of r.items) {
    const res = i.result === 'correct' ? '對' : i.result === 'wrong' ? '錯' : i.result === 'skipped' ? '跳過' : i.result;
    const seg = i.segment === 'placement' ? '尋寶' : i.segment === 'review' ? '複習' : i.segment === 'new' ? '新詞' : i.segment;
    L.push(`${i.seq} ${hhmm(i.timestamp)} ${seg} ${i.prompt_mode ? MODE_LABEL[i.prompt_mode] + ' ' : ''}${i.target} ${res}${i.error_type ? ' ' + i.error_type : ''}${(() => { const f = (i.error_detail?.cells || []).filter(c => c.flag).map(c => c.char); return f.length ? '(' + f.join('、') + ')' : ''; })()}${i.error_detail?.count_override ? '［筆數比標準字少，孩子看過後仍選「一樣」］' : ''}${i.hint_used ? ' 用了提示' : ''} ${i.time_spent_sec}秒`);
  }
  return L.join('\n');
}
function makeWeekText(r) {
  const L = [`【國語冒險週報告】${r.week.start} 到 ${r.week.end}`];
  L.push(`練習天數：${r.week.days.length} 天；題數 ${r.summary.items_total}，對 ${r.summary.items_correct}`);
  L.push('錯誤類型：' + (Object.entries(r.summary.error_type_counts).map(([k, v]) => `${k}×${v}`).join('、') || '無'));
  L.push(`連續天數：${r.summary.streak_days} 天`); L.push('---');
  const ciw = (r.char_index_week || []).filter(c => c.wrong > 0);
  L.push('以字查詢（錯的字）：' + (ciw.map(c => `${c.char}×${c.wrong}（${c.words.map(x => x.word).join('、')}）`).join('；') || '無'));
  const wk = {}; for (const i of r.items) if (i.result === 'wrong' || i.result === 'skipped') wk[i.target] = (wk[i.target] || 0) + 1;
  L.push('需要再看的詞：' + (Object.entries(wk).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}×${v}`).join('、') || '無'));
  return L.join('\n');
}

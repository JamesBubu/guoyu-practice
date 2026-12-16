// Leitner 間隔複習（對應 spec 第 8 章；以「圈詞」為單位）。純函式，沒有 DOM，可用 node 模擬。
import { addDays } from './util.js';
export const INTERVAL = { 0: 1, 1: 1, 2: 3, 3: 7, 4: 14, 5: 21 };   // 盒子 -> 下次複習間隔（天）
export const MASTERED = 5;

export function newWordState() { return { box: 0, next_due: null, last_answered: null, hw_correct: 0, hw_total: 0, errors: [], seen: false, history: [] }; }

// 考前模式：期限前一天一定再出現一次（只影響尚未精熟的詞）
function capByExam(due, box, today, examDate) {
  if (!examDate || box >= MASTERED || today >= examDate) return due;
  const lastDay = addDays(examDate, -1);
  const tomorrow = addDays(today, 1);
  const cap = lastDay < tomorrow ? tomorrow : lastDay;
  return due > cap ? cap : due;
}

/** 套用一次作答結果。回傳 {box_before, box_after, next_due, counted}。
 * kind: 'placement'（尋寶）| 'review'。helped=用了提示（尋寶時不直接給 4 盒）。
 * 規則 3：同一天同一個詞只算第一次作答的結果（counted=false 代表只記錄不動盒子）。 */
export function applyResult(w, correct, today, { kind = 'review', helped = false, examDate = null } = {}) {
  const box_before = w.seen ? w.box : null;
  w.hw_total++; if (correct) w.hw_correct++;
  const counted = w.last_answered !== today;
  if (!counted) return { box_before, box_after: w.box, next_due: w.next_due, counted: false };
  let box;
  if (kind === 'placement') box = correct ? (helped ? 2 : 4) : 0;       // 規則 5
  else box = correct ? Math.min(MASTERED, w.box + 1) : 1;               // 規則 1（答錯回 1 盒、隔天再出現）
  let due = addDays(today, correct || kind !== 'placement' ? INTERVAL[box] : 1);
  if (!correct) due = addDays(today, 1);
  due = capByExam(due, box, today, examDate);
  w.box = box; w.next_due = due; w.last_answered = today; w.seen = true;
  return { box_before, box_after: box, next_due: due, counted: true };
}

export function isDue(w, today) { return w.seen && w.box >= 1 && w.next_due && w.next_due <= today; }
export function isLearning(w) { return !w.seen || w.box === 0; }

/** 每日任務：到期的詞（最舊優先，最多 reviewCap）＋ 待收服／新詞（最多 newCap，總量不超過 total）。 */
export function pickDaily(wordIds, states, today, { total = 10, newCap = 3, answeredToday = new Set() } = {}) {
  const due = wordIds.filter(id => isDue(states[id], today) && !answeredToday.has(id))
    .sort((a, b) => states[a].next_due.localeCompare(states[b].next_due) || a.localeCompare(b));
  const learn = wordIds.filter(id => isLearning(states[id]) && !answeredToday.has(id));
  const newPick = learn.slice(0, newCap);
  const reviewCap = Math.max(0, total - newPick.length);
  const review = due.slice(0, reviewCap);
  return { review, learn: newPick, backlog: due.length - review.length };
}
export function boxCounts(wordIds, states) { const c = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }; for (const id of wordIds) c[states[id].seen ? states[id].box : 0]++; return c; }

/** 題型分配：看注音寫 60%、聽詞寫 40%，兩種都至少出現一次（題數 ≥ 2 時）。回傳長度 n 的 'zhuyin' | 'audio' 陣列，已打散。 */
export function planModes(n, rnd = Math.random) {
  if (n <= 0) return [];
  let audio = Math.round(n * 0.4);
  if (n >= 2) { audio = Math.max(1, audio); audio = Math.min(audio, n - 1); }
  const m = Array.from({ length: n }, (_, i) => i < audio ? 'audio' : 'zhuyin');
  for (let i = m.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [m[i], m[j]] = [m[j], m[i]]; }
  return m;
}
/** 可以安排的考試：小考（exam_*）和期末考前複習（final_*）。期末考預設 1/5 開始、1/12 考試。 */
export function examCandidates(settings) {
  const out = [];
  if (settings.exam_mode && settings.exam_date) out.push({ kind: 'quiz', exam_date: settings.exam_date, exam_from: settings.exam_from || addDays0(settings.exam_date, -3), exam_weak_from: settings.exam_weak_from || null });
  if (settings.final_exam_mode && settings.final_exam_date) out.push({ kind: 'final', exam_date: settings.final_exam_date, exam_from: settings.final_exam_from || addDays0(settings.final_exam_date, -7), exam_weak_from: settings.final_exam_from || addDays0(settings.final_exam_date, -7) });
  return out;
}
/** 今天適用的考試設定（換成 exam_* 欄位給排程用）；沒有考試期間時回傳 null。多個重疊時取考試日較早的。 */
export function activeExam(settings, today) {
  const c = examCandidates(settings).filter(e => today <= e.exam_date && today >= e.exam_from).sort((a, b) => a.exam_date.localeCompare(b.exam_date))[0];
  if (!c) return null;
  return { ...settings, exam_mode: true, exam_date: c.exam_date, exam_from: c.exam_from, exam_weak_from: c.exam_weak_from, exam_kind: c.kind };
}
/** 考前期間：從考前開始日（含）起，到考試日（含）為止。 */
export function examActive(settings, today) { return !!activeExam(settings, today); }
function addDays0(d, n) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }

/* ---------- 考前排程（國文小老師 v0.1.0 驗收 P0-1） ----------
 * 12/13 起：弱詞優先（最近一次答錯／跳過，或盒子 ≤ 1），每日新詞上限 5。
 * 12/14（考前一天）：必做上限 15 題；「每個非精熟詞至少出現一次」的保證分散在 12/13＋12/14 兩天，
 * 15 題排不下的放進 bonus，由孩子自願做「加碼挑戰」。
 * 其他日子：一般規則（每日 10 題、新詞 3）。 */
export function isWeak(w) { return w.seen && (w.last_wrong === true || w.box <= 1); }
export function examPlan(today, settings) {
  const eff = activeExam(settings, today);
  if (!eff) return { active: false, guaranteeDay: false, weakFrom: false, kind: null };   // 考試日期被清空或考前模式關閉時，不計算日期
  const examDate = eff.exam_date;
  const before = addDays0(examDate, -1);          // 考前一天（12/14、1/11）
  const from = eff.exam_weak_from || addDays0(examDate, -2);   // 弱詞優先開始日（12/13、1/5）
  return { active: true, guaranteeDay: today === before, weakFrom: today >= from && today <= examDate, kind: eff.exam_kind, examDate, eff };
}
export function planSession(wordIds, states, today, settings, { answeredToday = new Set(), allowUnseen = true, fixedRequired = null } = {}) {
  const ep = examPlan(today, settings);
  const exam = ep.active;
  const total = ep.guaranteeDay ? 15 : (exam ? 12 : (settings.daily_total || 10));
  const newCap = ep.weakFrom ? 5 : (settings.new_per_day || 3);
  const avail = id => !answeredToday.has(id);
  const st = id => states[id];
  const byWeak = (a, b) => (isWeak(st(b)) - isWeak(st(a))) || (st(a).box - st(b).box) || String(st(a).next_due).localeCompare(String(st(b).next_due)) || a.localeCompare(b);
  const due = wordIds.filter(id => isDue(st(id), today) && avail(id));
  const retry = wordIds.filter(id => st(id).seen && st(id).box === 0 && avail(id));     // 待收服（尋寶沒過）：要再練，不算新詞
  const fresh = allowUnseen ? wordIds.filter(id => !st(id).seen && avail(id)) : [];   // 尋寶還沒做完時，不從未測過的詞抽新詞                        // 從沒出現過的新詞
  let review = [], newPick = [], backlog = 0, bonus = [];
  if (!exam) {
    due.sort((a, b) => st(a).next_due.localeCompare(st(b).next_due) || a.localeCompare(b));
    const learn = [...retry, ...fresh];
    newPick = learn.slice(0, newCap);
    review = due.slice(0, Math.max(0, total - newPick.length));
    backlog = due.length - review.length;
  } else if (!ep.guaranteeDay) {
    // 12/13（弱詞優先日）：弱詞 → 其他到期 → 還沒在這兩天出現過的非精熟詞 → 新詞；上限 12
    const weakPool = [...retry, ...due].sort(ep.weakFrom ? byWeak : (a, b) => String(st(a).next_due).localeCompare(String(st(b).next_due)) || a.localeCompare(b));
    newPick = fresh.slice(0, newCap);
    review = weakPool.slice(0, Math.max(0, total - newPick.length));
    if (ep.weakFrom) {
      const chosen = new Set([...review, ...newPick]);
      const rest = wordIds.filter(id => avail(id) && !chosen.has(id) && st(id).seen && st(id).box < MASTERED).sort(byWeak);
      review = review.concat(rest.slice(0, Math.max(0, total - review.length - newPick.length)));
    }
    backlog = weakPool.filter(id => !review.includes(id)).length;
  } else {
    // 12/14（考前一天）：必做最多 15 題。保證「12/13 或 12/14 至少出現一次」：
    // 先排 12/13 沒出現過的非精熟詞（弱詞優先），再排其他；15 題排不下的放進 bonus（加碼挑戰，自願）。
    const from = ep.eff.exam_weak_from || addDays0(ep.eff.exam_date, -2);
    const covered = id => st(id).last_answered && st(id).last_answered >= from && st(id).last_answered < today;
    const pending = wordIds.filter(id => avail(id) && (!st(id).seen || st(id).box < MASTERED) && !covered(id))
      .sort((a, b) => (st(a).seen ? 0 : 1) - (st(b).seen ? 0 : 1) || byWeak(a, b));
    const others = [...retry, ...due].filter(id => !pending.includes(id)).sort(byWeak);
    const ordered = [...pending, ...others];
    // 一天只決定一次必做清單：開始練習時記在 settings 以外的呼叫端（fixedRequired）。
    // 已記下時，清單裡還沒答的照舊是必做；清單外還沒出現的非精熟詞是加碼，不會變成必做。
    let req;
    if (fixedRequired) {
      const fixed = new Set(fixedRequired);
      req = ordered.filter(id => fixed.has(id));
      bonus = pending.filter(id => !fixed.has(id));
    } else {
      req = ordered.slice(0, total);
      bonus = ordered.slice(total).filter(id => pending.includes(id));
    }
    review = req.filter(id => st(id).seen);
    newPick = req.filter(id => !st(id).seen);
    backlog = bonus.length;
  }
  // 期末考前那一週（1/5～1/11）：已收服（第 5 盒）的詞也要至少出現一次，算在每日上限內，最久沒練的先排。
  if (exam && ep.kind === 'final' && today < ep.examDate) {
    const from = ep.eff.exam_weak_from || ep.eff.exam_from || addDays0(ep.examDate, -7);
    const before = addDays0(ep.examDate, -1);
    const daysLeft = Math.max(1, Math.round((Date.parse(before + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000) + 1);
    const chosen = new Set([...review, ...newPick]);
    const appearedThisWeek = id => !!(st(id).last_answered && st(id).last_answered >= from);
    const pendingM = wordIds.filter(id => st(id).seen && st(id).box >= MASTERED && !appearedThisWeek(id))
      .sort((a, b) => String(st(a).last_answered || '').localeCompare(String(st(b).last_answered || '')) || a.localeCompare(b));
    // 目標在 1/10 前排完已收服的詞。若這週還沒出現的非精熟詞太多，剩下的容量不夠，就先讓非精熟詞，已收服的詞往後排。
    const pendingN = wordIds.filter(id => (!st(id).seen || st(id).box < MASTERED) && !appearedThisWeek(id)).length;
    const capOf = k => (k === 0 ? 15 : 12);                       // k＝距 1/11 的天數
    let capAfter = 0; for (let k = 0; k < daysLeft - 1; k++) capAfter += capOf(k);
    const reserveToday = Math.max(0, pendingN - capAfter);
    let quota = Math.ceil(pendingM.length / (daysLeft > 1 ? daysLeft - 1 : 1));
    quota = Math.max(0, Math.min(quota, total - reserveToday));
    if (daysLeft === 1) quota = Math.min(pendingM.length, Math.max(0, total - pendingN));
    // 先把「這週已經出現過」的重複題，換成這週還沒出現的非精熟詞，避免它們擠到考前一天才排
    if (daysLeft > 1) {
      const pendN = wordIds.filter(id => avail(id) && !chosen.has(id) && (!st(id).seen || st(id).box < MASTERED) && !appearedThisWeek(id)).sort(byWeak);
      for (const id of pendN) {
        const rep = review.find(x => st(x).seen && st(x).box < MASTERED && appearedThisWeek(x));
        if (rep === undefined) break;
        review.splice(review.indexOf(rep), 1); review.push(id); chosen.delete(rep); chosen.add(id);
      }
    }
    const inChosen = pendingM.filter(id => chosen.has(id) && avail(id)).length;
    const add = pendingM.filter(id => avail(id) && !chosen.has(id)).slice(0, Math.max(0, quota - inChosen));
    const size = () => review.length + newPick.length;
    // 需要空位時依序拿掉：① 已收服、這週已經出現過的詞 ② 不是弱詞的複習詞（還沒出現的優先保留）③ 弱詞。
    // 被拿掉的弱詞之後幾天仍會優先出現；考前一天被拿掉又還沒出現過的，改放進加碼挑戰。
    const rank = id => {
      if (!st(id).seen) return 9;
      if (pendingM.includes(id)) return 9;
      if (st(id).box >= MASTERED) return appearedThisWeek(id) ? 0 : 9;
      if (!isWeak(st(id))) return appearedThisWeek(id) ? 1 : 2;
      return appearedThisWeek(id) ? 3 : 9;   // 這週還沒出現的弱詞不拿掉
    };
    const displaced = [];
    for (const id of add) {
      if (size() >= total) {
        let best = null;
        for (const x of review) if (rank(x) < 9 && (best === null || rank(x) <= rank(best))) best = x;   // 同分時拿掉排在後面的
        if (best === null) break;
        review.splice(review.indexOf(best), 1); displaced.push(best);
      }
      review.push(id);
    }
    if (ep.guaranteeDay) {
      const now = new Set([...review, ...newPick]);
      const moved = displaced.filter(id => st(id).seen && st(id).box < MASTERED && !appearedThisWeek(id) && !now.has(id));
      bonus = [...bonus.filter(id => !now.has(id)), ...moved.filter(id => !bonus.includes(id))];
    }
  }
  return { review, learn: newPick, backlog, bonus, exam, guaranteeDay: ep.guaranteeDay, total, examKind: ep.kind, examDate: ep.examDate || null };
}

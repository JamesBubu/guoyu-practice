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

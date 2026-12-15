// 時間與小工具（台北時間，每天 04:00 換日）
const TZ_OFFSET_MS = 8 * 3600 * 1000;
export function nowMs() { return (window.__fakeNow ?? Date.now()); }
export function isoTaipei(ms = nowMs()) {
  const d = new Date(ms + TZ_OFFSET_MS);
  return d.toISOString().slice(0, 19) + '+08:00';
}
export function today(ms = nowMs()) {            // 學習日：台北時間 04:00 換日
  const d = new Date(ms + TZ_OFFSET_MS - 4 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}
export function addDays(dateStr, n) {
  const d = new Date(dateStr + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export function daysBetween(a, b) { return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000); }
export function weekdayZh(dateStr) { return '日一二三四五六'[new Date(dateStr + 'T00:00:00Z').getUTCDay()]; }
export function hhmm(iso) { return iso.slice(11, 16); }
export function shuffle(a, rnd = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
export function pad2(n) { return String(n).padStart(2, '0'); }
export function ymdCompact(dateStr) { return dateStr.replaceAll('-', ''); }

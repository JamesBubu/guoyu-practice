import { Pad } from '../js/pad.js';
const CH = '勢';
const data = await (await fetch('shi.json')).json();
await document.fonts.load('40px TWKai', CH).catch(() => { });
// 容易漏的筆畫（依 spec JSON 易錯點：右上「丸」的點）。Hanzi Writer 筆畫 index：8=丸的撇、9=丸的橫折鉤、10=丸的點
const TIPS = { 10: '右上「丸」的那一點' };
const NAMES = ['土：橫', '土：豎', '土：橫', '八：撇', '八：右邊', '土：橫', '土：豎', '土：橫', '丸：撇', '丸：橫折鉤', '丸：點', '力：橫折鉤', '力：撇'];
const writer = HanziWriter.create('demo', CH, {
  width: 300, height: 300, padding: 10, showOutline: true, strokeAnimationSpeed: 1.2, delayBetweenStrokes: 250, strokeColor: '#3a2a22', outlineColor: '#e3cdb4',
  charDataLoader: (c, ok) => ok(data),
});
document.getElementById('play').onclick = () => writer.animateCharacter();
let si = 0; document.getElementById('step').onclick = () => { if (si === 0) writer.hideCharacter(); writer.animateStroke(si); si = (si + 1) % data.strokes.length; if (si === 0) setTimeout(() => writer.showCharacter(), 900); };
document.getElementById('say').onclick = () => new Audio('../audio/proto/char_shi.mp3').play();

// ---- 手寫板 ----
const cell = Math.min(360, Math.floor(window.innerWidth - 80));
const live = document.getElementById('live'), res = document.getElementById('res');
const pad = new Pad(document.getElementById('pad'), { chars: [CH], cell, onChange: p => onStroke(p) });
document.getElementById('undo').onclick = () => { pad.undo(); res.innerHTML = ''; };
document.getElementById('clear').onclick = () => { pad.clear(); res.innerHTML = ''; live.textContent = '擦乾淨了，重新開始。'; };
document.getElementById('ghost').onclick = () => pad.setGhost(!pad.ghost);

// Hanzi Writer 座標 -> 格子座標（HW：x 0..1024，y 向上，基線 900，上緣 -124 之外）
const toCell = (x, y) => [x / 1024 * cell, (900 - y) / 1024 * cell];
function resample(pts, n = 20) {
  const d = [0]; for (let i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = d[d.length - 1] || 1e-6, out = []; let j = 0;
  for (let k = 0; k < n; k++) { const t = L * k / (n - 1); while (j < d.length - 2 && d[j + 1] < t) j++; const seg = (d[j + 1] - d[j]) || 1e-6, u = Math.min(1, Math.max(0, (t - d[j]) / seg)); out.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * u, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u]); }
  return { pts: out, len: L };
}
const REF = data.medians.map(m => resample(m.map(p => toCell(p[0], p[1])).concat(m.length === 1 ? [toCell(m[0][0] + 1, m[0][1])] : [])));
const meanDist = (a, b) => a.reduce((s, p, i) => s + Math.hypot(p[0] - b[i][0], p[1] - b[i][1]), 0) / a.length;
function userStroke(s) { const pts = s.pts.map(p => [p.x, p.y]); return pts.length < 2 ? resample([pts[0], [pts[0][0] + 0.5, pts[0][1]]]) : resample(pts); }
const LOOSE = new Set([4]);                                   // 第 5 筆：Hanzi Writer 筆形和教育部不同，只比位置
const centroid = pts => [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
function cost(ref, u, i) {
  if (LOOSE.has(i)) { const a = centroid(ref.pts), b = centroid(u.pts); return { c: Math.hypot(a[0] - b[0], a[1] - b[1]), reversed: false }; }                                       // 越小越像；也回傳方向是否相反
  const f = meanDist(u.pts, ref.pts), r = meanDist(u.pts.slice().reverse(), ref.pts);
  const dot = ref.len < cell * 0.13;                          // 點：只看位置，長短不計
  const lenPenalty = dot ? 0 : Math.abs(u.len - ref.len) / Math.max(ref.len, 1) * cell * 0.05;
  return { c: Math.min(f, r * 1.15) + lenPenalty, reversed: r * 1.15 < f };
}
function match() {
  const us = pad.strokes.map(userStroke), thr = cell * 0.14, pairs = [];
  REF.forEach((rf, i) => us.forEach((u, j) => { const k = cost(rf, u, i); if (k.c < thr * (rf.len < cell * 0.13 ? 0.9 : 1)) pairs.push({ i, j, ...k }); }));
  pairs.sort((a, b) => a.c - b.c); const ri = new Map(), uj = new Map();
  for (const p of pairs) if (!ri.has(p.i) && !uj.has(p.j)) { ri.set(p.i, p); uj.set(p.j, p); }
  return { ri, uj, n: us.length };
}
function onStroke(p) {
  const n = p.strokes.length; if (!n) { live.textContent = '開始寫吧。'; return; }
  const m = match(), last = n - 1, hit = m.uj.get(last);
  if (hit) { const next = [...Array(13).keys()].find(i => !(m.ri.has(i) && m.ri.get(i).j < last)); live.textContent = hit.i === next ? `第 ${n} 筆：${NAMES[hit.i]}，對了。` : `這一筆像是標準的第 ${hit.i + 1} 筆（${NAMES[hit.i]}）；標準順序現在是第 ${next + 1} 筆（${NAMES[next]}）。`; }
  else live.textContent = `第 ${n} 筆和標準的筆畫不太像，看一下提示再寫。`;
}
document.getElementById('check').onclick = () => {
  const m = match(), total = REF.length, missing = [...Array(total).keys()].filter(i => !m.ri.has(i));
  const unmatched = pad.strokes.map((_, j) => j).filter(j => !m.uj.has(j));
  const out = []; out.push(`寫了 ${pad.strokes.length} 筆（標準 13 筆），對上了 ${m.ri.size} 筆。`);
  if (!missing.length && !unmatched.length) out.push('每一筆都有，很完整。');
  for (const i of missing) out.push(`<b style="color:#c96c4d">少了第 ${i + 1} 筆：${NAMES[i]}${TIPS[i] ? '（' + TIPS[i] + '，最容易漏掉！）' : ''}</b>`);
  if (unmatched.length) out.push(`有 ${unmatched.length} 筆和標準對不上（可能多寫、位置歪或形狀差很多）。`);
  const seq = [...m.ri.entries()].map(([i, p]) => ({ i, j: p.j })).sort((a, b) => a.j - b.j).map(x => x.i);
  const bad = seq.filter((v, k) => k > 0 && v < seq[k - 1]).length; out.push(bad ? `筆順有 ${bad} 處和標準不同。` : (m.ri.size ? '筆順和標準一樣。' : ''));
  const rev = [...m.ri.values()].filter(p => p.reversed).length; if (rev) out.push(`有 ${rev} 筆的方向和標準相反。`);
  res.innerHTML = out.filter(Boolean).map(s => `<li>${s}</li>`).join('');
  // 在格子上把缺的筆畫用橘色畫出來
  pad.render(); const ctx = pad.ctx;
  ctx.save(); ctx.setTransform(pad.dpr * cell / 1024, 0, 0, -pad.dpr * cell / 1024, 0, pad.dpr * cell * 900 / 1024); ctx.fillStyle = 'rgba(224,138,107,0.8)';
  for (const i of missing) ctx.fill(new Path2D(data.strokes[i])); ctx.restore();
  window.__lastCheck = { missing, unmatched, matched: m.ri.size };
};
window.__pad = pad; window.__ref = REF;

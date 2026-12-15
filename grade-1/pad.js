// 手寫板：Pointer Events、Apple Pencil 壓力、防手掌誤觸、田字格＋疊圖
const INK = '#3a2a22';
export const FONT = '"G1 Kai","BiauKai","DFKai-SB","KaiTi",serif';
let penSeen = false;                     // 本次使用中看過筆就拒絕手指（手掌）
export function setPenSeen(v) { penSeen = v; }
export function isPenMode() { return penSeen; }

export class Pad {
  /** opts: {chars:[..], cell:px, onChange} */
  constructor(canvas, opts) {
    this.c = canvas; this.ctx = canvas.getContext('2d');
    this.chars = opts.chars; this.n = opts.chars.length; this.cell = opts.cell; this.onChange = opts.onChange || (() => { });
    this.strokes = []; this.cur = null; this.enabled = true; this.overlay = null; this.inkAlpha = 1; this.flags = new Set(); this.ghost = false; this.flagNotes = {};
    this.activeId = null; this.lastStrokeCount = 0;
    this._resize();
    const c = this.c;
    c.style.touchAction = 'none';
    c.addEventListener('pointerdown', e => this._down(e));
    c.addEventListener('pointermove', e => this._move(e));
    c.addEventListener('pointerup', e => this._up(e));
    c.addEventListener('pointercancel', e => this._cancel(e));
    c.addEventListener('lostpointercapture', e => this._cancel(e));
    c.addEventListener('contextmenu', e => e.preventDefault());
    c.addEventListener('gesturestart', e => e.preventDefault());
    this.render();
  }
  _resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    this.dpr = dpr; this.W = this.cell * this.n; this.H = this.cell;
    this.c.width = this.W * dpr; this.c.height = this.H * dpr;
    this.c.style.width = this.W + 'px'; this.c.style.height = this.H + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  pt(e) { const r = this.c.getBoundingClientRect(); return { x: (e.clientX - r.left) * (this.W / r.width), y: (e.clientY - r.top) * (this.H / r.height), p: e.pressure || 0, t: e.timeStamp }; }
  _accept(e) {
    if (!this.enabled) return false;
    if (e.pointerType === 'pen') { penSeen = true; return true; }
    if (e.pointerType === 'touch') {
      if (penSeen) return false;                                  // 防手掌：用過筆就不收手指
      if ((e.width > 40 || e.height > 40) && e.width && e.height) return false;   // 接觸面太大＝手掌
    }
    return true;
  }
  _down(e) {
    if (this.activeId !== null) return;                           // 已有一筆在寫，忽略第二個接觸點
    if (!this._accept(e)) return;
    e.preventDefault(); this.activeId = e.pointerId;
    try { this.c.setPointerCapture(e.pointerId); } catch (_) { }
    this.cur = { pts: [this.pt(e)], pen: e.pointerType === 'pen' };
    this._seg(this.cur, 0);
  }
  _move(e) {
    if (e.pointerId !== this.activeId || !this.cur) return;
    e.preventDefault();
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    for (const ev of (evs.length ? evs : [e])) {
      this.cur.pts.push(this.pt(ev)); this._seg(this.cur, this.cur.pts.length - 2);
    }
  }
  _up(e) {
    if (e.pointerId !== this.activeId) return;
    e.preventDefault();
    if (this.cur) {
      this.strokes.push(this.cur); // 單點也可能是合法筆畫
      this.cur = null; this.activeId = null; this.lastStrokeCount = this.strokes.length;
      this.onChange(this);
    }
  }
  _cancel(e) { if (e.pointerId !== this.activeId) return; this.cur = null; this.activeId = null; this.render(); }
  _width(a, b, pen) {
    const base = this.cell / 38;
    if (pen) { const p = ((a.p || 0) + (b.p || 0)) / 2; return base * (0.55 + (p > 0 ? p : 0.5) * 1.1); }
    return base * 1.15;
  }
  _seg(s, i, ctx = this.ctx) {                                                    // 增量畫線
    const pts = s.pts;
    if (pts.length === 1) { ctx.fillStyle = INK; ctx.globalAlpha = this.inkAlpha; ctx.beginPath(); ctx.arc(pts[0].x, pts[0].y, this._width(pts[0], pts[0], s.pen) / 2 + 0.6, 0, 7); ctx.fill(); ctx.globalAlpha = 1; return; }
    const a = pts[i], b = pts[i + 1]; if (!a || !b) return;
    this._line(a, b, s.pen, ctx);
  }
  _line(a, b, pen, ctx = this.ctx) { ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const w = this._width(a, b, pen);
    ctx.globalAlpha = 0.28 * this.inkAlpha; ctx.strokeStyle = INK; ctx.lineWidth = w * 1.5;     // 鉛筆邊緣
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.globalAlpha = 0.9 * this.inkAlpha; ctx.lineWidth = w;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.globalAlpha = 1;
  }
  snapshot() {
    const norm = v => Math.round(v / this.cell * 4096) / 4096;
    return this.strokes.map(s => ({ pen: s.pen, pts: s.pts.map(({x,y,p}) => [norm(x), norm(y), p]) }));
  }
  restore(ink) {
    if (!Array.isArray(ink)) return;
    this.strokes = ink.slice(0, 200).flatMap(s => {
      if (!Array.isArray(s?.pts) || !s.pts.length) return [];
      const pts = s.pts.slice(0, 8000).filter(a => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite) && Math.abs(a[0]) <= 20 && Math.abs(a[1]) <= 20)
        .map(([x,y,p])=>({x:x*this.cell,y:y*this.cell,p:Math.max(0,Math.min(1,p))}));
      return pts.length ? [{pen:!!s.pen,pts}] : [];
    });
    this.render();
  }
  drawInkCell(target, index) {
    const ctx = target.getContext('2d');
    ctx.fillStyle = '#fffdf6'; ctx.fillRect(0,0,target.width,target.height);
    ctx.save(); ctx.scale(target.width / this.cell, target.height / this.cell);
    ctx.translate(-index * this.cell, 0);
    for (const s of this.strokes) {
      if (s.pts.length === 1) this._seg(s, 0, ctx);
      else for(let i=0; i+1<s.pts.length; i++) this._seg(s, i, ctx);
    }
    ctx.restore();
  }
  clear() { this.strokes = []; this.cur = null; this.activeId = null; this.render(); this.onChange(this); }
  undo() { this.strokes.pop(); this.render(); this.onChange(this); }
  setOverlay(on) { this.overlay = on ? this.chars : null; this.render(); }
  setInkAlpha(a) { this.inkAlpha = a; this.render(); }
  setFlags(set, notes = {}) { this.flags = new Set(set); this.flagNotes = notes || {}; this.render(); }
  setGhost(on) { this.ghost = on; this.render(); }
  cellOf(pts) { const b = bbox(pts); const cx = (b.x0 + b.x1) / 2; return Math.max(0, Math.min(this.n - 1, Math.floor(cx / this.cell))); }
  countsPerCell() { const cnt = Array(this.n).fill(0); for (const s of this.strokes) cnt[this.cellOf(s.pts)]++; return cnt; }
  render() {
    const ctx = this.ctx, cs = this.cell; ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); ctx.clearRect(0, 0, this.W, this.H);
    for (let i = 0; i < this.n; i++) {
      const x = i * cs;
      ctx.fillStyle = this.flags.has(i) ? '#fff1dc' : '#fffdf6'; ctx.fillRect(x, 0, cs, cs);
      ctx.strokeStyle = '#d9826b'; ctx.lineWidth = 2.2; ctx.setLineDash([]); ctx.strokeRect(x + 1.5, 1.5, cs - 3, cs - 3);
      ctx.strokeStyle = '#e3a592'; ctx.lineWidth = 1.2; ctx.setLineDash([7, 7]);
      ctx.beginPath(); ctx.moveTo(x + cs / 2, 4); ctx.lineTo(x + cs / 2, cs - 4); ctx.moveTo(x + 4, cs / 2); ctx.lineTo(x + cs - 4, cs / 2); ctx.stroke(); ctx.setLineDash([]);
      if (this.ghost) this._glyph(this.chars[i], x, 'rgba(120,120,120,0.22)');
      if (this.flags.has(i)) {                                       // 明顯的橘色粗框
        ctx.save(); ctx.strokeStyle = '#e0632f'; ctx.lineWidth = Math.max(6, cs / 32); ctx.setLineDash([]);
        ctx.strokeRect(x + ctx.lineWidth / 2 + 1, ctx.lineWidth / 2 + 1, cs - ctx.lineWidth - 2, cs - ctx.lineWidth - 2); ctx.restore();
        const note = this.flagNotes[i];
        if (note) {
          const fs = Math.max(15, Math.round(cs * 0.11)); ctx.font = `bold ${fs}px "PingFang TC","Noto Sans TC",sans-serif`;
          const tw = ctx.measureText(note).width, pad = fs * 0.45, bw = tw + pad * 2, bh = fs * 1.6;
          ctx.fillStyle = '#e0632f'; const bx = x + (cs - bw) / 2, by = cs - bh - 8;
          ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, bh / 2) : ctx.rect(bx, by, bw, bh); ctx.fill();
          ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(note, x + cs / 2, by + bh / 2 + 1);
        }
      }
    }
    for (const s of this.strokes) for (let i = 0; i < s.pts.length - 1; i++) this._line(s.pts[i], s.pts[i + 1], s.pen);
    for (const s of this.strokes) if (s.pts.length === 1) this._seg(s, 0);
    if (this.overlay) for (let i = 0; i < this.n; i++) this._glyph(this.chars[i], i * cs, 'rgba(0,150,165,0.55)');
  }
  _glyph(ch, x, color) {
    const ctx = this.ctx, cs = this.cell; ctx.fillStyle = color; ctx.font = `${Math.round(cs * 0.82)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.fillText(ch, x + cs / 2, cs * 0.5 + cs * 0.82 * 0.36);
  }
}
function bbox(pts) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); } return { x0, y0, x1, y1 }; }

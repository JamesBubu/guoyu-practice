// 本機儲存：IndexedDB（失敗時退回 localStorage）。進度只存在這台裝置，不會上傳。
import { newWordState } from './leitner.js';
import { isoTaipei } from './util.js';
const DB = 'guoyu-practice', ST = 'kv', LS = 'guoyu_state_v1';
export const SCHEMA = '1.1';
export const DEFAULT_PET_NAME = '阿嘟';
let state = null, saveTimer = null;

function idb() {
  return new Promise((res, rej) => {
    if (!('indexedDB' in window)) return rej(new Error('no idb'));
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(ST);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function idbGet(k) { const db = await idb(); return new Promise((res, rej) => { const q = db.transaction(ST).objectStore(ST).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); }
async function idbSet(k, v) { const db = await idb(); return new Promise((res, rej) => { const t = db.transaction(ST, 'readwrite'); t.objectStore(ST).put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); }); }

export function freshState(words) {
  return {
    schema_version: SCHEMA, app: 'guoyu-juanci',
    profile: { child_nickname: '', hero_name: '小蕓', pet_name: DEFAULT_PET_NAME, pet_name_revision: 1, created_at: isoTaipei() },
    settings: { auto_voice: true, exam_date: '2026-12-15', exam_mode: true, exam_from: '2026-12-11', pin_hash: null, pin_salt: null, reduce_motion: false, daily_total: 10, new_per_day: 3 },
    words: Object.fromEntries(words.map(w => [w.id, newWordState()])),   // 圈詞模式：以「詞」為單位
    chars: {},                                                          // 生字模式（之後）：以「字」為單位，和 words 分開記錄
    char_index: {},                                                     // 每個「字」的錯誤索引（家長查詢用，不影響任何盒子）
    pet: { energy: 0 }, streak: { current: 0, best: 0, last_date: null },
    hunt: { done: false, order: null, pos: 0, session_id: null },
    sessions: [], current: null, event_log: [], last_export: null, counters: {},
  };
}
function migrate(s, words) {          // 新增詞時補齊
  for (const w of words) if (!s.words[w.id]) s.words[w.id] = newWordState();
  s.settings = Object.assign({ auto_voice: true, exam_date: '2026-12-15', exam_mode: true, exam_from: '2026-12-11', daily_total: 10, new_per_day: 3 }, s.settings || {});
  s.counters ||= {}; s.sessions ||= []; s.event_log ||= [];
  s.hunt ||= { done: false, order: null, pos: 0, session_id: null }; s.pet ||= { energy: 0 }; s.streak ||= { current: 0, best: 0, last_date: null }; s.profile ||= { child_nickname: '', hero_name: '小蕓', pet_name: DEFAULT_PET_NAME, pet_name_revision: 1, created_at: isoTaipei() };
  // Rename the previous built-in default once, preserving other custom nicknames and learning data.
  if (!s.profile.pet_name_revision) {
    if (!s.profile.pet_name || s.profile.pet_name === '阿噗') s.profile.pet_name = DEFAULT_PET_NAME;
    s.profile.pet_name_revision = 1;
  }
  s.chars ||= {}; s.char_index ||= {}; s.schema_version = SCHEMA;
  return s;
}
export async function load(words) {
  let s = null;
  try { s = await idbGet('state'); } catch (e) { /* 退回 localStorage */ }
  if (!s) { try { s = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { s = null; } }
  if (s && !rawIsValid(s)) { const err = new Error('stored state invalid'); err.badState = s; throw err; }
  state = s ? migrate(s, words) : freshState(words);
  return state;
}
export function get() { return state; }
export function save(now = false) {
  clearTimeout(saveTimer);
  const doit = async () => {
    try { await idbSet('state', state); }
    catch (e) { try { localStorage.setItem(LS, JSON.stringify(state)); } catch (e2) { console.warn('save failed', e2); } }
  };
  if (now) return doit();
  saveTimer = setTimeout(doit, 250);
}
export async function backupBeforeReplace() {
  const b = { at: isoTaipei(), state };
  try { await idbSet('state_backup', b); } catch (e) { /* ignore */ }
  try { localStorage.setItem(LS + '_backup', JSON.stringify(b)); } catch (e) { /* ignore */ }
}
export async function replaceState(s, words) { await backupBeforeReplace(); state = migrate(s, words); await save(true); return state; }
export async function getBackup() {
  let b = null;
  try { b = await idbGet('state_backup'); } catch (e) { /* ignore */ }
  if (!b) { try { b = JSON.parse(localStorage.getItem(LS + '_backup') || 'null'); } catch (e) { b = null; } }
  return b && b.state ? b : null;
}
export async function restoreBackup(words) {
  const b = await getBackup(); if (!b) return null;
  state = migrate(b.state, words); await save(true); return state;
}
export function rawIsValid(s) { return !!s && typeof s === 'object' && s.words && typeof s.words === 'object' && !Array.isArray(s.words); }
export async function resetAll(words) { await backupBeforeReplace(); state = freshState(words); await save(true); return state; }
export async function requestPersist() {
  try { if (navigator.storage?.persist) return await navigator.storage.persist(); } catch (e) { /* ignore */ }
  return false;
}
export async function persisted() { try { return await navigator.storage?.persisted?.(); } catch (e) { return false; } }

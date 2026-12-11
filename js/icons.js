// 自製線條圖示（SVG，無 emoji）
const S = (d, extra = '') => `<svg class="ic" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}${extra}</svg>`;
export const ICONS = {
  speaker: S('<path d="M9 19h7l9-7v24l-9-7H9z"/><path d="M31 18c3 3 3 9 0 12"/><path d="M36 13c6 6 6 16 0 22"/>'),
  undo: S('<path d="M16 12L8 20l8 8"/><path d="M8 20h19c7 0 12 5 12 11 0 3-1 5-2 7"/>'),
  eraser: S('<path d="M10 33l17-19 11 10-11 12H17z"/><path d="M20 38h20"/><path d="M19 22l11 10"/>'),
  back: S('<path d="M28 10L14 24l14 14"/>'),
  home: S('<path d="M7 24L24 9l17 15"/><path d="M13 21v18h22V21"/><path d="M21 39V28h6v11"/>'),
  gear: S('<circle cx="24" cy="24" r="6"/><path d="M24 6v6M24 36v6M6 24h6M36 24h6M11 11l4 4M33 33l4 4M37 11l-4 4M15 33l-4 4"/>'),
  check: S('<path d="M9 25l9 9 21-21"/>'),
  star: S('<path d="M24 6l5.4 11 12.1 1.7-8.8 8.5 2.1 12L24 33.5 13.2 39.2l2.1-12-8.8-8.5L18.6 17z"/>'),
  chest: S('<path d="M7 20c0-7 7-12 17-12s17 5 17 12v18H7z"/><path d="M7 22h34"/><rect x="20" y="22" width="8" height="9" rx="2"/>'),
  book: S('<path d="M24 12c-4-3-10-4-16-3v27c6-1 12 0 16 3 4-3 10-4 16-3V9c-6-1-12 0-16 3z"/><path d="M24 12v27"/>'),
  eye: S('<path d="M4 24c6-9 14-13 20-13s14 4 20 13c-6 9-14 13-20 13S10 33 4 24z"/><circle cx="24" cy="24" r="6"/>'),
  next: S('<path d="M20 10l14 14-14 14"/>'),
  skip: S('<path d="M10 12l14 12-14 12z"/><path d="M28 12l14 12-14 12z"/>'),
  copy: S('<rect x="14" y="14" width="24" height="26" rx="3"/><path d="M10 32V10h20"/>'),
  download: S('<path d="M24 8v24"/><path d="M13 22l11 11 11-11"/><path d="M9 40h30"/>'),
  upload: S('<path d="M24 34V10"/><path d="M13 20l11-11 11 11"/><path d="M9 40h30"/>'),
  lock: S('<rect x="10" y="21" width="28" height="19" rx="4"/><path d="M16 21v-6a8 8 0 0116 0v6"/>'),
  sparkle: S('<path d="M24 5c1 9 4 15 13 19-9 4-12 10-13 19-1-9-4-15-13-19 9-4 12-10 13-19z"/>'),
  pencil: S('<path d="M8 40l3-10L33 8l7 7-22 22z"/><path d="M28 13l7 7"/>'),
};
export const icon = n => ICONS[n] || '';

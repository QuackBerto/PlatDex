import { NAV_GROUPS, STATUS_META, PRIORITY_META, YT_STATUSES } from './config.js';
import { state, isNintendo, isNoPlatPs, getGameMeta, onCloudStatusChange } from './store.js';
import { playSfx } from './audio.js';

export function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatShortDate(d) {
  if (!d) return '';
  const dateObj = d instanceof Date ? d : new Date(d);
  if (isNaN(dateObj.getTime())) return '';
  const months = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  return `${dateObj.getDate()} ${months[dateObj.getMonth()]} ${dateObj.getFullYear()}`;
}

export function formatRelativeTime(d) {
  if (!d) return '';
  const dateObj = d instanceof Date ? d : new Date(d);
  if (isNaN(dateObj.getTime())) return '';
  const diffMs = Date.now() - dateObj.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return `hace ${Math.max(1, mins)} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `hace ${hrs} h`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `hace ${days} día${days > 1 ? 's' : ''}`;
  return formatShortDate(dateObj);
}

export function cleanCoverUrl(g) {
  if (!g || !g.cover || !String(g.cover).startsWith('http')) return '';
  if (String(g.cover).includes('mzstatic.com')) return '';
  return String(g.cover).replace(
    'https://cdn.akamai.steamstatic.com/steam/apps/',
    'https://shared.fastly.steamstatic.com/store_item_assets/steam/apps/'
  );
}

const LUCIDE_SVG = {
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
  library: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
  list: '<line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/>',
  rows: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/>',
  layers: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>',
  trophy: '<path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/>',
  award: '<circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/>',
  chart: '<path d="M3 3v18h18"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  video: '<path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/>',
  sparkles: '<path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/>',
  cpu: '<rect width="16" height="16" x="4" y="4" rx="2"/><rect width="6" height="6" x="9" y="9" rx="1"/><path d="M15 2v2"/><path d="M15 20v2"/><path d="M2 15h2"/><path d="M2 9h2"/><path d="M20 15h2"/><path d="M20 9h2"/><path d="M9 2v2"/><path d="M9 20v2"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  timer: '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  check: '<polyline points="20 6 9 17 4 12"/>',
  checkCircle: '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" x2="12" y1="9" y2="13"/><line x1="12" x2="12.01" y1="17" y2="17"/>',
  globe: '<circle cx="12" cy="12" r="10"/><line x1="2" x2="22" y1="12" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  sliders: '<line x1="21" x2="14" y1="4" y2="4"/><line x1="10" x2="3" y1="4" y2="4"/><line x1="21" x2="12" y1="12" y2="12"/><line x1="8" x2="3" y1="12" y2="12"/><line x1="21" x2="16" y1="20" y2="20"/><line x1="12" x2="3" y1="20" y2="20"/><line x1="14" x2="14" y1="2" y2="6"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="16" x2="16" y1="18" y2="22"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  minus: '<path d="M5 12h14"/>',
  arrowLeft: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  arrowUp: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  shuffle: '<path d="M2 18h1.4c1.3 0 2.5-.6 3.3-1.7l6.1-8.6c.7-1.1 2-1.7 3.3-1.7H22"/><path d="m18 2 4 4-4 4"/><path d="M2 6h1.9c1.5 0 2.9.9 3.6 2.2"/><path d="M22 18h-5.9c-1.3 0-2.6-.7-3.3-1.8l-.5-.8"/><path d="m18 14 4 4-4 4"/>',
  swords: '<polyline points="14.5 17.5 3 6 3 3 6 3 17.5 14.5"/><line x1="13" x2="19" y1="19" y2="13"/><line x1="16" x2="20" y1="16" y2="20"/><line x1="19" x2="21" y1="21" y2="19"/><polyline points="14.5 6.5 18 3 21 3 21 6 17.5 9.5"/><line x1="5" x2="9" y1="14" y2="18"/><line x1="7" x2="4" y1="17" y2="20"/><line x1="3" x2="5" y1="19" y2="21"/>',
  dices: '<rect width="12" height="12" x="2" y="10" rx="2" ry="2"/><path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"/><path d="M6 18h.01"/><path d="M10 14h.01"/><path d="M15 6h.01"/><path d="M18 9h.01"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  refresh: '<path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/>',
  edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  gamepad: '<line x1="6" x2="10" y1="12" y2="12"/><line x1="8" x2="8" y1="10" y2="14"/><line x1="15" x2="15.01" y1="13" y2="13"/><line x1="18" x2="18.01" y1="11" y2="11"/><rect width="20" height="12" x="2" y="6" rx="2"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  radio: '<circle cx="12" cy="12" r="2"/><path d="M16.24 7.76a6 6 0 0 1 0 8.49m-8.48-.01a6 6 0 0 1 0-8.49m11.31-2.82a10 10 0 0 1 0 14.14m-14.14 0a10 10 0 0 1 0-14.14"/>',
  clapperboard: '<path d="M20.2 6 3 11l-.9-2.4c-.3-1.1.3-2.2 1.3-2.5l13.5-4c1.1-.3 2.2.3 2.5 1.3Z"/><path d="m6.2 5.3 3.1 3.9"/><path d="m12.4 3.4 3.1 4"/><path d="M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  menu: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronUp: '<path d="m18 15-6-6-6 6"/>',
  compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
  folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  volume2: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>',
  volumeX: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="22" x2="16" y1="9" y2="15"/><line x1="16" x2="22" y1="9" y2="15"/>',
  palette: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'
};

export function icon(name, cls = 'w-4 h-4') {
  const body = LUCIDE_SVG[name] || LUCIDE_SVG.home;
  return `<svg class="${cls} shrink-0" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}

export function navIcon(name) {
  return icon(name, 'w-4 h-4');
}

export function renderCover(g, cls = 'w-full h-full') {
  const url = cleanCoverUrl(g);
  const title = (g && g.title) || 'Juego';
  const initials = title.replace(/[^a-zA-Z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || 'PD';
  const grad = isNintendo(g)
    ? 'from-[#3B1320] via-[#1B1020] to-[#0B0E19]'
    : 'from-[#1E1B4B] via-[#13172B] to-[#0B0E19]';

  if (url) {
    return `<img src="${esc(url)}" alt="${esc(title)}" loading="lazy" referrerpolicy="no-referrer" onerror="if(this.src.includes('library_600x900.jpg')&&!this.dataset.r){this.dataset.r='1';this.src=this.src.replace('library_600x900.jpg','header.jpg');return;}this.outerHTML='<div class=\\'${cls} bg-gradient-to-br ${grad} flex flex-col items-center justify-center p-3 text-center\\'><span class=\\'font-display text-xl font-extrabold text-white/20\\'>${initials}</span><span class=\\'text-[10px] text-slate-400 mt-1 line-clamp-2\\'>${esc(title)}</span></div>'" class="${cls} object-cover bg-[#0B0E19]">`;
  }
  return `<div class="${cls} bg-gradient-to-br ${grad} flex flex-col items-center justify-center p-3 text-center">
    <span class="font-display text-2xl font-extrabold tracking-widest text-white/20">${initials}</span>
    <span class="text-[11px] font-semibold text-slate-300/80 mt-2 line-clamp-2 leading-tight">${esc(title)}</span>
  </div>`;
}

export function circularProgressSvg(pct, size = 56, stroke = 5, label = '', sub = '', color = '#8B5CF6') {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (clamped / 100) * circ;
  const cx = size / 2;
  return `
    <div class="relative inline-flex items-center justify-center shrink-0" style="width:${size}px;height:${size}px;">
      <svg width="${size}" height="${size}" class="-rotate-90" aria-hidden="true">
        <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="${stroke}"/>
        <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
          stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" style="transition:stroke-dashoffset 0.65s cubic-bezier(0.22,1,0.36,1);filter:drop-shadow(0 0 6px ${color}55);"/>
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span class="font-mono font-bold text-white ${size >= 96 ? 'text-xl' : 'text-[11px]'}">${label || `${Math.round(clamped)}%`}</span>
        ${sub ? `<span class="text-[10px] text-slate-400 mt-1">${esc(sub)}</span>` : ''}
      </div>
    </div>
  `;
}

export function trophySvg(type, size = 'w-4 h-4') {
  const colors = { platinum: '#38BDF8', gold: '#EAB308', silver: '#CBD5E1', bronze: '#D97745', custom: '#10B981' };
  const c = colors[type] || '#94A3B8';
  return `<svg class="${size} shrink-0" viewBox="0 0 24 24" fill="${c}" aria-hidden="true"><path d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z"/></svg>`;
}

export function statusBadge(status) {
  const m = STATUS_META[status] || STATUS_META['Pendiente'];
  return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${m.bg} ${m.color} ${m.border}">${esc(m.label)}</span>`;
}

export function platformBadge(platform) {
  const p = String(platform || 'PS5');
  const isSw = p.toLowerCase().includes('switch');
  const cls = isSw
    ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
    : 'bg-sky-500/12 text-sky-200 border-sky-400/25';
  return `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide border ${cls}">${esc(p)}</span>`;
}

export function priorityBadge(prioKey) {
  const p = PRIORITY_META[prioKey] || PRIORITY_META.normal;
  return `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${p.bg} ${p.color} ${p.border}">${icon('arrowUp', 'w-3 h-3')}${esc(p.label)}</span>`;
}

export function ytStatusBadge(ytStatusId) {
  const st = YT_STATUSES.find((s) => s.id === ytStatusId) || YT_STATUSES[0];
  if (st.id === 'none') return '';
  return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${st.bg} ${st.color} ${st.border}">${icon('video', 'w-3 h-3')}${esc(st.label)}</span>`;
}

export function posterCard(g, extraClass = '') {
  const isPlat = !isNintendo(g) && !isNoPlatPs(g) && g.status === 'Platinado';
  const is100 = g.status === '100% Completado';
  const isSw = isNintendo(g);
  const meta = getGameMeta(g.id);
  const prog = Number(g.progress) || 0;
  const barColor = isPlat ? 'bg-yellow-400' : (is100 ? (isSw ? 'bg-rose-400' : 'bg-emerald-400') : 'bg-violet-500');
  const pctColor = isPlat ? 'text-yellow-300 font-bold' : (is100 ? 'text-emerald-300 font-bold' : 'text-violet-200');

  return `<div onclick="PlatDex.openGame('${esc(g.id)}')" class="${extraClass} poster-card ${isPlat ? 'is-platinum plat-holo' : ''} cursor-pointer group flex flex-col">
    <div class="relative aspect-[2/3] bg-[#0B0E19] overflow-hidden">
      ${renderCover(g, 'w-full h-full group-hover:scale-105 transition duration-500')}
      <div class="absolute inset-0 bg-gradient-to-t from-[#070911] via-[#070911]/30 to-black/25"></div>

      <div class="absolute top-2.5 left-2.5 flex items-center gap-1.5">
        <span class="px-2 py-0.5 rounded-md text-[10px] font-bold backdrop-blur-md bg-[#070911]/75 border border-white/10 ${isSw ? 'text-rose-300' : 'text-slate-100'}">${esc(g.platform)}</span>
      </div>

      <div class="absolute top-2.5 right-2.5 flex items-center gap-1">
        ${meta.favorite ? `<span class="w-6 h-6 rounded-full bg-[#070911]/75 backdrop-blur-md border border-yellow-400/30 flex items-center justify-center text-yellow-400" title="Favorito">${icon('star', 'w-3.5 h-3.5 fill-yellow-400')}</span>` : ''}
        ${isPlat ? `<span class="px-1.5 py-0.5 rounded-md bg-yellow-500/20 backdrop-blur-md border border-yellow-400/45 text-yellow-300 text-[9px] font-extrabold tracking-wider">PLAT</span>` : ''}
        ${is100 ? `<span class="px-1.5 py-0.5 rounded-md ${isSw ? 'bg-rose-500/25 border-rose-400/45 text-rose-200' : 'bg-emerald-500/25 border-emerald-400/45 text-emerald-200'} backdrop-blur-md border text-[9px] font-extrabold tracking-wider">100%</span>` : ''}
      </div>

      <div class="absolute bottom-3 inset-x-3 space-y-1.5">
        <h4 class="font-display text-xs font-bold text-white line-clamp-2 leading-snug drop-shadow">${esc(g.title)}</h4>
        <div class="flex items-center justify-between text-[10px] font-mono text-slate-400">
          <span>${g.duration || 0}h · Dif ${g.difficulty || '-'}/10</span>
          <span class="${pctColor}">${prog}%</span>
        </div>
        <div class="h-1 rounded-full bg-white/15 overflow-hidden">
          <div class="bar-fill ${barColor} h-full" style="width:${prog}%"></div>
        </div>
      </div>
    </div>
  </div>`;
}

export function updateCloudStatusBadge() {
  const el = document.getElementById('sidebar-cloud-status');
  if (!el) return;
  const cm = state.cloudMeta || {};
  const map = {
    synced: { dot: 'bg-emerald-400', text: 'Drive al día' },
    saving: { dot: 'bg-violet-400 animate-pulse', text: 'Guardando...' },
    syncing: { dot: 'bg-sky-400 animate-pulse', text: 'Sincronizando...' },
    offline: { dot: 'bg-amber-400', text: 'Sin conexión' },
    error: { dot: 'bg-rose-400', text: 'Error nube' },
    idle: { dot: 'bg-slate-500', text: 'Drive listo' }
  };
  const info = map[cm.status] || map.idle;
  el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full shrink-0 ${info.dot}"></span><span class="truncate">${info.text}</span>`;
  el.title = cm.error || (cm.lastSyncedAt ? `Última sync: ${new Date(cm.lastSyncedAt).toLocaleTimeString('es-MX')}` : 'Sincronización con Google Drive');
}

onCloudStatusChange(() => updateCloudStatusBadge());

export function renderBottomNav() {
  const bar = document.getElementById('mobile-bottom-nav');
  if (!bar) return;
  const v = state.currentView;

  bar.innerHTML = `
    <button type="button" onclick="PlatDex.navigate('dashboard')" class="bottom-nav-item ${v === 'dashboard' ? 'is-active' : ''}">
      ${icon('home', 'w-[19px] h-[19px]')}
      <span>Inicio</span>
    </button>
    <button type="button" onclick="PlatDex.navigate('library')" class="bottom-nav-item ${(v === 'library' || v === 'game-detail') ? 'is-active' : ''}">
      ${icon('library', 'w-[19px] h-[19px]')}
      <span>Biblioteca</span>
    </button>
    <button type="button" onclick="PlatDex.navigate('backlog')" class="bottom-nav-item ${(v === 'backlog' || v === 'planner' || v === 'goals') ? 'is-active' : ''}">
      ${icon('layers', 'w-[19px] h-[19px]')}
      <span>Backlog</span>
    </button>
    <button type="button" onclick="PlatDex.navigate('profile')" class="bottom-nav-item ${(v === 'profile' || v === 'trophy-room') ? 'is-active' : ''}">
      ${icon('trophy', 'w-[19px] h-[19px]')}
      <span>Trofeos</span>
    </button>
    <button type="button" onclick="PlatDex.toggleMobileSidebar(true)" class="bottom-nav-item">
      ${icon('menu', 'w-[19px] h-[19px]')}
      <span>Más</span>
    </button>
  `;
}

export function renderSidebar() {
  const nav = document.getElementById('sidebar-nav');
  if (nav) {
    nav.innerHTML = NAV_GROUPS.map((grp) => `
      <div class="space-y-1">
        ${grp.title ? `<p class="sidebar-group-title px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 mb-1.5">${grp.title}</p>` : ''}
        ${grp.items.map((item) => {
          const active = Array.isArray(item.match)
            ? item.match.includes(state.currentView)
            : state.currentView === item.id;
          return `
            <button type="button" onclick="PlatDex.navigate('${item.id}')" class="nav-item ${active ? 'is-active' : ''}" title="${item.label}">
              ${icon(item.icon, 'w-4 h-4')}
              <span class="sidebar-label truncate">${item.label}</span>
            </button>
          `;
        }).join('')}
      </div>
    `).join('');
  }

  const setBtn = document.getElementById('sidebar-settings-btn');
  if (setBtn) setBtn.classList.toggle('is-active', state.currentView === 'settings');

  const avEl = document.getElementById('header-avatar');
  const avatarUrl = state.profile.avatar || (state.psnProfile && state.psnProfile.avatar) || '';
  if (avEl) {
    avEl.innerHTML = avatarUrl
      ? `<img src="${esc(avatarUrl)}" referrerpolicy="no-referrer" class="w-full h-full object-cover">`
      : esc((state.profile.name || 'QB').slice(0, 2).toUpperCase());
  }

  updateCloudStatusBadge();
  renderBottomNav();
}

let toastTimer = null;
let pendingUndoFn = null;

export function triggerToastUndo() {
  const fn = pendingUndoFn;
  pendingUndoFn = null;
  const el = document.getElementById('toast');
  if (el) el.classList.add('hidden');
  clearTimeout(toastTimer);
  if (typeof fn === 'function') fn();
}

export function notify(msg, tone = 'info', opts = {}) {
  const el = document.getElementById('toast');
  if (!el) return;
  const tones = {
    info: 'bg-[#151A2E] border-violet-400/40 text-slate-100',
    success: 'bg-[#0D2320] border-emerald-400/45 text-emerald-200',
    error: 'bg-[#2A111A] border-rose-400/45 text-rose-200'
  };
  const iconName = tone === 'success' ? 'checkCircle' : (tone === 'error' ? 'alert' : 'sparkles');
  el.className = `fixed bottom-24 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 px-4 py-3 rounded-xl text-xs font-semibold shadow-2xl border flex items-center justify-between gap-3 sm:max-w-sm animate-fade ${tones[tone] || tones.info}`;

  pendingUndoFn = typeof opts.onUndo === 'function' ? opts.onUndo : null;
  el.innerHTML = `
    <span class="flex items-center gap-2 min-w-0">${icon(iconName, 'w-4 h-4 shrink-0')}<span class="truncate">${esc(msg)}</span></span>
    ${pendingUndoFn ? `<button type="button" onclick="PlatDex.undoLastToast()" class="shrink-0 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold transition">${esc(opts.undoLabel || 'Deshacer')}</button>` : ''}
  `;

  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  const ms = opts.duration || (pendingUndoFn ? 4500 : (tone === 'error' ? 4500 : 3000));
  toastTimer = setTimeout(() => {
    el.classList.add('hidden');
    pendingUndoFn = null;
  }, ms);
}

let pendingConfirmFn = null;

export function runPendingConfirm() {
  const fn = pendingConfirmFn;
  pendingConfirmFn = null;
  closeModal();
  if (typeof fn === 'function') fn();
}

export function openModal(html) {
  const root = document.getElementById('modal-root');
  const box = document.getElementById('modal-box');
  box.innerHTML = `
    <div class="sm:hidden flex justify-center pb-3 -mt-1">
      <div class="w-10 h-1 rounded-full bg-white/20"></div>
    </div>
    ${html}
  `;
  root.classList.remove('hidden');
  root.classList.add('flex');
}

export function openConfirmSheet({ title = 'Confirmar acción', message = '', confirmLabel = 'Confirmar', tone = 'primary', onConfirm }) {
  pendingConfirmFn = onConfirm || null;
  const btnCls = tone === 'danger'
    ? 'bg-rose-600 hover:bg-rose-500 text-white'
    : 'bg-violet-600 hover:bg-violet-500 text-white';
  openModal(`
    <div class="space-y-4">
      <div class="flex items-start justify-between gap-3">
        <h3 class="font-display text-base font-bold text-white">${esc(title)}</h3>
        <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400 hover:text-white" aria-label="Cerrar">${icon('x', 'w-4 h-4')}</button>
      </div>
      ${message ? `<p class="text-xs text-slate-400 leading-relaxed">${esc(message)}</p>` : ''}
      <div class="grid grid-cols-2 gap-2.5 pt-1">
        <button type="button" onclick="PlatDex.closeModal()" class="pd-btn pd-btn-secondary w-full">Cancelar</button>
        <button type="button" onclick="PlatDex.confirmSheetAction()" class="pd-btn w-full ${btnCls}">${esc(confirmLabel)}</button>
      </div>
    </div>
  `);
}

export function closeModal() {
  pendingConfirmFn = null;
  const root = document.getElementById('modal-root');
  root.classList.add('hidden');
  root.classList.remove('flex');
}

export function celebrate(isSw = false) {
  playSfx(isSw ? 'complete100' : 'platinum');
  if (typeof window.confetti !== 'function') return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = isSw ? ['#F43F5E', '#EAB308', '#FFFFFF'] : ['#7C3AED', '#38BDF8', '#EAB308', '#10B981'];
  window.confetti({ particleCount: 70, spread: 70, origin: { y: 0.65 }, colors });
}

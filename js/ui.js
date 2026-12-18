import { NAV_GROUPS, STATUS_META } from './config.js';
import { state, isNintendo, getGameMeta, getPlayerStats, onCloudStatusChange } from './store.js';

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

export function renderCover(g, cls = 'w-full h-full') {
  const url = cleanCoverUrl(g);
  const title = (g && g.title) || 'Juego';
  const initials = title.replace(/[^a-zA-Z0-9 ]/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || 'PD';
  const grad = isNintendo(g)
    ? 'from-[#3B1320] via-[#1B1020] to-[#0C0A14]'
    : 'from-[#231542] via-[#151128] to-[#0C0A14]';

  if (url) {
    return `<img src="${esc(url)}" alt="${esc(title)}" loading="lazy" referrerpolicy="no-referrer" onerror="if(this.src.includes('library_600x900.jpg')&&!this.dataset.r){this.dataset.r='1';this.src=this.src.replace('library_600x900.jpg','header.jpg');return;}this.outerHTML='<div class=\\'${cls} bg-gradient-to-br ${grad} flex flex-col items-center justify-center p-3 text-center\\'><span class=\\'text-xl font-extrabold text-white/25\\'>${initials}</span><span class=\\'text-[10px] text-[#9892B0] mt-1 line-clamp-2\\'>${esc(title)}</span></div>'" class="${cls} object-cover bg-[#100E1B]">`;
  }
  return `<div class="${cls} bg-gradient-to-br ${grad} flex flex-col items-center justify-center p-3 text-center">
    <span class="text-2xl font-extrabold tracking-widest text-white/25">${initials}</span>
    <span class="text-[11px] font-semibold text-[#F3F0FF]/80 mt-2 line-clamp-2 leading-tight">${esc(title)}</span>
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
      <svg width="${size}" height="${size}" class="-rotate-90">
        <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="${stroke}"/>
        <circle cx="${cx}" cy="${cx}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
          stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset.toFixed(2)}" style="transition:stroke-dashoffset 0.6s cubic-bezier(0.22,1,0.36,1);filter:drop-shadow(0 0 6px ${color}66);"/>
      </svg>
      <div class="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span class="font-mono font-extrabold text-white ${size >= 90 ? 'text-xl' : 'text-[11px]'}">${label || `${Math.round(clamped)}%`}</span>
        ${sub ? `<span class="text-[10px] text-[#9892B0] mt-1">${esc(sub)}</span>` : ''}
      </div>
    </div>
  `;
}

export function trophySvg(type, size = 'w-4 h-4') {
  const colors = { platinum: '#60A5FA', gold: '#F59E0B', silver: '#CBD5E1', bronze: '#D97745', custom: '#10B981' };
  const c = colors[type] || '#9892B0';
  return `<svg class="${size} shrink-0" viewBox="0 0 24 24" fill="${c}"><path d="M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94.63 1.5 1.98 2.63 3.61 2.96V19H7v2h10v-2h-4v-3.1c1.63-.33 2.98-1.46 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2zM5 8V7h2v3.82C5.84 10.4 5 9.3 5 8zm14 0c0 1.3-.84 2.4-2 2.82V7h2v1z"/></svg>`;
}

export function navIcon(name) {
  const paths = {
    home: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
    grid: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z',
    layers: 'M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5',
    trophy: 'M8 21h8m-4-4v4m-5-16h10v6a5 5 0 01-10 0V5zm-3 1h3v4a3 3 0 01-3-3V6zm13 0h3v1a3 3 0 01-3 3V6z',
    target: 'M12 22a10 10 0 100-20 10 10 0 000 20zm0-6a4 4 0 100-8 4 4 0 000 8z',
    heart: 'M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z',
    disc: 'M12 22a10 10 0 100-20 10 10 0 000 20zm0-7a3 3 0 100-6 3 3 0 000 6z',
    book: 'M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253',
    folder: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z',
    chart: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
    award: 'M12 15l-3.5 6 1.5-1 2 1 2-1 1.5 1L12 15zm0-2a5 5 0 100-10 5 5 0 000 10z',
    sparkles: 'M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z',
    cpu: 'M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z',
    compass: 'M12 22a10 10 0 100-20 10 10 0 000 20zm3.5-13.5l-2 5.5-5.5 2 2-5.5 5.5-2z',
    play: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
    video: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z',
    menu: 'M5 12h.01M12 12h.01M19 12h.01M6 12a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0zm7 0a1 1 0 11-2 0 1 1 0 012 0z',
    settings: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z'
  };
  return `<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${paths[name] || paths.home}"/></svg>`;
}

export function statusBadge(status) {
  const m = STATUS_META[status] || STATUS_META['Pendiente'];
  return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${m.bg} ${m.color} ${m.border}">${esc(m.label)}</span>`;
}

export function platformBadge(platform) {
  const isSw = String(platform || '').toLowerCase().includes('switch');
  const cls = isSw
    ? 'bg-rose-500/15 text-rose-300 border-rose-400/30'
    : 'bg-white/[0.08] text-[#E2DCF8] border-white/15';
  return `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border ${cls}">${esc(platform || 'PS5')}</span>`;
}

// Clean Library Poster Card matching mockup (cover + crisp title + % + thin progress bar)
export function posterCard(g, extraClass = '') {
  const isDone = g.status === 'Platinado' || g.status === '100% Completado';
  const meta = getGameMeta(g.id);
  const prog = Number(g.progress) || 0;
  const barColor = prog >= 100 ? 'bg-emerald-400' : 'bg-[#8B5CF6]';
  return `<div onclick="PlatDex.openGame('${esc(g.id)}')" class="${extraClass} poster-card ${isDone ? 'plat-holo' : ''} cursor-pointer group flex flex-col">
    <div class="relative aspect-[2/3] bg-[#100E1B] overflow-hidden">
      ${renderCover(g, 'w-full h-full group-hover:scale-105 transition duration-500')}
      <div class="absolute inset-0 bg-gradient-to-t from-[#0C0A14] via-[#0C0A14]/35 to-transparent"></div>
      ${meta.favorite ? `<span class="absolute top-2.5 right-2.5 text-xs text-amber-300 drop-shadow" title="Favorito">★</span>` : ''}
      <div class="absolute bottom-3 inset-x-3 space-y-1.5">
        <div class="flex items-end justify-between gap-2">
          <h4 class="text-xs font-bold text-white line-clamp-1 leading-tight drop-shadow">${esc(g.title)}</h4>
          ${isDone ? `<span class="shrink-0">${trophySvg(g.status === 'Platinado' ? 'platinum' : 'custom', 'w-3.5 h-3.5')}</span>` : ''}
        </div>
        <div class="flex items-center justify-between text-[10px] font-mono text-[#B7B0D0]">
          <span>${esc(g.platform)}</span>
          <span class="${prog >= 100 ? 'text-emerald-300 font-bold' : 'text-[#C4B5FD]'}">${prog}%</span>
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
    saving: { dot: 'bg-[#A78BFA] animate-pulse', text: 'Guardando...' },
    syncing: { dot: 'bg-[#A78BFA] animate-pulse', text: 'Sincronizando...' },
    offline: { dot: 'bg-amber-400', text: 'Sin conexión' },
    error: { dot: 'bg-rose-400', text: 'Error nube' },
    idle: { dot: 'bg-[#9892B0]', text: 'Nube lista' }
  };
  const info = map[cm.status] || map.idle;
  el.innerHTML = `<span class="w-1.5 h-1.5 rounded-full shrink-0 ${info.dot}"></span><span class="truncate">${info.text}</span>`;
  el.title = cm.error || (cm.lastSyncedAt ? `Última sync: ${new Date(cm.lastSyncedAt).toLocaleTimeString('es-MX')}` : 'Sincronización con Google Drive');
}

onCloudStatusChange(() => updateCloudStatusBadge());

// iPhone 5-tab Bottom Bar matching mockup: Inicio | Biblioteca | Backlog | Perfil | Más
export function renderBottomNav() {
  const bar = document.getElementById('mobile-bottom-nav');
  if (!bar) return;
  const v = state.currentView;

  bar.innerHTML = `
    <button type="button" onclick="PlatDex.navigate('dashboard')" class="bottom-nav-item ${v === 'dashboard' ? 'is-active' : ''}">
      ${navIcon('home')}
      <span>Inicio</span>
    </button>
    <button type="button" onclick="PlatDex.navigate('library')" class="bottom-nav-item ${(v === 'library' || v === 'game-detail') ? 'is-active' : ''}">
      ${navIcon('grid')}
      <span>Biblioteca</span>
    </button>
    <button type="button" onclick="PlatDex.navigate('backlog')" class="bottom-nav-item ${(v === 'backlog' || v === 'planner' || v === 'goals') ? 'is-active' : ''}">
      ${navIcon('layers')}
      <span>Backlog</span>
    </button>
    <button type="button" onclick="PlatDex.navigate('profile')" class="bottom-nav-item ${(v === 'profile' || v === 'trophy-room') ? 'is-active' : ''}">
      ${navIcon('trophy')}
      <span>Mi Perfil</span>
    </button>
    <button type="button" onclick="PlatDex.toggleMobileSidebar(true)" class="bottom-nav-item">
      ${navIcon('menu')}
      <span>Más</span>
    </button>
  `;
}

export function renderSidebar() {
  const nav = document.getElementById('sidebar-nav');
  if (nav) {
    nav.innerHTML = NAV_GROUPS.map((grp) => `
      <div class="space-y-1">
        ${grp.title ? `<p class="sidebar-group-title px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-[#9892B0]/70 mb-1.5">${grp.title}</p>` : ''}
        ${grp.items.map((item) => {
          const active = Array.isArray(item.match)
            ? item.match.includes(state.currentView)
            : state.currentView === item.id;
          return `
            <button type="button" onclick="PlatDex.navigate('${item.id}')" class="nav-item ${active ? 'is-active' : ''}" title="${item.label}">
              ${navIcon(item.icon)}
              <span class="sidebar-label truncate">${item.label}</span>
            </button>
          `;
        }).join('')}
      </div>
    `).join('');
  }

  const setBtn = document.getElementById('sidebar-settings-btn');
  if (setBtn) setBtn.classList.toggle('is-active', state.currentView === 'settings');

  const stats = getPlayerStats();
  const nameEl = document.getElementById('sidebar-player-name');
  const lvlEl = document.getElementById('sidebar-player-lvl');
  const xpEl = document.getElementById('sidebar-xp-bar');
  const avEl = document.getElementById('sidebar-avatar');
  if (nameEl) nameEl.innerText = state.profile.name || 'lQuackBertol';
  if (lvlEl) lvlEl.innerText = `Nivel ${stats.level}`;
  if (xpEl) xpEl.style.width = `${stats.levelProgress || 10}%`;
  const avatarUrl = state.profile.avatar || (state.psnProfile && state.psnProfile.avatar) || '';
  if (avEl) {
    avEl.innerHTML = avatarUrl
      ? `<img src="${esc(avatarUrl)}" referrerpolicy="no-referrer" class="w-full h-full object-cover">`
      : (state.profile.name || 'QB').slice(0, 2).toUpperCase();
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
    info: 'bg-[#1A162D] border-[#8B5CF6]/45 text-[#F3F0FF]',
    success: 'bg-[#102620] border-emerald-400/50 text-emerald-300',
    error: 'bg-[#2B121B] border-rose-400/50 text-rose-300'
  };
  el.className = `fixed bottom-24 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 z-50 px-4 py-3 rounded-xl text-xs font-semibold shadow-2xl border flex items-center justify-between gap-3 sm:max-w-sm ${tones[tone] || tones.info}`;

  pendingUndoFn = typeof opts.onUndo === 'function' ? opts.onUndo : null;
  if (pendingUndoFn) {
    el.innerHTML = `
      <span class="min-w-0">${esc(msg)}</span>
      <button type="button" onclick="PlatDex.undoLastToast()" class="shrink-0 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white text-[11px] font-extrabold transition">${esc(opts.undoLabel || 'Deshacer')}</button>
    `;
  } else {
    el.innerHTML = `<span class="min-w-0">${esc(msg)}</span>`;
  }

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
    : 'bg-[#7C3AED] hover:bg-[#8B5CF6] text-white';
  openModal(`
    <div class="space-y-4">
      <div class="flex items-start justify-between gap-3">
        <h3 class="text-base font-bold text-white">${esc(title)}</h3>
        <button type="button" onclick="PlatDex.closeModal()" class="text-[#9892B0] hover:text-white text-sm">✕</button>
      </div>
      ${message ? `<p class="text-xs text-[#9892B0] leading-relaxed">${esc(message)}</p>` : ''}
      <div class="grid grid-cols-2 gap-2.5 pt-1">
        <button type="button" onclick="PlatDex.closeModal()" class="py-2.5 rounded-xl bg-[#221E36] hover:bg-[#2C2645] border border-white/10 text-xs font-bold text-[#F3F0FF] transition">Cancelar</button>
        <button type="button" onclick="PlatDex.confirmSheetAction()" class="py-2.5 rounded-xl text-xs font-bold transition ${btnCls}">${esc(confirmLabel)}</button>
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
  if (typeof window.confetti !== 'function') return;
  const colors = isSw ? ['#F43F5E', '#F59E0B', '#FFFFFF'] : ['#7C3AED', '#A78BFA', '#10B981', '#FFFFFF'];
  window.confetti({ particleCount: 70, spread: 70, origin: { y: 0.65 }, colors });
}

import { PLATFORMS, STATUSES } from './config.js';
import { state, getGameMeta, isNintendo, isNoPlatPs, isCompleted } from './store.js';
import { esc, icon, posterCard, renderCover, statusBadge, platformBadge } from './ui.js';

export const libraryUI = {
  filtersExpanded: false
};

export function countActiveLibraryFilters() {
  const f = state.libraryFilters;
  let c = 0;
  if (f.platform !== 'all') c++;
  if (f.status !== 'all') c++;
  if (f.genre !== 'all') c++;
  if (f.difficulty !== 'all') c++;
  if (f.duration !== 'all') c++;
  if (f.progress !== 'all') c++;
  if (f.favoriteOnly) c++;
  if (f.sort !== 'default') c++;
  return c;
}

export function getFilteredLibraryGames() {
  const f = state.libraryFilters;
  let list = state.games.slice();

  if (f.search.trim()) {
    const q = f.search.trim().toLowerCase();
    list = list.filter((g) => String(g.title || '').toLowerCase().includes(q));
  }
  if (f.favoriteOnly) {
    list = list.filter((g) => Boolean(getGameMeta(g.id).favorite));
  }
  if (f.platform !== 'all') {
    if (f.platform === 'PS') list = list.filter((g) => !isNintendo(g));
    else if (f.platform === 'PS_PLAT') list = list.filter((g) => !isNintendo(g) && !isNoPlatPs(g));
    else if (f.platform === 'PS_NOPLAT') list = list.filter((g) => isNoPlatPs(g));
    else if (f.platform === 'Nintendo') list = list.filter((g) => isNintendo(g));
    else list = list.filter((g) => g.platform === f.platform);
  }
  if (f.status !== 'all') {
    if (f.status === '__COMPLETED__') {
      list = list.filter((g) => isCompleted(g));
    } else if (f.status === '__PENDING__') {
      list = list.filter((g) => g.status === 'Pendiente' || g.status === 'En pausa');
    } else if (f.status === '__PLAT__') {
      list = list.filter((g) => !isNintendo(g) && !isNoPlatPs(g) && g.status === 'Platinado');
    } else if (f.status === '__100__') {
      list = list.filter((g) => g.status === '100% Completado');
    } else {
      list = list.filter((g) => g.status === f.status);
    }
  }
  if (f.genre !== 'all') {
    list = list.filter((g) => (getGameMeta(g.id).genre || '') === f.genre);
  }
  if (f.difficulty === 'easy') list = list.filter((g) => Number(g.difficulty) <= 3);
  else if (f.difficulty === 'medium') list = list.filter((g) => Number(g.difficulty) >= 4 && Number(g.difficulty) <= 6);
  else if (f.difficulty === 'hard') list = list.filter((g) => Number(g.difficulty) >= 7);

  if (f.duration === 'short') list = list.filter((g) => Number(g.duration) > 0 && Number(g.duration) <= 15);
  else if (f.duration === 'medium') list = list.filter((g) => Number(g.duration) > 15 && Number(g.duration) <= 40);
  else if (f.duration === 'long') list = list.filter((g) => Number(g.duration) > 40);

  if (f.progress === 'unstarted') list = list.filter((g) => Number(g.progress) === 0);
  else if (f.progress === 'inprogress') list = list.filter((g) => Number(g.progress) > 0 && Number(g.progress) < 100);
  else if (f.progress === 'done') list = list.filter((g) => Number(g.progress) >= 100);

  if (f.sort === 'alpha') list.sort((a, b) => String(a.title).localeCompare(String(b.title)));
  else if (f.sort === 'progress') list.sort((a, b) => (Number(b.progress) || 0) - (Number(a.progress) || 0));
  else if (f.sort === 'duration_asc') list.sort((a, b) => (Number(a.duration) || 999) - (Number(b.duration) || 999));
  else if (f.sort === 'duration_desc') list.sort((a, b) => (Number(b.duration) || 0) - (Number(a.duration) || 0));
  else if (f.sort === 'difficulty') list.sort((a, b) => (Number(b.difficulty) || 0) - (Number(a.difficulty) || 0));
  else if (f.sort === 'hours') {
    list.sort((a, b) => (Number(getGameMeta(b.id).hoursPlayed) || 0) - (Number(getGameMeta(a.id).hoursPlayed) || 0));
  }

  return list;
}

function renderLibraryResultsHtml(filtered) {
  const f = state.libraryFilters;
  const slice = filtered.slice(0, f.limit);
  const rem = filtered.length - slice.length;

  const content = !slice.length
    ? `
      <div class="pd-card p-12 text-center space-y-3">
        <div class="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/10 text-slate-400 flex items-center justify-center mx-auto">${icon('search', 'w-5 h-5')}</div>
        <p class="font-display text-sm font-bold text-white">Sin coincidencias en tu biblioteca</p>
        <p class="text-xs text-slate-400">Prueba ajustando los filtros activos o limpia tu búsqueda.</p>
        <button type="button" onclick="PlatDex.resetLibFilters()" class="pd-btn pd-btn-secondary !py-1.5">Restablecer filtros</button>
      </div>
    `
    : (f.viewMode === 'grid'
      ? `
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
          ${slice.map((g) => posterCard(g)).join('')}
        </div>
      `
      : f.viewMode === 'list'
      ? `
        <div class="space-y-2.5">
          ${slice.map((g) => renderListRow(g)).join('')}
        </div>
      `
      : `
        <div class="pd-card overflow-hidden divide-y divide-white/[0.06]">
          ${slice.map((g) => renderCompactRow(g)).join('')}
        </div>
      `);

  const loadMore = rem > 0
    ? `
      <div class="text-center pt-5">
        <button type="button" onclick="PlatDex.loadMoreLibrary()" class="pd-btn pd-btn-secondary !px-6 !py-2.5">
          <span>Cargar más (${rem} restantes)</span>${icon('chevronDown', 'w-4 h-4')}
        </button>
      </div>
    `
    : '';

  return content + loadMore;
}

export function updateLibraryResultsOnly() {
  const root = document.getElementById('library-results-root');
  if (!root) return false;
  const filtered = getFilteredLibraryGames();
  root.innerHTML = renderLibraryResultsHtml(filtered);

  const countEl = document.getElementById('library-count-text');
  if (countEl) countEl.textContent = `${filtered.length} de ${state.games.length} videojuegos`;

  const clearBtn = document.getElementById('library-search-clear');
  if (clearBtn) clearBtn.classList.toggle('hidden', !state.libraryFilters.search);
  return true;
}

export function renderLibraryFiltersFormHtml() {
  const f = state.libraryFilters;
  const genres = Array.from(new Set(state.games.map((g) => getGameMeta(g.id).genre).filter(Boolean))).sort();
  return `
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
      <select onchange="PlatDex.setLibFilter('platform', this.value)" class="pd-input">
        <option value="all" ${f.platform === 'all' ? 'selected' : ''}>Plataforma: Todas</option>
        <option value="PS" ${f.platform === 'PS' ? 'selected' : ''}>Todo PlayStation</option>
        <option value="PS_PLAT" ${f.platform === 'PS_PLAT' ? 'selected' : ''}>PS con Platino</option>
        <option value="PS_NOPLAT" ${f.platform === 'PS_NOPLAT' ? 'selected' : ''}>PS Sin Platino (100%)</option>
        <option value="Nintendo" ${f.platform === 'Nintendo' ? 'selected' : ''}>Todo Nintendo</option>
        ${PLATFORMS.map((p) => `<option value="${p}" ${f.platform === p ? 'selected' : ''}>${p}</option>`).join('')}
      </select>
      <select onchange="PlatDex.setLibFilter('status', this.value)" class="pd-input">
        <option value="all" ${f.status === 'all' ? 'selected' : ''}>Estado: Todos</option>
        <option value="__PLAT__" ${f.status === '__PLAT__' ? 'selected' : ''}>Platinos PS</option>
        <option value="__100__" ${f.status === '__100__' ? 'selected' : ''}>100% Completados</option>
        <option value="__PENDING__" ${f.status === '__PENDING__' ? 'selected' : ''}>Pendientes y En pausa</option>
        ${STATUSES.map((s) => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
      <select onchange="PlatDex.setLibFilter('progress', this.value)" class="pd-input">
        <option value="all" ${f.progress === 'all' ? 'selected' : ''}>Progreso: Todos</option>
        <option value="unstarted" ${f.progress === 'unstarted' ? 'selected' : ''}>Sin empezar (0%)</option>
        <option value="inprogress" ${f.progress === 'inprogress' ? 'selected' : ''}>En progreso (1–99%)</option>
        <option value="done" ${f.progress === 'done' ? 'selected' : ''}>Completos (100%)</option>
      </select>
      <select onchange="PlatDex.setLibFilter('difficulty', this.value)" class="pd-input">
        <option value="all" ${f.difficulty === 'all' ? 'selected' : ''}>Dificultad: Todas</option>
        <option value="easy" ${f.difficulty === 'easy' ? 'selected' : ''}>Fácil (1–3)</option>
        <option value="medium" ${f.difficulty === 'medium' ? 'selected' : ''}>Media (4–6)</option>
        <option value="hard" ${f.difficulty === 'hard' ? 'selected' : ''}>Difícil (7–10)</option>
      </select>
      <select onchange="PlatDex.setLibFilter('duration', this.value)" class="pd-input">
        <option value="all" ${f.duration === 'all' ? 'selected' : ''}>Duración: Cualquiera</option>
        <option value="short" ${f.duration === 'short' ? 'selected' : ''}>Cortos (≤ 15h)</option>
        <option value="medium" ${f.duration === 'medium' ? 'selected' : ''}>Medios (16–40h)</option>
        <option value="long" ${f.duration === 'long' ? 'selected' : ''}>Largos (&gt; 40h)</option>
      </select>
      ${genres.length ? `
        <select onchange="PlatDex.setLibFilter('genre', this.value)" class="pd-input">
          <option value="all" ${f.genre === 'all' ? 'selected' : ''}>Género: Todos</option>
          ${genres.map((gn) => `<option value="${esc(gn)}" ${f.genre === gn ? 'selected' : ''}>${esc(gn)}</option>`).join('')}
        </select>
      ` : ''}
      <select onchange="PlatDex.setLibFilter('sort', this.value)" class="pd-input">
        <option value="default" ${f.sort === 'default' ? 'selected' : ''}>Orden: Original</option>
        <option value="alpha" ${f.sort === 'alpha' ? 'selected' : ''}>Nombre (A–Z)</option>
        <option value="progress" ${f.sort === 'progress' ? 'selected' : ''}>Mayor progreso</option>
        <option value="duration_asc" ${f.sort === 'duration_asc' ? 'selected' : ''}>Más cortos</option>
        <option value="duration_desc" ${f.sort === 'duration_desc' ? 'selected' : ''}>Más largos</option>
        <option value="difficulty" ${f.sort === 'difficulty' ? 'selected' : ''}>Mayor dificultad</option>
        <option value="hours" ${f.sort === 'hours' ? 'selected' : ''}>Horas jugadas</option>
      </select>
    </div>
  `;
}

export function renderLibrary() {
  const f = state.libraryFilters;
  const filtered = getFilteredLibraryGames();
  const activeCount = countActiveLibraryFilters();

  const quickChips = [
    { label: `Todos (${state.games.length})`, active: f.status === 'all' && f.platform === 'all' && !f.favoriteOnly, click: 'PlatDex.resetLibFilters()' },
    { label: 'Jugando', active: f.status === 'Jugando', click: "PlatDex.toggleQuickLibFilter('status', 'Jugando')" },
    { label: 'Platinos PS', active: f.status === '__PLAT__' || f.status === 'Platinado', click: "PlatDex.toggleQuickLibFilter('status', '__PLAT__')" },
    { label: '100% Completados', active: f.status === '__100__' || f.status === '100% Completado', click: "PlatDex.toggleQuickLibFilter('status', '__100__')" },
    { label: 'Pendientes', active: f.status === '__PENDING__', click: "PlatDex.toggleQuickLibFilter('status', '__PENDING__')" },
    { label: 'Favoritos', active: Boolean(f.favoriteOnly), click: 'PlatDex.toggleFavoriteLibFilter()' },
    { label: 'PS5', active: f.platform === 'PS5', click: "PlatDex.toggleQuickLibFilter('platform', 'PS5')" },
    { label: 'PS4', active: f.platform === 'PS4', click: "PlatDex.toggleQuickLibFilter('platform', 'PS4')" },
    { label: 'Switch', active: f.platform === 'Nintendo', click: "PlatDex.toggleQuickLibFilter('platform', 'Nintendo')" },
    { label: 'Sin Platino PS', active: f.platform === 'PS_NOPLAT', click: "PlatDex.toggleQuickLibFilter('platform', 'PS_NOPLAT')" }
  ];

  return `
    <div class="space-y-5">
      <!-- Header + 3-Mode View Switcher -->
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Biblioteca</h1>
          <p id="library-count-text" class="text-xs text-slate-400 mt-0.5 font-mono">${filtered.length} de ${state.games.length} videojuegos</p>
        </div>

        <div class="flex items-center gap-2">
          <div class="pd-subtabs !p-1">
            <button type="button" onclick="PlatDex.setLibFilter('viewMode', 'grid')" class="pd-subtab !py-1.5 !px-2.5 ${f.viewMode === 'grid' ? 'is-active' : ''}" title="Vista de portadas">${icon('grid', 'w-3.5 h-3.5')}<span class="hidden md:inline">Portadas</span></button>
            <button type="button" onclick="PlatDex.setLibFilter('viewMode', 'list')" class="pd-subtab !py-1.5 !px-2.5 ${f.viewMode === 'list' ? 'is-active' : ''}" title="Vista de lista">${icon('list', 'w-3.5 h-3.5')}<span class="hidden md:inline">Lista</span></button>
            <button type="button" onclick="PlatDex.setLibFilter('viewMode', 'compact')" class="pd-subtab !py-1.5 !px-2.5 ${f.viewMode === 'compact' ? 'is-active' : ''}" title="Vista compacta">${icon('rows', 'w-3.5 h-3.5')}<span class="hidden md:inline">Compacta</span></button>
          </div>

          <button type="button" onclick="PlatDex.openLibraryFiltersResponsive()" class="pd-btn ${libraryUI.filtersExpanded || activeCount > 0 ? 'pd-btn-primary' : 'pd-btn-secondary'} !py-2">
            ${icon('sliders', 'w-3.5 h-3.5')}
            <span>Filtros</span>
            ${activeCount > 0 ? `<span class="px-1.5 py-0.5 rounded-full bg-white/20 font-mono text-[10px] leading-none">${activeCount}</span>` : ''}
          </button>
        </div>
      </div>

      <!-- Search + Quick Chips -->
      <div class="space-y-3">
        <div class="relative">
          <span class="text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">${icon('search', 'w-4 h-4')}</span>
          <input type="text" id="library-search-input" value="${esc(f.search)}" oninput="PlatDex.setLibFilter('search', this.value)" placeholder="Buscar por título en tu biblioteca..." class="pd-input w-full !pl-10 !pr-9 !py-2.5">
          <button type="button" id="library-search-clear" onclick="PlatDex.clearLibrarySearch()" class="${f.search ? '' : 'hidden '}absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white" aria-label="Limpiar búsqueda">${icon('x', 'w-4 h-4')}</button>
        </div>

        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          ${quickChips.map((ch) => `
            <button type="button" onclick="${ch.click}" class="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${ch.active ? 'bg-violet-600 border-violet-400/60 text-white shadow-md shadow-violet-600/25' : 'bg-[#111524] border-white/[0.07] text-slate-400 hover:text-white hover:border-white/15'}">${ch.label}</button>
          `).join('')}
          ${activeCount > 0 ? `<button type="button" onclick="PlatDex.resetLibFilters()" class="shrink-0 px-2.5 py-1.5 text-xs font-semibold text-rose-400 hover:underline ml-auto">Limpiar</button>` : ''}
        </div>

        ${libraryUI.filtersExpanded ? `
          <div class="hidden sm:block pd-card p-4 animate-fade">
            ${renderLibraryFiltersFormHtml()}
          </div>
        ` : ''}
      </div>

      <div id="library-results-root">
        ${renderLibraryResultsHtml(filtered)}
      </div>
    </div>
  `;
}

function renderListRow(g) {
  const m = getGameMeta(g.id);
  const prog = Number(g.progress) || 0;
  const isPlat = !isNintendo(g) && !isNoPlatPs(g) && g.status === 'Platinado';
  return `
    <div onclick="PlatDex.openGame('${esc(g.id)}')" class="pd-card pd-card-interactive p-3.5 flex items-center gap-4 cursor-pointer">
      <div class="w-12 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCover(g, 'w-full h-full')}</div>
      <div class="min-w-0 flex-1 space-y-1">
        <div class="flex flex-wrap items-center gap-2">
          <h4 class="font-display text-sm font-bold text-white truncate">${esc(g.title)}</h4>
          ${platformBadge(g.platform)}
          ${statusBadge(g.status)}
          ${m.favorite ? `<span class="text-yellow-400" title="Favorito">${icon('star', 'w-3.5 h-3.5 fill-yellow-400')}</span>` : ''}
        </div>
        <div class="flex flex-wrap items-center gap-3 text-xs text-slate-400 font-mono">
          ${m.genre ? `<span class="font-sans text-slate-300">${esc(m.genre)}</span>` : ''}
          <span>${g.duration || 0}h est.</span>
          <span>Dif. ${g.difficulty || '-'}/10</span>
          ${m.hoursPlayed ? `<span>${m.hoursPlayed}h jugadas</span>` : ''}
          ${m.rating ? `<span class="text-yellow-400 inline-flex items-center gap-1">${icon('star', 'w-3 h-3 fill-yellow-400')}${m.rating}/10</span>` : ''}
        </div>
      </div>
      <div class="hidden sm:flex items-center gap-3 w-40 shrink-0">
        <div class="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div class="bar-fill h-full ${isPlat ? 'bg-yellow-400' : (prog >= 100 ? 'bg-emerald-400' : 'bg-violet-500')}" style="width:${prog}%"></div>
        </div>
        <span class="text-xs font-mono font-bold text-white w-9 text-right">${prog}%</span>
      </div>
    </div>
  `;
}

function renderCompactRow(g) {
  const prog = Number(g.progress) || 0;
  const m = getGameMeta(g.id);
  const isPlat = !isNintendo(g) && !isNoPlatPs(g) && g.status === 'Platinado';
  return `
    <div onclick="PlatDex.openGame('${esc(g.id)}')" class="px-4 py-2.5 hover:bg-[#161C30] flex items-center justify-between gap-3 cursor-pointer text-xs transition">
      <div class="flex items-center gap-3 min-w-0">
        <span class="font-mono text-[10px] font-bold w-14 shrink-0 ${isNintendo(g) ? 'text-rose-300' : 'text-sky-300'}">${esc(g.platform)}</span>
        <span class="font-semibold text-white truncate">${esc(g.title)}</span>
        ${m.favorite ? `<span class="text-yellow-400 shrink-0" title="Favorito">${icon('star', 'w-3 h-3 fill-yellow-400')}</span>` : ''}
      </div>
      <div class="flex items-center gap-3 shrink-0">
        <span class="hidden md:inline text-slate-400 font-mono">${g.duration || 0}h · Dif ${g.difficulty || '-'}/10</span>
        ${statusBadge(g.status)}
        <span class="font-mono font-bold w-10 text-right ${isPlat ? 'text-yellow-300' : (prog >= 100 ? 'text-emerald-300' : 'text-violet-300')}">${prog}%</span>
      </div>
    </div>
  `;
}

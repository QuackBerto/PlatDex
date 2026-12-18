import { PLATFORMS, STATUSES } from './config.js';
import { state, getGameMeta, isNintendo, isNoPlatPs, isCompleted } from './store.js';
import { esc, posterCard, renderCover, statusBadge, platformBadge } from './ui.js';

export const libraryUI = {
  filtersExpanded: false,
  searchExpanded: false
};

export function countActiveLibraryFilters() {
  const f = state.libraryFilters;
  let c = 0;
  if (f.platform !== 'all') c++;
  if (f.genre !== 'all') c++;
  if (f.difficulty !== 'all') c++;
  if (f.duration !== 'all') c++;
  if (f.progress !== 'all') c++;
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
      <div class="pd-card p-12 text-center space-y-2">
        <p class="text-sm font-semibold text-white">No se encontraron juegos con esos filtros</p>
        <button type="button" onclick="PlatDex.resetLibFilters()" class="text-xs font-bold text-[#A78BFA] hover:underline">Restablecer filtros</button>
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
      <div class="text-center pt-4">
        <button type="button" onclick="PlatDex.loadMoreLibrary()" class="px-6 py-2.5 rounded-xl bg-[#161325] hover:bg-[#1E1A33] border border-white/10 text-xs font-bold text-white transition">Cargar más (${rem} restantes)</button>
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

  const clearBtn = document.getElementById('library-search-clear');
  if (clearBtn) clearBtn.classList.toggle('hidden', !state.libraryFilters.search);
  return true;
}

export function renderLibrary() {
  const f = state.libraryFilters;
  const filtered = getFilteredLibraryGames();
  const activeCount = countActiveLibraryFilters();

  const totalCount = state.games.length;
  const playingCount = state.games.filter((g) => g.status === 'Jugando').length;
  const completedCount = state.games.filter((g) => isCompleted(g)).length;
  const pendingCount = state.games.filter((g) => g.status === 'Pendiente' || g.status === 'En pausa').length;

  const genres = Array.from(new Set(
    state.games.map((g) => getGameMeta(g.id).genre).filter(Boolean)
  )).sort();

  const primaryPills = [
    { id: 'all', label: `Todos (${totalCount})` },
    { id: 'Jugando', label: `Jugando (${playingCount})` },
    { id: '__COMPLETED__', label: `Completados (${completedCount})` },
    { id: '__PENDING__', label: `Pendientes (${pendingCount})` }
  ];

  return `
    <div class="space-y-5">
      <!-- Clean Header matching Mockup -->
      <div class="flex items-center justify-between gap-3">
        <h1 class="text-2xl font-extrabold text-white tracking-tight">Biblioteca</h1>
        <div class="flex items-center gap-2">
          <button type="button" onclick="PlatDex.toggleLibrarySearchBar()" class="w-9 h-9 rounded-xl border flex items-center justify-center transition ${libraryUI.searchExpanded || f.search ? 'bg-[#7C3AED]/20 border-[#8B5CF6]/50 text-[#C4B5FD]' : 'bg-[#161325] border-white/[0.08] text-[#9892B0] hover:text-white'}" title="Buscar en biblioteca">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></svg>
          </button>
          <button type="button" onclick="PlatDex.setLibFilter('viewMode', '${f.viewMode === 'grid' ? 'list' : (f.viewMode === 'list' ? 'compact' : 'grid')}')" class="w-9 h-9 rounded-xl bg-[#161325] border border-white/[0.08] text-[#9892B0] hover:text-white flex items-center justify-center transition" title="Cambiar vista (${f.viewMode})">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16"/></svg>
          </button>
          <button type="button" onclick="PlatDex.toggleLibraryFiltersPanel()" class="relative w-9 h-9 rounded-xl border flex items-center justify-center transition ${libraryUI.filtersExpanded || activeCount > 0 ? 'bg-[#7C3AED]/20 border-[#8B5CF6]/50 text-[#C4B5FD]' : 'bg-[#161325] border-white/[0.08] text-[#9892B0] hover:text-white'}" title="Filtros avanzados">
            <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"/></svg>
            ${activeCount > 0 ? `<span class="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#7C3AED] text-[9px] font-mono font-bold text-white flex items-center justify-center">${activeCount}</span>` : ''}
          </button>
        </div>
      </div>

      <!-- 4 Clean Status Pills (Exact Mockup) -->
      <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        ${primaryPills.map((p) => `
          <button type="button" onclick="PlatDex.setLibFilter('status', '${p.id}')" class="shrink-0 px-4 py-2 rounded-full text-xs font-bold border transition ${f.status === p.id ? 'bg-[#7C3AED] border-[#A78BFA]/60 text-white shadow-lg shadow-[#7C3AED]/30' : 'bg-[#161325] border-white/[0.08] text-[#9892B0] hover:text-white'}">${p.label}</button>
        `).join('')}
        ${activeCount > 0 || f.search ? `<button type="button" onclick="PlatDex.resetLibFilters()" class="shrink-0 px-2.5 py-1.5 text-xs font-semibold text-rose-400 hover:underline ml-auto">Limpiar</button>` : ''}
      </div>

      <!-- Expandable Search Bar -->
      ${libraryUI.searchExpanded || f.search ? `
        <div class="relative animate-fade">
          <input type="text" id="library-search-input" value="${esc(f.search)}" oninput="PlatDex.setLibFilter('search', this.value)" placeholder="Filtrar biblioteca por nombre..." class="pd-input w-full pr-9">
          <button type="button" id="library-search-clear" onclick="PlatDex.clearLibrarySearch()" class="${f.search ? '' : 'hidden '}absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[#9892B0] hover:text-white">✕</button>
        </div>
      ` : ''}

      <!-- Collapsible Advanced Filters -->
      ${libraryUI.filtersExpanded ? `
        <div class="pd-card p-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 animate-fade">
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
            ${STATUSES.map((s) => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s}</option>`).join('')}
          </select>
          <select onchange="PlatDex.setLibFilter('duration', this.value)" class="pd-input">
            <option value="all" ${f.duration === 'all' ? 'selected' : ''}>Duración: Cualquiera</option>
            <option value="short" ${f.duration === 'short' ? 'selected' : ''}>Cortos (≤ 15h)</option>
            <option value="medium" ${f.duration === 'medium' ? 'selected' : ''}>Medios (16–40h)</option>
            <option value="long" ${f.duration === 'long' ? 'selected' : ''}>Largos (&gt; 40h)</option>
          </select>
          <select onchange="PlatDex.setLibFilter('difficulty', this.value)" class="pd-input">
            <option value="all" ${f.difficulty === 'all' ? 'selected' : ''}>Dificultad: Todas</option>
            <option value="easy" ${f.difficulty === 'easy' ? 'selected' : ''}>Fácil (1–3)</option>
            <option value="medium" ${f.difficulty === 'medium' ? 'selected' : ''}>Media (4–6)</option>
            <option value="hard" ${f.difficulty === 'hard' ? 'selected' : ''}>Difícil (7–10)</option>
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
          </select>
        </div>
      ` : ''}

      <!-- Games Output -->
      <div id="library-results-root">
        ${renderLibraryResultsHtml(filtered)}
      </div>
    </div>
  `;
}

function renderListRow(g) {
  const m = getGameMeta(g.id);
  const prog = Number(g.progress) || 0;
  return `
    <div onclick="PlatDex.openGame('${esc(g.id)}')" class="pd-card hover:bg-[#1D1930] p-3.5 flex items-center gap-4 cursor-pointer transition">
      <div class="w-12 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCover(g, 'w-full h-full')}</div>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <h4 class="text-sm font-bold text-white truncate">${esc(g.title)}</h4>
          ${platformBadge(g.platform)}
          ${statusBadge(g.status)}
        </div>
        <p class="text-xs text-[#9892B0] mt-1 font-mono">
          ${m.genre ? esc(m.genre) + ' · ' : ''}${g.duration || 0}h · Dif. ${g.difficulty || '-'}/10${m.rating ? ` · ★ ${m.rating}/10` : ''}
        </p>
      </div>
      <div class="hidden sm:flex items-center gap-3 w-36 shrink-0">
        <div class="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div class="h-full ${prog >= 100 ? 'bg-emerald-400' : 'bg-[#8B5CF6]'}" style="width:${prog}%"></div>
        </div>
        <span class="text-xs font-mono font-bold text-white w-9 text-right">${prog}%</span>
      </div>
    </div>
  `;
}

function renderCompactRow(g) {
  const prog = Number(g.progress) || 0;
  return `
    <div onclick="PlatDex.openGame('${esc(g.id)}')" class="px-4 py-2.5 hover:bg-[#1D1930] flex items-center justify-between gap-3 cursor-pointer text-xs transition">
      <div class="flex items-center gap-3 min-w-0">
        <span class="font-mono text-[10px] text-[#9892B0] w-14 shrink-0">${esc(g.platform)}</span>
        <span class="font-semibold text-white truncate">${esc(g.title)}</span>
      </div>
      <div class="flex items-center gap-3 shrink-0">
        <span class="hidden md:inline text-[#9892B0] font-mono">${g.duration || 0}h · Dif ${g.difficulty || '-'}/10</span>
        ${statusBadge(g.status)}
        <span class="font-mono font-bold w-10 text-right ${prog >= 100 ? 'text-emerald-300' : 'text-[#C4B5FD]'}">${prog}%</span>
      </div>
    </div>
  `;
}

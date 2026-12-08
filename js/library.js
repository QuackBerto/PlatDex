import { PLATFORMS, STATUSES } from './config.js';
import { state, getGameMeta, isNintendo, isNoPlatPs } from './store.js';
import { esc, posterCard, renderCover, statusBadge, platformBadge } from './ui.js';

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
    list = list.filter((g) => g.status === f.status);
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
        <p class="text-sm font-semibold text-[#E8F1FF]">No se encontraron juegos con esos filtros</p>
        <button type="button" onclick="PlatDex.resetLibFilters()" class="text-xs font-bold text-[#4BA8FF] hover:underline">Restablecer filtros</button>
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
        <button type="button" onclick="PlatDex.loadMoreLibrary()" class="px-6 py-2.5 rounded-xl bg-[#17263C] hover:bg-[#1E3049] border border-white/10 text-xs font-bold text-[#E8F1FF] transition">Cargar más (${rem} restantes)</button>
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
  if (countEl) {
    countEl.innerText = `${filtered.length} videojuegos mostrados de ${state.games.length} registrados`;
  }

  const clearBtn = document.getElementById('library-search-clear');
  if (clearBtn) {
    clearBtn.classList.toggle('hidden', !state.libraryFilters.search);
  }
  return true;
}

export function renderLibrary() {
  const f = state.libraryFilters;
  const filtered = getFilteredLibraryGames();
  const activeCount = countActiveLibraryFilters();

  const genres = Array.from(new Set(
    state.games.map((g) => getGameMeta(g.id).genre).filter(Boolean)
  )).sort();

  const quickChips = [
    { label: 'Jugando', active: f.status === 'Jugando', click: "PlatDex.toggleQuickLibFilter('status', 'Jugando')" },
    { label: 'PS5', active: f.platform === 'PS5', click: "PlatDex.toggleQuickLibFilter('platform', 'PS5')" },
    { label: 'PS4', active: f.platform === 'PS4', click: "PlatDex.toggleQuickLibFilter('platform', 'PS4')" },
    { label: 'Sin Platino PS', active: f.platform === 'PS_NOPLAT', click: "PlatDex.toggleQuickLibFilter('platform', 'PS_NOPLAT')" },
    { label: 'Nintendo', active: f.platform === 'Nintendo', click: "PlatDex.toggleQuickLibFilter('platform', 'Nintendo')" },
    { label: 'Cortos ≤15h', active: f.duration === 'short', click: "PlatDex.toggleQuickLibFilter('duration', 'short')" },
    { label: 'En progreso', active: f.progress === 'inprogress', click: "PlatDex.toggleQuickLibFilter('progress', 'inprogress')" },
    { label: 'Platinados', active: f.status === 'Platinado', click: "PlatDex.toggleQuickLibFilter('status', 'Platinado')" }
  ];

  return `
    <div class="space-y-4">
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-extrabold text-[#E8F1FF] tracking-tight">Mi biblioteca</h1>
          <p id="library-count-text" class="text-xs text-[#8DA4C3] mt-0.5">${filtered.length} videojuegos mostrados de ${state.games.length} registrados</p>
        </div>
        <div class="flex items-center gap-2">
          <div class="flex bg-[#101A2B] p-1 rounded-xl border border-white/[0.08] text-xs">
            <button type="button" onclick="PlatDex.setLibFilter('viewMode', 'grid')" class="px-3 py-1.5 rounded-lg font-semibold transition ${f.viewMode === 'grid' ? 'bg-[#0070D1] text-white' : 'text-[#8DA4C3] hover:text-white'}">Cuadrícula</button>
            <button type="button" onclick="PlatDex.setLibFilter('viewMode', 'list')" class="px-3 py-1.5 rounded-lg font-semibold transition ${f.viewMode === 'list' ? 'bg-[#0070D1] text-white' : 'text-[#8DA4C3] hover:text-white'}">Lista</button>
            <button type="button" onclick="PlatDex.setLibFilter('viewMode', 'compact')" class="px-3 py-1.5 rounded-lg font-semibold transition ${f.viewMode === 'compact' ? 'bg-[#0070D1] text-white' : 'text-[#8DA4C3] hover:text-white'}">Compacta</button>
          </div>
        </div>
      </div>

      <!-- Compact Search + Quick Chips + Collapsible Advanced Filters -->
      <div class="pd-card p-3.5 sm:p-4 space-y-3">
        <div class="flex items-center gap-2">
          <div class="relative flex-1">
            <input type="text" id="library-search-input" value="${esc(f.search)}" oninput="PlatDex.setLibFilter('search', this.value)" placeholder="Filtrar por nombre..." class="pd-input w-full pr-8">
            <button type="button" id="library-search-clear" onclick="PlatDex.clearLibrarySearch()" class="${f.search ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[#8DA4C3] hover:text-white">✕</button>
          </div>
          <button type="button" onclick="PlatDex.toggleLibraryFiltersPanel()" class="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${libraryUI.filtersExpanded || activeCount > 0 ? 'bg-[#0070D1]/20 border-[#4BA8FF]/45 text-[#4BA8FF]' : 'bg-[#101A2B] border-white/[0.08] text-[#E8F1FF] hover:bg-[#1E3049]'}">
            <span>Filtros</span>
            ${activeCount > 0 ? `<span class="px-1.5 py-0.5 rounded-full bg-[#0070D1] text-white font-mono text-[10px] leading-none">${activeCount}</span>` : ''}
            <span class="text-[10px]">${libraryUI.filtersExpanded ? '▲' : '▼'}</span>
          </button>
        </div>

        <!-- 1-Tap Quick Chips -->
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          ${quickChips.map((ch) => `
            <button type="button" onclick="${ch.click}" class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border transition ${ch.active ? 'bg-[#0070D1] border-[#4BA8FF] text-white' : 'bg-[#101A2B] border-white/[0.08] text-[#8DA4C3] hover:text-white'}">${ch.label}</button>
          `).join('')}
          ${activeCount > 0 ? `<button type="button" onclick="PlatDex.resetLibFilters()" class="shrink-0 px-2.5 py-1.5 text-[11px] font-semibold text-[#E45C67] hover:underline ml-auto">Limpiar</button>` : ''}
        </div>

        <!-- Collapsible Advanced Selects -->
        ${libraryUI.filtersExpanded ? `
          <div class="pt-2.5 border-t border-white/[0.06] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 animate-fade">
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
            <select onchange="PlatDex.setLibFilter('progress', this.value)" class="pd-input">
              <option value="all" ${f.progress === 'all' ? 'selected' : ''}>Progreso: Todos</option>
              <option value="unstarted" ${f.progress === 'unstarted' ? 'selected' : ''}>Sin empezar (0%)</option>
              <option value="inprogress" ${f.progress === 'inprogress' ? 'selected' : ''}>En progreso (1–99%)</option>
              <option value="done" ${f.progress === 'done' ? 'selected' : ''}>Completos (100%)</option>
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
        ` : ''}
      </div>

      <!-- Games Output (partial update target) -->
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
    <div onclick="PlatDex.openGame('${esc(g.id)}')" class="pd-card hover:bg-[#1E3049] p-3.5 flex items-center gap-4 cursor-pointer transition">
      <div class="w-12 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCover(g, 'w-full h-full')}</div>
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-2">
          <h4 class="text-sm font-bold text-[#E8F1FF] truncate">${esc(g.title)}</h4>
          ${platformBadge(g.platform)}
          ${statusBadge(g.status)}
        </div>
        <p class="text-xs text-[#8DA4C3] mt-1 font-mono">
          ${m.genre ? esc(m.genre) + ' · ' : ''}${g.duration || 0}h est. · Dif. ${g.difficulty || '-'}/10${m.hoursPlayed ? ` · ${m.hoursPlayed}h jugadas` : ''}${m.rating ? ` · ★ ${m.rating}/10` : ''}
        </p>
      </div>
      <div class="hidden sm:flex items-center gap-3 w-36 shrink-0">
        <div class="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
          <div class="h-full ${prog >= 100 ? 'bg-[#39C98A]' : 'bg-[#4BA8FF]'}" style="width:${prog}%"></div>
        </div>
        <span class="text-xs font-mono font-bold text-[#E8F1FF] w-9 text-right">${prog}%</span>
      </div>
    </div>
  `;
}

function renderCompactRow(g) {
  const prog = Number(g.progress) || 0;
  return `
    <div onclick="PlatDex.openGame('${esc(g.id)}')" class="px-4 py-2.5 hover:bg-[#1E3049] flex items-center justify-between gap-3 cursor-pointer text-xs transition">
      <div class="flex items-center gap-3 min-w-0">
        <span class="font-mono text-[10px] text-[#8DA4C3] w-14 shrink-0">${esc(g.platform)}</span>
        <span class="font-semibold text-[#E8F1FF] truncate">${esc(g.title)}</span>
      </div>
      <div class="flex items-center gap-3 shrink-0">
        <span class="hidden md:inline text-[#8DA4C3] font-mono">${g.duration || 0}h · Dif ${g.difficulty || '-'}/10</span>
        ${statusBadge(g.status)}
        <span class="font-mono font-bold w-10 text-right ${prog >= 100 ? 'text-[#39C98A]' : 'text-[#4BA8FF]'}">${prog}%</span>
      </div>
    </div>
  `;
}

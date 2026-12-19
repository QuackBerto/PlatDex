import {
  state, saveState, getGameById, isNintendo, isNoPlatPs, getPlayerStats, getRealDate, logActivity,
  getTrophyGuide, setTrophyGuide, getTrophyMeta, setTrophyMeta, normalizeTrophyKey
} from './store.js';
import { esc, icon, trophySvg, renderCover, cleanCoverUrl, formatShortDate, notify, celebrate } from './ui.js';
import { callApi } from './api.js';

export const trophyUIState = {
  filter: 'all',
  sort: 'original',
  search: '',
  hideEarned: false,
  loadingGameId: null,
  generatingListGameId: null,
  enrichingGameId: null,
  loadingTrophyGuides: {},
  expandedGuides: {},
  aiStrategyHtml: ''
};

function safeExternalUrl(url) {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s) ? s : '';
}

export function computeTrophyStats(trophies) {
  const list = trophies || [];
  const baseList = list.filter((t) => !t.dlc);
  const dlcList = list.filter((t) => Boolean(t.dlc));
  const core = baseList.length > 0 ? baseList : list;

  const total = core.length;
  const earned = core.filter((t) => t.earned).length;
  const pct = total > 0 ? Math.round((earned / total) * 100) : 0;

  const allTotal = list.length;
  const allEarned = list.filter((t) => t.earned).length;
  const dlcTotal = dlcList.length;
  const dlcEarned = dlcList.filter((t) => t.earned).length;

  const byType = (type) => ({
    earned: core.filter((t) => t.type === type && t.earned).length,
    total: core.filter((t) => t.type === type).length
  });

  return {
    total,
    earned,
    pending: total - earned,
    pct,
    allTotal,
    allEarned,
    dlcTotal,
    dlcEarned,
    platinum: byType('platinum'),
    gold: byType('gold'),
    silver: byType('silver'),
    bronze: byType('bronze')
  };
}

function isAlreadyInChecklist(gameId, trophy) {
  const list = state.checklistsByGame[String(gameId)] || [];
  const tKey = normalizeTrophyKey(trophy && trophy.name);
  return list.some((it) =>
    (it.linkedTrophyId && String(it.linkedTrophyId) === String(trophy.id)) ||
    (tKey && normalizeTrophyKey(it.text) === tKey)
  );
}

function applyTrophyFilterSort(arr) {
  let out = (arr || []).slice();
  if (trophyUIState.hideEarned) {
    out = out.filter((t) => !t.earned);
  }
  if (trophyUIState.search.trim()) {
    const q = trophyUIState.search.trim().toLowerCase();
    out = out.filter((t) =>
      String(t.name || '').toLowerCase().includes(q) ||
      String(t.detail || '').toLowerCase().includes(q) ||
      String(t.category || '').toLowerCase().includes(q) ||
      String(t.quickTip || '').toLowerCase().includes(q)
    );
  }
  const f = trophyUIState.filter;
  if (f === 'earned') out = out.filter((t) => t.earned);
  else if (f === 'pending') out = out.filter((t) => !t.earned);
  else if (['platinum', 'gold', 'silver', 'bronze'].includes(f)) out = out.filter((t) => t.type === f);
  else if (f === 'missable') out = out.filter((t) => t.missable);
  else if (f === 'online') out = out.filter((t) => t.online);
  else if (f === 'dlc') out = out.filter((t) => t.dlc);
  else if (f === 'hidden') out = out.filter((t) => t.hidden);

  if (trophyUIState.sort === 'category') {
    const rank = { platinum: 0, gold: 1, silver: 2, bronze: 3, custom: 4 };
    out.sort((a, b) => (rank[a.type] ?? 5) - (rank[b.type] ?? 5));
  } else if (trophyUIState.sort === 'earned') {
    out.sort((a, b) => Number(b.earned) - Number(a.earned));
  } else if (trophyUIState.sort === 'pending') {
    out.sort((a, b) => Number(a.earned) - Number(b.earned));
  } else if (trophyUIState.sort === 'name') {
    out.sort((a, b) => String(a.name).localeCompare(String(b.name)));
  }
  return out;
}

function renderTrophyListBodyHtml(g) {
  const gameKey = String(g.id);
  const isSw = isNintendo(g);
  const trophies = state.trophiesByGame[gameKey] || [];
  const isLoading = trophyUIState.loadingGameId === gameKey;
  const isGenerating = trophyUIState.generatingListGameId === gameKey;
  const isEnriching = trophyUIState.enrichingGameId === gameKey;

  if (isLoading || isGenerating || isEnriching) {
    return `
      <div class="pd-card p-10 text-center space-y-2">
        <div class="inline-block w-6 h-6 border-2 border-white/15 border-t-[#A78BFA] rounded-full animate-spin"></div>
        <p class="text-xs text-slate-100 font-semibold">
          ${isLoading ? 'Consultando lista de trofeos y grupos DLC en PlayStation Network...'
            : isEnriching ? `Clasificando trofeos de ${esc(g.title)} (perdibles, online y tips) con Google Search...`
            : (isSw ? `Buscando hitos reales de 100% para ${esc(g.title)}...` : `Buscando lista real de trofeos para ${esc(g.title)} con Google Search...`)}
        </p>
      </div>
    `;
  }

  if (trophies.length === 0) {
    return `
      <div class="pd-card p-10 text-center space-y-3">
        <p class="text-sm font-bold text-slate-100">${isSw ? 'Aún no tienes hitos de 100% cargados' : 'Lista de trofeos sin cargar'}</p>
        <p class="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
          ${isSw
            ? 'Genera la lista real de hitos de 100% con IA + Google Search o agrega tus propios retos manualmente.'
            : 'Pulsa "Sincronizar PSN" si ya abriste el juego en tu consola, o "Generar trofeos reales (IA)" para cargar la lista desde guías web antes de empezarlo.'}
        </p>
        <div class="flex flex-wrap justify-center gap-2 pt-1">
          ${!isSw ? `<button type="button" onclick="PlatDex.syncGameTrophiesFromPsn('${esc(g.id)}')" class="px-4 py-2 rounded-xl bg-violet-600 text-white text-xs font-bold">Sincronizar PSN</button>` : ''}
          <button type="button" onclick="PlatDex.generateTrophyListAI('${esc(g.id)}', false)" class="px-4 py-2 rounded-xl ${isSw ? 'bg-violet-600 text-white' : 'bg-[#1E2640] text-violet-300 border border-violet-400/30'} text-xs font-bold">
            ${isSw ? 'Generar hitos 100% (IA)' : 'Generar trofeos reales (IA)'}
          </button>
          <button type="button" onclick="PlatDex.openAddManualTrophyModal('${esc(g.id)}')" class="px-4 py-2 rounded-xl bg-[#1E2640] text-slate-100 text-xs font-semibold border border-white/10">+ Agregar manual</button>
        </div>
      </div>
    `;
  }

  const dlcGroups = {};
  const baseTrophies = [];
  trophies.forEach((t) => {
    if (t.dlc) {
      const grp = typeof t.dlc === 'string' ? t.dlc : 'DLC / Expansión';
      if (!dlcGroups[grp]) dlcGroups[grp] = [];
      dlcGroups[grp].push(t);
    } else {
      baseTrophies.push(t);
    }
  });

  const filteredBase = applyTrophyFilterSort(baseTrophies);
  const dlcNames = Object.keys(dlcGroups);

  return `
    ${trophyUIState.filter !== 'dlc' ? `
      <div class="space-y-2.5">
        ${dlcNames.length ? `
          <div class="flex items-center justify-between border-b border-white/[0.08] pb-2">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-violet-300">Juego Base (Platino)</span>
              <h4 class="text-sm font-bold text-slate-100">${esc(g.title)}</h4>
            </div>
            <span class="text-xs font-mono font-bold text-violet-300">${baseTrophies.filter((t) => t.earned).length}/${baseTrophies.length}</span>
          </div>
        ` : ''}
        ${filteredBase.length ? filteredBase.map((t) => renderTrophyItem(g, t, isSw)).join('') : '<p class="text-xs text-slate-400 py-6 text-center">No hay elementos pendientes en el juego base con este filtro.</p>'}
      </div>
    ` : ''}

    ${dlcNames.map((dlcName) => {
      const dlcItems = applyTrophyFilterSort(dlcGroups[dlcName]);
      if (!dlcItems.length && (trophyUIState.search.trim() || trophyUIState.filter !== 'all' || trophyUIState.hideEarned)) return '';
      const dlcEarned = dlcGroups[dlcName].filter((t) => t.earned).length;
      const dlcPct = dlcGroups[dlcName].length ? Math.round((dlcEarned / dlcGroups[dlcName].length) * 100) : 0;
      return `
        <div class="pt-4 space-y-3">
          <div class="flex items-center justify-between border-b border-white/[0.08] pb-2">
            <div>
              <span class="text-[10px] font-bold uppercase tracking-wider text-amber-300">Expansión / DLC</span>
              <h4 class="text-sm font-bold text-slate-100">${esc(dlcName)}</h4>
            </div>
            <span class="text-xs font-mono font-bold text-amber-300">${dlcEarned}/${dlcGroups[dlcName].length} (${dlcPct}%)</span>
          </div>
          <div class="space-y-2">
            ${dlcItems.length ? dlcItems.map((t) => renderTrophyItem(g, t, isSw)).join('') : '<p class="text-xs text-slate-400 py-3 text-center">Sin coincidencias en este DLC.</p>'}
          </div>
        </div>
      `;
    }).join('')}
  `;
}

export function updateTrophyListOnly(gameId) {
  const g = getGameById(gameId || state.activeGameId);
  const container = document.getElementById('trophy-items-root');
  const clearBtn = document.getElementById('trophy-search-clear');
  if (clearBtn) clearBtn.classList.toggle('hidden', !trophyUIState.search);
  if (!g || !container) return false;
  container.innerHTML = renderTrophyListBodyHtml(g);
  return true;
}

// Surgical DOM Updater for a single Trophy Card + global progress indicators (zero scroll jump)
export function updateTrophyItemDom(gameId, trophyId) {
  const g = getGameById(gameId);
  const list = state.trophiesByGame[String(gameId)] || [];
  const t = list.find((x) => String(x.id) === String(trophyId));
  if (!g || !t) return false;

  const isSw = isNintendo(g);
  const stats = computeTrophyStats(list);

  // If hideEarned is enabled and user just earned it, smoothly remove/refresh list container only
  if (trophyUIState.hideEarned && t.earned) {
    updateTrophyListOnly(gameId);
  } else {
    const card = document.querySelector(`[data-trophy-card="${CSS.escape(String(trophyId))}"]`);
    if (card) {
      card.outerHTML = renderTrophyItem(g, t, isSw);
    }
  }

  // Update progress text & bars everywhere on screen (Hero, Sticky Bar, Companion Rail, Trophy summary)
  document.querySelectorAll('[data-game-progress-text]').forEach((el) => {
    el.textContent = `${g.progress || 0}%`;
  });
  document.querySelectorAll('[data-game-progress-bar]').forEach((el) => {
    el.style.width = `${g.progress || 0}%`;
    el.className = `bar-fill h-full ${(g.progress || 0) >= 100 ? 'bg-emerald-500' : 'bg-violet-500'}`;
  });
  document.querySelectorAll('[data-trophy-summary-text]').forEach((el) => {
    const mode = el.getAttribute('data-trophy-mode') || 'pill';
    if (mode === 'pill') el.textContent = `${stats.earned}/${stats.total}`;
    else if (mode === 'short') el.textContent = `${stats.earned}/${stats.total} ${isSw ? 'hitos' : 'trof.'}`;
    else el.textContent = `${stats.earned} / ${stats.total} (${stats.pct}% · ${stats.pending} pend.)`;
  });

  ['platinum', 'gold', 'silver', 'bronze'].forEach((tp) => {
    const el = document.querySelector(`[data-trophy-type-count="${tp}"]`);
    if (el && stats[tp]) {
      el.textContent = `${stats[tp].earned}/${stats[tp].total}`;
    }
  });
  return true;
}

export function renderGameTrophiesTab(g) {
  const gameKey = String(g.id);
  const isSw = isNintendo(g);
  const trophies = state.trophiesByGame[gameKey] || [];
  const meta = getTrophyMeta(gameKey);
  const stats = computeTrophyStats(trophies);
  const isLoading = trophyUIState.loadingGameId === gameKey;
  const isGenerating = trophyUIState.generatingListGameId === gameKey;
  const isEnriching = trophyUIState.enrichingGameId === gameKey;
  const hasPsnSynced = trophies.some((t) => !t.aiGenerated && !t.custom);
  const hasMissables = trophies.some((t) => t.missable);
  const hasOnline = trophies.some((t) => t.online);
  const hasDlc = trophies.some((t) => Boolean(t.dlc));

  const filterPills = [
    { id: 'all', label: `Todos (${trophies.length})` },
    { id: 'pending', label: `Pendientes (${trophies.filter((t) => !t.earned).length})` },
    ...(hasMissables ? [{ id: 'missable', label: `Perdibles (${trophies.filter((t) => t.missable).length})` }] : []),
    ...(hasOnline ? [{ id: 'online', label: 'Online' }] : []),
    ...(hasDlc ? [{ id: 'dlc', label: `DLC (${stats.dlcTotal})` }] : []),
    ...(!isSw ? [
      { id: 'gold', label: 'Oro' },
      { id: 'silver', label: 'Plata' }
    ] : [])
  ];

  return `
    <div class="space-y-4">
      <!-- Compact Action & Breakdown Card (No duplicate Hero progress bar!) -->
      <div class="pd-card p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="space-y-0.5">
            <p data-trophy-summary-text data-trophy-mode="full" class="text-xs font-mono font-bold text-slate-100">
              ${stats.earned} / ${stats.total} (${stats.pct}% · ${stats.pending} pend.)${stats.dlcTotal > 0 ? ` · DLC ${stats.dlcEarned}/${stats.dlcTotal}` : ''}
            </p>
            ${meta && meta.note ? `<p class="text-[11px] text-slate-400">${esc(meta.note)}</p>` : ''}
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            ${!isSw ? `
              <button type="button" ${isLoading ? 'disabled' : ''} onclick="PlatDex.syncGameTrophiesFromPsn('${esc(g.id)}')" class="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 hover:text-white disabled:opacity-60 text-white text-xs font-bold transition">${isLoading ? 'Cargando PSN...' : 'Sincronizar PSN'}</button>
              ${!hasPsnSynced ? `
                <button type="button" ${isGenerating ? 'disabled' : ''} onclick="PlatDex.generateTrophyListAI('${esc(g.id)}', ${trophies.length > 0})" class="px-3 py-1.5 rounded-xl bg-[#1E2640] hover:bg-[#263050] disabled:opacity-60 text-violet-300 text-xs font-bold border border-violet-400/30 transition">${isGenerating ? 'Buscando IA...' : (trophies.length ? 'Actualizar IA' : 'Generar trofeos (IA)')}</button>
              ` : `
                <button type="button" ${isEnriching ? 'disabled' : ''} onclick="PlatDex.enrichTrophiesAI('${esc(g.id)}')" title="Etiqueta perdibles, online, categoría y tip corto con Google Search" class="px-3 py-1.5 rounded-xl bg-[#1E2640] hover:bg-[#263050] disabled:opacity-60 text-violet-300 text-xs font-bold border border-violet-400/30 transition">${isEnriching ? 'Clasificando...' : (meta && meta.enrichedAt ? 'Reclasificar IA' : 'Clasificar PSN (IA)')}</button>
              `}
              ${stats.pending > 0 ? `<button type="button" onclick="PlatDex.analyzeMissingTrophies('${esc(g.id)}')" class="px-3 py-1.5 rounded-xl bg-[#1E2640] hover:bg-[#263050] text-amber-300 text-xs font-bold border border-amber-400/30 transition">Estrategia IA</button>` : ''}
            ` : `
              <button type="button" ${isGenerating ? 'disabled' : ''} onclick="PlatDex.generateTrophyListAI('${esc(g.id)}', ${trophies.length > 0})" class="px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 hover:text-white disabled:opacity-60 text-white text-xs font-bold transition">${isGenerating ? 'Buscando hitos...' : (trophies.length ? 'Regenerar hitos 100%' : 'Generar hitos 100% (IA)')}</button>
            `}
            <button type="button" onclick="PlatDex.openAddManualTrophyModal('${esc(g.id)}')" class="px-3 py-1.5 rounded-xl bg-[#1E2640] hover:bg-[#263050] text-slate-100 text-xs font-semibold border border-white/10 transition">+ Manual</button>
          </div>
        </div>

        ${!isSw && trophies.length ? `
          <div class="grid grid-cols-4 gap-2">
            ${miniTrophyCount('platinum', 'Plat', stats.platinum)}
            ${miniTrophyCount('gold', 'Oro', stats.gold)}
            ${miniTrophyCount('silver', 'Plata', stats.silver)}
            ${miniTrophyCount('bronze', 'Bronce', stats.bronze)}
          </div>
        ` : ''}

        ${meta && Array.isArray(meta.sources) && meta.sources.length ? `
          <div class="pt-2 border-t border-white/[0.06] flex flex-wrap items-center gap-1.5 text-[10px] text-slate-400">
            <span class="px-2 py-0.5 rounded-full font-bold ${meta.grounded ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/5 text-slate-400'}">${meta.grounded ? 'Verificado en web' : 'Datos IA'}</span>
            ${meta.sources.filter((s) => safeExternalUrl(s && s.url)).map((s) => `
              <a href="${esc(safeExternalUrl(s.url))}" target="_blank" rel="noopener noreferrer" class="px-2 py-0.5 rounded bg-[#111524] border border-white/[0.08] text-violet-300 hover:underline truncate max-w-[150px]">${esc(s.title)}</a>
            `).join('')}
          </div>
        ` : ''}
      </div>

      ${trophyUIState.aiStrategyHtml ? `
        <div class="pd-card-elevated p-4 border-violet-400/35 space-y-2 text-xs">
          <div class="flex justify-between items-center">
            <span class="font-bold text-violet-300 uppercase tracking-wider text-[10px]">Estrategia de trofeos faltantes (Gemini)</span>
            <button type="button" onclick="PlatDex.clearTrophyAiBox()" class="text-slate-400 hover:text-white">${icon('x', 'w-3.5 h-3.5')}</button>
          </div>
          ${trophyUIState.aiStrategyHtml}
        </div>
      ` : ''}

      <!-- Search + Hide Earned Switch + Quick Filter Pills -->
      <div class="space-y-2.5">
        <div class="flex flex-col sm:flex-row gap-2">
          <div class="relative flex-1">
            <input type="text" id="trophy-search-input" value="${esc(trophyUIState.search)}" oninput="PlatDex.setTrophyFilter('search', this.value)" placeholder="${isSw ? 'Buscar hito...' : 'Buscar trofeo, descripción o tip...'}" class="pd-input w-full pr-8">
            <button type="button" id="trophy-search-clear" onclick="PlatDex.clearTrophySearch()" class="${trophyUIState.search ? '' : 'hidden '}absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white">${icon('x', 'w-3.5 h-3.5')}</button>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" onclick="PlatDex.toggleHideEarnedTrophies()" class="shrink-0 inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition ${trophyUIState.hideEarned ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300' : 'bg-[#111524] border-white/[0.08] text-slate-400 hover:text-white'}">
              <span class="w-2 h-2 rounded-full ${trophyUIState.hideEarned ? 'bg-emerald-500' : 'bg-[#8DA4C3]/50'}"></span>
              <span>Ocultar conseguidos</span>
            </button>
            <select onchange="PlatDex.setTrophyFilter('sort', this.value)" class="pd-input text-xs">
              <option value="original" ${trophyUIState.sort === 'original' ? 'selected' : ''}>Original</option>
              <option value="pending" ${trophyUIState.sort === 'pending' ? 'selected' : ''}>Pendientes 1º</option>
              <option value="category" ${trophyUIState.sort === 'category' ? 'selected' : ''}>Categoría</option>
              <option value="name" ${trophyUIState.sort === 'name' ? 'selected' : ''}>A–Z</option>
            </select>
          </div>
        </div>

        <!-- 1-Tap Quick Pills -->
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          ${filterPills.map((p) => `
            <button type="button" onclick="PlatDex.setTrophyFilter('filter', '${p.id}')" class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border transition ${trophyUIState.filter === p.id ? 'bg-violet-600 border-violet-400 text-white' : 'bg-[#111524] border-white/[0.08] text-slate-400 hover:text-white'}">${p.label}</button>
          `).join('')}
        </div>
      </div>

      <!-- Trophy Checklist Container -->
      <div id="trophy-items-root">
        ${renderTrophyListBodyHtml(g)}
      </div>
    </div>
  `;
}

function miniTrophyCount(type, label, data) {
  return `
    <div class="rounded-xl bg-[#111524] border border-white/[0.06] px-2.5 py-1.5 flex items-center justify-between gap-1">
      <div class="flex items-center gap-1.5 min-w-0">
        ${trophySvg(type, 'w-3.5 h-3.5')}
        <span class="text-[11px] text-slate-400 truncate hidden sm:inline">${label}</span>
      </div>
      <span data-trophy-type-count="${type}" class="text-[11px] font-mono font-bold text-slate-100">${data.earned}/${data.total}</span>
    </div>
  `;
}

function renderTrophyGuidePanel(gameId, t, guide) {
  const validSources = (Array.isArray(guide.sources) ? guide.sources : []).filter((s) => safeExternalUrl(s && s.url));
  const steps = Array.isArray(guide.steps) ? guide.steps : [];
  const sc = guide.suggestedCounter && Number(guide.suggestedCounter.targetCount) > 1 ? guide.suggestedCounter : null;

  return `
    <div class="mt-3 rounded-xl bg-[#0B0E19] border border-violet-400/30 p-3.5 space-y-2.5 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[10px] font-bold uppercase tracking-wider text-violet-300">Mini-guía verificada</span>
          ${guide.difficulty ? `<span class="px-1.5 py-0.5 rounded bg-white/10 text-slate-100 text-[10px] font-mono">${esc(guide.difficulty)}</span>` : ''}
          ${guide.missable ? `<span class="px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 text-[10px] font-bold">Perdible</span>` : ''}
          ${guide.grounded ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-bold">Google Search</span>` : ''}
        </div>
        <div class="flex items-center gap-2">
          <button type="button" onclick="PlatDex.askTrophyGuide('${esc(gameId)}', '${esc(t.id)}', true)" class="text-[10px] font-semibold text-slate-400 hover:text-violet-300 transition">Actualizar IA</button>
          <button type="button" onclick="PlatDex.toggleTrophyGuide('${esc(gameId)}', '${esc(t.id)}')" class="text-[10px] font-semibold text-slate-400 hover:text-white transition">Ocultar</button>
        </div>
      </div>

      ${guide.location ? `<p class="text-slate-100"><b class="text-violet-300">Ubicación / Momento:</b> ${esc(guide.location)}</p>` : ''}

      ${guide.missableNote ? `
        <div class="rounded-lg bg-amber-400/10 border border-amber-400/30 px-2.5 py-1.5 text-[11px] text-amber-300">
          <b>Cuidado (perdible):</b> ${esc(guide.missableNote)}
        </div>
      ` : ''}

      ${steps.length ? `
        <ol class="list-decimal pl-4 space-y-1 text-slate-100/90 leading-relaxed">
          ${steps.map((st) => `<li>${esc(st)}</li>`).join('')}
        </ol>
      ` : ''}

      ${guide.proTip ? `
        <div class="rounded-lg bg-emerald-500/10 border border-emerald-400/25 px-2.5 py-1.5 text-[11px] text-emerald-300">
          <b>Tip rápido:</b> ${esc(guide.proTip)}
        </div>
      ` : ''}

      ${sc ? `
        <div class="rounded-lg bg-[#111524] border border-violet-400/25 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
          <span class="text-[11px] text-slate-100">Contador detectado: <b class="text-violet-300">${esc(sc.label)}</b> <span class="font-mono text-slate-400">(0 / ${sc.targetCount})</span></span>
          <button type="button" onclick="PlatDex.addCounterFromGuideToChecklist('${esc(gameId)}', '${esc(t.id)}')" class="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 hover:text-white text-white text-[11px] font-bold transition">+ Mandar al Checklist</button>
        </div>
      ` : ''}

      ${validSources.length ? `
        <div class="flex flex-wrap items-center gap-1.5 pt-1 text-[10px]">
          <span class="text-slate-400">Fuentes:</span>
          ${validSources.map((s) => `
            <a href="${esc(safeExternalUrl(s.url))}" target="_blank" rel="noopener noreferrer" class="px-1.5 py-0.5 rounded bg-[#111524] border border-white/[0.08] text-violet-300 hover:underline truncate max-w-[160px]">${esc(s.title)}</a>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

function renderTrophyItem(g, t, isSw) {
  const gameId = String(g.id);
  const tags = [];
  if (t.category) tags.push(`<span class="px-1.5 py-0.5 rounded bg-violet-600/15 text-violet-300 text-[10px] font-semibold">${esc(t.category)}</span>`);
  if (t.missable) tags.push('<span class="px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 text-[10px] font-semibold">Perdible</span>');
  if (t.online) tags.push('<span class="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-400 text-[10px] font-semibold">Online</span>');
  if (t.hidden) tags.push('<span class="px-1.5 py-0.5 rounded bg-white/10 text-slate-400 text-[10px] font-semibold">Oculto</span>');
  if (Number(t.targetCount) > 1) tags.push(`<span class="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-mono text-[10px] font-bold">×${Number(t.targetCount)}</span>`);

  const guide = getTrophyGuide(gameId, t);
  const uiKey = `${gameId}::${t.id}`;
  const isLoadingGuide = Boolean(trophyUIState.loadingTrophyGuides[uiKey]);
  const isExpanded = Boolean(trophyUIState.expandedGuides[uiKey]);
  const inChecklist = isAlreadyInChecklist(gameId, t);
  const ytQuery = `${g.title || ''} ${t.name || ''} ${isSw ? 'guide' : 'trophy guide'}`.trim();
  const ytUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(ytQuery)}`;

  return `
    <div data-trophy-card="${esc(t.id)}" class="rounded-xl p-3.5 border transition ${t.earned ? 'bg-emerald-500/[0.06] border-emerald-400/25 opacity-65 hover:opacity-100' : 'bg-[#161C30] border-white/[0.07] hover:border-white/[0.16]'}">
      <div class="flex items-start gap-3">
        <label class="p-1.5 -m-1.5 mt-0 cursor-pointer shrink-0">
          <input type="checkbox" ${t.earned ? 'checked' : ''} onchange="PlatDex.toggleTrophy('${esc(gameId)}', '${esc(t.id)}')" class="w-5 h-5 accent-emerald-400 rounded cursor-pointer">
        </label>
        ${t.icon ? `<img src="${esc(t.icon)}" referrerpolicy="no-referrer" class="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-[#070911] object-cover shrink-0 ${t.earned ? '' : 'opacity-65 grayscale'}">` : `<div class="w-10 h-10 sm:w-11 sm:h-11 rounded-lg bg-[#111524] flex items-center justify-center shrink-0">${trophySvg(t.type, 'w-5 h-5')}</div>`}
        <div class="min-w-0 flex-1">
          <div class="flex items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-1.5 min-w-0">
              <h5 class="text-xs sm:text-sm font-bold ${t.earned ? 'text-emerald-300' : 'text-slate-100'}">${esc(t.name)}</h5>
              ${tags.join('')}
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${t.rarity ? `<span class="text-[10px] font-mono text-slate-400 hidden sm:inline">${t.rarity}%</span>` : ''}
              ${trophySvg(t.type, 'w-4 h-4')}
            </div>
          </div>
          <p class="text-xs text-slate-400 mt-0.5 leading-relaxed">${esc(t.detail || (t.hidden ? 'Trofeo oculto' : 'Sin descripción'))}</p>
          ${t.quickTip ? `<p class="text-[11px] text-violet-300/90 mt-1 leading-snug">↳ ${esc(t.quickTip)}</p>` : ''}
          <div class="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 mt-2.5">
            <div class="flex flex-wrap items-center gap-1.5">
              ${guide ? `
                <button type="button" onclick="PlatDex.toggleTrophyGuide('${esc(gameId)}', '${esc(t.id)}')" class="font-sans px-2.5 py-1.5 rounded-lg bg-violet-600/20 hover:bg-violet-600/35 border border-violet-400/35 text-violet-300 text-[11px] font-semibold transition">
                  ${isExpanded ? 'Ocultar guía' : 'Ver guía guardada'}
                </button>
              ` : `
                <button type="button" ${isLoadingGuide ? 'disabled' : ''} onclick="PlatDex.askTrophyGuide('${esc(gameId)}', '${esc(t.id)}', false)" class="font-sans px-2.5 py-1.5 rounded-lg bg-[#111524] hover:bg-[#1E2640] disabled:opacity-60 border border-violet-400/30 text-violet-300 text-[11px] font-semibold transition">
                  ${isLoadingGuide ? 'Consultando...' : '¿Cómo sacar? (IA)'}
                </button>
              `}
              <a href="${esc(ytUrl)}" target="_blank" rel="noopener noreferrer" title="Buscar videoguía en YouTube" class="font-sans inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#111524] hover:bg-rose-500/15 border border-white/10 hover:border-rose-400/40 text-slate-400 hover:text-rose-400 text-[11px] font-semibold transition">
                ${icon('play', 'w-3 h-3')}<span>YT</span>
              </a>
              ${!t.earned ? `
                <button type="button" onclick="PlatDex.addTrophyToChecklist('${esc(gameId)}', '${esc(t.id)}')" class="font-sans inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition ${inChecklist ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-300' : 'bg-[#111524] hover:bg-[#1E2640] border-white/10 text-slate-400 hover:text-white'}">
                  ${inChecklist ? `${icon('check', 'w-3 h-3')}<span>Checklist</span>` : `${icon('plus', 'w-3 h-3')}<span>Checklist</span>`}
                </button>
              ` : ''}
            </div>
            <div class="flex items-center gap-2.5">
              <span>${t.earned && t.earnedDate ? formatShortDate(t.earnedDate) : (t.earned ? 'Conseguido' : 'Pendiente')}</span>
              ${(t.custom || t.aiGenerated) ? `<button type="button" onclick="PlatDex.deleteManualTrophy('${esc(gameId)}', '${esc(t.id)}')" class="text-slate-400 hover:text-rose-400 px-1" title="Eliminar">${icon('x', 'w-3.5 h-3.5')}</button>` : ''}
            </div>
          </div>
          ${(guide && isExpanded) ? renderTrophyGuidePanel(gameId, t, guide) : ''}
        </div>
      </div>
    </div>
  `;
}

export async function syncGameTrophiesFromPsn(gameId, onDone) {
  const g = getGameById(gameId);
  if (!g) return;
  const gameKey = String(g.id);
  trophyUIState.loadingGameId = gameKey;
  onDone();
  try {
    const rawList = await callApi('obtenerTrofeosDeJuego', [g.id, g.title, g.platform, g.psnMeta || '']);
    const existing = state.trophiesByGame[gameKey] || [];
    const prevMeta = getTrophyMeta(gameKey) || {};
    const customOnes = existing.filter((t) => t.custom && !t.aiGenerated);

    const metaByName = {};
    existing.forEach((t) => {
      const nk = normalizeTrophyKey(t.name);
      if (nk) metaByName[nk] = t;
    });

    const synced = (rawList || []).map((t, idx) => {
      const prev = metaByName[normalizeTrophyKey(t.name)];
      return {
        id: t.id != null ? String(t.id) : (t.trophyId != null ? String(t.trophyId) : `psn_${idx}`),
        name: t.name || 'Trofeo',
        detail: t.detail || '',
        type: t.type || 'bronze',
        category: (prev && prev.category) || '',
        quickTip: (prev && prev.quickTip) || '',
        targetCount: (prev && Number(prev.targetCount)) || 1,
        rarity: t.rarity || '',
        earned: Boolean(t.earned),
        earnedDate: t.earnedDate || '',
        icon: t.icon || '',
        hidden: Boolean(t.hidden),
        dlc: t.dlc || false,
        trophyGroupId: t.trophyGroupId || 'default',
        missable: Boolean(prev && prev.missable),
        online: Boolean(prev && prev.online),
        custom: false,
        aiGenerated: false
      };
    });
    state.trophiesByGame[gameKey] = [...synced, ...customOnes];
    const dlcCount = synced.filter((t) => Boolean(t.dlc)).length;
    setTrophyMeta(gameKey, {
      ...prevMeta,
      note: `Sincronizado desde PSN (${synced.length - dlcCount} base${dlcCount > 0 ? ` · ${dlcCount} DLC` : ''})`,
      sourceType: 'psn',
      generatedAt: new Date().toISOString()
    });
    recalculateGameProgressFromTrophies(g.id, false);
    await saveState();
    notify(`Sincronizados ${synced.length} trofeos de PSN`, 'success');
  } catch (err) {
    notify(err.message || 'No se pudieron importar los trofeos desde PSN', 'error');
  } finally {
    trophyUIState.loadingGameId = null;
    onDone();
  }
}

export async function enrichGameTrophiesWithAI(gameId, onDone) {
  const g = getGameById(gameId);
  if (!g) return;
  const gameKey = String(g.id);
  const list = state.trophiesByGame[gameKey] || [];
  if (!list.length) {
    notify('Primero sincroniza o genera la lista de trofeos', 'error');
    return;
  }

  trophyUIState.enrichingGameId = gameKey;
  onDone();
  try {
    const payload = list.slice(0, 65).map((t) => ({
      id: String(t.id),
      type: t.type || 'bronze',
      name: t.name || '',
      detail: t.detail || ''
    }));
    const res = await callApi('enriquecerTrofeosConIA', [g.title, g.platform, payload]);
    const tags = (res && Array.isArray(res.tags)) ? res.tags : [];
    const byId = {};
    tags.forEach((tg) => { byId[String(tg.id)] = tg; });

    let taggedCount = 0;
    let missablesFound = 0;
    list.forEach((t) => {
      const info = byId[String(t.id)];
      if (!info) return;
      if (info.category) t.category = info.category;
      t.missable = Boolean(info.missable);
      t.online = Boolean(info.online);
      if (info.quickTip) t.quickTip = info.quickTip;
      if (Number(info.targetCount) > 1) t.targetCount = Number(info.targetCount);
      taggedCount++;
      if (t.missable) missablesFound++;
    });

    const prevMeta = getTrophyMeta(gameKey) || {};
    setTrophyMeta(gameKey, {
      ...prevMeta,
      sources: (res && res.sources) || prevMeta.sources || [],
      grounded: Boolean(res && res.grounded),
      enrichedAt: (res && res.generatedAt) || new Date().toISOString()
    });
    await saveState();
    notify(`Clasificados ${taggedCount} trofeos (${missablesFound} perdibles detectados)`, 'success');
  } catch (err) {
    notify(err.message || 'No se pudieron clasificar los trofeos con IA', 'error');
  } finally {
    trophyUIState.enrichingGameId = null;
    onDone();
  }
}

export async function generateTrophyListWithAI(gameId, force, onDone) {
  const g = getGameById(gameId);
  if (!g) return;
  const gameKey = String(g.id);
  const existing = state.trophiesByGame[gameKey] || [];

  trophyUIState.generatingListGameId = gameKey;
  onDone();
  try {
    const res = await callApi('generarListaTrofeosIA', [g.title, g.platform]);
    const aiList = (res && Array.isArray(res.trophies)) ? res.trophies : [];
    if (!aiList.length) throw new Error('No se pudo obtener la lista real de trofeos/hitos.');

    const prevByName = {};
    existing.forEach((t) => {
      const nk = normalizeTrophyKey(t.name);
      if (nk) prevByName[nk] = t;
    });
    const manualOnly = existing.filter((t) => t.custom && !t.aiGenerated);

    const merged = aiList.map((t) => {
      const prev = prevByName[normalizeTrophyKey(t.name)];
      return {
        ...t,
        earned: prev ? Boolean(prev.earned) : false,
        earnedDate: prev ? (prev.earnedDate || '') : ''
      };
    });

    state.trophiesByGame[gameKey] = [...merged, ...manualOnly];
    setTrophyMeta(gameKey, {
      note: res.note || '',
      sources: res.sources || [],
      grounded: Boolean(res.grounded),
      sourceType: 'ai',
      generatedAt: res.generatedAt || new Date().toISOString()
    });
    recalculateGameProgressFromTrophies(g.id, false);
    await saveState();
    notify(`Lista generada: ${merged.length} ${isNintendo(g) ? 'hitos de 100%' : 'trofeos'} guardados`, 'success');
  } catch (err) {
    notify(err.message || 'Error generando lista con IA', 'error');
  } finally {
    trophyUIState.generatingListGameId = null;
    onDone();
  }
}

export async function fetchTrophyGuideWithAI(gameId, trophyId, force, onDone) {
  const g = getGameById(gameId);
  const list = state.trophiesByGame[String(gameId)] || [];
  const t = list.find((x) => String(x.id) === String(trophyId));
  if (!g || !t) return;

  const uiKey = `${gameId}::${trophyId}`;
  const existing = getTrophyGuide(gameId, t);
  if (existing && !force) {
    trophyUIState.expandedGuides[uiKey] = true;
    onDone();
    return;
  }

  trophyUIState.loadingTrophyGuides[uiKey] = true;
  onDone();
  try {
    const guide = await callApi('obtenerGuiaTrofeoIndividualIA', [
      g.title, g.platform, t.name, t.detail || '', t.type || 'trophy'
    ]);
    setTrophyGuide(gameId, t, guide);
    let updatedTrophy = false;
    if (guide && guide.missable && !t.missable) {
      t.missable = true;
      updatedTrophy = true;
    }
    if (guide && guide.suggestedCounter && Number(guide.suggestedCounter.targetCount) > 1 && (!t.targetCount || t.targetCount <= 1)) {
      t.targetCount = Number(guide.suggestedCounter.targetCount);
      updatedTrophy = true;
    }
    if (updatedTrophy) await saveState();
    trophyUIState.expandedGuides[uiKey] = true;
    notify('Mini-guía guardada en tu dispositivo', 'success');
  } catch (err) {
    notify(err.message || 'No se pudo consultar la guía del trofeo', 'error');
  } finally {
    delete trophyUIState.loadingTrophyGuides[uiKey];
    onDone();
  }
}

export function toggleTrophyGuidePanel(gameId, trophyId) {
  const uiKey = `${gameId}::${trophyId}`;
  trophyUIState.expandedGuides[uiKey] = !trophyUIState.expandedGuides[uiKey];
}

export function recalculateGameProgressFromTrophies(gameId, pushToSheets = true) {
  const g = getGameById(gameId);
  const list = state.trophiesByGame[String(gameId)] || [];
  if (!g || !list.length) return;
  const stats = computeTrophyStats(list);
  const prevStatus = g.status;
  g.progress = stats.pct;

  const noPlat = isNoPlatPs(g);
  const platTrophy = !noPlat ? list.find((t) => t.type === 'platinum') : null;
  if (platTrophy && platTrophy.earned && !isNintendo(g)) {
    g.status = 'Platinado';
    if (!g.completedDate) g.completedDate = new Date().toISOString();
    if (prevStatus !== 'Platinado') {
      celebrate(false);
      logActivity('plat', `¡Platino conseguido en ${g.title}!`, g.id);
    }
  } else if (stats.pct === 100 && (isNintendo(g) || noPlat)) {
    g.status = '100% Completado';
    if (!g.completedDate) g.completedDate = new Date().toISOString();
    if (prevStatus !== '100% Completado') {
      celebrate(isNintendo(g));
      logActivity('plat', `¡100% completado en ${g.title}!`, g.id);
    }
  }

  saveState();
  if (pushToSheets) {
    callApi('updateGameField', [g.id, { progress: g.progress, status: g.status }]).catch(() => {});
  }
}

/* =========================================================
   TROPHY ROOM & TROPHY HALL 3D (Separado: Platinos PS | 100% Switch | 100% PS Sin Platino)
   ========================================================= */
let hallPieces = [];
let hallActiveIdx = 0;

function normalizeEcoTab(eco) {
  if (eco === 'Switch') return 'Switch';
  if (eco === 'PS_NOPLAT') return 'PS_NOPLAT';
  return 'PS';
}

function getFilteredTrophyRoomPieces() {
  const f = state.trophyRoomFilter;
  const activeEco = normalizeEcoTab(f.eco);

  const psPlats = state.games.filter((g) => !isNintendo(g) && !isNoPlatPs(g) && g.status === 'Platinado');
  const sw100 = state.games.filter((g) => isNintendo(g) && g.status === '100% Completado');
  const psNoPlat100 = state.games.filter((g) => isNoPlatPs(g) && g.status === '100% Completado');

  const ecoConquests = activeEco === 'Switch' ? sw100 : (activeEco === 'PS_NOPLAT' ? psNoPlat100 : psPlats);
  let pieces = ecoConquests.map((g, i) => ({ ...g, _num: i + 1, _date: getRealDate(g) }));

  if (f.year !== 'all') pieces = pieces.filter((g) => String(g._date?.getFullYear() || '') === String(f.year));
  if (f.diff === 'hard') pieces = pieces.filter((g) => Number(g.difficulty) >= 7);
  if (f.search.trim()) {
    const q = f.search.trim().toLowerCase();
    pieces = pieces.filter((g) => String(g.title).toLowerCase().includes(q));
  }
  if (f.sort === 'recent') pieces.sort((a, b) => ((b._date?.getTime() || 0) - (a._date?.getTime() || 0)) || (b._num - a._num));
  else if (f.sort === 'hard') pieces.sort((a, b) => (Number(b.difficulty) - Number(a.difficulty)) || (Number(b.duration) - Number(a.duration)));
  else if (f.sort === 'hours') pieces.sort((a, b) => Number(b.duration) - Number(a.duration));
  return { activeEco, psPlats, sw100, psNoPlat100, ecoConquests, pieces };
}

function getEcoBadgeLabel(g, activeEco) {
  if (activeEco === 'Switch') return '100%';
  if (activeEco === 'PS_NOPLAT') return '100% PS';
  return 'PLAT';
}

function renderTrophyRoomBodyHtml(pieces, activeEco) {
  hallPieces = pieces;
  hallActiveIdx = 0;
  const isSwTab = activeEco === 'Switch';
  const isNoPlatTab = activeEco === 'PS_NOPLAT';

  if (!pieces.length) {
    const emptyMsg = isSwTab
      ? 'Sin juegos de Nintendo completados al 100% para este filtro.'
      : (isNoPlatTab ? 'Sin juegos de PlayStation sin platino completados al 100%.' : 'Sin trofeos Platino de PlayStation para este filtro.');
    return `<div class="pd-card p-12 text-center space-y-2">
      <div class="w-11 h-11 rounded-2xl bg-white/[0.04] border border-white/10 text-slate-400 flex items-center justify-center mx-auto">${icon('trophy', 'w-5 h-5')}</div>
      <p class="text-xs text-slate-400">${emptyMsg}</p>
    </div>`;
  }

  const badgeText = getEcoBadgeLabel(pieces[0], activeEco);
  const badgeCls = isSwTab
    ? 'bg-rose-500 text-white'
    : (isNoPlatTab ? 'bg-emerald-500 text-[#070911]' : 'bg-yellow-500 text-[#070911]');

  if (state.trophyRoomMode === 'timeline') {
    const byYear = {};
    pieces.forEach((g) => {
      const yr = g._date ? String(g._date.getFullYear()) : 'Sin fecha';
      if (!byYear[yr]) byYear[yr] = [];
      byYear[yr].push(g);
    });
    const yearsSorted = Object.keys(byYear).sort((a, b) => {
      if (a === 'Sin fecha') return 1;
      if (b === 'Sin fecha') return -1;
      return Number(b) - Number(a);
    });
    const maxYearCnt = Math.max(1, ...yearsSorted.map((y) => byYear[y].length));
    const barCls = isSwTab ? 'bg-rose-500' : (isNoPlatTab ? 'bg-emerald-400' : 'bg-yellow-400');

    return `
      <div class="space-y-5">
        <div class="pd-card p-5 space-y-3.5">
          <div class="flex items-center justify-between">
            <h3 class="font-display text-sm font-bold text-white">Evolución anual (${isSwTab ? '100% Switch' : (isNoPlatTab ? '100% PS Sin Platino' : 'Platinos PlayStation')})</h3>
            <span class="text-xs font-mono text-slate-400">${pieces.length} totales</span>
          </div>
          <div class="space-y-2.5">
            ${yearsSorted.map((yr) => {
              const cnt = byYear[yr].length;
              const pct = Math.round((cnt / maxYearCnt) * 100);
              return `
                <div class="flex items-center gap-3 text-xs">
                  <span class="font-mono font-bold text-slate-300 w-16 shrink-0">${esc(yr)}</span>
                  <div class="flex-1 h-2.5 rounded-full bg-white/[0.06] overflow-hidden">
                    <div class="bar-fill h-full rounded-full ${barCls}" style="width:${pct}%"></div>
                  </div>
                  <span class="font-mono font-bold text-white w-8 text-right shrink-0">${cnt}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <div class="space-y-4">
          ${yearsSorted.map((yr) => `
            <div class="pd-card overflow-hidden">
              <div class="px-5 py-3 bg-[#0B0E19] border-b border-white/[0.06] flex items-center justify-between">
                <span class="font-display text-sm font-bold text-white">${esc(yr)}</span>
                <span class="text-xs font-mono text-slate-400">${byYear[yr].length} conquista${byYear[yr].length > 1 ? 's' : ''}</span>
              </div>
              <div class="divide-y divide-white/[0.05]">
                ${byYear[yr].map((g) => `
                  <div onclick="PlatDex.openGame('${esc(g.id)}')" class="px-5 py-3 hover:bg-[#161C30] flex items-center gap-3.5 cursor-pointer transition">
                    <span class="font-mono text-xs font-bold text-slate-500 w-8 shrink-0">#${String(g._num).padStart(2, '0')}</span>
                    <div class="w-10 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCover(g, 'w-full h-full')}</div>
                    <div class="min-w-0 flex-1">
                      <p class="font-display text-sm font-bold text-white truncate">${esc(g.title)}</p>
                      <p class="text-[11px] font-mono text-slate-400 mt-0.5">${esc(g.platform)} · ${g.duration || 0}h · Dif. ${g.difficulty || '-'}/10</p>
                    </div>
                    <div class="text-right shrink-0 space-y-1">
                      <span class="inline-block text-[10px] font-extrabold px-2 py-0.5 rounded-md ${badgeCls}">${badgeText}</span>
                      ${g._date ? `<p class="text-[10px] font-mono text-slate-500">${formatShortDate(g._date)}</p>` : ''}
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  if (state.trophyRoomMode === 'grid') {
    return `
      <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
        ${pieces.map((g) => `
          <div onclick="PlatDex.openGame('${esc(g.id)}')" class="poster-card ${activeEco === 'PS' ? 'is-platinum plat-holo' : 'plat-holo'} cursor-pointer group">
            <div class="relative aspect-[2/3] bg-[#0B0E19] overflow-hidden">
              ${renderCover(g, 'w-full h-full group-hover:scale-105 transition duration-500')}
              <div class="absolute inset-0 bg-gradient-to-t from-[#070911] via-[#070911]/25 to-transparent"></div>
              <span class="absolute top-2 left-2 font-mono text-[10px] font-bold bg-[#070911]/85 px-1.5 py-0.5 rounded-md border border-white/10 text-slate-200">#${String(g._num).padStart(2, '0')}</span>
              <span class="absolute top-2 right-2 text-[9px] font-extrabold px-1.5 py-0.5 rounded-md ${badgeCls}">${badgeText}</span>
              <div class="absolute bottom-2.5 inset-x-2.5">
                <h4 class="font-display text-xs font-bold text-white line-clamp-2 leading-tight">${esc(g.title)}</h4>
                <p class="text-[10px] font-mono text-slate-400 mt-0.5">${g._date ? formatShortDate(g._date) + ' · ' : ''}Dif. ${g.difficulty || '-'}/10</p>
              </div>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  return `
    <div class="hall-stage">
      <div id="hall-ambient" class="hall-ambient" style="background-image:${cleanCoverUrl(pieces[0]) ? `url('${esc(cleanCoverUrl(pieces[0]))}')` : 'none'}"></div>
      <div class="absolute inset-0 bg-gradient-to-t from-[#070911] via-black/30 to-black/40 pointer-events-none"></div>
      <div class="relative z-10 flex items-center justify-between px-5 pt-4">
        <span id="hall-counter" class="text-xs font-mono font-bold ${isSwTab ? 'text-rose-300' : (isNoPlatTab ? 'text-emerald-300' : 'text-yellow-300')} bg-[#070911]/80 px-3 py-1 rounded-full border border-white/10">#01 / ${String(pieces.length).padStart(2, '0')}</span>
        <div class="flex gap-2">
          <button type="button" onclick="PlatDex.stepHall(-1)" class="w-8 h-8 rounded-full bg-[#070911]/80 hover:bg-violet-600 text-white border border-white/15 flex items-center justify-center transition" aria-label="Anterior">${icon('arrowLeft', 'w-4 h-4')}</button>
          <button type="button" onclick="PlatDex.stepHall(1)" class="w-8 h-8 rounded-full bg-[#070911]/80 hover:bg-violet-600 text-white border border-white/15 flex items-center justify-center transition" aria-label="Siguiente">${icon('arrowRight', 'w-4 h-4')}</button>
        </div>
      </div>
      <div id="hall-track" class="relative z-10 hall-track no-scrollbar" onscroll="PlatDex.onHallScroll()">
        ${pieces.map((g, idx) => `
          <div data-idx="${idx}" onclick="PlatDex.focusHallCard(${idx})" class="hall-card ${idx === 0 ? 'is-active' : ''} cursor-pointer">
            <div class="hall-frame plat-holo relative aspect-[2/3] rounded-2xl overflow-hidden bg-[#070911] border border-white/15">
              ${renderCover(g, 'w-full h-full')}
              <span class="absolute top-2.5 left-2.5 font-mono text-[10px] font-bold bg-[#070911]/85 px-2 py-0.5 rounded-md">#${String(g._num).padStart(2, '0')}</span>
              <span class="absolute top-2.5 right-2.5 text-[10px] font-extrabold px-2 py-0.5 rounded-md ${badgeCls}">${badgeText}</span>
            </div>
          </div>
        `).join('')}
      </div>
      <div id="hall-caption" class="relative z-10 px-6 pb-6 text-center space-y-1.5">
        ${renderHallCaptionHtml(pieces[0], activeEco)}
      </div>
    </div>
  `;
}

export function updateTrophyRoomListOnly() {
  const container = document.getElementById('trophy-room-content-root');
  if (!container) return false;
  const { activeEco, pieces } = getFilteredTrophyRoomPieces();
  container.innerHTML = renderTrophyRoomBodyHtml(pieces, activeEco);
  return true;
}

export function renderTrophyRoom() {
  const f = state.trophyRoomFilter;
  const { activeEco, psPlats, sw100, psNoPlat100, ecoConquests, pieces } = getFilteredTrophyRoomPieces();
  const stats = getPlayerStats();
  const isSwTab = activeEco === 'Switch';
  const isNoPlatTab = activeEco === 'PS_NOPLAT';
  const years = Array.from(new Set(ecoConquests.map((g) => getRealDate(g)?.getFullYear()).filter(Boolean))).sort((a, b) => b - a);
  const et = (state.psnProfile && state.psnProfile.earnedTrophies) || {};
  const curator = isSwTab ? state.curatorSW : state.curatorPS;

  const avatarUrl = state.profile.avatar || (state.psnProfile && state.psnProfile.avatar) || '';
  const playerName = state.profile.name || 'lQuackBertol';
  const playingNow = state.games.find((g) => g.status === 'Jugando') || null;
  const latestPlat = psPlats.slice().sort((a, b) => (getRealDate(b)?.getTime() || 0) - (getRealDate(a)?.getTime() || 0))[0] || null;
  const bannerCover = cleanCoverUrl(playingNow || latestPlat);

  const ecoHours = ecoConquests.reduce((sum, g) => sum + (Number(g.duration) || 0), 0);
  const ecoAvgDiff = ecoConquests.length
    ? (ecoConquests.reduce((sum, g) => sum + (Number(g.difficulty) || 0), 0) / ecoConquests.length).toFixed(1)
    : '-';

  const totalPsnTrophies = (Number(et.platinum) || 0) + (Number(et.gold) || 0) + (Number(et.silver) || 0) + (Number(et.bronze) || 0);
  const rankTitle = (curator && curator.archetype)
    || (psPlats.length >= 50 ? 'Leyenda del Platino' : psPlats.length >= 20 ? 'Cazador Veterano' : 'Completista en Ascenso');

  return `
    <div class="space-y-6">
      <section class="hero-spotlight">
        ${bannerCover ? `<div class="absolute inset-0 bg-cover bg-center opacity-20 blur-2xl scale-110 pointer-events-none" style="background-image:url('${esc(bannerCover)}')"></div>` : ''}
        <div class="absolute inset-0 bg-gradient-to-r from-[#090C17] via-[#101426]/92 to-[#141930]/75 pointer-events-none"></div>

        <div class="relative z-10 p-6 md:p-8 space-y-6">
          <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div class="flex flex-col sm:flex-row sm:items-center gap-5 min-w-0">
              <div class="profile-avatar-ring w-20 h-20 sm:w-24 sm:h-24 shrink-0">
                <div class="w-full h-full rounded-full overflow-hidden bg-[#0B0E19] flex items-center justify-center font-display text-2xl font-extrabold text-violet-200">
                  ${avatarUrl
                    ? `<img src="${esc(avatarUrl)}" referrerpolicy="no-referrer" class="w-full h-full object-cover">`
                    : esc(playerName.slice(0, 2).toUpperCase())}
                </div>
              </div>
              <div class="min-w-0 space-y-2">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-violet-500/20 text-violet-200 border border-violet-400/35">${esc(rankTitle)}</span>
                  ${state.psnProfile?.trophyLevel ? `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-yellow-500/15 text-yellow-300 border border-yellow-400/35">PSN Nivel ${state.psnProfile.trophyLevel}</span>` : ''}
                  ${totalPsnTrophies > 0 ? `<span class="text-[11px] font-mono text-slate-400">${totalPsnTrophies.toLocaleString()} trofeos PSN</span>` : ''}
                </div>
                <h1 class="font-display text-2xl sm:text-4xl font-extrabold text-white tracking-tight truncate">${esc(playerName)}</h1>
                <div class="flex items-center gap-3 max-w-xs">
                  <span class="text-[11px] font-mono font-bold text-violet-300 shrink-0">NV. ${stats.level}</span>
                  <div class="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                    <div class="bar-fill h-full rounded-full bg-gradient-to-r from-violet-600 via-sky-400 to-yellow-400" style="width:${stats.levelProgress}%"></div>
                  </div>
                  <span class="text-[10px] font-mono text-slate-400 shrink-0">${stats.xp.toLocaleString()} XP</span>
                </div>
              </div>
            </div>

            ${playingNow ? `
              <button type="button" onclick="PlatDex.openGame('${esc(playingNow.id)}', 'trophies')" class="group text-left p-3.5 rounded-2xl bg-[#0B0E19]/90 hover:bg-[#161C30] border border-white/10 hover:border-violet-400/45 transition flex items-center gap-3.5 shrink-0 max-w-sm">
                <div class="w-11 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/15">${renderCover(playingNow, 'w-full h-full')}</div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Jugando ahora</span>
                  </div>
                  <p class="font-display text-xs font-bold text-white truncate mt-0.5 group-hover:text-violet-300 transition">${esc(playingNow.title)}</p>
                  <p class="text-[10px] font-mono text-slate-400 mt-0.5">${esc(playingNow.platform)} · ${playingNow.progress || 0}%</p>
                </div>
                <span class="text-slate-500 group-hover:text-white transition">${icon('arrowRight', 'w-4 h-4')}</span>
              </button>
            ` : ''}
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-3.5 pt-1">
            <button type="button" onclick="PlatDex.setTrophyRoomFilter('eco', 'PS')" class="text-left p-4 rounded-2xl border transition ${activeEco === 'PS' ? 'bg-yellow-500/12 border-yellow-400/50 shadow-lg shadow-yellow-500/10' : 'bg-[#0B0E19]/80 border-white/[0.07] hover:border-yellow-400/35'}">
              <div class="flex items-center justify-between">
                <span class="text-[10px] font-bold uppercase tracking-wider text-yellow-300">Platinos PlayStation</span>
                ${trophySvg('platinum', 'w-4 h-4')}
              </div>
              <p class="font-display text-3xl font-extrabold font-mono text-white mt-1.5">${psPlats.length}</p>
              <div class="flex items-center gap-3 mt-2 text-[11px] font-mono text-slate-300">
                <span class="inline-flex items-center gap-1">${trophySvg('gold', 'w-3.5 h-3.5')}${et.gold ?? '-'}</span>
                <span class="inline-flex items-center gap-1">${trophySvg('silver', 'w-3.5 h-3.5')}${et.silver ?? '-'}</span>
                <span class="inline-flex items-center gap-1">${trophySvg('bronze', 'w-3.5 h-3.5')}${et.bronze ?? '-'}</span>
              </div>
            </button>

            <button type="button" onclick="PlatDex.setTrophyRoomFilter('eco', 'Switch')" class="text-left p-4 rounded-2xl border transition ${isSwTab ? 'bg-rose-500/12 border-rose-400/55 shadow-lg shadow-rose-500/10' : 'bg-[#0B0E19]/80 border-white/[0.07] hover:border-rose-400/35'}">
              <div class="flex items-center justify-between">
                <span class="text-[10px] font-bold uppercase tracking-wider text-rose-400">100% Nintendo Switch</span>
                <span class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 font-mono text-[10px] font-bold">100%</span>
              </div>
              <p class="font-display text-3xl font-extrabold font-mono text-white mt-1.5">${sw100.length}</p>
              <p class="text-[11px] text-slate-400 mt-2">Switch / Switch 2 · Independiente</p>
            </button>

            <button type="button" onclick="PlatDex.setTrophyRoomFilter('eco', 'PS_NOPLAT')" class="text-left p-4 rounded-2xl border transition ${isNoPlatTab ? 'bg-emerald-500/12 border-emerald-400/55 shadow-lg shadow-emerald-500/10' : 'bg-[#0B0E19]/80 border-white/[0.07] hover:border-emerald-400/35'}">
              <div class="flex items-center justify-between">
                <span class="text-[10px] font-bold uppercase tracking-wider text-emerald-300">100% PS Sin Platino</span>
                <span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold">PSN</span>
              </div>
              <p class="font-display text-3xl font-extrabold font-mono text-white mt-1.5">${psNoPlat100.length}</p>
              <p class="text-[11px] text-slate-400 mt-2">PS4 / PS5 sin trofeo Platino</p>
            </button>
          </div>

          ${(curator && activeEco === 'PS') ? `
            <div class="rounded-2xl bg-[#0B0E19]/75 border border-white/[0.07] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p class="text-xs text-slate-300 leading-relaxed"><span class="text-yellow-300 font-semibold">Placa del Salón:</span> ${esc(curator.plaque || '')}</p>
              <button type="button" onclick="PlatDex.refreshCuratorPlaque()" class="pd-btn pd-btn-secondary !py-1.5 !px-3 shrink-0">${icon('sparkles', 'w-3.5 h-3.5 text-violet-300')}<span>Actualizar placa</span></button>
            </div>
          ` : ''}
        </div>
      </section>

      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <div class="pd-subtabs !p-1">
            <button type="button" onclick="PlatDex.setTrophyRoomMode('grid')" class="pd-subtab !py-1.5 !px-3 ${state.trophyRoomMode === 'grid' ? 'is-active' : ''}">${icon('grid', 'w-3.5 h-3.5')}<span>Vitrina</span></button>
            <button type="button" onclick="PlatDex.setTrophyRoomMode('hall')" class="pd-subtab !py-1.5 !px-3 ${state.trophyRoomMode === 'hall' ? 'is-active' : ''}">${icon('award', 'w-3.5 h-3.5')}<span>Salón 3D</span></button>
            <button type="button" onclick="PlatDex.setTrophyRoomMode('timeline')" class="pd-subtab !py-1.5 !px-3 ${state.trophyRoomMode === 'timeline' ? 'is-active' : ''}">${icon('chart', 'w-3.5 h-3.5')}<span>Evolución</span></button>
          </div>
          <span class="hidden md:inline text-xs font-mono text-slate-400">${ecoConquests.length} títulos · ${ecoHours.toLocaleString()}h · Dif. ${ecoAvgDiff}/10</span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <input type="text" id="trophy-room-search-input" value="${esc(f.search)}" oninput="PlatDex.setTrophyRoomFilter('search', this.value)" placeholder="Buscar en vitrina..." class="pd-input w-44">
          ${years.length ? `
            <select onchange="PlatDex.setTrophyRoomFilter('year', this.value)" class="pd-input">
              <option value="all" ${f.year === 'all' ? 'selected' : ''}>Todos los años</option>
              ${years.map((y) => `<option value="${y}" ${String(f.year) === String(y) ? 'selected' : ''}>${y}</option>`).join('')}
            </select>
          ` : ''}
          <select onchange="PlatDex.setTrophyRoomFilter('sort', this.value)" class="pd-input">
            <option value="recent" ${f.sort === 'recent' ? 'selected' : ''}>Más recientes</option>
            <option value="order" ${f.sort === 'order' ? 'selected' : ''}>Cronológico</option>
            <option value="hard" ${f.sort === 'hard' ? 'selected' : ''}>Más difíciles</option>
            <option value="hours" ${f.sort === 'hours' ? 'selected' : ''}>Más horas</option>
          </select>
        </div>
      </div>

      <div id="trophy-room-content-root">
        ${renderTrophyRoomBodyHtml(pieces, activeEco)}
      </div>
    </div>
  `;
}

function renderHallCaptionHtml(g, activeEco) {
  if (!g) return '';
  const isSwTab = activeEco === 'Switch';
  const isNoPlatTab = activeEco === 'PS_NOPLAT';
  const subLabel = isSwTab ? '100% Completado' : (isNoPlatTab ? '100% PS (Sin Platino)' : 'Trofeo Platino');
  const accentCls = isSwTab ? 'text-rose-400' : (isNoPlatTab ? 'text-emerald-300' : 'text-violet-300');
  const btnCls = isSwTab ? 'bg-rose-500 hover:bg-rose-500/85 text-white' : (isNoPlatTab ? 'bg-emerald-500 hover:bg-emerald-500/85 text-[#070911]' : 'bg-violet-600 hover:bg-violet-500 hover:text-white text-white');

  return `
    <p class="text-[11px] font-bold uppercase tracking-wider ${accentCls}">${esc(g.platform)} · ${subLabel}${g._date ? ' · ' + formatShortDate(g._date) : ''}</p>
    <h3 class="text-xl font-extrabold text-slate-100">${esc(g.title)}</h3>
    <p class="text-xs font-mono text-slate-400">Dificultad ${g.difficulty || '-'}/10 · ${g.duration || 0} horas</p>
    <div class="pt-2"><button type="button" onclick="PlatDex.openGame('${esc(g.id)}')" class="px-4 py-1.5 rounded-xl ${btnCls} text-xs font-bold transition">Abrir ficha del juego</button></div>
  `;
}

export function onHallScroll() {
  const track = document.getElementById('hall-track');
  if (!track || !hallPieces.length) return;
  const center = track.scrollLeft + track.clientWidth / 2;
  const cards = track.querySelectorAll('.hall-card');
  let bestIdx = 0;
  let bestDist = Infinity;
  cards.forEach((c, i) => {
    const d = Math.abs(center - (c.offsetLeft + c.offsetWidth / 2));
    if (d < bestDist) { bestDist = d; bestIdx = i; }
  });
  if (bestIdx !== hallActiveIdx) {
    hallActiveIdx = bestIdx;
    cards.forEach((c, i) => c.classList.toggle('is-active', i === bestIdx));
    const g = hallPieces[bestIdx];
    const amb = document.getElementById('hall-ambient');
    if (amb) amb.style.backgroundImage = cleanCoverUrl(g) ? `url('${cleanCoverUrl(g)}')` : 'none';
    const cnt = document.getElementById('hall-counter');
    if (cnt) cnt.innerText = `#${String(g._num).padStart(2, '0')} / ${String(hallPieces.length).padStart(2, '0')}`;
    const cap = document.getElementById('hall-caption');
    if (cap) cap.innerHTML = renderHallCaptionHtml(g, normalizeEcoTab(state.trophyRoomFilter.eco));
  }
}

export function focusHallCard(idx) {
  if (idx === hallActiveIdx && hallPieces[idx]) {
    window.PlatDex.openGame(hallPieces[idx].id);
    return;
  }
  const track = document.getElementById('hall-track');
  const card = track && track.querySelector(`[data-idx="${idx}"]`);
  if (card) card.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

export function stepHall(dir) {
  const next = Math.max(0, Math.min(hallPieces.length - 1, hallActiveIdx + dir));
  focusHallCard(next);
}

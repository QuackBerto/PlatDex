import { PLATFORMS, YT_STATUSES } from './config.js';
import { state, getGameById, getGameMeta, isNintendo } from './store.js';
import { esc, icon, renderCover, cleanCoverUrl, platformBadge, statusBadge, ytStatusBadge, formatShortDate } from './ui.js';

export const ytUI = {
  tab: 'pipeline',       // pipeline | radar | eval | formats | arena
  pipelineFilter: 'all', // all | planned | recording | recorded | published
  eco: 'PS',             // PS | Switch | ALL
  loadingRadar: false,
  loadingEval: false,
  loadingFormats: false,

  // Evaluator form state
  evalMode: 'library',   // library | custom
  evalGameId: '',
  evalCustomTitle: '',
  evalCustomPlatform: 'PS5',
  activeEvalResult: null,

  // Arena (Torneo 1v1 + Ruleta Pro + Modo Grabación)
  arenaMode: 'tournament', // tournament | roulette
  arenaFilter: 'all',      // all | short | hard | started | redemption | ps5 | ps4 | nintendo
  cleanMode: false,

  // Tournament state: { size, roundName, roundIndex, matchIndex, pairs, nextRound, winnerId, history }
  tournament: null,

  // Animated Roulette state
  rouletteSpinning: false,
  roulettePreviewId: null,
  rouletteWinnerId: null
};

function safeExternalUrl(url) {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s) ? s : '';
}

function renderSourcesRow(sources, grounded, generatedAt) {
  const valid = (Array.isArray(sources) ? sources : []).filter((s) => safeExternalUrl(s && s.url));
  if (!valid.length && !generatedAt) return '';
  return `
    <div class="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${grounded ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30' : 'bg-white/5 text-slate-400 border border-white/10'}">
          ${grounded ? 'Verificado con Google Search' : 'Analizado con Gemini IA'}
        </span>
        ${valid.map((s) => `
          <a href="${esc(safeExternalUrl(s.url))}" target="_blank" rel="noopener noreferrer" class="px-2 py-0.5 rounded-md bg-[#111524] hover:bg-[#1E2640] border border-white/[0.08] text-violet-300 hover:underline truncate max-w-[170px]" title="${esc(s.title)}">
            ${esc(s.title)}
          </a>
        `).join('')}
      </div>
      ${generatedAt ? `<span class="font-mono text-[10px]">Actualizado: ${formatShortDate(generatedAt)}</span>` : ''}
    </div>
  `;
}

export function getArenaFilteredPool(filterKey = ytUI.arenaFilter) {
  const notDone = (g) => g.status !== 'Platinado' && g.status !== '100% Completado';
  let pool = state.games.filter((g) => g.status === 'Pendiente' || g.status === 'En pausa');

  if (filterKey === 'short') {
    pool = state.games.filter((g) => notDone(g) && g.status !== 'Abandonado' && Number(g.duration) > 0 && Number(g.duration) <= 15);
  } else if (filterKey === 'hard') {
    pool = state.games.filter((g) => notDone(g) && g.status !== 'Abandonado' && Number(g.difficulty) >= 7);
  } else if (filterKey === 'started') {
    pool = state.games.filter((g) => notDone(g) && Number(g.progress) > 0 && Number(g.progress) < 100);
  } else if (filterKey === 'redemption') {
    pool = state.games.filter((g) => g.status === 'Abandonado' || (g.status === 'En pausa' && Number(g.progress) > 0));
  } else if (filterKey === 'ps5') {
    pool = pool.filter((g) => g.platform === 'PS5');
  } else if (filterKey === 'ps4') {
    pool = pool.filter((g) => g.platform === 'PS4');
  } else if (filterKey === 'nintendo') {
    pool = pool.filter((g) => isNintendo(g));
  }
  return pool;
}

export function renderYouTubeHub() {
  if (ytUI.cleanMode && ytUI.tab === 'arena') {
    return renderCleanRecordingStage();
  }

  const tabs = [
    { id: 'pipeline', label: 'Plan de Grabación', ico: 'clapperboard' },
    { id: 'radar', label: 'Potencial IA', ico: 'sparkles' },
    { id: 'eval', label: '¿Es buen video?', ico: 'target' },
    { id: 'formats', label: 'Retos y Formatos', ico: 'layers' },
    { id: 'arena', label: 'Torneo y Ruleta', ico: 'swords' }
  ];

  return `
    <div class="space-y-5">
      <!-- Hub Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-[0.2em] text-rose-400">Radar de contenido · YouTube</span>
          <h1 class="text-2xl md:text-3xl font-extrabold text-slate-100 tracking-tight mt-0.5">Elige tu próximo video</h1>
        </div>
        <div class="flex items-center gap-2">
          ${ytUI.tab === 'pipeline' ? `
            <button type="button" onclick="PlatDex.ytOpenAddToPipelineModal()" class="pd-btn pd-btn-primary">
              ${icon('plus', 'w-4 h-4')}<span>Añadir juego al plan</span>
            </button>
          ` : (ytUI.tab !== 'eval' && ytUI.tab !== 'arena' ? `
            <div class="pd-subtabs !p-1">
              <button type="button" onclick="PlatDex.ytSetEco('PS')" class="pd-subtab !py-1.5 !px-3 ${ytUI.eco === 'PS' ? 'is-active' : ''}">PlayStation</button>
              <button type="button" onclick="PlatDex.ytSetEco('Switch')" class="pd-subtab !py-1.5 !px-3 ${ytUI.eco === 'Switch' ? '!bg-rose-500 !text-white' : ''}">Switch</button>
              <button type="button" onclick="PlatDex.ytSetEco('ALL')" class="pd-subtab !py-1.5 !px-3 ${ytUI.eco === 'ALL' ? '!bg-[#1E2640] !text-white' : ''}">Todos</button>
            </div>
          ` : '')}
        </div>
      </div>

      <!-- Sub-Tabs -->
      <div class="pd-subtabs no-scrollbar">
        ${tabs.map((t) => `
          <button type="button" onclick="PlatDex.ytSetTab('${t.id}')" class="pd-subtab ${ytUI.tab === t.id ? 'is-active' : ''}">${icon(t.ico, 'w-3.5 h-3.5')}<span>${t.label}</span></button>
        `).join('')}
      </div>

      <!-- Active Tab Body -->
      ${ytUI.tab === 'pipeline' ? renderPipelineTab()
        : ytUI.tab === 'radar' ? renderRadarTab()
        : ytUI.tab === 'eval' ? renderEvaluatorTab()
        : ytUI.tab === 'formats' ? renderFormatsTab()
        : renderArenaTab()}
    </div>
  `;
}

/* =========================================================
   TAB 1: SELECTOR "POTENCIAL YOUTUBE" (IA + GOOGLE SEARCH)
   ========================================================= */
function renderRadarTab() {
  const cached = (state.ytRadarCache && state.ytRadarCache[ytUI.eco]) || null;
  const isLoading = ytUI.loadingRadar;

  const sections = [
    { key: 'hype', title: 'Aprovecha el hype actual', subtitle: 'Juegos que ya tienes y hoy están sonando (remakes, secuelas, series o tendencias)', accent: 'text-rose-400', border: 'border-rose-400/30', badgeBg: 'bg-rose-500/15 text-rose-400' },
    { key: 'efficiency', title: 'Mejor relación Horas / Vistas', subtitle: 'Títulos atractivos y ágiles (~10–25h) para sacar videos constantes sin desaparecer', accent: 'text-emerald-300', border: 'border-emerald-400/30', badgeBg: 'bg-emerald-500/15 text-emerald-300' },
    { key: 'suffering', title: 'Reto extremo / Sufrimiento', subtitle: 'Jefes icónicos o trofeos brutales que generan alto clic y retención', accent: 'text-amber-300', border: 'border-amber-400/30', badgeBg: 'bg-amber-400/15 text-amber-300' },
    { key: 'redemption', title: 'Historias de redención', subtitle: 'Empezados o abandonados ideales para "Volví por el platino que me venció"', accent: 'text-violet-300', border: 'border-violet-400/30', badgeBg: 'bg-violet-600/20 text-violet-300' }
  ];

  return `
    <div class="space-y-5">
      <div class="pd-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-violet-400/25">
        <div class="space-y-1">
          <span class="text-[10px] font-bold uppercase tracking-wider text-violet-300">Gemini AI + Google Search en vivo</span>
          <h2 class="text-base font-bold text-slate-100">Escáner de Potencial YouTube sobre tu Backlog</h2>
          <p class="text-xs text-slate-400 max-w-2xl leading-relaxed">
            Cruza tu lista real de pendientes con tendencias actuales en internet para proponerte los mejores candidatos divididos en <b>Hype</b>, <b>Horas/Vistas</b>, <b>Reto extremo</b> y <b>Redención</b>.
          </p>
        </div>
        <button type="button" ${isLoading ? 'disabled' : ''} onclick="PlatDex.ytScanRadar()" class="shrink-0 px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 hover:text-white disabled:opacity-60 text-white text-xs font-extrabold transition shadow-lg shadow-[#7C3AED]/25">
          ${isLoading ? 'Escaneando tendencias...' : (cached ? 'Volver a escanear (IA)' : 'Escanear mi Backlog (IA)')}
        </button>
      </div>

      ${isLoading ? `
        <div class="pd-card p-12 text-center space-y-3">
          <div class="inline-block w-7 h-7 border-2 border-white/15 border-t-[#A78BFA] rounded-full animate-spin"></div>
          <p class="text-sm font-bold text-slate-100">Buscando tendencias actuales y analizando tu backlog...</p>
          <p class="text-xs text-slate-400">Cruzando tus juegos con Google Search para detectar oportunidades reales de video.</p>
        </div>
      ` : cached ? `
        ${cached.headline ? `
          <div class="pd-card-elevated p-4 border-emerald-400/35 flex items-start gap-3">
            <span class="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-[10px] font-extrabold uppercase shrink-0 mt-0.5">Oportunidad</span>
            <p class="text-xs sm:text-sm font-semibold text-slate-100 leading-relaxed">${esc(cached.headline)}</p>
          </div>
        ` : ''}

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          ${sections.map((sec) => {
            const items = (cached.categories && Array.isArray(cached.categories[sec.key])) ? cached.categories[sec.key] : [];
            return `
              <div class="pd-card p-5 space-y-4 ${sec.border}">
                <div>
                  <h3 class="text-sm font-extrabold ${sec.accent}">${sec.title}</h3>
                  <p class="text-[11px] text-slate-400 mt-0.5">${sec.subtitle}</p>
                </div>
                ${items.length ? `
                  <div class="space-y-3">
                    ${items.map((it) => {
                      const g = getGameById(it.id);
                      if (!g) return '';
                      return `
                        <div class="p-3.5 rounded-xl bg-[#111524] border border-white/[0.07] hover:border-white/[0.18] transition space-y-2.5">
                          <div class="flex items-start gap-3">
                            <div onclick="PlatDex.openGame('${esc(g.id)}')" class="w-14 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/10 cursor-pointer">
                              ${renderCover(g, 'w-full h-full')}
                            </div>
                            <div class="min-w-0 flex-1 space-y-1">
                              <div class="flex items-center justify-between gap-2">
                                <button type="button" onclick="PlatDex.openGame('${esc(g.id)}')" class="text-sm font-bold text-slate-100 hover:text-violet-300 truncate text-left">${esc(g.title)}</button>
                                <span class="px-2 py-0.5 rounded-md font-mono text-[10px] font-extrabold shrink-0 ${sec.badgeBg}">${it.score}/10</span>
                              </div>
                              <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-slate-400">
                                ${platformBadge(g.platform)}
                                <span>${g.duration || 0}h · Dif. ${g.difficulty || '-'}/10</span>
                                ${Number(g.progress) > 0 ? `<span class="text-violet-300">· ${g.progress}%</span>` : ''}
                              </div>
                              <p class="text-xs text-slate-100/90 leading-relaxed pt-0.5">${esc(it.hook)}</p>
                            </div>
                          </div>
                          ${it.titleIdea ? `
                            <div class="rounded-lg bg-[#070911]/80 border border-white/[0.06] px-3 py-2 text-[11px] text-slate-400">
                              <span class="text-violet-300 font-bold">Idea de título:</span> "${esc(it.titleIdea)}"
                            </div>
                          ` : ''}
                          <div class="flex flex-wrap items-center justify-end gap-2">
                            <button type="button" onclick="PlatDex.ytEvaluateFromLibrary('${esc(g.id)}')" class="px-3 py-1.5 rounded-lg bg-[#161C30] hover:bg-[#1E2640] border border-white/10 text-[11px] font-bold text-slate-100 transition">Evaluar a fondo</button>
                            <button type="button" onclick="PlatDex.quickChangeStatus('${esc(g.id)}', 'Jugando')" class="px-3 py-1.5 rounded-lg bg-violet-600/20 hover:bg-violet-600 border border-violet-400/35 text-[11px] font-bold text-violet-300 hover:text-white transition">Elegir para jugar</button>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : `<p class="text-xs text-slate-400 py-4 text-center">Sin candidatos destacados en esta categoría para el filtro actual.</p>`}
              </div>
            `;
          }).join('')}
        </div>

        <div class="pd-card px-5 py-3">${renderSourcesRow(cached.sources, cached.grounded, cached.generatedAt)}</div>
      ` : `
        <div class="pd-card p-10 text-center space-y-3">
          <p class="text-sm font-bold text-slate-100">Aún no has escaneado tu backlog para YouTube</p>
          <p class="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
            Pulsa <b>"Escanear mi Backlog (IA)"</b> para detectar qué juegos que ya tienes en tu colección tienen mejor oportunidad de vistas, retención y tiempo de grabación ahora mismo.
          </p>
        </div>
      `}
    </div>
  `;
}

/* =========================================================
   TAB 2: EVALUADOR "¿ES BUEN JUEGO PARA VIDEO?"
   ========================================================= */
function renderEvaluatorTab() {
  const gamesSorted = state.games.slice().sort((a, b) => a.title.localeCompare(b.title));
  const result = ytUI.activeEvalResult;
  const recentHistory = Array.isArray(state.ytEvalCache) ? state.ytEvalCache : [];
  const isLoading = ytUI.loadingEval;

  const toneMeta = {
    good: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/40',
    info: 'bg-violet-600/20 text-violet-300 border-violet-400/40',
    warn: 'bg-amber-400/15 text-amber-300 border-amber-400/40',
    danger: 'bg-rose-500/15 text-rose-400 border-rose-400/40'
  };

  return `
    <div class="space-y-5">
      <div class="pd-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-slate-100">Evaluador "¿Es buen juego para video?"</h2>
            <p class="text-xs text-slate-400">Evalúa gancho real, saturación en YouTube y riesgo de quemarte antes de grabarlo o comprarlo</p>
          </div>
          <div class="flex bg-[#111524] p-1 rounded-xl border border-white/[0.08] text-xs">
            <button type="button" onclick="PlatDex.ytSetEvalMode('library')" class="px-3 py-1.5 rounded-lg font-bold transition ${ytUI.evalMode === 'library' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'}">De mi biblioteca</button>
            <button type="button" onclick="PlatDex.ytSetEvalMode('custom')" class="px-3 py-1.5 rounded-lg font-bold transition ${ytUI.evalMode === 'custom' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'}">Juego externo</button>
          </div>
        </div>

        <form onsubmit="PlatDex.ytRunEvaluation(event)" class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          ${ytUI.evalMode === 'library' ? `
            <select id="yt-eval-select" onchange="PlatDex.ytSetEvalGameId(this.value)" required class="pd-input sm:col-span-9">
              <option value="">Selecciona un juego de tu biblioteca...</option>
              ${gamesSorted.map((g) => `<option value="${esc(g.id)}" ${String(ytUI.evalGameId) === String(g.id) ? 'selected' : ''}>${esc(g.title)} (${esc(g.platform)} · ${g.status})</option>`).join('')}
            </select>
          ` : `
            <input type="text" id="yt-eval-title" value="${esc(ytUI.evalCustomTitle)}" required placeholder="Escribe cualquier juego (ej. Sekiro, Astro Bot, Balatro...)" class="pd-input sm:col-span-6">
            <select id="yt-eval-platform" class="pd-input sm:col-span-3">
              ${PLATFORMS.map((p) => `<option value="${p}" ${ytUI.evalCustomPlatform === p ? 'selected' : ''}>${p}</option>`).join('')}
            </select>
          `}
          <button type="submit" ${isLoading ? 'disabled' : ''} class="sm:col-span-3 py-2.5 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 hover:text-white disabled:opacity-60 text-white text-xs font-extrabold transition">
            ${isLoading ? 'Evaluando...' : 'Evaluar para YT'}
          </button>
        </form>
      </div>

      ${isLoading ? `
        <div class="pd-card p-10 text-center space-y-2.5">
          <div class="inline-block w-6 h-6 border-2 border-white/15 border-t-[#A78BFA] rounded-full animate-spin"></div>
          <p class="text-xs font-semibold text-slate-100">Analizando interés en YouTube, duración real y riesgo de farmeo con Google Search...</p>
        </div>
      ` : result ? `
        <div class="pd-card p-5 sm:p-6 space-y-5 border-violet-400/30">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/[0.06] pb-4">
            <div class="flex items-center gap-3.5 min-w-0">
              ${result.gameId && getGameById(result.gameId) ? `
                <div onclick="PlatDex.openGame('${esc(result.gameId)}')" class="w-14 aspect-[2/3] rounded-xl overflow-hidden shrink-0 border border-white/15 cursor-pointer">
                  ${renderCover(getGameById(result.gameId), 'w-full h-full')}
                </div>
              ` : ''}
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-2">
                  ${platformBadge(result.platform)}
                  <span class="px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${toneMeta[result.tone] || toneMeta.info}">${esc(result.verdict)}</span>
                </div>
                <h3 class="text-xl font-extrabold text-slate-100 truncate">${esc(result.title)}</h3>
                <p class="text-xs font-mono text-slate-400">${esc(result.estimatedHours)} · Dif. ${esc(result.difficulty)} · Formato ideal: <b class="text-slate-100">${esc(result.bestFormat)}</b></p>
              </div>
            </div>
            <div class="shrink-0 bg-[#070911] border border-white/10 rounded-2xl px-4 py-3 text-center">
              <p class="text-[10px] uppercase tracking-wider text-slate-400">Nota YT</p>
              <p class="text-2xl font-extrabold font-mono text-violet-300">${result.score}<span class="text-xs text-slate-400">/10</span></p>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div class="rounded-xl bg-[#111524] border border-white/[0.07] p-4 space-y-1.5">
              <p class="text-[10px] font-bold uppercase tracking-wider text-violet-300">Gancho real del video</p>
              <p class="text-xs text-slate-100/90 leading-relaxed">${esc(result.hook)}</p>
            </div>
            <div class="rounded-xl bg-[#111524] border border-white/[0.07] p-4 space-y-1.5">
              <p class="text-[10px] font-bold uppercase tracking-wider text-amber-300">Interés y saturación en YT</p>
              <p class="text-xs text-slate-100/90 leading-relaxed">${esc(result.saturation)}</p>
            </div>
            <div class="rounded-xl bg-[#111524] border ${result.burnoutLevel === 'Alto' ? 'border-rose-400/35' : 'border-white/[0.07]'} p-4 space-y-1.5">
              <div class="flex items-center justify-between">
                <p class="text-[10px] font-bold uppercase tracking-wider ${result.burnoutLevel === 'Alto' ? 'text-rose-400' : (result.burnoutLevel === 'Bajo' ? 'text-emerald-300' : 'text-amber-300')}">Riesgo de quemarte</p>
                <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white/10 text-slate-100">${esc(result.burnoutLevel)}</span>
              </div>
              <p class="text-xs text-slate-100/90 leading-relaxed">${esc(result.burnoutRisk)}</p>
            </div>
          </div>

          ${result.titleAngles && result.titleAngles.length ? `
            <div class="space-y-2">
              <p class="text-[10px] font-bold uppercase tracking-wider text-slate-400">3 ángulos de título / premisa</p>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                ${result.titleAngles.map((ang, i) => `
                  <div class="rounded-xl bg-[#0B0E19] border border-white/[0.07] p-3 text-xs text-slate-100 leading-snug">
                    <span class="font-mono text-violet-300 font-bold mr-1">#${i + 1}</span>${esc(ang)}
                  </div>
                `).join('')}
              </div>
            </div>
          ` : ''}

          ${renderSourcesRow(result.sources, result.grounded, result.generatedAt)}
        </div>
      ` : ''}

      <!-- Recent Evaluations History -->
      ${recentHistory.length ? `
        <div class="space-y-2.5">
          <h3 class="text-xs font-bold uppercase tracking-wider text-slate-400">Evaluaciones recientes (${recentHistory.length})</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            ${recentHistory.slice(0, 6).map((item, idx) => `
              <button type="button" onclick="PlatDex.ytOpenSavedEval(${idx})" class="pd-card hover:bg-[#1E2640] p-3.5 text-left transition flex items-center justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-xs font-bold text-slate-100 truncate">${esc(item.title)}</p>
                  <p class="text-[10px] font-mono text-slate-400 mt-0.5">${esc(item.platform)} · ${esc(item.verdict)}</p>
                </div>
                <span class="font-mono text-sm font-extrabold text-violet-300 shrink-0">${item.score}/10</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

/* =========================================================
   TAB 3: GENERADOR DE RETOS Y VIDEOS TEMÁTICOS
   ========================================================= */
function buildInstantLocalFormats() {
  const eco = ytUI.eco;
  const pool = state.games.filter((g) => {
    const isSw = isNintendo(g);
    if (eco === 'PS' && isSw) return false;
    if (eco === 'Switch' && !isSw) return false;
    return g.status !== 'Platinado' && g.status !== '100% Completado';
  });

  const formats = [];

  // 1. Contraste: Más fácil vs Más difícil
  const activePool = pool.filter((g) => g.status !== 'Abandonado' && Number(g.difficulty) > 0);
  const easiest = activePool.slice().sort((a, b) => (Number(a.difficulty) - Number(b.difficulty)) || (Number(a.duration) - Number(b.duration)))[0];
  const hardest = activePool.slice().sort((a, b) => (Number(b.difficulty) - Number(a.difficulty)) || (Number(b.duration) - Number(a.duration)))[0];
  if (easiest && hardest && String(easiest.id) !== String(hardest.id)) {
    formats.push({
      badge: 'Contraste',
      title: `El ${eco === 'Switch' ? '100%' : 'Platino'} más fácil vs. el más difícil de mi backlog`,
      premise: `Contrasta la experiencia relajada de ${easiest.title} (Dif. ${easiest.difficulty}/10) contra el reto extremo de ${hardest.title} (Dif. ${hardest.difficulty}/10) en un solo video.`,
      hours: `${(Number(easiest.duration) || 0) + (Number(hardest.duration) || 0)}h est.`,
      games: [easiest, hardest]
    });
  }

  // 2. Limpieza de casi terminados (70% - 99%)
  const almost = pool.filter((g) => Number(g.progress) >= 70 && Number(g.progress) < 100)
    .sort((a, b) => Number(b.progress) - Number(a.progress))
    .slice(0, 4);
  if (almost.length >= 2) {
    formats.push({
      badge: 'Limpieza',
      title: `Rematando ${almost.length} juegos que dejé a punto del ${eco === 'Switch' ? '100%' : 'Platino'}`,
      premise: 'Video dinámico lleno de satisfacciones rápidas cerrando títulos que ya llevan más del 70% de avance.',
      hours: 'Rápido',
      games: almost
    });
  }

  // 3. Maratón de fin de semana (cortos <= 14h)
  const shorts = activePool.filter((g) => Number(g.duration) > 0 && Number(g.duration) <= 14)
    .sort((a, b) => Number(a.duration) - Number(b.duration))
    .slice(0, 3);
  if (shorts.length >= 3) {
    const sumH = shorts.reduce((s, g) => s + (Number(g.duration) || 0), 0);
    formats.push({
      badge: 'Maratón',
      title: `Completando ${shorts.length} juegos cortos en un solo fin de semana`,
      premise: 'Formato tipo maratón con reloj en cuenta regresiva y variedad visual rápida entre 3 juegos distintos.',
      hours: `~${sumH}h totales`,
      games: shorts
    });
  }

  // 4. Redención (abandonados o pausados con avance)
  const redemp = pool.filter((g) => g.status === 'Abandonado' || (g.status === 'En pausa' && Number(g.progress) > 10)).slice(0, 3);
  if (redemp.length >= 1) {
    formats.push({
      badge: 'Redención',
      title: `Volví por ${redemp.length > 1 ? 'los juegos que abandoné' : 'el juego que abandoné'} para terminar la cuenta pendiente`,
      premise: 'Las historias de revancha conectan fuerte porque ya existe conflicto desde el segundo uno del video.',
      hours: `${redemp.reduce((s, g) => s + (Number(g.duration) || 0), 0)}h est.`,
      games: redemp
    });
  }

  return formats;
}

function renderFormatsTab() {
  const localFormats = buildInstantLocalFormats();
  const aiFormats = (state.ytFormatsCache && state.ytFormatsCache[ytUI.eco]) || null;
  const isLoading = ytUI.loadingFormats;

  return `
    <div class="space-y-6">
      <!-- AI Creative Generator Banner -->
      <div class="pd-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-amber-400/30">
        <div class="space-y-1">
          <span class="text-[10px] font-bold uppercase tracking-wider text-amber-300">Formatos con premisa · Gemini AI</span>
          <h2 class="text-base font-bold text-slate-100">Generador de Retos y Videos Temáticos</h2>
          <p class="text-xs text-slate-400 max-w-2xl">Combina títulos reales de tu biblioteca para crear videos con premisa gancho (contrastes, maratones, limpiezas y sagas).</p>
        </div>
        <button type="button" ${isLoading ? 'disabled' : ''} onclick="PlatDex.ytGenerateFormatsAI()" class="shrink-0 px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-400/90 disabled:opacity-60 text-[#070911] text-xs font-extrabold transition">
          ${isLoading ? 'Creando 5 retos...' : (aiFormats ? 'Generar 5 nuevos retos (IA)' : 'Proponer 5 retos con IA')}
        </button>
      </div>

      <!-- AI Generated Challenges -->
      ${isLoading ? `
        <div class="pd-card p-10 text-center space-y-2">
          <div class="inline-block w-6 h-6 border-2 border-white/15 border-t-[#E7B957] rounded-full animate-spin"></div>
          <p class="text-xs font-semibold text-slate-100">Combinando tu biblioteca para diseñar 5 formatos creativos de YouTube...</p>
        </div>
      ` : aiFormats && aiFormats.challenges && aiFormats.challenges.length ? `
        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-amber-300">Ideas personalizadas por Gemini IA</h3>
            <span class="text-[10px] font-mono text-slate-400">${formatShortDate(aiFormats.generatedAt)}</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${aiFormats.challenges.map((ch) => {
              const games = (ch.gameIds || []).map((id) => getGameById(id)).filter(Boolean);
              return renderFormatCard({
                badge: ch.badge,
                title: ch.title,
                premise: ch.premise,
                whyItWorks: ch.whyItWorks,
                hours: ch.estimatedTotalHours,
                games
              });
            }).join('')}
          </div>
        </div>
      ` : ''}

      <!-- Instant Local Formats from Library -->
      <div class="space-y-3">
        <div>
          <h3 class="text-sm font-bold text-slate-100">Retos automáticos listos desde tu biblioteca</h3>
          <p class="text-[11px] text-slate-400">Calculados al instante con tus juegos actuales sin consumir IA</p>
        </div>
        ${localFormats.length ? `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${localFormats.map((fmt) => renderFormatCard(fmt)).join('')}
          </div>
        ` : `<div class="pd-card p-8 text-center text-xs text-slate-400">No hay suficientes juegos pendientes en este filtro para armar formatos automáticos.</div>`}
      </div>
    </div>
  `;
}

function renderFormatCard(fmt) {
  return `
    <div class="pd-card p-5 space-y-3.5 flex flex-col justify-between">
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-violet-600/20 text-violet-300 border border-violet-400/30">${esc(fmt.badge || 'Reto')}</span>
          ${fmt.hours ? `<span class="text-[11px] font-mono text-slate-400">${esc(fmt.hours)}</span>` : ''}
        </div>
        <h4 class="text-sm sm:text-base font-extrabold text-slate-100 leading-snug">${esc(fmt.title)}</h4>
        <p class="text-xs text-slate-400 leading-relaxed">${esc(fmt.premise)}</p>
        ${fmt.whyItWorks ? `<p class="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 rounded-lg px-3 py-1.5"><b>Por qué funciona:</b> ${esc(fmt.whyItWorks)}</p>` : ''}
      </div>

      ${fmt.games && fmt.games.length ? `
        <div class="flex flex-wrap gap-2 pt-2 border-t border-white/[0.06]">
          ${fmt.games.map((g) => `
            <button type="button" onclick="PlatDex.openGame('${esc(g.id)}')" class="flex items-center gap-2 p-1.5 pr-3 rounded-xl bg-[#111524] hover:bg-[#1E2640] border border-white/[0.08] transition max-w-full">
              <div class="w-8 aspect-[2/3] rounded overflow-hidden shrink-0">${renderCover(g, 'w-full h-full')}</div>
              <div class="text-left min-w-0">
                <p class="text-[11px] font-bold text-slate-100 truncate max-w-[140px]">${esc(g.title)}</p>
                <p class="text-[10px] font-mono text-slate-400">${esc(g.platform)} · ${g.duration || 0}h</p>
              </div>
            </button>
          `).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

/* =========================================================
   TAB 4: TORNEO 1v1 + RULETA PRO + MODO PANTALLA LIMPIA
   ========================================================= */
function renderArenaFiltersBar() {
  const filters = [
    { id: 'all', label: 'Pendientes' },
    { id: 'short', label: 'Video corto ≤15h' },
    { id: 'hard', label: 'Reto infernal ≥7' },
    { id: 'started', label: 'Ya empezados' },
    { id: 'redemption', label: 'Redención' },
    { id: 'ps5', label: 'PS5' },
    { id: 'ps4', label: 'PS4' },
    { id: 'nintendo', label: 'Switch' }
  ];
  return `
    <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
      ${filters.map((fl) => `
        <button type="button" onclick="PlatDex.ytSetArenaFilter('${fl.id}')" class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border transition ${ytUI.arenaFilter === fl.id ? 'bg-violet-600 border-violet-400 text-white' : 'bg-[#111524] border-white/[0.08] text-slate-400 hover:text-white'}">${fl.label}</button>
      `).join('')}
    </div>
  `;
}

function renderArenaTab() {
  const pool = getArenaFilteredPool();
  return `
    <div class="space-y-5">
      <!-- Arena Mode Switcher + Clean Recording Mode CTA -->
      <div class="pd-card p-4 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex bg-[#111524] p-1 rounded-xl border border-white/[0.08] text-xs">
            <button type="button" onclick="PlatDex.ytSetArenaMode('tournament')" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition ${ytUI.arenaMode === 'tournament' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'}">${icon('swords', 'w-3.5 h-3.5')}<span>Torneo 1v1</span></button>
            <button type="button" onclick="PlatDex.ytSetArenaMode('roulette')" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-bold transition ${ytUI.arenaMode === 'roulette' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'}">${icon('dices', 'w-3.5 h-3.5')}<span>Ruleta</span></button>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-mono text-slate-400">${pool.length} candidatos</span>
            <button type="button" onclick="PlatDex.ytToggleCleanMode(true)" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500 border border-rose-400/40 text-rose-400 hover:text-white text-xs font-extrabold transition">
              ${icon('radio', 'w-3.5 h-3.5')}<span>Modo grabación</span>
            </button>
          </div>
        </div>
        ${renderArenaFiltersBar()}
      </div>

      ${ytUI.arenaMode === 'tournament' ? renderTournamentBody(pool, false) : renderRouletteBody(pool, false)}
    </div>
  `;
}

function renderCleanRecordingStage() {
  const pool = getArenaFilteredPool();
  return `
    <div class="yt-clean-stage fixed inset-0 z-50 bg-[#070911] overflow-y-auto flex flex-col">
      <div class="ambient-bg" aria-hidden="true"></div>
      <!-- Minimal Top Control Bar -->
      <div class="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#070911]/70 backdrop-blur-md" style="padding-top: calc(0.85rem + env(safe-area-inset-top));">
        <div class="flex items-center gap-2.5">
          <span class="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse"></span>
          <span class="text-xs font-extrabold tracking-[0.18em] uppercase text-slate-100">PLATDEX · MODO GRABACIÓN</span>
        </div>
        <div class="flex items-center gap-2">
          <div class="flex bg-[#111524] p-0.5 rounded-lg border border-white/10 text-[11px]">
            <button type="button" onclick="PlatDex.ytSetArenaMode('tournament')" class="px-2.5 py-1 rounded-md font-bold ${ytUI.arenaMode === 'tournament' ? 'bg-violet-600 text-white' : 'text-slate-400'}">Torneo 1v1</button>
            <button type="button" onclick="PlatDex.ytSetArenaMode('roulette')" class="px-2.5 py-1 rounded-md font-bold ${ytUI.arenaMode === 'roulette' ? 'bg-violet-600 text-white' : 'text-slate-400'}">Ruleta</button>
          </div>
          <button type="button" onclick="PlatDex.ytToggleCleanMode(false)" class="px-3 py-1.5 rounded-lg bg-[#161C30] hover:bg-[#1E2640] border border-white/15 text-xs font-bold text-slate-100 transition">Salir</button>
        </div>
      </div>

      <!-- Centered Recording Canvas -->
      <div class="flex-1 flex flex-col items-center justify-center p-5 md:p-8 max-w-5xl w-full mx-auto">
        <div class="w-full space-y-5">
          <div class="flex justify-center">
            ${renderArenaFiltersBar()}
          </div>
          ${ytUI.arenaMode === 'tournament' ? renderTournamentBody(pool, true) : renderRouletteBody(pool, true)}
        </div>
      </div>
    </div>
  `;
}

function renderTournamentBody(pool, isClean) {
  const t = ytUI.tournament;

  if (!t) {
    const canStart = pool.length >= 4;
    const bracketSize = pool.length >= 8 ? 8 : 4;
    return `
      <div class="pd-card p-8 sm:p-12 text-center space-y-4 ${isClean ? 'bg-[#111524]/90 border-violet-400/30' : ''}">
        <p class="text-[11px] font-bold uppercase tracking-[0.2em] text-violet-300">Eliminación directa 1v1</p>
        <h2 class="text-2xl sm:text-3xl font-extrabold text-slate-100">¿Qué juego gana el próximo video?</h2>
        <p class="text-xs sm:text-sm text-slate-400 max-w-md mx-auto leading-relaxed">
          ${canStart
            ? `Se sortearán <b>${bracketSize} juegos</b> de tu filtro actual (${pool.length} disponibles) para enfrentarlos cara a cara hasta coronar al campeón.`
            : `Este filtro solo tiene ${pool.length} juegos. Necesitas al menos 4 para armar un torneo (cambia de filtro arriba).`}
        </p>
        <button type="button" ${canStart ? '' : 'disabled'} onclick="PlatDex.ytStartTournament()" class="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-violet-600 hover:bg-violet-500 hover:text-white disabled:opacity-40 text-white text-sm font-extrabold transition shadow-xl shadow-[#7C3AED]/30">
          ${icon('swords', 'w-4 h-4')}<span>Iniciar Torneo de ${bracketSize} juegos</span>
        </button>
      </div>
    `;
  }

  // Champion Crowned!
  if (t.winnerId) {
    const champ = getGameById(t.winnerId);
    if (!champ) return '';
    const coverUrl = cleanCoverUrl(champ);
    return `
      <div class="relative rounded-3xl overflow-hidden border border-amber-400/50 bg-[#111524] p-6 sm:p-10 text-center space-y-5 shadow-2xl">
        ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-25 blur-2xl scale-110" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
        <div class="absolute inset-0 bg-gradient-to-b from-[#070911]/70 via-[#070911]/80 to-[#070911]"></div>
        <div class="relative z-10 flex flex-col items-center space-y-4">
          <span class="px-3.5 py-1 rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-xs font-extrabold uppercase tracking-[0.2em]">CAMPEÓN DEL TORNEO</span>
          <div class="w-40 sm:w-48 aspect-[2/3] rounded-2xl overflow-hidden border-2 border-amber-400/70 shadow-2xl plat-holo">
            ${renderCover(champ, 'w-full h-full')}
          </div>
          <div class="space-y-1">
            <h2 class="text-2xl sm:text-3xl font-extrabold text-white">${esc(champ.title)}</h2>
            <p class="text-xs font-mono text-slate-400">${esc(champ.platform)} · ${champ.duration || 0}h estimadas · Dificultad ${champ.difficulty || '-'}/10${Number(champ.progress) > 0 ? ` · ${champ.progress}%` : ''}</p>
          </div>
          <div class="flex flex-wrap justify-center gap-2.5 pt-2">
            <button type="button" onclick="PlatDex.ytToggleCleanMode(false);PlatDex.ytEvaluateFromLibrary('${esc(champ.id)}')" class="px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-400/90 text-[#070911] text-xs font-extrabold transition">Evaluar para YouTube</button>
            <button type="button" onclick="PlatDex.ytToggleCleanMode(false);PlatDex.quickChangeStatus('${esc(champ.id)}', 'Jugando');PlatDex.openGame('${esc(champ.id)}', 'trophies')" class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 hover:text-white text-white text-xs font-extrabold transition">${icon('play', 'w-3.5 h-3.5')}<span>Marcar Jugando</span></button>
            <button type="button" onclick="PlatDex.ytStartTournament()" class="px-4 py-2.5 rounded-xl bg-[#161C30] hover:bg-[#1E2640] border border-white/15 text-slate-100 text-xs font-bold transition">Nuevo torneo</button>
          </div>
        </div>
      </div>
    `;
  }

  // Active 1v1 Match
  const pair = t.pairs[t.matchIndex];
  const gA = pair && getGameById(pair[0]);
  const gB = pair && getGameById(pair[1]);
  if (!gA || !gB) return '';

  const totalMatchesInRound = t.pairs.length;
  const roundLabel = totalMatchesInRound === 4 ? 'Cuartos de Final'
    : totalMatchesInRound === 2 ? 'Semifinal'
    : 'GRAN FINAL';

  return `
    <div class="space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2 px-1">
        <div class="flex items-center gap-2.5">
          <span class="px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider ${totalMatchesInRound === 1 ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40' : 'bg-violet-600/25 text-violet-300 border border-violet-400/35'}">${roundLabel}</span>
          <span class="text-xs font-mono text-slate-400">Duelo ${t.matchIndex + 1} de ${totalMatchesInRound}</span>
        </div>
        <button type="button" onclick="PlatDex.ytStartTournament()" class="text-xs font-semibold text-slate-400 hover:text-white transition">↻ Sortear otros ${t.size}</button>
      </div>

      <!-- 1v1 Face-off Stage -->
      <div class="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
        <div class="md:col-span-5">${renderBattleCard(gA, 'A')}</div>
        <div class="md:col-span-1 flex items-center justify-center">
          <div class="w-12 h-12 rounded-full bg-gradient-to-br from-[#0070D1] to-[#E45C67] border-2 border-white/25 flex items-center justify-center font-extrabold text-sm text-white shadow-xl">VS</div>
        </div>
        <div class="md:col-span-5">${renderBattleCard(gB, 'B')}</div>
      </div>
    </div>
  `;
}

function renderBattleCard(g, side) {
  const coverUrl = cleanCoverUrl(g);
  const accentHover = side === 'A' ? 'hover:border-violet-400 hover:shadow-[#7C3AED]/30' : 'hover:border-rose-400 hover:shadow-[#E45C67]/25';
  const btnCls = side === 'A'
    ? 'bg-violet-600 group-hover:bg-violet-500 group-hover:text-white text-white'
    : 'bg-rose-500 group-hover:bg-rose-500/90 text-white';

  return `
    <button type="button" onclick="PlatDex.ytPickTournamentWinner('${esc(g.id)}')" class="yt-battle-card group relative w-full rounded-2xl overflow-hidden border border-white/[0.12] bg-[#111524] p-5 text-left transition-all duration-200 hover:-translate-y-1 hover:shadow-2xl ${accentHover}">
      ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-20 blur-xl scale-110 pointer-events-none" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
      <div class="absolute inset-0 bg-gradient-to-t from-[#070911] via-[#070911]/80 to-[#070911]/40 pointer-events-none"></div>
      <div class="relative z-10 flex flex-col items-center text-center space-y-3.5">
        <div class="w-36 sm:w-44 aspect-[2/3] rounded-xl overflow-hidden border border-white/20 shadow-2xl">
          ${renderCover(g, 'w-full h-full group-hover:scale-105 transition duration-300')}
        </div>
        <div class="space-y-1.5 w-full">
          <div class="flex items-center justify-center gap-1.5">
            ${platformBadge(g.platform)}
            ${statusBadge(g.status)}
          </div>
          <h3 class="text-base sm:text-lg font-extrabold text-slate-100 line-clamp-2 leading-tight min-h-[2.75rem] flex items-center justify-center">${esc(g.title)}</h3>
          <div class="flex items-center justify-center gap-3 text-xs font-mono text-slate-400">
            <span>${g.duration || 0}h</span>
            <span>·</span>
            <span>Dif. ${g.difficulty || '-'}/10</span>
            ${Number(g.progress) > 0 ? `<span>·</span><span class="text-violet-300">${g.progress}%</span>` : ''}
          </div>
          ${g.alerts ? `<p class="text-[11px] text-amber-300 truncate">${esc(g.alerts)}</p>` : ''}
        </div>
        <span class="w-full py-2.5 rounded-xl text-xs font-extrabold transition ${btnCls}">Elegir ganador &rarr;</span>
      </div>
    </button>
  `;
}

function renderRouletteBody(pool, isClean) {
  const displayId = ytUI.rouletteSpinning ? ytUI.roulettePreviewId : ytUI.rouletteWinnerId;
  const shownGame = displayId ? getGameById(displayId) : null;
  const coverUrl = shownGame ? cleanCoverUrl(shownGame) : '';

  return `
    <div class="relative rounded-3xl overflow-hidden border ${ytUI.rouletteWinnerId && !ytUI.rouletteSpinning ? 'border-emerald-400/50' : 'border-white/[0.1]'} bg-[#111524] p-6 sm:p-10 text-center space-y-5 shadow-2xl">
      ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-25 blur-2xl scale-110 transition-all duration-300" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
      <div class="absolute inset-0 bg-gradient-to-b from-[#070911]/65 via-[#070911]/80 to-[#070911]"></div>

      <div class="relative z-10 flex flex-col items-center space-y-4">
        <span class="text-[11px] font-bold uppercase tracking-[0.2em] ${ytUI.rouletteSpinning ? 'text-amber-300 animate-pulse' : (ytUI.rouletteWinnerId ? 'text-emerald-300' : 'text-violet-300')}">
          ${ytUI.rouletteSpinning ? 'GIRANDO RULETA...' : (ytUI.rouletteWinnerId ? 'JUEGO ELEGIDO PARA EL VIDEO' : 'RULETA DE CONTENIDO')}
        </span>

        ${shownGame ? `
          <div class="w-40 sm:w-48 aspect-[2/3] rounded-2xl overflow-hidden border-2 ${ytUI.rouletteSpinning ? 'border-violet-400 scale-95' : 'border-emerald-400/70 plat-holo scale-100'} shadow-2xl transition-transform duration-150">
            ${renderCover(shownGame, 'w-full h-full')}
          </div>
          <div class="space-y-1 max-w-md">
            <h2 class="text-xl sm:text-3xl font-extrabold text-white line-clamp-2">${esc(shownGame.title)}</h2>
            <p class="text-xs font-mono text-slate-400">${esc(shownGame.platform)} · ${shownGame.duration || 0}h · Dif. ${shownGame.difficulty || '-'}/10${Number(shownGame.progress) > 0 ? ` · ${shownGame.progress}%` : ''}</p>
          </div>
        ` : `
          <div class="w-40 sm:w-48 aspect-[2/3] rounded-2xl bg-[#070911]/80 border border-dashed border-white/20 flex flex-col items-center justify-center p-4 text-center space-y-2">
            <span class="text-violet-400">${icon('dices', 'w-10 h-10')}</span>
            <p class="text-xs text-slate-400">${pool.length} juegos listos en la ruleta</p>
          </div>
        `}

        <div class="flex flex-wrap justify-center gap-2.5 pt-2">
          <button type="button" ${ytUI.rouletteSpinning || !pool.length ? 'disabled' : ''} onclick="PlatDex.ytSpinRoulette()" class="px-7 py-3 rounded-2xl bg-violet-600 hover:bg-violet-500 hover:text-white disabled:opacity-50 text-white text-sm font-extrabold transition shadow-xl shadow-[#7C3AED]/30">
            ${ytUI.rouletteSpinning ? 'Girando...' : (shownGame ? 'Girar otra vez' : 'Girar Ruleta')}
          </button>
          ${shownGame && !ytUI.rouletteSpinning ? `
            <button type="button" onclick="PlatDex.ytToggleCleanMode(false);PlatDex.ytEvaluateFromLibrary('${esc(shownGame.id)}')" class="px-4 py-3 rounded-2xl bg-amber-400 text-[#070911] text-xs font-extrabold transition">Evaluar para YT</button>
            <button type="button" onclick="PlatDex.ytToggleCleanMode(false);PlatDex.openGame('${esc(shownGame.id)}', 'trophies')" class="px-4 py-3 rounded-2xl bg-[#161C30] hover:bg-[#1E2640] border border-white/15 text-slate-100 text-xs font-bold transition">Abrir ficha</button>
          ` : ''}
        </div>
      </div>
    </div>
  `;
}


/* =========================================================
   TAB 0: PLAN DE GRABACIÓN YOUTUBE (INTEGRATED PIPELINE)
   ========================================================= */
function renderPipelineTab() {
  const stageMeta = YT_STATUSES.filter((s) => s.id !== 'none');
  const plannedGames = state.games.filter((g) => {
    const st = getGameMeta(g.id).ytStatus;
    return st && st !== 'none';
  });

  const counts = {};
  stageMeta.forEach((s) => {
    counts[s.id] = plannedGames.filter((g) => getGameMeta(g.id).ytStatus === s.id).length;
  });

  const activeFilter = ytUI.pipelineFilter || 'all';
  const visible = activeFilter === 'all'
    ? plannedGames
    : plannedGames.filter((g) => getGameMeta(g.id).ytStatus === activeFilter);

  return `
    <div class="space-y-5">
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        ${stageMeta.map((st) => `
          <button type="button" onclick="PlatDex.ytSetPipelineFilter('${activeFilter === st.id ? 'all' : st.id}')" class="pd-card pd-card-interactive p-4 text-left ${activeFilter === st.id ? 'border-violet-400/60 bg-violet-500/10' : ''}">
            <div class="flex items-center justify-between">
              <span class="text-[11px] font-semibold ${st.color}">${esc(st.label)}</span>
              <span class="${st.color}">${icon(st.id === 'published' ? 'checkCircle' : (st.id === 'recording' ? 'radio' : 'video'), 'w-4 h-4')}</span>
            </div>
            <p class="font-display text-2xl font-extrabold font-mono text-white mt-1.5">${counts[st.id] || 0}</p>
          </button>
        `).join('')}
      </div>

      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        <button type="button" onclick="PlatDex.ytSetPipelineFilter('all')" class="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${activeFilter === 'all' ? 'bg-violet-600 border-violet-400/60 text-white' : 'bg-[#111524] border-white/[0.07] text-slate-400 hover:text-white'}">Todos (${plannedGames.length})</button>
        ${stageMeta.map((st) => `
          <button type="button" onclick="PlatDex.ytSetPipelineFilter('${st.id}')" class="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${activeFilter === st.id ? 'bg-violet-600 border-violet-400/60 text-white' : 'bg-[#111524] border-white/[0.07] text-slate-400 hover:text-white'}">${esc(st.label)} (${counts[st.id] || 0})</button>
        `).join('')}
      </div>

      ${visible.length ? `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          ${visible.map((g) => {
            const m = getGameMeta(g.id);
            return `
              <div class="pd-card p-4 sm:p-5 space-y-3.5">
                <div class="flex items-start gap-3.5">
                  <div onclick="PlatDex.openGame('${esc(g.id)}', 'youtube')" class="w-16 aspect-[2/3] rounded-xl overflow-hidden shrink-0 border border-white/10 cursor-pointer">
                    ${renderCover(g, 'w-full h-full')}
                  </div>
                  <div class="min-w-0 flex-1 space-y-1.5">
                    <div class="flex items-start justify-between gap-2">
                      <button type="button" onclick="PlatDex.openGame('${esc(g.id)}', 'youtube')" class="font-display text-sm sm:text-base font-bold text-white hover:text-violet-300 truncate text-left transition">${esc(g.title)}</button>
                      ${platformBadge(g.platform)}
                    </div>
                    <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-400">
                      <span>${g.duration || 0}h · Dif. ${g.difficulty || '-'}/10</span>
                      <span>·</span>
                      <span>${g.progress || 0}% avance</span>
                    </div>
                    ${m.ytIdea ? `<p class="text-xs font-medium text-violet-200 leading-snug">"${esc(m.ytIdea)}"</p>` : ''}
                    ${m.ytNotes ? `<p class="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">${esc(m.ytNotes)}</p>` : ''}
                  </div>
                </div>

                <div class="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                  <select onchange="PlatDex.quickSetGameYtStatus('${esc(g.id)}', this.value)" class="pd-input !py-1.5 !px-2.5 text-xs">
                    ${YT_STATUSES.map((st) => `<option value="${st.id}" ${(m.ytStatus || 'none') === st.id ? 'selected' : ''}>${esc(st.label)}</option>`).join('')}
                  </select>
                  <div class="flex items-center gap-1.5">
                    <button type="button" onclick="PlatDex.ytEvaluateFromLibrary('${esc(g.id)}')" class="pd-btn pd-btn-secondary !py-1.5 !px-2.5">${icon('sparkles', 'w-3.5 h-3.5 text-violet-300')}<span>Evaluar</span></button>
                    <button type="button" onclick="PlatDex.openGame('${esc(g.id)}', 'youtube')" class="pd-btn pd-btn-secondary !py-1.5 !px-2.5">${icon('edit', 'w-3.5 h-3.5')}<span>Notas</span></button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="pd-card p-10 text-center space-y-3">
          <div class="w-11 h-11 rounded-2xl bg-rose-500/12 border border-rose-400/30 text-rose-400 flex items-center justify-center mx-auto">${icon('clapperboard', 'w-5 h-5')}</div>
          <p class="font-display text-sm font-bold text-white">Sin videos en esta etapa</p>
          <p class="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">Agrega juegos de tu biblioteca a tu plan de grabación para controlar cuáles están pendientes, grabando, grabados o publicados.</p>
          <div class="flex flex-wrap justify-center gap-2 pt-1">
            <button type="button" onclick="PlatDex.ytOpenAddToPipelineModal()" class="pd-btn pd-btn-primary">${icon('plus', 'w-4 h-4')}<span>Añadir juego al plan</span></button>
            <button type="button" onclick="PlatDex.ytSetTab('radar')" class="pd-btn pd-btn-secondary">${icon('sparkles', 'w-4 h-4 text-violet-300')}<span>Buscar ideas con IA</span></button>
          </div>
        </div>
      `}
    </div>
  `;
}

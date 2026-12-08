import { PLATFORMS } from './config.js';
import { state, getGameById, getGameMeta, isNintendo } from './store.js';
import { esc, renderCover, cleanCoverUrl, platformBadge, statusBadge, formatShortDate } from './ui.js';

export const ytUI = {
  tab: 'radar',          // radar | eval | formats | arena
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
    <div class="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8DA4C3]">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${grounded ? 'bg-[#39C98A]/15 text-[#39C98A] border border-[#39C98A]/30' : 'bg-white/5 text-[#8DA4C3] border border-white/10'}">
          ${grounded ? 'Verificado con Google Search' : 'Analizado con Gemini IA'}
        </span>
        ${valid.map((s) => `
          <a href="${esc(safeExternalUrl(s.url))}" target="_blank" rel="noopener noreferrer" class="px-2 py-0.5 rounded-md bg-[#101A2B] hover:bg-[#1E3049] border border-white/[0.08] text-[#4BA8FF] hover:underline truncate max-w-[170px]" title="${esc(s.title)}">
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
    { id: 'radar', label: 'Potencial YouTube' },
    { id: 'eval', label: '¿Es buen video?' },
    { id: 'formats', label: 'Retos y Formatos' },
    { id: 'arena', label: 'Torneo 1v1 y Ruleta' }
  ];

  return `
    <div class="space-y-5">
      <!-- Hub Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-[0.2em] text-[#E45C67]">Radar de contenido · YouTube</span>
          <h1 class="text-2xl md:text-3xl font-extrabold text-[#E8F1FF] tracking-tight mt-0.5">Elige tu próximo video</h1>
        </div>
        <div class="flex items-center gap-2">
          ${ytUI.tab !== 'eval' && ytUI.tab !== 'arena' ? `
            <div class="flex bg-[#101A2B] p-1 rounded-xl border border-white/[0.08] text-xs">
              <button type="button" onclick="PlatDex.ytSetEco('PS')" class="px-3 py-1.5 rounded-lg font-bold transition ${ytUI.eco === 'PS' ? 'bg-[#0070D1] text-white' : 'text-[#8DA4C3] hover:text-white'}">PlayStation</button>
              <button type="button" onclick="PlatDex.ytSetEco('Switch')" class="px-3 py-1.5 rounded-lg font-bold transition ${ytUI.eco === 'Switch' ? 'bg-[#E45C67] text-white' : 'text-[#8DA4C3] hover:text-white'}">Switch</button>
              <button type="button" onclick="PlatDex.ytSetEco('ALL')" class="px-3 py-1.5 rounded-lg font-bold transition ${ytUI.eco === 'ALL' ? 'bg-[#1E3049] text-[#E8F1FF]' : 'text-[#8DA4C3] hover:text-white'}">Todos</button>
            </div>
          ` : ''}
        </div>
      </div>

      <!-- Sub-Tabs -->
      <div class="pd-subtabs no-scrollbar">
        ${tabs.map((t) => `
          <button type="button" onclick="PlatDex.ytSetTab('${t.id}')" class="pd-subtab ${ytUI.tab === t.id ? 'is-active' : ''}">${t.label}</button>
        `).join('')}
      </div>

      <!-- Active Tab Body -->
      ${ytUI.tab === 'radar' ? renderRadarTab()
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
    { key: 'hype', title: 'Aprovecha el hype actual', subtitle: 'Juegos que ya tienes y hoy están sonando (remakes, secuelas, series o tendencias)', accent: 'text-[#E45C67]', border: 'border-[#E45C67]/30', badgeBg: 'bg-[#E45C67]/15 text-[#E45C67]' },
    { key: 'efficiency', title: 'Mejor relación Horas / Vistas', subtitle: 'Títulos atractivos y ágiles (~10–25h) para sacar videos constantes sin desaparecer', accent: 'text-[#39C98A]', border: 'border-[#39C98A]/30', badgeBg: 'bg-[#39C98A]/15 text-[#39C98A]' },
    { key: 'suffering', title: 'Reto extremo / Sufrimiento', subtitle: 'Jefes icónicos o trofeos brutales que generan alto clic y retención', accent: 'text-[#E7B957]', border: 'border-[#E7B957]/30', badgeBg: 'bg-[#E7B957]/15 text-[#E7B957]' },
    { key: 'redemption', title: 'Historias de redención', subtitle: 'Empezados o abandonados ideales para "Volví por el platino que me venció"', accent: 'text-[#4BA8FF]', border: 'border-[#4BA8FF]/30', badgeBg: 'bg-[#0070D1]/20 text-[#4BA8FF]' }
  ];

  return `
    <div class="space-y-5">
      <div class="pd-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-[#4BA8FF]/25">
        <div class="space-y-1">
          <span class="text-[10px] font-bold uppercase tracking-wider text-[#4BA8FF]">Gemini AI + Google Search en vivo</span>
          <h2 class="text-base font-bold text-[#E8F1FF]">Escáner de Potencial YouTube sobre tu Backlog</h2>
          <p class="text-xs text-[#8DA4C3] max-w-2xl leading-relaxed">
            Cruza tu lista real de pendientes con tendencias actuales en internet para proponerte los mejores candidatos divididos en <b>Hype</b>, <b>Horas/Vistas</b>, <b>Reto extremo</b> y <b>Redención</b>.
          </p>
        </div>
        <button type="button" ${isLoading ? 'disabled' : ''} onclick="PlatDex.ytScanRadar()" class="shrink-0 px-5 py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] disabled:opacity-60 text-white text-xs font-extrabold transition shadow-lg shadow-[#0070D1]/25">
          ${isLoading ? 'Escaneando tendencias...' : (cached ? 'Volver a escanear (IA)' : 'Escanear mi Backlog (IA)')}
        </button>
      </div>

      ${isLoading ? `
        <div class="pd-card p-12 text-center space-y-3">
          <div class="inline-block w-7 h-7 border-2 border-white/15 border-t-[#4BA8FF] rounded-full animate-spin"></div>
          <p class="text-sm font-bold text-[#E8F1FF]">Buscando tendencias actuales y analizando tu backlog...</p>
          <p class="text-xs text-[#8DA4C3]">Cruzando tus juegos con Google Search para detectar oportunidades reales de video.</p>
        </div>
      ` : cached ? `
        ${cached.headline ? `
          <div class="pd-card-elevated p-4 border-[#39C98A]/35 flex items-start gap-3">
            <span class="px-2 py-0.5 rounded-md bg-[#39C98A]/15 text-[#39C98A] text-[10px] font-extrabold uppercase shrink-0 mt-0.5">Oportunidad</span>
            <p class="text-xs sm:text-sm font-semibold text-[#E8F1FF] leading-relaxed">${esc(cached.headline)}</p>
          </div>
        ` : ''}

        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
          ${sections.map((sec) => {
            const items = (cached.categories && Array.isArray(cached.categories[sec.key])) ? cached.categories[sec.key] : [];
            return `
              <div class="pd-card p-5 space-y-4 ${sec.border}">
                <div>
                  <h3 class="text-sm font-extrabold ${sec.accent}">${sec.title}</h3>
                  <p class="text-[11px] text-[#8DA4C3] mt-0.5">${sec.subtitle}</p>
                </div>
                ${items.length ? `
                  <div class="space-y-3">
                    ${items.map((it) => {
                      const g = getGameById(it.id);
                      if (!g) return '';
                      return `
                        <div class="p-3.5 rounded-xl bg-[#101A2B] border border-white/[0.07] hover:border-white/[0.18] transition space-y-2.5">
                          <div class="flex items-start gap-3">
                            <div onclick="PlatDex.openGame('${esc(g.id)}')" class="w-14 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/10 cursor-pointer">
                              ${renderCover(g, 'w-full h-full')}
                            </div>
                            <div class="min-w-0 flex-1 space-y-1">
                              <div class="flex items-center justify-between gap-2">
                                <button type="button" onclick="PlatDex.openGame('${esc(g.id)}')" class="text-sm font-bold text-[#E8F1FF] hover:text-[#4BA8FF] truncate text-left">${esc(g.title)}</button>
                                <span class="px-2 py-0.5 rounded-md font-mono text-[10px] font-extrabold shrink-0 ${sec.badgeBg}">${it.score}/10</span>
                              </div>
                              <div class="flex flex-wrap items-center gap-1.5 text-[10px] font-mono text-[#8DA4C3]">
                                ${platformBadge(g.platform)}
                                <span>${g.duration || 0}h · Dif. ${g.difficulty || '-'}/10</span>
                                ${Number(g.progress) > 0 ? `<span class="text-[#4BA8FF]">· ${g.progress}%</span>` : ''}
                              </div>
                              <p class="text-xs text-[#E8F1FF]/90 leading-relaxed pt-0.5">${esc(it.hook)}</p>
                            </div>
                          </div>
                          ${it.titleIdea ? `
                            <div class="rounded-lg bg-[#080D18]/80 border border-white/[0.06] px-3 py-2 text-[11px] text-[#8DA4C3]">
                              <span class="text-[#4BA8FF] font-bold">Idea de título:</span> "${esc(it.titleIdea)}"
                            </div>
                          ` : ''}
                          <div class="flex flex-wrap items-center justify-end gap-2">
                            <button type="button" onclick="PlatDex.ytEvaluateFromLibrary('${esc(g.id)}')" class="px-3 py-1.5 rounded-lg bg-[#17263C] hover:bg-[#1E3049] border border-white/10 text-[11px] font-bold text-[#E8F1FF] transition">Evaluar a fondo</button>
                            <button type="button" onclick="PlatDex.quickChangeStatus('${esc(g.id)}', 'Jugando')" class="px-3 py-1.5 rounded-lg bg-[#0070D1]/20 hover:bg-[#0070D1] border border-[#4BA8FF]/35 text-[11px] font-bold text-[#4BA8FF] hover:text-white transition">Elegir para jugar</button>
                          </div>
                        </div>
                      `;
                    }).join('')}
                  </div>
                ` : `<p class="text-xs text-[#8DA4C3] py-4 text-center">Sin candidatos destacados en esta categoría para el filtro actual.</p>`}
              </div>
            `;
          }).join('')}
        </div>

        <div class="pd-card px-5 py-3">${renderSourcesRow(cached.sources, cached.grounded, cached.generatedAt)}</div>
      ` : `
        <div class="pd-card p-10 text-center space-y-3">
          <p class="text-sm font-bold text-[#E8F1FF]">Aún no has escaneado tu backlog para YouTube</p>
          <p class="text-xs text-[#8DA4C3] max-w-md mx-auto leading-relaxed">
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
    good: 'bg-[#39C98A]/15 text-[#39C98A] border-[#39C98A]/40',
    info: 'bg-[#0070D1]/20 text-[#4BA8FF] border-[#4BA8FF]/40',
    warn: 'bg-[#E7B957]/15 text-[#E7B957] border-[#E7B957]/40',
    danger: 'bg-[#E45C67]/15 text-[#E45C67] border-[#E45C67]/40'
  };

  return `
    <div class="space-y-5">
      <div class="pd-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-[#E8F1FF]">Evaluador "¿Es buen juego para video?"</h2>
            <p class="text-xs text-[#8DA4C3]">Evalúa gancho real, saturación en YouTube y riesgo de quemarte antes de grabarlo o comprarlo</p>
          </div>
          <div class="flex bg-[#101A2B] p-1 rounded-xl border border-white/[0.08] text-xs">
            <button type="button" onclick="PlatDex.ytSetEvalMode('library')" class="px-3 py-1.5 rounded-lg font-bold transition ${ytUI.evalMode === 'library' ? 'bg-[#0070D1] text-white' : 'text-[#8DA4C3] hover:text-white'}">De mi biblioteca</button>
            <button type="button" onclick="PlatDex.ytSetEvalMode('custom')" class="px-3 py-1.5 rounded-lg font-bold transition ${ytUI.evalMode === 'custom' ? 'bg-[#0070D1] text-white' : 'text-[#8DA4C3] hover:text-white'}">Juego externo</button>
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
          <button type="submit" ${isLoading ? 'disabled' : ''} class="sm:col-span-3 py-2.5 px-4 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] disabled:opacity-60 text-white text-xs font-extrabold transition">
            ${isLoading ? 'Evaluando...' : 'Evaluar para YT'}
          </button>
        </form>
      </div>

      ${isLoading ? `
        <div class="pd-card p-10 text-center space-y-2.5">
          <div class="inline-block w-6 h-6 border-2 border-white/15 border-t-[#4BA8FF] rounded-full animate-spin"></div>
          <p class="text-xs font-semibold text-[#E8F1FF]">Analizando interés en YouTube, duración real y riesgo de farmeo con Google Search...</p>
        </div>
      ` : result ? `
        <div class="pd-card p-5 sm:p-6 space-y-5 border-[#4BA8FF]/30">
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
                <h3 class="text-xl font-extrabold text-[#E8F1FF] truncate">${esc(result.title)}</h3>
                <p class="text-xs font-mono text-[#8DA4C3]">${esc(result.estimatedHours)} · Dif. ${esc(result.difficulty)} · Formato ideal: <b class="text-[#E8F1FF]">${esc(result.bestFormat)}</b></p>
              </div>
            </div>
            <div class="shrink-0 bg-[#080D18] border border-white/10 rounded-2xl px-4 py-3 text-center">
              <p class="text-[10px] uppercase tracking-wider text-[#8DA4C3]">Nota YT</p>
              <p class="text-2xl font-extrabold font-mono text-[#4BA8FF]">${result.score}<span class="text-xs text-[#8DA4C3]">/10</span></p>
            </div>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div class="rounded-xl bg-[#101A2B] border border-white/[0.07] p-4 space-y-1.5">
              <p class="text-[10px] font-bold uppercase tracking-wider text-[#4BA8FF]">Gancho real del video</p>
              <p class="text-xs text-[#E8F1FF]/90 leading-relaxed">${esc(result.hook)}</p>
            </div>
            <div class="rounded-xl bg-[#101A2B] border border-white/[0.07] p-4 space-y-1.5">
              <p class="text-[10px] font-bold uppercase tracking-wider text-[#E7B957]">Interés y saturación en YT</p>
              <p class="text-xs text-[#E8F1FF]/90 leading-relaxed">${esc(result.saturation)}</p>
            </div>
            <div class="rounded-xl bg-[#101A2B] border ${result.burnoutLevel === 'Alto' ? 'border-[#E45C67]/35' : 'border-white/[0.07]'} p-4 space-y-1.5">
              <div class="flex items-center justify-between">
                <p class="text-[10px] font-bold uppercase tracking-wider ${result.burnoutLevel === 'Alto' ? 'text-[#E45C67]' : (result.burnoutLevel === 'Bajo' ? 'text-[#39C98A]' : 'text-[#E7B957]')}">Riesgo de quemarte</p>
                <span class="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white/10 text-[#E8F1FF]">${esc(result.burnoutLevel)}</span>
              </div>
              <p class="text-xs text-[#E8F1FF]/90 leading-relaxed">${esc(result.burnoutRisk)}</p>
            </div>
          </div>

          ${result.titleAngles && result.titleAngles.length ? `
            <div class="space-y-2">
              <p class="text-[10px] font-bold uppercase tracking-wider text-[#8DA4C3]">3 ángulos de título / premisa</p>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                ${result.titleAngles.map((ang, i) => `
                  <div class="rounded-xl bg-[#0B1220] border border-white/[0.07] p-3 text-xs text-[#E8F1FF] leading-snug">
                    <span class="font-mono text-[#4BA8FF] font-bold mr-1">#${i + 1}</span>${esc(ang)}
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
          <h3 class="text-xs font-bold uppercase tracking-wider text-[#8DA4C3]">Evaluaciones recientes (${recentHistory.length})</h3>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            ${recentHistory.slice(0, 6).map((item, idx) => `
              <button type="button" onclick="PlatDex.ytOpenSavedEval(${idx})" class="pd-card hover:bg-[#1E3049] p-3.5 text-left transition flex items-center justify-between gap-3">
                <div class="min-w-0">
                  <p class="text-xs font-bold text-[#E8F1FF] truncate">${esc(item.title)}</p>
                  <p class="text-[10px] font-mono text-[#8DA4C3] mt-0.5">${esc(item.platform)} · ${esc(item.verdict)}</p>
                </div>
                <span class="font-mono text-sm font-extrabold text-[#4BA8FF] shrink-0">${item.score}/10</span>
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
      <div class="pd-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border-[#E7B957]/30">
        <div class="space-y-1">
          <span class="text-[10px] font-bold uppercase tracking-wider text-[#E7B957]">Formatos con premisa · Gemini AI</span>
          <h2 class="text-base font-bold text-[#E8F1FF]">Generador de Retos y Videos Temáticos</h2>
          <p class="text-xs text-[#8DA4C3] max-w-2xl">Combina títulos reales de tu biblioteca para crear videos con premisa gancho (contrastes, maratones, limpiezas y sagas).</p>
        </div>
        <button type="button" ${isLoading ? 'disabled' : ''} onclick="PlatDex.ytGenerateFormatsAI()" class="shrink-0 px-5 py-2.5 rounded-xl bg-[#E7B957] hover:bg-[#E7B957]/90 disabled:opacity-60 text-[#080D18] text-xs font-extrabold transition">
          ${isLoading ? 'Creando 5 retos...' : (aiFormats ? 'Generar 5 nuevos retos (IA)' : 'Proponer 5 retos con IA')}
        </button>
      </div>

      <!-- AI Generated Challenges -->
      ${isLoading ? `
        <div class="pd-card p-10 text-center space-y-2">
          <div class="inline-block w-6 h-6 border-2 border-white/15 border-t-[#E7B957] rounded-full animate-spin"></div>
          <p class="text-xs font-semibold text-[#E8F1FF]">Combinando tu biblioteca para diseñar 5 formatos creativos de YouTube...</p>
        </div>
      ` : aiFormats && aiFormats.challenges && aiFormats.challenges.length ? `
        <div class="space-y-3">
          <div class="flex items-center justify-between">
            <h3 class="text-sm font-bold text-[#E7B957]">Ideas personalizadas por Gemini IA</h3>
            <span class="text-[10px] font-mono text-[#8DA4C3]">${formatShortDate(aiFormats.generatedAt)}</span>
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
          <h3 class="text-sm font-bold text-[#E8F1FF]">Retos automáticos listos desde tu biblioteca</h3>
          <p class="text-[11px] text-[#8DA4C3]">Calculados al instante con tus juegos actuales sin consumir IA</p>
        </div>
        ${localFormats.length ? `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${localFormats.map((fmt) => renderFormatCard(fmt)).join('')}
          </div>
        ` : `<div class="pd-card p-8 text-center text-xs text-[#8DA4C3]">No hay suficientes juegos pendientes en este filtro para armar formatos automáticos.</div>`}
      </div>
    </div>
  `;
}

function renderFormatCard(fmt) {
  return `
    <div class="pd-card p-5 space-y-3.5 flex flex-col justify-between">
      <div class="space-y-2">
        <div class="flex items-center justify-between gap-2">
          <span class="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-[#0070D1]/20 text-[#4BA8FF] border border-[#4BA8FF]/30">${esc(fmt.badge || 'Reto')}</span>
          ${fmt.hours ? `<span class="text-[11px] font-mono text-[#8DA4C3]">${esc(fmt.hours)}</span>` : ''}
        </div>
        <h4 class="text-sm sm:text-base font-extrabold text-[#E8F1FF] leading-snug">${esc(fmt.title)}</h4>
        <p class="text-xs text-[#8DA4C3] leading-relaxed">${esc(fmt.premise)}</p>
        ${fmt.whyItWorks ? `<p class="text-[11px] text-[#39C98A] bg-[#39C98A]/10 border border-[#39C98A]/25 rounded-lg px-3 py-1.5"><b>Por qué funciona:</b> ${esc(fmt.whyItWorks)}</p>` : ''}
      </div>

      ${fmt.games && fmt.games.length ? `
        <div class="flex flex-wrap gap-2 pt-2 border-t border-white/[0.06]">
          ${fmt.games.map((g) => `
            <button type="button" onclick="PlatDex.openGame('${esc(g.id)}')" class="flex items-center gap-2 p-1.5 pr-3 rounded-xl bg-[#101A2B] hover:bg-[#1E3049] border border-white/[0.08] transition max-w-full">
              <div class="w-8 aspect-[2/3] rounded overflow-hidden shrink-0">${renderCover(g, 'w-full h-full')}</div>
              <div class="text-left min-w-0">
                <p class="text-[11px] font-bold text-[#E8F1FF] truncate max-w-[140px]">${esc(g.title)}</p>
                <p class="text-[10px] font-mono text-[#8DA4C3]">${esc(g.platform)} · ${g.duration || 0}h</p>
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
        <button type="button" onclick="PlatDex.ytSetArenaFilter('${fl.id}')" class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border transition ${ytUI.arenaFilter === fl.id ? 'bg-[#0070D1] border-[#4BA8FF] text-white' : 'bg-[#101A2B] border-white/[0.08] text-[#8DA4C3] hover:text-white'}">${fl.label}</button>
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
          <div class="flex bg-[#101A2B] p-1 rounded-xl border border-white/[0.08] text-xs">
            <button type="button" onclick="PlatDex.ytSetArenaMode('tournament')" class="px-3.5 py-1.5 rounded-lg font-bold transition ${ytUI.arenaMode === 'tournament' ? 'bg-[#0070D1] text-white' : 'text-[#8DA4C3] hover:text-white'}">🏆 Torneo 1v1 (8 juegos)</button>
            <button type="button" onclick="PlatDex.ytSetArenaMode('roulette')" class="px-3.5 py-1.5 rounded-lg font-bold transition ${ytUI.arenaMode === 'roulette' ? 'bg-[#0070D1] text-white' : 'text-[#8DA4C3] hover:text-white'}">🎲 Ruleta Pro</button>
          </div>
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-mono text-[#8DA4C3]">${pool.length} candidatos</span>
            <button type="button" onclick="PlatDex.ytToggleCleanMode(true)" class="px-3.5 py-2 rounded-xl bg-[#E45C67]/15 hover:bg-[#E45C67] border border-[#E45C67]/40 text-[#E45C67] hover:text-white text-xs font-extrabold transition">
              ● Modo grabación (Pantalla limpia)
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
    <div class="yt-clean-stage fixed inset-0 z-50 bg-[#080D18] overflow-y-auto flex flex-col">
      <div class="ambient-bg" aria-hidden="true"></div>
      <!-- Minimal Top Control Bar -->
      <div class="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] bg-[#080D18]/70 backdrop-blur-md" style="padding-top: calc(0.85rem + env(safe-area-inset-top));">
        <div class="flex items-center gap-2.5">
          <span class="w-2.5 h-2.5 rounded-full bg-[#E45C67] animate-pulse"></span>
          <span class="text-xs font-extrabold tracking-[0.18em] uppercase text-[#E8F1FF]">PLATDEX · MODO GRABACIÓN</span>
        </div>
        <div class="flex items-center gap-2">
          <div class="flex bg-[#101A2B] p-0.5 rounded-lg border border-white/10 text-[11px]">
            <button type="button" onclick="PlatDex.ytSetArenaMode('tournament')" class="px-2.5 py-1 rounded-md font-bold ${ytUI.arenaMode === 'tournament' ? 'bg-[#0070D1] text-white' : 'text-[#8DA4C3]'}">Torneo 1v1</button>
            <button type="button" onclick="PlatDex.ytSetArenaMode('roulette')" class="px-2.5 py-1 rounded-md font-bold ${ytUI.arenaMode === 'roulette' ? 'bg-[#0070D1] text-white' : 'text-[#8DA4C3]'}">Ruleta</button>
          </div>
          <button type="button" onclick="PlatDex.ytToggleCleanMode(false)" class="px-3 py-1.5 rounded-lg bg-[#17263C] hover:bg-[#1E3049] border border-white/15 text-xs font-bold text-[#E8F1FF] transition">Salir ✕</button>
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
      <div class="pd-card p-8 sm:p-12 text-center space-y-4 ${isClean ? 'bg-[#101A2B]/90 border-[#4BA8FF]/30' : ''}">
        <p class="text-[11px] font-bold uppercase tracking-[0.2em] text-[#4BA8FF]">Eliminación directa 1v1</p>
        <h2 class="text-2xl sm:text-3xl font-extrabold text-[#E8F1FF]">¿Qué juego gana el próximo video?</h2>
        <p class="text-xs sm:text-sm text-[#8DA4C3] max-w-md mx-auto leading-relaxed">
          ${canStart
            ? `Se sortearán <b>${bracketSize} juegos</b> de tu filtro actual (${pool.length} disponibles) para enfrentarlos cara a cara hasta coronar al campeón.`
            : `Este filtro solo tiene ${pool.length} juegos. Necesitas al menos 4 para armar un torneo (cambia de filtro arriba).`}
        </p>
        <button type="button" ${canStart ? '' : 'disabled'} onclick="PlatDex.ytStartTournament()" class="px-7 py-3.5 rounded-2xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] disabled:opacity-40 text-white text-sm font-extrabold transition shadow-xl shadow-[#0070D1]/30">
          🏆 Iniciar Torneo de ${bracketSize} juegos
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
      <div class="relative rounded-3xl overflow-hidden border border-[#E7B957]/50 bg-[#101A2B] p-6 sm:p-10 text-center space-y-5 shadow-2xl">
        ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-25 blur-2xl scale-110" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
        <div class="absolute inset-0 bg-gradient-to-b from-[#080D18]/70 via-[#080D18]/80 to-[#080D18]"></div>
        <div class="relative z-10 flex flex-col items-center space-y-4">
          <span class="px-3.5 py-1 rounded-full bg-[#E7B957]/20 border border-[#E7B957]/50 text-[#E7B957] text-xs font-extrabold uppercase tracking-[0.2em]">🏆 CAMPEÓN DEL TORNEO</span>
          <div class="w-40 sm:w-48 aspect-[2/3] rounded-2xl overflow-hidden border-2 border-[#E7B957]/70 shadow-2xl plat-holo">
            ${renderCover(champ, 'w-full h-full')}
          </div>
          <div class="space-y-1">
            <h2 class="text-2xl sm:text-3xl font-extrabold text-white">${esc(champ.title)}</h2>
            <p class="text-xs font-mono text-[#8DA4C3]">${esc(champ.platform)} · ${champ.duration || 0}h estimadas · Dificultad ${champ.difficulty || '-'}/10${Number(champ.progress) > 0 ? ` · ${champ.progress}%` : ''}</p>
          </div>
          <div class="flex flex-wrap justify-center gap-2.5 pt-2">
            <button type="button" onclick="PlatDex.ytToggleCleanMode(false);PlatDex.ytEvaluateFromLibrary('${esc(champ.id)}')" class="px-4 py-2.5 rounded-xl bg-[#E7B957] hover:bg-[#E7B957]/90 text-[#080D18] text-xs font-extrabold transition">Evaluar para YouTube</button>
            <button type="button" onclick="PlatDex.ytToggleCleanMode(false);PlatDex.quickChangeStatus('${esc(champ.id)}', 'Jugando');PlatDex.openGame('${esc(champ.id)}', 'trophies')" class="px-4 py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-extrabold transition">▶ Marcar Jugando</button>
            <button type="button" onclick="PlatDex.ytStartTournament()" class="px-4 py-2.5 rounded-xl bg-[#17263C] hover:bg-[#1E3049] border border-white/15 text-[#E8F1FF] text-xs font-bold transition">Nuevo torneo</button>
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
          <span class="px-3 py-1 rounded-full text-[11px] font-extrabold uppercase tracking-wider ${totalMatchesInRound === 1 ? 'bg-[#E7B957]/20 text-[#E7B957] border border-[#E7B957]/40' : 'bg-[#0070D1]/25 text-[#4BA8FF] border border-[#4BA8FF]/35'}">${roundLabel}</span>
          <span class="text-xs font-mono text-[#8DA4C3]">Duelo ${t.matchIndex + 1} de ${totalMatchesInRound}</span>
        </div>
        <button type="button" onclick="PlatDex.ytStartTournament()" class="text-xs font-semibold text-[#8DA4C3] hover:text-white transition">↻ Sortear otros ${t.size}</button>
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
  const accentHover = side === 'A' ? 'hover:border-[#4BA8FF] hover:shadow-[#0070D1]/30' : 'hover:border-[#E45C67] hover:shadow-[#E45C67]/25';
  const btnCls = side === 'A'
    ? 'bg-[#0070D1] group-hover:bg-[#4BA8FF] group-hover:text-[#080D18] text-white'
    : 'bg-[#E45C67] group-hover:bg-[#E45C67]/90 text-white';

  return `
    <button type="button" onclick="PlatDex.ytPickTournamentWinner('${esc(g.id)}')" class="yt-battle-card group relative w-full rounded-2xl overflow-hidden border border-white/[0.12] bg-[#101A2B] p-5 text-left transition-all duration-200 hover:-translate-y-1 hover:shadow-2xl ${accentHover}">
      ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-20 blur-xl scale-110 pointer-events-none" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
      <div class="absolute inset-0 bg-gradient-to-t from-[#080D18] via-[#080D18]/80 to-[#080D18]/40 pointer-events-none"></div>
      <div class="relative z-10 flex flex-col items-center text-center space-y-3.5">
        <div class="w-36 sm:w-44 aspect-[2/3] rounded-xl overflow-hidden border border-white/20 shadow-2xl">
          ${renderCover(g, 'w-full h-full group-hover:scale-105 transition duration-300')}
        </div>
        <div class="space-y-1.5 w-full">
          <div class="flex items-center justify-center gap-1.5">
            ${platformBadge(g.platform)}
            ${statusBadge(g.status)}
          </div>
          <h3 class="text-base sm:text-lg font-extrabold text-[#E8F1FF] line-clamp-2 leading-tight min-h-[2.75rem] flex items-center justify-center">${esc(g.title)}</h3>
          <div class="flex items-center justify-center gap-3 text-xs font-mono text-[#8DA4C3]">
            <span>⏱ ${g.duration || 0}h</span>
            <span>·</span>
            <span>Dif. ${g.difficulty || '-'}/10</span>
            ${Number(g.progress) > 0 ? `<span>·</span><span class="text-[#4BA8FF]">${g.progress}%</span>` : ''}
          </div>
          ${g.alerts ? `<p class="text-[11px] text-[#E7B957] truncate">${esc(g.alerts)}</p>` : ''}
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
    <div class="relative rounded-3xl overflow-hidden border ${ytUI.rouletteWinnerId && !ytUI.rouletteSpinning ? 'border-[#39C98A]/50' : 'border-white/[0.1]'} bg-[#101A2B] p-6 sm:p-10 text-center space-y-5 shadow-2xl">
      ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-25 blur-2xl scale-110 transition-all duration-300" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
      <div class="absolute inset-0 bg-gradient-to-b from-[#080D18]/65 via-[#080D18]/80 to-[#080D18]"></div>

      <div class="relative z-10 flex flex-col items-center space-y-4">
        <span class="text-[11px] font-bold uppercase tracking-[0.2em] ${ytUI.rouletteSpinning ? 'text-[#E7B957] animate-pulse' : (ytUI.rouletteWinnerId ? 'text-[#39C98A]' : 'text-[#4BA8FF]')}">
          ${ytUI.rouletteSpinning ? '🎲 GIRANDO RULETA...' : (ytUI.rouletteWinnerId ? '✓ JUEGO ELEGIDO PARA EL VIDEO' : '🎲 RULETA DE CONTENIDO')}
        </span>

        ${shownGame ? `
          <div class="w-40 sm:w-48 aspect-[2/3] rounded-2xl overflow-hidden border-2 ${ytUI.rouletteSpinning ? 'border-[#4BA8FF] scale-95' : 'border-[#39C98A]/70 plat-holo scale-100'} shadow-2xl transition-transform duration-150">
            ${renderCover(shownGame, 'w-full h-full')}
          </div>
          <div class="space-y-1 max-w-md">
            <h2 class="text-xl sm:text-3xl font-extrabold text-white line-clamp-2">${esc(shownGame.title)}</h2>
            <p class="text-xs font-mono text-[#8DA4C3]">${esc(shownGame.platform)} · ${shownGame.duration || 0}h · Dif. ${shownGame.difficulty || '-'}/10${Number(shownGame.progress) > 0 ? ` · ${shownGame.progress}%` : ''}</p>
          </div>
        ` : `
          <div class="w-40 sm:w-48 aspect-[2/3] rounded-2xl bg-[#080D18]/80 border border-dashed border-white/20 flex flex-col items-center justify-center p-4 text-center space-y-2">
            <span class="text-4xl">🎲</span>
            <p class="text-xs text-[#8DA4C3]">${pool.length} juegos listos en la ruleta</p>
          </div>
        `}

        <div class="flex flex-wrap justify-center gap-2.5 pt-2">
          <button type="button" ${ytUI.rouletteSpinning || !pool.length ? 'disabled' : ''} onclick="PlatDex.ytSpinRoulette()" class="px-7 py-3 rounded-2xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] disabled:opacity-50 text-white text-sm font-extrabold transition shadow-xl shadow-[#0070D1]/30">
            ${ytUI.rouletteSpinning ? 'Girando...' : (shownGame ? '🎲 Girar otra vez' : '🎲 Girar Ruleta')}
          </button>
          ${shownGame && !ytUI.rouletteSpinning ? `
            <button type="button" onclick="PlatDex.ytToggleCleanMode(false);PlatDex.ytEvaluateFromLibrary('${esc(shownGame.id)}')" class="px-4 py-3 rounded-2xl bg-[#E7B957] text-[#080D18] text-xs font-extrabold transition">Evaluar para YT</button>
            <button type="button" onclick="PlatDex.ytToggleCleanMode(false);PlatDex.openGame('${esc(shownGame.id)}', 'trophies')" class="px-4 py-3 rounded-2xl bg-[#17263C] hover:bg-[#1E3049] border border-white/15 text-[#E8F1FF] text-xs font-bold transition">Abrir ficha</button>
          ` : ''}
        </div>
      </div>
    </div>
  `;
}

import { STATUSES, CHECKLIST_CATEGORIES } from './config.js';
import { isNoPlatPs } from './store.js';
import {
  state, getGameById, getGameMeta, getGameGuide, getChecklistMeta, isNintendo,
  getSessionElapsedMs, formatDurationClock
} from './store.js';
import { esc, renderCover, cleanCoverUrl, statusBadge, platformBadge, formatShortDate, circularProgressSvg, trophySvg } from './ui.js';
import { renderGameTrophiesTab, computeTrophyStats } from './trophies.js';

export const guideUIState = {
  loadingGuideGameId: null,
  loadingChecklistGameId: null,
  checklistFilter: 'all'
};

function safeExternalUrl(url) {
  const s = String(url || '').trim();
  return /^https?:\/\//i.test(s) ? s : '';
}

function getGameAccent(g) {
  const isConquered = g && (g.status === 'Platinado' || g.status === '100% Completado');
  if (isConquered) {
    return {
      border: 'border-amber-400/40',
      glow: 'radial-gradient(ellipse 80% 55% at 20% 0%, rgba(231,185,87,0.20), transparent 70%)',
      tabBorder: 'border-amber-400',
      accentText: 'text-amber-300'
    };
  }
  if (isNintendo(g)) {
    return {
      border: 'border-rose-400/35',
      glow: 'radial-gradient(ellipse 80% 55% at 20% 0%, rgba(228,92,103,0.20), transparent 70%)',
      tabBorder: 'border-rose-400',
      accentText: 'text-rose-400'
    };
  }
  return {
    border: 'border-[#8B5CF6]/30',
    glow: 'radial-gradient(ellipse 80% 55% at 20% 0%, rgba(124,58,237,0.28), transparent 70%)',
    tabBorder: 'border-[#8B5CF6]',
    accentText: 'text-[#C4B5FD]'
  };
}

function getNormalizedChecklist(gameId) {
  const raw = Array.isArray(state.checklistsByGame[String(gameId)]) ? state.checklistsByGame[String(gameId)] : [];
  return raw.map((it) => {
    const target = Math.max(1, Number(it.targetCount) || 1);
    const current = Math.max(0, Math.min(target, it.currentCount != null ? Number(it.currentCount) : (it.done ? target : 0)));
    return { ...it, category: it.category || 'General', targetCount: target, currentCount: current, done: current >= target };
  });
}

export function computeChecklistSummary(gameId) {
  const items = getNormalizedChecklist(gameId);
  const doneCnt = items.filter((i) => i.done).length;
  const pct = items.length
    ? Math.round((items.reduce((acc, it) => acc + (it.currentCount / it.targetCount), 0) / items.length) * 100)
    : 0;
  const collectiblesItems = items.filter((it) => it.targetCount > 1);
  const totalCollCurrent = collectiblesItems.reduce((s, it) => s + it.currentCount, 0);
  const totalCollTarget = collectiblesItems.reduce((s, it) => s + it.targetCount, 0);
  return { items, doneCnt, total: items.length, pct, collectiblesItems, totalCollCurrent, totalCollTarget };
}

function renderSourcesBar(sources, grounded, generatedAt) {
  const valid = (Array.isArray(sources) ? sources : []).filter((s) => safeExternalUrl(s && s.url));
  if (!valid.length && !generatedAt) return '';
  return `
    <div class="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9892B0]">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${grounded ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/30' : 'bg-white/5 text-[#9892B0] border border-white/10'}">
          ${grounded ? 'Verificado con Google Search' : 'Generado con Gemini IA'}
        </span>
        ${valid.map((s) => `
          <a href="${esc(safeExternalUrl(s.url))}" target="_blank" rel="noopener noreferrer" class="px-2 py-0.5 rounded-md bg-[#141122] hover:bg-[#241E3D] border border-white/[0.08] text-[#C4B5FD] hover:underline truncate max-w-[180px]" title="${esc(s.title)}">
            ${esc(s.title)}
          </a>
        `).join('')}
      </div>
      ${generatedAt ? `<span class="font-mono text-[10px]">Guardado: ${formatShortDate(generatedAt)}</span>` : ''}
    </div>
  `;
}

export function evaluatePlatinum(g) {
  const diff = Number(g.difficulty) || 5;
  const hrs = Number(g.duration) || 25;
  const alerts = String(g.alerts || '').toLowerCase();
  const hasOnline = alerts.includes('online') || alerts.includes('multi') || alerts.includes('coop') || alerts.includes('servidor');
  const hasMissable = alerts.includes('perdible') || alerts.includes('missable');

  let score = 0;
  const reasons = [];
  if (diff >= 8) { score += 3; reasons.push(`Dificultad exigente (${diff}/10).`); }
  else if (diff >= 6) { score += 1; reasons.push(`Dificultad moderada-alta (${diff}/10).`); }
  else { reasons.push(`Dificultad accesible (${diff}/10).`); }

  if (hrs >= 70) { score += 3; reasons.push(`Requiere inversión larga (${hrs}h estimadas).`); }
  else if (hrs >= 35) { score += 1; reasons.push(`Duración media-larga (${hrs}h).`); }
  else { reasons.push(`Duración razonable (${hrs}h).`); }

  if (hasOnline) { score += 2; reasons.push('Contiene alertas de requisitos online o cooperativos.'); }
  if (hasMissable) { score += 1; reasons.push('Tiene trofeos perdibles: conviene revisar guía antes de empezar.'); }

  if (score <= 1) return { label: 'Recomendado', tone: 'text-emerald-300 bg-emerald-500/15 border-emerald-400/35', reasons };
  if (score <= 3) return { label: 'Recomendado con precauciones', tone: 'text-[#C4B5FD] bg-[#7C3AED]/20 border-[#8B5CF6]/35', reasons };
  if (score <= 5) return { label: 'Complicado', tone: 'text-amber-300 bg-amber-400/15 border-amber-400/35', reasons };
  return { label: 'Poco recomendable', tone: 'text-rose-400 bg-rose-500/15 border-rose-400/35', reasons };
}

function renderSessionTimerCard(g, compact = false) {
  const sess = state.activeSession;
  const isThisGame = Boolean(sess && String(sess.gameId) === String(g.id));
  const isOtherGame = Boolean(sess && String(sess.gameId) !== String(g.id));

  if (isThisGame) {
    const elapsed = formatDurationClock(getSessionElapsedMs(sess));
    return `
      <div class="rounded-xl bg-[#100E1B] border ${sess.running ? 'border-emerald-400/45' : 'border-amber-400/40'} p-3 space-y-2.5">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="w-2.5 h-2.5 rounded-full shrink-0 ${sess.running ? 'bg-emerald-500 animate-pulse' : 'bg-amber-400'}"></span>
            <span class="text-[10px] font-bold uppercase tracking-wider ${sess.running ? 'text-emerald-300' : 'text-amber-300'}">${sess.running ? 'Sesión activa' : 'En pausa'}</span>
          </div>
          <span data-session-clock class="font-mono text-base font-extrabold text-[#F3F0FF]">${elapsed}</span>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" onclick="PlatDex.toggleSessionTimer()" class="flex-1 py-2 px-2.5 rounded-lg bg-[#1B172E] hover:bg-[#241E3D] border border-white/10 text-xs font-bold text-[#F3F0FF] transition">
            ${sess.running ? '⏸ Pausar' : '▶ Reanudar'}
          </button>
          <button type="button" onclick="PlatDex.openFinishSessionModal()" class="flex-1 py-2 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-500/85 text-[#0C0A14] text-xs font-extrabold transition">
            ✓ Guardar
          </button>
          <button type="button" onclick="PlatDex.discardSessionTimer()" class="w-9 h-9 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-400 text-xs font-bold transition flex items-center justify-center" title="Descartar sesión">✕</button>
        </div>
      </div>
    `;
  }

  return `
    <div class="rounded-xl bg-[#100E1B]/80 border border-white/[0.07] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
      <div class="text-[11px] text-[#9892B0] min-w-0">
        ${isOtherGame
          ? `Sesión en <button type="button" onclick="PlatDex.openGame('${esc(sess.gameId)}', 'trophies')" class="text-[#C4B5FD] font-semibold hover:underline">${esc(sess.gameTitle)}</button> (<span data-session-clock class="font-mono text-[#F3F0FF]">${formatDurationClock(getSessionElapsedMs(sess))}</span>)`
          : (compact ? 'Cronómetro de sesión' : 'Cronometra tu sesión y guárdala en tu Diario.')}
      </div>
      <button type="button" onclick="PlatDex.startSessionTimer('${esc(g.id)}')" class="shrink-0 px-3 py-1.5 rounded-lg bg-[#1B172E] hover:bg-[#7C3AED] border border-[#8B5CF6]/30 text-[#C4B5FD] hover:text-white text-xs font-bold transition">
        ⏱ Iniciar sesión
      </button>
    </div>
  `;
}

// Desktop Split View Right Companion Rail (xl+ screens: always shows Timer + Next Phase + Checklist Counters)
function renderDesktopCompanionRail(g) {
  const key = String(g.id);
  const chk = computeChecklistSummary(key);
  const guide = getGameGuide(key);
  const steps = (guide && Array.isArray(guide.roadmap)) ? guide.roadmap : [];
  const roadmapState = state.roadmapsByGame[key] || {};
  const nextStep = steps.find((st) => !roadmapState[st.id]) || null;
  const isLoadingGuide = guideUIState.loadingGuideGameId === key;

  return `
    <aside class="hidden xl:block xl:col-span-4 space-y-4 sticky top-20 self-start max-h-[calc(100dvh-6rem)] overflow-y-auto no-scrollbar pb-4">
      <!-- Live Timer -->
      <div class="pd-card p-3.5 space-y-2.5">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-bold uppercase tracking-wider text-[#C4B5FD]">Compañero en vivo</span>
          <span data-game-progress-text class="text-[11px] font-mono font-bold text-[#F3F0FF]">${g.progress || 0}%</span>
        </div>
        ${renderSessionTimerCard(g, true)}
      </div>

      <!-- Current Roadmap Phase -->
      <div class="pd-card p-3.5 space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-[10px] font-bold uppercase tracking-wider text-[#9892B0]">Fase actual</span>
          ${steps.length ? `<button type="button" onclick="PlatDex.setGameTab('guide')" class="text-[10px] font-bold text-[#C4B5FD] hover:underline">Ver ruta &rarr;</button>` : ''}
        </div>
        ${nextStep ? `
          <div class="space-y-1.5">
            <p class="text-xs font-bold text-[#F3F0FF]">${esc(nextStep.phase || 'Paso')} · ${esc(nextStep.title)}</p>
            ${nextStep.warning ? `<p class="text-[11px] text-amber-300 bg-amber-400/10 border border-amber-400/25 rounded-lg px-2.5 py-1.5">${esc(nextStep.warning)}</p>` : ''}
            ${Array.isArray(nextStep.keyTasks) && nextStep.keyTasks.length ? `
              <div class="space-y-1 pt-0.5">
                ${nextStep.keyTasks.slice(0, 3).map((tk, tIdx) => {
                  const tkKey = `${nextStep.id}_t_${tIdx}`;
                  const tkDone = Boolean(roadmapState[tkKey]);
                  return `
                    <label class="flex items-start gap-2 text-[11px] cursor-pointer">
                      <input type="checkbox" ${tkDone ? 'checked' : ''} onchange="PlatDex.toggleRoadmapSubtask('${esc(g.id)}', '${esc(nextStep.id)}', ${tIdx})" class="mt-0.5 w-3.5 h-3.5 accent-[#8B5CF6] shrink-0">
                      <span class="${tkDone ? 'line-through text-[#9892B0]/65' : 'text-[#F3F0FF]/85'}">${esc(tk)}</span>
                    </label>
                  `;
                }).join('')}
              </div>
            ` : ''}
          </div>
        ` : steps.length ? `
          <p class="text-xs font-bold text-emerald-300">✓ Todas las fases de la ruta completadas</p>
        ` : `
          <button type="button" ${isLoadingGuide ? 'disabled' : ''} onclick="PlatDex.generateFullGuide('${esc(g.id)}', false)" class="w-full py-2 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] hover:text-white disabled:opacity-60 text-white text-xs font-bold transition">
            ${isLoadingGuide ? 'Armando guía IA...' : '⚡ Armar Guía + Checklist IA'}
          </button>
        `}
      </div>

      <!-- Compact Checklist & Counters Rail -->
      <div class="pd-card p-3.5 space-y-3">
        <div class="flex items-center justify-between">
          <div>
            <span class="text-[10px] font-bold uppercase tracking-wider text-[#9892B0]">Checklist y contadores</span>
            <p data-chk-summary-text class="text-[11px] font-mono text-[#C4B5FD]">${chk.total ? `${chk.doneCnt}/${chk.total} listos (${chk.pct}%)` : 'Sin tareas aún'}</p>
          </div>
          <button type="button" onclick="PlatDex.setGameTab('checklist')" class="text-[10px] font-bold text-[#C4B5FD] hover:underline">Abrir todo</button>
        </div>
        ${chk.total ? `
          <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div data-chk-summary-bar class="bar-fill h-full ${chk.pct >= 100 ? 'bg-emerald-500' : 'bg-[#8B5CF6]'}" style="width:${chk.pct}%"></div>
          </div>
          <div class="space-y-1.5 max-h-[360px] overflow-y-auto pr-0.5 no-scrollbar">
            ${chk.items.slice(0, 14).map((it) => renderRailChecklistRow(g.id, it)).join('')}
          </div>
        ` : `
          <p class="text-[11px] text-[#9892B0]">Genera el checklist real o manda trofeos aquí con "+ Al Checklist".</p>
        `}
      </div>
    </aside>
  `;
}

function renderRailChecklistRow(gameId, it) {
  const hasCounter = it.targetCount > 1;
  return `
    <div data-chk-row="${esc(it.id)}" data-rail="1" class="p-2 rounded-lg border transition flex items-center justify-between gap-2 ${it.done ? 'bg-emerald-500/[0.08] border-emerald-400/30 opacity-65' : 'bg-[#141122] border-white/[0.06]'}">
      <label class="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
        <input type="checkbox" data-chk-cb ${it.done ? 'checked' : ''} onchange="PlatDex.toggleChecklistItem('${esc(gameId)}', '${esc(it.id)}')" class="w-4 h-4 accent-emerald-400 shrink-0 cursor-pointer">
        <span data-chk-title class="text-[11px] truncate ${it.done ? 'line-through text-[#9892B0]' : 'text-[#F3F0FF] font-medium'}" title="${esc(it.text)}">${esc(it.text)}</span>
      </label>
      ${hasCounter ? `
        <div class="inline-flex items-center rounded-md bg-[#0C0A14] border border-white/10 shrink-0 overflow-hidden">
          <button type="button" onclick="PlatDex.stepChecklistCounter('${esc(gameId)}', '${esc(it.id)}', -1)" class="w-7 h-7 flex items-center justify-center text-xs font-bold text-[#9892B0] hover:text-white hover:bg-[#241E3D]">&minus;</button>
          <button type="button" data-chk-count onclick="PlatDex.openCounterSheet('${esc(gameId)}', '${esc(it.id)}')" class="px-1.5 h-7 font-mono text-[10px] font-bold ${it.done ? 'text-emerald-300' : 'text-[#C4B5FD]'} hover:bg-[#1B172E]">${it.currentCount}/${it.targetCount}</button>
          <button type="button" onclick="PlatDex.stepChecklistCounter('${esc(gameId)}', '${esc(it.id)}', 1)" class="w-7 h-7 flex items-center justify-center text-xs font-bold text-[#F3F0FF] hover:text-white hover:bg-[#8B5CF6]">+</button>
        </div>
      ` : ''}
    </div>
  `;
}

// Surgical DOM Updater for Checklist Items (updates main list + Split View rail + summary bars with ZERO scroll jump)
export function updateChecklistItemDom(gameId, itemId) {
  const key = String(gameId);
  const chk = computeChecklistSummary(key);
  const it = chk.items.find((x) => String(x.id) === String(itemId));
  if (!it) return false;

  const hasCounter = it.targetCount > 1;
  const itemPct = hasCounter ? Math.round((it.currentCount / it.targetCount) * 100) : (it.done ? 100 : 0);

  document.querySelectorAll(`[data-chk-row="${CSS.escape(String(itemId))}"]`).forEach((row) => {
    const isRail = row.getAttribute('data-rail') === '1';
    if (isRail) {
      row.className = `p-2 rounded-lg border transition flex items-center justify-between gap-2 ${it.done ? 'bg-emerald-500/[0.08] border-emerald-400/30 opacity-65' : 'bg-[#141122] border-white/[0.06]'}`;
    } else {
      row.className = `p-3 rounded-xl border transition ${it.done ? 'bg-emerald-500/[0.09] border-emerald-400/30 opacity-75' : 'bg-[#141122] border-white/[0.06] hover:border-white/[0.12]'}`;
    }
    const cb = row.querySelector('[data-chk-cb]');
    if (cb) cb.checked = Boolean(it.done);

    const titleEl = row.querySelector('[data-chk-title]');
    if (titleEl) {
      if (isRail) {
        titleEl.className = `text-[11px] truncate ${it.done ? 'line-through text-[#9892B0]' : 'text-[#F3F0FF] font-medium'}`;
      } else {
        titleEl.className = `text-xs sm:text-sm ${it.done ? 'line-through text-[#9892B0]' : 'text-[#F3F0FF] font-semibold'}`;
      }
    }

    const cntEl = row.querySelector('[data-chk-count]');
    if (cntEl) {
      cntEl.textContent = isRail ? `${it.currentCount}/${it.targetCount}` : `${it.currentCount} / ${it.targetCount}`;
      cntEl.className = isRail
        ? `px-1.5 h-7 font-mono text-[10px] font-bold ${it.done ? 'text-emerald-300' : 'text-[#C4B5FD]'} hover:bg-[#1B172E]`
        : `px-3 h-10 font-mono text-xs font-bold ${it.done ? 'text-emerald-300' : 'text-[#C4B5FD]'} hover:bg-[#1B172E] transition`;
    }

    const barEl = row.querySelector('[data-chk-bar]');
    if (barEl) {
      barEl.style.width = `${itemPct}%`;
      barEl.className = `bar-fill h-full ${it.done ? 'bg-emerald-500' : 'bg-[#8B5CF6]'}`;
    }
  });

  // Update summary counters & bars everywhere
  document.querySelectorAll('[data-chk-summary-text]').forEach((el) => {
    const mode = el.getAttribute('data-chk-mode') || 'short';
    if (mode === 'full') {
      el.textContent = `${chk.doneCnt} de ${chk.total} objetivos listos · ${chk.pct}% progreso${chk.totalCollTarget > 0 ? ` · Coleccionables: ${chk.totalCollCurrent}/${chk.totalCollTarget}` : ''}`;
    } else if (mode === 'pill') {
      el.textContent = `${chk.doneCnt}/${chk.total}`;
    } else {
      el.textContent = `${chk.doneCnt}/${chk.total} listos (${chk.pct}%)`;
    }
  });
  document.querySelectorAll('[data-chk-summary-bar]').forEach((el) => {
    el.style.width = `${chk.pct}%`;
    el.className = `bar-fill h-full ${chk.pct >= 100 ? 'bg-emerald-500' : 'bg-[#8B5CF6]'}`;
  });
  return true;
}

export function renderGameDetail() {
  const g = getGameById(state.activeGameId);
  if (!g) {
    return `<div class="pd-card p-10 text-center space-y-3">
      <p class="text-sm text-[#9892B0]">Juego no encontrado.</p>
      <button type="button" onclick="PlatDex.navigate('library')" class="px-4 py-2 rounded-xl bg-[#7C3AED] text-white text-xs font-bold">Volver a biblioteca</button>
    </div>`;
  }

  const key = String(g.id);
  const m = getGameMeta(g.id);
  const coverUrl = cleanCoverUrl(g);
  const tab = state.activeGameTab || 'summary';
  const isSw = isNintendo(g) || isNoPlatPs(g);
  const accent = getGameAccent(g);

  const trophies = state.trophiesByGame[key] || [];
  const tStats = computeTrophyStats(trophies);
  const missablePending = trophies.filter((t) => t.missable && !t.earned).length;
  const chk = computeChecklistSummary(key);
  const guide = getGameGuide(key);
  const steps = (guide && Array.isArray(guide.roadmap)) ? guide.roadmap : [];
  const roadmapState = state.roadmapsByGame[key] || {};
  const stepsDone = steps.filter((st) => Boolean(roadmapState[st.id])).length;
  const sess = state.activeSession && String(state.activeSession.gameId) === key ? state.activeSession : null;

  const tabs = [
    { id: 'summary', label: 'Resumen', badge: '' },
    { id: 'trophies', label: isSw ? 'Hitos 100%' : 'Trofeos', badge: tStats.total ? `${tStats.earned}/${tStats.total}` : '' },
    { id: 'checklist', label: 'Checklist', badge: chk.total ? `${chk.doneCnt}/${chk.total}` : '' },
    { id: 'guide', label: isSw ? 'Guía 100%' : 'Guía IA', badge: steps.length ? `${stepsDone}/${steps.length}` : '' },
    { id: 'notes', label: 'Notas', badge: '' }
  ];

  // Use Desktop Split View on main play tabs (trophies, guide, summary)
  const useSplitView = tab === 'trophies' || tab === 'guide' || tab === 'summary';

  return `
    <div class="space-y-4">
      <!-- Top Breadcrumb -->
      <div class="flex items-center justify-between gap-2">
        <button type="button" onclick="PlatDex.navigate('library')" class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9892B0] hover:text-white transition">
          &larr; Biblioteca
        </button>
        <div class="flex items-center gap-2">
          <button type="button" onclick="PlatDex.toggleFavorite('${esc(g.id)}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${m.favorite ? 'bg-amber-400/20 border-amber-400/40 text-amber-300' : 'bg-[#1B172E] border-white/10 text-[#9892B0] hover:text-white'}">${m.favorite ? '★ Favorito' : '☆ Favorito'}</button>
          <button type="button" onclick="PlatDex.reanalyzeGame('${esc(g.id)}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#1B172E] hover:bg-[#241E3D] border border-white/10 text-[#C4B5FD] transition">IA + Carátula</button>
        </div>
      </div>

      <!-- Sticky Mini-Header (hidden until hero scrolls out of view) -->
      <div id="game-sticky-header" class="game-sticky-bar is-hidden px-3.5 py-2.5 ${accent.border}">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-8 aspect-[2/3] rounded overflow-hidden shrink-0 border border-white/15">${renderCover(g, 'w-full h-full')}</div>
            <div class="min-w-0">
              <p class="text-xs font-extrabold text-[#F3F0FF] truncate">${esc(g.title)}</p>
              <div class="flex items-center gap-2 text-[10px] font-mono text-[#9892B0]">
                <span data-game-progress-text class="${accent.accentText} font-bold">${g.progress || 0}%</span>
                ${tStats.total ? `<span data-trophy-summary-text data-trophy-mode="short">${tStats.earned}/${tStats.total} ${isSw ? 'hitos' : 'trof.'}</span>` : ''}
                ${sess ? `<span data-session-clock class="text-emerald-300 font-bold">⏱ ${formatDurationClock(getSessionElapsedMs(sess))}</span>` : ''}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0">
            ${tabs.slice(0, 4).map((t) => `
              <button type="button" onclick="PlatDex.setGameTab('${t.id}')" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${tab === t.id ? 'bg-[#7C3AED] text-white' : 'text-[#9892B0] hover:text-white'}">${t.label}</button>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Unified Compact Hero (Eliminates duplicate HUD card!) -->
      <div id="game-hero-sentinel" class="relative rounded-2xl overflow-hidden border ${accent.border} bg-[#141122]">
        ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-20 blur-2xl scale-110" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
        <div class="absolute inset-0" style="background:${accent.glow}"></div>
        <div class="absolute inset-0 bg-gradient-to-t from-[#0C0A14] via-[#0C0A14]/78 to-[#0C0A14]/40"></div>

        <div class="relative z-10 p-4 sm:p-6 flex flex-col md:flex-row gap-4 sm:gap-6 items-start md:items-end">
          <div class="flex items-end gap-4 w-full md:w-auto">
            <div class="w-20 sm:w-28 aspect-[2/3] rounded-xl overflow-hidden border border-white/20 shadow-2xl shrink-0 bg-[#100E1B]">
              ${renderCover(g, 'w-full h-full')}
            </div>
            <div class="flex-1 min-w-0 md:hidden space-y-1.5">
              <div class="flex flex-wrap items-center gap-1.5">
                ${platformBadge(g.platform)}
                ${statusBadge(g.status)}
              </div>
              <h1 class="text-xl font-extrabold text-[#F3F0FF] leading-tight line-clamp-2">${esc(g.title)}</h1>
              <p class="text-[11px] text-[#9892B0] font-mono">${g.duration || 0}h · Dif. ${g.difficulty || '-'}/10 · <span data-game-progress-text class="${accent.accentText} font-bold">${g.progress || 0}%</span></p>
            </div>
          </div>

          <div class="flex-1 min-w-0 space-y-2.5 w-full">
            <div class="hidden md:flex flex-wrap items-center gap-2">
              ${platformBadge(g.platform)}
              ${statusBadge(g.status)}
              ${m.genre ? `<span class="text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-[#F3F0FF]">${esc(m.genre)}</span>` : ''}
              ${missablePending > 0 ? `<span class="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-400/15 text-amber-300 border border-amber-400/35 font-bold">${missablePending} perdible${missablePending > 1 ? 's' : ''}</span>` : ''}
              ${g.alerts ? `<span class="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-400/10 text-amber-300 border border-amber-400/25">${esc(g.alerts)}</span>` : ''}
            </div>
            <h1 class="hidden md:block text-3xl font-extrabold text-[#F3F0FF] tracking-tight leading-tight">${esc(g.title)}</h1>
            <p class="hidden md:block text-xs text-[#9892B0] font-mono">
              ${m.developer ? esc(m.developer) + ' · ' : ''}${m.releaseDate ? esc(m.releaseDate) + ' · ' : ''}${g.duration || 0}h estimadas · Dif. ${g.difficulty || '-'}/10${m.hoursPlayed ? ` · ${m.hoursPlayed}h jugadas` : ''}${m.rating ? ` · ★ ${m.rating}/10` : ''}
            </p>

            <!-- Sleek Purple Status Dropdown (Mockup Style) + Quick Guide CTA -->
            <div class="flex flex-wrap items-center gap-2.5 pt-1">
              <select onchange="PlatDex.quickChangeStatus('${esc(g.id)}', this.value)" class="px-3.5 py-2 rounded-xl bg-[#7C3AED]/25 hover:bg-[#7C3AED]/35 border border-[#8B5CF6]/55 text-[#E9D5FF] text-xs font-bold focus:outline-none cursor-pointer transition">
                ${((isNintendo(g) || isNoPlatPs(g)) ? STATUSES.filter((s) => s !== 'Platinado') : STATUSES).map((st) => `
                  <option value="${st}" class="bg-[#161325] text-white" ${g.status === st ? 'selected' : ''}>${st}</option>
                `).join('')}
              </select>
              ${!guide ? `
                <button type="button" onclick="PlatDex.setGameTab('guide');PlatDex.generateFullGuide('${esc(g.id)}', false);" class="px-3.5 py-1.5 rounded-xl bg-[#7C3AED]/25 hover:bg-[#7C3AED] border border-[#8B5CF6]/40 text-[#C4B5FD] hover:text-white text-xs font-bold transition">⚡ Armar Guía + Checklist IA</button>
              ` : ''}
              <div class="flex items-center gap-2 ml-auto text-[11px] font-mono">
                <span class="text-[#9892B0] hidden sm:inline">Avance</span>
                <div class="w-24 sm:w-32 h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div data-game-progress-bar class="bar-fill h-full ${(g.progress || 0) >= 100 ? 'bg-emerald-500' : 'bg-[#8B5CF6]'}" style="width:${g.progress || 0}%"></div>
                </div>
                <span data-game-progress-text class="font-bold text-[#F3F0FF]">${g.progress || 0}%</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Tabs Bar (with live counters inside badges) -->
        <div class="relative z-10 px-3 sm:px-6 border-t border-white/[0.08] bg-[#100E1B]/75 flex items-center gap-1 overflow-x-auto no-scrollbar">
          ${tabs.map((t) => `
            <button type="button" onclick="PlatDex.setGameTab('${t.id}')" class="shrink-0 px-3.5 py-3 text-xs font-bold border-b-2 transition inline-flex items-center gap-1.5 ${tab === t.id ? `${accent.tabBorder} text-[#F3F0FF]` : 'border-transparent text-[#9892B0] hover:text-white'}">
              <span>${t.label}</span>
              ${t.badge ? `<span ${t.id === 'checklist' ? 'data-chk-summary-text data-chk-mode="pill"' : (t.id === 'trophies' ? 'data-trophy-summary-text data-trophy-mode="pill"' : '')} class="px-1.5 py-0.5 rounded-md bg-white/[0.08] font-mono text-[10px] text-[#9892B0]">${t.badge}</span>` : ''}
            </button>
          `).join('')}
        </div>
      </div>

      <!-- Mobile/Tablet Compact Timer Bar (hidden on xl where Desktop Split View Rail already shows it) -->
      <div class="${useSplitView ? 'xl:hidden' : ''}">
        ${renderSessionTimerCard(g, true)}
      </div>

      <!-- Main Workspace (Desktop Split View on trophies/guide/summary; Full-width on checklist/journal/notes) -->
      ${useSplitView ? `
        <div class="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
          <div class="xl:col-span-8 min-w-0">
            ${tab === 'trophies' ? renderGameTrophiesTab(g)
              : tab === 'guide' ? renderGuideTab(g)
              : renderSummaryTab(g, m)}
          </div>
          ${renderDesktopCompanionRail(g)}
        </div>
      ` : `
        <div>
          ${tab === 'checklist' ? renderChecklistTab(g)
            : tab === 'journal' ? renderGameJournalTab(g)
            : renderNotesTab(g, m)}
        </div>
      `}
    </div>
  `;
}

function renderSummaryTab(g, m) {
  const evalRes = evaluatePlatinum(g);
  const tList = state.trophiesByGame[String(g.id)] || [];
  const tStats = computeTrophyStats(tList);
  const isSw = isNintendo(g) || isNoPlatPs(g);
  const alertsLower = String(g.alerts || '').toLowerCase();
  const hasMissable = alertsLower.includes('perdible') || alertsLower.includes('missable') || tList.some((t) => t.missable);
  const hasOnline = alertsLower.includes('online') || alertsLower.includes('coop') || tList.some((t) => t.online);
  const ringColor = (Number(g.progress) || 0) >= 100 ? '#10B981' : (isNintendo(g) ? '#F43F5E' : '#8B5CF6');

  return `
    <div class="space-y-5">
      <!-- MOCKUP OVERVIEW: Circular Progress Ring + Trophy Counts | 4-Row Spec Card -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div class="pd-card p-5 flex items-center justify-around gap-4">
          ${circularProgressSvg(g.progress || 0, 112, 8, `${g.progress || 0}%`, 'Progreso', ringColor)}
          ${!isSw && tList.length ? `
            <div class="space-y-2 text-xs font-mono font-bold text-white">
              <div class="flex items-center gap-2.5">${trophySvg('platinum', 'w-4 h-4')}<span>${tStats.platinum.earned}/${tStats.platinum.total}</span></div>
              <div class="flex items-center gap-2.5">${trophySvg('gold', 'w-4 h-4')}<span>${tStats.gold.earned}/${tStats.gold.total}</span></div>
              <div class="flex items-center gap-2.5">${trophySvg('silver', 'w-4 h-4')}<span>${tStats.silver.earned}/${tStats.silver.total}</span></div>
              <div class="flex items-center gap-2.5">${trophySvg('bronze', 'w-4 h-4')}<span>${tStats.bronze.earned}/${tStats.bronze.total}</span></div>
            </div>
          ` : `
            <div class="space-y-1.5 text-xs">
              <p class="font-bold text-white">${isSw ? 'Meta: 100%' : 'Sin trofeos cargados'}</p>
              <p class="text-[11px] text-[#9892B0]">${tList.length ? `${tStats.earned}/${tStats.total} hitos` : 'Sincroniza en Trofeos'}</p>
              <button type="button" onclick="PlatDex.setGameTab('trophies')" class="mt-1 px-3 py-1.5 rounded-lg bg-[#7C3AED]/20 border border-[#8B5CF6]/40 text-[#C4B5FD] text-[11px] font-bold">Ir a ${isSw ? 'Hitos' : 'Trofeos'}</button>
            </div>
          `}
        </div>

        <div class="pd-card p-5 flex flex-col justify-between divide-y divide-white/[0.06] text-xs">
          <div class="flex items-center justify-between py-2 first:pt-0">
            <span class="text-[#9892B0]">☆ Dificultad</span>
            <span class="font-mono font-bold text-white">${g.difficulty || '-'}/10</span>
          </div>
          <div class="flex items-center justify-between py-2">
            <span class="text-[#9892B0]">⏱ Duración</span>
            <span class="font-mono font-bold text-white">≈ ${g.duration || 0} h</span>
          </div>
          <div class="flex items-center justify-between py-2">
            <span class="text-[#9892B0]">⚠ Trofeos perdibles</span>
            <span class="font-bold ${hasMissable ? 'text-rose-400' : 'text-emerald-400'}">${hasMissable ? 'Sí' : 'No'}</span>
          </div>
          <div class="flex items-center justify-between py-2 last:pb-0">
            <span class="text-[#9892B0]">🌐 Trofeos online</span>
            <span class="font-bold ${hasOnline ? 'text-amber-300' : 'text-[#F3F0FF]'}">${hasOnline ? 'Sí' : 'No'}</span>
          </div>
        </div>
      </div>

      <!-- Manual Progress Slider -->
      <div class="pd-card p-4 space-y-2">
        <div class="flex justify-between text-xs">
          <span class="font-semibold text-[#9892B0]">Ajuste manual de progreso</span>
          <span id="detail-prog-val" class="font-mono font-bold text-[#C4B5FD]">${g.progress || 0}%</span>
        </div>
        <input type="range" min="0" max="100" value="${g.progress || 0}" oninput="document.getElementById('detail-prog-val').innerText=this.value+'%'" onchange="PlatDex.updateGameProgress('${esc(g.id)}', this.value)" class="w-full">
      </div>

      <!-- Evaluador de Platino -->
      <div class="pd-card p-5 space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-[10px] font-bold uppercase tracking-wider text-[#9892B0]">Evaluador de Platino</p>
          <span class="inline-block px-3 py-1 rounded-full text-xs font-bold border ${evalRes.tone}">${evalRes.label}</span>
        </div>
        <ul class="space-y-1.5 text-xs text-[#9892B0] list-disc pl-4">
          ${evalRes.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}
        </ul>
        ${g.worthIt ? `<p class="text-xs text-[#F3F0FF] pt-2 border-t border-white/[0.06]"><b>Veredicto guardado:</b> ${esc(g.worthIt)}</p>` : ''}
      </div>

      <!-- Edit Metadata Form -->
      <form onsubmit="PlatDex.saveGameDetails(event, '${esc(g.id)}')" class="pd-card p-5 space-y-4">
        <h3 class="text-sm font-bold text-[#F3F0FF]">Información y metadatos</h3>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label class="text-[11px] text-[#9892B0] block mb-1">Horas estimadas</label>
            <input type="number" id="ed-duration" value="${g.duration || 0}" class="pd-input w-full font-mono">
          </div>
          <div>
            <label class="text-[11px] text-[#9892B0] block mb-1">Horas jugadas</label>
            <input type="number" step="0.5" id="ed-hoursPlayed" value="${m.hoursPlayed || 0}" class="pd-input w-full font-mono">
          </div>
          <div>
            <label class="text-[11px] text-[#9892B0] block mb-1">Dificultad (1–10)</label>
            <input type="number" min="1" max="10" id="ed-difficulty" value="${g.difficulty || 5}" class="pd-input w-full font-mono">
          </div>
          <div>
            <label class="text-[11px] text-[#9892B0] block mb-1">Calificación (1–10)</label>
            <input type="number" min="0" max="10" step="0.5" id="ed-rating" value="${m.rating || ''}" placeholder="Ej. 9.5" class="pd-input w-full font-mono">
          </div>
          <div>
            <label class="text-[11px] text-[#9892B0] block mb-1">Género</label>
            <input type="text" id="ed-genre" value="${esc(m.genre || '')}" placeholder="RPG, Acción, Terror..." class="pd-input w-full">
          </div>
          <div>
            <label class="text-[11px] text-[#9892B0] block mb-1">Desarrolladora</label>
            <input type="text" id="ed-developer" value="${esc(m.developer || '')}" placeholder="FromSoftware..." class="pd-input w-full">
          </div>
          <div>
            <label class="text-[11px] text-[#9892B0] block mb-1">Lanzamiento</label>
            <input type="text" id="ed-releaseDate" value="${esc(m.releaseDate || '')}" placeholder="Ej. 2024" class="pd-input w-full">
          </div>
          <div>
            <label class="text-[11px] text-[#9892B0] block mb-1">Saga / Franquicia</label>
            <input type="text" id="ed-saga" value="${esc(m.saga || '')}" placeholder="Resident Evil, Souls..." class="pd-input w-full">
          </div>
          <div>
            <label class="text-[11px] text-[#9892B0] block mb-1">Formato</label>
            <select id="ed-format" class="pd-input w-full">
              <option value="Digital" ${m.format !== 'Físico' ? 'selected' : ''}>Digital</option>
              <option value="Físico" ${m.format === 'Físico' ? 'selected' : ''}>Físico</option>
            </select>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="text-[11px] text-[#9892B0] block mb-1">Alertas (Perdibles, Online...)</label>
            <input type="text" id="ed-alerts" value="${esc(g.alerts || '')}" class="pd-input w-full">
          </div>
          <div>
            <label class="text-[11px] text-[#9892B0] block mb-1">URL de portada</label>
            <input type="url" id="ed-cover" value="${esc(cleanCoverUrl(g))}" class="pd-input w-full">
          </div>
        </div>

        ${!isNintendo(g) ? `
          <div class="rounded-xl bg-[#141122] border border-white/[0.08] p-3.5 flex items-center justify-between gap-3">
            <div>
              <p class="text-xs font-bold text-[#F3F0FF]">Juego de PlayStation sin trofeo Platino</p>
              <p class="text-[11px] text-[#9892B0]">Actívalo si solo tiene trofeos normales (meta 100% PSN, se separa en Backlog y Trophy Room).</p>
            </div>
            <label class="inline-flex items-center gap-2 cursor-pointer shrink-0">
              <input type="checkbox" id="ed-noplat" ${isNoPlatPs(g) ? 'checked' : ''} class="w-4 h-4 accent-[#8B5CF6] rounded">
              <span class="text-xs font-bold text-[#C4B5FD]">Sin Platino</span>
            </label>
          </div>
        ` : ''}

        <div class="flex items-center justify-between pt-3 border-t border-white/[0.06]">
          <button type="button" onclick="PlatDex.deleteGame('${esc(g.id)}')" class="text-xs font-bold text-rose-400 hover:underline">Eliminar juego</button>
          <button type="submit" class="px-5 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] hover:text-white text-white text-xs font-bold transition">Guardar cambios</button>
        </div>
      </form>
    </div>
  `;
}

function getCategoryStyle(category) {
  const c = String(category || '').toLowerCase();
  if (c.includes('perdible')) return 'bg-amber-400/15 text-amber-300 border-amber-400/30';
  if (c.includes('online') || c.includes('coop')) return 'bg-rose-500/15 text-rose-400 border-rose-400/30';
  if (c.includes('coleccion')) return 'bg-[#8B5CF6]/15 text-[#C4B5FD] border-[#8B5CF6]/30';
  if (c.includes('jefe')) return 'bg-rose-500/15 text-rose-400 border-rose-400/30';
  if (c.includes('post') || c.includes('farm')) return 'bg-amber-400/15 text-amber-300 border-amber-400/30';
  return 'bg-white/[0.07] text-[#9892B0] border-white/10';
}

function renderChecklistTab(g) {
  const key = String(g.id);
  const isSw = isNintendo(g);
  const chk = computeChecklistSummary(key);
  const items = chk.items;
  const meta = getChecklistMeta(key);
  const isLoading = guideUIState.loadingChecklistGameId === key || guideUIState.loadingGuideGameId === key;

  const uniqueCats = Array.from(new Set(items.map((it) => it.category).filter(Boolean)));
  const activeFilter = guideUIState.checklistFilter || 'all';

  let filtered = items;
  if (activeFilter === 'pending') filtered = items.filter((it) => !it.done);
  else if (activeFilter === 'missable') filtered = items.filter((it) => it.missable || it.category.toLowerCase().includes('perdible'));
  else if (activeFilter === 'counters') filtered = items.filter((it) => it.targetCount > 1);
  else if (activeFilter !== 'all') filtered = items.filter((it) => it.category === activeFilter);

  const grouped = {};
  filtered.forEach((it) => {
    const cat = it.category || 'General';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(it);
  });
  const groupKeys = Object.keys(grouped);

  return `
    <div class="space-y-4">
      <!-- Header & Controls -->
      <div class="pd-card p-4 sm:p-5 space-y-4">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 class="text-base font-bold text-[#F3F0FF]">${isSw ? 'Checklist real de 100%' : 'Checklist real de Platino'}</h3>
            <p data-chk-summary-text data-chk-mode="full" class="text-xs text-[#9892B0]">
              ${items.length
                ? `${chk.doneCnt} de ${chk.total} objetivos listos · ${chk.pct}% progreso${chk.totalCollTarget > 0 ? ` · Coleccionables: ${chk.totalCollCurrent}/${chk.totalCollTarget}` : ''}`
                : 'Sin tareas aún. Genera un checklist real con contadores de coleccionables usando Google Search.'}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" ${isLoading ? 'disabled' : ''} onclick="PlatDex.generateChecklistAI('${esc(g.id)}', ${items.length > 0})" class="px-3.5 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] hover:text-white disabled:opacity-60 text-white text-xs font-bold transition">
              ${isLoading ? 'Buscando datos reales...' : (items.length ? 'Regenerar Checklist IA' : 'Generar Checklist Real (IA)')}
            </button>
          </div>
        </div>

        ${items.length ? `
          <div class="h-2 rounded-full bg-white/10 overflow-hidden">
            <div data-chk-summary-bar class="bar-fill h-full ${chk.pct >= 100 ? 'bg-emerald-500' : 'bg-[#8B5CF6]'}" style="width:${chk.pct}%"></div>
          </div>

          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            ${[
              { id: 'all', label: `Todos (${items.length})` },
              { id: 'pending', label: `Pendientes (${items.length - chk.doneCnt})` },
              ...(chk.collectiblesItems.length ? [{ id: 'counters', label: `Contadores (${chk.collectiblesItems.length})` }] : []),
              ...(items.some((i) => i.missable) ? [{ id: 'missable', label: 'Perdibles' }] : []),
              ...uniqueCats.map((c) => ({ id: c, label: c }))
            ].map((pill) => `
              <button type="button" onclick="PlatDex.setChecklistFilter('${esc(pill.id)}')" class="shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border transition ${activeFilter === pill.id ? 'bg-[#7C3AED] border-[#8B5CF6] text-white' : 'bg-[#141122] border-white/[0.08] text-[#9892B0] hover:text-white'}">${esc(pill.label)}</button>
            `).join('')}
          </div>
        ` : ''}

        <!-- Manual Add Form -->
        <form onsubmit="PlatDex.addChecklistItem(event, '${esc(g.id)}')" class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-white/[0.06]">
          <input type="text" id="new-chk-text" required placeholder="Añadir tarea o coleccionable (ej. Cuervos de Odín)..." class="pd-input sm:col-span-5">
          <select id="new-chk-cat" class="pd-input sm:col-span-3">
            ${CHECKLIST_CATEGORIES.map((cat) => `<option value="${esc(cat)}">${esc(cat)}</option>`).join('')}
          </select>
          <input type="number" id="new-chk-target" min="1" max="2000" value="1" title="Meta / total de coleccionables (1 = tarea simple)" placeholder="Meta (ej. 48)" class="pd-input font-mono sm:col-span-2">
          <button type="submit" class="px-4 py-2 rounded-xl bg-[#241E3D] hover:bg-[#2D264A] text-[#F3F0FF] text-xs font-bold border border-white/10 sm:col-span-2 transition">+ Añadir</button>
        </form>
      </div>

      ${isLoading ? `
        <div class="pd-card p-10 text-center space-y-2.5">
          <div class="inline-block w-6 h-6 border-2 border-white/15 border-t-[#A78BFA] rounded-full animate-spin"></div>
          <p class="text-xs font-semibold text-[#F3F0FF]">Consultando PSNProfiles, PowerPyx y wikis para ${esc(g.title)}...</p>
          <p class="text-[11px] text-[#9892B0]">Buscando coleccionables reales, cantidades exactas y perdibles.</p>
        </div>
      ` : !items.length ? `
        <div class="pd-card p-10 text-center space-y-3">
          <p class="text-sm font-bold text-[#F3F0FF]">Sin checklist específico para ${esc(g.title)}</p>
          <p class="text-xs text-[#9892B0] max-w-md mx-auto leading-relaxed">
            Pulsa el botón para generar un checklist real con contadores <span class="font-mono text-[#C4B5FD]">- / +</span> para coleccionables, perdibles y jefes, o agrega tareas desde Trofeos.
          </p>
          <div class="flex flex-wrap justify-center gap-2 pt-1">
            <button type="button" onclick="PlatDex.generateChecklistAI('${esc(g.id)}', false)" class="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] hover:text-white text-white text-xs font-bold transition">Generar Checklist Real (IA)</button>
            <button type="button" onclick="PlatDex.generateFullGuide('${esc(g.id)}', false)" class="px-4 py-2 rounded-xl bg-[#241E3D] hover:bg-[#2D264A] text-[#C4B5FD] text-xs font-bold border border-[#8B5CF6]/30 transition">Generar Guía + Checklist</button>
          </div>
        </div>
      ` : !groupKeys.length ? `
        <div class="pd-card p-8 text-center text-xs text-[#9892B0]">No hay tareas en este filtro.</div>
      ` : `
        <div class="space-y-4">
          ${groupKeys.map((cat) => {
            const grp = grouped[cat];
            const grpDone = grp.filter((i) => i.done).length;
            return `
              <div class="pd-card p-4 sm:p-5 space-y-2.5">
                <div class="flex items-center justify-between border-b border-white/[0.06] pb-2">
                  <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getCategoryStyle(cat)}">${esc(cat)}</span>
                  <span class="text-[11px] font-mono text-[#9892B0]">${grpDone}/${grp.length}</span>
                </div>
                <div class="space-y-2">
                  ${grp.map((it) => renderChecklistItemRow(g.id, it)).join('')}
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `}

      ${meta ? `<div class="pd-card px-5 py-3">${renderSourcesBar(meta.sources, meta.grounded, meta.generatedAt)}</div>` : ''}
    </div>
  `;
}

function renderChecklistItemRow(gameId, it) {
  const hasCounter = it.targetCount > 1;
  const pct = hasCounter ? Math.round((it.currentCount / it.targetCount) * 100) : (it.done ? 100 : 0);

  return `
    <div data-chk-row="${esc(it.id)}" class="p-3 rounded-xl border transition ${it.done ? 'bg-emerald-500/[0.09] border-emerald-400/30 opacity-75' : 'bg-[#141122] border-white/[0.06] hover:border-white/[0.12]'}">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div class="flex items-start gap-3 flex-1 min-w-0">
          <label class="p-1 -m-1 cursor-pointer shrink-0">
            <input type="checkbox" data-chk-cb ${it.done ? 'checked' : ''} onchange="PlatDex.toggleChecklistItem('${esc(gameId)}', '${esc(it.id)}')" class="w-5 h-5 accent-emerald-400 cursor-pointer">
          </label>
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span data-chk-title class="text-xs sm:text-sm ${it.done ? 'line-through text-[#9892B0]' : 'text-[#F3F0FF] font-semibold'}">${esc(it.text)}</span>
              ${it.missable ? '<span class="px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-300 border border-amber-400/30 text-[10px] font-bold">Perdible</span>' : ''}
              ${it.linkedTrophyId ? '<span class="px-1.5 py-0.5 rounded bg-[#7C3AED]/20 text-[#C4B5FD] border border-[#8B5CF6]/30 text-[10px] font-semibold">Trofeo vinculado</span>' : ''}
            </div>
            ${it.detail ? `<p class="text-[11px] text-[#9892B0] mt-0.5 leading-relaxed">${esc(it.detail)}</p>` : ''}
            ${hasCounter ? `
              <div class="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden max-w-xs">
                <div data-chk-bar class="bar-fill h-full ${it.done ? 'bg-emerald-500' : 'bg-[#8B5CF6]'}" style="width:${pct}%"></div>
              </div>
            ` : ''}
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 shrink-0 pl-8 sm:pl-0">
          ${hasCounter ? `
            <div class="inline-flex items-center rounded-xl bg-[#0C0A14] border border-white/10 overflow-hidden">
              <button type="button" onclick="PlatDex.stepChecklistCounter('${esc(gameId)}', '${esc(it.id)}', -1)" class="w-10 h-10 flex items-center justify-center text-base font-bold text-[#9892B0] hover:text-white hover:bg-[#241E3D] active:scale-95 transition" aria-label="Restar 1">&minus;</button>
              <button type="button" data-chk-count onclick="PlatDex.openCounterSheet('${esc(gameId)}', '${esc(it.id)}')" title="Toca para ajustar número exacto" class="px-3 h-10 font-mono text-xs font-bold ${it.done ? 'text-emerald-300' : 'text-[#C4B5FD]'} hover:bg-[#1B172E] transition">
                ${it.currentCount} / ${it.targetCount}
              </button>
              <button type="button" onclick="PlatDex.stepChecklistCounter('${esc(gameId)}', '${esc(it.id)}', 1)" class="w-10 h-10 flex items-center justify-center text-base font-bold text-[#F3F0FF] hover:text-white hover:bg-[#8B5CF6] active:scale-95 transition" aria-label="Sumar 1">+</button>
            </div>
          ` : ''}
          <button type="button" onclick="PlatDex.deleteChecklistItem('${esc(gameId)}', '${esc(it.id)}')" class="w-9 h-9 rounded-xl text-xs text-[#9892B0] hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition" title="Eliminar">✕</button>
        </div>
      </div>
    </div>
  `;
}

function renderGuideTab(g) {
  const key = String(g.id);
  const isSw = isNintendo(g);
  const guide = getGameGuide(key);
  const ov = (guide && guide.overview) || g.briefing || null;
  const steps = (guide && Array.isArray(guide.roadmap)) ? guide.roadmap : [];
  const roadmapState = state.roadmapsByGame[key] || {};
  const isLoading = guideUIState.loadingGuideGameId === key;

  const doneSteps = steps.filter((st) => Boolean(roadmapState[st.id])).length;
  const roadmapPct = steps.length ? Math.round((doneSteps / steps.length) * 100) : 0;

  return `
    <div class="space-y-4">
      <!-- Action & Tactical Overview Card -->
      <div class="pd-card p-4 sm:p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-base font-bold text-[#F3F0FF]">${isSw ? 'Guía táctica de 100% (IA + Google Search)' : 'Guía táctica de Platino (IA + Google Search)'}</h3>
            <p class="text-xs text-[#9892B0]">Ruta específica, perdibles y checklist con coleccionables reales</p>
          </div>
          <button type="button" id="btn-gen-full-guide" ${isLoading ? 'disabled' : ''} onclick="PlatDex.generateFullGuide('${esc(g.id)}', ${Boolean(guide)})" class="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] hover:text-white disabled:opacity-60 text-white text-xs font-bold transition">
            ${isLoading ? 'Investigando guía real...' : (guide ? 'Regenerar Guía + Checklist IA' : 'Generar Guía Real + Checklist IA')}
          </button>
        </div>

        ${isLoading ? `
          <div class="rounded-xl bg-[#141122] border border-[#8B5CF6]/30 p-6 text-center space-y-2">
            <div class="inline-block w-6 h-6 border-2 border-white/15 border-t-[#A78BFA] rounded-full animate-spin"></div>
            <p class="text-xs font-semibold text-[#F3F0FF]">Consultando PSNProfiles, PowerPyx y wikis de ${esc(g.title)}...</p>
            <p class="text-[11px] text-[#9892B0]">Construyendo ruta paso a paso real y checklist con contadores de coleccionables.</p>
          </div>
        ` : ov ? `
          ${ov.startTip ? `
            <div class="rounded-xl bg-[#141122] border border-[#8B5CF6]/30 p-4">
              <p class="text-[10px] font-bold uppercase tracking-wider text-[#C4B5FD]">Consejo de arranque</p>
              <p class="text-sm font-semibold text-[#F3F0FF] mt-1 leading-relaxed">${esc(ov.startTip)}</p>
            </div>
          ` : ''}
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="rounded-xl bg-[#141122] p-3.5 border border-white/[0.06]">
              <p class="text-[10px] uppercase text-[#9892B0]">Partidas${ov.estimatedHours ? ' · Duración' : ''}</p>
              <p class="text-xs font-semibold text-[#F3F0FF] mt-1">${esc(ov.runs || '-')}${ov.estimatedHours ? ` (${esc(ov.estimatedHours)})` : ''}</p>
            </div>
            <div class="rounded-xl bg-[#141122] p-3.5 border border-white/[0.06]">
              <p class="text-[10px] uppercase text-[#9892B0]">Dificultad${ov.difficulty ? ` (${esc(ov.difficulty)})` : ''}</p>
              <p class="text-xs font-semibold text-[#F3F0FF] mt-1">${esc(ov.difficultyReq || '-')}</p>
            </div>
            <div class="rounded-xl bg-[#141122] p-3.5 border border-amber-400/25">
              <p class="text-[10px] uppercase text-amber-300">Perdibles</p>
              <p class="text-xs font-semibold text-[#F3F0FF] mt-1">${esc(ov.missables || '-')}</p>
            </div>
            <div class="rounded-xl bg-[#141122] p-3.5 border border-white/[0.06]">
              <p class="text-[10px] uppercase text-[#9892B0]">Online / Coop</p>
              <p class="text-xs font-semibold text-[#F3F0FF] mt-1">${esc(ov.online || '-')}</p>
            </div>
          </div>
          ${guide ? renderSourcesBar(guide.sources, guide.grounded, guide.generatedAt) : ''}
        ` : `
          <div class="rounded-xl bg-[#141122] border border-white/[0.08] p-6 text-center space-y-2.5">
            <p class="text-sm font-bold text-[#F3F0FF]">Aún no has generado la guía real de ${esc(g.title)}</p>
            <p class="text-xs text-[#9892B0] max-w-lg mx-auto leading-relaxed">
              Pulsa <b class="text-[#F3F0FF]">"Generar Guía Real + Checklist IA"</b> para consultar PSNProfiles, PowerPyx y wikis y crear una ruta paso a paso exclusiva para este título junto con sus contadores de coleccionables.
            </p>
          </div>
        `}
      </div>

      <!-- Game-Specific Interactive Roadmap -->
      ${steps.length ? `
        <div class="pd-card p-4 sm:p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-base font-bold text-[#F3F0FF]">Ruta paso a paso para ${esc(g.title)}</h3>
              <p class="text-xs text-[#9892B0]">${doneSteps} de ${steps.length} fases completadas (${roadmapPct}%)</p>
            </div>
            <button type="button" onclick="PlatDex.setGameTab('checklist')" class="px-3 py-1.5 rounded-lg bg-[#141122] hover:bg-[#241E3D] border border-white/10 text-xs font-semibold text-[#C4B5FD] transition">
              Ir al Checklist &rarr;
            </button>
          </div>

          <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div class="bar-fill h-full ${roadmapPct >= 100 ? 'bg-emerald-500' : 'bg-[#8B5CF6]'}" style="width:${roadmapPct}%"></div>
          </div>

          <div class="space-y-3">
            ${steps.map((st, idx) => {
              const done = Boolean(roadmapState[st.id]);
              const tasks = Array.isArray(st.keyTasks) ? st.keyTasks : [];
              const focusList = Array.isArray(st.focusTrophies) ? st.focusTrophies : [];
              return `
                <div class="p-4 rounded-xl border transition ${done ? 'bg-emerald-500/[0.08] border-emerald-400/30 opacity-75' : 'bg-[#141122] border-white/[0.08]'}">
                  <div class="flex items-start gap-3">
                    <input type="checkbox" ${done ? 'checked' : ''} onchange="PlatDex.toggleRoadmapStep('${esc(g.id)}', '${esc(st.id)}')" class="mt-1 w-4 h-4 accent-emerald-400 cursor-pointer shrink-0">
                    <div class="flex-1 min-w-0 space-y-2">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#7C3AED]/20 text-[#C4B5FD] border border-[#8B5CF6]/30">${esc(st.phase || ('Paso ' + (idx + 1)))}</span>
                        <h4 class="text-xs sm:text-sm font-bold ${done ? 'line-through text-[#9892B0]' : 'text-[#F3F0FF]'}">${esc(st.title)}</h4>
                      </div>
                      ${st.summary ? `<p class="text-xs text-[#9892B0] leading-relaxed">${esc(st.summary)}</p>` : ''}
                      ${st.warning ? `
                        <div class="rounded-lg bg-amber-400/10 border border-amber-400/30 px-3 py-2 text-[11px] text-amber-300">
                          <b>Alerta:</b> ${esc(st.warning)}
                        </div>
                      ` : ''}
                      ${focusList.length ? `
                        <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span class="text-[10px] uppercase tracking-wider text-[#9892B0] font-bold">${isSw ? 'Hitos clave:' : 'Trofeos clave:'}</span>
                          ${focusList.map((ft) => `
                            <button type="button" onclick="PlatDex.focusTrophySearch('${esc(ft)}')" title="Buscar en la pestaña de trofeos" class="px-2 py-0.5 rounded-md bg-[#1B172E] hover:bg-[#7C3AED]/30 border border-[#8B5CF6]/30 text-[10px] font-semibold text-[#C4B5FD] transition">
                              ${esc(ft)}
                            </button>
                          `).join('')}
                        </div>
                      ` : ''}
                      ${tasks.length ? `
                        <div class="pt-1 space-y-1.5">
                          ${tasks.map((tk, tIdx) => {
                            const tkKey = `${st.id}_t_${tIdx}`;
                            const tkDone = Boolean(roadmapState[tkKey]);
                            return `
                              <label class="flex items-start gap-2 text-xs cursor-pointer">
                                <input type="checkbox" ${tkDone ? 'checked' : ''} onchange="PlatDex.toggleRoadmapSubtask('${esc(g.id)}', '${esc(st.id)}', ${tIdx})" class="mt-0.5 w-3.5 h-3.5 accent-[#8B5CF6] cursor-pointer shrink-0">
                                <span class="${tkDone ? 'line-through text-[#9892B0]/70' : 'text-[#F3F0FF]/90'}">${esc(tk)}</span>
                              </label>
                            `;
                          }).join('')}
                        </div>
                      ` : ''}
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : (!isLoading && ov) ? `
        <div class="pd-card p-6 text-center space-y-3">
          <p class="text-xs text-[#9892B0]">Tienes el resumen rápido guardado, pero aún no generas la ruta paso a paso específica ni el checklist con contadores.</p>
          <button type="button" onclick="PlatDex.generateFullGuide('${esc(g.id)}', true)" class="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] hover:text-white text-white text-xs font-bold transition">Generar ruta específica + checklist (IA)</button>
        </div>
      ` : ''}
    </div>
  `;
}

function renderGameJournalTab(g) {
  const entries = state.journal.filter((j) => String(j.gameId) === String(g.id));
  return `
    <div class="space-y-5">
      <form onsubmit="PlatDex.addJournalEntry(event, '${esc(g.id)}')" class="pd-card p-5 space-y-3">
        <h3 class="text-sm font-bold text-[#F3F0FF]">Registrar sesión de juego</h3>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input type="date" id="gj-date" value="${new Date().toISOString().slice(0, 10)}" class="pd-input">
          <input type="number" step="0.5" min="0.5" id="gj-hours" placeholder="Horas jugadas (ej. 2.5)" required class="pd-input">
          <input type="number" min="0" id="gj-trophies" placeholder="Trofeos obtenidos" class="pd-input">
        </div>
        <textarea id="gj-summary" rows="2" required placeholder="¿Qué avanzaste en esta sesión?" class="pd-input w-full"></textarea>
        <div class="text-right">
          <button type="submit" class="px-5 py-2 rounded-xl bg-[#7C3AED] text-white text-xs font-bold">Guardar sesión</button>
        </div>
      </form>

      <div class="space-y-2.5">
        ${entries.length ? entries.map((e) => `
          <div class="pd-card p-4 flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2 text-xs font-mono text-[#C4B5FD]">
                <span>${formatShortDate(e.date)}</span>
                <span>·</span>
                <span>${e.hours}h</span>
                ${e.trophiesEarned ? `<span>· +${e.trophiesEarned} trofeos</span>` : ''}
              </div>
              <p class="text-xs sm:text-sm text-[#F3F0FF] leading-relaxed">${esc(e.summary)}</p>
            </div>
            <button type="button" onclick="PlatDex.deleteJournalEntry('${esc(e.id)}')" class="text-xs text-[#9892B0] hover:text-rose-400">✕</button>
          </div>
        `).join('') : `<div class="pd-card p-8 text-center text-xs text-[#9892B0]">Sin sesiones registradas para este juego aún.</div>`}
      </div>
    </div>
  `;
}

function renderNotesTab(g, m) {
  return `
    <div class="pd-card p-5 space-y-3">
      <h3 class="text-sm font-bold text-[#F3F0FF]">Notas personales</h3>
      <textarea id="game-notes-area" rows="8" placeholder="Escribe builds, ubicaciones, contraseñas de cofres, coleccionables pendientes..." class="pd-input w-full leading-relaxed">${esc(m.personalNotes || g.notes || '')}</textarea>
      <div class="flex justify-end">
        <button type="button" onclick="PlatDex.saveGameNotes('${esc(g.id)}')" class="px-5 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] hover:text-white text-white text-xs font-bold transition">Guardar notas</button>
      </div>
    </div>
  `;
}

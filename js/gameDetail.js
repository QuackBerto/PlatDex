import { STATUSES, CHECKLIST_CATEGORIES } from './config.js';
import {
  state, getGameById, getGameMeta, getGameGuide, getChecklistMeta, isNintendo,
  getSessionElapsedMs, formatDurationClock
} from './store.js';
import { esc, renderCover, cleanCoverUrl, statusBadge, platformBadge, formatShortDate } from './ui.js';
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

function renderSourcesBar(sources, grounded, generatedAt) {
  const valid = (Array.isArray(sources) ? sources : []).filter((s) => safeExternalUrl(s && s.url));
  if (!valid.length && !generatedAt) return '';
  return `
    <div class="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8DA4C3]">
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${grounded ? 'bg-[#39C98A]/15 text-[#39C98A] border border-[#39C98A]/30' : 'bg-white/5 text-[#8DA4C3] border border-white/10'}">
          ${grounded ? 'Verificado con Google Search' : 'Generado con Gemini IA'}
        </span>
        ${valid.map((s) => `
          <a href="${esc(safeExternalUrl(s.url))}" target="_blank" rel="noopener noreferrer" class="px-2 py-0.5 rounded-md bg-[#101A2B] hover:bg-[#1E3049] border border-white/[0.08] text-[#4BA8FF] hover:underline truncate max-w-[180px]" title="${esc(s.title)}">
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

  if (score <= 1) return { label: 'Recomendado', tone: 'text-[#39C98A] bg-[#39C98A]/15 border-[#39C98A]/35', reasons };
  if (score <= 3) return { label: 'Recomendado con precauciones', tone: 'text-[#4BA8FF] bg-[#0070D1]/20 border-[#4BA8FF]/35', reasons };
  if (score <= 5) return { label: 'Complicado', tone: 'text-[#E7B957] bg-[#E7B957]/15 border-[#E7B957]/35', reasons };
  return { label: 'Poco recomendable', tone: 'text-[#E45C67] bg-[#E45C67]/15 border-[#E45C67]/35', reasons };
}

function renderSessionTimerBar(g) {
  const sess = state.activeSession;
  const isThisGame = Boolean(sess && String(sess.gameId) === String(g.id));
  const isOtherGame = Boolean(sess && String(sess.gameId) !== String(g.id));

  if (isThisGame) {
    const elapsed = formatDurationClock(getSessionElapsedMs(sess));
    return `
      <div class="rounded-xl bg-[#0B1220] border ${sess.running ? 'border-[#39C98A]/45' : 'border-[#E7B957]/40'} px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div class="flex items-center gap-2.5">
          <span class="w-2.5 h-2.5 rounded-full shrink-0 ${sess.running ? 'bg-[#39C98A] animate-pulse' : 'bg-[#E7B957]'}"></span>
          <div>
            <p class="text-[10px] font-bold uppercase tracking-wider ${sess.running ? 'text-[#39C98A]' : 'text-[#E7B957]'}">${sess.running ? 'Cronómetro activo' : 'Sesión en pausa'}</p>
            <p data-session-clock class="font-mono text-base font-extrabold text-[#E8F1FF] leading-tight">${elapsed}</p>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-1.5">
          <button type="button" onclick="PlatDex.toggleSessionTimer()" class="px-3 py-1.5 rounded-lg bg-[#17263C] hover:bg-[#1E3049] border border-white/10 text-xs font-bold text-[#E8F1FF] transition">
            ${sess.running ? '⏸ Pausar' : '▶ Reanudar'}
          </button>
          <button type="button" onclick="PlatDex.openFinishSessionModal()" class="px-3 py-1.5 rounded-lg bg-[#39C98A] hover:bg-[#39C98A]/85 text-[#080D18] text-xs font-extrabold transition">
            ✓ Terminar y guardar
          </button>
          <button type="button" onclick="PlatDex.discardSessionTimer()" class="px-2.5 py-1.5 rounded-lg bg-[#E45C67]/15 hover:bg-[#E45C67]/25 border border-[#E45C67]/30 text-[#E45C67] text-xs font-bold transition" title="Descartar sesión">✕</button>
        </div>
      </div>
    `;
  }

  return `
    <div class="rounded-xl bg-[#0B1220]/70 border border-white/[0.06] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
      <div class="text-[11px] text-[#8DA4C3]">
        ${isOtherGame
          ? `Sesión activa en <button type="button" onclick="PlatDex.openGame('${esc(sess.gameId)}', 'trophies')" class="text-[#4BA8FF] font-semibold hover:underline">${esc(sess.gameTitle)}</button> (<span data-session-clock class="font-mono text-[#E8F1FF]">${formatDurationClock(getSessionElapsedMs(sess))}</span>)`
          : 'Cronometra tu sesión de juego y guárdala directo en tu Gaming Journal.'}
      </div>
      <button type="button" onclick="PlatDex.startSessionTimer('${esc(g.id)}')" class="px-3 py-1.5 rounded-lg bg-[#17263C] hover:bg-[#0070D1] border border-[#4BA8FF]/30 text-[#4BA8FF] hover:text-white text-xs font-bold transition">
        ⏱ Iniciar sesión
      </button>
    </div>
  `;
}

function renderActivePlatinumHud(g) {
  const key = String(g.id);
  const isSw = isNintendo(g);
  const trophies = state.trophiesByGame[key] || [];
  const tStats = computeTrophyStats(trophies);
  const missablePending = trophies.filter((t) => t.missable && !t.earned).length;

  const rawChecklist = Array.isArray(state.checklistsByGame[key]) ? state.checklistsByGame[key] : [];
  const chkDone = rawChecklist.filter((it) => {
    const target = Math.max(1, Number(it.targetCount) || 1);
    const cur = it.currentCount != null ? Number(it.currentCount) : (it.done ? target : 0);
    return cur >= target;
  }).length;
  const chkPct = rawChecklist.length
    ? Math.round((rawChecklist.reduce((acc, it) => {
        const target = Math.max(1, Number(it.targetCount) || 1);
        const cur = Math.max(0, Math.min(target, it.currentCount != null ? Number(it.currentCount) : (it.done ? target : 0)));
        return acc + (cur / target);
      }, 0) / rawChecklist.length) * 100)
    : 0;

  const guide = getGameGuide(key);
  const steps = (guide && Array.isArray(guide.roadmap)) ? guide.roadmap : [];
  const roadmapState = state.roadmapsByGame[key] || {};
  const stepsDone = steps.filter((st) => Boolean(roadmapState[st.id])).length;
  const nextStep = steps.find((st) => !roadmapState[st.id]) || null;
  const isLoadingGuide = guideUIState.loadingGuideGameId === key;

  return `
    <div class="pd-card p-4 border-[#4BA8FF]/20 space-y-3">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="w-2 h-2 rounded-full ${g.status === 'Jugando' ? 'bg-[#39C98A] animate-pulse' : 'bg-[#4BA8FF]'}"></span>
          <span class="text-[11px] font-bold uppercase tracking-wider text-[#E8F1FF]">${isSw ? 'Modo 100% Activo' : 'Modo Platino Activo'}</span>
          ${missablePending > 0 ? `<span class="px-2 py-0.5 rounded-full bg-[#E7B957]/15 border border-[#E7B957]/35 text-[#E7B957] text-[10px] font-bold">${missablePending} perdible${missablePending > 1 ? 's' : ''} pendiente${missablePending > 1 ? 's' : ''}</span>` : ''}
        </div>
        ${!guide ? `
          <button type="button" ${isLoadingGuide ? 'disabled' : ''} onclick="PlatDex.setGameTab('guide');PlatDex.generateFullGuide('${esc(g.id)}', false);" class="px-3 py-1.5 rounded-lg bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] disabled:opacity-60 text-white text-[11px] font-bold transition">
            ${isLoadingGuide ? 'Armando guía IA...' : '⚡ Armar Guía + Checklist IA'}
          </button>
        ` : nextStep ? `
          <button type="button" onclick="PlatDex.setGameTab('guide')" class="text-[11px] text-[#4BA8FF] hover:underline truncate max-w-xs sm:max-w-md text-left">
            Siguiente fase: <b class="text-[#E8F1FF]">${esc(nextStep.phase || 'Paso')} · ${esc(nextStep.title)}</b> &rarr;
          </button>
        ` : `<span class="text-[11px] font-bold text-[#39C98A]">✓ Todas las fases de la ruta completadas</span>`}
      </div>

      ${renderSessionTimerBar(g)}

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <button type="button" onclick="PlatDex.setGameTab('trophies')" class="rounded-xl bg-[#101A2B] hover:bg-[#1E3049] border border-white/[0.07] p-3 text-left transition">
          <div class="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#8DA4C3]">
            <span>${isSw ? 'Hitos 100%' : 'Trofeos base'}</span>
            <span class="font-mono font-bold ${tStats.pct >= 100 && tStats.total > 0 ? 'text-[#39C98A]' : 'text-[#4BA8FF]'}">${tStats.total ? `${tStats.earned}/${tStats.total} (${tStats.pct}%)` : 'Sin cargar'}</span>
          </div>
          <div class="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div class="bar-fill h-full ${tStats.pct >= 100 && tStats.total > 0 ? 'bg-[#39C98A]' : 'bg-[#4BA8FF]'}" style="width:${tStats.pct}%"></div>
          </div>
        </button>

        <button type="button" onclick="PlatDex.setGameTab('checklist')" class="rounded-xl bg-[#101A2B] hover:bg-[#1E3049] border border-white/[0.07] p-3 text-left transition">
          <div class="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#8DA4C3]">
            <span>Checklist / Coleccionables</span>
            <span class="font-mono font-bold ${chkPct >= 100 && rawChecklist.length > 0 ? 'text-[#39C98A]' : 'text-[#4BA8FF]'}">${rawChecklist.length ? `${chkDone}/${rawChecklist.length} (${chkPct}%)` : 'Sin generar'}</span>
          </div>
          <div class="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div class="bar-fill h-full bg-[#39C98A]" style="width:${chkPct}%"></div>
          </div>
        </button>

        <button type="button" onclick="PlatDex.setGameTab('guide')" class="rounded-xl bg-[#101A2B] hover:bg-[#1E3049] border border-white/[0.07] p-3 text-left transition">
          <div class="flex items-center justify-between text-[10px] uppercase tracking-wider text-[#8DA4C3]">
            <span>Ruta paso a paso</span>
            <span class="font-mono font-bold ${steps.length && stepsDone === steps.length ? 'text-[#39C98A]' : 'text-[#4BA8FF]'}">${steps.length ? `${stepsDone}/${steps.length} fases` : 'Sin generar'}</span>
          </div>
          <div class="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div class="bar-fill h-full ${steps.length && stepsDone === steps.length ? 'bg-[#39C98A]' : 'bg-[#0070D1]'}" style="width:${steps.length ? Math.round((stepsDone / steps.length) * 100) : 0}%"></div>
          </div>
        </button>
      </div>
    </div>
  `;
}

export function renderGameDetail() {
  const g = getGameById(state.activeGameId);
  if (!g) {
    return `<div class="pd-card p-10 text-center space-y-3">
      <p class="text-sm text-[#8DA4C3]">Juego no encontrado.</p>
      <button type="button" onclick="PlatDex.navigate('library')" class="px-4 py-2 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Volver a biblioteca</button>
    </div>`;
  }

  const m = getGameMeta(g.id);
  const coverUrl = cleanCoverUrl(g);
  const tab = state.activeGameTab || 'summary';
  const isSw = isNintendo(g);

  const tabs = [
    { id: 'summary', label: 'Resumen' },
    { id: 'trophies', label: isSw ? 'Hitos 100% (Nintendo)' : 'Trofeos' },
    { id: 'checklist', label: 'Checklist' },
    { id: 'guide', label: isSw ? 'Guía al 100%' : 'Guía de platino' },
    { id: 'journal', label: 'Diario' },
    { id: 'notes', label: 'Notas' }
  ];

  return `
    <div class="space-y-5">
      <!-- Breadcrumb -->
      <div class="flex items-center justify-between">
        <button type="button" onclick="PlatDex.navigate('library')" class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8DA4C3] hover:text-white transition">
          &larr; Volver a Biblioteca
        </button>
        <div class="flex items-center gap-2">
          <button type="button" onclick="PlatDex.toggleFavorite('${esc(g.id)}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${m.favorite ? 'bg-[#E7B957]/20 border-[#E7B957]/40 text-[#E7B957]' : 'bg-[#17263C] border-white/10 text-[#8DA4C3] hover:text-white'}">${m.favorite ? '★ Favorito' : '☆ Favorito'}</button>
          <button type="button" onclick="PlatDex.reanalyzeGame('${esc(g.id)}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#17263C] hover:bg-[#1E3049] border border-white/10 text-[#4BA8FF] transition">IA + Carátula</button>
        </div>
      </div>

      <!-- Hero Header -->
      <div class="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-[#101A2B]">
        ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-25 blur-2xl scale-110" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
        <div class="absolute inset-0 bg-gradient-to-t from-[#080D18] via-[#080D18]/75 to-[#080D18]/40"></div>
        <div class="relative z-10 p-5 md:p-7 flex flex-col md:flex-row gap-6 items-start md:items-end">
          <div class="w-28 sm:w-36 aspect-[2/3] rounded-xl overflow-hidden border border-white/20 shadow-2xl shrink-0 bg-[#0B1220]">
            ${renderCover(g, 'w-full h-full')}
          </div>
          <div class="flex-1 min-w-0 space-y-3">
            <div class="flex flex-wrap items-center gap-2">
              ${platformBadge(g.platform)}
              ${statusBadge(g.status)}
              ${m.genre ? `<span class="text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-[#E8F1FF]">${esc(m.genre)}</span>` : ''}
              ${g.alerts ? `<span class="text-[11px] px-2.5 py-0.5 rounded-full bg-[#E7B957]/15 text-[#E7B957] border border-[#E7B957]/30">${esc(g.alerts)}</span>` : ''}
            </div>
            <h1 class="text-2xl md:text-4xl font-extrabold text-[#E8F1FF] tracking-tight leading-tight">${esc(g.title)}</h1>
            <p class="text-xs text-[#8DA4C3] font-mono">
              ${m.developer ? esc(m.developer) + ' · ' : ''}${m.releaseDate ? esc(m.releaseDate) + ' · ' : ''}${g.duration || 0}h estimadas · Dif. ${g.difficulty || '-'}/10${m.hoursPlayed ? ` · ${m.hoursPlayed}h jugadas` : ''}${m.rating ? ` · ★ ${m.rating}/10` : ''}
            </p>
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <button type="button" onclick="PlatDex.quickChangeStatus('${esc(g.id)}', 'Jugando')" class="px-4 py-2 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Marcar como Jugando</button>
              <button type="button" onclick="PlatDex.setGameTab('trophies')" class="px-4 py-2 rounded-xl bg-[#17263C] hover:bg-[#1E3049] text-[#E8F1FF] text-xs font-semibold border border-white/10 transition">${isSw ? 'Hitos 100%' : 'Ver trofeos'}</button>
              <button type="button" onclick="PlatDex.setGameTab('checklist')" class="px-4 py-2 rounded-xl bg-[#17263C] hover:bg-[#1E3049] text-[#E8F1FF] text-xs font-semibold border border-white/10 transition">Checklist</button>
              <button type="button" onclick="PlatDex.setGameTab('guide')" class="px-4 py-2 rounded-xl bg-[#17263C] hover:bg-[#1E3049] text-[#4BA8FF] text-xs font-semibold border border-[#4BA8FF]/30 transition">${isSw ? 'Guía 100%' : 'Guía de platino'}</button>
            </div>
          </div>
        </div>

        <!-- Tabs Bar -->
        <div class="relative z-10 px-5 md:px-7 border-t border-white/[0.08] bg-[#0B1220]/70 flex items-center gap-1 overflow-x-auto no-scrollbar">
          ${tabs.map((t) => `
            <button type="button" onclick="PlatDex.setGameTab('${t.id}')" class="shrink-0 px-4 py-3 text-xs font-bold border-b-2 transition ${tab === t.id ? 'border-[#4BA8FF] text-[#E8F1FF]' : 'border-transparent text-[#8DA4C3] hover:text-white'}">${t.label}</button>
          `).join('')}
        </div>
      </div>

      <!-- Active Platinum Companion HUD + Live Timer -->
      ${renderActivePlatinumHud(g)}

      <!-- Tab Content -->
      <div>
        ${tab === 'summary' ? renderSummaryTab(g, m)
          : tab === 'trophies' ? renderGameTrophiesTab(g)
          : tab === 'checklist' ? renderChecklistTab(g)
          : tab === 'guide' ? renderGuideTab(g)
          : tab === 'journal' ? renderGameJournalTab(g)
          : renderNotesTab(g, m)}
      </div>
    </div>
  `;
}

function renderSummaryTab(g, m) {
  const evalRes = evaluatePlatinum(g);
  const availStatuses = isNintendo(g) ? STATUSES.filter((s) => s !== 'Platinado') : STATUSES;

  return `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2 space-y-5">
        <!-- Status & Progress -->
        <div class="pd-card p-5 space-y-4">
          <div>
            <p class="text-xs font-bold text-[#8DA4C3] uppercase tracking-wider mb-2.5">Estado del videojuego</p>
            <div class="flex flex-wrap gap-2">
              ${availStatuses.map((st) => `
                <button type="button" onclick="PlatDex.quickChangeStatus('${esc(g.id)}', '${st}')" class="px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${g.status === st ? 'bg-[#0070D1] border-[#4BA8FF] text-white' : 'bg-[#101A2B] border-white/[0.08] text-[#8DA4C3] hover:text-white'}">${st}</button>
              `).join('')}
            </div>
          </div>

          <div class="pt-2 border-t border-white/[0.06]">
            <div class="flex justify-between text-xs mb-2">
              <span class="font-semibold text-[#E8F1FF]">Porcentaje de progreso</span>
              <span id="detail-prog-val" class="font-mono font-bold text-[#4BA8FF]">${g.progress || 0}%</span>
            </div>
            <input type="range" min="0" max="100" value="${g.progress || 0}" oninput="document.getElementById('detail-prog-val').innerText=this.value+'%'" onchange="PlatDex.updateGameProgress('${esc(g.id)}', this.value)" class="w-full">
          </div>
        </div>

        <!-- Edit Metadata Form -->
        <form onsubmit="PlatDex.saveGameDetails(event, '${esc(g.id)}')" class="pd-card p-5 space-y-4">
          <h3 class="text-sm font-bold text-[#E8F1FF]">Información y metadatos</h3>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Horas estimadas</label>
              <input type="number" id="ed-duration" value="${g.duration || 0}" class="pd-input w-full font-mono">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Horas jugadas</label>
              <input type="number" step="0.5" id="ed-hoursPlayed" value="${m.hoursPlayed || 0}" class="pd-input w-full font-mono">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Dificultad (1–10)</label>
              <input type="number" min="1" max="10" id="ed-difficulty" value="${g.difficulty || 5}" class="pd-input w-full font-mono">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Calificación (1–10)</label>
              <input type="number" min="0" max="10" step="0.5" id="ed-rating" value="${m.rating || ''}" placeholder="Ej. 9.5" class="pd-input w-full font-mono">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Género</label>
              <input type="text" id="ed-genre" value="${esc(m.genre || '')}" placeholder="RPG, Acción, Terror..." class="pd-input w-full">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Desarrolladora</label>
              <input type="text" id="ed-developer" value="${esc(m.developer || '')}" placeholder="FromSoftware..." class="pd-input w-full">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Lanzamiento</label>
              <input type="text" id="ed-releaseDate" value="${esc(m.releaseDate || '')}" placeholder="Ej. 2024" class="pd-input w-full">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Saga / Franquicia</label>
              <input type="text" id="ed-saga" value="${esc(m.saga || '')}" placeholder="Resident Evil, Souls..." class="pd-input w-full">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Formato</label>
              <select id="ed-format" class="pd-input w-full">
                <option value="Digital" ${m.format !== 'Físico' ? 'selected' : ''}>Digital</option>
                <option value="Físico" ${m.format === 'Físico' ? 'selected' : ''}>Físico</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Alertas (Perdibles, Online...)</label>
              <input type="text" id="ed-alerts" value="${esc(g.alerts || '')}" class="pd-input w-full">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">URL de portada</label>
              <input type="url" id="ed-cover" value="${esc(cleanCoverUrl(g))}" class="pd-input w-full">
            </div>
          </div>

          <div class="flex items-center justify-between pt-3 border-t border-white/[0.06]">
            <button type="button" onclick="PlatDex.deleteGame('${esc(g.id)}')" class="text-xs font-bold text-[#E45C67] hover:underline">Eliminar juego</button>
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Guardar cambios</button>
          </div>
        </form>
      </div>

      <!-- Right Column: Evaluador de Platinos -->
      <div class="space-y-5">
        <div class="pd-card p-5 space-y-3">
          <p class="text-[10px] font-bold uppercase tracking-wider text-[#8DA4C3]">Evaluador de Platino</p>
          <span class="inline-block px-3 py-1 rounded-full text-xs font-bold border ${evalRes.tone}">${evalRes.label}</span>
          <ul class="space-y-1.5 text-xs text-[#8DA4C3] list-disc pl-4">
            ${evalRes.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}
          </ul>
          ${g.worthIt ? `<p class="text-xs text-[#E8F1FF] pt-2 border-t border-white/[0.06]"><b>Veredicto guardado:</b> ${esc(g.worthIt)}</p>` : ''}
        </div>
      </div>
    </div>
  `;
}

function getCategoryStyle(category) {
  const c = String(category || '').toLowerCase();
  if (c.includes('perdible')) return 'bg-[#E7B957]/15 text-[#E7B957] border-[#E7B957]/30';
  if (c.includes('online') || c.includes('coop')) return 'bg-[#E45C67]/15 text-[#E45C67] border-[#E45C67]/30';
  if (c.includes('coleccion')) return 'bg-[#4BA8FF]/15 text-[#4BA8FF] border-[#4BA8FF]/30';
  if (c.includes('jefe')) return 'bg-[#E45C67]/15 text-[#E45C67] border-[#E45C67]/30';
  if (c.includes('post') || c.includes('farm')) return 'bg-[#E7B957]/15 text-[#E7B957] border-[#E7B957]/30';
  return 'bg-white/[0.07] text-[#8DA4C3] border-white/10';
}

function renderChecklistTab(g) {
  const key = String(g.id);
  const isSw = isNintendo(g);
  const rawItems = Array.isArray(state.checklistsByGame[key]) ? state.checklistsByGame[key] : [];
  const meta = getChecklistMeta(key);
  const isLoading = guideUIState.loadingChecklistGameId === key || guideUIState.loadingGuideGameId === key;

  const items = rawItems.map((it) => {
    const target = Math.max(1, Number(it.targetCount) || 1);
    const current = Math.max(0, Math.min(target, it.currentCount != null ? Number(it.currentCount) : (it.done ? target : 0)));
    return { ...it, category: it.category || 'General', targetCount: target, currentCount: current, done: current >= target };
  });

  const doneCnt = items.filter((i) => i.done).length;
  const pct = items.length
    ? Math.round((items.reduce((acc, it) => acc + (it.currentCount / it.targetCount), 0) / items.length) * 100)
    : 0;
  const collectiblesItems = items.filter((it) => it.targetCount > 1);
  const totalCollCurrent = collectiblesItems.reduce((s, it) => s + it.currentCount, 0);
  const totalCollTarget = collectiblesItems.reduce((s, it) => s + it.targetCount, 0);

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
    <div class="space-y-5">
      <!-- Header & Controls -->
      <div class="pd-card p-5 space-y-4">
        <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 class="text-base font-bold text-[#E8F1FF]">${isSw ? 'Checklist real de 100%' : 'Checklist real de Platino'}</h3>
            <p class="text-xs text-[#8DA4C3]">
              ${items.length
                ? `${doneCnt} de ${items.length} objetivos listos · ${pct}% progreso ponderado${totalCollTarget > 0 ? ` · Coleccionables: ${totalCollCurrent}/${totalCollTarget}` : ''}`
                : 'Sin tareas aún. Genera un checklist real con contadores de coleccionables usando Google Search.'}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" ${isLoading ? 'disabled' : ''} onclick="PlatDex.generateChecklistAI('${esc(g.id)}', ${items.length > 0})" class="px-3.5 py-2 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] disabled:opacity-60 text-white text-xs font-bold transition">
              ${isLoading ? 'Buscando datos reales...' : (items.length ? 'Regenerar Checklist IA' : 'Generar Checklist Real (IA)')}
            </button>
          </div>
        </div>

        ${items.length ? `
          <div class="h-2 rounded-full bg-white/10 overflow-hidden">
            <div class="bar-fill h-full ${pct >= 100 ? 'bg-[#39C98A]' : 'bg-[#4BA8FF]'}" style="width:${pct}%"></div>
          </div>

          <!-- Category Filter Pills -->
          <div class="flex flex-wrap items-center gap-1.5 pt-1">
            ${[
              { id: 'all', label: `Todos (${items.length})` },
              { id: 'pending', label: `Pendientes (${items.length - doneCnt})` },
              ...(collectiblesItems.length ? [{ id: 'counters', label: `Contadores (${collectiblesItems.length})` }] : []),
              ...(items.some((i) => i.missable) ? [{ id: 'missable', label: 'Perdibles' }] : []),
              ...uniqueCats.map((c) => ({ id: c, label: c }))
            ].map((pill) => `
              <button type="button" onclick="PlatDex.setChecklistFilter('${esc(pill.id)}')" class="px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${activeFilter === pill.id ? 'bg-[#0070D1] border-[#4BA8FF] text-white' : 'bg-[#101A2B] border-white/[0.08] text-[#8DA4C3] hover:text-white'}">${esc(pill.label)}</button>
            `).join('')}
          </div>
        ` : ''}

        <!-- Manual Add Form (supports category & counter target) -->
        <form onsubmit="PlatDex.addChecklistItem(event, '${esc(g.id)}')" class="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-white/[0.06]">
          <input type="text" id="new-chk-text" required placeholder="Añadir tarea o coleccionable (ej. Cuervos de Odín)..." class="pd-input sm:col-span-5">
          <select id="new-chk-cat" class="pd-input sm:col-span-3">
            ${CHECKLIST_CATEGORIES.map((cat) => `<option value="${esc(cat)}">${esc(cat)}</option>`).join('')}
          </select>
          <input type="number" id="new-chk-target" min="1" max="2000" value="1" title="Meta / total de coleccionables (1 = tarea simple)" placeholder="Meta (ej. 48)" class="pd-input font-mono sm:col-span-2">
          <button type="submit" class="px-4 py-2 rounded-xl bg-[#1E3049] hover:bg-[#263C5B] text-[#E8F1FF] text-xs font-bold border border-white/10 sm:col-span-2 transition">+ Añadir</button>
        </form>
      </div>

      ${isLoading ? `
        <div class="pd-card p-10 text-center space-y-2.5">
          <div class="inline-block w-6 h-6 border-2 border-white/15 border-t-[#4BA8FF] rounded-full animate-spin"></div>
          <p class="text-xs font-semibold text-[#E8F1FF]">Consultando PSNProfiles, PowerPyx y wikis para ${esc(g.title)}...</p>
          <p class="text-[11px] text-[#8DA4C3]">Buscando coleccionables reales, cantidades exactas y perdibles.</p>
        </div>
      ` : !items.length ? `
        <div class="pd-card p-10 text-center space-y-3">
          <p class="text-sm font-bold text-[#E8F1FF]">Sin checklist específico para ${esc(g.title)}</p>
          <p class="text-xs text-[#8DA4C3] max-w-md mx-auto leading-relaxed">
            Pulsa el botón para generar un checklist real con contadores <span class="font-mono text-[#4BA8FF]">- / +</span> para coleccionables, perdibles y jefes, o agrega tareas desde la pestaña de Trofeos.
          </p>
          <div class="flex flex-wrap justify-center gap-2 pt-1">
            <button type="button" onclick="PlatDex.generateChecklistAI('${esc(g.id)}', false)" class="px-4 py-2 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Generar Checklist Real (IA)</button>
            <button type="button" onclick="PlatDex.generateFullGuide('${esc(g.id)}', false)" class="px-4 py-2 rounded-xl bg-[#1E3049] hover:bg-[#263C5B] text-[#4BA8FF] text-xs font-bold border border-[#4BA8FF]/30 transition">Generar Guía + Checklist</button>
          </div>
        </div>
      ` : !groupKeys.length ? `
        <div class="pd-card p-8 text-center text-xs text-[#8DA4C3]">No hay tareas en este filtro.</div>
      ` : `
        <div class="space-y-4">
          ${groupKeys.map((cat) => {
            const grp = grouped[cat];
            const grpDone = grp.filter((i) => i.done).length;
            return `
              <div class="pd-card p-4 sm:p-5 space-y-2.5">
                <div class="flex items-center justify-between border-b border-white/[0.06] pb-2">
                  <div class="flex items-center gap-2">
                    <span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getCategoryStyle(cat)}">${esc(cat)}</span>
                  </div>
                  <span class="text-[11px] font-mono text-[#8DA4C3]">${grpDone}/${grp.length}</span>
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
    <div class="p-3 rounded-xl border transition ${it.done ? 'bg-[#39C98A]/[0.09] border-[#39C98A]/30' : 'bg-[#101A2B] border-white/[0.06] hover:border-white/[0.12]'}">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div class="flex items-start gap-3 flex-1 min-w-0">
          <input type="checkbox" ${it.done ? 'checked' : ''} onchange="PlatDex.toggleChecklistItem('${esc(gameId)}', '${esc(it.id)}')" class="mt-0.5 w-4 h-4 accent-[#39C98A] cursor-pointer shrink-0">
          <div class="min-w-0 flex-1">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-xs sm:text-sm ${it.done ? 'line-through text-[#8DA4C3]' : 'text-[#E8F1FF] font-semibold'}">${esc(it.text)}</span>
              ${it.missable ? '<span class="px-1.5 py-0.5 rounded bg-[#E7B957]/15 text-[#E7B957] border border-[#E7B957]/30 text-[10px] font-bold">Perdible</span>' : ''}
              ${it.linkedTrophyId ? '<span class="px-1.5 py-0.5 rounded bg-[#0070D1]/20 text-[#4BA8FF] border border-[#4BA8FF]/25 text-[10px] font-semibold">Vinculado a trofeo</span>' : ''}
            </div>
            ${it.detail ? `<p class="text-[11px] text-[#8DA4C3] mt-0.5 leading-relaxed">${esc(it.detail)}</p>` : ''}
            ${hasCounter ? `
              <div class="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden max-w-xs">
                <div class="bar-fill h-full ${it.done ? 'bg-[#39C98A]' : 'bg-[#4BA8FF]'}" style="width:${pct}%"></div>
              </div>
            ` : ''}
          </div>
        </div>

        <div class="flex items-center justify-end gap-2 shrink-0 pl-7 sm:pl-0">
          ${hasCounter ? `
            <div class="inline-flex items-center rounded-lg bg-[#080D18] border border-white/10 overflow-hidden">
              <button type="button" onclick="PlatDex.stepChecklistCounter('${esc(gameId)}', '${esc(it.id)}', -1)" class="w-8 h-8 flex items-center justify-center text-sm font-bold text-[#8DA4C3] hover:text-white hover:bg-[#1E3049] transition" aria-label="Restar 1">&minus;</button>
              <button type="button" onclick="PlatDex.setChecklistCounterPrompt('${esc(gameId)}', '${esc(it.id)}')" title="Clic para escribir número exacto" class="px-2.5 h-8 font-mono text-xs font-bold ${it.done ? 'text-[#39C98A]' : 'text-[#4BA8FF]'} hover:bg-[#17263C] transition">
                ${it.currentCount} / ${it.targetCount}
              </button>
              <button type="button" onclick="PlatDex.stepChecklistCounter('${esc(gameId)}', '${esc(it.id)}', 1)" class="w-8 h-8 flex items-center justify-center text-sm font-bold text-[#E8F1FF] hover:text-[#080D18] hover:bg-[#4BA8FF] transition" aria-label="Sumar 1">+</button>
            </div>
          ` : ''}
          <button type="button" onclick="PlatDex.deleteChecklistItem('${esc(gameId)}', '${esc(it.id)}')" class="w-7 h-7 rounded-lg text-xs text-[#8DA4C3] hover:text-[#E45C67] hover:bg-[#E45C67]/10 flex items-center justify-center transition" title="Eliminar">✕</button>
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
    <div class="space-y-5">
      <!-- Action & Tactical Overview Card -->
      <div class="pd-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-base font-bold text-[#E8F1FF]">${isSw ? 'Guía táctica de 100% (IA + Google Search)' : 'Guía táctica de Platino (IA + Google Search)'}</h3>
            <p class="text-xs text-[#8DA4C3]">Ruta específica, perdibles y checklist con coleccionables reales guardados en IndexedDB y Google Drive</p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" id="btn-gen-full-guide" ${isLoading ? 'disabled' : ''} onclick="PlatDex.generateFullGuide('${esc(g.id)}', ${Boolean(guide)})" class="px-4 py-2 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] disabled:opacity-60 text-white text-xs font-bold transition">
              ${isLoading ? 'Investigando guía real...' : (guide ? 'Regenerar Guía + Checklist IA' : 'Generar Guía Real + Checklist IA')}
            </button>
          </div>
        </div>

        ${isLoading ? `
          <div class="rounded-xl bg-[#101A2B] border border-[#4BA8FF]/30 p-6 text-center space-y-2">
            <div class="inline-block w-6 h-6 border-2 border-white/15 border-t-[#4BA8FF] rounded-full animate-spin"></div>
            <p class="text-xs font-semibold text-[#E8F1FF]">Consultando PSNProfiles, PowerPyx y wikis de ${esc(g.title)}...</p>
            <p class="text-[11px] text-[#8DA4C3]">Construyendo ruta paso a paso real y checklist con contadores de coleccionables.</p>
          </div>
        ` : ov ? `
          ${ov.startTip ? `
            <div class="rounded-xl bg-[#101A2B] border border-[#4BA8FF]/30 p-4">
              <p class="text-[10px] font-bold uppercase tracking-wider text-[#4BA8FF]">Consejo de arranque</p>
              <p class="text-sm font-semibold text-[#E8F1FF] mt-1 leading-relaxed">${esc(ov.startTip)}</p>
            </div>
          ` : ''}
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="rounded-xl bg-[#101A2B] p-3.5 border border-white/[0.06]">
              <p class="text-[10px] uppercase text-[#8DA4C3]">Partidas${ov.estimatedHours ? ' · Duración' : ''}</p>
              <p class="text-xs font-semibold text-[#E8F1FF] mt-1">${esc(ov.runs || '-')}${ov.estimatedHours ? ` (${esc(ov.estimatedHours)})` : ''}</p>
            </div>
            <div class="rounded-xl bg-[#101A2B] p-3.5 border border-white/[0.06]">
              <p class="text-[10px] uppercase text-[#8DA4C3]">Dificultad${ov.difficulty ? ` (${esc(ov.difficulty)})` : ''}</p>
              <p class="text-xs font-semibold text-[#E8F1FF] mt-1">${esc(ov.difficultyReq || '-')}</p>
            </div>
            <div class="rounded-xl bg-[#101A2B] p-3.5 border border-[#E7B957]/25">
              <p class="text-[10px] uppercase text-[#E7B957]">Perdibles</p>
              <p class="text-xs font-semibold text-[#E8F1FF] mt-1">${esc(ov.missables || '-')}</p>
            </div>
            <div class="rounded-xl bg-[#101A2B] p-3.5 border border-white/[0.06]">
              <p class="text-[10px] uppercase text-[#8DA4C3]">Online / Coop</p>
              <p class="text-xs font-semibold text-[#E8F1FF] mt-1">${esc(ov.online || '-')}</p>
            </div>
          </div>
          ${guide ? renderSourcesBar(guide.sources, guide.grounded, guide.generatedAt) : ''}
        ` : `
          <div class="rounded-xl bg-[#101A2B] border border-white/[0.08] p-6 text-center space-y-2.5">
            <p class="text-sm font-bold text-[#E8F1FF]">Aún no has generado la guía real de ${esc(g.title)}</p>
            <p class="text-xs text-[#8DA4C3] max-w-lg mx-auto leading-relaxed">
              Pulsa <b class="text-[#E8F1FF]">"Generar Guía Real + Checklist IA"</b> para consultar información real en la web (PSNProfiles, PowerPyx y wikis) y crear una ruta paso a paso exclusiva para este juego junto con su checklist de coleccionables.
            </p>
          </div>
        `}
      </div>

      <!-- Game-Specific Interactive Roadmap -->
      ${steps.length ? `
        <div class="pd-card p-5 space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="text-base font-bold text-[#E8F1FF]">Ruta paso a paso para ${esc(g.title)}</h3>
              <p class="text-xs text-[#8DA4C3]">${doneSteps} de ${steps.length} fases completadas (${roadmapPct}%)</p>
            </div>
            <button type="button" onclick="PlatDex.setGameTab('checklist')" class="px-3 py-1.5 rounded-lg bg-[#101A2B] hover:bg-[#1E3049] border border-white/10 text-xs font-semibold text-[#4BA8FF] transition">
              Ir al Checklist &rarr;
            </button>
          </div>

          <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div class="bar-fill h-full ${roadmapPct >= 100 ? 'bg-[#39C98A]' : 'bg-[#4BA8FF]'}" style="width:${roadmapPct}%"></div>
          </div>

          <div class="space-y-3">
            ${steps.map((st, idx) => {
              const done = Boolean(roadmapState[st.id]);
              const tasks = Array.isArray(st.keyTasks) ? st.keyTasks : [];
              const focusList = Array.isArray(st.focusTrophies) ? st.focusTrophies : [];
              return `
                <div class="p-4 rounded-xl border transition ${done ? 'bg-[#39C98A]/[0.08] border-[#39C98A]/30' : 'bg-[#101A2B] border-white/[0.08]'}">
                  <div class="flex items-start gap-3">
                    <input type="checkbox" ${done ? 'checked' : ''} onchange="PlatDex.toggleRoadmapStep('${esc(g.id)}', '${esc(st.id)}')" class="mt-1 w-4 h-4 accent-[#39C98A] cursor-pointer shrink-0">
                    <div class="flex-1 min-w-0 space-y-2">
                      <div class="flex flex-wrap items-center gap-2">
                        <span class="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-[#0070D1]/20 text-[#4BA8FF] border border-[#4BA8FF]/30">${esc(st.phase || ('Paso ' + (idx + 1)))}</span>
                        <h4 class="text-xs sm:text-sm font-bold ${done ? 'line-through text-[#8DA4C3]' : 'text-[#E8F1FF]'}">${esc(st.title)}</h4>
                      </div>
                      ${st.summary ? `<p class="text-xs text-[#8DA4C3] leading-relaxed">${esc(st.summary)}</p>` : ''}
                      ${st.warning ? `
                        <div class="rounded-lg bg-[#E7B957]/10 border border-[#E7B957]/30 px-3 py-2 text-[11px] text-[#E7B957]">
                          <b>Alerta:</b> ${esc(st.warning)}
                        </div>
                      ` : ''}
                      ${focusList.length ? `
                        <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span class="text-[10px] uppercase tracking-wider text-[#8DA4C3] font-bold">${isSw ? 'Hitos clave:' : 'Trofeos clave:'}</span>
                          ${focusList.map((ft) => `
                            <button type="button" onclick="PlatDex.focusTrophySearch('${esc(ft)}')" title="Buscar en la pestaña de trofeos" class="px-2 py-0.5 rounded-md bg-[#17263C] hover:bg-[#0070D1]/30 border border-[#4BA8FF]/25 text-[10px] font-semibold text-[#4BA8FF] transition">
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
                                <input type="checkbox" ${tkDone ? 'checked' : ''} onchange="PlatDex.toggleRoadmapSubtask('${esc(g.id)}', '${esc(st.id)}', ${tIdx})" class="mt-0.5 w-3.5 h-3.5 accent-[#4BA8FF] cursor-pointer shrink-0">
                                <span class="${tkDone ? 'line-through text-[#8DA4C3]/70' : 'text-[#E8F1FF]/90'}">${esc(tk)}</span>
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
          <p class="text-xs text-[#8DA4C3]">Tienes el resumen rápido guardado, pero aún no generas la ruta paso a paso específica ni el checklist con contadores.</p>
          <button type="button" onclick="PlatDex.generateFullGuide('${esc(g.id)}', true)" class="px-4 py-2 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Generar ruta específica + checklist (IA)</button>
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
        <h3 class="text-sm font-bold text-[#E8F1FF]">Registrar sesión de juego</h3>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input type="date" id="gj-date" value="${new Date().toISOString().slice(0, 10)}" class="pd-input">
          <input type="number" step="0.5" min="0.5" id="gj-hours" placeholder="Horas jugadas (ej. 2.5)" required class="pd-input">
          <input type="number" min="0" id="gj-trophies" placeholder="Trofeos obtenidos" class="pd-input">
        </div>
        <textarea id="gj-summary" rows="2" required placeholder="¿Qué avanzaste en esta sesión?" class="pd-input w-full"></textarea>
        <div class="text-right">
          <button type="submit" class="px-5 py-2 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Guardar sesión</button>
        </div>
      </form>

      <div class="space-y-2.5">
        ${entries.length ? entries.map((e) => `
          <div class="pd-card p-4 flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2 text-xs font-mono text-[#4BA8FF]">
                <span>${formatShortDate(e.date)}</span>
                <span>·</span>
                <span>${e.hours}h</span>
                ${e.trophiesEarned ? `<span>· +${e.trophiesEarned} trofeos</span>` : ''}
              </div>
              <p class="text-xs sm:text-sm text-[#E8F1FF] leading-relaxed">${esc(e.summary)}</p>
            </div>
            <button type="button" onclick="PlatDex.deleteJournalEntry('${esc(e.id)}')" class="text-xs text-[#8DA4C3] hover:text-[#E45C67]">✕</button>
          </div>
        `).join('') : `<div class="pd-card p-8 text-center text-xs text-[#8DA4C3]">Sin sesiones registradas para este juego aún.</div>`}
      </div>
    </div>
  `;
}

function renderNotesTab(g, m) {
  return `
    <div class="pd-card p-5 space-y-3">
      <h3 class="text-sm font-bold text-[#E8F1FF]">Notas personales</h3>
      <textarea id="game-notes-area" rows="8" placeholder="Escribe builds, ubicaciones, contraseñas de cofres, coleccionables pendientes..." class="pd-input w-full leading-relaxed">${esc(m.personalNotes || g.notes || '')}</textarea>
      <div class="flex justify-end">
        <button type="button" onclick="PlatDex.saveGameNotes('${esc(g.id)}')" class="px-5 py-2 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Guardar notas</button>
      </div>
    </div>
  `;
}

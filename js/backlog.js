import { PRIORITY_META } from './config.js';
import { state, isNintendo, isNoPlatPs, getGameMeta, getGameById } from './store.js';
import { esc, icon, renderCover, platformBadge, ytStatusBadge } from './ui.js';

export const backlogUI = {
  tab: 'pending',
  showCalc: false,
  pickerDuration: 'any',
  pickerEco: 'all',
  pickerGoal: 'any',
  pickedGameId: null
};

function renderBacklogHubNav(active) {
  return `
    <div class="pd-subtabs no-scrollbar">
      <button type="button" onclick="PlatDex.navigate('backlog')" class="pd-subtab ${active === 'backlog' ? 'is-active' : ''}">${icon('layers', 'w-3.5 h-3.5')}<span>Backlog Inteligente</span></button>
      <button type="button" onclick="PlatDex.navigate('planner')" class="pd-subtab ${active === 'planner' ? 'is-active' : ''}">${icon('compass', 'w-3.5 h-3.5')}<span>Planificador</span></button>
      <button type="button" onclick="PlatDex.navigate('goals')" class="pd-subtab ${active === 'goals' ? 'is-active' : ''}">${icon('target', 'w-3.5 h-3.5')}<span>Objetivos (${state.goals.length})</span></button>
    </div>
  `;
}

export function getBacklogPickerCandidates() {
  let pool = state.games.filter((g) => g.status === 'Pendiente' || g.status === 'En pausa');
  if (backlogUI.pickerEco === 'PS') pool = pool.filter((g) => !isNintendo(g));
  else if (backlogUI.pickerEco === 'Switch') pool = pool.filter((g) => isNintendo(g));

  if (backlogUI.pickerDuration === 'short') pool = pool.filter((g) => Number(g.duration) > 0 && Number(g.duration) <= 15);
  else if (backlogUI.pickerDuration === 'medium') pool = pool.filter((g) => Number(g.duration) > 15 && Number(g.duration) <= 40);
  else if (backlogUI.pickerDuration === 'long') pool = pool.filter((g) => Number(g.duration) > 40);

  if (backlogUI.pickerGoal === 'plat') pool = pool.filter((g) => !isNintendo(g) && !isNoPlatPs(g));
  else if (backlogUI.pickerGoal === 'full100') pool = pool.filter((g) => isNintendo(g) || isNoPlatPs(g));
  else if (backlogUI.pickerGoal === 'started') pool = pool.filter((g) => Number(g.progress) > 0 && Number(g.progress) < 100);
  else if (backlogUI.pickerGoal === 'youtube') {
    pool = pool.filter((g) => {
      const yts = getGameMeta(g.id).ytStatus;
      return yts === 'planned' || yts === 'recording';
    });
  }
  return pool;
}

export function renderBacklog() {
  const pending = state.games.filter((g) => g.status === 'Pendiente' || g.status === 'En pausa');
  const prioRank = { ahora: 0, alta: 1, normal: 2, baja: 3 };
  const sortByPrio = (arr) => arr.slice().sort((a, b) => {
    const pa = prioRank[getGameMeta(a.id).backlogPriority || 'normal'] ?? 2;
    const pb = prioRank[getGameMeta(b.id).backlogPriority || 'normal'] ?? 2;
    if (pa !== pb) return pa - pb;
    return (Number(b.progress) || 0) - (Number(a.progress) || 0);
  });

  const priorityPool = sortByPrio(pending.filter((g) => {
    const p = getGameMeta(g.id).backlogPriority;
    return p === 'ahora' || p === 'alta';
  }));
  const forPlatinum = sortByPrio(pending.filter((g) => !isNintendo(g) && !isNoPlatPs(g)));
  const noPlatPs = sortByPrio(pending.filter((g) => isNoPlatPs(g)));
  const ytReserved = sortByPrio(state.games.filter((g) => {
    const yts = getGameMeta(g.id).ytStatus;
    return yts === 'planned' || yts === 'recording';
  }));
  const started = state.games
    .filter((g) => (g.status === 'Pendiente' || g.status === 'Jugando' || g.status === 'En pausa') && Number(g.progress) > 0 && Number(g.progress) < 100)
    .sort((a, b) => Number(b.progress) - Number(a.progress));
  const shorts = pending.filter((g) => Number(g.duration) > 0 && Number(g.duration) <= 15)
    .sort((a, b) => Number(a.duration) - Number(b.duration));
  const abandoned = state.games.filter((g) => g.status === 'Abandonado');

  const tabs = [
    { id: 'pending', label: `Pendientes (${pending.length})`, list: sortByPrio(pending) },
    { id: 'priority', label: `Prioritarios (${priorityPool.length})`, list: priorityPool },
    { id: 'platinum', label: `Para Platinar (${forPlatinum.length})`, list: forPlatinum },
    { id: 'noPlatPs', label: `Sin Platino · 100% PS (${noPlatPs.length})`, list: noPlatPs },
    { id: 'youtube', label: `Para YouTube (${ytReserved.length})`, list: ytReserved },
    { id: 'started', label: `Empezados (${started.length})`, list: started },
    { id: 'shorts', label: `Cortos ≤15h (${shorts.length})`, list: shorts },
    { id: 'abandoned', label: `Abandonados (${abandoned.length})`, list: abandoned }
  ];

  const active = tabs.find((t) => t.id === backlogUI.tab) || tabs[0];

  const hrsPerWeek = Number(state.profile.weeklyHours) || 10;
  const totalBacklogHours = pending.reduce((sum, g) => {
    const remPct = Math.max(0, 100 - (Number(g.progress) || 0)) / 100;
    return sum + Math.round((Number(g.duration) || 20) * remPct);
  }, 0);
  const weeks = hrsPerWeek > 0 ? Math.ceil(totalBacklogHours / hrsPerWeek) : 0;
  const finishDate = new Date(Date.now() + weeks * 7 * 86400000);

  const pickerPool = getBacklogPickerCandidates();
  const pickedGame = backlogUI.pickedGameId ? getGameById(backlogUI.pickedGameId) : null;

  return `
    <div class="space-y-5">
      ${renderBacklogHubNav('backlog')}

      <!-- Header -->
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Backlog Inteligente</h1>
          <p class="text-xs text-slate-400 mt-0.5">${pending.length} pendientes · ${priorityPool.length} prioritarios · ${totalBacklogHours.toLocaleString()}h estimadas</p>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" onclick="PlatDex.toggleBacklogCalc()" class="pd-btn pd-btn-secondary">
            ${icon('clock', 'w-3.5 h-3.5 text-sky-400')}<span>Calculadora (${weeks} sem)</span>
          </button>
          <button type="button" onclick="PlatDex.openAddGameModal()" class="pd-btn pd-btn-primary">
            ${icon('plus', 'w-3.5 h-3.5')}<span>Agregar</span>
          </button>
        </div>
      </div>

      ${backlogUI.showCalc ? `
        <div class="pd-card p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 animate-fade">
          <div class="rounded-xl bg-[#0B0E19] p-3 border border-white/[0.06]">
            <p class="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Horas / semana</p>
            <input type="number" min="1" max="120" value="${hrsPerWeek}" onchange="PlatDex.setWeeklyHours(this.value)" class="pd-input w-20 font-mono font-bold mt-1.5 py-1 text-center">
          </div>
          <div class="rounded-xl bg-[#0B0E19] p-3 border border-white/[0.06]">
            <p class="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Tiempo pendiente</p>
            <p class="font-display text-xl font-extrabold font-mono text-white mt-1.5">${totalBacklogHours.toLocaleString()}h</p>
          </div>
          <div class="rounded-xl bg-[#0B0E19] p-3 border border-white/[0.06]">
            <p class="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Semanas est.</p>
            <p class="font-display text-xl font-extrabold font-mono text-violet-300 mt-1.5">${weeks}</p>
          </div>
          <div class="rounded-xl bg-[#0B0E19] p-3 border border-white/[0.06]">
            <p class="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Fin estimado</p>
            <p class="font-display text-base font-extrabold font-mono text-emerald-300 mt-2">${finishDate.toLocaleDateString('es-MX', { month: 'short', year: 'numeric' })}</p>
          </div>
        </div>
      ` : ''}

      <!-- Interactive Selector: "¿Qué juego debería jugar ahora?" -->
      <div class="pd-card-elevated p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5">
            <div class="w-9 h-9 rounded-xl bg-violet-500/20 border border-violet-400/35 text-violet-300 flex items-center justify-center shrink-0">
              ${icon('sparkles', 'w-4 h-4')}
            </div>
            <div>
              <h2 class="font-display text-sm sm:text-base font-bold text-white">¿Qué juego debería jugar ahora?</h2>
              <p class="text-[11px] text-slate-400">${pickerPool.length} candidatos cumplen tus criterios actuales</p>
            </div>
          </div>
          <button type="button" onclick="PlatDex.runBacklogNowPicker()" class="pd-btn pd-btn-primary">
            ${icon('shuffle', 'w-3.5 h-3.5')}<span>${pickedGame ? 'Elegir otro' : 'Sugerir juego'}</span>
          </button>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select onchange="PlatDex.setBacklogPicker('pickerEco', this.value)" class="pd-input text-xs">
            <option value="all" ${backlogUI.pickerEco === 'all' ? 'selected' : ''}>Plataforma: Todas</option>
            <option value="PS" ${backlogUI.pickerEco === 'PS' ? 'selected' : ''}>Solo PlayStation</option>
            <option value="Switch" ${backlogUI.pickerEco === 'Switch' ? 'selected' : ''}>Solo Nintendo Switch</option>
          </select>
          <select onchange="PlatDex.setBacklogPicker('pickerDuration', this.value)" class="pd-input text-xs">
            <option value="any" ${backlogUI.pickerDuration === 'any' ? 'selected' : ''}>Duración: Cualquiera</option>
            <option value="short" ${backlogUI.pickerDuration === 'short' ? 'selected' : ''}>Corto (≤ 15 horas)</option>
            <option value="medium" ${backlogUI.pickerDuration === 'medium' ? 'selected' : ''}>Medio (16 – 40 horas)</option>
            <option value="long" ${backlogUI.pickerDuration === 'long' ? 'selected' : ''}>Largo (&gt; 40 horas)</option>
          </select>
          <select onchange="PlatDex.setBacklogPicker('pickerGoal', this.value)" class="pd-input text-xs">
            <option value="any" ${backlogUI.pickerGoal === 'any' ? 'selected' : ''}>Objetivo: Cualquiera</option>
            <option value="plat" ${backlogUI.pickerGoal === 'plat' ? 'selected' : ''}>Cazar Platino (PS)</option>
            <option value="full100" ${backlogUI.pickerGoal === 'full100' ? 'selected' : ''}>Completar 100% (Switch / PS)</option>
            <option value="started" ${backlogUI.pickerGoal === 'started' ? 'selected' : ''}>Rematar ya empezado</option>
            <option value="youtube" ${backlogUI.pickerGoal === 'youtube' ? 'selected' : ''}>Reservado para YouTube</option>
          </select>
        </div>

        ${pickedGame ? `
          <div class="rounded-2xl bg-[#0B0E19] border border-violet-400/35 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-fade">
            <div class="flex items-center gap-4 min-w-0">
              <div onclick="PlatDex.openGame('${esc(pickedGame.id)}')" class="w-16 aspect-[2/3] rounded-xl overflow-hidden shrink-0 border border-white/15 cursor-pointer">${renderCover(pickedGame, 'w-full h-full')}</div>
              <div class="min-w-0 space-y-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-[10px] font-bold uppercase tracking-wider text-violet-300">Selección sugerida</span>
                  ${platformBadge(pickedGame.platform)}
                  ${ytStatusBadge(getGameMeta(pickedGame.id).ytStatus)}
                </div>
                <h3 onclick="PlatDex.openGame('${esc(pickedGame.id)}')" class="font-display text-base sm:text-lg font-extrabold text-white truncate cursor-pointer hover:text-violet-300 transition">${esc(pickedGame.title)}</h3>
                <p class="text-xs font-mono text-slate-400">${pickedGame.duration || 0}h estimadas · Dif. ${pickedGame.difficulty || '-'}/10${Number(pickedGame.progress) > 0 ? ` · ${pickedGame.progress}% avance` : ''}</p>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              <button type="button" onclick="PlatDex.quickChangeStatus('${esc(pickedGame.id)}', 'Jugando');PlatDex.openGame('${esc(pickedGame.id)}', 'trophies')" class="pd-btn pd-btn-primary">
                ${icon('play', 'w-3.5 h-3.5 fill-white')}<span>Empezar ahora</span>
              </button>
              <button type="button" onclick="PlatDex.openGame('${esc(pickedGame.id)}')" class="pd-btn pd-btn-secondary">Ficha</button>
            </div>
          </div>
        ` : ''}
      </div>

      <!-- Category Tabs -->
      <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
        ${tabs.map((t) => `
          <button type="button" onclick="PlatDex.setBacklogTab('${t.id}')" class="shrink-0 px-3.5 py-1.5 rounded-full text-xs font-semibold border transition ${backlogUI.tab === t.id ? 'bg-violet-600 border-violet-400/60 text-white' : 'bg-[#111524] border-white/[0.07] text-slate-400 hover:text-white'}">${t.label}</button>
        `).join('')}
      </div>

      <!-- Priority Organizer List -->
      ${active.list.length ? `
        <div class="pd-card overflow-hidden divide-y divide-white/[0.06]">
          ${active.list.slice(0, 80).map((g) => {
            const m = getGameMeta(g.id);
            const prKey = m.backlogPriority || 'normal';
            const pr = PRIORITY_META[prKey] || PRIORITY_META.normal;
            return `
              <div class="px-4 py-3 hover:bg-[#161C30] flex items-center gap-3.5 transition">
                <div onclick="PlatDex.openGame('${esc(g.id)}')" class="w-11 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/10 cursor-pointer">
                  ${renderCover(g, 'w-full h-full')}
                </div>
                <div onclick="PlatDex.openGame('${esc(g.id)}')" class="min-w-0 flex-1 cursor-pointer space-y-1">
                  <h4 class="font-display text-sm font-bold text-white truncate">${esc(g.title)}</h4>
                  <div class="flex flex-wrap items-center gap-1.5">
                    ${platformBadge(g.platform)}
                    ${ytStatusBadge(m.ytStatus)}
                    ${Number(g.progress) > 0 ? `<span class="text-[10px] font-mono text-violet-300 font-semibold">${g.progress}%</span>` : ''}
                  </div>
                </div>
                <div class="flex items-center gap-2 sm:gap-4 shrink-0">
                  <button type="button" onclick="PlatDex.cycleBacklogPriority('${esc(g.id)}')" title="Cambiar prioridad (Normal → Alta → Ahora → Baja)" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${pr.bg} ${pr.color} ${pr.border}">
                    ${icon('arrowUp', 'w-3 h-3')}<span>${pr.label}</span>
                  </button>
                  <span class="hidden sm:inline text-xs font-mono text-slate-400 w-14 text-right">${g.duration || 0}h</span>
                  <span class="hidden md:inline text-xs font-mono font-semibold text-slate-200 w-10 text-right">${g.difficulty || '-'}/10</span>
                  <button type="button" onclick="PlatDex.quickChangeStatus('${esc(g.id)}', 'Jugando')" title="Marcar como Jugando" class="w-8 h-8 rounded-lg bg-[#0B0E19] hover:bg-violet-600 border border-white/10 hover:border-violet-400 text-slate-300 hover:text-white flex items-center justify-center transition">
                    ${icon('play', 'w-3.5 h-3.5')}
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="pd-card p-10 text-center space-y-2">
          <p class="font-display text-sm font-bold text-white">Sin juegos en esta vista</p>
          <p class="text-xs text-slate-400">Asigna prioridades o marca juegos para YouTube desde cualquier ficha.</p>
        </div>
      `}
    </div>
  `;
}

export function renderGoals() {
  return `
    <div class="space-y-6">
      ${renderBacklogHubNav('goals')}
      <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-white">Objetivos de completismo</h1>
          <p class="text-xs text-slate-400 mt-0.5">Define metas claras para tus platinos, 100% y reducción de backlog</p>
        </div>
        <button type="button" onclick="PlatDex.openAddGoalModal()" class="pd-btn pd-btn-primary">${icon('plus', 'w-4 h-4')}<span>Nuevo objetivo</span></button>
      </div>

      ${state.goals.length ? `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${state.goals.map((g) => {
            const pct = g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
            const done = pct >= 100;
            return `
              <div class="pd-card p-5 space-y-4 ${done ? 'border-emerald-400/45' : ''}">
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <span class="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider ${done ? 'text-emerald-300' : 'text-violet-300'}">${done ? icon('checkCircle', 'w-3.5 h-3.5') : icon('target', 'w-3.5 h-3.5')}${done ? 'Objetivo alcanzado' : esc(g.category || 'Meta personal')}</span>
                    <h3 class="font-display text-base font-bold text-white mt-1">${esc(g.title)}</h3>
                  </div>
                  <button type="button" onclick="PlatDex.deleteGoal('${esc(g.id)}')" class="text-slate-500 hover:text-rose-400 transition" aria-label="Eliminar objetivo">${icon('x', 'w-4 h-4')}</button>
                </div>

                <div class="space-y-1.5">
                  <div class="flex justify-between text-xs font-mono">
                    <span class="text-slate-400">${g.current} / ${g.target} ${esc(g.unit || '')}</span>
                    <span class="font-bold ${done ? 'text-emerald-300' : 'text-violet-300'}">${pct}%</span>
                  </div>
                  <div class="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div class="bar-fill h-full rounded-full ${done ? 'bg-emerald-400' : 'bg-violet-500'}" style="width:${pct}%"></div>
                  </div>
                </div>

                <div class="flex items-center justify-end gap-2 pt-1">
                  <button type="button" onclick="PlatDex.stepGoal('${esc(g.id)}', -1)" class="pd-icon-btn !w-8 !h-8" aria-label="Restar 1">${icon('minus', 'w-3.5 h-3.5')}</button>
                  <button type="button" onclick="PlatDex.stepGoal('${esc(g.id)}', 1)" class="pd-btn pd-btn-primary !py-1.5 !px-3.5">${icon('plus', 'w-3.5 h-3.5')}<span>Avance</span></button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="pd-card p-10 text-center space-y-3">
          <div class="w-11 h-11 rounded-2xl bg-violet-500/15 border border-violet-400/30 text-violet-300 flex items-center justify-center mx-auto">${icon('target', 'w-5 h-5')}</div>
          <p class="font-display text-sm font-bold text-white">Sin objetivos activos</p>
          <p class="text-xs text-slate-400">Ejemplos: "Conseguir 5 platinos este mes" o "Completar 3 juegos de Switch al 100%".</p>
          <button type="button" onclick="PlatDex.openAddGoalModal()" class="pd-btn pd-btn-primary">Crear mi primer objetivo</button>
        </div>
      `}
    </div>
  `;
}

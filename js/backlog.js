import { state, isNintendo, isNoPlatPs, getGameMeta } from './store.js';
import { esc, renderCover, platformBadge } from './ui.js';

export const backlogUI = { tab: 'pending', showCalc: false };

function renderBacklogHubNav(active) {
  return `
    <div class="pd-subtabs no-scrollbar">
      <button type="button" onclick="PlatDex.navigate('backlog')" class="pd-subtab ${active === 'backlog' ? 'is-active' : ''}">Backlog</button>
      <button type="button" onclick="PlatDex.navigate('planner')" class="pd-subtab ${active === 'planner' ? 'is-active' : ''}">Planificador y Ruleta</button>
      <button type="button" onclick="PlatDex.navigate('goals')" class="pd-subtab ${active === 'goals' ? 'is-active' : ''}">Objetivos (${state.goals.length})</button>
    </div>
  `;
}

function getPriorityInfo(gameId) {
  const p = getGameMeta(gameId).backlogPriority || 'normal';
  if (p === 'ahora') return { key: 'ahora', label: '↑ Ahora', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35' };
  if (p === 'alta') return { key: 'alta', label: '↑ Alta', cls: 'bg-amber-500/15 text-amber-300 border-amber-400/35' };
  return { key: 'normal', label: '↑ Normal', cls: 'bg-white/[0.06] text-[#9892B0] border-white/10' };
}

export function renderBacklog() {
  const pending = state.games.filter((g) => g.status === 'Pendiente' || g.status === 'En pausa');
  const prioRank = { ahora: 0, alta: 1, normal: 2 };
  const sortByPrio = (arr) => arr.slice().sort((a, b) => {
    const pa = prioRank[getGameMeta(a.id).backlogPriority || 'normal'] ?? 2;
    const pb = prioRank[getGameMeta(b.id).backlogPriority || 'normal'] ?? 2;
    return pa - pb;
  });

  const noPlatPs = sortByPrio(pending.filter((g) => isNoPlatPs(g)));
  const platEligiblePending = pending.filter((g) => !isNoPlatPs(g));
  const started = state.games.filter((g) => (g.status === 'Pendiente' || g.status === 'Jugando' || g.status === 'En pausa') && Number(g.progress) > 0 && Number(g.progress) < 100)
    .sort((a, b) => Number(b.progress) - Number(a.progress));
  const abandoned = state.games.filter((g) => g.status === 'Abandonado');
  const quickPlats = platEligiblePending.filter((g) => !isNintendo(g) && Number(g.duration) > 0 && Number(g.duration) <= 15 && Number(g.difficulty) <= 5)
    .sort((a, b) => Number(a.duration) - Number(b.duration));
  const shorts = pending.filter((g) => Number(g.duration) > 0 && Number(g.duration) <= 15)
    .sort((a, b) => Number(a.duration) - Number(b.duration));
  const hard = pending.filter((g) => Number(g.difficulty) >= 7)
    .sort((a, b) => Number(b.difficulty) - Number(a.difficulty));

  const tabs = [
    { id: 'pending', label: `Pendientes (${pending.length})`, list: sortByPrio(pending) },
    { id: 'noPlatPs', label: `Sin Platino · 100% PS (${noPlatPs.length})`, list: noPlatPs },
    { id: 'started', label: `Empezados (${started.length})`, list: started },
    { id: 'quickPlats', label: `Platinos rápidos (${quickPlats.length})`, list: quickPlats },
    { id: 'shorts', label: `Cortos ≤15h (${shorts.length})`, list: shorts },
    { id: 'hard', label: `Difíciles (${hard.length})`, list: hard },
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

  return `
    <div class="space-y-5">
      ${renderBacklogHubNav('backlog')}

      <!-- Header matching Mockup -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <h1 class="text-2xl font-extrabold text-white tracking-tight">Backlog <span class="text-[#9892B0] font-mono text-lg">(${pending.length})</span></h1>
        </div>
        <div class="flex items-center gap-2">
          <button type="button" onclick="PlatDex.toggleBacklogCalc()" class="px-3 py-2 rounded-xl bg-[#161325] hover:bg-[#1E1A33] border border-white/[0.08] text-xs font-semibold text-[#C4B5FD] transition">
            ⏱ ${totalBacklogHours.toLocaleString()}h est.
          </button>
          <button type="button" onclick="PlatDex.openAddGameModal()" class="px-4 py-2 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold transition shadow-lg shadow-[#7C3AED]/25">
            + Agregar juego
          </button>
        </div>
      </div>

      ${backlogUI.showCalc ? `
        <div class="pd-card p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 animate-fade">
          <div class="rounded-xl bg-[#100E1B] p-3 border border-white/[0.06]">
            <p class="text-[10px] uppercase text-[#9892B0]">Horas / semana</p>
            <input type="number" min="1" max="120" value="${hrsPerWeek}" onchange="PlatDex.setWeeklyHours(this.value)" class="pd-input w-20 font-mono font-bold mt-1 py-1 text-center">
          </div>
          <div class="rounded-xl bg-[#100E1B] p-3 border border-white/[0.06]">
            <p class="text-[10px] uppercase text-[#9892B0]">Tiempo pendiente</p>
            <p class="text-lg font-extrabold font-mono text-white mt-1">${totalBacklogHours.toLocaleString()}h</p>
          </div>
          <div class="rounded-xl bg-[#100E1B] p-3 border border-white/[0.06]">
            <p class="text-[10px] uppercase text-[#9892B0]">Semanas est.</p>
            <p class="text-lg font-extrabold font-mono text-[#A78BFA] mt-1">${weeks} sem</p>
          </div>
          <div class="rounded-xl bg-[#100E1B] p-3 border border-white/[0.06]">
            <p class="text-[10px] uppercase text-[#9892B0]">Fin estimado</p>
            <p class="text-sm font-extrabold font-mono text-emerald-300 mt-1.5">${finishDate.toLocaleDateString('es-MX', { month: 'short', year: 'numeric' })}</p>
          </div>
        </div>
      ` : ''}

      <!-- Category Pills -->
      <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
        ${tabs.map((t) => `
          <button type="button" onclick="PlatDex.setBacklogTab('${t.id}')" class="shrink-0 px-3.5 py-2 rounded-full text-xs font-bold border transition ${backlogUI.tab === t.id ? 'bg-[#7C3AED] border-[#A78BFA]/60 text-white' : 'bg-[#161325] border-white/[0.08] text-[#9892B0] hover:text-white'}">${t.label}</button>
        `).join('')}
      </div>

      <!-- Scannable Priority List (Exact Mockup Design) -->
      ${active.list.length ? `
        <div class="pd-card overflow-hidden divide-y divide-white/[0.06]">
          ${active.list.slice(0, 80).map((g) => {
            const pr = getPriorityInfo(g.id);
            return `
              <div class="px-4 py-3 hover:bg-[#1D1930] flex items-center gap-3.5 transition">
                <div onclick="PlatDex.openGame('${esc(g.id)}')" class="w-11 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/10 cursor-pointer">
                  ${renderCover(g, 'w-full h-full')}
                </div>
                <div onclick="PlatDex.openGame('${esc(g.id)}')" class="min-w-0 flex-1 cursor-pointer">
                  <h4 class="text-sm font-bold text-white truncate">${esc(g.title)}</h4>
                  <div class="flex items-center gap-2 mt-1">
                    ${platformBadge(g.platform)}
                    ${Number(g.progress) > 0 ? `<span class="text-[10px] font-mono text-[#C4B5FD]">${g.progress}%</span>` : ''}
                  </div>
                </div>
                <div class="flex items-center gap-2.5 sm:gap-5 shrink-0">
                  <button type="button" onclick="PlatDex.cycleBacklogPriority('${esc(g.id)}')" title="Toca para cambiar prioridad (Normal → Alta → Ahora)" class="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${pr.cls}">
                    ${pr.label}
                  </button>
                  <span class="hidden sm:inline text-xs font-mono text-[#9892B0] w-16 text-right">≈ ${g.duration || 0}h</span>
                  <span class="hidden md:inline text-xs font-mono font-bold text-white w-10 text-right">${g.difficulty || '-'}/10</span>
                  <button type="button" onclick="PlatDex.quickChangeStatus('${esc(g.id)}', 'Jugando')" title="Empezar a jugar" class="w-7 h-7 rounded-lg border border-white/15 hover:border-[#A78BFA] hover:bg-[#7C3AED] text-[#9892B0] hover:text-white flex items-center justify-center text-xs transition">
                    ▶
                  </button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `<div class="pd-card p-10 text-center text-xs text-[#9892B0]">No hay juegos en esta categoría.</div>`}
    </div>
  `;
}

export function renderGoals() {
  return `
    <div class="space-y-6">
      ${renderBacklogHubNav('goals')}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-extrabold text-white">Objetivos personales</h1>
          <p class="text-xs text-[#9892B0] mt-0.5">Define metas claras para tus platinos, sagas y reducción de backlog</p>
        </div>
        <button type="button" onclick="PlatDex.openAddGoalModal()" class="px-4 py-2.5 rounded-xl bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold transition">+ Nuevo objetivo</button>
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
                    <span class="text-[10px] font-bold uppercase tracking-wider ${done ? 'text-emerald-300' : 'text-[#A78BFA]'}">${done ? '✓ Objetivo alcanzado' : esc(g.category || 'Meta personal')}</span>
                    <h3 class="text-base font-bold text-white mt-0.5">${esc(g.title)}</h3>
                  </div>
                  <button type="button" onclick="PlatDex.deleteGoal('${esc(g.id)}')" class="text-xs text-[#9892B0] hover:text-rose-400">✕</button>
                </div>

                <div class="space-y-1.5">
                  <div class="flex justify-between text-xs font-mono">
                    <span class="text-[#9892B0]">${g.current} / ${g.target} ${esc(g.unit || '')}</span>
                    <span class="font-bold ${done ? 'text-emerald-300' : 'text-[#C4B5FD]'}">${pct}%</span>
                  </div>
                  <div class="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div class="bar-fill h-full ${done ? 'bg-emerald-400' : 'bg-[#7C3AED]'}" style="width:${pct}%"></div>
                  </div>
                </div>

                <div class="flex items-center justify-end gap-2 pt-1">
                  <button type="button" onclick="PlatDex.stepGoal('${esc(g.id)}', -1)" class="w-8 h-8 rounded-lg bg-[#100E1B] hover:bg-[#1E1A33] border border-white/10 text-xs font-bold text-white">-</button>
                  <button type="button" onclick="PlatDex.stepGoal('${esc(g.id)}', 1)" class="px-3.5 h-8 rounded-lg bg-[#7C3AED] hover:bg-[#8B5CF6] text-xs font-bold text-white transition">+1 Avance</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="pd-card p-10 text-center space-y-3">
          <p class="text-sm font-bold text-white">Aún no tienes objetivos creados</p>
          <p class="text-xs text-[#9892B0]">Ejemplos: "Conseguir 5 platinos este mes", "Terminar 3 juegos pendientes".</p>
          <button type="button" onclick="PlatDex.openAddGoalModal()" class="px-5 py-2.5 rounded-xl bg-[#7C3AED] text-white text-xs font-bold">Crear mi primer objetivo</button>
        </div>
      `}
    </div>
  `;
}

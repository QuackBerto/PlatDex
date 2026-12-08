import { state, isNintendo, isNoPlatPs } from './store.js';
import { esc, posterCard } from './ui.js';

export const backlogUI = { tab: 'pending' };

function renderBacklogHubNav(active) {
  return `
    <div class="pd-subtabs no-scrollbar">
      <button type="button" onclick="PlatDex.navigate('backlog')" class="pd-subtab ${active === 'backlog' ? 'is-active' : ''}">Backlog inteligente</button>
      <button type="button" onclick="PlatDex.navigate('planner')" class="pd-subtab ${active === 'planner' ? 'is-active' : ''}">Planificador y Ruleta</button>
      <button type="button" onclick="PlatDex.navigate('goals')" class="pd-subtab ${active === 'goals' ? 'is-active' : ''}">Objetivos (${state.goals.length})</button>
    </div>
  `;
}


export function renderBacklog() {
  const pending = state.games.filter((g) => g.status === 'Pendiente' || g.status === 'En pausa');
  const noPlatPs = pending.filter((g) => isNoPlatPs(g));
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
  const longs = pending.filter((g) => Number(g.duration) >= 40)
    .sort((a, b) => Number(b.duration) - Number(a.duration));
  const risky = pending.filter((g) => {
    const a = String(g.alerts || '').toLowerCase();
    return a.includes('online') || a.includes('servidor') || a.includes('perdible') || a.includes('coop');
  });

  const tabs = [
    { id: 'pending', label: `Pendientes (${pending.length})`, list: pending },
    { id: 'noPlatPs', label: `Sin Platino · 100% PS (${noPlatPs.length})`, list: noPlatPs },
    { id: 'started', label: `Empezados (${started.length})`, list: started },
    { id: 'quickPlats', label: `Platinos rápidos (${quickPlats.length})`, list: quickPlats },
    { id: 'shorts', label: `Cortos ≤15h (${shorts.length})`, list: shorts },
    { id: 'hard', label: `Difíciles (${hard.length})`, list: hard },
    { id: 'longs', label: `Largos ≥40h (${longs.length})`, list: longs },
    { id: 'risky', label: `Con alertas (${risky.length})`, list: risky },
    { id: 'abandoned', label: `Abandonados (${abandoned.length})`, list: abandoned }
  ];

  const active = tabs.find((t) => t.id === backlogUI.tab) || tabs[0];

  // Backlog Calculator
  const hrsPerWeek = Number(state.profile.weeklyHours) || 10;
  const totalBacklogHours = pending.reduce((sum, g) => {
    const remPct = Math.max(0, 100 - (Number(g.progress) || 0)) / 100;
    return sum + Math.round((Number(g.duration) || 20) * remPct);
  }, 0);
  const weeks = hrsPerWeek > 0 ? Math.ceil(totalBacklogHours / hrsPerWeek) : 0;
  const finishDate = new Date(Date.now() + weeks * 7 * 86400000);
  const avgDur = pending.length ? (totalBacklogHours / pending.length) : 20;
  const gamesPerMonth = avgDur > 0 ? ((hrsPerWeek * 4.33) / avgDur).toFixed(1) : '0';

  return `
    <div class="space-y-6">
      ${renderBacklogHubNav('backlog')}
      <div>
        <h1 class="text-2xl font-extrabold text-[#E8F1FF]">Backlog inteligente</h1>
        <p class="text-xs text-[#8DA4C3] mt-0.5">Organiza tus juegos pendientes y calcula cuánto tiempo necesitas para despejar tu cola</p>
      </div>

      <!-- Backlog Calculator -->
      <div class="pd-card p-5 space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p class="text-[10px] font-bold uppercase tracking-wider text-[#4BA8FF]">Calculadora de Backlog</p>
            <h2 class="text-sm font-bold text-[#E8F1FF] mt-0.5">¿Cuántas horas juegas por semana?</h2>
          </div>
          <div class="flex items-center gap-2">
            <input type="number" min="1" max="120" value="${hrsPerWeek}" onchange="PlatDex.setWeeklyHours(this.value)" class="pd-input w-24 font-mono text-center font-bold">
            <span class="text-xs text-[#8DA4C3]">horas / semana</span>
          </div>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="rounded-xl bg-[#101A2B] p-3.5 border border-white/[0.06]">
            <p class="text-[10px] uppercase text-[#8DA4C3]">Tiempo total pendiente</p>
            <p class="text-xl font-extrabold font-mono text-[#E8F1FF] mt-1">${totalBacklogHours.toLocaleString()}h</p>
          </div>
          <div class="rounded-xl bg-[#101A2B] p-3.5 border border-white/[0.06]">
            <p class="text-[10px] uppercase text-[#8DA4C3]">Tiempo estimado</p>
            <p class="text-xl font-extrabold font-mono text-[#4BA8FF] mt-1">${weeks} sem <span class="text-xs text-[#8DA4C3]">(${(weeks / 4.33).toFixed(1)}m)</span></p>
          </div>
          <div class="rounded-xl bg-[#101A2B] p-3.5 border border-white/[0.06]">
            <p class="text-[10px] uppercase text-[#8DA4C3]">Fecha estimada fin</p>
            <p class="text-base font-extrabold font-mono text-[#39C98A] mt-1.5">${finishDate.toLocaleDateString('es-MX', { month: 'short', year: 'numeric' })}</p>
          </div>
          <div class="rounded-xl bg-[#101A2B] p-3.5 border border-white/[0.06]">
            <p class="text-[10px] uppercase text-[#8DA4C3]">Ritmo estimado</p>
            <p class="text-xl font-extrabold font-mono text-[#E7B957] mt-1">~${gamesPerMonth} <span class="text-xs text-[#8DA4C3]">juegos/mes</span></p>
          </div>
        </div>
      </div>

      <!-- Smart Category Tabs -->
      <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        ${tabs.map((t) => `
          <button type="button" onclick="PlatDex.setBacklogTab('${t.id}')" class="shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border transition ${backlogUI.tab === t.id ? 'bg-[#0070D1] border-[#4BA8FF] text-white' : 'bg-[#101A2B] border-white/[0.08] text-[#8DA4C3] hover:text-white'}">${t.label}</button>
        `).join('')}
      </div>

      ${active.list.length ? `
        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
          ${active.list.slice(0, 50).map((g) => posterCard(g)).join('')}
        </div>
      ` : `<div class="pd-card p-10 text-center text-xs text-[#8DA4C3]">No hay juegos en esta categoría.</div>`}
    </div>
  `;
}

export function renderGoals() {
  return `
    <div class="space-y-6">
      ${renderBacklogHubNav('goals')}
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-extrabold text-[#E8F1FF]">Objetivos personales</h1>
          <p class="text-xs text-[#8DA4C3] mt-0.5">Define metas claras para tus platinos, sagas y reducción de backlog</p>
        </div>
        <button type="button" onclick="PlatDex.openAddGoalModal()" class="px-4 py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">+ Nuevo objetivo</button>
      </div>

      ${state.goals.length ? `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          ${state.goals.map((g) => {
            const pct = g.target > 0 ? Math.min(100, Math.round((g.current / g.target) * 100)) : 0;
            const done = pct >= 100;
            return `
              <div class="pd-card p-5 space-y-4 ${done ? 'border-[#39C98A]/45' : ''}">
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <span class="text-[10px] font-bold uppercase tracking-wider ${done ? 'text-[#39C98A]' : 'text-[#4BA8FF]'}">${done ? '✓ Objetivo alcanzado' : esc(g.category || 'Meta personal')}</span>
                    <h3 class="text-base font-bold text-[#E8F1FF] mt-0.5">${esc(g.title)}</h3>
                  </div>
                  <button type="button" onclick="PlatDex.deleteGoal('${esc(g.id)}')" class="text-xs text-[#8DA4C3] hover:text-[#E45C67]">✕</button>
                </div>

                <div class="space-y-1.5">
                  <div class="flex justify-between text-xs font-mono">
                    <span class="text-[#8DA4C3]">${g.current} / ${g.target} ${esc(g.unit || '')}</span>
                    <span class="font-bold ${done ? 'text-[#39C98A]' : 'text-[#4BA8FF]'}">${pct}%</span>
                  </div>
                  <div class="h-2 rounded-full bg-white/10 overflow-hidden">
                    <div class="bar-fill h-full ${done ? 'bg-[#39C98A]' : 'bg-[#0070D1]'}" style="width:${pct}%"></div>
                  </div>
                </div>

                <div class="flex items-center justify-end gap-2 pt-1">
                  <button type="button" onclick="PlatDex.stepGoal('${esc(g.id)}', -1)" class="w-8 h-8 rounded-lg bg-[#101A2B] hover:bg-[#1E3049] border border-white/10 text-xs font-bold text-white">-</button>
                  <button type="button" onclick="PlatDex.stepGoal('${esc(g.id)}', 1)" class="px-3.5 h-8 rounded-lg bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-xs font-bold text-white transition">+1 Avance</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `
        <div class="pd-card p-10 text-center space-y-3">
          <p class="text-sm font-bold text-[#E8F1FF]">Aún no tienes objetivos creados</p>
          <p class="text-xs text-[#8DA4C3]">Ejemplos: "Conseguir 5 platinos este mes", "Terminar 3 juegos pendientes", "Completar trilogía Dark Souls".</p>
          <button type="button" onclick="PlatDex.openAddGoalModal()" class="px-5 py-2.5 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Crear mi primer objetivo</button>
        </div>
      `}
    </div>
  `;
}

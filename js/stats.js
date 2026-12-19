import { state, getPlayerStats, getGameMeta, isNintendo, getRealDate } from './store.js';
import { esc, icon, renderCover, platformBadge } from './ui.js';

let chartInstances = [];

export function destroyCharts() {
  chartInstances.forEach((c) => { try { c.destroy(); } catch (e) {} });
  chartInstances = [];
}

function renderStatsHubNav(active) {
  return `
    <div class="pd-subtabs no-scrollbar">
      <button type="button" onclick="PlatDex.navigate('stats')" class="pd-subtab ${active === 'stats' ? 'is-active' : ''}">Resumen y Gráficas</button>
      <button type="button" onclick="PlatDex.navigate('rankings')" class="pd-subtab ${active === 'rankings' ? 'is-active' : ''}">Rankings</button>
      <button type="button" onclick="PlatDex.navigate('wrapped')" class="pd-subtab ${active === 'wrapped' ? 'is-active' : ''}">Gaming Wrapped</button>
    </div>
  `;
}

export function renderStats() {
  const stats = getPlayerStats();
  const plats = state.games.filter((g) => !isNintendo(g) && g.status === 'Platinado');
  const avgPlatDiff = plats.length ? (plats.reduce((s, g) => s + (Number(g.difficulty) || 0), 0) / plats.length).toFixed(1) : '-';
  const completedGames = state.games.filter((g) => g.status === 'Platinado' || g.status === '100% Completado' || g.status === 'Completado');
  const avgTime = completedGames.length ? Math.round(completedGames.reduce((s, g) => s + (Number(g.duration) || 0), 0) / completedGames.length) : 0;

  return `
    <div class="space-y-6">
      ${renderStatsHubNav('stats')}
      <div>
        <h1 class="text-2xl font-extrabold text-slate-100">Estadísticas</h1>
        <p class="text-xs text-slate-400 mt-0.5">Análisis visual completo de tu biblioteca, dificultad y ritmo de platinos</p>
      </div>

      <div class="grid grid-cols-2 lg:grid-cols-6 gap-3.5">
        <div class="pd-card p-4"><p class="text-[10px] uppercase text-slate-400 font-bold">Platinos PS</p><p class="font-display text-2xl font-extrabold font-mono text-yellow-400 mt-1">${stats.plats}</p></div>
        <div class="pd-card p-4"><p class="text-[10px] uppercase text-slate-400 font-bold">100% Switch</p><p class="font-display text-2xl font-extrabold font-mono text-rose-400 mt-1">${stats.nintendo100}</p></div>
        <div class="pd-card p-4"><p class="text-[10px] uppercase text-slate-400 font-bold">100% PS (s/Plat)</p><p class="font-display text-2xl font-extrabold font-mono text-emerald-400 mt-1">${stats.psNoPlat100 || 0}</p></div>
        <div class="pd-card p-4"><p class="text-[10px] uppercase text-slate-400 font-bold">Finalización</p><p class="font-display text-2xl font-extrabold font-mono text-sky-300 mt-1">${stats.completionRate}%</p></div>
        <div class="pd-card p-4"><p class="text-[10px] uppercase text-slate-400 font-bold">Dif. Platinos</p><p class="font-display text-2xl font-extrabold font-mono text-violet-300 mt-1">${avgPlatDiff}/10</p></div>
        <div class="pd-card p-4"><p class="text-[10px] uppercase text-slate-400 font-bold">Duración prom.</p><p class="font-display text-2xl font-extrabold font-mono text-white mt-1">${avgTime}h</p></div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div class="pd-card p-5">
          <h3 class="text-sm font-bold text-slate-100 mb-4">Juegos por plataforma</h3>
          <div class="h-64"><canvas id="chart-platforms"></canvas></div>
        </div>
        <div class="pd-card p-5">
          <h3 class="text-sm font-bold text-slate-100 mb-4">Distribución por estado</h3>
          <div class="h-64"><canvas id="chart-status"></canvas></div>
        </div>
        <div class="pd-card p-5">
          <h3 class="text-sm font-bold text-slate-100 mb-4">Platinos PS vs 100% Switch por año</h3>
          <div class="h-64"><canvas id="chart-years"></canvas></div>
        </div>
        <div class="pd-card p-5">
          <h3 class="text-sm font-bold text-slate-100 mb-4">Dificultad de tus Platinos (PS)</h3>
          <div class="h-64"><canvas id="chart-difficulty"></canvas></div>
        </div>
      </div>
    </div>
  `;
}

export function mountStatsCharts() {
  destroyCharts();
  if (typeof window.Chart === 'undefined') return;
  const Chart = window.Chart;
  Chart.defaults.color = '#9892B0';
  Chart.defaults.borderColor = 'rgba(255,255,255,0.06)';

  // 1. Platforms
  const platCounts = {};
  state.games.forEach((g) => { platCounts[g.platform || 'Otro'] = (platCounts[g.platform || 'Otro'] || 0) + 1; });
  const c1 = document.getElementById('chart-platforms');
  if (c1) {
    chartInstances.push(new Chart(c1, {
      type: 'doughnut',
      data: {
        labels: Object.keys(platCounts),
        datasets: [{ data: Object.values(platCounts), backgroundColor: ['#7C3AED', '#38BDF8', '#F43F5E', '#EAB308', '#10B981', '#64748B'], borderWidth: 0 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'right' } } }
    }));
  }

  // 2. Status
  const stCounts = {};
  state.games.forEach((g) => { stCounts[g.status || 'Pendiente'] = (stCounts[g.status || 'Pendiente'] || 0) + 1; });
  const c2 = document.getElementById('chart-status');
  if (c2) {
    chartInstances.push(new Chart(c2, {
      type: 'bar',
      data: {
        labels: Object.keys(stCounts),
        datasets: [{ label: 'Juegos', data: Object.values(stCounts), backgroundColor: '#7C3AED', borderRadius: 6 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    }));
  }

  // 3. Platinums PS vs 100% Switch by year (separate series)
  const yrPs = {};
  const yrSw = {};
  state.games.filter((g) => !isNintendo(g) && g.status === 'Platinado').forEach((g) => {
    const y = String(getRealDate(g)?.getFullYear() || 'Sin fecha');
    yrPs[y] = (yrPs[y] || 0) + 1;
  });
  state.games.filter((g) => isNintendo(g) && g.status === '100% Completado').forEach((g) => {
    const y = String(getRealDate(g)?.getFullYear() || 'Sin fecha');
    yrSw[y] = (yrSw[y] || 0) + 1;
  });
  const yrs = Array.from(new Set([...Object.keys(yrPs), ...Object.keys(yrSw)])).sort();
  const c3 = document.getElementById('chart-years');
  if (c3) {
    const datasets = [
      { label: 'Platinos PS', data: yrs.map((y) => yrPs[y] || 0), borderColor: '#8B5CF6', backgroundColor: 'rgba(139,92,246,0.18)', fill: true, tension: 0.35 }
    ];
    if (Object.keys(yrSw).length) {
      datasets.push({ label: '100% Switch', data: yrs.map((y) => yrSw[y] || 0), borderColor: '#F43F5E', backgroundColor: 'rgba(244,63,94,0.14)', fill: true, tension: 0.35 });
    }
    chartInstances.push(new Chart(c3, {
      type: 'line',
      data: { labels: yrs, datasets },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: datasets.length > 1 } } }
    }));
  }

  // 4. Difficulty of PlayStation Platinums only
  const diffBuckets = { 'Fácil (1-3)': 0, 'Media (4-6)': 0, 'Difícil (7-8)': 0, 'Extrema (9-10)': 0 };
  state.games.filter((g) => !isNintendo(g) && g.status === 'Platinado').forEach((g) => {
    const d = Number(g.difficulty) || 5;
    if (d <= 3) diffBuckets['Fácil (1-3)']++;
    else if (d <= 6) diffBuckets['Media (4-6)']++;
    else if (d <= 8) diffBuckets['Difícil (7-8)']++;
    else diffBuckets['Extrema (9-10)']++;
  });
  const c4 = document.getElementById('chart-difficulty');
  if (c4) {
    chartInstances.push(new Chart(c4, {
      type: 'bar',
      data: {
        labels: Object.keys(diffBuckets),
        datasets: [{ data: Object.values(diffBuckets), backgroundColor: ['#10B981', '#38BDF8', '#EAB308', '#F43F5E'], borderRadius: 6 }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    }));
  }
}

export const rankingsUI = { category: 'rated' };

export function renderRankings() {
  const cats = [
    { id: 'rated', label: 'Mejor calificados' },
    { id: 'favorites', label: 'Favoritos' },
    { id: 'hardest_plats', label: 'Platinos PS más difíciles' },
    { id: 'hardest_switch', label: '100% Switch más difíciles' },
    { id: 'longest', label: 'Juegos más largos' },
    { id: 'shortest', label: 'Juegos más cortos' }
  ];

  let list = state.games.slice();
  if (rankingsUI.category === 'rated') {
    list = list.filter((g) => Number(getGameMeta(g.id).rating) > 0)
      .sort((a, b) => Number(getGameMeta(b.id).rating) - Number(getGameMeta(a.id).rating));
  } else if (rankingsUI.category === 'favorites') {
    list = list.filter((g) => getGameMeta(g.id).favorite);
  } else if (rankingsUI.category === 'hardest_plats') {
    list = list.filter((g) => !isNintendo(g) && g.status === 'Platinado')
      .sort((a, b) => (Number(b.difficulty) - Number(a.difficulty)) || (Number(b.duration) - Number(a.duration)));
  } else if (rankingsUI.category === 'hardest_switch') {
    list = list.filter((g) => isNintendo(g) && g.status === '100% Completado')
      .sort((a, b) => (Number(b.difficulty) - Number(a.difficulty)) || (Number(b.duration) - Number(a.duration)));
  } else if (rankingsUI.category === 'longest') {
    list = list.filter((g) => Number(g.duration) > 0).sort((a, b) => Number(b.duration) - Number(a.duration));
  } else if (rankingsUI.category === 'shortest') {
    list = list.filter((g) => Number(g.duration) > 0).sort((a, b) => Number(a.duration) - Number(b.duration));
  }

  return `
    <div class="space-y-6">
      ${renderStatsHubNav('rankings')}
      <div>
        <h1 class="text-2xl font-extrabold text-slate-100">Rankings personales</h1>
        <p class="text-xs text-slate-400 mt-0.5">Asigna calificaciones (1–10) o marca favoritos en la ficha de cada juego para construir tus tops</p>
      </div>

      <div class="flex flex-wrap gap-2">
        ${cats.map((c) => `
          <button type="button" onclick="PlatDex.setRankingCategory('${c.id}')" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${rankingsUI.category === c.id ? 'bg-violet-600 border-violet-400 text-white' : 'bg-[#111524] border-white/[0.08] text-slate-400 hover:text-white'}">${c.label}</button>
        `).join('')}
      </div>

      ${list.length ? `
        <div class="space-y-2.5">
          ${list.slice(0, 20).map((g, idx) => {
            const m = getGameMeta(g.id);
            return `
              <div onclick="PlatDex.openGame('${esc(g.id)}')" class="pd-card hover:bg-[#1E2640] p-3.5 flex items-center gap-4 cursor-pointer transition">
                <span class="font-mono text-lg font-extrabold w-8 text-center ${idx < 3 ? 'text-amber-300' : 'text-slate-400'}">#${idx + 1}</span>
                <div class="w-11 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCover(g, 'w-full h-full')}</div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2">
                    <h4 class="text-sm font-bold text-slate-100 truncate">${esc(g.title)}</h4>
                    ${platformBadge(g.platform)}
                  </div>
                  <p class="text-xs font-mono text-slate-400 mt-0.5">Dif. ${g.difficulty || '-'}/10 · ${g.duration || 0}h${m.rating ? ` · Nota ${m.rating}/10` : ''}</p>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      ` : `<div class="pd-card p-10 text-center text-xs text-slate-400">No hay juegos todavía en este ranking. Entra a cualquier ficha para calificarlo o marcarlo como favorito.</div>`}
    </div>
  `;
}

export function renderWrapped() {
  const stats = getPlayerStats();
  const psPlats = state.games.filter((g) => !isNintendo(g) && g.status === 'Platinado');
  const sw100 = state.games.filter((g) => isNintendo(g) && g.status === '100% Completado');
  const hardest = psPlats.slice().sort((a, b) => Number(b.difficulty) - Number(a.difficulty))[0];
  const longest = [...psPlats, ...sw100].sort((a, b) => Number(b.duration) - Number(a.duration))[0];

  const badges = [
    { name: 'Primer Platino', desc: 'Consigue tu primer trofeo platino', unlocked: stats.plats >= 1 },
    { name: 'Cazador Veterano', desc: 'Alcanza 10 platinos', unlocked: stats.plats >= 10 },
    { name: 'Leyenda Platino', desc: 'Supera los 50 platinos', unlocked: stats.plats >= 50 },
    { name: 'Coleccionista', desc: '50 videojuegos completados', unlocked: stats.completed >= 50 },
    { name: 'Maratonista', desc: '100+ horas acumuladas', unlocked: stats.hoursPlayed >= 100 },
    { name: 'Perfeccionista', desc: 'Completa un juego al 100%', unlocked: stats.full100 >= 1 },
    { name: 'Señor de las Sagas', desc: 'Crea una saga o colección', unlocked: state.collections.length >= 1 }
  ];

  return `
    <div class="space-y-6">
      ${renderStatsHubNav('wrapped')}
      <div class="pd-card p-6 md:p-8 bg-gradient-to-br from-[#111524] via-[#1B172E] to-[#221542] border-violet-400/30 space-y-5">
        <span class="text-[10px] font-bold uppercase tracking-[0.22em] text-violet-300">PLATDEX WRAPPED · RESUMEN DE TRAYECTORIA</span>
        <h1 class="text-2xl md:text-4xl font-extrabold text-white">Tu viaje como jugador, ${esc(state.profile.name)}</h1>
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
          <div class="rounded-xl bg-[#070911]/60 p-4 border border-white/10">
            <p class="text-[10px] uppercase text-slate-400">Horas acumuladas</p>
            <p class="text-2xl font-extrabold font-mono text-slate-100 mt-1">${stats.hoursPlayed.toLocaleString()}h</p>
          </div>
          <div class="rounded-xl bg-[#070911]/60 p-4 border border-white/10">
            <p class="text-[10px] uppercase text-slate-400">Platinos PS / 100% Switch</p>
            <p class="text-2xl font-extrabold font-mono mt-1"><span class="text-violet-300">${psPlats.length}</span> <span class="text-sm text-slate-400">/</span> <span class="text-rose-400">${sw100.length}</span></p>
          </div>
          <div class="rounded-xl bg-[#070911]/60 p-4 border border-white/10">
            <p class="text-[10px] uppercase text-slate-400">Platino más difícil</p>
            <p class="text-sm font-bold text-amber-300 mt-1.5 line-clamp-1">${hardest ? esc(hardest.title) : '-'}</p>
          </div>
          <div class="rounded-xl bg-[#070911]/60 p-4 border border-white/10">
            <p class="text-[10px] uppercase text-slate-400">Viaje más largo</p>
            <p class="text-sm font-bold text-emerald-300 mt-1.5 line-clamp-1">${longest ? `${esc(longest.title)} (${longest.duration}h)` : '-'}</p>
          </div>
        </div>
      </div>

      <!-- Badges & XP -->
      <div class="pd-card p-6 space-y-4">
        <div class="flex items-center justify-between">
          <div>
            <h2 class="text-base font-bold text-slate-100">Insignias y experiencia PlatDex</h2>
            <p class="text-xs text-slate-400">Nivel ${stats.level} · ${stats.xp.toLocaleString()} XP acumulados</p>
          </div>
          <span class="text-xs font-mono font-bold text-emerald-300">${badges.filter((b) => b.unlocked).length} / ${badges.length} desbloqueadas</span>
        </div>
        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          ${badges.map((b) => `
            <div class="rounded-xl p-4 border ${b.unlocked ? 'bg-violet-600/15 border-violet-400/40' : 'bg-[#111524] border-white/[0.06] opacity-55'}">
              <p class="text-xs font-bold ${b.unlocked ? 'text-violet-300' : 'text-slate-400'}">${b.unlocked ? icon('award', 'w-3.5 h-3.5 inline mr-1') : icon('lock', 'w-3.5 h-3.5 inline mr-1')}${b.name}</p>
              <p class="text-[11px] text-slate-400 mt-1">${b.desc}</p>
            </div>
          `).join('')}
        </div>
      </div>
    </div>
  `;
}

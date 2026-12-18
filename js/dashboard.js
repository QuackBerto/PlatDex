import {
  state, getPlayerStats, getRealDate, isNintendo, getGameMeta,
  getSessionElapsedMs, formatDurationClock
} from './store.js';
import {
  esc, renderCover, posterCard, platformBadge, trophySvg, circularProgressSvg,
  formatRelativeTime, cleanCoverUrl, navIcon
} from './ui.js';
import { computeTrophyStats } from './trophies.js';

export const dashboardUI = {
  featuredId: null,
  conquestTab: 'PS'
};

function getRecentEarnedTrophies(limit = 3) {
  const all = [];
  Object.keys(state.trophiesByGame || {}).forEach((gid) => {
    const g = state.games.find((x) => String(x.id) === String(gid));
    if (!g) return;
    const list = state.trophiesByGame[gid] || [];
    list.forEach((t) => {
      if (t && t.earned) {
        const ts = t.earnedDate ? new Date(t.earnedDate).getTime() : 0;
        all.push({ trophy: t, game: g, ts: isNaN(ts) ? 0 : ts });
      }
    });
  });
  all.sort((a, b) => b.ts - a.ts);
  return all.slice(0, limit);
}

export function renderDashboard() {
  const stats = getPlayerStats();
  const playing = state.games.filter((g) => g.status === 'Jugando');
  const started = state.games.filter((g) => g.status === 'Pendiente' && Number(g.progress) > 0)
    .sort((a, b) => (Number(b.progress) || 0) - (Number(a.progress) || 0));

  let featured = null;
  if (dashboardUI.featuredId) {
    featured = playing.find((g) => String(g.id) === String(dashboardUI.featuredId)) || null;
  }
  if (!featured) featured = playing[0] || started[0] || state.games[0] || null;
  const activeSession = state.activeSession;

  const pendingPool = state.games.filter((g) => g.status === 'Pendiente' || g.status === 'En pausa');
  const prioRank = { ahora: 0, alta: 1, normal: 2 };
  const nextBacklog = pendingPool.slice().sort((a, b) => {
    const pa = prioRank[getGameMeta(a.id).backlogPriority || 'normal'] ?? 2;
    const pb = prioRank[getGameMeta(b.id).backlogPriority || 'normal'] ?? 2;
    if (pa !== pb) return pa - pb;
    return (Number(b.progress) || 0) - (Number(a.progress) || 0);
  })[0] || null;

  const recentTrophies = getRecentEarnedTrophies(3);
  const recentActivity = state.activity.slice(0, 3);
  const compPct = Math.round(parseFloat(stats.completionRate) || 0);

  const byDateDesc = (a, b) => (getRealDate(b)?.getTime() || 0) - (getRealDate(a)?.getTime() || 0);
  const latestPlats = state.games
    .filter((g) => !isNintendo(g) && g.status === 'Platinado')
    .sort(byDateDesc)
    .slice(0, 5);

  return `
    <div class="space-y-5">
      ${activeSession ? `
        <div class="pd-card-elevated px-4 py-3 border-emerald-400/35 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full shrink-0 ${activeSession.running ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}"></span>
            <div class="min-w-0">
              <p class="text-[10px] font-bold uppercase tracking-wider ${activeSession.running ? 'text-emerald-300' : 'text-amber-300'}">${activeSession.running ? 'Sesión en curso' : 'Sesión en pausa'}</p>
              <p class="text-xs font-bold text-white truncate">${esc(activeSession.gameTitle)}</p>
            </div>
          </div>
          <div class="flex items-center gap-2.5">
            <span data-session-clock class="font-mono text-sm font-extrabold text-[#C4B5FD] bg-[#0A0812] px-3 py-1 rounded-lg border border-white/10">${formatDurationClock(getSessionElapsedMs(activeSession))}</span>
            <button type="button" onclick="PlatDex.openGame('${esc(activeSession.gameId)}', 'trophies')" class="px-3 py-1.5 rounded-lg bg-[#7C3AED] hover:bg-[#8B5CF6] text-white text-xs font-bold transition">Volver al juego</button>
          </div>
        </div>
      ` : ''}

      <!-- HERO: Continuar jugando (Clean Left Backdrop + Crisp Poster Art on Right) -->
      ${featured ? renderContinuePlayingHero(featured, playing) : `
        <div class="pd-card p-10 text-center space-y-2">
          <p class="text-sm font-bold text-white">Tu biblioteca está vacía</p>
          <p class="text-xs text-[#A49EC0]">Usa <b>+</b> o <b>Sync PSN</b> arriba para empezar.</p>
        </div>
      `}

      <!-- 5 METRIC CARDS ROW -->
      <div class="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <button type="button" onclick="PlatDex.openTrophyRoomEco('PS')" class="pd-card hover:bg-[#1D1833] p-4 flex items-center gap-3.5 text-left transition">
          <div class="w-10 h-10 rounded-xl bg-[#7C3AED]/20 border border-[#A78BFA]/25 flex items-center justify-center text-[#C4B5FD] shrink-0">
            ${navIcon('trophy')}
          </div>
          <div class="min-w-0">
            <p class="text-2xl font-extrabold font-mono text-white leading-none">${stats.plats}</p>
            <p class="text-[11px] text-[#A49EC0] mt-1 truncate">Platinos PS</p>
          </div>
        </button>

        <button type="button" onclick="PlatDex.navigate('library')" class="hidden lg:flex pd-card hover:bg-[#1D1833] p-4 items-center gap-3.5 text-left transition">
          <div class="w-10 h-10 rounded-xl bg-[#7C3AED]/20 border border-[#A78BFA]/25 flex items-center justify-center text-[#C4B5FD] shrink-0">
            ${navIcon('grid')}
          </div>
          <div class="min-w-0">
            <p class="text-2xl font-extrabold font-mono text-white leading-none">${stats.total}</p>
            <p class="text-[11px] text-[#A49EC0] mt-1 truncate">Juegos</p>
          </div>
        </button>

        <button type="button" onclick="PlatDex.navigate('backlog')" class="pd-card hover:bg-[#1D1833] p-4 flex items-center gap-3.5 text-left transition">
          <div class="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-400 shrink-0">
            ${navIcon('layers')}
          </div>
          <div class="min-w-0">
            <p class="text-2xl font-extrabold font-mono text-white leading-none">${stats.pending}</p>
            <p class="text-[11px] text-[#A49EC0] mt-1 truncate">En backlog</p>
          </div>
        </button>

        <button type="button" onclick="PlatDex.openLibraryWithStatus('Completado')" class="hidden lg:flex pd-card hover:bg-[#1D1833] p-4 items-center gap-3.5 text-left transition">
          <div class="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/25 flex items-center justify-center text-emerald-400 shrink-0">
            <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          </div>
          <div class="min-w-0">
            <p class="text-2xl font-extrabold font-mono text-white leading-none">${stats.completed}</p>
            <p class="text-[11px] text-[#A49EC0] mt-1 truncate">Completados</p>
          </div>
        </button>

        <button type="button" onclick="PlatDex.navigate('stats')" class="hidden lg:flex pd-card hover:bg-[#1D1833] px-4 py-3 items-center gap-3.5 text-left transition">
          ${circularProgressSvg(compPct, 52, 5, `${compPct}%`, '', '#8B5CF6')}
          <div class="min-w-0">
            <p class="text-xs font-bold text-white leading-tight">Colección</p>
            <p class="text-[11px] text-[#A49EC0] mt-0.5">Completada</p>
          </div>
        </button>
      </div>

      <!-- 3-COLUMN LOWER GRID -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div class="pd-card p-5 flex flex-col justify-between space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-white">Siguiente en tu backlog</h2>
            <button type="button" onclick="PlatDex.navigate('backlog')" class="text-[11px] font-semibold text-[#C4B5FD] hover:underline">Ver todo</button>
          </div>

          ${nextBacklog ? `
            <div class="flex items-start gap-4">
              <div onclick="PlatDex.openGame('${esc(nextBacklog.id)}')" class="w-24 sm:w-28 aspect-[2/3] rounded-xl overflow-hidden shrink-0 border border-white/10 shadow-xl cursor-pointer">
                ${renderCover(nextBacklog, 'w-full h-full')}
              </div>
              <div class="min-w-0 flex-1 space-y-2 py-0.5">
                <h3 onclick="PlatDex.openGame('${esc(nextBacklog.id)}')" class="text-base font-extrabold text-white leading-snug line-clamp-2 cursor-pointer hover:text-[#C4B5FD] transition">${esc(nextBacklog.title)}</h3>
                <div>${platformBadge(nextBacklog.platform)}</div>
                <div class="space-y-0.5 text-xs text-[#A49EC0] font-mono">
                  <p>Dificultad: <span class="text-white font-semibold">${nextBacklog.difficulty || '-'}/10</span></p>
                  <p>≈ <span class="text-white font-semibold">${nextBacklog.duration || 0} h</span></p>
                </div>
                <button type="button" onclick="PlatDex.quickChangeStatus('${esc(nextBacklog.id)}', 'Jugando')" class="w-full py-2 px-3 rounded-xl bg-[#7C3AED]/20 hover:bg-[#7C3AED] border border-[#A78BFA]/45 text-[#E9D5FF] hover:text-white text-xs font-bold transition">
                  + Para jugar
                </button>
              </div>
            </div>
          ` : `<p class="text-xs text-[#A49EC0] py-6 text-center">No tienes juegos pendientes en tu backlog.</p>`}
        </div>

        <div class="pd-card p-5 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-white">Últimos trofeos</h2>
            <button type="button" onclick="PlatDex.navigate('profile')" class="text-[11px] font-semibold text-[#C4B5FD] hover:underline">Mi Perfil &rarr;</button>
          </div>

          ${recentTrophies.length ? `
            <div class="space-y-2.5">
              ${recentTrophies.map(({ trophy, game }) => `
                <button type="button" onclick="PlatDex.openGame('${esc(game.id)}', 'trophies')" class="w-full p-2.5 rounded-xl bg-[#100D1D] hover:bg-[#1D1833] border border-white/[0.06] flex items-center gap-3 text-left transition">
                  ${trophy.icon
                    ? `<img src="${esc(trophy.icon)}" referrerpolicy="no-referrer" class="w-10 h-10 rounded-lg object-cover shrink-0 bg-[#0A0812]">`
                    : `<div class="w-10 h-10 rounded-lg bg-[#19152B] flex items-center justify-center shrink-0">${trophySvg(trophy.type, 'w-5 h-5')}</div>`}
                  <div class="min-w-0 flex-1">
                    <p class="text-xs font-bold text-white truncate">${esc(trophy.name)}</p>
                    <p class="text-[11px] text-[#A49EC0] truncate">${esc(game.title)}</p>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    ${trophy.earnedDate ? `<span class="text-[10px] font-mono text-[#A49EC0] hidden sm:inline">${formatRelativeTime(trophy.earnedDate)}</span>` : ''}
                    ${trophySvg(trophy.type, 'w-4 h-4')}
                  </div>
                </button>
              `).join('')}
            </div>
          ` : `
            <div class="py-5 text-center space-y-2">
              <p class="text-xs text-[#A49EC0]">Sincroniza los trofeos de tu juego activo para ver tus desbloqueos recientes aquí.</p>
              ${featured ? `<button type="button" onclick="PlatDex.openGame('${esc(featured.id)}', 'trophies')" class="px-3.5 py-1.5 rounded-lg bg-[#7C3AED]/20 border border-[#A78BFA]/40 text-xs font-bold text-[#E9D5FF]">Abrir trofeos</button>` : ''}
            </div>
          `}
        </div>

        <div class="pd-card p-5 space-y-4">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-white">Actividad reciente</h2>
            <button type="button" onclick="PlatDex.navigate('youtube')" class="text-[11px] font-semibold text-[#C4B5FD] hover:underline">Radar YT</button>
          </div>

          ${recentActivity.length ? `
            <div class="space-y-3">
              ${recentActivity.map((act) => `
                <div ${act.gameId ? `onclick="PlatDex.openGame('${esc(act.gameId)}')"` : ''} class="flex items-start gap-3 p-2 rounded-xl ${act.gameId ? 'hover:bg-white/[0.04] cursor-pointer' : ''} transition">
                  <div class="w-8 h-8 rounded-lg bg-[#100D1D] border border-white/[0.07] flex items-center justify-center shrink-0 text-[#C4B5FD]">
                    ${act.type === 'plat' ? trophySvg('platinum', 'w-4 h-4') : navIcon(act.type === 'add' ? 'grid' : 'sparkles')}
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="text-xs font-medium text-[#F5F3FF] leading-snug">${esc(act.text)}</p>
                    <p class="text-[10px] font-mono text-[#A49EC0] mt-0.5">${formatRelativeTime(act.date)}</p>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : `<p class="text-xs text-[#A49EC0] py-6 text-center">Tus cambios de estado y conquistas aparecerán aquí.</p>`}
        </div>
      </div>

      ${latestPlats.length ? `
        <div class="space-y-3 pt-1">
          <div class="flex items-center justify-between">
            <h2 class="text-sm font-bold text-white">Últimos Platinos PS</h2>
            <button type="button" onclick="PlatDex.openTrophyRoomEco('PS')" class="text-[11px] font-semibold text-[#C4B5FD] hover:underline">Ver salón completo &rarr;</button>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3.5">
            ${latestPlats.map((g) => posterCard(g)).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

function renderContinuePlayingHero(g, playingList) {
  const coverUrl = cleanCoverUrl(g);
  const prog = Number(g.progress) || 0;
  const isSw = isNintendo(g);
  const tList = state.trophiesByGame[String(g.id)] || [];
  const tStats = computeTrophyStats(tList);

  return `
    <div class="relative rounded-3xl overflow-hidden border border-[#A78BFA]/20 bg-gradient-to-r from-[#1A1330] via-[#151126] to-[#100D1E] min-h-[225px] flex flex-col justify-between shadow-2xl">
      ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-15 blur-xl scale-105 pointer-events-none" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
      <div class="absolute inset-0 bg-gradient-to-r from-[#130E24] via-[#161229]/90 to-[#1B1535]/75 pointer-events-none"></div>

      ${playingList.length > 1 ? `
        <div class="relative z-10 px-6 pt-4 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          ${playingList.slice(0, 6).map((pg) => `
            <button type="button" onclick="PlatDex.setDashboardFeatured('${esc(pg.id)}')" class="shrink-0 px-3 py-1 rounded-full text-[11px] font-bold border transition ${String(pg.id) === String(g.id) ? 'bg-[#7C3AED] border-[#C4B5FD]/60 text-white' : 'bg-[#0A0812]/60 border-white/10 text-[#A49EC0] hover:text-white'}">
              ${esc(pg.title)}
            </button>
          `).join('')}
        </div>
      ` : ''}

      <div class="relative z-10 p-6 md:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-6 mt-auto">
        <div class="flex items-end gap-5 min-w-0 flex-1">
          <div onclick="PlatDex.openGame('${esc(g.id)}', 'trophies')" class="hidden sm:block w-24 md:w-28 aspect-[2/3] rounded-2xl overflow-hidden border border-white/20 shadow-2xl shrink-0 cursor-pointer hover:scale-[1.03] transition">
            ${renderCover(g, 'w-full h-full')}
          </div>
          <div class="space-y-3 max-w-lg w-full min-w-0">
            <div>
              <p class="text-xs font-semibold text-[#C4B5FD]">Continuar jugando</p>
              <h1 onclick="PlatDex.openGame('${esc(g.id)}', 'trophies')" class="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-0.5 line-clamp-2 cursor-pointer hover:text-[#C4B5FD] transition">${esc(g.title)}</h1>
              <div class="mt-2">${platformBadge(g.platform)}</div>
            </div>

            <div class="space-y-1.5">
              <div class="flex items-center justify-between text-xs">
                <span class="text-[#A49EC0]">${isSw ? 'Progreso 100%' : 'Progreso de trofeos'}</span>
                <span class="font-mono font-bold text-white">${prog}%</span>
              </div>
              <div class="h-2 rounded-full bg-white/10 overflow-hidden">
                <div class="bar-fill h-full bg-gradient-to-r from-[#7C3AED] to-[#C4B5FD]" style="width:${prog}%"></div>
              </div>
            </div>

            ${!isSw && tList.length ? `
              <div class="flex items-center gap-4 pt-0.5 text-xs font-mono font-bold text-white">
                <span class="inline-flex items-center gap-1.5">${trophySvg('platinum')}${tStats.platinum.earned}</span>
                <span class="inline-flex items-center gap-1.5">${trophySvg('gold')}${tStats.gold.earned}</span>
                <span class="inline-flex items-center gap-1.5">${trophySvg('silver')}${tStats.silver.earned}</span>
                <span class="inline-flex items-center gap-1.5">${trophySvg('bronze')}${tStats.bronze.earned}</span>
              </div>
            ` : `
              <p class="text-xs font-mono text-[#A49EC0]">${g.duration || 0}h estimadas · Dif. ${g.difficulty || '-'}/10</p>
            `}
          </div>
        </div>

        <button type="button" onclick="PlatDex.openGame('${esc(g.id)}', 'trophies')" class="shrink-0 inline-flex items-center justify-center gap-2 sm:px-5 sm:py-3 w-11 h-11 sm:w-auto sm:h-auto rounded-full sm:rounded-2xl bg-[#7C3AED] hover:bg-[#8B5CF6] border border-[#C4B5FD]/45 text-white text-xs font-bold transition shadow-xl shadow-[#7C3AED]/30">
          <span>▶</span><span class="hidden sm:inline">Continuar</span>
        </button>
      </div>
    </div>
  `;
}

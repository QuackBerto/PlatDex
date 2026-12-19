import {
  state, getPlayerStats, getRealDate, isNintendo, isNoPlatPs, getGameMeta,
  getSessionElapsedMs, formatDurationClock
} from './store.js';
import {
  esc, icon, renderCover, posterCard, platformBadge, statusBadge, priorityBadge,
  trophySvg, circularProgressSvg, formatRelativeTime, cleanCoverUrl
} from './ui.js';
import { computeTrophyStats } from './trophies.js';

export const dashboardUI = {
  featuredId: null,
  conquestTab: 'PS',
  nextPickOffset: 0
};

function getRecentEarnedTrophies(limit = 4) {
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

  const prioRank = { ahora: 0, alta: 1, normal: 2, baja: 3 };
  const pendingRanked = state.games
    .filter((g) => g.status === 'Pendiente' || g.status === 'En pausa')
    .sort((a, b) => {
      const pa = prioRank[getGameMeta(a.id).backlogPriority || 'normal'] ?? 2;
      const pb = prioRank[getGameMeta(b.id).backlogPriority || 'normal'] ?? 2;
      if (pa !== pb) return pa - pb;
      return (Number(b.progress) || 0) - (Number(a.progress) || 0);
    });
  const nextPick = pendingRanked.length
    ? pendingRanked[dashboardUI.nextPickOffset % pendingRanked.length]
    : null;

  const recentTrophies = getRecentEarnedTrophies(4);
  const recentActivity = state.activity.slice(0, 4);
  const compPct = Math.round(parseFloat(stats.completionRate) || 0);

  const byDateDesc = (a, b) => (getRealDate(b)?.getTime() || 0) - (getRealDate(a)?.getTime() || 0);
  const psPlats = state.games.filter((g) => !isNintendo(g) && !isNoPlatPs(g) && g.status === 'Platinado').sort(byDateDesc);
  const sw100 = state.games.filter((g) => isNintendo(g) && g.status === '100% Completado').sort(byDateDesc);
  const psNoPlat100 = state.games.filter((g) => isNoPlatPs(g) && g.status === '100% Completado').sort(byDateDesc);

  const tab = dashboardUI.conquestTab === 'Switch' ? 'Switch' : (dashboardUI.conquestTab === 'PS_NOPLAT' ? 'PS_NOPLAT' : 'PS');
  const shelfList = (tab === 'Switch' ? sw100 : (tab === 'PS_NOPLAT' ? psNoPlat100 : psPlats)).slice(0, 5);

  return `
    <div class="space-y-6">
      ${activeSession ? `
        <div class="pd-card-elevated px-4 py-3 border-emerald-400/35 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full shrink-0 ${activeSession.running ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}"></span>
            <div class="min-w-0">
              <p class="text-[10px] font-bold uppercase tracking-wider ${activeSession.running ? 'text-emerald-300' : 'text-amber-300'}">${activeSession.running ? 'Sesión en curso' : 'Sesión en pausa'}</p>
              <p class="text-xs font-bold text-white truncate">${esc(activeSession.gameTitle)}</p>
            </div>
          </div>
          <div class="flex items-center gap-2.5">
            <span data-session-clock class="font-mono text-sm font-bold text-violet-200 bg-[#070911] px-3 py-1 rounded-lg border border-white/10">${formatDurationClock(getSessionElapsedMs(activeSession))}</span>
            <button type="button" onclick="PlatDex.openGame('${esc(activeSession.gameId)}', 'trophies')" class="pd-btn pd-btn-primary !py-1.5 !px-3">Volver al juego</button>
          </div>
        </div>
      ` : ''}

      ${featured ? renderHeroSpotlight(featured, playing) : `
        <div class="pd-card p-10 text-center space-y-3">
          <div class="w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-400/30 text-violet-300 flex items-center justify-center mx-auto">${icon('gamepad', 'w-6 h-6')}</div>
          <h2 class="font-display text-lg font-bold text-white">Inicia tu biblioteca</h2>
          <p class="text-xs text-slate-400 max-w-sm mx-auto">Agrega tu primer videojuego o sincroniza tu cuenta de PlayStation Network para ver tu progreso aquí.</p>
          <div class="flex justify-center gap-2 pt-1">
            <button type="button" onclick="PlatDex.openAddGameModal()" class="pd-btn pd-btn-primary">${icon('plus', 'w-4 h-4')}Agregar juego</button>
            <button type="button" onclick="PlatDex.triggerPsnSync()" class="pd-btn pd-btn-secondary">${icon('refresh', 'w-4 h-4')}Sync PSN</button>
          </div>
        </div>
      `}

      <div class="space-y-2.5">
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button type="button" onclick="PlatDex.openTrophyRoomEco('PS')" class="pd-card pd-card-interactive p-4 sm:p-5 text-left flex items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Platinos PS</p>
              <p class="font-display text-3xl font-extrabold text-white mt-1 font-mono leading-none">${stats.plats}</p>
              <p class="text-[11px] text-yellow-400/90 mt-1.5 font-medium">PlayStation 4 / 5</p>
            </div>
            <div class="w-11 h-11 rounded-2xl bg-yellow-500/12 border border-yellow-400/30 text-yellow-400 flex items-center justify-center shrink-0">
              ${icon('trophy', 'w-5 h-5')}
            </div>
          </button>

          <button type="button" onclick="PlatDex.openTrophyRoomEco('Switch')" class="pd-card pd-card-interactive p-4 sm:p-5 text-left flex items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">100% Switch</p>
              <p class="font-display text-3xl font-extrabold text-white mt-1 font-mono leading-none">${stats.nintendo100}</p>
              <p class="text-[11px] text-rose-400/90 mt-1.5 font-medium">Nintendo independiente</p>
            </div>
            <div class="w-11 h-11 rounded-2xl bg-rose-500/12 border border-rose-400/30 text-rose-400 flex items-center justify-center shrink-0">
              ${icon('award', 'w-5 h-5')}
            </div>
          </button>

          <button type="button" onclick="PlatDex.navigate('backlog')" class="pd-card pd-card-interactive p-4 sm:p-5 text-left flex items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">En Backlog</p>
              <p class="font-display text-3xl font-extrabold text-white mt-1 font-mono leading-none">${stats.pending}</p>
              <p class="text-[11px] text-violet-300/90 mt-1.5 font-medium">De ${stats.total} registrados</p>
            </div>
            <div class="w-11 h-11 rounded-2xl bg-violet-500/12 border border-violet-400/30 text-violet-300 flex items-center justify-center shrink-0">
              ${icon('layers', 'w-5 h-5')}
            </div>
          </button>

          <button type="button" onclick="PlatDex.navigate('stats')" class="pd-card pd-card-interactive p-4 sm:p-5 text-left flex items-center justify-between gap-3">
            <div class="min-w-0">
              <p class="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Completados</p>
              <p class="font-display text-3xl font-extrabold text-white mt-1 font-mono leading-none">${stats.completed}</p>
              <p class="text-[11px] text-emerald-400/90 mt-1.5 font-medium">${stats.hoursPlayed.toLocaleString()}h estimadas</p>
            </div>
            ${circularProgressSvg(compPct, 56, 5, `${compPct}%`, '', '#10B981')}
          </button>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-400">
          <div class="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
            <span>Biblioteca: <b class="text-slate-200">${stats.total}</b></span>
            <span>Jugando: <b class="text-violet-300">${stats.playing}</b></span>
            <span>100% PS Sin Platino: <button type="button" onclick="PlatDex.openTrophyRoomEco('PS_NOPLAT')" class="text-emerald-300 font-bold hover:underline">${stats.psNoPlat100 || 0}</button></span>
          </div>
          <button type="button" onclick="PlatDex.navigate('profile')" class="inline-flex items-center gap-1 text-violet-300 hover:text-violet-200 font-semibold transition">
            <span>Abrir Centro de Trofeos</span>${icon('arrowRight', 'w-3.5 h-3.5')}
          </button>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div class="pd-card p-5 flex flex-col justify-between space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <span class="text-violet-400">${icon('target', 'w-4 h-4')}</span>
              <h2 class="font-display text-sm font-bold text-white">Próximo objetivo</h2>
            </div>
            ${pendingRanked.length > 1 ? `
              <button type="button" onclick="PlatDex.cycleDashboardNextPick()" class="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-white transition" title="Ver otra sugerencia del backlog">
                ${icon('shuffle', 'w-3.5 h-3.5')}<span>Otro</span>
              </button>
            ` : ''}
          </div>

          ${nextPick ? `
            <div class="flex items-start gap-4">
              <div onclick="PlatDex.openGame('${esc(nextPick.id)}')" class="w-24 sm:w-28 aspect-[2/3] rounded-xl overflow-hidden shrink-0 border border-white/10 shadow-xl cursor-pointer group">
                ${renderCover(nextPick, 'w-full h-full group-hover:scale-105 transition duration-500')}
              </div>
              <div class="min-w-0 flex-1 space-y-2.5">
                <h3 onclick="PlatDex.openGame('${esc(nextPick.id)}')" class="font-display text-base font-bold text-white leading-snug line-clamp-2 cursor-pointer hover:text-violet-300 transition">${esc(nextPick.title)}</h3>
                <div class="flex flex-wrap items-center gap-1.5">
                  ${platformBadge(nextPick.platform)}
                  ${priorityBadge(getGameMeta(nextPick.id).backlogPriority || 'normal')}
                </div>
                <div class="flex items-center gap-3 text-xs text-slate-400 font-mono">
                  <span class="inline-flex items-center gap-1">${icon('clock', 'w-3.5 h-3.5 text-slate-500')}${nextPick.duration || 0}h</span>
                  <span class="inline-flex items-center gap-1">${icon('flame', 'w-3.5 h-3.5 text-slate-500')}${nextPick.difficulty || '-'}/10</span>
                </div>
                <div class="flex items-center gap-2 pt-0.5">
                  <button type="button" onclick="PlatDex.quickChangeStatus('${esc(nextPick.id)}', 'Jugando')" class="pd-btn pd-btn-primary !py-2 !px-3 flex-1">
                    ${icon('play', 'w-3.5 h-3.5')}<span>Comenzar</span>
                  </button>
                  <button type="button" onclick="PlatDex.openGame('${esc(nextPick.id)}')" class="pd-btn pd-btn-secondary !py-2 !px-2.5" title="Ver ficha">
                    ${icon('arrowRight', 'w-3.5 h-3.5')}
                  </button>
                </div>
              </div>
            </div>
          ` : `
            <div class="py-8 text-center space-y-2">
              <p class="text-xs text-slate-400">Sin juegos pendientes en tu backlog.</p>
              <button type="button" onclick="PlatDex.navigate('backlog')" class="pd-btn pd-btn-secondary !py-1.5">Ir al Backlog</button>
            </div>
          `}
        </div>

        <div class="pd-card p-5 space-y-3.5">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="text-yellow-400">${icon('trophy', 'w-4 h-4')}</span>
              <h2 class="font-display text-sm font-bold text-white">Últimos trofeos</h2>
            </div>
            <button type="button" onclick="PlatDex.navigate('profile')" class="text-[11px] font-semibold text-violet-300 hover:text-violet-200">Ver salón</button>
          </div>

          ${recentTrophies.length ? `
            <div class="space-y-2">
              ${recentTrophies.map(({ trophy, game }) => `
                <button type="button" onclick="PlatDex.openGame('${esc(game.id)}', 'trophies')" class="w-full p-2.5 rounded-xl bg-[#0B0E19] hover:bg-[#161C30] border border-white/[0.05] flex items-center gap-3 text-left transition">
                  ${trophy.icon
                    ? `<img src="${esc(trophy.icon)}" referrerpolicy="no-referrer" class="w-9 h-9 rounded-lg object-cover shrink-0 bg-[#070911]">`
                    : `<div class="w-9 h-9 rounded-lg bg-[#161C30] flex items-center justify-center shrink-0">${trophySvg(trophy.type, 'w-4 h-4')}</div>`}
                  <div class="min-w-0 flex-1">
                    <p class="text-xs font-semibold text-white truncate">${esc(trophy.name)}</p>
                    <p class="text-[11px] text-slate-400 truncate">${esc(game.title)}</p>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    ${trophy.earnedDate ? `<span class="text-[10px] font-mono text-slate-500 hidden sm:inline">${formatRelativeTime(trophy.earnedDate)}</span>` : ''}
                    ${trophySvg(trophy.type, 'w-4 h-4')}
                  </div>
                </button>
              `).join('')}
            </div>
          ` : `
            <div class="py-7 text-center space-y-2.5">
              <p class="text-xs text-slate-400 leading-relaxed">Sincroniza los trofeos de tu juego activo para ver tus desbloqueos recientes aquí.</p>
              ${featured ? `<button type="button" onclick="PlatDex.openGame('${esc(featured.id)}', 'trophies')" class="pd-btn pd-btn-secondary !py-1.5">Abrir trofeos</button>` : ''}
            </div>
          `}
        </div>

        <div class="pd-card p-5 space-y-3.5">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <span class="text-sky-400">${icon('clock', 'w-4 h-4')}</span>
              <h2 class="font-display text-sm font-bold text-white">Actividad reciente</h2>
            </div>
            <button type="button" onclick="PlatDex.navigate('youtube')" class="text-[11px] font-semibold text-violet-300 hover:text-violet-200">YouTube</button>
          </div>

          ${recentActivity.length ? `
            <div class="space-y-2">
              ${recentActivity.map((act) => `
                <div ${act.gameId ? `onclick="PlatDex.openGame('${esc(act.gameId)}')"` : ''} class="flex items-start gap-3 p-2.5 rounded-xl bg-[#0B0E19]/60 border border-white/[0.04] ${act.gameId ? 'hover:bg-[#161C30] cursor-pointer' : ''} transition">
                  <div class="w-8 h-8 rounded-lg bg-[#161C30] border border-white/[0.06] flex items-center justify-center shrink-0 ${act.type === 'plat' ? 'text-yellow-400' : 'text-violet-300'}">
                    ${act.type === 'plat' ? icon('trophy', 'w-4 h-4') : icon(act.type === 'add' ? 'plus' : 'checkCircle', 'w-4 h-4')}
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="text-xs font-medium text-slate-200 leading-snug line-clamp-2">${esc(act.text)}</p>
                    <p class="text-[10px] font-mono text-slate-500 mt-0.5">${formatRelativeTime(act.date)}</p>
                  </div>
                </div>
              `).join('')}
            </div>
          ` : `
            <div class="py-7 text-center">
              <p class="text-xs text-slate-400">Tus platinos, cambios de estado y juegos agregados aparecerán aquí.</p>
            </div>
          `}
        </div>
      </div>

      <div class="space-y-3.5 pt-1">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="font-display text-base font-bold text-white">
            ${tab === 'Switch' ? 'Completados al 100% · Nintendo' : (tab === 'PS_NOPLAT' ? '100% PlayStation (Sin Platino)' : 'Últimos Platinos de PlayStation')}
          </h2>
          <div class="flex items-center gap-2">
            <div class="pd-subtabs !p-1">
              <button type="button" onclick="PlatDex.setDashboardConquestTab('PS')" class="pd-subtab !py-1 !px-2.5 !text-[11px] ${tab === 'PS' ? 'is-active' : ''}">Platinos (${psPlats.length})</button>
              <button type="button" onclick="PlatDex.setDashboardConquestTab('Switch')" class="pd-subtab !py-1 !px-2.5 !text-[11px] ${tab === 'Switch' ? '!bg-rose-500 !text-white' : ''}">Switch 100% (${sw100.length})</button>
              ${psNoPlat100.length ? `<button type="button" onclick="PlatDex.setDashboardConquestTab('PS_NOPLAT')" class="pd-subtab !py-1 !px-2.5 !text-[11px] ${tab === 'PS_NOPLAT' ? '!bg-emerald-500 !text-[#070911]' : ''}">PS 100% (${psNoPlat100.length})</button>` : ''}
            </div>
            <button type="button" onclick="PlatDex.openTrophyRoomEco('${tab}')" class="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-violet-300 hover:text-white transition">
              <span>Ver todo</span>${icon('arrowRight', 'w-3.5 h-3.5')}
            </button>
          </div>
        </div>

        ${shelfList.length ? `
          <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            ${shelfList.map((g) => posterCard(g)).join('')}
          </div>
        ` : `
          <div class="pd-card p-8 text-center text-xs text-slate-400">
            ${tab === 'Switch' ? 'Aún no tienes juegos de Nintendo completados al 100%.' : (tab === 'PS_NOPLAT' ? 'Aún no tienes juegos de PS sin platino al 100%.' : 'Aún no tienes trofeos Platino registrados.')}
          </div>
        `}
      </div>
    </div>
  `;
}

function renderHeroSpotlight(g, playingList) {
  const coverUrl = cleanCoverUrl(g);
  const prog = Number(g.progress) || 0;
  const isSw = isNintendo(g);
  const isNoPlat = isNoPlatPs(g);
  const tList = state.trophiesByGame[String(g.id)] || [];
  const tStats = computeTrophyStats(tList);
  const meta = getGameMeta(g.id);

  return `
    <section class="hero-spotlight">
      ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-20 blur-2xl scale-110 pointer-events-none" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
      <div class="absolute inset-0 bg-gradient-to-r from-[#0B0E1A] via-[#111526]/92 to-[#161B33]/75 pointer-events-none"></div>
      <div class="absolute -right-20 -top-24 w-80 h-80 rounded-full bg-violet-600/18 blur-3xl pointer-events-none"></div>

      <div class="relative z-10 p-5 sm:p-7 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-violet-300">
            <span class="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
            <span>${g.status === 'Jugando' ? 'Jugando ahora' : 'Destacado'}</span>
          </div>
          ${playingList.length > 1 ? `
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
              ${playingList.slice(0, 5).map((pg) => `
                <button type="button" onclick="PlatDex.setDashboardFeatured('${esc(pg.id)}')" class="shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition ${String(pg.id) === String(g.id) ? 'bg-violet-600 border-violet-400/60 text-white' : 'bg-[#070911]/60 border-white/10 text-slate-400 hover:text-white'}">
                  ${esc(pg.title)}
                </button>
              `).join('')}
            </div>
          ` : ''}
        </div>

        <div class="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div class="flex items-end gap-5 min-w-0 flex-1">
            <div onclick="PlatDex.openGame('${esc(g.id)}', 'trophies')" class="w-24 sm:w-28 md:w-32 aspect-[2/3] rounded-2xl overflow-hidden border border-white/15 shadow-2xl shrink-0 cursor-pointer group bg-[#070911]">
              ${renderCover(g, 'w-full h-full group-hover:scale-105 transition duration-500')}
            </div>

            <div class="min-w-0 flex-1 space-y-3">
              <div class="space-y-1.5">
                <div class="flex flex-wrap items-center gap-2">
                  ${platformBadge(g.platform)}
                  ${statusBadge(g.status)}
                </div>
                <h1 onclick="PlatDex.openGame('${esc(g.id)}', 'trophies')" class="font-display text-xl sm:text-3xl font-extrabold text-white tracking-tight leading-tight line-clamp-2 cursor-pointer hover:text-violet-200 transition">${esc(g.title)}</h1>
              </div>

              <div class="space-y-1.5 max-w-md">
                <div class="flex items-center justify-between text-xs">
                  <span class="text-slate-400">${isSw || isNoPlat ? 'Progreso de completado' : 'Progreso de trofeos'}</span>
                  <span class="font-mono font-bold text-white">${prog}%</span>
                </div>
                <div class="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div class="bar-fill h-full rounded-full ${prog >= 100 ? 'bg-emerald-400' : 'bg-gradient-to-r from-violet-600 via-violet-400 to-sky-400'}" style="width:${prog}%"></div>
                </div>
              </div>

              ${!isSw && tList.length ? `
                <div class="flex flex-wrap items-center gap-4 text-xs font-mono font-semibold text-slate-200">
                  <span class="inline-flex items-center gap-1.5" title="Platino">${trophySvg('platinum', 'w-4 h-4')}${tStats.platinum.earned}/${tStats.platinum.total}</span>
                  <span class="inline-flex items-center gap-1.5" title="Oro">${trophySvg('gold', 'w-4 h-4')}${tStats.gold.earned}/${tStats.gold.total}</span>
                  <span class="inline-flex items-center gap-1.5" title="Plata">${trophySvg('silver', 'w-4 h-4')}${tStats.silver.earned}/${tStats.silver.total}</span>
                  <span class="inline-flex items-center gap-1.5" title="Bronce">${trophySvg('bronze', 'w-4 h-4')}${tStats.bronze.earned}/${tStats.bronze.total}</span>
                </div>
              ` : `
                <div class="flex flex-wrap items-center gap-4 text-xs font-mono text-slate-400">
                  <span class="inline-flex items-center gap-1.5">${icon('clock', 'w-3.5 h-3.5 text-slate-500')}${g.duration || 0}h est.${meta.hoursPlayed ? ` · ${meta.hoursPlayed}h jugadas` : ''}</span>
                  <span class="inline-flex items-center gap-1.5">${icon('flame', 'w-3.5 h-3.5 text-slate-500')}Dif. ${g.difficulty || '-'}/10</span>
                </div>
              `}
            </div>
          </div>

          <div class="flex items-center gap-2.5 shrink-0">
            ${!state.activeSession ? `
              <button type="button" onclick="PlatDex.startSessionTimer('${esc(g.id)}')" class="pd-btn pd-btn-secondary !py-2.5 !px-3.5" title="Iniciar cronómetro de sesión">
                ${icon('timer', 'w-4 h-4 text-sky-400')}<span>Sesión</span>
              </button>
            ` : ''}
            <button type="button" onclick="PlatDex.openGame('${esc(g.id)}', 'trophies')" class="pd-btn pd-btn-primary !py-2.5 !px-5 flex-1 sm:flex-none">
              ${icon('play', 'w-4 h-4 fill-white')}<span>Continuar</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  `;
}

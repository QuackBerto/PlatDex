import {
  state, getPlayerStats, getRealDate, isNintendo, getGameMeta,
  getSessionElapsedMs, formatDurationClock
} from './store.js';
import { esc, renderCover, posterCard, statusBadge, platformBadge, formatShortDate, cleanCoverUrl } from './ui.js';

export function renderDashboard() {
  const stats = getPlayerStats();
  const now = new Date();
  const dateStr = now.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const hour = now.getHours();
  const greeting = hour < 12 ? 'Buenos días' : (hour < 19 ? 'Buenas tardes' : 'Buenas noches');

  const playing = state.games.filter((g) => g.status === 'Jugando');
  const started = state.games.filter((g) => g.status === 'Pendiente' && Number(g.progress) > 0)
    .sort((a, b) => (Number(b.progress) || 0) - (Number(a.progress) || 0));
  const featured = playing[0] || started[0] || state.games[0] || null;
  const activeSession = state.activeSession;

  const latestPlats = state.games
    .filter((g) => g.status === 'Platinado' || (isNintendo(g) && g.status === '100% Completado'))
    .sort((a, b) => {
      const da = getRealDate(a)?.getTime() || 0;
      const db = getRealDate(b)?.getTime() || 0;
      return db - da;
    })
    .slice(0, 6);

  const activeGoals = state.goals.slice(0, 3);
  const recentActivity = state.activity.slice(0, 6);

  return `
    <div class="space-y-7">
      <!-- Welcome Header + Player Level -->
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p class="text-xs font-medium text-[#8DA4C3] capitalize">${esc(dateStr)}</p>
          <h1 class="text-2xl md:text-3xl font-extrabold text-[#E8F1FF] tracking-tight mt-0.5">${greeting}, ${esc(state.profile.name || 'lQuackBertol')}</h1>
        </div>
        <div class="pd-card px-4 py-3 flex items-center gap-4 shrink-0">
          <div>
            <p class="text-[10px] font-bold uppercase tracking-wider text-[#8DA4C3]">Nivel PlatDex</p>
            <div class="flex items-baseline gap-2">
              <span class="text-xl font-extrabold font-mono text-[#4BA8FF]">NV. ${stats.level}</span>
              <span class="text-[11px] font-mono text-[#8DA4C3]">${stats.xp.toLocaleString()} XP</span>
            </div>
          </div>
          <div class="w-28">
            <div class="flex justify-between text-[10px] font-mono text-[#8DA4C3] mb-1">
              <span>Progreso</span>
              <span>${stats.levelProgress}%</span>
            </div>
            <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div class="bar-fill h-full bg-gradient-to-r from-[#0070D1] to-[#4BA8FF]" style="width:${stats.levelProgress}%"></div>
            </div>
          </div>
        </div>
      </div>

      ${activeSession ? `
        <div class="pd-card-elevated px-4 py-3 border-[#39C98A]/40 flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-2.5 h-2.5 rounded-full shrink-0 ${activeSession.running ? 'bg-[#39C98A] animate-pulse' : 'bg-[#E7B957]'}"></span>
            <div class="min-w-0">
              <p class="text-[10px] font-bold uppercase tracking-wider ${activeSession.running ? 'text-[#39C98A]' : 'text-[#E7B957]'}">${activeSession.running ? 'Sesión en curso' : 'Sesión en pausa'}</p>
              <p class="text-xs font-bold text-[#E8F1FF] truncate">${esc(activeSession.gameTitle)}</p>
            </div>
          </div>
          <div class="flex items-center gap-2.5">
            <span data-session-clock class="font-mono text-sm font-extrabold text-[#4BA8FF] bg-[#080D18] px-3 py-1 rounded-lg border border-white/10">${formatDurationClock(getSessionElapsedMs(activeSession))}</span>
            <button type="button" onclick="PlatDex.openGame('${esc(activeSession.gameId)}', 'trophies')" class="px-3 py-1.5 rounded-lg bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Volver al juego</button>
          </div>
        </div>
      ` : ''}

      <!-- Featured Game Hero Card -->
      ${featured ? renderFeaturedHero(featured) : `
        <div class="pd-card p-8 text-center">
          <p class="text-sm text-[#8DA4C3]">Aún no tienes juegos registrados. Usa el botón <b>+ Agregar juego</b> o <b>Sync PSN</b>.</p>
        </div>
      `}

      <!-- Active Playing Strip (PS5 + Switch simultáneos) -->
      ${playing.length > 0 ? renderActivePlayingStrip(playing) : ''}

      <!-- Quick Stats Grid -->
      <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        ${statTile('Registrados', stats.total, 'text-[#E8F1FF]', "PlatDex.navigate('library')")}
        ${statTile('Completados', stats.completed, 'text-[#39C98A]', "PlatDex.openLibraryWithStatus('Completado')")}
        ${statTile('Platinos', stats.plats, 'text-[#4BA8FF]', "PlatDex.navigate('trophy-room')")}
        ${statTile('Finalización', stats.completionRate + '%', 'text-[#39C98A]', "PlatDex.navigate('stats')")}
        ${statTile('Horas est.', stats.hoursPlayed.toLocaleString() + 'h', 'text-[#E8F1FF]', "PlatDex.navigate('stats')")}
        ${statTile('Pendientes', stats.pending, 'text-[#E7B957]', "PlatDex.navigate('backlog')")}
        ${statTile('Abandonados', stats.abandoned, 'text-[#E45C67]', "PlatDex.openLibraryWithStatus('Abandonado')")}
      </div>

      <!-- Main Split: Latest Platinums + Goals & Activity -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <!-- Left 2 cols -->
        <div class="lg:col-span-2 space-y-6">
          <!-- Latest Platinums -->
          <div class="space-y-3">
            <div class="flex items-center justify-between">
              <div>
                <h2 class="text-base font-bold text-[#E8F1FF]">Últimas conquistas</h2>
                <p class="text-xs text-[#8DA4C3]">Tus platinos y 100% más recientes</p>
              </div>
              <button type="button" onclick="PlatDex.navigate('trophy-room')" class="text-xs font-semibold text-[#4BA8FF] hover:underline">Ver Trophy Room &rarr;</button>
            </div>
            ${latestPlats.length ? `
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                ${latestPlats.map((g) => posterCard(g)).join('')}
              </div>
            ` : `<div class="pd-card p-6 text-xs text-[#8DA4C3]">Todavía no hay platinos o juegos al 100% registrados.</div>`}
          </div>

          <!-- Quick AI Copilot Banner -->
          <div class="pd-card-elevated p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-[#0070D1]/35">
            <div class="space-y-1">
              <span class="text-[10px] font-bold uppercase tracking-wider text-[#4BA8FF]">Copiloto IA · Gemini</span>
              <h3 class="text-sm font-bold text-[#E8F1FF]">¿No sabes qué jugar o dudas si comprar una oferta?</h3>
              <p class="text-xs text-[#8DA4C3]">Consulta tu biblioteca real para recibir recomendaciones, rutas de platino o evaluar compras.</p>
            </div>
            <button type="button" onclick="PlatDex.navigate('ai')" class="shrink-0 px-4 py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Abrir Copiloto IA</button>
          </div>
        </div>

        <!-- Right col: Goals + Activity -->
        <div class="space-y-6">
          <!-- Upcoming Goals -->
          <div class="pd-card p-5 space-y-4">
            <div class="flex items-center justify-between">
              <h2 class="text-sm font-bold text-[#E8F1FF]">Próximos objetivos</h2>
              <button type="button" onclick="PlatDex.navigate('goals')" class="text-[11px] font-semibold text-[#4BA8FF] hover:underline">Gestionar</button>
            </div>
            ${activeGoals.length ? activeGoals.map((goal) => {
              const pct = goal.target > 0 ? Math.min(100, Math.round((goal.current / goal.target) * 100)) : 0;
              return `
                <div class="space-y-1.5">
                  <div class="flex justify-between text-xs">
                    <span class="font-medium text-[#E8F1FF] truncate pr-2">${esc(goal.title)}</span>
                    <span class="font-mono text-[#4BA8FF] shrink-0">${goal.current}/${goal.target}</span>
                  </div>
                  <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div class="bar-fill h-full ${pct >= 100 ? 'bg-[#39C98A]' : 'bg-[#0070D1]'}" style="width:${pct}%"></div>
                  </div>
                </div>
              `;
            }).join('') : `
              <p class="text-xs text-[#8DA4C3]">Sin objetivos activos. Crea uno para mantener el enfoque en tu backlog.</p>
              <button type="button" onclick="PlatDex.navigate('goals')" class="w-full py-2 rounded-xl bg-[#1E3049] hover:bg-[#0070D1] text-xs font-semibold text-white transition">+ Crear objetivo</button>
            `}
          </div>

          <!-- Recent Activity -->
          <div class="pd-card p-5 space-y-3.5">
            <h2 class="text-sm font-bold text-[#E8F1FF]">Actividad reciente</h2>
            ${recentActivity.length ? `
              <div class="space-y-3">
                ${recentActivity.map((act) => `
                  <div class="flex items-start gap-2.5 text-xs ${act.gameId ? 'cursor-pointer hover:text-white' : ''}" ${act.gameId ? `onclick="PlatDex.openGame('${esc(act.gameId)}')"` : ''}>
                    <span class="w-2 h-2 rounded-full mt-1.5 shrink-0 ${act.type === 'plat' ? 'bg-[#4BA8FF]' : (act.type === 'goal' ? 'bg-[#39C98A]' : 'bg-[#8DA4C3]')}"></span>
                    <div class="min-w-0 flex-1">
                      <p class="text-[#E8F1FF] leading-snug">${esc(act.text)}</p>
                      <p class="text-[10px] font-mono text-[#8DA4C3] mt-0.5">${formatShortDate(act.date)}</p>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : `<p class="text-xs text-[#8DA4C3]">Tus cambios de estado, sesiones y trofeos marcados aparecerán aquí.</p>`}
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderActivePlayingStrip(playing) {
  return `
    <div class="space-y-3">
      <div class="flex items-center justify-between">
        <div>
          <h2 class="text-base font-bold text-[#E8F1FF]">Jugando ahora (${playing.length})</h2>
          <p class="text-xs text-[#8DA4C3]">Salto directo a trofeos, contadores y guía de tus partidas activas</p>
        </div>
        <button type="button" onclick="PlatDex.openLibraryWithStatus('Jugando')" class="text-xs font-semibold text-[#4BA8FF] hover:underline">Ver todos &rarr;</button>
      </div>
      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
        ${playing.slice(0, 6).map((g) => {
          const key = String(g.id);
          const isSw = isNintendo(g);
          const prog = Number(g.progress) || 0;
          const chk = state.checklistsByGame[key] || [];
          const chkDone = chk.filter((i) => i.done).length;
          const tr = state.trophiesByGame[key] || [];
          const trDone = tr.filter((t) => t.earned).length;
          return `
            <div class="pd-card p-3.5 flex items-center gap-3.5 hover:border-[#4BA8FF]/35 transition">
              <div onclick="PlatDex.openGame('${esc(g.id)}')" class="w-14 aspect-[2/3] rounded-lg overflow-hidden shrink-0 border border-white/10 cursor-pointer">
                ${renderCover(g, 'w-full h-full')}
              </div>
              <div class="min-w-0 flex-1 space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <button type="button" onclick="PlatDex.openGame('${esc(g.id)}')" class="text-xs sm:text-sm font-bold text-[#E8F1FF] hover:text-[#4BA8FF] truncate text-left">${esc(g.title)}</button>
                  ${platformBadge(g.platform)}
                </div>
                <div class="flex items-center gap-2 text-[10px] font-mono text-[#8DA4C3]">
                  <span>${prog}%</span>
                  ${tr.length ? `<span>· ${trDone}/${tr.length} ${isSw ? 'hitos' : 'trof.'}</span>` : ''}
                  ${chk.length ? `<span>· ${chkDone}/${chk.length} chk</span>` : ''}
                </div>
                <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div class="bar-fill h-full ${prog >= 100 ? 'bg-[#39C98A]' : 'bg-[#4BA8FF]'}" style="width:${prog}%"></div>
                </div>
                <div class="flex flex-wrap gap-1.5 pt-0.5">
                  <button type="button" onclick="PlatDex.openGame('${esc(g.id)}', 'trophies')" class="px-2 py-1 rounded-md bg-[#101A2B] hover:bg-[#0070D1] text-[10px] font-bold text-[#E8F1FF] border border-white/[0.08] transition">${isSw ? 'Hitos' : 'Trofeos'}</button>
                  <button type="button" onclick="PlatDex.openGame('${esc(g.id)}', 'checklist')" class="px-2 py-1 rounded-md bg-[#101A2B] hover:bg-[#0070D1] text-[10px] font-bold text-[#E8F1FF] border border-white/[0.08] transition">Checklist</button>
                  <button type="button" onclick="PlatDex.openGame('${esc(g.id)}', 'guide')" class="px-2 py-1 rounded-md bg-[#101A2B] hover:bg-[#0070D1] text-[10px] font-bold text-[#4BA8FF] hover:text-white border border-[#4BA8FF]/25 transition">Guía</button>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

function statTile(label, value, colorCls, onclickStr) {
  return `<button type="button" onclick="${onclickStr}" class="pd-card hover:bg-[#1E3049] p-3.5 text-left transition group">
    <p class="text-[10px] font-semibold uppercase tracking-wider text-[#8DA4C3] truncate">${label}</p>
    <p class="text-xl font-extrabold font-mono mt-1 ${colorCls} group-hover:scale-[1.02] transition-transform origin-left">${value}</p>
  </button>`;
}

function renderFeaturedHero(g) {
  const coverUrl = cleanCoverUrl(g);
  const meta = getGameMeta(g.id);
  const prog = Number(g.progress) || 0;
  const tList = state.trophiesByGame[String(g.id)] || [];
  const tEarned = tList.filter((t) => t.earned).length;
  const trophyText = tList.length ? `${tEarned}/${tList.length} ${isNintendo(g) ? 'hitos' : 'trofeos'}` : `${g.duration || 0}h estimadas`;

  return `
    <div class="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-[#101A2B] min-h-[240px] flex items-end shadow-2xl">
      ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-30 blur-xl scale-110" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
      <div class="absolute inset-0 bg-gradient-to-r from-[#080D18] via-[#080D18]/80 to-[#080D18]/30"></div>
      <div class="relative z-10 w-full p-5 md:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-5">
        <div class="flex items-end gap-5 min-w-0">
          <div class="hidden sm:block w-28 md:w-32 aspect-[2/3] rounded-xl overflow-hidden border border-white/15 shadow-2xl shrink-0">
            ${renderCover(g, 'w-full h-full')}
          </div>
          <div class="min-w-0 space-y-2">
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#0070D1]/25 text-[#4BA8FF] border border-[#4BA8FF]/35">${g.status === 'Jugando' ? 'Jugando ahora' : 'Destacado'}</span>
              ${platformBadge(g.platform)}
              ${statusBadge(g.status)}
            </div>
            <h2 class="text-xl md:text-3xl font-extrabold text-[#E8F1FF] tracking-tight line-clamp-2">${esc(g.title)}</h2>
            <p class="text-xs text-[#8DA4C3] font-mono">${trophyText} · Dificultad ${g.difficulty || '-'}/10${meta.hoursPlayed ? ` · ${meta.hoursPlayed}h jugadas` : ''}</p>
            <div class="flex items-center gap-3 max-w-sm pt-1">
              <div class="flex-1 h-2 rounded-full bg-white/10 overflow-hidden">
                <div class="bar-fill h-full ${prog >= 100 ? 'bg-[#39C98A]' : 'bg-[#4BA8FF]'}" style="width:${prog}%"></div>
              </div>
              <span class="text-xs font-mono font-bold text-[#E8F1FF]">${prog}%</span>
            </div>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2 shrink-0">
          <button type="button" onclick="PlatDex.openGame('${esc(g.id)}', 'trophies')" class="px-4 py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition shadow-lg shadow-[#0070D1]/25">${isNintendo(g) ? 'Hitos 100%' : 'Trofeos'}</button>
          <button type="button" onclick="PlatDex.openGame('${esc(g.id)}', 'checklist')" class="px-4 py-2.5 rounded-xl bg-[#17263C] hover:bg-[#1E3049] text-[#E8F1FF] text-xs font-semibold border border-white/10 transition">Checklist</button>
          <button type="button" onclick="PlatDex.openGame('${esc(g.id)}', 'guide')" class="px-4 py-2.5 rounded-xl bg-[#17263C] hover:bg-[#1E3049] text-[#4BA8FF] text-xs font-semibold border border-[#4BA8FF]/30 transition">Guía IA</button>
        </div>
      </div>
    </div>
  `;
}

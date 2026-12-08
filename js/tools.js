import { APP_VERSION } from './config.js';
import { state, isNintendo, getGameById, getGameMeta } from './store.js';
import { esc, renderCover, platformBadge, statusBadge } from './ui.js';
import { evaluatePlatinum } from './gameDetail.js';

export const toolsUI = {
  aiMode: 'mood',
  aiEco: 'PS',
  rouletteResultId: null,
  rouletteFilter: 'pending',
  compareA: '',
  compareB: '',
  evalGameId: ''
};

export function renderAiCopilot() {
  return `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <span class="text-[10px] font-bold uppercase tracking-wider text-[#4BA8FF]">Gemini AI · Conectado a tu biblioteca real</span>
          <h1 class="text-2xl font-extrabold text-[#E8F1FF]">Copiloto IA</h1>
        </div>
        <div class="flex items-center gap-2">
          <select onchange="PlatDex.setAiEco(this.value)" class="pd-input text-xs">
            <option value="PS" ${toolsUI.aiEco === 'PS' ? 'selected' : ''}>Ecosistema: PlayStation</option>
            <option value="Switch" ${toolsUI.aiEco === 'Switch' ? 'selected' : ''}>Ecosistema: Nintendo</option>
          </select>
        </div>
      </div>

      <div class="flex flex-wrap gap-2">
        <button type="button" onclick="PlatDex.setAiMode('mood')" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${toolsUI.aiMode === 'mood' ? 'bg-[#0070D1] border-[#4BA8FF] text-white' : 'bg-[#101A2B] border-white/[0.08] text-[#8DA4C3]'}">Buscar por antojo / pregunta</button>
        <button type="button" onclick="PlatDex.setAiMode('buy')" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${toolsUI.aiMode === 'buy' ? 'bg-[#0070D1] border-[#4BA8FF] text-white' : 'bg-[#101A2B] border-white/[0.08] text-[#8DA4C3]'}">¿Lo compro? (Evaluador)</button>
        <button type="button" onclick="PlatDex.setAiMode('next')" class="px-4 py-2 rounded-xl text-xs font-bold border transition ${toolsUI.aiMode === 'next' ? 'bg-[#0070D1] border-[#4BA8FF] text-white' : 'bg-[#101A2B] border-white/[0.08] text-[#8DA4C3]'}">¿Qué juego sigue?</button>
      </div>

      <div class="pd-card p-5 space-y-4">
        ${toolsUI.aiMode === 'mood' ? `
          <form onsubmit="PlatDex.runAiMood(event)" class="flex flex-col sm:flex-row gap-2.5">
            <input type="text" id="ai-mood-input" placeholder="Ej. ¿Qué platino puedo sacar rápido sin trofeos online?" class="pd-input flex-1">
            <button type="submit" id="ai-mood-btn" class="px-5 py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Consultar IA</button>
          </form>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="PlatDex.quickAiMood('¿Qué platino puedo conseguir más rápido este mes?')" class="text-[11px] px-3 py-1 rounded-full bg-[#101A2B] hover:bg-[#1E3049] text-[#8DA4C3] hover:text-white border border-white/[0.08]">Platino más rápido</button>
            <button type="button" onclick="PlatDex.quickAiMood('Algo corto y relajado para desconectarme')" class="text-[11px] px-3 py-1 rounded-full bg-[#101A2B] hover:bg-[#1E3049] text-[#8DA4C3] hover:text-white border border-white/[0.08]">Corto y relajado</button>
            <button type="button" onclick="PlatDex.quickAiMood('Un reto difícil con gran combate')" class="text-[11px] px-3 py-1 rounded-full bg-[#101A2B] hover:bg-[#1E3049] text-[#8DA4C3] hover:text-white border border-white/[0.08]">Reto exigente</button>
          </div>
          <div id="ai-output-box" class="hidden space-y-3 pt-2"></div>
        ` : toolsUI.aiMode === 'buy' ? `
          <form onsubmit="PlatDex.runAiBuy(event)" class="flex flex-col sm:flex-row gap-2.5">
            <input type="text" id="ai-buy-title" required placeholder="Nombre del juego en oferta..." class="pd-input flex-1">
            <input type="text" id="ai-buy-price" placeholder="Precio (opcional)" class="pd-input sm:w-44">
            <button type="submit" id="ai-buy-btn" class="px-5 py-2.5 rounded-xl bg-[#E7B957] text-[#080D18] text-xs font-extrabold">Evaluar compra</button>
          </form>
          <div id="ai-output-box" class="hidden pt-2"></div>
        ` : `
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p class="text-xs text-[#8DA4C3]">Gemini cruza tus últimos platinos con tu backlog actual y te propone 3 opciones listas para arrancar.</p>
            <button type="button" id="ai-next-btn" onclick="PlatDex.runAiNext()" class="px-5 py-2.5 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Elegir 3 juegos con IA</button>
          </div>
          <div id="ai-output-box" class="hidden grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2"></div>
        `}
      </div>
    </div>
  `;
}

export function renderPlanner() {
  const gamesSorted = state.games.slice().sort((a, b) => a.title.localeCompare(b.title));
  const rouletteGame = toolsUI.rouletteResultId ? getGameById(toolsUI.rouletteResultId) : null;
  const gA = toolsUI.compareA ? getGameById(toolsUI.compareA) : null;
  const gB = toolsUI.compareB ? getGameById(toolsUI.compareB) : null;
  const gEval = toolsUI.evalGameId ? getGameById(toolsUI.evalGameId) : null;
  const evalResult = gEval ? evaluatePlatinum(gEval) : null;

  const forgotten = state.games.filter((g) => (g.status === 'Pendiente' || g.status === 'En pausa') && Number(g.progress) > 0 && Number(g.progress) < 40).slice(0, 8);

  return `
    <div class="space-y-6">
      <div class="pd-subtabs no-scrollbar">
        <button type="button" onclick="PlatDex.navigate('backlog')" class="pd-subtab">Backlog inteligente</button>
        <button type="button" onclick="PlatDex.navigate('planner')" class="pd-subtab is-active">Planificador y Ruleta</button>
        <button type="button" onclick="PlatDex.navigate('goals')" class="pd-subtab">Objetivos (${state.goals.length})</button>
      </div>
      <div>
        <h1 class="text-2xl font-extrabold text-[#E8F1FF]">Planificador y utilidades</h1>
        <p class="text-xs text-[#8DA4C3] mt-0.5">Ruleta gaming, evaluador de platinos, comparador cara a cara y detector de juegos olvidados</p>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <!-- Ruleta Gaming -->
        <div class="pd-card p-5 space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div>
              <p class="text-[10px] font-bold uppercase text-[#4BA8FF]">Decisión aleatoria</p>
              <h2 class="text-base font-bold text-[#E8F1FF]">Ruleta Gaming</h2>
            </div>
            <select onchange="PlatDex.setRouletteFilter(this.value)" class="pd-input text-xs">
              <option value="pending" ${toolsUI.rouletteFilter === 'pending' ? 'selected' : ''}>Solo pendientes</option>
              <option value="short" ${toolsUI.rouletteFilter === 'short' ? 'selected' : ''}>Cortos (≤15h)</option>
              <option value="ps5" ${toolsUI.rouletteFilter === 'ps5' ? 'selected' : ''}>Solo PS5</option>
              <option value="nintendo" ${toolsUI.rouletteFilter === 'nintendo' ? 'selected' : ''}>Solo Nintendo</option>
              <option value="easy" ${toolsUI.rouletteFilter === 'easy' ? 'selected' : ''}>Fáciles (Dif ≤4)</option>
            </select>
          </div>

          <button type="button" onclick="PlatDex.spinRoulette()" class="w-full py-3 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-extrabold transition shadow-lg shadow-[#0070D1]/25">🎲 Girar Ruleta</button>

          ${rouletteGame ? `
            <div onclick="PlatDex.openGame('${esc(rouletteGame.id)}')" class="p-3.5 rounded-xl bg-[#101A2B] border border-[#4BA8FF]/40 flex items-center gap-3.5 cursor-pointer hover:bg-[#1E3049] transition">
              <div class="w-12 aspect-[2/3] rounded-lg overflow-hidden shrink-0">${renderCover(rouletteGame, 'w-full h-full')}</div>
              <div class="min-w-0">
                <p class="text-[10px] font-bold text-[#39C98A] uppercase">¡Elegido por la ruleta!</p>
                <h4 class="text-sm font-bold text-[#E8F1FF] truncate">${esc(rouletteGame.title)}</h4>
                <p class="text-xs font-mono text-[#8DA4C3]">${esc(rouletteGame.platform)} · ${rouletteGame.duration || 0}h · Dif. ${rouletteGame.difficulty || '-'}/10</p>
              </div>
            </div>
          ` : ''}
        </div>

        <!-- Evaluador de Platinos -->
        <div class="pd-card p-5 space-y-4">
          <div>
            <p class="text-[10px] font-bold uppercase text-[#E7B957]">Análisis de viabilidad</p>
            <h2 class="text-base font-bold text-[#E8F1FF]">Evaluador de Platinos</h2>
          </div>
          <select onchange="PlatDex.setEvalGame(this.value)" class="pd-input w-full">
            <option value="">Elige un juego para evaluar su platino...</option>
            ${gamesSorted.map((g) => `<option value="${esc(g.id)}" ${String(toolsUI.evalGameId) === String(g.id) ? 'selected' : ''}>${esc(g.title)} (${esc(g.platform)})</option>`).join('')}
          </select>
          ${evalResult ? `
            <div class="p-4 rounded-xl bg-[#101A2B] border border-white/[0.08] space-y-2">
              <span class="inline-block px-3 py-1 rounded-full text-xs font-bold border ${evalResult.tone}">${evalResult.label}</span>
              <ul class="text-xs text-[#8DA4C3] list-disc pl-4 space-y-1">
                ${evalResult.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}
              </ul>
            </div>
          ` : ''}
        </div>
      </div>

      <!-- Comparador de videojuegos -->
      <div class="pd-card p-5 space-y-4">
        <h2 class="text-base font-bold text-[#E8F1FF]">Comparador de videojuegos</h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select onchange="PlatDex.setCompareGame('A', this.value)" class="pd-input">
            <option value="">Juego A...</option>
            ${gamesSorted.map((g) => `<option value="${esc(g.id)}" ${String(toolsUI.compareA) === String(g.id) ? 'selected' : ''}>${esc(g.title)} (${esc(g.platform)})</option>`).join('')}
          </select>
          <select onchange="PlatDex.setCompareGame('B', this.value)" class="pd-input">
            <option value="">Juego B...</option>
            ${gamesSorted.map((g) => `<option value="${esc(g.id)}" ${String(toolsUI.compareB) === String(g.id) ? 'selected' : ''}>${esc(g.title)} (${esc(g.platform)})</option>`).join('')}
          </select>
        </div>

        ${gA && gB ? `
          <div class="overflow-x-auto">
            <table class="w-full text-xs text-left border-collapse">
              <thead>
                <tr class="border-b border-white/10 text-[#8DA4C3]">
                  <th class="py-2 pr-3">Criterio</th>
                  <th class="py-2 px-3 text-[#E8F1FF]">${esc(gA.title)}</th>
                  <th class="py-2 pl-3 text-[#E8F1FF]">${esc(gB.title)}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/[0.06] font-mono">
                <tr><td class="py-2.5 text-[#8DA4C3]">Plataforma</td><td class="px-3">${esc(gA.platform)}</td><td class="pl-3">${esc(gB.platform)}</td></tr>
                <tr><td class="py-2.5 text-[#8DA4C3]">Duración</td><td class="px-3">${gA.duration || 0}h</td><td class="pl-3">${gB.duration || 0}h</td></tr>
                <tr><td class="py-2.5 text-[#8DA4C3]">Dificultad</td><td class="px-3">${gA.difficulty || '-'}/10</td><td class="pl-3">${gB.difficulty || '-'}/10</td></tr>
                <tr><td class="py-2.5 text-[#8DA4C3]">Progreso</td><td class="px-3">${gA.progress || 0}%</td><td class="pl-3">${gB.progress || 0}%</td></tr>
                <tr><td class="py-2.5 text-[#8DA4C3]">Calificación</td><td class="px-3">${getGameMeta(gA.id).rating || '-'}</td><td class="pl-3">${getGameMeta(gB.id).rating || '-'}</td></tr>
                <tr><td class="py-2.5 text-[#8DA4C3]">Evaluación Platino</td><td class="px-3 text-[#4BA8FF]">${evaluatePlatinum(gA).label}</td><td class="pl-3 text-[#4BA8FF]">${evaluatePlatinum(gB).label}</td></tr>
              </tbody>
            </table>
          </div>
        ` : `<p class="text-xs text-[#8DA4C3]">Selecciona dos juegos arriba para compararlos lado a lado.</p>`}
      </div>

      <!-- Detector de juegos olvidados -->
      <div class="pd-card p-5 space-y-3">
        <h2 class="text-base font-bold text-[#E8F1FF]">Detector de juegos olvidados (Empezados &lt; 40%)</h2>
        ${forgotten.length ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            ${forgotten.map((g) => `
              <div onclick="PlatDex.openGame('${esc(g.id)}')" class="p-3 rounded-xl bg-[#101A2B] hover:bg-[#1E3049] border border-white/[0.06] flex items-center gap-3 cursor-pointer transition">
                <div class="w-10 aspect-[2/3] rounded overflow-hidden shrink-0">${renderCover(g, 'w-full h-full')}</div>
                <div class="min-w-0">
                  <p class="text-xs font-bold text-[#E8F1FF] truncate">${esc(g.title)}</p>
                  <p class="text-[10px] font-mono text-[#E7B957] mt-0.5">${g.progress}% · ${g.duration || 0}h</p>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<p class="text-xs text-[#8DA4C3]">No tienes juegos olvidados a medias en este momento.</p>`}
      </div>
    </div>
  `;
}

export function renderSettings() {
  const cm = state.cloudMeta || {};
  const lastSyncStr = cm.lastSyncedAt
    ? new Date(cm.lastSyncedAt).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })
    : 'Aún sin sincronizar';
  const statusLabels = {
    synced: { text: 'Al día con Google Drive', cls: 'text-[#39C98A] bg-[#39C98A]/15 border-[#39C98A]/35' },
    saving: { text: 'Subiendo cambios...', cls: 'text-[#4BA8FF] bg-[#0070D1]/20 border-[#4BA8FF]/35' },
    syncing: { text: 'Descargando de Drive...', cls: 'text-[#4BA8FF] bg-[#0070D1]/20 border-[#4BA8FF]/35' },
    offline: { text: 'Sin conexión', cls: 'text-[#E7B957] bg-[#E7B957]/15 border-[#E7B957]/35' },
    error: { text: 'Error al sincronizar', cls: 'text-[#E45C67] bg-[#E45C67]/15 border-[#E45C67]/35' },
    idle: { text: 'Listo para sincronizar', cls: 'text-[#8DA4C3] bg-white/5 border-white/10' }
  };
  const stInfo = statusLabels[cm.status] || statusLabels.idle;
  const guidesCnt = Object.keys(state.guidesByGame || {}).length;
  const checklistsCnt = Object.keys(state.checklistsByGame || {}).length;
  const miniGuidesCnt = Object.values(state.trophyGuidesByGame || {}).reduce((acc, m) => acc + Object.keys(m || {}).length, 0);

  return `
    <div class="space-y-6 max-w-3xl">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-2xl font-extrabold text-[#E8F1FF]">Configuración y gestión de datos</h1>
          <p class="text-xs text-[#8DA4C3] mt-0.5">Personaliza tu perfil, sincroniza PC ↔ iPhone con Google Drive y administra tus respaldos</p>
        </div>
        <span class="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold bg-[#0070D1]/20 text-[#4BA8FF] border border-[#4BA8FF]/30">PlatDex v${esc(APP_VERSION)}</span>
      </div>

      <form onsubmit="PlatDex.saveProfileSettings(event)" class="pd-card p-5 space-y-4">
        <h2 class="text-sm font-bold text-[#E8F1FF]">Perfil del jugador</h2>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label class="text-[11px] text-[#8DA4C3] block mb-1">Nombre / Gamertag</label>
            <input type="text" id="set-name" value="${esc(state.profile.name || '')}" class="pd-input w-full">
          </div>
          <div>
            <label class="text-[11px] text-[#8DA4C3] block mb-1">Horas semanales para jugar</label>
            <input type="number" id="set-hours" value="${state.profile.weeklyHours || 10}" class="pd-input w-full font-mono">
          </div>
        </div>
        <div>
          <label class="text-[11px] text-[#8DA4C3] block mb-1">URL de avatar personalizado (opcional)</label>
          <input type="url" id="set-avatar" value="${esc(state.profile.avatar || '')}" placeholder="https://..." class="pd-input w-full">
        </div>
        <div class="text-right">
          <button type="submit" class="px-5 py-2 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Guardar perfil</button>
        </div>
      </form>

      <!-- Google Drive Cloud Sync (PC <-> iPhone) -->
      <div class="pd-card p-5 space-y-4 border-[#4BA8FF]/25">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-[10px] font-bold uppercase tracking-wider text-[#4BA8FF]">Sincronización PC ↔ iPhone</p>
            <h2 class="text-sm font-bold text-[#E8F1FF] mt-0.5">Nube en Google Drive (PlatDex_CloudState.json)</h2>
          </div>
          <span class="px-2.5 py-1 rounded-full text-[11px] font-bold border ${stInfo.cls}">${stInfo.text}</span>
        </div>

        <p class="text-xs text-[#8DA4C3] leading-relaxed">
          Tus guías de platino IA, contadores de coleccionables, mini-guías por trofeo, Gaming Journal, Objetivos, Sagas y Wishlist se sincronizan automáticamente con tu Google Drive para que tengas exactamente el mismo avance en PC y iPhone.
        </p>

        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
          <div class="rounded-xl bg-[#101A2B] border border-white/[0.06] p-2.5">
            <p class="text-[10px] text-[#8DA4C3] uppercase">Guías IA</p>
            <p class="text-sm font-mono font-bold text-[#E8F1FF] mt-0.5">${guidesCnt}</p>
          </div>
          <div class="rounded-xl bg-[#101A2B] border border-white/[0.06] p-2.5">
            <p class="text-[10px] text-[#8DA4C3] uppercase">Checklists</p>
            <p class="text-sm font-mono font-bold text-[#E8F1FF] mt-0.5">${checklistsCnt}</p>
          </div>
          <div class="rounded-xl bg-[#101A2B] border border-white/[0.06] p-2.5">
            <p class="text-[10px] text-[#8DA4C3] uppercase">Mini-guías</p>
            <p class="text-sm font-mono font-bold text-[#E8F1FF] mt-0.5">${miniGuidesCnt}</p>
          </div>
          <div class="rounded-xl bg-[#101A2B] border border-white/[0.06] p-2.5">
            <p class="text-[10px] text-[#8DA4C3] uppercase">Sesiones</p>
            <p class="text-sm font-mono font-bold text-[#E8F1FF] mt-0.5">${(state.journal || []).length}</p>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#8DA4C3]">
          <span>Última sincronización: <b class="text-[#E8F1FF]">${esc(lastSyncStr)}</b></span>
          ${cm.error ? `<span class="text-[#E45C67]">${esc(cm.error)}</span>` : ''}
        </div>

        <div class="flex flex-wrap gap-2.5 pt-1">
          <button type="button" onclick="PlatDex.syncCloudNow()" class="px-4 py-2 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">☁ Subir cambios a Drive</button>
          <button type="button" onclick="PlatDex.pullCloudNow()" class="px-4 py-2 rounded-xl bg-[#1E3049] hover:bg-[#263C5B] text-[#4BA8FF] text-xs font-bold border border-[#4BA8FF]/30 transition">⬇ Traer versión de Drive</button>
        </div>
      </div>

      <div class="pd-card p-5 space-y-4">
        <h2 class="text-sm font-bold text-[#E8F1FF]">Respaldos locales e importación (JSON)</h2>
        <p class="text-xs text-[#8DA4C3]">Descarga una copia manual completa en archivo JSON o restaura un respaldo anterior.</p>
        <div class="flex flex-wrap gap-3">
          <button type="button" onclick="PlatDex.exportBackup()" class="px-4 py-2.5 rounded-xl bg-[#39C98A]/15 hover:bg-[#39C98A] text-[#39C98A] hover:text-[#080D18] text-xs font-bold border border-[#39C98A]/35 transition">⬇ Exportar respaldo JSON</button>
          <label class="px-4 py-2.5 rounded-xl bg-[#1E3049] hover:bg-[#0070D1] text-[#E8F1FF] text-xs font-bold border border-white/10 cursor-pointer transition">
            ⬆ Importar respaldo JSON
            <input type="file" accept=".json" onchange="PlatDex.importBackup(event)" class="hidden">
          </label>
        </div>
      </div>
    </div>
  `;
}

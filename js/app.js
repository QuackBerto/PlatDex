import { PLATFORMS, STATUSES } from './config.js';
import { callApi } from './api.js';
import {
  state, loadState, saveState, exportBackupJson, importBackupJson,
  pushCloudStateNow, pullCloudStateIfNewer,
  getGameById, getGameMeta, setGameMeta, setGameGuide, setChecklistMeta,
  getTrophyGuide, normalizeTrophyKey, isNintendo, logActivity,
  getSessionElapsedMs, formatDurationClock
} from './store.js';
import {
  esc, renderSidebar, notify, openModal, closeModal, celebrate, cleanCoverUrl, renderCover
} from './ui.js';
import { renderDashboard } from './dashboard.js';
import { renderLibrary, updateLibraryResultsOnly } from './library.js';
import { renderGameDetail, guideUIState } from './gameDetail.js';
import {
  trophyUIState, syncGameTrophiesFromPsn, enrichGameTrophiesWithAI, generateTrophyListWithAI,
  fetchTrophyGuideWithAI, toggleTrophyGuidePanel, updateTrophyListOnly, updateTrophyRoomListOnly,
  recalculateGameProgressFromTrophies, renderTrophyRoom, onHallScroll, focusHallCard, stepHall
} from './trophies.js';
import { backlogUI, renderBacklog, renderGoals } from './backlog.js';
import { renderWishlist, renderPhysical, renderJournal, renderCollections } from './collections.js';
import { renderStats, mountStatsCharts, destroyCharts, rankingsUI, renderRankings, renderWrapped } from './stats.js';
import { toolsUI, renderAiCopilot, renderPlanner, renderSettings } from './tools.js';

let coversRunning = false;
let sessionTickerId = null;

function ensureSessionTicker() {
  if (state.activeSession && state.activeSession.running) {
    if (!sessionTickerId) {
      sessionTickerId = setInterval(() => {
        if (!state.activeSession || !state.activeSession.running) {
          clearInterval(sessionTickerId);
          sessionTickerId = null;
          return;
        }
        const formatted = formatDurationClock(getSessionElapsedMs(state.activeSession));
        document.querySelectorAll('[data-session-clock]').forEach((el) => {
          el.textContent = formatted;
        });
      }, 1000);
    }
  } else if (sessionTickerId) {
    clearInterval(sessionTickerId);
    sessionTickerId = null;
  }
}

function renderCurrentView() {
  destroyCharts();
  renderSidebar();
  updateCoversButton();

  const root = document.getElementById('view-root');
  if (!root) return;

  let html = '';
  switch (state.currentView) {
    case 'dashboard': html = renderDashboard(); break;
    case 'library': html = renderLibrary(); break;
    case 'game-detail': html = renderGameDetail(); break;
    case 'backlog': html = renderBacklog(); break;
    case 'trophy-room': html = renderTrophyRoom(); break;
    case 'goals': html = renderGoals(); break;
    case 'wishlist': html = renderWishlist(); break;
    case 'physical': html = renderPhysical(); break;
    case 'journal': html = renderJournal(); break;
    case 'collections': html = renderCollections(); break;
    case 'stats': html = renderStats(); break;
    case 'rankings': html = renderRankings(); break;
    case 'wrapped': html = renderWrapped(); break;
    case 'ai': html = renderAiCopilot(); break;
    case 'planner': html = renderPlanner(); break;
    case 'settings': html = renderSettings(); break;
    default: html = renderDashboard();
  }

  root.innerHTML = html;
  ensureSessionTicker();
  if (state.currentView === 'stats') {
    requestAnimationFrame(() => mountStatsCharts());
  }
}

function updateCoversButton() {
  const missing = state.games.filter((g) => !cleanCoverUrl(g)).length;
  const btn = document.getElementById('btn-covers');
  const txt = document.getElementById('btn-covers-text');
  if (!btn || !txt) return;
  if (missing > 0) {
    btn.classList.remove('hidden');
    btn.classList.add('flex');
    if (!coversRunning) txt.innerText = `Carátulas (${missing})`;
  } else {
    btn.classList.add('hidden');
    btn.classList.remove('flex');
  }
}

function mergeAiChecklistPreservingProgress(existingList, incomingAiItems) {
  const prev = Array.isArray(existingList) ? existingList : [];
  const customOnly = prev.filter((it) => it.custom && !it.aiGenerated);
  const prevByKey = {};
  prev.forEach((it) => {
    const k = normalizeTrophyKey(it.text);
    if (k) prevByKey[k] = it;
  });

  const mergedAi = (Array.isArray(incomingAiItems) ? incomingAiItems : []).map((it) => {
    const target = Math.max(1, Number(it.targetCount) || 1);
    const old = prevByKey[normalizeTrophyKey(it.text)];
    let current = 0;
    if (old) {
      const oldCur = old.currentCount != null ? Number(old.currentCount) : (old.done ? target : 0);
      current = Math.max(0, Math.min(target, oldCur));
    }
    return {
      ...it,
      category: it.category || 'General',
      targetCount: target,
      currentCount: current,
      done: current >= target,
      aiGenerated: true
    };
  });

  return [...mergedAi, ...customOnly];
}

function mapTrophyCategoryToChecklist(cat, missable, online) {
  if (missable) return 'Perdibles';
  if (online) return 'Online / Coop';
  const c = String(cat || '').toLowerCase();
  if (c.includes('coleccion')) return 'Coleccionables';
  if (c.includes('jefe')) return 'Jefes';
  if (c.includes('historia')) return 'Historia';
  if (c.includes('secundar')) return 'Misiones secundarias';
  if (c.includes('combate') || c.includes('habilidad')) return 'Combate / Habilidades';
  if (c.includes('post') || c.includes('farm')) return 'Post-game / Farmeo';
  return 'General';
}

// Sincronización bidireccional Trofeo <-> Checklist
function syncLinkedChecklistFromTrophy(gameId, trophy) {
  const k = String(gameId);
  const chkList = state.checklistsByGame[k];
  if (!Array.isArray(chkList) || !trophy) return false;
  const tId = String(trophy.id);
  const tKey = normalizeTrophyKey(trophy.name);
  let changed = false;
  chkList.forEach((it) => {
    const matchById = it.linkedTrophyId && String(it.linkedTrophyId) === tId;
    const matchByName = tKey && normalizeTrophyKey(it.text) === tKey;
    if (matchById || matchByName) {
      const target = Math.max(1, Number(it.targetCount) || 1);
      it.done = Boolean(trophy.earned);
      it.targetCount = target;
      it.currentCount = trophy.earned ? target : 0;
      changed = true;
    }
  });
  return changed;
}

function syncLinkedTrophyFromChecklist(gameId, item) {
  const k = String(gameId);
  const tList = state.trophiesByGame[k];
  if (!Array.isArray(tList) || !item) return false;
  let targetTrophy = null;
  if (item.linkedTrophyId) {
    targetTrophy = tList.find((t) => String(t.id) === String(item.linkedTrophyId)) || null;
  }
  if (!targetTrophy) {
    const iKey = normalizeTrophyKey(item.text);
    if (iKey) targetTrophy = tList.find((t) => normalizeTrophyKey(t.name) === iKey) || null;
  }
  if (!targetTrophy) return false;
  const nextEarned = Boolean(item.done);
  if (Boolean(targetTrophy.earned) !== nextEarned) {
    targetTrophy.earned = nextEarned;
    targetTrophy.earnedDate = nextEarned ? new Date().toISOString() : '';
    recalculateGameProgressFromTrophies(gameId, true);
    return true;
  }
  return false;
}

// Public Controller attached to window.PlatDex
window.PlatDex = {
  navigate(view) {
    state.currentView = view;
    this.toggleMobileSidebar(false);
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  openActivePlayingGame() {
    if (state.activeSession && state.activeSession.gameId && getGameById(state.activeSession.gameId)) {
      this.openGame(state.activeSession.gameId, 'trophies');
      return;
    }
    const playing = state.games.find((g) => g.status === 'Jugando');
    if (playing) {
      this.openGame(playing.id, 'trophies');
      return;
    }
    if (state.activeGameId && getGameById(state.activeGameId)) {
      this.openGame(state.activeGameId, state.activeGameTab || 'trophies');
      return;
    }
    const started = state.games.find((g) => Number(g.progress) > 0 && Number(g.progress) < 100);
    if (started) {
      this.openGame(started.id, 'trophies');
      return;
    }
    this.navigate('library');
  },

  toggleSidebarCollapse() {
    state.sidebarCollapsed = !state.sidebarCollapsed;
    const sb = document.getElementById('sidebar');
    if (sb) sb.classList.toggle('is-collapsed', state.sidebarCollapsed);
  },

  toggleMobileSidebar(open) {
    const sb = document.getElementById('sidebar');
    const bd = document.getElementById('sidebar-backdrop');
    if (!sb || !bd) return;
    if (open) {
      sb.classList.remove('-translate-x-full');
      bd.classList.remove('hidden');
    } else {
      sb.classList.add('-translate-x-full');
      bd.classList.add('hidden');
    }
  },

  onGlobalSearch(q) {
    const box = document.getElementById('global-search-results');
    if (!box) return;
    const term = String(q || '').trim().toLowerCase();
    if (!term) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    const hits = state.games.filter((g) => String(g.title).toLowerCase().includes(term)).slice(0, 8);
    if (!hits.length) {
      box.innerHTML = '<p class="p-3 text-xs text-[#8DA4C3]">Sin resultados.</p>';
    } else {
      box.innerHTML = hits.map((g) => `
        <button type="button" onclick="PlatDex.openGame('${esc(g.id)}');document.getElementById('global-search-results').classList.add('hidden');" class="w-full px-3.5 py-2.5 hover:bg-[#17263C] flex items-center gap-3 text-left transition border-b border-white/[0.05] last:border-0">
          <div class="w-8 aspect-[2/3] rounded overflow-hidden shrink-0">${renderCover(g, 'w-full h-full')}</div>
          <div class="min-w-0 flex-1">
            <p class="text-xs font-bold text-[#E8F1FF] truncate">${esc(g.title)}</p>
            <p class="text-[10px] font-mono text-[#8DA4C3]">${esc(g.platform)} · ${esc(g.status)} · ${g.progress || 0}%</p>
          </div>
        </button>
      `).join('');
    }
    box.classList.remove('hidden');
  },

  // Library actions (zero-flicker search)
  openLibraryWithStatus(st) {
    state.libraryFilters.status = st;
    state.libraryFilters.limit = 40;
    this.navigate('library');
  },
  setLibFilter(key, val) {
    state.libraryFilters[key] = val;
    if (key !== 'limit' && key !== 'viewMode') state.libraryFilters.limit = 40;
    if (key === 'search') {
      if (!updateLibraryResultsOnly()) renderCurrentView();
      return;
    }
    renderCurrentView();
  },
  clearLibrarySearch() {
    state.libraryFilters.search = '';
    state.libraryFilters.limit = 40;
    const inp = document.getElementById('library-search-input');
    if (inp) { inp.value = ''; inp.focus(); }
    if (!updateLibraryResultsOnly()) renderCurrentView();
  },
  resetLibFilters() {
    state.libraryFilters = { search: '', platform: 'all', status: 'all', genre: 'all', difficulty: 'all', duration: 'all', progress: 'all', sort: 'default', viewMode: state.libraryFilters.viewMode, limit: 40 };
    renderCurrentView();
  },
  loadMoreLibrary() {
    state.libraryFilters.limit += 40;
    if (!updateLibraryResultsOnly()) renderCurrentView();
  },

  // Game Detail actions
  openGame(id, tab = 'summary') {
    state.activeGameId = String(id);
    state.activeGameTab = tab;
    trophyUIState.aiStrategyHtml = '';
    trophyUIState.expandedGuides = {};
    trophyUIState.search = '';
    guideUIState.checklistFilter = 'all';
    this.navigate('game-detail');
  },
  setGameTab(tab) {
    state.activeGameTab = tab;
    renderCurrentView();
  },
  focusTrophySearch(query) {
    trophyUIState.search = String(query || '').trim();
    trophyUIState.filter = 'all';
    state.activeGameTab = 'trophies';
    renderCurrentView();
  },
  toggleFavorite(id) {
    const m = getGameMeta(id);
    setGameMeta(id, { favorite: !m.favorite });
    renderCurrentView();
  },
  quickChangeStatus(id, st) {
    const g = getGameById(id);
    if (!g) return;
    const prev = g.status;
    g.status = st;
    if (st === 'Platinado' || st === '100% Completado') {
      g.progress = 100;
      if (!g.completedDate) g.completedDate = new Date().toISOString();
      if (prev !== st) {
        celebrate(isNintendo(g));
        logActivity('plat', `¡${st} en ${g.title}!`, g.id);
      }
    } else {
      logActivity('status', `${g.title} cambiado a ${st}`, g.id);
    }
    saveState();
    renderCurrentView();
    notify(`Estado actualizado: ${st}`, 'success');
    callApi('updateGameField', [g.id, { status: g.status, progress: g.progress }]).catch((err) => notify(err.message, 'error'));
  },
  updateGameProgress(id, val) {
    const g = getGameById(id);
    if (!g) return;
    g.progress = Number(val) || 0;
    saveState();
    logActivity('status', `Progreso de ${g.title} actualizado al ${g.progress}%`, g.id);
    notify('Progreso guardado', 'success');
    callApi('updateGameField', [g.id, { progress: g.progress }]).catch((err) => notify(err.message, 'error'));
  },
  saveGameDetails(e, id) {
    e.preventDefault();
    const g = getGameById(id);
    if (!g) return;
    g.duration = Number(document.getElementById('ed-duration').value) || 0;
    g.difficulty = Number(document.getElementById('ed-difficulty').value) || 5;
    g.alerts = document.getElementById('ed-alerts').value.trim();
    g.cover = document.getElementById('ed-cover').value.trim();

    setGameMeta(id, {
      hoursPlayed: Number(document.getElementById('ed-hoursPlayed').value) || 0,
      rating: document.getElementById('ed-rating').value ? Number(document.getElementById('ed-rating').value) : '',
      genre: document.getElementById('ed-genre').value.trim(),
      developer: document.getElementById('ed-developer').value.trim(),
      releaseDate: document.getElementById('ed-releaseDate').value.trim(),
      saga: document.getElementById('ed-saga').value.trim(),
      format: document.getElementById('ed-format').value
    });

    saveState();
    renderCurrentView();
    notify('Ficha actualizada', 'success');
    callApi('updateGameField', [g.id, { duration: g.duration, difficulty: g.difficulty, alerts: g.alerts, cover: g.cover }]).catch((err) => notify(err.message, 'error'));
  },
  saveGameNotes(id) {
    const g = getGameById(id);
    if (!g) return;
    const text = document.getElementById('game-notes-area').value;
    g.notes = text;
    setGameMeta(id, { personalNotes: text });
    saveState();
    notify('Notas guardadas', 'success');
    callApi('updateGameField', [g.id, { notes: text }]).catch(() => {});
  },
  async reanalyzeGame(id) {
    const g = getGameById(id);
    if (!g) return;
    notify('Consultando IA y buscando portada...');
    try {
      const ai = await callApi('reanalizarJuegoIA', [g.id, g.title, g.platform]);
      g.duration = ai.duration;
      g.difficulty = ai.difficulty;
      g.worthIt = ai.worthIt;
      g.alerts = ai.alerts;
      if (ai.cover) g.cover = ai.cover;
      saveState({ skipCloud: true });
      renderCurrentView();
      notify('Datos y portada actualizados', 'success');
    } catch (err) {
      notify(err.message || 'Error con Gemini AI', 'error');
    }
  },
  deleteGame(id) {
    if (!confirm('¿Eliminar este juego de tu biblioteca?')) return;
    state.games = state.games.filter((x) => String(x.id) !== String(id));
    saveState({ skipCloud: true });
    this.navigate('library');
    notify('Juego eliminado');
    callApi('deleteGame', [id]).catch((err) => notify(err.message, 'error'));
  },

  // Live Session Timer actions
  startSessionTimer(gameId) {
    const g = getGameById(gameId);
    if (!g) return;
    if (state.activeSession && String(state.activeSession.gameId) !== String(g.id)) {
      if (!confirm(`Tienes una sesión abierta en "${state.activeSession.gameTitle}". ¿Descartarla e iniciar una nueva en "${g.title}"?`)) {
        return;
      }
    }
    state.activeSession = {
      gameId: String(g.id),
      gameTitle: g.title,
      startedAt: Date.now(),
      accumulatedMs: 0,
      running: true
    };
    saveState({ skipCloud: true });
    renderCurrentView();
    notify(`Cronómetro iniciado en ${g.title}`, 'success');
  },
  toggleSessionTimer() {
    const s = state.activeSession;
    if (!s) return;
    if (s.running) {
      s.accumulatedMs = getSessionElapsedMs(s);
      s.startedAt = 0;
      s.running = false;
    } else {
      s.startedAt = Date.now();
      s.running = true;
    }
    saveState({ skipCloud: true });
    renderCurrentView();
  },
  discardSessionTimer() {
    if (!state.activeSession) return;
    if (!confirm('¿Descartar el tiempo de esta sesión sin guardarla en el Diario?')) return;
    state.activeSession = null;
    saveState({ skipCloud: true });
    renderCurrentView();
    notify('Sesión descartada');
  },
  openFinishSessionModal() {
    const s = state.activeSession;
    if (!s) return;
    if (s.running) {
      s.accumulatedMs = getSessionElapsedMs(s);
      s.startedAt = 0;
      s.running = false;
      saveState({ skipCloud: true });
      ensureSessionTicker();
    }
    const elapsedMs = getSessionElapsedMs(s);
    const hrs = Math.max(0.1, Math.round((elapsedMs / 3600000) * 10) / 10);
    const clockText = formatDurationClock(elapsedMs);
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <div>
            <p class="text-[10px] font-bold uppercase tracking-wider text-[#39C98A]">Finalizar sesión</p>
            <h3 class="text-base font-bold text-[#E8F1FF]">${esc(s.gameTitle)}</h3>
          </div>
          <button type="button" onclick="PlatDex.closeModal()" class="text-[#8DA4C3] hover:text-white">✕</button>
        </div>
        <div class="rounded-xl bg-[#0B1220] border border-white/[0.08] px-4 py-3 flex items-center justify-between">
          <span class="text-xs text-[#8DA4C3]">Tiempo cronometrado</span>
          <span class="font-mono text-lg font-extrabold text-[#4BA8FF]">${clockText}</span>
        </div>
        <form onsubmit="PlatDex.submitFinishedSession(event)" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Horas a registrar</label>
              <input type="number" step="0.1" min="0.1" id="fs-hours" value="${hrs}" required class="pd-input w-full font-mono">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Trofeos / hitos ganados</label>
              <input type="number" min="0" id="fs-trophies" value="0" class="pd-input w-full font-mono">
            </div>
          </div>
          <div>
            <label class="text-[11px] text-[#8DA4C3] block mb-1">Resumen de tu avance</label>
            <textarea id="fs-summary" rows="3" required placeholder="Ej. Vencí al jefe de zona, junté 6 coleccionables y dejé guardado antes del punto de no retorno..." class="pd-input w-full"></textarea>
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-[#39C98A] hover:bg-[#39C98A]/90 text-[#080D18] text-xs font-extrabold transition">Guardar en Gaming Journal</button>
        </form>
      </div>
    `);
  },
  submitFinishedSession(e) {
    e.preventDefault();
    const s = state.activeSession;
    if (!s) { closeModal(); return; }
    const g = getGameById(s.gameId);
    const hrs = Math.max(0.1, Number(document.getElementById('fs-hours').value) || 0.1);
    const tEarned = Math.max(0, Number(document.getElementById('fs-trophies').value) || 0);
    const summary = document.getElementById('fs-summary').value.trim();

    state.journal.unshift({
      id: 'j_' + Date.now(),
      gameId: s.gameId,
      gameTitle: g ? g.title : s.gameTitle,
      date: new Date().toISOString().slice(0, 10),
      hours: hrs,
      trophiesEarned: tEarned,
      summary
    });
    if (g) {
      const m = getGameMeta(g.id);
      const nextHrs = Math.round(((Number(m.hoursPlayed) || 0) + hrs) * 10) / 10;
      setGameMeta(g.id, { hoursPlayed: nextHrs });
    }
    state.activeSession = null;
    logActivity('journal', `Sesión de ${hrs}h en ${g ? g.title : s.gameTitle}`, s.gameId);
    saveState();
    closeModal();
    renderCurrentView();
    notify(`Sesión de ${hrs}h guardada en tu Diario`, 'success');
  },

  // Trophies actions (zero-flicker search + bidirectional checklist sync)
  setTrophyFilter(key, val) {
    trophyUIState[key] = val;
    if (key === 'search') {
      if (!updateTrophyListOnly()) renderCurrentView();
      return;
    }
    renderCurrentView();
  },
  clearTrophySearch() {
    trophyUIState.search = '';
    const inp = document.getElementById('trophy-search-input');
    if (inp) { inp.value = ''; inp.focus(); }
    if (!updateTrophyListOnly()) renderCurrentView();
  },
  clearTrophyAiBox() {
    trophyUIState.aiStrategyHtml = '';
    renderCurrentView();
  },
  syncGameTrophiesFromPsn(id) {
    syncGameTrophiesFromPsn(id, () => renderCurrentView());
  },
  enrichTrophiesAI(id) {
    enrichGameTrophiesWithAI(id, () => renderCurrentView());
  },
  generateTrophyListAI(id, force) {
    generateTrophyListWithAI(id, Boolean(force), () => renderCurrentView());
  },
  askTrophyGuide(gameId, trophyId, force) {
    fetchTrophyGuideWithAI(gameId, trophyId, Boolean(force), () => renderCurrentView());
  },
  toggleTrophyGuide(gameId, trophyId) {
    toggleTrophyGuidePanel(gameId, trophyId);
    renderCurrentView();
  },
  addTrophyToChecklist(gameId, trophyId) {
    const k = String(gameId);
    const tList = state.trophiesByGame[k] || [];
    const t = tList.find((x) => String(x.id) === String(trophyId));
    if (!t) return;

    if (!Array.isArray(state.checklistsByGame[k])) state.checklistsByGame[k] = [];
    const tKey = normalizeTrophyKey(t.name);
    const exists = state.checklistsByGame[k].some((it) =>
      (it.linkedTrophyId && String(it.linkedTrophyId) === String(t.id)) ||
      (tKey && normalizeTrophyKey(it.text) === tKey)
    );
    if (exists) {
      notify('Este trofeo ya está en tu Checklist');
      return;
    }

    const guide = getTrophyGuide(k, t);
    const sc = guide && guide.suggestedCounter && Number(guide.suggestedCounter.targetCount) > 1 ? guide.suggestedCounter : null;
    const targetCount = Math.max(1, Math.min(2000, Math.round(Number((sc && sc.targetCount) || t.targetCount) || 1)));
    const category = (sc && sc.category) || mapTrophyCategoryToChecklist(t.category, t.missable, t.online);

    state.checklistsByGame[k].unshift({
      id: 'chk_tr_' + Date.now(),
      category,
      text: t.name,
      detail: t.quickTip || t.detail || '',
      missable: Boolean(t.missable),
      targetCount,
      currentCount: t.earned ? targetCount : 0,
      done: Boolean(t.earned),
      linkedTrophyId: String(t.id),
      custom: true,
      aiGenerated: false
    });
    saveState();
    renderCurrentView();
    notify(`Añadido al Checklist${targetCount > 1 ? ` (0 / ${targetCount})` : ''}`, 'success');
  },
  addCounterFromGuideToChecklist(gameId, trophyId) {
    const k = String(gameId);
    const tList = state.trophiesByGame[k] || [];
    const t = tList.find((x) => String(x.id) === String(trophyId));
    if (!t) return;
    const guide = getTrophyGuide(k, t);
    const sc = guide && guide.suggestedCounter;
    if (!sc || Number(sc.targetCount) <= 1) return this.addTrophyToChecklist(gameId, trophyId);

    if (!Array.isArray(state.checklistsByGame[k])) state.checklistsByGame[k] = [];
    const labelKey = normalizeTrophyKey(sc.label);
    const exists = state.checklistsByGame[k].some((it) =>
      (labelKey && normalizeTrophyKey(it.text) === labelKey) ||
      (it.linkedTrophyId && String(it.linkedTrophyId) === String(t.id))
    );
    if (exists) {
      notify('Ese contador ya está en tu Checklist');
      return;
    }

    const targetCount = Math.max(2, Math.min(2000, Math.round(Number(sc.targetCount))));
    state.checklistsByGame[k].unshift({
      id: 'chk_cnt_' + Date.now(),
      category: sc.category || 'Coleccionables',
      text: sc.label || t.name,
      detail: `Trofeo: ${t.name}${guide.location ? ' · ' + guide.location : ''}`,
      missable: Boolean(guide.missable || t.missable),
      targetCount,
      currentCount: t.earned ? targetCount : 0,
      done: Boolean(t.earned),
      linkedTrophyId: String(t.id),
      custom: true,
      aiGenerated: false
    });
    saveState();
    renderCurrentView();
    notify(`Contador "${sc.label}" (0 / ${targetCount}) añadido al Checklist`, 'success');
  },
  toggleTrophy(gameId, trophyId) {
    const list = state.trophiesByGame[String(gameId)] || [];
    const t = list.find((x) => String(x.id) === String(trophyId));
    if (!t) return;
    t.earned = !t.earned;
    t.earnedDate = t.earned ? new Date().toISOString() : '';
    syncLinkedChecklistFromTrophy(gameId, t);
    recalculateGameProgressFromTrophies(gameId, true);
    renderCurrentView();
  },
  openAddManualTrophyModal(gameId) {
    const g = getGameById(gameId);
    const isSw = isNintendo(g);
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-[#E8F1FF]">${isSw ? 'Nuevo logro personalizado (Nintendo)' : 'Agregar trofeo manual'}</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-[#8DA4C3] hover:text-white">✕</button>
        </div>
        <form onsubmit="PlatDex.submitManualTrophy(event, '${esc(gameId)}')" class="space-y-3">
          <input type="text" id="mt-name" required placeholder="Nombre del trofeo o reto" class="pd-input w-full">
          <textarea id="mt-detail" rows="2" placeholder="Requisitos / descripción" class="pd-input w-full"></textarea>
          <div class="grid grid-cols-2 gap-3">
            <select id="mt-type" class="pd-input">
              ${isSw ? '<option value="custom">Reto personal</option>' : `
                <option value="bronze">Bronce</option>
                <option value="silver">Plata</option>
                <option value="gold">Oro</option>
                <option value="platinum">Platino</option>
              `}
            </select>
            <input type="text" id="mt-dlc" placeholder="Nombre DLC (dejar vacío si base)" class="pd-input">
          </div>
          <div class="flex flex-wrap gap-4 text-xs text-[#8DA4C3]">
            <label class="flex items-center gap-1.5"><input type="checkbox" id="mt-missable" class="accent-[#E7B957]"> Perdible</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" id="mt-online" class="accent-[#E45C67]"> Online</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" id="mt-hidden" class="accent-[#4BA8FF]"> Oculto</label>
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Guardar</button>
        </form>
      </div>
    `);
  },
  submitManualTrophy(e, gameId) {
    e.preventDefault();
    const k = String(gameId);
    if (!state.trophiesByGame[k]) state.trophiesByGame[k] = [];
    state.trophiesByGame[k].push({
      id: 'man_' + Date.now(),
      name: document.getElementById('mt-name').value.trim(),
      detail: document.getElementById('mt-detail').value.trim(),
      type: document.getElementById('mt-type').value,
      dlc: document.getElementById('mt-dlc').value.trim() || false,
      missable: document.getElementById('mt-missable').checked,
      online: document.getElementById('mt-online').checked,
      hidden: document.getElementById('mt-hidden').checked,
      earned: false,
      earnedDate: '',
      custom: true
    });
    recalculateGameProgressFromTrophies(gameId, true);
    closeModal();
    renderCurrentView();
    notify('Añadido a la lista', 'success');
  },
  deleteManualTrophy(gameId, trophyId) {
    const k = String(gameId);
    state.trophiesByGame[k] = (state.trophiesByGame[k] || []).filter((t) => String(t.id) !== String(trophyId));
    recalculateGameProgressFromTrophies(gameId, true);
    renderCurrentView();
  },
  async analyzeMissingTrophies(gameId) {
    const g = getGameById(gameId);
    const missing = (state.trophiesByGame[String(gameId)] || []).filter((t) => !t.earned);
    if (!g || !missing.length) return;
    notify('Analizando trofeos pendientes con Gemini...');
    try {
      const res = await callApi('analizarTrofeosFaltantesIA', [g.title, missing]);
      const qw = (res.quickWins || []).map((q) => `<li>${esc(q)}</li>`).join('');
      const ho = (res.hardOnes || []).map((h) => `<li>${esc(h)}</li>`).join('');
      trophyUIState.aiStrategyHtml = `
        <p class="font-semibold text-[#E8F1FF]">${esc(res.verdict || '')}</p>
        ${qw ? `<p class="text-[#39C98A] font-bold pt-1">Rápidos primero:</p><ul class="list-disc pl-4 text-[#8DA4C3]">${qw}</ul>` : ''}
        ${ho ? `<p class="text-[#E7B957] font-bold pt-1">Los más exigentes:</p><ul class="list-disc pl-4 text-[#8DA4C3]">${ho}</ul>` : ''}
      `;
      renderCurrentView();
    } catch (err) {
      notify(err.message || 'Error analizando trofeos', 'error');
    }
  },

  // Checklist & Roadmap (with collectible counters & bidirectional trophy sync)
  setChecklistFilter(cat) {
    guideUIState.checklistFilter = cat || 'all';
    renderCurrentView();
  },
  addChecklistItem(e, gameId) {
    e.preventDefault();
    const k = String(gameId);
    const textInput = document.getElementById('new-chk-text');
    const catInput = document.getElementById('new-chk-cat');
    const targetInput = document.getElementById('new-chk-target');
    const text = (textInput && textInput.value.trim()) || '';
    if (!text) return;

    const category = (catInput && catInput.value) || 'General';
    const targetCount = Math.max(1, Math.min(2000, Math.round(Number(targetInput && targetInput.value) || 1)));

    if (!Array.isArray(state.checklistsByGame[k])) state.checklistsByGame[k] = [];
    state.checklistsByGame[k].push({
      id: 'chk_' + Date.now(),
      category,
      text,
      detail: '',
      missable: category.toLowerCase().includes('perdible'),
      targetCount,
      currentCount: 0,
      done: false,
      custom: true,
      aiGenerated: false
    });
    saveState();
    renderCurrentView();
    notify('Añadido al checklist', 'success');
  },
  toggleChecklistItem(gameId, itemId) {
    const k = String(gameId);
    const list = state.checklistsByGame[k];
    if (!Array.isArray(list)) return;
    const it = list.find((x) => String(x.id) === String(itemId));
    if (!it) return;
    const target = Math.max(1, Number(it.targetCount) || 1);
    const nextDone = !it.done;
    it.done = nextDone;
    it.targetCount = target;
    it.currentCount = nextDone ? target : 0;
    const synced = syncLinkedTrophyFromChecklist(gameId, it);
    saveState();
    renderCurrentView();
    if (synced && nextDone) notify('Trofeo vinculado marcado como conseguido', 'success');
  },
  stepChecklistCounter(gameId, itemId, delta) {
    const k = String(gameId);
    const list = state.checklistsByGame[k];
    if (!Array.isArray(list)) return;
    const it = list.find((x) => String(x.id) === String(itemId));
    if (!it) return;
    const target = Math.max(1, Number(it.targetCount) || 1);
    const cur = it.currentCount != null ? Number(it.currentCount) : (it.done ? target : 0);
    const next = Math.max(0, Math.min(target, cur + Number(delta || 0)));
    it.targetCount = target;
    it.currentCount = next;
    it.done = next >= target;
    const synced = syncLinkedTrophyFromChecklist(gameId, it);
    saveState();
    renderCurrentView();
    if (synced && it.done) notify('Meta alcanzada: trofeo vinculado completado', 'success');
  },
  setChecklistCounterPrompt(gameId, itemId) {
    const k = String(gameId);
    const list = state.checklistsByGame[k];
    if (!Array.isArray(list)) return;
    const it = list.find((x) => String(x.id) === String(itemId));
    if (!it) return;
    const target = Math.max(1, Number(it.targetCount) || 1);
    const cur = it.currentCount != null ? Number(it.currentCount) : (it.done ? target : 0);
    const raw = prompt(`¿Cuántos llevas de "${it.text}"? (0 a ${target})`, String(cur));
    if (raw === null) return;
    const parsed = Math.round(Number(raw));
    if (isNaN(parsed)) return;
    it.targetCount = target;
    it.currentCount = Math.max(0, Math.min(target, parsed));
    it.done = it.currentCount >= target;
    const synced = syncLinkedTrophyFromChecklist(gameId, it);
    saveState();
    renderCurrentView();
    if (synced && it.done) notify('Meta alcanzada: trofeo vinculado completado', 'success');
  },
  deleteChecklistItem(gameId, itemId) {
    const k = String(gameId);
    if (!Array.isArray(state.checklistsByGame[k])) return;
    state.checklistsByGame[k] = state.checklistsByGame[k].filter((x) => String(x.id) !== String(itemId));
    saveState();
    renderCurrentView();
  },
  toggleRoadmapStep(gameId, stepId) {
    const k = String(gameId);
    if (!state.roadmapsByGame[k]) state.roadmapsByGame[k] = {};
    state.roadmapsByGame[k][stepId] = !state.roadmapsByGame[k][stepId];
    saveState();
    renderCurrentView();
  },
  toggleRoadmapSubtask(gameId, stepId, taskIdx) {
    const k = String(gameId);
    if (!state.roadmapsByGame[k]) state.roadmapsByGame[k] = {};
    const tkKey = `${stepId}_t_${taskIdx}`;
    state.roadmapsByGame[k][tkKey] = !state.roadmapsByGame[k][tkKey];
    saveState();
    renderCurrentView();
  },
  async generateFullGuide(gameId, force) {
    const g = getGameById(gameId);
    if (!g) return;
    const k = String(g.id);
    if (force && !confirm('¿Regenerar la guía y el checklist con IA? Se conservarán tus tareas manuales y contadores coincidentes.')) {
      return;
    }
    guideUIState.loadingGuideGameId = k;
    renderCurrentView();
    try {
      const res = await callApi('generarGuiaCompletaPlatinoIA', [g.id, g.title, g.platform, Boolean(force)]);
      const guideObj = {
        gameTitle: res.gameTitle || g.title,
        platform: res.platform || g.platform,
        isNintendo: Boolean(res.isNintendo),
        overview: res.overview || {},
        roadmap: Array.isArray(res.roadmap) ? res.roadmap : [],
        sources: Array.isArray(res.sources) ? res.sources : [],
        grounded: Boolean(res.grounded),
        generatedAt: res.generatedAt || new Date().toISOString()
      };
      setGameGuide(k, guideObj);
      g.briefing = guideObj.overview;

      if (Array.isArray(res.checklist) && res.checklist.length) {
        state.checklistsByGame[k] = mergeAiChecklistPreservingProgress(state.checklistsByGame[k], res.checklist);
        setChecklistMeta(k, {
          sources: guideObj.sources,
          grounded: guideObj.grounded,
          generatedAt: guideObj.generatedAt
        });
      }

      await saveState();
      notify('Guía real y checklist guardados (local + Drive)', 'success');
    } catch (err) {
      notify(err.message || 'Error generando guía completa', 'error');
    } finally {
      guideUIState.loadingGuideGameId = null;
      renderCurrentView();
    }
  },
  async generateChecklistAI(gameId, force) {
    const g = getGameById(gameId);
    if (!g) return;
    const k = String(g.id);
    if (force && !confirm('¿Regenerar el checklist con IA? Se conservarán tus tareas manuales y contadores coincidentes.')) {
      return;
    }
    guideUIState.loadingChecklistGameId = k;
    renderCurrentView();
    try {
      const res = await callApi('generarChecklistPlatinoIA', [g.title, g.platform]);
      const items = (res && Array.isArray(res.items)) ? res.items : [];
      if (!items.length) throw new Error('No se obtuvieron elementos para el checklist.');
      state.checklistsByGame[k] = mergeAiChecklistPreservingProgress(state.checklistsByGame[k], items);
      setChecklistMeta(k, {
        sources: res.sources || [],
        grounded: Boolean(res.grounded),
        generatedAt: res.generatedAt || new Date().toISOString()
      });
      await saveState();
      notify(`Checklist real guardado (${items.length} objetivos)`, 'success');
    } catch (err) {
      notify(err.message || 'Error generando checklist', 'error');
    } finally {
      guideUIState.loadingChecklistGameId = null;
      renderCurrentView();
    }
  },
  async generateBriefing(gameId, force) {
    const g = getGameById(gameId);
    if (!g) return;
    const btn = document.getElementById('btn-gen-guide');
    if (btn) { btn.disabled = true; btn.innerText = 'Generando...'; }
    try {
      const b = await callApi('generarBriefingPlatinoIA', [g.id, g.title, g.platform, Boolean(force)]);
      g.briefing = b;
      saveState({ skipCloud: true });
      renderCurrentView();
      notify('Guía de platino guardada', 'success');
    } catch (err) {
      if (btn) { btn.disabled = false; btn.innerText = 'Generar Briefing IA'; }
      notify(err.message || 'Error generando briefing', 'error');
    }
  },

  // Trophy Room (zero-flicker search)
  setTrophyRoomMode(mode) { state.trophyRoomMode = mode; renderCurrentView(); },
  setTrophyRoomFilter(k, v) {
    state.trophyRoomFilter[k] = v;
    if (k === 'search') {
      if (!updateTrophyRoomListOnly()) renderCurrentView();
      return;
    }
    renderCurrentView();
  },
  onHallScroll,
  focusHallCard,
  stepHall,
  async refreshCuratorPlaque() {
    notify('Redactando placa con Gemini...');
    try {
      const res = await callApi('generarPlacaCuradorIA', ['PS']);
      state.curatorPS = res;
      saveState({ skipCloud: true });
      renderCurrentView();
      notify('Placa actualizada', 'success');
    } catch (err) { notify(err.message, 'error'); }
  },

  // Backlog & Goals
  setBacklogTab(t) { backlogUI.tab = t; renderCurrentView(); },
  setWeeklyHours(v) { state.profile.weeklyHours = Math.max(1, Number(v) || 10); saveState(); renderCurrentView(); },
  openAddGoalModal() {
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-[#E8F1FF]">Nuevo objetivo personal</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-[#8DA4C3]">✕</button>
        </div>
        <form onsubmit="PlatDex.submitGoal(event)" class="space-y-3">
          <input type="text" id="gl-title" required placeholder="Ej. Conseguir 5 platinos este mes" class="pd-input w-full">
          <div class="grid grid-cols-2 gap-3">
            <input type="number" min="1" id="gl-target" required placeholder="Meta (ej. 5)" class="pd-input">
            <input type="text" id="gl-unit" placeholder="Unidad (platinos, juegos...)" class="pd-input">
          </div>
          <input type="text" id="gl-cat" placeholder="Categoría (Mensual, Anual, Saga...)" class="pd-input w-full">
          <button type="submit" class="w-full py-2.5 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Crear objetivo</button>
        </form>
      </div>
    `);
  },
  submitGoal(e) {
    e.preventDefault();
    state.goals.unshift({
      id: 'goal_' + Date.now(),
      title: document.getElementById('gl-title').value.trim(),
      target: Number(document.getElementById('gl-target').value) || 1,
      current: 0,
      unit: document.getElementById('gl-unit').value.trim() || 'juegos',
      category: document.getElementById('gl-cat').value.trim() || 'Personal',
      createdAt: new Date().toISOString()
    });
    saveState();
    closeModal();
    renderCurrentView();
    notify('Objetivo creado', 'success');
  },
  stepGoal(id, delta) {
    const g = state.goals.find((x) => x.id === id);
    if (!g) return;
    const wasDone = g.current >= g.target;
    g.current = Math.max(0, g.current + delta);
    if (!wasDone && g.current >= g.target) {
      celebrate(false);
      logActivity('goal', `¡Objetivo alcanzado: ${g.title}!`);
    }
    saveState();
    renderCurrentView();
  },
  deleteGoal(id) {
    state.goals = state.goals.filter((x) => x.id !== id);
    saveState();
    renderCurrentView();
  },

  // Wishlist, Physical, Journal, Collections
  openAddWishlistModal() {
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-[#E8F1FF]">Añadir a Wishlist</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-[#8DA4C3]">✕</button>
        </div>
        <form onsubmit="PlatDex.submitWishlist(event)" class="space-y-3">
          <input type="text" id="wl-title" required placeholder="Nombre del videojuego" class="pd-input w-full">
          <div class="grid grid-cols-2 gap-3">
            <select id="wl-platform" class="pd-input">${PLATFORMS.map((p) => `<option value="${p}">${p}</option>`).join('')}</select>
            <select id="wl-prio" class="pd-input"><option value="Alta">Prioridad Alta</option><option value="Media" selected>Prioridad Media</option><option value="Baja">Prioridad Baja</option></select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <input type="number" id="wl-cur" placeholder="Precio actual ($)" class="pd-input">
            <input type="number" id="wl-tgt" placeholder="Precio deseado ($)" class="pd-input">
          </div>
          <input type="text" id="wl-rel" placeholder="Fecha lanzamiento (opcional)" class="pd-input w-full">
          <button type="submit" class="w-full py-2.5 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Guardar en Wishlist</button>
        </form>
      </div>
    `);
  },
  submitWishlist(e) {
    e.preventDefault();
    state.wishlist.unshift({
      id: 'wl_' + Date.now(),
      title: document.getElementById('wl-title').value.trim(),
      platform: document.getElementById('wl-platform').value,
      priority: document.getElementById('wl-prio').value,
      currentPrice: Number(document.getElementById('wl-cur').value) || 0,
      targetPrice: Number(document.getElementById('wl-tgt').value) || 0,
      releaseDate: document.getElementById('wl-rel').value.trim(),
      purchased: false
    });
    saveState(); closeModal(); renderCurrentView(); notify('Añadido a Wishlist', 'success');
  },
  markWishlistBought(id) {
    const w = state.wishlist.find((x) => x.id === id);
    if (!w) return;
    w.purchased = true;
    w.boughtPrice = w.currentPrice || w.targetPrice || 0;
    w.boughtDate = new Date().toISOString();
    saveState(); renderCurrentView(); notify('Movido al historial de compras', 'success');
  },
  deleteWishlist(id) {
    state.wishlist = state.wishlist.filter((x) => x.id !== id);
    saveState(); renderCurrentView();
  },

  openAddPhysicalModal() {
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-[#E8F1FF]">Registrar juego físico</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-[#8DA4C3]">✕</button>
        </div>
        <form onsubmit="PlatDex.submitPhysical(event)" class="space-y-3">
          <input type="text" id="ph-title" required placeholder="Título del juego" class="pd-input w-full">
          <div class="grid grid-cols-2 gap-3">
            <select id="ph-platform" class="pd-input">${PLATFORMS.map((p) => `<option value="${p}">${p}</option>`).join('')}</select>
            <input type="text" id="ph-edition" placeholder="Edición (Estándar, Collector...)" class="pd-input">
          </div>
          <div class="grid grid-cols-2 gap-3">
            <input type="number" id="ph-price" placeholder="Precio pagado ($)" class="pd-input">
            <input type="number" id="ph-est" placeholder="Valor estimado ($)" class="pd-input">
          </div>
          <div class="grid grid-cols-2 gap-3">
            <input type="text" id="ph-cond" value="Excelente" placeholder="Estado del disco/cartucho" class="pd-input">
            <input type="text" id="ph-store" placeholder="Tienda (Liverpool, Amazon...)" class="pd-input">
          </div>
          <div class="flex gap-4 text-xs text-[#8DA4C3]">
            <label class="flex items-center gap-1.5"><input type="checkbox" id="ph-box" checked class="accent-[#39C98A]"> Con caja</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" id="ph-man" class="accent-[#39C98A]"> Con manual</label>
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Registrar</button>
        </form>
      </div>
    `);
  },
  submitPhysical(e) {
    e.preventDefault();
    state.physical.unshift({
      id: 'ph_' + Date.now(),
      title: document.getElementById('ph-title').value.trim(),
      platform: document.getElementById('ph-platform').value,
      edition: document.getElementById('ph-edition').value.trim() || 'Estándar',
      price: Number(document.getElementById('ph-price').value) || 0,
      estValue: Number(document.getElementById('ph-est').value) || 0,
      condition: document.getElementById('ph-cond').value.trim() || 'Excelente',
      store: document.getElementById('ph-store').value.trim(),
      hasBox: document.getElementById('ph-box').checked,
      hasManual: document.getElementById('ph-man').checked
    });
    saveState(); closeModal(); renderCurrentView(); notify('Añadido a colección física', 'success');
  },
  deletePhysical(id) {
    state.physical = state.physical.filter((x) => x.id !== id);
    saveState(); renderCurrentView();
  },

  addJournalEntry(e, gameId) {
    e.preventDefault();
    const g = getGameById(gameId);
    const hrs = Number(document.getElementById('gj-hours').value) || 0;
    const summary = document.getElementById('gj-summary').value.trim();
    const tEarned = Number(document.getElementById('gj-trophies').value) || 0;
    const date = document.getElementById('gj-date').value || new Date().toISOString();
    state.journal.unshift({ id: 'j_' + Date.now(), gameId, gameTitle: g ? g.title : 'Juego', date, hours: hrs, trophiesEarned: tEarned, summary });
    if (g && hrs > 0) {
      const m = getGameMeta(g.id);
      setGameMeta(g.id, { hoursPlayed: (Number(m.hoursPlayed) || 0) + hrs });
    }
    logActivity('journal', `Sesión de ${hrs}h en ${g ? g.title : 'Juego'}`, gameId);
    saveState(); renderCurrentView(); notify('Sesión guardada', 'success');
  },
  addGlobalJournalEntry(e) {
    e.preventDefault();
    const gameId = document.getElementById('glj-game').value;
    const g = getGameById(gameId);
    const hrs = Number(document.getElementById('glj-hours').value) || 0;
    const summary = document.getElementById('glj-summary').value.trim();
    const tEarned = Number(document.getElementById('glj-trophies').value) || 0;
    const date = document.getElementById('glj-date').value || new Date().toISOString();
    state.journal.unshift({ id: 'j_' + Date.now(), gameId, gameTitle: g ? g.title : 'Juego', date, hours: hrs, trophiesEarned: tEarned, summary });
    if (g && hrs > 0) {
      const m = getGameMeta(g.id);
      setGameMeta(g.id, { hoursPlayed: (Number(m.hoursPlayed) || 0) + hrs });
    }
    logActivity('journal', `Sesión de ${hrs}h en ${g ? g.title : 'Juego'}`, gameId);
    saveState(); renderCurrentView(); notify('Sesión guardada', 'success');
  },
  deleteJournalEntry(id) {
    state.journal = state.journal.filter((x) => x.id !== id);
    saveState(); renderCurrentView();
  },

  openAddCollectionModal() {
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-[#E8F1FF]">Nueva colección o saga</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-[#8DA4C3]">✕</button>
        </div>
        <form onsubmit="PlatDex.submitCollection(event)" class="space-y-3">
          <input type="text" id="col-name" required placeholder="Ej. Saga Soulsborne, Terror favorito..." class="pd-input w-full">
          <select id="col-type" class="pd-input w-full">
            <option value="Saga / Franquicia">Saga / Franquicia</option>
            <option value="Colección personalizada">Colección personalizada</option>
          </select>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Crear</button>
        </form>
      </div>
    `);
  },
  submitCollection(e) {
    e.preventDefault();
    state.collections.unshift({
      id: 'col_' + Date.now(),
      name: document.getElementById('col-name').value.trim(),
      type: document.getElementById('col-type').value,
      gameIds: []
    });
    saveState(); closeModal(); renderCurrentView(); notify('Colección creada', 'success');
  },
  openAddGameToCollectionModal(colId) {
    const gamesSorted = state.games.slice().sort((a, b) => a.title.localeCompare(b.title));
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-[#E8F1FF]">Añadir juego a colección</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-[#8DA4C3]">✕</button>
        </div>
        <form onsubmit="PlatDex.addGameToCollection(event, '${esc(colId)}')" class="space-y-3">
          <select id="col-game-sel" required class="pd-input w-full">
            ${gamesSorted.map((g) => `<option value="${esc(g.id)}">${esc(g.title)} (${esc(g.platform)})</option>`).join('')}
          </select>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Añadir</button>
        </form>
      </div>
    `);
  },
  addGameToCollection(e, colId) {
    e.preventDefault();
    const col = state.collections.find((c) => c.id === colId);
    const gid = document.getElementById('col-game-sel').value;
    if (col && gid && !col.gameIds.includes(gid)) col.gameIds.push(gid);
    saveState(); closeModal(); renderCurrentView();
  },
  deleteCollection(colId) {
    state.collections = state.collections.filter((c) => c.id !== colId);
    saveState(); renderCurrentView();
  },

  // Stats / Rankings / Tools
  setRankingCategory(cat) { rankingsUI.category = cat; renderCurrentView(); },
  setAiMode(m) { toolsUI.aiMode = m; renderCurrentView(); },
  setAiEco(eco) { toolsUI.aiEco = eco; renderCurrentView(); },
  quickAiMood(text) {
    const inp = document.getElementById('ai-mood-input');
    if (inp) inp.value = text;
    this.runAiMood();
  },
  async runAiMood(e) {
    if (e) e.preventDefault();
    const q = (document.getElementById('ai-mood-input')?.value || '').trim();
    if (!q) return;
    const btn = document.getElementById('ai-mood-btn');
    const box = document.getElementById('ai-output-box');
    if (btn) { btn.disabled = true; btn.innerText = 'Consultando...'; }
    try {
      const res = await callApi('buscarPorAntojoIA', [q, toolsUI.aiEco]);
      const matches = (res && res.matches) || [];
      box.innerHTML = (res.summary ? `<p class="text-xs font-semibold text-[#4BA8FF]">${esc(res.summary)}</p>` : '') +
        `<div class="grid grid-cols-1 md:grid-cols-3 gap-3">${matches.map((m) => {
          const g = getGameById(m.id);
          if (!g) return '';
          return `<div onclick="PlatDex.openGame('${esc(g.id)}')" class="p-3.5 rounded-xl bg-[#101A2B] hover:bg-[#1E3049] border border-white/10 flex items-center gap-3 cursor-pointer transition">
            <div class="w-11 aspect-[2/3] rounded overflow-hidden shrink-0">${renderCover(g, 'w-full h-full')}</div>
            <div class="min-w-0"><p class="text-xs font-bold text-[#E8F1FF] truncate">${esc(g.title)}</p><p class="text-[11px] text-[#8DA4C3] mt-0.5 line-clamp-2">${esc(m.reason)}</p></div>
          </div>`;
        }).join('')}</div>`;
      box.classList.remove('hidden');
    } catch (err) { notify(err.message, 'error'); }
    finally { if (btn) { btn.disabled = false; btn.innerText = 'Consultar IA'; } }
  },
  async runAiBuy(e) {
    e.preventDefault();
    const title = document.getElementById('ai-buy-title').value.trim();
    const price = document.getElementById('ai-buy-price').value.trim();
    const btn = document.getElementById('ai-buy-btn');
    const box = document.getElementById('ai-output-box');
    if (btn) { btn.disabled = true; btn.innerText = 'Evaluando...'; }
    try {
      const res = await callApi('evaluarCompraImpulsivaIA', [title, price]);
      box.innerHTML = `<div class="p-4 rounded-xl bg-[#101A2B] border border-[#E7B957]/35 space-y-2 text-xs">
        <p class="text-sm font-extrabold text-[#E7B957] uppercase">${esc(res.verdict || 'Veredicto')}</p>
        <p class="text-[#E8F1FF] leading-relaxed">${esc(res.summary || '')}</p>
      </div>`;
      box.classList.remove('hidden');
    } catch (err) { notify(err.message, 'error'); }
    finally { if (btn) { btn.disabled = false; btn.innerText = 'Evaluar compra'; } }
  },
  async runAiNext() {
    const btn = document.getElementById('ai-next-btn');
    const box = document.getElementById('ai-output-box');
    if (btn) { btn.disabled = true; btn.innerText = 'Analizando...'; }
    try {
      const picks = await callApi('recomendarProximoJuegoIA', [toolsUI.aiEco]);
      box.innerHTML = (picks || []).map((p) => {
        const g = getGameById(p.id);
        if (!g) return '';
        return `<div onclick="PlatDex.openGame('${esc(g.id)}')" class="p-3.5 rounded-xl bg-[#101A2B] hover:bg-[#1E3049] border border-white/10 flex items-center gap-3 cursor-pointer transition">
          <div class="w-11 aspect-[2/3] rounded overflow-hidden shrink-0">${renderCover(g, 'w-full h-full')}</div>
          <div class="min-w-0"><span class="text-[10px] font-bold text-[#4BA8FF] uppercase">${esc(p.tag)}</span><p class="text-xs font-bold text-[#E8F1FF] truncate">${esc(g.title)}</p><p class="text-[11px] text-[#8DA4C3] line-clamp-2">${esc(p.reason)}</p></div>
        </div>`;
      }).join('');
      box.classList.remove('hidden');
    } catch (err) { notify(err.message, 'error'); }
    finally { if (btn) { btn.disabled = false; btn.innerText = 'Elegir 3 juegos con IA'; } }
  },

  setRouletteFilter(f) { toolsUI.rouletteFilter = f; renderCurrentView(); },
  spinRoulette() {
    let pool = state.games.filter((g) => g.status === 'Pendiente' || g.status === 'En pausa');
    if (toolsUI.rouletteFilter === 'short') pool = pool.filter((g) => Number(g.duration) > 0 && Number(g.duration) <= 15);
    else if (toolsUI.rouletteFilter === 'ps5') pool = pool.filter((g) => g.platform === 'PS5');
    else if (toolsUI.rouletteFilter === 'nintendo') pool = pool.filter((g) => isNintendo(g));
    else if (toolsUI.rouletteFilter === 'easy') pool = pool.filter((g) => Number(g.difficulty) <= 4);
    if (!pool.length) return notify('No hay juegos disponibles con ese filtro', 'error');
    const pick = pool[Math.floor(Math.random() * pool.length)];
    toolsUI.rouletteResultId = pick.id;
    renderCurrentView();
  },
  setEvalGame(id) { toolsUI.evalGameId = id; renderCurrentView(); },
  setCompareGame(slot, id) { toolsUI['compare' + slot] = id; renderCurrentView(); },

  // Settings, Cloud Sync (Google Drive) & Backups
  saveProfileSettings(e) {
    e.preventDefault();
    state.profile.name = document.getElementById('set-name').value.trim() || 'lQuackBertol';
    state.profile.weeklyHours = Math.max(1, Number(document.getElementById('set-hours').value) || 10);
    state.profile.avatar = document.getElementById('set-avatar').value.trim();
    saveState(); renderCurrentView(); notify('Perfil actualizado', 'success');
  },
  async syncCloudNow() {
    notify('Subiendo datos a Google Drive...');
    try {
      state.cloudMeta.updatedAt = Date.now();
      await pushCloudStateNow({ silent: false });
      if (state.currentView === 'settings') renderCurrentView();
      notify('Datos sincronizados con Google Drive', 'success');
    } catch (err) {
      notify(err.message || 'No se pudo subir a Google Drive', 'error');
    }
  },
  async pullCloudNow() {
    if (!confirm('¿Descargar el estado guardado en Google Drive y reemplazar los datos locales de este dispositivo?')) return;
    notify('Descargando datos desde Google Drive...');
    try {
      const res = await pullCloudStateIfNewer(0, true);
      renderCurrentView();
      if (res.action === 'pulled') {
        notify('Datos restaurados desde Google Drive', 'success');
      } else {
        notify('Aún no había archivo de nube en Google Drive');
      }
    } catch (err) {
      notify(err.message || 'Error descargando de Google Drive', 'error');
    }
  },
  exportBackup() {
    const blob = new Blob([exportBackupJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `platdex-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Respaldo JSON descargado', 'success');
  },
  async importBackup(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      await importBackupJson(text);
      renderCurrentView();
      notify('Respaldo restaurado y enviado a la nube', 'success');
    } catch (err) {
      notify(err.message || 'Error importando archivo', 'error');
    }
  },

  // Global Sync & Add Game
  async triggerPsnSync() {
    const sp = document.getElementById('sync-spinner');
    if (sp) sp.classList.add('animate-spin');
    notify('Sincronizando con PlayStation Network...');
    try {
      const res = await callApi('sincronizarPSN', []);
      if (res && Array.isArray(res.games)) state.games = res.games;
      if (res && res.psnProfile) state.psnProfile = res.psnProfile;
      await saveState({ skipCloud: true });
      renderCurrentView();
      notify(res.message || 'PSN sincronizado', 'success');
    } catch (err) {
      notify(err.message || 'Error al sincronizar PSN', 'error');
    } finally {
      if (sp) sp.classList.remove('animate-spin');
    }
  },

  async runCoverBatch() {
    if (coversRunning) return;
    coversRunning = true;
    const sp = document.getElementById('cover-spinner');
    if (sp) sp.classList.add('animate-spin');
    notify('Buscando carátulas faltantes (PS + Nintendo)...');
    try {
      const res = await callApi('completarCaratulasLote', ['ALL', 25]);
      const map = (res && res.updatedMap) || {};
      Object.keys(map).forEach((id) => {
        const g = getGameById(id);
        if (g) g.cover = map[id];
      });
      await saveState({ skipCloud: true });
      renderCurrentView();
      notify(`Listo: ${res.found || 0} carátulas cargadas`, 'success');
    } catch (err) {
      notify(err.message || 'Error cargando carátulas', 'error');
    } finally {
      coversRunning = false;
      if (sp) sp.classList.remove('animate-spin');
      updateCoversButton();
    }
  },

  openAddGameModal() {
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-[#E8F1FF]">Agregar videojuego</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-[#8DA4C3]">✕</button>
        </div>
        <form onsubmit="PlatDex.submitNewGame(event)" class="space-y-3.5">
          <input type="text" id="ng-title" required placeholder="Nombre del juego..." class="pd-input w-full">
          <div class="grid grid-cols-2 gap-3">
            <select id="ng-platform" class="pd-input">${PLATFORMS.map((p) => `<option value="${p}">${p}</option>`).join('')}</select>
            <select id="ng-status" class="pd-input">${STATUSES.map((s) => `<option value="${s}">${s}</option>`).join('')}</select>
          </div>
          <label class="flex items-center gap-2 p-3 rounded-xl bg-[#0070D1]/15 border border-[#4BA8FF]/30 text-xs text-[#E8F1FF] cursor-pointer">
            <input type="checkbox" id="ng-ai" checked class="accent-[#0070D1] w-4 h-4">
            <span>Autollenar horas, dificultad, alertas y carátula con Gemini AI</span>
          </label>
          <button type="submit" id="ng-submit" class="w-full py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Guardar juego</button>
        </form>
      </div>
    `);
  },

  async submitNewGame(e) {
    e.preventDefault();
    const btn = document.getElementById('ng-submit');
    const useAI = document.getElementById('ng-ai').checked;
    const payload = {
      id: String(Date.now()),
      title: document.getElementById('ng-title').value.trim(),
      platform: document.getElementById('ng-platform').value,
      status: document.getElementById('ng-status').value,
      useAI
    };
    if (btn) { btn.disabled = true; btn.innerText = useAI ? 'Analizando con IA...' : 'Guardando...'; }
    try {
      const saved = await callApi('addGame', [payload]);
      state.games.unshift(saved);
      logActivity('add', `Añadido ${saved.title} (${saved.platform})`, saved.id);
      await saveState({ skipCloud: true });
      closeModal();
      renderCurrentView();
      notify(`${saved.title} agregado`, 'success');
    } catch (err) {
      if (btn) { btn.disabled = false; btn.innerText = 'Guardar juego'; }
      notify(err.message || 'Error al guardar juego', 'error');
    }
  },

  closeModal
};

// Close global search dropdown on outside click
document.addEventListener('click', (e) => {
  const gs = document.getElementById('global-search');
  const box = document.getElementById('global-search-results');
  if (box && gs && !gs.contains(e.target) && !box.contains(e.target)) {
    box.classList.add('hidden');
  }
});

// Bootstrapping
async function init() {
  renderSidebar();
  const hasLocal = await loadState();
  const loader = document.getElementById('initial-loader');
  const root = document.getElementById('view-root');
  const syncDot = document.getElementById('bg-sync-dot');

  if (hasLocal) {
    loader.classList.add('hidden');
    root.classList.remove('hidden');
    if (syncDot) syncDot.classList.remove('hidden');
    renderCurrentView();
  }

  try {
    const data = await callApi('getInitialData', []);
    if (data && Array.isArray(data.games)) state.games = data.games;
    if (data && data.psnProfile) state.psnProfile = data.psnProfile;
    if (data && data.curatorPS) state.curatorPS = data.curatorPS;
    if (data && data.curatorSW) state.curatorSW = data.curatorSW;
    await saveState({ skipCloud: true });

    loader.classList.add('hidden');
    root.classList.remove('hidden');
    renderCurrentView();

    const cloudRes = await pullCloudStateIfNewer(data && data.cloudUpdatedAt ? data.cloudUpdatedAt : 0, false);
    if (syncDot) syncDot.classList.add('hidden');
    if (cloudRes && cloudRes.action === 'pulled') {
      renderCurrentView();
      notify('Avance sincronizado desde Google Drive', 'success');
    }
  } catch (err) {
    if (syncDot) syncDot.classList.add('hidden');
    if (hasLocal) {
      notify('Modo sin conexión: mostrando datos locales guardados');
    } else {
      loader.innerHTML = `<div class="pd-card p-6 max-w-md mx-auto text-center space-y-2 border-[#E45C67]/40"><p class="text-sm font-bold text-[#E45C67]">Error de conexión</p><p class="text-xs text-[#8DA4C3]">${esc(err.message)}</p></div>`;
    }
  }
}

init();

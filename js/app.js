import { PLATFORMS, STATUSES, YT_STATUSES } from './config.js';
import { callApi } from './api.js';
import {
  state, loadState, saveState, exportBackupJson, importBackupJson,
  pushCloudStateNow, pullCloudStateIfNewer,
  getGameById, getGameMeta, setGameMeta, setGameGuide, setChecklistMeta,
  getTrophyGuide, normalizeTrophyKey, isNintendo, isNoPlatPs, logActivity,
  getSessionElapsedMs, formatDurationClock
} from './store.js';
import {
  esc, icon, renderSidebar, notify, triggerToastUndo, openModal, openConfirmSheet, runPendingConfirm, closeModal, celebrate, cleanCoverUrl, renderCover
} from './ui.js';
import { dashboardUI, renderDashboard } from './dashboard.js';
import { libraryUI, renderLibrary, updateLibraryResultsOnly, renderLibraryFiltersFormHtml } from './library.js';
import { renderGameDetail, guideUIState, updateChecklistItemDom } from './gameDetail.js';
import {
  trophyUIState, syncGameTrophiesFromPsn, enrichGameTrophiesWithAI, generateTrophyListWithAI,
  fetchTrophyGuideWithAI, toggleTrophyGuidePanel, updateTrophyListOnly, updateTrophyItemDom, updateTrophyRoomListOnly,
  recalculateGameProgressFromTrophies, renderTrophyRoom, onHallScroll, focusHallCard, stepHall
} from './trophies.js';
import { backlogUI, renderBacklog, renderGoals, getBacklogPickerCandidates } from './backlog.js';
import { renderWishlist, renderPhysical, renderJournal, renderCollections } from './collections.js';
import { renderStats, mountStatsCharts, destroyCharts, rankingsUI, renderRankings, renderWrapped } from './stats.js';
import { toolsUI, renderAiCopilot, renderPlanner, renderSettings } from './tools.js';
import { ytUI, renderYouTubeHub, getArenaFilteredPool } from './youtube.js';
import { playSfx, unlockAudio } from './audio.js';
import { applyVisualPreferences, renderPersonalizationStudio, updateSoundHeaderButton } from './personalization.js';

let coversRunning = false;
let sessionTickerId = null;
let gameHeroObserver = null;

function teardownGameStickyObserver() {
  if (gameHeroObserver) {
    try { gameHeroObserver.disconnect(); } catch (e) {}
    gameHeroObserver = null;
  }
}

function setupGameStickyObserver() {
  teardownGameStickyObserver();
  const sentinel = document.getElementById('game-hero-sentinel');
  const stickyBar = document.getElementById('game-sticky-header');
  if (!sentinel || !stickyBar || typeof IntersectionObserver === 'undefined') return;

  gameHeroObserver = new IntersectionObserver((entries) => {
    const entry = entries[0];
    if (!entry) return;
    stickyBar.classList.toggle('is-hidden', entry.isIntersecting);
  }, { rootMargin: '-64px 0px 0px 0px', threshold: 0.05 });

  gameHeroObserver.observe(sentinel);
}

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
  teardownGameStickyObserver();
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
    case 'profile':
    case 'trophy-room': html = renderTrophyRoom(); break;
    case 'goals': html = renderGoals(); break;
    case 'wishlist': html = renderWishlist(); break;
    case 'physical': html = renderPhysical(); break;
    case 'journal': html = renderJournal(); break;
    case 'collections': html = renderCollections(); break;
    case 'stats': html = renderStats(); break;
    case 'rankings': html = renderRankings(); break;
    case 'wrapped': html = renderWrapped(); break;
    case 'youtube': html = renderYouTubeHub(); break;
    case 'ai': html = renderAiCopilot(); break;
    case 'planner': html = renderPlanner(); break;
    case 'settings': html = `<div class="space-y-6">${renderSettings()}${renderPersonalizationStudio()}</div>`; break;
    default: html = renderDashboard();
  }

  root.innerHTML = html;
  applyVisualPreferences();
  ensureSessionTicker();
  if (state.currentView === 'stats') {
    requestAnimationFrame(() => mountStatsCharts());
  } else if (state.currentView === 'game-detail') {
    requestAnimationFrame(() => setupGameStickyObserver());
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

// Sincronización bidireccional Trofeo <-> Checklist (con actualización quirúrgica del DOM)
function syncLinkedChecklistFromTrophy(gameId, trophy) {
  const k = String(gameId);
  const chkList = state.checklistsByGame[k];
  if (!Array.isArray(chkList) || !trophy) return [];
  const tId = String(trophy.id);
  const tKey = normalizeTrophyKey(trophy.name);
  const updatedIds = [];
  chkList.forEach((it) => {
    const matchById = it.linkedTrophyId && String(it.linkedTrophyId) === tId;
    const matchByName = tKey && normalizeTrophyKey(it.text) === tKey;
    if (matchById || matchByName) {
      const target = Math.max(1, Number(it.targetCount) || 1);
      it.done = Boolean(trophy.earned);
      it.targetCount = target;
      it.currentCount = trophy.earned ? target : 0;
      updatedIds.push(it.id);
    }
  });
  return updatedIds;
}

function syncLinkedTrophyFromChecklist(gameId, item) {
  const k = String(gameId);
  const tList = state.trophiesByGame[k];
  if (!Array.isArray(tList) || !item) return null;
  let targetTrophy = null;
  if (item.linkedTrophyId) {
    targetTrophy = tList.find((t) => String(t.id) === String(item.linkedTrophyId)) || null;
  }
  if (!targetTrophy) {
    const iKey = normalizeTrophyKey(item.text);
    if (iKey) targetTrophy = tList.find((t) => normalizeTrophyKey(t.name) === iKey) || null;
  }
  if (!targetTrophy) return null;
  const nextEarned = Boolean(item.done);
  if (Boolean(targetTrophy.earned) !== nextEarned) {
    targetTrophy.earned = nextEarned;
    targetTrophy.earnedDate = nextEarned ? new Date().toISOString() : '';
    recalculateGameProgressFromTrophies(gameId, true);
    return targetTrophy;
  }
  return null;
}

let wakeLockSentinel = null;

function updateWakeLockUi(active) {
  const btn = document.getElementById('btn-wakelock');
  if (!btn) return;
  if (active) {
    btn.classList.add('border-emerald-400/60', 'text-emerald-300', 'bg-emerald-500/15');
  } else {
    btn.classList.remove('border-emerald-400/60', 'text-emerald-300', 'bg-emerald-500/15');
  }
}

// Public Controller attached to window.PlatDex
window.PlatDex = {
  // Personalization: Backgrounds & Audio Engine (v4.1)
  setPref(key, val) {
    if (!state.preferences) state.preferences = {};
    state.preferences[key] = val;
    if (key === 'bgMode' && val === 'custom' && !state.preferences.bgCustomUrl && !state.preferences.bgCustomDataUrl) {
      // keep ready for URL or upload
    }
    applyVisualPreferences();
    saveState();
    playSfx('tap');
    if (state.currentView === 'settings') renderCurrentView();
  },
  previewBgSlider(key, val) {
    if (!state.preferences) state.preferences = {};
    state.preferences[key] = Number(val);
    applyVisualPreferences();
  },
  applyCustomBgUrl() {
    const inp = document.getElementById('pref-bg-url');
    const url = (inp && inp.value || '').trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      playSfx('error');
      return notify('Pega una URL válida que empiece con https://', 'error');
    }
    if (!state.preferences) state.preferences = {};
    state.preferences.bgCustomUrl = url;
    state.preferences.bgCustomDataUrl = '';
    state.preferences.bgMode = 'custom';
    applyVisualPreferences();
    saveState();
    playSfx('save');
    renderCurrentView();
    notify('Fondo personalizado aplicado y sincronizado', 'success');
  },
  uploadCustomBgFile(e) {
    const file = e.target && e.target.files && e.target.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      playSfx('error');
      return notify('Selecciona una imagen válida (JPG, PNG o WebP)', 'error');
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        try {
          const maxW = 1280;
          const scale = img.width > maxW ? (maxW / img.width) : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
          if (!state.preferences) state.preferences = {};
          state.preferences.bgCustomDataUrl = dataUrl;
          state.preferences.bgCustomUrl = '';
          state.preferences.bgMode = 'custom';
          applyVisualPreferences();
          saveState();
          playSfx('save');
          renderCurrentView();
          notify('Imagen guardada como fondo (sincronizada con Drive)', 'success');
        } catch (err) {
          playSfx('error');
          notify('No se pudo procesar la imagen', 'error');
        }
      };
      img.onerror = () => notify('No se pudo leer la imagen seleccionada', 'error');
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  },
  clearCustomBg() {
    if (!state.preferences) state.preferences = {};
    state.preferences.bgCustomUrl = '';
    state.preferences.bgCustomDataUrl = '';
    if (state.preferences.bgMode === 'custom') state.preferences.bgMode = 'obsidian';
    applyVisualPreferences();
    saveState();
    playSfx('tap');
    renderCurrentView();
    notify('Fondo personalizado eliminado');
  },
  toggleSoundQuick() {
    unlockAudio();
    if (!state.preferences) state.preferences = {};
    const currentlyOn = state.preferences.soundEnabled !== false && state.preferences.soundStyle !== 'off';
    if (currentlyOn) {
      state.preferences.soundEnabled = false;
    } else {
      state.preferences.soundEnabled = true;
      if (!state.preferences.soundStyle || state.preferences.soundStyle === 'off') {
        state.preferences.soundStyle = 'console';
      }
      playSfx('nav', { force: true });
    }
    updateSoundHeaderButton();
    saveState();
    if (state.currentView === 'settings') renderCurrentView();
    notify(state.preferences.soundEnabled ? 'Sonidos activados' : 'Sonidos silenciados');
  },
  setSoundStyle(styleId) {
    unlockAudio();
    if (!state.preferences) state.preferences = {};
    state.preferences.soundStyle = styleId;
    state.preferences.soundEnabled = styleId !== 'off';
    updateSoundHeaderButton();
    saveState();
    if (styleId !== 'off') playSfx('trophy', { force: true, style: styleId });
    if (state.currentView === 'settings') renderCurrentView();
  },
  setSoundVolume(vol) {
    unlockAudio();
    if (!state.preferences) state.preferences = {};
    state.preferences.soundVolume = Math.max(5, Math.min(100, Number(vol) || 55));
    saveState();
    playSfx('tap', { force: true });
  },
  testSfx(name) {
    unlockAudio();
    playSfx(name, { force: true });
  },

  async toggleWakeLock() {
    if (!('wakeLock' in navigator)) {
      return notify('Tu navegador no soporta mantener pantalla encendida', 'info');
    }
    if (wakeLockSentinel) {
      try { await wakeLockSentinel.release(); } catch (e) {}
      wakeLockSentinel = null;
      updateWakeLockUi(false);
      notify('Pantalla automática restaurada');
      return;
    }
    try {
      wakeLockSentinel = await navigator.wakeLock.request('screen');
      wakeLockSentinel.addEventListener('release', () => {
        wakeLockSentinel = null;
        updateWakeLockUi(false);
      });
      updateWakeLockUi(true);
      notify('Pantalla siempre encendida activa (Modo Compañero)', 'success');
    } catch (err) {
      notify('No se pudo activar pantalla encendida', 'error');
    }
  },

  undoLastToast() {
    triggerToastUndo();
  },
  confirmSheetAction() {
    runPendingConfirm();
  },

  navigate(view) {
    if (state.currentView !== view) playSfx('nav');
    state.currentView = view;
    this.toggleMobileSidebar(false);
    renderCurrentView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },

  setDashboardFeatured(id) {
    dashboardUI.featuredId = String(id);
    renderCurrentView();
  },

  setDashboardConquestTab(eco) {
    dashboardUI.conquestTab = eco === 'Switch' ? 'Switch' : (eco === 'PS_NOPLAT' ? 'PS_NOPLAT' : 'PS');
    renderCurrentView();
  },

  cycleDashboardNextPick() {
    dashboardUI.nextPickOffset = (Number(dashboardUI.nextPickOffset) || 0) + 1;
    renderCurrentView();
  },

  openTrophyRoomEco(eco) {
    state.trophyRoomFilter.eco = eco === 'Switch' ? 'Switch' : (eco === 'PS_NOPLAT' ? 'PS_NOPLAT' : 'PS');
    state.trophyRoomFilter.year = 'all';
    state.trophyRoomFilter.search = '';
    this.navigate('profile');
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
      box.innerHTML = '<p class="p-3 text-xs text-slate-400">Sin resultados.</p>';
    } else {
      box.innerHTML = hits.map((g) => `
        <button type="button" onclick="PlatDex.openGame('${esc(g.id)}');document.getElementById('global-search-results').classList.add('hidden');" class="w-full px-3.5 py-2.5 hover:bg-[#161C30] flex items-center gap-3 text-left transition border-b border-white/[0.05] last:border-0">
          <div class="w-8 aspect-[2/3] rounded overflow-hidden shrink-0">${renderCover(g, 'w-full h-full')}</div>
          <div class="min-w-0 flex-1">
            <p class="text-xs font-bold text-slate-100 truncate">${esc(g.title)}</p>
            <p class="text-[10px] font-mono text-slate-400">${esc(g.platform)} · ${esc(g.status)} · ${g.progress || 0}%</p>
          </div>
        </button>
      `).join('');
    }
    box.classList.remove('hidden');
  },

  // Library actions (zero-flicker search + collapsible filters + 1-tap quick chips)
  openLibraryWithStatus(st) {
    state.libraryFilters.status = st;
    state.libraryFilters.limit = 40;
    this.navigate('library');
  },
  toggleLibraryFiltersPanel() {
    libraryUI.filtersExpanded = !libraryUI.filtersExpanded;
    renderCurrentView();
  },
  openLibraryFiltersResponsive() {
    if (window.innerWidth < 640) {
      openModal(`
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <h3 class="font-display text-base font-bold text-white">Filtros de biblioteca</h3>
            <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400 hover:text-white">${icon('x', 'w-4 h-4')}</button>
          </div>
          ${renderLibraryFiltersFormHtml()}
          <div class="grid grid-cols-2 gap-2.5 pt-2">
            <button type="button" onclick="PlatDex.resetLibFilters();PlatDex.closeModal();" class="pd-btn pd-btn-secondary w-full">Limpiar</button>
            <button type="button" onclick="PlatDex.closeModal()" class="pd-btn pd-btn-primary w-full">Aplicar</button>
          </div>
        </div>
      `);
      return;
    }
    libraryUI.filtersExpanded = !libraryUI.filtersExpanded;
    renderCurrentView();
  },
  toggleFavoriteLibFilter() {
    state.libraryFilters.favoriteOnly = !state.libraryFilters.favoriteOnly;
    state.libraryFilters.limit = 40;
    renderCurrentView();
  },
  toggleLibrarySearchBar() {
    libraryUI.searchExpanded = !libraryUI.searchExpanded;
    renderCurrentView();
    if (libraryUI.searchExpanded) {
      requestAnimationFrame(() => {
        const inp = document.getElementById('library-search-input');
        if (inp) inp.focus();
      });
    }
  },
  toggleQuickLibFilter(key, val) {
    state.libraryFilters[key] = state.libraryFilters[key] === val ? 'all' : val;
    state.libraryFilters.limit = 40;
    renderCurrentView();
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
    state.libraryFilters = { search: '', platform: 'all', status: 'all', genre: 'all', difficulty: 'all', duration: 'all', progress: 'all', favoriteOnly: false, sort: 'default', viewMode: state.libraryFilters.viewMode, limit: 40 };
    renderCurrentView();
  },
  loadMoreLibrary() {
    state.libraryFilters.limit += 40;
    if (!updateLibraryResultsOnly()) renderCurrentView();
  },

  // Game Detail actions (opens directly on Trophies tab by default for fast platinum hunting)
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
    playSfx('tap');
    state.activeGameTab = tab;
    renderCurrentView();
  },
  toggleMetadataEditor() {
    guideUIState.showMetaEditor = !guideUIState.showMetaEditor;
    renderCurrentView();
  },
  saveGameYoutubeMeta(e, gameId) {
    e.preventDefault();
    const checked = document.querySelector('input[name="gd-yt-status"]:checked');
    const ytStatus = (checked && checked.value) || 'none';
    const ytIdea = (document.getElementById('gd-yt-idea')?.value || '').trim();
    const ytNotes = (document.getElementById('gd-yt-notes')?.value || '').trim();
    setGameMeta(gameId, { ytStatus, ytIdea, ytNotes });
    renderCurrentView();
    notify('Plan de YouTube guardado', 'success');
  },
  quickSetGameYtStatus(gameId, ytStatus) {
    setGameMeta(gameId, { ytStatus });
    renderCurrentView();
    notify('Estado de grabación actualizado', 'success');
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
    document.querySelectorAll('[data-game-progress-text]').forEach((el) => { el.textContent = `${g.progress}%`; });
    document.querySelectorAll('[data-game-progress-bar]').forEach((el) => { el.style.width = `${g.progress}%`; });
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
    const noPlatEl = document.getElementById('ed-noplat');
    if (noPlatEl) {
      const nextNoPlat = Boolean(noPlatEl.checked);
      setGameMeta(id, { noPlatinum: nextNoPlat });
      g.hasPlatinum = !nextNoPlat;
      if (nextNoPlat && g.status === 'Platinado') {
        g.status = '100% Completado';
      }
    }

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
    const g = getGameById(id);
    openConfirmSheet({
      title: '¿Eliminar videojuego?',
      message: `Se eliminará "${g ? g.title : 'este juego'}" de tu biblioteca y de Google Sheets.`,
      confirmLabel: 'Eliminar',
      tone: 'danger',
      onConfirm: () => {
        state.games = state.games.filter((x) => String(x.id) !== String(id));
        saveState({ skipCloud: true });
        this.navigate('library');
        notify('Juego eliminado');
        callApi('deleteGame', [id]).catch((err) => notify(err.message, 'error'));
      }
    });
  },

  // Live Session Timer actions
  startSessionTimer(gameId) {
    const g = getGameById(gameId);
    if (!g) return;
    const doStart = () => {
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
    };
    if (state.activeSession && String(state.activeSession.gameId) !== String(g.id)) {
      openConfirmSheet({
        title: 'Cambiar sesión activa',
        message: `Tienes una sesión abierta en "${state.activeSession.gameTitle}". ¿Descartarla e iniciar una nueva en "${g.title}"?`,
        confirmLabel: 'Iniciar nueva',
        onConfirm: doStart
      });
      return;
    }
    doStart();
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
    openConfirmSheet({
      title: '¿Descartar sesión?',
      message: 'Se perderá el tiempo cronometrado sin guardarse en tu Gaming Journal.',
      confirmLabel: 'Descartar',
      tone: 'danger',
      onConfirm: () => {
        state.activeSession = null;
        saveState({ skipCloud: true });
        renderCurrentView();
        notify('Sesión descartada');
      }
    });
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
            <p class="text-[10px] font-bold uppercase tracking-wider text-emerald-300">Finalizar sesión</p>
            <h3 class="text-base font-bold text-slate-100">${esc(s.gameTitle)}</h3>
          </div>
          <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400 hover:text-white">${icon('x', 'w-4 h-4')}</button>
        </div>
        <div class="rounded-xl bg-[#0B0E19] border border-white/[0.08] px-4 py-3 flex items-center justify-between">
          <span class="text-xs text-slate-400">Tiempo cronometrado</span>
          <span class="font-mono text-lg font-extrabold text-violet-300">${clockText}</span>
        </div>
        <form onsubmit="PlatDex.submitFinishedSession(event)" class="space-y-3">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="text-[11px] text-slate-400 block mb-1">Horas a registrar</label>
              <input type="number" step="0.1" min="0.1" id="fs-hours" value="${hrs}" required class="pd-input w-full font-mono">
            </div>
            <div>
              <label class="text-[11px] text-slate-400 block mb-1">Trofeos / hitos ganados</label>
              <input type="number" min="0" id="fs-trophies" value="0" class="pd-input w-full font-mono">
            </div>
          </div>
          <div>
            <label class="text-[11px] text-slate-400 block mb-1">Resumen de tu avance</label>
            <textarea id="fs-summary" rows="3" required placeholder="Ej. Vencí al jefe de zona, junté 6 coleccionables y dejé guardado antes del punto de no retorno..." class="pd-input w-full"></textarea>
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-500/90 text-[#070911] text-xs font-extrabold transition">Guardar en Gaming Journal</button>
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

  // Trophies actions (zero-flicker + surgical DOM updates + undo toast)
  setTrophyFilter(key, val) {
    trophyUIState[key] = val;
    if (key === 'search') {
      if (!updateTrophyListOnly()) renderCurrentView();
      return;
    }
    renderCurrentView();
  },
  toggleHideEarnedTrophies() {
    trophyUIState.hideEarned = !trophyUIState.hideEarned;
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
    const existing = state.trophiesByGame[String(id)] || [];
    if (existing.length && force) {
      openConfirmSheet({
        title: '¿Regenerar lista con IA?',
        message: 'Se conservará el estado "conseguido" de los elementos coincidentes y tus retos manuales.',
        confirmLabel: 'Regenerar',
        onConfirm: () => generateTrophyListWithAI(id, true, () => renderCurrentView())
      });
      return;
    }
    generateTrophyListWithAI(id, Boolean(force), () => renderCurrentView());
  },
  askTrophyGuide(gameId, trophyId, force) {
    fetchTrophyGuideWithAI(gameId, trophyId, Boolean(force), () => renderCurrentView());
  },
  toggleTrophyGuide(gameId, trophyId) {
    toggleTrophyGuidePanel(gameId, trophyId);
    if (!updateTrophyItemDom(gameId, trophyId)) renderCurrentView();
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
    const prevEarned = Boolean(t.earned);
    const prevDate = t.earnedDate || '';
    t.earned = !prevEarned;
    t.earnedDate = t.earned ? new Date().toISOString() : '';
    const updatedChkIds = syncLinkedChecklistFromTrophy(gameId, t);
    recalculateGameProgressFromTrophies(gameId, true);

    // Surgical DOM update (no scroll jump!)
    updateTrophyItemDom(gameId, trophyId);
    updatedChkIds.forEach((cid) => updateChecklistItemDom(gameId, cid));

    playSfx(t.earned ? 'trophy' : 'tap');
    if (t.earned) {
      notify(`Completado: ${t.name}`, 'success', {
        onUndo: () => {
          t.earned = prevEarned;
          t.earnedDate = prevDate;
          const reverted = syncLinkedChecklistFromTrophy(gameId, t);
          recalculateGameProgressFromTrophies(gameId, true);
          updateTrophyItemDom(gameId, trophyId);
          reverted.forEach((cid) => updateChecklistItemDom(gameId, cid));
        }
      });
    }
  },
  openAddManualTrophyModal(gameId) {
    const g = getGameById(gameId);
    const isSw = isNintendo(g);
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-slate-100">${isSw ? 'Nuevo logro personalizado (Nintendo)' : 'Agregar trofeo manual'}</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400 hover:text-white">${icon('x', 'w-4 h-4')}</button>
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
          <div class="flex flex-wrap gap-4 text-xs text-slate-400">
            <label class="flex items-center gap-1.5"><input type="checkbox" id="mt-missable" class="accent-amber-400"> Perdible</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" id="mt-online" class="accent-rose-400"> Online</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" id="mt-hidden" class="accent-violet-500"> Oculto</label>
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-violet-600 text-white text-xs font-bold">Guardar</button>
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
    const list = state.trophiesByGame[k] || [];
    const idx = list.findIndex((t) => String(t.id) === String(trophyId));
    if (idx === -1) return;
    const removed = list[idx];
    list.splice(idx, 1);
    recalculateGameProgressFromTrophies(gameId, true);
    renderCurrentView();
    notify(`Eliminado: ${removed.name}`, 'info', {
      onUndo: () => {
        if (!Array.isArray(state.trophiesByGame[k])) state.trophiesByGame[k] = [];
        state.trophiesByGame[k].splice(Math.min(idx, state.trophiesByGame[k].length), 0, removed);
        recalculateGameProgressFromTrophies(gameId, true);
        renderCurrentView();
      }
    });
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
        <p class="font-semibold text-slate-100">${esc(res.verdict || '')}</p>
        ${qw ? `<p class="text-emerald-300 font-bold pt-1">Rápidos primero:</p><ul class="list-disc pl-4 text-slate-400">${qw}</ul>` : ''}
        ${ho ? `<p class="text-amber-300 font-bold pt-1">Los más exigentes:</p><ul class="list-disc pl-4 text-slate-400">${ho}</ul>` : ''}
      `;
      renderCurrentView();
    } catch (err) {
      notify(err.message || 'Error analizando trofeos', 'error');
    }
  },

  // Checklist & Roadmap (Bottom Sheet Counter Picker + Surgical DOM Updates + Undo Toast)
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
    playSfx(nextDone ? 'trophy' : 'tap');
    const syncedTrophy = syncLinkedTrophyFromChecklist(gameId, it);
    saveState();

    // Surgical update (zero jump)
    if (!updateChecklistItemDom(gameId, itemId)) renderCurrentView();
    if (syncedTrophy) {
      updateTrophyItemDom(gameId, syncedTrophy.id);
      if (nextDone) notify('Trofeo vinculado marcado como conseguido', 'success');
    }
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
    playSfx(it.done ? 'trophy' : 'tap', { pitch: delta > 0 ? 1.08 : 0.92 });
    const syncedTrophy = syncLinkedTrophyFromChecklist(gameId, it);
    saveState();

    if (!updateChecklistItemDom(gameId, itemId)) renderCurrentView();
    if (syncedTrophy) {
      updateTrophyItemDom(gameId, syncedTrophy.id);
      if (it.done) notify('Meta alcanzada: trofeo vinculado completado', 'success');
    }
  },
  openCounterSheet(gameId, itemId) {
    const k = String(gameId);
    const list = state.checklistsByGame[k];
    if (!Array.isArray(list)) return;
    const it = list.find((x) => String(x.id) === String(itemId));
    if (!it) return;
    const target = Math.max(1, Number(it.targetCount) || 1);
    const cur = it.currentCount != null ? Number(it.currentCount) : (it.done ? target : 0);
    openModal(`
      <div class="space-y-4">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <p class="text-[10px] font-bold uppercase tracking-wider text-violet-300">Ajustar contador</p>
            <h3 class="text-base font-bold text-slate-100 leading-snug">${esc(it.text)}</h3>
          </div>
          <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400 hover:text-white">${icon('x', 'w-4 h-4')}</button>
        </div>

        <form onsubmit="PlatDex.saveCounterSheet(event, '${esc(gameId)}', '${esc(itemId)}')" class="space-y-4">
          <div class="flex items-center justify-center gap-3 py-2">
            <button type="button" onclick="PlatDex.adjustCounterSheetVal(-1, ${target})" class="w-12 h-12 rounded-2xl bg-[#161C30] hover:bg-[#1E2640] border border-white/10 text-xl font-bold text-slate-100">&minus;</button>
            <div class="flex items-baseline gap-1.5 bg-[#070911] border border-violet-400/35 rounded-2xl px-4 py-2">
              <input type="number" inputmode="numeric" id="cs-val" min="0" max="${target}" value="${cur}" class="w-20 bg-transparent text-center font-mono text-2xl font-extrabold text-violet-300 focus:outline-none">
              <span class="font-mono text-sm text-slate-400">/ ${target}</span>
            </div>
            <button type="button" onclick="PlatDex.adjustCounterSheetVal(1, ${target})" class="w-12 h-12 rounded-2xl bg-violet-600 hover:bg-violet-500 hover:text-white text-xl font-bold text-white">+</button>
          </div>

          <div class="grid grid-cols-5 gap-1.5 text-xs font-mono font-bold">
            <button type="button" onclick="PlatDex.adjustCounterSheetVal(-5, ${target})" class="py-2 rounded-xl bg-[#161C30] hover:bg-[#1E2640] text-slate-400 hover:text-white">-5</button>
            <button type="button" onclick="PlatDex.adjustCounterSheetVal(5, ${target})" class="py-2 rounded-xl bg-[#161C30] hover:bg-[#1E2640] text-slate-100">+5</button>
            <button type="button" onclick="PlatDex.adjustCounterSheetVal(10, ${target})" class="py-2 rounded-xl bg-[#161C30] hover:bg-[#1E2640] text-slate-100">+10</button>
            <button type="button" onclick="PlatDex.setCounterSheetVal(0)" class="py-2 rounded-xl bg-[#161C30] hover:bg-rose-500/20 text-rose-400">0</button>
            <button type="button" onclick="PlatDex.setCounterSheetVal(${target})" class="py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-white">Max</button>
          </div>

          <button type="submit" class="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-500 hover:text-white text-white text-xs font-extrabold transition">Guardar avance</button>
        </form>
      </div>
    `);
  },
  adjustCounterSheetVal(delta, maxVal) {
    const inp = document.getElementById('cs-val');
    if (!inp) return;
    const cur = Math.round(Number(inp.value) || 0);
    inp.value = String(Math.max(0, Math.min(maxVal, cur + Number(delta || 0))));
  },
  setCounterSheetVal(val) {
    const inp = document.getElementById('cs-val');
    if (inp) inp.value = String(val);
  },
  saveCounterSheet(e, gameId, itemId) {
    e.preventDefault();
    const k = String(gameId);
    const list = state.checklistsByGame[k];
    if (!Array.isArray(list)) { closeModal(); return; }
    const it = list.find((x) => String(x.id) === String(itemId));
    if (!it) { closeModal(); return; }
    const target = Math.max(1, Number(it.targetCount) || 1);
    const inp = document.getElementById('cs-val');
    const parsed = Math.round(Number(inp && inp.value));
    if (!isNaN(parsed)) {
      it.targetCount = target;
      it.currentCount = Math.max(0, Math.min(target, parsed));
      it.done = it.currentCount >= target;
      const syncedTrophy = syncLinkedTrophyFromChecklist(gameId, it);
      saveState();
      if (!updateChecklistItemDom(gameId, itemId)) renderCurrentView();
      if (syncedTrophy) updateTrophyItemDom(gameId, syncedTrophy.id);
    }
    closeModal();
  },
  setChecklistCounterPrompt(gameId, itemId) {
    this.openCounterSheet(gameId, itemId);
  },
  deleteChecklistItem(gameId, itemId) {
    const k = String(gameId);
    const list = state.checklistsByGame[k];
    if (!Array.isArray(list)) return;
    const idx = list.findIndex((x) => String(x.id) === String(itemId));
    if (idx === -1) return;
    const removed = list[idx];
    list.splice(idx, 1);
    saveState();
    renderCurrentView();
    notify(`Tarea eliminada: ${removed.text}`, 'info', {
      onUndo: () => {
        if (!Array.isArray(state.checklistsByGame[k])) state.checklistsByGame[k] = [];
        state.checklistsByGame[k].splice(Math.min(idx, state.checklistsByGame[k].length), 0, removed);
        saveState();
        renderCurrentView();
      }
    });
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
    const run = async () => {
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
    };

    if (force) {
      openConfirmSheet({
        title: '¿Regenerar guía y checklist IA?',
        message: 'Se conservarán tus tareas manuales y contadores de coleccionables que coincidan.',
        confirmLabel: 'Regenerar',
        onConfirm: run
      });
      return;
    }
    run();
  },
  async generateChecklistAI(gameId, force) {
    const g = getGameById(gameId);
    if (!g) return;
    const k = String(g.id);
    const run = async () => {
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
    };

    if (force) {
      openConfirmSheet({
        title: '¿Regenerar checklist con IA?',
        message: 'Se conservarán tus tareas manuales y contadores coincidentes.',
        confirmLabel: 'Regenerar',
        onConfirm: run
      });
      return;
    }
    run();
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
    if (k === 'eco') {
      state.trophyRoomFilter.year = 'all';
    }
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
  toggleBacklogCalc() { backlogUI.showCalc = !backlogUI.showCalc; renderCurrentView(); },
  cycleBacklogPriority(gameId) {
    const order = ['normal', 'alta', 'ahora', 'baja'];
    const cur = getGameMeta(gameId).backlogPriority || 'normal';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    playSfx('tap');
    setGameMeta(gameId, { backlogPriority: next });
    renderCurrentView();
  },
  setBacklogPicker(key, val) {
    backlogUI[key] = val;
    backlogUI.pickedGameId = null;
    renderCurrentView();
  },
  runBacklogNowPicker() {
    const pool = getBacklogPickerCandidates();
    if (!pool.length) {
      return notify('No hay juegos en tu backlog con esos criterios', 'error');
    }
    const candidates = pool.length > 1
      ? pool.filter((g) => String(g.id) !== String(backlogUI.pickedGameId))
      : pool;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    backlogUI.pickedGameId = String(pick.id);
    playSfx('win');
    renderCurrentView();
  },
  setWeeklyHours(v) { state.profile.weeklyHours = Math.max(1, Number(v) || 10); saveState(); renderCurrentView(); },
  openAddGoalModal() {
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-slate-100">Nuevo objetivo personal</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400">${icon('x', 'w-4 h-4')}</button>
        </div>
        <form onsubmit="PlatDex.submitGoal(event)" class="space-y-3">
          <input type="text" id="gl-title" required placeholder="Ej. Conseguir 5 platinos este mes" class="pd-input w-full">
          <div class="grid grid-cols-2 gap-3">
            <input type="number" min="1" id="gl-target" required placeholder="Meta (ej. 5)" class="pd-input">
            <input type="text" id="gl-unit" placeholder="Unidad (platinos, juegos...)" class="pd-input">
          </div>
          <input type="text" id="gl-cat" placeholder="Categoría (Mensual, Anual, Saga...)" class="pd-input w-full">
          <button type="submit" class="w-full py-2.5 rounded-xl bg-violet-600 text-white text-xs font-bold">Crear objetivo</button>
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
    const idx = state.goals.findIndex((x) => x.id === id);
    if (idx === -1) return;
    const removed = state.goals.splice(idx, 1)[0];
    saveState();
    renderCurrentView();
    notify(`Objetivo eliminado: ${removed.title}`, 'info', {
      onUndo: () => { state.goals.splice(idx, 0, removed); saveState(); renderCurrentView(); }
    });
  },

  // Wishlist, Physical, Journal, Collections
  openAddWishlistModal() {
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-slate-100">Añadir a Wishlist</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400">${icon('x', 'w-4 h-4')}</button>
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
          <button type="submit" class="w-full py-2.5 rounded-xl bg-violet-600 text-white text-xs font-bold">Guardar en Wishlist</button>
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
    const idx = state.wishlist.findIndex((x) => x.id === id);
    if (idx === -1) return;
    const removed = state.wishlist.splice(idx, 1)[0];
    saveState(); renderCurrentView();
    notify(`Quitado de Wishlist: ${removed.title}`, 'info', {
      onUndo: () => { state.wishlist.splice(idx, 0, removed); saveState(); renderCurrentView(); }
    });
  },

  openAddPhysicalModal() {
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-slate-100">Registrar juego físico</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400">${icon('x', 'w-4 h-4')}</button>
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
          <div class="flex gap-4 text-xs text-slate-400">
            <label class="flex items-center gap-1.5"><input type="checkbox" id="ph-box" checked class="accent-emerald-400"> Con caja</label>
            <label class="flex items-center gap-1.5"><input type="checkbox" id="ph-man" class="accent-emerald-400"> Con manual</label>
          </div>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-violet-600 text-white text-xs font-bold">Registrar</button>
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
    const idx = state.physical.findIndex((x) => x.id === id);
    if (idx === -1) return;
    const removed = state.physical.splice(idx, 1)[0];
    saveState(); renderCurrentView();
    notify(`Eliminado de físicos: ${removed.title}`, 'info', {
      onUndo: () => { state.physical.splice(idx, 0, removed); saveState(); renderCurrentView(); }
    });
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
    const idx = state.journal.findIndex((x) => x.id === id);
    if (idx === -1) return;
    const removed = state.journal.splice(idx, 1)[0];
    saveState(); renderCurrentView();
    notify('Sesión eliminada', 'info', {
      onUndo: () => { state.journal.splice(idx, 0, removed); saveState(); renderCurrentView(); }
    });
  },

  openAddCollectionModal() {
    openModal(`
      <div class="space-y-4">
        <div class="flex justify-between items-center">
          <h3 class="text-base font-bold text-slate-100">Nueva colección o saga</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400">${icon('x', 'w-4 h-4')}</button>
        </div>
        <form onsubmit="PlatDex.submitCollection(event)" class="space-y-3">
          <input type="text" id="col-name" required placeholder="Ej. Saga Soulsborne, Terror favorito..." class="pd-input w-full">
          <select id="col-type" class="pd-input w-full">
            <option value="Saga / Franquicia">Saga / Franquicia</option>
            <option value="Colección personalizada">Colección personalizada</option>
          </select>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-violet-600 text-white text-xs font-bold">Crear</button>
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
          <h3 class="text-base font-bold text-slate-100">Añadir juego a colección</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400">${icon('x', 'w-4 h-4')}</button>
        </div>
        <form onsubmit="PlatDex.addGameToCollection(event, '${esc(colId)}')" class="space-y-3">
          <select id="col-game-sel" required class="pd-input w-full">
            ${gamesSorted.map((g) => `<option value="${esc(g.id)}">${esc(g.title)} (${esc(g.platform)})</option>`).join('')}
          </select>
          <button type="submit" class="w-full py-2.5 rounded-xl bg-violet-600 text-white text-xs font-bold">Añadir</button>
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
    const idx = state.collections.findIndex((c) => c.id === colId);
    if (idx === -1) return;
    const removed = state.collections.splice(idx, 1)[0];
    saveState(); renderCurrentView();
    notify(`Colección eliminada: ${removed.name}`, 'info', {
      onUndo: () => { state.collections.splice(idx, 0, removed); saveState(); renderCurrentView(); }
    });
  },

  // YouTube Radar, Evaluator, Formats & Arena (Torneo 1v1 + Ruleta Pro + Modo Grabación)
  ytSetTab(tab) {
    ytUI.tab = tab;
    if (tab !== 'arena') ytUI.cleanMode = false;
    renderCurrentView();
  },
  ytSetPipelineFilter(f) {
    ytUI.pipelineFilter = f || 'all';
    renderCurrentView();
  },
  ytOpenAddToPipelineModal() {
    const sorted = state.games.slice().sort((a, b) => a.title.localeCompare(b.title));
    openModal(`
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h3 class="font-display text-base font-bold text-white">Añadir juego al plan de YouTube</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400 hover:text-white">${icon('x', 'w-4 h-4')}</button>
        </div>
        <form onsubmit="PlatDex.ytSubmitAddToPipeline(event)" class="space-y-3.5">
          <div>
            <label class="text-[11px] text-slate-400 block mb-1">Videojuego</label>
            <select id="ytp-game" required class="pd-input w-full">
              ${sorted.map((g) => `<option value="${esc(g.id)}">${esc(g.title)} (${esc(g.platform)})</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="text-[11px] text-slate-400 block mb-1">Etapa</label>
            <select id="ytp-status" class="pd-input w-full">
              ${YT_STATUSES.filter((s) => s.id !== 'none').map((s) => `<option value="${s.id}">${esc(s.label)}</option>`).join('')}
            </select>
          </div>
          <div>
            <label class="text-[11px] text-slate-400 block mb-1">Idea de título o enfoque</label>
            <input type="text" id="ytp-idea" placeholder="Ej. Platinando sin morir, reto de 24h..." class="pd-input w-full">
          </div>
          <div>
            <label class="text-[11px] text-slate-400 block mb-1">Notas de grabación (opcional)</label>
            <textarea id="ytp-notes" rows="3" placeholder="Puntos clave, jefes o momentos a capturar..." class="pd-input w-full"></textarea>
          </div>
          <button type="submit" class="pd-btn pd-btn-primary w-full !py-2.5">Guardar en el plan</button>
        </form>
      </div>
    `);
  },
  ytSubmitAddToPipeline(e) {
    e.preventDefault();
    const gid = document.getElementById('ytp-game').value;
    const ytStatus = document.getElementById('ytp-status').value;
    const ytIdea = document.getElementById('ytp-idea').value.trim();
    const ytNotes = document.getElementById('ytp-notes').value.trim();
    if (!gid) return;
    setGameMeta(gid, { ytStatus, ytIdea, ytNotes });
    closeModal();
    renderCurrentView();
    notify('Juego añadido al plan de YouTube', 'success');
  },
  ytSetEco(eco) {
    ytUI.eco = eco;
    renderCurrentView();
  },
  async ytScanRadar() {
    if (ytUI.loadingRadar) return;
    ytUI.loadingRadar = true;
    renderCurrentView();
    try {
      const res = await callApi('analizarPotencialYouTubeIA', [ytUI.eco]);
      if (!state.ytRadarCache || typeof state.ytRadarCache !== 'object') state.ytRadarCache = {};
      state.ytRadarCache[ytUI.eco] = res;
      await saveState();
      notify('Radar YouTube actualizado con tendencias reales', 'success');
    } catch (err) {
      notify(err.message || 'No se pudo escanear el potencial de YouTube', 'error');
    } finally {
      ytUI.loadingRadar = false;
      renderCurrentView();
    }
  },
  ytSetEvalMode(mode) {
    ytUI.evalMode = mode === 'custom' ? 'custom' : 'library';
    renderCurrentView();
  },
  ytSetEvalGameId(id) {
    ytUI.evalGameId = String(id || '');
  },
  ytEvaluateFromLibrary(gameId) {
    ytUI.tab = 'eval';
    ytUI.evalMode = 'library';
    ytUI.evalGameId = String(gameId);
    state.currentView = 'youtube';
    renderCurrentView();
    this.ytRunEvaluation();
  },
  ytOpenSavedEval(idx) {
    const list = Array.isArray(state.ytEvalCache) ? state.ytEvalCache : [];
    if (list[idx]) {
      ytUI.activeEvalResult = list[idx];
      renderCurrentView();
    }
  },
  async ytRunEvaluation(e) {
    if (e) e.preventDefault();
    if (ytUI.loadingEval) return;

    let title = '';
    let platform = 'PS5';
    let gameContext = null;

    if (ytUI.evalMode === 'library') {
      const sel = document.getElementById('yt-eval-select');
      const gid = (sel && sel.value) || ytUI.evalGameId;
      const g = getGameById(gid);
      if (!g) return notify('Selecciona un juego de tu biblioteca', 'error');
      ytUI.evalGameId = String(g.id);
      title = g.title;
      platform = g.platform;
      gameContext = { id: g.id, status: g.status, progress: g.progress, duration: g.duration, difficulty: g.difficulty, alerts: g.alerts };
    } else {
      const inp = document.getElementById('yt-eval-title');
      const platSel = document.getElementById('yt-eval-platform');
      title = ((inp && inp.value) || ytUI.evalCustomTitle || '').trim();
      platform = (platSel && platSel.value) || ytUI.evalCustomPlatform || 'PS5';
      if (!title) return notify('Escribe el nombre del juego', 'error');
      ytUI.evalCustomTitle = title;
      ytUI.evalCustomPlatform = platform;
    }

    ytUI.loadingEval = true;
    renderCurrentView();
    try {
      const res = await callApi('evaluarJuegoParaVideoIA', [title, platform, gameContext]);
      ytUI.activeEvalResult = res;
      if (!Array.isArray(state.ytEvalCache)) state.ytEvalCache = [];
      state.ytEvalCache = [
        res,
        ...state.ytEvalCache.filter((x) => !(String(x.title).toLowerCase() === String(res.title).toLowerCase() && x.platform === res.platform))
      ].slice(0, 15);
      await saveState();
      notify(`Evaluación lista: ${res.verdict} (${res.score}/10)`, 'success');
    } catch (err) {
      notify(err.message || 'Error evaluando el juego para YouTube', 'error');
    } finally {
      ytUI.loadingEval = false;
      renderCurrentView();
    }
  },
  async ytGenerateFormatsAI() {
    if (ytUI.loadingFormats) return;
    ytUI.loadingFormats = true;
    renderCurrentView();
    try {
      const res = await callApi('generarRetosYouTubeIA', [ytUI.eco]);
      if (!state.ytFormatsCache || typeof state.ytFormatsCache !== 'object') state.ytFormatsCache = {};
      state.ytFormatsCache[ytUI.eco] = res;
      await saveState();
      notify(`Generados ${(res.challenges || []).length} formatos de video`, 'success');
    } catch (err) {
      notify(err.message || 'Error generando retos temáticos', 'error');
    } finally {
      ytUI.loadingFormats = false;
      renderCurrentView();
    }
  },
  ytSetArenaMode(mode) {
    ytUI.arenaMode = mode === 'roulette' ? 'roulette' : 'tournament';
    renderCurrentView();
  },
  ytSetArenaFilter(f) {
    ytUI.arenaFilter = f;
    ytUI.tournament = null;
    ytUI.rouletteWinnerId = null;
    ytUI.roulettePreviewId = null;
    renderCurrentView();
  },
  ytToggleCleanMode(open) {
    ytUI.cleanMode = Boolean(open);
    if (ytUI.cleanMode) {
      state.currentView = 'youtube';
      ytUI.tab = 'arena';
    }
    renderCurrentView();
  },
  ytStartTournament() {
    const pool = getArenaFilteredPool();
    if (pool.length < 4) {
      return notify('Necesitas al menos 4 juegos en este filtro para iniciar el torneo', 'error');
    }
    const size = pool.length >= 8 ? 8 : 4;
    const shuffled = pool.slice().sort(() => Math.random() - 0.5).slice(0, size);
    const pairs = [];
    for (let i = 0; i < shuffled.length; i += 2) {
      pairs.push([String(shuffled[i].id), String(shuffled[i + 1].id)]);
    }
    ytUI.tournament = {
      size,
      pairs,
      matchIndex: 0,
      nextRound: [],
      winnerId: null
    };
    renderCurrentView();
  },
  ytPickTournamentWinner(gameId) {
    const t = ytUI.tournament;
    if (!t || t.winnerId) return;
    playSfx('tap');
    t.nextRound.push(String(gameId));
    if (t.matchIndex + 1 < t.pairs.length) {
      t.matchIndex++;
    } else if (t.nextRound.length === 1) {
      t.winnerId = t.nextRound[0];
      const champ = getGameById(t.winnerId);
      celebrate(Boolean(champ && isNintendo(champ)));
    } else {
      const nextPairs = [];
      for (let i = 0; i < t.nextRound.length; i += 2) {
        nextPairs.push([t.nextRound[i], t.nextRound[i + 1]]);
      }
      t.pairs = nextPairs;
      t.matchIndex = 0;
      t.nextRound = [];
    }
    renderCurrentView();
  },
  ytSpinRoulette() {
    if (ytUI.rouletteSpinning) return;
    const pool = getArenaFilteredPool();
    if (!pool.length) return notify('No hay juegos disponibles en este filtro', 'error');

    ytUI.rouletteSpinning = true;
    ytUI.rouletteWinnerId = null;
    const totalTicks = 18;
    let tick = 0;

    const step = () => {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      ytUI.roulettePreviewId = String(pick.id);
      playSfx('tick', { pitch: 1.25 - (tick / totalTicks) * 0.4 });
      tick++;
      if (tick >= totalTicks) {
        ytUI.rouletteSpinning = false;
        ytUI.rouletteWinnerId = String(pick.id);
        renderCurrentView();
        celebrate(isNintendo(pick));
        return;
      }
      renderCurrentView();
      const delay = 65 + Math.round((tick * tick) * 1.15);
      setTimeout(step, delay);
    };
    step();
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
      box.innerHTML = (res.summary ? `<p class="text-xs font-semibold text-violet-300">${esc(res.summary)}</p>` : '') +
        `<div class="grid grid-cols-1 md:grid-cols-3 gap-3">${matches.map((m) => {
          const g = getGameById(m.id);
          if (!g) return '';
          return `<div onclick="PlatDex.openGame('${esc(g.id)}')" class="p-3.5 rounded-xl bg-[#111524] hover:bg-[#1E2640] border border-white/10 flex items-center gap-3 cursor-pointer transition">
            <div class="w-11 aspect-[2/3] rounded overflow-hidden shrink-0">${renderCover(g, 'w-full h-full')}</div>
            <div class="min-w-0"><p class="text-xs font-bold text-slate-100 truncate">${esc(g.title)}</p><p class="text-[11px] text-slate-400 mt-0.5 line-clamp-2">${esc(m.reason)}</p></div>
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
      box.innerHTML = `<div class="p-4 rounded-xl bg-[#111524] border border-amber-400/35 space-y-2 text-xs">
        <p class="text-sm font-extrabold text-amber-300 uppercase">${esc(res.verdict || 'Veredicto')}</p>
        <p class="text-slate-100 leading-relaxed">${esc(res.summary || '')}</p>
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
        return `<div onclick="PlatDex.openGame('${esc(g.id)}')" class="p-3.5 rounded-xl bg-[#111524] hover:bg-[#1E2640] border border-white/10 flex items-center gap-3 cursor-pointer transition">
          <div class="w-11 aspect-[2/3] rounded overflow-hidden shrink-0">${renderCover(g, 'w-full h-full')}</div>
          <div class="min-w-0"><span class="text-[10px] font-bold text-violet-300 uppercase">${esc(p.tag)}</span><p class="text-xs font-bold text-slate-100 truncate">${esc(g.title)}</p><p class="text-[11px] text-slate-400 line-clamp-2">${esc(p.reason)}</p></div>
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
  pullCloudNow() {
    openConfirmSheet({
      title: 'Traer versión de Google Drive',
      message: 'Se descargará el estado guardado en PlatDex_CloudState.json y reemplazará los datos locales de este dispositivo.',
      confirmLabel: 'Descargar ahora',
      onConfirm: async () => {
        notify('Descargando datos desde Google Drive...');
        try {
          const res = await pullCloudStateIfNewer(0, true);
          renderCurrentView();
          if (res.action === 'pulled') notify('Datos restaurados desde Google Drive', 'success');
          else notify('Aún no había archivo de nube en Google Drive');
        } catch (err) {
          notify(err.message || 'Error descargando de Google Drive', 'error');
        }
      }
    });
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
      if (res && Array.isArray(res.games)) {
        state.games = res.games;
        res.games.forEach((gm) => {
          if (typeof gm.hasPlatinum === 'boolean') {
            setGameMeta(gm.id, { noPlatinum: !gm.hasPlatinum });
          }
        });
      }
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
          <h3 class="text-base font-bold text-slate-100">Agregar videojuego</h3>
          <button type="button" onclick="PlatDex.closeModal()" class="text-slate-400">${icon('x', 'w-4 h-4')}</button>
        </div>
        <form onsubmit="PlatDex.submitNewGame(event)" class="space-y-3.5">
          <input type="text" id="ng-title" required placeholder="Nombre del juego..." class="pd-input w-full">
          <div class="grid grid-cols-2 gap-3">
            <select id="ng-platform" class="pd-input">${PLATFORMS.map((p) => `<option value="${p}">${p}</option>`).join('')}</select>
            <select id="ng-status" class="pd-input">${STATUSES.map((s) => `<option value="${s}">${s}</option>`).join('')}</select>
          </div>
          <label class="flex items-center gap-2 p-3 rounded-xl bg-violet-600/15 border border-violet-400/30 text-xs text-slate-100 cursor-pointer">
            <input type="checkbox" id="ng-ai" checked class="accent-violet-600 w-4 h-4">
            <span>Autollenar horas, dificultad, alertas y carátula con Gemini AI</span>
          </label>
          <button type="submit" id="ng-submit" class="w-full py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 hover:text-white text-white text-xs font-bold transition">Guardar juego</button>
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


document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && ytUI.cleanMode) {
    window.PlatDex.ytToggleCleanMode(false);
  }
  if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
    const gs = document.getElementById('global-search');
    if (gs && window.innerWidth >= 1024) {
      e.preventDefault();
      gs.focus();
    }
  }
});

// Bootstrapping
async function init() {
  renderSidebar();
  const hasLocal = await loadState();
  applyVisualPreferences();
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
      loader.innerHTML = `<div class="pd-card p-6 max-w-md mx-auto text-center space-y-2 border-rose-400/40"><p class="text-sm font-bold text-rose-400">Error de conexión</p><p class="text-xs text-slate-400">${esc(err.message)}</p></div>`;
    }
  }
}

init();

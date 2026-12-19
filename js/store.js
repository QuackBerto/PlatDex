import { callApi } from './api.js';

const DB_NAME = 'PlatDexDB_v1';
const STORE_NAME = 'app_state';
const LS_FALLBACK_KEY = 'platdex_state_v3';

const LEGACY_GENERIC_CHECKLIST_TEXTS = new Set([
  'terminar la historia principal',
  'conseguir todos los coleccionables',
  'completar misiones secundarias',
  'asegurar trofeos perdibles',
  'completar desafíos especiales',
  'completar desafios especiales',
  'conseguir el resto de trofeos',
  'obtener el platino'
]);

export const state = {
  // Remote synced data (Google Sheets / PSN / Gemini)
  games: [],
  psnProfile: null,
  curatorPS: null,
  curatorSW: null,

  // Local + Google Drive Cloud synced modules (IndexedDB + PlatDex_CloudState.json)
  profile: {
    name: 'lQuackBertol',
    avatar: '',
    weeklyHours: 10
  },
  preferences: {
    bgMode: 'obsidian',
    trophyBgMode: 'inherit',
    bgCustomUrl: '',
    bgCustomDataUrl: '',
    bgOpacity: 34,
    bgBlur: 16,
    glassMode: false,
    soundEnabled: true,
    soundStyle: 'console',
    soundVolume: 55
  },
  gameMeta: {},
  trophiesByGame: {},
  trophyMetaByGame: {},
  checklistsByGame: {},
  checklistMetaByGame: {},
  roadmapsByGame: {},
  guidesByGame: {},
  trophyGuidesByGame: {},
  goals: [],
  journal: [],
  physical: [],
  wishlist: [],
  collections: [],
  activity: [],
  ytRadarCache: {},
  ytEvalCache: [],
  ytFormatsCache: {},

  // Live session timer persisted across reloads: { gameId, gameTitle, startedAt, accumulatedMs, running }
  activeSession: null,

  // Cloud sync metadata (Google Drive)
  cloudMeta: {
    updatedAt: 0,
    lastSyncedAt: 0,
    status: 'idle', // idle | syncing | saving | synced | offline | error
    error: ''
  },

  // UI transient state
  currentView: 'dashboard',
  activeGameId: null,
  activeGameTab: 'summary',
  sidebarCollapsed: false,
  libraryFilters: {
    search: '',
    platform: 'all',
    status: 'all',
    genre: 'all',
    difficulty: 'all',
    duration: 'all',
    progress: 'all',
    favoriteOnly: false,
    sort: 'default',
    viewMode: 'grid',
    limit: 40
  },
  trophyRoomMode: 'grid',
  trophyRoomFilter: { eco: 'PS', year: 'all', diff: 'all', search: '', sort: 'recent' }
};

let cloudSaveTimer = null;
let cloudPushInFlight = false;
let cloudPushQueued = false;
const cloudListeners = new Set();

export function onCloudStatusChange(fn) {
  if (typeof fn === 'function') cloudListeners.add(fn);
  return () => cloudListeners.delete(fn);
}

function emitCloudStatus() {
  cloudListeners.forEach((fn) => {
    try { fn(state.cloudMeta); } catch (e) {}
  });
}

function setCloudStatus(status, error = '') {
  state.cloudMeta.status = status;
  state.cloudMeta.error = error;
  emitCloudStatus();
}

function isLegacyGenericItem(it) {
  if (!it || it.aiGenerated || it.custom) return false;
  const idStr = String(it.id || '');
  const txt = String(it.text || '').trim().toLowerCase();
  return /^def_\d+$/.test(idStr) || LEGACY_GENERIC_CHECKLIST_TEXTS.has(txt);
}

function cleanLegacyChecklistsMap(map) {
  if (!map || typeof map !== 'object') return { map: {}, changed: false };
  let changed = false;
  const cleaned = {};
  Object.keys(map).forEach((gameId) => {
    const arr = map[gameId];
    if (!Array.isArray(arr)) return;
    const kept = arr.filter((it) => !isLegacyGenericItem(it));
    if (kept.length !== arr.length) changed = true;
    if (kept.length > 0) cleaned[gameId] = kept;
  });
  return { map: cleaned, changed };
}

function openDB() {
  return new Promise((resolve) => {
    if (!window.indexedDB) return resolve(null);
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

export function getCloudSyncPayload() {
  return {
    version: 6,
    cloudUpdatedAt: state.cloudMeta.updatedAt || Date.now(),
    profile: state.profile,
    preferences: state.preferences,
    gameMeta: state.gameMeta,
    trophiesByGame: state.trophiesByGame,
    trophyMetaByGame: state.trophyMetaByGame,
    checklistsByGame: state.checklistsByGame,
    checklistMetaByGame: state.checklistMetaByGame,
    roadmapsByGame: state.roadmapsByGame,
    guidesByGame: state.guidesByGame,
    trophyGuidesByGame: state.trophyGuidesByGame,
    goals: state.goals,
    journal: state.journal,
    physical: state.physical,
    wishlist: state.wishlist,
    collections: state.collections,
    activity: state.activity.slice(0, 120),
    ytRadarCache: state.ytRadarCache,
    ytEvalCache: state.ytEvalCache.slice(0, 20),
    ytFormatsCache: state.ytFormatsCache
  };
}

function hasRichLocalData() {
  return Boolean(
    Object.keys(state.gameMeta).length ||
    Object.keys(state.trophiesByGame).length ||
    Object.keys(state.checklistsByGame).length ||
    Object.keys(state.guidesByGame).length ||
    Object.keys(state.trophyGuidesByGame).length ||
    Object.keys(state.roadmapsByGame).length ||
    state.goals.length ||
    state.journal.length ||
    state.physical.length ||
    state.wishlist.length ||
    state.collections.length
  );
}

function applyCloudPayload(data) {
  if (!data || typeof data !== 'object') return false;
  if (data.profile) state.profile = { ...state.profile, ...data.profile };
  if (data.preferences) state.preferences = { ...state.preferences, ...data.preferences };
  if (data.gameMeta) state.gameMeta = data.gameMeta;
  if (data.trophiesByGame) state.trophiesByGame = data.trophiesByGame;
  if (data.trophyMetaByGame) state.trophyMetaByGame = data.trophyMetaByGame;
  if (data.checklistsByGame) state.checklistsByGame = cleanLegacyChecklistsMap(data.checklistsByGame).map;
  if (data.checklistMetaByGame) state.checklistMetaByGame = data.checklistMetaByGame;
  if (data.roadmapsByGame) state.roadmapsByGame = data.roadmapsByGame;
  if (data.guidesByGame) state.guidesByGame = data.guidesByGame;
  if (data.trophyGuidesByGame) state.trophyGuidesByGame = data.trophyGuidesByGame;
  if (Array.isArray(data.goals)) state.goals = data.goals;
  if (Array.isArray(data.journal)) state.journal = data.journal;
  if (Array.isArray(data.physical)) state.physical = data.physical;
  if (Array.isArray(data.wishlist)) state.wishlist = data.wishlist;
  if (Array.isArray(data.collections)) state.collections = data.collections;
  if (Array.isArray(data.activity)) state.activity = data.activity;
  if (data.ytRadarCache && typeof data.ytRadarCache === 'object') state.ytRadarCache = data.ytRadarCache;
  if (Array.isArray(data.ytEvalCache)) state.ytEvalCache = data.ytEvalCache;
  if (data.ytFormatsCache && typeof data.ytFormatsCache === 'object') state.ytFormatsCache = data.ytFormatsCache;

  const ts = Number(data.cloudUpdatedAt || data.savedAt) || Date.now();
  state.cloudMeta.updatedAt = ts;
  state.cloudMeta.lastSyncedAt = ts;
  return true;
}

function getPersistablePayload() {
  return {
    version: 6,
    savedAt: Date.now(),
    cloudUpdatedAt: state.cloudMeta.updatedAt || 0,
    lastCloudSync: state.cloudMeta.lastSyncedAt || 0,
    games: state.games,
    psnProfile: state.psnProfile,
    curatorPS: state.curatorPS,
    curatorSW: state.curatorSW,
    profile: state.profile,
    preferences: state.preferences,
    gameMeta: state.gameMeta,
    trophiesByGame: state.trophiesByGame,
    trophyMetaByGame: state.trophyMetaByGame,
    checklistsByGame: state.checklistsByGame,
    checklistMetaByGame: state.checklistMetaByGame,
    roadmapsByGame: state.roadmapsByGame,
    guidesByGame: state.guidesByGame,
    trophyGuidesByGame: state.trophyGuidesByGame,
    goals: state.goals,
    journal: state.journal,
    physical: state.physical,
    wishlist: state.wishlist,
    collections: state.collections,
    activity: state.activity.slice(0, 120),
    ytRadarCache: state.ytRadarCache,
    ytEvalCache: state.ytEvalCache.slice(0, 20),
    ytFormatsCache: state.ytFormatsCache,
    activeSession: state.activeSession
  };
}

async function writeLocalOnly() {
  const payload = getPersistablePayload();
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify({
      savedAt: payload.savedAt,
      cloudUpdatedAt: payload.cloudUpdatedAt,
      profile: payload.profile,
      games: payload.games,
      psnProfile: payload.psnProfile,
      activeSession: payload.activeSession
    }));
  } catch (e) {}
  try {
    const db = await openDB();
    if (!db) {
      localStorage.setItem(LS_FALLBACK_KEY + '_full', JSON.stringify(payload));
      return;
    }
    await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, 'main');
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    });
  } catch (e) {
    console.warn('Error saving to IndexedDB:', e);
  }
}

export function scheduleCloudSave(delayMs = 2400) {
  clearTimeout(cloudSaveTimer);
  cloudSaveTimer = setTimeout(() => {
    pushCloudStateNow({ silent: true }).catch(() => {});
  }, delayMs);
}

export async function pushCloudStateNow(options = {}) {
  const silent = Boolean(options.silent);
  if (cloudPushInFlight) {
    cloudPushQueued = true;
    return false;
  }
  cloudPushInFlight = true;
  setCloudStatus('saving');
  try {
    if (!state.cloudMeta.updatedAt) state.cloudMeta.updatedAt = Date.now();
    const payload = getCloudSyncPayload();
    const res = await callApi('guardarEstadoNube', [payload]);
    const ts = Number((res && res.cloudUpdatedAt) || payload.cloudUpdatedAt);
    state.cloudMeta.updatedAt = ts;
    state.cloudMeta.lastSyncedAt = ts;
    setCloudStatus('synced');
    await writeLocalOnly();
    return true;
  } catch (err) {
    const msg = (err && err.message) || 'Error guardando en Drive';
    setCloudStatus(navigator.onLine ? 'error' : 'offline', msg);
    if (!silent) throw err;
    return false;
  } finally {
    cloudPushInFlight = false;
    if (cloudPushQueued) {
      cloudPushQueued = false;
      scheduleCloudSave(1200);
    }
  }
}

export async function pullCloudStateIfNewer(serverUpdatedAt = 0, force = false) {
  const remoteTs = Number(serverUpdatedAt) || 0;
  const localTs = Number(state.cloudMeta.updatedAt) || 0;

  // Caso 1: La nube tiene datos más recientes (o el usuario pidió bajar explícitamente)
  if (force || (remoteTs > 0 && remoteTs > localTs)) {
    setCloudStatus('syncing');
    try {
      const cloudData = await callApi('cargarEstadoNube', []);
      if (cloudData && typeof cloudData === 'object') {
        const cloudTs = Number(cloudData.cloudUpdatedAt || cloudData.savedAt) || Date.now();
        if (force || cloudTs > localTs) {
          applyCloudPayload(cloudData);
          await writeLocalOnly();
          setCloudStatus('synced');
          return { action: 'pulled', updatedAt: cloudTs };
        }
      }
      setCloudStatus('synced');
      return { action: 'noop' };
    } catch (err) {
      setCloudStatus(navigator.onLine ? 'error' : 'offline', err.message || '');
      if (force) throw err;
      return { action: 'error' };
    }
  }

  // Caso 2: Este dispositivo tiene cambios más recientes que Drive (o Drive aún está vacío)
  if ((localTs > remoteTs && hasRichLocalData()) || (remoteTs === 0 && hasRichLocalData())) {
    if (!state.cloudMeta.updatedAt) state.cloudMeta.updatedAt = Date.now();
    const pushed = await pushCloudStateNow({ silent: true });
    return { action: pushed ? 'pushed' : 'error' };
  }

  setCloudStatus('synced');
  return { action: 'noop' };
}

export async function saveState(options = {}) {
  const skipCloud = Boolean(options && options.skipCloud);
  if (!skipCloud) {
    state.cloudMeta.updatedAt = Date.now();
  }
  await writeLocalOnly();
  if (!skipCloud) {
    scheduleCloudSave(2400);
  }
}

export async function loadState() {
  let payload = null;
  try {
    const db = await openDB();
    if (db) {
      payload = await new Promise((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get('main');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => resolve(null);
      });
    }
  } catch (e) {}

  if (!payload) {
    try {
      const raw = localStorage.getItem(LS_FALLBACK_KEY + '_full') || localStorage.getItem(LS_FALLBACK_KEY);
      if (raw) payload = JSON.parse(raw);
    } catch (e) {}
  }

  let needsResave = false;
  if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.games)) state.games = payload.games;
    if (payload.psnProfile) state.psnProfile = payload.psnProfile;
    if (payload.curatorPS) state.curatorPS = payload.curatorPS;
    if (payload.curatorSW) state.curatorSW = payload.curatorSW;
    if (payload.profile) state.profile = { ...state.profile, ...payload.profile };
    if (payload.preferences) state.preferences = { ...state.preferences, ...payload.preferences };
    if (payload.gameMeta) state.gameMeta = payload.gameMeta;
    if (payload.trophiesByGame) state.trophiesByGame = payload.trophiesByGame;
    if (payload.trophyMetaByGame) state.trophyMetaByGame = payload.trophyMetaByGame;
    if (payload.checklistsByGame) {
      const res = cleanLegacyChecklistsMap(payload.checklistsByGame);
      state.checklistsByGame = res.map;
      if (res.changed) needsResave = true;
    }
    if (payload.checklistMetaByGame) state.checklistMetaByGame = payload.checklistMetaByGame;
    if (payload.roadmapsByGame) state.roadmapsByGame = payload.roadmapsByGame;
    if (payload.guidesByGame) state.guidesByGame = payload.guidesByGame;
    if (payload.trophyGuidesByGame) state.trophyGuidesByGame = payload.trophyGuidesByGame;
    if (Array.isArray(payload.goals)) state.goals = payload.goals;
    if (Array.isArray(payload.journal)) state.journal = payload.journal;
    if (Array.isArray(payload.physical)) state.physical = payload.physical;
    if (Array.isArray(payload.wishlist)) state.wishlist = payload.wishlist;
    if (Array.isArray(payload.collections)) state.collections = payload.collections;
    if (Array.isArray(payload.activity)) state.activity = payload.activity;
    if (payload.ytRadarCache && typeof payload.ytRadarCache === 'object') state.ytRadarCache = payload.ytRadarCache;
    if (Array.isArray(payload.ytEvalCache)) state.ytEvalCache = payload.ytEvalCache;
    if (payload.ytFormatsCache && typeof payload.ytFormatsCache === 'object') state.ytFormatsCache = payload.ytFormatsCache;
    if (payload.activeSession && payload.activeSession.gameId) state.activeSession = payload.activeSession;
    state.cloudMeta.updatedAt = Number(payload.cloudUpdatedAt || payload.savedAt) || 0;
    state.cloudMeta.lastSyncedAt = Number(payload.lastCloudSync) || 0;
  }

  if (needsResave) {
    await writeLocalOnly();
  }
  return Boolean(payload && state.games.length > 0);
}

export function exportBackupJson() {
  return JSON.stringify(getPersistablePayload(), null, 2);
}

export async function importBackupJson(jsonText) {
  const data = JSON.parse(jsonText);
  if (!data || typeof data !== 'object' || !Array.isArray(data.games)) {
    throw new Error('El archivo JSON no tiene un formato válido de PlatDex.');
  }
  state.games = data.games;
  if (data.psnProfile) state.psnProfile = data.psnProfile;
  if (data.curatorPS) state.curatorPS = data.curatorPS;
  if (data.curatorSW) state.curatorSW = data.curatorSW;
  applyCloudPayload(data);
  await saveState();
}

export function logActivity(type, text, gameId = null) {
  state.activity.unshift({
    id: String(Date.now()) + Math.random().toString(36).slice(2, 6),
    type,
    text,
    gameId,
    date: new Date().toISOString()
  });
  if (state.activity.length > 100) state.activity.length = 100;
  saveState();
}

export function getGameById(id) {
  return state.games.find((g) => String(g.id) === String(id)) || null;
}

export function getGameMeta(id) {
  return state.gameMeta[String(id)] || {};
}

export function setGameMeta(id, patch) {
  const k = String(id);
  state.gameMeta[k] = { ...(state.gameMeta[k] || {}), ...patch };
  saveState();
}

// ==================== GUÍAS, CHECKLISTS Y MINI-GUÍAS (IndexedDB + Drive) ====================

export function normalizeTrophyKey(name) {
  return String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

export function getGameGuide(gameId) {
  return state.guidesByGame[String(gameId)] || null;
}

export function setGameGuide(gameId, guide) {
  state.guidesByGame[String(gameId)] = guide;
  saveState();
}

export function getTrophyGuide(gameId, trophy) {
  if (!trophy) return null;
  const map = state.trophyGuidesByGame[String(gameId)];
  if (!map) return null;
  const idKey = String(trophy.id || '');
  if (idKey && map[idKey]) return map[idKey];
  const nameKey = 'name_' + normalizeTrophyKey(trophy.name);
  if (nameKey !== 'name_' && map[nameKey]) return map[nameKey];
  return null;
}

export function setTrophyGuide(gameId, trophy, guide) {
  const gk = String(gameId);
  if (!state.trophyGuidesByGame[gk]) state.trophyGuidesByGame[gk] = {};
  const idKey = String((trophy && trophy.id) || '');
  const nameKey = 'name_' + normalizeTrophyKey(trophy && trophy.name);
  if (idKey) state.trophyGuidesByGame[gk][idKey] = guide;
  if (nameKey !== 'name_') state.trophyGuidesByGame[gk][nameKey] = guide;
  saveState();
}

export function getChecklistMeta(gameId) {
  return state.checklistMetaByGame[String(gameId)] || null;
}

export function setChecklistMeta(gameId, meta) {
  state.checklistMetaByGame[String(gameId)] = meta;
  saveState();
}

export function getTrophyMeta(gameId) {
  return state.trophyMetaByGame[String(gameId)] || null;
}

export function setTrophyMeta(gameId, meta) {
  state.trophyMetaByGame[String(gameId)] = meta;
  saveState();
}

export function getSessionElapsedMs(session = state.activeSession) {
  if (!session) return 0;
  const base = Number(session.accumulatedMs) || 0;
  if (session.running && session.startedAt) {
    return base + Math.max(0, Date.now() - Number(session.startedAt));
  }
  return base;
}

export function formatDurationClock(ms) {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}


export function isNoPlatPs(g) {
  if (!g || isNintendo(g)) return false;
  const plat = String(g.platform || '').toLowerCase();
  const isPs = plat.includes('ps5') || plat.includes('ps4') || plat.includes('playstation') || plat.includes('vita') || plat.includes('ps3');
  if (!isPs) return false;

  const meta = getGameMeta(g.id);
  if (meta && meta.noPlatinum === true) return true;
  if (meta && meta.noPlatinum === false) return false;

  if (g.hasPlatinum === false || g.noPlatinum === true) return true;
  if (g.hasPlatinum === true || g.noPlatinum === false) return false;

  const alertsStr = String(g.alerts || '').toLowerCase();
  if (alertsStr.includes('sin platino') || alertsStr.includes('no platino') || alertsStr.includes('100% ps')) {
    return true;
  }

  const trophies = state.trophiesByGame[String(g.id)];
  if (Array.isArray(trophies) && trophies.length > 0) {
    return !trophies.some((t) => t && t.type === 'platinum');
  }

  return false;
}

export function isNintendo(g) {
  return String((g && g.platform) || '').toLowerCase().includes('switch');
}

export function isCompleted(g) {
  return g && (g.status === 'Platinado' || g.status === '100% Completado' || g.status === 'Completado');
}

export function getRealDate(g) {
  if (!g) return null;
  let raw = g.completedDate || g.lastUpdated || '';
  if (!raw && g.psnMeta) {
    if (typeof g.psnMeta === 'string') {
      const trimmed = g.psnMeta.trim();
      if (trimmed.includes('|')) {
        const parts = trimmed.split('|');
        raw = String(parts[2] || '').trim();
      } else if (trimmed.startsWith('{')) {
        try {
          const m = JSON.parse(trimmed);
          raw = m.lastUpdatedDateTime || m.completedDate || '';
        } catch (e) {}
      }
    } else if (typeof g.psnMeta === 'object') {
      raw = g.psnMeta.lastUpdatedDateTime || g.psnMeta.completedDate || '';
    }
  }
  if (!raw) return null;
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

export function getPlayerStats() {
  const games = state.games;
  const total = games.length;
  const plats = games.filter((g) => !isNintendo(g) && !isNoPlatPs(g) && g.status === 'Platinado').length;
  const nintendo100 = games.filter((g) => isNintendo(g) && g.status === '100% Completado').length;
  const psNoPlat100 = games.filter((g) => isNoPlatPs(g) && g.status === '100% Completado').length;
  const full100 = games.filter((g) => g.status === '100% Completado').length;
  const story = games.filter((g) => g.status === 'Completado').length;
  const completed = plats + full100 + story;
  const playing = games.filter((g) => g.status === 'Jugando').length;
  const pending = games.filter((g) => g.status === 'Pendiente' || g.status === 'En pausa').length;
  const abandoned = games.filter((g) => g.status === 'Abandonado').length;
  const activePool = total - abandoned;
  const completionRate = activePool > 0 ? ((completed / activePool) * 100).toFixed(1) : '0.0';

  const hoursPlayed = games.reduce((sum, g) => {
    const m = getGameMeta(g.id);
    if (Number(m.hoursPlayed) > 0) return sum + Number(m.hoursPlayed);
    if (isCompleted(g)) return sum + (Number(g.duration) || 0);
    return sum + Math.round(((Number(g.duration) || 0) * (Number(g.progress) || 0)) / 100);
  }, 0);

  // PlatDex XP & Level System
  const xp = (plats * 300) + (full100 * 250) + (story * 120) + Math.round(hoursPlayed * 2);
  const level = Math.max(1, Math.floor(Math.sqrt(xp / 120)) + 1);
  const nextLvlXp = Math.pow(level, 2) * 120;
  const prevLvlXp = Math.pow(level - 1, 2) * 120;
  const levelProgress = nextLvlXp > prevLvlXp ? Math.min(100, Math.round(((xp - prevLvlXp) / (nextLvlXp - prevLvlXp)) * 100)) : 100;

  return {
    total, plats, nintendo100, psNoPlat100, full100, story, completed, playing, pending, abandoned,
    completionRate, hoursPlayed, xp, level, levelProgress
  };
}

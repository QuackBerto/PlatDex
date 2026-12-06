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

  // Local rich modules (persisted in IndexedDB + Backup JSON)
  profile: {
    name: 'lQuackBertol',
    avatar: '',
    weeklyHours: 10
  },
  // Extended per-game metadata: { [gameId]: { genre, releaseDate, developer, hoursPlayed, rating, favorite, format, saga, personalNotes } }
  gameMeta: {},
  // Per-game trophy lists (synced from PSN, generated with AI, or manually managed):
  // { [gameId]: [ { id, name, detail, type, category, quickTip, targetCount, rarity, earned, earnedDate, icon, dlc, missable, online, hidden, custom, aiGenerated } ] }
  trophiesByGame: {},
  // Per-game trophy list metadata (AI note, grounded sources, enrichment status):
  // { [gameId]: { note, sources, grounded, generatedAt, sourceType, enrichedAt } }
  trophyMetaByGame: {},
  // Per-game platinum checklist with collectible counters:
  // { [gameId]: [ { id, category, text, detail, missable, targetCount, currentCount, done, linkedTrophyId, aiGenerated, custom } ] }
  checklistsByGame: {},
  // Per-game checklist metadata (grounded sources, timestamp):
  // { [gameId]: { sources, grounded, generatedAt } }
  checklistMetaByGame: {},
  // Per-game roadmap completion state (steps & subtasks): { [gameId]: { step_1: true, step_1_t_0: true, ... } }
  roadmapsByGame: {},
  // Per-game AI full platinum/100% guides (grounded with Google Search):
  // { [gameId]: { gameTitle, platform, isNintendo, overview, roadmap, sources, grounded, generatedAt } }
  guidesByGame: {},
  // Per-game individual trophy/milestone AI mini-guides:
  // { [gameId]: { [trophyKey]: { trophyName, missable, missableNote, difficulty, location, steps, proTip, suggestedCounter, sources, grounded, generatedAt } } }
  trophyGuidesByGame: {},
  // Goals: [ { id, title, target, current, unit, category, createdAt } ]
  goals: [],
  // Gaming Journal: [ { id, gameId, gameTitle, date, hours, summary, trophiesEarned, notes } ]
  journal: [],
  // Physical Collection: [ { id, title, platform, edition, condition, hasBox, hasManual, price, buyDate, store, estValue } ]
  physical: [],
  // Wishlist: [ { id, title, platform, currentPrice, targetPrice, priority, releaseDate, purchased, boughtPrice, boughtDate } ]
  wishlist: [],
  // Custom Collections & Sagas: [ { id, name, type, gameIds: [] } ]
  collections: [],
  // Activity timeline: [ { id, type, text, date, gameId } ]
  activity: [],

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
    sort: 'default',
    viewMode: 'grid',
    limit: 40
  },
  trophyRoomMode: 'grid',
  trophyRoomFilter: { eco: 'all', year: 'all', diff: 'all', search: '', sort: 'recent' }
};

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

function getPersistablePayload() {
  return {
    version: 5,
    savedAt: Date.now(),
    games: state.games,
    psnProfile: state.psnProfile,
    curatorPS: state.curatorPS,
    curatorSW: state.curatorSW,
    profile: state.profile,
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
    activity: state.activity.slice(0, 120)
  };
}

export async function saveState() {
  const payload = getPersistablePayload();
  try {
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify({
      savedAt: payload.savedAt,
      profile: payload.profile,
      games: payload.games,
      psnProfile: payload.psnProfile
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
  }

  if (needsResave) {
    await saveState();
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
  if (data.profile) state.profile = { ...state.profile, ...data.profile };
  if (data.gameMeta) state.gameMeta = data.gameMeta;
  if (data.trophiesByGame) state.trophiesByGame = data.trophiesByGame;
  if (data.trophyMetaByGame) state.trophyMetaByGame = data.trophyMetaByGame;
  if (data.checklistsByGame) {
    state.checklistsByGame = cleanLegacyChecklistsMap(data.checklistsByGame).map;
  }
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

// ==================== GUÍAS, CHECKLISTS Y MINI-GUÍAS (IndexedDB) ====================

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
    try {
      const m = typeof g.psnMeta === 'string' ? JSON.parse(g.psnMeta) : g.psnMeta;
      raw = m.lastUpdatedDateTime || m.completedDate || '';
    } catch (e) {}
  }
  if (!raw) return null;
  const d = new Date(raw);
  return isNaN(d.getTime()) ? null : d;
}

export function getPlayerStats() {
  const games = state.games;
  const total = games.length;
  const plats = games.filter((g) => !isNintendo(g) && g.status === 'Platinado').length;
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
    total, plats, full100, story, completed, playing, pending, abandoned,
    completionRate, hoursPlayed, xp, level, levelProgress
  };
}

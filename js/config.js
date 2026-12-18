export const APP_VERSION = '3.2';

export const API_URL = 'https://script.google.com/macros/s/AKfycbzBXQnyg0p0FShNtsG9YUWHNWI8SfVuLbypxJO_yxUcZw6ELPL-cD0R2brV5zGUYFqw0Q/exec';

export const PLATFORMS = ['PS5', 'PS4', 'Switch', 'Switch 2', 'PC', 'Otro'];

export const STATUSES = [
  'Pendiente',
  'Jugando',
  'En pausa',
  'Completado',
  'Platinado',
  '100% Completado',
  'Abandonado'
];

export const STATUS_META = {
  'Pendiente': { label: 'Pendiente', color: 'text-[#9892B0]', bg: 'bg-[#221E36]', border: 'border-white/10' },
  'Jugando': { label: 'Jugando', color: 'text-[#C4B5FD]', bg: 'bg-[#7C3AED]/25', border: 'border-[#8B5CF6]/45' },
  'En pausa': { label: 'En pausa', color: 'text-amber-300', bg: 'bg-amber-500/15', border: 'border-amber-400/35' },
  'Completado': { label: 'Completado', color: 'text-indigo-300', bg: 'bg-indigo-500/20', border: 'border-indigo-400/35' },
  'Platinado': { label: 'Platino conseguido', color: 'text-sky-300', bg: 'bg-sky-500/20', border: 'border-sky-400/45' },
  '100% Completado': { label: '100% completado', color: 'text-emerald-300', bg: 'bg-emerald-500/20', border: 'border-emerald-400/40' },
  'Abandonado': { label: 'Abandonado', color: 'text-rose-300', bg: 'bg-rose-500/15', border: 'border-rose-400/35' }
};

export const CHECKLIST_CATEGORIES = [
  'Coleccionables',
  'Perdibles',
  'Jefes',
  'Historia',
  'Misiones secundarias',
  'Combate / Habilidades',
  'Online / Coop',
  'Post-game / Farmeo',
  'General'
];

// Navegación v3.2 — Limpia y directa, sin relleno
export const NAV_GROUPS = [
  {
    title: '',
    items: [
      { id: 'dashboard', label: 'Inicio', icon: 'home', match: ['dashboard'] },
      { id: 'library', label: 'Biblioteca', icon: 'grid', match: ['library', 'game-detail'] },
      { id: 'backlog', label: 'Backlog', icon: 'layers', match: ['backlog', 'planner', 'goals'] },
      { id: 'profile', label: 'Mi Perfil', icon: 'trophy', match: ['profile', 'trophy-room'] },
      { id: 'stats', label: 'Estadísticas', icon: 'chart', match: ['stats', 'rankings', 'wrapped'] },
      { id: 'youtube', label: 'Radar YouTube', icon: 'video', match: ['youtube'] },
      { id: 'ai', label: 'Copiloto IA', icon: 'cpu', match: ['ai'] }
    ]
  }
];

export const DEFAULT_ROADMAP_STEPS = [];
export const DEFAULT_CHECKLIST_ITEMS = [];

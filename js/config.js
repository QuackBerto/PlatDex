export const APP_VERSION = '3.0';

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
  'Pendiente': { label: 'Pendiente', color: 'text-slate-300', bg: 'bg-slate-800/80', border: 'border-white/10' },
  'Jugando': { label: 'Jugando', color: 'text-sky-300', bg: 'bg-sky-500/20', border: 'border-sky-400/40' },
  'En pausa': { label: 'En pausa', color: 'text-amber-300', bg: 'bg-amber-500/15', border: 'border-amber-400/35' },
  'Completado': { label: 'Completado', color: 'text-violet-300', bg: 'bg-violet-500/20', border: 'border-violet-400/35' },
  'Platinado': { label: 'Platino conseguido', color: 'text-cyan-300', bg: 'bg-gradient-to-r from-blue-600/30 to-violet-600/30', border: 'border-cyan-400/50' },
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

// Navegación v3.0 — Enfocada 100% en el compañero de completismo (sin Mi colección ni Journal)
export const NAV_GROUPS = [
  {
    title: 'Compañero',
    items: [
      { id: 'profile', label: 'Mi Perfil y Salón', icon: 'trophy', match: ['profile', 'trophy-room'] },
      { id: 'dashboard', label: 'En Vivo', icon: 'home', match: ['dashboard'] },
      { id: 'library', label: 'Mi Biblioteca', icon: 'grid', match: ['library', 'game-detail'] },
      { id: 'backlog', label: 'Backlog y Plan', icon: 'layers', match: ['backlog', 'planner', 'goals'] }
    ]
  },
  {
    title: 'Inteligencia y Canal',
    items: [
      { id: 'stats', label: 'Estadísticas', icon: 'chart', match: ['stats', 'rankings', 'wrapped'] },
      { id: 'youtube', label: 'Radar YouTube', icon: 'video', match: ['youtube'] },
      { id: 'ai', label: 'Copiloto IA', icon: 'cpu', match: ['ai'] },
      { id: 'settings', label: 'Configuración', icon: 'settings', match: ['settings'] }
    ]
  }
];

export const DEFAULT_ROADMAP_STEPS = [];
export const DEFAULT_CHECKLIST_ITEMS = [];

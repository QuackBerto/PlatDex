export const APP_VERSION = '4.0';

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
  'Jugando': { label: 'Jugando', color: 'text-violet-200', bg: 'bg-violet-500/20', border: 'border-violet-400/40' },
  'En pausa': { label: 'En pausa', color: 'text-amber-300', bg: 'bg-amber-500/15', border: 'border-amber-400/35' },
  'Completado': { label: 'Completado', color: 'text-sky-300', bg: 'bg-sky-500/15', border: 'border-sky-400/35' },
  'Platinado': { label: 'Platino', color: 'text-yellow-300', bg: 'bg-yellow-500/15', border: 'border-yellow-400/45' },
  '100% Completado': { label: '100% Completado', color: 'text-emerald-300', bg: 'bg-emerald-500/15', border: 'border-emerald-400/40' },
  'Abandonado': { label: 'Abandonado', color: 'text-rose-300', bg: 'bg-rose-500/15', border: 'border-rose-400/35' }
};

export const PRIORITY_META = {
  ahora: { key: 'ahora', label: 'Ahora', color: 'text-emerald-300', bg: 'bg-emerald-500/15', border: 'border-emerald-400/40' },
  alta: { key: 'alta', label: 'Alta', color: 'text-amber-300', bg: 'bg-amber-500/15', border: 'border-amber-400/40' },
  normal: { key: 'normal', label: 'Normal', color: 'text-violet-200', bg: 'bg-violet-500/15', border: 'border-violet-400/35' },
  baja: { key: 'baja', label: 'Baja', color: 'text-slate-400', bg: 'bg-white/[0.05]', border: 'border-white/10' }
};

export const YT_STATUSES = [
  { id: 'none', label: 'Sin planear', color: 'text-slate-400', bg: 'bg-white/[0.04]', border: 'border-white/10' },
  { id: 'planned', label: 'Pendiente de grabar', color: 'text-sky-300', bg: 'bg-sky-500/15', border: 'border-sky-400/35' },
  { id: 'recording', label: 'Grabando', color: 'text-rose-300', bg: 'bg-rose-500/15', border: 'border-rose-400/40' },
  { id: 'recorded', label: 'Grabado', color: 'text-amber-300', bg: 'bg-amber-500/15', border: 'border-amber-400/35' },
  { id: 'published', label: 'Publicado', color: 'text-emerald-300', bg: 'bg-emerald-500/15', border: 'border-emerald-400/40' }
];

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

export const NAV_GROUPS = [
  {
    title: 'Principal',
    items: [
      { id: 'dashboard', label: 'Inicio', icon: 'home', match: ['dashboard'] },
      { id: 'library', label: 'Biblioteca', icon: 'library', match: ['library', 'game-detail'] },
      { id: 'backlog', label: 'Backlog', icon: 'layers', match: ['backlog', 'planner', 'goals'] },
      { id: 'profile', label: 'Centro de Trofeos', icon: 'trophy', match: ['profile', 'trophy-room'] }
    ]
  },
  {
    title: 'Análisis y Contenido',
    items: [
      { id: 'stats', label: 'Estadísticas', icon: 'chart', match: ['stats', 'rankings', 'wrapped'] },
      { id: 'youtube', label: 'Estudio YouTube', icon: 'video', match: ['youtube'] },
      { id: 'ai', label: 'Copiloto IA', icon: 'sparkles', match: ['ai'] }
    ]
  }
];

export const DEFAULT_ROADMAP_STEPS = [];
export const DEFAULT_CHECKLIST_ITEMS = [];

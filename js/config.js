export const APP_VERSION = '2.5.1';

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
  'Pendiente': { label: 'Pendiente', color: 'text-[#8DA4C3]', bg: 'bg-[#1E3049]', border: 'border-white/10' },
  'Jugando': { label: 'Jugando', color: 'text-[#4BA8FF]', bg: 'bg-[#0070D1]/20', border: 'border-[#4BA8FF]/35' },
  'En pausa': { label: 'En pausa', color: 'text-[#E7B957]', bg: 'bg-[#E7B957]/15', border: 'border-[#E7B957]/30' },
  'Completado': { label: 'Completado', color: 'text-indigo-300', bg: 'bg-indigo-500/20', border: 'border-indigo-400/30' },
  'Platinado': { label: 'Platino conseguido', color: 'text-[#4BA8FF]', bg: 'bg-[#0070D1]/25', border: 'border-[#4BA8FF]/50' },
  '100% Completado': { label: '100% completado', color: 'text-[#39C98A]', bg: 'bg-[#39C98A]/15', border: 'border-[#39C98A]/35' },
  'Abandonado': { label: 'Abandonado', color: 'text-[#E45C67]', bg: 'bg-[#E45C67]/15', border: 'border-[#E45C67]/30' }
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

// Navegación simplificada (9 secciones agrupando vistas hermanas con pestañas internas)
export const NAV_GROUPS = [
  {
    title: 'Principal',
    items: [
      { id: 'dashboard', label: 'Inicio', icon: 'home', match: ['dashboard'] },
      { id: 'library', label: 'Mi biblioteca', icon: 'grid', match: ['library', 'game-detail'] },
      { id: 'backlog', label: 'Backlog y Plan', icon: 'layers', match: ['backlog', 'planner', 'goals'] },
      { id: 'trophy-room', label: 'Mis trofeos', icon: 'trophy', match: ['trophy-room'] }
    ]
  },
  {
    title: 'Colección',
    items: [
      { id: 'collections', label: 'Mi colección', icon: 'folder', match: ['collections', 'wishlist', 'physical'] },
      { id: 'journal', label: 'Gaming Journal', icon: 'book', match: ['journal'] }
    ]
  },
  {
    title: 'Análisis y Herramientas',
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

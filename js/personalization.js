import { state, getGameById } from './store.js';
import { esc, icon, cleanCoverUrl } from './ui.js';
import { AUDIO_STYLES } from './audio.js';

export const BG_PRESETS = [
  { id: 'obsidian', name: 'Obsidian Violet', desc: 'Identidad PlatDex', swatch: 'linear-gradient(135deg, #070911 0%, #24124A 60%, #7C3AED 100%)' },
  { id: 'ps5', name: 'PS5 Deep Blue', desc: 'Azul eléctrico consola', swatch: 'linear-gradient(135deg, #040B1B 0%, #0A2558 60%, #38BDF8 100%)' },
  { id: 'switch', name: 'Switch Crimson', desc: 'Carmesí y grafito', swatch: 'linear-gradient(135deg, #11060B 0%, #4A1024 60%, #F43F5E 100%)' },
  { id: 'aurora', name: 'Aurora Viva', desc: 'Brillo ambiental lento', swatch: 'linear-gradient(135deg, #090C1C 0%, #4C1D95 48%, #0284C7 100%)' },
  { id: 'cybergrid', name: 'Rejilla Cyber', desc: 'Trama técnica sutil', swatch: 'linear-gradient(135deg, #080A14 0%, #1B1538 55%, #8B5CF6 100%)' },
  { id: 'oled', name: 'Negro OLED', desc: 'Negro puro #000000', swatch: 'linear-gradient(135deg, #000000 0%, #09090B 100%)' },
  { id: 'dynamic', name: 'Juego Actual', desc: 'Arte dinámico estilo PS5', swatch: 'linear-gradient(135deg, #1E1B4B 0%, #312E81 50%, #EAB308 100%)' },
  { id: 'custom', name: 'Imagen Propia', desc: 'URL o foto de tu equipo', swatch: 'linear-gradient(135deg, #0F172A 0%, #334155 55%, #C4B5FD 100%)' }
];

export const TROPHY_BG_MODES = [
  { id: 'inherit', label: 'Usar fondo general' },
  { id: 'gold', label: 'Salón Dorado (Platinos)' },
  { id: 'aurora', label: 'Aurora Viva' },
  { id: 'dynamic', label: 'Arte del juego actual' },
  { id: 'oled', label: 'Negro OLED puro' }
];

function getDynamicArtworkUrl() {
  if (state.currentView === 'game-detail' && state.activeGameId) {
    const active = getGameById(state.activeGameId);
    const u = cleanCoverUrl(active);
    if (u) return u;
  }
  if (state.activeSession && state.activeSession.gameId) {
    const sessGame = getGameById(state.activeSession.gameId);
    const u = cleanCoverUrl(sessGame);
    if (u) return u;
  }
  const playing = state.games.find((g) => g.status === 'Jugando' && cleanCoverUrl(g));
  if (playing) return cleanCoverUrl(playing);
  const anyCover = state.games.find((g) => cleanCoverUrl(g));
  return anyCover ? cleanCoverUrl(anyCover) : '';
}

export function updateSoundHeaderButton() {
  const btn = document.getElementById('btn-sound-toggle');
  if (!btn) return;
  const p = state.preferences || {};
  const isOn = p.soundEnabled !== false && p.soundStyle !== 'off';
  btn.innerHTML = icon(isOn ? 'volume2' : 'volumeX', 'w-4 h-4');
  btn.title = isOn ? 'Sonidos activos (toca para silenciar)' : 'Sonidos silenciados (toca para activar)';
  btn.classList.toggle('text-violet-300', isOn);
  btn.classList.toggle('border-violet-400/35', isOn);
}

export function applyVisualPreferences() {
  const p = state.preferences || {};
  const bgEl = document.getElementById('ambient-bg');
  const mediaEl = document.getElementById('ambient-media');
  const isTrophyView = state.currentView === 'profile' || state.currentView === 'trophy-room';

  let effectiveMode = p.bgMode || 'obsidian';
  if (isTrophyView && p.trophyBgMode && p.trophyBgMode !== 'inherit') {
    effectiveMode = p.trophyBgMode;
  }

  const opacity = Math.max(10, Math.min(85, p.bgOpacity != null ? Number(p.bgOpacity) : 34));
  const blur = Math.max(0, Math.min(40, p.bgBlur != null ? Number(p.bgBlur) : 16));
  const glass = Boolean(p.glassMode);

  document.body.classList.toggle('glass-mode', glass);
  document.body.classList.toggle('oled-mode', effectiveMode === 'oled');

  if (bgEl) {
    bgEl.setAttribute('data-preset', effectiveMode);
  }

  if (mediaEl) {
    let imgUrl = '';
    if (effectiveMode === 'dynamic') {
      imgUrl = getDynamicArtworkUrl();
    } else if (effectiveMode === 'custom') {
      imgUrl = p.bgCustomDataUrl || p.bgCustomUrl || '';
    }

    if (imgUrl) {
      mediaEl.style.backgroundImage = `url("${String(imgUrl).replace(/"/g, '\\"')}")`;
      mediaEl.style.opacity = String((opacity / 100).toFixed(2));
      mediaEl.style.filter = `blur(${blur}px) saturate(1.25)`;
      mediaEl.classList.remove('hidden');
    } else {
      mediaEl.style.backgroundImage = 'none';
      mediaEl.classList.add('hidden');
    }
  }

  updateSoundHeaderButton();
}

export function renderPersonalizationStudio() {
  const p = state.preferences || {};
  const bgMode = p.bgMode || 'obsidian';
  const trophyBgMode = p.trophyBgMode || 'inherit';
  const opacity = p.bgOpacity != null ? Number(p.bgOpacity) : 34;
  const blur = p.bgBlur != null ? Number(p.bgBlur) : 16;
  const glass = Boolean(p.glassMode);
  const soundEnabled = p.soundEnabled !== false && p.soundStyle !== 'off';
  const soundStyle = p.soundStyle || 'console';
  const soundVolume = p.soundVolume != null ? Number(p.soundVolume) : 55;
  const hasUploadedImg = Boolean(p.bgCustomDataUrl);

  return `
    <div class="space-y-6 pt-2">
      <!-- STUDIO DE FONDOS Y ATMÓSFERA -->
      <section class="pd-card p-5 sm:p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-400/35 text-violet-300 flex items-center justify-center shrink-0">
              ${icon('palette', 'w-5 h-5')}
            </div>
            <div>
              <h2 class="font-display text-base font-bold text-white">Fondos y Atmósfera</h2>
              <p class="text-xs text-slate-400">Personaliza el fondo de PlatDex — se sincroniza automáticamente con Google Drive</p>
            </div>
          </div>
          <label class="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#0B0E19] border border-white/10 cursor-pointer text-xs font-semibold text-slate-200">
            <input type="checkbox" ${glass ? 'checked' : ''} onchange="PlatDex.setPref('glassMode', this.checked)" class="w-4 h-4 accent-violet-500 rounded">
            <span>Modo Cristal</span>
          </label>
        </div>

        <!-- 8 Visual Background Presets -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          ${BG_PRESETS.map((pr) => {
            const active = bgMode === pr.id;
            return `
              <button type="button" onclick="PlatDex.setPref('bgMode', '${pr.id}')" class="group text-left rounded-2xl p-2.5 border transition ${active ? 'bg-violet-600/18 border-violet-400 shadow-lg shadow-violet-600/15' : 'bg-[#0B0E19] border-white/[0.07] hover:border-white/20'}">
                <div class="h-14 rounded-xl border border-white/10 relative overflow-hidden" style="background:${pr.swatch}">
                  ${pr.id === 'cybergrid' ? '<div class="absolute inset-0 opacity-40" style="background-image:linear-gradient(rgba(167,139,250,0.35) 1px, transparent 1px),linear-gradient(90deg, rgba(167,139,250,0.35) 1px, transparent 1px);background-size:14px 14px;"></div>' : ''}
                  ${active ? `<span class="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-violet-500 text-white flex items-center justify-center shadow">${icon('check', 'w-3 h-3')}</span>` : ''}
                </div>
                <p class="font-display text-xs font-bold text-white mt-2 truncate">${esc(pr.name)}</p>
                <p class="text-[10px] text-slate-400 truncate">${esc(pr.desc)}</p>
              </button>
            `;
          }).join('')}
        </div>

        <!-- Custom Wallpaper Controls (shown when custom or dynamic) -->
        ${bgMode === 'custom' ? `
          <div class="rounded-2xl bg-[#0B0E19] border border-white/[0.08] p-4 space-y-3.5 animate-fade">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-xs font-bold text-white inline-flex items-center gap-2">${icon('image', 'w-4 h-4 text-violet-300')}Imagen de fondo personalizada</span>
              ${(hasUploadedImg || p.bgCustomUrl) ? `<button type="button" onclick="PlatDex.clearCustomBg()" class="text-[11px] font-semibold text-rose-400 hover:underline">Quitar imagen</button>` : ''}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input type="url" id="pref-bg-url" value="${esc(p.bgCustomUrl || '')}" placeholder="Pega la URL de una imagen (https://...)" class="pd-input sm:col-span-7">
              <button type="button" onclick="PlatDex.applyCustomBgUrl()" class="pd-btn pd-btn-primary sm:col-span-2">Aplicar</button>
              <label class="pd-btn pd-btn-secondary sm:col-span-3 cursor-pointer">
                ${icon('upload', 'w-3.5 h-3.5')}<span>Subir foto</span>
                <input type="file" accept="image/*" onchange="PlatDex.uploadCustomBgFile(event)" class="hidden">
              </label>
            </div>
            ${hasUploadedImg ? `<p class="text-[11px] text-emerald-300 inline-flex items-center gap-1.5">${icon('checkCircle', 'w-3.5 h-3.5')}Imagen cargada y optimizada para sincronizar en PC e iPhone.</p>` : ''}
          </div>
        ` : ''}

        <!-- Intensity & Blur Sliders (for dynamic or custom image backgrounds) -->
        ${(bgMode === 'dynamic' || bgMode === 'custom' || trophyBgMode === 'dynamic') ? `
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div class="rounded-xl bg-[#0B0E19] border border-white/[0.06] p-3.5 space-y-2">
              <div class="flex justify-between text-xs">
                <span class="text-slate-300 font-medium">Visibilidad del fondo</span>
                <span id="pref-bg-op-val" class="font-mono font-bold text-violet-300">${opacity}%</span>
              </div>
              <input type="range" min="10" max="80" value="${opacity}" oninput="document.getElementById('pref-bg-op-val').innerText=this.value+'%';PlatDex.previewBgSlider('bgOpacity', this.value)" onchange="PlatDex.setPref('bgOpacity', Number(this.value))" class="w-full">
            </div>
            <div class="rounded-xl bg-[#0B0E19] border border-white/[0.06] p-3.5 space-y-2">
              <div class="flex justify-between text-xs">
                <span class="text-slate-300 font-medium">Desenfoque (Blur)</span>
                <span id="pref-bg-blur-val" class="font-mono font-bold text-violet-300">${blur}px</span>
              </div>
              <input type="range" min="0" max="40" value="${blur}" oninput="document.getElementById('pref-bg-blur-val').innerText=this.value+'px';PlatDex.previewBgSlider('bgBlur', this.value)" onchange="PlatDex.setPref('bgBlur', Number(this.value))" class="w-full">
            </div>
          </div>
        ` : ''}

        <!-- Independent Trophy Center Background -->
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-white/[0.06]">
          <div>
            <p class="text-xs font-bold text-white">Fondo exclusivo en Centro de Trofeos</p>
            <p class="text-[11px] text-slate-400">Dale un ambiente propio a tu vitrina de Platinos y 100%</p>
          </div>
          <select onchange="PlatDex.setPref('trophyBgMode', this.value)" class="pd-input sm:w-56">
            ${TROPHY_BG_MODES.map((m) => `<option value="${m.id}" ${trophyBgMode === m.id ? 'selected' : ''}>${esc(m.label)}</option>`).join('')}
          </select>
        </div>
      </section>

      <!-- MOTOR DE SONIDOS INTERACTIVOS -->
      <section class="pd-card p-5 sm:p-6 space-y-5">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.06] pb-4">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/35 text-sky-300 flex items-center justify-center shrink-0">
              ${icon(soundEnabled ? 'volume2' : 'volumeX', 'w-5 h-5')}
            </div>
            <div>
              <h2 class="font-display text-base font-bold text-white">Sonidos de Interfaz</h2>
              <p class="text-xs text-slate-400">Sintetizados en tiempo real sin internet — navegación, trofeos, platinos y ruleta</p>
            </div>
          </div>
          <button type="button" onclick="PlatDex.toggleSoundQuick()" class="pd-btn ${soundEnabled ? 'pd-btn-primary' : 'pd-btn-secondary'}">
            ${icon(soundEnabled ? 'volume2' : 'volumeX', 'w-4 h-4')}<span>${soundEnabled ? 'Activados' : 'Silenciados'}</span>
          </button>
        </div>

        <!-- Style Selector -->
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          ${AUDIO_STYLES.map((st) => {
            const active = (soundEnabled ? soundStyle : 'off') === st.id;
            return `
              <button type="button" onclick="PlatDex.setSoundStyle('${st.id}')" class="text-left p-3.5 rounded-2xl border transition ${active ? 'bg-violet-600/18 border-violet-400 text-white' : 'bg-[#0B0E19] border-white/[0.07] text-slate-300 hover:border-white/20'}">
                <div class="flex items-center justify-between">
                  <span class="font-display text-xs font-bold">${esc(st.label)}</span>
                  ${active ? `<span class="text-violet-300">${icon('checkCircle', 'w-4 h-4')}</span>` : ''}
                </div>
                <p class="text-[11px] text-slate-400 mt-1">${esc(st.desc)}</p>
              </button>
            `;
          }).join('')}
        </div>

        <!-- Volume Slider -->
        <div class="rounded-xl bg-[#0B0E19] border border-white/[0.06] p-4 space-y-2">
          <div class="flex justify-between text-xs">
            <span class="text-slate-300 font-medium">Volumen general</span>
            <span id="pref-vol-val" class="font-mono font-bold text-sky-300">${soundVolume}%</span>
          </div>
          <input type="range" min="5" max="100" value="${soundVolume}" oninput="document.getElementById('pref-vol-val').innerText=this.value+'%'" onchange="PlatDex.setSoundVolume(Number(this.value))" class="w-full">
        </div>

        <!-- Sound Tester Strip -->
        <div class="space-y-2">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Probar efectos</p>
          <div class="flex flex-wrap gap-2">
            <button type="button" onclick="PlatDex.testSfx('nav')" class="pd-btn pd-btn-secondary !py-1.5 !px-3">${icon('music', 'w-3.5 h-3.5 text-slate-400')}<span>Navegación</span></button>
            <button type="button" onclick="PlatDex.testSfx('trophy')" class="pd-btn pd-btn-secondary !py-1.5 !px-3">${icon('trophy', 'w-3.5 h-3.5 text-sky-400')}<span>Trofeo</span></button>
            <button type="button" onclick="PlatDex.testSfx('platinum')" class="pd-btn pd-btn-secondary !py-1.5 !px-3">${icon('trophy', 'w-3.5 h-3.5 text-yellow-400')}<span>Platino PS</span></button>
            <button type="button" onclick="PlatDex.testSfx('complete100')" class="pd-btn pd-btn-secondary !py-1.5 !px-3">${icon('award', 'w-3.5 h-3.5 text-rose-400')}<span>100% Switch</span></button>
            <button type="button" onclick="PlatDex.testSfx('tick')" class="pd-btn pd-btn-secondary !py-1.5 !px-3">${icon('dices', 'w-3.5 h-3.5 text-violet-300')}<span>Ruleta</span></button>
            <button type="button" onclick="PlatDex.testSfx('win')" class="pd-btn pd-btn-secondary !py-1.5 !px-3">${icon('swords', 'w-3.5 h-3.5 text-emerald-400')}<span>Campeón</span></button>
          </div>
        </div>
      </section>
    </div>
  `;
}

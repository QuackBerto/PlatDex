import { state } from './store.js';

let audioCtx = null;
let unlocked = false;

export const AUDIO_STYLES = [
  { id: 'console', label: 'Consola sutil', desc: 'Tonos suaves inspirados en PS5 y Switch' },
  { id: 'retro', label: 'Retro 8-bit', desc: 'Efectos clásicos estilo chiptune' },
  { id: 'off', label: 'Silencio', desc: 'Sin efectos de sonido' }
];

function getPrefs() {
  const p = state.preferences || {};
  return {
    enabled: p.soundEnabled !== false,
    style: p.soundStyle || 'console',
    volume: Math.max(0, Math.min(100, p.soundVolume != null ? Number(p.soundVolume) : 55)) / 100
  };
}

function getContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    try { audioCtx = new Ctx(); } catch (e) { return null; }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockAudio() {
  if (unlocked) return;
  const ctx = getContext();
  if (!ctx) return;
  unlocked = true;
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.01);
  } catch (e) {}
}

function playTone(ctx, { freq = 440, endFreq = null, type = 'sine', start = 0, duration = 0.12, gainPeak = 0.15, attack = 0.008 }) {
  const now = ctx.currentTime + start;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const filter = ctx.createBiquadFilter();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
  }

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(type === 'square' ? 2400 : 3800, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(Math.max(0.0002, gainPeak), now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSfx(name, opts = {}) {
  const prefs = getPrefs();
  const force = Boolean(opts && opts.force);
  if (!force && (!prefs.enabled || prefs.style === 'off' || prefs.volume <= 0.01)) return;

  const style = (opts && opts.style) || (prefs.style === 'off' ? 'console' : prefs.style);
  const vol = Math.max(0.08, prefs.volume);
  const ctx = getContext();
  if (!ctx) return;

  const isRetro = style === 'retro';
  const pitch = Number(opts && opts.pitch) || 1;

  try {
    if (name === 'nav') {
      if (isRetro) {
        playTone(ctx, { freq: 520 * pitch, endFreq: 680 * pitch, type: 'square', duration: 0.055, gainPeak: 0.07 * vol, attack: 0.003 });
      } else {
        playTone(ctx, { freq: 340 * pitch, endFreq: 480 * pitch, type: 'sine', duration: 0.075, gainPeak: 0.12 * vol, attack: 0.005 });
        playTone(ctx, { freq: 680 * pitch, type: 'triangle', duration: 0.05, gainPeak: 0.05 * vol, attack: 0.004 });
      }
    } else if (name === 'tap') {
      if (isRetro) {
        playTone(ctx, { freq: 720 * pitch, type: 'square', duration: 0.035, gainPeak: 0.06 * vol, attack: 0.002 });
      } else {
        playTone(ctx, { freq: 540 * pitch, endFreq: 420 * pitch, type: 'sine', duration: 0.045, gainPeak: 0.09 * vol, attack: 0.003 });
      }
    } else if (name === 'tick') {
      playTone(ctx, {
        freq: (isRetro ? 640 : 580) * pitch,
        endFreq: 320 * pitch,
        type: isRetro ? 'square' : 'triangle',
        duration: 0.04,
        gainPeak: 0.11 * vol,
        attack: 0.002
      });
    } else if (name === 'trophy') {
      if (isRetro) {
        playTone(ctx, { freq: 587.33, type: 'square', start: 0, duration: 0.08, gainPeak: 0.09 * vol });
        playTone(ctx, { freq: 880, type: 'square', start: 0.075, duration: 0.16, gainPeak: 0.11 * vol });
      } else {
        playTone(ctx, { freq: 659.25, type: 'sine', start: 0, duration: 0.22, gainPeak: 0.14 * vol });
        playTone(ctx, { freq: 987.77, type: 'triangle', start: 0.085, duration: 0.34, gainPeak: 0.16 * vol });
        playTone(ctx, { freq: 1318.5, type: 'sine', start: 0.15, duration: 0.38, gainPeak: 0.09 * vol });
      }
    } else if (name === 'platinum') {
      const notes = isRetro
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
        : [523.25, 659.25, 783.99, 987.77, 1174.66];
      notes.forEach((f, idx) => {
        playTone(ctx, {
          freq: f,
          type: isRetro ? 'square' : (idx % 2 === 0 ? 'sine' : 'triangle'),
          start: idx * 0.075,
          duration: idx === notes.length - 1 ? 0.65 : 0.32,
          gainPeak: (isRetro ? 0.1 : 0.15) * vol
        });
      });
    } else if (name === 'complete100') {
      const notes = [587.33, 739.99, 880, 1174.66];
      notes.forEach((f, idx) => {
        playTone(ctx, {
          freq: f,
          type: isRetro ? 'square' : 'triangle',
          start: idx * 0.07,
          duration: idx === notes.length - 1 ? 0.55 : 0.24,
          gainPeak: (isRetro ? 0.1 : 0.15) * vol
        });
      });
    } else if (name === 'win') {
      const notes = [440, 554.37, 659.25, 880];
      notes.forEach((f, idx) => {
        playTone(ctx, {
          freq: f,
          type: isRetro ? 'square' : 'sine',
          start: idx * 0.06,
          duration: 0.42,
          gainPeak: (isRetro ? 0.1 : 0.15) * vol
        });
      });
    } else if (name === 'save') {
      playTone(ctx, { freq: 523.25, type: isRetro ? 'square' : 'sine', start: 0, duration: 0.09, gainPeak: 0.1 * vol });
      playTone(ctx, { freq: 783.99, type: isRetro ? 'square' : 'sine', start: 0.07, duration: 0.15, gainPeak: 0.11 * vol });
    } else if (name === 'error') {
      playTone(ctx, { freq: 240, endFreq: 170, type: isRetro ? 'square' : 'triangle', start: 0, duration: 0.13, gainPeak: 0.12 * vol });
      playTone(ctx, { freq: 185, endFreq: 140, type: isRetro ? 'square' : 'triangle', start: 0.11, duration: 0.15, gainPeak: 0.1 * vol });
    }
  } catch (e) {}
}

// Auto-unlock audio context on first user interaction (required on iPhone/Safari)
if (typeof window !== 'undefined') {
  const onceUnlock = () => {
    unlockAudio();
    window.removeEventListener('pointerdown', onceUnlock);
    window.removeEventListener('keydown', onceUnlock);
  };
  window.addEventListener('pointerdown', onceUnlock, { passive: true });
  window.addEventListener('keydown', onceUnlock, { passive: true });
}

import { STATUSES, DEFAULT_ROADMAP_STEPS, DEFAULT_CHECKLIST_ITEMS } from './config.js';
import { state, getGameById, getGameMeta, isNintendo } from './store.js';
import { esc, renderCover, cleanCoverUrl, statusBadge, platformBadge, formatShortDate } from './ui.js';
import { renderGameTrophiesTab } from './trophies.js';

export function evaluatePlatinum(g) {
  const diff = Number(g.difficulty) || 5;
  const hrs = Number(g.duration) || 25;
  const alerts = String(g.alerts || '').toLowerCase();
  const hasOnline = alerts.includes('online') || alerts.includes('multi') || alerts.includes('coop') || alerts.includes('servidor');
  const hasMissable = alerts.includes('perdible') || alerts.includes('missable');

  let score = 0;
  const reasons = [];
  if (diff >= 8) { score += 3; reasons.push(`Dificultad exigente (${diff}/10).`); }
  else if (diff >= 6) { score += 1; reasons.push(`Dificultad moderada-alta (${diff}/10).`); }
  else { reasons.push(`Dificultad accesible (${diff}/10).`); }

  if (hrs >= 70) { score += 3; reasons.push(`Requiere inversión larga (${hrs}h estimadas).`); }
  else if (hrs >= 35) { score += 1; reasons.push(`Duración media-larga (${hrs}h).`); }
  else { reasons.push(`Duración razonable (${hrs}h).`); }

  if (hasOnline) { score += 2; reasons.push('Contiene alertas de requisitos online o cooperativos.'); }
  if (hasMissable) { score += 1; reasons.push('Tiene trofeos perdibles: conviene revisar guía antes de empezar.'); }

  if (score <= 1) return { label: 'Recomendado', tone: 'text-[#39C98A] bg-[#39C98A]/15 border-[#39C98A]/35', reasons };
  if (score <= 3) return { label: 'Recomendado con precauciones', tone: 'text-[#4BA8FF] bg-[#0070D1]/20 border-[#4BA8FF]/35', reasons };
  if (score <= 5) return { label: 'Complicado', tone: 'text-[#E7B957] bg-[#E7B957]/15 border-[#E7B957]/35', reasons };
  return { label: 'Poco recomendable', tone: 'text-[#E45C67] bg-[#E45C67]/15 border-[#E45C67]/35', reasons };
}

export function renderGameDetail() {
  const g = getGameById(state.activeGameId);
  if (!g) {
    return `<div class="pd-card p-10 text-center space-y-3">
      <p class="text-sm text-[#8DA4C3]">Juego no encontrado.</p>
      <button type="button" onclick="PlatDex.navigate('library')" class="px-4 py-2 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Volver a biblioteca</button>
    </div>`;
  }

  const m = getGameMeta(g.id);
  const coverUrl = cleanCoverUrl(g);
  const tab = state.activeGameTab || 'summary';
  const isSw = isNintendo(g);

  const tabs = [
    { id: 'summary', label: 'Resumen' },
    { id: 'trophies', label: isSw ? 'Logros Nintendo' : 'Trofeos' },
    { id: 'checklist', label: 'Checklist' },
    { id: 'guide', label: 'Guía de platino' },
    { id: 'journal', label: 'Diario' },
    { id: 'notes', label: 'Notas' }
  ];

  return `
    <div class="space-y-6">
      <!-- Breadcrumb -->
      <div class="flex items-center justify-between">
        <button type="button" onclick="PlatDex.navigate('library')" class="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8DA4C3] hover:text-white transition">
          &larr; Volver a Biblioteca
        </button>
        <div class="flex items-center gap-2">
          <button type="button" onclick="PlatDex.toggleFavorite('${esc(g.id)}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${m.favorite ? 'bg-[#E7B957]/20 border-[#E7B957]/40 text-[#E7B957]' : 'bg-[#17263C] border-white/10 text-[#8DA4C3] hover:text-white'}">${m.favorite ? '★ Favorito' : '☆ Favorito'}</button>
          <button type="button" onclick="PlatDex.reanalyzeGame('${esc(g.id)}')" class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#17263C] hover:bg-[#1E3049] border border-white/10 text-[#4BA8FF] transition">IA + Carátula</button>
        </div>
      </div>

      <!-- Hero Header -->
      <div class="relative rounded-2xl overflow-hidden border border-white/[0.1] bg-[#101A2B]">
        ${coverUrl ? `<div class="absolute inset-0 bg-cover bg-center opacity-25 blur-2xl scale-110" style="background-image:url('${esc(coverUrl)}')"></div>` : ''}
        <div class="absolute inset-0 bg-gradient-to-t from-[#080D18] via-[#080D18]/75 to-[#080D18]/40"></div>
        <div class="relative z-10 p-5 md:p-7 flex flex-col md:flex-row gap-6 items-start md:items-end">
          <div class="w-28 sm:w-36 aspect-[2/3] rounded-xl overflow-hidden border border-white/20 shadow-2xl shrink-0 bg-[#0B1220]">
            ${renderCover(g, 'w-full h-full')}
          </div>
          <div class="flex-1 min-w-0 space-y-3">
            <div class="flex flex-wrap items-center gap-2">
              ${platformBadge(g.platform)}
              ${statusBadge(g.status)}
              ${m.genre ? `<span class="text-[11px] px-2.5 py-0.5 rounded-full bg-white/10 text-[#E8F1FF]">${esc(m.genre)}</span>` : ''}
              ${g.alerts ? `<span class="text-[11px] px-2.5 py-0.5 rounded-full bg-[#E7B957]/15 text-[#E7B957] border border-[#E7B957]/30">${esc(g.alerts)}</span>` : ''}
            </div>
            <h1 class="text-2xl md:text-4xl font-extrabold text-[#E8F1FF] tracking-tight leading-tight">${esc(g.title)}</h1>
            <p class="text-xs text-[#8DA4C3] font-mono">
              ${m.developer ? esc(m.developer) + ' · ' : ''}${m.releaseDate ? esc(m.releaseDate) + ' · ' : ''}${g.duration || 0}h estimadas · Dif. ${g.difficulty || '-'}/10${m.hoursPlayed ? ` · ${m.hoursPlayed}h jugadas` : ''}${m.rating ? ` · ★ ${m.rating}/10` : ''}
            </p>
            <div class="flex flex-wrap items-center gap-2 pt-1">
              <button type="button" onclick="PlatDex.quickChangeStatus('${esc(g.id)}', 'Jugando')" class="px-4 py-2 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Marcar como Jugando</button>
              <button type="button" onclick="PlatDex.setGameTab('trophies')" class="px-4 py-2 rounded-xl bg-[#17263C] hover:bg-[#1E3049] text-[#E8F1FF] text-xs font-semibold border border-white/10 transition">${isSw ? 'Logros Nintendo' : 'Ver trofeos'}</button>
              <button type="button" onclick="PlatDex.setGameTab('guide')" class="px-4 py-2 rounded-xl bg-[#17263C] hover:bg-[#1E3049] text-[#E8F1FF] text-xs font-semibold border border-white/10 transition">Guía de platino</button>
            </div>
          </div>
        </div>

        <!-- Tabs Bar -->
        <div class="relative z-10 px-5 md:px-7 border-t border-white/[0.08] bg-[#0B1220]/70 flex items-center gap-1 overflow-x-auto no-scrollbar">
          ${tabs.map((t) => `
            <button type="button" onclick="PlatDex.setGameTab('${t.id}')" class="shrink-0 px-4 py-3 text-xs font-bold border-b-2 transition ${tab === t.id ? 'border-[#4BA8FF] text-[#E8F1FF]' : 'border-transparent text-[#8DA4C3] hover:text-white'}">${t.label}</button>
          `).join('')}
        </div>
      </div>

      <!-- Tab Content -->
      <div>
        ${tab === 'summary' ? renderSummaryTab(g, m)
          : tab === 'trophies' ? renderGameTrophiesTab(g)
          : tab === 'checklist' ? renderChecklistTab(g)
          : tab === 'guide' ? renderGuideTab(g)
          : tab === 'journal' ? renderGameJournalTab(g)
          : renderNotesTab(g, m)}
      </div>
    </div>
  `;
}

function renderSummaryTab(g, m) {
  const evalRes = evaluatePlatinum(g);
  const availStatuses = isNintendo(g) ? STATUSES.filter((s) => s !== 'Platinado') : STATUSES;

  return `
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div class="lg:col-span-2 space-y-5">
        <!-- Status & Progress -->
        <div class="pd-card p-5 space-y-4">
          <div>
            <p class="text-xs font-bold text-[#8DA4C3] uppercase tracking-wider mb-2.5">Estado del videojuego</p>
            <div class="flex flex-wrap gap-2">
              ${availStatuses.map((st) => `
                <button type="button" onclick="PlatDex.quickChangeStatus('${esc(g.id)}', '${st}')" class="px-3.5 py-2 rounded-xl text-xs font-semibold border transition ${g.status === st ? 'bg-[#0070D1] border-[#4BA8FF] text-white' : 'bg-[#101A2B] border-white/[0.08] text-[#8DA4C3] hover:text-white'}">${st}</button>
              `).join('')}
            </div>
          </div>

          <div class="pt-2 border-t border-white/[0.06]">
            <div class="flex justify-between text-xs mb-2">
              <span class="font-semibold text-[#E8F1FF]">Porcentaje de progreso</span>
              <span id="detail-prog-val" class="font-mono font-bold text-[#4BA8FF]">${g.progress || 0}%</span>
            </div>
            <input type="range" min="0" max="100" value="${g.progress || 0}" oninput="document.getElementById('detail-prog-val').innerText=this.value+'%'" onchange="PlatDex.updateGameProgress('${esc(g.id)}', this.value)" class="w-full">
          </div>
        </div>

        <!-- Edit Metadata Form -->
        <form onsubmit="PlatDex.saveGameDetails(event, '${esc(g.id)}')" class="pd-card p-5 space-y-4">
          <h3 class="text-sm font-bold text-[#E8F1FF]">Información y metadatos</h3>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Horas estimadas</label>
              <input type="number" id="ed-duration" value="${g.duration || 0}" class="pd-input w-full font-mono">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Horas jugadas</label>
              <input type="number" step="0.5" id="ed-hoursPlayed" value="${m.hoursPlayed || 0}" class="pd-input w-full font-mono">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Dificultad (1–10)</label>
              <input type="number" min="1" max="10" id="ed-difficulty" value="${g.difficulty || 5}" class="pd-input w-full font-mono">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Calificación (1–10)</label>
              <input type="number" min="0" max="10" step="0.5" id="ed-rating" value="${m.rating || ''}" placeholder="Ej. 9.5" class="pd-input w-full font-mono">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Género</label>
              <input type="text" id="ed-genre" value="${esc(m.genre || '')}" placeholder="RPG, Acción, Terror..." class="pd-input w-full">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Desarrolladora</label>
              <input type="text" id="ed-developer" value="${esc(m.developer || '')}" placeholder="FromSoftware..." class="pd-input w-full">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Lanzamiento</label>
              <input type="text" id="ed-releaseDate" value="${esc(m.releaseDate || '')}" placeholder="Ej. 2024" class="pd-input w-full">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Saga / Franquicia</label>
              <input type="text" id="ed-saga" value="${esc(m.saga || '')}" placeholder="Resident Evil, Souls..." class="pd-input w-full">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Formato</label>
              <select id="ed-format" class="pd-input w-full">
                <option value="Digital" ${m.format !== 'Físico' ? 'selected' : ''}>Digital</option>
                <option value="Físico" ${m.format === 'Físico' ? 'selected' : ''}>Físico</option>
              </select>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">Alertas (Perdibles, Online...)</label>
              <input type="text" id="ed-alerts" value="${esc(g.alerts || '')}" class="pd-input w-full">
            </div>
            <div>
              <label class="text-[11px] text-[#8DA4C3] block mb-1">URL de portada</label>
              <input type="url" id="ed-cover" value="${esc(cleanCoverUrl(g))}" class="pd-input w-full">
            </div>
          </div>

          <div class="flex items-center justify-between pt-3 border-t border-white/[0.06]">
            <button type="button" onclick="PlatDex.deleteGame('${esc(g.id)}')" class="text-xs font-bold text-[#E45C67] hover:underline">Eliminar juego</button>
            <button type="submit" class="px-5 py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Guardar cambios</button>
          </div>
        </form>
      </div>

      <!-- Right Column: Evaluador de Platinos -->
      <div class="space-y-5">
        <div class="pd-card p-5 space-y-3">
          <p class="text-[10px] font-bold uppercase tracking-wider text-[#8DA4C3]">Evaluador de Platino</p>
          <span class="inline-block px-3 py-1 rounded-full text-xs font-bold border ${evalRes.tone}">${evalRes.label}</span>
          <ul class="space-y-1.5 text-xs text-[#8DA4C3] list-disc pl-4">
            ${evalRes.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}
          </ul>
          ${g.worthIt ? `<p class="text-xs text-[#E8F1FF] pt-2 border-t border-white/[0.06]"><b>Veredicto guardado:</b> ${esc(g.worthIt)}</p>` : ''}
        </div>
      </div>
    </div>
  `;
}

function renderChecklistTab(g) {
  const key = String(g.id);
  const items = state.checklistsByGame[key] || DEFAULT_CHECKLIST_ITEMS.map((text, idx) => ({ id: `def_${idx}`, text, done: false }));
  const doneCnt = items.filter((i) => i.done).length;
  const pct = items.length ? Math.round((doneCnt / items.length) * 100) : 0;

  return `
    <div class="pd-card p-5 space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 class="text-base font-bold text-[#E8F1FF]">Checklist de requisitos de Platino</h3>
          <p class="text-xs text-[#8DA4C3]">${doneCnt} de ${items.length} pasos completados (${pct}%)</p>
        </div>
        <form onsubmit="PlatDex.addChecklistItem(event, '${esc(g.id)}')" class="flex gap-2">
          <input type="text" id="new-chk-text" required placeholder="Nueva tarea personalizada..." class="pd-input w-56 sm:w-64">
          <button type="submit" class="px-4 py-2 rounded-xl bg-[#0070D1] text-white text-xs font-bold">+ Añadir</button>
        </form>
      </div>

      <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div class="bar-fill h-full bg-[#39C98A]" style="width:${pct}%"></div>
      </div>

      <div class="space-y-2">
        ${items.map((it) => `
          <div class="flex items-center justify-between gap-3 p-3 rounded-xl border ${it.done ? 'bg-[#39C98A]/10 border-[#39C98A]/30' : 'bg-[#101A2B] border-white/[0.06]'}">
            <label class="flex items-center gap-3 cursor-pointer flex-1 min-w-0">
              <input type="checkbox" ${it.done ? 'checked' : ''} onchange="PlatDex.toggleChecklistItem('${esc(g.id)}', '${esc(it.id)}')" class="w-4 h-4 accent-[#39C98A] cursor-pointer">
              <span class="text-xs sm:text-sm ${it.done ? 'line-through text-[#8DA4C3]' : 'text-[#E8F1FF] font-medium'}">${esc(it.text)}</span>
            </label>
            <button type="button" onclick="PlatDex.deleteChecklistItem('${esc(g.id)}', '${esc(it.id)}')" class="text-xs text-[#8DA4C3] hover:text-[#E45C67]">✕</button>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function renderGuideTab(g) {
  const b = g.briefing || null;
  const roadmap = state.roadmapsByGame[String(g.id)] || {};

  return `
    <div class="space-y-5">
      <!-- Briefing IA -->
      <div class="pd-card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 class="text-base font-bold text-[#E8F1FF]">Ficha táctica del Platino</h3>
            <p class="text-xs text-[#8DA4C3]">Resumen sin spoilers generado con Gemini y guardado en tu hoja</p>
          </div>
          <button type="button" id="btn-gen-guide" onclick="PlatDex.generateBriefing('${esc(g.id)}', ${Boolean(b)})" class="px-4 py-2 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">${b ? 'Regenerar Briefing IA' : 'Generar Briefing IA'}</button>
        </div>

        ${b ? `
          <div class="rounded-xl bg-[#101A2B] border border-[#4BA8FF]/30 p-4">
            <p class="text-[10px] font-bold uppercase tracking-wider text-[#4BA8FF]">Consejo de arranque</p>
            <p class="text-sm font-semibold text-[#E8F1FF] mt-1">${esc(b.startTip || '')}</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div class="rounded-xl bg-[#101A2B] p-3.5 border border-white/[0.06]"><p class="text-[10px] uppercase text-[#8DA4C3]">Partidas</p><p class="text-xs font-semibold text-[#E8F1FF] mt-1">${esc(b.runs || '-')}</p></div>
            <div class="rounded-xl bg-[#101A2B] p-3.5 border border-white/[0.06]"><p class="text-[10px] uppercase text-[#8DA4C3]">Dificultad</p><p class="text-xs font-semibold text-[#E8F1FF] mt-1">${esc(b.difficultyReq || '-')}</p></div>
            <div class="rounded-xl bg-[#101A2B] p-3.5 border border-[#E7B957]/25"><p class="text-[10px] uppercase text-[#E7B957]">Perdibles</p><p class="text-xs font-semibold text-[#E8F1FF] mt-1">${esc(b.missables || '-')}</p></div>
            <div class="rounded-xl bg-[#101A2B] p-3.5 border border-white/[0.06]"><p class="text-[10px] uppercase text-[#8DA4C3]">Online / Coop</p><p class="text-xs font-semibold text-[#E8F1FF] mt-1">${esc(b.online || '-')}</p></div>
          </div>
        ` : `<p class="text-xs text-[#8DA4C3]">Presiona "Generar Briefing IA" para consultar partidas necesarias, perdibles, online y consejo inicial.</p>`}
      </div>

      <!-- 7-Step Interactive Roadmap -->
      <div class="pd-card p-5 space-y-3">
        <h3 class="text-base font-bold text-[#E8F1FF]">Ruta recomendada paso a paso</h3>
        <div class="space-y-2">
          ${DEFAULT_ROADMAP_STEPS.map((st) => {
            const done = Boolean(roadmap[st.id]);
            return `
              <label class="flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${done ? 'bg-[#39C98A]/10 border-[#39C98A]/30' : 'bg-[#101A2B] border-white/[0.06] hover:border-white/[0.14]'}">
                <input type="checkbox" ${done ? 'checked' : ''} onchange="PlatDex.toggleRoadmapStep('${esc(g.id)}', '${st.id}')" class="mt-0.5 w-4 h-4 accent-[#39C98A] cursor-pointer">
                <div>
                  <p class="text-xs sm:text-sm font-bold ${done ? 'line-through text-[#8DA4C3]' : 'text-[#E8F1FF]'}">${st.title}</p>
                  <p class="text-xs text-[#8DA4C3] mt-0.5">${st.desc}</p>
                </div>
              </label>
            `;
          }).join('')}
        </div>
      </div>
    </div>
  `;
}

function renderGameJournalTab(g) {
  const entries = state.journal.filter((j) => String(j.gameId) === String(g.id));
  return `
    <div class="space-y-5">
      <form onsubmit="PlatDex.addJournalEntry(event, '${esc(g.id)}')" class="pd-card p-5 space-y-3">
        <h3 class="text-sm font-bold text-[#E8F1FF]">Registrar sesión de juego</h3>
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input type="date" id="gj-date" value="${new Date().toISOString().slice(0, 10)}" class="pd-input">
          <input type="number" step="0.5" min="0.5" id="gj-hours" placeholder="Horas jugadas (ej. 2.5)" required class="pd-input">
          <input type="number" min="0" id="gj-trophies" placeholder="Trofeos obtenidos" class="pd-input">
        </div>
        <textarea id="gj-summary" rows="2" required placeholder="¿Qué avanzaste en esta sesión?" class="pd-input w-full"></textarea>
        <div class="text-right">
          <button type="submit" class="px-5 py-2 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Guardar sesión</button>
        </div>
      </form>

      <div class="space-y-2.5">
        ${entries.length ? entries.map((e) => `
          <div class="pd-card p-4 flex items-start justify-between gap-3">
            <div class="space-y-1">
              <div class="flex items-center gap-2 text-xs font-mono text-[#4BA8FF]">
                <span>${formatShortDate(e.date)}</span>
                <span>·</span>
                <span>${e.hours}h</span>
                ${e.trophiesEarned ? `<span>· +${e.trophiesEarned} trofeos</span>` : ''}
              </div>
              <p class="text-xs sm:text-sm text-[#E8F1FF] leading-relaxed">${esc(e.summary)}</p>
            </div>
            <button type="button" onclick="PlatDex.deleteJournalEntry('${esc(e.id)}')" class="text-xs text-[#8DA4C3] hover:text-[#E45C67]">✕</button>
          </div>
        `).join('') : `<div class="pd-card p-8 text-center text-xs text-[#8DA4C3]">Sin sesiones registradas para este juego aún.</div>`}
      </div>
    </div>
  `;
}

function renderNotesTab(g, m) {
  return `
    <div class="pd-card p-5 space-y-3">
      <h3 class="text-sm font-bold text-[#E8F1FF]">Notas personales</h3>
      <textarea id="game-notes-area" rows="8" placeholder="Escribe builds, ubicaciones, contraseñas de cofres, coleccionables pendientes..." class="pd-input w-full leading-relaxed">${esc(m.personalNotes || g.notes || '')}</textarea>
      <div class="flex justify-end">
        <button type="button" onclick="PlatDex.saveGameNotes('${esc(g.id)}')" class="px-5 py-2 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">Guardar notas</button>
      </div>
    </div>
  `;
}

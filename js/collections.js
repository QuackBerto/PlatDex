import { state, getGameById, isCompleted } from './store.js';
import { esc, platformBadge, formatShortDate, posterCard } from './ui.js';

function renderCollectionHubNav(active) {
  return `
    <div class="pd-subtabs no-scrollbar">
      <button type="button" onclick="PlatDex.navigate('collections')" class="pd-subtab ${active === 'collections' ? 'is-active' : ''}">Sagas y Listas (${state.collections.length})</button>
      <button type="button" onclick="PlatDex.navigate('wishlist')" class="pd-subtab ${active === 'wishlist' ? 'is-active' : ''}">Wishlist (${state.wishlist.filter((w) => !w.purchased).length})</button>
      <button type="button" onclick="PlatDex.navigate('physical')" class="pd-subtab ${active === 'physical' ? 'is-active' : ''}">Colección física (${state.physical.length})</button>
    </div>
  `;
}

export function renderWishlist() {
  const pending = state.wishlist.filter((w) => !w.purchased);
  const bought = state.wishlist.filter((w) => w.purchased);
  const totalSpent = bought.reduce((s, w) => s + (Number(w.boughtPrice) || Number(w.currentPrice) || 0), 0);
  const estDesired = pending.reduce((s, w) => s + (Number(w.targetPrice) || Number(w.currentPrice) || 0), 0);

  return `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          ${renderCollectionHubNav('wishlist')}
          <h1 class="text-2xl font-extrabold text-[#E8F1FF] mt-3">Wishlist y control de compras</h1>
          <p class="text-xs text-[#8DA4C3] mt-0.5">Controla los juegos que deseas comprar y tu historial de gasto</p>
        </div>
        <button type="button" onclick="PlatDex.openAddWishlistModal()" class="px-4 py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">+ Añadir a Wishlist</button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="pd-card p-4">
          <p class="text-[10px] uppercase text-[#8DA4C3] font-bold">Juegos deseados</p>
          <p class="text-2xl font-extrabold font-mono text-[#E8F1FF] mt-1">${pending.length}</p>
        </div>
        <div class="pd-card p-4">
          <p class="text-[10px] uppercase text-[#8DA4C3] font-bold">Presupuesto deseado</p>
          <p class="text-2xl font-extrabold font-mono text-[#4BA8FF] mt-1">$${estDesired.toLocaleString()}</p>
        </div>
        <div class="pd-card p-4">
          <p class="text-[10px] uppercase text-[#8DA4C3] font-bold">Total gastado (Historial)</p>
          <p class="text-2xl font-extrabold font-mono text-[#39C98A] mt-1">$${totalSpent.toLocaleString()}</p>
        </div>
      </div>

      <div class="space-y-3">
        <h2 class="text-sm font-bold text-[#E8F1FF]">Lista de deseos (${pending.length})</h2>
        ${pending.length ? `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            ${pending.map((w) => `
              <div class="pd-card p-4 flex items-start justify-between gap-3">
                <div class="space-y-1.5 min-w-0">
                  <div class="flex flex-wrap items-center gap-2">
                    <h3 class="text-sm font-bold text-[#E8F1FF] truncate">${esc(w.title)}</h3>
                    ${platformBadge(w.platform)}
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded bg-white/10 ${w.priority === 'Alta' ? 'text-[#E45C67]' : (w.priority === 'Media' ? 'text-[#E7B957]' : 'text-[#8DA4C3]')}">Prioridad ${esc(w.priority || 'Media')}</span>
                  </div>
                  <p class="text-xs font-mono text-[#8DA4C3]">
                    Actual: <b class="text-[#E8F1FF]">$${Number(w.currentPrice || 0).toLocaleString()}</b> · Meta: <b class="text-[#39C98A]">$${Number(w.targetPrice || 0).toLocaleString()}</b>${w.releaseDate ? ' · Salida: ' + esc(w.releaseDate) : ''}
                  </p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button type="button" onclick="PlatDex.markWishlistBought('${esc(w.id)}')" class="px-3 py-1.5 rounded-lg bg-[#39C98A]/15 hover:bg-[#39C98A] text-[#39C98A] hover:text-[#080D18] text-xs font-bold transition">Comprado</button>
                  <button type="button" onclick="PlatDex.deleteWishlist('${esc(w.id)}')" class="text-xs text-[#8DA4C3] hover:text-[#E45C67]">✕</button>
                </div>
              </div>
            `).join('')}
          </div>
        ` : `<div class="pd-card p-8 text-center text-xs text-[#8DA4C3]">Tu Wishlist está vacía.</div>`}
      </div>

      ${bought.length ? `
        <div class="space-y-3">
          <h2 class="text-sm font-bold text-[#E8F1FF]">Historial de compras (${bought.length})</h2>
          <div class="pd-card divide-y divide-white/[0.06]">
            ${bought.map((w) => `
              <div class="px-4 py-3 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span class="font-bold text-[#E8F1FF]">${esc(w.title)}</span>
                  <span class="text-[#8DA4C3] ml-2">${esc(w.platform)} · ${formatShortDate(w.boughtDate)}</span>
                </div>
                <div class="flex items-center gap-3">
                  <span class="font-mono font-bold text-[#39C98A]">$${Number(w.boughtPrice || w.currentPrice || 0).toLocaleString()}</span>
                  <button type="button" onclick="PlatDex.deleteWishlist('${esc(w.id)}')" class="text-[#8DA4C3] hover:text-[#E45C67]">✕</button>
                </div>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    </div>
  `;
}

export function renderPhysical() {
  const totalPaid = state.physical.reduce((s, p) => s + (Number(p.price) || 0), 0);
  const totalEst = state.physical.reduce((s, p) => s + (Number(p.estValue) || Number(p.price) || 0), 0);

  return `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          ${renderCollectionHubNav('physical')}
          <h1 class="text-2xl font-extrabold text-[#E8F1FF] mt-3">Colección física</h1>
          <p class="text-xs text-[#8DA4C3] mt-0.5">Inventario de discos, cartuchos, ediciones especiales y valor estimado</p>
        </div>
        <button type="button" onclick="PlatDex.openAddPhysicalModal()" class="px-4 py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">+ Registrar físico</button>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="pd-card p-4"><p class="text-[10px] uppercase text-[#8DA4C3] font-bold">Títulos físicos</p><p class="text-2xl font-extrabold font-mono text-[#E8F1FF] mt-1">${state.physical.length}</p></div>
        <div class="pd-card p-4"><p class="text-[10px] uppercase text-[#8DA4C3] font-bold">Inversión total</p><p class="text-2xl font-extrabold font-mono text-[#4BA8FF] mt-1">$${totalPaid.toLocaleString()}</p></div>
        <div class="pd-card p-4"><p class="text-[10px] uppercase text-[#8DA4C3] font-bold">Valor estimado</p><p class="text-2xl font-extrabold font-mono text-[#39C98A] mt-1">$${totalEst.toLocaleString()}</p></div>
      </div>

      ${state.physical.length ? `
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          ${state.physical.map((p) => `
            <div class="pd-card p-4 space-y-2.5">
              <div class="flex items-start justify-between gap-2">
                <div>
                  <h3 class="text-sm font-bold text-[#E8F1FF]">${esc(p.title)}</h3>
                  <div class="flex items-center gap-2 mt-1">
                    ${platformBadge(p.platform)}
                    <span class="text-[10px] text-[#8DA4C3]">${esc(p.edition || 'Edición estándar')}</span>
                  </div>
                </div>
                <button type="button" onclick="PlatDex.deletePhysical('${esc(p.id)}')" class="text-xs text-[#8DA4C3] hover:text-[#E45C67]">✕</button>
              </div>
              <div class="flex flex-wrap gap-1.5 text-[10px]">
                <span class="px-2 py-0.5 rounded bg-[#101A2B] text-[#E8F1FF]">Estado: ${esc(p.condition || 'Excelente')}</span>
                <span class="px-2 py-0.5 rounded bg-[#101A2B] ${p.hasBox ? 'text-[#39C98A]' : 'text-[#8DA4C3]'}">${p.hasBox ? '✓ Caja' : 'Sin caja'}</span>
                <span class="px-2 py-0.5 rounded bg-[#101A2B] ${p.hasManual ? 'text-[#39C98A]' : 'text-[#8DA4C3]'}">${p.hasManual ? '✓ Manual' : 'Sin manual'}</span>
              </div>
              <div class="flex justify-between text-xs font-mono pt-2 border-t border-white/[0.06] text-[#8DA4C3]">
                <span>Pagado: <b class="text-[#E8F1FF]">$${Number(p.price || 0).toLocaleString()}</b></span>
                <span>Est.: <b class="text-[#39C98A]">$${Number(p.estValue || p.price || 0).toLocaleString()}</b></span>
              </div>
            </div>
          `).join('')}
        </div>
      ` : `<div class="pd-card p-10 text-center text-xs text-[#8DA4C3]">Aún no has registrado videojuegos físicos.</div>`}
    </div>
  `;
}

export function renderJournal() {
  const totalHours = state.journal.reduce((s, j) => s + (Number(j.hours) || 0), 0);
  return `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-2xl font-extrabold text-[#E8F1FF]">Gaming Journal</h1>
          <p class="text-xs text-[#8DA4C3] mt-0.5">${state.journal.length} sesiones registradas · ${totalHours.toFixed(1)} horas documentadas</p>
        </div>
      </div>

      <!-- Quick Add Session -->
      <form onsubmit="PlatDex.addGlobalJournalEntry(event)" class="pd-card p-5 space-y-3">
        <h2 class="text-sm font-bold text-[#E8F1FF]">Nueva entrada en tu diario</h2>
        <div class="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select id="glj-game" required class="pd-input sm:col-span-2">
            <option value="">Selecciona un juego...</option>
            ${state.games.slice().sort((a, b) => a.title.localeCompare(b.title)).map((g) => `<option value="${esc(g.id)}">${esc(g.title)} (${esc(g.platform)})</option>`).join('')}
          </select>
          <input type="date" id="glj-date" value="${new Date().toISOString().slice(0, 10)}" class="pd-input">
          <input type="number" step="0.5" min="0.5" id="glj-hours" required placeholder="Horas (ej. 2)" class="pd-input">
        </div>
        <textarea id="glj-summary" rows="2" required placeholder="¿Qué hiciste en esta sesión? Jefes derrotados, trofeos, impresiones..." class="pd-input w-full"></textarea>
        <div class="flex justify-between items-center">
          <input type="number" min="0" id="glj-trophies" placeholder="Trofeos ganados (opcional)" class="pd-input w-52">
          <button type="submit" class="px-5 py-2 rounded-xl bg-[#0070D1] text-white text-xs font-bold">Registrar sesión</button>
        </div>
      </form>

      <!-- Timeline -->
      ${state.journal.length ? `
        <div class="space-y-3">
          ${state.journal.map((j) => `
            <div class="pd-card p-4 flex items-start justify-between gap-4">
              <div class="space-y-1 min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <button type="button" onclick="PlatDex.openGame('${esc(j.gameId)}')" class="text-sm font-bold text-[#4BA8FF] hover:underline">${esc(j.gameTitle || 'Videojuego')}</button>
                  <span class="text-[11px] font-mono text-[#8DA4C3]">${formatShortDate(j.date)} · ${j.hours}h${j.trophiesEarned ? ` · +${j.trophiesEarned} trofeos` : ''}</span>
                </div>
                <p class="text-xs sm:text-sm text-[#E8F1FF] leading-relaxed">${esc(j.summary)}</p>
              </div>
              <button type="button" onclick="PlatDex.deleteJournalEntry('${esc(j.id)}')" class="text-xs text-[#8DA4C3] hover:text-[#E45C67]">✕</button>
            </div>
          `).join('')}
        </div>
      ` : `<div class="pd-card p-10 text-center text-xs text-[#8DA4C3]">Aún no hay sesiones en tu Gaming Journal.</div>`}
    </div>
  `;
}

export function renderCollections() {
  return `
    <div class="space-y-6">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          ${renderCollectionHubNav('collections')}
          <h1 class="text-2xl font-extrabold text-[#E8F1FF] mt-3">Colecciones y Sagas</h1>
          <p class="text-xs text-[#8DA4C3] mt-0.5">Agrupa franquicias (Soulsborne, Resident Evil, Zelda...) o listas temáticas y sigue su progreso global</p>
        </div>
        <button type="button" onclick="PlatDex.openAddCollectionModal()" class="px-4 py-2.5 rounded-xl bg-[#0070D1] hover:bg-[#4BA8FF] hover:text-[#080D18] text-white text-xs font-bold transition">+ Nueva colección / saga</button>
      </div>

      ${state.collections.length ? `
        <div class="space-y-5">
          ${state.collections.map((col) => {
            const games = (col.gameIds || []).map((id) => getGameById(id)).filter(Boolean);
            const doneCnt = games.filter((g) => isCompleted(g)).length;
            const pct = games.length ? Math.round((doneCnt / games.length) * 100) : 0;
            return `
              <div class="pd-card p-5 space-y-4">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span class="text-[10px] font-bold uppercase tracking-wider text-[#4BA8FF]">${esc(col.type || 'Colección')}</span>
                    <h2 class="text-lg font-bold text-[#E8F1FF]">${esc(col.name)}</h2>
                    <p class="text-xs font-mono text-[#8DA4C3]">${doneCnt} / ${games.length} terminados (${pct}%)</p>
                  </div>
                  <div class="flex items-center gap-2">
                    <button type="button" onclick="PlatDex.openAddGameToCollectionModal('${esc(col.id)}')" class="px-3 py-1.5 rounded-lg bg-[#1E3049] hover:bg-[#0070D1] text-white text-xs font-semibold transition">+ Añadir juego</button>
                    <button type="button" onclick="PlatDex.deleteCollection('${esc(col.id)}')" class="text-xs text-[#8DA4C3] hover:text-[#E45C67] px-2">Eliminar</button>
                  </div>
                </div>
                <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div class="bar-fill h-full ${pct >= 100 ? 'bg-[#39C98A]' : 'bg-[#4BA8FF]'}" style="width:${pct}%"></div>
                </div>
                ${games.length ? `
                  <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                    ${games.map((g) => posterCard(g)).join('')}
                  </div>
                ` : `<p class="text-xs text-[#8DA4C3]">Usa "+ Añadir juego" para armar esta colección o saga.</p>`}
              </div>
            `;
          }).join('')}
        </div>
      ` : `<div class="pd-card p-10 text-center text-xs text-[#8DA4C3]">Aún no tienes colecciones ni sagas creadas.</div>`}
    </div>
  `;
}

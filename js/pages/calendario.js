/**
 * Tela 3: Calendário Semanal (calendario.html) — MODO CONSULTA TRAVADO
 * Grade horária 07:00–19:00 com suporte a horários fracionados (ex.: 12:15, 16:30).
 * Movimentação e reagendamento ficam centralizados exclusivamente na Sala de Vidro (#grade).
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'calendario.html', requiredPerm: 'view_calendario' });
  if (!boot.allowed) return;

  const { escapeHtml, can } = window.JIPAuth;
  const {
    VENUES, MODALIDADES, EVENT_DAYS, buildTimeSlots, normalizeTimeString,
    formatTeamLabel, renderTeamInlineHtml
  } = window.JIPRules;

  const canSalaVidro = can('view_sala_vidro');
  const btnGoSv = document.getElementById('btnGoSalaVidro');
  if (btnGoSv) btnGoSv.style.display = canSalaVidro ? 'inline-flex' : 'none';

  function refreshCatalogSelects() {
    const calVenue = document.getElementById('calVenue');
    const calSport = document.getElementById('calSport');

    const prevCalV = calVenue.value || 'all';
    const prevCalS = calSport.value || 'all';

    calVenue.innerHTML =
      `<option value="all">Todas as Arenas (${VENUES.length} espaços)</option>` +
      VENUES.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
    calSport.innerHTML =
      '<option value="all">Todas as Modalidades</option>' +
      MODALIDADES.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');

    calVenue.value = (prevCalV === 'all' || VENUES.includes(prevCalV)) ? prevCalV : 'all';
    calSport.value = (prevCalS === 'all' || MODALIDADES.some((m) => m.id === prevCalS)) ? prevCalS : 'all';
  }
  refreshCatalogSelects();

  function computeVisibleSlots(filteredMatches) {
    const intervalSel = document.getElementById('calInterval');
    const mode = intervalSel ? intervalSel.value : 'auto';
    let baseSlots;
    if (mode === '15') {
      baseSlots = buildTimeSlots(15, 7, 19);
    } else if (mode === '30') {
      baseSlots = buildTimeSlots(30, 7, 19);
    } else {
      baseSlots = buildTimeSlots(60, 7, 19);
    }
    const set = new Set(baseSlots);
    (filteredMatches || []).forEach((m) => {
      if (m && m.time) set.add(normalizeTimeString(m.time, m.time));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function renderCalendar() {
    const state = window.JIPDB.getState();
    const fVenue = document.getElementById('calVenue').value;
    const fSport = document.getElementById('calSport').value;
    const fStatus = document.getElementById('calStatus').value;

    const filtered = (state.matches || []).filter((m) => {
      if (fVenue !== 'all' && m.venue !== fVenue) return false;
      if (fSport !== 'all' && m.modality !== fSport) return false;
      if (fStatus !== 'all' && m.status !== fStatus) return false;
      return true;
    });

    const visibleSlots = computeVisibleSlots(filtered);
    const grid = document.getElementById('calendarMatrix');
    let html = `<div class="cal-head">Horário</div>`;
    EVENT_DAYS.forEach((d) => {
      html += `<div class="cal-head">${escapeHtml(d.label)}<small>${escapeHtml(d.note)}</small></div>`;
    });

    visibleSlots.forEach((slot) => {
      const isFractional = !slot.endsWith(':00');
      html += `<div class="cal-time" style="${isFractional ? 'background:#F0F9FF;color:#0369A1;font-size:0.78rem;' : ''}">${escapeHtml(slot)}</div>`;
      EVENT_DAYS.forEach((day) => {
        const cellMatches = filtered.filter((m) => m.day === day.key && normalizeTimeString(m.time, m.time) === slot);
        const cardsHtml = cellMatches.map((m) => {
          const stClass = m.status === 'ao_vivo' ? 'live' : m.status === 'finalizada' ? 'finalizada' : '';
          const statusLbl = m.status === 'ao_vivo' ? '● AO VIVO' : m.status === 'finalizada' ? `✓ ${m.scoreA}×${m.scoreB}` : 'Agendado';
          const lblA = formatTeamLabel(state, m.teamA, { short: true });
          const lblB = formatTeamLabel(state, m.teamB, { short: true });
          return `
            <div class="cal-event ${stClass}" draggable="false" style="cursor:pointer;" data-match-id="${escapeHtml(m.id)}">
              <div class="cal-event-title">${escapeHtml(lblA)} × ${escapeHtml(lblB)}</div>
              <div class="cal-event-meta"><strong>${escapeHtml(m.modality)}</strong> • ${escapeHtml(m.venue)}</div>
              <div class="cal-event-meta">🕒 ${escapeHtml(m.time)} • ${escapeHtml(m.phase)} • <strong>${statusLbl}</strong></div>
            </div>
          `;
        }).join('');

        html += `<div class="cal-cell" data-day="${day.key}" data-time="${escapeHtml(slot)}">${cardsHtml}</div>`;
      });
    });

    grid.innerHTML = html;

    // Clique abre apenas detalhes em modo leitura (sem drag & drop nesta aba)
    grid.querySelectorAll('.cal-event').forEach((card) => {
      card.addEventListener('click', () => openMatchDetailModal(card.getAttribute('data-match-id')));
    });
  }

  function openMatchDetailModal(matchId) {
    const state = window.JIPDB.getState();
    const m = (state.matches || []).find((x) => x.id === matchId);
    if (!m) return;

    const dayObj = EVENT_DAYS.find((d) => d.key === m.day);
    const dayLbl = dayObj ? `${dayObj.label} (${dayObj.note})` : m.day;
    const statusChip = m.status === 'ao_vivo'
      ? '<span class="chip chip-live">● AO VIVO</span>'
      : m.status === 'finalizada'
        ? '<span class="chip chip-done">✓ Finalizada</span>'
        : '<span class="chip chip-sched">🕒 Agendada</span>';

    document.getElementById('matchModalTitle').textContent = `${m.id} • ${m.modality} (${m.phase})`;
    document.getElementById('matchDetailBody').innerHTML = `
      <div class="match-versus mb-2" style="padding:1rem;">
        <div class="team-side">${renderTeamInlineHtml(state, m.teamA, { size: 'sm', stack: true })}</div>
        <div class="score-pill">${m.scoreA} × ${m.scoreB}</div>
        <div class="team-side right">${renderTeamInlineHtml(state, m.teamB, { size: 'sm', stack: true })}</div>
      </div>
      <div class="grid-2" style="font-size:0.84rem;gap:0.65rem;">
        <div><strong>Dia:</strong><br>${escapeHtml(dayLbl)}</div>
        <div><strong>Horário:</strong><br><span class="text-mono" style="font-weight:800;">🕒 ${escapeHtml(m.time)}</span></div>
        <div><strong>Arena / Local:</strong><br>📍 ${escapeHtml(m.venue)}</div>
        <div><strong>Status:</strong><br>${statusChip}</div>
        <div><strong>Árbitro:</strong><br>${escapeHtml(m.referee || 'A definir')}</div>
        <div><strong>Categoria:</strong><br>${escapeHtml(m.category || m.grade || '—')}</div>
      </div>
      <div class="alert alert-info mt-2" style="margin-bottom:0;font-size:0.78rem;">
        🔒 Calendário em modo consulta. Alterações de horário ou local são realizadas exclusivamente na <strong>Sala de Vidro</strong>.
      </div>
    `;

    const panelLink = document.getElementById('mOpenPanelLink');
    const sumulaLink = document.getElementById('mOpenSumulaLink');
    const svLink = document.getElementById('mGoSalaVidroLink');

    if (panelLink) {
      panelLink.href = `painel.html?match=${encodeURIComponent(m.id)}`;
      panelLink.style.display = can('view_painel') ? 'inline-flex' : 'none';
    }
    if (sumulaLink) {
      sumulaLink.href = `sumulas.html?match=${encodeURIComponent(m.id)}`;
      sumulaLink.style.display = (m.status === 'finalizada' && can('view_sumulas')) ? 'inline-flex' : 'none';
    }
    if (svLink) {
      svLink.href = `sala-de-vidro.html?match=${encodeURIComponent(m.id)}#grade`;
      svLink.style.display = canSalaVidro ? 'inline-flex' : 'none';
    }

    document.getElementById('matchModal').classList.add('open');
  }

  function closeModal() {
    document.getElementById('matchModal').classList.remove('open');
  }

  document.getElementById('closeMatchModal').addEventListener('click', closeModal);
  document.getElementById('cancelMatchModal').addEventListener('click', closeModal);

  ['calVenue', 'calSport', 'calStatus', 'calInterval'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', renderCalendar);
  });

  window.JIPDB.subscribe(() => {
    refreshCatalogSelects();
    renderCalendar();
  });
  renderCalendar();
})();

/**
 * Tela 3: Calendário Semanal (calendario.html)
 * Grade horária 08:00–15:00 Seg–Sex + Filtros de Arena/Esporte + Drag & Drop
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'calendario.html', requiredPerm: 'view_calendario' });
  if (!boot.allowed) return;

  const { escapeHtml, can, toast } = window.JIPAuth;
  const { VENUES, MODALIDADES, COMPETICOES_16, EVENT_DAYS, TIME_SLOTS, buildTimeSlots, normalizeTimeString, TURMAS, getModalityConfig, getTurmaInfo, generateNextMatchId } = window.JIPRules;

  const canDrag = can('schedule_drag');
  if (!canDrag) {
    document.getElementById('btnNewMatch').style.display = 'none';
    document.getElementById('dragHint').style.display = 'none';
  }

  document.getElementById('mDay').innerHTML = EVENT_DAYS.map((d) => `<option value="${d.key}">${d.label}</option>`).join('');
  const mTimeSuggestions = document.getElementById('mTimeSuggestions');
  if (mTimeSuggestions) {
    mTimeSuggestions.innerHTML = TIME_SLOTS.map((t) => `<option value="${t}"></option>`).join('');
  }

  // Botões rápidos :00 / :15 / :30 / :45 no modal para facilitar horários fracionados (ex.: 12:15, 16:30)
  document.querySelectorAll('#mTimeQuickMins [data-set-min]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = document.getElementById('mTime');
      const cur = normalizeTimeString(inp.value, '08:00');
      const hh = cur.slice(0, 2);
      inp.value = `${hh}:${btn.getAttribute('data-set-min')}`;
    });
  });

  function refreshCatalogSelects() {
    const calVenue = document.getElementById('calVenue');
    const calSport = document.getElementById('calSport');
    const mMod = document.getElementById('mModality');
    const mVenue = document.getElementById('mVenue');
    const mTeamA = document.getElementById('mTeamA');
    const mTeamB = document.getElementById('mTeamB');

    const prevCalV = calVenue.value || 'all';
    const prevCalS = calSport.value || 'all';
    const prevMMod = mMod.value;
    const prevMVen = mVenue.value;
    const prevTA = mTeamA.value;
    const prevTB = mTeamB.value;

    mTeamA.innerHTML = TURMAS.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`).join('');
    mTeamB.innerHTML = TURMAS.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`).join('');
    if (prevTA && TURMAS.some((t) => t.name === prevTA)) mTeamA.value = prevTA;
    if (prevTB && TURMAS.some((t) => t.name === prevTB)) mTeamB.value = prevTB;

    calVenue.innerHTML =
      `<option value="all">Todas as Arenas (${VENUES.length} espaços)</option>` +
      VENUES.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
    calSport.innerHTML =
      '<option value="all">Todas as Modalidades</option>' +
      MODALIDADES.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');

    mMod.innerHTML = COMPETICOES_16.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)} (${escapeHtml(c.gender)})</option>`).join('');
    mVenue.innerHTML = VENUES.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');

    calVenue.value = (prevCalV === 'all' || VENUES.includes(prevCalV)) ? prevCalV : 'all';
    calSport.value = (prevCalS === 'all' || MODALIDADES.some((m) => m.id === prevCalS)) ? prevCalS : 'all';
    if (prevMMod && COMPETICOES_16.some((c) => c.id === prevMMod)) mMod.value = prevMMod;
    if (prevMVen && VENUES.includes(prevMVen)) mVenue.value = prevMVen;
  }
  refreshCatalogSelects();

  let draggedMatchId = null;

  function computeVisibleSlots(filteredMatches) {
    const intervalSel = document.getElementById('calInterval');
    const mode = intervalSel ? intervalSel.value : 'auto';
    let baseSlots;
    if (mode === '15') {
      baseSlots = buildTimeSlots(15, 7, 19);
    } else if (mode === '30') {
      baseSlots = buildTimeSlots(30, 7, 19);
    } else {
      // Inteligente: horas cheias 07:00–19:00 + todos os horários fracionados presentes nos jogos filtrados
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
          const lblA = window.JIPRules.formatTeamLabel(state, m.teamA, { short: true });
          const lblB = window.JIPRules.formatTeamLabel(state, m.teamB, { short: true });
          return `
            <div class="cal-event ${stClass}" draggable="${canDrag ? 'true' : 'false'}" data-match-id="${escapeHtml(m.id)}">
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

    // Bind Click & Drag-and-Drop
    grid.querySelectorAll('.cal-event').forEach((card) => {
      const id = card.getAttribute('data-match-id');
      card.addEventListener('click', () => openMatchModal(id));
      if (canDrag) {
        card.addEventListener('dragstart', (e) => {
          draggedMatchId = id;
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', id);
        });
      }
    });

    if (canDrag) {
      grid.querySelectorAll('.cal-cell').forEach((cell) => {
        cell.addEventListener('dragover', (e) => {
          e.preventDefault();
          cell.classList.add('drag-over');
        });
        cell.addEventListener('dragleave', () => cell.classList.remove('drag-over'));
        cell.addEventListener('drop', async (e) => {
          e.preventDefault();
          cell.classList.remove('drag-over');
          const id = e.dataTransfer.getData('text/plain') || draggedMatchId;
          if (!id) return;
          const newDay = cell.getAttribute('data-day');
          const newTime = cell.getAttribute('data-time');
          const stateNow = window.JIPDB.getState();
          const match = stateNow.matches.find((m) => m.id === id);
          if (!match) return;
          if (match.day === newDay && match.time === newTime) return;

          const oldSlot = `${match.day} ${match.time}`;
          match.day = newDay;
          match.time = newTime;

          // Se um filtro de arena estiver ativo, oferece mudança automática ou mantém
          const fV = document.getElementById('calVenue').value;
          if (fV !== 'all') match.venue = fV;

          const sess = window.JIPAuth.getSession();
          await window.JIPDB.addAuditLog(sess.name, sess.role, 'RESCHEDULE_DRAG', `Moveu ${match.id} (${match.teamA} × ${match.teamB}) de ${oldSlot} para ${newDay} ${newTime}.`);
          toast(`Partida ${match.id} remanejada para ${newDay.slice(5)} às ${newTime}!`, 'success');
          renderCalendar();
        });
      });
    }
  }

  function openMatchModal(matchId = null) {
    const state = window.JIPDB.getState();
    const modal = document.getElementById('matchModal');
    const link = document.getElementById('mOpenPanelLink');

    if (matchId) {
      const m = state.matches.find((x) => x.id === matchId);
      if (!m) return;
      document.getElementById('matchModalTitle').textContent = `Confronto ${m.id} — Editar Horário/Local`;
      document.getElementById('mId').value = m.id;
      const compVal = COMPETICOES_16.some((c) => c.id === m.competition) ? m.competition : (COMPETICOES_16.find((c) => c.modality === m.modality) || COMPETICOES_16[0] || {}).id || m.modality;
      document.getElementById('mModality').value = compVal;
      document.getElementById('mPhase').value = m.phase;
      document.getElementById('mTeamA').value = m.teamA;
      document.getElementById('mTeamB').value = m.teamB;
      document.getElementById('mDay').value = m.day;
      document.getElementById('mTime').value = normalizeTimeString(m.time, '08:00');
      document.getElementById('mVenue').value = m.venue;
      document.getElementById('mReferee').value = m.referee || '';
      link.href = `painel.html?match=${encodeURIComponent(m.id)}`;
      link.style.display = 'inline-flex';
    } else {
      document.getElementById('matchModalTitle').textContent = 'Agendar Novo Confronto';
      document.getElementById('mId').value = '';
      document.getElementById('mModality').value = (COMPETICOES_16.find((c) => c.id === 'Futebol Society') || COMPETICOES_16[0] || {}).id || 'Futebol Society';
      document.getElementById('mPhase').value = 'Fase de Grupos';
      document.getElementById('mTeamA').value = (TURMAS[0] && TURMAS[0].name) || '';
      document.getElementById('mTeamB').value = (TURMAS[1] && TURMAS[1].name) || (TURMAS[0] && TURMAS[0].name) || '';
      document.getElementById('mDay').value = '2027-09-14';
      document.getElementById('mTime').value = '08:00';
      document.getElementById('mVenue').value = VENUES.includes('Campo') ? 'Campo' : (VENUES[0] || 'Campo');
      document.getElementById('mReferee').value = 'Prof. Marcelo Rocha';
      link.style.display = 'none';
    }
    modal.classList.add('open');
  }

  function closeModal() {
    document.getElementById('matchModal').classList.remove('open');
  }

  document.getElementById('btnNewMatch').addEventListener('click', () => openMatchModal(null));
  document.getElementById('closeMatchModal').addEventListener('click', closeModal);
  document.getElementById('cancelMatchModal').addEventListener('click', closeModal);

  document.getElementById('matchForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!canDrag) return toast('Apenas Coordenador ou Master podem alterar agendamentos.', 'error');

    const state = window.JIPDB.getState();
    const id = document.getElementById('mId').value;
    const compId = document.getElementById('mModality').value;
    const compObj = COMPETICOES_16.find((c) => c.id === compId);
    const mod = compObj ? compObj.modality : compId;
    const compGender = compObj ? compObj.gender : 'Misto (Fem/Masc)';
    const teamA = document.getElementById('mTeamA').value;
    const teamB = document.getElementById('mTeamB').value;
    if (teamA === teamB) return toast('Selecione duas turmas diferentes.', 'warn');

    const infoA = getTurmaInfo(teamA);
    const modCfg = getModalityConfig(mod);
    const sess = window.JIPAuth.getSession();

    if (id) {
      const m = state.matches.find((x) => x.id === id);
      if (m) {
        m.modality = mod;
        m.competition = compId;
        m.gender = compGender;
        m.phase = document.getElementById('mPhase').value;
        m.teamA = teamA;
        m.teamB = teamB;
        m.day = document.getElementById('mDay').value;
        m.time = normalizeTimeString(document.getElementById('mTime').value, '08:00');
        m.venue = document.getElementById('mVenue').value;
        const refInput = document.getElementById('mReferee').value.trim();
        const refUser = (state.users || []).find((u) => u.name.toLowerCase() === refInput.toLowerCase() || u.email.toLowerCase() === refInput.toLowerCase());
        m.referee = refUser ? refUser.name : (refInput || 'A definir');
        m.refereeId = refUser ? refUser.id : '';
        m.refereeEmail = refUser ? refUser.email : '';
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'UPDATE_SCHEDULE', `Atualizou agendamento de ${m.id}.`);
      }
    } else {
      const newId = generateNextMatchId(state.matches);
      const refInput = document.getElementById('mReferee').value.trim();
      const refUser = (state.users || []).find((u) => u.name.toLowerCase() === refInput.toLowerCase() || u.email.toLowerCase() === refInput.toLowerCase());
      state.matches.push({
        id: newId,
        competition: compId,
        modality: mod,
        gender: compGender,
        grade: infoA.grade,
        category: infoA.category,
        phase: document.getElementById('mPhase').value,
        bracketSlot: null,
        teamA,
        teamB,
        scoreA: 0,
        scoreB: 0,
        woWinner: null,
        day: document.getElementById('mDay').value,
        time: normalizeTimeString(document.getElementById('mTime').value, '08:00'),
        venue: document.getElementById('mVenue').value,
        status: 'agendada',
        referee: refUser ? refUser.name : (refInput || 'A definir'),
        refereeId: refUser ? refUser.id : '',
        refereeEmail: refUser ? refUser.email : '',
        scorer: sess.name,
        currentPeriod: 1,
        clockSeconds: modCfg.periodSeconds,
        clockRunning: false,
        periodScores: [{ period: 1, scoreA: 0, scoreB: 0 }],
        stoppageByPeriod: {},
        penalties: null,
        presentA: [],
        presentB: [],
        checklistDone: false,
        events: [],
        blueCardTimers: [],
        redCardTimers: [],
        signatures: { capA: '', capB: '' },
        observations: '',
        finalizedAt: null,
        rectifiedHistory: []
      });
      await window.JIPDB.addAuditLog(sess.name, sess.role, 'CREATE_MATCH', `Agendou ${newId}: ${teamA} × ${teamB} (${compObj ? compObj.label : mod}).`);
    }

    closeModal();
    toast('Calendário atualizado!', 'success');
    renderCalendar();
  });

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

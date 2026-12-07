/**
 * Tela 11: Sala de Vidro (sala-de-vidro.html)
 * Gestão dinâmica de Esportes, Modalidades/Competições, Locais/Arenas e Remanejamento de Contingência.
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'sala-de-vidro.html', requiredPerm: 'view_sala_vidro' });
  if (!boot.allowed) return;

  const { escapeHtml, toast, getUserCategories, isMatchAssignedToUser } = window.JIPAuth;
  const { EVENT_DAYS, TIME_SLOTS, ensureCatalog } = window.JIPRules;

  const VALID_TABS = ['remanejar', 'arbitragem', 'locais', 'esportes', 'modalidades'];

  const SCORE_PRESETS = {
    gol: [{ label: '+1 GOL', pts: 1, eventType: 'gol' }],
    ponto: [{ label: '+1 PONTO', pts: 1, eventType: 'ponto' }],
    basquete: [
      { label: '+1 LL', pts: 1, eventType: 'cesta_1' },
      { label: '+2 PTS', pts: 2, eventType: 'cesta_2' },
      { label: '+3 PTS', pts: 3, eventType: 'cesta_3' }
    ],
    dez: [{ label: '+10 PTS', pts: 10, eventType: 'ponto' }],
    cem: [{ label: '+100 PTS', pts: 100, eventType: 'ponto' }],
    nota: [{ label: '+1 NOTA', pts: 1, eventType: 'nota' }]
  };

  const VENUE_STATUS_META = {
    disponivel: { label: 'Disponível', icon: '✅', chipClass: 'chip-done' },
    atencao: { label: 'Atenção / Chuva', icon: '🌧️', chipClass: 'chip-sched' },
    interditado: { label: 'Interditado', icon: '🚫', chipClass: 'chip-susp' }
  };

  function getCatalog(state) {
    return ensureCatalog(state);
  }

  function getDayLabel(dayKey) {
    const found = EVENT_DAYS.find((d) => d.key === dayKey);
    return found ? found.label : dayKey;
  }

  function detectScorePreset(sport) {
    const btns = (sport && sport.scoreButtons) || [];
    if (btns.length >= 3) return 'basquete';
    const first = btns[0];
    if (!first) return 'ponto';
    if (first.eventType === 'gol') return 'gol';
    if (first.eventType === 'nota') return 'nota';
    if (Number(first.pts) === 100) return 'cem';
    if (Number(first.pts) === 10) return 'dez';
    return 'ponto';
  }

  // ---- Navegação por Abas ----
  function setActiveTab(tabId, updateHash = true) {
    const target = VALID_TABS.includes(tabId) ? tabId : 'remanejar';
    document.querySelectorAll('#vidroTabs [data-vidro-tab]').forEach((btn) => {
      const isActive = btn.getAttribute('data-vidro-tab') === target;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });
    document.querySelectorAll('[data-vidro-panel]').forEach((panel) => {
      panel.hidden = panel.getAttribute('data-vidro-panel') !== target;
    });
    if (updateHash && window.history && window.history.replaceState) {
      const newHash = target === 'remanejar' ? '' : `#${target}`;
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}${newHash}`);
    }
  }

  document.querySelectorAll('#vidroTabs [data-vidro-tab]').forEach((btn) => {
    btn.addEventListener('click', () => setActiveTab(btn.getAttribute('data-vidro-tab')));
  });

  const initialHash = (window.location.hash || '').replace(/^#/, '');
  setActiveTab(VALID_TABS.includes(initialHash) ? initialHash : 'remanejar', false);

  // ---- Helpers de Selects Dinâmicos ----
  function populateStaticFilters() {
    const relDay = document.getElementById('relDay');
    relDay.innerHTML = '<option value="all">Todos os dias</option>' +
      EVENT_DAYS.map((d) => `<option value="${escapeHtml(d.key)}">${escapeHtml(d.label)} — ${escapeHtml(d.note)}</option>`).join('');

    const relTime = document.getElementById('relTime');
    relTime.innerHTML = '<option value="all">Todos os horários (07:00–19:00 • frações 15 min)</option>' +
      TIME_SLOTS.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join('');

    const dayOpts = '<option value="all">Todos os dias</option>' +
      EVENT_DAYS.map((d) => `<option value="${escapeHtml(d.key)}">${escapeHtml(d.label)}</option>`).join('');
    document.getElementById('arbBatchDay').innerHTML = dayOpts;
    document.getElementById('arbFilterDay').innerHTML = dayOpts;
  }
  populateStaticFilters();

  function getRefereeUsers(state) {
    const roleOrd = { arbitro: 0, coord: 1, master: 2 };
    return (state.users || [])
      .filter((u) => getUserCategories(u).includes('arbitragem'))
      .sort((a, b) => (roleOrd[a.role] ?? 9) - (roleOrd[b.role] ?? 9) || a.name.localeCompare(b.name, 'pt-BR'));
  }

  function getAssignedRefUser(match, refUsers) {
    if (!match) return null;
    return refUsers.find((u) => isMatchAssignedToUser(match, u)) || null;
  }

  function findRefConflict(matches, user, day, time, excludeMatchId) {
    if (!user) return null;
    return (matches || []).find(
      (m) => m.id !== excludeMatchId &&
        m.status !== 'finalizada' &&
        m.day === day &&
        m.time === time &&
        isMatchAssignedToUser(m, user)
    ) || null;
  }

  function syncDynamicSelects(state) {
    const cat = getCatalog(state);
    const activeVenues = cat.venues.filter((v) => v.active !== false);
    const allVenueNames = cat.venues.map((v) => v.name);
    const matches = state.matches || [];

    const countPendingByVenue = (vName) =>
      matches.filter((m) => m.venue === vName && m.status !== 'finalizada').length;

    // Select Origem e Destino no Remanejamento
    const selFrom = document.getElementById('relFromVenue');
    const selTo = document.getElementById('relToVenue');
    const prevFrom = selFrom.value;
    const prevTo = selTo.value;

    selFrom.innerHTML = cat.venues.map((v) => {
      const st = VENUE_STATUS_META[v.status] || VENUE_STATUS_META.disponivel;
      const cnt = countPendingByVenue(v.name);
      return `<option value="${escapeHtml(v.name)}">${escapeHtml(v.name)} (${cnt} ativo${cnt === 1 ? '' : 's'} • ${st.icon} ${st.label})</option>`;
    }).join('');

    selTo.innerHTML = activeVenues.map((v) => {
      const st = VENUE_STATUS_META[v.status] || VENUE_STATUS_META.disponivel;
      return `<option value="${escapeHtml(v.name)}">${escapeHtml(v.name)} [${escapeHtml(v.type)} • ${st.icon} ${st.label}]</option>`;
    }).join('');

    if (prevFrom && allVenueNames.includes(prevFrom)) {
      selFrom.value = prevFrom;
    } else if (cat.venues.find((v) => v.name === 'Campo')) {
      selFrom.value = 'Campo';
    }

    const activeNames = activeVenues.map((v) => v.name);
    if (prevTo && activeNames.includes(prevTo)) {
      selTo.value = prevTo;
    } else {
      const covered = activeVenues.find((v) => v.type === 'Coberta' && v.name !== selFrom.value);
      const other = activeVenues.find((v) => v.name !== selFrom.value);
      selTo.value = (covered || other || activeVenues[0] || {}).name || '';
    }

    // Filtro de local no remanejamento pontual
    const singleVenueSel = document.getElementById('singleMatchVenue');
    const prevSingleV = singleVenueSel.value || 'all';
    singleVenueSel.innerHTML = '<option value="all">Todos os locais</option>' +
      allVenueNames.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    singleVenueSel.value = allVenueNames.includes(prevSingleV) ? prevSingleV : 'all';

    // Filtro de esporte na aba Modalidades
    const compFilterSel = document.getElementById('compSportFilter');
    const prevCompF = compFilterSel.value || 'all';
    compFilterSel.innerHTML = '<option value="all">Todos os esportes</option>' +
      cat.sports.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');
    compFilterSel.value = cat.sports.some((s) => s.id === prevCompF) ? prevCompF : 'all';

    // Selects nos Modais (Local padrão do esporte e Esporte base da modalidade)
    const sDefaultVenue = document.getElementById('sDefaultVenue');
    const prevDefV = sDefaultVenue.value;
    sDefaultVenue.innerHTML = activeVenues.map((v) => `<option value="${escapeHtml(v.name)}">${escapeHtml(v.name)}</option>`).join('');
    if (prevDefV && activeNames.includes(prevDefV)) sDefaultVenue.value = prevDefV;

    const cModality = document.getElementById('cModality');
    const prevCMod = cModality.value;
    cModality.innerHTML = cat.sports.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${escapeHtml(s.type)})</option>`).join('');
    if (prevCMod && cat.sports.some((s) => s.id === prevCMod)) cModality.value = prevCMod;

    // Selects da Aba Convocar Arbitragem
    const refUsers = getRefereeUsers(state);
    const refOptHtml = refUsers.map((u) => {
      const roleTag = u.role === 'arbitro' ? 'Árbitro' : u.role === 'coord' ? 'Coord.' : 'Master';
      return `<option value="${escapeHtml(u.id)}">${escapeHtml(u.name)} (${roleTag})</option>`;
    }).join('');

    const arbBatchUser = document.getElementById('arbBatchUser');
    const prevBatchU = arbBatchUser.value;
    arbBatchUser.innerHTML = refOptHtml || '<option value="">Nenhum operador com acesso de arbitragem</option>';
    if (prevBatchU && refUsers.some((u) => u.id === prevBatchU)) arbBatchUser.value = prevBatchU;

    const arbBatchVenue = document.getElementById('arbBatchVenue');
    const prevBatchV = arbBatchVenue.value || 'all';
    arbBatchVenue.innerHTML = '<option value="all">Todos os locais</option>' +
      allVenueNames.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    arbBatchVenue.value = (prevBatchV === 'all' || allVenueNames.includes(prevBatchV)) ? prevBatchV : 'all';

    const arbBatchSport = document.getElementById('arbBatchSport');
    const prevBatchS = arbBatchSport.value || 'all';
    arbBatchSport.innerHTML = '<option value="all">Todos os esportes</option>' +
      cat.sports.map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)}</option>`).join('');
    arbBatchSport.value = (prevBatchS === 'all' || cat.sports.some((s) => s.id === prevBatchS)) ? prevBatchS : 'all';

    const arbFilterVenue = document.getElementById('arbFilterVenue');
    const prevArbFV = arbFilterVenue.value || 'all';
    arbFilterVenue.innerHTML = '<option value="all">Todos os locais</option>' +
      allVenueNames.map((n) => `<option value="${escapeHtml(n)}">${escapeHtml(n)}</option>`).join('');
    arbFilterVenue.value = (prevArbFV === 'all' || allVenueNames.includes(prevArbFV)) ? prevArbFV : 'all';

    const arbFilterRef = document.getElementById('arbFilterRef');
    const prevArbFR = arbFilterRef.value || 'all';
    arbFilterRef.innerHTML = '<option value="all">Todos os árbitros</option><option value="__none__">Sem árbitro</option>' + refOptHtml;
    arbFilterRef.value = (prevArbFR === 'all' || prevArbFR === '__none__' || refUsers.some((u) => u.id === prevArbFR)) ? prevArbFR : 'all';
  }

  // ---- Motor de Prévia e Cálculo de Remanejamento ----
  function getSelectedConflictPolicy() {
    const checked = document.querySelector('input[name="relConflictPolicy"]:checked');
    return checked ? checked.value : 'next_free';
  }

  function findNextFreeSlot(targetVenue, startDay, startTime, occupiedSet) {
    const dayKeys = EVENT_DAYS.map((d) => d.key);
    const startDayIdx = Math.max(0, dayKeys.indexOf(startDay));
    const startTimeIdx = Math.max(0, TIME_SLOTS.indexOf(startTime));

    // 1. Tenta horários posteriores no mesmo dia
    for (let t = startTimeIdx + 1; t < TIME_SLOTS.length; t++) {
      const key = `${targetVenue}|${startDay}|${TIME_SLOTS[t]}`;
      if (!occupiedSet.has(key)) return { day: startDay, time: TIME_SLOTS[t] };
    }
    // 2. Tenta horários anteriores no mesmo dia
    for (let t = 0; t < startTimeIdx; t++) {
      const key = `${targetVenue}|${startDay}|${TIME_SLOTS[t]}`;
      if (!occupiedSet.has(key)) return { day: startDay, time: TIME_SLOTS[t] };
    }
    // 3. Tenta dias seguintes
    for (let d = startDayIdx + 1; d < dayKeys.length; d++) {
      for (let t = 0; t < TIME_SLOTS.length; t++) {
        const key = `${targetVenue}|${dayKeys[d]}|${TIME_SLOTS[t]}`;
        if (!occupiedSet.has(key)) return { day: dayKeys[d], time: TIME_SLOTS[t] };
      }
    }
    // 4. Tenta dias anteriores como último recurso
    for (let d = 0; d < startDayIdx; d++) {
      for (let t = 0; t < TIME_SLOTS.length; t++) {
        const key = `${targetVenue}|${dayKeys[d]}|${TIME_SLOTS[t]}`;
        if (!occupiedSet.has(key)) return { day: dayKeys[d], time: TIME_SLOTS[t] };
      }
    }
    return null;
  }

  function computeRelocationPlan(state) {
    const mode = document.getElementById('relMode').value;
    const fromVenue = document.getElementById('relFromVenue').value;
    const toVenue = document.getElementById('relToVenue').value;
    const dayFilter = document.getElementById('relDay').value;
    const timeFilter = document.getElementById('relTime').value;
    const scope = document.getElementById('relStatusScope').value;
    const policy = getSelectedConflictPolicy();

    if (!fromVenue || !toVenue || fromVenue === toVenue) {
      return { valid: false, reason: 'Selecione dois locais diferentes para simular o remanejamento.', items: [], conflicts: 0, shifted: 0 };
    }

    const matchesStatus = (m) => scope === 'active'
      ? (m.status === 'agendada' || m.status === 'ao_vivo')
      : m.status === 'agendada';

    const matchesFilters = (m) => {
      if (!matchesStatus(m)) return false;
      if (dayFilter !== 'all' && m.day !== dayFilter) return false;
      if (timeFilter !== 'all' && m.time !== timeFilter) return false;
      return true;
    };

    const allMatches = state.matches || [];
    const targetMatches = allMatches.filter((m) => {
      if (!matchesFilters(m)) return false;
      if (mode === 'swap') return m.venue === fromVenue || m.venue === toVenue;
      return m.venue === fromVenue;
    }).sort((a, b) => `${a.day}${a.time}${a.id}`.localeCompare(`${b.day}${b.time}${b.id}`));

    const movingIds = new Set(targetMatches.map((m) => m.id));
    const occupied = new Set();
    allMatches.forEach((m) => {
      if (!movingIds.has(m.id) && m.status !== 'finalizada') {
        occupied.add(`${m.venue}|${m.day}|${m.time}`);
      }
    });

    const items = [];
    let conflicts = 0;
    let shifted = 0;

    targetMatches.forEach((m) => {
      const destVenue = mode === 'swap'
        ? (m.venue === fromVenue ? toVenue : fromVenue)
        : toVenue;
      const desiredKey = `${destVenue}|${m.day}|${m.time}`;
      const hasConflict = occupied.has(desiredKey);

      let newDay = m.day;
      let newTime = m.time;
      let statusTag = 'livre';

      if (hasConflict) {
        if (mode === 'move' && policy === 'next_free') {
          const freeSlot = findNextFreeSlot(destVenue, m.day, m.time, occupied);
          if (freeSlot) {
            newDay = freeSlot.day;
            newTime = freeSlot.time;
            statusTag = 'realocado';
            shifted++;
          } else {
            statusTag = 'conflito';
            conflicts++;
          }
        } else {
          statusTag = 'conflito';
          conflicts++;
        }
      }

      occupied.add(`${destVenue}|${newDay}|${newTime}`);
      items.push({
        match: m,
        prevVenue: m.venue,
        prevDay: m.day,
        prevTime: m.time,
        newVenue: destVenue,
        newDay,
        newTime,
        statusTag
      });
    });

    return { valid: true, mode, fromVenue, toVenue, policy, items, conflicts, shifted };
  }

  function renderRelocationPreview(state) {
    const mode = document.getElementById('relMode').value;
    document.getElementById('lblFromVenue').textContent = mode === 'swap' ? 'Local A' : 'Local de Origem (afetado)';
    document.getElementById('lblToVenue').textContent = mode === 'swap' ? 'Local B' : 'Novo Local de Destino';
    document.getElementById('relConflictPolicyWrap').style.opacity = mode === 'swap' ? '0.5' : '1';
    const markWarnChk = document.getElementById('relMarkOriginWarn');
    if (markWarnChk) {
      markWarnChk.disabled = mode === 'swap';
      if (mode === 'swap') markWarnChk.checked = false;
      if (markWarnChk.parentElement) markWarnChk.parentElement.style.opacity = mode === 'swap' ? '0.5' : '1';
    }
    document.querySelectorAll('#relConflictPolicyBox input[type="radio"]').forEach((r) => {
      r.disabled = mode === 'swap';
      const lbl = r.closest('.policy-option');
      if (lbl) lbl.classList.toggle('selected', r.checked);
    });

    const plan = computeRelocationPlan(state);
    const summaryEl = document.getElementById('relPreviewSummary');
    const tbody = document.getElementById('relPreviewBody');
    const execBtn = document.getElementById('btnExecuteRelocation');

    if (!plan.valid) {
      summaryEl.className = 'alert alert-warn';
      summaryEl.innerHTML = `⚠️ ${escapeHtml(plan.reason)}`;
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:0.9rem;">Selecione origem e destino distintos para visualizar a prévia.</td></tr>`;
      execBtn.disabled = true;
      return;
    }

    if (plan.items.length === 0) {
      summaryEl.className = 'alert alert-info';
      summaryEl.innerHTML = `Nenhum jogo encontrado para os filtros selecionados (<strong>${escapeHtml(plan.fromVenue)}</strong>).`;
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:0.9rem;">Nenhuma partida afetada com os filtros atuais.</td></tr>`;
      execBtn.disabled = true;
      return;
    }

    execBtn.disabled = false;
    if (plan.conflicts > 0) {
      summaryEl.className = 'alert alert-warn';
      summaryEl.innerHTML = `⚠️ <strong>${plan.items.length} jogo(s)</strong> serão remanejados — <strong>${plan.conflicts} conflito(s) de horário</strong> no destino${plan.shifted > 0 ? ` e ${plan.shifted} realocado(s) para horário livre` : ''}.`;
    } else if (plan.shifted > 0) {
      summaryEl.className = 'alert alert-info';
      summaryEl.innerHTML = `↪️ <strong>${plan.items.length} jogo(s)</strong> serão remanejados sem sobreposição (<strong>${plan.shifted}</strong> ajustado(s) automaticamente para o próximo horário livre no destino).`;
    } else {
      summaryEl.className = 'alert alert-success';
      summaryEl.innerHTML = `✅ <strong>${plan.items.length} jogo(s)</strong> prontos para remanejamento sem conflitos de horário no destino!`;
    }

    tbody.innerHTML = plan.items.map((item) => {
      const m = item.match;
      const badge = item.statusTag === 'conflito'
        ? '<span class="chip chip-susp">⚠️ Conflito</span>'
        : item.statusTag === 'realocado'
          ? '<span class="chip chip-sched">↪️ Próximo livre</span>'
          : '<span class="chip chip-done">✓ Livre</span>';

      const timeChanged = item.prevDay !== item.newDay || item.prevTime !== item.newTime;
      return `
        <tr>
          <td class="text-mono"><strong>${escapeHtml(m.id)}</strong></td>
          <td><strong>${escapeHtml(m.modality)}</strong><div class="text-muted" style="font-size:0.7rem;">${escapeHtml(m.phase)}</div></td>
          <td>${escapeHtml(m.teamA)} × ${escapeHtml(m.teamB)}</td>
          <td>${escapeHtml(item.prevVenue)}<div class="text-muted" style="font-size:0.7rem;">${escapeHtml(getDayLabel(item.prevDay))} • ${escapeHtml(item.prevTime)}</div></td>
          <td>
            <strong style="color:var(--navy-900);">${escapeHtml(item.newVenue)}</strong>
            <div style="font-size:0.7rem;color:${timeChanged ? '#B45309' : 'var(--text-muted)'};font-weight:${timeChanged ? '800' : '500'};">
              ${escapeHtml(getDayLabel(item.newDay))} • ${escapeHtml(item.newTime)}
            </div>
          </td>
          <td>${badge}</td>
        </tr>
      `;
    }).join('');
  }

  // ---- Renderização Principal ----
  function render() {
    const state = window.JIPDB.getState();
    const cat = getCatalog(state);
    const matches = state.matches || [];

    syncDynamicSelects(state);

    // KPIs e badges das abas
    const activeVenues = cat.venues.filter((v) => v.active !== false);
    const availVenues = activeVenues.filter((v) => v.status === 'disponivel').length;
    const warnVenues = activeVenues.filter((v) => v.status !== 'disponivel').length;
    const pendingMatches = matches.filter((m) => m.status !== 'finalizada').length;
    const relCount = (cat.relocationHistory || []).length;

    const refUsers = getRefereeUsers(state);
    const openMatches = matches.filter((m) => m.status !== 'finalizada' && !String(m.teamA || '').startsWith('A definir'));
    const unassignedOpen = openMatches.filter((m) => !getAssignedRefUser(m, refUsers)).length;

    document.getElementById('badgeArbitragem').textContent = String(openMatches.length);
    document.getElementById('badgeLocais').textContent = String(cat.venues.length);
    document.getElementById('badgeEsportes').textContent = String(cat.sports.length);
    document.getElementById('badgeModalidades').textContent = String(cat.competitions.length);

    document.getElementById('vidroKpis').innerHTML = `
      <div class="kpi-card ${warnVenues > 0 ? 'crimson' : 'emerald'}">
        <div class="kpi-label">Locais Disponíveis</div>
        <div class="kpi-value">${availVenues} / ${activeVenues.length}</div>
        <div class="kpi-foot">${warnVenues > 0 ? `${warnVenues} em atenção ou interditado(s)` : 'Todas as arenas operando normalmente'}</div>
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">Esportes Cadastrados</div>
        <div class="kpi-value">${cat.sports.length} Esportes</div>
        <div class="kpi-foot">${cat.sports.filter((s) => s.type === 'Coletiva').length} coletivos • ${cat.sports.filter((s) => s.type !== 'Coletiva').length} ind./e-sports/cult.</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Modalidades / Competições</div>
        <div class="kpi-value">${cat.competitions.length} Disputas</div>
        <div class="kpi-foot">Sincronizadas com Chaveamento e Classificação</div>
      </div>
      <div class="kpi-card gold">
        <div class="kpi-label">Contingência &amp; Agenda</div>
        <div class="kpi-value">${pendingMatches} Jogos Ativos</div>
        <div class="kpi-foot">${relCount} remanejamento(s) registrado(s)</div>
      </div>
    `;

    // Botão desfazer último remanejamento
    const undoBtn = document.getElementById('btnUndoRelocation');
    const lastRel = (cat.relocationHistory || [])[0];
    undoBtn.disabled = !lastRel;
    undoBtn.title = lastRel
      ? `Reverter: ${lastRel.summary} (${lastRel.items.length} jogo(s))`
      : 'Nenhum remanejamento registrado para desfazer';

    // Aba 1: Prévia de Remanejamento em Lote
    renderRelocationPreview(state);

    // Aba 2: Convocar Arbitragem (Cartões de Escala + Tabela Partida a Partida)
    renderArbitragemTab(state, refUsers, unassignedOpen);

    // Aba 1: Remanejamento Pontual
    const qSingle = document.getElementById('singleMatchSearch').value.trim().toLowerCase();
    const vSingle = document.getElementById('singleMatchVenue').value;
    const singleMatches = matches
      .filter((m) => m.status !== 'finalizada')
      .filter((m) => vSingle === 'all' || m.venue === vSingle)
      .filter((m) => !qSingle || `${m.id} ${m.teamA} ${m.teamB} ${m.modality} ${m.venue}`.toLowerCase().includes(qSingle))
      .sort((a, b) => `${a.day}${a.time}`.localeCompare(`${b.day}${b.time}`));

    const venueOptionsHtml = (selected) => {
      const hasSelected = activeVenues.some((v) => v.name === selected);
      const extra = (!hasSelected && selected)
        ? `<option value="${escapeHtml(selected)}" selected>${escapeHtml(selected)} (Inativo)</option>`
        : '';
      return extra + activeVenues.map((v) =>
        `<option value="${escapeHtml(v.name)}" ${v.name === selected ? 'selected' : ''}>${escapeHtml(v.name)}</option>`
      ).join('');
    };

    const timeOptionsHtml = (selected) => TIME_SLOTS.map((t) =>
      `<option value="${escapeHtml(t)}" ${t === selected ? 'selected' : ''}>${escapeHtml(t)}</option>`
    ).join('');

    document.getElementById('singleRelocateBody').innerHTML = singleMatches.length
      ? singleMatches.slice(0, 40).map((m) => `
          <tr data-single-row="${escapeHtml(m.id)}">
            <td>
              <strong>${escapeHtml(m.teamA)} × ${escapeHtml(m.teamB)}</strong>
              <div class="text-muted" style="font-size:0.68rem;">${escapeHtml(m.id)} • ${escapeHtml(m.modality)}</div>
            </td>
            <td style="white-space:nowrap;">
              <div style="font-size:0.7rem;color:var(--text-muted);">${escapeHtml(getDayLabel(m.day))}</div>
              <input type="time" class="input" data-single-time="${escapeHtml(m.id)}" value="${escapeHtml(window.JIPRules.normalizeTimeString ? window.JIPRules.normalizeTimeString(m.time, '08:00') : m.time)}" step="300" style="min-height:28px;padding:0.15rem 0.35rem;font-size:0.74rem;width:96px;">
            </td>
            <td>
              <select class="select" data-single-venue="${escapeHtml(m.id)}" style="min-height:28px;padding:0.2rem 0.35rem;font-size:0.74rem;">
                ${venueOptionsHtml(m.venue)}
              </select>
            </td>
            <td style="text-align:right;">
              <button type="button" class="btn btn-xs btn-primary" data-single-apply="${escapeHtml(m.id)}">Mover</button>
            </td>
          </tr>
        `).join('')
      : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:0.9rem;">Nenhuma partida em aberto para os filtros atuais.</td></tr>`;

    document.querySelectorAll('[data-single-apply]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const mid = btn.getAttribute('data-single-apply');
        const m = state.matches.find((x) => x.id === mid);
        if (!m) return;
        const newVenue = document.querySelector(`[data-single-venue="${CSS.escape(mid)}"]`).value;
        const rawTime = document.querySelector(`[data-single-time="${CSS.escape(mid)}"]`).value;
        const newTime = window.JIPRules.normalizeTimeString ? window.JIPRules.normalizeTimeString(rawTime, m.time) : rawTime;
        if (m.venue === newVenue && m.time === newTime) {
          return toast('Nenhuma alteração de local ou horário selecionada.', 'info');
        }

        const conflict = state.matches.find(
          (x) => x.id !== m.id && x.status !== 'finalizada' && x.venue === newVenue && x.day === m.day && x.time === newTime
        );
        if (conflict && !confirm(`Já existe o jogo ${conflict.id} (${conflict.teamA} × ${conflict.teamB}) em ${newVenue} às ${newTime}. Deseja mover mesmo assim?`)) {
          return;
        }

        const prev = { matchId: m.id, prevVenue: m.venue, prevDay: m.day, prevTime: m.time, newVenue, newDay: m.day, newTime };
        m.venue = newVenue;
        m.time = newTime;
        if (state.liveState && state.liveState.matchId === m.id) {
          state.liveState.venue = newVenue;
        }

        const sess = window.JIPAuth.getSession();
        cat.relocationHistory.unshift({
          id: 'rel_' + Date.now(),
          timestamp: new Date().toISOString(),
          actor: sess ? sess.name : 'Sala de Vidro',
          mode: 'single',
          summary: `${m.id}: ${prev.prevVenue} (${prev.prevTime}) → ${newVenue} (${newTime})`,
          reason: 'Remanejamento pontual',
          items: [prev]
        });
        cat.relocationHistory = cat.relocationHistory.slice(0, 30);

        await window.JIPDB.addAuditLog(sess.name, sess.role, 'RELOCATE_MATCH', `Remanejou ${m.id} (${m.teamA} × ${m.teamB}) de ${prev.prevVenue} ${prev.prevTime} para ${newVenue} ${newTime}.`);
        toast(`Partida ${m.id} movida para ${newVenue} (${newTime})!`, 'success');
        render();
      });
    });

    // Aba 1: Histórico de Remanejamentos
    const history = cat.relocationHistory || [];
    document.getElementById('relHistoryCount').textContent = `${history.length} registro${history.length === 1 ? '' : 's'}`;
    document.getElementById('relHistoryBody').innerHTML = history.length
      ? history.slice(0, 15).map((h) => `
          <tr>
            <td class="text-mono" style="font-size:0.7rem;">${new Date(h.timestamp).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td>
            <td>
              <div style="font-weight:700;color:var(--navy-900);">${escapeHtml(h.summary)}</div>
              <div class="text-muted" style="font-size:0.7rem;">${escapeHtml(h.reason || 'Contingência')} • ${escapeHtml(h.actor || '')}</div>
            </td>
            <td style="text-align:right;"><span class="chip chip-sport">${(h.items || []).length}</span></td>
          </tr>
        `).join('')
      : `<tr><td colspan="3" style="text-align:center;color:var(--text-muted);padding:0.9rem;">Nenhum remanejamento realizado ainda.</td></tr>`;

    // Aba 2: Locais & Arenas
    document.getElementById('venuesCardsGrid').innerHTML = cat.venues.map((v) => {
      const isInactive = v.active === false;
      const st = VENUE_STATUS_META[v.status] || VENUE_STATUS_META.disponivel;
      const vMatches = matches.filter((m) => m.venue === v.name);
      const liveN = vMatches.filter((m) => m.status === 'ao_vivo').length;
      const schedN = vMatches.filter((m) => m.status === 'agendada').length;
      const doneN = vMatches.filter((m) => m.status === 'finalizada').length;
      const cardClass = isInactive ? 'status-inativo' : `status-${v.status || 'disponivel'}`;

      return `
        <article class="venue-card ${cardClass}">
          <div class="flex-between">
            <div>
              <h3 style="margin:0;font-size:1rem;color:var(--navy-900);">${escapeHtml(v.name)}</h3>
              <div style="margin-top:0.2rem;">
                <span class="chip chip-sport">${escapeHtml(v.type || 'Arena')}</span>
                ${isInactive
                  ? '<span class="chip chip-wo">Inativo</span>'
                  : `<span class="chip ${st.chipClass}">${st.icon} ${st.label}</span>`}
              </div>
            </div>
            <select class="select" data-venue-quick-status="${escapeHtml(v.id)}" ${isInactive ? 'disabled' : ''} style="min-height:30px;padding:0.2rem 0.45rem;font-size:0.74rem;width:auto;" title="Alterar status operacional na Sala de Vidro">
              <option value="disponivel" ${v.status === 'disponivel' ? 'selected' : ''}>✅ Disponível</option>
              <option value="atencao" ${v.status === 'atencao' ? 'selected' : ''}>🌧️ Atenção / Chuva</option>
              <option value="interditado" ${v.status === 'interditado' ? 'selected' : ''}>🚫 Interditado</option>
            </select>
          </div>

          <p class="text-muted" style="margin:0;font-size:0.8rem;min-height:2.2em;">${escapeHtml(v.note || 'Sem observações registradas.')}</p>

          <div class="venue-stats">
            <div><strong>${liveN}</strong><small>Ao Vivo</small></div>
            <div><strong>${schedN}</strong><small>Agendados</small></div>
            <div><strong>${doneN}</strong><small>Finalizados</small></div>
          </div>

          <div class="flex-between" style="margin-top:auto;padding-top:0.25rem;">
            <button type="button" class="btn btn-xs btn-warning" data-venue-relocate="${escapeHtml(v.name)}" ${(liveN + schedN) === 0 ? 'disabled' : ''}>
              🔄 Remanejar (${liveN + schedN})
            </button>
            <div class="flex-row" style="gap:0.35rem;">
              <button type="button" class="btn btn-xs btn-outline" data-venue-edit="${escapeHtml(v.id)}">✏️ Editar</button>
              <button type="button" class="btn btn-xs btn-outline" data-venue-toggle="${escapeHtml(v.id)}">${isInactive ? 'Reativar' : 'Desativar'}</button>
              ${!v.isDefault && vMatches.length === 0
                ? `<button type="button" class="btn btn-xs btn-danger" data-venue-del="${escapeHtml(v.id)}" title="Remover local">🗑️</button>`
                : ''}
            </div>
          </div>
        </article>
      `;
    }).join('');

    document.querySelectorAll('[data-venue-quick-status]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        const vid = sel.getAttribute('data-venue-quick-status');
        const v = cat.venues.find((x) => x.id === vid);
        if (!v) return;
        v.status = sel.value;
        const st = VENUE_STATUS_META[v.status] || VENUE_STATUS_META.disponivel;
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'UPDATE_VENUE_STATUS', `Alterou status do local ${v.name} para ${st.label}.`);
        toast(`${v.name}: status alterado para ${st.label}.`, v.status === 'disponivel' ? 'success' : 'warn');
        render();
      });
    });

    document.querySelectorAll('[data-venue-relocate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vName = btn.getAttribute('data-venue-relocate');
        document.getElementById('relMode').value = 'move';
        document.getElementById('relFromVenue').value = vName;
        const alt = activeVenues.find((x) => x.name !== vName && x.status === 'disponivel' && x.type === 'Coberta')
          || activeVenues.find((x) => x.name !== vName);
        if (alt) document.getElementById('relToVenue').value = alt.name;
        setActiveTab('remanejar');
        renderRelocationPreview(window.JIPDB.getState());
      });
    });

    document.querySelectorAll('[data-venue-edit]').forEach((btn) => {
      btn.addEventListener('click', () => openVenueModal(btn.getAttribute('data-venue-edit')));
    });

    document.querySelectorAll('[data-venue-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const vid = btn.getAttribute('data-venue-toggle');
        const v = cat.venues.find((x) => x.id === vid);
        if (!v) return;
        if (v.active !== false && activeVenues.length <= 1) {
          return toast('É necessário manter pelo menos 1 local ativo no sistema.', 'warn');
        }
        v.active = v.active === false;
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'TOGGLE_VENUE', `${v.active ? 'Reativou' : 'Desativou'} o local ${v.name}.`);
        toast(`Local ${v.name} ${v.active ? 'reativado' : 'desativado'}.`, 'info');
        render();
      });
    });

    document.querySelectorAll('[data-venue-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const vid = btn.getAttribute('data-venue-del');
        const v = cat.venues.find((x) => x.id === vid);
        if (!v || !confirm(`Remover definitivamente o local "${v.name}"?`)) return;
        cat.venues = cat.venues.filter((x) => x.id !== vid);
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'DELETE_VENUE', `Removeu o local personalizado ${v.name}.`);
        toast(`Local ${v.name} removido.`, 'warn');
        render();
      });
    });

    // Aba 3: Esportes
    const qSport = document.getElementById('sportSearch').value.trim().toLowerCase();
    const typeFilter = document.getElementById('sportTypeFilter').value;
    const filteredSports = cat.sports.filter((s) => {
      if (typeFilter !== 'all' && s.type !== typeFilter) return false;
      if (qSport && !`${s.name} ${s.type} ${s.defaultVenue || ''}`.toLowerCase().includes(qSport)) return false;
      return true;
    });

    document.getElementById('sportsTableBody').innerHTML = filteredSports.length
      ? filteredSports.map((s) => {
          const mins = Math.max(1, Math.round((s.periodSeconds || 600) / 60));
          const scoreLbl = (s.scoreButtons || []).map((b) => b.label).join(' / ') || '+1 PT';
          const linkedMatches = matches.filter((m) => m.modality === s.id).length;
          return `
            <tr>
              <td>
                <strong style="color:var(--navy-900);">${escapeHtml(s.name)}</strong>
                ${s.ruleNote ? `<div class="text-muted" style="font-size:0.7rem;">${escapeHtml(s.ruleNote)}</div>` : ''}
              </td>
              <td><span class="chip chip-sport">${escapeHtml(s.type)}</span></td>
              <td>
                ${s.periods || 1}× ${mins} min • Mín. ${s.minPlayers || 1} atleta(s)
                <div class="text-muted" style="font-size:0.7rem;">
                  ${s.allowDraw ? 'Permite empate' : 'Sem empate'}${s.hasBlueCard ? ' • 🟦 Cartão Azul' : ''}
                </div>
              </td>
              <td class="text-mono" style="font-size:0.72rem;">${escapeHtml(scoreLbl)}</td>
              <td>${escapeHtml(s.defaultVenue || '—')}</td>
              <td style="text-align:right;white-space:nowrap;">
                <button type="button" class="btn btn-xs btn-outline" data-sport-edit="${escapeHtml(s.id)}">✏️ Editar</button>
                <button type="button" class="btn btn-xs btn-danger" data-sport-del="${escapeHtml(s.id)}" title="${linkedMatches ? `${linkedMatches} partida(s) vinculadas` : 'Excluir esporte'}">🗑️</button>
              </td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:0.9rem;">Nenhum esporte encontrado.</td></tr>`;

    document.querySelectorAll('[data-sport-edit]').forEach((btn) => {
      btn.addEventListener('click', () => openSportModal(btn.getAttribute('data-sport-edit')));
    });

    document.querySelectorAll('[data-sport-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sid = btn.getAttribute('data-sport-del');
        const sport = cat.sports.find((x) => x.id === sid);
        if (!sport) return;
        const linked = matches.filter((m) => m.modality === sid).length;
        if (linked > 0) {
          return toast(`Não é possível excluir "${sport.name}" pois existem ${linked} partida(s) cadastradas neste esporte.`, 'error');
        }
        if (cat.sports.length <= 1) {
          return toast('É necessário manter pelo menos 1 esporte cadastrado.', 'warn');
        }
        if (!confirm(`Excluir o esporte "${sport.name}" e suas modalidades vinculadas no chaveamento?`)) return;
        cat.sports = cat.sports.filter((x) => x.id !== sid);
        cat.competitions = cat.competitions.filter((c) => c.modality !== sid);
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'DELETE_SPORT', `Removeu o esporte ${sport.name} do catálogo.`);
        toast(`Esporte "${sport.name}" removido.`, 'warn');
        render();
      });
    });

    // Aba 4: Modalidades / Competições
    const compSportFilter = document.getElementById('compSportFilter').value;
    const filteredComps = cat.competitions.filter((c) => compSportFilter === 'all' || c.modality === compSportFilter);

    document.getElementById('competitionsTableBody').innerHTML = filteredComps.length
      ? filteredComps.map((c) => {
          const sp = cat.sports.find((s) => s.id === c.modality);
          const countM = matches.filter((m) => m.competition === c.id || (m.modality === c.modality && c.id === c.modality)).length;
          return `
            <tr>
              <td><strong style="color:var(--navy-900);">${escapeHtml(c.label)}</strong></td>
              <td>
                ${escapeHtml(sp ? sp.name : c.modality)}
                ${sp ? `<span class="chip chip-sport" style="margin-left:0.3rem;">${escapeHtml(sp.type)}</span>` : ''}
              </td>
              <td><span class="chip">${escapeHtml(c.gender || 'Misto')}</span></td>
              <td class="text-mono">${countM}</td>
              <td style="text-align:right;white-space:nowrap;">
                <button type="button" class="btn btn-xs btn-outline" data-comp-edit="${escapeHtml(c.id)}">✏️ Editar</button>
                <button type="button" class="btn btn-xs btn-danger" data-comp-del="${escapeHtml(c.id)}" title="Remover modalidade">🗑️</button>
              </td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:0.9rem;">Nenhuma modalidade encontrada para este esporte.</td></tr>`;

    document.querySelectorAll('[data-comp-edit]').forEach((btn) => {
      btn.addEventListener('click', () => openCompetitionModal(btn.getAttribute('data-comp-edit')));
    });

    document.querySelectorAll('[data-comp-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cid = btn.getAttribute('data-comp-del');
        const comp = cat.competitions.find((x) => x.id === cid);
        if (!comp) return;
        if (cat.competitions.length <= 1) {
          return toast('É necessário manter pelo menos 1 modalidade ativa.', 'warn');
        }
        if (!confirm(`Remover a modalidade "${comp.label}" do Chaveamento e Classificação?`)) return;
        cat.competitions = cat.competitions.filter((x) => x.id !== cid);
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'DELETE_COMPETITION', `Removeu a modalidade ${comp.label}.`);
        toast(`Modalidade "${comp.label}" removida.`, 'warn');
        render();
      });
    });
  }

  // ---- Aba Convocar Arbitragem ----
  function renderArbitragemTab(state, refUsers, unassignedOpen) {
    const matches = state.matches || [];
    const workloadHost = document.getElementById('arbWorkloadGrid');

    // Cartões de carga por árbitro (prioriza perfil arbitro, mas mostra outros que tenham jogos)
    const cardUsers = refUsers.filter((u) => u.role === 'arbitro' || matches.some((m) => m.status !== 'finalizada' && isMatchAssignedToUser(m, u)));
    workloadHost.innerHTML = cardUsers.map((u) => {
      const assigned = matches.filter((m) => m.status !== 'finalizada' && isMatchAssignedToUser(m, u));
      const liveN = assigned.filter((m) => m.status === 'ao_vivo').length;
      const schedN = assigned.filter((m) => m.status === 'agendada').length;

      // Detecta choque de horário na escala deste árbitro
      const slotCounts = {};
      assigned.forEach((m) => {
        const k = `${m.day}|${m.time}`;
        slotCounts[k] = (slotCounts[k] || 0) + 1;
      });
      const conflictsN = Object.values(slotCounts).filter((n) => n > 1).length;

      return `
        <article class="venue-card ${conflictsN > 0 ? 'status-atencao' : ''}" style="cursor:pointer;" data-arb-card-filter="${escapeHtml(u.id)}" title="Clique para filtrar os jogos de ${escapeHtml(u.name)}">
          <div class="flex-between">
            <div>
              <h3 style="margin:0;font-size:0.96rem;color:var(--navy-900);">⚽ ${escapeHtml(u.name)}</h3>
              <div class="text-mono text-muted" style="font-size:0.7rem;">${escapeHtml(u.email)}</div>
            </div>
            <span class="role-badge role-${escapeHtml(u.role)}">${escapeHtml(u.role)}</span>
          </div>
          <div class="venue-stats">
            <div><strong>${liveN}</strong><small>Ao Vivo</small></div>
            <div><strong>${schedN}</strong><small>Agendados</small></div>
            <div><strong style="color:${conflictsN > 0 ? '#B91C1C' : 'var(--emerald-600)'};">${conflictsN}</strong><small>Choques</small></div>
          </div>
          <div style="font-size:0.74rem;color:${conflictsN > 0 ? '#B45309' : 'var(--text-muted)'};font-weight:600;">
            ${conflictsN > 0 ? '⚠️ Há partidas simultâneas para este árbitro!' : 'Clique no cartão para filtrar a escala deste árbitro'}
          </div>
        </article>
      `;
    }).join('') + (unassignedOpen > 0 ? `
      <article class="venue-card status-interditado" style="cursor:pointer;" data-arb-card-filter="__none__">
        <div class="flex-between">
          <h3 style="margin:0;font-size:0.96rem;color:#B91C1C;">⚠️ Sem Árbitro Designado</h3>
          <span class="chip chip-susp">${unassignedOpen}</span>
        </div>
        <p class="text-muted" style="margin:0;font-size:0.78rem;">Partidas abertas sem árbitro vinculado ficam ocultas no Painel do Árbitro até serem convocadas.</p>
        <div style="font-size:0.74rem;font-weight:700;color:#B91C1C;">Clique para listar apenas as pendentes</div>
      </article>
    ` : '');

    workloadHost.querySelectorAll('[data-arb-card-filter]').forEach((card) => {
      card.addEventListener('click', () => {
        const val = card.getAttribute('data-arb-card-filter');
        document.getElementById('arbFilterRef').value = val;
        if (val === '__none__') document.getElementById('arbFilterStatus').value = 'unassigned';
        else document.getElementById('arbFilterStatus').value = 'open';
        renderArbitragemTab(window.JIPDB.getState(), getRefereeUsers(window.JIPDB.getState()), unassignedOpen);
      });
    });

    // Filtra tabela de partidas
    const q = document.getElementById('arbSearch').value.trim().toLowerCase();
    const fDay = document.getElementById('arbFilterDay').value;
    const fVenue = document.getElementById('arbFilterVenue').value;
    const fRef = document.getElementById('arbFilterRef').value;
    const fSt = document.getElementById('arbFilterStatus').value;

    const list = matches.filter((m) => {
      const assignedUser = getAssignedRefUser(m, refUsers);
      if (fSt === 'open' && m.status === 'finalizada') return false;
      if (fSt === 'unassigned' && (m.status === 'finalizada' || assignedUser)) return false;
      if (fDay !== 'all' && m.day !== fDay) return false;
      if (fVenue !== 'all' && m.venue !== fVenue) return false;
      if (fRef === '__none__' && assignedUser) return false;
      if (fRef !== 'all' && fRef !== '__none__' && (!assignedUser || assignedUser.id !== fRef)) return false;
      if (q && !`${m.id} ${m.teamA} ${m.teamB} ${m.modality} ${m.venue} ${m.referee || ''}`.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => `${a.day}${a.time}${a.id}`.localeCompare(`${b.day}${b.time}${b.id}`));

    const tbody = document.getElementById('arbMatchesBody');
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:1rem;">Nenhuma partida encontrada para os filtros atuais.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map((m) => {
      const assignedUser = getAssignedRefUser(m, refUsers);
      const conflict = assignedUser && m.status !== 'finalizada'
        ? findRefConflict(matches, assignedUser, m.day, m.time, m.id)
        : null;
      const stBadge = m.status === 'ao_vivo'
        ? '<span class="chip chip-live">● Ao Vivo</span>'
        : m.status === 'finalizada'
          ? '<span class="chip chip-done">✓ Fim</span>'
          : '<span class="chip chip-sched">Agendada</span>';

      const opts = `<option value="">— Sem árbitro (oculta p/ árbitros) —</option>` +
        refUsers.map((u) => {
          const roleTag = u.role === 'arbitro' ? '' : ` [${u.role}]`;
          return `<option value="${escapeHtml(u.id)}" ${assignedUser && assignedUser.id === u.id ? 'selected' : ''}>${escapeHtml(u.name)}${roleTag}</option>`;
        }).join('');

      return `
        <tr>
          <td class="text-mono"><strong>${escapeHtml(m.id)}</strong></td>
          <td style="white-space:nowrap;"><strong>${escapeHtml(getDayLabel(m.day))}</strong><div class="text-muted text-mono" style="font-size:0.7rem;">${escapeHtml(m.time)}</div></td>
          <td>${escapeHtml(m.venue)}</td>
          <td><strong>${escapeHtml(m.modality)}</strong><div class="text-muted" style="font-size:0.7rem;">${escapeHtml(m.phase)}</div></td>
          <td>${escapeHtml(m.teamA)} × ${escapeHtml(m.teamB)}</td>
          <td>${stBadge}</td>
          <td>
            <select class="select" data-arb-select="${escapeHtml(m.id)}" ${m.status === 'finalizada' ? 'disabled' : ''} style="min-height:30px;padding:0.2rem 0.4rem;font-size:0.76rem;">
              ${opts}
            </select>
            ${conflict ? `<div style="font-size:0.68rem;color:#B91C1C;font-weight:700;margin-top:0.18rem;">⚠️ Choque com ${escapeHtml(conflict.id)} (${escapeHtml(conflict.venue)})</div>` : ''}
          </td>
          <td style="text-align:right;">
            <button type="button" class="btn btn-xs btn-primary" data-arb-save="${escapeHtml(m.id)}" ${m.status === 'finalizada' ? 'disabled' : ''}>Designar</button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-arb-save]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const mid = btn.getAttribute('data-arb-save');
        const m = state.matches.find((x) => x.id === mid);
        if (!m) return;
        const sel = tbody.querySelector(`[data-arb-select="${CSS.escape(mid)}"]`);
        const uid = sel ? sel.value : '';
        const targetUser = uid ? refUsers.find((u) => u.id === uid) : null;

        if (targetUser) {
          const conflict = findRefConflict(state.matches, targetUser, m.day, m.time, m.id);
          if (conflict && !confirm(`Atenção: ${targetUser.name} já está escalado em ${conflict.id} (${conflict.venue}) no mesmo dia/horário (${getDayLabel(m.day)} ${m.time}). Deseja designar mesmo assim?`)) {
            return;
          }
          m.referee = targetUser.name;
          m.refereeId = targetUser.id;
          m.refereeEmail = targetUser.email;
        } else {
          m.referee = 'A definir';
          m.refereeId = '';
          m.refereeEmail = '';
        }

        const sess = window.JIPAuth.getSession();
        const detail = targetUser
          ? `Convocou ${targetUser.name} (${targetUser.email}) para arbitrar ${m.id} (${m.teamA} × ${m.teamB} • ${m.venue}).`
          : `Removeu designação de árbitro da partida ${m.id}.`;
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'ASSIGN_REFEREE_VIDRO', detail);
        toast(targetUser ? `${targetUser.name} convocado para ${m.id}!` : `Árbitro removido de ${m.id}.`, 'success');
        render();
      });
    });
  }

  document.getElementById('btnArbBatchAssign').addEventListener('click', async () => {
    const state = window.JIPDB.getState();
    const refUsers = getRefereeUsers(state);
    const uid = document.getElementById('arbBatchUser').value;
    const targetUser = refUsers.find((u) => u.id === uid);
    if (!targetUser) return toast('Selecione um árbitro para escalar em lote.', 'warn');

    const venueF = document.getElementById('arbBatchVenue').value;
    const dayF = document.getElementById('arbBatchDay').value;
    const sportF = document.getElementById('arbBatchSport').value;
    const scope = document.getElementById('arbBatchOnlyEmpty').value;

    const candidates = (state.matches || []).filter((m) => {
      if (m.status === 'finalizada') return false;
      if (venueF !== 'all' && m.venue !== venueF) return false;
      if (dayF !== 'all' && m.day !== dayF) return false;
      if (sportF !== 'all' && m.modality !== sportF) return false;
      if (scope === 'empty' && getAssignedRefUser(m, refUsers)) return false;
      return true;
    });

    if (!candidates.length) {
      return toast('Nenhuma partida aberta corresponde aos filtros selecionados.', 'info');
    }

    if (!confirm(`Convocar ${targetUser.name} para ${candidates.length} partida(s) aberta(s)?\n\nEssas partidas ficarão disponíveis exclusivamente na conta ${targetUser.email} no Painel do Árbitro.`)) {
      return;
    }

    candidates.forEach((m) => {
      m.referee = targetUser.name;
      m.refereeId = targetUser.id;
      m.refereeEmail = targetUser.email;
    });

    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(
      sess.name,
      sess.role,
      'BATCH_ASSIGN_REFEREE',
      `Escalou em lote ${targetUser.name} (${targetUser.email}) para ${candidates.length} partida(s) [Local: ${venueF}, Dia: ${dayF}, Esporte: ${sportF}].`
    );
    toast(`${targetUser.name} escalado em ${candidates.length} partida(s)!`, 'success');
    render();
  });

  // ---- Executar Remanejamento em Lote ----
  document.getElementById('btnExecuteRelocation').addEventListener('click', async () => {
    const state = window.JIPDB.getState();
    const cat = getCatalog(state);
    const plan = computeRelocationPlan(state);
    if (!plan.valid || !plan.items.length) return;

    const reason = document.getElementById('relReason').value.trim() || 'Ajuste operacional / imprevisto';
    const actionLabel = plan.mode === 'swap'
      ? `Inverter jogos entre "${plan.fromVenue}" e "${plan.toVenue}"`
      : `Mover ${plan.items.length} jogo(s) de "${plan.fromVenue}" para "${plan.toVenue}"`;

    if (!confirm(`${actionLabel}?\n\nMotivo: ${reason}${plan.shifted ? `\n• ${plan.shifted} jogo(s) serão ajustados para o próximo horário livre.` : ''}${plan.conflicts ? `\n• Atenção: ${plan.conflicts} conflito(s) de horário mantido(s).` : ''}`)) {
      return;
    }

    const historyItems = [];
    plan.items.forEach((item) => {
      const m = item.match;
      historyItems.push({
        matchId: m.id,
        prevVenue: m.venue,
        prevDay: m.day,
        prevTime: m.time,
        newVenue: item.newVenue,
        newDay: item.newDay,
        newTime: item.newTime
      });
      m.venue = item.newVenue;
      m.day = item.newDay;
      m.time = item.newTime;
      if (state.liveState && state.liveState.matchId === m.id) {
        state.liveState.venue = item.newVenue;
      }
    });

    if (plan.mode === 'move' && document.getElementById('relMarkOriginWarn').checked) {
      const originVenueObj = cat.venues.find((v) => v.name === plan.fromVenue);
      if (originVenueObj) originVenueObj.status = 'atencao';
    }

    const sess = window.JIPAuth.getSession();
    const summary = plan.mode === 'swap'
      ? `Troca ${plan.fromVenue} ⇄ ${plan.toVenue}`
      : `${plan.fromVenue} → ${plan.toVenue}`;

    cat.relocationHistory.unshift({
      id: 'rel_' + Date.now(),
      timestamp: new Date().toISOString(),
      actor: sess ? sess.name : 'Sala de Vidro',
      mode: plan.mode,
      fromVenue: plan.fromVenue,
      toVenue: plan.toVenue,
      summary,
      reason,
      items: historyItems
    });
    cat.relocationHistory = cat.relocationHistory.slice(0, 30);

    await window.JIPDB.addAuditLog(
      sess.name,
      sess.role,
      'BATCH_RELOCATE_VENUE',
      `${summary} (${historyItems.length} jogo(s)${plan.shifted ? `, ${plan.shifted} horário(s) realocado(s)` : ''}). Motivo: ${reason}.`
    );

    toast(`${historyItems.length} partida(s) remanejadas com sucesso!`, 'success');
    document.getElementById('relReason').value = '';
    render();
  });

  // ---- Desfazer Último Remanejamento ----
  document.getElementById('btnUndoRelocation').addEventListener('click', async () => {
    const state = window.JIPDB.getState();
    const cat = getCatalog(state);
    const last = (cat.relocationHistory || [])[0];
    if (!last) return;

    if (!confirm(`Desfazer o último remanejamento?\n\n"${last.summary}" (${last.items.length} jogo(s))\nOs jogos voltarão ao local e horário anteriores.`)) {
      return;
    }

    let restored = 0;
    (last.items || []).forEach((it) => {
      const m = state.matches.find((x) => x.id === it.matchId);
      if (!m) return;
      m.venue = it.prevVenue;
      m.day = it.prevDay;
      m.time = it.prevTime;
      if (state.liveState && state.liveState.matchId === m.id) {
        state.liveState.venue = it.prevVenue;
      }
      restored++;
    });

    cat.relocationHistory.shift();
    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'UNDO_RELOCATION', `Reverteu remanejamento "${last.summary}" (${restored} jogo(s) restaurados).`);
    toast(`Remanejamento desfeito! ${restored} partida(s) voltaram ao local original.`, 'warn');
    render();
  });

  // ---- Modal Local ----
  function openVenueModal(venueId = null) {
    const state = window.JIPDB.getState();
    const cat = getCatalog(state);
    if (venueId) {
      const v = cat.venues.find((x) => x.id === venueId);
      if (!v) return;
      document.getElementById('venueModalTitle').textContent = `Editar Local — ${v.name}`;
      document.getElementById('vId').value = v.id;
      document.getElementById('vName').value = v.name;
      document.getElementById('vType').value = v.type || 'Coberta';
      document.getElementById('vStatus').value = v.status || 'disponivel';
      document.getElementById('vNote').value = v.note || '';
    } else {
      document.getElementById('venueModalTitle').textContent = 'Novo Local / Arena';
      document.getElementById('vId').value = '';
      document.getElementById('vName').value = '';
      document.getElementById('vType').value = 'Coberta';
      document.getElementById('vStatus').value = 'disponivel';
      document.getElementById('vNote').value = '';
    }
    document.getElementById('venueModal').classList.add('open');
  }

  function closeVenueModal() {
    document.getElementById('venueModal').classList.remove('open');
  }

  document.getElementById('btnAddVenue').addEventListener('click', () => openVenueModal(null));
  document.getElementById('btnQuickNewVenue').addEventListener('click', () => openVenueModal(null));
  document.getElementById('closeVenueModal').addEventListener('click', closeVenueModal);
  document.getElementById('cancelVenueModal').addEventListener('click', closeVenueModal);

  document.getElementById('venueForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const state = window.JIPDB.getState();
    const cat = getCatalog(state);
    const vid = document.getElementById('vId').value;
    const name = document.getElementById('vName').value.trim();
    const type = document.getElementById('vType').value;
    const status = document.getElementById('vStatus').value;
    const note = document.getElementById('vNote').value.trim();

    if (!name) return toast('Informe o nome do local.', 'warn');
    const dup = cat.venues.find((v) => v.name.toLowerCase() === name.toLowerCase() && v.id !== vid);
    if (dup) return toast('Já existe um local cadastrado com este nome.', 'error');

    const sess = window.JIPAuth.getSession();

    if (vid) {
      const v = cat.venues.find((x) => x.id === vid);
      if (!v) return;
      const oldName = v.name;
      v.name = name;
      v.type = type;
      v.status = status;
      v.note = note;

      if (oldName !== name) {
        (state.matches || []).forEach((m) => { if (m.venue === oldName) m.venue = name; });
        cat.sports.forEach((s) => { if (s.defaultVenue === oldName) s.defaultVenue = name; });
        if (state.liveState && state.liveState.venue === oldName) state.liveState.venue = name;
      }
      await window.JIPDB.addAuditLog(sess.name, sess.role, 'EDIT_VENUE', `Atualizou local "${name}" (${type} • ${status}).`);
      toast(`Local "${name}" atualizado!`, 'success');
    } else {
      cat.venues.push({
        id: 'ven_' + Date.now(),
        name,
        type,
        status,
        note,
        active: true,
        isDefault: false
      });
      await window.JIPDB.addAuditLog(sess.name, sess.role, 'ADD_VENUE', `Cadastrou novo local "${name}" (${type}).`);
      toast(`Novo local "${name}" disponível em todo o sistema!`, 'success');
    }

    closeVenueModal();
    render();
  });

  // ---- Modal Esporte ----
  function openSportModal(sportId = null) {
    const state = window.JIPDB.getState();
    const cat = getCatalog(state);
    syncDynamicSelects(state);

    if (sportId) {
      const s = cat.sports.find((x) => x.id === sportId);
      if (!s) return;
      document.getElementById('sportModalTitle').textContent = `Editar Esporte — ${s.name}`;
      document.getElementById('sOriginalId').value = s.id;
      document.getElementById('sName').value = s.name;
      document.getElementById('sType').value = s.type || 'Coletiva';
      document.getElementById('sPeriods').value = s.periods || 2;
      document.getElementById('sMinutes').value = Math.max(1, Math.round((s.periodSeconds || 600) / 60));
      document.getElementById('sMinPlayers').value = s.minPlayers || 1;
      document.getElementById('sScorePreset').value = detectScorePreset(s);
      document.getElementById('sDefaultVenue').value = s.defaultVenue || (cat.venues[0] ? cat.venues[0].name : '');
      document.getElementById('sTheme').value = s.theme || 'futsal';
      document.getElementById('sAllowDraw').checked = Boolean(s.allowDraw);
      document.getElementById('sHasBlueCard').checked = Boolean(s.hasBlueCard);
      document.getElementById('sRuleNote').value = s.ruleNote || '';
      document.getElementById('sAutoCompWrap').style.display = 'none';
    } else {
      document.getElementById('sportModalTitle').textContent = 'Novo Esporte';
      document.getElementById('sOriginalId').value = '';
      document.getElementById('sName').value = '';
      document.getElementById('sType').value = 'Coletiva';
      document.getElementById('sPeriods').value = 2;
      document.getElementById('sMinutes').value = 10;
      document.getElementById('sMinPlayers').value = 5;
      document.getElementById('sScorePreset').value = 'gol';
      document.getElementById('sTheme').value = 'futsal';
      document.getElementById('sAllowDraw').checked = true;
      document.getElementById('sHasBlueCard').checked = false;
      document.getElementById('sRuleNote').value = '';
      document.getElementById('sAutoCompWrap').style.display = 'flex';
      document.getElementById('sAutoComp').checked = true;
    }
    document.getElementById('sportModal').classList.add('open');
  }

  function closeSportModal() {
    document.getElementById('sportModal').classList.remove('open');
  }

  document.getElementById('btnAddSport').addEventListener('click', () => openSportModal(null));
  document.getElementById('btnQuickNewSport').addEventListener('click', () => openSportModal(null));
  document.getElementById('closeSportModal').addEventListener('click', closeSportModal);
  document.getElementById('cancelSportModal').addEventListener('click', closeSportModal);

  document.getElementById('sportForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const state = window.JIPDB.getState();
    const cat = getCatalog(state);
    const originalId = document.getElementById('sOriginalId').value;
    const name = document.getElementById('sName').value.trim();
    const type = document.getElementById('sType').value;
    const periods = Math.max(1, Number(document.getElementById('sPeriods').value) || 1);
    const periodSeconds = Math.max(60, (Number(document.getElementById('sMinutes').value) || 10) * 60);
    const minPlayers = Math.max(1, Number(document.getElementById('sMinPlayers').value) || 1);
    const presetKey = document.getElementById('sScorePreset').value;
    const defaultVenue = document.getElementById('sDefaultVenue').value;
    const theme = document.getElementById('sTheme').value;
    const allowDraw = document.getElementById('sAllowDraw').checked;
    const hasBlueCard = document.getElementById('sHasBlueCard').checked;
    const ruleNote = document.getElementById('sRuleNote').value.trim();

    if (!name) return toast('Informe o nome do esporte.', 'warn');
    const dup = cat.sports.find((s) => (s.id.toLowerCase() === name.toLowerCase() || s.name.toLowerCase() === name.toLowerCase()) && s.id !== originalId);
    if (dup) return toast('Já existe um esporte cadastrado com este nome.', 'error');

    const sess = window.JIPAuth.getSession();

    if (originalId) {
      const s = cat.sports.find((x) => x.id === originalId);
      if (!s) return;
      const oldId = s.id;
      const oldPreset = detectScorePreset(s);
      s.id = name;
      s.name = name;
      s.type = type;
      s.periods = periods;
      s.periodSeconds = periodSeconds;
      s.minPlayers = minPlayers;
      s.allowDraw = allowDraw;
      s.hasBlueCard = hasBlueCard;
      s.defaultVenue = defaultVenue;
      s.theme = theme;
      s.ruleNote = ruleNote;
      if (presetKey !== oldPreset) {
        s.scoreButtons = JSON.parse(JSON.stringify(SCORE_PRESETS[presetKey] || SCORE_PRESETS.ponto));
      }

      if (oldId !== name) {
        cat.competitions.forEach((c) => {
          if (c.modality === oldId) c.modality = name;
          if (c.id === oldId) { c.id = name; c.label = name; }
        });
        (state.matches || []).forEach((m) => {
          if (m.modality === oldId) m.modality = name;
          if (m.competition === oldId) m.competition = name;
        });
        (state.athletes || []).forEach((a) => {
          if (Array.isArray(a.modalities)) {
            a.modalities = a.modalities.map((mod) => (mod === oldId ? name : mod));
          }
        });
      }

      await window.JIPDB.addAuditLog(sess.name, sess.role, 'EDIT_SPORT', `Atualizou o esporte "${name}" (${type} • ${periods}×${Math.round(periodSeconds / 60)} min).`);
      toast(`Esporte "${name}" atualizado!`, 'success');
    } else {
      const newSport = {
        id: name,
        name,
        type,
        theme,
        periods,
        periodSeconds,
        allowDraw,
        minPlayers,
        courtPlayers: minPlayers,
        scoreButtons: JSON.parse(JSON.stringify(SCORE_PRESETS[presetKey] || SCORE_PRESETS.ponto)),
        hasBlueCard,
        defaultVenue,
        ruleNote
      };
      cat.sports.push(newSport);

      if (document.getElementById('sAutoComp').checked && !cat.competitions.some((c) => c.id.toLowerCase() === name.toLowerCase())) {
        cat.competitions.push({
          id: name,
          label: name,
          modality: name,
          gender: type === 'Cultural' ? 'Cultural' : type === 'Coletiva' ? 'Misto (Fem/Masc)' : 'Misto'
        });
      }

      await window.JIPDB.addAuditLog(sess.name, sess.role, 'ADD_SPORT', `Cadastrou novo esporte "${name}" (${type} • Local padrão: ${defaultVenue}).`);
      toast(`Novo esporte "${name}" criado e liberado no sistema!`, 'success');
    }

    closeSportModal();
    render();
  });

  // ---- Modal Modalidade / Competição ----
  function openCompetitionModal(compId = null) {
    const state = window.JIPDB.getState();
    const cat = getCatalog(state);
    syncDynamicSelects(state);

    if (compId) {
      const c = cat.competitions.find((x) => x.id === compId);
      if (!c) return;
      document.getElementById('competitionModalTitle').textContent = `Editar Modalidade — ${c.label}`;
      document.getElementById('cOriginalId').value = c.id;
      document.getElementById('cLabel').value = c.label;
      document.getElementById('cModality').value = c.modality;
      document.getElementById('cGender').value = c.gender || 'Misto';
    } else {
      document.getElementById('competitionModalTitle').textContent = 'Nova Modalidade / Competição';
      document.getElementById('cOriginalId').value = '';
      document.getElementById('cLabel').value = '';
      document.getElementById('cGender').value = 'Misto (Fem/Masc)';
    }
    document.getElementById('competitionModal').classList.add('open');
  }

  function closeCompetitionModal() {
    document.getElementById('competitionModal').classList.remove('open');
  }

  document.getElementById('btnAddCompetition').addEventListener('click', () => openCompetitionModal(null));
  document.getElementById('closeCompetitionModal').addEventListener('click', closeCompetitionModal);
  document.getElementById('cancelCompetitionModal').addEventListener('click', closeCompetitionModal);

  document.getElementById('competitionForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const state = window.JIPDB.getState();
    const cat = getCatalog(state);
    const originalId = document.getElementById('cOriginalId').value;
    const label = document.getElementById('cLabel').value.trim();
    const modality = document.getElementById('cModality').value;
    const gender = document.getElementById('cGender').value;

    if (!label) return toast('Informe o nome da modalidade.', 'warn');
    const dup = cat.competitions.find((c) => (c.id.toLowerCase() === label.toLowerCase() || c.label.toLowerCase() === label.toLowerCase()) && c.id !== originalId);
    if (dup) return toast('Já existe uma modalidade cadastrada com este nome.', 'error');

    const sess = window.JIPAuth.getSession();

    if (originalId) {
      const c = cat.competitions.find((x) => x.id === originalId);
      if (!c) return;
      const oldId = c.id;
      c.id = label;
      c.label = label;
      c.modality = modality;
      c.gender = gender;
      if (oldId !== label) {
        (state.matches || []).forEach((m) => { if (m.competition === oldId) m.competition = label; });
        if (state.podiums && state.podiums[oldId]) {
          state.podiums[label] = state.podiums[oldId];
          delete state.podiums[oldId];
        }
      }
      await window.JIPDB.addAuditLog(sess.name, sess.role, 'EDIT_COMPETITION', `Atualizou modalidade "${label}" (Esporte: ${modality} • ${gender}).`);
      toast(`Modalidade "${label}" atualizada!`, 'success');
    } else {
      cat.competitions.push({
        id: label,
        label,
        modality,
        gender
      });
      await window.JIPDB.addAuditLog(sess.name, sess.role, 'ADD_COMPETITION', `Criou nova modalidade "${label}" vinculada ao esporte ${modality} (${gender}).`);
      toast(`Nova modalidade "${label}" disponível no Chaveamento e Classificação!`, 'success');
    }

    closeCompetitionModal();
    render();
  });

  // ---- Listeners de Filtros e Prévia ----
  ['relMode', 'relFromVenue', 'relToVenue', 'relDay', 'relTime', 'relStatusScope'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => renderRelocationPreview(window.JIPDB.getState()));
  });
  document.querySelectorAll('input[name="relConflictPolicy"]').forEach((r) => {
    r.addEventListener('change', () => renderRelocationPreview(window.JIPDB.getState()));
  });

  document.getElementById('singleMatchSearch').addEventListener('input', render);
  document.getElementById('singleMatchVenue').addEventListener('change', render);
  ['arbSearch', 'arbFilterDay', 'arbFilterVenue', 'arbFilterRef', 'arbFilterStatus'].forEach((id) => {
    document.getElementById(id).addEventListener('input', render);
    document.getElementById(id).addEventListener('change', render);
  });
  document.getElementById('sportSearch').addEventListener('input', render);
  document.getElementById('sportTypeFilter').addEventListener('change', render);
  document.getElementById('compSportFilter').addEventListener('change', render);

  window.JIPDB.subscribe(() => render());
  render();
})();

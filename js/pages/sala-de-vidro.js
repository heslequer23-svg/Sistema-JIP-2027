/**
 * Tela 11: Sala de Vidro (sala-de-vidro.html)
 * Gestão dinâmica de Esportes, Modalidades/Competições, Locais/Arenas e Remanejamento de Contingência.
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'sala-de-vidro.html', requiredPerm: 'view_sala_vidro' });
  if (!boot.allowed) return;

  const { escapeHtml, toast, can, getUserCategories, isMatchAssignedToUser } = window.JIPAuth;
  const {
    EVENT_DAYS, TIME_SLOTS, TURMAS, COMPETICOES_16, MODALIDADES, VENUES,
    buildTimeSlots, normalizeTimeString, getModalityConfig, getTurmaInfo,
    generateNextMatchId, formatTeamLabel, ensureCatalog, syncBracketKnockout
  } = window.JIPRules;

  const VALID_TABS = ['remanejar', 'grade', 'wo', 'arbitragem', 'locais', 'esportes', 'modalidades', 'solicitacoes'];
  let svDraggedMatchId = null;
  let lastQuickGridMove = null;
  const relExcludedMatchIds = new Set();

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
    disponivel: { label: 'Disponível', icon: '', chipClass: 'chip-done' },
    atencao: { label: 'Atenção / Chuva', icon: '', chipClass: 'chip-sched' },
    interditado: { label: 'Interditado', icon: '', chipClass: 'chip-susp' }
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

    const countByVenueStatus = (vName) => {
      const list = matches.filter((m) => m.venue === vName && m.status !== 'finalizada');
      return {
        total: list.length,
        sched: list.filter((m) => m.status === 'agendada').length,
        live: list.filter((m) => m.status === 'ao_vivo').length
      };
    };

    // Select Origem e Destino no Remanejamento
    const selFrom = document.getElementById('relFromVenue');
    const selTo = document.getElementById('relToVenue');
    const prevFrom = selFrom.value;
    const prevTo = selTo.value;

    selFrom.innerHTML = cat.venues.map((v) => {
      const st = VENUE_STATUS_META[v.status] || VENUE_STATUS_META.disponivel;
      const c = countByVenueStatus(v.name);
      const countLbl = c.total === 0
        ? '0 ativos'
        : c.sched > 0 && c.live > 0
          ? `${c.sched} agend. + ${c.live} ao vivo`
          : c.live > 0
            ? `${c.live} ao vivo`
            : `${c.sched} agend.`;
      return `<option value="${escapeHtml(v.name)}">${escapeHtml(v.name)} (${countLbl} • ${st.icon} ${st.label})</option>`;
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

    const selectedMatches = targetMatches.filter((m) => !relExcludedMatchIds.has(m.id));
    const movingIds = new Set(selectedMatches.map((m) => m.id));
    const occupied = new Set();
    allMatches.forEach((m) => {
      if (!movingIds.has(m.id) && m.status !== 'finalizada') {
        occupied.add(`${m.venue}|${m.day}|${m.time}`);
      }
    });

    const items = [];
    const movingItems = [];
    let conflicts = 0;
    let shifted = 0;

    targetMatches.forEach((m) => {
      if (relExcludedMatchIds.has(m.id)) {
        items.push({
          match: m,
          excluded: true,
          prevVenue: m.venue,
          prevDay: m.day,
          prevTime: m.time,
          newVenue: m.venue,
          newDay: m.day,
          newTime: m.time,
          statusTag: 'excecao'
        });
        return;
      }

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
      const itemObj = {
        match: m,
        excluded: false,
        prevVenue: m.venue,
        prevDay: m.day,
        prevTime: m.time,
        newVenue: destVenue,
        newDay,
        newTime,
        statusTag
      };
      items.push(itemObj);
      movingItems.push(itemObj);
    });

    return {
      valid: true,
      mode,
      fromVenue,
      toVenue,
      policy,
      items,
      movingItems,
      selectedCount: movingItems.length,
      excludedCount: items.length - movingItems.length,
      conflicts,
      shifted
    };
  }

  function renderRelocationPreview(state) {
    const mode = document.getElementById('relMode').value;
    document.querySelectorAll('#relModeBtns [data-rel-mode]').forEach((b) => {
      const active = b.getAttribute('data-rel-mode') === mode;
      b.className = active ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
    });
    document.getElementById('lblFromVenue').textContent = mode === 'swap' ? 'Local A (1ª quadra)' : 'De (local afetado)';
    document.getElementById('lblToVenue').textContent = mode === 'swap' ? 'Local B (2ª quadra)' : 'Para (novo local)';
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
    const selectAllChk = document.getElementById('relSelectAllChk');

    if (!plan.valid) {
      summaryEl.className = 'alert alert-warn';
      summaryEl.innerHTML = ` ${escapeHtml(plan.reason)}`;
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:0.9rem;">Selecione origem e destino distintos para visualizar a prévia.</td></tr>`;
      if (selectAllChk) { selectAllChk.checked = false; selectAllChk.indeterminate = false; selectAllChk.disabled = true; }
      execBtn.disabled = true;
      execBtn.textContent = ' Confirmar Remanejamento';
      return;
    }

    if (plan.items.length === 0) {
      const dayVal = document.getElementById('relDay').value;
      const timeVal = document.getElementById('relTime').value;
      const scopeVal = document.getElementById('relStatusScope').value;
      const allMatches = state.matches || [];
      const sameVenueActive = allMatches.filter((m) =>
        (plan.mode === 'swap' ? (m.venue === plan.fromVenue || m.venue === plan.toVenue) : m.venue === plan.fromVenue) &&
        m.status !== 'finalizada'
      );
      const liveMatchesHere = sameVenueActive.filter((m) =>
        m.status === 'ao_vivo' &&
        (dayVal === 'all' || m.day === dayVal) &&
        (timeVal === 'all' || m.time === timeVal)
      );

      if (scopeVal === 'agendada' && liveMatchesHere.length > 0) {
        summaryEl.className = 'alert alert-warn';
        summaryEl.innerHTML = `
          <div class="flex-between" style="flex-wrap:wrap;gap:0.5rem;">
            <span>${window.JIPIcons?JIPIcons.svg('alert',15):''} Nenhum jogo <strong>agendado</strong> encontrado em <strong>${escapeHtml(plan.fromVenue)}</strong>, mas há <strong>${liveMatchesHere.length} jogo(s) Ao Vivo</strong> ativo(s) aqui.</span>
            <button type="button" class="btn btn-xs btn-warning" id="btnRelIncludeLive">${window.JIPIcons?JIPIcons.svg('dot_live',15):''} Incluir Jogos Ao Vivo</button>
          </div>
        `;
        const incBtn = document.getElementById('btnRelIncludeLive');
        if (incBtn) {
          incBtn.addEventListener('click', () => {
            document.getElementById('relStatusScope').value = 'active';
            renderRelocationPreview(window.JIPDB.getState());
          });
        }
      } else if ((dayVal !== 'all' || timeVal !== 'all') && sameVenueActive.length > 0) {
        summaryEl.className = 'alert alert-info';
        summaryEl.innerHTML = `
          <div class="flex-between" style="flex-wrap:wrap;gap:0.5rem;">
            <span>Nenhum jogo neste dia/horário em <strong>${escapeHtml(plan.fromVenue)}</strong> (há <strong>${sameVenueActive.length} jogo(s) ativo(s)</strong> em outros horários).</span>
            <button type="button" class="btn btn-xs btn-outline" id="btnRelClearDayTime">${window.JIPIcons?JIPIcons.svg('close',15):''} Mostrar todos os dias/horários</button>
          </div>
        `;
        const clrBtn = document.getElementById('btnRelClearDayTime');
        if (clrBtn) {
          clrBtn.addEventListener('click', () => {
            document.getElementById('relDay').value = 'all';
            document.getElementById('relTime').value = 'all';
            renderRelocationPreview(window.JIPDB.getState());
          });
        }
      } else {
        summaryEl.className = 'alert alert-info';
        summaryEl.innerHTML = `Nenhum jogo ativo encontrado em <strong>${escapeHtml(plan.fromVenue)}</strong>.`;
      }
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:0.9rem;">Nenhuma partida afetada com os filtros atuais.</td></tr>`;
      if (selectAllChk) { selectAllChk.checked = false; selectAllChk.indeterminate = false; selectAllChk.disabled = true; }
      execBtn.disabled = true;
      execBtn.textContent = ' Confirmar Remanejamento';
      return;
    }

    if (selectAllChk) {
      selectAllChk.disabled = false;
      selectAllChk.checked = plan.selectedCount === plan.items.length;
      selectAllChk.indeterminate = plan.selectedCount > 0 && plan.selectedCount < plan.items.length;
    }

    const excNote = plan.excludedCount > 0
      ? ` <span style="opacity:0.9;">(${plan.excludedCount} exceção(ões) mantida(s) no local atual)</span>`
      : '';

    if (plan.selectedCount === 0) {
      execBtn.disabled = true;
      execBtn.textContent = ' Confirmar Remanejamento (0 jogos)';
      summaryEl.className = 'alert alert-warn';
      summaryEl.innerHTML = `${window.JIPIcons?JIPIcons.svg('info',15):''} Todos os <strong>${plan.items.length} jogo(s)</strong> estão desmarcados como exceção. Marque pelo menos 1 jogo na lista abaixo para transferir.`;
    } else {
      execBtn.disabled = false;
      execBtn.textContent = ` Confirmar Remanejamento (${plan.selectedCount} ${plan.selectedCount === 1 ? 'jogo' : 'jogos'})`;
      if (plan.conflicts > 0) {
        summaryEl.className = 'alert alert-warn';
        summaryEl.innerHTML = `${window.JIPIcons?JIPIcons.svg('alert',15):''} <strong>${plan.selectedCount} jogo(s)</strong> serão remanejados — <strong>${plan.conflicts} conflito(s) de horário</strong> no destino${plan.shifted > 0 ? ` e ${plan.shifted} realocado(s) para horário livre` : ''}.${excNote}`;
      } else if (plan.shifted > 0) {
        summaryEl.className = 'alert alert-info';
        summaryEl.innerHTML = `↪️ <strong>${plan.selectedCount} jogo(s)</strong> serão remanejados sem sobreposição (<strong>${plan.shifted}</strong> ajustado(s) automaticamente para o próximo horário livre no destino).${excNote}`;
      } else {
        summaryEl.className = 'alert alert-success';
        summaryEl.innerHTML = `${window.JIPIcons?JIPIcons.svg('check',15):''} <strong>${plan.selectedCount} jogo(s)</strong> prontos para remanejamento sem conflitos de horário no destino!${excNote}`;
      }
    }

    tbody.innerHTML = plan.items.map((item) => {
      const m = item.match;
      const badge = item.excluded
        ? '<span class="chip" style="background:#E2E8F0;color:#475569;"> Exceção</span>'
        : item.statusTag === 'conflito'
          ? '<span class="chip chip-susp"> Conflito</span>'
          : item.statusTag === 'realocado'
            ? '<span class="chip chip-sched">↪️ Próximo livre</span>'
            : '<span class="chip chip-done"> Livre</span>';

      const timeChanged = !item.excluded && (item.prevDay !== item.newDay || item.prevTime !== item.newTime);
      return `
        <tr style="${item.excluded ? 'opacity:0.62;background:#F8FAFC;' : ''}">
          <td style="text-align:center;">
            <input type="checkbox" data-rel-toggle-match="${escapeHtml(m.id)}" ${item.excluded ? '' : 'checked'} aria-label="Incluir ${escapeHtml(m.id)} no remanejamento" style="width:16px;height:16px;cursor:pointer;">
          </td>
          <td class="text-mono"><strong>${escapeHtml(m.id)}</strong></td>
          <td><strong>${escapeHtml(m.modality)}</strong><div class="text-muted" style="font-size:0.7rem;">${escapeHtml(m.phase)}</div></td>
          <td>${escapeHtml(m.teamA)} × ${escapeHtml(m.teamB)}</td>
          <td>${escapeHtml(item.prevVenue)}<div class="text-muted" style="font-size:0.7rem;">${escapeHtml(getDayLabel(item.prevDay))} • ${escapeHtml(item.prevTime)}</div></td>
          <td>
            ${item.excluded
              ? `<span style="color:var(--text-muted);font-size:0.76rem;font-weight:700;">Mantido em ${escapeHtml(item.prevVenue)}</span>`
              : `<strong style="color:var(--navy-900);">${escapeHtml(item.newVenue)}</strong>
                 <div style="font-size:0.7rem;color:${timeChanged ? '#B45309' : 'var(--text-muted)'};font-weight:${timeChanged ? '800' : '500'};">
                   ${escapeHtml(getDayLabel(item.newDay))} • ${escapeHtml(item.newTime)}
                 </div>`}
          </td>
          <td>${badge}</td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-rel-toggle-match]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const mid = chk.getAttribute('data-rel-toggle-match');
        if (!mid) return;
        if (chk.checked) relExcludedMatchIds.delete(mid);
        else relExcludedMatchIds.add(mid);
        renderRelocationPreview(window.JIPDB.getState());
      });
    });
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

    const badgeGrade = document.getElementById('badgeGrade');
    if (badgeGrade) badgeGrade.textContent = String(pendingMatches);
    document.getElementById('badgeArbitragem').textContent = String(openMatches.length);
    document.getElementById('badgeLocais').textContent = String(cat.venues.length);
    document.getElementById('badgeEsportes').textContent = String(cat.sports.length);
    document.getElementById('badgeModalidades').textContent = String(cat.competitions.length);
    const pendingReqCount = (state.changeRequests || []).filter((r) => r && r.status === 'pendente').length;
    const badgeSol = document.getElementById('badgeSolicitacoes');
    if (badgeSol) {
      badgeSol.textContent = String(pendingReqCount);
      badgeSol.style.background = pendingReqCount > 0 ? '#DC2626' : '';
      badgeSol.style.color = pendingReqCount > 0 ? '#FFFFFF' : '';
    }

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

    // Grade Rápida Visual (Aba 1B — Movimentação & Reagendamento) + W.O. Oficial + Solicitações
    renderQuickGrid(state);
    renderWoPanel(state);
    renderSolicitacoes(state);
    undoBtn.title = lastRel
      ? `Reverter: ${lastRel.summary} (${lastRel.items.length} jogo(s))`
      : 'Nenhum remanejamento registrado para desfazer';

    // Aba 1: Prévia de Remanejamento em Lote
    renderRelocationPreview(state);

    // Aba 2: Convocar Arbitragem (Cartões de Escala + Tabela Partida a Partida)
    renderArbitragemTab(state, refUsers, unassignedOpen);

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
              <option value="disponivel" ${v.status === 'disponivel' ? 'selected' : ''}> Disponível</option>
              <option value="atencao" ${v.status === 'atencao' ? 'selected' : ''}> Atenção / Chuva</option>
              <option value="interditado" ${v.status === 'interditado' ? 'selected' : ''}> Interditado</option>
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
               Remanejar (${liveN + schedN})
            </button>
            <div class="flex-row" style="gap:0.35rem;">
              <button type="button" class="btn btn-xs btn-outline" data-venue-edit="${escapeHtml(v.id)}">${window.JIPIcons?JIPIcons.svg('edit',15):''} Editar</button>
              <button type="button" class="btn btn-xs btn-outline" data-venue-toggle="${escapeHtml(v.id)}">${isInactive ? 'Reativar' : 'Desativar'}</button>
              ${!v.isDefault && vMatches.length === 0
                ? `<button type="button" class="btn btn-xs btn-danger" data-venue-del="${escapeHtml(v.id)}" title="Remover local">${window.JIPIcons?JIPIcons.svg('trash',14):'Excluir'}</button>`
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
                  ${s.allowDraw ? 'Permite empate' : 'Sem empate'}${s.hasBlueCard ? ' • Cartão Azul' : ''}
                </div>
              </td>
              <td class="text-mono" style="font-size:0.72rem;">${escapeHtml(scoreLbl)}</td>
              <td>${escapeHtml(s.defaultVenue || '—')}</td>
              <td style="text-align:right;white-space:nowrap;">
                <button type="button" class="btn btn-xs btn-outline" data-sport-edit="${escapeHtml(s.id)}">${window.JIPIcons?JIPIcons.svg('edit',15):''} Editar</button>
                <button type="button" class="btn btn-xs btn-danger" data-sport-del="${escapeHtml(s.id)}" title="${linkedMatches ? `${linkedMatches} partida(s) vinculadas` : 'Excluir esporte'}">${window.JIPIcons?JIPIcons.svg('trash',14):'Excluir'}</button>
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
                <button type="button" class="btn btn-xs btn-outline" data-comp-edit="${escapeHtml(c.id)}">${window.JIPIcons?JIPIcons.svg('edit',15):''} Editar</button>
                <button type="button" class="btn btn-xs btn-danger" data-comp-del="${escapeHtml(c.id)}" title="Remover modalidade">${window.JIPIcons?JIPIcons.svg('trash',14):'Excluir'}</button>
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

  function renderSolicitacoes(state) {
    const host = document.getElementById('svRequestsList');
    if (!host) return;
    const filterEl = document.getElementById('svReqStatusFilter');
    const statusFilter = filterEl ? filterEl.value : 'pendente';
    const isReadOnly = window.JIPAuth && window.JIPAuth.isReadOnly ? window.JIPAuth.isReadOnly() : false;
    const allReqs = Array.isArray(state.changeRequests) ? state.changeRequests : [];
    const list = allReqs.filter((r) => statusFilter === 'all' || r.status === statusFilter);

    const kindLabel = (k) => {
      if (k === 'CONVOCATION_UPDATE') return 'Convocação';
      if (k === 'TEAM_PROFILE_UPDATE') return 'Identidade / Capitães';
      if (k === 'ATHLETE_UPDATE') return 'Edição de Atleta';
      return 'Alteração';
    };

    if (!list.length) {
      host.innerHTML = `<div class="alert alert-info" style="margin:0;">Nenhuma solicitação encontrada para o filtro selecionado.</div>`;
      return;
    }

    host.innerHTML = list.map((r) => {
      const chipCls = r.status === 'aprovada' ? 'chip-done' : r.status === 'recusada' ? 'chip-susp' : 'chip-live';
      const statusTxt = r.status === 'aprovada' ? 'Aprovada' : r.status === 'recusada' ? 'Recusada' : 'Pendente';
      const dtStr = r.requestedAt ? new Date(r.requestedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      return `
        <article class="card mb-2" style="padding:0.85rem 1rem;border-left:4px solid ${r.status === 'aprovada' ? 'var(--emerald-600)' : r.status === 'recusada' ? 'var(--danger)' : '#F59E0B'};">
          <div class="flex-between" style="flex-wrap:wrap;gap:0.5rem;">
            <div class="flex-row" style="gap:0.45rem;flex-wrap:wrap;">
              <span class="chip ${chipCls}">${statusTxt}</span>
              <span class="chip">${escapeHtml(kindLabel(r.kind))}</span>
              <strong style="color:var(--navy-900);">${escapeHtml(r.summary || 'Solicitação de alteração')}</strong>
            </div>
            <span class="text-muted" style="font-size:0.74rem;">Por <strong>${escapeHtml(r.requestedBy || 'Orientador')}</strong> • ${escapeHtml(dtStr)}</span>
          </div>
          ${r.reason ? `<div style="font-size:0.82rem;color:var(--navy-900);margin-top:0.4rem;"><strong>Justificativa:</strong> ${escapeHtml(r.reason)}</div>` : ''}
          ${r.reviewedBy ? `<div class="text-muted" style="font-size:0.75rem;margin-top:0.3rem;">Analisado por <strong>${escapeHtml(r.reviewedBy)}</strong>${r.reviewNote ? ` — "${escapeHtml(r.reviewNote)}"` : ''}</div>` : ''}
          ${(!isReadOnly && r.status === 'pendente') ? `
            <div class="flex-row" style="gap:0.45rem;margin-top:0.65rem;">
              <button type="button" class="btn btn-sm btn-success" data-req-approve="${escapeHtml(r.id)}">${window.JIPIcons ? JIPIcons.svg('check', 14) : ''} Aprovar e Aplicar</button>
              <button type="button" class="btn btn-sm btn-danger" data-req-reject="${escapeHtml(r.id)}">${window.JIPIcons ? JIPIcons.svg('close', 14) : ''} Recusar</button>
            </div>
          ` : ''}
        </article>
      `;
    }).join('');

    host.querySelectorAll('[data-req-approve]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rid = btn.getAttribute('data-req-approve');
        if (!confirm('Aprovar e aplicar esta solicitação na base oficial?')) return;
        try {
          await window.JIPDB.reviewChangeRequest(rid, 'aprovada');
          toast('Solicitação aprovada e aplicada na base oficial!', 'success');
          render();
        } catch (err) {
          toast(err.message || 'Erro ao aprovar solicitação.', 'error');
        }
      });
    });

    host.querySelectorAll('[data-req-reject]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rid = btn.getAttribute('data-req-reject');
        const note = prompt('Motivo da recusa (opcional):', '');
        if (note === null) return;
        try {
          await window.JIPDB.reviewChangeRequest(rid, 'recusada', note);
          toast('Solicitação recusada.', 'warn');
          render();
        } catch (err) {
          toast(err.message || 'Erro ao recusar solicitação.', 'error');
        }
      });
    });
  }

  const svReqFilterEl = document.getElementById('svReqStatusFilter');
  if (svReqFilterEl) svReqFilterEl.addEventListener('change', render);

  // ---- Aba Convocar Arbitragem ----
  function renderArbitragemTab(state, refUsers, unassignedOpen) {
    const matches = state.matches || [];
    const workloadHost = document.getElementById('arbWorkloadGrid');

    // Cartões de carga por árbitro (prioriza perfil arbitro, mas mostra outros que tenham jogos)
    const activeRefFilter = document.getElementById('arbFilterRef').value;
    const activeStFilter = document.getElementById('arbFilterStatus').value;
    const cardUsers = refUsers.filter((u) => u.role === 'arbitro' || matches.some((m) => m.status !== 'finalizada' && isMatchAssignedToUser(m, u)));
    workloadHost.innerHTML = cardUsers.map((u) => {
      const assigned = matches.filter((m) => m.status !== 'finalizada' && isMatchAssignedToUser(m, u));
      const liveN = assigned.filter((m) => m.status === 'ao_vivo').length;
      const schedN = assigned.filter((m) => m.status === 'agendada').length;
      const isSelectedCard = activeRefFilter === u.id;

      // Detecta choque de horário na escala deste árbitro
      const slotCounts = {};
      assigned.forEach((m) => {
        const k = `${m.day}|${m.time}`;
        slotCounts[k] = (slotCounts[k] || 0) + 1;
      });
      const conflictsN = Object.values(slotCounts).filter((n) => n > 1).length;

      return `
        <article class="venue-card ${conflictsN > 0 ? 'status-atencao' : ''}" style="cursor:pointer;${isSelectedCard ? 'outline:2.5px solid var(--cyan-500);box-shadow:0 0 0 4px rgba(14,165,233,0.16);' : ''}" data-arb-card-filter="${escapeHtml(u.id)}" title="Clique para filtrar os jogos de ${escapeHtml(u.name)}">
          <div class="flex-between">
            <div>
              <h3 style="margin:0;font-size:0.96rem;color:var(--navy-900);">${window.JIPIcons?JIPIcons.svg('futebol',15):''} ${escapeHtml(u.name)}</h3>
              <div class="text-mono text-muted" style="font-size:0.7rem;">${escapeHtml(u.email)}</div>
            </div>
            <span class="role-badge role-${escapeHtml(u.role)}">${isSelectedCard ? ' Filtrando' : escapeHtml(u.role)}</span>
          </div>
          <div class="venue-stats">
            <div><strong>${liveN}</strong><small>Ao Vivo</small></div>
            <div><strong>${schedN}</strong><small>Agendados</small></div>
            <div><strong style="color:${conflictsN > 0 ? '#B91C1C' : 'var(--emerald-600)'};">${conflictsN}</strong><small>Choques</small></div>
          </div>
          <div style="font-size:0.74rem;color:${conflictsN > 0 ? '#B45309' : 'var(--text-muted)'};font-weight:600;">
            ${conflictsN > 0 ? ' Há partidas simultâneas para este árbitro!' : 'Clique no cartão para filtrar a escala deste árbitro'}
          </div>
        </article>
      `;
    }).join('') + (unassignedOpen > 0 ? `
      <article class="venue-card status-interditado" style="cursor:pointer;${(activeRefFilter === '__none__' || activeStFilter === 'unassigned') ? 'outline:2.5px solid #DC2626;box-shadow:0 0 0 4px rgba(220,38,38,0.16);' : ''}" data-arb-card-filter="__none__" title="Clique para listar somente as partidas sem árbitro designado">
        <div class="flex-between">
          <h3 style="margin:0;font-size:0.96rem;color:#B91C1C;">${window.JIPIcons?JIPIcons.svg('alert',15):''} Sem Árbitro Designado</h3>
          <span class="chip chip-susp">${unassignedOpen}</span>
        </div>
        <p class="text-muted" style="margin:0;font-size:0.78rem;">Partidas abertas sem árbitro vinculado ficam ocultas no Painel do Árbitro até serem convocadas.</p>
        <div style="font-size:0.74rem;font-weight:700;color:#B91C1C;">${(activeRefFilter === '__none__' || activeStFilter === 'unassigned') ? ' Exibindo pendências abaixo' : 'Clique para listar apenas as pendentes ↓'}</div>
      </article>
    ` : '');

    workloadHost.querySelectorAll('[data-arb-card-filter]').forEach((card) => {
      card.addEventListener('click', () => {
        const val = card.getAttribute('data-arb-card-filter');
        // Limpa filtros secundários para evitar que conflitem com o card clicado
        document.getElementById('arbSearch').value = '';
        document.getElementById('arbFilterDay').value = 'all';
        document.getElementById('arbFilterVenue').value = 'all';
        document.getElementById('arbFilterRef').value = val;
        if (val === '__none__') document.getElementById('arbFilterStatus').value = 'unassigned';
        else document.getElementById('arbFilterStatus').value = 'open';
        const stNow = window.JIPDB.getState();
        const refsNow = getRefereeUsers(stNow);
        const openNow = (stNow.matches || []).filter((m) => m.status !== 'finalizada' && !String(m.teamA || '').startsWith('A definir'));
        const unassNow = openNow.filter((m) => !getAssignedRefUser(m, refsNow)).length;
        renderArbitragemTab(stNow, refsNow, unassNow);

        const targetSec = document.getElementById('arbMatchesSection');
        if (targetSec) {
          targetSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          targetSec.style.transition = 'box-shadow 0.25s';
          targetSec.style.boxShadow = val === '__none__' ? '0 0 0 3px rgba(220,38,38,0.35)' : '0 0 0 3px rgba(14,165,233,0.35)';
          setTimeout(() => { targetSec.style.boxShadow = ''; }, 1400);
        }
        if (val === '__none__') {
          toast(` Listando ${unassNow} partida(s) aberta(s) sem árbitro designado.`, 'warn');
        } else {
          const pickedU = refsNow.find((u) => u.id === val);
          toast(` Filtrando escala de ${pickedU ? pickedU.name : 'árbitro selecionado'}.`, 'info');
        }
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

    const countChip = document.getElementById('arbFilteredCountChip');
    if (countChip) {
      countChip.textContent = `${list.length} ${list.length === 1 ? 'jogo' : 'jogos'}`;
      countChip.className = fSt === 'unassigned' || fRef === '__none__' ? 'chip chip-susp' : 'chip chip-sport';
    }
    const clearBtn = document.getElementById('btnArbClearFilters');
    if (clearBtn) {
      const hasAnyFilter = Boolean(q || fDay !== 'all' || fVenue !== 'all' || fRef !== 'all' || fSt !== 'open');
      clearBtn.style.display = hasAnyFilter ? '' : 'none';
    }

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
          ? '<span class="chip chip-done"> Fim</span>'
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
            ${conflict ? `<div style="font-size:0.68rem;color:#B91C1C;font-weight:700;margin-top:0.18rem;">${window.JIPIcons?JIPIcons.svg('alert',15):''} Choque com ${escapeHtml(conflict.id)} (${escapeHtml(conflict.venue)})</div>` : ''}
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
    const toMove = (plan && plan.movingItems) ? plan.movingItems : [];
    if (!plan.valid || !toMove.length) return;

    const reason = document.getElementById('relReason').value.trim() || 'Ajuste operacional / imprevisto';
    const excTxt = plan.excludedCount > 0 ? ` (${plan.excludedCount} exceção(ões) mantida(s) no local atual)` : '';
    const actionLabel = plan.mode === 'swap'
      ? `Inverter ${toMove.length} jogo(s) entre "${plan.fromVenue}" e "${plan.toVenue}"${excTxt}`
      : `Mover ${toMove.length} jogo(s) de "${plan.fromVenue}" para "${plan.toVenue}"${excTxt}`;

    if (!confirm(`${actionLabel}?\n\nMotivo: ${reason}${plan.shifted ? `\n• ${plan.shifted} jogo(s) serão ajustados para o próximo horário livre.` : ''}${plan.conflicts ? `\n• Atenção: ${plan.conflicts} conflito(s) de horário mantido(s).` : ''}`)) {
      return;
    }

    const historyItems = [];
    toMove.forEach((item) => {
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
    relExcludedMatchIds.clear();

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

  // =========================================================================
  // ABA 1B: GRADE RÁPIDA VISUAL (MOVIMENTAÇÃO, ARRASTAR & SOLTAR, CONFLITOS)
  // =========================================================================
  function syncQuickGridSelects(state) {
    const gv = document.getElementById('svGridVenue');
    const gs = document.getElementById('svGridSport');
    if (!gv || !gs) return;

    const prevV = gv.value || 'all';
    const prevS = gs.value || 'all';
    gv.innerHTML = `<option value="all">Todas as Arenas (${VENUES.length} espaços)</option>` +
      VENUES.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
    gs.innerHTML = '<option value="all">Todas as Modalidades</option>' +
      MODALIDADES.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');
    gv.value = (prevV === 'all' || VENUES.includes(prevV)) ? prevV : 'all';
    gs.value = (prevS === 'all' || MODALIDADES.some((m) => m.id === prevS)) ? prevS : 'all';

    // Selects do modal Agendar / Mover Confronto
    const mMod = document.getElementById('svMModality');
    const mVen = document.getElementById('svMVenue');
    const mA = document.getElementById('svMTeamA');
    const mB = document.getElementById('svMTeamB');
    const mDay = document.getElementById('svMDay');
    const timeSug = document.getElementById('svMTimeSuggestions');
    const refSug = document.getElementById('svRefSuggestions');

    if (mMod) {
      const p = mMod.value;
      mMod.innerHTML = COMPETICOES_16.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)} (${escapeHtml(c.gender)})</option>`).join('');
      if (p && COMPETICOES_16.some((c) => c.id === p)) mMod.value = p;
    }
    if (mVen) {
      const p = mVen.value;
      mVen.innerHTML = VENUES.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
      if (p && VENUES.includes(p)) mVen.value = p;
    }
    if (mA && mB) {
      const pA = mA.value;
      const pB = mB.value;
      const opts = TURMAS.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`).join('');
      mA.innerHTML = opts;
      mB.innerHTML = opts;
      if (pA && TURMAS.some((t) => t.name === pA)) mA.value = pA;
      if (pB && TURMAS.some((t) => t.name === pB)) mB.value = pB;
    }
    if (mDay && !mDay.options.length) {
      mDay.innerHTML = EVENT_DAYS.map((d) => `<option value="${escapeHtml(d.key)}">${escapeHtml(d.label)}</option>`).join('');
    }
    if (timeSug && !timeSug.options.length) {
      timeSug.innerHTML = TIME_SLOTS.map((t) => `<option value="${t}"></option>`).join('');
    }
    if (refSug) {
      const refs = getRefereeUsers(state);
      refSug.innerHTML = refs.map((u) => `<option value="${escapeHtml(u.name)}"></option>`).join('');
    }
  }

  function computeQuickGridSlots(filteredMatches) {
    const intSel = document.getElementById('svGridInterval');
    const mode = intSel ? intSel.value : 'auto';
    let baseSlots;
    if (mode === '15') baseSlots = buildTimeSlots(15, 7, 19);
    else if (mode === '30') baseSlots = buildTimeSlots(30, 7, 19);
    else baseSlots = buildTimeSlots(60, 7, 19);

    const set = new Set(baseSlots);
    (filteredMatches || []).forEach((m) => {
      if (m && m.time) set.add(normalizeTimeString(m.time, m.time));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  function renderQuickGrid(state) {
    const grid = document.getElementById('svCalendarMatrix');
    if (!grid) return;
    syncQuickGridSelects(state);

    const fVenue = document.getElementById('svGridVenue').value;
    const fSport = document.getElementById('svGridSport').value;
    const fStatus = document.getElementById('svGridStatus').value;

    // Detecta conflitos de arena entre partidas ativas (não finalizadas)
    const activeBySlot = new Map();
    (state.matches || []).forEach((m) => {
      if (m.status === 'finalizada') return;
      const k = `${m.day}|${normalizeTimeString(m.time, m.time)}|${m.venue}`;
      activeBySlot.set(k, (activeBySlot.get(k) || 0) + 1);
    });
    let totalClashes = 0;
    activeBySlot.forEach((cnt) => { if (cnt > 1) totalClashes++; });
    const clashChip = document.getElementById('svGridConflictChip');
    if (clashChip) {
      if (totalClashes > 0) {
        clashChip.className = 'chip chip-susp';
        clashChip.textContent = ` ${totalClashes} conflito(s) de arena`;
      } else {
        clashChip.className = 'chip chip-done';
        clashChip.textContent = ' 0 conflitos';
      }
    }

    const undoQuickBtn = document.getElementById('btnSvUndoMove');
    if (undoQuickBtn) undoQuickBtn.disabled = !lastQuickGridMove;

    const filtered = (state.matches || []).filter((m) => {
      if (fVenue !== 'all' && m.venue !== fVenue) return false;
      if (fSport !== 'all' && m.modality !== fSport) return false;
      if (fStatus === 'open' && m.status === 'finalizada') return false;
      if (fStatus !== 'all' && fStatus !== 'open' && m.status !== fStatus) return false;
      return true;
    });

    const visibleSlots = computeQuickGridSlots(filtered);
    let html = '<div class="cal-head">Horário</div>';
    EVENT_DAYS.forEach((d) => {
      html += `<div class="cal-head">${escapeHtml(d.label)}<small>${escapeHtml(d.note)}</small></div>`;
    });

    visibleSlots.forEach((slot) => {
      const isFrac = !slot.endsWith(':00');
      html += `<div class="cal-time" style="${isFrac ? 'background:#F0F9FF;color:#0369A1;font-size:0.78rem;' : ''}">${escapeHtml(slot)}</div>`;
      EVENT_DAYS.forEach((day) => {
        const cellMatches = filtered.filter((m) => m.day === day.key && normalizeTimeString(m.time, m.time) === slot);
        const cardsHtml = cellMatches.map((m) => {
          const stClass = m.status === 'ao_vivo' ? 'live' : m.status === 'finalizada' ? 'finalizada' : '';
          const statusLbl = m.status === 'ao_vivo' ? '● AO VIVO' : m.status === 'finalizada' ? ` ${m.scoreA}×${m.scoreB}` : 'Agendado';
          const lblA = formatTeamLabel(state, m.teamA, { short: true });
          const lblB = formatTeamLabel(state, m.teamB, { short: true });
          const slotKey = `${m.day}|${normalizeTimeString(m.time, m.time)}|${m.venue}`;
          const hasClash = m.status !== 'finalizada' && (activeBySlot.get(slotKey) || 0) > 1;
          return `
            <div class="cal-event ${stClass}" draggable="true" data-sv-match-id="${escapeHtml(m.id)}" style="${hasClash ? 'border-left-color:#DC2626;background:#FEF2F2;' : ''}">
              <div class="cal-event-title">${escapeHtml(lblA)} × ${escapeHtml(lblB)}</div>
              <div class="cal-event-meta"><strong>${escapeHtml(m.modality)}</strong> • ${escapeHtml(m.venue)}</div>
              <div class="cal-event-meta">${window.JIPIcons?JIPIcons.svg('clock',15):''} ${escapeHtml(m.time)} • ${escapeHtml(m.phase)} • <strong>${statusLbl}</strong></div>
              ${hasClash ? '<div style="font-size:0.68rem;font-weight:800;color:#B91C1C;margin-top:0.15rem;"> Conflito de arena neste horário</div>' : ''}
            </div>
          `;
        }).join('');
        html += `<div class="cal-cell" data-sv-day="${day.key}" data-sv-time="${escapeHtml(slot)}">${cardsHtml}</div>`;
      });
    });

    grid.innerHTML = html;

    grid.querySelectorAll('[data-sv-match-id]').forEach((card) => {
      const id = card.getAttribute('data-sv-match-id');
      card.addEventListener('click', () => openSvMatchModal(id));
      card.addEventListener('dragstart', (e) => {
        svDraggedMatchId = id;
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', id);
      });
    });

    grid.querySelectorAll('[data-sv-day]').forEach((cell) => {
      cell.addEventListener('dragover', (e) => {
        e.preventDefault();
        cell.classList.add('drag-over');
      });
      cell.addEventListener('dragleave', () => cell.classList.remove('drag-over'));
      cell.addEventListener('drop', async (e) => {
        e.preventDefault();
        cell.classList.remove('drag-over');
        const id = e.dataTransfer.getData('text/plain') || svDraggedMatchId;
        if (!id) return;
        const newDay = cell.getAttribute('data-sv-day');
        const newTime = cell.getAttribute('data-sv-time');
        const stNow = window.JIPDB.getState();
        const match = (stNow.matches || []).find((m) => m.id === id);
        if (!match) return;

        const filterV = document.getElementById('svGridVenue').value;
        const targetVenue = filterV !== 'all' ? filterV : match.venue;
        if (match.day === newDay && normalizeTimeString(match.time, match.time) === newTime && match.venue === targetVenue) return;

        if (match.status === 'finalizada' && !confirm(`A partida ${match.id} já está FINALIZADA. Deseja mesmo alterar a data/horário dela?`)) {
          return;
        }

        // Checa conflito de arena no destino
        const venueClash = (stNow.matches || []).find(
          (x) => x.id !== match.id && x.status !== 'finalizada' && x.day === newDay && normalizeTimeString(x.time, x.time) === newTime && x.venue === targetVenue
        );
        if (venueClash && !confirm(` Conflito de Arena: ${venueClash.id} (${venueClash.teamA} × ${venueClash.teamB}) já está em ${targetVenue} às ${newTime}. Mover mesmo assim?`)) {
          return;
        }

        // Checa conflito de árbitro no destino
        const refs = getRefereeUsers(stNow);
        const assignedRef = getAssignedRefUser(match, refs);
        const refClash = assignedRef ? findRefConflict(stNow.matches, assignedRef, newDay, newTime, match.id) : null;
        if (refClash && !confirm(` Conflito de Árbitro: ${assignedRef.name} já está escalado em ${refClash.id} (${refClash.venue}) às ${newTime}. Mover mesmo assim?`)) {
          return;
        }

        const prevSnap = { matchId: match.id, day: match.day, time: match.time, venue: match.venue };
        lastQuickGridMove = prevSnap;

        match.day = newDay;
        match.time = newTime;
        match.venue = targetVenue;
        if (stNow.liveState && stNow.liveState.matchId === match.id) {
          stNow.liveState.venue = targetVenue;
        }

        const catNow = getCatalog(stNow);
        const sess = window.JIPAuth.getSession();
        catNow.relocationHistory.unshift({
          id: 'rel_' + Date.now(),
          timestamp: new Date().toISOString(),
          actor: sess ? sess.name : 'Sala de Vidro',
          mode: 'single',
          summary: `${match.id}: ${prevSnap.venue} (${prevSnap.day.slice(5)} ${prevSnap.time}) → ${targetVenue} (${newDay.slice(5)} ${newTime})`,
          reason: 'Movimentação rápida na Grade da Sala de Vidro',
          items: [{ matchId: match.id, prevVenue: prevSnap.venue, prevDay: prevSnap.day, prevTime: prevSnap.time, newVenue: targetVenue, newDay, newTime }]
        });

        await window.JIPDB.addAuditLog(sess.name, sess.role, 'RESCHEDULE_DRAG', `Moveu ${match.id} (${match.teamA} × ${match.teamB}) para ${newDay} ${newTime} (${targetVenue}) na Sala de Vidro.`);
        toast(`Partida ${match.id} movida para ${getDayLabel(newDay)} às ${newTime} (${targetVenue})!`, 'success');
        render();
      });
    });
  }

  function openSvMatchModal(matchId = null) {
    const state = window.JIPDB.getState();
    syncQuickGridSelects(state);
    const modal = document.getElementById('svMatchModal');
    const link = document.getElementById('svMOpenPanelLink');

    if (matchId) {
      const m = (state.matches || []).find((x) => x.id === matchId);
      if (!m) return;
      document.getElementById('svMatchModalTitle').textContent = `Mover / Editar ${m.id}`;
      document.getElementById('svMId').value = m.id;
      const compVal = COMPETICOES_16.some((c) => c.id === m.competition) ? m.competition : (COMPETICOES_16.find((c) => c.modality === m.modality) || COMPETICOES_16[0] || {}).id || m.modality;
      document.getElementById('svMModality').value = compVal;
      document.getElementById('svMPhase').value = m.phase;
      document.getElementById('svMTeamA').value = m.teamA;
      document.getElementById('svMTeamB').value = m.teamB;
      document.getElementById('svMDay').value = m.day;
      document.getElementById('svMTime').value = normalizeTimeString(m.time, '08:00');
      document.getElementById('svMVenue').value = m.venue;
      document.getElementById('svMReferee').value = m.referee && m.referee !== 'A definir' ? m.referee : '';
      link.href = `painel.html?match=${encodeURIComponent(m.id)}`;
      link.style.display = 'inline-flex';
    } else {
      document.getElementById('svMatchModalTitle').textContent = 'Agendar Novo Confronto';
      document.getElementById('svMId').value = '';
      document.getElementById('svMModality').value = (COMPETICOES_16.find((c) => c.id === 'Futebol Society') || COMPETICOES_16[0] || {}).id || '';
      document.getElementById('svMPhase').value = 'Fase de Grupos';
      document.getElementById('svMTeamA').value = (TURMAS[0] && TURMAS[0].name) || '';
      document.getElementById('svMTeamB').value = (TURMAS[1] && TURMAS[1].name) || (TURMAS[0] && TURMAS[0].name) || '';
      document.getElementById('svMDay').value = '2027-09-14';
      document.getElementById('svMTime').value = '08:00';
      document.getElementById('svMVenue').value = VENUES[0] || '';
      document.getElementById('svMReferee').value = '';
      link.style.display = 'none';
    }
    modal.classList.add('open');
  }

  function closeSvMatchModal() {
    document.getElementById('svMatchModal').classList.remove('open');
  }

  document.getElementById('btnSvNewMatch').addEventListener('click', () => openSvMatchModal(null));
  document.getElementById('closeSvMatchModal').addEventListener('click', closeSvMatchModal);
  document.getElementById('cancelSvMatchModal').addEventListener('click', closeSvMatchModal);

  document.querySelectorAll('#svMTimeQuickMins [data-sv-min]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const inp = document.getElementById('svMTime');
      const cur = normalizeTimeString(inp.value, '08:00');
      inp.value = `${cur.slice(0, 2)}:${btn.getAttribute('data-sv-min')}`;
    });
  });

  document.getElementById('btnSvUndoMove').addEventListener('click', async () => {
    if (!lastQuickGridMove) return;
    const stNow = window.JIPDB.getState();
    const m = (stNow.matches || []).find((x) => x.id === lastQuickGridMove.matchId);
    if (!m) { lastQuickGridMove = null; return render(); }
    m.day = lastQuickGridMove.day;
    m.time = lastQuickGridMove.time;
    m.venue = lastQuickGridMove.venue;
    const revertedId = m.id;
    lastQuickGridMove = null;
    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'UNDO_RESCHEDULE', `Desfez movimentação rápida de ${revertedId} (retornou para ${m.day} ${m.time} • ${m.venue}).`);
    toast(`Movimentação de ${revertedId} desfeita!`, 'info');
    render();
  });

  document.getElementById('svMatchForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const state = window.JIPDB.getState();
    const id = document.getElementById('svMId').value;
    const compId = document.getElementById('svMModality').value;
    const compObj = COMPETICOES_16.find((c) => c.id === compId);
    const mod = compObj ? compObj.modality : compId;
    const compGender = compObj ? compObj.gender : 'Misto (Fem/Masc)';
    const teamA = document.getElementById('svMTeamA').value;
    const teamB = document.getElementById('svMTeamB').value;
    if (!teamA || !teamB || teamA === teamB) return toast('Selecione duas turmas diferentes.', 'warn');

    const newDay = document.getElementById('svMDay').value;
    const newTime = normalizeTimeString(document.getElementById('svMTime').value, '08:00');
    const newVenue = document.getElementById('svMVenue').value;
    const refInput = document.getElementById('svMReferee').value.trim();
    const refUser = (state.users || []).find((u) => u.name.toLowerCase() === refInput.toLowerCase() || u.email.toLowerCase() === refInput.toLowerCase());

    const venueClash = (state.matches || []).find(
      (x) => x.id !== id && x.status !== 'finalizada' && x.day === newDay && normalizeTimeString(x.time, x.time) === newTime && x.venue === newVenue
    );
    if (venueClash && !confirm(` Conflito de Arena: ${venueClash.id} (${venueClash.teamA} × ${venueClash.teamB}) já está em ${newVenue} às ${newTime}. Salvar mesmo assim?`)) {
      return;
    }

    const infoA = getTurmaInfo(teamA);
    const modCfg = getModalityConfig(mod);
    const sess = window.JIPAuth.getSession();

    if (id) {
      const m = (state.matches || []).find((x) => x.id === id);
      if (m) {
        lastQuickGridMove = { matchId: m.id, day: m.day, time: m.time, venue: m.venue };
        m.modality = mod;
        m.competition = compId;
        m.gender = compGender;
        m.phase = document.getElementById('svMPhase').value;
        m.teamA = teamA;
        m.teamB = teamB;
        m.day = newDay;
        m.time = newTime;
        m.venue = newVenue;
        m.referee = refUser ? refUser.name : (refInput || 'A definir');
        m.refereeId = refUser ? refUser.id : '';
        m.refereeEmail = refUser ? refUser.email : '';
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'UPDATE_SCHEDULE', `Atualizou agendamento de ${m.id} (${newDay} ${newTime} • ${newVenue}) via Sala de Vidro.`);
      }
    } else {
      const newId = generateNextMatchId(state.matches);
      state.matches.push({
        id: newId,
        competition: compId,
        modality: mod,
        gender: compGender,
        grade: infoA.grade,
        category: infoA.category,
        phase: document.getElementById('svMPhase').value,
        bracketSlot: null,
        teamA,
        teamB,
        scoreA: 0,
        scoreB: 0,
        woWinner: null,
        day: newDay,
        time: newTime,
        venue: newVenue,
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
      await window.JIPDB.addAuditLog(sess.name, sess.role, 'CREATE_MATCH', `Agendou ${newId}: ${teamA} × ${teamB} (${newDay} ${newTime} • ${newVenue}) via Sala de Vidro.`);
    }

    closeSvMatchModal();
    toast('Agenda atualizada com sucesso!', 'success');
    render();
  });

  ['svGridVenue', 'svGridSport', 'svGridStatus', 'svGridInterval'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', () => renderQuickGrid(window.JIPDB.getState()));
  });

  function renderWoPanel(state) {
    const tbody = document.getElementById('svWoListBody');
    const histBody = document.getElementById('svWoHistoryBody');
    const venueSel = document.getElementById('svWoFilterVenue');
    const sportSel = document.getElementById('svWoFilterSport');
    if (!tbody || !histBody) return;

    if (venueSel) {
      const pv = venueSel.value || 'all';
      venueSel.innerHTML = '<option value="all">Todas as Arenas</option>' +
        VENUES.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
      venueSel.value = (pv === 'all' || VENUES.includes(pv)) ? pv : 'all';
    }
    if (sportSel) {
      const ps = sportSel.value || 'all';
      sportSel.innerHTML = '<option value="all">Todas as Modalidades</option>' +
        MODALIDADES.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');
      sportSel.value = (ps === 'all' || MODALIDADES.some((m) => m.id === ps)) ? ps : 'all';
    }

    const q = (document.getElementById('svWoSearch')?.value || '').trim().toLowerCase();
    const fv = venueSel ? venueSel.value : 'all';
    const fs = sportSel ? sportSel.value : 'all';

    const allEligible = (state.matches || []).filter(
      (m) => m.status !== 'finalizada' && !String(m.teamA || '').startsWith('Vencedor') && !String(m.teamB || '').startsWith('Vencedor') && !String(m.teamA || '').startsWith('A definir')
    ).sort((a, b) => {
      if (a.status === 'ao_vivo' && b.status !== 'ao_vivo') return -1;
      if (b.status === 'ao_vivo' && a.status !== 'ao_vivo') return 1;
      return (a.day + a.time).localeCompare(b.day + b.time);
    });

    const badgeWo = document.getElementById('badgeWo');
    if (badgeWo) badgeWo.textContent = String(allEligible.length);

    const filtered = allEligible.filter((m) => {
      if (fv !== 'all' && m.venue !== fv) return false;
      if (fs !== 'all' && m.modality !== fs) return false;
      if (q) {
        const hay = `${m.id} ${m.modality} ${m.venue} ${m.teamA} ${m.teamB} ${formatTeamLabel(state, m.teamA)} ${formatTeamLabel(state, m.teamB)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const cntEl = document.getElementById('woEligibleCount');
    if (cntEl) cntEl.textContent = `${filtered.length} partida(s) ativa(s)`;

    tbody.innerHTML = filtered.length ? filtered.map((m) => `
      <tr>
        <td class="text-mono"><strong>${escapeHtml(m.id)}</strong></td>
        <td class="text-mono">${escapeHtml(getDayLabel(m.day))} ${escapeHtml(m.time)}</td>
        <td><span class="chip chip-sport">${escapeHtml(m.modality)}</span></td>
        <td>${escapeHtml(m.venue)}</td>
        <td><strong>${escapeHtml(formatTeamLabel(state, m.teamA, { short: true }))}</strong> × <strong>${escapeHtml(formatTeamLabel(state, m.teamB, { short: true }))}</strong></td>
        <td><span class="chip ${m.status === 'ao_vivo' ? 'chip-live' : 'chip-sched'}">${m.status === 'ao_vivo' ? '● AO VIVO' : ' Agendada'}</span></td>
        <td style="text-align:right;white-space:nowrap;">
          <button type="button" class="btn btn-xs btn-danger" data-wo-row="${escapeHtml(m.id)}|${escapeHtml(m.teamA)}" style="margin-right:0.3rem;">${window.JIPIcons?JIPIcons.svg('gincana',15):''} W.O. ${escapeHtml(m.teamA)}</button>
          <button type="button" class="btn btn-xs btn-danger" data-wo-row="${escapeHtml(m.id)}|${escapeHtml(m.teamB)}">${window.JIPIcons?JIPIcons.svg('gincana',15):''} W.O. ${escapeHtml(m.teamB)}</button>
        </td>
      </tr>
    `).join('') : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1rem;">Nenhuma partida ativa/agendada encontrada para este filtro.</td></tr>';

    tbody.querySelectorAll('[data-wo-row]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [mid, winTeam] = btn.getAttribute('data-wo-row').split('|');
        const reason = document.getElementById('svWoPanelReason')?.value || '';
        decreeOfficialWo(mid, winTeam, reason);
      });
    });

    const woDone = (state.matches || []).filter((m) => Boolean(m.woWinner));
    const histCnt = document.getElementById('woHistoryCount');
    if (histCnt) histCnt.textContent = `${woDone.length} registro(s)`;
    histBody.innerHTML = woDone.length ? woDone.map((m) => {
      const loser = m.woWinner === m.teamA ? m.teamB : m.teamA;
      return `
        <tr>
          <td class="text-mono"><strong>${escapeHtml(m.id)}</strong></td>
          <td><span class="chip chip-sport">${escapeHtml(m.modality)}</span></td>
          <td>${escapeHtml(m.teamA)} × ${escapeHtml(m.teamB)}</td>
          <td><strong style="color:var(--emerald-600);">${window.JIPIcons?JIPIcons.svg('trophy',15):''} ${escapeHtml(formatTeamLabel(state, m.woWinner, { short: true }))}</strong></td>
          <td><strong style="color:#DC2626;">${escapeHtml(formatTeamLabel(state, loser, { short: true }))} (-3 pts)</strong></td>
          <td class="text-muted" style="font-size:0.78rem;">${escapeHtml(m.observations || 'W.O. oficial (Art. 17º/20º)')}</td>
        </tr>
      `;
    }).join('') : '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:0.9rem;">Nenhum W.O. decretado neste torneio até o momento.</td></tr>';
  }

  async function decreeOfficialWo(matchId, winTeam, customReason = '') {
    if (!can('view_sala_vidro')) {
      return toast('Apenas Coordenação ou Master na Sala de Vidro podem decretar W.O.', 'error');
    }
    const state = window.JIPDB.getState();
    const m = (state.matches || []).find((x) => x.id === matchId);
    if (!m) return toast('Partida não encontrada.', 'error');
    if (m.status === 'finalizada') return toast('Esta partida já está finalizada.', 'warn');

    const loserTeam = winTeam === m.teamA ? m.teamB : m.teamA;
    if (!confirm(`Decretar W.O. oficial na partida ${m.id} (${m.modality}) com vitória para ${winTeam}?\n\nArt. 17º / 20º: ${loserTeam} sofrerá penalidade de -3 pontos na tabela da Fase de Grupos da modalidade e a partida será encerrada imediatamente.`)) {
      return;
    }

    const isVolley = m.modality === 'Voleibol';
    const sess = window.JIPAuth.getSession();
    const noteReason = String(customReason || '').trim();
    m.woWinner = winTeam;
    m.scoreA = winTeam === m.teamA ? (isVolley ? 2 : 3) : 0;
    m.scoreB = winTeam === m.teamB ? (isVolley ? 2 : 3) : 0;
    m.status = 'finalizada';
    m.clockRunning = false;
    m.finalizedAt = new Date().toISOString();
    m.observations = (m.observations ? m.observations + '\n' : '') +
      `Partida encerrada por W.O. pela Sala de Vidro (${sess ? sess.name : 'Coordenação'}) em favor de ${winTeam} (Art. 17º/20º).` +
      (noteReason ? ` Motivo: ${noteReason}` : '');

    if (m.category && typeof syncBracketKnockout === 'function') {
      syncBracketKnockout(state, m.competition || m.modality, m.modality, m.category);
    }

    await window.JIPDB.addAuditLog(
      sess ? sess.name : 'Coordenação',
      sess ? sess.role : 'coord',
      'MATCH_WO',
      `Decretou W.O. oficial na Sala de Vidro em ${m.id} (${m.modality}): vitória ${winTeam}, ausência ${loserTeam}.${noteReason ? ` Motivo: ${noteReason}` : ''}`
    );

    if (state.liveState && state.liveState.matchId === m.id) {
      await window.JIPDB.publishLiveState({
        ...state.liveState,
        scoreA: m.scoreA,
        scoreB: m.scoreB,
        clockRunning: false
      }, {
        kind: 'yellow',
        title: 'W.O. DECRETADO',
        subtitle: `Vitória oficial (Sala de Vidro): ${winTeam}`
      });
    }

    closeSvMatchModal();
    const reasonInp = document.getElementById('svWoPanelReason');
    if (reasonInp) reasonInp.value = '';
    toast(`W.O. oficial registrado em ${m.id}: vitória para ${winTeam} (-3 pts para ${loserTeam}).`, 'warn');
    render();
  }

  // =========================================================================
  // ESCALA DE QUADRA PARA IMPRESSÃO A4 (PRANCHETA DE BACKUP POR ARENA / DIA)
  // =========================================================================
  const printSchedModal = document.getElementById('printCourtScheduleModal');
  const printSchedDay = document.getElementById('printSchedDay');
  const printSchedVenue = document.getElementById('printSchedVenue');
  const printSchedScope = document.getElementById('printSchedScope');
  const printSchedPreview = document.getElementById('printSchedPreviewInfo');
  const courtSheetHost = document.getElementById('courtSchedulePrintSheet');

  function getFilteredCourtScheduleMatches(state) {
    const dayVal = printSchedDay ? printSchedDay.value : 'all';
    const venueVal = printSchedVenue ? printSchedVenue.value : 'all';
    const scopeVal = printSchedScope ? printSchedScope.value : 'all';
    return (state.matches || [])
      .filter((m) => {
        if (!m) return false;
        if (dayVal !== 'all' && m.day !== dayVal) return false;
        if (venueVal !== 'all' && m.venue !== venueVal) return false;
        if (scopeVal === 'open' && m.status === 'finalizada') return false;
        return true;
      })
      .sort((a, b) => `${a.venue}|${a.day}|${a.time}|${a.id}`.localeCompare(`${b.venue}|${b.day}|${b.time}|${b.id}`));
  }

  function updatePrintSchedPreview() {
    if (!printSchedPreview) return;
    const state = window.JIPDB.getState();
    const list = getFilteredCourtScheduleMatches(state);
    const arenasCount = new Set(list.map((m) => m.venue)).size;
    const noRefCount = list.filter((m) => m.status !== 'finalizada' && (!m.referee || !String(m.referee).trim())).length;
    printSchedPreview.innerHTML = list.length
      ? `${window.JIPIcons?JIPIcons.svg('file',15):''} <strong>${list.length} partida(s)</strong> em <strong>${arenasCount} arena(s)</strong> pronta(s) para impressão (1 folha/seção por arena).${noRefCount ? ` <span style="color:#B45309;font-weight:700;">${window.JIPIcons?JIPIcons.svg('alert',15):''} ${noRefCount} sem árbitro.</span>` : ''}`
      : ' Nenhuma partida encontrada para este filtro.';
  }

  function buildCourtSchedulePrintHtml(state) {
    const list = getFilteredCourtScheduleMatches(state);
    if (!list.length) return '';

    const byVenue = new Map();
    list.forEach((m) => {
      const v = m.venue || 'Arena não informada';
      if (!byVenue.has(v)) byVenue.set(v, []);
      byVenue.get(v).push(m);
    });

    const emittedAt = new Date().toLocaleString('pt-BR');
    const pages = [];

    byVenue.forEach((matches, venueName) => {
      const byDay = new Map();
      matches.forEach((m) => {
        const d = m.day || 'Sem data';
        if (!byDay.has(d)) byDay.set(d, []);
        byDay.get(d).push(m);
      });

      const dayBlocks = [];
      byDay.forEach((dayMatches, dayKey) => {
        dayMatches.sort((a, b) => `${a.time}|${a.id}`.localeCompare(`${b.time}|${b.id}`));
        const rows = dayMatches.map((m) => {
          const scoreCell = m.status === 'finalizada'
            ? `<strong>${m.scoreA} × ${m.scoreB}</strong>${m.woWinner ? ' (W.O.)' : ''}`
            : '_____ × _____';
          return `
            <tr>
              <td style="font-family:monospace;font-weight:700;width:54px;">${escapeHtml(m.time || '—')}</td>
              <td style="font-family:monospace;font-weight:700;width:66px;">${escapeHtml(m.id)}</td>
              <td><strong>${escapeHtml(m.modality)}</strong><br><span style="font-size:8pt;color:#475569;">${escapeHtml(m.phase || '')}</span></td>
              <td><strong>${escapeHtml(formatTeamLabel(state, m.teamA, { short: true }))}</strong> × <strong>${escapeHtml(formatTeamLabel(state, m.teamB, { short: true }))}</strong></td>
              <td style="width:145px;">${m.referee ? escapeHtml(m.referee) : '<em style="color:#B45309;">Sem árbitro</em>'}</td>
              <td style="width:105px;text-align:center;">${scoreCell}</td>
            </tr>
          `;
        }).join('');

        dayBlocks.push(`
          <div style="margin-top:10px;">
            <div style="font-weight:800;font-size:10pt;background:#E2E8F0;padding:4px 8px;border-left:4px solid #0B2545;">
               ${escapeHtml(getDayLabel(dayKey))} (${escapeHtml(dayKey)}) — ${dayMatches.length} jogo(s)
            </div>
            <table class="court-sheet-table">
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Código</th>
                  <th>Modalidade / Fase</th>
                  <th>Confronto</th>
                  <th>Árbitro Designado</th>
                  <th style="text-align:center;">Placar / Backup</th>
                </tr>
              </thead>
              <tbody>${rows}</tbody>
            </table>
          </div>
        `);
      });

      pages.push(`
        <div class="court-sheet-page">
          <div style="display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0B2545;padding-bottom:6px;">
            <div>
              <div style="font-size:13pt;font-weight:900;color:#0B2545;">COLÉGIO POLIEDRO — JIP 2027 (EFAF 6º AO 9º ANO)</div>
              <div style="font-size:10.5pt;font-weight:800;color:#1D4ED8;margin-top:2px;">${window.JIPIcons?JIPIcons.svg('arena',15):''} ESCALA OFICIAL DE QUADRA: ${escapeHtml(venueName.toUpperCase())}</div>
            </div>
            <div style="text-align:right;font-size:8pt;color:#475569;">
              <div><strong>Prancheta de Backup Físico</strong></div>
              <div>Emitido em ${escapeHtml(emittedAt)}</div>
            </div>
          </div>
          ${dayBlocks.join('')}
          <div style="margin-top:14px;display:flex;justify-content:space-between;font-size:8pt;color:#475569;border-top:1px dashed #94A3B8;padding-top:6px;">
            <span>Responsável da Arena / Mesário: ______________________________________</span>
            <span>Coordenação / Sala de Vidro: ______________________________</span>
          </div>
        </div>
      `);
    });

    return pages.join('');
  }

  function openPrintScheduleModal(presetDay = 'all', presetVenue = 'all') {
    if (!printSchedModal) return;
    const state = window.JIPDB.getState();
    const cat = getCatalog(state);
    const venueNames = [...new Set([...(VENUES || []), ...((cat.venues || []).map((v) => v.name)), ...((state.matches || []).map((m) => m.venue))])].filter(Boolean);

    if (printSchedDay) {
      printSchedDay.innerHTML = '<option value="all">Todos os dias</option>' +
        EVENT_DAYS.map((d) => `<option value="${escapeHtml(d.key)}">${escapeHtml(d.label)} — ${escapeHtml(d.note)}</option>`).join('');
      printSchedDay.value = presetDay && EVENT_DAYS.some((d) => d.key === presetDay) ? presetDay : 'all';
    }
    if (printSchedVenue) {
      printSchedVenue.innerHTML = '<option value="all">Todas as arenas (1 folha por arena)</option>' +
        venueNames.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
      printSchedVenue.value = presetVenue && venueNames.includes(presetVenue) ? presetVenue : 'all';
    }
    if (printSchedScope) printSchedScope.value = 'all';

    updatePrintSchedPreview();
    printSchedModal.classList.add('open');
  }

  function closePrintScheduleModal() {
    if (printSchedModal) printSchedModal.classList.remove('open');
  }

  const btnOpenPrintSched = document.getElementById('btnOpenPrintScheduleModal');
  if (btnOpenPrintSched) {
    btnOpenPrintSched.addEventListener('click', () => openPrintScheduleModal('all', 'all'));
  }
  const btnPrintArbA4 = document.getElementById('btnPrintArbScheduleA4');
  if (btnPrintArbA4) {
    btnPrintArbA4.addEventListener('click', () => {
      const d = (document.getElementById('arbFilterDay') || {}).value || 'all';
      const v = (document.getElementById('arbFilterVenue') || {}).value || 'all';
      openPrintScheduleModal(d, v);
    });
  }
  if (printSchedModal) {
    document.getElementById('closePrintScheduleModal').addEventListener('click', closePrintScheduleModal);
    document.getElementById('cancelPrintScheduleModal').addEventListener('click', closePrintScheduleModal);
    printSchedModal.addEventListener('click', (e) => {
      if (e.target === printSchedModal) closePrintScheduleModal();
    });
    [printSchedDay, printSchedVenue, printSchedScope].forEach((el) => {
      if (el) el.addEventListener('change', updatePrintSchedPreview);
    });
    document.getElementById('btnRunCourtPrintA4').addEventListener('click', () => {
      const state = window.JIPDB.getState();
      const html = buildCourtSchedulePrintHtml(state);
      if (!html) return toast('Nenhuma partida para imprimir com este filtro.', 'warn');
      if (courtSheetHost) courtSheetHost.innerHTML = html;
      closePrintScheduleModal();
      setTimeout(() => window.print(), 80);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && printSchedModal.classList.contains('open')) closePrintScheduleModal();
    });
  }

  // Listeners de Decretar W.O. Oficial (Exclusivo Sala de Vidro)
  ['svWoSearch', 'svWoFilterVenue', 'svWoFilterSport'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => renderWoPanel(window.JIPDB.getState()));
      el.addEventListener('change', () => renderWoPanel(window.JIPDB.getState()));
    }
  });

  // ---- Listeners de Filtros e Prévia ----
  document.querySelectorAll('#relModeBtns [data-rel-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mVal = btn.getAttribute('data-rel-mode') || 'move';
      const modeEl = document.getElementById('relMode');
      if (modeEl) modeEl.value = mVal;
      renderRelocationPreview(window.JIPDB.getState());
    });
  });
  document.querySelectorAll('#relReasonPresets [data-rel-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const reasonEl = document.getElementById('relReason');
      if (reasonEl) reasonEl.value = btn.getAttribute('data-rel-preset') || '';
      const isRain = btn.getAttribute('data-rel-rain') === '1';
      const warnChk = document.getElementById('relMarkOriginWarn');
      if (isRain && warnChk && !warnChk.disabled) {
        warnChk.checked = true;
      }
    });
  });
  ['relMode', 'relFromVenue', 'relToVenue', 'relDay', 'relTime', 'relStatusScope'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => {
      if (id === 'relMode' || id === 'relFromVenue' || id === 'relToVenue') {
        relExcludedMatchIds.clear();
      }
      renderRelocationPreview(window.JIPDB.getState());
    });
  });
  const relSelectAllEl = document.getElementById('relSelectAllChk');
  if (relSelectAllEl) {
    relSelectAllEl.addEventListener('change', () => {
      const plan = computeRelocationPlan(window.JIPDB.getState());
      if (relSelectAllEl.checked) {
        (plan.items || []).forEach((it) => relExcludedMatchIds.delete(it.match.id));
      } else {
        (plan.items || []).forEach((it) => relExcludedMatchIds.add(it.match.id));
      }
      renderRelocationPreview(window.JIPDB.getState());
    });
  }
  document.querySelectorAll('input[name="relConflictPolicy"]').forEach((r) => {
    r.addEventListener('change', () => renderRelocationPreview(window.JIPDB.getState()));
  });

  ['arbSearch', 'arbFilterDay', 'arbFilterVenue'].forEach((id) => {
    document.getElementById(id).addEventListener('input', render);
    document.getElementById(id).addEventListener('change', render);
  });
  document.getElementById('arbFilterStatus').addEventListener('change', () => {
    const stEl = document.getElementById('arbFilterStatus');
    const refEl = document.getElementById('arbFilterRef');
    if (stEl.value === 'unassigned') {
      refEl.value = '__none__';
    } else if (refEl.value === '__none__') {
      refEl.value = 'all';
    }
    render();
  });
  document.getElementById('arbFilterRef').addEventListener('change', () => {
    const stEl = document.getElementById('arbFilterStatus');
    const refEl = document.getElementById('arbFilterRef');
    if (refEl.value === '__none__') {
      stEl.value = 'unassigned';
    } else if (stEl.value === 'unassigned') {
      stEl.value = 'open';
    }
    render();
  });
  const btnArbClear = document.getElementById('btnArbClearFilters');
  if (btnArbClear) {
    btnArbClear.addEventListener('click', () => {
      document.getElementById('arbSearch').value = '';
      document.getElementById('arbFilterDay').value = 'all';
      document.getElementById('arbFilterVenue').value = 'all';
      document.getElementById('arbFilterRef').value = 'all';
      document.getElementById('arbFilterStatus').value = 'open';
      render();
    });
  }
  document.getElementById('sportSearch').addEventListener('input', render);
  document.getElementById('sportTypeFilter').addEventListener('change', render);
  document.getElementById('compSportFilter').addEventListener('change', render);

  window.JIPDB.subscribe(() => render());
  render();

  // Se veio do Calendário (?match=JIP-XXX#grade) ou do Painel (?match=JIP-XXX#wo)
  const urlMatchId = new URLSearchParams(window.location.search).get('match');
  if (urlMatchId) {
    if (window.location.hash === '#wo') {
      setActiveTab('wo', false);
      const woSearch = document.getElementById('svWoSearch');
      if (woSearch) {
        woSearch.value = urlMatchId;
        renderWoPanel(window.JIPDB.getState());
      }
    } else {
      setActiveTab('grade', false);
      openSvMatchModal(urlMatchId);
    }
  }
})();

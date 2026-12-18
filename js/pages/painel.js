/**
 * Tela 7: Painel do Árbitro / Súmula Digital Touch-First (painel.html)
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'painel.html', requiredPerm: 'view_painel' });
  if (!boot.allowed) return;

  const { escapeHtml, toast, can, canManageAllMatches, isMatchAssignedToUser } = window.JIPAuth;
  const {
    VENUES, MODALIDADES, getModalityConfig, getAthleteSuspensionStatus, validatePreGameLineup,
    syncBracketKnockout, formatClock, getTeamProfile, formatTeamLabel, renderTeamInlineHtml,
    getPenaltyConfig, evaluatePenaltyShootout
  } = window.JIPRules;

  // Lightbox para o árbitro ampliar a camisa da equipe com 1 toque
  function openJerseyLightbox(className) {
    const state = window.JIPDB.getState();
    const p = getTeamProfile(state, className);
    if (!p) return;
    document.getElementById('jerseyLightboxTitle').textContent = formatTeamLabel(state, className);
    const img = document.getElementById('jerseyLightboxImg');
    img.src = p.jerseyImage;
    img.style.borderColor = p.primaryColor;
    document.getElementById('jerseyLightboxMeta').textContent = p.isCustomPhoto
      ? ' Foto oficial da camisa cadastrada pela coordenação'
      : ` Uniforme ilustrado (${p.code || className})`;
    document.getElementById('jerseyLightbox').classList.add('open');
  }
  const lbEl = document.getElementById('jerseyLightbox');
  if (lbEl) {
    document.getElementById('closeJerseyLightbox').addEventListener('click', () => lbEl.classList.remove('open'));
    lbEl.addEventListener('click', (e) => {
      if (e.target === lbEl) lbEl.classList.remove('open');
    });
  }

  const selVenue = document.getElementById('pVenue');
  const selMod = document.getElementById('pModality');
  const selMatch = document.getElementById('pMatchSelect');

  function refreshCatalogSelects() {
    const prevV = selVenue.value || 'all';
    const prevM = selMod.value || 'all';
    selVenue.innerHTML = '<option value="all">Todas as Arenas</option>' + VENUES.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
    selMod.innerHTML = '<option value="all">Todas as Modalidades</option>' + MODALIDADES.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');
    selVenue.value = (prevV === 'all' || VENUES.includes(prevV)) ? prevV : 'all';
    selMod.value = (prevM === 'all' || MODALIDADES.some((m) => m.id === prevM)) ? prevM : 'all';
  }
  refreshCatalogSelects();

  let activeMatchId = new URLSearchParams(window.location.search).get('match') || null;
  let tickTimer = null;
  let activeSubTab = 'checklist'; // 'checklist' | 'scoreboard' | 'close'
  let halfAlertFired = false;
  let autoAskScorer = true;
  try {
    const savedAuto = localStorage.getItem('jip2027_auto_ask_scorer');
    if (savedAuto === '0') autoAskScorer = false;
  } catch (_) {}

  function resolveDefaultSubTab(m) {
    if (!m) return 'checklist';
    if (m.status === 'agendada' || (m.status !== 'finalizada' && !m.checklistDone)) {
      return 'checklist';
    }
    return 'scoreboard';
  }

  function findNextMatchForArena(state, currentMatch) {
    if (!state || !currentMatch) return null;
    const sess = window.JIPAuth.getSession();
    const restricted = !canManageAllMatches(sess);
    const curKey = `${currentMatch.day || ''} ${currentMatch.time || ''}`;

    const candidates = (state.matches || []).filter((x) => {
      if (!x || x.id === currentMatch.id) return false;
      if (x.status === 'finalizada') return false;
      if (!x.teamA || String(x.teamA).startsWith('A definir') || String(x.teamA).startsWith('Vencedor')) return false;
      if (restricted && !isMatchAssignedToUser(x, sess)) return false;
      return true;
    });
    if (!candidates.length) return null;

    const sortBySchedule = (a, b) => {
      const ka = `${a.day || ''} ${a.time || ''} ${a.id || ''}`;
      const kb = `${b.day || ''} ${b.time || ''} ${b.id || ''}`;
      return ka.localeCompare(kb);
    };

    const sameVenue = candidates.filter((x) => x.venue === currentMatch.venue).sort(sortBySchedule);
    if (sameVenue.length) {
      const after = sameVenue.find((x) => `${x.day || ''} ${x.time || ''}` >= curKey);
      return { match: after || sameVenue[0], sameVenue: true };
    }
    const otherSorted = [...candidates].sort(sortBySchedule);
    const afterOther = otherSorted.find((x) => `${x.day || ''} ${x.time || ''}` >= curKey);
    return { match: afterOther || otherSorted[0], sameVenue: false };
  }

  function openMatchInPanel(targetMatch) {
    if (!targetMatch) return;
    if (selMod && selMod.value !== 'all' && selMod.value !== targetMatch.modality) {
      selMod.value = 'all';
    }
    if (selVenue && selVenue.value !== 'all' && selVenue.value !== targetMatch.venue) {
      selVenue.value = targetMatch.venue;
    }
    activeMatchId = targetMatch.id;
    populateMatchDropdown();
    if (selMatch) selMatch.value = targetMatch.id;
    const telaoBtn = document.getElementById('btnOpenTelao');
    if (telaoBtn) telaoBtn.href = `telao.html?match=${encodeURIComponent(targetMatch.id)}`;
    halfAlertFired = false;
    activeSubTab = resolveDefaultSubTab(targetMatch);
    renderWorkspace();
    toast(` Próximo jogo aberto: ${targetMatch.id} (${targetMatch.modality}: ${targetMatch.teamA} × ${targetMatch.teamB})`, 'info');
  }

  // Modal de Confirmação de Encerramento com Resumo Completo do Jogo
  const finalizeConfirmModal = document.getElementById('refFinalizeConfirmModal');
  let pendingFinalizeConfirmFn = null;
  function closeFinalizeConfirm() {
    if (finalizeConfirmModal) finalizeConfirmModal.classList.remove('open');
    pendingFinalizeConfirmFn = null;
  }
  if (finalizeConfirmModal) {
    document.getElementById('closeFinalizeConfirmModal').addEventListener('click', closeFinalizeConfirm);
    document.getElementById('btnCancelFinalizeModal').addEventListener('click', closeFinalizeConfirm);
    finalizeConfirmModal.addEventListener('click', (e) => {
      if (e.target === finalizeConfirmModal) closeFinalizeConfirm();
    });
    document.getElementById('btnConfirmFinalizeModal').addEventListener('click', async () => {
      if (typeof pendingFinalizeConfirmFn === 'function') {
        const fn = pendingFinalizeConfirmFn;
        closeFinalizeConfirm();
        await fn();
      }
    });
  }

  // Modal Touch-First para seleção automática do autor do gol/ponto ou atleta do cartão
  const refPickerModal = document.getElementById('refQuickPickerModal');
  function closeQuickPicker() {
    if (refPickerModal) refPickerModal.classList.remove('open');
  }
  if (refPickerModal) {
    document.getElementById('closeRefPickerModal').addEventListener('click', closeQuickPicker);
    refPickerModal.addEventListener('click', (e) => {
      if (e.target === refPickerModal) closeQuickPicker();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && refPickerModal.classList.contains('open')) closeQuickPicker();
      if (e.key === 'Escape' && finalizeConfirmModal && finalizeConfirmModal.classList.contains('open')) closeFinalizeConfirm();
    });
  }

  function getTeamMatchAthletes(m, state, teamName) {
    const presentIds = teamName === m.teamA ? (m.presentA || []) : (m.presentB || []);
    const enrolled = (state.athletes || []).filter((a) => a.className === teamName && isEligibleForMatchModality(a, m));
    const list = presentIds.length ? enrolled.filter((a) => presentIds.includes(a.id)) : enrolled;
    return list.sort((a, b) => Number(a.number) - Number(b.number));
  }

  function resolveAutoIndividualAthlete(m, state, teamName) {
    const list = getTeamMatchAthletes(m, state, teamName);
    if (list.length === 1) return list[0];
    return null;
  }

  function getCurrentPeriodDuration(m, cfg) {
    if (m.modality === 'Voleibol' && m.currentPeriod === 3) {
      return cfg.tieBreakSeconds || 300;
    }
    if (m.currentPeriod > cfg.periods && cfg.overtimeSeconds) {
      return cfg.overtimeSeconds;
    }
    return cfg.periodSeconds || 600;
  }

  async function recordScoreEvent(m, state, cfg, { side, pts, evType, ath = null }) {
    const isVolley = m.modality === 'Voleibol';
    const isSetBased = isVolley || m.modality === 'Tênis de Mesa' || Boolean(cfg.isSetBased);
    if (m.status === 'agendada') m.status = 'ao_vivo';

    m.periodScores = m.periodScores || [{ period: 1, scoreA: 0, scoreB: 0 }];
    let curP = m.periodScores.find((p) => p.period === m.currentPeriod);
    if (!curP) {
      curP = { period: m.currentPeriod, scoreA: 0, scoreB: 0 };
      m.periodScores.push(curP);
    }

    if (side === 'A') {
      curP.scoreA = Math.max(0, curP.scoreA + pts);
      if (!isSetBased) m.scoreA = Math.max(0, m.scoreA + pts);
    } else {
      curP.scoreB = Math.max(0, curP.scoreB + pts);
      if (!isSetBased) m.scoreB = Math.max(0, m.scoreB + pts);
    }

    const teamName = side === 'A' ? m.teamA : m.teamB;

    if (pts > 0) {
      const periodDur = getCurrentPeriodDuration(m, cfg);
      m.events = m.events || [];
      m.events.push({
        id: 'ev_' + Date.now(),
        minute: formatClock(Math.max(0, periodDur - m.clockSeconds)),
        period: m.currentPeriod,
        team: teamName,
        athleteId: ath ? ath.id : null,
        athleteName: ath ? `#${ath.number} ${ath.fullName}` : `Equipe ${teamName}`,
        type: evType,
        points: pts,
        note: `${m.currentPeriod}º ${isSetBased ? 'Set' : 'Tempo'}`
      });

      if (evType === 'gol' || evType === 'cesta_3') window.JIPAudio.goal();
      else window.JIPAudio.point();

      const popTitle = evType === 'gol' ? 'GOOOOL!' : evType.startsWith('cesta') ? `CESTA +${pts}!` : evType === 'queimado' ? 'QUEIMADO!' : `PONTO ${teamName}!`;
      await window.JIPDB.saveState('SCORE_EVENT');
      await syncToTelao(m, {
        kind: 'goal',
        sound: (evType === 'gol' || evType === 'cesta_3') ? 'goal' : 'point',
        title: popTitle,
        subtitle: `${teamName}${ath ? ` — #${ath.number} ${ath.backName}` : ''}`
      });
      toast(`${popTitle} ${teamName}${ath ? ` (#${ath.number} ${ath.backName || ath.fullName})` : ''}`, 'success');
    } else {
      // Correção (-1): remove ou ajusta o último evento de gol/ponto daquela equipe para evitar "gols fantasmas" no Score/Súmula
      let removedLabel = '';
      if (pts < 0 && Array.isArray(m.events) && m.events.length) {
        for (let i = m.events.length - 1; i >= 0; i--) {
          const ev = m.events[i];
          if (
            ev &&
            ev.team === teamName &&
            !String(ev.type || '').startsWith('cartao_') &&
            ev.type !== 'acrescimo' &&
            ev.type !== 'penalti_gol' &&
            ev.type !== 'penalti_perdido' &&
            Number(ev.points || 0) > 0
          ) {
            const evPts = Number(ev.points || 0);
            if (evPts <= Math.abs(pts)) {
              removedLabel = ev.athleteName ? ` (estornado de ${ev.athleteName})` : '';
              m.events.splice(i, 1);
            } else {
              ev.points = evPts - Math.abs(pts);
              if (ev.type === 'cesta_3' && ev.points === 2) ev.type = 'cesta_2';
              else if ((ev.type === 'cesta_3' || ev.type === 'cesta_2') && ev.points === 1) ev.type = 'cesta_1';
              removedLabel = ev.athleteName ? ` (ajustado em ${ev.athleteName})` : '';
            }
            break;
          }
        }
      }
      await window.JIPDB.saveState('SCORE_CORRECTION');
      await syncToTelao(m, null);
      toast(`Correção (-1) aplicada para ${teamName}${removedLabel}.`, 'info');
    }

    renderScoreboard(m, state, cfg);
  }

  async function applyCardEvent(m, state, cfg, { cardType, team, ath, note = '', rerenderTab = 'current' }) {
    if (!ath) return toast('Selecione o atleta.', 'warn');
    if (m.status === 'agendada') m.status = 'ao_vivo';

    const isVolley = m.modality === 'Voleibol';
    const minute = formatClock(Math.max(0, getCurrentPeriodDuration(m, cfg) - m.clockSeconds));
    const defaultNotes = {
      cartao_amarelo: isVolley ? 'Penalidade 1 — +1 ponto e saque ao adversário (Art. 41º)' : 'Infração disciplinar',
      cartao_vermelho: isVolley ? 'Penalidade 2 — Expulso pelo resto do set (Art. 42º)' : 'Expulsão da partida (1 jogo de suspensão)',
      cartao_av_juntos: 'Expulsão — Desqualificado da partida sem suspensão extra (Art. 43º)',
      cartao_av_separados: 'Desqualificação — Partida + 1 jogo de suspensão (Art. 44º)',
      cartao_azul: 'Exclusão 2 minutos (Art. 73º)'
    };

    m.events = m.events || [];
    m.events.push({
      id: 'card_' + Date.now(),
      minute,
      period: m.currentPeriod,
      team,
      athleteId: ath.id,
      athleteName: `#${ath.number} ${ath.fullName}`,
      type: cardType,
      points: 0,
      note: (note || '').trim() || defaultNotes[cardType] || 'Infração disciplinar'
    });

    let popup = null;
    if (cardType === 'cartao_amarelo') {
      window.JIPAudio.yellowCard();
      if (isVolley) {
        m.periodScores = m.periodScores || [{ period: 1, scoreA: 0, scoreB: 0 }];
        let curP = m.periodScores.find((p) => p.period === m.currentPeriod);
        if (!curP) {
          curP = { period: m.currentPeriod, scoreA: 0, scoreB: 0 };
          m.periodScores.push(curP);
        }
        const oppTeam = team === m.teamA ? m.teamB : m.teamA;
        if (team === m.teamA) curP.scoreB++;
        else curP.scoreA++;
        popup = { kind: 'yellow', sound: 'yellowCard', title: ' AMARELO (+1 PT ADV.)', subtitle: `${team} — Ponto e saque para ${oppTeam}` };
        toast(` Amarelo (Art. 41º): +1 ponto somado automaticamente para ${oppTeam}!`, 'warn');
      } else {
        // Verifica acúmulo imediato de 2 Cartões Amarelos (Arts. 58º, 72º, 85º)
        let prevYellows = 0;
        (state.matches || []).forEach((xm) => {
          if (xm.status !== 'finalizada' || xm.modality === 'Voleibol') return;
          (xm.events || []).forEach((ev) => {
            if (ev.athleteId === ath.id && ev.type === 'cartao_amarelo') prevYellows++;
          });
        });
        const matchYellows = (m.events || []).filter((ev) => ev.athleteId === ath.id && ev.type === 'cartao_amarelo').length;
        const totalYellows = prevYellows + matchYellows;
        popup = { kind: 'yellow', sound: 'yellowCard', title: ' CARTÃO AMARELO', subtitle: `${team} — #${ath.number} ${ath.backName}` };
        if (totalYellows >= 2 && totalYellows % 2 === 0) {
          toast(` 2º Amarelo atingido por #${ath.number} ${ath.fullName}! Suspensão automática de 1 jogo na próxima partida (Arts. 58º/72º/85º).`, 'error');
        } else {
          toast(` Amarelo aplicado para #${ath.number} ${ath.fullName}.`, 'warn');
        }
      }
    } else if (cardType === 'cartao_vermelho') {
      window.JIPAudio.redCard();
      if (isVolley) {
        popup = { kind: 'red', sound: 'redCard', title: ' VERMELHO (SET)', subtitle: `${team} — #${ath.number} ${ath.backName} (Fora do set)` };
        toast(` Vermelho no Vôlei (Art. 42º): ${ath.fullName} excluído do set atual. Atenção: se a equipe ficar com menos de 5 atletas, acione a Sala de Vidro para W.O.`, 'warn');
      } else {
        if (cfg.redCardRecoverySeconds) {
          m.redCardTimers = m.redCardTimers || [];
          m.redCardTimers.push({
            id: 'red_' + Date.now(),
            team,
            athleteId: ath.id,
            athleteName: `#${ath.number} ${ath.fullName}`,
            remaining: cfg.redCardRecoverySeconds,
            allowGoalRelease: Boolean(cfg.redCardRecoveryOnGoal)
          });
        }
        popup = { kind: 'red', sound: 'redCard', title: ' CARTÃO VERMELHO', subtitle: `${team} — #${ath.number} ${ath.backName} (Expulso)` };
        toast(` Vermelho aplicado! ${ath.fullName} cumprirá 1 jogo de suspensão${cfg.redCardRecoverySeconds ? ' e cronômetro de recomposição (3:00) iniciado' : ''}.`, 'error');
      }
    } else if (cardType === 'cartao_av_juntos') {
      window.JIPAudio.redCard();
      popup = { kind: 'red', sound: 'redCard', title: ' A+V JUNTOS (ART. 43º)', subtitle: `${team} — #${ath.number} ${ath.backName} (Fora da partida)` };
      toast(` A+V Juntos (Art. 43º): ${ath.fullName} desqualificado da partida.`, 'warn');
    } else if (cardType === 'cartao_av_separados') {
      window.JIPAudio.redCard();
      popup = { kind: 'red', sound: 'redCard', title: '| A+V SEPARADOS (ART. 44º)', subtitle: `${team} — #${ath.number} ${ath.backName} (+1 Jogo Susp.)` };
      toast(`| A+V Separados (Art. 44º): ${ath.fullName} desqualificado + 1 jogo de suspensão!`, 'error');
    } else if (cardType === 'cartao_azul') {
      window.JIPAudio.blueCard();
      m.blueCardTimers = m.blueCardTimers || [];
      m.blueCardTimers.push({
        id: 'blue_' + Date.now(),
        team,
        athleteId: ath.id,
        athleteName: `#${ath.number} ${ath.fullName}`,
        remaining: 120
      });
      popup = { kind: 'blue', sound: 'blueCard', title: ' CARTÃO AZUL — 2:00 MIN', subtitle: `${team} — #${ath.number} ${ath.backName}` };
      toast(` Cartão Azul aplicado! Cronômetro regressivo de 2:00 iniciado para ${ath.fullName}.`, 'info');
    }

    await window.JIPDB.saveState('APPLY_CARD');
    await syncToTelao(m, popup);
    renderScoreboard(m, state, cfg);
  }

  function openQuickAthletePicker(opts) {
    if (!refPickerModal) return;
    const { mode, m, state, cfg, side, team, pts, evType, btnLabel, cardType, initialNote = '', rerenderTab = 'current' } = opts;
    const athletes = getTeamMatchAthletes(m, state, team);
    const teamDisplay = formatTeamLabel(state, team);

    const header = document.getElementById('refPickerHeader');
    const titleEl = document.getElementById('refPickerTitle');
    const subEl = document.getElementById('refPickerSub');
    const bodyEl = document.getElementById('refPickerBody');

    header.classList.remove('is-goal', 'is-yellow', 'is-blue', 'is-red');
    if (mode === 'score') {
      header.classList.add('is-goal');
      const actionTxt = evType === 'gol' ? 'GOL' : evType.startsWith('cesta') ? `CESTA (${btnLabel || `+${pts}`})` : evType === 'queimado' ? 'QUEIMOU ADV.' : `PONTO (${btnLabel || `+${pts}`})`;
      titleEl.textContent = ` Quem marcou? ${actionTxt}`;
      subEl.textContent = `${teamDisplay} • Toque no número/nome do atleta para confirmar`;
    } else {
      const cardMeta = {
        cartao_amarelo: { cls: 'is-yellow', title: m.modality === 'Voleibol' ? ' Cartão Amarelo (+1 pt adv.)' : ' Cartão Amarelo' },
        cartao_azul: { cls: 'is-blue', title: ' Cartão Azul — Exclusão 2:00 min' },
        cartao_vermelho: { cls: 'is-red', title: m.modality === 'Voleibol' ? ' Cartão Vermelho (Fora do Set)' : ' Cartão Vermelho (Expulsão)' },
        cartao_av_juntos: { cls: 'is-red', title: ' A+V Juntos (Desq. Partida — Art. 43º)' },
        cartao_av_separados: { cls: 'is-red', title: '| A+V Separados (+1 Jogo Susp. — Art. 44º)' }
      }[cardType] || { cls: 'is-yellow', title: 'Aplicar Cartão' };
      header.classList.add(cardMeta.cls);
      titleEl.textContent = `${cardMeta.title} — Selecione o Atleta`;
      subEl.textContent = `${teamDisplay} • Toque no atleta para aplicar imediatamente`;
    }

    const femList = athletes.filter((a) => a.gender === 'Feminino');
    const mascList = athletes.filter((a) => a.gender === 'Masculino');
    const isMixedCollective = cfg.type === 'Coletiva' && cfg.periods >= 2 && m.modality !== 'Queimada';
    let genderFilter = 'all';
    if ((mode === 'score' || mode === 'card') && isMixedCollective) {
      if (m.currentPeriod === 1 && femList.length) genderFilter = 'Feminino';
      else if (m.currentPeriod === 2 && mascList.length) genderFilter = 'Masculino';
    }
    let searchTxt = '';
    let noteVal = initialNote || '';

    const reasonPresets = mode === 'card'
      ? (m.modality === 'Voleibol'
        ? ['Reclamação com arbitragem', 'Conduta antidesportiva', 'Atraso de jogo', 'Desrespeito ao adversário']
        : ['Falta tática', 'Falta antidesportiva', 'Reclamação com arbitragem', 'Conduta antidesportiva'])
      : [];

    const renderPickerBody = () => {
      const filtered = athletes.filter((a) => {
        if (genderFilter !== 'all' && a.gender !== genderFilter) return false;
        if (searchTxt) {
          const hay = `${a.number} ${a.fullName} ${a.backName || ''}`.toLowerCase();
          if (!hay.includes(searchTxt)) return false;
        }
        return true;
      });

      bodyEl.innerHTML = `
        ${mode === 'score' ? `
          <button type="button" class="btn btn-outline" id="btnPickTeamOnly" style="width:100%;justify-content:center;border-style:dashed;font-weight:800;">
             Registrar sem identificar atleta (Crédito para Equipe ${escapeHtml(team)})
          </button>
        ` : `
          <div style="display:flex;flex-direction:column;gap:0.45rem;">
            <div class="ref-reason-chips">
              ${reasonPresets.map((r) => `<button type="button" class="ref-reason-chip ${noteVal === r ? 'active' : ''}" data-reason-chip="${escapeHtml(r)}">${escapeHtml(r)}</button>`).join('')}
            </div>
            <input id="pickerCardNote" class="input" value="${escapeHtml(noteVal)}" placeholder="Motivo / observação opcional (deixe vazio para texto padrão do regulamento)" style="min-height:38px;font-size:0.84rem;">
          </div>
        `}

        <div class="ref-picker-filters">
          <div class="flex-row" style="gap:0.35rem;">
            <button type="button" class="ref-picker-pill ${genderFilter === 'all' ? 'active' : ''}" data-picker-gender="all">Todos (${athletes.length})</button>
            ${femList.length ? `<button type="button" class="ref-picker-pill ${genderFilter === 'Feminino' ? 'active' : ''}" data-picker-gender="Feminino">Feminino (${femList.length})</button>` : ''}
            ${mascList.length ? `<button type="button" class="ref-picker-pill ${genderFilter === 'Masculino' ? 'active' : ''}" data-picker-gender="Masculino">Masculino (${mascList.length})</button>` : ''}
          </div>
          <input id="pickerSearch" class="input" type="search" value="${escapeHtml(searchTxt)}" placeholder="Buscar nº ou nome..." style="width:175px;min-height:34px;font-size:0.8rem;">
        </div>

        ${filtered.length ? `
          <div class="ref-player-grid">
            ${filtered.map((a) => `
              <button type="button" class="ref-player-btn ${a.gender === 'Feminino' ? 'fem' : 'masc'}" data-pick-ath="${escapeHtml(a.id)}">
                <span class="ref-player-num">#${escapeHtml(a.number)}</span>
                <div>
                  <div class="ref-player-name">${escapeHtml(a.fullName)}</div>
                  <div class="ref-player-sub">${a.gender === 'Feminino' ? 'Fem.' : 'Masc.'}${a.backName ? ` • ${escapeHtml(a.backName)}` : ''}</div>
                </div>
              </button>
            `).join('')}
          </div>
        ` : '<div class="alert alert-info" style="margin:0;">Nenhum atleta encontrado com este filtro. Toque em <strong>Todos</strong> acima.</div>'}
      `;

      const teamOnlyBtn = document.getElementById('btnPickTeamOnly');
      if (teamOnlyBtn) {
        teamOnlyBtn.addEventListener('click', async () => {
          closeQuickPicker();
          await recordScoreEvent(m, state, cfg, { side, pts, evType, ath: null });
        });
      }

      const noteInp = document.getElementById('pickerCardNote');
      if (noteInp) {
        noteInp.addEventListener('input', (e) => { noteVal = e.target.value; });
      }
      bodyEl.querySelectorAll('[data-reason-chip]').forEach((chip) => {
        chip.addEventListener('click', () => {
          noteVal = chip.getAttribute('data-reason-chip');
          const inp = document.getElementById('pickerCardNote');
          if (inp) inp.value = noteVal;
          bodyEl.querySelectorAll('[data-reason-chip]').forEach((c) => c.classList.toggle('active', c === chip));
        });
      });

      bodyEl.querySelectorAll('[data-picker-gender]').forEach((btn) => {
        btn.addEventListener('click', () => {
          genderFilter = btn.getAttribute('data-picker-gender');
          renderPickerBody();
        });
      });

      const searchInp = document.getElementById('pickerSearch');
      if (searchInp) {
        searchInp.addEventListener('input', (e) => {
          searchTxt = e.target.value.trim().toLowerCase();
          renderPickerBody();
          const newInp = document.getElementById('pickerSearch');
          if (newInp) {
            newInp.focus();
            newInp.setSelectionRange(newInp.value.length, newInp.value.length);
          }
        });
      }

      bodyEl.querySelectorAll('[data-pick-ath]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const athId = btn.getAttribute('data-pick-ath');
          const ath = athletes.find((x) => x.id === athId);
          closeQuickPicker();
          if (mode === 'score') {
            await recordScoreEvent(m, state, cfg, { side, pts, evType, ath: ath || null });
          } else {
            await applyCardEvent(m, state, cfg, { cardType, team, ath, note: noteVal, rerenderTab });
          }
        });
      });
    };

    renderPickerBody();
    refPickerModal.classList.add('open');
  }

  // Canvas signature state
  const sigPads = {};

  function getMatch() {
    const state = window.JIPDB.getState();
    const sess = window.JIPAuth.getSession();
    const restricted = !canManageAllMatches(sess);
    const found = (state.matches || []).find((m) => m.id === activeMatchId) || null;
    if (found && restricted && !isMatchAssignedToUser(found, sess)) {
      return null;
    }
    return found;
  }

  function populateMatchDropdown() {
    const state = window.JIPDB.getState();
    const sess = window.JIPAuth.getSession();
    const restricted = !canManageAllMatches(sess);
    const fv = selVenue.value;
    const fm = selMod.value;

    const scopeBanner = document.getElementById('refScopeBanner');
    const venueWrap = document.getElementById('pVenueWrap');
    const modWrap = document.getElementById('pModWrap');
    if (venueWrap) venueWrap.style.display = restricted ? 'none' : '';
    if (modWrap) modWrap.style.display = restricted ? 'none' : '';
    if (restricted) {
      selVenue.value = 'all';
      selMod.value = 'all';
    }
    if (scopeBanner) {
      if (restricted && sess) {
        const myTotal = (state.matches || []).filter((m) => !m.teamA.startsWith('A definir') && isMatchAssignedToUser(m, sess)).length;
        scopeBanner.style.display = 'block';
        scopeBanner.innerHTML = `${window.JIPIcons?JIPIcons.svg('lock',15):''} <strong>Escala Exclusiva:</strong> exibindo apenas suas <strong>${myTotal}</strong> partida(s) designadas (<strong>${escapeHtml(sess.name)}</strong>).`;
      } else {
        scopeBanner.style.display = 'none';
      }
    }

    const list = (state.matches || []).filter((m) => {
      if (fv !== 'all' && m.venue !== fv) return false;
      if (fm !== 'all' && m.modality !== fm) return false;
      if (restricted && !isMatchAssignedToUser(m, sess)) return false;
      return !m.teamA.startsWith('A definir');
    }).sort((a, b) => {
      const ord = { ao_vivo: 0, agendada: 1, finalizada: 2 };
      return (ord[a.status] ?? 9) - (ord[b.status] ?? 9);
    });

    if (!list.length) {
      selMatch.innerHTML = restricted
        ? '<option value="">Nenhuma partida convocada para sua conta</option>'
        : '<option value="">Nenhuma partida encontrada para os filtros</option>';
      activeMatchId = null;
      return;
    }

    selMatch.innerHTML = list.map((m) => {
      const tag = m.status === 'ao_vivo' ? ' AO VIVO' : m.status === 'finalizada' ? ' FIM' : ' AGENDADA';
      const lblA = formatTeamLabel(state, m.teamA, { short: true });
      const lblB = formatTeamLabel(state, m.teamB, { short: true });
      return `<option value="${escapeHtml(m.id)}">[${tag}] ${escapeHtml(m.id)} • ${escapeHtml(m.modality)}: ${escapeHtml(lblA)} × ${escapeHtml(lblB)} (${escapeHtml(m.venue)})</option>`;
    }).join('');

    if (!activeMatchId || !list.some((m) => m.id === activeMatchId)) {
      if (activeMatchId && restricted) {
        toast('Esta partida não está convocada para o seu usuário. Exibindo suas partidas designadas.', 'warn');
      }
      activeMatchId = list[0] ? list[0].id : null;
    }
    if (activeMatchId) {
      selMatch.value = activeMatchId;
      document.getElementById('btnOpenTelao').href = `telao.html?match=${encodeURIComponent(activeMatchId)}`;
    }
  }

  function buildLivePayload(m) {
    const stopMap = m.stoppageByPeriod || {};
    const curStopSec = Number(stopMap[m.currentPeriod] || 0);
    return {
      matchId: m.id,
      venue: m.venue,
      modality: m.modality,
      phase: m.phase,
      teamA: m.teamA,
      teamB: m.teamB,
      scoreA: m.scoreA,
      scoreB: m.scoreB,
      period: m.currentPeriod,
      clockSeconds: m.clockSeconds,
      clockRunning: m.clockRunning,
      clockSyncedAt: Date.now(),
      stoppageSeconds: curStopSec,
      stoppageByPeriod: stopMap,
      penalties: m.penalties || null,
      periodScores: m.periodScores || [],
      blueCardTimers: (m.blueCardTimers || []).filter((t) => t.remaining > 0).map((t) => ({ ...t })),
      redCardTimers: (m.redCardTimers || []).filter((t) => t.remaining > 0).map((t) => ({ ...t })),
      events: (m.events || []).slice(-6)
    };
  }

  async function syncToTelao(m, popupEvent = null, opts = {}) {
    await window.JIPDB.publishLiveState(buildLivePayload(m), popupEvent, opts);
  }

  let lastTickEpochMs = Date.now();
  let lastHeartbeatSyncMs = 0;

  function ensureTicker() {
    if (tickTimer) return;
    lastTickEpochMs = Date.now();
    tickTimer = setInterval(async () => {
      const now = Date.now();
      const elapsedSec = Math.floor((now - lastTickEpochMs) / 1000);
      if (elapsedSec < 1) return;
      lastTickEpochMs += elapsedSec * 1000;

      const m = getMatch();
      if (!m) return;
      let changed = false;
      let criticalSync = false;

      if (m.clockRunning && m.clockSeconds > 0) {
        const prevSec = m.clockSeconds;
        m.clockSeconds = Math.max(0, m.clockSeconds - elapsedSec);
        changed = true;
        const cfg = getModalityConfig(m.modality);
        const periodDur = (m.modality === 'Voleibol' && m.currentPeriod === 3)
          ? (cfg.tieBreakSeconds || 300)
          : cfg.periodSeconds;
        const half = Math.floor(periodDur / 2);
        if (cfg.type === 'Coletiva' && m.currentPeriod <= cfg.periods && prevSec > half && m.clockSeconds <= half && !halfAlertFired) {
          halfAlertFired = true;
          window.JIPAudio.whistle();
          toast(' METADE DO TEMPO (Art. 11º): Realizar troca obrigatória dos reservas!', 'warn');
        }
        if (m.clockSeconds === 0) {
          m.clockRunning = false;
          criticalSync = true;
          window.JIPAudio.buzzer();
          toast(` Fim do ${m.currentPeriod}º Tempo/Set!`, 'warn');
        }
      }

      // Contagem regressiva dos Cartões Azuis (Handebol 2:00)
      if (m.blueCardTimers && m.blueCardTimers.length) {
        m.blueCardTimers.forEach((bt) => {
          if (bt.remaining > 0) {
            bt.remaining = Math.max(0, bt.remaining - elapsedSec);
            changed = true;
            if (bt.remaining === 0) {
              criticalSync = true;
              window.JIPAudio.whistle();
              toast(` Exclusão de 2 min encerrada: ${bt.athleteName} pode retornar à quadra!`, 'success');
            }
          }
        });
        m.blueCardTimers = m.blueCardTimers.filter((bt) => bt.remaining > 0);
      }

      // Contagem regressiva de Recomposição após Cartão Vermelho (3:00 — Arts. 59º, 73º, 86º)
      if (m.redCardTimers && m.redCardTimers.length) {
        m.redCardTimers.forEach((rt) => {
          if (rt.remaining > 0) {
            rt.remaining = Math.max(0, rt.remaining - elapsedSec);
            changed = true;
            if (rt.remaining === 0) {
              criticalSync = true;
              window.JIPAudio.whistle();
              toast(` Tempo de recomposição (3 min) encerrado: equipe ${rt.team} pode recompor em quadra!`, 'success');
            }
          }
        });
        m.redCardTimers = m.redCardTimers.filter((rt) => rt.remaining > 0);
      }

      if (changed) {
        const clkEl = document.getElementById('refClockDigits');
        if (clkEl) clkEl.textContent = formatClock(m.clockSeconds);
        renderBlueTimersDom(m);
        if (criticalSync) {
          lastHeartbeatSyncMs = now;
          await window.JIPDB.saveState('CLOCK_MILESTONE');
          syncToTelao(m, null);
        } else if (now - lastHeartbeatSyncMs >= 5000) {
          // Heartbeat leve a cada 5s: evita saturar IndexedDB/DOM do Telão todo segundo (o Telão conta via Date.now())
          lastHeartbeatSyncMs = now;
          syncToTelao(m, null, { lightTick: true });
        }
      }
    }, 250);
  }

  function renderBlueTimersDom(m) {
    const box = document.getElementById('blueTimersContainer');
    if (!box) return;
    const activeBlue = (m.blueCardTimers || []).filter((t) => t.remaining > 0);
    const activeRed = (m.redCardTimers || []).filter((t) => t.remaining > 0);
    if (!activeBlue.length && !activeRed.length) {
      box.innerHTML = '';
      return;
    }

    const blueHtml = activeBlue.map((bt) => `
      <div class="blue-card-banner">
        <div>${window.JIPIcons?JIPIcons.svg('card_blue',15):''} <strong>CARTÃO AZUL (2 MIN)</strong> — ${escapeHtml(bt.team)} • ${escapeHtml(bt.athleteName)}</div>
        <div class="text-mono" style="font-size:1.35rem;font-weight:900;">${formatClock(bt.remaining)}</div>
      </div>
    `).join('');

    const redHtml = activeRed.map((rt) => `
      <div class="blue-card-banner" style="background:linear-gradient(90deg,#991B1B,#DC2626);border-color:#FCA5A5;">
        <div>
          ${window.JIPIcons?JIPIcons.svg('card_red',15):''} <strong>RECOMPOSIÇÃO VERMELHO (3 MIN)</strong> — ${escapeHtml(rt.team)} (${escapeHtml(rt.athleteName)})
          ${rt.allowGoalRelease ? '<small style="display:block;opacity:0.9;">Arts. 59º/73º: equipe recompõe após 3 min ou 1 gol sofrido</small>' : '<small style="display:block;opacity:0.9;">Art. 86º: equipe recompõe após 3 minutos</small>'}
        </div>
        <div class="flex-row">
          ${rt.allowGoalRelease ? `<button type="button" class="btn btn-xs btn-warning" data-release-red="${escapeHtml(rt.id)}">${window.JIPIcons?JIPIcons.svg('futebol',15):''} Gol Sofrido (Recompor)</button>` : ''}
          <div class="text-mono" style="font-size:1.35rem;font-weight:900;">${formatClock(rt.remaining)}</div>
        </div>
      </div>
    `).join('');

    box.innerHTML = blueHtml + redHtml;

    box.querySelectorAll('[data-release-red]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rid = btn.getAttribute('data-release-red');
        const target = (m.redCardTimers || []).find((x) => x.id === rid);
        m.redCardTimers = (m.redCardTimers || []).filter((x) => x.id !== rid);
        await window.JIPDB.saveState('RED_CARD_GOAL_RELEASE');
        toast(`Recomposição antecipada liberada para ${target ? target.team : 'equipe'} (gol sofrido — Arts. 59º/73º).`, 'success');
        renderBlueTimersDom(m);
      });
    });
  }

  function renderWorkspace() {
    const m = getMatch();
    const host = document.getElementById('panelWorkspace');
    if (!m) {
      const sess = window.JIPAuth.getSession();
      const restricted = !canManageAllMatches(sess);
      host.innerHTML = restricted
        ? `<div class="card" style="text-align:center;padding:2rem;">
            <div style="font-size:2.2rem;margin-bottom:0.4rem;">${window.JIPIcons?JIPIcons.svg('megaphone',15):''}</div>
            <h3 style="margin:0 0 0.4rem;color:var(--navy-900);">Nenhuma partida convocada no momento</h3>
            <p class="text-muted" style="margin:0;font-size:0.86rem;">
              Sua conta (<strong>${escapeHtml(sess ? sess.name : '')}</strong>) exibe apenas as partidas designadas pela <strong>Sala de Vidro → Convocar Arbitragem</strong>, evitando marcações em jogos de outras quadras.
            </p>
          </div>`
        : `<div class="alert alert-info">Nenhuma partida disponível com os filtros selecionados.</div>`;
      return;
    }

    const cfg = getModalityConfig(m.modality);
    const state = window.JIPDB.getState();
    const isFinal = m.status === 'finalizada';
    const nextArenaInfo = isFinal ? findNextMatchForArena(state, m) : null;
    const nextArenaMatch = nextArenaInfo ? nextArenaInfo.match : null;

    host.innerHTML = `
      <div class="card card-compact flex-between" style="margin-bottom:0.85rem;padding:0.6rem 0.9rem;background:var(--surface-alt);">
        <div style="font-size:0.86rem;">
          <strong>${escapeHtml(m.id)}</strong> • <strong>${escapeHtml(m.modality)}</strong> (${escapeHtml(m.phase)}) • ${window.JIPIcons?JIPIcons.svg('pin',15):''} ${escapeHtml(m.venue)} • ${window.JIPIcons?JIPIcons.svg('clock',15):''} ${escapeHtml(m.day.slice(5))} ${escapeHtml(m.time)}
        </div>
        <div class="flex-row" style="gap:0.45rem;">
          <a href="regulamento.html?mod=${encodeURIComponent(m.modality)}" target="_blank" class="btn btn-xs btn-outline" title="${escapeHtml(cfg.ruleNote || 'Abrir regulamento oficial')}"> Regras</a>
          <button type="button" class="btn btn-xs btn-cyan" id="btnPushTelao">${window.JIPIcons?JIPIcons.svg('wifi',15):''} Espelhar no Telão</button>
        </div>
      </div>

      ${isFinal ? `
        <div class="alert alert-success flex-between" style="padding:0.6rem 0.9rem;font-size:0.84rem;margin-bottom:0.85rem;flex-wrap:wrap;gap:0.6rem;">
          <span> Súmula encerrada e lacrada. <a href="sumulas.html?match=${encodeURIComponent(m.id)}" style="text-decoration:underline;font-weight:800;">Ver Súmula A4</a></span>
          ${nextArenaMatch ? `
            <button type="button" class="btn btn-sm btn-primary" id="btnOpenNextArenaTop" data-open-next-match="${escapeHtml(nextArenaMatch.id)}">
               ${nextArenaInfo.sameVenue ? 'Próximo Jogo desta Quadra' : 'Próximo Jogo na Escala'}: ${escapeHtml(nextArenaMatch.id)} (${escapeHtml(nextArenaMatch.time)} • ${escapeHtml(nextArenaMatch.teamA)} × ${escapeHtml(nextArenaMatch.teamB)})
            </button>
          ` : ''}
        </div>
      ` : ''}

      <!-- Navegação de Etapas Touch-First -->
      <div class="tabs" id="panelSubTabs" style="margin-bottom:0.9rem;">
        <button type="button" class="tab-btn ${activeSubTab === 'checklist' ? 'active' : ''}" data-sub="checklist">1. Chamada ${m.checklistDone ? '' : ''}</button>
        <button type="button" class="tab-btn ${activeSubTab === 'scoreboard' ? 'active' : ''}" data-sub="scoreboard">${(cfg.hasCards !== undefined ? Boolean(cfg.hasCards) : (cfg.type === 'Coletiva' && m.modality !== 'Queimada')) ? '2. Placar, Tempo &amp; Cartões' : '2. Placar &amp; Tempo'}</button>
        <button type="button" class="tab-btn ${activeSubTab === 'close' ? 'active' : ''}" data-sub="close">3. Encerrar</button>
      </div>

      <div id="panelSubContent"></div>
    `;

    const btnNextTop = document.getElementById('btnOpenNextArenaTop');
    if (btnNextTop && nextArenaMatch) {
      btnNextTop.addEventListener('click', () => openMatchInPanel(nextArenaMatch));
    }

    document.getElementById('btnPushTelao').addEventListener('click', async () => {
      window.JIPAudio.unlock();
      if (m.status === 'agendada') m.status = 'ao_vivo';
      await window.JIPDB.saveState('LIVE_BROADCAST');
      await syncToTelao(m, { kind: 'info', title: 'TRANSMISSÃO AO VIVO', subtitle: `${m.teamA} × ${m.teamB} (${m.modality})` });
      toast('Partida espelhada em tempo real no Modo Telão!', 'success');
    });

    document.querySelectorAll('#panelSubTabs [data-sub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSubTab = btn.getAttribute('data-sub');
        renderWorkspace();
      });
    });

    if (activeSubTab === 'checklist') renderChecklist(m, state);
    else if (activeSubTab === 'close') renderClosing(m, state);
    else renderScoreboard(m, state, cfg);
  }

  // ---- ABA 1: CHECKLIST PRÉ-JOGO (LIMPO — APENAS CONVOCADOS NA MODALIDADE) ----
  function isEligibleForMatchModality(athlete, match) {
    if (!athlete || !match) return false;
    if (!(athlete.modalities || []).includes(match.modality)) return false;
    if (match.gender === 'Feminino' && athlete.gender !== 'Feminino') return false;
    if (match.gender === 'Masculino' && athlete.gender !== 'Masculino') return false;
    return true;
  }

  function renderChecklist(m, state) {
    const content = document.getElementById('panelSubContent');
    const allAthletes = state.athletes || [];

    const renderTeamCheck = (side, teamName, presentIds) => {
      const classAthletes = allAthletes
        .filter((a) => a.className === teamName)
        .sort((a, b) => Number(a.number) - Number(b.number));

      const enrolledAthletes = classAthletes.filter((a) => isEligibleForMatchModality(a, m));
      const notEnrolledAthletes = classAthletes.filter((a) => !isEligibleForMatchModality(a, m));

      const presentObjs = enrolledAthletes.filter((a) => presentIds.includes(a.id));
      const validation = validatePreGameLineup(m.modality, presentObjs);

      const statusBox = (validation.valid
        ? `<div class="alert alert-success" style="padding:0.45rem 0.75rem;font-size:0.8rem;margin-bottom:0.6rem;">${window.JIPIcons?JIPIcons.svg('check',15):''} Quórum OK: <strong>${validation.counts.total}</strong> presentes (${validation.counts.girls}F / ${validation.counts.boys}M)</div>`
        : `<div class="alert alert-danger" style="padding:0.45rem 0.75rem;font-size:0.8rem;margin-bottom:0.6rem;"> ${validation.errors.map(escapeHtml).join('<br>')}</div>`) +
        (validation.warnings && validation.warnings.length
          ? `<div class="alert alert-warn" style="padding:0.4rem 0.75rem;font-size:0.78rem;margin-bottom:0.6rem;"> ${validation.warnings.map(escapeHtml).join('<br>')}</div>`
          : '');

      const rows = enrolledAthletes.length
        ? enrolledAthletes.map((a) => {
            const susp = getAthleteSuspensionStatus(a, state.matches, state.suspensions);
            const blocked = susp.suspended;
            const checked = !blocked && presentIds.includes(a.id);

            return `
              <div class="checklist-item ${blocked ? 'blocked' : checked ? 'present' : ''}" style="padding:0.45rem 0.65rem;">
                <div>
                  <strong style="font-size:0.88rem;">#${escapeHtml(a.number)} ${escapeHtml(a.fullName)}</strong>
                  <span style="font-size:0.74rem;color:${blocked ? '#B91C1C' : 'var(--text-muted)'};font-weight:700;margin-left:0.35rem;">
                    ${blocked ? ` SUSPENSO (${escapeHtml(susp.reason)})` : (a.gender === 'Feminino' ? 'Fem' : 'Masc')}
                  </span>
                </div>
                <button type="button" class="btn btn-xs ${blocked ? 'btn-danger' : checked ? 'btn-success' : 'btn-outline'}"
                  data-toggle-present="${side}|${escapeHtml(a.id)}" ${blocked || m.status === 'finalizada' ? 'disabled' : ''}>
                  ${blocked ? 'Suspenso' : checked ? ' Presente' : 'Marcar'}
                </button>
              </div>
            `;
          }).join('')
        : `<div class="alert alert-warn" style="font-size:0.82rem;margin:0;">Nenhum aluno de <strong>${escapeHtml(teamName)}</strong> convocado em ${escapeHtml(m.modality)}. Ajuste em <strong>Times → Convocação</strong>.</div>`;

      const hiddenFooter = notEnrolledAthletes.length ? `
        <details style="margin-top:0.6rem;border-top:1px solid var(--border);padding-top:0.45rem;font-size:0.76rem;color:var(--text-muted);">
          <summary style="cursor:pointer;font-weight:700;">Ocultos: ${notEnrolledAthletes.length} aluno(s) da sala não inscritos em ${escapeHtml(m.modality)}</summary>
          <div style="margin-top:0.35rem;display:flex;flex-wrap:wrap;gap:0.25rem;">
            ${notEnrolledAthletes.map((a) => `<span class="chip" style="font-size:0.68rem;opacity:0.75;">#${escapeHtml(a.number)} ${escapeHtml(a.fullName)}</span>`).join('')}
          </div>
        </details>
      ` : '';

      return `
        <div class="card card-compact">
          <div class="card-header" style="margin-bottom:0.6rem;">
            <h3 class="card-title" style="font-size:0.95rem;">${renderTeamInlineHtml(state, teamName, { size: 'sm' })} <small class="text-muted">(${enrolledAthletes.length} convocados)</small></h3>
            <button type="button" class="btn btn-xs btn-outline" data-select-valid="${side}" ${m.status === 'finalizada' ? 'disabled' : ''}> Marcar Todos</button>
          </div>
          ${statusBox}
          <div style="max-height:390px;overflow-y:auto;">${rows}</div>
          ${hiddenFooter}
        </div>
      `;
    };

    content.innerHTML = `
      <div class="grid-2 mb-2">
        ${renderTeamCheck('A', m.teamA, m.presentA || [])}
        ${renderTeamCheck('B', m.teamB, m.presentB || [])}
      </div>
      <div class="card card-compact flex-between">
        <div style="font-size:0.82rem;">
          <strong>Chamada Oficial (${escapeHtml(m.modality)})</strong> — exibindo somente atletas convocados na modalidade (Art. 8º).
        </div>
        <button type="button" class="btn btn-success" id="btnConfirmChecklist" ${m.status === 'finalizada' ? 'disabled' : ''}>
           Validar Chamada &amp; Iniciar Jogo
        </button>
      </div>
    `;

    content.querySelectorAll('[data-toggle-present]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const [side, athId] = btn.getAttribute('data-toggle-present').split('|');
        const arr = side === 'A' ? (m.presentA = m.presentA || []) : (m.presentB = m.presentB || []);
        const idx = arr.indexOf(athId);
        if (idx >= 0) arr.splice(idx, 1);
        else arr.push(athId);
        await window.JIPDB.saveState('CHECKLIST_TOGGLE');
        renderChecklist(m, state);
      });
    });

    content.querySelectorAll('[data-select-valid]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const side = btn.getAttribute('data-select-valid');
        const teamName = side === 'A' ? m.teamA : m.teamB;
        const validIds = allAthletes
          .filter((a) => a.className === teamName && isEligibleForMatchModality(a, m) && !getAthleteSuspensionStatus(a, state.matches, state.suspensions).suspended)
          .map((a) => a.id);
        if (side === 'A') m.presentA = validIds;
        else m.presentB = validIds;
        await window.JIPDB.saveState('CHECKLIST_ALL');
        renderChecklist(m, state);
      });
    });

    document.getElementById('btnConfirmChecklist').addEventListener('click', async () => {
      const presA = allAthletes.filter((a) => (m.presentA || []).includes(a.id));
      const presB = allAthletes.filter((a) => (m.presentB || []).includes(a.id));
      const vA = validatePreGameLineup(m.modality, presA);
      const vB = validatePreGameLineup(m.modality, presB);

      if (!vA.valid || !vB.valid) {
        const msgs = [...vA.errors.map((e) => `${m.teamA}: ${e}`), ...vB.errors.map((e) => `${m.teamB}: ${e}`)];
        toast('Quórum incompleto! Verifique as exigências ou acione a Coordenação na Sala de Vidro para avaliar W.O.', 'error');
        alert('Atenção às regras do Regulamento:\n\n' + msgs.join('\n'));
        return;
      }

      m.checklistDone = true;
      m.status = 'ao_vivo';
      window.JIPAudio.whistle();
      await window.JIPDB.saveState('START_MATCH');
      await syncToTelao(m, { kind: 'info', title: 'BOLA EM JOGO!', subtitle: `${m.teamA} × ${m.teamB}` });
      toast('Chamada autenticada! Partida iniciada AO VIVO.', 'success');
      activeSubTab = 'scoreboard';
      renderWorkspace();
    });
  }

  // ---- ABA 2: PLACAR DINÂMICO & CRONÔMETRO ----
  function renderScoreboard(m, state, cfg) {
    const content = document.getElementById('panelSubContent');
    const isFinal = m.status === 'finalizada';
    const isVolley = m.modality === 'Voleibol';
    const isTableTennis = m.modality === 'Tênis de Mesa';
    const isSetBased = isVolley || isTableTennis || Boolean(cfg.isSetBased);
    const hasCards = cfg.hasCards !== undefined ? Boolean(cfg.hasCards) : (cfg.type === 'Coletiva' && m.modality !== 'Queimada');
    const isIndividualAutoScore = Boolean(cfg.skipScorerPicker || cfg.type === 'Individual' || cfg.maxPlayers === 1);
    const isSinglePlayerMod = (cfg.type === 'Individual' && (cfg.minPlayers || 1) === 1) || cfg.maxPlayers === 1;
    const autoAthA = isIndividualAutoScore ? resolveAutoIndividualAthlete(m, state, m.teamA) : null;
    const autoAthB = isIndividualAutoScore ? resolveAutoIndividualAthlete(m, state, m.teamB) : null;

    const scoreBtnsHtml = (side) => cfg.scoreButtons.map((b) => `
      <button type="button" class="btn btn-success touch-btn" data-score="${side}|${b.pts}|${b.eventType}|${escapeHtml(b.label)}" ${isFinal ? 'disabled' : ''}>
        ${escapeHtml(b.label)}
      </button>
    `).join('') + `
      <button type="button" class="btn btn-outline touch-btn" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.28);" data-score="${side}|-1|correcao|-1" ${isFinal ? 'disabled' : ''}>-1</button>
    `;

    const quickCardBtnsHtml = (side) => {
      if (!hasCards) return '';
      if (isVolley) {
        return `
          <button type="button" class="ref-qcard-btn yellow" data-qcard="${side}|cartao_amarelo" title="Art. 41º: Penalidade 1 — +1 ponto e direito ao saque para o adversário" ${isFinal ? 'disabled' : ''}> Amar. (+1)</button>
          <button type="button" class="ref-qcard-btn red" data-qcard="${side}|cartao_vermelho" title="Art. 42º: Penalidade 2 — Expulsão do set atual (pode voltar no set seguinte)" ${isFinal ? 'disabled' : ''}> Verm. (Set)</button>
          <button type="button" class="ref-qcard-btn av" data-qcard="${side}|cartao_av_juntos" title="Art. 43º: Expulsão — Fora da partida sem suspensão no próximo jogo" ${isFinal ? 'disabled' : ''}> A+V Juntos (Jogo)</button>
          <button type="button" class="ref-qcard-btn red" data-qcard="${side}|cartao_av_separados" title="Art. 44º: Desqualificação — Fora da partida + 1 jogo de suspensão" ${isFinal ? 'disabled' : ''}>| A+V Sep. (+1j)</button>
        `;
      }
      return `
        <button type="button" class="ref-qcard-btn yellow" data-qcard="${side}|cartao_amarelo" ${isFinal ? 'disabled' : ''}> Amarelo</button>
        ${cfg.hasBlueCard ? `<button type="button" class="ref-qcard-btn blue" data-qcard="${side}|cartao_azul" ${isFinal ? 'disabled' : ''}> Azul (2m)</button>` : ''}
        <button type="button" class="ref-qcard-btn red" data-qcard="${side}|cartao_vermelho" ${isFinal ? 'disabled' : ''}> Vermelho</button>
      `;
    };

    // Em modalidades por set (Vôlei / Tênis de Mesa) mostramos pontos do set atual + sets ganhos
    const curPeriodObj = (m.periodScores || []).find((p) => p.period === m.currentPeriod) || { period: m.currentPeriod, scoreA: 0, scoreB: 0 };

    const isExtraPeriod = m.currentPeriod > cfg.periods;
    const periodUnit = isSetBased ? 'SET' : 'TEMPO';
    const genderHint = cfg.type === 'Coletiva' && cfg.periods >= 2 && m.modality !== 'Queimada'
      ? (m.currentPeriod === 1 ? ' • FEMININO' : m.currentPeriod === 2 ? ' • MASCULINO' : (isVolley && m.currentPeriod === 3 ? ' • TIE-BREAK MISTO' : ''))
      : '';
    const periodBadgeLabel = isExtraPeriod
      ? (m.modality === 'Queimada' ? ' MORTE SÚBITA (3 MIN)' : m.modality === 'Basquetebol' ? ' PRORROGAÇÃO (2 MIN)' : ' TEMPO EXTRA')
      : `${m.currentPeriod}º ${periodUnit}${genderHint}`;

    // Acréscimos por tempo/set
    const stopMap = m.stoppageByPeriod || {};
    const curStopSec = Number(stopMap[m.currentPeriod] || 0);
    const curStopMin = Math.round(curStopSec / 60);
    const allStopEntries = Object.entries(stopMap)
      .filter(([, sec]) => Number(sec) > 0)
      .sort((a, b) => Number(a[0]) - Number(b[0]));
    const stopHistoryText = allStopEntries.length
      ? ' Acréscimos registrados: ' + allStopEntries.map(([p, sec]) => `${p}º${isVolley ? ' Set' : 'T'} (+${Math.round(Number(sec) / 60)} min)`).join(' • ')
      : '';

    // Pills de progresso de Tempos / Sets
    const totalRegular = Math.max(1, Number(cfg.periods) || 1);
    const periodPills = [];
    for (let p = 1; p <= totalRegular; p++) {
      const pObj = (m.periodScores || []).find((x) => Number(x.period) === p);
      const cls = p === m.currentPeriod ? 'active' : p < m.currentPeriod ? 'done' : '';
      const scorePart = pObj && (p < m.currentPeriod || (isVolley && p === m.currentPeriod))
        ? ` (${pObj.scoreA}×${pObj.scoreB})`
        : '';
      const pStop = Number(stopMap[p] || 0);
      const stopPart = pStop > 0 ? ` +${Math.round(pStop / 60)}'` : '';
      periodPills.push(`<span class="ref-period-pill ${cls}">${p}º ${periodUnit}${scorePart}${stopPart}</span>`);
    }
    if (isExtraPeriod) {
      const extraStop = curStopMin > 0 ? ` +${curStopMin}'` : '';
      periodPills.push(`<span class="ref-period-pill overtime">${m.modality === 'Queimada' ? 'MORTE SÚBITA' : 'PRORROGAÇÃO'}${extraStop}</span>`);
    }

    const penCfg = getPenaltyConfig(m.modality);
    const penActive = Boolean(m.penalties && m.penalties.active);
    const penEval = penActive ? evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality) : null;
    const isKnockoutTied = (!cfg.allowDraw || m.phase !== 'Fase de Grupos') && Number(m.scoreA) === Number(m.scoreB);

    const renderPenaltyDots = (kicks, regKicks, altGender) => {
      const totalSlots = Math.max(regKicks, kicks.length + (penEval && penEval.inSuddenDeath && !penEval.winner ? 1 : 0));
      const dots = [];
      for (let i = 0; i < totalSlots; i++) {
        const k = kicks[i];
        const isSD = i >= regKicks;
        const gLbl = altGender ? (i % 2 === 0 ? 'F' : 'M') : `${i + 1}`;
        if (k) {
          dots.push(`<span class="penalty-dot ${k.scored ? 'goal' : 'miss'} ${isSD ? 'sudden' : ''}" title="${escapeHtml(`${i + 1}ª cobrança (${k.athleteName || 'Equipe'}): ${k.scored ? 'CONVERTIDO' : 'PERDIDO'}`)}">${k.scored ? '' : ''}</span>`);
        } else {
          dots.push(`<span class="penalty-dot ${isSD ? 'sudden' : ''}" title="${i + 1}ª cobrança (${altGender ? (i % 2 === 0 ? 'Feminino' : 'Masculino') : 'Pendente'})">${gLbl}</span>`);
        }
      }
      return dots.join('');
    };

    const penaltyKickerOpts = (teamName, presentIds, kicks, requiredGender) => {
      const all = (state.athletes || []).filter((a) => a.className === teamName && isEligibleForMatchModality(a, m));
      const baseList = (presentIds && presentIds.length ? all.filter((a) => presentIds.includes(a.id)) : all)
        .sort((a, b) => Number(a.number) - Number(b.number));

      // Arts. 63º, 75º e 88º: quando a modalidade exige alternância F/M, filtra estritamente pelo gênero da vez
      let filteredList = baseList;
      let fallbackUsed = false;
      if (requiredGender) {
        const byGenderPresent = baseList.filter((a) => a.gender === requiredGender);
        if (byGenderPresent.length) {
          filteredList = byGenderPresent;
        } else {
          const byGenderAll = all
            .filter((a) => a.gender === requiredGender)
            .sort((a, b) => Number(a.number) - Number(b.number));
          if (byGenderAll.length) {
            filteredList = byGenderAll;
          } else {
            fallbackUsed = true;
          }
        }
      }

      // Cobradores diferentes no ciclo atual (Arts. 63º / 75º): desabilita quem já bateu até todos do gênero baterem
      const genderKicks = requiredGender
        ? (kicks || []).filter((k) => !k.gender || k.gender === requiredGender)
        : (kicks || []);
      const cycleLen = filteredList.length || 1;
      const cycleStart = Math.floor(genderKicks.length / cycleLen) * cycleLen;
      const usedInCycle = new Set(genderKicks.slice(cycleStart).map((k) => k.athleteId).filter(Boolean));
      const allUsed = filteredList.length > 0 && filteredList.every((a) => usedInCycle.has(a.id));

      const sorted = [...filteredList].sort((a, b) => {
        const ua = !allUsed && usedInCycle.has(a.id) ? 1 : 0;
        const ub = !allUsed && usedInCycle.has(b.id) ? 1 : 0;
        return ua - ub || Number(a.number) - Number(b.number);
      });

      const placeholder = requiredGender
        ? (fallbackUsed
          ? `-- Sem atletas ${requiredGender} escalados (elenco completo) --`
          : requiredGender === 'Feminino'
            ? `-- Cobradora (somente Feminino • ${filteredList.length}) --`
            : `-- Cobrador (somente Masculino • ${filteredList.length}) --`)
        : `-- Selecione o cobrador (${filteredList.length}) --`;

      return `<option value="">${escapeHtml(placeholder)}</option>` + sorted.map((a) => {
        const already = !allUsed && usedInCycle.has(a.id);
        return `<option value="${escapeHtml(a.id)}" ${already ? 'disabled' : ''}>#${escapeHtml(a.number)} ${escapeHtml(a.fullName)}${already ? ' [já cobrou]' : ''}</option>`;
      }).join('');
    };

    const renderNextGenderPill = (nextGender) => {
      if (!nextGender) return '';
      const isFem = nextGender === 'Feminino';
      const bg = isFem ? 'rgba(236,72,153,0.22)' : 'rgba(59,130,246,0.22)';
      const border = isFem ? 'rgba(244,114,182,0.55)' : 'rgba(96,165,250,0.55)';
      const color = isFem ? '#FBCFE8' : '#BFDBFE';
      return `<div style="text-align:center;font-size:0.74rem;font-weight:800;padding:0.22rem 0.55rem;border-radius:999px;background:${bg};border:1px solid ${border};color:${color};">${isFem ? ' Cobrança da vez: FEMININO' : ' Cobrança da vez: MASCULINO'}</div>`;
    };

    const penaltyPanelHtml = penActive && penEval ? `
      <div class="penalty-stage" id="penaltyStage">
        <div class="penalty-header">
          <div>
            <div style="font-weight:900;font-size:1.05rem;color:#FDE047;">
              ${penCfg.icon} ${escapeHtml(penCfg.title.toUpperCase())} ${penEval.inSuddenDeath ? '• COBRANÇAS ALTERNADAS' : ''}
            </div>
            <div style="font-size:0.76rem;color:#CBD5E1;margin-top:0.15rem;">${escapeHtml(penCfg.ruleText)}</div>
          </div>
          <div class="flex-row" style="gap:0.4rem;">
            ${(penEval.takenA > 0 || penEval.takenB > 0) && !isFinal ? `<button type="button" class="btn btn-xs btn-outline" style="background:rgba(255,255,255,0.1);color:#fff;" id="btnUndoPenalty">↩ Desfazer Última</button>` : ''}
            ${!isFinal ? `<button type="button" class="btn btn-xs btn-outline" style="background:rgba(255,255,255,0.08);color:#FCA5A5;border-color:rgba(248,113,113,0.4);" id="btnClosePenaltyMode">${window.JIPIcons?JIPIcons.svg('close',15):''} Fechar Pênaltis</button>` : ''}
          </div>
        </div>

        ${penEval.winner ? `
          <div class="alert alert-success" style="margin-bottom:0.8rem;font-size:0.88rem;padding:0.6rem 0.85rem;display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
            <span>${window.JIPIcons?JIPIcons.svg('trophy',15):''} <strong>VENCEDOR NOS ${escapeHtml(penCfg.shortLabel.toUpperCase())}: ${escapeHtml(formatTeamLabel(state, penEval.winner))} (${penEval.goalsA} × ${penEval.goalsB})!</strong></span>
            ${!isFinal ? `<button type="button" class="btn btn-xs btn-primary" id="btnGoCloseAfterPen">${window.JIPIcons?JIPIcons.svg('pen',15):''} Ir para Assinaturas &amp; Encerrar</button>` : ''}
          </div>
        ` : ''}

        <div class="penalty-grid">
          <div class="penalty-team-card">
            <div style="text-align:center;font-weight:900;color:#93C5FD;">${escapeHtml(formatTeamLabel(state, m.teamA))}</div>
            <div class="penalty-score-big">${penEval.goalsA}</div>
            <div class="penalty-dots">${renderPenaltyDots(penEval.kicksA, penEval.regularKicks, penCfg.alternateGender)}</div>
            ${penCfg.alternateGender && !penEval.winner ? renderNextGenderPill(penEval.nextGenderA) : ''}
            <select id="penKickerA" class="select" style="background:#0F294A;color:#fff;border-color:rgba(255,255,255,0.22);min-height:36px;font-size:0.82rem;" ${isFinal || penEval.winner ? 'disabled' : ''}>
              ${penaltyKickerOpts(m.teamA, m.presentA, penEval.kicksA, penEval.nextGenderA)}
            </select>
            <div class="flex-row" style="gap:0.45rem;">
              <button type="button" class="btn btn-sm btn-success" style="flex:1;" data-pen-kick="A|1" ${isFinal || penEval.winner ? 'disabled' : ''}> Converteu</button>
              <button type="button" class="btn btn-sm btn-danger" style="flex:1;" data-pen-kick="A|0" ${isFinal || penEval.winner ? 'disabled' : ''}> Perdeu</button>
            </div>
          </div>

          <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0.25rem;padding:0 0.25rem;">
            <span style="font-size:0.72rem;font-weight:800;color:#94A3B8;letter-spacing:0.1em;">${escapeHtml(penCfg.shortLabel.toUpperCase())}</span>
            <span class="text-mono" style="font-size:1.5rem;font-weight:900;color:#fff;">${penEval.goalsA} × ${penEval.goalsB}</span>
            <span style="font-size:0.7rem;color:#CBD5E1;">Tempo normal: ${m.scoreA}×${m.scoreB}</span>
          </div>

          <div class="penalty-team-card">
            <div style="text-align:center;font-weight:900;color:#FDE047;">${escapeHtml(formatTeamLabel(state, m.teamB))}</div>
            <div class="penalty-score-big">${penEval.goalsB}</div>
            <div class="penalty-dots">${renderPenaltyDots(penEval.kicksB, penEval.regularKicks, penCfg.alternateGender)}</div>
            ${penCfg.alternateGender && !penEval.winner ? renderNextGenderPill(penEval.nextGenderB) : ''}
            <select id="penKickerB" class="select" style="background:#0F294A;color:#fff;border-color:rgba(255,255,255,0.22);min-height:36px;font-size:0.82rem;" ${isFinal || penEval.winner ? 'disabled' : ''}>
              ${penaltyKickerOpts(m.teamB, m.presentB, penEval.kicksB, penEval.nextGenderB)}
            </select>
            <div class="flex-row" style="gap:0.45rem;">
              <button type="button" class="btn btn-sm btn-success" style="flex:1;" data-pen-kick="B|1" ${isFinal || penEval.winner ? 'disabled' : ''}> Converteu</button>
              <button type="button" class="btn btn-sm btn-danger" style="flex:1;" data-pen-kick="B|0" ${isFinal || penEval.winner ? 'disabled' : ''}> Perdeu</button>
            </div>
          </div>
        </div>
      </div>
    ` : '';

    content.innerHTML = `
      <section class="ref-scoreboard">
        <div class="flex-between" style="margin-bottom:0.55rem;flex-wrap:wrap;gap:0.4rem;">
          <span class="chip ${m.status === 'ao_vivo' ? 'chip-live' : 'chip-sched'}">${m.status === 'ao_vivo' ? '● AO VIVO' : ' ' + escapeHtml(m.status.toUpperCase())} • ${escapeHtml(m.modality.toUpperCase())}</span>
          <div class="flex-row" style="gap:0.5rem;align-items:center;">
            ${isIndividualAutoScore ? `
              <span class="btn btn-xs btn-outline" id="badgeIndividualAutoScore" style="cursor:default;background:rgba(56,189,248,0.16);color:#BAE6FD;border-color:rgba(56,189,248,0.42);" title="Modalidade sem seletor de marcador: os pontos são registrados diretamente para o aluno/equipe com 1 toque.">
                 ${isSinglePlayerMod ? 'Pontuação automática (Individual)' : 'Pontuação direta (Sem seletor)'}
              </span>
            ` : `
              <button type="button" class="btn btn-xs btn-outline" id="btnToggleAutoScorer" style="background:${autoAskScorer ? 'rgba(16,185,129,0.22)' : 'rgba(255,255,255,0.08)'};color:${autoAskScorer ? '#A7F3D0' : '#CBD5E1'};border-color:${autoAskScorer ? 'rgba(52,211,153,0.55)' : 'rgba(255,255,255,0.22)'};" title="Quando ativado, ao tocar em +1 Gol/Ponto abre automaticamente a tela para escolher o atleta">
                 Autor automático: <strong>${autoAskScorer ? 'SIM' : 'NÃO'}</strong>
              </button>
            `}
            <span style="font-size:0.82rem;color:#93C5FD;font-weight:700;">${escapeHtml(m.venue)} • ${escapeHtml(m.phase)}</span>
          </div>
        </div>

        <div class="ref-period-hero">
          <div class="ref-period-pills">${periodPills.join('')}${penActive ? `<span class="ref-period-pill overtime">${penCfg.icon} ${escapeHtml(penCfg.shortLabel.toUpperCase())}</span>` : ''}</div>
          <div class="ref-period-title">${penActive ? `${penCfg.icon} ${escapeHtml(penCfg.title.toUpperCase())}` : escapeHtml(periodBadgeLabel)}</div>
        </div>

        <div class="ref-clock-row">
          <div class="ref-clock-display" id="refClockDigits" style="margin:0;">${formatClock(m.clockSeconds)}</div>
          ${curStopMin > 0 ? `<span class="ref-stoppage-badge" title="Acréscimo aplicado neste ${isVolley ? 'set' : 'tempo'}"> +${curStopMin} MIN ACRÉSCIMO</span>` : ''}
        </div>
        ${stopHistoryText ? `<div class="ref-stoppage-history">${escapeHtml(stopHistoryText)}</div>` : '<div style="height:0.35rem;"></div>'}
        ${m.modality === 'Queimada' ? '<div class="ref-stoppage-history" style="color:#FDE68A;"> Art. 149º: toque em <strong>+1 QUEIMOU ADV.</strong> na equipe que queimou um adversário (vence quem mantiver mais atletas em quadra).</div>' : ''}
        ${isTableTennis ? '<div class="ref-stoppage-history" style="color:#BAE6FD;"> Art. 90º: melhor de <strong>3 sets de 11 pontos</strong> (vantagem mín. de 2 pontos; saque alternado a cada 2 pontos).</div>' : ''}

        <div class="touch-actions" style="margin-bottom:1rem;">
          <button type="button" class="btn ${m.clockRunning ? 'btn-warning' : 'btn-success'} btn-lg" id="btnToggleClock" ${isFinal ? 'disabled' : ''}>
            ${m.clockRunning ? ' Pausar Cronômetro' : '▶ Iniciar Cronômetro'}
          </button>
          <button type="button" class="btn btn-outline" style="background:rgba(245,158,11,0.18);color:#FDE68A;border-color:rgba(251,191,36,0.5);" id="btnAddStoppage" ${isFinal ? 'disabled' : ''}>+1 Min Acréscimo${curStopMin > 0 ? ` (+${curStopMin})` : ''}</button>
          ${curStopMin > 0 ? `<button type="button" class="btn btn-outline" style="background:rgba(255,255,255,0.08);color:#CBD5E1;" id="btnSubStoppage" title="Desfazer 1 minuto de acréscimo" ${isFinal ? 'disabled' : ''}>-1 Min</button>` : ''}
          <button type="button" class="btn btn-outline" style="background:rgba(255,255,255,0.1);color:#fff;" id="btnNextPeriod" ${isFinal ? 'disabled' : ''}> Próximo ${isSetBased ? 'Set' : 'Período'}</button>
          ${penCfg.enabled ? `<button type="button" class="btn ${penActive || isKnockoutTied ? 'btn-warning' : 'btn-outline'}" style="${penActive || isKnockoutTied ? '' : 'background:rgba(255,255,255,0.1);color:#fff;'}" id="btnTogglePenalties" ${isFinal ? 'disabled' : ''}>${escapeHtml(penCfg.btnLabel)}</button>` : ''}
          <button type="button" class="btn btn-outline" style="background:rgba(255,255,255,0.1);color:#fff;" id="btnWhistle">${window.JIPIcons?JIPIcons.svg('info',15):''} Apito</button>
        </div>

        <div class="ref-teams-grid">
          ${(() => {
            const pA = getTeamProfile(state, m.teamA);
            const pB = getTeamProfile(state, m.teamB);
            return `
          <div class="ref-team-box" style="${pA ? `border-top:5px solid ${escapeHtml(pA.primaryColor)};` : ''}">
            <div class="painel-team-header">
              ${pA ? `<button type="button" class="painel-jersey-btn" style="border-color:${escapeHtml(pA.primaryColor)};" data-zoom-jersey="${escapeHtml(m.teamA)}" title="Toque para ampliar a camisa de ${escapeHtml(formatTeamLabel(state, m.teamA))}"><img src="${escapeHtml(pA.jerseyImage)}" alt="Camisa ${escapeHtml(m.teamA)}"></button>` : ''}
              <div style="text-align:left;">
                <div style="font-size:1.25rem;font-weight:900;color:#93C5FD;line-height:1.1;">${escapeHtml(m.teamA)}</div>
                ${pA && pA.teamName ? `<div style="font-size:0.9rem;font-weight:800;color:#E2E8F0;margin-top:0.15rem;">${escapeHtml(pA.teamName)} ${pA.code ? `<span style="opacity:0.75;font-size:0.74rem;">(${escapeHtml(pA.code)})</span>` : ''}</div>` : ''}
                ${autoAthA ? `<div style="font-size:0.76rem;font-weight:700;color:#A7F3D0;margin-top:0.2rem;">${window.JIPIcons?JIPIcons.svg('user',15):''} #${escapeHtml(autoAthA.number)} ${escapeHtml(autoAthA.fullName)}</div>` : ''}
              </div>
            </div>
            <div class="ref-score-num">${isSetBased ? curPeriodObj.scoreA : m.scoreA}</div>
            ${isSetBased ? `<div style="font-size:0.86rem;color:#FDE047;font-weight:800;">SETS VENCIDOS: ${m.scoreA}</div>` : ''}
            <div class="touch-actions">${scoreBtnsHtml('A')}</div>
            ${hasCards ? `<div class="ref-quick-card-row">${quickCardBtnsHtml('A')}</div>` : ''}
          </div>

          <div style="text-align:center;font-weight:900;font-size:1.4rem;color:#64748B;">VS</div>

          <div class="ref-team-box" style="${pB ? `border-top:5px solid ${escapeHtml(pB.primaryColor)};` : ''}">
            <div class="painel-team-header">
              ${pB ? `<button type="button" class="painel-jersey-btn" style="border-color:${escapeHtml(pB.primaryColor)};" data-zoom-jersey="${escapeHtml(m.teamB)}" title="Toque para ampliar a camisa de ${escapeHtml(formatTeamLabel(state, m.teamB))}"><img src="${escapeHtml(pB.jerseyImage)}" alt="Camisa ${escapeHtml(m.teamB)}"></button>` : ''}
              <div style="text-align:left;">
                <div style="font-size:1.25rem;font-weight:900;color:#FDE047;line-height:1.1;">${escapeHtml(m.teamB)}</div>
                ${pB && pB.teamName ? `<div style="font-size:0.9rem;font-weight:800;color:#E2E8F0;margin-top:0.15rem;">${escapeHtml(pB.teamName)} ${pB.code ? `<span style="opacity:0.75;font-size:0.74rem;">(${escapeHtml(pB.code)})</span>` : ''}</div>` : ''}
                ${autoAthB ? `<div style="font-size:0.76rem;font-weight:700;color:#A7F3D0;margin-top:0.2rem;">${window.JIPIcons?JIPIcons.svg('user',15):''} #${escapeHtml(autoAthB.number)} ${escapeHtml(autoAthB.fullName)}</div>` : ''}
              </div>
            </div>
            <div class="ref-score-num">${isSetBased ? curPeriodObj.scoreB : m.scoreB}</div>
            ${isSetBased ? `<div style="font-size:0.86rem;color:#FDE047;font-weight:800;">SETS VENCIDOS: ${m.scoreB}</div>` : ''}
            <div class="touch-actions">${scoreBtnsHtml('B')}</div>
            ${hasCards ? `<div class="ref-quick-card-row">${quickCardBtnsHtml('B')}</div>` : ''}
          </div>`;
          })()}
        </div>

        <div id="blueTimersContainer"></div>
        ${penaltyPanelHtml}

        ${isSetBased && !isFinal ? `
          <div class="touch-actions" style="border-top:1px solid rgba(255,255,255,0.14);padding-top:0.85rem;">
            <button type="button" class="btn btn-warning" id="btnCloseSetA">${window.JIPIcons?JIPIcons.svg('trophy',15):''} Fechar ${m.currentPeriod}º Set para ${escapeHtml(m.teamA)}</button>
            <button type="button" class="btn btn-warning" id="btnCloseSetB">${window.JIPIcons?JIPIcons.svg('trophy',15):''} Fechar ${m.currentPeriod}º Set para ${escapeHtml(m.teamB)}</button>
          </div>
        ` : ''}
      </section>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Linha do Tempo Recente</h3>
            <span class="chip">${(m.events || []).length} registros</span>
          </div>
          <div style="max-height:220px;overflow-y:auto;">
            ${(m.events || []).length ? [...m.events].reverse().slice(0, 12).map((e) => `
              <div style="padding:0.45rem 0;border-bottom:1px solid var(--border);font-size:0.84rem;display:flex;justify-content:space-between;gap:0.5rem;">
                <span><strong class="text-mono">[${escapeHtml(e.minute)}]</strong> <strong>${escapeHtml(e.team)}</strong> — ${escapeHtml(e.type.replace(/_/g, ' ').toUpperCase())} (${escapeHtml(e.athleteName || 'Equipe')})</span>
                <span class="text-muted">${e.period}º${isSetBased ? ' Set' : 'T'}</span>
              </div>
            `).join('') : '<div class="text-muted">Nenhum lançamento nesta partida ainda.</div>'}
          </div>
        </div>

        ${(() => {
          const cards = (m.events || []).filter((e) => e.type.startsWith('cartao_'));
          const cardRuleTip = !hasCards
            ? 'Modalidade sem cartões esportivos no Regulamento — ocorrências disciplinares devem ser registradas em Observações para a Comissão (Art. 33º).'
            : m.modality === 'Voleibol'
              ? 'Arts. 40º–44º: 1) Advertência verbal (s/ sanção) → 2) Amarelo (+1 pt e saque adv.) → 3) Vermelho (fora do set) → 4) A+V Juntos (fora do jogo) → 5) | A+V Separados (jogo + 1 jogo susp.).'
              : cfg.hasBlueCard
                ? 'Art. 73º: Azul = 2:00 min; Vermelho = 3:00 min (ou 1 gol) + 1 jogo susp.'
                : cfg.redCardRecoverySeconds
                  ? `Arts. 58º–59º/85º–86º: 2 amarelos ou 1 vermelho = 1 jogo susp. (Vermelho: 3:00 min${cfg.redCardRecoveryOnGoal ? ' ou 1 gol' : ''}).`
                  : 'Use os botões de cartão abaixo do placar de cada equipe.';
          return `
            <div class="card">
              <div class="card-header">
                <h3 class="card-title">${hasCards ? ' Cartões desta Partida' : ' Disciplina &amp; Conduta (Art. 33º)'}</h3>
                <span class="chip ${cards.length ? 'chip-susp' : 'chip-done'}">${hasCards ? `${cards.length} cartão(ões)` : 'Sem cartões'}</span>
              </div>
              <div style="max-height:190px;overflow-y:auto;">
                ${cards.length ? cards.map((c) => {
                  const lbl = c.type === 'cartao_amarelo'
                    ? (isVolley ? ' Amarelo (+1 pt)' : ' Amarelo')
                    : c.type === 'cartao_vermelho'
                      ? (isVolley ? ' Vermelho (Set)' : ' Vermelho')
                      : c.type === 'cartao_av_juntos'
                        ? ' A+V Juntos'
                        : c.type === 'cartao_av_separados'
                          ? '| A+V Sep. (+1j)'
                          : ' Azul (2m)';
                  return `
                    <div style="padding:0.42rem 0;border-bottom:1px solid var(--border);font-size:0.82rem;">
                      <div><strong class="text-mono">[${escapeHtml(c.minute)}]</strong> <strong>${lbl}</strong> • <strong>${escapeHtml(c.team)}</strong> — ${escapeHtml(c.athleteName || '')}</div>
                      ${c.note ? `<div class="text-muted" style="font-size:0.75rem;">${escapeHtml(c.note)}</div>` : ''}
                    </div>
                  `;
                }).join('') : `<div class="text-muted" style="font-size:0.84rem;">${hasCards ? ' Fair Play — nenhum cartão aplicado nesta partida.' : ' Modalidade sem cartões esportivos (eventuais ocorrências devem constar nas Observações ao encerrar).'}</div>`}
              </div>
              <div class="text-muted mt-1" style="font-size:0.74rem;border-top:1px dashed var(--border);padding-top:0.4rem;">${cardRuleTip}</div>
            </div>
          `;
        })()}
      </div>
    `;

    content.querySelectorAll('[data-zoom-jersey]').forEach((btn) => {
      btn.addEventListener('click', () => openJerseyLightbox(btn.getAttribute('data-zoom-jersey')));
    });

    renderBlueTimersDom(m);

    // Bind Controls
    document.getElementById('btnToggleClock').addEventListener('click', async () => {
      window.JIPAudio.unlock();
      if (m.status === 'agendada') m.status = 'ao_vivo';
      m.clockRunning = !m.clockRunning;
      if (m.clockRunning) window.JIPAudio.whistle();
      await window.JIPDB.saveState('CLOCK_TOGGLE');
      await syncToTelao(m, null);
      renderScoreboard(m, state, cfg);
    });

    document.getElementById('btnAddStoppage').addEventListener('click', async () => {
      m.clockSeconds += 60;
      m.stoppageByPeriod = m.stoppageByPeriod || {};
      m.stoppageByPeriod[m.currentPeriod] = Number(m.stoppageByPeriod[m.currentPeriod] || 0) + 60;
      const totMin = Math.round(m.stoppageByPeriod[m.currentPeriod] / 60);
      m.events = m.events || [];
      m.events.push({
        id: 'stp_' + Date.now(),
        minute: formatClock(m.clockSeconds),
        period: m.currentPeriod,
        team: 'Arbitragem',
        athleteId: '',
        athleteName: `+1 min de acréscimo (total +${totMin} min no ${m.currentPeriod}º ${isVolley ? 'Set' : 'Tempo'})`,
        type: 'acrescimo',
        points: 0,
        note: `Acréscimo sinalizado pela arbitragem (${m.currentPeriod}º ${isVolley ? 'Set' : 'Tempo'})`
      });
      await window.JIPDB.saveState('STOPPAGE_ADD');
      await syncToTelao(m, { kind: 'info', title: ` +${totMin} MIN ACRÉSCIMO`, subtitle: `${m.currentPeriod}º ${isVolley ? 'Set' : 'Tempo'} • ${m.teamA} × ${m.teamB}` });
      toast(` Acréscimo registrado: +${totMin} min no ${m.currentPeriod}º ${isVolley ? 'Set' : 'Tempo'}.`, 'warn');
      renderScoreboard(m, state, cfg);
    });

    const btnSubStop = document.getElementById('btnSubStoppage');
    if (btnSubStop) {
      btnSubStop.addEventListener('click', async () => {
        m.stoppageByPeriod = m.stoppageByPeriod || {};
        const cur = Number(m.stoppageByPeriod[m.currentPeriod] || 0);
        if (cur < 60) return;
        m.stoppageByPeriod[m.currentPeriod] = Math.max(0, cur - 60);
        m.clockSeconds = Math.max(0, m.clockSeconds - 60);
        await window.JIPDB.saveState('STOPPAGE_SUB');
        await syncToTelao(m, null);
        toast('1 minuto de acréscimo removido.', 'info');
        renderScoreboard(m, state, cfg);
      });
    }

    document.getElementById('btnWhistle').addEventListener('click', () => {
      window.JIPAudio.whistle();
    });

    // ---- CONTROLES DO MODO PÊNALTIS / 7M / LANCES LIVRES ----
    const btnTogglePen = document.getElementById('btnTogglePenalties');
    if (btnTogglePen) {
      btnTogglePen.addEventListener('click', async () => {
        window.JIPAudio.unlock();
        if (!m.penalties || !m.penalties.active) {
          m.clockRunning = false;
          if (m.status === 'agendada') m.status = 'ao_vivo';
          m.penalties = m.penalties || { active: true, kicksA: [], kicksB: [], order: [], winner: null };
          m.penalties.active = true;
          window.JIPAudio.whistle();
          await window.JIPDB.saveState('PENALTIES_START');
          await syncToTelao(m, { kind: 'info', title: `${penCfg.icon} ${penCfg.title.toUpperCase()}`, subtitle: `${m.teamA} × ${m.teamB}` });
          toast(`${penCfg.title} ativado!`, 'info');
          renderScoreboard(m, state, cfg);
          const stage = document.getElementById('penaltyStage');
          if (stage) stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
          const stage = document.getElementById('penaltyStage');
          if (stage) stage.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    }

    const btnClosePen = document.getElementById('btnClosePenaltyMode');
    if (btnClosePen) {
      btnClosePen.addEventListener('click', async () => {
        if (!m.penalties) return;
        const hasKicks = (m.penalties.kicksA && m.penalties.kicksA.length) || (m.penalties.kicksB && m.penalties.kicksB.length);
        if (hasKicks && !confirm('Fechar o painel de pênaltis? As cobranças já registradas serão limpas.')) return;
        m.penalties = null;
        await window.JIPDB.saveState('PENALTIES_CANCEL');
        await syncToTelao(m, null);
        renderScoreboard(m, state, cfg);
      });
    }

    const btnUndoPen = document.getElementById('btnUndoPenalty');
    if (btnUndoPen) {
      btnUndoPen.addEventListener('click', async () => {
        if (!m.penalties) return;
        const ord = m.penalties.order || [];
        const lastSide = ord.pop() || ((m.penalties.kicksB || []).length >= (m.penalties.kicksA || []).length ? 'B' : 'A');
        const teamUndone = lastSide === 'A' ? m.teamA : m.teamB;
        if (lastSide === 'A' && m.penalties.kicksA.length) m.penalties.kicksA.pop();
        else if (lastSide === 'B' && m.penalties.kicksB.length) m.penalties.kicksB.pop();
        if (Array.isArray(m.events) && m.events.length) {
          for (let i = m.events.length - 1; i >= 0; i--) {
            const ev = m.events[i];
            if (ev && ev.team === teamUndone && (ev.type === 'penalti_gol' || ev.type === 'penalti_perdido')) {
              m.events.splice(i, 1);
              break;
            }
          }
        }
        const evAfter = evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality);
        m.penalties.winner = evAfter.winner;
        await window.JIPDB.saveState('PENALTIES_UNDO');
        await syncToTelao(m, null);
        toast('Última cobrança desfeita.', 'info');
        renderScoreboard(m, state, cfg);
      });
    }

    const btnGoClosePen = document.getElementById('btnGoCloseAfterPen');
    if (btnGoClosePen) {
      btnGoClosePen.addEventListener('click', () => {
        activeSubTab = 'close';
        renderWorkspace();
      });
    }

    content.querySelectorAll('[data-pen-kick]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        window.JIPAudio.unlock();
        if (!m.penalties) m.penalties = { active: true, kicksA: [], kicksB: [], order: [], winner: null };
        const [side, scoredStr] = btn.getAttribute('data-pen-kick').split('|');
        const scored = scoredStr === '1';
        const selEl = document.getElementById(side === 'A' ? 'penKickerA' : 'penKickerB');
        const athId = selEl ? selEl.value : '';
        const ath = (state.athletes || []).find((a) => a.id === athId);
        const teamName = side === 'A' ? m.teamA : m.teamB;
        const arr = side === 'A' ? m.penalties.kicksA : m.penalties.kicksB;
        m.penalties.order = m.penalties.order || [];

        const expectedGender = penCfg.alternateGender ? (arr.length % 2 === 0 ? 'Feminino' : 'Masculino') : '';
        arr.push({
          scored,
          athleteId: ath ? ath.id : '',
          athleteName: ath ? `#${ath.number} ${ath.fullName}` : `${expectedGender === 'Feminino' ? 'Cobradora' : 'Cobrador'} #${arr.length + 1}`,
          gender: ath ? ath.gender : expectedGender
        });
        m.penalties.order.push(side);

        const ev = evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality);
        m.penalties.winner = ev.winner;

        m.events = m.events || [];
        m.events.push({
          id: 'pen_' + Date.now(),
          minute: `PEN ${arr.length}`,
          period: m.currentPeriod,
          team: teamName,
          athleteId: ath ? ath.id : '',
          athleteName: ath ? `#${ath.number} ${ath.fullName}` : 'Cobrador',
          type: scored ? 'penalti_gol' : 'penalti_perdido',
          points: 0,
          note: `${penCfg.shortLabel}: ${scored ? 'CONVERTIDO' : 'PERDIDO / DEFENDIDO'} (Parcial ${ev.goalsA}×${ev.goalsB})`
        });

        if (scored) window.JIPAudio.goal();
        else window.JIPAudio.buzzer();

        const popup = ev.winner
          ? { kind: 'goal', sound: 'goal', title: ` ${ev.winner} VENCE NOS ${penCfg.shortLabel.toUpperCase()}!`, subtitle: `${m.teamA} ${ev.goalsA} × ${ev.goalsB} ${m.teamB}` }
          : scored
            ? { kind: 'goal', sound: 'goal', title: ` ${penCfg.shortLabel.toUpperCase()} CONVERTIDO!`, subtitle: `${teamName}${ath ? ` — #${ath.number} ${ath.backName}` : ''} (${ev.goalsA}×${ev.goalsB})` }
            : { kind: 'red', sound: 'buzzer', title: ` PERDEU / DEFENDEU!`, subtitle: `${teamName}${ath ? ` — #${ath.number} ${ath.backName}` : ''} (${ev.goalsA}×${ev.goalsB})` };

        await window.JIPDB.saveState('PENALTIES_KICK');
        await syncToTelao(m, popup);
        if (ev.winner) {
          toast(` ${formatTeamLabel(state, ev.winner)} venceu nos ${penCfg.shortLabel} (${ev.goalsA} × ${ev.goalsB})!`, 'success');
        }
        renderScoreboard(m, state, cfg);
      });
    });

    document.getElementById('btnNextPeriod').addEventListener('click', async () => {
      const maxPeriods = cfg.overtimeSeconds ? cfg.periods + 1 : cfg.periods;
      if (m.currentPeriod >= maxPeriods) {
        const extraHint = penCfg.enabled
          ? ` Esta modalidade não possui prorrogação — em caso de empate, use ${penCfg.btnLabel}.`
          : '';
        return toast(`Limite de períodos/sets regulamentares atingido.${extraHint}`, 'warn');
      }
      m.clockRunning = false;
      m.currentPeriod++;
      halfAlertFired = false;
      const enteringOvertime = m.currentPeriod > cfg.periods;
      if (isVolley && m.currentPeriod === 3) {
        m.clockSeconds = cfg.tieBreakSeconds || 300;
      } else if (enteringOvertime && cfg.overtimeSeconds) {
        m.clockSeconds = cfg.overtimeSeconds;
      } else {
        m.clockSeconds = cfg.periodSeconds;
      }
      m.periodScores = m.periodScores || [];
      if (!m.periodScores.some((p) => p.period === m.currentPeriod)) {
        m.periodScores.push({ period: m.currentPeriod, scoreA: 0, scoreB: 0 });
      }
      const nextLbl = enteringOvertime
        ? (m.modality === 'Queimada' ? 'MORTE SÚBITA (3 MIN)' : m.modality === 'Basquetebol' ? 'PRORROGAÇÃO (2 MIN)' : 'TEMPO EXTRA')
        : `${m.currentPeriod}º ${isSetBased ? 'SET' : 'TEMPO'}`;
      window.JIPAudio.whistle();
      await window.JIPDB.saveState('NEXT_PERIOD');
      await syncToTelao(m, { kind: 'info', title: nextLbl, subtitle: `${m.teamA} × ${m.teamB}` });
      toast(`Avançado para: ${nextLbl}.`, 'info');
      renderScoreboard(m, state, cfg);
    });

    // Toggle de seleção automática de autor do gol/ponto
    const toggleAutoBtn = document.getElementById('btnToggleAutoScorer');
    if (toggleAutoBtn) {
      toggleAutoBtn.addEventListener('click', () => {
        autoAskScorer = !autoAskScorer;
        try { localStorage.setItem('jip2027_auto_ask_scorer', autoAskScorer ? '1' : '0'); } catch (_) {}
        toast(autoAskScorer
          ? 'Seleção automática do autor ativada ao marcar gol/ponto.'
          : 'Modo rápido sem autor ativado (pontos creditados direto à equipe).', 'info');
        renderScoreboard(m, state, cfg);
      });
    }

    // Botões de pontuação — em modalidades individuais/pontuação direta registra automático sem abrir modal; nas coletivas/duplas abre seletor se autoAskScorer estiver ativo
    content.querySelectorAll('[data-score]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        window.JIPAudio.unlock();
        const [side, ptsStr, evType, btnLabel] = btn.getAttribute('data-score').split('|');
        const pts = Number(ptsStr);
        const teamName = side === 'A' ? m.teamA : m.teamB;

        if (pts > 0 && isIndividualAutoScore) {
          const autoAth = resolveAutoIndividualAthlete(m, state, teamName);
          await recordScoreEvent(m, state, cfg, { side, pts, evType, ath: autoAth });
          return;
        }
        if (pts > 0 && autoAskScorer) {
          openQuickAthletePicker({
            mode: 'score',
            m, state, cfg, side, team: teamName, pts, evType, btnLabel,
            rerenderTab: 'scoreboard'
          });
          return;
        }
        await recordScoreEvent(m, state, cfg, { side, pts, evType, ath: null });
      });
    });

    // Botões rápidos de cartão direto no placar — abrem automaticamente o seletor rápido de atleta
    content.querySelectorAll('[data-qcard]').forEach((btn) => {
      btn.addEventListener('click', () => {
        window.JIPAudio.unlock();
        const [side, cardType] = btn.getAttribute('data-qcard').split('|');
        const teamName = side === 'A' ? m.teamA : m.teamB;
        openQuickAthletePicker({
          mode: 'card',
          m, state, cfg, side, team: teamName, cardType,
          rerenderTab: 'scoreboard'
        });
      });
    });

    if (isSetBased && !isFinal) {
      const closeSet = async (winnerSide) => {
        const curP = (m.periodScores || []).find((p) => p.period === m.currentPeriod) || { scoreA: 0, scoreB: 0 };
        const ptsA = Number(curP.scoreA || 0);
        const ptsB = Number(curP.scoreB || 0);
        const diff = Math.abs(ptsA - ptsB);
        const targetPts = Number(cfg.setTargetPoints || 0);
        if (isTableTennis && (Math.max(ptsA, ptsB) < (targetPts || 11) || diff < 2)) {
          if (!confirm(`Atenção (Art. 90º — Tênis de Mesa): o set atual está ${ptsA} × ${ptsB}. Pelo regulamento, o set vai até 11 pontos com vantagem mínima de 2 pontos (ex.: 11×9, 14×12).\n\nDeseja atribuir o set mesmo assim?`)) {
            return;
          }
        } else if (isVolley && diff < 2) {
          if (!confirm(`Atenção (Art. 18º — Voleibol): o set atual está ${ptsA} × ${ptsB} (diferença menor que 2 pontos). Pelo regulamento, o jogo continua até vantagem de 2 pontos.\n\nDeseja atribuir o set mesmo assim?`)) {
            return;
          }
        }
        if (winnerSide === 'A') m.scoreA++;
        else m.scoreB++;
        const winTeam = winnerSide === 'A' ? m.teamA : m.teamB;
        window.JIPAudio.goal();
        await window.JIPDB.saveState('CLOSE_SET');
        await syncToTelao(m, { kind: 'goal', sound: 'goal', title: `SET ${winTeam}!`, subtitle: `Placar em sets: ${m.scoreA} × ${m.scoreB}` });
        toast(`Set atribuído a ${winTeam}!`, 'success');
        renderScoreboard(m, state, cfg);
      };
      document.getElementById('btnCloseSetA').addEventListener('click', () => closeSet('A'));
      document.getElementById('btnCloseSetB').addEventListener('click', () => closeSet('B'));
    }
  }

  // ---- ABA 3: ASSINATURAS DIGITAIS (CANVAS HTML5) & ENCERRAMENTO ----
  function initSignatureCanvas(canvasId, existingDataUrl) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = Math.max(320, Math.floor(rect.width || 380));
    canvas.height = 150;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#0B2545';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    let drawing = false;
    let hasInk = Boolean(existingDataUrl);

    if (existingDataUrl) {
      const img = new Image();
      img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      img.src = existingDataUrl;
    }

    const getPos = (e) => {
      const r = canvas.getBoundingClientRect();
      const clientX = e.touches ? e.touches[0].clientX : e.clientX;
      const clientY = e.touches ? e.touches[0].clientY : e.clientY;
      return {
        x: (clientX - r.left) * (canvas.width / r.width),
        y: (clientY - r.top) * (canvas.height / r.height)
      };
    };

    const start = (e) => {
      e.preventDefault();
      drawing = true;
      hasInk = true;
      const p = getPos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
    };
    const move = (e) => {
      if (!drawing) return;
      e.preventDefault();
      const p = getPos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    };
    const end = () => { drawing = false; };

    canvas.addEventListener('pointerdown', start);
    canvas.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);

    sigPads[canvasId] = {
      clear() {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        hasInk = false;
      },
      isEmpty: () => !hasInk,
      toDataURL: () => canvas.toDataURL('image/png')
    };
  }

  function renderClosing(m, state) {
    const content = document.getElementById('panelSubContent');
    const isFinal = m.status === 'finalizada';
    const penSummary = (m.penalties && m.penalties.active)
      ? evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality)
      : null;

    const buildMvpOptGroup = (teamName) => {
      const presentIds = teamName === m.teamA ? (m.presentA || []) : (m.presentB || []);
      const enrolled = (state.athletes || []).filter((a) => a.className === teamName && isEligibleForMatchModality(a, m));
      const list = (presentIds.length ? enrolled.filter((a) => presentIds.includes(a.id)) : enrolled)
        .sort((a, b) => Number(a.number) - Number(b.number));
      if (!list.length) return '';
      const curMvpId = m.mvp && m.mvp.athleteId ? m.mvp.athleteId : '';
      return `<optgroup label="${escapeHtml(formatTeamLabel(state, teamName))}">${list.map((a) =>
        `<option value="${escapeHtml(a.id)}" ${a.id === curMvpId ? 'selected' : ''}>#${escapeHtml(a.number)} ${escapeHtml(a.fullName)} (${escapeHtml(a.className)} • ${a.gender[0]})</option>`
      ).join('')}</optgroup>`;
    };

    content.innerHTML = `
      <div class="card mb-2">
        <h3 class="card-title mb-2">Resumo para Fechamento da Súmula</h3>
        <div class="match-versus mb-2">
          <div class="team-side">${renderTeamInlineHtml(state, m.teamA, { size: 'sm' })}</div>
          <div class="score-pill">${m.scoreA} × ${m.scoreB}${penSummary ? ` <span style="font-size:0.78rem;color:#FDE047;">(${penSummary.cfg.shortLabel}: ${penSummary.goalsA}×${penSummary.goalsB})</span>` : ''}</div>
          <div class="team-side right">${renderTeamInlineHtml(state, m.teamB, { size: 'sm' })}</div>
        </div>

        <div class="field mb-2" style="background:linear-gradient(135deg,#FFFBEB,#FEF3C7);border:1.5px solid #F59E0B;border-radius:12px;padding:0.75rem 0.9rem;">
          <label for="closeMvpSelect" style="color:#92400E;font-weight:800;">${window.JIPIcons?JIPIcons.svg('sparkles',15):''} Destaque da Partida (MVP — Opcional)</label>
          <select id="closeMvpSelect" class="select" ${isFinal ? 'disabled' : ''}>
            <option value="">— Opcional (não indicar destaque nesta partida) —</option>
            ${buildMvpOptGroup(m.teamA)}
            ${buildMvpOptGroup(m.teamB)}
          </select>
          <small style="font-size:0.74rem;color:#92400E;margin-top:0.25rem;display:block;">
            O atleta indicado soma automaticamente 1 voto no ranking de <strong>${window.JIPIcons?JIPIcons.svg('sparkles',15):''} Destaques (MVP)</strong> na aba <strong>Score</strong>.
          </small>
        </div>

        <div class="field">
          <label for="closeObs">Relatório / Observações da Arbitragem</label>
          <textarea id="closeObs" class="textarea" placeholder="Descreva a normalidade da partida, trocas obrigatórias (Art. 11º) ou ocorrências disciplinares..." ${isFinal ? 'disabled' : ''}>${escapeHtml(m.observations || 'Partida transcorreu dentro da normalidade esportiva.')}</textarea>
        </div>
      </div>

      <div class="grid-2 mb-2">
        ${(() => {
          const getCapHint = (cls) => {
            const tp = (state.teamProfiles && state.teamProfiles[cls]) || {};
            const g = String(m.gender || '');
            if (g === 'Feminino') return tp.captainFemaleName ? `Capitã: ${tp.captainFemaleName}` : '';
            if (g === 'Masculino') return tp.captainMaleName ? `Capitão: ${tp.captainMaleName}` : '';
            const parts = [];
            if (tp.captainMaleName) parts.push(`Cap.: ${tp.captainMaleName}`);
            if (tp.captainFemaleName) parts.push(`Capitã: ${tp.captainFemaleName}`);
            return parts.join(' • ');
          };
          const hintA = getCapHint(m.teamA);
          const hintB = getCapHint(m.teamB);
          return `
            <div class="card">
              <div class="flex-between mb-2">
                <div>
                  <strong>${window.JIPIcons?JIPIcons.svg('pen',15):''} Assinatura Digital — Capitão(ã) ${escapeHtml(formatTeamLabel(state, m.teamA))}</strong>
                  ${hintA ? `<div class="text-muted" style="font-size:0.74rem;margin-top:0.15rem;">${escapeHtml(hintA)}</div>` : ''}
                </div>
                <button type="button" class="btn btn-sm btn-outline" id="clearSigA" ${isFinal ? 'disabled' : ''}>Limpar</button>
              </div>
              <canvas id="canvasSigA" class="sig-canvas"></canvas>
            </div>
            <div class="card">
              <div class="flex-between mb-2">
                <div>
                  <strong>${window.JIPIcons?JIPIcons.svg('pen',15):''} Assinatura Digital — Capitão(ã) ${escapeHtml(formatTeamLabel(state, m.teamB))}</strong>
                  ${hintB ? `<div class="text-muted" style="font-size:0.74rem;margin-top:0.15rem;">${escapeHtml(hintB)}</div>` : ''}
                </div>
                <button type="button" class="btn btn-sm btn-outline" id="clearSigB" ${isFinal ? 'disabled' : ''}>Limpar</button>
              </div>
              <canvas id="canvasSigB" class="sig-canvas"></canvas>
            </div>
          `;
        })()}
      </div>

      ${(() => {
        const nextInfo = isFinal ? findNextMatchForArena(state, m) : null;
        const nextM = nextInfo ? nextInfo.match : null;
        return `
          <div class="card flex-between" style="flex-wrap:wrap;gap:0.75rem;">
            <div>
              <strong>${isFinal ? 'Súmula Lacrada Oficialmente' : 'Lacrar Súmula Oficial'}</strong>
              <div class="text-muted" style="font-size:0.82rem;">
                ${isFinal && nextM
                  ? `Próximo compromisso: <strong>${escapeHtml(nextM.id)}</strong> • ${escapeHtml(nextM.modality)} (${escapeHtml(nextM.teamA)} × ${escapeHtml(nextM.teamB)}) às ${escapeHtml(nextM.time)} em ${escapeHtml(nextM.venue)}.`
                  : 'Após o encerramento, os resultados alimentam automaticamente Chaveamento, Classificação, Score e Súmulas A4.'}
              </div>
            </div>
            <div class="flex-row" style="gap:0.5rem;flex-wrap:wrap;">
              ${isFinal && nextM ? `
                <button type="button" class="btn btn-primary btn-lg" id="btnOpenNextArenaClose">
                   Abrir Próximo Jogo (${escapeHtml(nextM.id)})
                </button>
              ` : ''}
              <button type="button" class="btn btn-success btn-lg" id="btnFinalizeMatch" ${isFinal ? 'disabled' : ''}>
                 Encerrar Partida &amp; Salvar Súmula
              </button>
            </div>
          </div>
        `;
      })()}
    `;

    const btnNextClose = document.getElementById('btnOpenNextArenaClose');
    if (btnNextClose) {
      const nextInfo = findNextMatchForArena(state, m);
      if (nextInfo && nextInfo.match) {
        btnNextClose.addEventListener('click', () => openMatchInPanel(nextInfo.match));
      }
    }

    setTimeout(() => {
      initSignatureCanvas('canvasSigA', m.signatures && m.signatures.capA);
      initSignatureCanvas('canvasSigB', m.signatures && m.signatures.capB);
    }, 30);

    document.getElementById('clearSigA').addEventListener('click', () => sigPads.canvasSigA && sigPads.canvasSigA.clear());
    document.getElementById('clearSigB').addEventListener('click', () => sigPads.canvasSigB && sigPads.canvasSigB.clear());

    document.getElementById('btnFinalizeMatch').addEventListener('click', () => {
      const cfg = getModalityConfig(m.modality);
      const hasPenaltyWinner = Boolean(m.penalties && m.penalties.winner);
      if ((!cfg.allowDraw || m.phase !== 'Fase de Grupos') && m.scoreA === m.scoreB && !m.woWinner && !hasPenaltyWinner) {
        return toast('Esta modalidade/fase não permite empate (Art. 15º/17º). Realize desempate antes de encerrar.', 'error');
      }

      const mvpSel = document.getElementById('closeMvpSelect');
      const mvpId = mvpSel ? mvpSel.value : '';
      const mvpAth = mvpId ? (state.athletes || []).find((a) => a.id === mvpId) : null;
      const obsDraft = (document.getElementById('closeObs')?.value || '').trim();
      const sigAEmpty = sigPads.canvasSigA ? sigPads.canvasSigA.isEmpty() : true;
      const sigBEmpty = sigPads.canvasSigB ? sigPads.canvasSigB.isEmpty() : true;

      const executeFinalize = async () => {
        m.mvp = mvpAth ? {
          athleteId: mvpAth.id,
          athleteName: `#${mvpAth.number} ${mvpAth.fullName}`,
          team: mvpAth.className,
          number: mvpAth.number,
          gender: mvpAth.gender
        } : null;

        m.clockRunning = false;
        m.status = 'finalizada';
        m.finalizedAt = new Date().toISOString();
        m.observations = obsDraft;
        m.signatures = {
          capA: sigPads.canvasSigA ? sigPads.canvasSigA.toDataURL() : '',
          capB: sigPads.canvasSigB ? sigPads.canvasSigB.toDataURL() : ''
        };

        const sess = window.JIPAuth.getSession();
        m.referee = sess.name;
        if (m.category) {
          syncBracketKnockout(window.JIPDB.getState(), m.competition || m.modality, m.modality, m.category);
        }
        window.JIPAudio.buzzer();

        const mvpLogNote = m.mvp ? ` | Destaque (MVP): ${m.mvp.athleteName} (${m.mvp.team})` : '';
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'FINALIZE_MATCH', `Encerrou súmula ${m.id}: ${m.teamA} ${m.scoreA} × ${m.scoreB} ${m.teamB}.${mvpLogNote}`);
        await syncToTelao(m, { kind: 'goal', sound: 'buzzer', title: 'FIM DE JOGO!', subtitle: `${m.teamA} ${m.scoreA} × ${m.scoreB} ${m.teamB}` });
        toast('Súmula oficial encerrada e arquivada com sucesso!', 'success');
        populateMatchDropdown();
        renderWorkspace();
      };

      // Monta janela de confirmação com resumo completo do jogo
      const isVolley = m.modality === 'Voleibol';
      const penEval = (m.penalties && m.penalties.active)
        ? evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality)
        : null;

      let winnerText = ' Empate Oficial';
      if (m.woWinner) winnerText = ` ${formatTeamLabel(state, m.woWinner, { short: true })} (W.O.)`;
      else if (Number(m.scoreA) > Number(m.scoreB)) winnerText = ` ${formatTeamLabel(state, m.teamA, { short: true })}`;
      else if (Number(m.scoreB) > Number(m.scoreA)) winnerText = ` ${formatTeamLabel(state, m.teamB, { short: true })}`;
      else if (penEval && penEval.winner) winnerText = ` ${formatTeamLabel(state, penEval.winner, { short: true })} (${penEval.cfg.shortLabel}: ${penEval.goalsA}×${penEval.goalsB})`;

      const ps = (m.periodScores && m.periodScores.length) ? m.periodScores : [{ period: 1, scoreA: m.scoreA, scoreB: m.scoreB }];
      const stopMap = m.stoppageByPeriod || {};
      const unitLbl = isVolley ? 'Set' : 'Tempo';

      const scoreEvents = (m.events || []).filter((ev) => ev && !String(ev.type || '').startsWith('cartao_') && ev.type !== 'acrescimo' && ev.type !== 'penalti_gol' && ev.type !== 'penalti_perdido' && Number(ev.points || 0) > 0);
      const cardEvents = (m.events || []).filter((ev) => ev && String(ev.type || '').startsWith('cartao_'));

      const cardBadge = (t) => t === 'cartao_amarelo' ? ' Amarelo' : t === 'cartao_azul' ? ' Azul (2m)' : t === 'cartao_vermelho' ? ' Vermelho' : t === 'cartao_av_juntos' ? ' A+V Juntos' : '| A+V Sep.';

      const subEl = document.getElementById('finalizeConfirmSub');
      const bodyEl = document.getElementById('finalizeConfirmBody');
      if (subEl) subEl.textContent = `${m.id} • ${m.modality} (${m.phase}) • ${m.venue} • ${m.day} às ${m.time}`;
      if (bodyEl) {
        bodyEl.innerHTML = `
          <div class="match-versus mb-2" style="padding:0.9rem;background:var(--surface-alt);border-radius:12px;">
            <div class="team-side">${renderTeamInlineHtml(state, m.teamA, { size: 'sm', stack: true })}</div>
            <div style="text-align:center;">
              <div class="score-pill" style="font-size:1.7rem;padding:0.35rem 1.05rem;">${m.scoreA} × ${m.scoreB}</div>
              ${penEval ? `<div style="font-size:0.78rem;font-weight:800;color:#B45309;margin-top:0.25rem;">${penEval.cfg.icon} ${escapeHtml(penEval.cfg.shortLabel)}: ${penEval.goalsA} × ${penEval.goalsB}</div>` : ''}
            </div>
            <div class="team-side right">${renderTeamInlineHtml(state, m.teamB, { size: 'sm', stack: true })}</div>
          </div>

          <div class="alert alert-success mb-2" style="padding:0.55rem 0.85rem;font-size:0.86rem;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.4rem;">
            <span><strong>Resultado Oficial:</strong> ${escapeHtml(winnerText)}</span>
            <span class="chip">${window.JIPIcons?JIPIcons.svg('users',15):''} Chamada: ${(m.presentA || []).length} × ${(m.presentB || []).length} atletas</span>
          </div>

          ${(sigAEmpty || sigBEmpty) ? `
            <div class="alert alert-warn mb-2" style="padding:0.5rem 0.8rem;font-size:0.8rem;">
              ${window.JIPIcons?JIPIcons.svg('alert',15):''} <strong>Atenção:</strong> ${sigAEmpty && sigBEmpty ? 'as assinaturas dos dois capitães estão em branco' : `a assinatura do capitão de ${escapeHtml(sigAEmpty ? m.teamA : m.teamB)} está em branco`}. Você pode voltar para coletar ou confirmar assim mesmo.
            </div>
          ` : ''}

          <div class="table-wrap mb-2">
            <table class="table-compact">
              <thead>
                <tr><th>Período / Set</th><th>${escapeHtml(m.teamA)}</th><th>${escapeHtml(m.teamB)}</th><th>Acréscimos</th></tr>
              </thead>
              <tbody>
                ${ps.map((p) => {
                  const sMin = Math.round(Number(stopMap[p.period] || 0) / 60);
                  return `<tr><td><strong>${p.period}º ${unitLbl}</strong></td><td class="text-mono">${p.scoreA}</td><td class="text-mono">${p.scoreB}</td><td class="text-mono">${sMin > 0 ? `+${sMin} min` : '—'}</td></tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>

          <div class="grid-2 mb-2">
            <div class="card card-compact" style="margin:0;">
              <div style="font-weight:800;font-size:0.82rem;color:var(--navy-900);margin-bottom:0.4rem;">${window.JIPIcons?JIPIcons.svg('futebol',15):''} Pontuações Registradas (${scoreEvents.length})</div>
              <div style="max-height:130px;overflow-y:auto;font-size:0.78rem;">
                ${scoreEvents.length ? scoreEvents.map((ev) => `<div style="padding:0.2rem 0;border-bottom:1px solid var(--border);"><strong class="text-mono">[${escapeHtml(ev.minute)}]</strong> <strong>${escapeHtml(ev.team)}</strong> — ${escapeHtml(ev.athleteName || 'Equipe')} (+${ev.points})</div>`).join('') : '<span class="text-muted">Nenhum lance individual registrado.</span>'}
              </div>
            </div>
            <div class="card card-compact" style="margin:0;">
              <div style="font-weight:800;font-size:0.82rem;color:var(--navy-900);margin-bottom:0.4rem;">${window.JIPIcons?JIPIcons.svg('card_yellow',15):''}${window.JIPIcons?JIPIcons.svg('card_red',15):''} Cartões &amp; Disciplina (${cardEvents.length})</div>
              <div style="max-height:130px;overflow-y:auto;font-size:0.78rem;">
                ${cardEvents.length ? cardEvents.map((c) => `<div style="padding:0.2rem 0;border-bottom:1px solid var(--border);"><strong class="text-mono">[${escapeHtml(c.minute)}]</strong> ${cardBadge(c.type)} • <strong>${escapeHtml(c.team)}</strong> (${escapeHtml(c.athleteName || '—')})</div>`).join('') : '<span style="color:var(--emerald-600);font-weight:700;"> Fair Play — 0 cartões aplicados.</span>'}
              </div>
            </div>
          </div>

          <div class="card card-compact" style="margin:0;background:var(--surface-alt);font-size:0.8rem;">
            <div style="display:flex;flex-wrap:wrap;gap:0.5rem 1rem;margin-bottom:0.4rem;">
              <span><strong> Destaque (MVP):</strong> ${mvpAth ? `#${escapeHtml(mvpAth.number)} ${escapeHtml(mvpAth.fullName)} (${escapeHtml(mvpAth.className)})` : '<span class="text-muted">Não indicado</span>'}</span>
              <span><strong> Assinatura ${escapeHtml(m.teamA)}:</strong> ${sigAEmpty ? '<span style="color:#B45309;font-weight:700;">Em branco</span>' : '<span style="color:var(--emerald-600);font-weight:700;"> Assinada</span>'}</span>
              <span><strong> Assinatura ${escapeHtml(m.teamB)}:</strong> ${sigBEmpty ? '<span style="color:#B45309;font-weight:700;">Em branco</span>' : '<span style="color:var(--emerald-600);font-weight:700;"> Assinada</span>'}</span>
            </div>
            <div><strong> Observações:</strong> ${escapeHtml(obsDraft || 'Sem observações adicionais.')}</div>
          </div>
        `;
      }

      pendingFinalizeConfirmFn = executeFinalize;
      if (finalizeConfirmModal) {
        finalizeConfirmModal.classList.add('open');
      } else {
        executeFinalize();
      }
    });
  }

  selVenue.addEventListener('change', () => {
    const prevId = activeMatchId;
    populateMatchDropdown();
    if (activeMatchId !== prevId) {
      halfAlertFired = false;
      activeSubTab = resolveDefaultSubTab(getMatch());
    }
    renderWorkspace();
  });
  selMod.addEventListener('change', () => {
    const prevId = activeMatchId;
    populateMatchDropdown();
    if (activeMatchId !== prevId) {
      halfAlertFired = false;
      activeSubTab = resolveDefaultSubTab(getMatch());
    }
    renderWorkspace();
  });
  selMatch.addEventListener('change', () => {
    activeMatchId = selMatch.value;
    document.getElementById('btnOpenTelao').href = `telao.html?match=${encodeURIComponent(activeMatchId)}`;
    halfAlertFired = false;
    activeSubTab = resolveDefaultSubTab(getMatch());
    renderWorkspace();
  });

  window.JIPDB.subscribe((evType) => {
    if (evType !== 'STATE_CHANGED') return;
    refreshCatalogSelects();
    populateMatchDropdown();
    const activeTag = document.activeElement ? document.activeElement.tagName : '';
    const isEditingField = activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT';
    const isPickerOpen = refPickerModal && refPickerModal.classList.contains('open');
    const isFinalizeOpen = finalizeConfirmModal && finalizeConfirmModal.classList.contains('open');
    if (!isEditingField && !isPickerOpen && !isFinalizeOpen && activeSubTab !== 'close') {
      renderWorkspace();
    }
  });

  populateMatchDropdown();
  activeSubTab = resolveDefaultSubTab(getMatch());
  ensureTicker();
  renderWorkspace();
})();

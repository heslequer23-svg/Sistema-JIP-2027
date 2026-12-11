/**
 * Tela 10: Modo Telão Arena — Slides Automáticos em Tela Cheia (30s)
 * - Sempre ativo automaticamente (sem botão de habilitar/desabilitar):
 *   1 jogo por slide em tela cheia (Ao Vivo primeiro, seguido de Finalizados e Próximos Jogos),
 *   intercalado com Slides Especiais de Classificação Geral (6º/7º e 8º/9º) e Artilharia + Troféu Fair Play.
 * - Se aberto com ?match=JIP-XXX pelo Painel do Árbitro, fixa aquele jogo no projetor da quadra.
 * - Espelhamento em Tempo Real (WS + BroadcastChannel + HTTP Sync) • Temas Dinâmicos • Pop-ups & Web Audio API.
 */
(async function () {
  'use strict';

  // Telão abre direto no projetor / TV sem travar na tela de login
  await window.JIPAuth.bootPage({ pageFile: 'telao.html', skipAuth: true });

  const { escapeHtml } = window.JIPAuth;
  const {
    EVENT_DAYS, getModalityConfig, computeGeneralStandings, computeGincanaRanking,
    computeTopScorers, computeFairPlayRanking, computeMatchMvpRanking,
    formatClock, getTeamProfile, formatTeamLabel, renderTeamInlineHtml, evaluatePenaltyShootout
  } = window.JIPRules;

  const SPORT_ICONS = {
    'Basquetebol': '🏀',
    'Futebol Society': '⚽',
    'Handebol': '🤾',
    'Voleibol': '🏐',
    'Queimada': '🔥',
    'FIFA': '🎮',
    'Xadrez': '♟️',
    'Tênis de Mesa': '🏓'
  };

  const urlParams = new URLSearchParams(window.location.search);
  let manualMatchId = urlParams.get('match') || null; // null = Modo Slides Automático (30s) | 'JIP-XXX' = Modo Quadra (Manual)
  const SLIDE_DURATION_SEC = Math.max(5, Math.min(120, Number(urlParams.get('sec')) || 30));
  const INTERLEAVE_EVERY = 6; // A cada 6 slides de jogos, exibe Classificação Geral e Artilharia/Fair Play

  let soundEnabled = false;
  let lastPopupKey = '';
  let popupTimer = null;

  let slideDeck = [];
  let slideIndex = 0;
  let slideRemainingSec = SLIDE_DURATION_SEC;
  let currentMatchLive = null; // Mantém o placar/timers do slide atual para contagem fluida 1s no Telão

  function applyTheme(modality, venue, customTheme = null) {
    const stage = document.getElementById('telaoStage');
    if (customTheme) {
      stage.className = `telao-stage ${customTheme}`;
      return;
    }
    const cfg = getModalityConfig(modality);
    let theme = cfg.theme || 'handebol';
    if (venue === 'Campo') theme = 'campo';
    else if (modality === 'Futebol Society' && venue !== 'Campo') theme = 'futsal';
    stage.className = `telao-stage theme-${theme}`;
  }

  function getDayShort(dayKey) {
    const d = (EVENT_DAYS || []).find((x) => x.key === dayKey);
    return d ? d.label : (dayKey || '');
  }

  function triggerPopup(popup) {
    if (!popup || !popup.title) return;
    const key = `${popup.title}|${popup.subtitle}|${popup.ts || ''}`;
    if (key === lastPopupKey) return;
    lastPopupKey = key;

    const wrap = document.getElementById('telaoPopup');
    const card = document.getElementById('telaoPopupCard');
    card.className = `telao-popup-card ${popup.kind || 'goal'}`;
    document.getElementById('telaoPopupTitle').textContent = popup.title;
    document.getElementById('telaoPopupSub').textContent = popup.subtitle || '';

    wrap.classList.add('show');
    if (soundEnabled) {
      const fn = popup.sound && window.JIPAudio[popup.sound];
      if (typeof fn === 'function') fn();
      else window.JIPAudio.goal();
    }

    clearTimeout(popupTimer);
    popupTimer = setTimeout(() => wrap.classList.remove('show'), 3200);
  }

  function populateModeSelector(state) {
    const sel = document.getElementById('telaoMatchPick');
    if (!sel) return;
    const all = (state.matches || []).filter((m) => m && m.teamA && !String(m.teamA).startsWith('A definir'));
    const live = all.filter((m) => m.status === 'ao_vivo');
    const sched = all.filter((m) => m.status === 'agendada').sort((a, b) => `${a.day}${a.time}`.localeCompare(`${b.day}${b.time}`));
    const done = all.filter((m) => m.status === 'finalizada').slice(-20).reverse();

    const optRow = (m, prefix) =>
      `<option value="${escapeHtml(m.id)}">${prefix} ${escapeHtml(m.id)} • ${escapeHtml(m.modality)}: ${escapeHtml(formatTeamLabel(state, m.teamA, { short: true }))} × ${escapeHtml(formatTeamLabel(state, m.teamB, { short: true }))} (${escapeHtml(m.venue)})</option>`;

    sel.innerHTML =
      `<option value="slides">🎞️ Modo Slides Automático (${SLIDE_DURATION_SEC}s — Todos os Jogos)</option>` +
      (live.length ? `<optgroup label="🔴 Modo Quadra — Jogos Ao Vivo">${live.map((m) => optRow(m, '🔴')).join('')}</optgroup>` : '') +
      (sched.length ? `<optgroup label="🕒 Modo Quadra — Próximos Jogos">${sched.map((m) => optRow(m, '🕒')).join('')}</optgroup>` : '') +
      (done.length ? `<optgroup label="✓ Modo Quadra — Últimos Finalizados">${done.map((m) => optRow(m, '✓')).join('')}</optgroup>` : '');

    sel.value = manualMatchId && all.some((m) => m.id === manualMatchId) ? manualMatchId : 'slides';
  }

  function buildSlideDeck(state) {
    if (manualMatchId) {
      return [{ type: 'match', matchId: manualMatchId }];
    }

    const all = (state.matches || []).filter(
      (m) => m && m.teamA && !String(m.teamA).startsWith('A definir') && !String(m.teamA).startsWith('Vencedor')
    );

    const liveList = all
      .filter((m) => m.status === 'ao_vivo')
      .sort((a, b) => String(a.id).localeCompare(String(b.id)));

    const finalizedList = all
      .filter((m) => m.status === 'finalizada')
      .sort((a, b) => String(b.finalizedAt || `${b.day}T${b.time}`).localeCompare(String(a.finalizedAt || `${a.day}T${a.time}`)));

    const scheduledList = all
      .filter((m) => m.status === 'agendada')
      .sort((a, b) => `${a.day}${a.time}`.localeCompare(`${b.day}${b.time}`));

    const orderedMatches = [...liveList, ...finalizedList, ...scheduledList];
    const deck = [];

    if (!orderedMatches.length) {
      return [{ type: 'standings' }, { type: 'score_fairplay' }];
    }

    // 1) Primeiro todos os jogos AO VIVO (1 por slide em tela cheia)
    liveList.forEach((m) => deck.push({ type: 'match', matchId: m.id }));

    // 2) Logo após os jogos AO VIVO, exibe os 2 slides especiais (Classificação + Artilharia/Fair Play)
    deck.push({ type: 'standings' });
    deck.push({ type: 'score_fairplay' });

    // 3) Depois percorre todos os jogos finalizados e agendados (1 por slide em tela cheia),
    //    re-intercalando Classificação Geral e Artilharia/Fair Play a cada INTERLEAVE_EVERY jogos
    const rest = [...finalizedList, ...scheduledList];
    rest.forEach((m, idx) => {
      deck.push({ type: 'match', matchId: m.id });
      const pos = idx + 1;
      if (pos % INTERLEAVE_EVERY === 0 && pos < rest.length) {
        deck.push({ type: 'standings' });
        deck.push({ type: 'score_fairplay' });
      }
    });

    return deck;
  }

  function updateTicker(state) {
    const rank = computeGeneralStandings(state);
    const gincana = computeGincanaRanking(state.gincana || {});
    const totalKg = gincana.reduce((s, x) => s + x.totalKg, 0);
    const finMatches = (state.matches || []).filter((m) => m.status === 'finalizada').slice(-6);
    const resultsText = finMatches.map((m) => `${m.modality}: ${m.teamA} ${m.scoreA}×${m.scoreB} ${m.teamB}`).join('  •  ');
    const leader = rank[0];
    const activeArenas = (window.JIPRules.VENUES || []).length;

    document.getElementById('telaoTicker').textContent =
      `🏆 JIP 2027 — COLÉGIO POLIEDRO (EFAF 6º AO 9º ANO)  •  🥇 LÍDER GERAL: ${leader ? `${leader.className} (${leader.totalPts} PTS)` : '—'}  •  🤝 GINCANA SOLIDÁRIA: ${totalKg.toFixed(1)} KG ARRECADADOS (LÍDER: ${gincana[0] ? gincana[0].className : '—'})  •  📊 ÚLTIMOS RESULTADOS: ${resultsText || `Jogos em andamento nas ${activeArenas} arenas!`}  •  FAIR PLAY E RESPEITO EM QUADRA!`;
  }

  function updateSlideHud() {
    const chip = document.getElementById('telaoSlideChip');
    const track = document.getElementById('telaoSlideProgressTrack');
    const fill = document.getElementById('telaoSlideProgressFill');
    if (manualMatchId) {
      if (chip) chip.textContent = `🏟️ MODO QUADRA • ${manualMatchId}`;
      if (track) track.style.display = 'none';
      return;
    }
    if (track) track.style.display = 'block';
    const total = Math.max(1, slideDeck.length);
    const currentNum = Math.min(total, slideIndex + 1);
    if (chip) chip.textContent = `🎞️ SLIDE ${currentNum}/${total} • ${slideRemainingSec}s`;
    if (fill) {
      const pct = Math.max(0, Math.min(100, (slideRemainingSec / SLIDE_DURATION_SEC) * 100));
      fill.style.width = `${pct}%`;
    }
  }

  function buildMatchLiveObject(state, matchId, incomingLive = null) {
    if (incomingLive && incomingLive.matchId === matchId) {
      const baseM = (state.matches || []).find((x) => x.id === matchId);
      return {
        ...incomingLive,
        clockRunning: Boolean(incomingLive.clockRunning),
        blueCardTimers: (incomingLive.blueCardTimers || []).filter((t) => t.remaining > 0).map((t) => ({ ...t })),
        redCardTimers: (incomingLive.redCardTimers || []).filter((t) => t.remaining > 0).map((t) => ({ ...t })),
        status: (baseM && baseM.status) || 'ao_vivo',
        day: baseM ? baseM.day : '',
        time: baseM ? baseM.time : '',
        woWinner: baseM ? baseM.woWinner : null,
        mvp: baseM ? baseM.mvp : null
      };
    }

    const m = (state.matches || []).find((x) => x.id === matchId);
    if (!m) return null;
    const isLiveStateSame = state.liveState && state.liveState.matchId === m.id;
    const src = isLiveStateSame ? state.liveState : null;
    return {
      matchId: m.id,
      venue: (src && src.venue) || m.venue,
      modality: m.modality,
      phase: m.phase,
      day: m.day,
      time: m.time,
      status: m.status,
      woWinner: m.woWinner || null,
      mvp: m.mvp || null,
      teamA: m.teamA,
      teamB: m.teamB,
      scoreA: src ? src.scoreA : m.scoreA,
      scoreB: src ? src.scoreB : m.scoreB,
      period: src ? src.period : m.currentPeriod,
      clockSeconds: src ? src.clockSeconds : m.clockSeconds,
      clockRunning: Boolean(src ? src.clockRunning : m.clockRunning),
      stoppageSeconds: src ? src.stoppageSeconds : 0,
      stoppageByPeriod: (src && src.stoppageByPeriod) || m.stoppageByPeriod || {},
      penalties: (src && src.penalties) || m.penalties || null,
      periodScores: (src && src.periodScores) || m.periodScores || [],
      blueCardTimers: ((src && src.blueCardTimers) || m.blueCardTimers || []).filter((t) => t.remaining > 0).map((t) => ({ ...t })),
      redCardTimers: ((src && src.redCardTimers) || m.redCardTimers || []).filter((t) => t.remaining > 0).map((t) => ({ ...t })),
      events: ((src && src.events) || m.events || []).slice(-6)
    };
  }

  function renderCardTimersDom(live) {
    const host = document.getElementById('telaoBlueTimers');
    if (!host || !live) return;
    const blues = (live.blueCardTimers || []).filter((t) => t.remaining > 0);
    const reds = (live.redCardTimers || []).filter((t) => t.remaining > 0);
    host.innerHTML =
      blues.map((bt) => `
        <div class="blue-card-banner" style="max-width:680px;margin:0.5rem auto;">
          <span>🟦 EXCLUSÃO 2 MIN — ${escapeHtml(bt.team)} • ${escapeHtml(bt.athleteName)}</span>
          <span class="text-mono" style="font-size:1.5rem;">${formatClock(bt.remaining)}</span>
        </div>
      `).join('') +
      reds.map((rt) => `
        <div class="blue-card-banner" style="max-width:680px;margin:0.5rem auto;background:linear-gradient(90deg,#991B1B,#DC2626);border-color:#FCA5A5;">
          <span>🟥 RECOMPOSIÇÃO 3 MIN — ${escapeHtml(rt.team)} • ${escapeHtml(rt.athleteName)}</span>
          <span class="text-mono" style="font-size:1.5rem;">${formatClock(rt.remaining)}</span>
        </div>
      `).join('');
  }

  function renderMatchSlide(state, live, animate = false) {
    const mainGrid = document.getElementById('telaoMainGrid');
    const summaryStage = document.getElementById('telaoSummaryStage');
    summaryStage.hidden = true;
    mainGrid.style.display = '';
    if (animate) {
      mainGrid.classList.remove('telao-slide-enter');
      void mainGrid.offsetWidth;
      mainGrid.classList.add('telao-slide-enter');
    }

    applyTheme(live.modality, live.venue);
    const icon = SPORT_ICONS[live.modality] || '🏆';
    const isVolley = live.modality === 'Voleibol';
    const isSetBased = isVolley || live.modality === 'Tênis de Mesa';
    const isFinal = live.status === 'finalizada';
    const isSched = live.status === 'agendada';
    const isLive = live.status === 'ao_vivo';

    const curSetObj = isSetBased
      ? ((live.periodScores || []).find((p) => Number(p.period) === Number(live.period)) || { scoreA: 0, scoreB: 0 })
      : null;

    const profA = getTeamProfile(state, live.teamA);
    const profB = getTeamProfile(state, live.teamB);

    const statusTag = isLive
      ? '● AO VIVO'
      : live.woWinner
        ? '⚖️ ENCERRADA POR W.O.'
        : isFinal
          ? '✓ PLACAR FINAL'
          : '🕒 PRÓXIMO JOGO';

    document.getElementById('telaoArenaMeta').textContent =
      `${live.venue.toUpperCase()} • ${live.phase.toUpperCase()} • ${live.matchId}${live.day ? ` • ${getDayShort(live.day).toUpperCase()} ${live.time || ''}` : ''}`;

    const badgeEl = document.getElementById('telaoSportBadge');
    badgeEl.textContent = `${statusTag}  •  ${icon} ${live.modality.toUpperCase()}${isLive ? ` • ${live.period}º ${isSetBased ? 'SET' : 'TEMPO'}` : ''}`;
    badgeEl.style.background = isLive
      ? 'rgba(220,38,38,0.82)'
      : isFinal
        ? 'rgba(16,185,129,0.28)'
        : 'rgba(255,255,255,0.14)';

    document.getElementById('telaoTeamA').textContent = live.teamA;
    document.getElementById('telaoTeamB').textContent = live.teamB;

    const aliasA = document.getElementById('telaoAliasA');
    const aliasB = document.getElementById('telaoAliasB');
    const jImgA = document.getElementById('telaoJerseyA');
    const jImgB = document.getElementById('telaoJerseyB');
    const cardA = document.getElementById('telaoCardA');
    const cardB = document.getElementById('telaoCardB');

    if (aliasA) aliasA.textContent = profA && profA.teamName ? profA.teamName : '';
    if (aliasB) aliasB.textContent = profB && profB.teamName ? profB.teamName : '';
    if (jImgA) {
      if (profA && profA.jerseyImage) {
        jImgA.src = profA.jerseyImage;
        jImgA.style.display = 'block';
        jImgA.style.borderColor = profA.primaryColor || '#93C5FD';
      } else {
        jImgA.style.display = 'none';
      }
    }
    if (jImgB) {
      if (profB && profB.jerseyImage) {
        jImgB.src = profB.jerseyImage;
        jImgB.style.display = 'block';
        jImgB.style.borderColor = profB.primaryColor || '#FDE047';
      } else {
        jImgB.style.display = 'none';
      }
    }
    if (cardA) cardA.style.borderColor = profA ? profA.primaryColor : 'rgba(255,255,255,0.18)';
    if (cardB) cardB.style.borderColor = profB ? profB.primaryColor : 'rgba(255,255,255,0.18)';

    // Em jogos por sets (Vôlei / Tênis de Mesa), finalizados mostram sets vencidos; ao vivo mostram pontos do set atual
    const bigA = isSetBased ? (isLive ? curSetObj.scoreA : live.scoreA) : live.scoreA;
    const bigB = isSetBased ? (isLive ? curSetObj.scoreB : live.scoreB) : live.scoreB;
    document.getElementById('telaoScoreA').textContent = isSched ? '—' : bigA;
    document.getElementById('telaoScoreB').textContent = isSched ? '—' : bigB;

    const clockCap = document.getElementById('telaoClockCaption');
    const clockEl = document.getElementById('telaoClock');
    const periodEl = document.getElementById('telaoPeriodLabel');

    if (isSched) {
      if (clockCap) clockCap.textContent = 'HORÁRIO PROGRAMADO';
      clockEl.textContent = live.time || '—';
      periodEl.textContent = `${getDayShort(live.day)} • ${live.venue}`;
    } else if (isFinal) {
      if (clockCap) clockCap.textContent = live.woWinner ? 'RESULTADO W.O.' : 'FIM DE JOGO';
      clockEl.textContent = live.woWinner ? 'W.O.' : 'FINAL';
      periodEl.textContent = isSetBased
        ? `SETS FINAIS: ${live.scoreA} × ${live.scoreB}`
        : `${getDayShort(live.day)} • ${live.venue}`;
    } else {
      if (clockCap) clockCap.textContent = 'CRONÔMETRO';
      clockEl.textContent = formatClock(live.clockSeconds);
      periodEl.textContent = isSetBased
        ? `${live.period}º SET • SETS: ${live.scoreA} × ${live.scoreB}`
        : `${live.period}º TEMPO`;
    }

    const stopBadge = document.getElementById('telaoStoppageBadge');
    if (stopBadge) {
      const stopMap = live.stoppageByPeriod || {};
      const curStopSec = Number(live.stoppageSeconds || stopMap[live.period] || 0);
      const stopMin = Math.round(curStopSec / 60);
      if (stopMin > 0 && !isSched) {
        stopBadge.style.display = 'block';
        stopBadge.innerHTML = `<span class="ref-stoppage-badge">⏱️ +${stopMin} MIN ACRÉSCIMO</span>`;
      } else {
        stopBadge.style.display = 'none';
        stopBadge.innerHTML = '';
      }
    }

    // Banner ⭐ Destaque da Partida (MVP) quando finalizada
    const mvpBanner = document.getElementById('telaoMvpBanner');
    if (mvpBanner) {
      if (isFinal && live.mvp && live.mvp.athleteName) {
        mvpBanner.style.display = 'block';
        mvpBanner.innerHTML = `<span class="telao-mvp-pill">⭐ DESTAQUE DA PARTIDA (MVP): ${escapeHtml(live.mvp.athleteName)} • ${escapeHtml(formatTeamLabel(state, live.mvp.team || '', { short: true }))}</span>`;
      } else {
        mvpBanner.style.display = 'none';
        mvpBanner.innerHTML = '';
      }
    }

    // Pênaltis / Tiros de 7m / Lances Livres
    const penBox = document.getElementById('telaoPenaltyBox');
    if (penBox) {
      if (live.penalties && live.penalties.active) {
        const pe = evaluatePenaltyShootout(live.penalties, live.teamA, live.teamB, live.modality);
        const dotsHtml = (kicks) => {
          const total = Math.max(pe.regularKicks, kicks.length);
          let out = '';
          for (let i = 0; i < total; i++) {
            const k = kicks[i];
            if (k) out += `<span class="penalty-dot ${k.scored ? 'goal' : 'miss'}">${k.scored ? '✓' : '✕'}</span>`;
            else out += `<span class="penalty-dot">${i + 1}</span>`;
          }
          return out;
        };
        penBox.innerHTML = `
          <div class="telao-penalty-box">
            <div style="font-size:0.9rem;font-weight:900;color:#FDE047;letter-spacing:0.08em;margin-bottom:0.55rem;">
              ${pe.cfg.icon} ${escapeHtml(pe.cfg.title.toUpperCase())}${pe.inSuddenDeath ? ' • ALTERNADAS' : ''} — ${pe.goalsA} × ${pe.goalsB}
            </div>
            <div style="display:grid;grid-template-columns:1fr auto 1fr;gap:1rem;align-items:center;">
              <div>
                <div style="font-size:0.82rem;font-weight:800;color:#93C5FD;margin-bottom:0.25rem;">${escapeHtml(live.teamA)} (${pe.goalsA})</div>
                <div class="penalty-dots">${dotsHtml(pe.kicksA)}</div>
              </div>
              <div class="text-mono" style="font-size:1.5rem;font-weight:900;color:#fff;">${pe.goalsA} × ${pe.goalsB}</div>
              <div>
                <div style="font-size:0.82rem;font-weight:800;color:#FDE047;margin-bottom:0.25rem;">${escapeHtml(live.teamB)} (${pe.goalsB})</div>
                <div class="penalty-dots">${dotsHtml(pe.kicksB)}</div>
              </div>
            </div>
          </div>
        `;
      } else {
        penBox.innerHTML = '';
      }
    }

    // Timers ativos de Cartão Azul (2:00) e Vermelho (3:00)
    currentMatchLive = live;
    renderCardTimersDom(live);

    // Parciais
    const ps = live.periodScores || [];
    document.getElementById('telaoPeriodsBox').innerHTML = ps.length && !isSched
      ? ps.map((p) => `<div style="display:flex;justify-content:space-between;padding:0.28rem 0;border-bottom:1px solid rgba(255,255,255,0.08);"><span>${p.period}º ${isVolley ? 'Set' : 'Tempo'}</span><strong class="text-mono">${p.scoreA} × ${p.scoreB}</strong></div>`).join('')
      : `<span style="color:#94A3B8;">${isSched ? 'Partida ainda não iniciada' : 'Aguardando parciais...'}</span>`;

    // Últimos lances
    const evs = live.events || [];
    document.getElementById('telaoEventsBox').innerHTML = evs.length
      ? [...evs].reverse().slice(0, 5).map((e) => `
          <div style="background:rgba(255,255,255,0.06);padding:0.45rem 0.65rem;border-radius:10px;">
            <strong class="text-mono" style="color:#FDE047;">[${escapeHtml(e.minute)}]</strong>
            <strong>${escapeHtml(e.team)}</strong> — ${escapeHtml(e.type.replace(/_/g, ' ').toUpperCase())}
            <div style="font-size:0.78rem;color:#CBD5E1;">${escapeHtml(e.athleteName || '')}</div>
          </div>
        `).join('')
      : `<span style="color:#94A3B8;">${isSched ? 'Aguardando início da partida...' : 'Nenhum lance registrado.'}</span>`;

    // Top 3 Ranking Geral lateral
    const rank = computeGeneralStandings(state);
    document.getElementById('telaoTopRank').innerHTML = rank.slice(0, 3).map((r, i) => `
      <div style="display:flex;justify-content:space-between;align-items:center;background:rgba(255,255,255,0.06);padding:0.4rem 0.65rem;border-radius:8px;">
        <span>${i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} <strong>${escapeHtml(r.className)}</strong></span>
        <strong class="text-mono" style="color:#34D399;">${r.totalPts} pts</strong>
      </div>
    `).join('');
  }

  function renderStandingsSlide(state) {
    const mainGrid = document.getElementById('telaoMainGrid');
    const summaryStage = document.getElementById('telaoSummaryStage');
    mainGrid.style.display = 'none';
    summaryStage.hidden = false;
    summaryStage.classList.remove('telao-slide-enter');
    void summaryStage.offsetWidth;
    summaryStage.classList.add('telao-slide-enter');

    applyTheme('Handebol', '', 'theme-handebol');
    document.getElementById('telaoArenaMeta').textContent = 'CLASSIFICAÇÃO GERAL & QUADRO DE MEDALHAS • TEMPO REAL';

    const rankAll = computeGeneralStandings(state);
    const rank67 = rankAll.filter((r) => r.category === '6º/7º').slice(0, 6);
    const rank89 = rankAll.filter((r) => r.category === '8º/9º').slice(0, 6);

    const renderCatList = (list) => list.length ? list.map((r, i) => `
      <div class="telao-rank-row ${i === 0 ? 'is-first' : ''}">
        <div class="flex-row" style="gap:0.65rem;align-items:center;">
          <span style="font-size:1.2rem;min-width:30px;text-align:center;font-weight:900;">${i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}º`}</span>
          <div>${renderTeamInlineHtml(state, r.className, { size: 'sm', dark: true })}</div>
        </div>
        <div class="flex-row" style="gap:0.75rem;align-items:center;font-size:0.86rem;color:#CBD5E1;">
          <span>🥇${r.gold} 🥈${r.silver} 🥉${r.bronze}</span>
          <strong class="text-mono" style="font-size:1.3rem;color:#34D399;min-width:74px;text-align:right;">${r.totalPts} pts</strong>
        </div>
      </div>
    `).join('') : '<div style="color:#94A3B8;">Sem pontuações nesta categoria.</div>';

    summaryStage.innerHTML = `
      <div class="telao-summary-head">
        <span class="telao-summary-badge">🏆 Quadro Geral JIP 2027</span>
        <h2 class="telao-summary-title">Classificação Geral por Categoria</h2>
      </div>
      <div class="telao-summary-grid-2">
        <div class="telao-summary-panel">
          <h3><span>Categoria 6º e 7º Ano</span><span style="font-size:0.78rem;color:#FDE047;">TOP 6</span></h3>
          <div class="telao-rank-list">${renderCatList(rank67)}</div>
        </div>
        <div class="telao-summary-panel">
          <h3><span>Categoria 8º e 9º Ano</span><span style="font-size:0.78rem;color:#FDE047;">TOP 6</span></h3>
          <div class="telao-rank-list">${renderCatList(rank89)}</div>
        </div>
      </div>
    `;
  }

  function renderScoreFairPlaySlide(state) {
    const mainGrid = document.getElementById('telaoMainGrid');
    const summaryStage = document.getElementById('telaoSummaryStage');
    mainGrid.style.display = 'none';
    summaryStage.hidden = false;
    summaryStage.classList.remove('telao-slide-enter');
    void summaryStage.offsetWidth;
    summaryStage.classList.add('telao-slide-enter');

    applyTheme('Basquetebol', '', 'theme-basquete');
    document.getElementById('telaoArenaMeta').textContent = 'SCORE, ARTILHARIA, DESTAQUES MVP & TROFÉU FAIR PLAY';

    const topSoc = computeTopScorers(state, { modality: 'Futebol Society' }).slice(0, 3);
    const topBsk = computeTopScorers(state, { modality: 'Basquetebol' }).slice(0, 3);
    const topMvp = computeMatchMvpRanking(state, {}).slice(0, 4);
    const fp = computeFairPlayRanking(state, {});

    const scorerRows = (list) => list.length ? list.map((r, i) => `
      <div class="telao-rank-row ${i === 0 ? 'is-first' : ''}">
        <div>
          <strong style="font-size:0.96rem;color:#fff;">${i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} #${escapeHtml(r.number)} ${escapeHtml(r.fullName)}</strong>
          <div style="font-size:0.78rem;color:#CBD5E1;">${escapeHtml(formatTeamLabel(state, r.team, { short: true }))}</div>
        </div>
        <strong class="text-mono" style="font-size:1.25rem;color:#FDE047;">${r.points} ${escapeHtml(r.unitLabel)}</strong>
      </div>
    `).join('') : '<div style="color:#94A3B8;font-size:0.86rem;">Sem marcações registradas ainda.</div>';

    const fpCard = (catLabel, leader) => `
      <div class="telao-rank-row is-first" style="padding:0.8rem 1rem;">
        <div>
          <div style="font-size:0.74rem;font-weight:800;color:#FDE047;letter-spacing:0.06em;text-transform:uppercase;">🤝 Troféu Fair Play • ${catLabel}</div>
          <div style="margin-top:0.25rem;">${leader ? renderTeamInlineHtml(state, leader.className, { size: 'sm', dark: true }) : '<span style="color:#94A3B8;">Aguardando jogos</span>'}</div>
        </div>
        ${leader ? `<div style="text-align:right;"><strong class="text-mono" style="font-size:1.2rem;color:#34D399;">${leader.totalCards} cartões</strong><div style="font-size:0.74rem;color:#CBD5E1;">${leader.matchesPlayed} jogos • Índice ${leader.fairPlayIndex.toFixed(2)}</div></div>` : ''}
      </div>
    `;

    summaryStage.innerHTML = `
      <div class="telao-summary-head">
        <span class="telao-summary-badge">⭐ Score &amp; Disciplina JIP 2027</span>
        <h2 class="telao-summary-title">Artilheiros, Cestinhas, MVPs &amp; Troféu Fair Play</h2>
      </div>
      <div class="telao-summary-grid-2">
        <div class="telao-summary-panel">
          <h3><span>⚽ Artilharia Society &amp; 🏀 Cestinhas</span></h3>
          <div style="font-size:0.76rem;color:#93C5FD;font-weight:800;margin-bottom:0.35rem;text-transform:uppercase;">Futebol Society</div>
          <div class="telao-rank-list" style="margin-bottom:0.75rem;">${scorerRows(topSoc)}</div>
          <div style="font-size:0.76rem;color:#FDE047;font-weight:800;margin-bottom:0.35rem;text-transform:uppercase;">Basquetebol</div>
          <div class="telao-rank-list">${scorerRows(topBsk)}</div>
        </div>

        <div class="telao-summary-panel">
          <h3><span>🤝 Troféu Fair Play &amp; ⭐ Líderes MVP</span></h3>
          <div class="telao-rank-list" style="margin-bottom:0.85rem;">
            ${fpCard('6º/7º Ano', fp.best67)}
            ${fpCard('8º/9º Ano', fp.best89)}
          </div>
          <div style="font-size:0.76rem;color:#FDE047;font-weight:800;margin-bottom:0.35rem;text-transform:uppercase;">⭐ Mais Votados — Destaque da Partida (MVP)</div>
          <div class="telao-rank-list">
            ${topMvp.length ? topMvp.map((m, i) => `
              <div class="telao-rank-row ${i === 0 ? 'is-first' : ''}">
                <span><strong>${i + 1}º</strong> #${escapeHtml(m.number)} ${escapeHtml(m.fullName)} <small style="color:#CBD5E1;">(${escapeHtml(m.team)})</small></span>
                <strong class="text-mono" style="color:#FDE047;">⭐ ${m.votes}x</strong>
              </div>
            `).join('') : '<div style="color:#94A3B8;font-size:0.86rem;">Sem votos de MVP ainda.</div>'}
          </div>
        </div>
      </div>
    `;
  }

  function renderCurrentSlide(incomingLive = null, animate = false) {
    const state = window.JIPDB.getState();
    if (!state) return;

    slideDeck = buildSlideDeck(state);
    if (!slideDeck.length) return;
    if (slideIndex >= slideDeck.length) slideIndex = 0;

    const current = slideDeck[slideIndex];
    if (current.type === 'standings') {
      currentMatchLive = null;
      renderStandingsSlide(state);
    } else if (current.type === 'score_fairplay') {
      currentMatchLive = null;
      renderScoreFairPlaySlide(state);
    } else {
      const liveObj = buildMatchLiveObject(state, current.matchId, incomingLive);
      if (liveObj) renderMatchSlide(state, liveObj, animate);
    }

    updateTicker(state);
    updateSlideHud();
  }

  // Tick de 1 segundo: atualiza cronômetros de Cartão Azul (2:00), Recomposição Vermelho (3:00),
  // cronômetro ativo da partida e contagem regressiva de 30s do Modo Slides
  setInterval(() => {
    if (currentMatchLive && currentMatchLive.status === 'ao_vivo') {
      let timersDirty = false;
      if (currentMatchLive.clockRunning && currentMatchLive.clockSeconds > 0) {
        currentMatchLive.clockSeconds--;
        const clkEl = document.getElementById('telaoClock');
        if (clkEl) clkEl.textContent = formatClock(currentMatchLive.clockSeconds);
      }
      if (currentMatchLive.blueCardTimers && currentMatchLive.blueCardTimers.length) {
        currentMatchLive.blueCardTimers.forEach((bt) => {
          if (bt.remaining > 0) {
            bt.remaining--;
            timersDirty = true;
            if (bt.remaining === 0 && soundEnabled && window.JIPAudio) window.JIPAudio.whistle();
          }
        });
        currentMatchLive.blueCardTimers = currentMatchLive.blueCardTimers.filter((bt) => bt.remaining > 0);
      }
      if (currentMatchLive.redCardTimers && currentMatchLive.redCardTimers.length) {
        currentMatchLive.redCardTimers.forEach((rt) => {
          if (rt.remaining > 0) {
            rt.remaining--;
            timersDirty = true;
            if (rt.remaining === 0 && soundEnabled && window.JIPAudio) window.JIPAudio.whistle();
          }
        });
        currentMatchLive.redCardTimers = currentMatchLive.redCardTimers.filter((rt) => rt.remaining > 0);
      }
      if (timersDirty) {
        // Mantém estado local da partida sincronizado para que ao voltar ao slide o tempo continue coerente
        const st = window.JIPDB.getState();
        const mRef = st && (st.matches || []).find((x) => x.id === currentMatchLive.matchId);
        if (mRef) {
          mRef.blueCardTimers = currentMatchLive.blueCardTimers.map((t) => ({ ...t }));
          mRef.redCardTimers = currentMatchLive.redCardTimers.map((t) => ({ ...t }));
        }
        renderCardTimersDom(currentMatchLive);
      }
    }

    if (!manualMatchId) {
      slideRemainingSec--;
      if (slideRemainingSec <= 0) {
        slideRemainingSec = SLIDE_DURATION_SEC;
        slideIndex = slideDeck.length ? (slideIndex + 1) % slideDeck.length : 0;
        renderCurrentSlide(null, true);
      } else {
        updateSlideHud();
      }
    }
  }, 1000);

  const modePickEl = document.getElementById('telaoMatchPick');
  if (modePickEl) {
    modePickEl.addEventListener('change', (e) => {
      const val = e.target.value;
      manualMatchId = val === 'slides' ? null : val;
      slideIndex = 0;
      slideRemainingSec = SLIDE_DURATION_SEC;
      renderCurrentSlide(null, true);
    });
  }

  document.getElementById('btnEnableSound').addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    if (soundEnabled) {
      window.JIPAudio.unlock();
      window.JIPAudio.point();
    }
    document.getElementById('btnEnableSound').textContent = soundEnabled ? '🔊 Som Ativo' : '🔇 Som Mudo';
  });

  document.getElementById('btnFullscreen').addEventListener('click', () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  });

  // Escuta tempo real (WebSocket + BroadcastChannel)
  window.JIPDB.subscribe((evType, payload) => {
    if (evType === 'LIVE_EVENT' && payload) {
      const current = slideDeck[slideIndex];
      const showingSameMatch = current && current.type === 'match' && payload.liveState && payload.liveState.matchId === current.matchId;
      if (showingSameMatch || (manualMatchId && payload.liveState && payload.liveState.matchId === manualMatchId)) {
        renderCurrentSlide(payload.liveState, false);
      }
      if (payload.payload) {
        if (!manualMatchId || (payload.liveState && payload.liveState.matchId === manualMatchId)) {
          triggerPopup({ ...payload.payload, ts: payload.timestamp });
        }
      }
    } else {
      const st = window.JIPDB.getState();
      if (st) populateModeSelector(st);
      renderCurrentSlide(null, false);
    }
  });

  // Fallback de sincronização HTTP (endpoint público somente-leitura para Modo Telão)
  setInterval(() => {
    if (window.JIPDB.isServerOnline()) {
      window.JIPDB.pullPublicLive();
    }
  }, 1800);

  populateModeSelector(window.JIPDB.getState());
  renderCurrentSlide(null, false);
})();

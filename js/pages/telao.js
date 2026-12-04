/**
 * Tela 10: Modo Telão (telao.html)
 * Espelhamento em Tempo Real (WS + BroadcastChannel + HTTP Sync) • Temas Dinâmicos • Pop-ups & Web Audio API
 */
(async function () {
  'use strict';

  // Telão pode abrir direto no projetor da arena sem travar na tela de login
  await window.JIPAuth.bootPage({ pageFile: 'telao.html', skipAuth: true });

  const { escapeHtml } = window.JIPAuth;
  const { getModalityConfig, computeGeneralStandings, computeGincanaRanking, formatClock, getTeamProfile, formatTeamLabel, evaluatePenaltyShootout } = window.JIPRules;

  const SPORT_ICONS = {
    'Basquetebol': '🏀',
    'Futebol Society': '⚽',
    'Handebol': '🤾',
    'Voleibol': '🏐',
    'Queimada': '🔥',
    'FIFA': '🎮'
  };

  let soundEnabled = false;
  let lastPopupKey = '';
  let popupTimer = null;
  let forcedMatchId = new URLSearchParams(window.location.search).get('match') || null;

  function applyTheme(modality, venue) {
    const stage = document.getElementById('telaoStage');
    const cfg = getModalityConfig(modality);
    let theme = cfg.theme || 'handebol';
    if (venue === 'Campo') theme = 'campo';
    else if (modality === 'Futebol Society' && venue !== 'Campo') theme = 'futsal';
    stage.className = `telao-stage theme-${theme}`;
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

  function populateSelector() {
    const state = window.JIPDB.getState();
    const sel = document.getElementById('telaoMatchPick');
    const matches = (state.matches || []).filter((m) => !m.teamA.startsWith('A definir'));
    sel.innerHTML = `<option value="auto">🔄 Automático (Espelho ao Vivo)</option>` +
      matches.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.id)} • ${escapeHtml(m.modality)}: ${escapeHtml(formatTeamLabel(state, m.teamA, { short: true }))} × ${escapeHtml(formatTeamLabel(state, m.teamB, { short: true }))}</option>`).join('');
    sel.value = forcedMatchId || 'auto';
  }

  function renderTelao(incomingLive = null) {
    const state = window.JIPDB.getState();
    let live = incomingLive || state.liveState;

    if (forcedMatchId && forcedMatchId !== 'auto') {
      const m = (state.matches || []).find((x) => x.id === forcedMatchId);
      if (m) {
        live = {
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
          stoppageByPeriod: m.stoppageByPeriod || {},
          penalties: m.penalties || null,
          periodScores: m.periodScores || [],
          blueCardTimers: (m.blueCardTimers || []).filter((t) => t.remaining > 0),
          redCardTimers: (m.redCardTimers || []).filter((t) => t.remaining > 0),
          events: (m.events || []).slice(-6)
        };
      }
    }

    if (!live) {
      const fallback = (state.matches || [])[0];
      if (!fallback) return;
      live = {
        matchId: fallback.id, venue: fallback.venue, modality: fallback.modality, phase: fallback.phase,
        teamA: fallback.teamA, teamB: fallback.teamB, scoreA: fallback.scoreA, scoreB: fallback.scoreB,
        period: fallback.currentPeriod, clockSeconds: fallback.clockSeconds, periodScores: fallback.periodScores,
        blueCardTimers: [], events: fallback.events || []
      };
    }

    applyTheme(live.modality, live.venue);
    const icon = SPORT_ICONS[live.modality] || '🏆';
    const isVolley = live.modality === 'Voleibol';

    const curSetObj = isVolley
      ? ((live.periodScores || []).find((p) => Number(p.period) === Number(live.period)) || { scoreA: 0, scoreB: 0 })
      : null;

    const profA = getTeamProfile(state, live.teamA);
    const profB = getTeamProfile(state, live.teamB);

    document.getElementById('telaoArenaMeta').textContent = `${live.venue.toUpperCase()} • ${live.phase.toUpperCase()} • ${live.matchId}`;
    document.getElementById('telaoSportBadge').textContent = `${icon} ${live.modality.toUpperCase()} • ${live.period}º ${isVolley ? 'SET' : 'TEMPO'}`;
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
    document.getElementById('telaoScoreA').textContent = isVolley ? curSetObj.scoreA : live.scoreA;
    document.getElementById('telaoScoreB').textContent = isVolley ? curSetObj.scoreB : live.scoreB;
    document.getElementById('telaoClock').textContent = formatClock(live.clockSeconds);
    document.getElementById('telaoPeriodLabel').textContent = isVolley
      ? `${live.period}º SET • SETS: ${live.scoreA} × ${live.scoreB}`
      : `${live.period}º TEMPO`;

    const stopBadge = document.getElementById('telaoStoppageBadge');
    if (stopBadge) {
      const stopMap = live.stoppageByPeriod || {};
      const curStopSec = Number(live.stoppageSeconds || stopMap[live.period] || 0);
      const stopMin = Math.round(curStopSec / 60);
      if (stopMin > 0) {
        stopBadge.style.display = 'block';
        stopBadge.innerHTML = `<span class="ref-stoppage-badge">⏱️ +${stopMin} MIN ACRÉSCIMO</span>`;
      } else {
        stopBadge.style.display = 'none';
        stopBadge.innerHTML = '';
      }
    }

    // Modo Pênaltis / Tiros de 7m / Lances Livres no Telão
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

    // Cartões Azuis (2:00) e Recomposição de Vermelho (3:00) ativos
    const blues = (live.blueCardTimers || []).filter((t) => t.remaining > 0);
    const reds = (live.redCardTimers || []).filter((t) => t.remaining > 0);
    document.getElementById('telaoBlueTimers').innerHTML =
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

    // Parciais
    const ps = live.periodScores || [];
    document.getElementById('telaoPeriodsBox').innerHTML = ps.length
      ? ps.map((p) => `<div style="display:flex;justify-content:space-between;padding:0.28rem 0;border-bottom:1px solid rgba(255,255,255,0.08);"><span>${p.period}º ${isVolley ? 'Set' : 'Tempo'}</span><strong class="text-mono">${p.scoreA} × ${p.scoreB}</strong></div>`).join('')
      : '<span style="color:#94A3B8;">Aguardando parciais...</span>';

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
      : '<span style="color:#94A3B8;">Aguardando primeiros lances...</span>';

    // Top 3 Ranking Geral + Ticker
    const rank = computeGeneralStandings(state);
    document.getElementById('telaoTopRank').innerHTML = rank.slice(0, 3).map((r, i) => `
      <div style="display:flex;justify-content:space-between;align-items:center;background:rgba(255,255,255,0.06);padding:0.4rem 0.65rem;border-radius:8px;">
        <span>${i === 0 ? '🥇' : i === 1 ? '🥈' : '🥉'} <strong>${escapeHtml(r.className)}</strong></span>
        <strong class="text-mono" style="color:#34D399;">${r.totalPts} pts</strong>
      </div>
    `).join('');

    const gincana = computeGincanaRanking(state.gincana || {});
    const totalKg = gincana.reduce((s, x) => s + x.totalKg, 0);
    const finMatches = (state.matches || []).filter((m) => m.status === 'finalizada').slice(-5);
    const resultsText = finMatches.map((m) => `${m.modality}: ${m.teamA} ${m.scoreA}×${m.scoreB} ${m.teamB}`).join('  •  ');
    const leader = rank[0];

    const activeArenas = (window.JIPRules.VENUES || []).length;
    document.getElementById('telaoTicker').textContent =
      `🏆 JIP 2027 COLÉGIO POLIEDRO (14 A 17 DE SETEMBRO)  •  🥇 LÍDER GERAL: ${leader ? `${leader.className} (${leader.totalPts} PTS)` : '—'}  •  🤝 GINCANA SOLIDÁRIA: ${totalKg.toFixed(1)} KG ARRECADADOS (LÍDER: ${gincana[0] ? gincana[0].className : '—'})  •  📊 ÚLTIMOS RESULTADOS: ${resultsText || `Jogos em andamento nas ${activeArenas} arenas!`}  •  FAIR PLAY E RESPEITO EM QUADRA!`;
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

  document.getElementById('telaoMatchPick').addEventListener('change', (e) => {
    forcedMatchId = e.target.value === 'auto' ? null : e.target.value;
    renderTelao();
  });

  // Escuta tempo real (WebSocket + BroadcastChannel)
  window.JIPDB.subscribe((evType, payload) => {
    if (evType === 'LIVE_EVENT' && payload) {
      if (!forcedMatchId || (payload.liveState && payload.liveState.matchId === forcedMatchId)) {
        renderTelao(payload.liveState);
        if (payload.payload) {
          triggerPopup({ ...payload.payload, ts: payload.timestamp });
        }
      }
    } else {
      populateSelector();
      renderTelao();
    }
  });

  // Fallback de sincronização HTTP (endpoint público somente-leitura para Modo Telão)
  setInterval(() => {
    if (window.JIPDB.isServerOnline()) {
      window.JIPDB.pullPublicLive();
    }
  }, 1800);

  populateSelector();
  renderTelao();
})();

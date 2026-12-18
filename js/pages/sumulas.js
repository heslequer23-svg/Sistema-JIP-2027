/**
 * Tela 6: Súmulas Oficiais (sumulas.html)
 * KPIs + Filtros Avançados + Modal Completo 7 Abas + Impressão A4 + Retificação Master
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'sumulas.html', requiredPerm: 'view_sumulas' });
  if (!boot.allowed) return;

  const { escapeHtml, can, toast } = window.JIPAuth;
  const { MODALIDADES, VENUES, getTeamProfile, formatTeamLabel, renderTeamInlineHtml } = window.JIPRules;

  function refreshCatalogSelects() {
    const sSport = document.getElementById('sSport');
    const sVenue = document.getElementById('sVenue');
    const prevS = sSport.value || 'all';
    const prevV = sVenue.value || 'all';
    sSport.innerHTML = '<option value="all">Todos os Esportes</option>' +
      MODALIDADES.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');
    sVenue.innerHTML = '<option value="all">Todas as Arenas</option>' +
      VENUES.map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`).join('');
    sSport.value = (prevS === 'all' || MODALIDADES.some((m) => m.id === prevS)) ? prevS : 'all';
    sVenue.value = (prevV === 'all' || VENUES.includes(prevV)) ? prevV : 'all';
  }
  refreshCatalogSelects();

  let currentMatchId = null;
  let currentTab = 'resumo';

  function getWinnerLabel(m) {
    if (m.status !== 'finalizada') return 'Partida em andamento / não encerrada';
    if (m.woWinner) return `${m.woWinner} (Vitória por W.O.)`;
    if (m.scoreA > m.scoreB) return m.teamA;
    if (m.scoreB > m.scoreA) return m.teamB;
    if (m.penalties && m.penalties.winner) {
      const pe = window.JIPRules.evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality);
      return `${m.penalties.winner} (${pe.cfg.shortLabel}: ${pe.goalsA}×${pe.goalsB})`;
    }
    return 'Empate Oficial';
  }

  function render() {
    const state = window.JIPDB.getState();
    const matches = state.matches || [];
    const finalized = matches.filter((m) => m.status === 'finalizada');

    // Modalidade mais disputada
    const modCount = {};
    matches.forEach((m) => { modCount[m.modality] = (modCount[m.modality] || 0) + 1; });
    const topMod = Object.entries(modCount).sort((a, b) => b[1] - a[1])[0];

    const lastFin = [...finalized].sort((a, b) => String(b.finalizedAt || '').localeCompare(String(a.finalizedAt || '')))[0];

    document.getElementById('sumulasKpis').innerHTML = `
      <div class="kpi-card navy">
        <div class="kpi-label">Total de Súmulas</div>
        <div class="kpi-value">${matches.length}</div>
        <div class="kpi-foot">Registros no arquivo oficial do JIP 2027</div>
      </div>
      <div class="kpi-card emerald">
        <div class="kpi-label">Jogos Finalizados</div>
        <div class="kpi-value">${finalized.length}</div>
        <div class="kpi-foot">${matches.filter((m) => m.status === 'ao_vivo').length} em andamento • ${matches.filter((m) => m.status === 'agendada').length} agendados</div>
      </div>
      <div class="kpi-card gold">
        <div class="kpi-label">Modalidade Mais Disputada</div>
        <div class="kpi-value" style="font-size:1.35rem;">${topMod ? escapeHtml(topMod[0]) : '—'}</div>
        <div class="kpi-foot">${topMod ? `${topMod[1]} confrontos registrados` : ''}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Último Confronto Encerrado</div>
        <div class="kpi-value" style="font-size:1.2rem;">${lastFin ? `${escapeHtml(lastFin.teamA)} ${lastFin.scoreA}×${lastFin.scoreB} ${escapeHtml(lastFin.teamB)}` : '—'}</div>
        <div class="kpi-foot">${lastFin ? `${escapeHtml(lastFin.modality)} • ${escapeHtml(lastFin.venue)}` : 'Nenhum encerrado'}</div>
      </div>
    `;

    // Filtragem
    const q = document.getElementById('sSearch').value.trim().toLowerCase();
    const fSport = document.getElementById('sSport').value;
    const fGender = document.getElementById('sGender').value;
    const fPhase = document.getElementById('sPhase').value;
    const fVenue = document.getElementById('sVenue').value;

    const athById = new Map((state.athletes || []).map((a) => [a.id, a]));

    const filtered = matches.filter((m) => {
      if (fSport !== 'all' && m.modality !== fSport) return false;
      if (fGender !== 'all' && m.gender !== fGender) return false;
      if (fPhase !== 'all' && m.phase !== fPhase) return false;
      if (fVenue !== 'all' && m.venue !== fVenue) return false;
      if (q) {
        const presentNames = [...(m.presentA || []), ...(m.presentB || [])]
          .map((id) => (athById.get(id) ? athById.get(id).fullName : ''))
          .join(' ');
        const eventNames = (m.events || []).map((e) => e.athleteName || '').join(' ');
        const pA = getTeamProfile(state, m.teamA);
        const pB = getTeamProfile(state, m.teamB);
        const hay = `${m.id} ${m.teamA} ${m.teamB} ${pA ? pA.teamName : ''} ${pB ? pB.teamName : ''} ${m.modality} ${m.referee} ${presentNames} ${eventNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => (a.status === 'finalizada' ? -1 : 1) || `${b.day}${b.time}`.localeCompare(`${a.day}${a.time}`));

    const tbody = document.getElementById('sumulasTableBody');
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;padding:2rem;color:var(--text-muted);">Nenhuma súmula encontrada para os filtros aplicados.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered.map((m) => {
      const stBadge = m.status === 'finalizada'
        ? '<span class="chip chip-done"> Finalizada</span>'
        : m.status === 'ao_vivo'
          ? '<span class="chip chip-live">● Ao Vivo</span>'
          : '<span class="chip chip-sched">Agendada</span>';

      return `
        <tr>
          <td class="text-mono"><strong>${escapeHtml(m.id)}</strong></td>
          <td>${escapeHtml(m.day.slice(5))} • ${escapeHtml(m.time)}</td>
          <td><strong>${escapeHtml(m.modality)}</strong></td>
          <td>${escapeHtml(m.phase)}</td>
          <td>${renderTeamInlineHtml(state, m.teamA, { size: 'xs' })} × ${renderTeamInlineHtml(state, m.teamB, { size: 'xs' })}</td>
          <td class="text-mono"><strong>${m.scoreA} × ${m.scoreB}</strong>${m.penalties && m.penalties.active ? (() => { const pe = window.JIPRules.evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality); return ` <span class="chip chip-gold" style="font-size:0.68rem;">${escapeHtml(pe.cfg.shortLabel)} ${pe.goalsA}×${pe.goalsB}</span>`; })() : ''}${m.woWinner ? ' <span class="chip chip-wo">W.O.</span>' : ''}</td>
          <td>${escapeHtml(m.venue)}</td>
          <td>${stBadge}</td>
          <td style="text-align:right;">
            <button type="button" class="btn btn-sm btn-primary" data-open-sumula="${escapeHtml(m.id)}">${window.JIPIcons?JIPIcons.svg('file',15):''} Abrir 7 Abas</button>
          </td>
        </tr>
      `;
    }).join('');

    tbody.querySelectorAll('[data-open-sumula]').forEach((btn) => {
      btn.addEventListener('click', () => openSumulaModal(btn.getAttribute('data-open-sumula')));
    });
  }

  function openSumulaModal(matchId) {
    const state = window.JIPDB.getState();
    const m = state.matches.find((x) => x.id === matchId);
    if (!m) return;

    currentMatchId = matchId;
    currentTab = 'resumo';
    document.getElementById('sumulaModalTitle').textContent = `Súmula Oficial ${m.id} — ${m.teamA} × ${m.teamB}`;
    document.getElementById('sumulaModalSub').textContent = `${m.modality} • ${m.phase} • ${m.venue} • ${m.day} às ${m.time}`;

    const btnRect = document.getElementById('btnRectifySumula');
    btnRect.style.display = (can('rectify_sumula') && m.status === 'finalizada') ? 'inline-flex' : 'none';

    document.querySelectorAll('#sumulaTabs .tab-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tab') === 'resumo');
    });

    renderTab();
    document.getElementById('sumulaModal').classList.add('open');
  }

  function renderTab() {
    const state = window.JIPDB.getState();
    const m = state.matches.find((x) => x.id === currentMatchId);
    if (!m) return;

    const athById = new Map((state.athletes || []).map((a) => [a.id, a]));
    const container = document.getElementById('sumulaTabContent');

    if (currentTab === 'resumo') {
      const penRes = (m.penalties && m.penalties.active)
        ? window.JIPRules.evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality)
        : null;
      const penSub = penRes
        ? `<div style="font-size:0.82rem;font-weight:800;color:#B45309;margin-top:0.25rem;">${penRes.cfg.icon} ${escapeHtml(penRes.cfg.shortLabel)}: ${penRes.goalsA} × ${penRes.goalsB}</div>`
        : '';
      container.innerHTML = `
        <div class="match-versus mb-2" style="padding:1.25rem;">
          <div class="team-side" style="font-size:1.35rem;">${escapeHtml(m.teamA)}</div>
          <div style="text-align:center;">
            <div class="score-pill" style="font-size:1.9rem;padding:0.4rem 1.2rem;">${m.scoreA} × ${m.scoreB}</div>
            ${penSub}
          </div>
          <div class="team-side right" style="font-size:1.35rem;">${escapeHtml(m.teamB)}</div>
        </div>
        <div class="grid-2">
          <div class="card">
            <div class="kpi-label">Vencedor Oficial</div>
            <div style="font-size:1.15rem;font-weight:900;color:var(--emerald-600);margin-top:0.25rem;">${window.JIPIcons?JIPIcons.svg('trophy',15):''} ${escapeHtml(getWinnerLabel(m))}</div>
            ${m.mvp && m.mvp.athleteName ? `<div style="margin-top:0.45rem;padding:0.35rem 0.6rem;background:#FFFBEB;border:1px solid #F59E0B;border-radius:8px;font-size:0.84rem;color:#92400E;"><strong> Destaque da Partida (MVP):</strong> ${escapeHtml(m.mvp.athleteName)} (${escapeHtml(m.mvp.team || '')})</div>` : ''}
            <div class="text-muted mt-1" style="font-size:0.84rem;">Status: <strong>${escapeHtml(m.status.toUpperCase())}</strong> ${m.finalizedAt ? `• Encerrada em ${new Date(m.finalizedAt).toLocaleString('pt-BR')}` : ''}</div>
          </div>
          <div class="card">
            <div class="kpi-label">Metadados da Partida</div>
            <div style="font-size:0.86rem;margin-top:0.35rem;">
              <div><strong>Modalidade:</strong> ${escapeHtml(m.modality)} (${escapeHtml(m.gender)})</div>
              <div><strong>Fase / Categoria:</strong> ${escapeHtml(m.phase)} • ${escapeHtml(m.category)}</div>
              <div><strong>Local / Horário:</strong> ${escapeHtml(m.venue)} • ${escapeHtml(m.day)} às ${escapeHtml(m.time)}</div>
            </div>
          </div>
        </div>
      `;
    } else if (currentTab === 'elencos') {
      const renderRoster = (teamName, ids) => {
        const list = (ids || []).map((id) => athById.get(id)).filter(Boolean);
        const fallback = list.length ? list : (state.athletes || []).filter((a) => a.className === teamName && a.modalities.includes(m.modality)).slice(0, 10);
        return `
          <div class="card">
            <h4 style="margin:0 0 0.65rem;color:var(--navy-900);">${escapeHtml(teamName)} (${fallback.length} escalados)</h4>
            <table>
              <thead><tr><th>Nº</th><th>Atleta</th><th>Gên.</th><th>Pts/Gols</th></tr></thead>
              <tbody>
                ${fallback.map((a) => {
                  const pts = (m.events || []).filter((e) => e.athleteId === a.id && e.points > 0).reduce((s, e) => s + e.points, 0);
                  return `<tr><td class="text-mono">#${escapeHtml(a.number)}</td><td>${escapeHtml(a.fullName)}</td><td>${a.gender[0]}</td><td class="text-mono"><strong>${pts}</strong></td></tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        `;
      };
      container.innerHTML = `<div class="grid-2">${renderRoster(m.teamA, m.presentA)}${renderRoster(m.teamB, m.presentB)}</div>`;
    } else if (currentTab === 'acontecimentos') {
      const evs = m.events || [];
      container.innerHTML = evs.length ? `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tempo</th><th>Período</th><th>Turma</th><th>Atleta</th><th>Evento</th><th>Obs.</th></tr></thead>
            <tbody>
              ${evs.map((e) => `
                <tr>
                  <td class="text-mono"><strong>${escapeHtml(e.minute)}</strong></td>
                  <td>${e.period}º T/Set</td>
                  <td><strong>${escapeHtml(e.team)}</strong></td>
                  <td>${escapeHtml(e.athleteName || 'Equipe')}</td>
                  <td><span class="chip chip-sport">${escapeHtml(e.type.replace(/_/g, ' ').toUpperCase())}${e.points ? ` (+${e.points})` : ''}</span></td>
                  <td class="text-muted">${escapeHtml(e.note || '—')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `<div class="alert alert-info">Nenhum acontecimento registrado nesta partida até o momento.</div>`;
    } else if (currentTab === 'cartoes') {
      const cards = (m.events || []).filter((e) => e.type.startsWith('cartao_'));
      container.innerHTML = cards.length ? `
        <div class="table-wrap">
          <table>
            <thead><tr><th>Tempo</th><th>Cartão</th><th>Turma</th><th>Atleta</th><th>Penalidade / Motivo</th></tr></thead>
            <tbody>
              ${cards.map((c) => {
                const icon = c.type === 'cartao_amarelo'
                  ? ' Amarelo'
                  : c.type === 'cartao_vermelho'
                    ? ' Vermelho'
                    : c.type === 'cartao_av_juntos'
                      ? ' A+V Juntos (Partida)'
                      : c.type === 'cartao_av_separados'
                        ? '| A+V Separados (+1 jogo)'
                        : ' Azul (2 min)';
                return `<tr><td class="text-mono">${escapeHtml(c.minute)}</td><td><strong>${icon}</strong></td><td>${escapeHtml(c.team)}</td><td>${escapeHtml(c.athleteName || '—')}</td><td>${escapeHtml(c.note || 'Infração disciplinar')}</td></tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      ` : `<div class="alert alert-success">${window.JIPIcons?JIPIcons.svg('check',15):''} Fair Play! Nenhum cartão ou penalidade disciplinar registrada nesta partida.</div>`;
    } else if (currentTab === 'periodos') {
      const ps = m.periodScores && m.periodScores.length ? m.periodScores : [{ period: 1, scoreA: m.scoreA, scoreB: m.scoreB }];
      const stopMap = m.stoppageByPeriod || {};
      const labelUnit = m.modality === 'Voleibol' ? 'Set' : 'Tempo / Período';
      const penEval = (m.penalties && m.penalties.active)
        ? window.JIPRules.evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality)
        : null;
      container.innerHTML = `
        <div class="table-wrap">
          <table>
            <thead><tr><th>${labelUnit}</th><th>${escapeHtml(m.teamA)}</th><th>${escapeHtml(m.teamB)}</th><th>Acréscimos</th></tr></thead>
            <tbody>
              ${ps.map((p) => {
                const sMin = Math.round(Number(stopMap[p.period] || 0) / 60);
                return `<tr><td><strong>${p.period}º ${labelUnit}</strong></td><td class="text-mono">${p.scoreA}</td><td class="text-mono">${p.scoreB}</td><td class="text-mono">${sMin > 0 ? `+${sMin} min` : '—'}</td></tr>`;
              }).join('')}
              <tr style="background:#EFF6FF;"><td><strong>PLACAR FINAL OFICIAL</strong></td><td class="text-mono"><strong>${m.scoreA}</strong></td><td class="text-mono"><strong>${m.scoreB}</strong></td><td>—</td></tr>
              ${penEval ? `<tr style="background:#FEF3C7;"><td><strong>${penEval.cfg.icon} ${escapeHtml(penEval.cfg.title)}</strong></td><td class="text-mono"><strong>${penEval.goalsA}</strong></td><td class="text-mono"><strong>${penEval.goalsB}</strong></td><td><strong>${escapeHtml(penEval.winner || 'Em andamento')}</strong></td></tr>` : ''}
            </tbody>
          </table>
        </div>
      `;
    } else if (currentTab === 'arbitragem') {
      const safeSig = (raw) => (window.JIPRules && window.JIPRules.sanitizeImageDataUrl ? window.JIPRules.sanitizeImageDataUrl(raw) : '');
      const capAUrl = m.signatures ? safeSig(m.signatures.capA) : '';
      const capBUrl = m.signatures ? safeSig(m.signatures.capB) : '';
      const sigA = capAUrl ? `<img src="${escapeHtml(capAUrl)}" alt="Assinatura Capitão A" style="max-height:85px;border:1px solid var(--border);border-radius:8px;">` : '<span class="text-muted">Pendente</span>';
      const sigB = capBUrl ? `<img src="${escapeHtml(capBUrl)}" alt="Assinatura Capitão B" style="max-height:85px;border:1px solid var(--border);border-radius:8px;">` : '<span class="text-muted">Pendente</span>';
      container.innerHTML = `
        <div class="grid-2 mb-2">
          <div class="card">
            <div class="kpi-label">Árbitro Principal</div>
            <div style="font-size:1.05rem;font-weight:800;margin-top:0.25rem;">${escapeHtml(m.referee || 'Não informado')}</div>
          </div>
          <div class="card">
            <div class="kpi-label">Anotador / Mesa</div>
            <div style="font-size:1.05rem;font-weight:800;margin-top:0.25rem;">${escapeHtml(m.scorer || 'Sala de Vidro')}</div>
          </div>
        </div>
        <div class="grid-2">
          <div class="card" style="text-align:center;">
            <div class="kpi-label mb-2">Assinatura Digital — Capitão ${escapeHtml(m.teamA)}</div>
            ${sigA}
          </div>
          <div class="card" style="text-align:center;">
            <div class="kpi-label mb-2">Assinatura Digital — Capitão ${escapeHtml(m.teamB)}</div>
            ${sigB}
          </div>
        </div>
      `;
    } else if (currentTab === 'observacoes') {
      const hist = m.rectifiedHistory || [];
      container.innerHTML = `
        <div class="card mb-2">
          <div class="kpi-label">Relatório de Normalidade e Ocorrências</div>
          <p style="margin:0.5rem 0 0;">${escapeHtml(m.observations || 'Nenhuma ocorrência anormal registrada pela arbitragem.')}</p>
        </div>
        ${hist.length ? `
          <div class="card">
            <div class="kpi-label">Histórico de Retificações (Auditoria Master)</div>
            <ul style="margin:0.5rem 0 0;padding-left:1.2rem;font-size:0.86rem;">
              ${hist.map((h) => `<li><strong>${new Date(h.at).toLocaleString('pt-BR')}</strong> — ${escapeHtml(h.by)}: ${escapeHtml(h.reason)} (${escapeHtml(h.change)})</li>`).join('')}
            </ul>
          </div>
        ` : ''}
      `;
    }
  }

  function buildAndPrintA4() {
    const state = window.JIPDB.getState();
    const m = state.matches.find((x) => x.id === currentMatchId);
    if (!m) return;

    const athById = new Map((state.athletes || []).map((a) => [a.id, a]));
    const cards = (m.events || []).filter((e) => e.type.startsWith('cartao_'));
    const listA = (m.presentA || []).map((id) => athById.get(id)).filter(Boolean);
    const listB = (m.presentB || []).map((id) => athById.get(id)).filter(Boolean);
    const penPrint = (m.penalties && m.penalties.active)
      ? window.JIPRules.evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality)
      : null;
    const stopEntries = Object.entries(m.stoppageByPeriod || {})
      .filter(([, sec]) => Math.round(Number(sec || 0) / 60) > 0)
      .map(([p, sec]) => `${p}ºT: +${Math.round(Number(sec) / 60)} min`);

    document.getElementById('a4PrintSheet').innerHTML = `
      <div class="a4-sheet">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0B2545;padding-bottom:8px;margin-bottom:10px;">
          <div>
            <strong style="font-size:14pt;color:#0B2545;">COLÉGIO POLIEDRO — SÚMULA OFICIAL JIP 2027</strong><br>
            <span style="font-size:9pt;">Ensino Fundamental Anos Finais (6º ao 9º Ano) • Documento Oficial de Arbitragem</span>
          </div>
          <div style="text-align:right;font-size:9pt;">
            <strong>Código: ${escapeHtml(m.id)}</strong><br>
            ${escapeHtml(m.day)} às ${escapeHtml(m.time)} • ${escapeHtml(m.venue)}
          </div>
        </div>

        <table style="margin-bottom:10px;">
          <thead><tr><th>Modalidade</th><th>Fase</th><th>Equipe A</th><th>Placar Final</th><th>Equipe B</th><th>Vencedor Oficial</th></tr></thead>
          <tbody>
            <tr>
              <td>${escapeHtml(m.modality)}</td>
              <td>${escapeHtml(m.phase)}</td>
              <td><strong>${escapeHtml(m.teamA)}</strong></td>
              <td style="text-align:center;font-weight:900;font-size:12pt;">${m.scoreA} × ${m.scoreB}${penPrint ? `<br><span style="font-size:8.5pt;font-weight:700;">(${escapeHtml(penPrint.cfg.shortLabel)}: ${penPrint.goalsA} × ${penPrint.goalsB})</span>` : ''}${stopEntries.length ? `<br><span style="font-size:7.5pt;font-weight:600;">Acréscimos: ${escapeHtml(stopEntries.join(' | '))}</span>` : ''}</td>
              <td><strong>${escapeHtml(m.teamB)}</strong></td>
              <td><strong>${escapeHtml(getWinnerLabel(m))}</strong></td>
            </tr>
          </tbody>
        </table>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:10px;">
          <div>
            <strong>Elenco ${escapeHtml(m.teamA)} (${listA.length})</strong>
            <table>
              <thead><tr><th>Nº</th><th>Nome do Aluno</th></tr></thead>
              <tbody>${listA.slice(0, 10).map((a) => `<tr><td>#${escapeHtml(a.number)}</td><td>${escapeHtml(a.fullName)}</td></tr>`).join('') || '<tr><td colspan="2">Lista não registrada</td></tr>'}</tbody>
            </table>
          </div>
          <div>
            <strong>Elenco ${escapeHtml(m.teamB)} (${listB.length})</strong>
            <table>
              <thead><tr><th>Nº</th><th>Nome do Aluno</th></tr></thead>
              <tbody>${listB.slice(0, 10).map((a) => `<tr><td>#${escapeHtml(a.number)}</td><td>${escapeHtml(a.fullName)}</td></tr>`).join('') || '<tr><td colspan="2">Lista não registrada</td></tr>'}</tbody>
            </table>
          </div>
        </div>

        <div style="margin-bottom:10px;">
          <strong>Cartões e Ocorrências Disciplinares (${cards.length}):</strong>
          <div style="border:1px solid #CBD5E1;padding:6px;font-size:9pt;margin-top:4px;">
            ${cards.length ? cards.map((c) => `[${escapeHtml(c.minute)}] ${escapeHtml(c.type.toUpperCase())} — ${escapeHtml(c.team)} (${escapeHtml(c.athleteName)}): ${escapeHtml(c.note)}`).join('<br>') : 'Nenhuma penalidade disciplinar registrada.'}
          </div>
        </div>

        <div style="margin-bottom:14px;">
          <strong>Observações da Arbitragem (${escapeHtml(m.referee)} / Mesa: ${escapeHtml(m.scorer)}):</strong>
          <div style="border:1px solid #CBD5E1;padding:6px;font-size:9pt;margin-top:4px;">
            ${escapeHtml(m.observations || 'Partida transcorreu dentro da normalidade esportiva.')}
            ${m.mvp && m.mvp.athleteName ? `<br><strong>${window.JIPIcons?JIPIcons.svg('sparkles',15):''} Destaque da Partida (MVP):</strong> ${escapeHtml(m.mvp.athleteName)} (${escapeHtml(m.mvp.team || '')})` : ''}
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px;text-align:center;margin-top:16px;">
          <div>
            ${m.signatures && window.JIPRules.sanitizeImageDataUrl(m.signatures.capA) ? `<img src="${escapeHtml(window.JIPRules.sanitizeImageDataUrl(m.signatures.capA))}" style="height:52px;"><br>` : '<div style="height:52px;"></div>'}
            <div style="border-top:1px solid #000;padding-top:3px;font-size:8.5pt;">Capitão ${escapeHtml(m.teamA)}</div>
          </div>
          <div>
            ${m.signatures && window.JIPRules.sanitizeImageDataUrl(m.signatures.capB) ? `<img src="${escapeHtml(window.JIPRules.sanitizeImageDataUrl(m.signatures.capB))}" style="height:52px;"><br>` : '<div style="height:52px;"></div>'}
            <div style="border-top:1px solid #000;padding-top:3px;font-size:8.5pt;">Capitão ${escapeHtml(m.teamB)}</div>
          </div>
          <div>
            <div style="height:52px;"></div>
            <div style="border-top:1px solid #000;padding-top:3px;font-size:8.5pt;">Árbitro: ${escapeHtml(m.referee)}</div>
          </div>
        </div>
      </div>
    `;

    window.print();
  }

  const rectifyModal = document.getElementById('rectifySumulaModal');
  const closeRectifyModal = () => {
    if (rectifyModal) rectifyModal.classList.remove('open');
  };

  if (rectifyModal) {
    document.getElementById('closeRectifyModal').addEventListener('click', closeRectifyModal);
    document.getElementById('cancelRectifyModal').addEventListener('click', closeRectifyModal);
    rectifyModal.addEventListener('click', (e) => {
      if (e.target === rectifyModal) closeRectifyModal();
    });
    document.querySelectorAll('#rectReasonPresets [data-rect-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const inp = document.getElementById('rectReason');
        if (inp) inp.value = btn.getAttribute('data-rect-preset') || '';
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && rectifyModal.classList.contains('open')) closeRectifyModal();
    });

    document.getElementById('rectifySumulaForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!can('rectify_sumula')) return toast('Exclusivo Administrador Master.', 'error');
      const state = window.JIPDB.getState();
      const m = state.matches.find((x) => x.id === currentMatchId);
      if (!m) return;

      const newA = Math.max(0, Number(document.getElementById('rectScoreA').value) || 0);
      const newB = Math.max(0, Number(document.getElementById('rectScoreB').value) || 0);
      const reason = (document.getElementById('rectReason').value || '').trim();
      if (!reason) return toast('Justificativa obrigatória para retificação.', 'warn');

      const oldStr = `${m.scoreA}×${m.scoreB}`;
      m.scoreA = newA;
      m.scoreB = newB;
      const removeWoChk = document.getElementById('rectRemoveWo');
      if (m.woWinner && removeWoChk && removeWoChk.checked) {
        m.woWinner = null;
      }
      if (m.scoreA !== m.scoreB && m.penalties) {
        m.penalties = null;
      }
      if (state.liveState && state.liveState.matchId === m.id) {
        state.liveState.scoreA = m.scoreA;
        state.liveState.scoreB = m.scoreB;
        state.liveState.penalties = m.penalties || null;
        state.liveState.updatedAt = Date.now();
      }
      m.rectifiedHistory = m.rectifiedHistory || [];
      const sess = window.JIPAuth.getSession();
      m.rectifiedHistory.push({
        at: new Date().toISOString(),
        by: sess.name,
        reason,
        change: `${oldStr} -> ${m.scoreA}×${m.scoreB}`
      });

      if (window.JIPRules && typeof window.JIPRules.syncBracketKnockout === 'function') {
        window.JIPRules.syncBracketKnockout(state, m.competition || m.modality, m.modality, m.category);
      }
      await window.JIPDB.addAuditLog(sess.name, sess.role, 'RECTIFY_SUMULA', `Retificou súmula ${m.id} (${oldStr} -> ${m.scoreA}×${m.scoreB}). Motivo: ${reason}`);
      closeRectifyModal();
      toast('Súmula retificada e registrada no log de auditoria!', 'success');
      render();
      renderTab();
    });
  }

  document.getElementById('btnRectifySumula').addEventListener('click', () => {
    if (!can('rectify_sumula')) return toast('Exclusivo Administrador Master.', 'error');
    const state = window.JIPDB.getState();
    const m = state.matches.find((x) => x.id === currentMatchId);
    if (!m || !rectifyModal) return;

    document.getElementById('rectifyModalTitle').textContent = ` Retificar Súmula — ${m.id}`;
    document.getElementById('rectifyModalSub').textContent = `${m.modality} (${m.phase}) • Placar atual: ${m.teamA} ${m.scoreA} × ${m.scoreB} ${m.teamB}`;
    document.getElementById('rectLabelA').textContent = `Placar ${formatTeamLabel(state, m.teamA, { short: true })}`;
    document.getElementById('rectLabelB').textContent = `Placar ${formatTeamLabel(state, m.teamB, { short: true })}`;
    document.getElementById('rectScoreA').value = String(m.scoreA);
    document.getElementById('rectScoreB').value = String(m.scoreB);
    document.getElementById('rectReason').value = '';

    const woWrap = document.getElementById('rectWoWrap');
    const woChk = document.getElementById('rectRemoveWo');
    const woTxt = document.getElementById('rectWoText');
    if (m.woWinner) {
      woWrap.style.display = 'block';
      woChk.checked = false;
      woTxt.textContent = `Esta partida tem W.O. (${m.woWinner}). Marque para remover o W.O. e considerar placar jogado.`;
    } else {
      woWrap.style.display = 'none';
      woChk.checked = false;
    }

    rectifyModal.classList.add('open');
    setTimeout(() => document.getElementById('rectScoreA').focus(), 60);
  });

  document.querySelectorAll('#sumulaTabs .tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      currentTab = btn.getAttribute('data-tab');
      document.querySelectorAll('#sumulaTabs .tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
      renderTab();
    });
  });

  const closeSumula = () => document.getElementById('sumulaModal').classList.remove('open');
  document.getElementById('closeSumulaModal').addEventListener('click', closeSumula);
  document.getElementById('btnCloseSumulaFooter').addEventListener('click', closeSumula);
  document.getElementById('btnPrintA4').addEventListener('click', buildAndPrintA4);

  ['sSearch', 'sSport', 'sGender', 'sPhase', 'sVenue'].forEach((id) => {
    document.getElementById(id).addEventListener('input', render);
    document.getElementById(id).addEventListener('change', render);
  });

  window.JIPDB.subscribe(() => {
    refreshCatalogSelects();
    render();
  });
  render();

  // Abre diretamente se ?match=JIP-XXX vier na URL
  const urlMatch = new URLSearchParams(window.location.search).get('match');
  if (urlMatch) openSumulaModal(urlMatch);
})();

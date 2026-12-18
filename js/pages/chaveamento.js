/**
 * Tela 4: Chaveamento Automático (chaveamento.html)
 * 16 Competições • Art. 13º (6º/7º e 8º/9º) • Fase de Grupos • Cruzamento Olímpico • Modal Rápido
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'chaveamento.html', requiredPerm: 'view_chaveamento' });
  if (!boot.allowed) return;

  const { escapeHtml, can, toast } = window.JIPAuth;
  const { TURMAS, COMPETICOES_16, computeGradeQualifiers, syncBracketKnockout, generateNextMatchId, getModalityConfig, renderTeamInlineHtml, matchBelongsToCompetition } = window.JIPRules;

  const canEdit = can('edit_brackets');
  const btnGenerateGroup = document.getElementById('btnGenerateGroup');
  if (btnGenerateGroup) {
    btnGenerateGroup.style.display = canEdit ? 'inline-flex' : 'none';
  }

  const compSelect = document.getElementById('brCompetition');
  let isAutoSavingBracket = false;

  function refreshCompetitionSelect() {
    const prev = compSelect.value;
    compSelect.innerHTML = COMPETICOES_16.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)} (${escapeHtml(c.gender)})</option>`).join('');
    if (prev && COMPETICOES_16.some((c) => c.id === prev)) {
      compSelect.value = prev;
    }
  }
  refreshCompetitionSelect();

  let selectedGrade = '6º Ano';

  function getSelectedComp() {
    const id = compSelect.value;
    return COMPETICOES_16.find((c) => c.id === id) || COMPETICOES_16[0] || { id: '', label: 'Sem competições cadastradas', modality: '', gender: '' };
  }

  function getCategoryPair(grade) {
    return (grade === '6º Ano' || grade === '7º Ano')
      ? { category: '6º/7º', g1: '6º Ano', g2: '7º Ano' }
      : { category: '8º/9º', g1: '8º Ano', g2: '9º Ano' };
  }

  function getGradeTeams(grade) {
    return TURMAS.filter((t) => t.grade === grade).map((t) => t.name);
  }

  function getGroupMatches(state, comp, grade) {
    return (state.matches || []).filter(
      (m) => matchBelongsToCompetition(m, comp.id, comp.modality) &&
        m.phase === 'Fase de Grupos' &&
        m.grade === grade
    );
  }

  function ensureKnockoutMatches(state, comp, category) {
    return syncBracketKnockout(state, comp.id, comp.modality, category);
  }

  function renderStandingsTable(standings, isSplit9) {
    const qualCount = isSplit9 ? 1 : 2;
    return `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Pos</th>
              <th>Turma</th>
              <th>PTS</th>
              <th>Média</th>
              <th>J</th>
              <th>V</th>
              <th>E</th>
              <th>D</th>
              <th>W.O.</th>
              <th>GP/SP</th>
              <th>GC/SC</th>
              <th>Saldo</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${standings.map((r, idx) => {
              const qual = idx < qualCount
                ? '<span class="chip chip-done"> Classificado SF</span>'
                : '<span class="chip">Grupo</span>';
              const pct = r.j > 0 ? `${Math.round(r.avgRatio * 100)}%` : '—';
              const stNow = window.JIPDB.getState();
              return `
                <tr>
                  <td><strong>${idx + 1}º</strong></td>
                  <td>${renderTeamInlineHtml(stNow, r.team, { size: 'xs' })}</td>
                  <td class="text-mono"><strong>${r.pts}</strong></td>
                  <td class="text-mono" style="font-size:0.78rem;color:var(--text-muted);">${pct}</td>
                  <td>${r.j}</td>
                  <td>${r.v}</td>
                  <td>${r.e}</td>
                  <td>${r.d}</td>
                  <td>${r.wo > 0 ? `<span class="chip chip-wo">${r.wo}</span>` : '0'}</td>
                  <td>${r.gp}</td>
                  <td>${r.gc}</td>
                  <td class="text-mono">${r.sg >= 0 ? '+' + r.sg : r.sg}</td>
                  <td>${qual}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function renderThirdPlaceArt21Box(thirdArt21) {
    if (!thirdArt21 || !thirdArt21.resolved) {
      return `
        <div class="bracket-match">
          <div class="bracket-match-head">
            <span>${window.JIPIcons?JIPIcons.svg('medal_bronze',15):''} 3º e 4º LUGAR • ART. 21º</span>
            <span class="chip chip-sched">Automático</span>
          </div>
          <div style="padding:0.9rem 0.85rem;font-size:0.82rem;color:var(--text-muted);line-height:1.45;">
            Conforme o <strong>Art. 21º</strong>, não há jogo extra de disputa de bronze nas coletivas:
            assim que <strong>SF1</strong> e <strong>SF2</strong> forem encerradas, o 3º lugar (Bronze = 2 pts) e o 4º lugar (1 pt)
            serão definidos automaticamente pela <strong>média de pontuação</strong> (pontos obtidos ÷ pontos possíveis) e critérios de desempate.
          </div>
        </div>
      `;
    }

    return `
      <div class="bracket-match">
        <div class="bracket-match-head">
          <span>${window.JIPIcons?JIPIcons.svg('medal_bronze',15):''} 3º e 4º LUGAR • ART. 21º</span>
          <span class="chip chip-done">Definido</span>
        </div>
        ${thirdArt21.candidates.map((c, idx) => `
          <div class="bracket-row ${idx === 0 ? 'winner' : ''}">
            <span>
              ${idx === 0 ? ' 3º ' : '4º '}${renderTeamInlineHtml(window.JIPDB.getState(), c.team, { size: 'xs' })}
              <small style="display:block;font-size:0.7rem;color:var(--text-muted);">
                ${c.pts}/${c.maxPts} pts (${(c.avgRatio * 100).toFixed(1)}%) • Saldo ${c.sg >= 0 ? '+' + c.sg : c.sg}
              </small>
            </span>
            <span class="chip ${idx === 0 ? 'chip-bronze' : ''}">${idx === 0 ? '+2 pts' : '+1 pt'}</span>
          </div>
        `).join('')}
      </div>
    `;
  }

  function render() {
    const state = window.JIPDB.getState();
    const comp = getSelectedComp();
    const pair = getCategoryPair(selectedGrade);

    if (!COMPETICOES_16.length || !TURMAS.length || !comp.id) {
      document.getElementById('art13Banner').innerHTML =
        'ℹ️ <strong>Base zerada:</strong> cadastre primeiro suas <strong>Turmas / Times</strong> (em <em>Times &amp; Alunos</em>) e <strong>Esportes / Modalidades</strong> (na <em>Sala de Vidro</em>) para gerar o chaveamento e os confrontos.';
      document.getElementById('groupTitle').textContent = 'Fase de Grupos — Aguardando Cadastro';
      document.getElementById('groupSubtitle').textContent = 'Nenhuma turma ou competição cadastrada no momento.';
      document.getElementById('groupStandingsWrap').innerHTML = '<div class="alert alert-info">Nenhuma turma cadastrada na base atual.</div>';
      document.getElementById('groupMatchesList').innerHTML = '<div class="alert alert-info" style="grid-column:1/-1;">Nenhuma partida cadastrada.</div>';
      document.getElementById('knockoutTitle').textContent = 'Cruzamento Olímpico & Finais';
      document.getElementById('knockoutGrid').innerHTML = '<div class="alert alert-info" style="grid-column:1/-1;">As semifinais e finais são geradas automaticamente assim que houver jogos da Fase de Grupos.</div>';
      return;
    }

    const groupMatches = getGroupMatches(state, comp, selectedGrade);
    const qualInfo = computeGradeQualifiers(selectedGrade, groupMatches, comp.modality);

    document.getElementById('art13Banner').innerHTML = `
      <strong>Regulamento Art. 13º e Art. 21º (${escapeHtml(comp.label)} — Categoria ${pair.category}):</strong>
      ${selectedGrade === '9º Ano'
        ? 'Exceção do 9º Ano (Art. 13º): dividido em <strong>Grupo A (9º A, B, C)</strong> e <strong>Grupo B (9º D, E)</strong>; os líderes de cada grupo avançam (ranqueados pela média de pontuação) para o Cruzamento Olímpico contra o 8º Ano.'
        : `Fase de grupos em turno único dentro de cada série (${pair.g1} e ${pair.g2}). Os 2 melhores avançam ao Cruzamento Olímpico: <strong>1º ${pair.g1} × 2º ${pair.g2}</strong> e <strong>1º ${pair.g2} × 2º ${pair.g1}</strong>.`}
      ${comp.modality === 'Voleibol' ? ' Pontuação Vôlei (Art. 45º): 2×0=3pts, 2×1=2pts, 1×2=1pt, 0×2=0, W.O.=-3.' : ' Pontuação (Art. 17º): V=3, E=1, D=0, W.O.=-3.'}
    `;

    document.getElementById('groupTitle').textContent = `Fase de Grupos — ${comp.label} (${selectedGrade})`;
    document.getElementById('groupSubtitle').textContent = qualInfo.isSplit9
      ? 'Art. 13º: 9º Ano dividido em 2 grupos (Grupo A e Grupo B) — 1º de cada grupo classifica para as Semifinais'
      : 'Os 2 primeiros colocados avançam automaticamente para as Semifinais do Cruzamento Olímpico (critérios oficiais com Confronto Direto)';

    const wrap = document.getElementById('groupStandingsWrap');
    if (qualInfo.isSplit9) {
      wrap.innerHTML = `
        <div class="grid-2" style="gap:1rem;">
          ${qualInfo.groups.map((g) => `
            <div>
              <h3 style="font-size:0.9rem;color:var(--navy-900);margin:0 0 0.5rem;">${escapeHtml(g.label)}</h3>
              ${renderStandingsTable(g.standings, true)}
            </div>
          `).join('')}
        </div>
        <div class="alert alert-success mt-2" style="margin-bottom:0;font-size:0.82rem;">
          ${window.JIPIcons?JIPIcons.svg('trophy',15):''} <strong>Classificados do 9º Ano para o Cruzamento Olímpico (por média de pontuação):</strong>
          1º <strong>${escapeHtml(qualInfo.first)}</strong> • 2º <strong>${escapeHtml(qualInfo.second)}</strong>
        </div>
      `;
    } else {
      wrap.innerHTML = renderStandingsTable(qualInfo.groups[0].standings, false);
    }

    const gmContainer = document.getElementById('groupMatchesList');
    if (!groupMatches.length) {
      gmContainer.innerHTML = canEdit
        ? `<div class="alert alert-warn" style="grid-column:1/-1;">Ainda não há jogos de grupo gerados para <strong>${escapeHtml(comp.label)} (${selectedGrade})</strong>. Clique em <strong>"${window.JIPIcons?JIPIcons.svg('sliders',15):''} Gerar Jogos da Série"</strong> para criar automaticamente a tabela de turno único.</div>`
        : `<div class="alert alert-info" style="grid-column:1/-1;">Ainda não há jogos de grupo gerados para <strong>${escapeHtml(comp.label)} (${selectedGrade})</strong>. Aguarde a Coordenação liberar a tabela de confrontos.</div>`;
    } else {
      gmContainer.innerHTML = groupMatches.map((m) => renderMatchCard(m)).join('');
    }

    // Eliminatórias
    document.getElementById('knockoutTitle').textContent = `Cruzamento Olímpico & Finais — ${comp.label} (${pair.category})`;
    const ko = ensureKnockoutMatches(state, comp, pair.category);
    if (ko.changed && !isAutoSavingBracket) {
      isAutoSavingBracket = true;
      window.JIPDB.saveState('AUTO_SYNC_KNOCKOUT').finally(() => { isAutoSavingBracket = false; });
    }

    document.getElementById('knockoutGrid').innerHTML = `
      <div class="bracket-col">
        <h3>Semifinais (Cruzamento Olímpico)</h3>
        ${renderBracketBox(ko.sf1, `SF1 • 1º ${pair.g1} × 2º ${pair.g2}`)}
        ${renderBracketBox(ko.sf2, `SF2 • 1º ${pair.g2} × 2º ${pair.g1}`)}
      </div>
      <div class="bracket-col">
        <h3>${window.JIPIcons?JIPIcons.svg('medal_gold',15):''} Grande Final (Disputa de Ouro)</h3>
        ${renderBracketBox(ko.finalM, 'FINAL • Ouro (5 pts) × Prata (3 pts)')}
      </div>
      <div class="bracket-col">
        <h3>${window.JIPIcons?JIPIcons.svg('medal_bronze',15):''} 3º e 4º Lugar (Art. 21º)</h3>
        ${renderThirdPlaceArt21Box(ko.thirdArt21)}
      </div>
    `;

    document.querySelectorAll('[data-quick-score]').forEach((btn) => {
      btn.addEventListener('click', () => openQuickModal(btn.getAttribute('data-quick-score')));
    });
  }

  function renderMatchCard(m) {
    const badge = m.status === 'finalizada'
      ? (m.woWinner ? `<span class="chip chip-wo">W.O. (${escapeHtml(m.woWinner)})</span>` : '<span class="chip chip-done"> Finalizada</span>')
      : m.status === 'ao_vivo'
        ? '<span class="chip chip-live">● AO VIVO</span>'
        : '<span class="chip chip-sched">Agendada</span>';

    return `
      <div class="match-card">
        <div class="match-card-top">
          <span>${escapeHtml(m.id)} • ${escapeHtml(m.venue)} (${escapeHtml(m.time)})</span>
          ${badge}
        </div>
        <div class="match-versus">
          <div class="team-side">${renderTeamInlineHtml(window.JIPDB.getState(), m.teamA, { size: 'xs', stack: true })}</div>
          <div class="score-pill">${m.scoreA} × ${m.scoreB}</div>
          <div class="team-side right">${renderTeamInlineHtml(window.JIPDB.getState(), m.teamB, { size: 'xs', stack: true })}</div>
        </div>
        <div class="flex-row">
          ${canEdit ? `<button type="button" class="btn btn-sm btn-primary" data-quick-score="${escapeHtml(m.id)}" style="flex:1;">${window.JIPIcons?JIPIcons.svg('edit',15):''} Registrar Placar</button>` : ''}
          <a href="painel.html?match=${encodeURIComponent(m.id)}" class="btn btn-sm btn-outline"> Painel</a>
        </div>
      </div>
    `;
  }

  function renderBracketBox(m, label) {
    if (!m) {
      return `
        <div class="bracket-match">
          <div class="bracket-match-head">
            <span>${escapeHtml(label)}</span>
            <span class="chip">Aguardando</span>
          </div>
          <div style="padding:0.85rem;font-size:0.8rem;color:var(--text-muted);line-height:1.4;">
            Confronto será criado automaticamente assim que a <strong>Fase de Grupos</strong> desta competição for gerada.
          </div>
        </div>
      `;
    }
    const out = window.JIPRules.getMatchOutcome(m);
    const winA = out.win === m.teamA;
    const winB = out.win === m.teamB;
    const pen = (m.penalties && m.penalties.active)
      ? window.JIPRules.evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality)
      : null;
    return `
      <div class="bracket-match">
        <div class="bracket-match-head">
          <span>${escapeHtml(label)}</span>
          <span class="text-mono">${escapeHtml(m.id)}</span>
        </div>
        <div class="bracket-row ${winA ? 'winner' : ''}">
          <span>${renderTeamInlineHtml(window.JIPDB.getState(), m.teamA, { size: 'xs' })}</span>
          <span class="text-mono">${m.scoreA}${pen ? ` <small style="color:#B45309;">(${pen.goalsA})</small>` : ''}</span>
        </div>
        <div class="bracket-row ${winB ? 'winner' : ''}">
          <span>${renderTeamInlineHtml(window.JIPDB.getState(), m.teamB, { size: 'xs' })}</span>
          <span class="text-mono">${m.scoreB}${pen ? ` <small style="color:#B45309;">(${pen.goalsB})</small>` : ''}</span>
        </div>
        <div style="padding:0.45rem 0.7rem;background:var(--surface-alt);border-top:1px solid var(--border);display:flex;gap:0.4rem;">
          ${canEdit ? `<button type="button" class="btn btn-sm btn-primary" data-quick-score="${escapeHtml(m.id)}" style="flex:1;">${window.JIPIcons?JIPIcons.svg('edit',15):''} Placar Rápido</button>` : ''}
          <a href="painel.html?match=${encodeURIComponent(m.id)}" class="btn btn-sm btn-outline"> Quadra</a>
        </div>
      </div>
    `;
  }

  function openQuickModal(matchId) {
    const state = window.JIPDB.getState();
    const m = state.matches.find((x) => x.id === matchId);
    if (!m) return;
    document.getElementById('qsMatchId').value = m.id;
    document.getElementById('qsHeaderInfo').innerHTML =
      `<strong>${escapeHtml(m.id)}</strong> • ${escapeHtml(m.modality)} (${escapeHtml(m.phase)}) • ${escapeHtml(m.venue)}`;
    document.getElementById('qsLabelA').textContent = m.teamA;
    document.getElementById('qsLabelB').textContent = m.teamB;
    document.getElementById('qsScoreA').value = m.scoreA;
    document.getElementById('qsScoreB').value = m.scoreB;
    document.getElementById('qsWo').value = m.woWinner === m.teamA ? 'A' : m.woWinner === m.teamB ? 'B' : '';
    document.getElementById('quickScoreModal').classList.add('open');
  }

  function closeQuickModal() {
    document.getElementById('quickScoreModal').classList.remove('open');
  }

  document.getElementById('closeQuickModal').addEventListener('click', closeQuickModal);
  document.getElementById('cancelQuickModal').addEventListener('click', closeQuickModal);

  document.getElementById('quickScoreForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!canEdit) return;
    const state = window.JIPDB.getState();
    const id = document.getElementById('qsMatchId').value;
    const m = state.matches.find((x) => x.id === id);
    if (!m) return;

    const wo = document.getElementById('qsWo').value;
    let sA = Math.max(0, Number(document.getElementById('qsScoreA').value || 0));
    let sB = Math.max(0, Number(document.getElementById('qsScoreB').value || 0));

    const modCfg = getModalityConfig(m.modality);
    if (!wo && (!modCfg.allowDraw || m.phase !== 'Fase de Grupos') && sA === sB) {
      return toast('Nesta fase/modalidade não é permitido empate. Informe um vencedor.', 'warn');
    }

    if (wo === 'A') {
      m.woWinner = m.teamA;
      sA = m.modality === 'Voleibol' ? 2 : 3;
      sB = 0;
    } else if (wo === 'B') {
      m.woWinner = m.teamB;
      sA = 0;
      sB = m.modality === 'Voleibol' ? 2 : 3;
    } else {
      m.woWinner = null;
    }

    m.scoreA = sA;
    m.scoreB = sB;
    m.status = 'finalizada';
    m.finalizedAt = new Date().toISOString();
    if (sA !== sB || m.woWinner) {
      m.penalties = null;
    }
    if (m.woWinner || !Array.isArray(m.periodScores) || m.periodScores.length <= 1) {
      m.periodScores = [{ period: 1, scoreA: sA, scoreB: sB }];
    }

    const comp = getSelectedComp();
    const pair = getCategoryPair(selectedGrade);
    ensureKnockoutMatches(state, comp, pair.category);

    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'QUICK_SCORE', `Registrou placar ${m.id}: ${m.teamA} ${sA} × ${sB} ${m.teamB}${m.woWinner ? ' (W.O.)' : ''}.`);
    closeQuickModal();
    toast('Placar registrado e chaveamento atualizado!', 'success');
    render();
  });

  document.getElementById('btnGenerateGroup').addEventListener('click', async () => {
    if (!canEdit) return;
    const state = window.JIPDB.getState();
    const comp = getSelectedComp();
    const existing = getGroupMatches(state, comp, selectedGrade);
    const modCfg = getModalityConfig(comp.modality);

    // Art. 13º: 9º Ano gera jogos separadamente dentro do Grupo A (9A-C) e Grupo B (9D-E)
    const teamGroups = selectedGrade === '9º Ano'
      ? [
          TURMAS.filter((t) => t.grade === '9º Ano' && t.group9 === 'A').map((t) => t.name),
          TURMAS.filter((t) => t.grade === '9º Ano' && t.group9 === 'B').map((t) => t.name)
        ]
      : [getGradeTeams(selectedGrade)];

    let created = 0;
    const slots = ['08:00', '09:00', '10:00', '11:00', '13:00', '14:00'];

    teamGroups.forEach((teams) => {
      for (let i = 0; i < teams.length; i++) {
        for (let j = i + 1; j < teams.length; j++) {
          const a = teams[i];
          const b = teams[j];
          const already = existing.some(
            (m) => (m.teamA === a && m.teamB === b) || (m.teamA === b && m.teamB === a)
          );
          if (already) continue;

          state.matches.push({
            id: generateNextMatchId(state.matches),
            competition: comp.id,
            modality: comp.modality,
            gender: comp.gender,
            grade: selectedGrade,
            category: getCategoryPair(selectedGrade).category,
            phase: 'Fase de Grupos',
            bracketSlot: null,
            teamA: a,
            teamB: b,
            scoreA: 0,
            scoreB: 0,
            woWinner: null,
            day: created % 2 === 0 ? '2027-09-14' : '2027-09-15',
            time: slots[created % slots.length],
            venue: modCfg.defaultVenue,
            status: 'agendada',
            referee: 'A definir',
            refereeId: '',
            refereeEmail: '',
            scorer: 'Sala de Vidro',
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
          created++;
        }
      }
    });

    if (created === 0) {
      toast('Todos os confrontos de turno único dessa série já estão criados.', 'info');
    } else {
      const sess = window.JIPAuth.getSession();
      await window.JIPDB.addAuditLog(sess.name, sess.role, 'GENERATE_GROUP', `Gerou ${created} confrontos para ${comp.label} (${selectedGrade}).`);
      toast(`${created} confronto(s) de fase de grupos gerados!`, 'success');
      render();
    }
  });

  compSelect.addEventListener('change', render);
  document.querySelectorAll('#gradePills [data-grade]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedGrade = btn.getAttribute('data-grade');
      document.querySelectorAll('#gradePills [data-grade]').forEach((b) => {
        b.className = b === btn ? 'btn btn-sm btn-primary' : 'btn btn-sm btn-outline';
      });
      render();
    });
  });

  window.JIPDB.subscribe(() => {
    refreshCompetitionSelect();
    if (!isAutoSavingBracket) render();
  });
  render();
})();

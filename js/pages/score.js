/**
 * Tela Score: Artilheiros & Cestinhas, Troféu Fair Play (Cartões),
 * Ranking Destaque da Partida (MVP), Defesa Menos Vazada e Premiações Individuais.
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'score.html', requiredPerm: 'view_hub' });
  if (!boot.allowed) return;

  const { escapeHtml, toast, can, downloadFile, buildExcelWorkbookXml } = window.JIPAuth;
  const {
    TURMAS, MODALIDADES, FAIR_PLAY_WEIGHTS, AWARD_PRESETS,
    computeTopScorers, computeFairPlayRanking, computeBestDefense, computeMatchMvpRanking,
    formatTeamLabel, renderTeamInlineHtml
  } = window.JIPRules;

  const canManageAwards = can('edit_gincana');
  let activeTab = 'scorers';

  const btnNewAward = document.getElementById('btnNewAward');
  if (btnNewAward) btnNewAward.style.display = canManageAwards ? 'inline-flex' : 'none';

  function populateFilterModality() {
    const sel = document.getElementById('scoreModality');
    const prev = sel.value || 'all';
    sel.innerHTML =
      '<option value="all">Todas as Modalidades</option>' +
      MODALIDADES.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');
    sel.value = (prev === 'all' || MODALIDADES.some((m) => m.id === prev)) ? prev : 'all';
  }

  function populateAwardModalSelects() {
    const presetSel = document.getElementById('awardPreset');
    presetSel.innerHTML = AWARD_PRESETS.map((p) =>
      `<option value="${escapeHtml(p.id)}">${p.icon} ${escapeHtml(p.label)}</option>`
    ).join('');

    const modSel = document.getElementById('awardModality');
    modSel.innerHTML =
      '<option value="Geral">Geral (Todas as Modalidades)</option>' +
      MODALIDADES.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join('');

    const teamSel = document.getElementById('awardTeam');
    const state = window.JIPDB.getState();
    teamSel.innerHTML = TURMAS.map((t) =>
      `<option value="${escapeHtml(t.name)}">${escapeHtml(formatTeamLabel(state, t.name))}</option>`
    ).join('');
  }

  function populateAwardAthletesForTeam(teamName, selectedId = '') {
    const state = window.JIPDB.getState();
    const sel = document.getElementById('awardAthlete');
    const list = (state.athletes || [])
      .filter((a) => a.className === teamName)
      .sort((a, b) => Number(a.number) - Number(b.number));
    if (!list.length) {
      sel.innerHTML = '<option value="">Nenhum atleta cadastrado nesta turma</option>';
      return;
    }
    sel.innerHTML = list.map((a) =>
      `<option value="${escapeHtml(a.id)}" ${a.id === selectedId ? 'selected' : ''}>#${escapeHtml(a.number)} ${escapeHtml(a.fullName)} (${a.gender[0]})</option>`
    ).join('');
  }

  function getFilters() {
    return {
      category: document.getElementById('scoreCategory').value || 'all',
      modality: document.getElementById('scoreModality').value || 'all',
      gender: document.getElementById('scoreGender').value || 'all',
      search: (document.getElementById('scoreSearch').value || '').trim().toLowerCase()
    };
  }

  function matchesSearch(text, q) {
    if (!q) return true;
    return String(text || '').toLowerCase().includes(q);
  }

  function renderKpis(state, filters) {
    const scorers = computeTopScorers(state, filters);
    const fp = computeFairPlayRanking(state, { category: filters.category, modality: filters.modality });
    const mvps = computeMatchMvpRanking(state, filters);
    const awards = (state.awards || []).filter((a) => {
      if (filters.category !== 'all' && a.category !== 'Geral' && a.category !== filters.category) return false;
      if (filters.modality !== 'all' && a.modality !== 'Geral' && a.modality !== filters.modality) return false;
      return true;
    });

    const topScorer = scorers[0] || null;
    const topFp = fp.bestOverall || null;
    const topMvp = mvps[0] || null;

    document.getElementById('scoreKpis').innerHTML = `
      <div class="kpi-card gold">
        <div class="kpi-label">${window.JIPIcons?JIPIcons.svg('futebol',15):''} Líder Artilharia / Pontuação</div>
        <div class="kpi-value" style="font-size:1.3rem;">${topScorer ? escapeHtml(topScorer.fullName) : '—'}</div>
        <div class="kpi-foot">${topScorer ? `<strong>${topScorer.points} ${escapeHtml(topScorer.unitLabel)}</strong> • ${escapeHtml(formatTeamLabel(state, topScorer.team, { short: true }))} • ${escapeHtml(topScorer.modality)}` : 'Sem gols/pontos registrados no filtro'}</div>
      </div>
      <div class="kpi-card emerald">
        <div class="kpi-label">${window.JIPIcons?JIPIcons.svg('gincana',15):''} Líder Troféu Fair Play</div>
        <div class="kpi-value" style="font-size:1.3rem;">${topFp ? escapeHtml(formatTeamLabel(state, topFp.className, { short: true })) : '—'}</div>
        <div class="kpi-foot">${topFp ? `<strong>${topFp.totalCards} cartões</strong> em ${topFp.matchesPlayed} jogos • Índice ${topFp.fairPlayIndex.toFixed(2)}` : 'Aguardando jogos finalizados'}</div>
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">${window.JIPIcons?JIPIcons.svg('sparkles',15):''} Líder Destaque (MVP)</div>
        <div class="kpi-value" style="font-size:1.3rem;">${topMvp ? escapeHtml(topMvp.fullName) : '—'}</div>
        <div class="kpi-foot">${topMvp ? `<strong>${topMvp.votes}x Destaque</strong> • ${escapeHtml(formatTeamLabel(state, topMvp.team, { short: true }))}` : 'Indique o destaque ao fechar súmulas'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">${window.JIPIcons?JIPIcons.svg('trophy',15):''} Premiações Oficiais</div>
        <div class="kpi-value">${awards.length}</div>
        <div class="kpi-foot">${canManageAwards ? 'Prontas para o cerimonial A4' : 'Oficializadas pela Coordenação'}</div>
      </div>
    `;
  }

  function renderScorersTab(state, filters) {
    const allScorers = computeTopScorers(state, filters);
    const list = allScorers.filter((r) =>
      matchesSearch(`${r.fullName} #${r.number} ${r.team} ${formatTeamLabel(state, r.team)} ${r.modality}`, filters.search)
    );

    const top3 = list.slice(0, 3);
    const medals = [
      { cls: 'gold', icon: '', title: '1º Lugar' },
      { cls: 'silver', icon: '', title: '2º Lugar' },
      { cls: 'bronze', icon: '', title: '3º Lugar' }
    ];

    const podiumHtml = top3.length ? `
      <div class="score-podium-grid">
        ${top3.map((r, idx) => {
          const md = medals[idx];
          return `
            <div class="score-podium-card ${md.cls}">
              <div class="flex-between">
                <span class="chip chip-sport">${md.icon} ${md.title}</span>
                <span class="chip">${escapeHtml(r.modality)}</span>
              </div>
              <div style="font-weight:900;font-size:1.05rem;color:var(--navy-900);margin-top:0.15rem;">
                #${escapeHtml(r.number)} ${escapeHtml(r.fullName)}
              </div>
              <div>${renderTeamInlineHtml(state, r.team, { size: 'xs' })}</div>
              <div class="flex-between mt-1" style="padding-top:0.4rem;border-top:1px dashed var(--border);">
                <div class="score-big-num">${r.points} <span style="font-size:0.85rem;font-weight:700;color:var(--text-muted);">${escapeHtml(r.unitLabel)}</span></div>
                <div class="text-muted" style="font-size:0.78rem;text-align:right;">
                  <div><strong>${r.avgPerGame.toFixed(2)}</strong> / jogo</div>
                  <div>${r.matchesScored} jogo(s) marcando</div>
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    ` : '';

    return `
      ${podiumHtml}
      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">${window.JIPIcons?JIPIcons.svg('futebol',15):''} Ranking Completo de Artilheiros, Cestinhas e Pontuadores (${list.length})</h2>
            <div class="text-muted" style="font-size:0.8rem;">Alimentado automaticamente pelos gols, cestas (+1/+2/+3), pontos e queimados lançados no Painel do Árbitro.</div>
          </div>
          ${canManageAwards && top3[0] ? `<button type="button" class="btn btn-sm btn-outline" data-quick-award-scorer="${escapeHtml(top3[0].athleteId)}" data-quick-mod="${escapeHtml(top3[0].modality)}">${window.JIPIcons?JIPIcons.svg('medal',15):''} Oficializar Líder</button>` : ''}
        </div>
        ${list.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Atleta</th>
                  <th>Gên.</th>
                  <th>Turma / Seleção</th>
                  <th>Cat.</th>
                  <th>Modalidade</th>
                  <th>Jogos Equipe</th>
                  <th>Total</th>
                  <th>Média/Jogo</th>
                </tr>
              </thead>
              <tbody>
                ${list.slice(0, 60).map((r, i) => `
                  <tr>
                    <td class="text-mono"><strong>${i === 0 ? ' 1º' : i === 1 ? ' 2º' : i === 2 ? ' 3º' : `${i + 1}º`}</strong></td>
                    <td><strong>#${escapeHtml(r.number)} ${escapeHtml(r.fullName)}</strong></td>
                    <td>${escapeHtml(r.gender === 'Feminino' ? 'Fem.' : r.gender === 'Masculino' ? 'Masc.' : '—')}</td>
                    <td>${renderTeamInlineHtml(state, r.team, { size: 'xs' })}</td>
                    <td><span class="chip">${escapeHtml(r.category)}</span></td>
                    <td><span class="chip chip-sport">${escapeHtml(r.modality)}</span></td>
                    <td class="text-mono">${r.teamGames}</td>
                    <td class="text-mono" style="font-size:1rem;"><strong>${r.points}</strong> <small class="text-muted">${escapeHtml(r.unitLabel)}</small></td>
                    <td class="text-mono">${r.avgPerGame.toFixed(2)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="alert alert-info">Nenhum gol ou ponto registrado para os filtros selecionados.</div>'}
      </div>
    `;
  }

  function renderFairPlayTab(state, filters) {
    const fpAll = computeFairPlayRanking(state, { category: filters.category, modality: filters.modality });
    const rows = fpAll.rows.filter((r) =>
      matchesSearch(`${r.className} ${formatTeamLabel(state, r.className)} ${r.category}`, filters.search)
    );

    const renderTrophySpot = (catTitle, leader) => `
      <div class="fp-trophy-card">
        <div class="flex-between mb-1">
          <span class="fp-badge">${window.JIPIcons?JIPIcons.svg('gincana',15):''} Troféu Fair Play • ${catTitle}</span>
          <span style="font-size:0.78rem;color:#CBD5E1;">Menor Índice de Cartões</span>
        </div>
        ${leader ? `
          <div style="margin:0.55rem 0 0.35rem;font-size:1.15rem;">
            ${renderTeamInlineHtml(state, leader.className, { size: 'md', dark: true })}
          </div>
          <div class="flex-row" style="gap:0.85rem;font-size:0.82rem;color:#E2E8F0;flex-wrap:wrap;">
            <span>${window.JIPIcons?JIPIcons.svg('esports',15):''} <strong>${leader.matchesPlayed}</strong> jogos</span>
            <span>${window.JIPIcons?JIPIcons.svg('card_yellow',15):''} <strong>${leader.yellow}</strong></span>
            <span>${window.JIPIcons?JIPIcons.svg('card_blue',15):''} <strong>${leader.blue}</strong></span>
            <span>${window.JIPIcons?JIPIcons.svg('card_red',15):''} <strong>${leader.red + leader.avSep}</strong></span>
            <span>${window.JIPIcons?JIPIcons.svg('chart',15):''} Índice: <strong style="color:#FDE047;">${leader.fairPlayIndex.toFixed(2)} pts/jogo</strong></span>
          </div>
        ` : `<div style="color:#CBD5E1;font-size:0.88rem;margin-top:0.5rem;">Nenhuma partida finalizada nesta categoria ainda.</div>`}
      </div>
    `;

    return `
      <div class="grid-2 mb-2">
        ${renderTrophySpot('6º e 7º Ano', fpAll.best67)}
        ${renderTrophySpot('8º e 9º Ano', fpAll.best89)}
      </div>

      <div class="alert alert-info mb-2" style="font-size:0.82rem;">
        <strong>Critério Oficial do Troféu Fair Play (Baseado apenas em Cartões, Suspensões e W.O.):</strong>
        ${window.JIPIcons?JIPIcons.svg('card_yellow',15):''} Amarelo = <strong>${FAIR_PLAY_WEIGHTS.yellow} pt</strong> •
        ${window.JIPIcons?JIPIcons.svg('card_blue',15):''} Azul (Handebol 2 min) = <strong>${FAIR_PLAY_WEIGHTS.blue} pts</strong> •
        ${window.JIPIcons?JIPIcons.svg('card_red',15):''} Vermelho / A+V Juntos = <strong>${FAIR_PLAY_WEIGHTS.red} pts</strong> •
        ${window.JIPIcons?JIPIcons.svg('card_yellow',15):''}|${window.JIPIcons?JIPIcons.svg('card_red',15):''} A+V Separados ou Suspensão Manual (Art. 33º) = <strong>${FAIR_PLAY_WEIGHTS.avSep} pts</strong> •
        W.O. = <strong>${FAIR_PLAY_WEIGHTS.wo} pts</strong>.
        Vence a equipe com o <strong>menor Índice (Pontos ÷ Jogos)</strong>; em empate, vence quem disputou mais jogos com menor número de cartões.
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Ranking Disciplinar — Equipes com Menos Cartões (${rows.length} turmas)</h2>
            <div class="text-muted" style="font-size:0.8rem;">Atualizado automaticamente conforme os cartões lançados nas súmulas e suspensões registradas.</div>
          </div>
        </div>
        ${rows.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Turma / Seleção</th>
                  <th>Cat.</th>
                  <th>Jogos</th>
                  <th>${window.JIPIcons?JIPIcons.svg('card_yellow',15):''} Amar.</th>
                  <th>${window.JIPIcons?JIPIcons.svg('card_blue',15):''} Azul</th>
                  <th>${window.JIPIcons?JIPIcons.svg('card_red',15):''} Verm.</th>
                  <th>${window.JIPIcons?JIPIcons.svg('ban',15):''} Susp. Art. 33º</th>
                  <th>W.O.</th>
                  <th>Total Cartões</th>
                  <th>Penal. (Pts)</th>
                  <th>Índice/Jogo</th>
                </tr>
              </thead>
              <tbody>
                ${rows.map((r, i) => {
                  const isZero = r.matchesPlayed > 0 && r.penaltyPoints === 0;
                  return `
                    <tr style="${isZero ? 'background:#F0FDF4;' : ''}">
                      <td class="text-mono"><strong>${r.matchesPlayed > 0 ? `${i + 1}º` : '—'}</strong></td>
                      <td>${renderTeamInlineHtml(state, r.className, { size: 'xs' })}</td>
                      <td><span class="chip">${escapeHtml(r.category)}</span></td>
                      <td class="text-mono">${r.matchesPlayed}</td>
                      <td class="text-mono">${r.yellow}</td>
                      <td class="text-mono">${r.blue}</td>
                      <td class="text-mono">${r.red + r.avSep}</td>
                      <td class="text-mono">${r.manualSuspensions}</td>
                      <td class="text-mono">${r.woLosses}</td>
                      <td class="text-mono"><strong>${r.totalCards}</strong></td>
                      <td class="text-mono"><strong>${r.penaltyPoints}</strong></td>
                      <td class="text-mono">
                        ${r.matchesPlayed > 0
                          ? `<span class="chip ${isZero ? 'chip-done' : r.fairPlayIndex <= 0.35 ? 'chip-sport' : 'chip-susp'}">${r.fairPlayIndex.toFixed(2)}</span>`
                          : '<span class="text-muted">Sem jogos</span>'}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="alert alert-info">Nenhuma turma encontrada para este filtro.</div>'}
      </div>
    `;
  }

  function renderMvpAndDefenseTab(state, filters) {
    const mvps = computeMatchMvpRanking(state, filters).filter((r) =>
      matchesSearch(`${r.fullName} #${r.number} ${r.team} ${formatTeamLabel(state, r.team)} ${r.modalities.join(' ')}`, filters.search)
    );
    const defenses = computeBestDefense(state, { category: filters.category, modality: filters.modality }).filter((r) =>
      matchesSearch(`${r.className} ${formatTeamLabel(state, r.className)} ${r.modality}`, filters.search)
    );

    return `
      <div class="card mb-2">
        <div class="card-header">
          <div>
            <h2 class="card-title">${window.JIPIcons?JIPIcons.svg('sparkles',15):''} Ranking de Destaques da Partida — Candidatos a MVP (${mvps.length})</h2>
            <div class="text-muted" style="font-size:0.8rem;">Cada voto é registrado opcionalmente pelo árbitro no encerramento da súmula (Painel do Árbitro → Encerrar).</div>
          </div>
        </div>
        ${mvps.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Atleta</th>
                  <th>Gên.</th>
                  <th>Turma / Seleção</th>
                  <th>Cat.</th>
                  <th>Modalidades</th>
                  <th>Votos ${window.JIPIcons?JIPIcons.svg('sparkles',15):''}</th>
                  ${canManageAwards ? '<th>Ação</th>' : ''}
                </tr>
              </thead>
              <tbody>
                ${mvps.slice(0, 40).map((r, i) => `
                  <tr>
                    <td class="text-mono"><strong>${i === 0 ? ' 1º' : i === 1 ? ' 2º' : i === 2 ? ' 3º' : `${i + 1}º`}</strong></td>
                    <td><strong>#${escapeHtml(r.number)} ${escapeHtml(r.fullName)}</strong></td>
                    <td>${escapeHtml(r.gender === 'Feminino' ? 'Fem.' : r.gender === 'Masculino' ? 'Masc.' : '—')}</td>
                    <td>${renderTeamInlineHtml(state, r.team, { size: 'xs' })}</td>
                    <td><span class="chip">${escapeHtml(r.category)}</span></td>
                    <td>${r.modalities.map((md) => `<span class="chip chip-sport" style="margin-right:0.2rem;">${escapeHtml(md)}</span>`).join('')}</td>
                    <td class="text-mono" style="font-size:1rem;"><strong>${window.JIPIcons?JIPIcons.svg('sparkles',15):''} ${r.votes}</strong></td>
                    ${canManageAwards ? `<td><button type="button" class="btn btn-sm btn-outline" data-promote-mvp="${escapeHtml(r.athleteId)}" data-promote-mod="${escapeHtml(r.modalities[0] || 'Geral')}"> Oficializar MVP</button></td>` : ''}
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="alert alert-info">Nenhum Destaque da Partida registrado ainda. Os árbitros podem indicar o destaque na aba de Encerramento da Súmula.</div>'}
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title"> Defesa Menos Vazada (${filters.modality === 'all' ? 'Futebol Society & Handebol' : escapeHtml(filters.modality)})</h2>
            <div class="text-muted" style="font-size:0.8rem;">Base objetiva para o prêmio de <strong>Melhor Goleiro(a) / Defesa Destaque</strong> — ordenada pela menor média de gols/pontos sofridos por partida.</div>
          </div>
        </div>
        ${defenses.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Pos</th>
                  <th>Turma / Seleção</th>
                  <th>Cat.</th>
                  <th>Modalidade</th>
                  <th>Jogos</th>
                  <th>Sofridos</th>
                  <th>Média Sofr./Jogo</th>
                  <th>Jogos sem Sofrer</th>
                </tr>
              </thead>
              <tbody>
                ${defenses.slice(0, 30).map((r, i) => `
                  <tr>
                    <td class="text-mono"><strong>${i === 0 ? ' 1º' : `${i + 1}º`}</strong></td>
                    <td>${renderTeamInlineHtml(state, r.className, { size: 'xs' })}</td>
                    <td><span class="chip">${escapeHtml(r.category)}</span></td>
                    <td><span class="chip chip-sport">${escapeHtml(r.modality)}</span></td>
                    <td class="text-mono">${r.matchesPlayed}</td>
                    <td class="text-mono"><strong>${r.goalsConceded}</strong></td>
                    <td class="text-mono"><strong>${r.avgConceded.toFixed(2)}</strong></td>
                    <td class="text-mono">${r.cleanSheets}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : '<div class="alert alert-info">Nenhuma partida finalizada encontrada para calcular a defesa menos vazada neste filtro.</div>'}
      </div>
    `;
  }

  function renderAwardsTab(state, filters) {
    const allAwards = Array.isArray(state.awards) ? state.awards : [];
    const list = allAwards.filter((a) => {
      if (filters.category !== 'all' && a.category !== 'Geral' && a.category !== filters.category) return false;
      if (filters.modality !== 'all' && a.modality !== 'Geral' && a.modality !== filters.modality) return false;
      return matchesSearch(`${a.title} ${a.recipientName} ${a.team} ${a.modality} ${a.note}`, filters.search);
    });

    const presetIcon = (presetId) => {
      const p = AWARD_PRESETS.find((x) => x.id === presetId);
      return p ? p.icon : '';
    };

    return `
      <div class="card mb-2">
        <div class="card-header">
          <div>
            <h2 class="card-title">${window.JIPIcons?JIPIcons.svg('trophy',15):''} Mural Oficial de Premiações Individuais &amp; Especiais (${list.length})</h2>
            <div class="text-muted" style="font-size:0.8rem;">Registre os vencedores oficiais (Artilheiro, Cestinha, MVP, Melhor Goleiro, Revelação, Fair Play Individual, Melhor Torcida ou personalizados) para o cerimonial de encerramento.</div>
          </div>
          ${canManageAwards ? `
            <div class="flex-row">
              <button type="button" class="btn btn-sm btn-outline" id="btnAutoImportLeaders">${window.JIPIcons?JIPIcons.svg('sparkles',15):''} Sugerir Líderes Automáticos</button>
            </div>
          ` : ''}
        </div>

        ${list.length ? `
          <div class="awards-grid">
            ${list.map((a) => `
              <div class="award-card">
                <div class="flex-between">
                  <span style="font-weight:900;color:var(--navy-900);font-size:0.96rem;">${presetIcon(a.presetId)} ${escapeHtml(a.title)}</span>
                  <span class="chip">${escapeHtml(a.category)}</span>
                </div>
                <div class="flex-row" style="gap:0.35rem;">
                  <span class="chip chip-sport">${escapeHtml(a.modality)}</span>
                  <span class="chip">${a.recipientType === 'team' ? 'Equipe / Torcida' : 'Individual'}</span>
                </div>
                <div style="font-size:1.05rem;font-weight:900;color:var(--navy-900);margin-top:0.2rem;">
                  ${escapeHtml(a.recipientName)}
                </div>
                ${a.team ? `<div>${renderTeamInlineHtml(state, a.team, { size: 'xs' })}</div>` : ''}
                ${a.note ? `<div class="text-muted" style="font-size:0.8rem;line-height:1.4;">${escapeHtml(a.note)}</div>` : ''}
                <div class="flex-between mt-1" style="padding-top:0.45rem;border-top:1px dashed var(--border);font-size:0.72rem;color:var(--text-muted);">
                  <span>Por ${escapeHtml(a.createdBy || 'Coordenação')}</span>
                  ${canManageAwards ? `
                    <div class="flex-row" style="gap:0.35rem;">
                      <button type="button" class="btn btn-sm btn-outline" data-edit-award="${escapeHtml(a.id)}">${window.JIPIcons?JIPIcons.svg('edit',15):''} Editar</button>
                      <button type="button" class="btn btn-sm btn-danger" data-del-award="${escapeHtml(a.id)}">${window.JIPIcons?JIPIcons.svg('trash',15):''}</button>
                    </div>
                  ` : ''}
                </div>
              </div>
            `).join('')}
          </div>
        ` : '<div class="alert alert-info">Nenhuma premiação individual registrada para este filtro. Use <strong>+ Registrar Premiação</strong> ou <strong> Sugerir Líderes Automáticos</strong>.</div>'}
      </div>
    `;
  }

  function openAwardModal(prefill = null) {
    if (!canManageAwards) return toast('Apenas Coordenação ou Master podem gerenciar premiações oficiais.', 'warn');
    populateAwardModalSelects();

    const editId = prefill && prefill.id ? prefill.id : '';
    document.getElementById('awardEditId').value = editId;
    document.getElementById('awardModalTitle').textContent = editId
      ? ' Editar Premiação Oficial'
      : ' Registrar Premiação Individual / Especial';

    const presetId = (prefill && prefill.presetId) || 'artilheiro';
    const presetObj = AWARD_PRESETS.find((p) => p.id === presetId) || AWARD_PRESETS[0];
    document.getElementById('awardPreset').value = presetId;
    document.getElementById('awardTitle').value = (prefill && prefill.title) || presetObj.label;
    document.getElementById('awardCategory').value = (prefill && prefill.category) || '6º/7º';
    document.getElementById('awardModality').value = (prefill && prefill.modality) || 'Geral';
    document.getElementById('awardRecipientType').value = (prefill && prefill.recipientType) || (presetObj.autoHint === 'team' ? 'team' : 'athlete');

    const defaultTeam = (prefill && prefill.team) || (TURMAS[0] && TURMAS[0].name) || '';
    document.getElementById('awardTeam').value = defaultTeam;
    populateAwardAthletesForTeam(defaultTeam, prefill && prefill.athleteId ? prefill.athleteId : '');
    toggleAwardAthleteField();
    document.getElementById('awardNote').value = (prefill && prefill.note) || '';

    document.getElementById('awardModal').classList.add('open');
  }

  function closeAwardModal() {
    document.getElementById('awardModal').classList.remove('open');
  }

  function toggleAwardAthleteField() {
    const isTeam = document.getElementById('awardRecipientType').value === 'team';
    document.getElementById('awardAthleteWrap').style.display = isTeam ? 'none' : 'block';
  }

  async function autoImportLeaders() {
    if (!canManageAwards) return;
    const state = window.JIPDB.getState();
    state.awards = Array.isArray(state.awards) ? state.awards : [];
    const sess = window.JIPAuth.getSession();
    const nowIso = new Date().toISOString();
    let added = 0;

    const addIfMissing = (item) => {
      const exists = state.awards.some((a) =>
        a.presetId === item.presetId && a.category === item.category && a.modality === item.modality
      );
      if (exists) return;
      state.awards.push({
        id: `awd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        ...item,
        createdBy: sess ? sess.name : 'Coordenação',
        createdAt: nowIso
      });
      added++;
    };

    ['6º/7º', '8º/9º'].forEach((cat) => {
      const topSoc = computeTopScorers(state, { category: cat, modality: 'Futebol Society' })[0];
      if (topSoc) {
        addIfMissing({
          presetId: 'artilheiro',
          title: 'Artilheiro(a) — Futebol Society',
          category: cat,
          modality: 'Futebol Society',
          recipientType: 'athlete',
          athleteId: topSoc.athleteId,
          recipientName: `#${topSoc.number} ${topSoc.fullName}`,
          team: topSoc.team,
          note: `${topSoc.points} gols em ${topSoc.teamGames} jogo(s) (média ${topSoc.avgPerGame.toFixed(2)}/jogo).`
        });
      }
      const topBsk = computeTopScorers(state, { category: cat, modality: 'Basquetebol' })[0];
      if (topBsk) {
        addIfMissing({
          presetId: 'cestinha',
          title: 'Cestinha — Basquetebol',
          category: cat,
          modality: 'Basquetebol',
          recipientType: 'athlete',
          athleteId: topBsk.athleteId,
          recipientName: `#${topBsk.number} ${topBsk.fullName}`,
          team: topBsk.team,
          note: `${topBsk.points} pontos marcados em ${topBsk.teamGames} jogo(s).`
        });
      }
      const topMvp = computeMatchMvpRanking(state, { category: cat })[0];
      if (topMvp) {
        addIfMissing({
          presetId: 'mvp',
          title: `MVP Geral — ${cat}`,
          category: cat,
          modality: topMvp.modalities[0] || 'Geral',
          recipientType: 'athlete',
          athleteId: topMvp.athleteId,
          recipientName: `#${topMvp.number} ${topMvp.fullName}`,
          team: topMvp.team,
          note: `Eleito(a) Destaque da Partida ${topMvp.votes} vez(es) pela arbitragem.`
        });
      }
    });

    if (added === 0) {
      toast('Os líderes automáticos de Artilharia, Cestinha e MVP já estão registrados!', 'info');
      return;
    }
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'AUTO_AWARDS', `Importou ${added} premiação(ões) automática(s) na aba Score.`);
    toast(`${added} premiação(ões) oficializada(s) a partir dos líderes atuais!`, 'success');
    renderAll();
  }

  function buildAndPrintCeremonySheet() {
    const state = window.JIPDB.getState();
    const fp = computeFairPlayRanking(state, {});
    const topSoc = computeTopScorers(state, { modality: 'Futebol Society' }).slice(0, 5);
    const topHand = computeTopScorers(state, { modality: 'Handebol' }).slice(0, 5);
    const topBsk = computeTopScorers(state, { modality: 'Basquetebol' }).slice(0, 5);
    const topMvp = computeMatchMvpRanking(state, {}).slice(0, 6);
    const awards = Array.isArray(state.awards) ? state.awards : [];

    const renderMiniRows = (list) => list.length
      ? list.map((r, i) => `<tr><td>${i + 1}º</td><td>#${escapeHtml(r.number)} ${escapeHtml(r.fullName)}</td><td>${escapeHtml(formatTeamLabel(state, r.team, { short: true }))}</td><td>${escapeHtml(r.category)}</td><td><strong>${r.points} ${escapeHtml(r.unitLabel)}</strong></td></tr>`).join('')
      : '<tr><td colspan="5">Sem registros</td></tr>';

    document.getElementById('scorePrintSheet').innerHTML = `
      <div style="font-family:'Segoe UI',Arial,sans-serif;color:#0F172A;padding:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2.5px solid #0B2545;padding-bottom:8px;margin-bottom:12px;">
          <div>
            <div style="font-size:15pt;font-weight:900;color:#0B2545;">BOLETIM DE PREMIAÇÕES &amp; SCORE — JIP 2027</div>
            <div style="font-size:9pt;color:#475569;">Colégio Poliedro • EFAF 6º ao 9º Ano • Cerimonial Oficial de Encerramento</div>
          </div>
          <div style="font-size:8.5pt;text-align:right;color:#475569;">Emitido em<br><strong>${new Date().toLocaleString('pt-BR')}</strong></div>
        </div>

        <h3 style="margin:0 0 6px;font-size:11pt;color:#0B2545;">${window.JIPIcons?JIPIcons.svg('gincana',15):''} Troféu Fair Play (Equipes com Menos Cartões)</h3>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px;">
          <div style="border:1px solid #CBD5E1;border-radius:8px;padding:8px;">
            <div style="font-size:8.5pt;color:#475569;font-weight:700;">CATEGORIA 6º/7º ANO</div>
            <div style="font-size:11pt;font-weight:900;">${fp.best67 ? escapeHtml(formatTeamLabel(state, fp.best67.className)) : '—'}</div>
            <div style="font-size:8.5pt;">${fp.best67 ? `${fp.best67.totalCards} cartões em ${fp.best67.matchesPlayed} jogos • Índice ${fp.best67.fairPlayIndex.toFixed(2)}` : ''}</div>
          </div>
          <div style="border:1px solid #CBD5E1;border-radius:8px;padding:8px;">
            <div style="font-size:8.5pt;color:#475569;font-weight:700;">CATEGORIA 8º/9º ANO</div>
            <div style="font-size:11pt;font-weight:900;">${fp.best89 ? escapeHtml(formatTeamLabel(state, fp.best89.className)) : '—'}</div>
            <div style="font-size:8.5pt;">${fp.best89 ? `${fp.best89.totalCards} cartões em ${fp.best89.matchesPlayed} jogos • Índice ${fp.best89.fairPlayIndex.toFixed(2)}` : ''}</div>
          </div>
        </div>

        <h3 style="margin:0 0 6px;font-size:11pt;color:#0B2545;">${window.JIPIcons?JIPIcons.svg('trophy',15):''} Premiações Individuais &amp; Especiais Oficiais (${awards.length})</h3>
        <table style="width:100%;border-collapse:collapse;font-size:9pt;margin-bottom:12px;">
          <thead><tr style="background:#F1F5F9;"><th style="border:1px solid #CBD5E1;padding:4px;text-align:left;">Premiação</th><th style="border:1px solid #CBD5E1;padding:4px;text-align:left;">Cat. / Mod.</th><th style="border:1px solid #CBD5E1;padding:4px;text-align:left;">Premiado(a)</th><th style="border:1px solid #CBD5E1;padding:4px;text-align:left;">Turma</th></tr></thead>
          <tbody>
            ${awards.length ? awards.map((a) => `
              <tr>
                <td style="border:1px solid #CBD5E1;padding:4px;"><strong>${escapeHtml(a.title)}</strong></td>
                <td style="border:1px solid #CBD5E1;padding:4px;">${escapeHtml(a.category)} • ${escapeHtml(a.modality)}</td>
                <td style="border:1px solid #CBD5E1;padding:4px;"><strong>${escapeHtml(a.recipientName)}</strong></td>
                <td style="border:1px solid #CBD5E1;padding:4px;">${escapeHtml(a.team ? formatTeamLabel(state, a.team, { short: true }) : '—')}</td>
              </tr>
            `).join('') : '<tr><td colspan="4" style="border:1px solid #CBD5E1;padding:4px;">Nenhuma premiação cadastrada ainda.</td></tr>'}
          </tbody>
        </table>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px;">
          <div>
            <h4 style="margin:0 0 4px;font-size:10pt;color:#0B2545;">${window.JIPIcons?JIPIcons.svg('futebol',15):''} Top 5 Artilheiros — Futebol Society</h4>
            <table style="width:100%;border-collapse:collapse;font-size:8.5pt;">
              <thead><tr style="background:#F1F5F9;"><th>#</th><th>Atleta</th><th>Turma</th><th>Cat.</th><th>Gols</th></tr></thead>
              <tbody>${renderMiniRows(topSoc)}</tbody>
            </table>
          </div>
          <div>
            <h4 style="margin:0 0 4px;font-size:10pt;color:#0B2545;">${window.JIPIcons?JIPIcons.svg('basquete',15):''} Top 5 Cestinhas — Basquetebol</h4>
            <table style="width:100%;border-collapse:collapse;font-size:8.5pt;">
              <thead><tr style="background:#F1F5F9;"><th>#</th><th>Atleta</th><th>Turma</th><th>Cat.</th><th>Pts</th></tr></thead>
              <tbody>${renderMiniRows(topBsk)}</tbody>
            </table>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div>
            <h4 style="margin:0 0 4px;font-size:10pt;color:#0B2545;">${window.JIPIcons?JIPIcons.svg('zap',15):''} Top 5 Artilheiros — Handebol</h4>
            <table style="width:100%;border-collapse:collapse;font-size:8.5pt;">
              <thead><tr style="background:#F1F5F9;"><th>#</th><th>Atleta</th><th>Turma</th><th>Cat.</th><th>Gols</th></tr></thead>
              <tbody>${renderMiniRows(topHand)}</tbody>
            </table>
          </div>
          <div>
            <h4 style="margin:0 0 4px;font-size:10pt;color:#0B2545;">${window.JIPIcons?JIPIcons.svg('sparkles',15):''} Top Destaques da Partida (MVP)</h4>
            <table style="width:100%;border-collapse:collapse;font-size:8.5pt;">
              <thead><tr style="background:#F1F5F9;"><th>#</th><th>Atleta</th><th>Turma</th><th>Cat.</th><th>Votos</th></tr></thead>
              <tbody>
                ${topMvp.length ? topMvp.map((r, i) => `<tr><td>${i + 1}º</td><td>#${escapeHtml(r.number)} ${escapeHtml(r.fullName)}</td><td>${escapeHtml(formatTeamLabel(state, r.team, { short: true }))}</td><td>${escapeHtml(r.category)}</td><td><strong> ${r.votes}</strong></td></tr>`).join('') : '<tr><td colspan="5">Sem votos registrados</td></tr>'}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    window.print();
  }

  function bindDynamicEvents(state) {
    const content = document.getElementById('scoreContent');

    const btnAuto = document.getElementById('btnAutoImportLeaders');
    if (btnAuto) btnAuto.addEventListener('click', autoImportLeaders);

    content.querySelectorAll('[data-edit-award]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-edit-award');
        const aw = (state.awards || []).find((a) => a.id === id);
        if (aw) openAwardModal(aw);
      });
    });

    content.querySelectorAll('[data-del-award]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!canManageAwards) return;
        const id = btn.getAttribute('data-del-award');
        const aw = (state.awards || []).find((a) => a.id === id);
        if (!aw) return;
        if (!confirm(`Remover a premiação "${aw.title}" (${aw.recipientName})?`)) return;
        state.awards = (state.awards || []).filter((a) => a.id !== id);
        const sess = window.JIPAuth.getSession();
        await window.JIPDB.addAuditLog(sess.name, sess.role, 'DELETE_AWARD', `Removeu premiação "${aw.title}" (${aw.recipientName}).`);
        toast('Premiação removida.', 'info');
        renderAll();
      });
    });

    content.querySelectorAll('[data-promote-mvp]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const athId = btn.getAttribute('data-promote-mvp');
        const mod = btn.getAttribute('data-promote-mod') || 'Geral';
        const ath = (state.athletes || []).find((a) => a.id === athId);
        if (!ath) return;
        const tInfo = window.JIPRules.getTurmaInfo(ath.className);
        openAwardModal({
          presetId: 'mvp',
          title: `MVP — ${mod === 'Geral' ? 'Destaque Geral' : mod}`,
          category: (tInfo && tInfo.category) || '6º/7º',
          modality: mod,
          recipientType: 'athlete',
          team: ath.className,
          athleteId: ath.id,
          note: 'Oficializado a partir do ranking de Destaque da Partida.'
        });
      });
    });

    content.querySelectorAll('[data-quick-award-scorer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const athId = btn.getAttribute('data-quick-award-scorer');
        const mod = btn.getAttribute('data-quick-mod') || 'Futebol Society';
        const ath = (state.athletes || []).find((a) => a.id === athId);
        if (!ath) return;
        const tInfo = window.JIPRules.getTurmaInfo(ath.className);
        const isBsk = mod === 'Basquetebol';
        openAwardModal({
          presetId: isBsk ? 'cestinha' : 'artilheiro',
          title: `${isBsk ? 'Cestinha' : 'Artilheiro(a)'} — ${mod}`,
          category: (tInfo && tInfo.category) || '6º/7º',
          modality: mod,
          recipientType: 'athlete',
          team: ath.className,
          athleteId: ath.id,
          note: `Líder de pontuação oficial em ${mod}.`
        });
      });
    });
  }

  function renderAll() {
    const state = window.JIPDB.getState();
    const filters = getFilters();
    renderKpis(state, filters);

    const content = document.getElementById('scoreContent');
    if (activeTab === 'scorers') content.innerHTML = renderScorersTab(state, filters);
    else if (activeTab === 'fairplay') content.innerHTML = renderFairPlayTab(state, filters);
    else if (activeTab === 'mvp') content.innerHTML = renderMvpAndDefenseTab(state, filters);
    else content.innerHTML = renderAwardsTab(state, filters);

    bindDynamicEvents(state);
  }

  // Tabs
  document.querySelectorAll('[data-score-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.getAttribute('data-score-tab');
      document.querySelectorAll('[data-score-tab]').forEach((b) => b.classList.toggle('active', b === btn));
      renderAll();
    });
  });

  // Filters
  ['scoreCategory', 'scoreModality', 'scoreGender'].forEach((id) => {
    document.getElementById(id).addEventListener('change', renderAll);
  });
  document.getElementById('scoreSearch').addEventListener('input', renderAll);

  // Header Actions
  document.getElementById('btnPrintScoreA4').addEventListener('click', buildAndPrintCeremonySheet);
  if (btnNewAward) btnNewAward.addEventListener('click', () => openAwardModal());

  // Modal Events
  document.getElementById('closeAwardModal').addEventListener('click', closeAwardModal);
  document.getElementById('cancelAwardModal').addEventListener('click', closeAwardModal);
  document.getElementById('awardPreset').addEventListener('change', (e) => {
    const p = AWARD_PRESETS.find((x) => x.id === e.target.value);
    if (!p) return;
    if (!document.getElementById('awardEditId').value) {
      document.getElementById('awardTitle').value = p.label;
      if (p.autoHint === 'team') {
        document.getElementById('awardRecipientType').value = 'team';
      } else {
        document.getElementById('awardRecipientType').value = 'athlete';
      }
      if (p.autoHint === 'basketball') {
        document.getElementById('awardModality').value = 'Basquetebol';
      }
      toggleAwardAthleteField();
    }
  });
  document.getElementById('awardRecipientType').addEventListener('change', toggleAwardAthleteField);
  document.getElementById('awardTeam').addEventListener('change', (e) => {
    populateAwardAthletesForTeam(e.target.value);
  });

  document.getElementById('awardForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!canManageAwards) return toast('Sem permissão para salvar premiações.', 'error');
    const state = window.JIPDB.getState();
    state.awards = Array.isArray(state.awards) ? state.awards : [];

    const editId = document.getElementById('awardEditId').value;
    const presetId = document.getElementById('awardPreset').value;
    const title = document.getElementById('awardTitle').value.trim();
    const category = document.getElementById('awardCategory').value;
    const modality = document.getElementById('awardModality').value;
    const recipientType = document.getElementById('awardRecipientType').value;
    const team = document.getElementById('awardTeam').value;
    const note = document.getElementById('awardNote').value.trim();

    let athleteId = '';
    let recipientName = formatTeamLabel(state, team, { short: true });
    if (recipientType === 'athlete') {
      athleteId = document.getElementById('awardAthlete').value;
      const ath = (state.athletes || []).find((a) => a.id === athleteId);
      if (!ath) return toast('Selecione o atleta premiado.', 'warn');
      recipientName = `#${ath.number} ${ath.fullName}`;
    }

    const sess = window.JIPAuth.getSession();
    if (editId) {
      const idx = state.awards.findIndex((a) => a.id === editId);
      if (idx >= 0) {
        state.awards[idx] = {
          ...state.awards[idx],
          presetId, title, category, modality, recipientType, athleteId, recipientName, team, note,
          updatedBy: sess.name,
          updatedAt: new Date().toISOString()
        };
      }
      await window.JIPDB.addAuditLog(sess.name, sess.role, 'UPDATE_AWARD', `Atualizou premiação "${title}" → ${recipientName} (${team}).`);
      toast('Premiação atualizada com sucesso!', 'success');
    } else {
      state.awards.unshift({
        id: `awd_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        presetId, title, category, modality, recipientType, athleteId, recipientName, team, note,
        createdBy: sess.name,
        createdAt: new Date().toISOString()
      });
      await window.JIPDB.addAuditLog(sess.name, sess.role, 'CREATE_AWARD', `Registrou premiação "${title}" → ${recipientName} (${team}).`);
      toast('Premiação oficial registrada com sucesso!', 'success');
    }

    closeAwardModal();
    activeTab = 'awards';
    document.querySelectorAll('[data-score-tab]').forEach((b) =>
      b.classList.toggle('active', b.getAttribute('data-score-tab') === 'awards')
    );
    renderAll();
  });

  window.JIPDB.subscribe((evType) => {
    if (evType === 'STATE_CHANGED') {
      populateFilterModality();
      renderAll();
    }
  });

  const btnExportScoreXls = document.getElementById('btnExportScoreXls');
  if (btnExportScoreXls) {
    btnExportScoreXls.addEventListener('click', () => {
      const state = window.JIPDB.getState();
      const catFilter = document.getElementById('scoreCategory').value;
      const modFilter = document.getElementById('scoreModality').value;
      const genderFilter = document.getElementById('scoreGender').value;
      const nowStr = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

      const scorers = computeTopScorers(state, { category: catFilter, modality: modFilter, gender: genderFilter });
      const fairPlay = computeFairPlayRanking(state, { category: catFilter, modality: modFilter });
      const mvps = computeMatchMvpRanking(state, { category: catFilter, modality: modFilter, gender: genderFilter });

      const xml = buildExcelWorkbookXml([
        {
          name: 'Artilheiros e Cestinhas',
          title: 'JIP 2027 — ARTILHEIROS & CESTINHAS (COLÉGIO POLIEDRO)',
          subtitle: `Emitido em ${nowStr} • ${scorers.length} atleta(s) pontuador(es) • Use os filtros na linha 4.`,
          blocks: [
            { title: 'BLOCO 1 — IDENTIFICAÇÃO DO ATLETA', span: 4, style: 'blue' },
            { title: 'BLOCO 2 — PRODUÇÃO OFENSIVA', span: 3, style: 'green' }
          ],
          columns: [
            { header: 'Pos', width: 52, type: 'Number', align: 'center', bold: true },
            { header: 'Atleta', width: 175, align: 'left' },
            { header: 'Camisa', width: 65, align: 'center' },
            { header: 'Turma', width: 85, align: 'center' },
            { header: 'Modalidade', width: 135, align: 'left' },
            { header: 'Jogos', width: 64, type: 'Number', align: 'center' },
            { header: 'Gols / Pontos', width: 92, type: 'Number', align: 'right', bold: true }
          ],
          rows: scorers.map((s, idx) => [
            idx + 1,
            s.athleteName || s.name || '—',
            s.number || '—',
            s.team || s.className || '—',
            (s.modalities && s.modalities.join(', ')) || s.modality || '—',
            Number(s.matchesCount || 0),
            Number(s.totalPoints != null ? s.totalPoints : (s.goals || 0))
          ])
        },
        {
          name: 'Trofeu Fair Play',
          title: 'JIP 2027 — TROFÉU FAIR PLAY (MENOS CARTÕES)',
          subtitle: `Emitido em ${nowStr} • ${fairPlay.length} equipe(s) • Pesos: Amarelo=${FAIR_PLAY_WEIGHTS.yellow}, Azul=${FAIR_PLAY_WEIGHTS.blue}, Vermelho=${FAIR_PLAY_WEIGHTS.red}.`,
          blocks: [
            { title: 'BLOCO 1 — IDENTIFICAÇÃO DA EQUIPE', span: 4, style: 'blue' },
            { title: 'BLOCO 2 — DISCIPLINA & PONTUAÇÃO', span: 4, style: 'green' }
          ],
          columns: [
            { header: 'Pos', width: 52, type: 'Number', align: 'center', bold: true },
            { header: 'Turma', width: 95, align: 'left' },
            { header: 'Categoria', width: 82, align: 'center' },
            { header: 'Jogos', width: 64, type: 'Number', align: 'center' },
            { header: 'Amarelos', width: 75, type: 'Number', align: 'center' },
            { header: 'Azuis', width: 68, type: 'Number', align: 'center' },
            { header: 'Vermelhos', width: 78, type: 'Number', align: 'center' },
            { header: 'Pontos Penalidade', width: 108, type: 'Number', align: 'right', bold: true }
          ],
          rows: fairPlay.map((f, idx) => [
            idx + 1,
            f.team || f.className || '—',
            f.category || '—',
            Number(f.games || 0),
            Number(f.yellow || 0),
            Number(f.blue || 0),
            Number(f.red || 0),
            Number(f.penaltyPoints || 0)
          ])
        },
        {
          name: 'Destaques MVP',
          title: 'JIP 2027 — RANKING DESTAQUE DA PARTIDA (MVP)',
          subtitle: `Emitido em ${nowStr} • ${mvps.length} atleta(s) eleito(s) MVP.`,
          blocks: [
            { title: 'BLOCO 1 — IDENTIFICAÇÃO', span: 3, style: 'blue' },
            { title: 'BLOCO 2 — PREMIAÇÕES MVP', span: 1, style: 'green' }
          ],
          columns: [
            { header: 'Pos', width: 52, type: 'Number', align: 'center', bold: true },
            { header: 'Atleta', width: 185, align: 'left' },
            { header: 'Turma', width: 95, align: 'center' },
            { header: 'Vezes MVP', width: 92, type: 'Number', align: 'center', bold: true }
          ],
          rows: mvps.map((m, idx) => [
            idx + 1,
            m.athleteName || m.name || '—',
            m.team || m.className || '—',
            Number(m.count || m.mvpCount || 0)
          ])
        }
      ]);

      downloadFile(`score-jip2027-${new Date().toISOString().slice(0, 10)}.xls`, xml, 'application/vnd.ms-excel;charset=utf-8');
      toast('Relatório Score em blocos (.XLS) com 3 abas exportado!', 'success');
    });
  }

  populateFilterModality();
  renderAll();
})();

/**
 * Tela 5: Classificação Geral & Gincana Solidária (classificacao.html)
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'classificacao.html', requiredPerm: 'view_classificacao' });
  if (!boot.allowed) return;

  const { escapeHtml, can, toast, downloadFile, buildExcelWorkbookXml } = window.JIPAuth;
  const { TURMAS, COMPETICOES_16, getModalityConfig, computeGeneralStandings, computeGincanaRanking, formatTeamLabel, renderTeamInlineHtml } = window.JIPRules;

  const canEditGincana = can('edit_gincana');
  if (!canEditGincana) {
    document.getElementById('btnRegisterPodium').style.display = 'none';
  }

  // Popula selects do modal de pódio dinamicamente (exclui modalidades coletivas via catálogo)
  function refreshPodiumSelect() {
    const podComp = document.getElementById('podComp');
    const prev = podComp.value;
    const indivComps = COMPETICOES_16.filter((c) => {
      const cfg = getModalityConfig(c.modality);
      return !cfg || cfg.type !== 'Coletiva';
    });
    const list = indivComps.length ? indivComps : COMPETICOES_16;
    podComp.innerHTML = list.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`).join('');
    if (prev && list.some((c) => c.id === prev)) podComp.value = prev;
  }
  refreshPodiumSelect();
  const turmaOpts = TURMAS.map((t) => `<option value="${t.name}">${t.name}</option>`).join('');
  ['pod1', 'pod2', 'pod3', 'pod4'].forEach((id) => {
    document.getElementById(id).innerHTML = turmaOpts;
  });

  function render() {
    const state = window.JIPDB.getState();
    const catFilter = document.getElementById('rankCategory').value;
    const allRank = computeGeneralStandings(state);
    const filtered = catFilter === 'all' ? allRank : allRank.filter((r) => r.category === catFilter);
    const gincanaRows = computeGincanaRanking(state.gincana || {});
    const totalKg = gincanaRows.reduce((acc, r) => acc + r.totalKg, 0);

    const leader67 = allRank.find((r) => r.category === '6º/7º');
    const leader89 = allRank.find((r) => r.category === '8º/9º');
    const topFood = gincanaRows[0];

    document.getElementById('rankKpis').innerHTML = `
      <div class="kpi-card gold">
        <div class="kpi-label">Líder Geral 6º/7º Ano</div>
        <div class="kpi-value" style="font-size:1.35rem;">${leader67 ? escapeHtml(formatTeamLabel(state, leader67.className)) : '—'}</div>
        <div class="kpi-foot">${leader67 ? `${leader67.totalPts} pts • ${leader67.ouros} ouro(s)` : ''}</div>
      </div>
      <div class="kpi-card navy">
        <div class="kpi-label">Líder Geral 8º/9º Ano</div>
        <div class="kpi-value" style="font-size:1.35rem;">${leader89 ? escapeHtml(formatTeamLabel(state, leader89.className)) : '—'}</div>
        <div class="kpi-foot">${leader89 ? `${leader89.totalPts} pts • ${leader89.ouros} ouro(s)` : ''}</div>
      </div>
      <div class="kpi-card emerald">
        <div class="kpi-label">Gincana Solidária (Total)</div>
        <div class="kpi-value">${totalKg.toFixed(1)} kg</div>
        <div class="kpi-foot">Líder: ${topFood ? `${escapeHtml(topFood.className)} (${topFood.totalKg} kg)` : '—'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Pódios Computados</div>
        <div class="kpi-value">${Object.keys(state.podiums || {}).length + (state.matches || []).filter((m) => m.phase === 'Final' && m.status === 'finalizada').length}</div>
        <div class="kpi-foot">Finais coletivas + provas individuais/culturais</div>
      </div>
    `;

    document.getElementById('generalRankingBody').innerHTML = filtered.map((r, i) => {
      const medalIcon = i === 0 ? '' : i === 1 ? '' : i === 2 ? '' : `${i + 1}º`;
      return `
        <tr>
          <td><strong>${medalIcon}</strong></td>
          <td>${renderTeamInlineHtml(state, r.className, { size: 'xs' })}</td>
          <td><span class="chip">${escapeHtml(r.category)}</span></td>
          <td>${r.jogos}</td>
          <td>${r.vitorias}</td>
          <td><span class="chip chip-gold">${r.ouros}</span></td>
          <td><span class="chip chip-silver">${r.pratas}</span></td>
          <td><span class="chip chip-bronze">${r.bronzes}</span></td>
          <td>${r.quartos}</td>
          <td><strong>+${r.ptsGincana}</strong> <small class="text-muted">(${r.kgGincana}kg)</small></td>
          <td>+${r.ptsInscricao}</td>
          <td class="text-mono" style="font-size:1rem;font-weight:900;color:var(--navy-900);">${r.totalPts}</td>
        </tr>
      `;
    }).join('');
  }

  // Modal Pódio Individual/Cultural
  const podModal = document.getElementById('podiumModal');
  document.getElementById('btnRegisterPodium').addEventListener('click', () => {
    const state = window.JIPDB.getState();
    const comp = document.getElementById('podComp').value;
    const cur = (state.podiums || {})[comp];
    if (cur) {
      document.getElementById('pod1').value = cur.first;
      document.getElementById('pod2').value = cur.second;
      document.getElementById('pod3').value = cur.third;
      document.getElementById('pod4').value = cur.fourth;
    }
    podModal.classList.add('open');
  });
  document.getElementById('closePodiumModal').addEventListener('click', () => podModal.classList.remove('open'));
  document.getElementById('cancelPodiumModal').addEventListener('click', () => podModal.classList.remove('open'));

  document.getElementById('podiumForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const state = window.JIPDB.getState();
    const comp = document.getElementById('podComp').value;
    const p1 = document.getElementById('pod1').value;
    const p2 = document.getElementById('pod2').value;
    const p3 = document.getElementById('pod3').value;
    const p4 = document.getElementById('pod4').value;

    state.podiums = state.podiums || {};
    state.podiums[comp] = { first: p1, second: p2, third: p3, fourth: p4 };

    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'SAVE_PODIUM', `Registrou pódio de ${comp}: 1º ${p1}, 2º ${p2}, 3º ${p3}, 4º ${p4}.`);
    podModal.classList.remove('open');
    toast(`Pódio de ${comp} computado na Classificação Geral!`, 'success');
    render();
  });

  document.getElementById('rankCategory').addEventListener('change', render);
  window.JIPDB.subscribe(() => {
    refreshPodiumSelect();
    render();
  });
  const btnExportClassif = document.getElementById('btnExportClassifXls');
  if (btnExportClassif) {
    btnExportClassif.addEventListener('click', () => {
      const state = window.JIPDB.getState();
      const catFilter = document.getElementById('rankCategory').value;
      const allStandings = computeGeneralStandings(state);
      const filtered = catFilter === 'all' ? allStandings : allStandings.filter((s) => s.category === catFilter);
      const nowStr = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
      const rows = filtered.map((r, idx) => [
        idx + 1,
        r.className,
        r.category,
        Number(r.jogos || 0),
        Number(r.vitorias || 0),
        Number(r.ouros || 0),
        Number(r.pratas || 0),
        Number(r.bronzes || 0),
        Number(r.quartos || 0),
        Number(r.ptsGincana || 0),
        Number(r.kgGincana || 0),
        Number(r.ptsInscricao || 0),
        Number(r.totalPts || 0)
      ]);
      const xml = buildExcelWorkbookXml([
        {
          name: 'Classificacao Geral',
          title: 'JIP 2027 — CLASSIFICAÇÃO GERAL & QUADRO DE MEDALHAS (COLÉGIO POLIEDRO)',
          subtitle: `Emitido em ${nowStr} • Filtro: ${catFilter === 'all' ? 'Todas as categorias' : catFilter} • Use os filtros na linha 4 para conferir.`,
          blocks: [
            { title: 'BLOCO 1 — IDENTIFICAÇÃO & DESEMPENHO', span: 5, style: 'blue' },
            { title: 'BLOCO 2 — MEDALHAS, BÔNUS & PONTUAÇÃO FINAL', span: 8, style: 'green' }
          ],
          columns: [
            { header: 'Pos', width: 52, type: 'Number', align: 'center', bold: true },
            { header: 'Turma', width: 95, align: 'left' },
            { header: 'Categoria', width: 78, align: 'center' },
            { header: 'Jogos', width: 62, type: 'Number', align: 'center' },
            { header: 'Vitórias', width: 66, type: 'Number', align: 'center' },
            { header: 'Ouro (5)', width: 70, type: 'Number', align: 'center' },
            { header: 'Prata (3)', width: 70, type: 'Number', align: 'center' },
            { header: 'Bronze (2)', width: 74, type: 'Number', align: 'center' },
            { header: '4º (1)', width: 64, type: 'Number', align: 'center' },
            { header: 'Gincana (pts)', width: 88, type: 'Number', align: 'right' },
            { header: 'Gincana (kg)', width: 86, type: 'Number', align: 'right' },
            { header: 'Inscrições (pts)', width: 95, type: 'Number', align: 'right' },
            { header: 'Total PTS', width: 82, type: 'Number', align: 'right', bold: true }
          ],
          rows
        }
      ]);
      downloadFile(`classificacao-jip2027-${new Date().toISOString().slice(0, 10)}.xls`, xml, 'application/vnd.ms-excel;charset=utf-8');
      toast(`Classificação em blocos (.XLS) com ${rows.length} turma(s) exportada!`, 'success');
    });
  }

  render();
})();

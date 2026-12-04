/**
 * Tela 5: Classificação Geral & Gincana Solidária (classificacao.html)
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'classificacao.html', requiredPerm: 'view_classificacao' });
  if (!boot.allowed) return;

  const { escapeHtml, can, toast, downloadFile } = window.JIPAuth;
  const { TURMAS, COMPETICOES_16, getModalityConfig, computeGeneralStandings, computeGincanaRanking, formatTeamLabel, renderTeamInlineHtml } = window.JIPRules;

  const canEditGincana = can('edit_gincana');
  if (!canEditGincana) {
    document.getElementById('btnSaveGincana').style.display = 'none';
    document.getElementById('btnRegisterPodium').style.display = 'none';
  }
  if (!can('export_boletim')) {
    document.getElementById('btnExportBoletim').style.display = 'none';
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
      const medalIcon = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}º`;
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

    const gincanaFiltered = catFilter === 'all' ? gincanaRows : gincanaRows.filter((g) => g.category === catFilter);
    document.getElementById('gincanaBody').innerHTML = gincanaFiltered.map((g) => {
      const readonlyAttr = canEditGincana ? '' : 'disabled';
      return `
        <tr data-gincana-class="${escapeHtml(g.className)}">
          <td><strong>${g.catRank}º</strong></td>
          <td>${renderTeamInlineHtml(state, g.className, { size: 'xs' })}</td>
          <td><span class="chip">${escapeHtml(g.category)}</span></td>
          <td><input type="number" step="0.5" min="0" class="input" style="max-width:110px;min-height:36px;" data-food="arroz" value="${g.arroz}" ${readonlyAttr}></td>
          <td><input type="number" step="0.5" min="0" class="input" style="max-width:110px;min-height:36px;" data-food="feijao" value="${g.feijao}" ${readonlyAttr}></td>
          <td><input type="number" step="0.5" min="0" class="input" style="max-width:110px;min-height:36px;" data-food="macarrao" value="${g.macarrao}" ${readonlyAttr}></td>
          <td class="text-mono"><strong>${g.totalKg.toFixed(1)} kg</strong></td>
          <td>${g.points > 0 ? `<span class="chip chip-gold">+${g.points} pts (${g.catRank}º ${escapeHtml(g.category)})</span>` : '<span class="text-muted">0 pts</span>'}</td>
        </tr>
      `;
    }).join('');
  }

  document.getElementById('btnSaveGincana').addEventListener('click', async () => {
    if (!canEditGincana) return;
    const state = window.JIPDB.getState();
    state.gincana = state.gincana || {};

    document.querySelectorAll('#gincanaBody tr[data-gincana-class]').forEach((tr) => {
      const cls = tr.getAttribute('data-gincana-class');
      const arroz = Math.max(0, Number(tr.querySelector('[data-food="arroz"]').value || 0));
      const feijao = Math.max(0, Number(tr.querySelector('[data-food="feijao"]').value || 0));
      const macarrao = Math.max(0, Number(tr.querySelector('[data-food="macarrao"]').value || 0));
      state.gincana[cls] = { arroz, feijao, macarrao };
    });

    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'UPDATE_GINCANA', 'Atualizou pesagens da Gincana Solidária (Arroz/Feijão/Macarrão).');
    toast('Pesagens da Gincana salvas e pontuação geral recalculada!', 'success');
    render();
  });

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

  // Exportar Boletim P+ / Mural
  document.getElementById('btnExportBoletim').addEventListener('click', () => {
    const state = window.JIPDB.getState();
    const rank = computeGeneralStandings(state);
    const gincana = computeGincanaRanking(state.gincana || {});
    const totalKg = gincana.reduce((acc, r) => acc + r.totalKg, 0);

    let txt = `================================================================\n`;
    txt += `BOLETIM OFICIAL JIP 2027 — COLÉGIO POLIEDRO (PARA MURAL E P+)\n`;
    txt += `Gerado em: ${new Date().toLocaleString('pt-BR')}\n`;
    txt += `================================================================\n\n`;
    txt += `CLASSIFICAÇÃO GERAL DAS TURMAS:\n`;
    rank.forEach((r, i) => {
      txt += `${String(i + 1).padStart(2, '0')}º | ${r.className} (${r.category}) | ${r.totalPts} pts | O:${r.ouros} P:${r.pratas} B:${r.bronzes} 4º:${r.quartos} | Gincana: +${r.ptsGincana} (${r.kgGincana}kg)\n`;
    });
    txt += `\nGINCANA SOLIDÁRIA — TOTAL ARRECADADO: ${totalKg.toFixed(1)} kg\n`;
    gincana.slice(0, 6).forEach((g) => {
      txt += `  ${g.rank}º ${g.className}: ${g.totalKg.toFixed(1)} kg (Arroz ${g.arroz} | Feijão ${g.feijao} | Macarrão ${g.macarrao}) -> +${g.points} pts\n`;
    });

    downloadFile(`boletim-jip2027-pmais-${new Date().toISOString().slice(0, 10)}.txt`, txt, 'text/plain;charset=utf-8');
    toast('Boletim oficial para Murais e P+ exportado!', 'success');
  });

  document.getElementById('rankCategory').addEventListener('change', render);
  window.JIPDB.subscribe(() => {
    refreshPodiumSelect();
    render();
  });
  render();
})();

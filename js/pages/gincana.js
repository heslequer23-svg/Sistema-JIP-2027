/**
 * Módulo Exclusivo: Gincana Solidária (gincana.html)
 * Controle incremental de entradas (Arroz, Feijão, Macarrão), histórico auditável e estorno.
 */
(async function () {
  'use strict';

  const boot = await window.JIPAuth.bootPage({ pageFile: 'gincana.html', requiredPerm: 'view_classificacao' });
  if (!boot.allowed) return;

  const { escapeHtml, toast, can, isReadOnly, downloadFile } = window.JIPAuth;
  const { TURMAS, computeGincanaRanking, renderTeamInlineHtml } = window.JIPRules;
  const canEdit = can('edit_gincana') && !isReadOnly();

  const ITEM_META = {
    arroz: { label: '🍚 Arroz', short: 'Arroz' },
    feijao: { label: '🫘 Feijão', short: 'Feijão' },
    macarrao: { label: '🍝 Macarrão', short: 'Macarrão' }
  };

  if (!canEdit) {
    const card = document.getElementById('gincanaEntryCard');
    if (card) card.style.display = 'none';
  }

  function refreshClassSelects() {
    const gClass = document.getElementById('gClass');
    const gHistClass = document.getElementById('gHistClass');
    if (gClass) {
      const prev = gClass.value;
      gClass.innerHTML = TURMAS.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)} (${escapeHtml(t.grade)})</option>`).join('');
      if (prev && TURMAS.some((t) => t.name === prev)) gClass.value = prev;
    }
    if (gHistClass) {
      const prevH = gHistClass.value || 'all';
      gHistClass.innerHTML = '<option value="all">Todas as Turmas</option>' +
        TURMAS.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)}</option>`).join('');
      gHistClass.value = prevH;
    }
  }

  // Garante migração inicial caso já existam saldos em state.gincana sem histórico em state.gincanaEntries
  function ensureInitialEntries(state) {
    if (Array.isArray(state.gincanaEntries)) return false;
    const entries = [];
    const base = state.gincana || {};
    const baseTime = new Date('2027-09-14T08:00:00').toISOString();
    Object.keys(base).forEach((cls) => {
      const row = base[cls] || {};
      ['arroz', 'feijao', 'macarrao'].forEach((item) => {
        const kg = Number(row[item] || 0);
        if (kg > 0) {
          entries.push({
            id: `gin_base_${cls.replace(/\s+/g, '')}_${item}`,
            className: cls,
            item,
            kg: Number(kg.toFixed(2)),
            deliverer: 'Saldo Inicial',
            note: 'Carga inicial importada da tabela base',
            operator: 'Sistema JIP 2027',
            operatorRole: 'sistema',
            createdAt: baseTime
          });
        }
      });
    });
    state.gincanaEntries = entries;
    return true;
  }

  function recomputeTotalsFromEntries(state) {
    const totals = {};
    TURMAS.forEach((t) => {
      totals[t.name] = { arroz: 0, feijao: 0, macarrao: 0 };
    });
    (state.gincanaEntries || []).forEach((ent) => {
      if (!ent || !ent.className) return;
      if (!totals[ent.className]) totals[ent.className] = { arroz: 0, feijao: 0, macarrao: 0 };
      if (['arroz', 'feijao', 'macarrao'].includes(ent.item)) {
        totals[ent.className][ent.item] = Number((totals[ent.className][ent.item] + Number(ent.kg || 0)).toFixed(2));
      }
    });
    state.gincana = totals;
  }

  function formatDateTime(iso) {
    try {
      return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch (_) {
      return String(iso || '—');
    }
  }

  function render() {
    const state = window.JIPDB.getState();
    refreshClassSelects();
    ensureInitialEntries(state);
    recomputeTotalsFromEntries(state);

    const rows = computeGincanaRanking(state.gincana || {});
    const totalArroz = rows.reduce((s, r) => s + Number(r.arroz || 0), 0);
    const totalFeijao = rows.reduce((s, r) => s + Number(r.feijao || 0), 0);
    const totalMac = rows.reduce((s, r) => s + Number(r.macarrao || 0), 0);
    const totalKg = Number((totalArroz + totalFeijao + totalMac).toFixed(1));
    const entries = [...(state.gincanaEntries || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    const lead67 = rows.filter((r) => r.category === '6º/7º')[0];
    const lead89 = rows.filter((r) => r.category === '8º/9º')[0];

    document.getElementById('gincanaKpis').innerHTML = `
      <div class="kpi-card emerald">
        <div class="kpi-label">Total Arrecadado</div>
        <div class="kpi-value">${totalKg.toFixed(1)} kg</div>
        <div class="kpi-foot">${entries.length} lançamento(s) registrado(s)</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">🍚 Arroz / 🫘 Feijão / 🍝 Mac.</div>
        <div class="kpi-value" style="font-size:1.15rem;">${totalArroz.toFixed(1)} / ${totalFeijao.toFixed(1)} / ${totalMac.toFixed(1)} kg</div>
        <div class="kpi-foot">Soma por tipo de alimento</div>
      </div>
      <div class="kpi-card amber">
        <div class="kpi-label">Líder 6º / 7º Ano</div>
        <div class="kpi-value" style="font-size:1.3rem;">${lead67 ? escapeHtml(lead67.className) : '—'}</div>
        <div class="kpi-foot">${lead67 ? `${lead67.totalKg} kg • +${lead67.points} pts` : 'Sem registros'}</div>
      </div>
      <div class="kpi-card cyan">
        <div class="kpi-label">Líder 8º / 9º Ano</div>
        <div class="kpi-value" style="font-size:1.3rem;">${lead89 ? escapeHtml(lead89.className) : '—'}</div>
        <div class="kpi-foot">${lead89 ? `${lead89.totalKg} kg • +${lead89.points} pts` : 'Sem registros'}</div>
      </div>
    `;

    // Ranking & Totais
    const catFilter = document.getElementById('gRankCatFilter').value;
    const filteredRows = catFilter === 'all' ? rows : rows.filter((r) => r.category === catFilter);
    document.getElementById('gincanaTotalsBody').innerHTML = filteredRows.map((g, idx) => `
      <tr>
        <td><strong>${idx + 1}º</strong></td>
        <td>${renderTeamInlineHtml(state, g.className, { size: 'xs' })}</td>
        <td class="text-mono" style="text-align:right;">${Number(g.arroz || 0).toFixed(1)}</td>
        <td class="text-mono" style="text-align:right;">${Number(g.feijao || 0).toFixed(1)}</td>
        <td class="text-mono" style="text-align:right;">${Number(g.macarrao || 0).toFixed(1)}</td>
        <td class="text-mono" style="text-align:right;"><strong>${Number(g.totalKg || 0).toFixed(1)}</strong></td>
        <td style="text-align:right;"><span class="chip chip-done">+${g.points}</span></td>
      </tr>
    `).join('');

    // Histórico filtrado
    const q = document.getElementById('gHistSearch').value.trim().toLowerCase();
    const fCls = document.getElementById('gHistClass').value;
    const fItem = document.getElementById('gHistItem').value;

    const filteredEntries = entries.filter((ent) => {
      if (fCls !== 'all' && ent.className !== fCls) return false;
      if (fItem !== 'all' && ent.item !== fItem) return false;
      if (q) {
        const hay = `${ent.className} ${ent.deliverer || ''} ${ent.note || ''} ${ent.operator || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    document.getElementById('gHistoryCountBadge').textContent = `${filteredEntries.length} lançamento(s)`;

    document.getElementById('gincanaHistoryBody').innerHTML = filteredEntries.length
      ? filteredEntries.map((ent) => {
          const meta = ITEM_META[ent.item] || { label: ent.item };
          return `
            <tr>
              <td class="text-mono" style="white-space:nowrap;font-size:0.78rem;">${escapeHtml(formatDateTime(ent.createdAt))}</td>
              <td>${renderTeamInlineHtml(state, ent.className, { size: 'xs' })}</td>
              <td><span class="chip chip-sport">${escapeHtml(meta.label)}</span></td>
              <td class="text-mono" style="text-align:right;font-weight:800;color:#15803D;">+${Number(ent.kg || 0).toFixed(1)} kg</td>
              <td>
                <strong>${escapeHtml(ent.deliverer || 'Não informado')}</strong>
                ${ent.note ? `<div class="text-muted" style="font-size:0.72rem;">${escapeHtml(ent.note)}</div>` : ''}
              </td>
              <td style="font-size:0.78rem;">${escapeHtml(ent.operator || '—')}</td>
              <td style="text-align:right;">
                ${canEdit
                  ? `<button type="button" class="btn btn-xs btn-outline" data-revert-gincana="${escapeHtml(ent.id)}" style="color:#B91C1C;border-color:#FCA5A5;" title="Estornar este lançamento">↩️ Estornar</button>`
                  : '<span class="text-muted" style="font-size:0.72rem;">Somente leitura</span>'}
              </td>
            </tr>
          `;
        }).join('')
      : '<tr><td colspan="7" style="text-align:center;color:var(--text-muted);padding:1rem;">Nenhum lançamento encontrado para os filtros atuais.</td></tr>';

    if (canEdit) {
      document.querySelectorAll('[data-revert-gincana]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-revert-gincana');
          const st = window.JIPDB.getState();
          const target = (st.gincanaEntries || []).find((x) => x.id === id);
          if (!target) return;
          if (!confirm(`Estornar +${Number(target.kg).toFixed(1)} kg de ${(ITEM_META[target.item] || {}).short || target.item} da turma ${target.className}?`)) return;

          st.gincanaEntries = (st.gincanaEntries || []).filter((x) => x.id !== id);
          recomputeTotalsFromEntries(st);
          const sess = window.JIPAuth.getSession();
          await window.JIPDB.addAuditLog(
            sess.name,
            sess.role,
            'REVERT_GINCANA_ENTRY',
            `Estornou +${Number(target.kg).toFixed(1)}kg de ${(ITEM_META[target.item] || {}).short || target.item} (${target.className}).`
          );
          toast('Lançamento estornado e pontuação recalculada!', 'info');
          render();
        });
      });
    }
  }

  document.getElementById('gincanaEntryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!canEdit) return toast('Sem permissão para registrar entradas na Gincana.', 'error');

    const className = document.getElementById('gClass').value;
    const item = document.getElementById('gItem').value;
    const kg = Number(document.getElementById('gKg').value || 0);
    const deliverer = document.getElementById('gDeliverer').value.trim();
    const note = document.getElementById('gNote').value.trim();

    if (!className || !['arroz', 'feijao', 'macarrao'].includes(item) || !(kg > 0)) {
      return toast('Informe turma, alimento e peso válido (> 0 kg).', 'warn');
    }

    const state = window.JIPDB.getState();
    ensureInitialEntries(state);
    const sess = window.JIPAuth.getSession();

    state.gincanaEntries.push({
      id: `gin_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      className,
      item,
      kg: Number(kg.toFixed(2)),
      deliverer: deliverer || 'Entrega na Mesa',
      note,
      operator: sess ? sess.name : 'Operador',
      operatorRole: sess ? sess.role : 'coord',
      createdAt: new Date().toISOString()
    });
    recomputeTotalsFromEntries(state);

    await window.JIPDB.addAuditLog(
      sess.name,
      sess.role,
      'ADD_GINCANA_ENTRY',
      `Registrou +${kg.toFixed(1)}kg de ${(ITEM_META[item] || {}).short || item} para ${className}${deliverer ? ` (${deliverer})` : ''}.`
    );

    toast(`+${kg.toFixed(1)} kg de ${(ITEM_META[item] || {}).short || item} registrados para ${className}!`, 'success');
    document.getElementById('gKg').value = '';
    document.getElementById('gDeliverer').value = '';
    document.getElementById('gNote').value = '';
    render();
  });

  document.getElementById('btnExportGincanaCsv').addEventListener('click', () => {
    const state = window.JIPDB.getState();
    ensureInitialEntries(state);
    const entries = [...(state.gincanaEntries || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const esc = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const lines = [
      'DataHora;Turma;Alimento;PesoKg;Entregador;Observacao;Operador',
      ...entries.map((e) => [
        esc(formatDateTime(e.createdAt)),
        esc(e.className),
        esc((ITEM_META[e.item] || {}).short || e.item),
        esc(Number(e.kg || 0).toFixed(1)),
        esc(e.deliverer || ''),
        esc(e.note || ''),
        esc(e.operator || '')
      ].join(';'))
    ];
    downloadFile(`gincana-historico-jip2027-${new Date().toISOString().slice(0, 10)}.csv`, '\uFEFF' + lines.join('\r\n') + '\r\n', 'text/csv;charset=utf-8');
    toast(`Histórico com ${entries.length} lançamento(s) exportado!`, 'success');
  });

  ['gRankCatFilter', 'gHistClass', 'gHistItem'].forEach((id) => {
    document.getElementById(id).addEventListener('change', render);
  });
  document.getElementById('gHistSearch').addEventListener('input', render);

  window.JIPDB.subscribe(render);
  render();
})();

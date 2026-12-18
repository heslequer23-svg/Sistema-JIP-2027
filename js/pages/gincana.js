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
    arroz: { label: ' Arroz', short: 'Arroz' },
    feijao: { label: ' Feijão', short: 'Feijão' },
    macarrao: { label: ' Macarrão', short: 'Macarrão' }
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
        <div class="kpi-label">${window.JIPIcons?JIPIcons.svg('gincana',15):''} Arroz / ${window.JIPIcons?JIPIcons.svg('info',15):''} Feijão / ${window.JIPIcons?JIPIcons.svg('gincana',15):''} Mac.</div>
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

  function escapeXml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function buildGincanaExcelXml(entries, summaryRows) {
    const totalColsHist = 7;
    const totalKgAll = entries.reduce((acc, e) => acc + Number(e.kg || 0), 0);
    const nowStr = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

    const histRowsXml = entries.map((e) => {
      const itemLabel = (ITEM_META[e.item] || {}).short || e.item;
      return `<Row ss:Height="20">
        <Cell ss:StyleID="sCellCenter"><Data ss:Type="String">${escapeXml(formatDateTime(e.createdAt))}</Data></Cell>
        <Cell ss:StyleID="sCellCenter"><Data ss:Type="String">${escapeXml(e.className)}</Data></Cell>
        <Cell ss:StyleID="sCellCenter"><Data ss:Type="String">${escapeXml(itemLabel)}</Data></Cell>
        <Cell ss:StyleID="sCellNum"><Data ss:Type="Number">${Number(e.kg || 0).toFixed(1)}</Data></Cell>
        <Cell ss:StyleID="sCellText"><Data ss:Type="String">${escapeXml(e.deliverer || 'Não informado')}</Data></Cell>
        <Cell ss:StyleID="sCellText"><Data ss:Type="String">${escapeXml(e.note || '—')}</Data></Cell>
        <Cell ss:StyleID="sCellText"><Data ss:Type="String">${escapeXml(e.operator || '—')}</Data></Cell>
      </Row>`;
    }).join('');

    const summaryRowsXml = summaryRows.map((g, idx) => `<Row ss:Height="20">
      <Cell ss:StyleID="sCellCenter"><Data ss:Type="Number">${idx + 1}</Data></Cell>
      <Cell ss:StyleID="sCellText"><Data ss:Type="String">${escapeXml(g.className)}</Data></Cell>
      <Cell ss:StyleID="sCellCenter"><Data ss:Type="String">${escapeXml(g.category)}</Data></Cell>
      <Cell ss:StyleID="sCellNum"><Data ss:Type="Number">${Number(g.arroz || 0).toFixed(1)}</Data></Cell>
      <Cell ss:StyleID="sCellNum"><Data ss:Type="Number">${Number(g.feijao || 0).toFixed(1)}</Data></Cell>
      <Cell ss:StyleID="sCellNum"><Data ss:Type="Number">${Number(g.macarrao || 0).toFixed(1)}</Data></Cell>
      <Cell ss:StyleID="sCellNumBold"><Data ss:Type="Number">${Number(g.totalKg || 0).toFixed(1)}</Data></Cell>
      <Cell ss:StyleID="sCellCenterBold"><Data ss:Type="Number">${Number(g.points || 0)}</Data></Cell>
    </Row>`).join('');

    return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#0F172A"/></Style>
  <Style ss:ID="sTitle"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="12" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0F172A" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sInstr"><Alignment ss:Horizontal="Left" ss:Vertical="Center" ss:WrapText="1"/><Font ss:FontName="Calibri" ss:Size="9.5" ss:Color="#334155"/><Interior ss:Color="#F1F5F9" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sBlock1"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#FFFFFF"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#1D4ED8" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sBlock2"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#15803D" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sHead1"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#1D4ED8"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BFDBFE"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#1E3A8A"/><Interior ss:Color="#DBEAFE" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sHead2"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#15803D"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BBF7D0"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#14532D"/><Interior ss:Color="#DCFCE7" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sCellText"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders></Style>
  <Style ss:ID="sCellCenter"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders></Style>
  <Style ss:ID="sCellCenterBold"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#15803D"/></Style>
  <Style ss:ID="sCellNum"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><NumberFormat ss:Format="0.0"/></Style>
  <Style ss:ID="sCellNumBold"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/><NumberFormat ss:Format="0.0"/></Style>
  <Style ss:ID="sTotalLabel"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#0F172A"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#0F172A"/><Interior ss:Color="#E2E8F0" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sTotalNum"><Alignment ss:Horizontal="Right" ss:Vertical="Center"/><Borders><Border ss:Position="Top" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#0F172A"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#15803D"/><Interior ss:Color="#DCFCE7" ss:Pattern="Solid"/><NumberFormat ss:Format="0.0"/></Style>
 </Styles>
 <Worksheet ss:Name="Historico de Entradas">
  <Table ss:ExpandedColumnCount="${totalColsHist}" ss:ExpandedRowCount="${5 + entries.length}">
   <Column ss:Width="105"/><Column ss:Width="86"/><Column ss:Width="92"/><Column ss:Width="80"/><Column ss:Width="165"/><Column ss:Width="220"/><Column ss:Width="165"/>
   <Row ss:Height="26">
    <Cell ss:MergeAcross="${totalColsHist - 1}" ss:StyleID="sTitle"><Data ss:Type="String">JIP 2027 — HISTÓRICO DE ENTRADAS DA GINCANA SOLIDÁRIA (COLÉGIO POLIEDRO)</Data></Cell>
   </Row>
   <Row ss:Height="24">
    <Cell ss:MergeAcross="${totalColsHist - 1}" ss:StyleID="sInstr"><Data ss:Type="String">Gerado em ${escapeXml(nowStr)} • Total arrecadado: ${totalKgAll.toFixed(1)} kg em ${entries.length} lançamento(s) • Use os filtros na linha 4 para conferir por Turma, Alimento ou Responsável.</Data></Cell>
   </Row>
   <Row ss:Height="22">
    <Cell ss:MergeAcross="3" ss:StyleID="sBlock1"><Data ss:Type="String">BLOCO 1 — DADOS DA ENTREGA</Data></Cell>
    <Cell ss:MergeAcross="2" ss:StyleID="sBlock2"><Data ss:Type="String">BLOCO 2 — CONFERÊNCIA &amp; AUDITORIA</Data></Cell>
   </Row>
   <Row ss:Height="26">
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Data / Hora</Data></Cell>
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Turma</Data></Cell>
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Alimento</Data></Cell>
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Peso (kg)</Data></Cell>
    <Cell ss:StyleID="sHead2"><Data ss:Type="String">Aluno / Entregador</Data></Cell>
    <Cell ss:StyleID="sHead2"><Data ss:Type="String">Observação</Data></Cell>
    <Cell ss:StyleID="sHead2"><Data ss:Type="String">Registrado por</Data></Cell>
   </Row>
   ${histRowsXml}
   <Row ss:Height="22">
    <Cell ss:MergeAcross="2" ss:StyleID="sTotalLabel"><Data ss:Type="String">TOTAL GERAL ARRECADADO (kg):</Data></Cell>
    <Cell ss:StyleID="sTotalNum"><Data ss:Type="Number">${totalKgAll.toFixed(1)}</Data></Cell>
    <Cell ss:MergeAcross="2" ss:StyleID="sTotalLabel"><Data ss:Type="String">${entries.length} lançamento(s)</Data></Cell>
   </Row>
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>4</SplitHorizontal><TopRowBottomPane>4</TopRowBottomPane><ActivePane>2</ActivePane>
  </WorksheetOptions>
  <AutoFilter x:Range="R4C1:R${4 + Math.max(1, entries.length)}C${totalColsHist}" xmlns="urn:schemas-microsoft-com:office:excel"></AutoFilter>
 </Worksheet>
 <Worksheet ss:Name="Resumo por Turma">
  <Table ss:ExpandedColumnCount="8" ss:ExpandedRowCount="${3 + summaryRows.length}">
   <Column ss:Width="65"/><Column ss:Width="115"/><Column ss:Width="82"/><Column ss:Width="88"/><Column ss:Width="88"/><Column ss:Width="95"/><Column ss:Width="92"/><Column ss:Width="92"/>
   <Row ss:Height="26">
    <Cell ss:MergeAcross="7" ss:StyleID="sTitle"><Data ss:Type="String">GINCANA SOLIDÁRIA — RESUMO &amp; PONTUAÇÃO POR TURMA (ART. 157º)</Data></Cell>
   </Row>
   <Row ss:Height="22">
    <Cell ss:MergeAcross="2" ss:StyleID="sBlock1"><Data ss:Type="String">BLOCO 1 — IDENTIFICAÇÃO</Data></Cell>
    <Cell ss:MergeAcross="4" ss:StyleID="sBlock2"><Data ss:Type="String">BLOCO 2 — TOTAIS ARRECADADOS (kg) &amp; PONTOS</Data></Cell>
   </Row>
   <Row ss:Height="26">
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Posição</Data></Cell>
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Turma</Data></Cell>
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Categoria</Data></Cell>
    <Cell ss:StyleID="sHead2"><Data ss:Type="String">Arroz (kg)</Data></Cell>
    <Cell ss:StyleID="sHead2"><Data ss:Type="String">Feijão (kg)</Data></Cell>
    <Cell ss:StyleID="sHead2"><Data ss:Type="String">Macarrão (kg)</Data></Cell>
    <Cell ss:StyleID="sHead2"><Data ss:Type="String">Total (kg)</Data></Cell>
    <Cell ss:StyleID="sHead2"><Data ss:Type="String">Pontos</Data></Cell>
   </Row>
   ${summaryRowsXml}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <FreezePanes/><FrozenNoSplit/><SplitHorizontal>3</SplitHorizontal><TopRowBottomPane>3</TopRowBottomPane><ActivePane>2</ActivePane>
  </WorksheetOptions>
  <AutoFilter x:Range="R3C1:R${3 + Math.max(1, summaryRows.length)}C8" xmlns="urn:schemas-microsoft-com:office:excel"></AutoFilter>
 </Worksheet>
</Workbook>`;
  }

  document.getElementById('btnExportGincanaCsv').addEventListener('click', () => {
    const state = window.JIPDB.getState();
    ensureInitialEntries(state);
    recomputeTotalsFromEntries(state);
    const entries = [...(state.gincanaEntries || [])].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const summaryRows = computeGincanaRanking(state.gincana || {});
    const xmlContent = buildGincanaExcelXml(entries, summaryRows);
    downloadFile(`gincana-historico-jip2027-${new Date().toISOString().slice(0, 10)}.xls`, xmlContent, 'application/vnd.ms-excel;charset=utf-8');
    toast(`Planilha em blocos (.XLS) com ${entries.length} lançamento(s) e resumo por turma exportada!`, 'success');
  });

  ['gRankCatFilter', 'gHistClass', 'gHistItem'].forEach((id) => {
    document.getElementById(id).addEventListener('change', render);
  });
  document.getElementById('gHistSearch').addEventListener('input', render);

  window.JIPDB.subscribe(render);
  render();
})();

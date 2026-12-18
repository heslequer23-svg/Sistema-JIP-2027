/**
 * Módulo de Inscrições & Importação por Planilha (integrado em times.html#inscricoes)
 * Cadastro manual de alunos + Importação/Exportação em lote via Planilha Excel (.CSV / Ctrl+V).
 */
(function (window) {
  'use strict';

  let initialized = false;

  function initInscricoesModule() {
    if (initialized) return;
    if (!document.getElementById('manualAthleteForm')) return;
    initialized = true;

    const { escapeHtml, toast, downloadFile } = window.JIPAuth;
    const { TURMAS, MODALIDADES, getTurmaInfo } = window.JIPRules;

  let parsedPreview = [];

  function refreshClassSelect() {
    const sel = document.getElementById('mClass');
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = TURMAS.length
      ? TURMAS.map((t) => `<option value="${escapeHtml(t.name)}">${escapeHtml(t.name)} (${escapeHtml(t.grade)})</option>`).join('')
      : '<option value="">Cadastre uma turma em Times &amp; Alunos primeiro</option>';
    if (prev && TURMAS.some((t) => t.name === prev)) sel.value = prev;
  }
  refreshClassSelect();

  function refreshModalityCheckboxes() {
    const box = document.getElementById('manualModsBox');
    const checkedNow = new Set(Array.from(box.querySelectorAll('input:checked')).map((i) => i.value));
    box.innerHTML = MODALIDADES.map((m) => `
      <label class="chip" style="cursor:pointer;padding:0.38rem 0.65rem;">
        <input type="checkbox" value="${escapeHtml(m.id)}" ${checkedNow.has(m.id) ? 'checked' : ''}>
        ${escapeHtml(m.name)}
      </label>
    `).join('');
  }
  refreshModalityCheckboxes();

  function normalizeText(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function normalizeClassName(raw) {
    const clean = normalizeText(raw).replace(/[º°]/g, '').replace(/\s+/g, '');
    const direct = TURMAS.find((t) => normalizeText(t.name).replace(/[º°]/g, '').replace(/\s+/g, '') === clean || normalizeText(t.id) === clean);
    if (direct) return { value: direct.name, valid: true };
    const m = clean.match(/^([6-9])(?:ano)?([a-e])$/);
    if (m) {
      const candidate = `${m[1]}º ${m[2].toUpperCase()}`;
      const found = TURMAS.find((t) => t.name === candidate);
      if (found) return { value: found.name, valid: true };
    }
    return { value: String(raw || '').trim() || '6º A', valid: false };
  }

  function normalizeGender(raw) {
    const g = normalizeText(raw);
    if (!g) return { value: 'Feminino', valid: false };
    if (g.startsWith('m') || g.includes('menino') || g.includes('masc')) return { value: 'Masculino', valid: true };
    if (g.startsWith('f') || g.includes('menina') || g.includes('fem')) return { value: 'Feminino', valid: true };
    return { value: 'Feminino', valid: false };
  }

  function resolveModalityName(token) {
    const norm = normalizeText(token);
    if (!norm) return null;
    const aliases = {
      basquete: 'Basquetebol',
      futebol: 'Futebol Society',
      society: 'Futebol Society',
      hand: 'Handebol',
      volei: 'Voleibol',
      tenis: 'Tênis de Mesa',
      'tenis de mesa': 'Tênis de Mesa',
      pingpong: 'Tênis de Mesa',
      'ping pong': 'Tênis de Mesa',
      cubo: 'Cubo Mágico',
      'cubo magico': 'Cubo Mágico',
      quiz: 'Quizz',
      'ea fc': 'FIFA',
      'fc 26': 'FIFA',
      fc: 'FIFA',
      danca: 'Dança'
    };
    if (aliases[norm]) return aliases[norm];
    const exact = MODALIDADES.find((m) => normalizeText(m.id) === norm || normalizeText(m.name) === norm);
    if (exact) return exact.id;
    const partial = MODALIDADES.find((m) => normalizeText(m.name).includes(norm) || norm.includes(normalizeText(m.id)));
    return partial ? partial.id : null;
  }

  function parseModalitiesCell(raw, delimiter) {
    const splitRegex = delimiter === ',' ? /[|/+]/ : /[,|/+;]/;
    const tokens = String(raw || '')
      .split(splitRegex)
      .map((s) => s.trim())
      .filter(Boolean);

    const resolved = [];
    const unknown = [];
    tokens.forEach((tok) => {
      const match = resolveModalityName(tok);
      if (match) {
        if (!resolved.includes(match)) resolved.push(match);
      } else {
        unknown.push(tok);
      }
    });
    return { resolved, unknown };
  }

  function detectDelimiter(text) {
    const firstLine = (text.split(/\r?\n/).find((l) => l.trim().length > 0)) || '';
    if (firstLine.includes('\t')) return '\t';
    if (firstLine.includes(';')) return ';';
    return ',';
  }

  function parseDelimitedRows(text, delimiter) {
    const rows = [];
    let row = [];
    let cell = '';
    let inQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const next = text[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          cell += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cell += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === delimiter) {
          row.push(cell.trim());
          cell = '';
        } else if (ch === '\r' && next === '\n') {
          row.push(cell.trim());
          if (row.some((c) => c !== '')) rows.push(row);
          row = [];
          cell = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          row.push(cell.trim());
          if (row.some((c) => c !== '')) rows.push(row);
          row = [];
          cell = '';
        } else {
          cell += ch;
        }
      }
    }
    row.push(cell.trim());
    if (row.some((c) => c !== '')) rows.push(row);
    return rows;
  }

  function escapeXml(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function isMarkedCell(val) {
    const norm = normalizeText(val);
    if (!norm) return false;
    return ['x', 'sim', 's', '1', 'ok', 'marcado', 'true', '', ''].includes(norm) || /^x\b/.test(norm);
  }

  function parseSpreadsheetXmlRows(xmlText) {
    const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
    if (!doc || doc.getElementsByTagName('parsererror').length) return [];
    const table = doc.getElementsByTagName('Table')[0] || doc.getElementsByTagNameNS('*', 'Table')[0];
    const rowNodes = table
      ? Array.from(table.children).filter((n) => n.localName === 'Row')
      : Array.from(doc.getElementsByTagNameNS('*', 'Row'));

    const rows = [];
    rowNodes.forEach((rowNode) => {
      const row = [];
      let col = 0;
      const cells = Array.from(rowNode.children).filter((n) => n.localName === 'Cell');
      cells.forEach((cell) => {
        const idxAttr = cell.getAttribute('ss:Index') || cell.getAttributeNS('urn:schemas-microsoft-com:office:spreadsheet', 'Index');
        if (idxAttr) {
          const parsedIdx = parseInt(idxAttr, 10);
          if (!Number.isNaN(parsedIdx) && parsedIdx >= 1) col = parsedIdx - 1;
        }
        const dataNode = Array.from(cell.children).find((n) => n.localName === 'Data');
        const text = (dataNode ? dataNode.textContent : cell.textContent || '').trim();
        row[col] = text;
        col++;
      });
      if (row.some((c) => c && c.trim() !== '')) {
        rows.push(row.map((c) => (c == null ? '' : c)));
      }
    });
    return rows;
  }

  function findColumnHeaderRow(rows) {
    const limit = Math.min(rows.length, 12);
    for (let r = 0; r < limit; r++) {
      const norm = rows[r].map(normalizeText);
      const first = norm[0] || '';
      if (first.startsWith('bloco 1') || first.startsWith('jip 2027') || first.startsWith('instruc')) continue;
      const hasName = norm.some((h) => h.includes('nome completo') || h === 'nome' || h === 'aluno' || h === 'estudante');
      const hasMeta = norm.some((h) => h.includes('turma') || h.includes('genero') || h.includes('sexo') || h.includes('camisa') || h.includes('numero'));
      if (hasName && hasMeta) return r;
    }
    return -1;
  }

  function parseSpreadsheetText(rawText) {
    const cleanText = String(rawText || '').replace(/^\uFEFF/, '').trim();
    if (!cleanText) return { items: [], delimiter: ';' };

    const isXml = cleanText.startsWith('<?xml') || cleanText.startsWith('<Workbook');
    const delimiter = isXml ? '\t' : detectDelimiter(cleanText);
    const rows = isXml ? parseSpreadsheetXmlRows(cleanText) : parseDelimitedRows(cleanText, delimiter);
    if (!rows.length) return { items: [], delimiter };

    // Detecta cabeçalho (ignorando faixas de título/instrução/bloco) e mapeia colunas
    let colIdx = { fullName: 0, backName: 1, number: 2, className: 3, gender: 4, modalities: 5 };
    let startRow = 0;
    let modalityCols = [];

    const headerRowIdx = findColumnHeaderRow(rows);
    if (headerRowIdx >= 0) {
      startRow = headerRowIdx + 1;
      const headerRow = rows[headerRowIdx];
      const headerNorm = headerRow.map(normalizeText);
      const findCol = (preds, fallback) => {
        const idx = headerNorm.findIndex((h) => preds.some((p) => h.includes(p)));
        return idx >= 0 ? idx : fallback;
      };
      colIdx = {
        fullName: findCol(['nome completo', 'aluno', 'estudante', 'nome'], 0),
        backName: findCol(['costas', 'apelido', 'camiseta'], 1),
        number: findCol(['numero', 'num', 'camisa', 'nº'], 2),
        className: findCol(['turma', 'sala', 'serie'], 3),
        gender: findCol(['genero', 'sexo'], 4),
        modalities: findCol(['modalidades', 'modalidade', 'esporte', 'prova'], -1)
      };

      const reserved = new Set(Object.values(colIdx).filter((v) => v >= 0));
      headerRow.forEach((rawHeader, c) => {
        if (reserved.has(c)) return;
        const modId = resolveModalityName(rawHeader);
        if (modId) modalityCols.push({ col: c, modId });
      });
    }

    const items = [];
    for (let r = startRow; r < rows.length; r++) {
      const cols = rows[r];
      const hasAnyContent = cols.some((c) => String(c || '').trim() !== '');
      if (!hasAnyContent) continue;

      const fullName = String(cols[colIdx.fullName] || '').trim();
      const normName = normalizeText(fullName);
      if (normName.startsWith('bloco 1') || normName.startsWith('instruc') || normName.startsWith('jip 2027')) continue;

      const rawBack = String(cols[colIdx.backName] || '').trim();
      const backName = rawBack ? rawBack.toUpperCase() : '—';
      const rawNum = String(cols[colIdx.number] || '').replace(/[^\d]/g, '');
      const number = rawNum || '—';

      const clsRes = normalizeClassName(cols[colIdx.className]);
      const genRes = normalizeGender(cols[colIdx.gender]);

      const resolvedSet = new Set();
      modalityCols.forEach(({ col, modId }) => {
        if (isMarkedCell(cols[col])) resolvedSet.add(modId);
      });

      let unknownMods = [];
      if (colIdx.modalities >= 0) {
        const rawModCell = String(cols[colIdx.modalities] || '').trim();
        const modRes = parseModalitiesCell(rawModCell, delimiter);
        modRes.resolved.forEach((m) => resolvedSet.add(m));
        unknownMods = modRes.unknown;
      }

      const block1Errors = [];
      if (!fullName) block1Errors.push('Nome Completo obrigatório');
      if (!rawBack) block1Errors.push('Nome nas Costas obrigatório');
      if (!rawNum) block1Errors.push('Nº Camisa obrigatório');
      if (!clsRes.valid) block1Errors.push(`Turma "${cols[colIdx.className] || ''}" obrigatória/inválida`);
      if (!genRes.valid) block1Errors.push('Gênero obrigatório (M/F)');

      const warnings = [...block1Errors];
      if (unknownMods.length) warnings.push(`Modalidade(s) ignorada(s): ${unknownMods.join(', ')}`);

      const info = getTurmaInfo(clsRes.value);
      items.push({
        fullName: fullName || '(Sem Nome)',
        backName,
        number,
        className: clsRes.valid ? clsRes.value : (String(cols[colIdx.className] || '').trim() || '—'),
        grade: info.grade,
        category: info.category,
        gender: genRes.valid ? genRes.value : '—',
        modalities: Array.from(resolvedSet),
        block1Missing: block1Errors.length > 0,
        valid: block1Errors.length === 0 && unknownMods.length === 0,
        warnings
      });
    }

    return { items, delimiter };
  }

  function renderSpreadsheetPreview() {
    const raw = document.getElementById('sheetTextarea').value;
    const wrap = document.getElementById('sheetPreviewWrap');
    const summaryEl = document.getElementById('sheetPreviewSummary');
    const tbody = document.getElementById('sheetPreviewBody');
    const importBtn = document.getElementById('btnRunSheetImport');

    if (!raw.trim()) {
      parsedPreview = [];
      wrap.style.display = 'none';
      importBtn.disabled = true;
      return;
    }

    const { items, delimiter } = parseSpreadsheetText(raw);
    parsedPreview = items;
    wrap.style.display = 'block';

    if (!items.length) {
      summaryEl.className = 'alert alert-warn';
      summaryEl.innerHTML = ' Nenhuma linha de aluno encontrada. Verifique se há dados abaixo do cabeçalho.';
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:0.75rem;">Nenhum aluno reconhecido.</td></tr>';
      importBtn.disabled = true;
      return;
    }

    const blockedCount = items.filter((it) => it.block1Missing).length;
    const warnCount = items.filter((it) => it.warnings.length > 0).length;
    const delimLabel = delimiter === '\t' ? 'Excel / Ctrl+V (TAB)' : delimiter === ';' ? 'CSV Excel (;)' : 'CSV (,)';

    if (blockedCount > 0) {
      summaryEl.className = 'alert alert-danger';
      summaryEl.innerHTML = `${window.JIPIcons?JIPIcons.svg('ban',15):''} <strong>${blockedCount} de ${items.length} aluno(s)</strong> estão com campos obrigatórios do <strong>Bloco 1</strong> faltando ou inválidos (${delimLabel}). Corrija antes de importar.`;
      importBtn.disabled = true;
    } else if (warnCount > 0) {
      summaryEl.className = 'alert alert-warn';
      summaryEl.innerHTML = `${window.JIPIcons?JIPIcons.svg('alert',15):''} <strong>${items.length} aluno(s)</strong> lido(s) (${delimLabel}) — <strong>${warnCount}</strong> com alerta(s) para revisar antes de importar.`;
      importBtn.disabled = false;
    } else {
      summaryEl.className = 'alert alert-success';
      summaryEl.innerHTML = `${window.JIPIcons?JIPIcons.svg('check',15):''} <strong>${items.length} aluno(s)</strong> com Bloco 1 completo e prontos para importar (${delimLabel}).`;
      importBtn.disabled = false;
    }

    tbody.innerHTML = items.slice(0, 50).map((it) => `
      <tr>
        <td class="text-mono"><strong>#${escapeHtml(it.number)}</strong></td>
        <td>
          <strong>${escapeHtml(it.fullName)}</strong>
          <div class="text-muted text-mono" style="font-size:0.68rem;">${escapeHtml(it.backName)}</div>
        </td>
        <td><strong>${escapeHtml(it.className)}</strong></td>
        <td>${escapeHtml(it.gender)}</td>
        <td>${it.modalities.length ? it.modalities.map((m) => `<span class="chip chip-sport">${escapeHtml(m)}</span>`).join('') : '<span class="chip">A definir em Times</span>'}</td>
        <td>
          ${it.warnings.length
            ? `<span class="chip chip-sched" title="${escapeHtml(it.warnings.join(' • '))}"> Revisar</span>`
            : '<span class="chip chip-done"> OK</span>'}
        </td>
      </tr>
    `).join('') + (items.length > 50 ? `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">... e mais ${items.length - 50} aluno(s).</td></tr>` : '');
  }

  function escapeCsvCell(val) {
    const s = String(val ?? '');
    if (/[;"\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function renderMetrics() {
    const state = window.JIPDB.getState();
    const athletes = state.athletes || [];
    const totalInsc = athletes.reduce((acc, a) => acc + (a.modalities || []).length, 0);
    const avg = athletes.length ? (totalInsc / athletes.length).toFixed(2) : '0.00';
    const uniqueClasses = new Set(athletes.map((a) => a.className)).size;

    document.getElementById('inscKpis').innerHTML = `
      <div class="kpi-card navy">
        <div class="kpi-label">Total de Alunos</div>
        <div class="kpi-value">${athletes.length}</div>
        <div class="kpi-foot">Discentes cadastrados no JIP 2027</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Turmas Ativas</div>
        <div class="kpi-value">${uniqueClasses} / 19</div>
        <div class="kpi-foot">Ensino Fundamental (6º A ao 9º E)</div>
      </div>
      <div class="kpi-card gold">
        <div class="kpi-label">Esportes Ativos</div>
        <div class="kpi-value">${MODALIDADES.length}</div>
        <div class="kpi-foot">${totalInsc} inscrições totais acumuladas</div>
      </div>
      <div class="kpi-card emerald">
        <div class="kpi-label">Média por Estudante</div>
        <div class="kpi-value">${avg}</div>
        <div class="kpi-foot">Modalidades inscritas por aluno</div>
      </div>
    `;
  }

  // ---- Cadastro Manual ----
  document.getElementById('manualAthleteForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const state = window.JIPDB.getState();
    const fullName = document.getElementById('mFullName').value.trim();
    const backName = document.getElementById('mBackName').value.trim().toUpperCase();
    const number = String(document.getElementById('mNumber').value).trim();
    const className = document.getElementById('mClass').value;
    const gender = document.getElementById('mGender').value;
    const modalities = Array.from(document.querySelectorAll('#manualModsBox input:checked')).map((i) => i.value);

    if (!modalities.length) {
      return toast('Selecione pelo menos uma modalidade esportiva ou cultural.', 'warn');
    }

    const info = getTurmaInfo(className);
    const newAth = {
      id: `ath_man_${Date.now()}`,
      fullName,
      backName,
      number,
      className,
      grade: info.grade,
      category: info.category,
      gender,
      modalities,
      active: true
    };

    state.athletes.push(newAth);
    const sess = window.JIPAuth.getSession();
    await window.JIPDB.addAuditLog(sess.name, sess.role, 'ADD_ATHLETE', `Cadastrou ${fullName} (${className}) em ${modalities.join(', ')}.`);
    toast(`Aluno ${fullName} cadastrado com sucesso!`, 'success');
    e.target.reset();
    renderMetrics();
  });

  // ---- Planilha Modelo em Blocos (.XLS) & Exemplo ----
  const SAMPLE_ATHLETES = [
    { fullName: 'Lucas Andrade', backName: 'LUCAS', number: '15', className: '8º A', gender: 'Masculino', modalities: ['Basquetebol', 'Handebol', 'Xadrez'] },
    { fullName: 'Marina Silveira', backName: 'MARINA', number: '14', className: '7º B', gender: 'Feminino', modalities: ['Voleibol', 'Queimada', 'Dança'] },
    { fullName: 'Pedro Henrique Alves', backName: 'PEDRO H.', number: '9', className: '6º A', gender: 'Masculino', modalities: ['Futebol Society', 'Cubo Mágico'] }
  ];

  function buildExcelWorkbookXml({ rows, includeBlankRows = 0 }) {
    const modCols = MODALIDADES.map((m) => m.name || m.id);
    const totalCols = 5 + modCols.length;
    const modSpan = Math.max(1, modCols.length);

    const colDefs = [
      '<Column ss:Width="195"/>',
      '<Column ss:Width="112"/>',
      '<Column ss:Width="72"/>',
      '<Column ss:Width="74"/>',
      '<Column ss:Width="86"/>',
      ...modCols.map(() => '<Column ss:Width="90"/>')
    ].join('');

    const renderDataRow = (ath) => {
      const athMods = new Set((ath.modalities || []).map((m) => normalizeText(m)));
      const cells = [
        `<Cell ss:StyleID="sCellText"><Data ss:Type="String">${escapeXml(ath.fullName || '')}</Data></Cell>`,
        `<Cell ss:StyleID="sCellCenter"><Data ss:Type="String">${escapeXml(ath.backName || '')}</Data></Cell>`,
        `<Cell ss:StyleID="sCellCenter"><Data ss:Type="String">${escapeXml(ath.number || '')}</Data></Cell>`,
        `<Cell ss:StyleID="sCellCenter"><Data ss:Type="String">${escapeXml(ath.className || '')}</Data></Cell>`,
        `<Cell ss:StyleID="sCellCenter"><Data ss:Type="String">${escapeXml(ath.gender || '')}</Data></Cell>`,
        ...MODALIDADES.map((m) => {
          const marked = athMods.has(normalizeText(m.id)) || athMods.has(normalizeText(m.name));
          return `<Cell ss:StyleID="sCellMark"><Data ss:Type="String">${marked ? 'X' : ''}</Data></Cell>`;
        })
      ];
      return `<Row ss:Height="20">${cells.join('')}</Row>`;
    };

    const emptyRowCells = Array.from({ length: totalCols }, (_, i) => {
      const style = i === 0 ? 'sCellText' : (i >= 5 ? 'sCellMark' : 'sCellCenter');
      return `<Cell ss:StyleID="${style}"><Data ss:Type="String"></Data></Cell>`;
    }).join('');
    const blankRowsXml = Array.from({ length: includeBlankRows }, () => `<Row ss:Height="20">${emptyRowCells}</Row>`).join('');

    const turmasStr = TURMAS.map((t) => t.name).join(',');
    const turmaValidation = turmasStr && turmasStr.length <= 250
      ? `<DataValidation xmlns="urn:schemas-microsoft-com:office:excel"><Range>R5C4:R250C4</Range><Type>List</Type><CellRangeList/><Value>&quot;${escapeXml(turmasStr)}&quot;</Value></DataValidation>`
      : '';
    const genderValidation = `<DataValidation xmlns="urn:schemas-microsoft-com:office:excel"><Range>R5C5:R250C5</Range><Type>List</Type><CellRangeList/><Value>&quot;Masculino,Feminino&quot;</Value></DataValidation>`;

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
  <Style ss:ID="sHead2"><Alignment ss:Horizontal="Center" ss:Vertical="Center" ss:WrapText="1"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="2" ss:Color="#15803D"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#BBF7D0"/></Borders><Font ss:FontName="Calibri" ss:Size="9.5" ss:Bold="1" ss:Color="#14532D"/><Interior ss:Color="#DCFCE7" ss:Pattern="Solid"/></Style>
  <Style ss:ID="sCellText"><Alignment ss:Horizontal="Left" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders></Style>
  <Style ss:ID="sCellCenter"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders></Style>
  <Style ss:ID="sCellMark"><Alignment ss:Horizontal="Center" ss:Vertical="Center"/><Borders><Border ss:Position="Bottom" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/><Border ss:Position="Right" ss:LineStyle="Continuous" ss:Weight="1" ss:Color="#CBD5E1"/></Borders><Font ss:FontName="Calibri" ss:Size="10" ss:Bold="1" ss:Color="#15803D"/></Style>
 </Styles>
 <Worksheet ss:Name="Inscricoes JIP 2027">
  <Table ss:ExpandedColumnCount="${totalCols}" ss:ExpandedRowCount="${4 + rows.length + includeBlankRows}">
   ${colDefs}
   <Row ss:Height="26">
    <Cell ss:MergeAcross="${totalCols - 1}" ss:StyleID="sTitle"><Data ss:Type="String">JIP 2027 — PLANILHA DE INSCRIÇÕES EM LOTE (COLÉGIO POLIEDRO)</Data></Cell>
   </Row>
   <Row ss:Height="28">
    <Cell ss:MergeAcross="${totalCols - 1}" ss:StyleID="sInstr"><Data ss:Type="String">INSTRUÇÕES: Todos os campos do Bloco 1 (*) são obrigatórios. No Bloco 2 (verde), marque &quot;X&quot; nas modalidades desejadas (opcional). Use os filtros na linha 4 para conferir por turma, gênero ou modalidade.</Data></Cell>
   </Row>
   <Row ss:Height="22">
    <Cell ss:MergeAcross="4" ss:StyleID="sBlock1"><Data ss:Type="String">BLOCO 1 — DADOS DO ALUNO (OBRIGATÓRIO *)</Data></Cell>
    <Cell ss:MergeAcross="${modSpan - 1}" ss:StyleID="sBlock2"><Data ss:Type="String">BLOCO 2 — MODALIDADES (MARQUE &quot;X&quot; NAS DESEJADAS)</Data></Cell>
   </Row>
   <Row ss:Height="30">
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Nome Completo *</Data></Cell>
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Nome nas Costas *</Data></Cell>
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Nº Camisa *</Data></Cell>
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Turma *</Data></Cell>
    <Cell ss:StyleID="sHead1"><Data ss:Type="String">Gênero *</Data></Cell>
    ${modCols.map((name) => `<Cell ss:StyleID="sHead2"><Data ss:Type="String">${escapeXml(name)}</Data></Cell>`).join('')}
   </Row>
   ${rows.map(renderDataRow).join('')}
   ${blankRowsXml}
  </Table>
  <WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel">
   <FreezePanes/>
   <FrozenNoSplit/>
   <SplitHorizontal>4</SplitHorizontal>
   <TopRowBottomPane>4</TopRowBottomPane>
   <ActivePane>2</ActivePane>
  </WorksheetOptions>
  <AutoFilter x:Range="R4C1:R${4 + rows.length + includeBlankRows}C${totalCols}" xmlns="urn:schemas-microsoft-com:office:excel"></AutoFilter>
  ${turmaValidation}
  ${genderValidation}
 </Worksheet>
</Workbook>`;
  }

  function buildSampleTsvText() {
    const modCols = MODALIDADES.map((m) => m.name || m.id);
    const header = ['Nome Completo', 'Nome nas Costas', 'Nº Camisa', 'Turma', 'Gênero', ...modCols].join('\t');
    const lines = SAMPLE_ATHLETES.map((ath) => {
      const athMods = new Set(ath.modalities.map((m) => normalizeText(m)));
      const marks = MODALIDADES.map((m) => (athMods.has(normalizeText(m.id)) || athMods.has(normalizeText(m.name)) ? 'X' : ''));
      return [ath.fullName, ath.backName, ath.number, ath.className, ath.gender, ...marks].join('\t');
    });
    return [header, ...lines].join('\n');
  }

  document.getElementById('btnDownloadTemplate').addEventListener('click', () => {
    const xmlContent = buildExcelWorkbookXml({ rows: SAMPLE_ATHLETES, includeBlankRows: 100 });
    downloadFile('modelo-inscricoes-jip2027.xls', xmlContent, 'application/vnd.ms-excel;charset=utf-8');
    toast('Planilha modelo em blocos (.XLS) baixada! Abra no Excel, preencha com "X" e envie aqui.', 'success');
  });

  document.getElementById('btnLoadSampleSheet').addEventListener('click', () => {
    document.getElementById('sheetTextarea').value = buildSampleTsvText();
    renderSpreadsheetPreview();
    toast('Exemplo em blocos carregado na prévia!', 'info');
  });

  document.getElementById('sheetFileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const headReader = new FileReader();
    headReader.onload = () => {
      const bytes = new Uint8Array(headReader.result || new ArrayBuffer(0));
      const isZipXlsx = bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4B;
      const isOleXls = bytes.length >= 4 && bytes[0] === 0xD0 && bytes[1] === 0xCF && bytes[2] === 0x11 && bytes[3] === 0xE0;
      if (isZipXlsx || isOleXls) {
        e.target.value = '';
        toast('Arquivo binário (.xlsx/.xls antigo) detectado. No Excel, salve como "Planilha XML 2003 (.xml)" ou "CSV", ou selecione as linhas e cole (Ctrl+V) abaixo!', 'warn');
        return;
      }

      const textReader = new FileReader();
      textReader.onload = () => {
        const raw = String(textReader.result || '').replace(/^\uFEFF/, '');
        const trimmed = raw.trim();
        if (trimmed.startsWith('<?xml') || trimmed.startsWith('<Workbook')) {
          const xmlRows = parseSpreadsheetXmlRows(trimmed);
          document.getElementById('sheetTextarea').value = xmlRows.map((r) => r.join('\t')).join('\n');
        } else {
          document.getElementById('sheetTextarea').value = raw;
        }
        renderSpreadsheetPreview();
        toast(`Planilha "${file.name}" carregada! Confira a prévia antes de importar.`, 'info');
      };
      textReader.readAsText(file, 'UTF-8');
    };
    headReader.readAsArrayBuffer(file.slice(0, 8));
  });

  document.getElementById('sheetTextarea').addEventListener('input', renderSpreadsheetPreview);

  // ---- Executar Importação da Planilha ----
  document.getElementById('btnRunSheetImport').addEventListener('click', async () => {
    if (!parsedPreview.length) {
      return toast('Envie a planilha (.XLS/.CSV) ou cole os dados da planilha primeiro.', 'warn');
    }

    const blockedRows = parsedPreview.filter((it) => it.block1Missing);
    if (blockedRows.length) {
      return toast(`Corrija os campos obrigatórios do Bloco 1 em ${blockedRows.length} linha(s) antes de importar.`, 'error');
    }

    const invalidRows = parsedPreview.filter((it) => !it.valid);
    if (invalidRows.length && !confirm(`${invalidRows.length} linha(s) possuem alertas de modalidade ignorada. Deseja continuar a importação?`)) {
      return;
    }

    const mode = document.getElementById('sheetImportMode').value;
    if (mode === 'replace' && !confirm('Modo SUBSTITUIR vai trocar TODOS os atletas cadastrados atualmente pelos alunos da planilha. Confirmar?')) {
      return;
    }

    const state = window.JIPDB.getState();
    const now = Date.now();
    let added = 0;
    let updated = 0;

    if (mode === 'replace') {
      state.athletes = parsedPreview.map((it, idx) => ({
        id: `ath_csv_${now}_${idx}`,
        fullName: it.fullName,
        backName: it.backName,
        number: it.number,
        className: it.className,
        grade: it.grade,
        category: it.category,
        gender: it.gender,
        modalities: it.modalities,
        active: true
      }));
      added = state.athletes.length;
    } else {
      const makeKey = (name, cls) => `${normalizeText(name)}|${normalizeText(cls)}`;
      const existingByKey = new Map((state.athletes || []).map((a) => [makeKey(a.fullName, a.className), a]));

      parsedPreview.forEach((it, idx) => {
        const key = makeKey(it.fullName, it.className);
        const existing = existingByKey.get(key);
        if (existing) {
          existing.backName = it.backName;
          existing.number = it.number;
          existing.gender = it.gender;
          existing.grade = it.grade;
          existing.category = it.category;
          if (it.modalities.length > 0) {
            existing.modalities = it.modalities;
          }
          updated++;
        } else {
          const created = {
            id: `ath_csv_${now}_${idx}`,
            fullName: it.fullName,
            backName: it.backName,
            number: it.number,
            className: it.className,
            grade: it.grade,
            category: it.category,
            gender: it.gender,
            modalities: it.modalities,
            active: true
          };
          state.athletes.push(created);
          existingByKey.set(key, created);
          added++;
        }
      });
    }

    const sess = window.JIPAuth.getSession();
    const summaryMsg = mode === 'replace'
      ? `Substituiu base por ${added} aluno(s) via planilha.`
      : `Importou planilha: ${added} novo(s), ${updated} atualizado(s).`;

    await window.JIPDB.addAuditLog(sess.name, sess.role, 'IMPORT_SPREADSHEET', summaryMsg);
    toast(summaryMsg, 'success');
    document.getElementById('sheetTextarea').value = '';
    document.getElementById('sheetFileInput').value = '';
    renderSpreadsheetPreview();
    renderMetrics();
  });

  // ---- Exportar Planilha (.XLS em Blocos compatível com Excel & Google Planilhas) ----
  document.getElementById('btnExportCsv').addEventListener('click', () => {
    const state = window.JIPDB.getState();
    const athletes = [...(state.athletes || [])].sort((a, b) =>
      a.className.localeCompare(b.className, 'pt-BR', { numeric: true }) ||
      Number(a.number) - Number(b.number)
    );
    const xmlContent = buildExcelWorkbookXml({ rows: athletes, includeBlankRows: 10 });
    downloadFile(`jip2027-atletas-${new Date().toISOString().slice(0, 10)}.xls`, xmlContent, 'application/vnd.ms-excel;charset=utf-8');
    toast(`Planilha em blocos com ${athletes.length} aluno(s) exportada para Excel (.XLS)!`, 'success');
  });

  window.JIPDB.subscribe(() => {
    refreshClassSelect();
    refreshModalityCheckboxes();
    renderMetrics();
    if (document.getElementById('sheetTextarea').value.trim()) {
      renderSpreadsheetPreview();
    }
  });
  renderMetrics();
  }

  window.JIPInitInscricoes = initInscricoesModule;

  // Fallback se aberto fora de times.html
  if (!document.getElementById('panelInscricoes')) {
    (async () => {
      const boot = await window.JIPAuth.bootPage({ pageFile: 'inscricoes.html', requiredPerm: 'view_inscricoes' });
      if (boot.allowed) initInscricoesModule();
    })();
  }
})(window);

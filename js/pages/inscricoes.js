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

  function parseSpreadsheetText(rawText) {
    const cleanText = String(rawText || '').replace(/^\uFEFF/, '').trim();
    if (!cleanText) return { items: [], delimiter: ';' };

    const delimiter = detectDelimiter(cleanText);
    const rows = parseDelimitedRows(cleanText, delimiter);
    if (!rows.length) return { items: [], delimiter };

    // Detecta cabeçalho e mapeia colunas flexivelmente
    let colIdx = { fullName: 0, backName: 1, number: 2, className: 3, gender: 4, modalities: 5 };
    let startRow = 0;

    const firstRowNorm = rows[0].map(normalizeText);
    const looksLikeHeader = firstRowNorm.some((h) =>
      h.includes('nome') || h.includes('turma') || h.includes('modalidade') || h.includes('genero')
    );

    if (looksLikeHeader) {
      startRow = 1;
      const findCol = (preds, fallback) => {
        const idx = firstRowNorm.findIndex((h) => preds.some((p) => h.includes(p)));
        return idx >= 0 ? idx : fallback;
      };
      colIdx = {
        fullName: findCol(['nome completo', 'aluno', 'estudante', 'nome'], 0),
        backName: findCol(['costas', 'apelido', 'camiseta'], 1),
        number: findCol(['numero', 'num', 'camisa', 'nº'], 2),
        className: findCol(['turma', 'sala', 'serie'], 3),
        gender: findCol(['genero', 'sexo'], 4),
        modalities: findCol(['modalidade', 'esporte', 'prova'], 5)
      };
    }

    const items = [];
    for (let r = startRow; r < rows.length; r++) {
      const cols = rows[r];
      const fullName = String(cols[colIdx.fullName] || '').trim();
      if (!fullName) continue;

      const rawBack = String(cols[colIdx.backName] || '').trim();
      const backName = (rawBack || fullName.split(/\s+/)[0]).toUpperCase();
      const rawNum = String(cols[colIdx.number] || '').replace(/[^\d]/g, '');
      const number = rawNum || String(items.length + 1);

      const clsRes = normalizeClassName(cols[colIdx.className]);
      const genRes = normalizeGender(cols[colIdx.gender]);
      const rawModCell = String(cols[colIdx.modalities] || '').trim();
      const modRes = parseModalitiesCell(rawModCell, delimiter);

      const warnings = [];
      if (!clsRes.valid) warnings.push(`Turma "${cols[colIdx.className] || ''}" não reconhecida`);
      if (!genRes.valid) warnings.push('Gênero padrão aplicado');
      if (modRes.unknown.length) warnings.push(`Modalidade(s) ignorada(s): ${modRes.unknown.join(', ')}`);

      const info = getTurmaInfo(clsRes.value);
      items.push({
        fullName,
        backName,
        number,
        className: clsRes.value,
        grade: info.grade,
        category: info.category,
        gender: genRes.value,
        modalities: modRes.resolved,
        valid: clsRes.valid && modRes.unknown.length === 0,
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
      summaryEl.innerHTML = '⚠️ Nenhuma linha de aluno encontrada. Verifique se há dados abaixo do cabeçalho.';
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:0.75rem;">Nenhum aluno reconhecido.</td></tr>';
      importBtn.disabled = true;
      return;
    }

    const warnCount = items.filter((it) => it.warnings.length > 0).length;
    const delimLabel = delimiter === '\t' ? 'Excel / Ctrl+V (TAB)' : delimiter === ';' ? 'CSV Excel (;)' : 'CSV (,)';

    summaryEl.className = warnCount > 0 ? 'alert alert-warn' : 'alert alert-success';
    summaryEl.innerHTML = warnCount > 0
      ? `⚠️ <strong>${items.length} aluno(s)</strong> lido(s) (${delimLabel}) — <strong>${warnCount}</strong> com alerta(s) para revisar antes de importar.`
      : `✅ <strong>${items.length} aluno(s)</strong> validados e prontos para importar (${delimLabel}).`;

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
            ? `<span class="chip chip-sched" title="${escapeHtml(it.warnings.join(' • '))}">⚠️ Revisar</span>`
            : '<span class="chip chip-done">✓ OK</span>'}
        </td>
      </tr>
    `).join('') + (items.length > 50 ? `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);">... e mais ${items.length - 50} aluno(s).</td></tr>` : '');

    importBtn.disabled = false;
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

  // ---- Planilha Modelo & Exemplo ----
  const SAMPLE_CSV_LINES = [
    'Nome Completo;Nome nas Costas;Numero;Turma;Genero;Modalidades',
    'Lucas Andrade;LUCAS;15;8º A;Masculino;Basquetebol, Handebol, Xadrez',
    'Marina Silveira;MARINA;14;7º B;Feminino;Voleibol, Queimada, Dança',
    'Pedro Henrique Alves;PEDRO H.;9;6º A;Masculino;Futebol Society, Cubo Mágico'
  ];

  document.getElementById('btnDownloadTemplate').addEventListener('click', () => {
    const csvContent = '\uFEFF' + SAMPLE_CSV_LINES.join('\r\n') + '\r\n';
    downloadFile('modelo-inscricoes-jip2027.csv', csvContent, 'text/csv;charset=utf-8');
    toast('Planilha modelo baixada! Abra no Excel, preencha e importe aqui.', 'success');
  });

  document.getElementById('btnLoadSampleSheet').addEventListener('click', () => {
    document.getElementById('sheetTextarea').value = SAMPLE_CSV_LINES.join('\n');
    renderSpreadsheetPreview();
    toast('Exemplo de planilha carregado na prévia!', 'info');
  });

  document.getElementById('sheetFileInput').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      document.getElementById('sheetTextarea').value = String(reader.result || '').replace(/^\uFEFF/, '');
      renderSpreadsheetPreview();
      toast(`Planilha "${file.name}" carregada! Confira a prévia antes de importar.`, 'info');
    };
    reader.readAsText(file, 'UTF-8');
  });

  document.getElementById('sheetTextarea').addEventListener('input', renderSpreadsheetPreview);

  // ---- Executar Importação da Planilha ----
  document.getElementById('btnRunSheetImport').addEventListener('click', async () => {
    if (!parsedPreview.length) {
      return toast('Envie um arquivo .CSV ou cole os dados da planilha primeiro.', 'warn');
    }

    const invalidRows = parsedPreview.filter((it) => !it.valid);
    if (invalidRows.length && !confirm(`${invalidRows.length} linha(s) possuem alertas de turma ou modalidade e serão ajustadas automaticamente. Deseja continuar a importação?`)) {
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
      ? `Substituiu base por ${added} aluno(s) via planilha CSV.`
      : `Importou planilha CSV: ${added} novo(s), ${updated} atualizado(s).`;

    await window.JIPDB.addAuditLog(sess.name, sess.role, 'IMPORT_SPREADSHEET', summaryMsg);
    toast(summaryMsg, 'success');
    document.getElementById('sheetTextarea').value = '';
    document.getElementById('sheetFileInput').value = '';
    renderSpreadsheetPreview();
    renderMetrics();
  });

  // ---- Exportar Planilha (.CSV compatível com Excel PT-BR) ----
  document.getElementById('btnExportCsv').addEventListener('click', () => {
    const state = window.JIPDB.getState();
    const athletes = [...(state.athletes || [])].sort((a, b) =>
      a.className.localeCompare(b.className, 'pt-BR', { numeric: true }) ||
      Number(a.number) - Number(b.number)
    );
    const header = 'Nome Completo;Nome nas Costas;Numero;Turma;Genero;Modalidades';
    const lines = athletes.map((a) => [
      escapeCsvCell(a.fullName),
      escapeCsvCell(a.backName),
      escapeCsvCell(a.number),
      escapeCsvCell(a.className),
      escapeCsvCell(a.gender),
      escapeCsvCell((a.modalities || []).join(', '))
    ].join(';'));

    const csvContent = '\uFEFF' + [header, ...lines].join('\r\n') + '\r\n';
    downloadFile(`jip2027-atletas-${new Date().toISOString().slice(0, 10)}.csv`, csvContent, 'text/csv;charset=utf-8');
    toast(`Planilha com ${athletes.length} aluno(s) exportada para Excel (.CSV)!`, 'success');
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

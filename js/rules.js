/**
 * ============================================================================
 * SISTEMA JIP 2027 — MOTOR DE REGRAS OFICIAIS (REGULAMENTO JIP POLIEDRO)
 * ============================================================================
 * Implementa fielmente:
 * - 19 Turmas (6º A–D, 7º A–E, 8º A–E, 9º A–E)
 * - 14 Modalidades (5 Coletivas, 6 Individuais/E-sports, 3 Culturais) + Gincana Solidária
 * - 16 Competições de Chaveamento/Premiação (Art. 13º e Art. 158º)
 * - Quórum mínimo (Art. 12º) e regra Queimada (4 meninos + 4 meninas)
 * - Pontuação Fase de Grupos (Art. 17º e Art. 45º Vôlei)
 * - Cruzamento Olímpico (6º x 7º e 8º x 9º — Art. 13º)
 * - Classificação Geral (Ouro=5, Prata=3, Bronze=2, 4º=1 + Inscrições + Gincana)
 * - Motor de Suspensões (2 Amarelos / 1 Vermelho / Vôlei A+V separados)
 */
(function (window) {
  'use strict';

  const TURMAS = [
    { id: '6A', name: '6º A', grade: '6º Ano', category: '6º/7º', group9: null },
    { id: '6B', name: '6º B', grade: '6º Ano', category: '6º/7º', group9: null },
    { id: '6C', name: '6º C', grade: '6º Ano', category: '6º/7º', group9: null },
    { id: '6D', name: '6º D', grade: '6º Ano', category: '6º/7º', group9: null },
    { id: '7A', name: '7º A', grade: '7º Ano', category: '6º/7º', group9: null },
    { id: '7B', name: '7º B', grade: '7º Ano', category: '6º/7º', group9: null },
    { id: '7C', name: '7º C', grade: '7º Ano', category: '6º/7º', group9: null },
    { id: '7D', name: '7º D', grade: '7º Ano', category: '6º/7º', group9: null },
    { id: '7E', name: '7º E', grade: '7º Ano', category: '6º/7º', group9: null },
    { id: '8A', name: '8º A', grade: '8º Ano', category: '8º/9º', group9: null },
    { id: '8B', name: '8º B', grade: '8º Ano', category: '8º/9º', group9: null },
    { id: '8C', name: '8º C', grade: '8º Ano', category: '8º/9º', group9: null },
    { id: '8D', name: '8º D', grade: '8º Ano', category: '8º/9º', group9: null },
    { id: '8E', name: '8º E', grade: '8º Ano', category: '8º/9º', group9: null },
    { id: '9A', name: '9º A', grade: '9º Ano', category: '8º/9º', group9: 'A' },
    { id: '9B', name: '9º B', grade: '9º Ano', category: '8º/9º', group9: 'A' },
    { id: '9C', name: '9º C', grade: '9º Ano', category: '8º/9º', group9: 'A' },
    { id: '9D', name: '9º D', grade: '9º Ano', category: '8º/9º', group9: 'B' },
    { id: '9E', name: '9º E', grade: '9º Ano', category: '8º/9º', group9: 'B' }
  ];

  const MODALIDADES = [
    {
      id: 'Basquetebol', name: 'Basquetebol', type: 'Coletiva', theme: 'basquete',
      periods: 2, periodSeconds: 600, overtimeSeconds: 120, allowDraw: false, minPlayers: 4, courtPlayers: 5,
      scoreButtons: [
        { label: '+1 LL', pts: 1, eventType: 'cesta_1' },
        { label: '+2 PTS', pts: 2, eventType: 'cesta_2' },
        { label: '+3 PTS', pts: 3, eventType: 'cesta_3' }
      ],
      hasCards: true, hasBlueCard: false, redCardRecoverySeconds: 180, redCardRecoveryOnGoal: false, defaultVenue: 'Ginásio Superior',
      ruleNote: '2 tempos de 10 min (1º Fem / 2º Masc). Mínimo 4 atletas. Sem empate (prorrogação 2 min + lances livres).'
    },
    {
      id: 'Futebol Society', name: 'Futebol Society', type: 'Coletiva', theme: 'campo',
      periods: 2, periodSeconds: 720, allowDraw: true, minPlayers: 5, courtPlayers: 6,
      scoreButtons: [{ label: '+1 GOL', pts: 1, eventType: 'gol' }],
      hasCards: true, hasBlueCard: false, redCardRecoverySeconds: 180, redCardRecoveryOnGoal: true, defaultVenue: 'Campo',
      ruleNote: '2 tempos de 12 min corridos. Mínimo 5 atletas (1 gol + 5 linha). 2 amarelos/1 vermelho = 1 jogo suspensão; recomposição 3 min ou 1 gol.'
    },
    {
      id: 'Handebol', name: 'Handebol', type: 'Coletiva', theme: 'handebol',
      periods: 2, periodSeconds: 720, allowDraw: true, minPlayers: 6, courtPlayers: 7,
      scoreButtons: [{ label: '+1 GOL', pts: 1, eventType: 'gol' }],
      hasCards: true, hasBlueCard: true, redCardRecoverySeconds: 180, redCardRecoveryOnGoal: true, defaultVenue: 'Quadra Externa 1',
      ruleNote: '2 tempos de 12 min corridos. Mínimo 6 atletas. Cartão Azul = 2:00 min; Vermelho = recomposição 3 min ou 1 gol + 1 jogo suspensão.'
    },
    {
      id: 'Voleibol', name: 'Voleibol', type: 'Coletiva', theme: 'volei',
      periods: 3, periodSeconds: 600, tieBreakSeconds: 300, isSetBased: true, allowDraw: false, minPlayers: 5, courtPlayers: 6,
      scoreButtons: [{ label: '+1 PONTO', pts: 1, eventType: 'ponto_volei' }],
      hasCards: true, hasBlueCard: false, defaultVenue: 'Ginásio Superior',
      ruleNote: 'Melhor de 3 sets (10/10/5 min, vantagem mín. 2 pts). 1º Fem, 2º Masc, 3º Misto (3M+3F). Mín. 5 atletas. Amarelo=+1pt adversário; A+V separados=+1 jogo susp.'
    },
    {
      id: 'Queimada', name: 'Queimada', type: 'Coletiva', theme: 'queimada',
      periods: 1, periodSeconds: 1200, overtimeSeconds: 180, allowDraw: false, minPlayers: 8, minBoys: 4, minGirls: 4, courtPlayers: 10,
      scoreButtons: [{ label: '+1 QUEIMOU ADV.', pts: 1, eventType: 'queimado' }],
      hasCards: false, hasBlueCard: false, defaultVenue: 'Quadra Externa 2',
      ruleNote: 'Partida de 20 min (morte súbita 3 min em empate). 10 jogadores (5M+5F). Mínimo: 4 meninos e 4 meninas equilibrados. Vence quem mantiver mais atletas em quadra (Art. 149º).'
    },
    {
      id: 'Xadrez', name: 'Xadrez', type: 'Individual', theme: 'handebol',
      periods: 1, periodSeconds: 600, allowDraw: true, minPlayers: 1,
      scoreButtons: [{ label: '+1 PT', pts: 1, eventType: 'ponto' }],
      hasCards: false, hasBlueCard: false, skipScorerPicker: true, defaultVenue: 'Quadra Externa 2',
      ruleNote: 'Regras FIDE (Arts. 98º–103º). Vitória +3, Empate +1, Derrota 0. Relógio 10 min (rodadas 1–4) e 15 min (5ª rodada). Top 5 individual soma bônus (5/4/3/2/1 pts) à equipe.'
    },
    {
      id: 'Tênis de Mesa', name: 'Tênis de Mesa', type: 'Individual', theme: 'volei',
      periods: 3, periodSeconds: 600, isSetBased: true, setTargetPoints: 11, allowDraw: false, minPlayers: 1,
      scoreButtons: [{ label: '+1 PT', pts: 1, eventType: 'ponto' }],
      hasCards: false, hasBlueCard: false, skipScorerPicker: true, defaultVenue: 'Ginásio Superior',
      ruleNote: 'Individual Masc/Fem (Arts. 89º–91º). Melhor de 3 sets de 11 pontos (vantagem mín. 2 pts, saque alternado a cada 2 pontos). Eliminação simples.'
    },
    {
      id: 'Cubo Mágico', name: 'Cubo Mágico', type: 'Individual', theme: 'basquete',
      periods: 1, periodSeconds: 300, allowDraw: false, minPlayers: 1,
      scoreButtons: [{ label: '+1 PT', pts: 1, eventType: 'ponto' }],
      hasCards: false, hasBlueCard: false, skipScorerPicker: true, defaultVenue: 'Ginásio Superior',
      ruleNote: 'Individual misto 3x3x3 (Arts. 92º–97º). Limite 5 min por montagem; 3 tentativas (vale melhor tempo). 8 melhores médias avançam às quartas X1.'
    },
    {
      id: 'Quizz', name: 'Quizz', type: 'Individual', theme: 'handebol',
      periods: 1, periodSeconds: 900, allowDraw: false, minPlayers: 3, maxPlayers: 6,
      scoreButtons: [{ label: '+10 PTS', pts: 10, eventType: 'ponto' }],
      hasCards: false, hasBlueCard: false, skipScorerPicker: true, defaultVenue: 'Ginásio Superior',
      ruleNote: 'Equipes de 3 a 6 alunos por rodada (Arts. 131º–136º). 10 perguntas por rodada (assertividade e rapidez). Sem empate (nova disputa).'
    },
    {
      id: 'FIFA', name: 'FIFA (FC)', type: 'E-sports', theme: 'futsal',
      periods: 2, periodSeconds: 240, allowDraw: false, minPlayers: 2,
      scoreButtons: [{ label: '+1 GOL', pts: 1, eventType: 'gol' }],
      hasCards: false, hasBlueCard: false, skipScorerPicker: false, defaultVenue: 'Quadra Externa 1',
      ruleNote: 'FC 26 no PS4 em duplas (cada integrante joga 1 tempo — Arts. 104º–111º). 2 tempos de 4 min. Eliminação simples; empate vai direto aos pênaltis (sem prorrogação).'
    },
    {
      id: 'Just Dance', name: 'Just Dance', type: 'E-sports', theme: 'queimada',
      periods: 1, periodSeconds: 300, allowDraw: false, minPlayers: 1,
      scoreButtons: [{ label: '+100 PTS', pts: 100, eventType: 'ponto' }],
      hasCards: false, hasBlueCard: false, skipScorerPicker: true, defaultVenue: 'Ginásio Superior',
      ruleNote: 'Just Dance 2022 (Xbox One — Arts. 112º–116º). Individual ou grupo; eliminação simples. Finais (1º/2º e 3º/4º) decididas em melhor de 3 músicas.'
    },
    {
      id: 'Canto', name: 'Canto', type: 'Cultural', theme: 'queimada',
      periods: 1, periodSeconds: 300, allowDraw: false, minPlayers: 1, maxPlayers: 5,
      scoreButtons: [{ label: '+1 NOTA', pts: 1, eventType: 'nota' }],
      hasCards: false, hasBlueCard: false, skipScorerPicker: true, defaultVenue: 'Ginásio Superior',
      ruleNote: 'Playback ou a capela (Arts. 124º–126º). Até 5 alunos (máx. 3 apresentações/turma; 1 por aluno). Notas 0–10: Técnica, Ritmo, Interpretação, Musicalidade e Afinação.'
    },
    {
      id: 'Dança', name: 'Dança', type: 'Cultural', theme: 'queimada',
      periods: 1, periodSeconds: 300, allowDraw: false, minPlayers: 1, maxPlayers: 7,
      scoreButtons: [{ label: '+1 NOTA', pts: 1, eventType: 'nota' }],
      hasCards: false, hasBlueCard: false, skipScorerPicker: true, defaultVenue: 'Ginásio Superior',
      ruleNote: 'Gênero livre, até 5 min (Arts. 117º–123º). Até 7 alunos (máx. 3 apresentações/turma; 1 por aluno). Notas 0–10: Técnica, Composição, Artística e Caracterização.'
    },
    {
      id: 'Instrumento', name: 'Instrumento', type: 'Cultural', theme: 'basquete',
      periods: 1, periodSeconds: 300, allowDraw: false, minPlayers: 1, maxPlayers: 1,
      scoreButtons: [{ label: '+1 NOTA', pts: 1, eventType: 'nota' }],
      hasCards: false, hasBlueCard: false, skipScorerPicker: true, defaultVenue: 'Ginásio Superior',
      ruleNote: 'Audição individual com repertório livre (Arts. 127º–130º). Aluno traz instrumento/cabos. Notas 0–10: Técnica, Ritmo, Interpretação, Musicalidade e Afinação.'
    }
  ];

  // As 16 competições oficiais do Art. 158º (+ Gincana Solidária na Classificação Geral)
  const COMPETICOES_16 = [
    { id: 'Basquetebol', label: 'Basquetebol', modality: 'Basquetebol', gender: 'Misto (Fem/Masc)' },
    { id: 'Handebol', label: 'Handebol', modality: 'Handebol', gender: 'Misto (Fem/Masc)' },
    { id: 'Futebol Society', label: 'Futebol Society', modality: 'Futebol Society', gender: 'Misto (Fem/Masc)' },
    { id: 'Voleibol', label: 'Voleibol', modality: 'Voleibol', gender: 'Misto (Fem/Masc)' },
    { id: 'Queimada', label: 'Queimada', modality: 'Queimada', gender: 'Misto (5M+5F)' },
    { id: 'Xadrez Individual', label: 'Xadrez (Individual)', modality: 'Xadrez', gender: 'Misto' },
    { id: 'Xadrez Equipe', label: 'Xadrez (Equipe)', modality: 'Xadrez', gender: 'Misto' },
    { id: 'Tênis de Mesa Masc', label: 'Tênis de Mesa Masculino', modality: 'Tênis de Mesa', gender: 'Masculino' },
    { id: 'Tênis de Mesa Fem', label: 'Tênis de Mesa Feminino', modality: 'Tênis de Mesa', gender: 'Feminino' },
    { id: 'Cubo Mágico', label: 'Cubo Mágico', modality: 'Cubo Mágico', gender: 'Misto' },
    { id: 'Quizz', label: 'Quizz', modality: 'Quizz', gender: 'Misto' },
    { id: 'FIFA', label: 'FIFA (FC)', modality: 'FIFA', gender: 'Duplas' },
    { id: 'Just Dance', label: 'Just Dance', modality: 'Just Dance', gender: 'Misto' },
    { id: 'Canto', label: 'Canto', modality: 'Canto', gender: 'Cultural' },
    { id: 'Dança', label: 'Dança', modality: 'Dança', gender: 'Cultural' },
    { id: 'Instrumento', label: 'Instrumento', modality: 'Instrumento', gender: 'Cultural' }
  ];

  const VENUES = [
    'Quadra Externa 1',
    'Quadra Externa 2',
    'Campo',
    'Ginásio Superior'
  ];

  const DEFAULT_VENUES_DETAIL = [
    { id: 'ven_quadra_ext_1', name: 'Quadra Externa 1', type: 'Externa', status: 'disponivel', note: 'Quadra poliesportiva descoberta (Handebol / FIFA apoio).', active: true, isDefault: true },
    { id: 'ven_quadra_ext_2', name: 'Quadra Externa 2', type: 'Externa', status: 'disponivel', note: 'Quadra poliesportiva descoberta (Queimada / Xadrez apoio).', active: true, isDefault: true },
    { id: 'ven_campo', name: 'Campo', type: 'Externa', status: 'disponivel', note: 'Campo society descoberto (sujeito a plano de chuva).', active: true, isDefault: true },
    { id: 'ven_ginasio_sup', name: 'Ginásio Superior', type: 'Coberta', status: 'disponivel', note: 'Espaço coberto principal (Basquete, Vôlei, Tênis de Mesa, Cultural).', active: true, isDefault: true }
  ];

  const DEFAULT_TURMAS = TURMAS.map((t) => JSON.parse(JSON.stringify(t)));
  const DEFAULT_MODALIDADES = MODALIDADES.map((m) => JSON.parse(JSON.stringify(m)));
  const DEFAULT_COMPETICOES = COMPETICOES_16.map((c) => JSON.parse(JSON.stringify(c)));
  const VENUES_CATALOG = DEFAULT_VENUES_DETAIL.map((v) => ({ ...v }));

  function cloneList(list) {
    return JSON.parse(JSON.stringify(list || []));
  }

  function ensureCatalog(state) {
    if (!state || typeof state !== 'object') return null;
    if (!state.catalog || typeof state.catalog !== 'object') {
      state.catalog = {
        allowEmpty: false,
        classes: cloneList(DEFAULT_TURMAS),
        sports: cloneList(DEFAULT_MODALIDADES),
        competitions: cloneList(DEFAULT_COMPETICOES),
        venues: cloneList(DEFAULT_VENUES_DETAIL),
        relocationHistory: []
      };
    } else {
      const allowEmpty = Boolean(state.catalog.allowEmpty);
      if (!Array.isArray(state.catalog.classes) || (!allowEmpty && state.catalog.classes.length === 0)) {
        state.catalog.classes = allowEmpty ? [] : cloneList(DEFAULT_TURMAS);
      }
      if (!Array.isArray(state.catalog.sports) || (!allowEmpty && state.catalog.sports.length === 0)) {
        state.catalog.sports = allowEmpty ? [] : cloneList(DEFAULT_MODALIDADES);
      }
      if (!Array.isArray(state.catalog.competitions) || (!allowEmpty && state.catalog.competitions.length === 0)) {
        state.catalog.competitions = allowEmpty ? [] : cloneList(DEFAULT_COMPETICOES);
      }
      if (!Array.isArray(state.catalog.venues) || (!allowEmpty && state.catalog.venues.length === 0)) {
        state.catalog.venues = allowEmpty ? [] : cloneList(DEFAULT_VENUES_DETAIL);
      }
      if (!Array.isArray(state.catalog.relocationHistory)) {
        state.catalog.relocationHistory = [];
      }
    }
    return state.catalog;
  }

  function syncFromState(state) {
    const cat = ensureCatalog(state);
    if (!cat) return;

    // Garante propriedades de conformidade (prorrogação / recomposição) em catálogos já salvos
    const defaultById = new Map(DEFAULT_MODALIDADES.map((d) => [d.id, d]));
    cat.sports.forEach((s) => {
      const def = defaultById.get(s.id);
      if (!def) return;
      if (s.overtimeSeconds === undefined && def.overtimeSeconds !== undefined) s.overtimeSeconds = def.overtimeSeconds;
      if (s.redCardRecoverySeconds === undefined && def.redCardRecoverySeconds !== undefined) s.redCardRecoverySeconds = def.redCardRecoverySeconds;
      if (s.redCardRecoveryOnGoal === undefined && def.redCardRecoveryOnGoal !== undefined) s.redCardRecoveryOnGoal = def.redCardRecoveryOnGoal;
      if (s.hasCards === undefined && def.hasCards !== undefined) s.hasCards = def.hasCards;
      if (s.skipScorerPicker === undefined && def.skipScorerPicker !== undefined) s.skipScorerPicker = def.skipScorerPicker;
      if (s.isSetBased === undefined && def.isSetBased !== undefined) s.isSetBased = def.isSetBased;
      if (s.setTargetPoints === undefined && def.setTargetPoints !== undefined) s.setTargetPoints = def.setTargetPoints;
      if (s.maxPlayers === undefined && def.maxPlayers !== undefined) s.maxPlayers = def.maxPlayers;
      if (!s.ruleNote && def.ruleNote) s.ruleNote = def.ruleNote;
      if (s.id === 'Queimada' && Array.isArray(s.scoreButtons) && s.scoreButtons[0] && s.scoreButtons[0].label === '+1 QUEIMADO') {
        s.scoreButtons[0].label = '+1 QUEIMOU ADV.';
      }
    });

    TURMAS.splice(0, TURMAS.length, ...cloneList(cat.classes));
    MODALIDADES.splice(0, MODALIDADES.length, ...cloneList(cat.sports));
    COMPETICOES_16.splice(0, COMPETICOES_16.length, ...cloneList(cat.competitions));
    VENUES_CATALOG.splice(0, VENUES_CATALOG.length, ...cloneList(cat.venues));

    const activeVenueNames = cat.venues
      .filter((v) => v && v.active !== false && v.name)
      .map((v) => v.name);
    const fallbackNames = activeVenueNames.length
      ? activeVenueNames
      : cat.venues.filter((v) => v && v.name).map((v) => v.name);
    VENUES.splice(0, VENUES.length, ...fallbackNames);
  }

  const EVENT_DAYS = [
    { key: '2027-09-13', label: 'Seg 13/Set', note: 'Abertura / Preparação' },
    { key: '2027-09-14', label: 'Ter 14/Set', note: 'Dia 1 — Fase de Grupos' },
    { key: '2027-09-15', label: 'Qua 15/Set', note: 'Dia 2 — Fase de Grupos' },
    { key: '2027-09-16', label: 'Qui 16/Set', note: 'Dia 3 — Semifinais' },
    { key: '2027-09-17', label: 'Sex 17/Set', note: 'Dia 4 — Finais & Encerramento' }
  ];

  function buildTimeSlots(stepMinutes = 15, startHour = 7, endHour = 19) {
    const step = Math.max(5, Math.min(60, Number(stepMinutes) || 15));
    const slots = [];
    for (let totalMin = startHour * 60; totalMin <= endHour * 60; totalMin += step) {
      const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
      const mm = String(totalMin % 60).padStart(2, '0');
      slots.push(`${hh}:${mm}`);
    }
    return slots;
  }

  function normalizeTimeString(raw, fallback = '08:00') {
    const m = String(raw || '').trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return fallback;
    const hh = Math.max(0, Math.min(23, Number(m[1])));
    const mm = Math.max(0, Math.min(59, Number(m[2])));
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  }

  // Horários oficiais fracionados de 15 em 15 minutos (07:00 às 19:00 — ex.: 07:30, 08:15, 12:15, 16:30)
  const TIME_SLOTS = buildTimeSlots(15, 7, 19);

  function getModalityConfig(name) {
    return MODALIDADES.find((m) => m.id === name || m.name === name) || MODALIDADES[0] || DEFAULT_MODALIDADES[0];
  }

  function getTurmaInfo(nameOrId) {
    return TURMAS.find((t) => t.name === nameOrId || t.id === nameOrId) || { name: nameOrId, grade: '6º Ano', category: '6º/7º' };
  }

  /**
   * Calcula se um atleta está suspenso com base nos cartões acumulados nas partidas finalizadas,
   * respeitando regras próprias do Voleibol (Arts. 40º–44º), suspensões já cumpridas (1 jogo)
   * e suspensões manuais da Comissão Organizadora (Art. 33º).
   */
  function getAthleteSuspensionStatus(athlete, matches, manualSuspensions = [], servedSuspensions = null) {
    const manual = manualSuspensions.find((s) => s.athleteId === athlete.id && s.active);
    if (manual) {
      return {
        suspended: true,
        isManual: true,
        reason: manual.reason || 'Suspensão disciplinar da Comissão',
        yellowCount: 0,
        redCount: 1,
        blueCount: 0,
        volleyDisqCount: 0,
        pendingGames: 1
      };
    }

    const servedList = Array.isArray(servedSuspensions)
      ? servedSuspensions
      : ((window.JIPDB && window.JIPDB.getState && window.JIPDB.getState() && window.JIPDB.getState().servedSuspensions) || []);

    let yellowCount = 0;
    let redCount = 0;
    let blueCount = 0;
    let volleyDisqCount = 0;

    (matches || []).forEach((m) => {
      if (m.status !== 'finalizada') return;
      const isVolley = m.modality === 'Voleibol';
      (m.events || []).forEach((ev) => {
        if (ev.athleteId !== athlete.id) return;
        if (isVolley) {
          // Arts. 41º–44º: no Vôlei, apenas Amarelo+Vermelho SEPARADOS gera 1 jogo de suspensão
          if (ev.type === 'cartao_av_separados') volleyDisqCount++;
        } else {
          if (ev.type === 'cartao_amarelo') yellowCount++;
          if (ev.type === 'cartao_vermelho') redCount++;
          if (ev.type === 'cartao_azul') blueCount++;
        }
      });
    });

    // Regra oficial: 2 amarelos ou 1 vermelho (demais modalidades) ou A+V separados (Vôlei) = 1 jogo de suspensão
    const earnedSuspensions = redCount + Math.floor(yellowCount / 2) + volleyDisqCount;
    const servedCount = servedList.filter((s) => s.athleteId === athlete.id).length;
    const pendingGames = Math.max(0, earnedSuspensions - servedCount);
    const autoSuspended = pendingGames > 0;

    let reason = '';
    if (autoSuspended) {
      if (volleyDisqCount > 0 && redCount === 0 && yellowCount < 2) {
        reason = `Vôlei: Amarelo+Vermelho separados — Art. 44º (${pendingGames} jogo${pendingGames > 1 ? 's' : ''})`;
      } else if (redCount >= 1) {
        reason = `Cartão Vermelho (${redCount}) — ${pendingGames} jogo${pendingGames > 1 ? 's' : ''} pendente${pendingGames > 1 ? 's' : ''}`;
      } else {
        reason = `Acúmulo de ${yellowCount} Cartões Amarelos — ${pendingGames} jogo${pendingGames > 1 ? 's' : ''} pendente${pendingGames > 1 ? 's' : ''}`;
      }
    }

    return {
      suspended: autoSuspended,
      isManual: false,
      reason,
      yellowCount,
      redCount,
      blueCount,
      volleyDisqCount,
      pendingGames
    };
  }

  /**
   * Validação pré-jogo (Art. 12º e Art. 138º Queimada)
   */
  function validatePreGameLineup(modalityName, presentAthletes) {
    const cfg = getModalityConfig(modalityName);
    const errors = [];
    const warnings = [];
    const total = presentAthletes.length;
    const boys = presentAthletes.filter((a) => a.gender === 'Masculino').length;
    const girls = presentAthletes.filter((a) => a.gender === 'Feminino').length;

    if (modalityName === 'Queimada') {
      if (boys < 4) errors.push(`Queimada exige mínimo de 4 meninos presentes (atual: ${boys}).`);
      if (girls < 4) errors.push(`Queimada exige mínimo de 4 meninas presentes (atual: ${girls}).`);
      if (total < 8) errors.push(`Quórum mínimo na Queimada é 8 atletas (atual: ${total}).`);
      if (boys >= 4 && girls >= 4 && boys !== girls) {
        warnings.push(`Atenção (Art. 138º): na Queimada, a quantidade de meninos e meninas em quadra deve ser equilibrada (marcados: ${boys}M × ${girls}F).`);
      }
    } else if (total < cfg.minPlayers) {
      errors.push(`${modalityName} exige quórum mínimo de ${cfg.minPlayers} atleta(s) (atual: ${total}). Risco de W.O. (Art. 12º).`);
    }

    if (cfg.maxPlayers && total > cfg.maxPlayers) {
      warnings.push(`Atenção (Regulamento): ${modalityName} prevê no máximo ${cfg.maxPlayers} atleta(s) por rodada/apresentação (marcados: ${total}).`);
    }

    if (cfg.type === 'Coletiva' && modalityName !== 'Queimada' && (boys === 0 || girls === 0)) {
      warnings.push('Atenção (Art. 11º): recomenda-se elenco Feminino e Masculino para 1º e 2º tempos.');
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      counts: { total, boys, girls }
    };
  }

  /**
   * Tabela de Classificação de Grupo (Pontos Corridos — Art. 17º, 45º, 62º, 76º e 88º)
   * Critérios oficiais: 1. PTS -> 2. Vitórias -> 3. Saldo -> 4. Pró -> 5. Confronto Direto -> 6. Vermelhos -> 7. Amarelos
   */
  function computeGroupStandings(teamNames, matches, modalityName) {
    const map = {};
    teamNames.forEach((t) => {
      map[t] = {
        team: t, pts: 0, j: 0, v: 0, e: 0, d: 0, wo: 0,
        gp: 0, gc: 0, sg: 0, yellow: 0, red: 0, avgRatio: 0
      };
    });

    const isVolley = modalityName === 'Voleibol';
    const h2h = {}; // key: "teamA|teamB" => { ptsA, ptsB, diffA }

    function addH2H(tA, tB, ptsA, ptsB, sA, sB) {
      const k1 = `${tA}|${tB}`;
      const k2 = `${tB}|${tA}`;
      if (!h2h[k1]) h2h[k1] = { pts: 0, oppPts: 0, diff: 0 };
      if (!h2h[k2]) h2h[k2] = { pts: 0, oppPts: 0, diff: 0 };
      h2h[k1].pts += ptsA; h2h[k1].oppPts += ptsB; h2h[k1].diff += (sA - sB);
      h2h[k2].pts += ptsB; h2h[k2].oppPts += ptsA; h2h[k2].diff += (sB - sA);
    }

    (matches || []).forEach((m) => {
      if (m.status !== 'finalizada') return;
      if (!map[m.teamA] || !map[m.teamB]) return;

      const rowA = map[m.teamA];
      const rowB = map[m.teamB];
      const sA = Number(m.scoreA || 0);
      const sB = Number(m.scoreB || 0);

      rowA.j++;
      rowB.j++;
      rowA.gp += sA;
      rowA.gc += sB;
      rowB.gp += sB;
      rowB.gc += sA;

      (m.events || []).forEach((ev) => {
        const target = ev.team === m.teamA ? rowA : ev.team === m.teamB ? rowB : null;
        if (!target) return;
        if (ev.type === 'cartao_amarelo') target.yellow++;
        if (ev.type === 'cartao_vermelho' || ev.type === 'cartao_av_juntos' || ev.type === 'cartao_av_separados') target.red++;
      });

      let pA = 0;
      let pB = 0;
      if (m.woWinner) {
        if (m.woWinner === m.teamA) {
          rowA.v++; pA = 3;
          rowB.d++; rowB.wo++; pB = -3;
        } else {
          rowB.v++; pB = 3;
          rowA.d++; rowA.wo++; pA = -3;
        }
      } else if (isVolley) {
        // Art. 45º: 2x0=+3, 2x1=+2, 1x2=+1, 0x2=0
        if (sA > sB) {
          rowA.v++; rowB.d++;
          if (sB === 0) { pA = 3; pB = 0; } else { pA = 2; pB = 1; }
        } else if (sB > sA) {
          rowB.v++; rowA.d++;
          if (sA === 0) { pB = 3; pA = 0; } else { pB = 2; pA = 1; }
        }
      } else {
        if (sA > sB) {
          rowA.v++; pA = 3;
          rowB.d++; pB = 0;
        } else if (sB > sA) {
          rowB.v++; pB = 3;
          rowA.d++; pA = 0;
        } else if (m.penalties && m.penalties.winner) {
          // Art. 17º § único / Art. 88º: Basquete e modalidades sem empate decididos nos lances livres/pênaltis
          if (m.penalties.winner === m.teamA) {
            rowA.v++; pA = 3;
            rowB.d++; pB = 0;
          } else {
            rowB.v++; pB = 3;
            rowA.d++; pA = 0;
          }
        } else {
          rowA.e++; rowB.e++;
          pA = 1; pB = 1;
        }
      }

      rowA.pts += pA;
      rowB.pts += pB;
      addH2H(m.teamA, m.teamB, pA, pB, sA, sB);
    });

    const list = Object.values(map).map((r) => ({
      ...r,
      sg: r.gp - r.gc,
      maxPts: r.j * 3,
      avgRatio: r.j > 0 ? Number((r.pts / (r.j * 3)).toFixed(4)) : 0
    }));

    list.sort((a, b) => {
      if (b.pts !== a.pts) return b.pts - a.pts;
      if (b.v !== a.v) return b.v - a.v;
      if (b.sg !== a.sg) return b.sg - a.sg;
      if (b.gp !== a.gp) return b.gp - a.gp;
      // 5º critério oficial: Confronto Direto
      const rec = h2h[`${a.team}|${b.team}`];
      if (rec) {
        if (rec.oppPts !== rec.pts) return rec.oppPts - rec.pts;
        if (rec.diff !== 0) return -rec.diff;
      }
      if (a.red !== b.red) return a.red - b.red;
      if (a.yellow !== b.yellow) return a.yellow - b.yellow;
      return a.team.localeCompare(b.team, 'pt-BR');
    });
    return list;
  }

  /**
   * Retorna os 2 classificados de uma série para o Cruzamento Olímpico (Art. 13º).
   * Para o 9º Ano, calcula Grupo A (9º A–C) e Grupo B (9º D–E) separadamente e ranqueia
   * os campeões de cada grupo por média de pontuação (aproveitamento) e critérios de desempate.
   */
  function computeGradeQualifiers(grade, groupMatches, modalityName) {
    if (grade === '9º Ano') {
      const teamsA = TURMAS.filter((t) => t.grade === '9º Ano' && t.group9 === 'A').map((t) => t.name);
      const teamsB = TURMAS.filter((t) => t.grade === '9º Ano' && t.group9 === 'B').map((t) => t.name);
      const stA = computeGroupStandings(teamsA, groupMatches, modalityName);
      const stB = computeGroupStandings(teamsB, groupMatches, modalityName);
      const winners = [stA[0], stB[0]].filter(Boolean).sort((a, b) =>
        b.avgRatio - a.avgRatio ||
        b.pts - a.pts ||
        b.v - a.v ||
        b.sg - a.sg ||
        b.gp - a.gp ||
        a.red - b.red ||
        a.yellow - b.yellow ||
        a.team.localeCompare(b.team, 'pt-BR')
      );
      return {
        isSplit9: true,
        groups: [
          { key: 'A', label: '9º Ano — Grupo A', standings: stA },
          { key: 'B', label: '9º Ano — Grupo B', standings: stB }
        ],
        first: winners[0] ? winners[0].team : '1º 9º Ano',
        second: winners[1] ? winners[1].team : '2º 9º Ano',
        qualifiers: winners
      };
    }

    const teams = TURMAS.filter((t) => t.grade === grade).map((t) => t.name);
    const st = computeGroupStandings(teams, groupMatches, modalityName);
    return {
      isSplit9: false,
      groups: [{ key: 'U', label: grade, standings: st }],
      first: st[0] ? st[0].team : `1º ${grade}`,
      second: st[1] ? st[1].team : `2º ${grade}`,
      qualifiers: st.slice(0, 2)
    };
  }

  function getPenaltyConfig(modalityName) {
    if (modalityName === 'Futebol Society') {
      return {
        enabled: true,
        icon: '',
        title: 'Disputa de Pênaltis',
        shortLabel: 'Pênaltis',
        btnLabel: ' Modo Pênaltis',
        regularKicks: 4,
        alternateGender: true,
        suddenDeathFromStart: false,
        ruleText: 'Art. 63º: Série de 4 penalidades alternadas (2 meninas + 2 meninos, cobradores diferentes). Persistindo empate, alternadas até vencedor.'
      };
    }
    if (modalityName === 'Handebol') {
      return {
        enabled: true,
        icon: '',
        title: 'Tiros Livres de 7 Metros',
        shortLabel: '7 Metros',
        btnLabel: ' Tiros de 7m',
        regularKicks: 4,
        alternateGender: true,
        suddenDeathFromStart: false,
        ruleText: 'Art. 75º: Série de 4 tiros de 7 metros alternados (2 meninas + 2 meninos, cobradores diferentes). Persistindo empate, alternados até vencedor.'
      };
    }
    if (modalityName === 'Basquetebol') {
      return {
        enabled: true,
        icon: '',
        title: 'Lances Livres Alternados',
        shortLabel: 'Lances Livres',
        btnLabel: ' Lances Livres',
        regularKicks: 4,
        alternateGender: true,
        suddenDeathFromStart: true,
        ruleText: 'Art. 88º: Persistindo o empate após prorrogação (2 min), desempate em lances livres alternados intercalando meninas e meninos.'
      };
    }
    if (modalityName === 'FIFA') {
      return {
        enabled: true,
        icon: '',
        title: 'Disputa de Pênaltis (FIFA)',
        shortLabel: 'Pênaltis',
        btnLabel: ' Modo Pênaltis',
        regularKicks: 5,
        alternateGender: false,
        suddenDeathFromStart: false,
        ruleText: 'Art. 109º: Empate no tempo normal vai direto para cobranças de penalidades (sem prorrogação).'
      };
    }
    return {
      enabled: false,
      icon: '',
      title: 'Disputa de Pênaltis',
      shortLabel: 'Pênaltis',
      btnLabel: ' Modo Pênaltis',
      regularKicks: 4,
      alternateGender: true,
      suddenDeathFromStart: false,
      ruleText: ''
    };
  }

  function evaluatePenaltyShootout(penalties, teamA, teamB, modalityName) {
    const cfg = getPenaltyConfig(modalityName);
    const kicksA = (penalties && Array.isArray(penalties.kicksA)) ? penalties.kicksA : [];
    const kicksB = (penalties && Array.isArray(penalties.kicksB)) ? penalties.kicksB : [];
    const goalsA = kicksA.filter((k) => k.scored).length;
    const goalsB = kicksB.filter((k) => k.scored).length;
    const takenA = kicksA.length;
    const takenB = kicksB.length;
    const reg = cfg.regularKicks || 4;
    let winner = null;
    let inSuddenDeath = Boolean(cfg.suddenDeathFromStart);

    if (cfg.suddenDeathFromStart) {
      if (takenA > 0 && takenA === takenB && goalsA !== goalsB) {
        winner = goalsA > goalsB ? teamA : teamB;
      }
    } else if (takenA <= reg && takenB <= reg) {
      const remA = reg - takenA;
      const remB = reg - takenB;
      if (goalsA > goalsB + remB) winner = teamA;
      else if (goalsB > goalsA + remA) winner = teamB;
      else if (takenA === reg && takenB === reg && goalsA === goalsB) inSuddenDeath = true;
    } else {
      inSuddenDeath = true;
      if (takenA === takenB && goalsA !== goalsB) {
        winner = goalsA > goalsB ? teamA : teamB;
      }
    }

    const expectedGender = (idx) => (idx % 2 === 0 ? 'Feminino' : 'Masculino');
    return {
      cfg,
      kicksA,
      kicksB,
      goalsA,
      goalsB,
      takenA,
      takenB,
      regularKicks: reg,
      inSuddenDeath,
      winner,
      nextGenderA: cfg.alternateGender ? expectedGender(takenA) : null,
      nextGenderB: cfg.alternateGender ? expectedGender(takenB) : null
    };
  }

  function getMatchOutcome(m) {
    if (!m || m.status !== 'finalizada') return { win: null, lose: null, byPenalties: false };
    if (m.woWinner) return { win: m.woWinner, lose: m.woWinner === m.teamA ? m.teamB : m.teamA, byPenalties: false };
    const sA = Number(m.scoreA || 0);
    const sB = Number(m.scoreB || 0);
    if (sA > sB) return { win: m.teamA, lose: m.teamB, byPenalties: false };
    if (sB > sA) return { win: m.teamB, lose: m.teamA, byPenalties: false };
    if (m.penalties && m.penalties.winner) {
      const w = m.penalties.winner;
      return { win: w, lose: w === m.teamA ? m.teamB : m.teamA, byPenalties: true };
    }
    return { win: null, lose: null, byPenalties: false };
  }

  function matchBelongsToCompetition(m, compId, modalityName) {
    if (!m) return false;
    if (m.competition) return m.competition === compId;
    return m.modality === modalityName;
  }

  /**
   * Art. 21º: Nas modalidades coletivas, o 3º lugar é definido pela média da pontuação
   * (pontos obtidos / pontos totais que poderiam ser conquistados), seguido dos critérios da modalidade.
   */
  function computeThirdPlaceByArt21(state, compId, modalityName, category, sf1, sf2) {
    const o1 = getMatchOutcome(sf1);
    const o2 = getMatchOutcome(sf2);
    if (!o1.lose || !o2.lose) {
      return { resolved: false, third: null, fourth: null, candidates: [] };
    }

    const compMatches = (state.matches || []).filter(
      (m) => matchBelongsToCompetition(m, compId, modalityName) &&
        m.category === category &&
        m.phase === 'Fase de Grupos'
    );

    const catTeams = TURMAS.filter((t) => t.category === category).map((t) => t.name);
    const allStats = computeGroupStandings(catTeams, compMatches, modalityName);
    const byTeam = new Map(allStats.map((r) => [r.team, r]));

    const candA = byTeam.get(o1.lose) || { team: o1.lose, pts: 0, j: 0, maxPts: 0, avgRatio: 0, v: 0, sg: 0, gp: 0, red: 0, yellow: 0 };
    const candB = byTeam.get(o2.lose) || { team: o2.lose, pts: 0, j: 0, maxPts: 0, avgRatio: 0, v: 0, sg: 0, gp: 0, red: 0, yellow: 0 };

    const candidates = [candA, candB].sort((a, b) =>
      b.avgRatio - a.avgRatio ||
      b.pts - a.pts ||
      b.v - a.v ||
      b.sg - a.sg ||
      b.gp - a.gp ||
      a.red - b.red ||
      a.yellow - b.yellow ||
      a.team.localeCompare(b.team, 'pt-BR')
    );

    return {
      resolved: true,
      third: candidates[0].team,
      fourth: candidates[1].team,
      candidates
    };
  }

  /**
   * Pontuação da Gincana Solidária (Art. 157º: Arroz + Feijão + Macarrão em kg)
   * Pontuação SEPARADA por categoria (6º/7º Ano e 8º/9º Ano): 1º=5 pts, 2º=3 pts, 3º=2 pts, 4º=1 pt
   */
  function computeGincanaRanking(donationsByClass) {
    const rows = TURMAS.map((t) => {
      const d = (donationsByClass && donationsByClass[t.name]) || { arroz: 0, feijao: 0, macarrao: 0 };
      const arroz = Number(d.arroz || 0);
      const feijao = Number(d.feijao || 0);
      const macarrao = Number(d.macarrao || 0);
      const totalKg = Number((arroz + feijao + macarrao).toFixed(2));
      return { className: t.name, grade: t.grade, category: t.category, arroz, feijao, macarrao, totalKg, points: 0, catRank: 0 };
    });

    const ptsScale = [5, 3, 2, 1];
    ['6º/7º', '8º/9º'].forEach((cat) => {
      const catRows = rows
        .filter((r) => r.category === cat)
        .sort((a, b) => b.totalKg - a.totalKg || a.className.localeCompare(b.className, 'pt-BR'));
      catRows.forEach((r, idx) => {
        r.catRank = idx + 1;
        if (r.totalKg > 0 && idx < ptsScale.length) {
          r.points = ptsScale[idx];
        }
      });
    });

    rows.sort((a, b) => b.totalKg - a.totalKg || a.className.localeCompare(b.className, 'pt-BR'));
    rows.forEach((r, idx) => { r.rank = idx + 1; });
    return rows;
  }

  /**
   * Classificação Geral das 19 Turmas (Art. 21º + Art. 157º + Art. 158º)
   * Ouro = 5 pts | Prata = 3 pts | Bronze = 2 pts | 4º Lugar = 1 pt
   * + Gincana Solidária (por categoria) + Bônus proporcional de inscrições (por categoria, até 3 pts)
   */
  function computeGeneralStandings(state) {
    const matches = state.matches || [];
    const athletes = state.athletes || [];
    const podiums = state.podiums || {};
    const gincanaRows = computeGincanaRanking(state.gincana || {});
    const gincanaMap = {};
    gincanaRows.forEach((g) => { gincanaMap[g.className] = g; });

    const table = {};
    TURMAS.forEach((t) => {
      table[t.name] = {
        className: t.name,
        grade: t.grade,
        category: t.category,
        jogos: 0,
        vitorias: 0,
        ouros: 0,
        pratas: 0,
        bronzes: 0,
        quartos: 0,
        ptsMedalhas: 0,
        ptsGincana: gincanaMap[t.name] ? gincanaMap[t.name].points : 0,
        kgGincana: gincanaMap[t.name] ? gincanaMap[t.name].totalKg : 0,
        ptsInscricao: 0,
        totalPts: 0
      };
    });

    const explicitBronzeKeys = new Set();

    // Jogos e vitórias reais das partidas finalizadas
    matches.forEach((m) => {
      if (m.status !== 'finalizada') return;
      const a = table[m.teamA];
      const b = table[m.teamB];
      if (a) a.jogos++;
      if (b) b.jogos++;
      const out = getMatchOutcome(m);
      if (out.win === m.teamA) {
        if (a) a.vitorias++;
      } else if (out.win === m.teamB) {
        if (b) b.vitorias++;
      }

      if (m.phase === 'Final' && out.win) {
        if (table[out.win]) table[out.win].ouros++;
        if (table[out.lose]) table[out.lose].pratas++;
      }
      if (m.phase === 'Disputa de Bronze' && out.win) {
        explicitBronzeKeys.add(`${m.competition || m.modality}|${m.category}`);
        if (table[out.win]) table[out.win].bronzes++;
        if (table[out.lose]) table[out.lose].quartos++;
      }
    });

    // Art. 21º: 3º e 4º lugar automáticos por média de pontuação quando SF1 e SF2 estiverem finalizadas
    COMPETICOES_16.forEach((comp) => {
      ['6º/7º', '8º/9º'].forEach((cat) => {
        if (explicitBronzeKeys.has(`${comp.id}|${cat}`)) return;
        const sf1 = matches.find((m) => matchBelongsToCompetition(m, comp.id, comp.modality) && m.category === cat && m.bracketSlot === 'SF1');
        const sf2 = matches.find((m) => matchBelongsToCompetition(m, comp.id, comp.modality) && m.category === cat && m.bracketSlot === 'SF2');
        const res = computeThirdPlaceByArt21(state, comp.id, comp.modality, cat, sf1, sf2);
        if (res.resolved) {
          if (res.third && table[res.third]) table[res.third].bronzes++;
          if (res.fourth && table[res.fourth]) table[res.fourth].quartos++;
        }
      });
    });

    // Pódios extras registrados (individuais/culturais/e-sports)
    Object.values(podiums).forEach((p) => {
      if (p.first && table[p.first]) table[p.first].ouros++;
      if (p.second && table[p.second]) table[p.second].pratas++;
      if (p.third && table[p.third]) table[p.third].bronzes++;
      if (p.fourth && table[p.fourth]) table[p.fourth].quartos++;
    });

    // Bônus proporcional de inscrições por categoria (Art. 21º § único: até 3 pontos)
    const countByClass = {};
    const maxInscByCat = { '6º/7º': 1, '8º/9º': 1 };
    athletes.forEach((a) => {
      const n = (a.modalities || []).length;
      countByClass[a.className] = (countByClass[a.className] || 0) + n;
    });
    TURMAS.forEach((t) => {
      const c = countByClass[t.name] || 0;
      if (c > (maxInscByCat[t.category] || 1)) maxInscByCat[t.category] = c;
    });

    const list = Object.values(table).map((row) => {
      row.ptsMedalhas = row.ouros * 5 + row.pratas * 3 + row.bronzes * 2 + row.quartos * 1;
      const ratio = (countByClass[row.className] || 0) / (maxInscByCat[row.category] || 1);
      row.ptsInscricao = Number((ratio * 3).toFixed(1));
      row.totalPts = Number((row.ptsMedalhas + row.ptsGincana + row.ptsInscricao).toFixed(1));
      return row;
    });

    list.sort((a, b) =>
      b.totalPts - a.totalPts ||
      b.ouros - a.ouros ||
      b.pratas - a.pratas ||
      b.bronzes - a.bronzes ||
      b.vitorias - a.vitorias ||
      a.className.localeCompare(b.className, 'pt-BR')
    );

    list.forEach((r, i) => { r.rank = i + 1; });
    return list;
  }

  function generateNextMatchId(matches) {
    let maxNum = 0;
    (matches || []).forEach((m) => {
      const match = String((m && m.id) || '').match(/^JIP-(\d+)$/i);
      if (match) {
        const n = Number(match[1]);
        if (n > maxNum) maxNum = n;
      }
    });
    return `JIP-${String(maxNum + 1).padStart(3, '0')}`;
  }

  /**
   * Sincroniza os confrontos de Semifinal (Cruzamento Olímpico) e Final de uma competição/categoria
   * e retorna também a definição automática de 3º/4º lugar (Art. 21º).
   */
  function syncBracketKnockout(state, compId, modalityName, category) {
    if (!state || !Array.isArray(state.matches) || !category || !compId || !modalityName || TURMAS.length === 0) {
      return { sf1: null, sf2: null, finalM: null, thirdArt21: { resolved: false, candidates: [] }, changed: false };
    }
    const pair = category === '6º/7º'
      ? { category: '6º/7º', g1: '6º Ano', g2: '7º Ano' }
      : { category: '8º/9º', g1: '8º Ano', g2: '9º Ano' };

    const compObj = COMPETICOES_16.find((c) => c.id === compId) || {
      id: compId || modalityName,
      label: compId || modalityName,
      modality: modalityName || compId,
      gender: 'Misto (Fem/Masc)'
    };

    const getGroupMatchesFor = (grade) => state.matches.filter(
      (m) => matchBelongsToCompetition(m, compObj.id, compObj.modality) &&
        m.phase === 'Fase de Grupos' &&
        m.grade === grade
    );

    const findSlot = (slot) => state.matches.find(
      (m) => matchBelongsToCompetition(m, compObj.id, compObj.modality) &&
        m.category === pair.category &&
        m.bracketSlot === slot
    );

    const g1Matches = getGroupMatchesFor(pair.g1);
    const g2Matches = getGroupMatchesFor(pair.g2);
    const hasAnyGroupOrKo = g1Matches.length > 0 || g2Matches.length > 0 || Boolean(findSlot('SF1') || findSlot('SF2') || findSlot('FINAL'));
    if (!hasAnyGroupOrKo) {
      return { sf1: null, sf2: null, finalM: null, thirdArt21: { resolved: false, candidates: [] }, changed: false };
    }

    const q1 = computeGradeQualifiers(pair.g1, g1Matches, compObj.modality);
    const q2 = computeGradeQualifiers(pair.g2, g2Matches, compObj.modality);

    const modCfg = getModalityConfig(compObj.modality);
    let changed = false;

    function upsertSlot(slot, phase, teamA, teamB, day, time) {
      let m = findSlot(slot);
      if (!m) {
        m = {
          id: generateNextMatchId(state.matches),
          competition: compObj.id,
          modality: compObj.modality,
          gender: compObj.gender,
          grade: pair.category,
          category: pair.category,
          phase,
          bracketSlot: slot,
          teamA,
          teamB,
          scoreA: 0,
          scoreB: 0,
          woWinner: null,
          day,
          time,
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
        };
        state.matches.push(m);
        changed = true;
      } else if (m.status === 'agendada' && (m.teamA !== teamA || m.teamB !== teamB)) {
        m.teamA = teamA;
        m.teamB = teamB;
        changed = true;
      }
      return m;
    }

    const sf1 = upsertSlot('SF1', 'Semifinal', q1.first, q2.second, '2027-09-16', '09:00');
    const sf2 = upsertSlot('SF2', 'Semifinal', q2.first, q1.second, '2027-09-16', '10:00');

    const o1 = getMatchOutcome(sf1);
    const o2 = getMatchOutcome(sf2);

    const finalM = upsertSlot(
      'FINAL',
      'Final',
      o1.win || 'Vencedor SF1',
      o2.win || 'Vencedor SF2',
      '2027-09-17',
      '10:00'
    );

    const thirdArt21 = computeThirdPlaceByArt21(state, compObj.id, compObj.modality, pair.category, sf1, sf2);
    return { sf1, sf2, finalM, thirdArt21, changed };
  }

  function formatClock(totalSeconds) {
    const s = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const mm = String(Math.floor(s / 60)).padStart(2, '0');
    const ss = String(s % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  // ============================================================================
  // IDENTIDADE DAS EQUIPES (NOME FANTASIA + COR + IMAGEM DA CAMISA)
  // ============================================================================
  function escXml(str) {
    return String(str || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
  }

  function contrastText(hex) {
    const clean = String(hex || '#1D4ED8').replace('#', '');
    if (clean.length !== 6) return '#FFFFFF';
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.62 ? '#0B2545' : '#FFFFFF';
  }

  function makeJerseySvgDataUrl({ primary = '#1D4ED8', accent = '#FFFFFF', code = '', pattern = 'chest_band' } = {}) {
    const p = escXml(primary);
    const a = escXml(accent);
    const txtColor = contrastText(primary);
    const badgeTxt = escXml(String(code || '').slice(0, 4).toUpperCase());

    let decor = '';
    if (pattern === 'stripes') {
      decor = `
        <rect x="44" y="28" width="11" height="82" fill="${a}" opacity="0.9"/>
        <rect x="65" y="28" width="11" height="82" fill="${a}" opacity="0.9"/>
      `;
    } else if (pattern === 'sash') {
      decor = `<polygon points="34,34 48,30 88,102 74,106" fill="${a}" opacity="0.92"/>`;
    } else if (pattern === 'checker') {
      decor = `
        <rect x="34" y="34" width="16" height="16" fill="${a}"/>
        <rect x="66" y="34" width="16" height="16" fill="${a}"/>
        <rect x="50" y="50" width="16" height="16" fill="${a}"/>
        <rect x="34" y="66" width="16" height="16" fill="${a}"/>
        <rect x="66" y="66" width="16" height="16" fill="${a}"/>
        <rect x="50" y="82" width="16" height="16" fill="${a}"/>
      `;
    } else if (pattern === 'sun') {
      decor = `<circle cx="60" cy="64" r="16" fill="${a}" opacity="0.95"/>`;
    } else if (pattern === 'v_chevron') {
      decor = `<polygon points="34,42 60,62 86,42 86,54 60,74 34,54" fill="${a}" opacity="0.95"/>`;
    } else {
      // chest_band (padrão clássico)
      decor = `<rect x="30" y="48" width="60" height="16" fill="${a}" opacity="0.92"/>`;
    }

    const shirtPath = 'M36 22 L49 16 C53 23 67 23 71 16 L84 22 L106 38 L95 57 L84 49 L84 104 L36 104 L36 49 L25 57 L14 38 Z';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120">
      <defs>
        <clipPath id="jc"><path d="${shirtPath}"/></clipPath>
      </defs>
      <path d="${shirtPath}" fill="${p}" stroke="#0F172A" stroke-opacity="0.28" stroke-width="2.5" stroke-linejoin="round"/>
      <g clip-path="url(#jc)">${decor}</g>
      <path d="M48 16 C52 26 68 26 72 16" fill="none" stroke="${a}" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M16 40 L26 55 M104 40 L94 55" stroke="${a}" stroke-width="4" stroke-linecap="round"/>
      <path d="${shirtPath}" fill="none" stroke="#0F172A" stroke-opacity="0.22" stroke-width="2.2" stroke-linejoin="round"/>
      ${badgeTxt ? `<rect x="38" y="74" width="44" height="20" rx="6" fill="rgba(11,37,69,0.82)"/>
      <text x="60" y="88" text-anchor="middle" fill="#FFFFFF" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="900" letter-spacing="0.8">${badgeTxt}</text>` : ''}
      ${!badgeTxt ? `<text x="60" y="86" text-anchor="middle" fill="${txtColor}" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="900"></text>` : ''}
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }

  function sanitizeHexColor(val, fallback = '#1D4ED8') {
    return /^#[0-9a-fA-F]{6}$/.test(String(val || '').trim()) ? String(val).trim() : fallback;
  }

  function sanitizeImageDataUrl(url) {
    const s = String(url || '').trim();
    if (!s || s.length > 512 * 1024) return '';
    if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) return s;
    if (s.startsWith('data:image/svg+xml;charset=utf-8,')) {
      try {
        const decoded = decodeURIComponent(s.slice('data:image/svg+xml;charset=utf-8,'.length));
        if (!/<script|on\w+\s*=|javascript:|<foreignObject/i.test(decoded)) return s;
      } catch (_) {
        return '';
      }
    }
    return '';
  }

  function getTeamProfile(state, className) {
    if (!className) return null;
    const profiles = (state && state.teamProfiles) || {};
    const p = profiles[className];
    if (!p) return null;
    const primaryColor = sanitizeHexColor(p.primaryColor, '#1D4ED8');
    const accentColor = sanitizeHexColor(p.accentColor, '#FFFFFF');
    const code = p.code || '';
    const pattern = p.pattern || 'chest_band';
    const safeCustom = sanitizeImageDataUrl(p.jerseyImage);
    const jerseyImage = safeCustom || makeJerseySvgDataUrl({ primary: primaryColor, accent: accentColor, code, pattern });
    return {
      className,
      teamName: p.teamName || '',
      code,
      primaryColor,
      accentColor,
      pattern,
      jerseyImage,
      isCustomPhoto: Boolean(p.isCustomPhoto && safeCustom),
      captainMaleId: p.captainMaleId || '',
      captainMaleName: p.captainMaleName || '',
      captainFemaleId: p.captainFemaleId || '',
      captainFemaleName: p.captainFemaleName || ''
    };
  }

  function formatTeamLabel(state, className, opts = {}) {
    const p = getTeamProfile(state, className);
    if (!p || !p.teamName) return String(className || '');
    if (opts.short) return `${className} (${p.teamName})`;
    return `${className} • ${p.teamName}`;
  }

  function renderTeamInlineHtml(state, className, opts = {}) {
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
    const p = getTeamProfile(state, className);
    if (!p) {
      return `<strong>${esc(className)}</strong>`;
    }
    const size = opts.size || 'sm'; // 'xs' | 'sm' | 'md'
    const dark = Boolean(opts.dark);
    const aliasStyle = dark
      ? 'color:#CBD5E1;font-weight:700;'
      : 'color:var(--text-muted);font-weight:700;';
    const titleAttr = p.teamName ? `${className} — ${p.teamName}` : className;
    const imgHtml = `<img src="${esc(p.jerseyImage)}" alt="Camisa ${esc(titleAttr)}" class="team-jersey-thumb team-jersey-${size}" style="border-color:${esc(p.primaryColor)};">`;
    const nameHtml = p.teamName
      ? (opts.stack
        ? `<span class="team-inline-stack"><strong>${esc(className)}</strong><small style="${aliasStyle}">${esc(p.teamName)}</small></span>`
        : `<span><strong>${esc(className)}</strong> <small class="team-alias-text" style="${aliasStyle}">(${esc(p.teamName)})</small></span>`)
      : `<strong>${esc(className)}</strong>`;
    return `<span class="team-inline-badge" title="${esc(titleAttr)}">${imgHtml}${nameHtml}</span>`;
  }

  function compressTeamImageFile(file, maxSize = 260, quality = 0.82) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !file.type.startsWith('image/')) {
        return reject(new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).'));
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Imagem corrompida ou formato não suportado.'));
        img.onload = () => {
          const ratio = Math.min(maxSize / img.width, maxSize / img.height, 1);
          const w = Math.max(1, Math.round(img.width * ratio));
          const h = Math.max(1, Math.round(img.height * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          let dataUrl = '';
          try {
            dataUrl = canvas.toDataURL('image/webp', quality);
            if (!dataUrl.startsWith('data:image/webp')) {
              dataUrl = canvas.toDataURL('image/jpeg', quality);
            }
          } catch (_) {
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }
          resolve(dataUrl);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  const FAIR_PLAY_WEIGHTS = {
    yellow: 1,
    blue: 2,
    red: 3,
    avSep: 4,
    suspension: 4,
    wo: 5
  };

  const AWARD_PRESETS = [
    { id: 'artilheiro', icon: '', label: 'Artilheiro(a)', autoHint: 'scorer' },
    { id: 'cestinha', icon: '', label: 'Cestinha (Basquete)', autoHint: 'basketball' },
    { id: 'mvp', icon: '', label: 'MVP / Melhor Atleta', autoHint: 'mvp' },
    { id: 'melhor_goleiro', icon: '', label: 'Melhor Goleiro(a)', autoHint: 'defense' },
    { id: 'revelacao', icon: '', label: 'Atleta Revelação', autoHint: 'manual' },
    { id: 'fair_play_ind', icon: '', label: 'Destaque Fair Play Individual', autoHint: 'manual' },
    { id: 'melhor_torcida', icon: '', label: 'Melhor Torcida / Espírito Olímpico', autoHint: 'team' },
    { id: 'personalizado', icon: '', label: 'Premiação Especial / Personalizada', autoHint: 'manual' }
  ];

  function getScoreUnitLabel(modality) {
    if (modality === 'Basquetebol') return 'pts';
    if (modality === 'Voleibol') return 'pts';
    if (modality === 'Queimada') return 'queimados';
    if (modality === 'Futebol Society' || modality === 'Handebol' || modality === 'FIFA') return 'gols';
    return 'pts';
  }

  function computeTopScorers(state, filters = {}) {
    const fCat = filters.category || 'all';
    const fMod = filters.modality || 'all';
    const fGender = filters.gender || 'all';
    const athletes = (state && state.athletes) || [];
    const matches = (state && state.matches) || [];
    const athById = new Map(athletes.map((a) => [a.id, a]));

    const teamModPlayed = new Map();
    const bucket = new Map();

    matches.forEach((m) => {
      if (!m || (m.status !== 'finalizada' && m.status !== 'ao_vivo') || m.woWinner) return;
      if (fCat !== 'all' && m.category !== fCat) return;
      if (fMod !== 'all' && m.modality !== fMod) return;

      [m.teamA, m.teamB].forEach((team) => {
        if (!team || !getTurmaInfo(team)) return;
        const tk = `${team}|${m.modality}`;
        teamModPlayed.set(tk, (teamModPlayed.get(tk) || 0) + 1);
      });

      (m.events || []).forEach((ev) => {
        if (!ev || !ev.athleteId) return;
        if (String(ev.type || '').startsWith('cartao_') || ev.type === 'acrescimo') return;
        const pts = Number(ev.points || 0);
        if (pts <= 0) return;

        const ath = athById.get(ev.athleteId);
        const gender = ath ? ath.gender : '';
        if (fGender !== 'all' && gender !== fGender) return;

        const team = (ath && ath.className) || ev.team || '';
        const tInfo = getTurmaInfo(team);
        const cat = m.category || (tInfo ? tInfo.category : '');
        if (fCat !== 'all' && cat !== fCat) return;

        const key = `${ev.athleteId}|${m.modality}`;
        if (!bucket.has(key)) {
          bucket.set(key, {
            athleteId: ev.athleteId,
            fullName: ath ? ath.fullName : String(ev.athleteName || 'Atleta').replace(/^#\d+\s*/, ''),
            backName: ath ? ath.backName : '',
            number: ath ? ath.number : '',
            gender: gender || '—',
            team,
            category: cat,
            modality: m.modality,
            unitLabel: getScoreUnitLabel(m.modality),
            points: 0,
            scoringPlays: 0,
            matchIds: new Set()
          });
        }
        const rec = bucket.get(key);
        rec.points += pts;
        rec.scoringPlays += 1;
        rec.matchIds.add(m.id);
      });
    });

    return Array.from(bucket.values())
      .map((r) => {
        const teamGames = teamModPlayed.get(`${r.team}|${r.modality}`) || r.matchIds.size || 1;
        const matchesScored = r.matchIds.size;
        return {
          athleteId: r.athleteId,
          fullName: r.fullName,
          backName: r.backName,
          number: r.number,
          gender: r.gender,
          team: r.team,
          category: r.category,
          modality: r.modality,
          unitLabel: r.unitLabel,
          points: r.points,
          scoringPlays: r.scoringPlays,
          matchesScored,
          teamGames,
          avgPerGame: +(r.points / Math.max(1, teamGames)).toFixed(2)
        };
      })
      .sort((a, b) =>
        b.points - a.points ||
        b.scoringPlays - a.scoringPlays ||
        b.avgPerGame - a.avgPerGame ||
        a.fullName.localeCompare(b.fullName, 'pt-BR')
      );
  }

  function computeFairPlayRanking(state, filters = {}) {
    const fCat = filters.category || 'all';
    const fMod = filters.modality || 'all';
    const matches = (state && state.matches) || [];
    const suspensions = (state && state.suspensions) || [];

    const rows = new Map();
    TURMAS.forEach((t) => {
      if (fCat !== 'all' && t.name && t.category !== fCat) return;
      rows.set(t.name, {
        className: t.name,
        grade: t.grade,
        category: t.category,
        matchesPlayed: 0,
        yellow: 0,
        blue: 0,
        red: 0,
        avSep: 0,
        manualSuspensions: 0,
        woLosses: 0,
        totalCards: 0,
        penaltyPoints: 0,
        fairPlayIndex: 0
      });
    });

    matches.forEach((m) => {
      if (!m || m.status !== 'finalizada') return;
      if (fMod !== 'all' && m.modality !== fMod) return;
      if (fCat !== 'all' && m.category !== fCat) return;

      const rA = rows.get(m.teamA);
      const rB = rows.get(m.teamB);
      if (rA) rA.matchesPlayed += 1;
      if (rB) rB.matchesPlayed += 1;

      if (m.woWinner) {
        if (m.woWinner === m.teamA && rB) rB.woLosses += 1;
        else if (m.woWinner === m.teamB && rA) rA.woLosses += 1;
      }

      (m.events || []).forEach((ev) => {
        if (!ev || !String(ev.type || '').startsWith('cartao_')) return;
        const r = rows.get(ev.team);
        if (!r) return;
        if (ev.type === 'cartao_amarelo') r.yellow += 1;
        else if (ev.type === 'cartao_azul') r.blue += 1;
        else if (ev.type === 'cartao_vermelho' || ev.type === 'cartao_av_juntos') r.red += 1;
        else if (ev.type === 'cartao_av_separados') r.avSep += 1;
      });
    });

    const athById = new Map(((state && state.athletes) || []).map((a) => [a.id, a]));
    suspensions.forEach((s) => {
      if (!s || s.active === false) return;
      if (fMod !== 'all' && s.modality && s.modality !== 'Todas' && s.modality !== fMod) return;
      const ath = s.athleteId ? athById.get(s.athleteId) : null;
      const teamName = s.team || (ath && ath.className) || '';
      const r = rows.get(teamName);
      if (r) r.manualSuspensions += 1;
    });

    const list = Array.from(rows.values()).map((r) => {
      r.totalCards = r.yellow + r.blue + r.red + r.avSep;
      r.penaltyPoints =
        r.yellow * FAIR_PLAY_WEIGHTS.yellow +
        r.blue * FAIR_PLAY_WEIGHTS.blue +
        r.red * FAIR_PLAY_WEIGHTS.red +
        r.avSep * FAIR_PLAY_WEIGHTS.avSep +
        r.manualSuspensions * FAIR_PLAY_WEIGHTS.suspension +
        r.woLosses * FAIR_PLAY_WEIGHTS.wo;
      r.fairPlayIndex = r.matchesPlayed > 0
        ? +(r.penaltyPoints / r.matchesPlayed).toFixed(2)
        : 999;
      return r;
    }).sort((a, b) => {
      const aElig = a.matchesPlayed > 0 ? 0 : 1;
      const bElig = b.matchesPlayed > 0 ? 0 : 1;
      if (aElig !== bElig) return aElig - bElig;
      return (
        a.fairPlayIndex - b.fairPlayIndex ||
        a.penaltyPoints - b.penaltyPoints ||
        a.totalCards - b.totalCards ||
        b.matchesPlayed - a.matchesPlayed ||
        a.className.localeCompare(b.className, 'pt-BR')
      );
    });

    const eligible = list.filter((r) => r.matchesPlayed > 0);
    return {
      rows: list,
      best67: eligible.find((r) => r.category === '6º/7º') || null,
      best89: eligible.find((r) => r.category === '8º/9º') || null,
      bestOverall: eligible[0] || null
    };
  }

  function computeBestDefense(state, filters = {}) {
    const fCat = filters.category || 'all';
    const fMod = filters.modality || 'all';
    const matches = (state && state.matches) || [];
    const GOAL_SPORTS = ['Futebol Society', 'Handebol'];
    const map = new Map();

    matches.forEach((m) => {
      if (!m || m.status !== 'finalizada' || m.woWinner) return;
      if (fCat !== 'all' && m.category !== fCat) return;
      if (fMod === 'all') {
        if (!GOAL_SPORTS.includes(m.modality)) return;
      } else if (m.modality !== fMod) {
        return;
      }

      const pairs = [
        { team: m.teamA, gf: Number(m.scoreA || 0), ga: Number(m.scoreB || 0) },
        { team: m.teamB, gf: Number(m.scoreB || 0), ga: Number(m.scoreA || 0) }
      ];
      pairs.forEach(({ team, gf, ga }) => {
        const tInfo = getTurmaInfo(team);
        if (!tInfo) return;
        const key = `${team}|${m.modality}`;
        if (!map.has(key)) {
          map.set(key, {
            className: team,
            category: tInfo.category,
            modality: m.modality,
            matchesPlayed: 0,
            goalsConceded: 0,
            goalsScored: 0,
            cleanSheets: 0
          });
        }
        const rec = map.get(key);
        rec.matchesPlayed += 1;
        rec.goalsConceded += ga;
        rec.goalsScored += gf;
        if (ga === 0) rec.cleanSheets += 1;
      });
    });

    return Array.from(map.values())
      .map((r) => ({
        ...r,
        avgConceded: +(r.goalsConceded / Math.max(1, r.matchesPlayed)).toFixed(2)
      }))
      .sort((a, b) =>
        a.avgConceded - b.avgConceded ||
        a.goalsConceded - b.goalsConceded ||
        b.cleanSheets - a.cleanSheets ||
        b.matchesPlayed - a.matchesPlayed ||
        a.className.localeCompare(b.className, 'pt-BR')
      );
  }

  function computeMatchMvpRanking(state, filters = {}) {
    const fCat = filters.category || 'all';
    const fMod = filters.modality || 'all';
    const fGender = filters.gender || 'all';
    const athletes = (state && state.athletes) || [];
    const matches = (state && state.matches) || [];
    const athById = new Map(athletes.map((a) => [a.id, a]));
    const bucket = new Map();

    matches.forEach((m) => {
      if (!m || m.status !== 'finalizada' || !m.mvp || !m.mvp.athleteId) return;
      if (fCat !== 'all' && m.category !== fCat) return;
      if (fMod !== 'all' && m.modality !== fMod) return;

      const ath = athById.get(m.mvp.athleteId);
      const gender = (ath && ath.gender) || m.mvp.gender || '—';
      if (fGender !== 'all' && gender !== fGender) return;

      const team = (ath && ath.className) || m.mvp.team || '';
      const tInfo = getTurmaInfo(team);
      const cat = m.category || (tInfo ? tInfo.category : '');
      if (fCat !== 'all' && cat !== fCat) return;

      const key = m.mvp.athleteId;
      if (!bucket.has(key)) {
        bucket.set(key, {
          athleteId: m.mvp.athleteId,
          fullName: (ath && ath.fullName) || String(m.mvp.athleteName || 'Atleta').replace(/^#\d+\s*/, ''),
          number: (ath && ath.number) || m.mvp.number || '',
          gender,
          team,
          category: cat,
          votes: 0,
          modalities: new Set(),
          matchIds: []
        });
      }
      const rec = bucket.get(key);
      rec.votes += 1;
      rec.modalities.add(m.modality);
      rec.matchIds.push(m.id);
    });

    return Array.from(bucket.values())
      .map((r) => ({
        athleteId: r.athleteId,
        fullName: r.fullName,
        number: r.number,
        gender: r.gender,
        team: r.team,
        category: r.category,
        votes: r.votes,
        modalities: Array.from(r.modalities),
        matchIds: r.matchIds
      }))
      .sort((a, b) =>
        b.votes - a.votes ||
        b.modalities.length - a.modalities.length ||
        a.fullName.localeCompare(b.fullName, 'pt-BR')
      );
  }

  /**
   * Índice de Equilíbrio da Turma:
   * Nota por aluno = max(10 - |qtdModalidades - médiaTurma| * 2.02, 0),
   * cruzada com os limites minPlayers / maxPlayers do Regulamento.
   */
  function computeTeamBalance(state, className) {
    const athletes = (state && Array.isArray(state.athletes) ? state.athletes : [])
      .filter((a) => a.className === className);
    const totalAthletes = athletes.length;
    if (!totalAthletes) {
      return {
        className,
        totalAthletes: 0,
        totalInscriptions: 0,
        avgPerAthlete: 0,
        balanceScore: 0,
        zeroModCount: 0,
        belowMinModalities: [],
        aboveMaxModalities: []
      };
    }

    let totalInscriptions = 0;
    let zeroModCount = 0;
    athletes.forEach((a) => {
      const n = Array.isArray(a.modalities) ? a.modalities.length : 0;
      totalInscriptions += n;
      if (n === 0) zeroModCount++;
    });

    const avgPerAthlete = totalInscriptions / totalAthletes;
    let scoreSum = 0;
    athletes.forEach((a) => {
      const n = Array.isArray(a.modalities) ? a.modalities.length : 0;
      scoreSum += Math.max(10 - Math.abs(n - avgPerAthlete) * 2.02, 0);
    });
    const balanceScore = Number((scoreSum / totalAthletes).toFixed(2));

    const belowMinModalities = [];
    const aboveMaxModalities = [];
    MODALIDADES.forEach((mod) => {
      const enrolled = athletes.filter((a) => (a.modalities || []).includes(mod.name)).length;
      if (enrolled > 0 && mod.minPlayers && enrolled < mod.minPlayers) {
        belowMinModalities.push({ name: mod.name, count: enrolled, min: mod.minPlayers });
      }
      if (mod.maxPlayers && enrolled > mod.maxPlayers) {
        aboveMaxModalities.push({ name: mod.name, count: enrolled, max: mod.maxPlayers });
      }
    });

    return {
      className,
      totalAthletes,
      totalInscriptions,
      avgPerAthlete: Number(avgPerAthlete.toFixed(2)),
      balanceScore,
      zeroModCount,
      belowMinModalities,
      aboveMaxModalities
    };
  }

  window.JIPRules = {
    TURMAS,
    MODALIDADES,
    COMPETICOES_16,
    VENUES,
    VENUES_CATALOG,
    DEFAULT_TURMAS,
    DEFAULT_MODALIDADES,
    DEFAULT_COMPETICOES,
    DEFAULT_VENUES_DETAIL,
    EVENT_DAYS,
    TIME_SLOTS,
    FAIR_PLAY_WEIGHTS,
    AWARD_PRESETS,
    buildTimeSlots,
    normalizeTimeString,
    ensureCatalog,
    syncFromState,
    getModalityConfig,
    getTurmaInfo,
    getAthleteSuspensionStatus,
    validatePreGameLineup,
    computeGroupStandings,
    computeGradeQualifiers,
    getPenaltyConfig,
    evaluatePenaltyShootout,
    getMatchOutcome,
    matchBelongsToCompetition,
    computeThirdPlaceByArt21,
    syncBracketKnockout,
    generateNextMatchId,
    computeGincanaRanking,
    computeGeneralStandings,
    getScoreUnitLabel,
    computeTopScorers,
    computeFairPlayRanking,
    computeBestDefense,
    computeMatchMvpRanking,
    formatClock,
    sanitizeHexColor,
    sanitizeImageDataUrl,
    makeJerseySvgDataUrl,
    getTeamProfile,
    formatTeamLabel,
    renderTeamInlineHtml,
    compressTeamImageFile,
    computeTeamBalance
  };
})(window);

/**
 * ============================================================================
 * SISTEMA JIP 2027 — BASE COMPLETA DE SIMULAÇÃO OPERACIONAL (100% PREENCHIDA)
 * ============================================================================
 * Gera base realista, determinística e 100% conforme o Regulamento JIP 2027:
 * - 19 Turmas (6º A–D, 7º A–E, 8º A–E, 9º A–E com Grupo A e Grupo B)
 * - 380 Atletas (10 meninas nº 1–10 + 10 meninos nº 11–20 por turma) em todas as 14 modalidades
 * - 6 Locais/Arenas (4 oficiais + Auditório + Sala de Jogos/E-sports) + histórico de contingência
 * - 9 Operadores RBAC (Master, 2 Coordenadores/Mesários, 6 Árbitros/Anotadores)
 * - 124 Partidas completas (6º, 7º, 8º e 9º Ano Grupo A & B em todas as 5 coletivas + individuais/culturais, 3 AO VIVO, SF/Final e 4 sem árbitro)
 * - Todos os cartões oficiais (Amarelo, Vermelho, Azul 2 min, Vôlei A+V juntos e separados)
 * - Suspensões automáticas (Vermelho, 2 Amarelos, Vôlei A+V separados) + 2 suspensões manuais (Art. 33º)
 * - Gincana Solidária completa nas 19 turmas (6º/7º e 8º/9º) + 8 pódios individuais/culturais + 14 logs
 */
(function (window) {
  'use strict';

  const FEMALE_FIRST = [
    'Alice', 'Amanda', 'Ana Luísa', 'Beatriz', 'Bianca', 'Camila', 'Carolina', 'Clara',
    'Daniela', 'Eduarda', 'Eloá', 'Fernanda', 'Gabriela', 'Giovana', 'Helena', 'Heloísa',
    'Isabela', 'Isadora', 'Júlia', 'Lara', 'Laura', 'Lavínia', 'Letícia', 'Lívia',
    'Lorena', 'Maitê', 'Manuela', 'Mariana', 'Melissa', 'Nicole', 'Olívia', 'Pietra',
    'Rafaela', 'Rebeca', 'Sabrina', 'Sophia', 'Valentina', 'Yasmin'
  ];

  const MALE_FIRST = [
    'André', 'Antônio', 'Arthur', 'Benjamin', 'Bernardo', 'Bruno', 'Caio', 'Cauã',
    'Danilo', 'Davi', 'Diego', 'Eduardo', 'Enzo', 'Erick', 'Felipe', 'Gabriel',
    'Gael', 'Guilherme', 'Gustavo', 'Heitor', 'Henrique', 'Hugo', 'Ian', 'Igor',
    'João', 'Joaquim', 'Leonardo', 'Lorenzo', 'Lucas', 'Lucca', 'Mateus', 'Miguel',
    'Murilo', 'Nicolas', 'Noah', 'Otávio', 'Pedro', 'Rafael', 'Raul', 'Renan',
    'Rodrigo', 'Samuel', 'Theo', 'Tomás', 'Vicente', 'Vinícius', 'Vitor', 'Yago'
  ];

  const LAST_NAMES = [
    'Alencar', 'Amaral', 'Azevedo', 'Barreto', 'Bittencourt', 'Brandão', 'Campos',
    'Cerqueira', 'Couto', 'Dantas', 'Drummond', 'Duarte', 'Esteves', 'Farias',
    'Ferraz', 'Freitas', 'Galvão', 'Gouveia', 'Guimarães', 'Henriques', 'Jardim',
    'Lacerda', 'Leal', 'Macedo', 'Menezes', 'Navarro', 'Nogueira', 'Ornelas',
    'Pacheco', 'Peixoto', 'Queiroz', 'Ramos', 'Rezende', 'Sampaio', 'Siqueira',
    'Tavares', 'Teixeira', 'Valença', 'Vasconcelos', 'Xavier'
  ];

  const EXTRAS = ['Xadrez', 'Tênis de Mesa', 'Cubo Mágico', 'Quizz', 'FIFA', 'Just Dance', 'Canto', 'Dança', 'Instrumento'];

  function makeSignatureDataUrl(label) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="80" viewBox="0 0 280 80">
      <rect width="280" height="80" fill="#ffffff"/>
      <path d="M22 54 C 48 18, 72 64, 104 38 C 132 16, 152 60, 186 36 C 208 22, 232 48, 256 32" stroke="#0B2545" stroke-width="2.6" fill="none" stroke-linecap="round"/>
      <text x="140" y="72" text-anchor="middle" fill="#475569" font-family="Segoe UI, Arial" font-size="10">${label}</text>
    </svg>`;
    return 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg)));
  }

  function buildInitialUsers() {
    // Metadados públicos dos operadores (senhas reais ficam SOMENTE em hash+salt no servidor em data/jip2027-auth.json)
    return [
      { id: 'usr_master', name: 'Prof. Heitor (Admin Master)', email: 'master@poliedro.com', role: 'master', roleLabel: 'Administrador Master', mustChangePassword: false },
      { id: 'usr_coord', name: 'Coord. Ana Paula (Sala de Vidro)', email: 'coord@poliedro.com', role: 'coord', roleLabel: 'Coordenador / Mesário', mustChangePassword: false },
      { id: 'usr_coord2', name: 'Coord. Carlos Eduardo (Mesário)', email: 'carlos@poliedro.com', role: 'coord', roleLabel: 'Coordenador / Mesário', mustChangePassword: false },
      { id: 'usr_arb1', name: 'Prof. Marcelo Rocha', email: 'arbitro@poliedro.com', role: 'arbitro', roleLabel: 'Árbitro / Anotador', mustChangePassword: false },
      { id: 'usr_arb2', name: 'Profa. Fernanda Costa', email: 'fernanda@poliedro.com', role: 'arbitro', roleLabel: 'Árbitro / Anotador', mustChangePassword: true },
      { id: 'usr_arb3', name: 'Prof. Ricardo Mendes', email: 'ricardo@poliedro.com', role: 'arbitro', roleLabel: 'Árbitro / Anotador', mustChangePassword: false },
      { id: 'usr_arb4', name: 'Profa. Beatriz Lima', email: 'beatriz@poliedro.com', role: 'arbitro', roleLabel: 'Árbitro / Anotador', mustChangePassword: false },
      { id: 'usr_arb5', name: 'Prof. Thiago Nogueira', email: 'thiago@poliedro.com', role: 'arbitro', roleLabel: 'Árbitro / Anotador', mustChangePassword: false },
      { id: 'usr_arb6', name: 'Profa. Juliana Alves', email: 'juliana@poliedro.com', role: 'arbitro', roleLabel: 'Árbitro / Anotador', mustChangePassword: false }
    ];
  }

  function buildInitialCatalog() {
    const sports = JSON.parse(JSON.stringify(window.JIPRules.DEFAULT_MODALIDADES || window.JIPRules.MODALIDADES));
    const competitions = JSON.parse(JSON.stringify(window.JIPRules.DEFAULT_COMPETICOES || window.JIPRules.COMPETICOES_16));
    const baseVenues = JSON.parse(JSON.stringify(window.JIPRules.DEFAULT_VENUES_DETAIL || []));

    const extraVenues = [
      {
        id: 'ven_auditorio',
        name: 'Auditório Poliedro',
        type: 'Sala / Auditório',
        status: 'disponivel',
        note: 'Espaço coberto com som e palco para Canto, Dança, Instrumento e Quizz.',
        active: true,
        isDefault: false
      },
      {
        id: 'ven_esports',
        name: 'Sala de Jogos & E-sports',
        type: 'Sala / Auditório',
        status: 'disponivel',
        note: 'Sala climatizada para Xadrez (silêncio), Cubo Mágico, FIFA (PS4) e Just Dance (Xbox).',
        active: true,
        isDefault: false
      }
    ];

    const venues = [...baseVenues, ...extraVenues];
    // Atualiza local padrão das provas culturais e e-sports para os espaços dedicados
    sports.forEach((s) => {
      if (['Canto', 'Dança', 'Instrumento', 'Quizz'].includes(s.id)) s.defaultVenue = 'Auditório Poliedro';
      if (['Xadrez', 'Cubo Mágico', 'FIFA', 'Just Dance'].includes(s.id)) s.defaultVenue = 'Sala de Jogos & E-sports';
    });

    const classes = JSON.parse(JSON.stringify(window.JIPRules.DEFAULT_TURMAS || window.JIPRules.TURMAS));
    return {
      allowEmpty: false,
      classes,
      sports,
      competitions,
      venues,
      relocationHistory: [
        {
          id: 'rel_seed_1',
          timestamp: '2027-09-14T07:35:00-03:00',
          actor: 'Coord. Ana Paula (Sala de Vidro)',
          mode: 'single',
          summary: 'JIP-005: Quadra Externa 1 (10:00) → Ginásio Superior (10:00)',
          reason: 'Ajuste de cobertura preventiva (sol forte na quadra externa)',
          items: [
            {
              matchId: 'JIP-005',
              prevVenue: 'Quadra Externa 1',
              prevDay: '2027-09-14',
              prevTime: '10:00',
              newVenue: 'Ginásio Superior',
              newDay: '2027-09-14',
              newTime: '10:00'
            }
          ]
        }
      ]
    };
  }

  function buildOfficialAthletes() {
    const athletes = [];
    const turmas = window.JIPRules.DEFAULT_TURMAS || window.JIPRules.TURMAS;

    turmas.forEach((turma, tIdx) => {
      ['Feminino', 'Masculino'].forEach((gender) => {
        const pool = gender === 'Feminino' ? FEMALE_FIRST : MALE_FIRST;
        const gCode = gender === 'Feminino' ? 'F' : 'M';
        for (let i = 0; i < 10; i++) {
          const first = pool[(tIdx * 7 + i * 3) % pool.length];
          const last = LAST_NAMES[(tIdx * 5 + i * 4 + (gCode === 'M' ? 11 : 0)) % LAST_NAMES.length];
          const backName = first.split(' ')[0].toUpperCase();
          // Números únicos por turma: meninas 1–10, meninos 11–20
          const num = gCode === 'F' ? (i + 1) : (i + 11);

          // Garante quórum oficial em todas as coletivas + participação equilibrada (Art. 3º)
          const mods = [];
          if (i < 8) mods.push('Futebol Society', 'Handebol');
          if (i >= 1 && i <= 8) mods.push('Voleibol', 'Basquetebol');
          if (i < 6) mods.push('Queimada'); // 6F + 6M por turma (quórum mín. 4+4, titular 5+5)
          const extra1 = EXTRAS[(tIdx + i) % EXTRAS.length];
          mods.push(extra1);
          if (i % 3 === 0) {
            const extra2 = EXTRAS[(tIdx + i + 4) % EXTRAS.length];
            if (!mods.includes(extra2)) mods.push(extra2);
          }

          athletes.push({
            id: `ath_${turma.id}_${gCode}_${num}`,
            fullName: `${first} ${last}`,
            backName,
            number: String(num),
            className: turma.name,
            grade: turma.grade,
            category: turma.category,
            gender,
            modalities: [...new Set(mods)],
            active: true
          });
        }
      });
    });

    return athletes;
  }

  function buildInitialMatches(athletes, users) {
    const matches = [];
    let seq = 1;

    function nextId() {
      return `JIP-${String(seq++).padStart(3, '0')}`;
    }

    function pickAthlete(className, gender, idx = 0, modality = null) {
      let list = athletes.filter((a) =>
        a.className === className &&
        (!gender || a.gender === gender) &&
        (!modality || (a.modalities || []).includes(modality))
      );
      if (!list.length) {
        list = athletes.filter((a) => a.className === className && (!gender || a.gender === gender));
      }
      return list[idx % list.length] || list[0];
    }

    function rosterIds(className, modality) {
      const f = athletes.filter((a) => a.className === className && a.gender === 'Feminino' && a.modalities.includes(modality)).slice(0, 6);
      const m = athletes.filter((a) => a.className === className && a.gender === 'Masculino' && a.modalities.includes(modality)).slice(0, 6);
      return [...f, ...m].map((a) => a.id);
    }

    const userByName = new Map((users || []).map((u) => [u.name, u]));

    // Partidas completas cobrindo 6º, 7º, 8º e 9º Ano (Grupo A & B), todas as 5 coletivas + individuais, e-sports, culturais, W.O., AO VIVO, SF e Final
    const schedule = [
      // ==================== DIA 1: TER 14/SET ====================
      // Futebol Society 6º e 7º Ano
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º B', day: '2027-09-14', time: '08:00', venue: 'Campo', status: 'finalizada', sA: 4, sB: 2, pA: [2, 2], pB: [1, 1], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)', cardSpec: 'society_red' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '6º Ano', cat: '6º/7º', a: '6º C', b: '6º D', day: '2027-09-14', time: '09:00', venue: 'Campo', status: 'finalizada', sA: 1, sB: 3, pA: [1, 0], pB: [1, 2], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)', cardSpec: 'yellow_single' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º C', day: '2027-09-14', time: '10:00', venue: 'Campo', status: 'finalizada', sA: 2, sB: 2, pA: [1, 1], pB: [2, 0], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '7º Ano', cat: '6º/7º', a: '7º B', b: '7º D', day: '2027-09-14', time: '11:00', venue: 'Campo', status: 'finalizada', sA: 3, sB: 0, woWinner: '7º B', pA: [3], pB: [0], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)', obs: 'W.O. decretado após tolerância de 5 min (Art. 20º). Equipe 7º D com -3 pontos na tabela.' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º B', day: '2027-09-14', time: '13:00', venue: 'Campo', status: 'finalizada', sA: 3, sB: 1, pA: [2, 1], pB: [1, 0], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '7º Ano', cat: '6º/7º', a: '7º C', b: '7º E', day: '2027-09-14', time: '14:00', venue: 'Campo', status: 'finalizada', sA: 2, sB: 0, pA: [1, 1], pB: [0, 0], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      // Futebol Society 8º e 9º Ano (Grupo A & B — Art. 13º) — Dia 1
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º B', day: '2027-09-14', time: '15:00', venue: 'Campo', status: 'finalizada', sA: 3, sB: 1, pA: [2, 1], pB: [0, 1], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '9º Ano', cat: '8º/9º', a: '9º B', b: '9º C', day: '2027-09-14', time: '16:00', venue: 'Campo', status: 'finalizada', sA: 2, sB: 2, pA: [1, 1], pB: [1, 1], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '8º Ano', cat: '8º/9º', a: '8º A', b: '8º B', day: '2027-09-14', time: '17:00', venue: 'Campo', status: 'finalizada', sA: 3, sB: 1, pA: [2, 1], pB: [1, 0], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },

      // Basquetebol & Voleibol 6º, 7º, 8º e 9º Ano (horários sem conflito no Ginásio Superior)
      { mod: 'Voleibol', comp: 'Voleibol', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º B', day: '2027-09-14', time: '07:30', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 1, pA: [18, 14, 15], pB: [15, 19, 11], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)', cardSpec: 'volley_yellow_red' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º B', day: '2027-09-14', time: '08:15', venue: 'Ginásio Superior', status: 'finalizada', sA: 18, sB: 12, pA: [8, 10], pB: [6, 6], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º B', day: '2027-09-14', time: '09:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 0, pA: [20, 18], pB: [14, 15], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '6º Ano', cat: '6º/7º', a: '6º C', b: '6º D', day: '2027-09-14', time: '09:45', venue: 'Ginásio Superior', status: 'finalizada', sA: 10, sB: 16, pA: [4, 6], pB: [8, 8], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º B', day: '2027-09-14', time: '10:30', venue: 'Ginásio Superior', status: 'ao_vivo', sA: 18, sB: 15, pA: [10, 8], pB: [9, 6], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º B', day: '2027-09-14', time: '11:15', venue: 'Ginásio Superior', status: 'finalizada', sA: 22, sB: 18, pA: [10, 12], pB: [9, 9], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '7º Ano', cat: '6º/7º', a: '7º C', b: '7º D', day: '2027-09-14', time: '12:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 14, sB: 11, pA: [6, 8], pB: [5, 6], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '8º Ano', cat: '8º/9º', a: '8º C', b: '8º D', day: '2027-09-14', time: '13:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 24, sB: 19, pA: [12, 12], pB: [8, 11], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º C', day: '2027-09-14', time: '13:45', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 0, pA: [19, 20], pB: [12, 13], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '8º Ano', cat: '8º/9º', a: '8º A', b: '8º E', day: '2027-09-14', time: '14:30', venue: 'Ginásio Superior', status: 'finalizada', sA: 20, sB: 14, pA: [10, 10], pB: [6, 8], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '7º Ano', cat: '6º/7º', a: '7º B', b: '7º D', day: '2027-09-14', time: '15:15', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 0, pA: [18, 19], pB: [14, 15], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      // Basquetebol & Voleibol 8º e 9º Ano (Grupo A & B) — Dia 1
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º C', day: '2027-09-14', time: '16:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 26, sB: 18, pA: [14, 12], pB: [9, 9], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '9º Ano', cat: '8º/9º', a: '9º D', b: '9º E', day: '2027-09-14', time: '16:45', venue: 'Ginásio Superior', status: 'finalizada', sA: 22, sB: 17, pA: [11, 11], pB: [8, 9], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º B', day: '2027-09-14', time: '17:30', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 0, pA: [21, 19], pB: [14, 15], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '8º Ano', cat: '8º/9º', a: '8º A', b: '8º B', day: '2027-09-14', time: '18:15', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 0, pA: [19, 20], pB: [13, 16], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },

      // Handebol 6º, 7º, 8º e 9º Ano (Quadra Externa 1 sem conflito)
      { mod: 'Handebol', comp: 'Handebol', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º B', day: '2027-09-14', time: '08:00', venue: 'Quadra Externa 1', status: 'finalizada', sA: 8, sB: 5, pA: [4, 4], pB: [2, 3], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '8º Ano', cat: '8º/9º', a: '8º A', b: '8º B', day: '2027-09-14', time: '09:00', venue: 'Quadra Externa 1', status: 'finalizada', sA: 9, sB: 7, pA: [5, 4], pB: [3, 4], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)', cardSpec: 'handebol_blue_yellow1' },
      { mod: 'Handebol', comp: 'Handebol', grade: '6º Ano', cat: '6º/7º', a: '6º C', b: '6º D', day: '2027-09-14', time: '10:15', venue: 'Quadra Externa 1', status: 'finalizada', sA: 4, sB: 7, pA: [2, 2], pB: [4, 3], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º B', day: '2027-09-14', time: '11:00', venue: 'Quadra Externa 1', status: 'finalizada', sA: 8, sB: 6, pA: [4, 4], pB: [3, 3], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º B', day: '2027-09-14', time: '12:30', venue: 'Quadra Externa 1', status: 'finalizada', sA: 9, sB: 6, pA: [5, 4], pB: [3, 3], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '9º Ano', cat: '8º/9º', a: '9º D', b: '9º E', day: '2027-09-14', time: '13:30', venue: 'Quadra Externa 1', status: 'finalizada', sA: 10, sB: 8, pA: [5, 5], pB: [4, 4], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '7º Ano', cat: '6º/7º', a: '7º C', b: '7º E', day: '2027-09-14', time: '15:00', venue: 'Quadra Externa 1', status: 'finalizada', sA: 7, sB: 4, pA: [3, 4], pB: [2, 2], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '9º Ano', cat: '8º/9º', a: '9º B', b: '9º C', day: '2027-09-14', time: '16:00', venue: 'Quadra Externa 1', status: 'finalizada', sA: 7, sB: 5, pA: [4, 3], pB: [2, 3], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },

      // Queimada 6º, 7º, 8º e 9º Ano — Dia 1
      { mod: 'Queimada', comp: 'Queimada', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º B', day: '2027-09-14', time: '08:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 8, sB: 5, pA: [8], pB: [5], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º C', day: '2027-09-14', time: '10:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 7, sB: 4, pA: [7], pB: [4], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '6º Ano', cat: '6º/7º', a: '6º B', b: '6º D', day: '2027-09-14', time: '11:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 5, sB: 6, pA: [5], pB: [6], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º B', day: '2027-09-14', time: '12:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 8, sB: 6, pA: [8], pB: [6], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '7º Ano', cat: '6º/7º', a: '7º B', b: '7º D', day: '2027-09-14', time: '14:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 6, sB: 3, pA: [6], pB: [3], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º C', day: '2027-09-14', time: '15:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 7, sB: 4, pA: [7], pB: [4], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º C', day: '2027-09-14', time: '16:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 9, sB: 5, pA: [9], pB: [5], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '9º Ano', cat: '8º/9º', a: '9º B', b: '9º C', day: '2027-09-14', time: '16:45', venue: 'Quadra Externa 2', status: 'finalizada', sA: 7, sB: 4, pA: [7], pB: [4], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '8º Ano', cat: '8º/9º', a: '8º A', b: '8º B', day: '2027-09-14', time: '17:30', venue: 'Quadra Externa 2', status: 'finalizada', sA: 7, sB: 4, pA: [7], pB: [4], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },

      // Xadrez & FIFA Dia 1 (6º, 7º, 8º e 9º Ano)
      { mod: 'Xadrez', comp: 'Xadrez Equipe', gender: 'Misto', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º D', day: '2027-09-14', time: '11:00', venue: 'Sala de Jogos & E-sports', status: 'finalizada', sA: 2, sB: 3, pA: [2], pB: [3], ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'FIFA', comp: 'FIFA', gender: 'Duplas', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º B', day: '2027-09-14', time: '13:00', venue: 'Sala de Jogos & E-sports', status: 'finalizada', sA: 4, sB: 2, pA: [2, 2], pB: [1, 1], ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Xadrez', comp: 'Xadrez Equipe', gender: 'Misto', grade: '8º Ano', cat: '8º/9º', a: '8º A', b: '8º C', day: '2027-09-14', time: '14:00', venue: 'Sala de Jogos & E-sports', status: 'finalizada', sA: 3, sB: 1, pA: [3], pB: [1], ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'FIFA', comp: 'FIFA', gender: 'Duplas', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º C', day: '2027-09-14', time: '15:30', venue: 'Sala de Jogos & E-sports', status: 'finalizada', sA: 3, sB: 2, pA: [2, 1], pB: [1, 1], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Xadrez', comp: 'Xadrez Individual', gender: 'Misto', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º B', day: '2027-09-14', time: '16:30', venue: 'Sala de Jogos & E-sports', status: 'finalizada', sA: 1, sB: 0, pA: [1], pB: [0], ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },

      // ==================== DIA 2: QUA 15/SET ====================
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º D', day: '2027-09-15', time: '08:00', venue: 'Campo', status: 'finalizada', sA: 3, sB: 1, pA: [2, 1], pB: [0, 1], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '6º Ano', cat: '6º/7º', a: '6º B', b: '6º C', day: '2027-09-15', time: '09:00', venue: 'Campo', status: 'finalizada', sA: 2, sB: 1, pA: [1, 1], pB: [1, 0], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º C', day: '2027-09-15', time: '10:00', venue: 'Campo', status: 'finalizada', sA: 2, sB: 0, pA: [1, 1], pB: [0, 0], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '6º Ano', cat: '6º/7º', a: '6º B', b: '6º D', day: '2027-09-15', time: '11:00', venue: 'Campo', status: 'finalizada', sA: 1, sB: 2, pA: [1, 0], pB: [1, 1], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º E', day: '2027-09-15', time: '12:00', venue: 'Campo', status: 'finalizada', sA: 4, sB: 1, pA: [2, 2], pB: [0, 1], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '7º Ano', cat: '6º/7º', a: '7º D', b: '7º E', day: '2027-09-15', time: '13:00', venue: 'Campo', status: 'finalizada', sA: 1, sB: 1, pA: [1, 0], pB: [0, 1], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º C', day: '2027-09-15', time: '14:00', venue: 'Campo', status: 'finalizada', sA: 5, sB: 2, pA: [3, 2], pB: [1, 1], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '9º Ano', cat: '8º/9º', a: '9º D', b: '9º E', day: '2027-09-15', time: '15:00', venue: 'Campo', status: 'finalizada', sA: 2, sB: 1, pA: [1, 1], pB: [0, 1], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '9º Ano', cat: '8º/9º', a: '9º E', b: '9º D', day: '2027-09-15', time: '16:00', venue: 'Campo', status: 'finalizada', sA: 1, sB: 3, pA: [1, 0], pB: [1, 2], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '8º Ano', cat: '8º/9º', a: '8º C', b: '8º D', day: '2027-09-15', time: '17:00', venue: 'Campo', status: 'finalizada', sA: 2, sB: 0, pA: [1, 1], pB: [0, 0], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },

      // Basquetebol & Voleibol Dia 2 (Ginásio Superior sem conflito + 1 jogo AO VIVO + A+V separados Art. 44º)
      { mod: 'Voleibol', comp: 'Voleibol', grade: '6º Ano', cat: '6º/7º', a: '6º C', b: '6º D', day: '2027-09-15', time: '07:30', venue: 'Ginásio Superior', status: 'finalizada', sA: 0, sB: 2, pA: [13, 15], pB: [19, 20], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)', cardSpec: 'volley_av_separados' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º D', day: '2027-09-15', time: '08:15', venue: 'Ginásio Superior', status: 'finalizada', sA: 20, sB: 16, pA: [10, 10], pB: [8, 8], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '6º Ano', cat: '6º/7º', a: '6º B', b: '6º D', day: '2027-09-15', time: '09:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 0, pA: [21, 19], pB: [14, 16], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º C', day: '2027-09-15', time: '10:00', venue: 'Ginásio Superior', status: 'ao_vivo', sA: 1, sB: 1, pA: [18, 15, 8], pB: [14, 18, 7], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)', livePeriod: 3, liveClock: 145 },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '7º Ano', cat: '6º/7º', a: '7º C', b: '7º E', day: '2027-09-15', time: '10:45', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 0, pA: [19, 20], pB: [14, 15], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '9º Ano', cat: '8º/9º', a: '9º B', b: '9º C', day: '2027-09-15', time: '11:30', venue: 'Ginásio Superior', status: 'finalizada', sA: 21, sB: 17, pA: [11, 10], pB: [8, 9], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '6º Ano', cat: '6º/7º', a: '6º B', b: '6º C', day: '2027-09-15', time: '12:15', venue: 'Ginásio Superior', status: 'finalizada', sA: 16, sB: 14, pA: [8, 8], pB: [7, 7], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '9º Ano', cat: '8º/9º', a: '9º E', b: '9º D', day: '2027-09-15', time: '13:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 15, sB: 20, pA: [7, 8], pB: [10, 10], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º E', day: '2027-09-15', time: '14:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 24, sB: 15, pA: [12, 12], pB: [7, 8], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '7º Ano', cat: '6º/7º', a: '7º B', b: '7º C', day: '2027-09-15', time: '15:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 17, sB: 19, pA: [8, 9], pB: [9, 10], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      // Voleibol 8º e 9º Ano (Grupo A & B) — Dia 2
      { mod: 'Voleibol', comp: 'Voleibol', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º C', day: '2027-09-15', time: '15:45', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 1, pA: [19, 15, 15], pB: [16, 18, 12], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '9º Ano', cat: '8º/9º', a: '9º B', b: '9º C', day: '2027-09-15', time: '16:30', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 0, pA: [20, 18], pB: [15, 13], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '9º Ano', cat: '8º/9º', a: '9º D', b: '9º E', day: '2027-09-15', time: '17:15', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 0, pA: [18, 21], pB: [14, 17], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '8º Ano', cat: '8º/9º', a: '8º C', b: '8º D', day: '2027-09-15', time: '18:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 1, pA: [18, 14, 15], pB: [15, 18, 11], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },

      // Handebol Dia 2 (6º, 7º, 8º e 9º Ano + 2º Amarelo acumulado + 1 jogo AO VIVO com Cartão Azul ativo!)
      { mod: 'Handebol', comp: 'Handebol', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º D', day: '2027-09-15', time: '08:00', venue: 'Quadra Externa 1', status: 'finalizada', sA: 6, sB: 6, pA: [3, 3], pB: [4, 2], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '8º Ano', cat: '8º/9º', a: '8º B', b: '8º D', day: '2027-09-15', time: '09:00', venue: 'Quadra Externa 1', status: 'finalizada', sA: 7, sB: 6, pA: [4, 3], pB: [3, 3], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)', cardSpec: 'handebol_yellow2_accum' },
      { mod: 'Handebol', comp: 'Handebol', grade: '8º Ano', cat: '8º/9º', a: '8º A', b: '8º C', day: '2027-09-15', time: '10:00', venue: 'Quadra Externa 1', status: 'ao_vivo', sA: 6, sB: 5, pA: [3, 3], pB: [3, 2], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Ana Paula (Sala de Vidro)', livePeriod: 2, liveClock: 435, activeBlueCard: true, stoppage: { 2: 120 } },
      { mod: 'Handebol', comp: 'Handebol', grade: '8º Ano', cat: '8º/9º', a: '8º C', b: '8º E', day: '2027-09-15', time: '11:00', venue: 'Quadra Externa 1', status: 'finalizada', sA: 7, sB: 5, pA: [4, 3], pB: [2, 3], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º D', day: '2027-09-15', time: '12:00', venue: 'Quadra Externa 1', status: 'finalizada', sA: 8, sB: 5, pA: [4, 4], pB: [2, 3], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '6º Ano', cat: '6º/7º', a: '6º B', b: '6º C', day: '2027-09-15', time: '13:15', venue: 'Quadra Externa 1', status: 'finalizada', sA: 6, sB: 4, pA: [3, 3], pB: [2, 2], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º C', day: '2027-09-15', time: '14:15', venue: 'Quadra Externa 1', status: 'finalizada', sA: 9, sB: 6, pA: [5, 4], pB: [3, 3], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '7º Ano', cat: '6º/7º', a: '7º B', b: '7º E', day: '2027-09-15', time: '15:30', venue: 'Quadra Externa 1', status: 'finalizada', sA: 8, sB: 5, pA: [4, 4], pB: [2, 3], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '9º Ano', cat: '8º/9º', a: '9º E', b: '9º D', day: '2027-09-15', time: '16:30', venue: 'Quadra Externa 1', status: 'finalizada', sA: 6, sB: 9, pA: [3, 3], pB: [5, 4], ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Ana Paula (Sala de Vidro)' },

      // Queimada, Individuais e Culturais Dia 2 (6º, 7º, 8º e 9º Ano)
      { mod: 'Queimada', comp: 'Queimada', grade: '6º Ano', cat: '6º/7º', a: '6º A', b: '6º D', day: '2027-09-15', time: '09:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 7, sB: 6, pA: [7], pB: [6], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '6º Ano', cat: '6º/7º', a: '6º C', b: '6º D', day: '2027-09-15', time: '10:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 4, sB: 8, pA: [4], pB: [8], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '7º Ano', cat: '6º/7º', a: '7º C', b: '7º E', day: '2027-09-15', time: '11:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 7, sB: 5, pA: [7], pB: [5], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '8º Ano', cat: '8º/9º', a: '8º A', b: '8º D', day: '2027-09-15', time: '13:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 8, sB: 4, pA: [8], pB: [4], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º B', day: '2027-09-15', time: '14:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 9, sB: 7, pA: [9], pB: [7], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '9º Ano', cat: '8º/9º', a: '9º D', b: '9º E', day: '2027-09-15', time: '15:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 8, sB: 6, pA: [8], pB: [6], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '9º Ano', cat: '8º/9º', a: '9º E', b: '9º D', day: '2027-09-15', time: '16:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 5, sB: 7, pA: [5], pB: [7], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '8º Ano', cat: '8º/9º', a: '8º C', b: '8º E', day: '2027-09-15', time: '17:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 6, sB: 5, pA: [6], pB: [5], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Tênis de Mesa', comp: 'Tênis de Mesa Fem', gender: 'Feminino', grade: '6º Ano', cat: '6º/7º', a: '6º B', b: '6º C', day: '2027-09-15', time: '13:00', venue: 'Sala de Jogos & E-sports', status: 'finalizada', sA: 2, sB: 0, pA: [11, 11], pB: [7, 8], ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Tênis de Mesa', comp: 'Tênis de Mesa Masc', gender: 'Masculino', grade: '8º Ano', cat: '8º/9º', a: '8º B', b: '8º E', day: '2027-09-15', time: '14:00', venue: 'Sala de Jogos & E-sports', status: 'agendada', sA: 0, sB: 0, ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Tênis de Mesa', comp: 'Tênis de Mesa Masc', gender: 'Masculino', grade: '9º Ano', cat: '8º/9º', a: '9º B', b: '9º D', day: '2027-09-15', time: '15:30', venue: 'Sala de Jogos & E-sports', status: 'finalizada', sA: 2, sB: 1, pA: [11, 8, 11], pB: [7, 11, 9], ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Cubo Mágico', comp: 'Cubo Mágico', gender: 'Misto', grade: '9º Ano', cat: '8º/9º', a: '9º B', b: '9º E', day: '2027-09-15', time: '16:15', venue: 'Sala de Jogos & E-sports', status: 'agendada', sA: 0, sB: 0, ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Quizz', comp: 'Quizz', gender: 'Misto', grade: '7º Ano', cat: '6º/7º', a: '7º A', b: '7º E', day: '2027-09-15', time: '15:00', venue: 'Auditório Poliedro', status: 'agendada', sA: 0, sB: 0, ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Quizz', comp: 'Quizz', gender: 'Misto', grade: '9º Ano', cat: '8º/9º', a: '9º A', b: '9º D', day: '2027-09-15', time: '17:00', venue: 'Auditório Poliedro', status: 'agendada', sA: 0, sB: 0, ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },

      // ==================== DIA 3: QUI 16/SET — SEMIFINAIS (ART. 13º) ====================
      // Voleibol 6º/7º — SF1 e SF2 JÁ FINALIZADAS (3º/4º lugar automático pelo Art. 21º!)
      { mod: 'Voleibol', comp: 'Voleibol', grade: '6º/7º', cat: '6º/7º', phase: 'Semifinal', slot: 'SF1', a: '6º A', b: '7º B', day: '2027-09-16', time: '08:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 0, pA: [19, 17], pB: [13, 14], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '6º/7º', cat: '6º/7º', phase: 'Semifinal', slot: 'SF2', a: '7º A', b: '6º B', day: '2027-09-16', time: '09:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 1, pA: [18, 15, 14], pB: [15, 18, 11], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },

      // Queimada 6º/7º + 8º/9º — SF1 e SF2 FINALIZADAS (3º/4º lugar automático pelo Art. 21º + Finais prontas!)
      { mod: 'Queimada', comp: 'Queimada', grade: '6º/7º', cat: '6º/7º', phase: 'Semifinal', slot: 'SF1', a: '6º A', b: '7º B', day: '2027-09-16', time: '08:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 8, sB: 5, pA: [8], pB: [5], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '6º/7º', cat: '6º/7º', phase: 'Semifinal', slot: 'SF2', a: '7º A', b: '6º D', day: '2027-09-16', time: '09:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 7, sB: 6, pA: [7], pB: [6], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '8º/9º', cat: '8º/9º', phase: 'Semifinal', slot: 'SF1', a: '8º A', b: '9º D', day: '2027-09-16', time: '10:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 7, sB: 5, pA: [7], pB: [5], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '8º/9º', cat: '8º/9º', phase: 'Semifinal', slot: 'SF2', a: '9º A', b: '8º C', day: '2027-09-16', time: '11:00', venue: 'Quadra Externa 2', status: 'finalizada', sA: 8, sB: 6, pA: [8], pB: [6], ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },

      // Basquetebol 6º/7º + 8º/9º — Semifinais
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '6º/7º', cat: '6º/7º', phase: 'Semifinal', slot: 'SF1', a: '6º A', b: '7º C', day: '2027-09-16', time: '10:00', venue: 'Ginásio Superior', status: 'agendada', sA: 0, sB: 0, ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '6º/7º', cat: '6º/7º', phase: 'Semifinal', slot: 'SF2', a: '7º A', b: '6º D', day: '2027-09-16', time: '11:00', venue: 'Ginásio Superior', status: 'agendada', sA: 0, sB: 0, ref: '', scorer: 'Sala de Vidro' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '8º/9º', cat: '8º/9º', phase: 'Semifinal', slot: 'SF1', a: '8º C', b: '9º A', day: '2027-09-16', time: '13:00', venue: 'Ginásio Superior', status: 'agendada', sA: 0, sB: 0, ref: '', scorer: 'Sala de Vidro' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '8º/9º', cat: '8º/9º', phase: 'Semifinal', slot: 'SF2', a: '9º D', b: '8º A', day: '2027-09-16', time: '14:00', venue: 'Ginásio Superior', status: 'agendada', sA: 0, sB: 0, ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },

      // Voleibol 8º/9º — SF1 e SF2 FINALIZADAS (3º/4º automático pelo Art. 21º + Final decidida!)
      { mod: 'Voleibol', comp: 'Voleibol', grade: '8º/9º', cat: '8º/9º', phase: 'Semifinal', slot: 'SF1', a: '8º A', b: '9º D', day: '2027-09-16', time: '15:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 1, pA: [18, 15, 15], pB: [15, 19, 12], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '8º/9º', cat: '8º/9º', phase: 'Semifinal', slot: 'SF2', a: '9º A', b: '8º C', day: '2027-09-16', time: '16:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 2, sB: 0, pA: [20, 18], pB: [13, 14], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },

      // Handebol 6º/7º + 8º/9º Semifinais
      { mod: 'Handebol', comp: 'Handebol', grade: '6º/7º', cat: '6º/7º', phase: 'Semifinal', slot: 'SF1', a: '6º A', b: '7º C', day: '2027-09-16', time: '09:00', venue: 'Quadra Externa 1', status: 'finalizada', sA: 8, sB: 6, pA: [4, 4], pB: [3, 3], ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '6º/7º', cat: '6º/7º', phase: 'Semifinal', slot: 'SF2', a: '7º A', b: '6º D', day: '2027-09-16', time: '10:00', venue: 'Quadra Externa 1', status: 'agendada', sA: 0, sB: 0, ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '8º/9º', cat: '8º/9º', phase: 'Semifinal', slot: 'SF1', a: '8º A', b: '9º D', day: '2027-09-16', time: '11:00', venue: 'Quadra Externa 1', status: 'agendada', sA: 0, sB: 0, ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Handebol', comp: 'Handebol', grade: '8º/9º', cat: '8º/9º', phase: 'Semifinal', slot: 'SF2', a: '9º A', b: '8º B', day: '2027-09-16', time: '12:00', venue: 'Quadra Externa 1', status: 'agendada', sA: 0, sB: 0, ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Ana Paula (Sala de Vidro)' },

      // Futebol Society 6º/7º + 8º/9º Semifinais (SF1 6º/7º decidida nos PÊNALTIS — Art. 63º; 8º/9º SF1 & SF2 finalizadas -> Art. 21º!)
      {
        mod: 'Futebol Society', comp: 'Futebol Society', grade: '6º/7º', cat: '6º/7º', phase: 'Semifinal', slot: 'SF1',
        a: '6º A', b: '7º C', day: '2027-09-16', time: '09:00', venue: 'Campo', status: 'finalizada',
        sA: 2, sB: 2, pA: [1, 1], pB: [1, 1], stoppage: { 2: 120 },
        penalties: {
          active: true,
          winner: '6º A',
          kicksA: [
            { gender: 'Feminino', scored: true },
            { gender: 'Masculino', scored: true },
            { gender: 'Feminino', scored: false },
            { gender: 'Masculino', scored: true }
          ],
          kicksB: [
            { gender: 'Feminino', scored: true },
            { gender: 'Masculino', scored: false },
            { gender: 'Feminino', scored: true },
            { gender: 'Masculino', scored: false }
          ]
        },
        ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)',
        obs: 'Empate 2×2 no tempo regulamentar (+2 min de acréscimo no 2º tempo). Decidido nos pênaltis alternados (Art. 63º): 6º A (Brasil) 3 × 2 7º C (Holanda).'
      },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '6º/7º', cat: '6º/7º', phase: 'Semifinal', slot: 'SF2', a: '7º A', b: '6º D', day: '2027-09-16', time: '10:00', venue: 'Campo', status: 'agendada', sA: 0, sB: 0, ref: '', scorer: 'Sala de Vidro' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '8º/9º', cat: '8º/9º', phase: 'Semifinal', slot: 'SF1', a: '8º A', b: '9º D', day: '2027-09-16', time: '11:00', venue: 'Campo', status: 'finalizada', sA: 3, sB: 2, pA: [2, 1], pB: [1, 1], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '8º/9º', cat: '8º/9º', phase: 'Semifinal', slot: 'SF2', a: '9º A', b: '8º C', day: '2027-09-16', time: '12:00', venue: 'Campo', status: 'finalizada', sA: 4, sB: 1, pA: [2, 2], pB: [0, 1], ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },

      // Finais Culturais Dia 3
      { mod: 'Canto', comp: 'Canto', gender: 'Cultural', grade: '6º/7º', cat: '6º/7º', phase: 'Final', a: '6º D', b: '7º B', day: '2027-09-16', time: '13:00', venue: 'Auditório Poliedro', status: 'agendada', sA: 0, sB: 0, ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Dança', comp: 'Dança', gender: 'Cultural', grade: '8º/9º', cat: '8º/9º', phase: 'Final', a: '8º A', b: '9º A', day: '2027-09-16', time: '14:00', venue: 'Auditório Poliedro', status: 'agendada', sA: 0, sB: 0, ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Instrumento', comp: 'Instrumento', gender: 'Cultural', grade: '9º Ano', cat: '8º/9º', phase: 'Final', a: '9º C', b: '9º E', day: '2027-09-16', time: '15:00', venue: 'Auditório Poliedro', status: 'agendada', sA: 0, sB: 0, ref: 'Profa. Juliana Alves', scorer: 'Coord. Carlos Eduardo (Mesário)' },

      // ==================== DIA 4: SEX 17/SET — GRANDES FINAIS (6º/7º E 8º/9º) ====================
      { mod: 'Voleibol', comp: 'Voleibol', grade: '6º/7º', cat: '6º/7º', phase: 'Final', slot: 'FINAL', a: '6º A', b: '7º A', day: '2027-09-17', time: '09:00', venue: 'Ginásio Superior', status: 'finalizada', sA: 1, sB: 2, pA: [19, 15, 12], pB: [17, 18, 15], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '6º/7º', cat: '6º/7º', phase: 'Final', slot: 'FINAL', a: '6º A', b: '7º A', day: '2027-09-17', time: '09:00', venue: 'Quadra Externa 2', status: 'agendada', sA: 0, sB: 0, ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '6º/7º', cat: '6º/7º', phase: 'Final', slot: 'FINAL', a: 'Vencedor SF1', b: 'Vencedor SF2', day: '2027-09-17', time: '10:00', venue: 'Campo', status: 'agendada', sA: 0, sB: 0, ref: '', scorer: 'Sala de Vidro' },
      { mod: 'Handebol', comp: 'Handebol', grade: '8º/9º', cat: '8º/9º', phase: 'Final', slot: 'FINAL', a: 'Vencedor SF1', b: 'Vencedor SF2', day: '2027-09-17', time: '10:00', venue: 'Quadra Externa 1', status: 'agendada', sA: 0, sB: 0, ref: 'Prof. Marcelo Rocha', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Queimada', comp: 'Queimada', grade: '8º/9º', cat: '8º/9º', phase: 'Final', slot: 'FINAL', a: '8º A', b: '9º A', day: '2027-09-17', time: '10:00', venue: 'Quadra Externa 2', status: 'agendada', sA: 0, sB: 0, ref: 'Profa. Beatriz Lima', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Basquetebol', comp: 'Basquetebol', grade: '8º/9º', cat: '8º/9º', phase: 'Final', slot: 'FINAL', a: 'Vencedor SF1', b: 'Vencedor SF2', day: '2027-09-17', time: '10:30', venue: 'Ginásio Superior', status: 'agendada', sA: 0, sB: 0, ref: 'Prof. Thiago Nogueira', scorer: 'Coord. Carlos Eduardo (Mesário)' },
      { mod: 'Futebol Society', comp: 'Futebol Society', grade: '8º/9º', cat: '8º/9º', phase: 'Final', slot: 'FINAL', a: '8º A', b: '9º A', day: '2027-09-17', time: '11:00', venue: 'Campo', status: 'agendada', sA: 0, sB: 0, ref: 'Prof. Ricardo Mendes', scorer: 'Coord. Ana Paula (Sala de Vidro)' },
      { mod: 'Voleibol', comp: 'Voleibol', grade: '8º/9º', cat: '8º/9º', phase: 'Final', slot: 'FINAL', a: '8º A', b: '9º A', day: '2027-09-17', time: '11:30', venue: 'Ginásio Superior', status: 'finalizada', sA: 1, sB: 2, pA: [19, 16, 13], pB: [17, 20, 15], ref: 'Profa. Fernanda Costa', scorer: 'Coord. Carlos Eduardo (Mesário)' }
    ];

    // Atleta específico do 8º B que receberá 2 amarelos em jogos diferentes (Art. 72º)
    const doubleYellowAth = pickAthlete('8º B', 'Masculino', 1, 'Handebol');

    schedule.forEach((item, idx) => {
      const id = nextId();
      const modCfg = window.JIPRules.getModalityConfig(item.mod);
      const events = [];
      const blueCardTimers = [];
      const redCardTimers = [];
      let sigA = '';
      let sigB = '';
      let observations = item.obs || '';

      let mvp = null;

      if ((item.status === 'finalizada' || item.status === 'ao_vivo') && !item.woWinner) {
        // Usa índices concentrados (0..2) para que artilheiros/cestinhas acumulem números realistas ao longo das rodadas
        const athA1 = pickAthlete(item.a, 'Feminino', idx % 3, item.mod);
        const athA2 = pickAthlete(item.a, 'Masculino', (idx + 1) % 3, item.mod);
        const athB1 = pickAthlete(item.b, 'Feminino', (idx + 1) % 3, item.mod);
        const athB2 = pickAthlete(item.b, 'Masculino', idx % 3, item.mod);

        const evType = (pts) => {
          if (item.mod === 'Basquetebol') return pts >= 3 ? 'cesta_3' : pts === 2 ? 'cesta_2' : 'cesta_1';
          if (item.mod === 'Voleibol') return 'ponto_volei';
          if (item.mod === 'Queimada') return 'queimado';
          return 'gol';
        };

        if (athA1 && item.sA > 0) {
          const pts1 = item.mod === 'Basquetebol' ? 3 : 1;
          events.push({
            id: `ev_${id}_1`,
            minute: '03:15',
            period: 1,
            team: item.a,
            athleteId: athA1.id,
            athleteName: `#${athA1.number} ${athA1.fullName}`,
            type: evType(pts1),
            points: pts1,
            note: '1º Tempo/Set Feminino'
          });
          if ((item.sA >= 3 && item.mod !== 'Voleibol') || (item.mod === 'Basquetebol' && item.sA >= 16)) {
            const extraPts = item.mod === 'Basquetebol' ? 2 : 1;
            events.push({
              id: `ev_${id}_1b`,
              minute: '06:05',
              period: 1,
              team: item.a,
              athleteId: athA1.id,
              athleteName: `#${athA1.number} ${athA1.fullName}`,
              type: evType(extraPts),
              points: extraPts,
              note: 'Jogada coletiva'
            });
          }
        }
        if (athB1 && item.sB > 0) {
          const ptsB1 = item.mod === 'Basquetebol' ? 2 : 1;
          events.push({
            id: `ev_${id}_2`,
            minute: '06:40',
            period: 1,
            team: item.b,
            athleteId: athB1.id,
            athleteName: `#${athB1.number} ${athB1.fullName}`,
            type: evType(ptsB1),
            points: ptsB1,
            note: 'Lance em quadra'
          });
        }
        if (athA2 && modCfg.periods >= 2 && item.sA >= 2) {
          const ptsA2 = item.mod === 'Basquetebol' ? 2 : 1;
          events.push({
            id: `ev_${id}_3`,
            minute: '14:20',
            period: 2,
            team: item.a,
            athleteId: athA2.id,
            athleteName: `#${athA2.number} ${athA2.fullName}`,
            type: evType(ptsA2),
            points: ptsA2,
            note: '2º Tempo/Set Masculino'
          });
          if (item.mod === 'Basquetebol' && item.sA >= 20) {
            events.push({
              id: `ev_${id}_3b`,
              minute: '16:45',
              period: 2,
              team: item.a,
              athleteId: athA2.id,
              athleteName: `#${athA2.number} ${athA2.fullName}`,
              type: 'cesta_3',
              points: 3,
              note: 'Arremesso de 3 pontos'
            });
          }
        }
        if (athB2 && modCfg.periods >= 2 && item.sB >= 2) {
          const ptsB2 = item.mod === 'Basquetebol' ? 3 : 1;
          events.push({
            id: `ev_${id}_4`,
            minute: '15:10',
            period: 2,
            team: item.b,
            athleteId: athB2.id,
            athleteName: `#${athB2.number} ${athB2.fullName}`,
            type: evType(ptsB2),
            points: ptsB2,
            note: '2º Tempo/Set Masculino'
          });
        }

        // Destaque da Partida (MVP) nas partidas finalizadas
        if (item.status === 'finalizada') {
          const winIsB = item.sB > item.sA;
          const mvpAth = winIsB
            ? (idx % 2 === 0 ? (athB1 || athB2) : (athB2 || athB1))
            : (idx % 2 === 0 ? (athA1 || athA2) : (athA2 || athA1));
          if (mvpAth) {
            mvp = {
              athleteId: mvpAth.id,
              athleteName: `#${mvpAth.number} ${mvpAth.fullName}`,
              team: mvpAth.className,
              number: mvpAth.number,
              gender: mvpAth.gender
            };
          }
        }

        // Cartões oficiais cobrindo todas as regras do Regulamento!
        if (item.cardSpec === 'society_red' && athB2) {
          events.push({
            id: `ev_${id}_c1`,
            minute: '16:05',
            period: 2,
            team: item.b,
            athleteId: athB2.id,
            athleteName: `#${athB2.number} ${athB2.fullName}`,
            type: 'cartao_vermelho',
            points: 0,
            note: 'Falta tática grave — 1 jogo de suspensão automática (Art. 58º)'
          });
        }
        if (item.cardSpec === 'yellow_single' && athA2) {
          events.push({
            id: `ev_${id}_c2`,
            minute: '07:50',
            period: 1,
            team: item.a,
            athleteId: athA2.id,
            athleteName: `#${athA2.number} ${athA2.fullName}`,
            type: 'cartao_amarelo',
            points: 0,
            note: 'Reclamação com a arbitragem'
          });
        }
        if (item.cardSpec === 'volley_yellow_red' && athA1 && athB2) {
          // Art. 41º e 42º: Amarelo (+1 pt adv) e Vermelho (set) no Vôlei — NÃO geram suspensão pro próximo jogo!
          events.push({
            id: `ev_${id}_vy`,
            minute: '04:12',
            period: 1,
            team: item.a,
            athleteId: athA1.id,
            athleteName: `#${athA1.number} ${athA1.fullName}`,
            type: 'cartao_amarelo',
            points: 0,
            note: 'Penalidade 1 — +1 ponto e saque ao adversário (Art. 41º)'
          });
          events.push({
            id: `ev_${id}_vr`,
            minute: '08:30',
            period: 2,
            team: item.b,
            athleteId: athB2.id,
            athleteName: `#${athB2.number} ${athB2.fullName}`,
            type: 'cartao_vermelho',
            points: 0,
            note: 'Penalidade 2 — Expulso apenas do 2º set (Art. 42º)'
          });
        }
        if (item.cardSpec === 'volley_av_separados' && athA2) {
          // Art. 44º: Amarelo + Vermelho SEPARADOS no Vôlei -> gera 1 jogo de suspensão!
          events.push({
            id: `ev_${id}_vavs`,
            minute: '09:10',
            period: 2,
            team: item.a,
            athleteId: athA2.id,
            athleteName: `#${athA2.number} ${athA2.fullName}`,
            type: 'cartao_av_separados',
            points: 0,
            note: 'Desqualificação — Amarelo+Vermelho separados (+1 jogo suspensão — Art. 44º)'
          });
        }
        if (item.cardSpec === 'handebol_blue_yellow1' && athB2 && doubleYellowAth) {
          events.push({
            id: `ev_${id}_hb`,
            minute: '08:10',
            period: 1,
            team: item.b,
            athleteId: athB2.id,
            athleteName: `#${athB2.number} ${athB2.fullName}`,
            type: 'cartao_azul',
            points: 0,
            note: 'Exclusão temporária de 2 minutos (Art. 73º)'
          });
          events.push({
            id: `ev_${id}_hy1`,
            minute: '10:40',
            period: 2,
            team: '8º B',
            athleteId: doubleYellowAth.id,
            athleteName: `#${doubleYellowAth.number} ${doubleYellowAth.fullName}`,
            type: 'cartao_amarelo',
            points: 0,
            note: '1º Cartão Amarelo no torneio'
          });
        }
        if (item.cardSpec === 'handebol_yellow2_accum' && doubleYellowAth) {
          events.push({
            id: `ev_${id}_hy2`,
            minute: '09:25',
            period: 2,
            team: '8º B',
            athleteId: doubleYellowAth.id,
            athleteName: `#${doubleYellowAth.number} ${doubleYellowAth.fullName}`,
            type: 'cartao_amarelo',
            points: 0,
            note: '2º Cartão Amarelo acumulado — 1 jogo de suspensão automática (Art. 72º)'
          });
        }
        if (item.activeBlueCard && athB2) {
          events.push({
            id: `ev_${id}_liveblue`,
            minute: '04:45',
            period: 2,
            team: item.b,
            athleteId: athB2.id,
            athleteName: `#${athB2.number} ${athB2.fullName}`,
            type: 'cartao_azul',
            points: 0,
            note: 'Exclusão temporária de 2 minutos em andamento (Art. 73º)'
          });
          blueCardTimers.push({
            id: `blue_${id}_1`,
            team: item.b,
            athleteId: athB2.id,
            athleteName: `#${athB2.number} ${athB2.fullName}`,
            remaining: 95
          });
        }
      }

      if (item.status === 'finalizada') {
        sigA = makeSignatureDataUrl(`Capitão ${item.a}`);
        sigB = makeSignatureDataUrl(`Capitão ${item.b}`);
        if (!observations) {
          observations = 'Partida transcorreu dentro da normalidade esportiva. Troca obrigatória de reservas realizada na metade do tempo (Art. 11º).';
        }
      }

      const periodScores = item.pA
        ? item.pA.map((v, pIdx) => ({ period: pIdx + 1, scoreA: v, scoreB: item.pB[pIdx] || 0 }))
        : [{ period: 1, scoreA: item.sA, scoreB: item.sB }];

      const refObj = item.ref ? userByName.get(item.ref) : null;

      matches.push({
        id,
        competition: item.comp,
        modality: item.mod,
        gender: item.gender || 'Misto (Fem/Masc)',
        grade: item.grade,
        category: item.cat,
        phase: item.phase || 'Fase de Grupos',
        bracketSlot: item.slot || null,
        teamA: item.a,
        teamB: item.b,
        scoreA: item.sA,
        scoreB: item.sB,
        woWinner: item.woWinner || null,
        day: item.day,
        time: item.time,
        venue: item.venue,
        status: item.status,
        referee: refObj ? refObj.name : (item.ref || 'A definir'),
        refereeId: refObj ? refObj.id : '',
        refereeEmail: refObj ? refObj.email : '',
        scorer: item.scorer || 'Sala de Vidro',
        currentPeriod: item.livePeriod || (item.status === 'ao_vivo' ? 2 : 1),
        clockSeconds: item.liveClock || (item.status === 'ao_vivo' ? 342 : modCfg.periodSeconds),
        clockRunning: false,
        periodScores,
        stoppageByPeriod: item.stoppage ? { ...item.stoppage } : {},
        penalties: item.penalties ? JSON.parse(JSON.stringify(item.penalties)) : null,
        presentA: item.a.startsWith('Vencedor') || item.a.startsWith('A definir') ? [] : rosterIds(item.a, item.mod),
        presentB: item.b.startsWith('Vencedor') || item.b.startsWith('A definir') ? [] : rosterIds(item.b, item.mod),
        checklistDone: item.status !== 'agendada',
        events,
        blueCardTimers,
        redCardTimers,
        signatures: { capA: sigA, capB: sigB },
        mvp,
        observations,
        finalizedAt: item.status === 'finalizada' ? `${item.day}T${item.time}:00-03:00` : null,
        rectifiedHistory: []
      });
    });

    return matches;
  }

  function buildInitialSuspensions(athletes) {
    const ath1 = athletes.find((a) => a.className === '7º C' && a.gender === 'Masculino');
    const ath2 = athletes.find((a) => a.className === '9º C' && a.gender === 'Feminino');
    const list = [];
    if (ath1) {
      list.push({
        athleteId: ath1.id,
        reason: 'Decisão disciplinar da Comissão — conduta na arquibancada (Art. 33º)',
        active: true,
        createdAt: '2027-09-14T15:10:00-03:00'
      });
    }
    if (ath2) {
      list.push({
        athleteId: ath2.id,
        reason: 'Suspensão preventiva — relato da mesa técnica (Art. 33º)',
        active: true,
        createdAt: '2027-09-15T10:05:00-03:00'
      });
    }
    return list;
  }

  function buildInitialGincana() {
    return {
      '6º A': { arroz: 48, feijao: 30, macarrao: 22 },
      '6º B': { arroz: 35, feijao: 22, macarrao: 15 },
      '6º C': { arroz: 29, feijao: 18, macarrao: 14 },
      '6º D': { arroz: 54, feijao: 35, macarrao: 25 },
      '7º A': { arroz: 66, feijao: 42, macarrao: 31 },
      '7º B': { arroz: 31, feijao: 20, macarrao: 18 },
      '7º C': { arroz: 50, feijao: 29, macarrao: 23 },
      '7º D': { arroz: 24, feijao: 15, macarrao: 12 },
      '7º E': { arroz: 38, feijao: 21, macarrao: 17 },
      '8º A': { arroz: 62, feijao: 38, macarrao: 29 },
      '8º B': { arroz: 27, feijao: 19, macarrao: 13 },
      '8º C': { arroz: 46, feijao: 31, macarrao: 22 },
      '8º D': { arroz: 25, feijao: 14, macarrao: 11 },
      '8º E': { arroz: 33, feijao: 23, macarrao: 16 },
      '9º A': { arroz: 74, feijao: 47, macarrao: 34 },
      '9º B': { arroz: 51, feijao: 33, macarrao: 26 },
      '9º C': { arroz: 39, feijao: 24, macarrao: 19 },
      '9º D': { arroz: 42, feijao: 26, macarrao: 20 },
      '9º E': { arroz: 31, feijao: 18, macarrao: 15 }
    };
  }

  function buildInitialPodiums() {
    return {
      'Xadrez Individual': { first: '9º A', second: '8º C', third: '7º A', fourth: '6º D' },
      'Xadrez Equipe': { first: '8º A', second: '9º B', third: '7º C', fourth: '6º A' },
      'Tênis de Mesa Masc': { first: '9º B', second: '8º A', third: '7º A', fourth: '6º B' },
      'Tênis de Mesa Fem': { first: '7º A', second: '6º A', third: '9º A', fourth: '8º C' },
      'Cubo Mágico': { first: '7º A', second: '9º B', third: '8º A', fourth: '6º A' },
      'FIFA': { first: '9º A', second: '8º D', third: '7º E', fourth: '6º C' },
      'Dança': { first: '8º A', second: '9º A', third: '6º A', fourth: '7º C' },
      'Canto': { first: '6º D', second: '7º B', third: '9º D', fourth: '8º E' }
    };
  }

  function buildInitialAuditLogs(matches) {
    const findId = (pred, fallback) => {
      const m = (matches || []).find(pred);
      return m ? m.id : fallback;
    };
    const idBlueLive = findId((m) => m.modality === 'Handebol' && m.teamA === '8º A' && m.teamB === '8º C', 'JIP-053');
    const idVolleyAV = findId((m) => m.modality === 'Voleibol' && m.teamA === '6º C' && m.teamB === '6º D', 'JIP-041');
    const idHandY2 = findId((m) => m.modality === 'Handebol' && m.teamA === '8º B' && m.teamB === '8º D', 'JIP-052');
    const idWo = findId((m) => m.woWinner === '7º B', 'JIP-004');
    const idRed = findId((m) => m.modality === 'Futebol Society' && m.teamA === '6º A' && m.teamB === '6º B', 'JIP-001');
    const idReloc = findId((m) => m.modality === 'Basquetebol' && m.teamA === '9º A' && m.teamB === '9º B', 'JIP-011');
    const totalMatches = (matches || []).length;

    return [
      { id: 'log_sim_14', timestamp: '2027-09-15T10:12:00-03:00', actor: 'Prof. Thiago Nogueira', role: 'arbitro', action: 'APPLY_CARD', details: `Aplicou Cartão Azul (2:00) em ${idBlueLive} (Handebol 8º A × 8º C — Art. 73º).` },
      { id: 'log_sim_13', timestamp: '2027-09-15T10:05:00-03:00', actor: 'Prof. Heitor (Admin Master)', role: 'master', action: 'ADD_SUSPENSION', details: 'Suspendeu manualmente atleta do 9º C (Art. 33º — relato mesa técnica).' },
      { id: 'log_sim_12', timestamp: '2027-09-15T09:50:00-03:00', actor: 'Profa. Fernanda Costa', role: 'arbitro', action: 'FINALIZE_MATCH', details: `Encerrou súmula ${idVolleyAV} (Voleibol 6º C 0 × 2 6º D) com registro de A+V separados (Art. 44º).` },
      { id: 'log_sim_11', timestamp: '2027-09-15T09:35:00-03:00', actor: 'Prof. Marcelo Rocha', role: 'arbitro', action: 'FINALIZE_MATCH', details: `Encerrou súmula ${idHandY2} (Handebol 8º B 7 × 6 8º D) — 2º amarelo acumulado gerou suspensão automática.` },
      { id: 'log_sim_10', timestamp: '2027-09-15T08:40:00-03:00', actor: 'Coord. Ana Paula (Sala de Vidro)', role: 'coord', action: 'UPDATE_GINCANA', details: 'Atualizou pesagens da Gincana Solidária das 19 turmas (6º/7º e 8º/9º — Art. 157º).' },
      { id: 'log_sim_09', timestamp: '2027-09-14T16:20:00-03:00', actor: 'Coord. Carlos Eduardo (Mesário)', role: 'coord', action: 'SAVE_PODIUM', details: 'Computou pódios oficiais de Xadrez, Tênis de Mesa, Cubo Mágico, FIFA, Dança e Canto.' },
      { id: 'log_sim_08', timestamp: '2027-09-14T15:10:00-03:00', actor: 'Prof. Heitor (Admin Master)', role: 'master', action: 'ADD_SUSPENSION', details: 'Suspendeu manualmente atleta do 7º C (Art. 33º — conduta na arquibancada).' },
      { id: 'log_sim_07', timestamp: '2027-09-14T11:25:00-03:00', actor: 'Prof. Ricardo Mendes', role: 'arbitro', action: 'MATCH_WO', details: `Decretou W.O. em ${idWo} (Futebol Society 7º B × 7º D — Art. 20º).` },
      { id: 'log_sim_06', timestamp: '2027-09-14T08:48:00-03:00', actor: 'Prof. Ricardo Mendes', role: 'arbitro', action: 'FINALIZE_MATCH', details: `Encerrou súmula ${idRed} (6º A 4 × 2 6º B) com Cartão Vermelho registrado (Art. 58º).` },
      { id: 'log_sim_05', timestamp: '2027-09-14T07:35:00-03:00', actor: 'Coord. Ana Paula (Sala de Vidro)', role: 'coord', action: 'RELOCATE_MATCH', details: `Remanejou ${idReloc} (Basquetebol 9º A × 9º B) da Quadra Externa 1 para o Ginásio Superior (cobertura preventiva).` },
      { id: 'log_sim_04', timestamp: '2027-09-13T16:15:00-03:00', actor: 'Coord. Ana Paula (Sala de Vidro)', role: 'coord', action: 'BATCH_ASSIGN_REFEREE', details: 'Escalou 6 árbitros nas 6 arenas do JIP 2027 via Sala de Vidro → Convocar Arbitragem.' },
      { id: 'log_sim_03', timestamp: '2027-09-13T14:30:00-03:00', actor: 'Coord. Carlos Eduardo (Mesário)', role: 'coord', action: 'SAVE_CONVOCACAO', details: 'Validou convocações das 19 turmas nas 14 modalidades conforme quóruns oficiais.' },
      { id: 'log_sim_02', timestamp: '2027-09-13T11:00:00-03:00', actor: 'Prof. Heitor (Admin Master)', role: 'master', action: 'ADD_VENUE', details: 'Cadastrou Auditório Poliedro e Sala de Jogos & E-sports na Sala de Vidro.' },
      { id: 'log_sim_01', timestamp: '2027-09-13T08:00:00-03:00', actor: 'Sistema JIP 2027', role: 'master', action: 'INIT_SEED', details: `Base completa JIP 2027 inicializada (19 turmas, 380 atletas, 14 esportes, 6 locais, 9 contas RBAC, ${totalMatches} partidas cobrindo 6º, 7º, 8º e 9º Ano Grupo A & B).` }
    ];
  }

  function buildInitialTeamProfiles() {
    // Tema oficial JIP 2027: Países / Seleções Olímpicas (cores altamente contrastantes dentro de cada série)
    const specs = [
      // 6º Ano
      { cls: '6º A', teamName: 'Brasil',         code: 'BRA', primaryColor: '#FACC15', accentColor: '#15803D', pattern: 'chest_band' },
      { cls: '6º B', teamName: 'Itália',         code: 'ITA', primaryColor: '#1D4ED8', accentColor: '#FFFFFF', pattern: 'chest_band' },
      { cls: '6º C', teamName: 'Japão',          code: 'JPN', primaryColor: '#FFFFFF', accentColor: '#DC2626', pattern: 'sun' },
      { cls: '6º D', teamName: 'Alemanha',       code: 'GER', primaryColor: '#111827', accentColor: '#F59E0B', pattern: 'v_chevron' },
      // 7º Ano
      { cls: '7º A', teamName: 'Argentina',      code: 'ARG', primaryColor: '#38BDF8', accentColor: '#FFFFFF', pattern: 'stripes' },
      { cls: '7º B', teamName: 'Portugal',       code: 'POR', primaryColor: '#991B1B', accentColor: '#16A34A', pattern: 'sash' },
      { cls: '7º C', teamName: 'Holanda',        code: 'NED', primaryColor: '#F97316', accentColor: '#111827', pattern: 'v_chevron' },
      { cls: '7º D', teamName: 'Irlanda',        code: 'IRL', primaryColor: '#15803D', accentColor: '#FFFFFF', pattern: 'chest_band' },
      { cls: '7º E', teamName: 'Suécia',         code: 'SWE', primaryColor: '#EAB308', accentColor: '#1E3A8A', pattern: 'sash' },
      // 8º Ano
      { cls: '8º A', teamName: 'França',         code: 'FRA', primaryColor: '#1E3A8A', accentColor: '#EF4444', pattern: 'chest_band' },
      { cls: '8º B', teamName: 'Espanha',        code: 'ESP', primaryColor: '#DC2626', accentColor: '#FACC15', pattern: 'v_chevron' },
      { cls: '8º C', teamName: 'México',         code: 'MEX', primaryColor: '#047857', accentColor: '#DC2626', pattern: 'sash' },
      { cls: '8º D', teamName: 'Canadá',         code: 'CAN', primaryColor: '#F8FAFC', accentColor: '#DC2626', pattern: 'chest_band' },
      { cls: '8º E', teamName: 'Jamaica',        code: 'JAM', primaryColor: '#18181B', accentColor: '#FACC15', pattern: 'sash' },
      // 9º Ano (Grupo A: 9º A–C | Grupo B: 9º D–E)
      { cls: '9º A', teamName: 'Estados Unidos', code: 'USA', primaryColor: '#1D4ED8', accentColor: '#EF4444', pattern: 'stripes' },
      { cls: '9º B', teamName: 'Coreia do Sul',  code: 'KOR', primaryColor: '#E11D48', accentColor: '#0F172A', pattern: 'v_chevron' },
      { cls: '9º C', teamName: 'Austrália',      code: 'AUS', primaryColor: '#F59E0B', accentColor: '#065F46', pattern: 'chest_band' },
      { cls: '9º D', teamName: 'Croácia',        code: 'CRO', primaryColor: '#FFFFFF', accentColor: '#DC2626', pattern: 'checker' },
      { cls: '9º E', teamName: 'Bélgica',        code: 'BEL', primaryColor: '#7F1D1D', accentColor: '#FBBF24', pattern: 'v_chevron' }
    ];

    const profiles = {};
    specs.forEach((s) => {
      profiles[s.cls] = {
        className: s.cls,
        teamName: s.teamName,
        code: s.code,
        primaryColor: s.primaryColor,
        accentColor: s.accentColor,
        pattern: s.pattern,
        jerseyImage: window.JIPRules.makeJerseySvgDataUrl({
          primary: s.primaryColor,
          accent: s.accentColor,
          code: s.code,
          pattern: s.pattern
        }),
        isCustomPhoto: false
      };
    });
    return profiles;
  }

  function buildInitialAwards(athletes) {
    const pick = (cls, gender, offset = 0) => {
      const list = athletes.filter((a) => a.className === cls && (!gender || a.gender === gender));
      return list[offset % Math.max(1, list.length)] || null;
    };
    const gk67 = pick('6º A', 'Masculino', 3);
    const gk89 = pick('9º A', 'Feminino', 2);
    const rev67 = pick('7º A', 'Feminino', 1);
    const rev89 = pick('8º A', 'Masculino', 2);
    const fpInd = pick('6º D', 'Feminino', 0);

    const list = [];
    if (gk67) {
      list.push({
        id: 'awd_sim_1',
        presetId: 'melhor_goleiro',
        title: 'Melhor Goleiro(a)',
        category: '6º/7º',
        modality: 'Futebol Society',
        recipientType: 'athlete',
        athleteId: gk67.id,
        recipientName: `#${gk67.number} ${gk67.fullName}`,
        team: gk67.className,
        note: 'Defesa menos vazada da fase de grupos e defesas decisivas na semifinal.',
        createdBy: 'Coord. Ana Paula (Sala de Vidro)',
        createdAt: '2027-09-16T18:00:00-03:00'
      });
    }
    if (gk89) {
      list.push({
        id: 'awd_sim_2',
        presetId: 'melhor_goleiro',
        title: 'Melhor Goleiro(a)',
        category: '8º/9º',
        modality: 'Handebol',
        recipientType: 'athlete',
        athleteId: gk89.id,
        recipientName: `#${gk89.number} ${gk89.fullName}`,
        team: gk89.className,
        note: 'Alto índice de defesas de tiros de 7 metros.',
        createdBy: 'Coord. Ana Paula (Sala de Vidro)',
        createdAt: '2027-09-16T18:05:00-03:00'
      });
    }
    if (rev67) {
      list.push({
        id: 'awd_sim_3',
        presetId: 'revelacao',
        title: 'Atleta Revelação',
        category: '6º/7º',
        modality: 'Voleibol',
        recipientType: 'athlete',
        athleteId: rev67.id,
        recipientName: `#${rev67.number} ${rev67.fullName}`,
        team: rev67.className,
        note: 'Destaque técnico na campanha do título do Voleibol 6º/7º.',
        createdBy: 'Coord. Carlos Eduardo (Mesário)',
        createdAt: '2027-09-17T10:15:00-03:00'
      });
    }
    if (rev89) {
      list.push({
        id: 'awd_sim_4',
        presetId: 'revelacao',
        title: 'Atleta Revelação',
        category: '8º/9º',
        modality: 'Basquetebol',
        recipientType: 'athlete',
        athleteId: rev89.id,
        recipientName: `#${rev89.number} ${rev89.fullName}`,
        team: rev89.className,
        note: 'Regularidade defensiva e liderança em quadra.',
        createdBy: 'Coord. Carlos Eduardo (Mesário)',
        createdAt: '2027-09-16T18:20:00-03:00'
      });
    }
    if (fpInd) {
      list.push({
        id: 'awd_sim_5',
        presetId: 'fair_play_ind',
        title: 'Destaque Fair Play Individual',
        category: '6º/7º',
        modality: 'Geral',
        recipientType: 'athlete',
        athleteId: fpInd.id,
        recipientName: `#${fpInd.number} ${fpInd.fullName}`,
        team: fpInd.className,
        note: 'Conduta exemplar, respeito à arbitragem e incentivo aos adversários.',
        createdBy: 'Prof. Heitor (Admin Master)',
        createdAt: '2027-09-16T18:30:00-03:00'
      });
    }
    list.push({
      id: 'awd_sim_6',
      presetId: 'melhor_torcida',
      title: 'Melhor Torcida / Espírito Olímpico',
      category: '8º/9º',
      modality: 'Geral',
      recipientType: 'team',
      athleteId: '',
      recipientName: '9º A (Estados Unidos)',
      team: '9º A',
      note: 'Animação, organização das bandeiras e apoio positivo em todas as arenas.',
      createdBy: 'Prof. Heitor (Admin Master)',
      createdAt: '2027-09-17T12:00:00-03:00'
    });
    return list;
  }

  function createInitialDataset() {
    const users = buildInitialUsers();
    const catalog = buildInitialCatalog();
    const teamProfiles = buildInitialTeamProfiles();
    const athletes = buildOfficialAthletes();
    const matches = buildInitialMatches(athletes, users);
    const suspensions = buildInitialSuspensions(athletes);
    const liveMatch = matches.find((m) => m.status === 'ao_vivo') || matches[0];

    // Sincroniza ID real da partida remanejada no histórico da Sala de Vidro
    const relocMatch = matches.find((m) => m.modality === 'Basquetebol' && m.teamA === '9º A' && m.teamB === '9º B');
    if (relocMatch && catalog.relocationHistory && catalog.relocationHistory[0]) {
      catalog.relocationHistory[0].summary = `${relocMatch.id}: Quadra Externa 1 (${relocMatch.time}) → ${relocMatch.venue} (${relocMatch.time})`;
      catalog.relocationHistory[0].items[0].matchId = relocMatch.id;
      catalog.relocationHistory[0].items[0].prevTime = relocMatch.time;
      catalog.relocationHistory[0].items[0].newTime = relocMatch.time;
    }

    return {
      meta: {
        eventName: 'JIP 2027 — Colégio Poliedro (EFAF 6º ao 9º Ano)',
        teamTheme: 'Países / Seleções Olímpicas',
        dates: '14 a 17 de setembro de 2027',
        totalClasses: 19,
        totalModalities: catalog.sports.length,
        schemaVersion: '2027.7-sim',
        createdAt: new Date().toISOString()
      },
      catalog,
      teamProfiles,
      athletes,
      matches,
      gincana: buildInitialGincana(),
      podiums: buildInitialPodiums(),
      awards: buildInitialAwards(athletes),
      suspensions,
      servedSuspensions: [],
      users,
      auditLogs: buildInitialAuditLogs(matches),
      liveState: liveMatch ? {
        matchId: liveMatch.id,
        venue: liveMatch.venue,
        modality: liveMatch.modality,
        phase: liveMatch.phase,
        teamA: liveMatch.teamA,
        teamB: liveMatch.teamB,
        scoreA: liveMatch.scoreA,
        scoreB: liveMatch.scoreB,
        period: liveMatch.currentPeriod,
        clockSeconds: liveMatch.clockSeconds,
        clockRunning: false,
        stoppageSeconds: Number((liveMatch.stoppageByPeriod && liveMatch.stoppageByPeriod[liveMatch.currentPeriod]) || 0),
        stoppageByPeriod: liveMatch.stoppageByPeriod || {},
        penalties: liveMatch.penalties || null,
        periodScores: liveMatch.periodScores,
        blueCardTimers: liveMatch.blueCardTimers || [],
        redCardTimers: liveMatch.redCardTimers || [],
        events: (liveMatch.events || []).slice(-6),
        lastPopup: null,
        updatedAt: Date.now()
      } : null
    };
  }

  window.JIPSeed = {
    createInitialDataset,
    buildOfficialAthletes,
    buildInitialTeamProfiles,
    makeSignatureDataUrl
  };
})(window);

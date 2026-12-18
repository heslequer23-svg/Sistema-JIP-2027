/**
 * ============================================================================
 * SISTEMA JIP 2027 — POLI (ASSISTENTE IA HÍBRIDA: LOCAL OFFLINE + GEMINI API)
 * ============================================================================
 * - Funciona 100% offline/local sem custo e sem chave de API, consultando ao vivo:
 *   • Partidas (ao vivo, agendadas, finalizadas, sem árbitro, por turma/Seleção)
 *   • Classificação Geral, Medalhas, Gincana Solidária e Aba Score (Artilharia/Fair Play/MVP)
 *   • Atletas, Elencos, Camisas das 19 Seleções e Suspensões ativas
 *   • Todos os 158 artigos do Regulamento Oficial do JIP 2027
 *   • Guias passo a passo da operação de todas as telas (respeitando RBAC)
 * - Modo Híbrido opcional: se o Admin Master configurar uma chave da API do Gemini
 *   em Admin → Backup & Manutenção, usa a Interactions API (gemini-4-hydrogen)
 *   com contexto vivo sanitizado (nunca envia senhas) e fallback automático offline.
 */
(function (window) {
  'use strict';

  if (window.JIPAssistant) return;

  const GEMINI_CFG_KEY = 'jip2027_gemini_cfg_v1';
  const HISTORY_KEY = 'jip2027_ai_chat_v1';
  let regLoadedPromise = null;
  let serverAiStatus = { checked: false, available: false, enabled: false, hasKey: false, model: 'gemini-4-hydrogen' };

  function isLocalServerSession() {
    const tok = window.JIPAuth && window.JIPAuth.getToken ? window.JIPAuth.getToken() : '';
    return Boolean(tok && !tok.startsWith('ghp_') && (window.location.protocol === 'http:' || window.location.protocol === 'https:'));
  }

  async function refreshServerAiStatus() {
    if (!isLocalServerSession() || !window.JIPAuth || !window.JIPAuth.apiFetch) {
      serverAiStatus = { checked: true, available: false, enabled: false, hasKey: false, model: 'gemini-4-hydrogen' };
      updateModePill();
      return serverAiStatus;
    }
    try {
      const res = await window.JIPAuth.apiFetch('/api/ai/config');
      if (res.ok) {
        const d = res.data || {};
        serverAiStatus = {
          checked: true,
          available: true,
          enabled: Boolean(d.enabled && d.hasKey),
          hasKey: Boolean(d.hasKey),
          model: String(d.model || 'gemini-4-hydrogen')
        };
      } else {
        serverAiStatus = { checked: true, available: false, enabled: false, hasKey: false, model: 'gemini-4-hydrogen' };
      }
    } catch (_) {
      serverAiStatus = { checked: true, available: false, enabled: false, hasKey: false, model: 'gemini-4-hydrogen' };
    }
    updateModePill();
    return serverAiStatus;
  }

  function norm(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim();
  }

  function esc(str) {
    return window.JIPAuth ? window.JIPAuth.escapeHtml(str) : String(str ?? '');
  }

  function getGeminiConfig() {
    try {
      let raw = sessionStorage.getItem(GEMINI_CFG_KEY);
      if (!raw) {
        const legacy = localStorage.getItem(GEMINI_CFG_KEY);
        if (legacy) {
          sessionStorage.setItem(GEMINI_CFG_KEY, legacy);
          localStorage.removeItem(GEMINI_CFG_KEY);
          raw = legacy;
        }
      }
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          enabled: Boolean(parsed.enabled && parsed.apiKey),
          apiKey: String(parsed.apiKey || '').trim(),
          model: String(parsed.model || 'gemini-4-hydrogen').trim()
        };
      }
    } catch (_) {}
    return { enabled: false, apiKey: '', model: 'gemini-4-hydrogen' };
  }

  function saveGeminiConfig(cfg) {
    const clean = {
      enabled: Boolean(cfg && cfg.enabled && cfg.apiKey),
      apiKey: String((cfg && cfg.apiKey) || '').trim(),
      model: String((cfg && cfg.model) || 'gemini-4-hydrogen').trim()
    };
    try {
      if (clean.apiKey) {
        sessionStorage.setItem(GEMINI_CFG_KEY, JSON.stringify(clean));
      } else {
        sessionStorage.removeItem(GEMINI_CFG_KEY);
      }
      localStorage.removeItem(GEMINI_CFG_KEY);
    } catch (_) {}
    updateModePill();
    return clean;
  }

  function getRegulamentoSections() {
    if (window.JIPRegulamento && Array.isArray(window.JIPRegulamento.SECTIONS)) {
      return window.JIPRegulamento.SECTIONS;
    }
    if (window.JIPRegulamentoData && Array.isArray(window.JIPRegulamentoData.sections)) {
      return window.JIPRegulamentoData.sections;
    }
    return [];
  }

  function ensureRegulamentoLoaded() {
    if (getRegulamentoSections().length) return Promise.resolve(getRegulamentoSections());
    if (regLoadedPromise) return regLoadedPromise;
    regLoadedPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = './js/regulamento-data.js';
      s.onload = () => resolve(getRegulamentoSections());
      s.onerror = () => resolve([]);
      document.head.appendChild(s);
    });
    return regLoadedPromise;
  }

  function flattenRegulationArticles() {
    const sections = getRegulamentoSections();
    if (!sections.length) return [];
    const out = [];
    sections.forEach((sec) => {
      const secMod = sec.modalityId || sec.modality || sec.shortLabel || 'Geral';
      (sec.articles || []).forEach((art) => {
        const tableFlat = art.table && Array.isArray(art.table.rows)
          ? art.table.rows.map((r) => r.join(' ')).join(' ')
          : '';
        const extra = [
          ...(art.paragraphs || []),
          ...(art.list || []),
          ...(art.orderedList || []),
          tableFlat
        ].join(' ');
        const fullText = `${art.text || ''} ${extra}`.trim();
        out.push({
          num: art.num || '',
          sectionTitle: sec.title || '',
          modality: secMod,
          text: fullText,
          hay: norm(`${art.num} ${sec.title} ${secMod} ${fullText}`)
        });
      });
    });
    return out;
  }

  const STOP_WORDS = new Set([
    'como', 'qual', 'quais', 'onde', 'quando', 'quem', 'faco', 'fazer', 'para', 'pelo', 'pela',
    'sobre', 'sistema', 'jip', '2027', 'pode', 'posso', 'quero', 'saber', 'duvida', 'ajuda',
    'funciona', 'regra', 'regras', 'artigo', 'uma', 'uns', 'das', 'dos', 'que', 'com', 'sem',
    'por', 'mais', 'menos', 'esta', 'estao', 'tem', 'ter', 'nao', 'sim', 'aqui', 'nesse', 'nesta'
  ]);

  function extractKeywords(qNorm) {
    return qNorm
      .replace(/[^a-z0-9\sº]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  }

  function searchRegulation(qNorm, limit = 3) {
    const arts = flattenRegulationArticles();
    if (!arts.length) return [];

    // Busca direta por número de artigo (ex: "art 73" ou "artigo 21")
    const artMatch = qNorm.match(/art(?:igo)?\.?\s*(\d{1,3})/);
    if (artMatch) {
      const targetNum = artMatch[1];
      const exact = arts.filter((a) => new RegExp(`\\b${targetNum}\\b`).test(a.num));
      if (exact.length) return exact.slice(0, limit);
    }

    const kws = extractKeywords(qNorm);
    if (!kws.length) return [];

    const scored = [];
    arts.forEach((a) => {
      let score = 0;
      kws.forEach((kw) => {
        if (a.hay.includes(kw)) score += kw.length >= 5 ? 3 : 2;
      });
      if (qNorm.includes('volei') && norm(a.modality).includes('volei')) score += 4;
      if (qNorm.includes('handebol') && norm(a.modality).includes('handebol')) score += 4;
      if (qNorm.includes('basquete') && norm(a.modality).includes('basquete')) score += 4;
      if ((qNorm.includes('futebol') || qNorm.includes('society')) && norm(a.modality).includes('futebol')) score += 4;
      if (qNorm.includes('queimada') && norm(a.modality).includes('queimada')) score += 4;
      if (qNorm.includes('xadrez') && norm(a.modality).includes('xadrez')) score += 4;
      if (qNorm.includes('tenis') && norm(a.modality).includes('tenis')) score += 4;
      if (qNorm.includes('cubo') && norm(a.modality).includes('cubo')) score += 4;
      if (qNorm.includes('quizz') && norm(a.modality).includes('quizz')) score += 4;
      if (qNorm.includes('fifa') && norm(a.modality).includes('fifa')) score += 4;
      if (qNorm.includes('just dance') && norm(a.modality).includes('just dance')) score += 4;
      if (qNorm.includes('canto') && norm(a.modality).includes('canto')) score += 4;
      if (qNorm.includes('danca') && norm(a.modality).includes('danca')) score += 4;
      if (qNorm.includes('instrumento') && norm(a.modality).includes('instrumento')) score += 4;
      if (qNorm.includes('gincana') && norm(a.sectionTitle).includes('gincana')) score += 4;
      if (qNorm.includes('penalt') && a.hay.includes('penalidad')) score += 5;
      if (qNorm.includes('7 metro') && a.hay.includes('7 metros')) score += 6;
      if (qNorm.includes('cartao azul') && a.hay.includes('azul')) score += 6;
      if (qNorm.includes('cartao vermelho') && a.hay.includes('vermelho')) score += 5;
      if (qNorm.includes('cartao amarelo') && a.hay.includes('amarelo')) score += 5;
      if (qNorm.includes('morte subita') && a.hay.includes('morte subita')) score += 6;
      if ((/\bw\.?o\.?\b/.test(qNorm) || qNorm.includes('tolerancia')) && (a.hay.includes('w.o.') || a.hay.includes('tolerancia'))) score += 6;
      if ((qNorm.includes('quorum') || qNorm.includes('minimo')) && (a.hay.includes('minimo') || a.hay.includes('inferior'))) score += 5;
      if ((qNorm.includes('3º lugar') || qNorm.includes('terceiro lugar') || qNorm.includes('bronze')) && a.hay.includes('3º lugar')) score += 6;
      if (qNorm.includes('troca obrigatoria') && a.hay.includes('troca obrigatoria')) score += 6;
      if (score >= 4) scored.push({ ...a, score });
    });

    return scored.sort((a, b) => b.score - a.score).slice(0, limit);
  }

  // Guias operacionais do sistema (respeitam permissão RBAC nos atalhos)
  const HOWTO_GUIDES = [
    {
      keys: ['wo', 'w.o', 'w.o.', 'decretar wo', 'ausencia', 'tolerancia 5'],
      title: 'Como Decretar W.O. Oficial (Art. 17º e Art. 20º)',
      perm: 'view_sala_vidro',
      link: { href: 'sala-de-vidro.html#wo', label: ' Sala de Vidro → W.O. Oficial' },
      steps: [
        'Pelo Regulamento (Art. 20º), há tolerância máxima de <strong>5 minutos</strong> e a decretação oficial de W.O. é decisão <strong>exclusiva da Coordenação/Master na Sala de Vidro</strong> (não existe botão de W.O. no Painel do Árbitro).',
        'Acesse <strong>Sala de Vidro → aba W.O. (Art. 20º)</strong>, localize a partida e clique no botão de vitória por W.O. da equipe presente.',
        'O sistema encerra a partida automaticamente (<strong>3×0</strong> geral ou <strong>2×0</strong> no Vôlei), aplica <strong>-3 pontos</strong> à equipe ausente na tabela da Fase de Grupos e registra nos Logs de Auditoria.'
      ]
    },
    {
      keys: ['telao', 'modo slides', 'modo quadra', 'projetor', 'slide', 'slides'],
      title: 'Como Usar o Modo Telão (Slides 30s e Modo Quadra)',
      perm: 'view_hub',
      link: { href: 'telao.html', label: ' Abrir Modo Telão' },
      steps: [
        'Ao abrir o <strong>Modo Telão</strong>, ele inicia automaticamente no <strong> Modo Slides (30s)</strong>, alternando em tela cheia todos os jogos (Ao Vivo primeiro, Finalizados e Próximos) + <strong>Classificação Geral</strong> e <strong>Artilharia/MVPs/Fair Play</strong>.',
        'Para fixar uma partida específica no projetor da quadra (<strong> Modo Quadra</strong>), basta escolhê-la no seletor no topo do Telão — a rotação de 30s pausa e o jogo fica fixo em tempo real.',
        'Os cronômetros de <strong>Cartão Azul (2:00)</strong> e <strong>Recomposição Vermelho (3:00)</strong> rodam ao vivo de 1 em 1 segundo tanto no Modo Slides quanto no Modo Quadra.'
      ]
    },
    {
      keys: ['mover jogo', 'reagendar', 'mudar horario', 'calendario travado', 'grade rapida', 'arrastar jogo'],
      title: 'Como Mover Jogos de Horário ou Dia (Grade Rápida)',
      perm: 'view_sala_vidro',
      link: { href: 'sala-de-vidro.html', label: ' Sala de Vidro → Grade Rápida' },
      steps: [
        'Por segurança operacional, a aba <strong>Calendário</strong> é <strong>somente visualização (travada)</strong> para todos os perfis.',
        'Para mover partidas de horário/dia ou arrastar e soltar, acesse <strong>Sala de Vidro → Grade Rápida</strong> (exclusivo Coordenação e Master).',
        'O sistema verifica conflitos de arena e de árbitro antes de confirmar e oferece botão <strong>↩ Desfazer</strong>.'
      ]
    },
    {
      keys: ['penalti', 'penaltis', '7 metros', 'sete metros', 'lance livre', 'lances livres', 'desempate jogo'],
      title: 'Como usar o Modo Pênaltis / 7m / Lances Livres',
      perm: 'view_painel',
      link: { href: 'painel.html', label: ' Abrir Painel do Árbitro' },
      steps: [
        'Abra a partida no <strong>Painel do Árbitro</strong> na aba <strong>2. Placar, Tempo &amp; Cartões</strong>.',
        'Clique no botão <strong> Modo Pênaltis</strong> (Society/FIFA), <strong> Tiros de 7m</strong> (Handebol) ou <strong> Lances Livres</strong> (Basquete).',
        'Selecione o cobrador (o sistema destaca com o gênero da vez conforme Arts. 63º/75º/88º) e toque em <strong> Converteu</strong> ou <strong> Perdeu</strong>.',
        'O placar com bolinhas espelha automaticamente no <strong>Modo Telão</strong> e o vencedor já avança no Chaveamento ao encerrar a súmula.'
      ]
    },
    {
      keys: ['acrescimo', 'acrescimos', 'tempo extra', 'cronometro', 'prorrogacao', 'morte subita'],
      title: 'Como lançar Acréscimos e Prorrogação no Painel',
      perm: 'view_painel',
      link: { href: 'painel.html', label: ' Abrir Painel do Árbitro' },
      steps: [
        'Na aba <strong>2. Placar, Tempo &amp; Cartões</strong>, clique em <strong>+1 Min Acréscimo</strong> — o sistema soma 1 minuto, acende o selo dourado <code>+X MIN ACRÉSCIMO</code> no Painel e no Telão, e registra na Linha do Tempo.',
        'Se clicou por engano, use o botão <strong>-1 Min</strong> para desfazer.',
        'Pelo Regulamento, apenas <strong>Basquetebol (prorrogação 2 min — Art. 88º)</strong> e <strong>Queimada (morte súbita 3 min — Art. 143º)</strong> abrem tempo extra ao clicar em <strong> Próximo Período</strong>; Society, Handebol e FIFA vão direto para pênaltis/7m.'
      ]
    },
    {
      keys: ['lancar cartao', 'aplicar cartao', 'autor do gol', 'quem marcou', 'cartao no painel'],
      title: 'Como Lançar Autor do Gol/Ponto e Cartões no Painel do Árbitro',
      perm: 'view_painel',
      link: { href: 'painel.html', label: ' Abrir Painel do Árbitro' },
      steps: [
        'Na aba <strong>2. Placar, Tempo &amp; Cartões</strong>, ao tocar em <strong>+1 GOL / +2 PTS / +1 PONTO / +1 QUEIMOU ADV.</strong>, abre automaticamente a grade rápida para escolher o atleta (já filtrada por Feminino no 1ºT e Masculino no 2ºT).',
        'Os botões de cartão (<strong> Amarelo</strong>, <strong> Azul 2m</strong> no Handebol, <strong> Vermelho</strong> e progressão oficial do Vôlei) ficam direto abaixo do placar de cada equipe.',
        'O Cartão Azul dispara cronômetro regressivo de <strong>2:00</strong> e o Vermelho dispara recomposição de <strong>3:00</strong> (ou 1 gol no Society/Handebol), espelhados em tempo real no Telão.'
      ]
    },
    {
      keys: ['convocar arbitro', 'escalar arbitro', 'designar arbitro', 'convocacao arbitragem', 'meu jogo nao aparece'],
      title: 'Como Convocar / Escalar Árbitros para Partidas',
      perm: 'view_sala_vidro',
      link: { href: 'sala-de-vidro.html#arbitragem', label: ' Sala de Vidro → Arbitragem' },
      steps: [
        'Acesse <strong>Sala de Vidro → aba Convocar Arbitragem</strong>.',
        'Escolha o árbitro por partida ou aplique em lote (por arena, modalidade ou dia). O sistema avisa automaticamente se houver conflito de horário.',
        'Com o árbitro designado, somente a conta dele consegue abrir aquela partida no <strong>Painel do Árbitro</strong>, evitando marcações erradas.'
      ]
    },
    {
      keys: ['chuva', 'remanejar', 'mudar quadra', 'trocar local', 'interditada', 'imprevisto', 'contingencia'],
      title: 'Como Remanejar Jogos em Caso de Chuva ou Imprevisto',
      perm: 'view_sala_vidro',
      link: { href: 'sala-de-vidro.html', label: ' Sala de Vidro → Remanejar' },
      steps: [
        'Vá em <strong>Sala de Vidro → Remanejar Locais</strong>.',
        'Selecione o local afetado (ex.: <em>Quadra Externa 1</em>) e o destino coberto (ex.: <em>Ginásio Superior</em>), ou use o modo <strong>Trocar/Inverter 2 Locais</strong>.',
        'Confira a prévia sem conflitos e clique em <strong>Aplicar Remanejamento</strong> — todas as telas atualizam na hora e há botão <strong>Desfazer</strong>.'
      ]
    },
    {
      keys: ['camisa', 'foto camisa', 'nome ficticio', 'selecao', 'identidade', 'apelido turma', 'escudo'],
      title: 'Como Editar o Nome do Time e Subir Foto da Camisa',
      perm: 'view_times',
      link: { href: 'times.html#identidade', label: ' Times → Identidade & Camisas' },
      steps: [
        'Acesse <strong>Times → aba Identidade &amp; Camisas</strong>.',
        'Clique em <strong> Editar Nome &amp; Camisa</strong> na turma desejada.',
        'Altere o nome da Seleção/Time, as cores ou clique em <strong> Enviar Foto da Camisa</strong> (a imagem é otimizada automaticamente para ~20 KB).',
        'A camisa aparece imediatamente no <strong>Painel do Árbitro</strong> (clicável para ampliar), no <strong>Telão</strong>, Classificação e Súmulas.'
      ]
    },
    {
      keys: ['convocar aluno', 'convocacao', 'selecionar esporte', 'escalar turma', 'sem modalidade'],
      title: 'Como Fazer a Convocação de Alunos por Modalidade',
      perm: 'view_times',
      link: { href: 'times.html#convocacao', label: ' Times → Convocação' },
      steps: [
        'Acesse <strong>Times → aba Convocação por Modalidade</strong>.',
        'Selecione a <strong>Turma</strong> e o <strong>Esporte</strong>; filtre por gênero ou por alunos sem modalidade.',
        'Marque os alunos — o painel valida em tempo real os quóruns do Regulamento (Art. 3º, 8º, 138º...) — e clique em <strong> Salvar Convocação</strong> (ou imprima a lista em A4).'
      ]
    },
    {
      keys: ['planilha', 'excel', 'csv', 'importar', 'lote', 'inscrever', 'cadastrar aluno'],
      title: 'Como Importar Alunos em Lote via Excel / Google Sheets',
      perm: 'view_inscricoes',
      link: { href: 'times.html#inscricoes', label: ' Abrir Times → Inscrições & Planilha' },
      steps: [
        'Acesse <strong>Times → aba Inscrições &amp; Planilha</strong> e clique em <strong>Baixar Modelo CSV</strong> (ou copie direto as células do Excel e cole com <code>Ctrl+V</code> na área de importação).',
        'A coluna de <em>Modalidades</em> é opcional — você pode importar toda a turma primeiro e depois convocar por esporte em <strong>Times → Convocação</strong>.',
        'Confira a prévia validada e clique em <strong>Confirmar Importação</strong>.'
      ]
    },
    {
      keys: ['senha', 'primeiro acesso', 'esqueci', 'trocar senha', 'provisoria', 'novo usuario', 'criar conta', 'sair'],
      title: 'Senhas, 1º Acesso e Gestão de Contas RBAC',
      perm: 'view_hub',
      link: { href: 'admin.html', label: ' Admin → Contas RBAC', perm: 'view_admin' },
      steps: [
        '<strong>Alterar sua própria senha ou sair:</strong> clique no seu nome no canto superior direito da barra para abrir <strong> Minha Conta</strong>.',
        '<strong>Novo professor/árbitro:</strong> o Master cria a conta em <strong>Admin → Contas RBAC</strong> com uma <em>senha provisória</em>; no 1º login o próprio usuário é obrigado a cadastrar sua senha pessoal.',
        '<strong>Esqueceu a senha?</strong> Solicite ao Master clicar em <strong> Senha</strong> na sua conta para gerar uma nova senha provisória.'
      ]
    },
    {
      keys: ['sumula', 'imprimir', 'a4', 'pdf', 'retificar', 'reabrir'],
      title: 'Como Consultar, Imprimir A4 ou Retificar Súmulas',
      perm: 'view_sumulas',
      link: { href: 'sumulas.html', label: ' Abrir Súmulas Oficiais' },
      steps: [
        'Acesse <strong>Súmulas Oficiais</strong> e clique em <strong> Abrir 7 Abas</strong> na partida desejada.',
        'Clique em <strong> Imprimir Súmula A4</strong> para gerar a folha oficial pronta para assinatura ou salvar em PDF.',
        'Somente o <strong>Admin Master</strong> pode retificar ou reabrir uma súmula já lacrada (com registro obrigatório nos Logs de Auditoria).'
      ]
    },
    {
      keys: ['score', 'artilheiro', 'artilharia', 'cestinha', 'fair play', 'menos cartoes', 'mvp', 'destaque da partida', 'premiacao', 'premiacoes', 'melhor goleiro', 'defesa menos vazada'],
      title: 'Aba Score — Artilheiros, Troféu Fair Play, MVP e Premiações Individuais',
      perm: 'view_hub',
      link: { href: 'score.html', label: ' Abrir Aba Score' },
      steps: [
        'Acesse <strong>Score</strong> no menu superior para consultar <strong>Artilheiros &amp; Cestinhas</strong>, <strong>Troféu Fair Play</strong> (equipes com menos cartões), <strong> Destaques (MVP)</strong> e <strong>Defesa Menos Vazada</strong>.',
        'Os árbitros podem indicar opcionalmente o <strong> Destaque da Partida</strong> ao encerrar a súmula no <em>Painel do Árbitro</em>, somando votos automaticamente.',
        'A Coordenação/Master pode oficializar prêmios individuais (ou importar líderes em 1 clique) e clicar em <strong> Boletim de Premiações (A4)</strong> para o cerimonial.'
      ]
    },
    {
      keys: ['analytics', 'dashboard', 'relatorio do dia', 'monitoramento', 'acontecimentos', 'estatisticas', 'graficos'],
      title: 'Painel Analytics & Monitoramento em Tempo Real',
      perm: 'view_analytics',
      link: { href: 'admin.html#analytics', label: ' Abrir Analytics' },
      steps: [
        'Acesse <strong>Admin → aba Analytics</strong> (Coordenadores acessam diretamente pelo item <strong>Analytics</strong> na barra superior).',
        'Filtre por <strong>Dia do Evento (14–17/Set)</strong>, <strong>Arena</strong> ou <strong>Modalidade</strong> para acompanhar KPIs, gráficos e o feed unificado de todos os acontecimentos em tempo real.',
        'Clique em <strong> Relatório do Dia (A4)</strong>, <strong> Copiar WhatsApp/Teams</strong> ou <strong> Exportar CSV</strong> para compartilhar o balanço do dia.'
      ]
    },
    {
      keys: ['backup', 'restaurar', 'zerar', 'reset', 'simulacao', 'gemini', 'ia', 'chave api'],
      title: 'Backup JSON, Reset e Configuração da IA (Admin)',
      perm: 'view_admin',
      link: { href: 'admin.html#manutencao', label: ' Admin → Backup & Manutenção' },
      steps: [
        'Acesse <strong>Admin → aba Backup &amp; Manutenção</strong>.',
        'Lá você pode baixar backup completo em JSON (sem senhas), restaurar um arquivo, zerar apenas placares mantendo alunos ou ativar a integração opcional com a <strong>Gemini API</strong>.'
      ]
    }
  ];

  function findTurmaOrSelection(qNorm, state) {
    const turmas = window.JIPRules.TURMAS || [];
    for (const t of turmas) {
      const tNorm = norm(t.name); // "6º a"
      const compact = tNorm.replace(/[º°\s]/g, ''); // "6a"
      const spaced = tNorm.replace(/[º°]/g, ''); // "6 a"
      if (
        qNorm.includes(tNorm) ||
        new RegExp(`\\b${compact}\\b`).test(qNorm) ||
        new RegExp(`\\b${spaced}\\b`).test(qNorm)
      ) {
        return t.name;
      }
      const prof = window.JIPRules.getTeamProfile(state, t.name);
      if (prof && prof.teamName) {
        const pn = norm(prof.teamName);
        if (pn.length >= 4 && qNorm.includes(pn)) return t.name;
        if (prof.code && new RegExp(`\\b${norm(prof.code)}\\b`).test(qNorm)) return t.name;
      }
    }
    if (/\beua\b/.test(qNorm)) return '9º A';
    return null;
  }

  function makeLinkBtn(href, label, perm = null) {
    if (perm && window.JIPAuth && !window.JIPAuth.can(perm)) return '';
    return `<a href="${esc(href)}" class="jip-ai-action-btn">${esc(label)}</a>`;
  }

  async function runLocalEngine(question) {
    await ensureRegulamentoLoaded();
    const state = window.JIPDB.getState();
    const sess = window.JIPAuth.getSession();
    const qNorm = norm(question);
    const {
      getTeamProfile, formatTeamLabel, computeGeneralStandings, computeGincanaRanking,
      getAthleteSuspensionStatus, evaluatePenaltyShootout, computeTopScorers, computeFairPlayRanking
    } = window.JIPRules;

    const isRuleIntent = /artigo|\bart\.?\s*\d|regra|regulamento|como funciona|o que acontece|punicao|quantos|quanto tempo|tolerancia|quorum|desempate|criterio|pode jogar|valem quantos pontos/.test(qNorm);

    // 1. Saudações / Ajuda geral
    if (/^(oi|ola|poli|oi poli|ola poli|bom dia|boa tarde|boa noite|e ai|hey|menu|ajuda|o que voce faz|quem e voce)\b/.test(qNorm) && qNorm.length < 40) {
      return {
        source: 'local',
        html: `
          <p>Olá, <strong>${esc(sess ? sess.name.split(' ')[0] : 'operador')}</strong>! Eu sou a <strong>Poli</strong>, assistente oficial do <strong>Sistema JIP 2027</strong>. Posso ajudar imediatamente com:</p>
          <ul>
            <li><strong>Jogos ao vivo, horários e resultados</strong> (ex.: <em>"Quando joga o Brasil?"</em> ou <em>"Jogos ao vivo"</em>)</li>
            <li><strong>Classificação, medalhas, Gincana e Score</strong> (ex.: <em>"Quem está em 1º lugar?"</em> ou <em>"Artilheiros e Fair Play"</em>)</li>
            <li><strong>Atletas, camisas e suspensões</strong> (ex.: <em>"Quem está suspenso?"</em> ou <em>"Camisa do 7º C"</em>)</li>
            <li><strong>Regulamento oficial (158 artigos)</strong> (ex.: <em>"Cartão azul no handebol"</em>, <em>"Regra de W.O."</em> ou <em>"Artigo 21"</em>)</li>
            <li><strong>Passo a passo de operação</strong> (ex.: <em>"Como decretar W.O.?"</em>, <em>"Modo Quadra no Telão"</em> ou <em>"Como lançar pênaltis?"</em>)</li>
          </ul>
        `
      };
    }

    // 2. Jogos AO VIVO
    if (/ao vivo|acontecendo agora|jogando agora|em andamento/.test(qNorm) && !isRuleIntent) {
      const live = (state.matches || []).filter((m) => m.status === 'ao_vivo');
      if (!live.length) {
        return {
          source: 'local',
          html: `<p>No momento não há nenhuma partida marcada como <strong>AO VIVO</strong>.</p>`,
          actions: [makeLinkBtn('painel.html', ' Painel do Árbitro', 'view_painel'), makeLinkBtn('calendario.html', ' Ver Calendário', 'view_calendario')]
        };
      }
      const items = live.map((m) => {
        const lA = formatTeamLabel(state, m.teamA, { short: true });
        const lB = formatTeamLabel(state, m.teamB, { short: true });
        return `<li><strong>${esc(m.modality)}</strong> (${esc(m.venue)}): <strong>${esc(lA)} ${m.scoreA} × ${m.scoreB} ${esc(lB)}</strong> • Árbitro: ${esc(m.referee || 'A definir')}</li>`;
      }).join('');
      return {
        source: 'local',
        html: `<p>${window.JIPIcons?JIPIcons.svg('dot_live',15):''} Encontrei <strong>${live.length} partida(s) AO VIVO</strong> agora:</p><ul>${items}</ul>`,
        actions: [makeLinkBtn('painel.html', ' Abrir Painel', 'view_painel'), makeLinkBtn('telao.html', ' Abrir Telão', 'view_telao')]
      };
    }

    // 3. Suspensões ativas (somente se não for pergunta sobre regra/artigo)
    if (/suspens|punid|bloquead|expuls/.test(qNorm) && !isRuleIntent) {
      const suspList = [];
      (state.athletes || []).forEach((a) => {
        const s = getAthleteSuspensionStatus(a, state.matches, state.suspensions);
        if (s.suspended) suspList.push({ ath: a, reason: s.reason });
      });
      if (!suspList.length) {
        return { source: 'local', html: '<p> Nenhum atleta está suspenso no momento.</p>' };
      }
      const items = suspList.slice(0, 10).map((x) =>
        `<li><strong>#${esc(x.ath.number)} ${esc(x.ath.fullName)}</strong> (${esc(formatTeamLabel(state, x.ath.className, { short: true }))}) — ${esc(x.reason)}</li>`
      ).join('');
      return {
        source: 'local',
        html: `<p>${window.JIPIcons?JIPIcons.svg('ban',15):''} Encontrei <strong>${suspList.length} atleta(s) suspenso(s)</strong> (bloqueados automaticamente na Chamada):</p><ul>${items}</ul>`,
        actions: [makeLinkBtn('admin.html', ' Gerenciar Suspensões', 'view_admin'), makeLinkBtn('times.html', ' Ver Times', 'view_times')]
      };
    }

    // 4. Partidas sem árbitro
    if (/sem arbitro|falta arbitro|sem juiz|escala de arbitragem/.test(qNorm)) {
      const noRef = (state.matches || []).filter((m) => (!m.referee || m.referee === 'A definir') && m.status !== 'finalizada');
      if (!noRef.length) {
        return { source: 'local', html: '<p> Todas as partidas programadas já possuem árbitro convocado!</p>' };
      }
      const items = noRef.slice(0, 8).map((m) =>
        `<li><strong>${esc(m.id)}</strong> • ${esc(m.modality)} (${esc(m.phase)}): ${esc(m.teamA)} × ${esc(m.teamB)} — ${esc(m.day.slice(5))} ${esc(m.time)} (${esc(m.venue)})</li>`
      ).join('');
      return {
        source: 'local',
        html: `<p>${window.JIPIcons?JIPIcons.svg('megaphone',15):''} Há <strong>${noRef.length} partida(s) sem árbitro</strong> definido:</p><ul>${items}</ul>`,
        actions: [makeLinkBtn('sala-de-vidro.html#arbitragem', ' Convocar Arbitragem', 'view_sala_vidro')]
      };
    }

    // 5. Gincana Solidária
    if (/gincana|alimento|arroz|feijao|macarrao|quilo|arrecadad/.test(qNorm) && !isRuleIntent) {
      const rows = computeGincanaRanking(state.gincana || {});
      const totalKg = rows.reduce((s, x) => s + x.totalKg, 0);
      const top67 = rows.filter((r) => r.category === '6º/7º').slice(0, 3);
      const top89 = rows.filter((r) => r.category === '8º/9º').slice(0, 3);
      const fmt = (arr) => arr.map((r, i) => `${i + 1}º ${esc(formatTeamLabel(state, r.className, { short: true }))} (${r.totalKg.toFixed(1)} kg • +${r.points} pts)`).join('<br>');
      return {
        source: 'local',
        html: `
          <p>${window.JIPIcons?JIPIcons.svg('gincana',15):''} <strong>Gincana Solidária (Art. 157º)</strong> — Total arrecadado: <strong>${totalKg.toFixed(1)} kg</strong></p>
          <p><strong>Top 3 (6º/7º Ano):</strong><br>${fmt(top67)}</p>
          <p><strong>Top 3 (8º/9º Ano):</strong><br>${fmt(top89)}</p>
        `,
        actions: [makeLinkBtn('classificacao.html', ' Ver Gincana Completa', 'view_classificacao')]
      };
    }

    // 5B. Score ao vivo (Artilheiros, Cestinhas e Troféu Fair Play)
    if (/artilheir|artilharia|cestinha|fair play|menos cartoes/.test(qNorm) && !isRuleIntent && !/como |onde /.test(qNorm) && computeTopScorers && computeFairPlayRanking) {
      const topGoals = computeTopScorers(state, { modality: 'all' }).slice(0, 5);
      const fp = computeFairPlayRanking(state);
      const goalsHtml = topGoals.length
        ? `<ul>${topGoals.map((r, i) => `<li><strong>${i + 1}º ${esc(r.fullName)}</strong> (${esc(r.team)} • ${esc(r.modality)}) — <strong>${r.points} ${esc(r.unitLabel)}</strong></li>`).join('')}</ul>`
        : '<p>Nenhum gol/ponto com atleta identificado ainda.</p>';
      const fpLine = fp.best67 || fp.best89
        ? `<p> <strong>Líderes Troféu Fair Play (menos cartões):</strong> ${fp.best67 ? `6º/7º: <strong>${esc(fp.best67.className)}</strong> (${fp.best67.totalCards} cart.)` : ''} ${fp.best89 ? `• 8º/9º: <strong>${esc(fp.best89.className)}</strong> (${fp.best89.totalCards} cart.)` : ''}</p>`
        : '';
      return {
        source: 'local',
        html: `<p>${window.JIPIcons?JIPIcons.svg('sparkles',15):''} <strong>Destaques do Score (Artilharia &amp; Fair Play):</strong></p>${goalsHtml}${fpLine}`,
        actions: [makeLinkBtn('score.html', ' Abrir Aba Score', 'view_hub')]
      };
    }

    // 6. Classificação Geral / Ranking / Líder
    if (/classificacao|ranking|lider|primeiro lugar|quem esta ganhando|pontuacao geral|medalha/.test(qNorm) && !isRuleIntent && !/como /.test(qNorm)) {
      const all = computeGeneralStandings(state);
      const top67 = all.filter((r) => r.category === '6º/7º').slice(0, 3);
      const top89 = all.filter((r) => r.category === '8º/9º').slice(0, 3);
      const fmt = (arr) => arr.map((r, i) => `${i === 0 ? '' : i === 1 ? '' : ''} <strong>${esc(formatTeamLabel(state, r.className, { short: true }))}</strong> — ${r.totalPts} pts (${r.ouros}O / ${r.pratas}P / ${r.bronzes}B)`).join('<br>');
      return {
        source: 'local',
        html: `
          <p>${window.JIPIcons?JIPIcons.svg('trophy',15):''} <strong>Classificação Geral ao Vivo:</strong></p>
          <p><strong>Categoria 6º/7º Ano:</strong><br>${fmt(top67)}</p>
          <p><strong>Categoria 8º/9º Ano:</strong><br>${fmt(top89)}</p>
        `,
        actions: [makeLinkBtn('classificacao.html', ' Abrir Classificação', 'view_classificacao')]
      };
    }

    // 7. Consulta por Turma ou Seleção Olímpica (camisa, jogos, pontuação)
    const foundTurma = findTurmaOrSelection(qNorm, state);
    if (foundTurma && !/como |editar |mudar |subir |enviar /.test(qNorm)) {
      const prof = getTeamProfile(state, foundTurma);
      const rankRow = computeGeneralStandings(state).find((r) => r.className === foundTurma);
      const teamMatches = (state.matches || []).filter((m) => m.teamA === foundTurma || m.teamB === foundTurma);
      const upcoming = teamMatches.filter((m) => m.status !== 'finalizada').slice(0, 4);
      const recent = teamMatches.filter((m) => m.status === 'finalizada').slice(-3);
      const athCount = (state.athletes || []).filter((a) => a.className === foundTurma).length;

      const jerseyCard = prof ? `
        <div style="display:flex;align-items:center;gap:0.65rem;background:var(--surface-alt);padding:0.55rem 0.7rem;border-radius:10px;border-left:4px solid ${esc(prof.primaryColor)};margin-bottom:0.55rem;">
          <img src="${esc(prof.jerseyImage)}" alt="Camisa ${esc(foundTurma)}" style="width:44px;height:44px;border-radius:8px;border:2px solid ${esc(prof.primaryColor)};background:#fff;">
          <div>
            <strong>${esc(formatTeamLabel(state, foundTurma))}</strong> ${prof.code ? `(${esc(prof.code)})` : ''}<br>
            <small style="color:var(--text-muted);">${athCount} atletas • ${rankRow ? `${rankRow.totalPts} pts (${rankRow.vitorias}V)` : ''}</small>
          </div>
        </div>
      ` : '';

      const upHtml = upcoming.length
        ? `<p><strong>Próximos / Ao Vivo (${upcoming.length}):</strong></p><ul>${upcoming.map((m) => `<li>${m.status === 'ao_vivo' ? ' ' : ' '}<strong>${esc(m.modality)}</strong>: ${esc(m.teamA)} × ${esc(m.teamB)} (${esc(m.day.slice(5))} ${esc(m.time)} • ${esc(m.venue)})</li>`).join('')}</ul>`
        : '';

      const recHtml = recent.length
        ? `<p><strong>Últimos resultados:</strong></p><ul>${recent.map((m) => {
            const pen = (m.penalties && m.penalties.active) ? evaluatePenaltyShootout(m.penalties, m.teamA, m.teamB, m.modality) : null;
            return `<li> <strong>${esc(m.modality)}</strong>: ${esc(m.teamA)} ${m.scoreA}×${m.scoreB} ${esc(m.teamB)}${pen ? ` (Pên ${pen.goalsA}×${pen.goalsB})` : ''}</li>`;
          }).join('')}</ul>`
        : '';

      return {
        source: 'local',
        html: `${jerseyCard}${upHtml}${recHtml || '<p>Nenhuma partida finalizada ainda para esta turma.</p>'}`,
        actions: [makeLinkBtn('times.html', ' Ver Elenco', 'view_times'), makeLinkBtn('calendario.html', ' Ver Calendário', 'view_calendario')]
      };
    }

    // 8. Consulta de Guia Operacional ("como fazer...") — somente se não for pergunta pura de artigo/regra
    if (!/^\s*art(?:igo)?\.?\s*\d+/.test(qNorm)) {
      for (const g of HOWTO_GUIDES) {
        if (g.keys.some((k) => qNorm.includes(k))) {
          const regExtra = searchRegulation(qNorm, 1);
          const regBox = regExtra.length
            ? `<div class="jip-ai-reg-quote"><strong> ${esc(regExtra[0].num)} (${esc(regExtra[0].modality)}):</strong> ${esc(regExtra[0].text.slice(0, 260))}${regExtra[0].text.length > 260 ? '...' : ''}</div>`
            : '';
          const btnPerm = (g.link && g.link.perm) || g.perm;
          return {
            source: 'local',
            html: `<p><strong> ${esc(g.title)}</strong></p><ol>${g.steps.map((s) => `<li>${s}</li>`).join('')}</ol>${regBox}`,
            actions: g.link ? [makeLinkBtn(g.link.href, g.link.label, btnPerm)] : []
          };
        }
      }
    }

    // 9. Busca por Árbitro específico
    const matchedRef = (state.users || []).find((u) => {
      if (u.role !== 'arbitro') return false;
      const parts = norm(u.name).replace(/^profa?\.?\s*/, '').split(/\s+/).filter((p) => p.length >= 4);
      return parts.some((p) => qNorm.includes(p));
    });
    if (matchedRef) {
      const refMatches = (state.matches || []).filter((m) => window.JIPAuth.isMatchAssignedToUser(m, matchedRef));
      const pending = refMatches.filter((m) => m.status !== 'finalizada').slice(0, 5);
      return {
        source: 'local',
        html: `
          <p> <strong>Escala de ${esc(matchedRef.name)}</strong>: <strong>${refMatches.length}</strong> partidas no torneio (${refMatches.filter((m) => m.status === 'ao_vivo').length} ao vivo, ${refMatches.filter((m) => m.status === 'agendada').length} agendadas).</p>
          ${pending.length ? `<ul>${pending.map((m) => `<li>${m.status === 'ao_vivo' ? ' ' : ' '}<strong>${esc(m.id)}</strong> ${esc(m.modality)}: ${esc(m.teamA)} × ${esc(m.teamB)} (${esc(m.day.slice(5))} ${esc(m.time)} • ${esc(m.venue)})</li>`).join('')}</ul>` : '<p>Todas as partidas escaladas já foram encerradas.</p>'}
        `,
        actions: [makeLinkBtn('sala-de-vidro.html#arbitragem', ' Escala de Arbitragem', 'view_sala_vidro')]
      };
    }

    // 10. Busca por Aluno/Atleta
    const athQueryMatch = qNorm.match(/(?:aluno|aluna|atleta|jogador|buscar|procurar)\s+([a-z\s]{3,})/);
    if (athQueryMatch) {
      const term = athQueryMatch[1].trim();
      const found = (state.athletes || []).filter((a) => norm(`${a.fullName} ${a.backName}`).includes(term)).slice(0, 5);
      if (found.length) {
        const items = found.map((a) => {
          const s = getAthleteSuspensionStatus(a, state.matches, state.suspensions);
          return `<li><strong>#${esc(a.number)} ${esc(a.fullName)}</strong> (${esc(formatTeamLabel(state, a.className, { short: true }))}) • ${esc((a.modalities || []).join(', ') || 'Sem modalidade')} ${s.suspended ? '— <strong style="color:#DC2626;"> SUSPENSO</strong>' : '— Regular'}</li>`;
        }).join('');
        return {
          source: 'local',
          html: `<p>${window.JIPIcons?JIPIcons.svg('users',15):''} Encontrei <strong>${found.length}</strong> atleta(s) para <em>"${esc(term)}"</em>:</p><ul>${items}</ul>`,
          actions: [makeLinkBtn('times.html', ' Abrir Times', 'view_times')]
        };
      }
    }

    // 11. Busca inteligente nos 158 Artigos do Regulamento Oficial
    const regHits = searchRegulation(qNorm, 3);
    if (regHits.length) {
      const boxes = regHits.map((r) => `
        <div class="jip-ai-reg-quote">
          <strong>${window.JIPIcons?JIPIcons.svg('book',15):''} ${esc(r.num)} • ${esc(r.modality)}</strong>
          <div>${esc(r.text.slice(0, 320))}${r.text.length > 320 ? '...' : ''}</div>
        </div>
      `).join('');
      return {
        source: 'local',
        html: `<p>Encontrei no <strong>Regulamento Oficial do JIP 2027</strong>:</p>${boxes}`,
        actions: [makeLinkBtn(`regulamento.html?q=${encodeURIComponent(question)}`, ' Ver no Regulamento', 'view_hub')]
      };
    }

    // 12. Resumo / Fallback útil
    return {
      source: 'local',
      html: `
        <p>Não encontrei uma correspondência exata no modo offline para <em>"${esc(question)}"</em>, mas posso ajudar se você perguntar assim:</p>
        <ul>
          <li><em>"Quais jogos estão ao vivo?"</em> ou <em>"Quando joga o 6º A / Brasil?"</em></li>
          <li><em>"Quem está suspenso?"</em> ou <em>"Quem lidera a classificação?"</em></li>
          <li><em>"Regra do cartão azul"</em>, <em>"Artigo 21"</em> ou <em>"Como usar o modo pênaltis?"</em></li>
        </ul>
      `,
      actions: [makeLinkBtn('regulamento.html', ' Consultar Regulamento', 'view_hub')]
    };
  }

  function buildSanitizedGeminiContext(question) {
    const state = window.JIPDB.getState();
    const sess = window.JIPAuth.getSession();
    const { formatTeamLabel, computeGeneralStandings, computeGincanaRanking, getAthleteSuspensionStatus } = window.JIPRules;

    const liveMatches = (state.matches || []).filter((m) => m.status === 'ao_vivo').map((m) =>
      `${m.id} ${m.modality} (${m.venue}): ${formatTeamLabel(state, m.teamA)} ${m.scoreA}x${m.scoreB} ${formatTeamLabel(state, m.teamB)} [${m.currentPeriod}ºT]`
    );
    const rank = computeGeneralStandings(state);
    const top67 = rank.filter((r) => r.category === '6º/7º').slice(0, 4).map((r, i) => `${i + 1}º ${formatTeamLabel(state, r.className)} (${r.totalPts}pts)`).join(', ');
    const top89 = rank.filter((r) => r.category === '8º/9º').slice(0, 4).map((r, i) => `${i + 1}º ${formatTeamLabel(state, r.className)} (${r.totalPts}pts)`).join(', ');
    const ginc = computeGincanaRanking(state.gincana || {});
    const totalKg = ginc.reduce((s, x) => s + x.totalKg, 0).toFixed(1);

    let suspCount = 0;
    const suspNames = [];
    (state.athletes || []).forEach((a) => {
      const s = getAthleteSuspensionStatus(a, state.matches, state.suspensions);
      if (s.suspended) {
        suspCount++;
        if (suspNames.length < 8) suspNames.push(`${a.fullName} (${a.className}: ${s.reason})`);
      }
    });

    const regSnippets = searchRegulation(norm(question), 4)
      .map((r) => `[${r.num} - ${r.modality}] ${r.text}`)
      .join('\n');

    const { computeTopScorers, computeFairPlayRanking } = window.JIPRules;
    const topScorersLine = computeTopScorers
      ? computeTopScorers(state, { modality: 'all' }).slice(0, 3).map((r) => `${r.fullName} (${r.team}, ${r.modality}: ${r.points} ${r.unitLabel})`).join(' | ')
      : '';
    const fpSummary = computeFairPlayRanking ? computeFairPlayRanking(state) : null;
    const fpLine = fpSummary && (fpSummary.best67 || fpSummary.best89)
      ? `Fair Play (menos cartões): ${fpSummary.best67 ? `6º/7º ${fpSummary.best67.className} (${fpSummary.best67.totalCards} cart.)` : ''} ${fpSummary.best89 ? `| 8º/9º ${fpSummary.best89.className} (${fpSummary.best89.totalCards} cart.)` : ''}`
      : '';

    return [
      `Sistema: JIP 2027 (Jogos Internos Colégio Poliedro, EFAF 6º ao 9º Ano, 19 turmas, tema Seleções Olímpicas; datas definitivas de 2027 a confirmar pela Coordenação).`,
      `Perfil do usuário atual: ${sess ? `${sess.roleLabel} (${sess.role})` : 'Operador'}.`,
      `Resumo ao vivo: ${(state.matches || []).length} partidas (${liveMatches.length} ao vivo), ${(state.athletes || []).length} atletas, ${suspCount} suspensos.`,
      liveMatches.length ? `Jogos ao vivo: ${liveMatches.join(' | ')}` : 'Sem jogos ao vivo no momento.',
      `Top 6º/7º: ${top67}. Top 8º/9º: ${top89}.`,
      `Gincana Solidária (Arroz/Feijão/Macarrão): ${totalKg} kg arrecadados.`,
      topScorersLine ? `Artilheiros/Cestinhas destaque: ${topScorersLine}.` : '',
      fpLine,
      suspNames.length ? `Atletas suspensos: ${suspNames.join('; ')}.` : '',
      `Regras Oficiais Chave do Regulamento JIP 2027 (158 artigos):`,
      `- Categorias (Art. 13º): 6º/7º e 8º/9º Ano; Cruzamento Olímpico (1ºx2º); exceção 9º Ano dividido em Grupo A (9º A–C) e Grupo B (9º D–E).`,
      `- Pontuação Fase de Grupos (Art. 17º): V=+3, E=+1, D=0, W.O.=-3 (3x0). Exceção Voleibol (Art. 45º): 2x0=+3, 2x1=+2, 1x2=+1, 0x2=0, W.O.=-3 (2x0). Sem empate no Vôlei e Basquete (Art. 17º § único).`,
      `- W.O. (Arts. 12º, 17º, 20º): tolerância de 5 min; decretação EXCLUSIVA da Coordenação/Master na Sala de Vidro (aba W.O.), não existe no Painel do Árbitro.`,
      `- 3º Lugar Coletivas (Art. 21º): automático pela média de pontuação (sem disputa extra de bronze). Ranking Geral (Art. 158º): Ouro=5, Prata=3, Bronze=2, 4º=1 + Gincana (5/3/2/1 por categoria) + Inscrições (até 3 pts).`,
      `- Tempos/Quóruns/Desempates: Society 2x12m (mín 5, pênaltis 4 alt. 2F+2M Art. 63º); Handebol 2x12m (mín 6, Cartão Azul=2:00 Art. 73º, 7m 4 alt. 2F+2M Art. 75º); Basquete 2x10m (mín 4, prorrogação 2m + lances livres alt. F/M Art. 88º); Vôlei 2x10m + tie-break 5m misto 3M+3F (mín 5, vantagem 2 pts Art. 18º, Amarelo=+1pt adv Art. 41º, Vermelho=set Art. 42º, A+V juntos=jogo Art. 43º, A+V separados=+1 jogo susp Art. 44º); Queimada 20m + morte súbita 3m (mín 4M+4F equilibrados Art. 138º, vence quem mantiver mais atletas Art. 149º); FIFA 2x4m duplas (pênaltis diretos Art. 109º).`,
      `- Cartões gerais (Arts. 58º–59º, 72º–73º, 85º–86º): 2 amarelos ou 1 vermelho = 1 jogo de suspensão; Vermelho = recomposição 3:00 (ou 1 gol no Society/Handebol). Troca obrigatória na metade do tempo nas coletivas (Art. 11º § único).`,
      regSnippets ? `Trechos exatos do Regulamento Oficial relevantes:\n${regSnippets}` : '',
      `Telas atuais do sistema: Início (index.html), Times + Convocação + Identidade/Camisas + Inscrições Excel/CSV (times.html), Calendário somente visualização/travado (calendario.html), Chaveamento Art. 13º & 21º (chaveamento.html), Classificação & Gincana (classificacao.html), Score Artilheiros/Fair Play/MVPs/Premiações (score.html), Súmulas A4 (sumulas.html), Painel do Árbitro 3 abas com autor automático de gol/cartão, acréscimos e pênaltis/7m (painel.html), Regulamento 158 artigos (regulamento.html), Sala de Vidro com Grade Rápida para mover jogos, Remanejar Locais, Convocar Arbitragem e W.O. exclusivo (sala-de-vidro.html), Admin & Analytics em tempo real (admin.html#analytics — Master e Coordenação) e Modo Telão com Slides Automático 30s + Modo Quadra manual + timers 1s de Azul/Vermelho (telao.html).`
    ].filter(Boolean).join('\n');
  }

  function extractInteractionText(data) {
    if (!data) return '';
    if (typeof data.output_text === 'string' && data.output_text.trim()) return data.output_text.trim();
    if (typeof data.text === 'string' && data.text.trim()) return data.text.trim();
    const parts = [];
    if (Array.isArray(data.steps)) {
      data.steps.forEach((st) => {
        if (!st) return;
        // Interactions API v1: ModelOutputStep.content é array de Content ({ type: 'text', text: '...' })
        if (Array.isArray(st.content)) {
          st.content.forEach((item) => {
            if (item && typeof item.text === 'string') parts.push(item.text);
          });
        } else if (st.content && Array.isArray(st.content.parts)) {
          st.content.parts.forEach((p) => { if (p && typeof p.text === 'string') parts.push(p.text); });
        } else if (Array.isArray(st.parts)) {
          st.parts.forEach((p) => { if (p && typeof p.text === 'string') parts.push(p.text); });
        }
      });
    }
    if (!parts.length && Array.isArray(data.outputs)) {
      data.outputs.forEach((o) => {
        if (o && typeof o.text === 'string') parts.push(o.text);
      });
    }
    return parts.join('\n').trim();
  }

  async function askGeminiApi(question, cfg = null) {
    await ensureRegulamentoLoaded();
    const context = buildSanitizedGeminiContext(question);
    const systemInstruction =
      'Você é a Poli, assistente oficial do Sistema JIP 2027 (Colégio Poliedro). Responda sempre em português do Brasil, de forma simpática, objetiva, clara e prática para professores, árbitros e coordenadores em operação de quadra. Siga rigorosamente o Regulamento Oficial do JIP 2027 (Arts. 1º ao 158º) e cite o número do artigo sempre que pertinente. Use apenas os dados fornecidos no contexto; se algo não estiver no contexto, informe educadamente. Nunca invente placares ou regras. Use tópicos curtos.';

    const promptText = `CONTEXTO ATUAL DO SISTEMA JIP 2027:\n${context}\n\nPERGUNTA DO OPERADOR:\n${question}`;
    const explicitKey = cfg && cfg.apiKey ? String(cfg.apiKey).trim() : '';
    const model = (cfg && cfg.model) || (serverAiStatus.enabled ? serverAiStatus.model : getGeminiConfig().model) || 'gemini-4-hydrogen';

    // 1. Proxy seguro no servidor local (chave fica protegida em data/jip2027-ai.json, nunca exposta ao navegador)
    if (!explicitKey && serverAiStatus.enabled && serverAiStatus.hasKey && window.JIPAuth && window.JIPAuth.apiFetch) {
      const res = await window.JIPAuth.apiFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          input: promptText,
          systemInstruction,
          model
        })
      });
      const data = res.data || {};
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Servidor IA HTTP ${res.status}`);
      }
      const text = extractInteractionText(data);
      if (!text) throw new Error('Resposta vazia do proxy Gemini.');
      return text;
    }

    // 2. Chamada direta via Interactions API v1 (GitHub Pages / chave local no dispositivo) com fallback automático em 503/429
    const apiKey = explicitKey || getGeminiConfig().apiKey;
    if (!apiKey) throw new Error('Chave Gemini API não configurada.');

    const tryModels = [model, ...['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-4-hydrogen'].filter((m) => m !== model)];
    let lastErr = '';
    for (const candModel of tryModels) {
      const res = await fetch('https://generativelanguage.googleapis.com/v1/interactions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify({
          model: candModel,
          system_instruction: systemInstruction,
          store: false,
          input: promptText
        })
      });
      if (res.ok) {
        const data = await res.json();
        const text = extractInteractionText(data);
        if (text) return text;
      } else {
        const errTxt = await res.text().catch(() => '');
        lastErr = `Gemini API HTTP ${res.status}: ${errTxt.slice(0, 140)}`;
        if (res.status === 503 || res.status === 429) continue;
        throw new Error(lastErr);
      }
    }
    throw new Error(lastErr || 'Resposta vazia da Gemini API.');
  }

  function simpleMarkdownToHtml(md) {
    let html = esc(md);
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/\n{2,}/g, '</p><p>');
    html = html.replace(/\n/g, '<br>');
    return `<p>${html}</p>`;
  }

  function isGeminiActiveNow() {
    const localCfg = getGeminiConfig();
    if (!navigator.onLine) return { active: false, via: 'offline', model: localCfg.model };
    if (serverAiStatus.enabled && serverAiStatus.hasKey) {
      return { active: true, via: 'server', model: serverAiStatus.model };
    }
    if (localCfg.enabled && localCfg.apiKey) {
      return { active: true, via: 'browser', model: localCfg.model };
    }
    return { active: false, via: 'offline', model: localCfg.model };
  }

  async function answerQuestion(question) {
    const localAns = await runLocalEngine(question);
    if (!serverAiStatus.checked) await refreshServerAiStatus();
    const status = isGeminiActiveNow();

    if (status.active) {
      try {
        const aiText = await askGeminiApi(question, status.via === 'server' ? { model: status.model } : getGeminiConfig());
        return {
          source: 'gemini',
          html: simpleMarkdownToHtml(aiText),
          actions: localAns.actions || []
        };
      } catch (_) {
        // Fallback silencioso para o motor local offline
        return localAns;
      }
    }
    return localAns;
  }

  function loadHistory() {
    try {
      const raw = sessionStorage.getItem(HISTORY_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return [];
  }

  function saveHistory(list) {
    try { sessionStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(-24))); } catch (_) {}
  }

  function updateModePill() {
    const pill = document.getElementById('jipAiModePill');
    if (!pill) return;
    const st = isGeminiActiveNow();
    if (st.active) {
      pill.textContent = st.via === 'server'
        ? ` Gemini Servidor (${st.model})`
        : ` Gemini (${st.model})`;
      pill.style.background = 'rgba(16,185,129,0.22)';
      pill.style.color = '#A7F3D0';
    } else {
      pill.textContent = ' Motor Local Offline';
      pill.style.background = 'rgba(56,189,248,0.2)';
      pill.style.color = '#BAE6FD';
    }
  }

  function mountWidget() {
    if (document.getElementById('jipAiFab')) return;
    const sess = window.JIPAuth && window.JIPAuth.getSession ? window.JIPAuth.getSession() : null;
    if (!sess) return;

    const fab = document.createElement('button');
    fab.type = 'button';
    fab.id = 'jipAiFab';
    fab.className = 'jip-ai-fab no-print';
    fab.setAttribute('aria-label', 'Abrir Poli — Assistente IA JIP 2027');
    fab.title = 'Poli — Assistente IA JIP 2027 (Alt + J)';
    fab.innerHTML = '<span></span><span class="jip-ai-fab-label">Poli</span>';
    document.body.appendChild(fab);

    const drawer = document.createElement('section');
    drawer.id = 'jipAiDrawer';
    drawer.className = 'jip-ai-drawer no-print';
    drawer.setAttribute('aria-label', 'Chat com a Poli — Assistente JIP 2027');
    drawer.innerHTML = `
      <header class="jip-ai-head">
        <div>
          <div style="font-weight:900;font-size:0.98rem;">${window.JIPIcons?JIPIcons.svg('sparkles',15):''} Poli — Assistente JIP 2027</div>
          <span id="jipAiModePill" class="jip-ai-mode-pill">${window.JIPIcons?JIPIcons.svg('zap',15):''} Motor Local Offline</span>
        </div>
        <div class="flex-row" style="gap:0.35rem;">
          <button type="button" class="btn btn-xs btn-outline" id="jipAiClear" style="background:rgba(255,255,255,0.1);color:#fff;border-color:rgba(255,255,255,0.2);" title="Limpar conversa">${window.JIPIcons?JIPIcons.svg('trash',14):'Limpar'}</button>
          <button type="button" class="btn btn-xs btn-outline" id="jipAiClose" style="background:rgba(255,255,255,0.12);color:#fff;border-color:rgba(255,255,255,0.25);">${window.JIPIcons?JIPIcons.svg('close',15):''}</button>
        </div>
      </header>

      <div class="jip-ai-quick" id="jipAiQuick"></div>
      <div class="jip-ai-messages" id="jipAiMessages"></div>

      <form class="jip-ai-form" id="jipAiForm">
        <input id="jipAiInput" class="input" type="text" placeholder="Pergunte à Poli sobre regras, jogos, turmas ou operação..." autocomplete="off" required>
        <button type="submit" class="btn btn-primary" id="jipAiSend">${window.JIPIcons?JIPIcons.svg('info',15):''}</button>
      </form>
    `;
    document.body.appendChild(drawer);

    const quickPrompts = sess.role === 'arbitro'
      ? ['Jogos ao vivo', 'Como usar o modo pênaltis?', 'Regra do cartão azul', 'Quem está suspenso?', 'Como funciona o W.O.?']
      : ['Jogos ao vivo', 'Classificação geral', 'Artilheiros e Fair Play', 'Quem está suspenso?', 'Como decretar W.O.?', 'Modo Quadra no Telão'];

    const quickBox = drawer.querySelector('#jipAiQuick');
    quickBox.innerHTML = quickPrompts.map((p) => `<button type="button" class="jip-ai-chip" data-q="${esc(p)}">${esc(p)}</button>`).join('');

    const msgBox = drawer.querySelector('#jipAiMessages');
    let history = loadHistory();

    function renderMessages() {
      if (!history.length) {
        msgBox.innerHTML = `
          <div class="jip-ai-msg bot">
            <div class="jip-ai-bubble">
              <p>Olá, <strong>${esc(sess.name.split(' ')[0])}</strong>! Eu sou a <strong>Poli</strong>.</p>
              <p>Pergunte qualquer dúvida sobre o <strong>Regulamento (158 artigos)</strong>, <strong>jogos ao vivo</strong>, <strong>Score &amp; turmas</strong>, <strong>suspensões</strong> ou <strong>como operar o sistema</strong>.</p>
            </div>
          </div>
        `;
        return;
      }
      msgBox.innerHTML = history.map((m) => `
        <div class="jip-ai-msg ${m.who}">
          <div class="jip-ai-bubble">
            ${m.who === 'user' ? esc(m.text) : m.html}
            ${m.actions && m.actions.length ? `<div class="jip-ai-actions">${m.actions.filter(Boolean).join('')}</div>` : ''}
            ${m.who === 'bot' ? `<div class="jip-ai-src">${m.source === 'gemini' ? ' Poli • Gemini API + Regulamento & dados ao vivo' : ' Poli • Busca instantânea local'}</div>` : ''}
          </div>
        </div>
      `).join('');
      msgBox.scrollTop = msgBox.scrollHeight;
    }

    async function handleAsk(text) {
      const q = String(text || '').trim();
      if (!q) return;
      history.push({ who: 'user', text: q });
      saveHistory(history);
      renderMessages();

      const typing = document.createElement('div');
      typing.className = 'jip-ai-msg bot';
      typing.innerHTML = '<div class="jip-ai-bubble"><em> Pesquisando no sistema e regulamento...</em></div>';
      msgBox.appendChild(typing);
      msgBox.scrollTop = msgBox.scrollHeight;

      const ans = await answerQuestion(q);
      typing.remove();
      history.push({ who: 'bot', html: ans.html, actions: ans.actions || [], source: ans.source || 'local' });
      saveHistory(history);
      renderMessages();
    }

    const toggleDrawer = (force) => {
      const open = typeof force === 'boolean' ? force : !drawer.classList.contains('open');
      drawer.classList.toggle('open', open);
      if (open) {
        ensureRegulamentoLoaded();
        updateModePill();
        renderMessages();
        setTimeout(() => drawer.querySelector('#jipAiInput').focus(), 100);
      }
    };

    fab.addEventListener('click', () => toggleDrawer());
    drawer.querySelector('#jipAiClose').addEventListener('click', () => toggleDrawer(false));
    drawer.querySelector('#jipAiClear').addEventListener('click', () => {
      history = [];
      saveHistory(history);
      renderMessages();
    });

    quickBox.querySelectorAll('[data-q]').forEach((btn) => {
      btn.addEventListener('click', () => handleAsk(btn.getAttribute('data-q')));
    });

    drawer.querySelector('#jipAiForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = drawer.querySelector('#jipAiInput');
      const val = inp.value.trim();
      if (!val) return;
      inp.value = '';
      handleAsk(val);
    });

    window.addEventListener('keydown', (e) => {
      if (e.altKey && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        toggleDrawer();
      } else if (e.key === 'Escape' && drawer.classList.contains('open')) {
        toggleDrawer(false);
      }
    });

    updateModePill();
    refreshServerAiStatus();
  }

  window.JIPAssistant = {
    mount: mountWidget,
    ask: answerQuestion,
    getGeminiConfig,
    saveGeminiConfig,
    refreshServerAiStatus,
    getServerAiStatus: () => ({ ...serverAiStatus }),
    testGeminiConnection: async (apiKey, model) => {
      const txt = await askGeminiApi('Apresente-se em 1 frase curta como Poli, confirmando que a conexão com o Sistema JIP 2027 está ativa.', { apiKey, model });
      return txt;
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountWidget);
  } else {
    mountWidget();
  }
})(window);

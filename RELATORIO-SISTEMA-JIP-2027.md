# RELATÓRIO TÉCNICO E OPERACIONAL COMPLETO — SISTEMA JIP 2027

**Instituição:** Colégio Poliedro — Ensino Fundamental Anos Finais (6º ao 9º Ano)  
**Evento:** Jogos Internos Poliedro — JIP 2027 (14 a 17 de setembro de 2027)  
**Formato:** Progressive Web App (PWA) • Mobile/Touch-First • Offline-First • Tempo Real  
**Diretório do Projeto:** `jip-2027/`  

---

## 1. SUMÁRIO EXECUTIVO

O **Sistema JIP 2027** é uma aplicação web progressiva (PWA) construída sob medida para a gestão esportiva, logística de arenas e arbitragem em tempo real dos Jogos Internos do Colégio Poliedro. O sistema foi projetado para **uso exclusivo da equipe interna** (Comissão Organizadora, Professores, Mesários da Sala de Vidro e Equipe de Arbitragem), sem cadastro público ou acesso aberto a estudantes.

### Indicadores Estruturais do Torneio Suportados Nativamente
- **19 Turmas Oficiais:** 6º A, 6º B, 6º C, 6º D (4 turmas) • 7º A–E (5 turmas) • 8º A–E (5 turmas) • 9º A–E (5 turmas).
- **14 Modalidades Ativas + Ação Social:**
  - *Coletivas (5):* Basquetebol, Futebol Society, Handebol, Voleibol e Queimada.
  - *Individuais e E-sports (6):* Xadrez, Tênis de Mesa, Cubo Mágico, Quizz, FIFA (FC) e Just Dance.
  - *Culturais (3):* Canto, Dança e Instrumento.
  - *Social (1):* Gincana Solidária (Arrecadação de Arroz, Feijão e Macarrão em kg).
- **16 Competições de Premiação e Chaveamento (Art. 158º):** As 5 coletivas, Xadrez Individual, Xadrez Equipe, Tênis de Mesa Masc, Tênis de Mesa Fem, Cubo Mágico, Quizz, FIFA, Just Dance, Canto, Dança e Instrumento.
- **4 Espaços / Arenas Mapeados:** `Quadra Externa 1`, `Quadra Externa 2`, `Campo` e `Ginásio Superior`.
- **Carga Inicial Oficial (`js/seed.js`):** 380 atletas (10 meninas e 10 meninos por turma), grade semanal de 14 a 17/Set (08:00 às 15:00), confrontos finalizados com súmulas completas, 1 partida ao vivo pronta para demonstração no Telão e registros iniciais da Gincana Solidária.

---

## 2. ARQUITETURA TÉCNICA E MAPA DE ARQUIVOS

A solução adota arquitetura **HTML5 / CSS3 / JavaScript ES6+ modular puro**, com **zero dependências externas obrigatórias** (não requer compilação nem `npm install` para rodar), garantindo estabilidade máxima em ambiente escolar e manutenção simplificada.

### 2.1 Camada PWA, Servidores e Inicialização
| Arquivo | Responsabilidade |
| :--- | :--- |
| `manifest.json` | Manifesto PWA (`display: standalone`, tema `#0B2545`, ícone SVG adaptativo) para instalação em tablets, celulares e computadores das arenas. |
| `sw.js` | Service Worker Offline-First (`jip-2027-v1.1.1`) que faz precache de todas as 10 telas, estilos e scripts, usando estratégia *Cache-First* com atualização em segundo plano para ativos estáticos e *Network-First* com fallback seguro para `/api/*`. |
| `server.js` | Servidor Node.js zero dependências: serve arquivos estáticos, persiste o estado em `data/jip2027-cloud-state.json`, expõe REST (`/api/health`, `/api/state`, `/api/sync`, `/api/stream` SSE) e implementa **WebSocket RFC 6455 nativo** para espelhamento instantâneo em rede Wi-Fi. |
| `server.ps1` | Servidor HTTP nativo em Windows PowerShell (zero dependências): fallback automático quando Node.js não está instalado na máquina, mantendo os endpoints `/api/health`, `/api/state` e `/api/sync`. |
| `iniciar.bat` | Script executável Windows: detecta automaticamente `node` (inicia `server.js`) ou usa `server.ps1`, abrindo o navegador em `http://localhost:8086/index.html`. |
| `assets/icon.svg` | Emblema geométrico oficial do JIP 2027 usado no favicon, barra superior, telas de acesso e ícone PWA. |
| `assets/styles.css` | Design System institucional Poliedro (Navy `#0B2545`, Cyan `#00A8E8`, Gold `#F59E0B`), controles Touch-First (`>= 42px`), tabelas compactas sem rolagem horizontal (`.table-compact`, `.admin-split`), temas de arena do Telão e folha de impressão `@media print` A4. |

### 2.2 Núcleo de Lógica, Persistência e Segurança (`js/`)
| Módulo | Responsabilidade |
| :--- | :--- |
| `js/db.js` | Motor **Offline-First** baseado em **IndexedDB (`jip2027_db`)** com stores `app_state` e `sync_queue`, espelho de redundância em `localStorage`, sincronização automática ao recuperar conexão (`window.online`), cliente WebSocket e `BroadcastChannel('jip2027_realtime')`. |
| `js/auth.js` | Autenticação institucional, matriz **RBAC de 3 níveis + 8 categorias granulares de acesso**, guarda de rota por tela, modal de troca de perfil, topbar responsiva com indicador de sincronização, notificações toast e exportação de arquivos. |
| `js/rules.js` | Motor completo do Regulamento Geral do JIP: validações pré-jogo, cálculo de suspensões, classificação de fase de grupos (geral e Voleibol), ranking da Gincana Solidária, classificação geral das 19 turmas e formatação de cronômetro. |
| `js/seed.js` | Gerador determinístico da base oficial inicial (19 turmas, 380 atletas, partidas, súmulas de exemplo, assinaturas SVG de demonstração, pódios, Gincana e contas RBAC iniciais). |
| `js/audio.js` | Sintetizador nativo via **Web Audio API** (sem arquivos MP3/WAV externos): gera fanfarra de gol/cesta +3, toque de ponto, apito de arbitragem, alertas diferenciados de Cartão Amarelo, Vermelho, Azul (2 min) e sirene de fim de período. |

### 2.3 Controladores das 10 Telas (`*.html` + `js/pages/*.js`)
Cada tela operacional possui seu documento HTML dedicado e seu controlador modular independente em `js/pages/`:
`index`, `times`, `calendario`, `chaveamento`, `classificacao`, `sumulas`, `painel`, `inscricoes`, `admin` e `telao`.

---

## 3. RESILIÊNCIA OFFLINE-FIRST E TEMPO REAL

1. **Armazenamento Local Primário (IndexedDB):** Toda operação (chamada, ponto, cartão, assinatura, remanejamento de calendário, importação JSON ou pesagem da Gincana) é gravada imediatamente no IndexedDB do dispositivo, funcionando mesmo em quadras sem sinal Wi-Fi.
2. **Fila de Sincronização (`sync_queue`):** Caso o dispositivo perca rede durante um jogo, as alterações entram em fila local e são reenviadas automaticamente via `POST /api/sync` assim que a conectividade retornar.
3. **Espelhamento em Tempo Real (Painel do Árbitro → Modo Telão):**
   - **Entre abas no mesmo computador:** `BroadcastChannel('jip2027_realtime')` com latência instantânea (<10 ms), mesmo sem servidor.
   - **Entre dispositivos na rede Wi-Fi (com `server.js`):** WebSocket RFC 6455 nativo transmitindo placar, cronômetro, períodos, cronômetro de 2 min do Cartão Azul e pop-ups sonoros.
   - **Fallback HTTP (com `server.ps1`):** Polling otimizado em `/api/state` a cada 1,8 s.
4. **Indicador Visual de Conexão:** Todas as telas exibem na barra superior o selo de status (`Online • Tempo Real WS`, `Online • Sync Local`, `Offline-First (Local)` ou `Offline (IndexedDB Local)`).

---

## 4. MATRIZ DE PERMISSÕES E ACESSO (RBAC GRANULAR)

O sistema impede acesso anônimo nas telas operacionais (exceto o Modo Telão `telao.html`, projetado para abertura direta em projetores de arena) e conta com **3 perfis base predefinidos** combinados com **8 categorias selecionáveis de acesso** no painel administrativo.

### 4.1 Perfis Predefinidos (Credenciais Iniciais)
| Perfil Base | E-mail Padrão | Senha Padrão | Categorias Habilitadas por Padrão |
| :--- | :--- | :--- | :--- |
| **Administrador Master** | `master@poliedro.com` | `jip2027` | Todas as **8/8 categorias** (controle irrestrito + auditoria + backup/reset + retificação). |
| **Coordenador / Mesário** | `coord@poliedro.com` | `mesa2027` | **7/8 categorias** (tudo exceto Administração Master/Backups/Exclusões destrutivas). |
| **Árbitro / Anotador** | `arbitro@poliedro.com` | `quadra2027` | **2/8 categorias** (Hub/Súmulas/Telão + Painel do Árbitro em quadra). |

### 4.2 As 8 Categorias Predefinidas de Acesso (Edição em 1 Clique)
No menu **🔐 Contas RBAC** em `admin.html`, o Administrador Master pode criar ou editar qualquer operador escolhendo um perfil base (que marca as categorias automaticamente) ou marcando/desmarcando diretamente qualquer categoria:

| # | Categoria | Permissões Técnicas Concedidas | Escopo Operacional |
| :---: | :--- | :--- | :--- |
| 1 | 🏠 **Início, Súmulas & Telão** | `view_hub`, `view_sumulas`, `view_telao` | Acesso ao Hub, consulta/impressão A4 de súmulas e Modo Telão. |
| 2 | 👥 **Times & Elencos** | `view_times`, `edit_times` | Consultar, filtrar, editar alunos e recarregar elencos oficiais. |
| 3 | 🗓️ **Calendário & Quadras** | `view_calendario`, `schedule_drag` | Visualizar grade semanal e arrastar/soltar jogos entre horários e arenas. |
| 4 | 🏆 **Chaveamento & Placares** | `view_chaveamento`, `edit_brackets` | Gerar jogos de grupo, atualizar cruzamento olímpico e lançar placar rápido. |
| 5 | 🥇 **Classificação & Gincana** | `view_classificacao`, `edit_gincana`, `export_boletim` | Consultar ranking, lançar pesagens da Gincana, pódios e exportar Boletim P+. |
| 6 | ⏱️ **Painel do Árbitro (Quadra)** | `view_painel`, `referee_assigned`, `referee_all` | Operar súmula digital, checklist pré-jogo, cronômetro, cartões e assinaturas. |
| 7 | 📥 **Inscrições & Central JSON** | `view_inscricoes`, `manage_json` | Cadastrar alunos manualmente e importar/exportar JSON (Merge/Replace). |
| 8 | 🛡️ **Admin Master & Auditoria** | `view_admin`, `manage_backup`, `delete_records`, `rectify_sumula` | Acessar `admin.html`, backup/restore, reset, exclusões, retificação e contas RBAC. |

### 4.3 Salvaguardas de Segurança
- **Efeito imediato:** `getSession()` e `can()` consultam o registro vivo do operador na base, aplicando alterações de permissões na hora.
- **Proteção contra lockout:** O sistema bloqueia a exclusão ou remoção da categoria *Admin Master* da única conta administradora ativa.
- **Trilha de Auditoria (`auditLogs`):** Registra logins, criações/edições/exclusões de atletas, remanejamentos de calendário, placares, encerramentos, retificações de súmula, backups, resets, suspensões e alterações RBAC com data/hora, operador, perfil e detalhes.

---

## 5. MOTOR DO REGULAMENTO OFICIAL (`js/rules.js`)

Todas as regras críticas do Regulamento Geral do JIP estão codificadas no sistema:

- **Bloqueio de Inscrição Irregular (Art. 8º e 32º):** No checklist pré-jogo, alunos não inscritos na modalidade em disputa aparecem sinalizados em vermelho e bloqueados para marcação.
- **Troca Obrigatória na Metade do Tempo (Art. 11º):** Nas modalidades coletivas, o cronômetro dispara automaticamente apito sonoro e alerta visual ao atingir 50% do tempo regulamentar para lembrar a substituição obrigatória dos reservas.
- **Quórum Mínimo e W.O. (Art. 12º e 20º):** Validação automática de presença mínima por esporte (Basquetebol: 4 • Futebol Society: 5 • Voleibol: 5 • Handebol: 6 • Queimada: 8). Suporte a decreto formal de W.O. com penalização de **-3 pontos**.
- **Regra Específica da Queimada (Art. 138º):** Validação simultânea obrigatória de **no mínimo 4 meninos e 4 meninas** presentes por equipe antes de liberar o início do jogo.
- **Cruzamento Olímpico Entre Séries (Art. 13º):** Fase de grupos dentro da mesma série (6º contra 6º, 7º contra 7º, 8º contra 8º, 9º contra 9º) com avanço automático dos 2 primeiros colocados para Semifinais cruzadas (`1º do 6º × 2º do 7º` e `1º do 7º × 2º do 6º`; mesmo formato para `8º × 9º`), Grande Final (Ouro) e Disputa de Bronze.
- **Pontuação de Grupos e Desempate (Art. 17º e 45º):**
  - *Regra Geral:* Vitória `+3`, Empate `+1`, Derrota `0`, W.O. `-3`.
  - *Voleibol (Art. 45º):* Vitória 2×0 `+3`, Vitória 2×1 `+2`, Derrota 1×2 `+1`, Derrota 0×2 `0`, W.O. `-3`.
  - *Critérios de Desempate Automáticos:* Pontos → Vitórias → Saldo de Gols/Sets → Gols/Sets Pró → Menos Vermelhos → Menos Amarelos.
  - *Bloqueio de Empate:* Basquetebol, Voleibol, Queimada e fases eliminatórias impedem encerramento empatado.
- **Suspensões Disciplinares (Art. 58º, 71º–73º, 84º):**
  - **2 Cartões Amarelos** ou **1 Cartão Vermelho** em partidas finalizadas geram suspensão automática e bloqueiam o atleta no checklist pré-jogo seguinte.
  - **Cartão Azul no Handebol (Art. 73º):** Dispara automaticamente cronômetro regressivo de **2:00 minutos** (jogador a menos com retorno liberado ao zerar, avisado por apito e toast).
- **Classificação Geral e Gincana Solidária (Art. 21º, 22º, 157º e 158º):**
  - Medalha de Ouro = **5 pts**, Prata = **3 pts**, Bronze = **2 pts**, 4º Lugar = **1 pt**.
  - Gincana Solidária (kg de Arroz + Feijão + Macarrão): 1º = **+5 pts**, 2º = **+3 pts**, 3º = **+2 pts**, 4º = **+1 pt**.
  - Equilíbrio proporcional de inscrições: até **+3,0 pts** por turma.

---

## 6. DETALHAMENTO COMPLETO — TELA POR TELA (10 TELAS)

### Tela 1: Página Inicial / Hub de Acesso (`index.html` + `js/pages/index.js`)
**Objetivo:** Painel institucional de comando com visão instantânea do evento e atalhos rápidos protegidos por RBAC.
- **Estatísticas Rápidas (4 KPIs dinâmicos):**
  1. Turmas participantes (`19 Turmas` + contador real de atletas cadastrados).
  2. Modalidades ativas (`14 Modalidades` detalhando coletivas, individuais/e-sports, culturais e Gincana).
  3. Período oficial (`14 a 17 de Setembro`, 08:00–15:00, 4 arenas).
  4. Status das partidas em tempo real (quantas **Ao Vivo**, finalizadas e programadas).
- **Grid de Acesso Rápido (9 cartões):** Atalhos diretos para Painel do Árbitro, Modo Telão, Times, Calendário, Chaveamento, Classificação, Súmulas, Inscrições e Área Admin — com destaque visual para os módulos de operação de quadra/arena e sinalização de cadeado (`🔒 Restrito`) caso o perfil atual não possua acesso.
- **Feed de Partidas do Evento:**
  - Filtros por **Dia** (`14/Set` a `17/Set`) e **Status** (`Ao Vivo`, `Agendadas`, `Finalizadas`).
  - Ordenação inteligente priorizando jogos ao vivo no topo.
  - Botões de ação rápida por card: **⏱️ Arbitrar Jogo** (abre `painel.html?match=...`), **📺 Telão** (para jogos ao vivo) ou **📄 Ver Súmula** (para jogos encerrados).

### Tela 2: Central de Times & Alunos (`times.html` + `js/pages/times.js`)
**Objetivo:** Consulta unificada e manutenção dos elencos das 19 turmas.
- **Filtros Simultâneos:** Busca textual (nome, apelido nas costas, número ou turma), seletor de **Turma** (`6º A` até `9º E`), **Gênero** (`Feminino` / `Masculino`) e **Modalidade** (todas as 14).
- **Tabela de Elencos:** Exibe Nº da camisa, Nome Completo, Nome nas Costas, Turma, Gênero, **chips coloridos das modalidades inscritas** e badge de **situação disciplinar** (`✓ Regular`, `🟨 Amarelo` ou `⛔ Suspenso`).
- **Ações de Gestão:**
  - **✏️ Editar:** Modal rápido para alterar nome, costas, número, turma, gênero e checkboxes das 14 modalidades.
  - **🗑️ Excluir:** Disponível apenas para quem possui permissão `delete_records` (Master), com confirmação e registro em auditoria.
  - **↻ Recarregar Elencos Oficiais:** Restaura/mescla a carga oficial de 380 atletas preservando cadastros extras.

### Tela 3: Calendário Semanal (`calendario.html` + `js/pages/calendario.js`)
**Objetivo:** Gestão da grade horária semanal e distribuição de jogos pelas 4 arenas.
- **Filtros de Espaço e Esporte:** Filtra por Arena (`Quadra Externa 1`, `Quadra Externa 2`, `Campo`, `Ginásio Superior`), Modalidade e Status.
- **Grade Matricial (08:00 às 15:00 • Segunda a Sexta):** Cabeçalhos com datas oficiais (`Seg 13/Set` Preparação + `Ter 14/Set` a `Sex 17/Set`).
- **Cards de Confronto:** Exibem equipes, modalidade, arena, fase e status colorido (ao vivo em vermelho, finalizada em verde, agendada em azul).
- **Remanejamento Arrastar e Soltar (Drag & Drop):** Coordenadores e Masters podem arrastar qualquer card de confronto diretamente para outro dia/horário da grade; a alteração é salva no IndexedDB, sincronizada e registrada em auditoria.
- **Modal de Agendamento / Edição (`+ Agendar Confronto` ou clique no card):** Permite criar novos jogos, editar equipes, fase, dia, horário, arena, árbitro designado e saltar diretamente para o Painel do Árbitro.

### Tela 4: Chaveamento Automático (`chaveamento.html` + `js/pages/chaveamento.js`)
**Objetivo:** Motor das 16 competições oficiais, tabelas de grupos e fases eliminatórias (Art. 13º).
- **Seletor das 16 Competições + Seletor de Série (`6º Ano`, `7º Ano`, `8º Ano`, `9º Ano`):** Exibe banner contextual explicando o cruzamento olímpico aplicável (`6º/7º` ou `8º/9º`) e a pontuação vigente (Art. 17º ou Art. 45º).
- **Fase de Grupos (Pontos Corridos):**
  - Tabela automática com `Pos`, `Turma`, `PTS`, `J`, `V`, `E`, `D`, `W.O.`, `GP/SP`, `GC/SC`, `Saldo` e selo `✓ Classificado SF` para o G2.
  - Botão **⚙️ Gerar Jogos da Série:** Gera automaticamente todos os confrontos em turno único (todos contra todos) para a competição e série escolhidas sem duplicar jogos existentes.
- **Cruzamento Olímpico, Semifinais, Final e Bronze:**
  - Avanço automático dos 2 melhores de cada série para **SF1** (`1º Série A × 2º Série B`) e **SF2** (`1º Série B × 2º Série A`).
  - Avanço automático dos vencedores para a **🥇 Grande Final (Ouro/Prata)** e dos perdedores para a **🥉 Disputa de Bronze (3º/4º)**.
  - Botão **⚡ Atualizar Cruzamento Olímpico** para forçar sincronização das chaves a qualquer momento.
- **Modal de Registro Rápido de Placar:** Permite lançar placar ou decretar W.O. diretamente da chave, recalculando imediatamente tabelas, classificações e cruzamentos.

### Tela 5: Classificação Geral (`classificacao.html` + `js/pages/classificacao.js`)
**Objetivo:** Quadro dinâmico de pontuação geral, quadro de medalhas e integração social.
- **KPIs de Liderança:** Líder Geral 6º/7º Ano, Líder Geral 8º/9º Ano, Total arrecadado na Gincana Solidária (em kg + líder) e quantidade de pódios computados.
- **Tabela de Pontuação Geral das 19 Turmas:**
  - Filtro por categoria (`Todas as 19`, `6º/7º Ano` ou `8º/9º Ano`).
  - Colunas: Posição (com ícones 🥇🥈🥉), Turma, Categoria, Jogos, Vitórias, Ouros (5), Pratas (3), Bronzes (2), 4º Lugares (1), Pontos + kg da Gincana, Bônus de Inscrições e **Total PTS**.
- **Módulo Gincana Solidária (Art. 157º):**
  - Campos editáveis de pesagem em kg para **Arroz**, **Feijão** e **Macarrão** para cada uma das 19 turmas.
  - Botão **💾 Salvar Pesagens & Recalcular Ranking** converte automaticamente o ranking de kg em `+5`, `+3`, `+2` e `+1` pontos somados à Classificação Geral.
- **Modal Lançar Pódio Individual/Cultural (`🏅`):** Permite registrar 1º, 2º, 3º e 4º colocados das competições individuais, e-sports e culturais (Xadrez, Cubo Mágico, Tênis de Mesa, Quizz, FIFA, Just Dance, Canto, Dança e Instrumento).
- **Exportação de Boletim P+ / Mural (`📢`):** Gera e baixa arquivo `.txt` formatado pronto para publicação no aplicativo P+ e impressão em murais escolares.

### Tela 6: Súmulas Oficiais (`sumulas.html` + `js/pages/sumulas.js`)
**Objetivo:** Arquivo histórico oficial de partidas com visualização completa e impressão formal A4.
- **Indicadores de Desempenho (KPIs):** Total de Súmulas, Jogos Finalizados, Modalidade Mais Disputada e Último Confronto Encerrado.
- **Filtros Avançados:** Busca textual (incluindo nomes de atletas escalados e autores de lances), Esporte, Gênero, Fase e Local/Arena.
- **Visualizador Completo em 7 Abas (Modal):**
  1. **Resumo:** Placar em destaque, vencedor oficial, status, data/hora de encerramento e metadados.
  2. **Elencos:** Relação lado a lado dos atletas escalados pelas duas turmas com pontuação/gols individuais.
  3. **Acontecimentos:** Linha do tempo cronológica com minuto, período, turma, atleta, tipo de evento e observação.
  4. **Cartões e Penalidades:** Relatório disciplinar dedicado listando cartões amarelos, vermelhos e azuis (2 min).
  5. **Placar por Período:** Parciais detalhados por tempo, quarto ou set + placar consolidado.
  6. **Arbitragem:** Identificação do árbitro principal, mesário e visualização das assinaturas digitais dos dois capitães.
  7. **Observações:** Relatório de normalidade da partida e histórico de retificações auditadas.
- **Impressão A4 em Folha Única (`🖨️ Imprimir Folha A4 Oficial`):** Renderiza layout institucional dedicado (`#a4PrintSheet` com `@page A4 portrait`) contendo cabeçalho Poliedro, placar, elencos, cartões, observações e bloco de assinaturas dos capitães e árbitro.
- **Retificação Master (`🛠️ Retificar Súmula`):** Disponível exclusivamente para permissão `rectify_sumula`, exige justificativa obrigatória e grava o histórico antes/depois na súmula e nos logs de auditoria.

### Tela 7: Painel do Árbitro / Súmula Digital (`painel.html` + `js/pages/painel.js`)
**Objetivo:** Coração operacional Touch-First para condução de partidas em quadra via celular ou tablet.
- **Seletor de Partidas:** Filtros por Arena e Modalidade + seletor priorizando jogos ao vivo e agendados, com botão **📡 Espelhar no Telão** e link direto para abrir o Telão daquela partida.
- **Etapa 1 — Checklist Pré-Jogo de Autenticação:**
  - Chamada nominal das duas equipes com botões táteis (`Marcar` / `✓ Presente`) e atalho `✓ Marcar Regulares`.
  - **Bloqueio automático** de atletas suspensos (por cartões ou suspensão manual) e de alunos não inscritos na modalidade (Art. 8º).
  - Validação ao vivo do quórum mínimo (Art. 12º) e da regra **Queimada (mínimo 4 meninos e 4 meninas)**.
  - Botão **✓ Validar Chamada & Iniciar Jogo** ativa a partida `ao_vivo`, toca apito e transmite ao Telão.
- **Etapa 2 — Placar Dinâmico e Cronômetro de Alta Precisão:**
  - Relógio digital de alto contraste com controles: `▶ Iniciar / ⏸ Pausar`, `+1 Min Acréscimo`, `⏭ Próximo Período/Set` e `📯 Apito`.
  - Alerta automático sonoro e visual na metade do tempo (troca obrigatória Art. 11º) e sirene ao zerar o tempo.
  - Botões de pontuação adaptados à modalidade: `+1 LL / +2 PTS / +3 PTS` (Basquetebol), `+1 GOL` (Futebol Society / Handebol / FIFA), `+1 PONTO` + `Fechar Set` (Voleibol), `+1 QUEIMADO` (Queimada) e `-1` para correção.
  - Seletor rápido de autor do ponto/gol por equipe, linha do tempo recente e botões de decreto de **W.O.**
- **Etapa 3 — Módulo Disciplinar em Quadra:**
  - Seleção de equipe, atleta e motivo + botões táteis grandes: **🟨 Cartão Amarelo**, **🟥 Cartão Vermelho** e (no Handebol) **🟦 Cartão Azul (2:00 min)**.
  - O Cartão Azul dispara automaticamente banner regressivo de `02:00` no Painel e no Telão, com aviso ao término da exclusão.
- **Etapa 4 — Encerramento e Assinatura Digital:**
  - Campo de relatório/observações da arbitragem.
  - Dois pads de assinatura **Canvas HTML5** (`pointerdown`/`pointermove` compatível com dedo, caneta e mouse) para os capitães das Equipes A e B, com botão `Limpar`.
  - Botão **🔒 Encerrar Partida & Salvar Súmula** valida ausência de empate indevido, salva assinaturas em imagem PNG base64, atualiza o arquivo de súmulas, dispara `FIM DE JOGO!` no Telão e registra auditoria.

### Tela 8: Inscrições & Central JSON (`inscricoes.html` + `js/pages/inscricoes.js`)
**Objetivo:** Back-office para gestão de alunos e importação/exportação em lote via JSON.
- **Painel de Métricas:** Total de Alunos, Turmas Ativas (`X / 19`), Modalidades Oficiais (`14` + total de inscrições) e Média de modalidades por estudante.
- **Cadastro Manual de Alunos:** Formulário com Nome Completo, Costas, Nº Camisa, Turma (`6º A`–`9º E`), Gênero e checkboxes multi-seleção para todas as 14 modalidades.
- **Importação / Exportação JSON:**
  - Upload de arquivo `.json` ou colagem direta no editor de texto.
  - Botão **📋 Exemplo JSON** para modelo instantâneo de estrutura.
  - Seletor de modo: **Merge** (mescla/atualiza preservando base existente) ou **Replace** (substitui integralmente a lista de atletas, com confirmação).
  - Botão **⬇️ Exportar Alunos JSON** para extração rápida da base atual.

### Tela 9: Área Administrativa & Segurança (`admin.html` + `js/pages/admin.js`)
**Objetivo:** Manutenção de dados críticos, segurança RBAC e auditoria geral (exclusivo categoria *Admin Master*). Layout otimizado com tabelas compactas (`.table-compact` e `.admin-split`) sem rolagem horizontal.
- **Backups e Restauração:**
  - **⬇️ Baixar Backup Completo:** Gera JSON integral (atletas, partidas, súmulas, Gincana, pódios, suspensões, usuários e logs).
  - **♻️ Restaurar Arquivo:** Valida e restaura backup completo via upload de arquivo JSON.
- **Reset de Resultados (`🧹 Zerar Placares e Súmulas`):** Redefine placares, eventos, súmulas, pódios e suspensões para iniciar o campeonato zerado, **mantendo intactas as 19 turmas e todos os atletas**.
- **⛔ Controle de Suspensões:** Lista unificada de suspensões automáticas (por cartões em súmula) e manuais da Comissão, com botões `+ Suspender` (busca por aluno + motivo) e `Revogar`.
- **🔐 Contas RBAC (Comissão & Arbitragem):**
  - Tabela compacta (`Operador / E-mail`, `Perfil / Acessos`, `Ações`) sem rolagem horizontal.
  - Botões **`+ Novo Operador`** e **`✏️ Acessos`** abrem o modal visual com **3 perfis predefinidos** em 1 clique + **8 categorias de acesso** por checkboxes, contador de categorias (`Padrão` / `Personalizado`), edição de nome/e-mail/senha e proteção contra remoção do último Master.
- **Intervenção Gerencial & Auditoria de Partidas:** Filtros por texto e status + ações de **🔓 Reabrir Súmula**, **👤 Alterar Árbitro** e **🗑️ Excluir Partida**.
- **📜 Trilha de Logs de Auditoria:** Tabela cronológica com data/hora, operador, perfil RBAC, código da ação e descrição detalhada.

### Tela 10: Modo Telão (`telao.html` + `js/pages/telao.js`)
**Objetivo:** Exibição limpa em tela cheia para projetores, TVs e painéis LED nas arenas esportivas.
- **Espelhamento em Tempo Real:** Recebe atualizações instantâneas do Painel do Árbitro (WebSocket / BroadcastChannel / HTTP Sync) ou permite travar manualmente em uma partida específica pelo seletor discreto no topo.
- **Temas Dinâmicos por Esporte / Arena:** Altera automaticamente paleta de fundo e identidade visual conforme o esporte e local (`Basquetebol`, `Futsal`, `Campo`, `Handebol`, `Voleibol` e `Queimada`).
- **Placar Monumental e Cronômetro:** Tipografia responsiva (`clamp`) otimizada para leitura à distância, além de barra regressiva destacada para exclusões de 2:00 min do Cartão Azul.
- **Pop-ups Animados + Áudio Nativo:** Cartões em tela cheia com animação elástica e som via Web Audio API (`🔊 Ativar Som`) para `GOOOOL!`, `CESTA +3/+2/+1!`, `SET!`, `CARTÃO AMARELO / VERMELHO / AZUL 2:00` e `FIM DE JOGO!`.
- **Painel Estatístico Lateral:** Exibe parciais por período/set, últimos 5 lances da arena e Top 3 da Classificação Geral em tempo real.
- **Barra de Notícias Ao Vivo (Ticker):** Letreiro rolante contínuo no rodapé com líder geral, total arrecadado em kg na Gincana Solidária e placares recentes encerrados.
- **Botão `⛶ Tela Cheia`:** Aciona Fullscreen API do navegador com um clique.

---

## 7. FLUXOS OPERACIONAIS PONTA A PONTA

1. **Preparação Pré-Evento (Coordenador / Master):**
   - Conferir ou importar alunos em `inscricoes.html` (JSON Merge/Replace ou cadastro manual) → conferir elencos em `times.html` → gerar chaves de grupos em `chaveamento.html` → ajustar horários e quadras arrastando cards em `calendario.html` → cadastrar árbitros e definir categorias de acesso em `admin.html`.
2. **Operação em Quadra + Arena (Árbitro + Telão):**
   - Abrir `telao.html` no projetor (clicar em `🔊 Ativar Som` e `⛶ Tela Cheia`) → no tablet/celular, abrir `painel.html`, escolher a partida e realizar o **Checklist Pré-Jogo** → operar cronômetro, placar e cartões (espelhados em tempo real no Telão) → colher as duas **assinaturas digitais no Canvas** e clicar em **Encerrar Partida**.
3. **Atualização Automática de Resultados e Divulgação (Sala de Vidro):**
   - Ao finalizar a súmula, o jogo fica disponível para impressão A4 em `sumulas.html`, atualiza automaticamente a tabela de grupos e o cruzamento olímpico em `chaveamento.html` e alimenta medalhas/vitórias em `classificacao.html` → lançar pesagens diárias da Gincana Solidária e exportar o **Boletim P+ / Mural**.
4. **Governança e Contingência (Administrador Master):**
   - Realizar **Backup Completo JSON** ao final de cada dia do evento em `admin.html` → em caso de erro humano pós-fechamento, usar **Retificar Súmula** em `sumulas.html` (com justificativa auditada) ou **Reabrir** em `admin.html`.

---

## 8. IMPLANTAÇÃO E OPERAÇÃO NA ESCOLA

- **Execução Local Imediata (Windows):** Duplo clique em `iniciar.bat` → acessa `http://localhost:8086/index.html`.
- **Operação Multi-Dispositivo na Rede Wi-Fi (Recomendado para os dias 14–17/Set):** Instalar Node.js no computador da Sala de Vidro e executar `iniciar.bat` (que inicia `server.js` na porta `8086` com WebSocket ativo e exibe no console o IP local da rede Wi-Fi para conectar todos os celulares dos árbitros e projetores dos telões).
- **Operação Sem Internet / Sem Wi-Fi:** Uma vez carregado no navegador do tablet, o Service Worker (`sw.js`) e o IndexedDB (`jip2027_db`) permitem arbitrar partidas inteiras 100% offline, sincronizando assim que o aparelho voltar à rede da Sala de Vidro.

# Sistema JIP 2027 — Colégio Poliedro (PWA Offline-First)

Progressive Web App (PWA) de gestão operacional, logística de quadras, chaveamento automático e arbitragem em tempo real para os **Jogos Internos Poliedro (JIP 2027 — Ensino Fundamental Anos Finais, 6º ao 9º Ano)**.

---

## Como Iniciar o Sistema

1. Dê um duplo clique em **`iniciar.bat`**.
   - Se o **Node.js** estiver instalado, ele inicia automaticamente `server.js` (HTTP + WebSocket RFC 6455 em tempo real, zero dependências).
   - Caso o Node.js não esteja instalado, ele inicia automaticamente `server.ps1` (servidor nativo Windows PowerShell com sincronização `/api/sync`).
2. O navegador abrirá automaticamente em `http://localhost:8086/index.html`.
3. Para abrir o **Modo Telão** no projetor da arena: `http://localhost:8086/telao.html`.
4. Para operar em **tablets/celulares nas quadras** (na mesma rede Wi-Fi com `server.js`): `http://<IP-LOCAL>:8086/painel.html`.

---

## Matriz de Acesso RBAC (Uso Exclusivo da Equipe)

| Perfil | E-mail | Senha | Permissões |
| :--- | :--- | :--- | :--- |
| **Administrador Master** | `master@poliedro.com` | `jip2027` | Acesso total, exclusões, retificação de súmulas finalizadas, backup/restore, reset de placares, usuários e auditoria. |
| **Coordenador / Mesário** | `coord@poliedro.com` | `mesa2027` | Gestão de turmas/inscrições, calendário arrastar e soltar, chaveamento, Gincana Solidária, suspensões e boletins P+. |
| **Árbitro / Anotador** | `arbitro@poliedro.com` | `quadra2027` | Operação de quadra (Painel do Árbitro), checklist pré-jogo, cronômetro/placar, cartões e assinaturas dos capitães. |

---

## Mapa das 10 Telas

1. **`index.html`** — Hub de Acesso (KPIs: 19 turmas, 14 modalidades, 14 a 17/Set; Grid RBAC; Feed de Partidas).
2. **`times.html`** — Central de Times & Alunos (filtros Turma 6ºA–9ºE, Gênero, Modalidade, chips, edição/exclusão, carga oficial).
3. **`calendario.html`** — Calendário Semanal (grade 08:00–15:00 Seg–Sex, filtros de arena/esporte, remanejamento Drag & Drop).
4. **`chaveamento.html`** — Chaveamento Automático (16 competições, Art. 13º, Fase de Grupos pontos corridos, Cruzamento Olímpico 6º/7º e 8º/9º, Ouro/Bronze, modal rápido).
5. **`classificacao.html`** — Classificação Geral (Ouro=5, Prata=3, Bronze=2, 4º=1 + Gincana Solidária de Arroz/Feijão/Macarrão + Boletim P+).
6. **`sumulas.html`** — Súmulas Oficiais (KPIs, filtros avançados, visualizador completo em 7 abas, impressão A4 folha única e retificação Master).
7. **`painel.html`** — Painel do Árbitro Touch-First (checklist com bloqueio de suspensos/não inscritos, validação Queimada 4M+4F, cronômetro com alerta de troca obrigatória Art. 11º, Cartão Azul 2:00 no Handebol, Canvas HTML5 de assinaturas).
8. **`inscricoes.html`** — Inscrições & Central JSON (métricas, upload/colagem JSON com Merge ou Replace, cadastro manual).
9. **`admin.html`** — Área Administrativa Master (backup/restore JSON, reset de resultados preservando atletas, suspensões, usuários RBAC, auditoria).
10. **`telao.html`** — Modo Telão Fullscreen (espelhamento tempo real WebSocket/BroadcastChannel, temas dinâmicos por esporte, pop-ups animados + Web Audio API, painel estatístico e ticker ao vivo).

/**
 * ============================================================================
 * SISTEMA JIP 2027 — REGULAMENTO GERAL E MODALIDADES (TEXTO OFICIAL COMPLETO)
 * ============================================================================
 * Fonte: Regulamento Geral do JIP 2027 — Poliedro Colégio (EFAF 6º ao 9º Ano)
 * Artigos 1º ao 158º organizados por seção e modalidade para filtro e busca offline.
 */
(function (window) {
  'use strict';

  const REGULAMENTO_SECTIONS = [
    {
      id: 'orientacoes',
      code: '1',
      title: '1. Orientações Gerais',
      shortLabel: 'Orientações Gerais',
      icon: '',
      group: 'geral',
      modalityId: null,
      articles: [
        {
          subSection: '1.1 Objetivo',
          num: 'Artigo 1º',
          text: 'O JIP (Jogos Internos do Poliedro) tem como principal objetivo promover uma integração entre alunos, professores e colaboradores do Poliedro Colégio por intermédio das atividades propostas.'
        },
        {
          subSection: '1.2 Organização, Coordenação e Realização',
          num: 'Artigo 2º',
          text: 'A organização, a coordenação e a realização dos jogos serão de responsabilidade da Comissão Organizadora do JIP, composta pelo Corpo Docente, pela Coordenação Pedagógica, pela Orientação Educacional e pelo departamento de Eventos.'
        },
        {
          subSection: '1.3 Da Participação',
          num: 'Artigo 3º',
          text: 'Para participar como jogador do JIP, é indispensável que os alunos realizem a inscrição e o pagamento, conforme as datas estabelecidas pelo Cronograma 2027, divulgado pela Comissão Organizadora. O aluno poderá participar de todas as modalidades coletivas e individuais que estiverem na ficha de inscrição preenchida em aula, desde que respeite o limite de estudantes por modalidade. O equilíbrio de participação entre os estudantes da turma é fundamental para garantir o engajamento de todos os alunos da turma e é um dos critérios de pontuação geral.'
        },
        {
          subSection: '1.4 Das Modalidades',
          num: 'Artigo 4º',
          text: 'Serão colocadas em disputa as seguintes modalidades:',
          list: [
            'Modalidades coletivas: Basquetebol, Handebol, Futebol Society, Voleibol e Queimada.',
            'Modalidades individuais e e-sports: Xadrez, Tênis de Mesa, Cubo Mágico, Quizz, FIFA e Just Dance.',
            'Modalidades culturais: Canto, Dança e Instrumento.',
            'Modalidade social: Gincana Solidária (Arrecadação de Alimentos).'
          ]
        }
      ]
    },
    {
      id: 'regras-gerais',
      code: '2',
      title: '2. Regras Gerais',
      shortLabel: 'Regras Gerais',
      icon: '',
      group: 'geral',
      modalityId: null,
      articles: [
        {
          subSection: '2.1 Objetivos',
          num: 'Artigo 5º',
          text: 'Pelo presente regulamento, fica instituído que os Jogos Internos do Poliedro (JIP) têm como finalidades:',
          orderedList: [
            'Desenvolver atividades físicas e desportivas de acordo com divisão de séries, buscando a equidade entre as faixas etárias, por meio de uma competição sadia e com fins educativos;',
            'Promover uma maior sociabilidade entre os participantes;',
            'Incentivar o respeito às regras, aos árbitros, aos educadores e aos adversários;',
            'Dar oportunidade aos participantes de aumentar suas experiências em competições esportivas e culturais.'
          ]
        },
        {
          subSection: '2.2 Comissão Organizadora',
          num: 'Artigo 6º',
          text: 'A gestão e a organização dos jogos serão de responsabilidade dos professores, juntamente com a Coordenação Pedagógica, a Orientação Educacional e o departamento de Eventos.',
          paragraphs: [
            'PARÁGRAFO ÚNICO — É de atribuição da Comissão Organizadora do JIP: organizar a tabela de jogos; fornecer súmulas de jogos; fornecer matéria e material esportivo pertinentes às modalidades em disputa; analisar fatos, ocorrências e julgar possíveis recursos que venham a ocorrer por ocasião dos jogos.'
          ]
        },
        {
          subSection: '2.3 Participação',
          num: 'Artigo 7º',
          text: 'Destinada aos alunos devidamente inscritos no JIP do Poliedro Colégio, do 6º ao 9º Ano do Ensino Fundamental Anos Finais.',
          paragraphs: [
            'PARÁGRAFO ÚNICO — A equipe que infringir o Artigo 7º será imediatamente eliminada dos jogos, estabelecendo vitória por (W.O.) para todos os jogos de todas as modalidades inscritas, independentemente da rodada em que ocorreu a eliminação, que é retroativa para jogos já realizados.'
          ]
        },
        {
          num: 'Artigo 8º',
          text: 'Só poderão estar indicados na súmula no dia do jogo os estudantes que se inscreveram antecipadamente na modalidade, sendo passíveis de punição (perda de 3 pontos ou até eliminação) as equipes que infringirem este artigo.'
        },
        {
          num: 'Artigo 9º',
          text: 'O prazo para inscrições no JIP é até 07 de junho. Para novos alunos do Colégio, matriculados no 2º semestre, o prazo de inscrição é até o dia 3 de agosto.'
        },
        {
          subSection: '2.4 Integridade Física',
          num: 'Artigo 10º',
          text: 'Os alunos inscritos devem estar em adequado estado de saúde, isentando a organização de qualquer responsabilidade.'
        },
        {
          subSection: '2.5 Critério de Formação de Grupos e Equipes dos Jogos Coletivos',
          num: 'Artigo 11º',
          text: 'As equipes femininas e masculinas serão divididas, e os jogos serão realizados com 2 (dois) tempos de 10 (dez) minutos, sendo o 1º (primeiro) tempo, preferencialmente, das meninas e o 2º (segundo) tempo, preferencialmente, dos meninos, mantendo somados os placares.',
          paragraphs: [
            'PARÁGRAFO ÚNICO — Nas modalidades coletivas, todos os jogadores inscritos em súmula deverão participar das partidas. De maneira geral, cada equipe tem 3 reservas que devem entrar na metade do tempo de jogo. Por exemplo, nas modalidades em que cada tempo tem 10 minutos de duração, quando o relógio marcar 5 minutos, o juiz deverá paralisar a partida para que seja realizada a troca obrigatória dos reservas. Outras trocas podem ocorrer em outros momentos dos jogos, desde que respeitem o fato de que todos os atletas inscritos em súmula devem jogar.'
          ]
        },
        {
          num: 'Artigo 12º',
          text: 'Caso uma turma não compareça com alunos suficientes para formar uma equipe, poderá ser decretado W.O. e a vitória será dada ao adversário. De maneira geral, para iniciar uma partida, é necessário que haja o número de jogadores da modalidade menos um. Exemplo: no voleibol, jogam 6 jogadores; se a equipe tiver menos de 5 atletas, será decretado W.O.'
        },
        {
          subSection: '2.6 Forma de Disputa do Evento',
          num: 'Artigo 13º',
          text: 'As equipes se enfrentarão em uma disputa (todos contra todos), sendo 6º Ano contra 6º Ano e 7º Ano contra 7º Ano. As duas melhores equipes de cada grupo se classificarão para disputar os jogos de semifinal e final, na qual o 1º lugar do 6º ano enfrenta o 2º lugar do 7º ano, e vice-versa. O mesmo ocorre entre 8º e 9º Ano. A exceção é que o 9º Ano será dividido em 2 grupos de três equipes cada e os 2 melhores serão classificados para a fase final, na qual o 1º lugar do 8º ano enfrenta o 2º lugar do 9º ano, e vice-versa. O chaveamento completo será publicado oportunamente.',
          paragraphs: [
            'PARÁGRAFO ÚNICO (Período e Formato) — O campeonato JIP terá início no dia 14 de setembro (terça-feira), sendo finalizado no dia 17 de setembro (sexta-feira). O formato do chaveamento será realizado em grupos da mesma série, com posterior disputa entre séries.'
          ]
        },
        {
          num: 'Artigo 14º',
          text: 'Se as condições climáticas não permitirem a realização do evento (chuvas fortes, com vento e relâmpagos), a Comissão Organizadora reserva-se o direito de adiar ou suspender os jogos (caso não haja datas possíveis para uma nova realização do evento).'
        },
        {
          num: 'Artigo 15º',
          text: 'Na primeira fase, todos jogam contra todos. Nas fases finais, todos os jogos deverão ter um vencedor. Caso haja empate, serão aplicados os critérios de desempate que estão descritos no regulamento de cada modalidade.'
        },
        {
          num: 'Artigo 16º',
          text: 'Sistema de pontos corridos, no qual todos jogam contra todos, classificando as 2 (duas) melhores equipes de cada grupo.',
          paragraphs: [
            'PARÁGRAFO ÚNICO — Se, durante os confrontos, os competidores infringirem as regras aqui descritas, cabe à Comissão Organizadora do JIP a decisão sobre possíveis punições ou desclassificações.'
          ]
        },
        {
          num: 'Artigo 17º',
          text: 'Pontuação da fase de grupos:',
          orderedList: [
            'Vitória: + 3 pontos;',
            'Empate: + 1 ponto;',
            'Derrota: 0 (zero);',
            'W.O.: - 3 pontos (3 pontos negativos).'
          ],
          paragraphs: [
            'Observação: Há exceção no voleibol, que seguirá as regras gerais por modalidade no item "4.1. Voleibol" (Art. 45º).',
            'PARÁGRAFO ÚNICO — No voleibol e basquetebol, as partidas não têm possibilidade de empate, ou seja, em todos os confrontos deverá ser apurado um vencedor.'
          ]
        },
        {
          num: 'Artigo 18º',
          text: 'No voleibol, um set é vencido pela equipe que obtiver vantagem de dois pontos; em caso de empate ou vantagem de apenas um ponto ao final de 10 minutos, o jogo continua até que uma diferença de dois pontos seja atingida (Exemplos: 17 x 19, 18 x 20 etc.). No basquete, caso haja empate no tempo normal, será acrescida prorrogação de 2 minutos. Caso o empate persista, será realizada a disputa de lances livres alternados, cobrada por meninas e meninos também de forma alternada.'
        },
        {
          num: 'Artigo 19º',
          text: 'Os jogos de voleibol serão decididos em jogo único de melhor de 3 sets por tempo, sendo os dois primeiros de 10 minutos e o terceiro (tie break) e decisivo de 5 minutos. O primeiro set será jogado pelas meninas, o segundo set pelos meninos e o terceiro set em disputa mista (3 meninos e 3 meninas).'
        },
        {
          num: 'Artigo 20º',
          text: 'Em todas as modalidades, haverá tolerância de 5 minutos para o início dos jogos; a equipe que chegar após esse período poderá ser considerada perdedora por W.O. pela Comissão Organizadora. Haverá exceção quando a equipe estiver disputando outra modalidade coletiva e, nestes casos, a Comissão Organizadora avaliará possíveis ajustes de horários na tabela.',
          paragraphs: [
            'PARÁGRAFO ÚNICO — A Comissão Organizadora poderá adiantar ou adiar os jogos caso haja necessidade para a dinâmica do campeonato, desde que haja comunicação prévia aos capitães das equipes e desde que as mudanças aconteçam dentro dos dias em que o evento ocorre. Portanto, é fundamental que as equipes estejam no Colégio com, pelo menos, 30 minutos de antecedência ao início do jogo. Caso haja necessidade de antecipação da partida e a equipe não esteja presente neste período, poderá ser decretado W.O., sendo declarado vencedor o time que estiver presente.'
          ]
        },
        {
          subSection: '2.7 Premiação',
          num: 'Artigo 21º',
          text: 'Serão conferidas medalhas aos atletas participantes que alcançarem o 1º, 2º e 3º lugar nas categorias masculina e feminina, com medalhas de ouro, prata e bronze. Nas modalidades coletivas, o 3º lugar será definido pela média da pontuação nos critérios de classificação geral e desempate. Por exemplo, será definida pela equação de pontos obtidos dividido pelo número de pontos total que poderia ser conquistado, seguindo os demais critérios por modalidade.',
          paragraphs: [
            'PARÁGRAFO ÚNICO (Inscrições) — Todas as turmas terão uma pontuação proporcional resultante de uma distribuição igualitária de inscrição nas modalidades, sendo a pontuação máxima de 3 pontos.',
            'PARÁGRAFO ÚNICO (Classificação Final) — A classificação final do JIP será determinada pela somatória dos pontos obtidos nas modalidades (5 pontos para medalha de ouro, 3 pontos para medalha de prata, 2 pontos para medalha de bronze e 1 ponto para o 4º lugar), pelo percentual de inscrições por turma nas modalidades e pela pontuação referente à arrecadação de alimentos da gincana, que premiará as três salas com maior quantidade arrecadada.'
          ]
        },
        {
          num: 'Artigo 22º',
          text: 'As salas com melhor classificação receberão as seguintes premiações, divididas em dois grupos de 6º e 7º Anos e 8º e 9º Anos:',
          list: [
            '1º lugar: Chácara;',
            '2º lugar: Quadra, Brinquedos Infláveis e Pizza;',
            '3º lugar: Quadra e cachorro-quente.'
          ]
        },
        {
          num: 'Artigo 23º',
          text: 'A data da premiação por modalidade será na semana seguinte aos jogos, bem como a premiação geral por turma.'
        },
        {
          subSection: '2.8 Uniformes e Equipamentos Esportivos',
          num: 'Artigo 24º',
          text: 'O uniforme individual dos jogadores incluirá a camiseta do evento, a peça inferior do uniforme do Colégio, além de meias e calçados esportivos apropriados para a modalidade. Equipamentos de proteção como: cotoveleiras, joelheiras ou protetores bucais são opcionais, porém recomendados. Recomendamos, também, que os cabelos compridos estejam presos para maior segurança dos jogadores e que as unhas estejam cortadas, evitando acidentes e arranhões não-intencionais.'
        },
        {
          num: 'Artigo 25º',
          text: 'Os atletas deverão se apresentar em quadra com o uniforme do evento.'
        },
        {
          num: 'Artigo 26º',
          text: 'Não será permitido o uso de equipamentos cortantes, como anéis, correntes ou chuteiras de trava de futebol de campo e similares. Também não é permitida a prática esportiva descalço ou com chinelos, Crocs, sandálias e similares.'
        },
        {
          subSection: '2.9 Disposições Gerais',
          num: 'Artigo 27º',
          text: 'Todas as equipes deverão indicar 1 aluno e 1 aluna (representantes de turma) com a responsabilidade de tomar decisões e representá-las nas partidas e no congresso técnico. Esses alunos também poderão permanecer no banco de reservas orientando o time. Os demais colegas deverão permanecer atrás das sinalizações.',
          paragraphs: [
            'PARÁGRAFO ÚNICO — Os estudantes indicados como representantes não precisam, necessariamente, estar inscritos nas modalidades ou no JIP. Já em relação às modalidades, cada equipe pode indicar um "técnico" para ajudá-la, desde que seja da mesma turma.'
          ]
        },
        {
          num: 'Artigo 28º',
          text: 'As tabelas, os resultados e as classificações serão divulgados no P+, nos murais existentes no interior do Colégio e/ou nas redes sociais.'
        },
        {
          num: 'Artigo 29º',
          text: 'Todos os participantes serão considerados conhecedores das regras e do regulamento que regem este evento, não podendo, em hipótese alguma, alegar desconhecimento das normas aqui estabelecidas. O regulamento ficará disponível no P+ e no caderno OneNote de educação física. No caso do 9º ano, ficará também disponível no caderno OneNote de Projeto de Vida.'
        }
      ]
    },
    {
      id: 'disciplina',
      code: '3',
      title: '3. Disciplina e Comportamento durante o JIP',
      shortLabel: 'Disciplina & Conduta',
      icon: '',
      group: 'geral',
      modalityId: null,
      articles: [
        {
          num: 'Artigo 30º',
          text: 'A torcida deverá se comportar enquanto permanecer no recinto do POLIEDRO COLÉGIO, tanto na quadra poliesportiva, durante os jogos, quanto nas arquibancadas e nos demais setores do Colégio. A indisciplina e a falta de respeito às regras escolares cometidas por torcedores implicarão penalidades previstas no regulamento e os pais destes alunos serão notificados.',
          paragraphs: [
            'PARÁGRAFO ÚNICO — A Comissão Organizadora reserva para si o direito de suspender ou eliminar jogadores e equipes por atos de indisciplina cometidos antes, durante ou depois das partidas, ou enquanto torcedores.'
          ]
        },
        {
          num: 'Artigo 31º',
          text: 'Para alunos envolvidos em xingamentos, brigas ou tumultos, a punição poderá ser a exclusão do JIP, além de serem tomadas medidas disciplinares previstas no Regimento Interno do Poliedro Colégio. É importante ressaltar que, estando nas dependências da escola, as regras de convivência e respeito ao próximo devem ser seguidas.'
        },
        {
          num: 'Artigo 32º',
          text: 'Caso alguma equipe ou algum estudante cometa uma falta ética grave, por exemplo, incluir um atleta que não está inscrito no JIP ou que seja de outra escola para participar da disputa, a fim de levar vantagem, terá seu time excluído de todas as modalidades esportivas do JIP, e os alunos responsáveis pela falta ética serão responsabilizados, conforme regimento disciplinar escolar.',
          paragraphs: [
            'PARÁGRAFO ÚNICO — É considerado uma falta ética grave manipular resultados para favorecer outra equipe. Nesse caso, a equipe responsável pela falta será eliminada de todas as modalidades esportivas.'
          ]
        },
        {
          num: 'Artigo 33º',
          text: 'Não será tolerado o desrespeito por parte da torcida em nenhum momento relacionado aos jogos, seja antes, durante ou depois. Caso ocorra intolerância ou desrespeito antes, durante ou após as partidas, a equipe poderá ser responsabilizada, com as seguintes penalidades:',
          list: [
            'Advertência;',
            'Suspensão;',
            'Perda de pontos na modalidade em que aconteceu a intercorrência;',
            'Caso a pessoa que desrespeitou seja atleta, poderá ser suspensa dos próximos jogos de todas as modalidades;',
            'Exclusão do JIP.'
          ]
        },
        {
          num: 'Artigo 34º',
          text: 'Qualquer caso omisso a esse regulamento estará sujeito à análise e possível tomada de decisão da Comissão Organizadora.',
          paragraphs: [
            'PARÁGRAFO ÚNICO — Seguindo as mesmas regras de convivência do Colégio, durante o JIP, é terminantemente proibido o uso de celulares e outros dispositivos eletrônicos não cadastrados no SIA no ambiente escolar. As normas de uso de dispositivos eletrônicos são as mesmas que acontecem ao longo de todo o ano letivo. Importante ressaltar que não é recomendado trazer o iPad para o colégio nos dias de JIP, para que os alunos possam concentrar-se nos jogos e na real socialização com os amigos.'
          ]
        }
      ]
    },
    {
      id: 'Voleibol',
      code: '4.1',
      title: '4.1 Voleibol',
      shortLabel: 'Voleibol',
      icon: '',
      group: 'Coletiva',
      modalityId: 'Voleibol',
      intro: 'As regras do campeonato seguirão as normas da modalidade segundo a Confederação Brasileira de Voleibol — CBV, salvo algumas alterações para melhor adequação, conforme os artigos a seguir.',
      articles: [
        { subSection: '4.1.1 Tempo de Jogo', num: 'Artigo 35º', text: 'Os jogos serão disputados em dois sets de 10 minutos, com um terceiro set decisivo de 5 minutos (tie break misto), caso necessário.' },
        { num: 'Artigo 36º', text: 'O primeiro set é disputado pelas meninas, o segundo set pelos meninos e o terceiro set por equipes mistas, compostas por, obrigatoriamente, 3 meninos e 3 meninas.' },
        { subSection: '4.1.2 Substituições e Número de Atletas em Quadra', num: 'Artigo 37º', text: 'Cada equipe deverá dispor 6 estudantes em quadra. Para não ser penalizada com desclassificação por W.O., as equipes deverão possuir um número mínimo de 5 integrantes.' },
        { num: 'Artigo 38º', text: 'As trocas deverão seguir as regras oficiais do voleibol, portanto, são permitidas somente 6 substituições por set, que devem ocorrer sempre no final de cada rally.' },
        { num: 'Artigo 39º', text: 'No banco de reservas, podem ficar somente os atletas devidamente inscritos pela equipe na modalidade.' },
        {
          subSection: '4.1.3 Penalidades e Recursos',
          num: 'Artigo 40º',
          text: 'Progressão das penalidades:',
          orderedList: [
            'Advertência: Sem sanção — advertência por meio verbal;',
            'Penalidade 1: Sanção — cartão amarelo;',
            'Penalidade 2: Sanção — cartão vermelho;',
            'Expulsão: Sanção — cartão amarelo e vermelho juntos;',
            'Desqualificação: Sanção — cartão amarelo e vermelho separados.'
          ]
        },
        { num: 'Artigo 41º', text: 'Cartão amarelo: implicará o ganho de um (1) ponto e direito ao próximo saque para o adversário.' },
        { num: 'Artigo 42º', text: 'Cartão vermelho: Um membro da equipe que é punido com expulsão não jogará pelo resto do set e deverá permanecer sentado no banco sem quaisquer outras consequências. Caso a equipe já esteja com o número mínimo de 5 atletas e alguém seja expulso, será declarado W.O., pois não será possível continuar o jogo com apenas 4 jogadores. O jogador expulso pode retornar no set seguinte.' },
        { num: 'Artigo 43º', text: 'Cartão amarelo e vermelho juntos: O membro da equipe que é punido com essa desqualificação deve deixar a área da competição pelo resto da partida (ficando fora da área da quadra poliesportiva), sem qualquer outra consequência.' },
        { num: 'Artigo 44º', text: 'Cartão amarelo e vermelho separados: O membro da equipe que é punido com essa desqualificação deve deixar a área de controle da competição pelo resto da partida, além de cumprir mais um (1) jogo de suspensão.' },
        {
          num: 'Artigo 45º',
          text: 'A pontuação no campeonato se dá pelos critérios a seguir:',
          list: [
            'Vitória por 2x0: + 3 pontos;',
            'Vitória por 2x1: + 2 pontos;',
            'Vitória por W.O.: + 3 pontos (2x0);',
            'Derrota por 2x0: 0 ponto;',
            'Derrota por 2x1: + 1 ponto;',
            'Derrota por W.O.: - 3 pontos (0x2).'
          ],
          paragraphs: ['Serão classificados os 2 times que tiverem mais pontos na fase de grupos, e os critérios de desempate são:'],
          orderedList: [
            'Pontuação no torneio;',
            'Número de vitórias;',
            'Saldo de sets;',
            'Sets pró;',
            'Confronto direto;',
            'Menor número de cartões vermelhos;',
            'Menor número de cartões amarelos;',
            'Sorteio.'
          ]
        }
      ]
    },
    {
      id: 'Futebol Society',
      code: '4.2',
      title: '4.2 Futebol Society',
      shortLabel: 'Futebol Society',
      icon: '',
      group: 'Coletiva',
      modalityId: 'Futebol Society',
      articles: [
        { num: 'Artigo 46º', text: 'Os Jogos Internos Poliedro (JIP) adotarão algumas das regras do futebol de campo somadas ao que dispuser este regulamento.' },
        { num: 'Artigo 47º', text: 'Número de jogadores — serão 6 jogadores, sendo 1 (um) goleiro e mais 5 (cinco) na linha; nenhuma partida poderá iniciar ou ter continuidade com número inferior a 5 (cinco) jogadores em uma equipe.' },
        { num: 'Artigo 48º', text: 'O número de substituições é livre. É dever do atleta substituto informar à mesa o número do substituído. Qualquer atleta substituído poderá retornar ao jogo em nova substituição.' },
        { num: 'Artigo 49º', text: 'A equipe, tanto em campo como no banco, poderá ser completada a qualquer momento do jogo, desde que os atletas estejam devidamente inscritos nesta modalidade. Para que isso seja possível, todos deverão estar relacionados em súmula e inscritos na modalidade antecipadamente.' },
        { num: 'Artigo 50º', text: 'O uso do uniforme é obrigatório e consiste em: camiseta do evento, peça inferior do uniforme do Colégio, meias e tênis ou chuteiras apropriadas para a prática da modalidade, sendo permitida a utilização de equipamentos de proteção próprios ao esporte. Não é permitido o uso de chuteiras com travas de futebol de campo, apenas de futebol society, futsal ou tênis comum.' },
        { num: 'Artigo 51º', text: 'Somente poderão ficar dentro da área do campo os atletas devidamente inscritos na equipe/modalidade.' },
        { num: 'Artigo 52º', text: 'O tiro de meta é exclusivo do goleiro e deverá ser feito com as mãos.' },
        { num: 'Artigo 53º', text: 'Não será válido o gol de arremesso (com as mãos) do goleiro.' },
        { num: 'Artigo 54º', text: 'Não haverá impedimento.' },
        { num: 'Artigo 55º', text: 'O lançamento lateral deve ser efetuado no local onde a bola cruzou a linha. Os jogadores da equipe adversária têm de estar pelo menos a 2 metros de distância do local onde é executado o lançamento lateral, dentro do campo. O jogador que efetua o lançamento pode fazê-lo a cerca de 30cm de distância da linha, fora do campo. Lançamento lateral: o jogador deve realizá-lo de frente ao terreno, ter os dois pés sobre a linha lateral ou sobre o terreno exterior a esta linha, segurar a bola com as duas mãos e lançar a bola por cima da sua cabeça. Escanteios devem ser cobrados com os pés, e laterais com as mãos.' },
        { num: 'Artigo 56º', text: 'Os jogos poderão ser dirigidos por um ou dois árbitros.' },
        { num: 'Artigo 57º', text: 'O árbitro utilizará cartões amarelo e vermelho, quando necessário.' },
        { num: 'Artigo 58º', text: 'O atleta punido com 2 (dois) cartões amarelos e/ou 1 (um) vermelho deverá cumprir automaticamente uma partida de suspensão, podendo vir a sofrer outras sanções por parte da Comissão Organizadora. Não será tolerada falta de respeito para com os árbitros e professores.' },
        { num: 'Artigo 59º', text: 'O atleta expulso deverá abandonar a área de jogo, e sua equipe poderá se recompor em quadra após 3 (três) minutos ou se levar 1 (um) gol, o que acontecer primeiro.' },
        { num: 'Artigo 60º', text: 'Quando houver cobrança de tiro livre sem barreira, todos os atletas, com exceção do goleiro e do batedor, deverão ficar a uma distância de 4 (quatro) metros atrás da linha da bola.' },
        { num: 'Artigo 61º', text: 'As partidas serão disputadas em dois períodos de 12 (doze) minutos corridos cada, com 3 minutos de intervalo entre eles.' },
        {
          num: 'Artigo 62º',
          text: 'A pontuação no campeonato se dá pelos critérios a seguir:',
          list: [
            'Vitória: + 3 pontos;',
            'Vitória por W.O.: + 3 pontos (3x0);',
            'Empate: + 1 ponto;',
            'Derrota: 0 ponto;',
            'Derrota por W.O.: - 3 pontos (0x3).'
          ],
          paragraphs: ['Serão classificados os 2 times que tiverem mais pontos na fase de grupos, e os critérios de desempate são:'],
          orderedList: [
            'Pontuação no torneio;',
            'Número de vitórias;',
            'Saldo de gols;',
            'Gols pró;',
            'Confronto direto;',
            'Menor número de cartões vermelhos;',
            'Menor número de cartões amarelos;',
            'Sorteio.'
          ]
        },
        { num: 'Artigo 63º', text: 'Fases eliminatórias — Conforme o sistema de disputa, ocorrendo empate no tempo regulamentar, a decisão será feita por meio de uma série de 4 (quatro) penalidades máximas, cobradas por jogadores diferentes e de forma alternada, sendo 2 penalidades cobradas por meninas e 2 por meninos. Persistindo o empate, serão continuadas as cobranças alternadas até que haja um vencedor.' }
      ]
    },
    {
      id: 'Handebol',
      code: '4.3',
      title: '4.3 Handebol',
      shortLabel: 'Handebol',
      icon: '',
      group: 'Coletiva',
      modalityId: 'Handebol',
      articles: [
        { num: 'Artigo 64º', text: 'Os Jogos Internos Poliedro (JIP) adotarão algumas regras do handebol somadas ao que dispuser este regulamento.' },
        { num: 'Artigo 65º', text: 'Número de jogadores — 1 goleiro e mais 6 (seis) jogadores na linha; nenhuma partida poderá iniciar ou ter continuidade com número inferior a 6 (seis) jogadores em uma equipe.' },
        { num: 'Artigo 66º', text: 'O número de substituições é livre. É dever do atleta substituto informar à mesa o número do substituído. Qualquer atleta substituído poderá retornar ao jogo em nova substituição.' },
        { num: 'Artigo 67º', text: 'A equipe, tanto em quadra como no banco, poderá ser completada a qualquer momento do jogo, com atletas devidamente inscritos na modalidade. Para que isso seja possível, todos deverão estar relacionados em súmula e inscritos na modalidade antecipadamente.' },
        { num: 'Artigo 68º', text: 'O uso do uniforme é obrigatório e consiste em: camiseta do evento, peça inferior do uniforme do Colégio, meias e tênis ou chuteiras apropriadas para a prática da modalidade, sendo permitida a utilização de equipamentos de proteção próprios ao esporte.' },
        { num: 'Artigo 69º', text: 'Somente os atletas poderão ficar dentro da área da quadra.' },
        { num: 'Artigo 70º', text: 'Os jogos poderão ser dirigidos por um ou dois árbitros.' },
        { num: 'Artigo 71º', text: 'O árbitro utilizará cartões azul, amarelo e vermelho.' },
        { num: 'Artigo 72º', text: 'O atleta punido com 2 (dois) cartões amarelos e/ou 1 (um) vermelho deverá cumprir automaticamente uma partida de suspensão, podendo vir a sofrer outras sanções por parte da Comissão Organizadora.' },
        { num: 'Artigo 73º', text: 'O atleta expulso deverá abandonar a área de jogo, e sua equipe poderá se recompor em quadra após 3 (três) minutos ou se levar 1 (um) gol, o que acontecer primeiro. O atleta que receber cartão azul deverá ficar 2 minutos com um atleta a menos e o mesmo atleta pode retornar.' },
        { num: 'Artigo 74º', text: 'As partidas serão disputadas em dois períodos de 12 (doze) minutos corridos cada.' },
        { num: 'Artigo 75º', text: 'Fases eliminatórias — Conforme o sistema de disputa, ocorrendo empate no tempo regulamentar, o desempate será feito por meio de uma série de 4 (quatro) tiros livres de 7 metros por jogadores diferentes e de forma alternada, sendo 2 cobranças realizadas por meninas e 2 por meninos. Persistindo o empate, serão continuadas as cobranças alternadas até que haja um vencedor.' },
        {
          num: 'Artigo 76º',
          text: 'A pontuação no campeonato se dá pelos critérios a seguir:',
          list: [
            'Vitória: + 3 pontos;',
            'Vitória por W.O.: + 3 pontos (3x0);',
            'Empate: + 1 ponto;',
            'Derrota: 0 ponto;',
            'Derrota por W.O.: - 3 pontos (0x3).'
          ],
          paragraphs: ['Serão classificados os 2 times que tiverem mais pontos na fase de grupos, e os critérios de desempate são:'],
          orderedList: [
            'Pontuação no torneio;',
            'Número de vitórias;',
            'Saldo de gols;',
            'Gols pró;',
            'Confronto direto;',
            'Menor número de cartões vermelhos;',
            'Menor número de cartões amarelos;',
            'Sorteio.'
          ]
        }
      ]
    },
    {
      id: 'Basquetebol',
      code: '4.4',
      title: '4.4 Basquetebol',
      shortLabel: 'Basquetebol',
      icon: '',
      group: 'Coletiva',
      modalityId: 'Basquetebol',
      articles: [
        { num: 'Artigo 77º', text: 'Os Jogos Internos Poliedro (JIP) adotarão algumas regras do basquete somadas ao que dispuser este regulamento.' },
        { num: 'Artigo 78º', text: 'Número de jogadores — 5 (cinco) jogadores; nenhuma partida poderá iniciar ou ter continuidade com número inferior a 4 (quatro) jogadores em uma equipe.' },
        { num: 'Artigo 79º', text: 'O número de substituições é livre. É dever do atleta substituto informar à mesa o número do substituído. Qualquer atleta substituído poderá retornar ao jogo em nova substituição.' },
        { num: 'Artigo 80º', text: 'A equipe, tanto em quadra como no banco, poderá ser completada a qualquer momento do jogo. Para que isso seja possível, todos deverão estar relacionados em súmula e inscritos na modalidade antecipadamente.' },
        { num: 'Artigo 81º', text: 'O uso do uniforme é obrigatório e consiste em: camiseta do evento, peça inferior do uniforme do Colégio, meias e tênis ou chuteiras apropriadas para a prática da modalidade, sendo permitida a utilização de equipamentos de proteção próprios ao esporte.' },
        { num: 'Artigo 82º', text: 'Somente os atletas poderão ficar dentro da área da quadra.' },
        { num: 'Artigo 83º', text: 'Os jogos poderão ser dirigidos por um ou dois árbitros.' },
        { num: 'Artigo 84º', text: 'O árbitro utilizará cartões amarelo e vermelho.' },
        { num: 'Artigo 85º', text: 'O atleta punido com 2 (dois) cartões amarelos e/ou 1 (um) vermelho deverá cumprir automaticamente uma partida de suspensão, podendo vir a sofrer outras sanções por parte da Comissão Organizadora.' },
        { num: 'Artigo 86º', text: 'O atleta expulso deverá abandonar a área de jogo, e sua equipe poderá se recompor em quadra após 3 (três) minutos de jogo.' },
        { num: 'Artigo 87º', text: 'As partidas serão disputadas em dois períodos de 10 (dez) minutos corridos cada.' },
        {
          num: 'Artigo 88º',
          text: 'Fases eliminatórias — Conforme o sistema de disputa, ocorrendo empate no tempo regulamentar, será adicionado um tempo extra de 2 (dois) minutos para que haja uma equipe vencedora. Se o empate persistir, o desempate será realizado por lances livres alternados, com intercalação de meninas e meninos.',
          list: [
            'Vitória: + 3 pontos;',
            'Vitória por W.O.: + 3 pontos (3x0);',
            'Derrota: 0 ponto;',
            'Derrota por W.O.: - 3 pontos (0x3).'
          ],
          paragraphs: ['Serão classificados os 2 times que tiverem mais pontos na fase de grupos, e os critérios de desempate são:'],
          orderedList: [
            'Pontuação no torneio;',
            'Número de vitórias;',
            'Saldo de pontos;',
            'Pontos pró;',
            'Confronto direto;',
            'Menor número de cartões vermelhos;',
            'Menor número de cartões amarelos;',
            'Sorteio.'
          ]
        }
      ]
    },
    {
      id: 'Tênis de Mesa',
      code: '4.5',
      title: '4.5 Tênis de Mesa',
      shortLabel: 'Tênis de Mesa',
      icon: '',
      group: 'Individual',
      modalityId: 'Tênis de Mesa',
      articles: [
        { num: 'Artigo 89º', text: 'Modalidade disputada de forma individual, nas categorias masculino e feminino.' },
        {
          num: 'Artigo 90º',
          text: 'Cada partida será disputada em 3 sets de 11 pontos cada, com o saque alternado a cada dois pontos. Para que um atleta seja declarado vencedor do set, ele deve abrir 2 pontos de diferença para o adversário (Ex.: 11 x 9; 14 x 12).',
          paragraphs: [
            'Se um atleta A jogar a bolinha para fora, e o atleta B pegar a bolinha com a mão, será ponto do atleta B. Se o atleta A jogar a bolinha para fora, e o atleta B pegar com a raquete, será ponto do atleta A.'
          ]
        },
        {
          num: 'Artigo 91º',
          text: 'Os atletas poderão trazer raquete própria ou utilizar a raquete fornecida pelo Colégio.',
          paragraphs: [
            'PARÁGRAFO ÚNICO — O torneio de tênis de mesa será realizado em um formato de eliminação simples, com tabela montada através de sorteio.'
          ]
        }
      ]
    },
    {
      id: 'Cubo Mágico',
      code: '4.6',
      title: '4.6 Cubo Mágico',
      shortLabel: 'Cubo Mágico',
      icon: '',
      group: 'Individual',
      modalityId: 'Cubo Mágico',
      articles: [
        { num: 'Artigo 92º', text: 'A competição ocorrerá somente na modalidade individual, com meninos e meninas competindo juntos em sistema de eliminação simples.' },
        { num: 'Artigo 93º', text: 'Serão montados grupos de 2 (dois) participantes aleatórios, por sorteio, no início do jogo.' },
        { num: 'Artigo 94º', text: 'Cada participante deverá montar três vezes o cubo mágico (3x3x3). A ordem de classificação se dará de acordo com o seguinte critério: será considerado o melhor tempo de cada participante. Em caso de empate, os competidores resolvem mais uma vez o cubo mágico, e ganha aquele que fizer o menor tempo. Os 8 alunos com as melhores médias serão classificados para as quartas de final e disputarão um torneio de cubo mágico no formato X1, sendo 8º contra 1º, 7º contra 2º, 6º contra 3º e 5º contra 4º.' },
        { num: 'Artigo 95º', text: 'Cada participante deverá trazer seu cubo para a competição. Os cubos serão embaralhados por cada adversário ou pelo árbitro e o competidor terá 5 (cinco) minutos para sua montagem.' },
        { num: 'Artigo 96º', text: 'O tempo de montagem do cubo será contado a partir do momento em que o árbitro der o sinal e o competidor tocar no cubo. Será utilizado um relógio de competição de cubo mágico para medir o tempo e o mesmo relógio será utilizado por todos os competidores.' },
        { num: 'Artigo 97º', text: 'O sorteio dos confrontos será realizado pela Comissão Organizadora e os atletas deverão estar no local de competição no dia e nos horários agendados.' }
      ]
    },
    {
      id: 'Xadrez',
      code: '4.7',
      title: '4.7 Xadrez',
      shortLabel: 'Xadrez',
      icon: '',
      group: 'Individual',
      modalityId: 'Xadrez',
      articles: [
        { num: 'Artigo 98º', text: 'Serão utilizadas as regras oficiais da FIDE (Federação Internacional de Xadrez).' },
        { num: 'Artigo 99º', text: 'A cada vitória serão contabilizados 3 pontos para a equipe vencedora. Em caso de empate, ambas equipes marcam 1 ponto. A equipe derrotada não marca pontos. Ao final do torneio, se sagra campeã a equipe que marcar mais pontos.' },
        { num: 'Artigo 100º', text: 'Os 5 primeiros colocados do ranking geral garantem um acréscimo à pontuação da equipe, conforme o formato a seguir: 1º lugar (5 pontos), 2º lugar (4 pontos), 3º lugar (3 pontos), 4º lugar (2 pontos) e 5º lugar (1 ponto).' },
        { num: 'Artigo 101º', text: 'Em caso de empate na pontuação entre duas ou mais turmas, fica à frente a equipe com jogador mais bem colocado no ranking individual geral. Cada participante terá direito a 10 minutos no relógio nas 4 primeiras rodadas. Na 5ª e última rodada, cada jogador terá direito a 15 minutos no relógio.' },
        { num: 'Artigo 102º', text: 'A vitória pode ocorrer por xeque-mate ou por esgotamento de tempo do adversário. Haverá dois juízes que estarão disponíveis para tirar dúvidas ou intermediar algum tipo de impasse em relação a regras ou jogadas inválidas.' },
        { num: 'Artigo 103º', text: 'Os alunos participantes e a torcida devem manter um ambiente de silêncio, com a finalidade de colaborar para o melhor desempenho dos jogadores, uma vez que o xadrez é um jogo de concentração, estratégia e raciocínio lógico.' }
      ]
    },
    {
      id: 'FIFA',
      code: '4.8',
      title: '4.8 FIFA (FC 26)',
      shortLabel: 'FIFA (FC)',
      icon: '',
      group: 'E-sports',
      modalityId: 'FIFA',
      articles: [
        { num: 'Artigo 104º', text: 'A tabela da FIFA (Federação Internacional de Futebol Associado) será sorteada de forma aleatória, e as disputas ocorrerão na modalidade de eliminação simples.' },
        { num: 'Artigo 105º', text: 'O campeonato de FIFA é disputado em duplas, sendo que cada integrante joga um tempo da partida. O campeonato ocorre num formato de eliminação simples, no qual os vencedores de cada rodada continuam disputando o torneio, e os perdedores são eliminados.' },
        { num: 'Artigo 106º', text: 'Para essa competição, utilizaremos o FC 26, jogado no PS4. Os atletas poderão escolher apenas times e seleções, excluindo os times especiais da FIFA.' },
        { num: 'Artigo 107º', text: 'Os jogos serão disputados em 2 tempos de 4 minutos, e as substituições deverão ser colocadas no modo automático. As trocas manuais poderão ser realizadas apenas nos intervalos ou em caso de um jogador se machucar.' },
        { num: 'Artigo 108º', text: 'Os atletas terão 2 minutos para organizar o time antes da partida iniciar e 1 minuto para arrumar a equipe no intervalo.' },
        { num: 'Artigo 109º', text: 'Em caso de empate no tempo normal, não haverá prorrogação, e os jogos serão definidos em disputas de penalidades.' },
        { num: 'Artigo 110º', text: 'Teremos 2 controles do Colégio à disposição, mas recomendamos que cada atleta traga seu próprio controle de casa.' },
        { num: 'Artigo 111º', text: 'Regras e situações não mencionadas anteriormente serão deliberadas e decididas pela Comissão Organizadora.' }
      ]
    },
    {
      id: 'Just Dance',
      code: '4.9',
      title: '4.9 Just Dance',
      shortLabel: 'Just Dance',
      icon: '',
      group: 'E-sports',
      modalityId: 'Just Dance',
      articles: [
        { num: 'Artigo 112º', text: 'A tabela do Just Dance será feita de forma aleatória, por sorteio, e as disputas ocorrerão na modalidade todos contra todos.' },
        { num: 'Artigo 113º', text: 'O campeonato de Just Dance é disputado no formato individual ou em grupo. Nele, os vencedores de cada rodada continuam disputando, e os perdedores são eliminados. Formato de eliminação simples.' },
        { num: 'Artigo 114º', text: 'As partidas finais — entre o 1º e o 2º lugar; e entre o 3º e o 4º lugar — serão decididas por melhor de três.' },
        { num: 'Artigo 115º', text: 'Para essa competição, utilizaremos o Just Dance 2022, compatível com o Xbox One.' },
        { num: 'Artigo 116º', text: 'Regras e situações não mencionadas anteriormente serão deliberadas e decididas pela Comissão Organizadora.' }
      ]
    },
    {
      id: 'Dança',
      code: '4.10',
      title: '4.10 Dança',
      shortLabel: 'Dança',
      icon: '',
      group: 'Cultural',
      modalityId: 'Dança',
      articles: [
        { num: 'Artigo 117º', text: 'A competição terá gênero livre. Os grupos concorrentes poderão se inscrever nos diversos gêneros musicais e coreográficos, como, por exemplo: dança de rua, balé, jazz, dança contemporânea e sapateado.' },
        { num: 'Artigo 118º', text: 'Os grupos inscritos no JIP poderão nomear a coreografia.' },
        { num: 'Artigo 119º', text: 'Cada coreografia terá o tempo limite de apresentação de até 5 minutos.' },
        {
          num: 'Artigo 120º',
          text: 'Os grupos serão avaliados a partir dos seguintes critérios:',
          list: [
            'Qualidade técnica: performance, musicalidade, execução e conteúdo dos movimentos.',
            'Estrutura da composição coreográfica: criatividade e interpretação musical.',
            'Qualidade artística dos intérpretes: carisma.',
            'Caracterização: acessórios e figurino.'
          ]
        },
        { num: 'Artigo 121º', text: 'Será atribuída nota de 0 a 10 a cada critério por jurado.' },
        { num: 'Artigo 122º', text: 'As apresentações de cada turma são limitadas da seguinte maneira: até 7 estudantes inscritos, totalizando no máximo 3 apresentações diferentes por turma. Importante destacar que cada estudante só poderá participar de uma apresentação.' },
        { num: 'Artigo 123º', text: 'Fica sob responsabilidade do aluno trazer a música e o figurino que serão utilizados na modalidade.' }
      ]
    },
    {
      id: 'Canto',
      code: '4.11',
      title: '4.11 Canto',
      shortLabel: 'Canto',
      icon: '',
      group: 'Cultural',
      modalityId: 'Canto',
      articles: [
        { num: 'Artigo 124º', text: 'A audição de cada vocalista (ou grupo) poderá ser feita por meio de Playback (karaokê) ou à capela.' },
        { num: 'Artigo 125º', text: 'As apresentações de cada turma são limitadas da seguinte maneira: até 5 estudantes inscritos, realizando no máximo 3 apresentações diferentes por turma. É importante destacar que cada estudante só poderá participar de uma apresentação.' },
        { num: 'Artigo 126º', text: 'Os grupos (ou vocalistas) serão avaliados a partir dos seguintes critérios: habilidade técnica, ritmo, interpretação, musicalidade e afinação. Será atribuída nota de 0 a 10 em cada critério por jurado.' },
        { num: 'Artigo 128º (Canto)', text: 'O repertório é de livre escolha para cada vocalista participante.' }
      ]
    },
    {
      id: 'Instrumento',
      code: '4.12',
      title: '4.12 Instrumento',
      shortLabel: 'Instrumento',
      icon: '',
      group: 'Cultural',
      modalityId: 'Instrumento',
      articles: [
        { num: 'Artigo 127º', text: 'A audição deverá ser individual.' },
        { num: 'Artigo 128º', text: 'O repertório é de livre escolha para cada participante.' },
        { num: 'Artigo 129º', text: 'A responsabilidade de trazer o instrumento musical e os equipamentos necessários (caixa de som, cabos e outros insumos musicais) será de responsabilidade exclusiva do estudante.' },
        { num: 'Artigo 130º', text: 'As apresentações serão avaliadas a partir dos seguintes critérios: habilidade técnica, ritmo, interpretação, musicalidade e afinação. Será atribuída nota de 0 a 10 em cada critério por jurado.' }
      ]
    },
    {
      id: 'Quizz',
      code: '4.13',
      title: '4.13 Quizz',
      shortLabel: 'Quizz',
      icon: '',
      group: 'Individual',
      modalityId: 'Quizz',
      articles: [
        { num: 'Artigo 131º', text: 'Poderão participar no mínimo 3 (três) e no máximo 6 (seis) estudantes por rodada.' },
        { num: 'Artigo 132º', text: 'O jogo consiste em 10 (dez) perguntas por rodada.' },
        { num: 'Artigo 133º', text: 'Para cada pergunta, os participantes terão um tempo de resposta determinado pelo jogo, que pode variar a cada rodada.' },
        { num: 'Artigo 134º', text: 'O próprio jogo gera a pontuação, que tem como critérios a assertividade e a rapidez de resposta.' },
        { num: 'Artigo 135º', text: 'Caso haja empate, haverá uma nova disputa entre as equipes envolvidas.' },
        { num: 'Artigo 136º', text: 'As equipes que tiverem maior pontuação serão classificadas para a próxima fase.' }
      ]
    },
    {
      id: 'Queimada',
      code: '4.14',
      title: '4.14 Queimada',
      shortLabel: 'Queimada',
      icon: '',
      group: 'Coletiva',
      modalityId: 'Queimada',
      articles: [
        { num: 'Artigo 137º', text: 'A partida terá duração de 20 (vinte) minutos.' },
        { num: 'Artigo 138º', text: 'Os times devem ter 5 meninas e 5 meninos cada, somando 10 jogadores. Nenhuma partida poderá começar ou prosseguir com menos de 4 meninos e 4 meninas (8 no total) em cada equipe. Além disso, a quantidade de meninos deve ser equilibrada à de meninas.' },
        { num: 'Artigo 139º', text: 'No banco de reservas, podem ficar somente os atletas devidamente inscritos na modalidade.' },
        { num: 'Artigo 140º', text: 'O número de substituições é livre. É dever do atleta substituto informar à mesa o número do substituído. Qualquer atleta substituído poderá retornar ao jogo em nova substituição.' },
        { num: 'Artigo 141º', text: 'A equipe, tanto em quadra como no banco, poderá ser completada a qualquer momento do jogo. Para que isso seja possível, todos deverão estar relacionados em súmula e inscritos na modalidade antecipadamente.' },
        { num: 'Artigo 142º', text: 'Somente poderão ficar dentro da área do local do jogo os atletas devidamente inscritos pela equipe na modalidade.' },
        { num: 'Artigo 143º', text: 'Em caso de empate, será acrescido um tempo extra de até 3 minutos ao jogo, chamado "morte súbita", em que, se um atleta for queimado, a equipe adversária será declarada vencedora. A posse de bola do tempo extra será decidida por sorteio.' },
        { num: 'Artigo 144º', text: 'O capitão da equipe ou os atletas "queimados" lançarão a bola que ultrapassar a linha de fundo da quadra adversária ou estiver na lateral, e o lançamento deverá ocorrer dentro do limite dessas áreas. A equipe que não cumprir o disposto neste item perderá a posse da bola. A linha lateral só poderá ser utilizada a partir do terceiro aluno queimado.' },
        { num: 'Artigo 145º', text: 'Todos os jogadores poderão arremessar a bola em direção à quadra adversária, desde que ela não tenha ultrapassado os limites da sua própria quadra.' },
        { num: 'Artigo 146º', text: 'O jogador que ultrapassar as linhas que delimitam a quadra, com ou sem a posse de bola, será considerado "queimado" e a bola deverá ser revertida para a outra equipe.' },
        { num: 'Artigo 147º', text: 'Quando a bola lançada pela equipe adversária atingir qualquer parte do corpo do jogador (exceto a cabeça) e, na sequência, tocar o chão, ele será considerado "queimado".' },
        { num: 'Artigo 148º', text: 'Se a bola tocar o chão antes de bater no jogador, este não será considerado "queimado". Além disso, se o atleta segurar a bola e cair com ela dominada, ele também não é "queimado", mesmo que a bola toque o chão.' },
        { num: 'Artigo 149º', text: 'Será vencedora a equipe que, decorridos os minutos regulamentados, contar com o maior número de jogadores que não tenham sido "queimados". Ganha quem tiver mais atletas em quadra ao final do jogo.' },
        { num: 'Artigo 150º', text: 'Se a bola tocar 1 (um) jogador e, antes de encostar no chão, for segurada por um companheiro da equipe ou tocada por qualquer integrante da equipe adversária, o estudante atingido não será considerado "queimado" e o jogo prosseguirá normalmente.' },
        { num: 'Artigo 151º', text: 'Após ser "queimado", o atleta deverá se dirigir ao outro lado da quadra e só poderá retornar ao seu campo se queimar o adversário na primeira tentativa. O jogador que se dirigir ao outro lado da quadra, mesmo depois de "queimado", não poderá atravessar por dentro do campo adversário; assim, é preciso contornar a quadra pela lateral, a fim de evitar interrupções no jogo. Vence o time que permanecer com menos "queimados" em quadra.' }
      ]
    },
    {
      id: 'gincana',
      code: '4.15',
      title: '4.15 Gincana Solidária',
      shortLabel: 'Gincana Solidária',
      icon: '',
      group: 'Social',
      modalityId: null,
      articles: [
        { num: 'Artigo 152º', text: 'A gincana tem como objetivo arrecadar produtos alimentícios que farão parte do projeto social Ação Jovem dos alunos do Ensino Fundamental Anos Finais.' },
        {
          num: 'Artigo 153º',
          text: 'Os alimentos devem, obrigatoriamente, ser entregues durante os dias do JIP:',
          list: [
            '14 de setembro: 7h às 13h / 14h às 17h.',
            '15 de setembro: 7h às 13h / 14h às 17h.',
            '16 de setembro: 7h às 13h / 14h às 17h.',
            '17 de setembro: 7h às 13h.'
          ]
        },
        { num: 'Artigo 154º', text: 'O local de entrega dos produtos será divulgado oportunamente aos alunos.' },
        { num: 'Artigo 155º', text: 'A entrega só poderá ser feita às pessoas responsáveis pela gincana, para que possam contabilizar corretamente as doações.' },
        { num: 'Artigo 156º', text: 'Ao final do evento (sexta-feira), os pontos de cada turma serão somados. A pontuação será feita de acordo com a tabela a seguir.' },
        {
          num: 'Artigo 157º',
          text: 'A turma que tiver a maior somatória de pontos (6º e 7º Ano ou 8º e 9º Ano) receberá a pontuação conforme a tabela a seguir:',
          paragraphs: [
            'PARÁGRAFO ÚNICO — A classificação será determinada pela quantidade de quilos arrecadados de arroz, macarrão e feijão.',
            'PARÁGRAFO ÚNICO — Outros alimentos não perecíveis ou produtos doados que não estejam relacionados no regulamento não valerão ponto.'
          ],
          table: {
            headers: ['Colocação na Arrecadação', 'Pontuação Geral'],
            rows: [
              ['1º lugar em produtos arrecadados', '5 pontos'],
              ['2º lugar em produtos arrecadados', '3 pontos'],
              ['3º lugar em produtos arrecadados', '2 pontos'],
              ['4º lugar em produtos arrecadados', '1 ponto']
            ]
          }
        }
      ]
    },
    {
      id: 'classificacao',
      code: '4.17',
      title: '4.17 Classificação Geral e Tabela de Pontos',
      shortLabel: 'Tabela de Pontos',
      icon: '',
      group: 'geral',
      modalityId: null,
      articles: [
        {
          num: 'Artigo 158º',
          text: 'Em relação à pontuação geral do JIP, cada modalidade atribui a pontuação conforme os critérios indicados na tabela oficial abaixo:',
          table: {
            headers: ['Modalidade', 'Campeão (1º)', 'Vice-campeão (2º)', '3º Lugar', '4º Lugar'],
            rows: [
              ['Basquetebol', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Handebol', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Futebol Society', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Voleibol', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Queimada', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Xadrez (individual)', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Xadrez (equipe)', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Tênis de Mesa Masc', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Tênis de Mesa Fem', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Cubo Mágico', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Quizz', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['FIFA', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Just Dance', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Canto', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Dança', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Instrumento', '5 pontos', '3 pontos', '2 pontos', '1 ponto'],
              ['Gincana social', '5 pontos', '3 pontos', '2 pontos', '1 ponto']
            ]
          },
          paragraphs: [
            'Desde já, desejamos um excelente JIP a todos os estudantes, com muita garra, espírito esportivo, empatia e diversão. — Comissão Organizadora JIP 2027 • Poliedro Colégio SJC.'
          ]
        }
      ]
    }
  ];

  window.JIPRegulamento = {
    SECTIONS: REGULAMENTO_SECTIONS
  };
})(window);

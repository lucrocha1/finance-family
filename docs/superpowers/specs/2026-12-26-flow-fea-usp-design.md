# FEA USP — desenho

Fase 5 (Conhecimento), a parte da faculdade, que vira um espaço próprio. Mockup aprovado pelo Lucas ("curti", 26/12/2026):
artefato "Flow · FEA USP" (https://claude.ai/artifact/Bt5F81Jpv7qaccSEWANWnN; cópia em `docs/design/fea-usp/`), com cinco telas: Semestre, uma matéria,
Curso, Créditos e Montar o semestre.

## Por quê

O Lucas começa Administração (noturno) na FEA em março de 2027. Pediu um lugar para "organizar tudo da faculdade":
trabalhos, matérias extras, faltas e créditos, ligado a Tarefas. Confirmou que as anotações das aulas ficam no
Conhecimento.

## Objetivos

1. Abrir o Flow a caminho da aula e ver em uma tela: a aula de hoje, o que entregar, quantas faltas restam.
2. Marcar uma falta com **um toque**, e saber quantas noites ainda dá para faltar.
3. Saber quanto precisa tirar no que falta para passar.
4. Prova e trabalho existirem **uma vez só**: o que aparece na matéria é a mesma tarefa de Tarefas.
5. A anotação da aula ser uma página do Conhecimento, ligada à matéria e às outras páginas.
6. (Entrega 2) Ver o curso inteiro: o que cada matéria destrava e quanto falta para se formar.

## Fora do escopo

- Ler o Júpiter ou o e-Disciplinas, ou guardar a senha deles. Nota e falta são lançadas à mão.
- Avisos no celular de prova, entrega ou falta (Tarefas também não avisa hoje; quando avisar, vale para as duas).
- Tempo de estudo por matéria (o cronômetro de Métricas segue sem matéria), Google Agenda e o espaço Agenda.
- Mais de um curso ao mesmo tempo, outra faculdade, outra pessoa.
- Importar programa de matéria, material de aula ou PDF.

## O que não pode acontecer

- O total de faltas dizer que dá para faltar quando não dá. Na dúvida, a conta erra para o lado seguro.
- "Começar o semestre" parar no meio: ou nasce tudo (semestre, matérias, projeto e entregáveis), ou nada.
- Apagar uma matéria ou um semestre levar junto uma anotação do Conhecimento. **Nunca** apaga página.
- Apagar o projeto em Tarefas quebrar a tela da FEA, ou apagar uma matéria sumir com tarefas sem avisar.
- A grade ou o horário ficarem presos ao código: a FEA muda todo ano, e tudo o que veio pronto pode ser editado.
- Dados que não são dele em exemplo ou teste (nome de professor real, por exemplo).

## Jeitos considerados

**Onde fica a prova e o trabalho**

1. **Semestre = projeto, matéria = entregável, prova ou trabalho = tarefa (escolhido).** Usa o que Tarefas já tem; a FEA
   só guarda a mais o que Tarefas não sabe (peso e nota). Custo: a FEA depende de um projeto que ele pode mexer por fora.
2. Um projeto só para a faculdade inteira. Mistura 10 semestres, e concluir o projeto nunca faz sentido.
3. Lista própria dentro da FEA. Seriam dois lugares para olhar o que fazer.

**Onde fica a anotação**

1. **Página do Conhecimento com a matéria marcada nela (escolhido).** Mesmo editor, busca e links; a FEA só lista.
2. Matéria como Assunto. Seriam mais de 40 assuntos misturados aos 9 que ele escolheu.
3. Matéria como tag. Não exige banco, mas depende de digitar igual e não acompanha a troca de nome.

**A matéria no Second Brain**

1. **Um ponto próprio, da matéria, ligado às páginas dela (escolhido).** Dali se abre a matéria na FEA.
2. Criar uma página para cada matéria e ligar com `[[ ]]`. Duplica a matéria e obriga a escrever o link em cada anotação.

## Decisões do Lucas

- As cinco telas do mockup, a ligação com Tarefas e a ordem: primeiro Montar, Semestre e matéria; depois Curso e Créditos.
- A FEA USP é um espaço próprio no menu, fora do Conhecimento.
- As anotações vão para o Conhecimento.

## Entregas

- **Entrega 1, no ar antes de 01/03/2027:** o espaço no menu, Montar o semestre, Semestre, a página da matéria, a matéria
  no Conhecimento. Curso e Créditos aparecem no menu como "em breve".
- **Entrega 2, no ar antes de 14/07/2027** (fim das notas do 1º semestre): Curso, Créditos e Fechar o semestre. Tem plano
  próprio; a seção "Entrega 2" abaixo fixa o que ela faz.

## Onde fica

Módulo novo `src/modules/faculdade/`, telas carregadas sob demanda (`React.lazy`), como as do Conhecimento. Espaço
`id: "fea"`, nome "FEA USP", ícone `GraduationCap`, logo depois de Conhecimento.

| Tela | Endereço | No menu |
|---|---|---|
| Semestre | `/fea` | sim |
| Curso | `/fea/curso` | sim (em breve até a entrega 2) |
| Créditos | `/fea/creditos` | sim (em breve até a entrega 2) |
| Montar o semestre | `/fea/montar` | não |
| Uma matéria | `/fea/materias/:id` | não |

A tela em breve "FEA USP" sai de Conhecimento (`/conhecimento/faculdade`), sem redirecionar: nunca teve conteúdo. Ctrl+K:
"faculdade", "usp" e "fea" acham Semestre primeiro. Mudam junto `src/test/navigation.test.ts`, `docs/roteiro.md` e o
`CLAUDE.md`.

Os módulos não se importam: a FEA lê e grava `projects`, `deliverables`, `tasks` e `notes` pelo banco, e abre as telas dos
outros pelo endereço (`/tarefas/projetos/:id?tarefa=:id`, `/conhecimento/notas/:id`). O Conhecimento lê o nome das matérias
de `college_courses`.

## O banco (entrega 1)

Migration `supabase/migrations/20261226120000_fea_semestre.sql`, com o cabeçalho de diagnóstico das outras, aplicada pelo
Lucas no SQL Editor **antes** de publicar; o app de hoje continua funcionando depois dela. Tabelas com RLS
`user_id = auth.uid()` nas quatro operações, `grant` para `authenticated` e `revoke` de `anon` na própria migration,
`created_at` e `updated_at` como nas outras. Funções com os direitos de quem chama.

**`college_terms`** (o semestre)

| Coluna | O que é |
|---|---|
| `number int` | 1 a 20, único por usuário |
| `name text` | "1º semestre de 2027", 1 a 60 |
| `starts_on date`, `ends_on date` | primeiro e último dia de aula; fim depois do começo |
| `days_off jsonb` | `[{ "from": "2027-03-22", "to": "2027-03-27", "reason": "Semana Santa" }]` |
| `project_id uuid` nulo | o projeto em Tarefas; apagado lá, fica nulo |
| `closed_at timestamptz` nulo | usado na entrega 2 |

**`college_courses`** (uma matéria num semestre)

| Coluna | O que é |
|---|---|
| `term_id uuid` | FK composta `(term_id, user_id)`, cascata |
| `code text` nulo | "EAC0111", até 12 |
| `name text`, `short_name text` | 1 a 120 e 1 a 40 |
| `kind text` | `obrigatoria`, `eletiva`, `livre` ou `extra` (fora do curso) |
| `class_credits int`, `work_credits int` | créditos-aula (0 a 20) e créditos-trabalho (0 a 20) |
| `class_code text` nulo | a turma, até 10 |
| `slots jsonb` | `[{ "weekday": 3, "start": "19:30", "end": "21:10" }]`; 1 = segunda, 7 = domingo; até 10, cada um com no máximo 2 horas (o banco confere) |
| `professor text`, `room text` nulos | até 80 |
| `links jsonb` | `[{ "label", "url" }]`, como em `projects`; só `http` e `https` |
| `absence_limit int` nulo | o limite de faltas dito pelo professor; nulo = a conta |
| `deliverable_id uuid` nulo | o entregável em Tarefas; apagado lá, fica nulo |
| `result text` | `cursando` (padrão), `aprovada`, `reprovada` ou `trancada` |
| `final_grade numeric(3,1)` nulo | 0 a 10, usada na entrega 2 |
| `position int` | a ordem na tela |

**`college_absences`** (uma linha por **aula** perdida): `course_id` (FK composta com `user_id`, cascata), `day date`,
`starts_at time`. Única por matéria, dia e horário, então tocar duas vezes não conta em dobro.

**`college_assessments`** (o que vale nota): `course_id` (idem), `name` (1 a 120), `kind` (`prova` ou `trabalho`),
`weight numeric(5,2)` (mais que 0, até 100, em % da média), `grade numeric(3,1)` nulo (0 a 10), `task_id` nulo e único (a
tarefa; apagada lá, fica nulo), `due_date date` nulo e `position`. Quem manda na data é a tarefa: `due_date` é uma cópia,
mantida por gatilho quando o prazo muda em Tarefas, para a data não se perder se a tarefa for apagada.

**`notes`** ganha `college_course_id uuid` nulo (apagar a matéria deixa nulo) e `class_day date` nulo (o dia da aula). Vale
para nota, conteúdo e livro; o banco recusa em frase. Um gatilho confere que a matéria é do mesmo usuário, como
`notes_check_source` faz com a origem.

**Funções e gatilhos**

- `college_start_term(p_term jsonb, p_courses jsonb)`: cria o semestre e as matérias e chama `college_link_term`, tudo numa
  transação. Devolve o id do semestre.
- `college_link_term(p_term_id)`: cria o que faltar em Tarefas. O projeto "FEA · 1º semestre de 2027" (em andamento, prazo =
  último dia de aula, na área chamada "Faculdade", sem diferença de maiúscula, criada se não existir) e um entregável por
  matéria não trancada, com o nome curto. As avaliações sem nota, com data e sem tarefa ganham a tarefa de novo, e as tarefas
  de avaliação que ficaram no projeto sem entregável voltam para o da matéria. Rodar de novo não duplica.
- Matéria nova num semestre que já tem projeto ganha o entregável por gatilho.
- `college_save_assessment(p_id, p_course_id, p_name, p_kind, p_weight, p_due_date, p_task_id)`: cria (`p_id` nulo) ou edita.
  - Na criação, `p_task_id` aproveita uma tarefa que já existe no entregável da matéria (ele digitou "P1" em Tarefas e agora
    diz que vale 40%). Sem `p_task_id` e com data, cria a tarefa, com o prazo e no entregável. Sem data, não cria tarefa (é o
    caso de "Listas (média)").
  - Na edição, muda só o prazo da tarefa ligada (e o nome, pela regra abaixo). **Nunca muda o projeto nem o entregável** de uma tarefa que já existe.
    Ganhar data sem ter tarefa cria a tarefa; perder a data deixa a tarefa sem prazo.
  - Se falta o projeto ou o entregável da matéria na hora de criar a tarefa, chama `college_link_term` antes.
- `college_delete_assessment(p_id, p_delete_task)`: apaga a avaliação e, se pedido, a tarefa dela. Com `false`, a tarefa fica
  como uma entrega comum: é assim que uma prova deixa de valer nota.
- `college_delete_term(p_term_id, p_delete_project)`: apaga o semestre e, se pedido, o projeto e as tarefas dele, juntos.
- Trocar o nome curto da matéria, o nome da avaliação ou o último dia de aula muda também o entregável, a tarefa ou o prazo
  do projeto, **só enquanto lá estiver igual ao valor antigo**. O que ele mudou à mão em Tarefas fica.
- Lançar a nota de uma avaliação marca a tarefa dela como feita, se estiver aberta. Apagar a nota não reabre.

## As contas (`lib/`, puras, com teste)

**Aulas e faltas.** Aula é um bloco do horário (19:30 às 21:10, por exemplo), e a conta do limite supõe aulas de até 2 horas.
Por isso nenhum bloco passa disso: um horário livre maior é dividido em partes iguais na hora de digitar, e a tela mostra a
divisão (19:30 às 23:00 vira duas aulas). Sem isso, uma noite inteira contaria uma falta em vez de duas.
- Aulas no semestre = créditos-aula × 15 h ÷ 2 h. Limite de faltas = 30% disso, arredondado para baixo: 4 créditos, 30
  aulas, 9 faltas; 2 créditos, 4 faltas; 1 crédito, 2 faltas. `absence_limit` preenchido vale no lugar da conta.
- Matéria sem créditos-aula não tem limite: mostra só o total de faltas.
- Restam = limite − faltas. Se toda aula da matéria cai em dia com 2 aulas dela, a tela fala em noites, arredondando para
  baixo ("dá para faltar só mais 1 noite"); senão, em aulas ("restam 8").
- Cor: ciano no normal; amarelo quando o que resta é até um terço do limite; vermelho quando passou do limite ("passou do
  limite por 1 aula"). No limite exato é amarelo, com "Limite atingido: mais uma falta reprova".

**Nota.** O peso é em % da média e os pesos somam até 100; o app recusa passar disso.
- Nota até agora = média, pelos pesos, só do que já tem nota. Sem nenhuma, "—".
- Precisa tirar = (5 − Σ peso × nota ÷ 100) ÷ (peso sem nota ÷ 100), arredondado **para cima** na primeira casa. O peso ainda
  não cadastrado conta como sem nota: com só a P1 (40%) lançada, a conta vale para os 60% que faltam. Sem nada lançado, 5,0.
- Zero ou menos: "Já passou por nota". Mais que 10: "Só com a recuperação", em vermelho.
- "E se": campos nas avaliações sem nota, que não gravam nada. Com todas preenchidas e os pesos em 100, mostra em quanto
  fecha (uma casa) e se passa (5,0 ou mais). Com menos de 100, diz quanto falta cadastrar.
- Três provas de 33,33% contam como 100%: falta menor que meio ponto não é falta, e a média divide pela soma dos pesos.
- Quem decide se passa é a média sem arredondar, e a que fica abaixo de 5 nunca aparece como 5,0 (4,95 mostra 4,9).
- Com tudo lançado, no lugar de "Precisa tirar" aparece em quanto fechou.
- Passar exige nota e presença: se passou do limite de faltas, a tela diz isso mesmo com nota boa.

**O dia.** O semestre mostrado é o que contém hoje; senão, o próximo a começar; senão, o último. Havendo mais de um, um
seletor troca. Dia de aula é o que tem bloco no horário de alguma matéria cursando, dentro do período e fora de `days_off`.

## As telas (entrega 1)

No celular, toda tabela do mockup vira cartões (nada rola para o lado, menos a grade da semana). Alvos de toque de 44 px.

### Montar o semestre (`/fea/montar`)

Sem nenhum semestre, `/fea` mostra um `EmptyState` ("Seu 1º semestre começa em 1º de março de 2027") que leva para cá.

- O número é o seguinte ao último. Nome, começo, fim e dias sem aula vêm do calendário da USP quando o app tem o daquele
  semestre (`lib/calendario.ts`, hoje 2027 inteiro); senão, ficam em branco para preencher.
- As matérias vêm da grade para aquele semestre (`lib/grade.ts`). Cada uma pode sair, e "Acrescentar matéria" abre um
  formulário curto: nome, nome curto, código, tipo, créditos e horário.
- Turma: botões com as que a FEA publicou (`lib/turmas.ts`, hoje só o 1º semestre de 2027); sem turmas publicadas, ou em
  "Outra", ele escolhe os dias e os blocos (19:30 e 21:20 prontos, mais horário livre).
- "Como fica a semana" mostra a grade ao vivo. Duas matérias no mesmo horário: vermelho, a frase diz quais, e "Começar o
  semestre" fica desligado.
- "Começar o semestre" chama `college_start_term` e abre Semestre. Se falhar, nada foi criado e o que ele escolheu continua
  na tela.

### Semestre (`/fea`)

- **Topo:** nome, período, quantas matérias, créditos-aula. Botão "Nova prova ou entrega". Num menu: Editar semestre (nome,
  datas, dias sem aula), Acrescentar matéria, Montar o próximo semestre, Excluir semestre.
- **Hoje:** as aulas da noite (uma linha por matéria), o que vence hoje e, embaixo, "Você conta como presente. Só toque se
  faltar": **Faltei a noite toda**, **Só a primeira**, **Só a segunda**. A falta vai para a matéria de cada bloco: numa terça
  com Computação e Matemática, "a noite toda" dá uma falta para cada. Marcada, vira uma linha com Desfazer, e continua assim
  se ele sair e voltar no mesmo dia. Os três botões valem para o dia comum, de duas aulas à noite. Com uma aula só, há um
  botão, "Faltei"; com três ou mais, ou com alguma antes das 18:00, há "Faltei a tudo" e um botão por aula, com a hora e a
  matéria ("10:00 Contabilidade"). Assim, "a noite toda" nunca marca uma aula da manhã.
- **Hoje sem aula:** diz por quê ("Semana Santa") quando souber, e a próxima aula. Antes do começo: "As aulas começam em 1º
  de março, faltam 12 dias". Depois do fim: "As aulas terminaram em 7 de julho".
- **Próximas provas e entregas:** as tarefas abertas **com prazo** dos entregáveis do semestre, por data, atrasadas
  primeiro em vermelho; as 6 primeiras e "Ver em Tarefas". Marcar conclui a tarefa; tocar no nome abre a tarefa. O selo é
  "Prova" quando a tarefa é de uma avaliação desse tipo; senão, "Entrega".
- **Matérias:** faltas (barra em segmentos e texto), nota até agora, precisa tirar, próxima data. Tocar abre a matéria.
  Trancadas vão para o fim, apagadas.
- **Semana:** a grade dos dias com aula (segunda a sexta; sábado só se houver), com as entregas de cada dia, setas para a
  semana anterior e a próxima. No fim de semana já mostra a semana seguinte.
- **O que mudou em Tarefas** aparece num aviso só, no topo:
  - projeto ou entregável apagado: "Criar de novo em Tarefas" (`college_link_term`). Voltam o projeto, os entregáveis e as
    provas e trabalhos que valem nota. As entregas sem nota que foram apagadas junto não voltam, e o aviso diz isso;
  - projeto pausado: "As provas e entregas não aparecem em Tarefas enquanto o projeto estiver pausado", com "Retomar";
  - projeto concluído antes do fim do semestre: o mesmo, com "Reabrir", e "Nova prova ou entrega" fica desligado até lá, como
    em Tarefas;
  - com o projeto em ordem, uma prova ou trabalho sem nota cuja tarefa foi apagada ou cancelada: a lista delas, com link para a
    matéria e "Criar de novo em Tarefas" para as apagadas. Continuam contando na média até ele excluir.

**Nova prova ou entrega** (a mesma janela aqui e na matéria): matéria, nome, data, "Vale nota?" e, se vale, prova ou trabalho
e o peso. Sem nota, é só uma tarefa com prazo no entregável da matéria. A mesma janela edita uma que já existe, e ligar ou
desligar "Vale nota?" depois não cria outra tarefa. Desligar avisa que o peso e a nota se perdem. Editar grava só o que
ele mudou: a data trocada em Tarefas com a tela aberta não volta atrás.

### Uma matéria (`/fea/materias/:id`)

- **Topo:** nome, código, turma, dias e horário, créditos, tipo, situação. Menu: Editar, Trancar (ou Destrancar), Excluir.
- **Notas:** a tabela das avaliações (peso, data, nota), com os campos "e se", "Precisa tirar, na média" e "Com essas notas,
  fecha em". Tocar numa avaliação edita; excluir pergunta se apaga também a tarefa dela. Se a tarefa foi cancelada em
  Tarefas, a linha mostra "cancelada" com "Voltar a valer", que a reabre.
- **Faltas:** o total, quanto dá para faltar, a lista por dia ("noite toda · 2 aulas") com apagar, e "Marcar falta em outro
  dia": escolhe o dia e os blocos. Dia que não é de aula aparece com um aviso ("não é dia desta matéria"), mas deixa marcar,
  porque há reposição. "Mudar o limite" grava `absence_limit`.
- **Anotações:** as notas e conteúdos com esta matéria, da mais recente para trás (pelo dia da aula; sem ele, pela criação),
  com as páginas que cada uma liga. O botão principal é **Anotar a aula de hoje** em dia de aula dela: cria a página
  "Contabilidade 14/04/2027" já com a matéria e o dia, e abre no editor com o foco no título. Tocar de novo no mesmo dia abre
  a mesma página, mesmo que ele tenha trocado o título. Fora do dia de aula, o botão é "Nova anotação" (sem dia da aula).
  Título já usado ganha " (2)".
- **Provas e entregas:** todas as tarefas do entregável (inclusive as criadas em Tarefas), abertas primeiro, sem as
  canceladas. O menu de cada uma tem "Vale nota", que abre a janela já preenchida.
- **Sobre a matéria:** professor, sala, links e os livros. "Escolher em Livros" busca entre os livros dele e marca a matéria
  no livro; um livro fica em uma matéria por vez, e escolher um que já está em outra avisa e muda.
- **Excluir** diz o que some (faltas e notas) e o que fica (as tarefas em Tarefas e as anotações no Conhecimento, sem a
  matéria). Excluir o semestre faz o mesmo com todas, e oferece, desligada, a opção de apagar também o projeto e as tarefas
  dele, com a contagem.

## No Conhecimento (entrega 1)

- **A página** (nota, conteúdo e livro) ganha o campo "Matéria", que só aparece quando existe alguma matéria: escolher entre
  elas (as do semestre atual primeiro), tirar, ou abrir a matéria. Com matéria, a nota ganha também "Aula de", o dia.
- **Conceitos** ganha o filtro "Matéria" (Todas, Sem matéria, cada uma) e o nome curto na linha. Só aparece se existir
  alguma. As anotações das aulas entram na lista junto com os conceitos; "Sem matéria" mostra só os outros.
- **Second Brain:** cada matéria com ao menos uma página vira um ponto, com forma própria (hexágono) e no mesmo cinza dos
  outros, ligado às páginas dela. Clicar seleciona; abrir vai para a matéria. O filtro de tipos ganha "Matérias". O tamanho
  do ponto segue o número de ligações, como os outros. O ponto não conta em "N páginas".
- No grafo pequeno de cada página, a matéria aparece como vizinha.
- `TipoDePagina` não muda (é o que o banco aceita): o grafo passa a usar um tipo de ponto mais largo, com `materia`.

## Entrega 2: Curso, Créditos e Fechar o semestre

- **Curso** usa `college_curriculum`, uma linha por matéria da grade (código, nomes, tipo, créditos, semestre ideal, códigos
  que ela pede, "quero fazer"). Na primeira vez, um botão "Trazer a grade de Administração noturno" grava a de
  `lib/grade.ts`; daí em diante tudo se edita. Feita ou cursando sai de `college_courses` pelo código.
  Obrigatórias em mapa de 10 semestres (tocar mostra o que vem antes e o que ela destrava, em cadeia); eletivas e livres em
  lista com a marca de "quero fazer". "Montar o semestre" passa a ler daqui.
- **Fechar o semestre:** no menu de Semestre, depois do último dia de aula. Mostra cada matéria com a nota final já
  preenchida pela média e o resultado sugerido (aprovada com 5,0 ou mais e dentro do limite de faltas), tudo editável, porque
  a recuperação muda a nota. Grava numa função só e oferece concluir o projeto em Tarefas (`conclude_project`).
- **Créditos:** quanto falta de obrigatórias (118 créditos-aula), eletivas (14), livres (16) e atividades complementares
  (60 h); só matéria aprovada conta. Atividades em `college_activities` (nome, dia, horas, situação: falta pedir, pedida ou
  aceita; só aceita conta). Histórico por semestre com a média ponderada pelos créditos, reprovações incluídas. Reta final
  (Metodologia, TCC I, Estágio, TCC II) e as horas de extensão, que já vêm dentro das obrigatórias. Os totais ficam em
  `college_degree` e se editam.

## Dados que vêm prontos

Tudo de fontes oficiais lidas em 25/12/2026 e conferidas de novo em 26/12/2026, com o endereço num comentário no arquivo. Conferir de novo com a fonte antes de
publicar, porque a FEA ainda pode mudar turmas e horários:

- Grade, válida de 01/01/2027: https://uspdigital.usp.br/jupiterweb/listarGradeCurricular?codcg=12&codcur=12012&codhab=4&tipo=N
- Horário de 2027/1 (versão de 09/11/2026): https://www.fea.usp.br/sites/default/files/editorial-20261119.1/0bfe02aec7c1e6a98fa1e24bcd5bdaa706b1ab2a741cf3a136b5c08393d0d68c.pdf
  (o arquivo está em https://www.fea.usp.br/administracao/graduacao; a página `grade-horaria/noturno` ainda mostra 2026/2)
- Calendário: https://prg.usp.br/wp-content/uploads/Calendario-Escolar-2027.pdf

Calendário de 2027. Aulas:
01/03 a 07/07 e 02/08 a 13/12. Sem aula: 22 a 27/03, 21/04, 01/05, 27 a 29/05; 06 a 11/09, 11 e 12/10, 28 a 30/10, 01 e
02/11, 15/11, 20/11.

1º semestre de 2027 (cada bloco é 19:30 às 21:10 ou 21:20 às 23:00):

| Matéria | Créditos | Turmas |
|---|---|---|
| EAD0912 Administração | 4 + 2 | 21 e 22: sexta, os dois blocos |
| EAC0111 Fundamentos de Contabilidade | 4 | 29 e 30: quarta, os dois blocos |
| EAE0110 Fundamentos de Microeconomia | 4 | 29: segunda, os dois blocos |
| MAC0113 Introdução à Computação para Ciências Humanas | 4 | 21: terça 19:30 e quinta 21:20; 22: terça 21:20 e quinta 19:30 |
| MAT0103 Matemática para Administração e Contabilidade | 4 | 21: terça 21:20 e quinta 19:30; 22: terça 19:30 e quinta 21:20 |

As 35 obrigatórias (118 créditos-aula). As optativas entram na entrega 2.

| Sem. | Código | Matéria | Nome curto | Aula + trab. | Pede antes |
|---|---|---|---|---|---|
| 1 | EAD0912 | Administração | Administração | 4 + 2 | — |
| 1 | EAC0111 | Fundamentos de Contabilidade | Contabilidade | 4 + 0 | — |
| 1 | EAE0110 | Fundamentos de Microeconomia | Microeconomia | 4 + 0 | — |
| 1 | MAC0113 | Introdução à Computação para Ciências Humanas | Computação | 4 + 0 | — |
| 1 | MAT0103 | Matemática para Administração e Contabilidade | Matemática | 4 + 0 | — |
| 2 | EAC0205 | Custos para Decisão e Controle | Custos | 4 + 0 | EAC0111 |
| 2 | EAE0111 | Fundamentos de Macroeconomia | Macroeconomia | 4 + 0 | EAE0110 |
| 2 | MAE0116 | Noções de Estatística | Estatística | 4 + 0 | — |
| 2 | EAD0616 | Teoria das Organizações | Teoria das Organizações | 2 + 1 | — |
| 2 | EAD0745 | Marketing I: Conceitos e Estratégias | Marketing I | 4 + 0 | — |
| 3 | DFD0123 | Instituições de Direito | Instituições de Direito | 4 + 0 | — |
| 3 | EAD0831 | Mercados Financeiros e Matemática Financeira | Mercados Financeiros | 4 + 0 | — |
| 3 | EAD0746 | Marketing II | Marketing II | 4 + 2 | EAD0745 |
| 3 | EAD0756 | Modelos Matemáticos e Estatísticos para Decisão | Modelos para Decisão | 4 + 0 | MAT0103, MAE0116 |
| 3 | EAD0757 | Tecnologias Digitais nas Organizações | Tecnologias Digitais | 4 + 0 | — |
| 4 | EAD0611 | Estratégia Empresarial | Estratégia Empresarial | 4 + 0 | EAD0616 |
| 4 | EAD0627 | Organizações e Sociedade | Organizações e Sociedade | 4 + 0 | — |
| 4 | EAD0767 | Gestão de Operações | Operações | 4 + 0 | MAT0103, MAE0116 |
| 4 | EAD0832 | Finanças Corporativas | Finanças Corporativas | 4 + 0 | EAD0831, EAC0205 |
| 4 | DTB0603 | Direito do Trabalho | Direito do Trabalho | 2 + 0 | — |
| 4 | PST0294 | Introdução à Psicologia | Psicologia | 2 + 0 | — |
| 5 | EAD0617 | Execução da Estratégia: Estrutura e Avaliação | Execução da Estratégia | 2 + 0 | EAD0611 |
| 5 | EAD0622 | Gestão de Pessoas | Gestão de Pessoas | 4 + 0 | EAD0627 |
| 5 | EAD0675 | Economia Aplicada para Empresas | Economia para Empresas | 4 + 0 | EAE0110 |
| 5 | EAD0791 | Ética e Organizações | Ética e Organizações | 2 + 1 | — |
| 6 | EAD0668 | Logística e Cadeia de Suprimentos | Logística | 4 + 0 | EAD0767 |
| 6 | EAD0679 | Mercados e Macroambiente | Mercados e Macroambiente | 4 + 0 | EAE0110, EAE0111 |
| 6 | EAD0904 | Solução de Problemas em Negócios | Solução de Problemas | 4 + 2 | EAD0756, EAD0757 |
| 7 | DEF0261 | Legislação Tributária | Legislação Tributária | 2 + 0 | — |
| 7 | EAD0376 | Economia da Estratégia | Economia da Estratégia | 4 + 0 | EAD0675, EAD0679 |
| 8 | 1201201 | Empreendedorismo e Inovação | Empreendedorismo e Inovação | 4 + 6 | — |
| 8 | EAD0911 | Metodologia da Pesquisa Científica | Metodologia da Pesquisa | 1 + 1 | — |
| 9 | EAD0600 | Trabalho de Conclusão de Curso I | TCC I | 2 + 6 | EAD0911 |
| 9 | EAD0604 | Estágio Supervisionado | Estágio | 1 + 5 | — |
| 10 | EAD0601 | Trabalho de Conclusão de Curso II | TCC II | 2 + 6 | EAD0600 |

## Casos de borda

- **Mudou de turma no meio:** editar o horário não mexe nas faltas já marcadas.
- **Falta marcada e depois o dia virou sem aula:** a falta fica; ele apaga se quiser.
- **Tarefa movida para outro projeto em Tarefas:** sai de "Provas e entregas"; se era de uma avaliação, ela continua em
  Notas, com o peso, a nota e a data da tarefa, e editar a avaliação não puxa a tarefa de volta.
- **Projeto concluído em Tarefas antes da hora:** as tarefas abertas foram canceladas lá. Reabrir o projeto não as traz de
  volta; as que valem nota voltam pelo "Voltar a valer" da matéria.
- **Matéria trancada:** sai de Hoje, da semana, dos créditos e das próximas datas; tudo dela fica guardado.
- **Virou a meia-noite com o app aberto:** o "hoje" acompanha (`useToday`).
- **Falhou ao gravar uma falta:** a marca volta atrás com o aviso de sempre; nunca fica na tela uma falta que não gravou.

## Testes

- As contas: faltas (4, 2, 1 e 0 créditos; dia com 2 aulas e com 1; horário longo dividido em duas; limite mudado; no
  limite e acima), nota (os números do mockup: 6,5 com 40% pede 4,0; 9,0 com 10% pede 4,6; 4,0 com 35% pede 5,6), dia de aula, semestre atual, choque de horário.
- Os dados prontos: 35 obrigatórias somando 118 créditos-aula, códigos únicos, todo código pedido existe na grade, as turmas
  do 1º semestre sem choque quando Computação e Matemática são da mesma turma.
- O SQL no PGlite, com as migrations de Tarefas e do Conhecimento antes: `college_start_term` inteiro ou nada, ligar de novo
  sem duplicar, trazer de volta as provas depois de apagar o projeto, uma tarefa que passa a valer nota e deixa de valer sem
  duplicar, editar o peso de uma tarefa movida, os nomes que acompanham, a nota que conclui a tarefa,
  apagar projeto, matéria e semestre sem apagar página, RLS entre dois usuários e a recusa em frase.
- As telas: marcar e desfazer a falta nas três formas, um dia com três aulas, os avisos de projeto apagado,
  pausado e concluído, "Anotar a aula de hoje" duas vezes no mesmo dia, montar com choque.

## Escolhas minhas (dá para mudar)

1. A falta conta por aula, não por dia, e o limite sai dos créditos.
2. A área em Tarefas se chama "Faculdade" e o projeto, "FEA · 1º semestre de 2027".
3. "Próximas provas e entregas" mostra só tarefa com prazo; as sem prazo ficam na página da matéria.
4. O título da anotação nasce como "Contabilidade 14/04/2027", para dar para trocar depois ou deixar assim.
5. As anotações das aulas aparecem em Conceitos junto com o resto, com um filtro para separar.
6. Um livro fica em uma matéria por vez.
7. A senha do Júpiter nunca é pedida.
8. Se ele apagar o projeto do semestre em Tarefas, um botão traz de volta as provas e os trabalhos que valem nota, mas não as
   entregas sem nota.

## Não confirmado

- **Quanto vale cada aula na presença.** O regimento diz que 1 crédito-aula são 15 horas e que a presença mínima é 70%. Se a
  FEA conta cada bloco de 1h40 como 2 horas, 4 créditos são 30 aulas e 9 faltas; se conta 1h40 mesmo, são 36 aulas e 10
  faltas. O Flow usa a menor. Conferir com o professor na primeira semana; se for outra, muda-se o limite na matéria.
- O que a FEA aceita como atividade complementar e a regra da recuperação (entrega 2).
- Se a média ponderada do Júpiter usa só créditos-aula ou soma os de trabalho (entrega 2).
- A turma dele, que sai na matrícula.

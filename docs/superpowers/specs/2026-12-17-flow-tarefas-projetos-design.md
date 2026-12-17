# Tarefas & Projetos — desenho (Fase 1, parte 1)

17/12/2026. Decidido com o Lucas na conversa. O que é escolha minha está marcado como **chamada minha**;
ele viu essas chamadas e não corrigiu, mas confira na leitura.

## Por quê

O Flow ganha agora o seu segundo pedaço de uso diário, depois de Finanças: organizar o que o Lucas tem
para fazer. A referência é o Vorne OS, o sistema da empresa dele, cujas tarefas ele usa todo dia e quer
"dar uma boa copiada". A diferença está nos projetos: no Vorne eles são de cliente (entregas com aceite,
equipe, valor a receber); aqui são pessoais, como "Organizar a faculdade", e bem mais leves.

A visão que ele descreveu para a vida diária: os **hábitos** são a base de todo dia (meditar, ler a
Bíblia, almoçar) e as **tarefas** são "as coisas que eu coloco acima disso". Tudo interligado: o hábito
de meditar grava o tempo em Métricas; o de ler a Bíblia abre a anotação em Conhecimento.

## Como a Fase 1 ficou dividida

A Fase 1 do roteiro cresceu (os hábitos vieram da Fase 3) e foi dividida em quatro partes, cada uma com
o seu desenho e o seu plano, nesta ordem:

1. **Tarefas, Projetos e Áreas** — este documento.
2. **Hábitos, Métricas e o cronômetro** — juntos, porque um hábito precisa saber em qual métrica grava.
3. **Hoje** — os hábitos do dia por manhã, tarde e noite, as tarefas do dia e a % feita.
4. **Inbox** — a captura rápida; pode ir junto com o MCP (Fase 2).

O que já se sabe das partes 2 a 4 está no fim, para quem construir esta parte não fechar portas.

## Metas

- Tela **Tarefas** com lista agrupada pela data de quando fazer e quadro por situação, painel lateral de
  detalhe que salva sozinho e criação rápida (digitar e Enter).
- Tarefa com título, situação, prioridade, **quando fazer**, **prazo**, repetir, área, projeto,
  descrição e checklist.
- **Tarefa que se repete**: ao marcar como feita, a próxima nasce sozinha (o cabeleireiro a cada 5 semanas).
- **Áreas** dentro de Tarefas e de Projetos, como filtro, sem tela própria.
- Tela **Projetos** com cartões e a página de um projeto aberto com as tarefas dele.
- Menu: o espaço Tarefas & Projetos fica com Tarefas, Hábitos e Projetos; "Hábitos & Métricas" vira
  "Métricas".
- Três peças base novas, reaproveitadas pelos Hábitos e por módulos futuros: lista agrupada, quadro de
  arrastar e painel lateral.

## Não-metas

- Hábitos, Métricas, cronômetro, Hoje e Inbox (partes 2 a 4).
- Calendário de tarefas: vai para a Agenda (Fase 6), que junta tarefas, contas e compromissos.
- Ferramentas no MCP (Fase 2). O banco já fica pronto para elas (a repetição roda no banco).
- Do Vorne, fica de fora: responsável e participantes, membros e equipe, entregas e aceite, anéis e
  valores, Produto/BU e frentes, dependências entre tarefas, histórico de eventos, critério de aceite,
  esforço P/M/G, status Bloqueado e Em validação, limite de 3 em andamento.
- Avisos (push) de prazo de tarefa. Pode vir depois, pelo sistema de notificações que já existe.
- Tarefas no Ctrl+K (a busca de dados). Pode vir depois.
- Ligação com a tela FEA USP (Fase 5).

## Antimetas (falhou, mesmo que "funcione")

- Criar uma tarefa pede mais do que digitar o título e Enter.
- Uma tarefa repetida que duplica (marcar, desmarcar e marcar de novo gera duas "próximas") ou que some.
- Uma tarefa de hoje que aparece em "amanhã" (ou o contrário) por causa de fuso horário.
- O painel lateral perde o que foi digitado, ou falha calado ao salvar.
- Finanças muda de comportamento ou um endereço antigo para de funcionar.
- Cor nova fora das regras do design system, ou cor por área.

## Abordagens

1. **Escrever do zero no Flow, copiando o comportamento do Vorne** — escolhida pelo Lucas. Tabelas novas
   só dele, telas no módulo `tarefas`, peças base novas. Do Vorne vem a lógica pequena que já funciona
   (texto do prazo, ordem, checklist, arrastar). Mais trabalho que copiar, mas nasce no visual do Flow e
   sem resto de empresa.
2. **Copiar os arquivos do Vorne e podar** — descartada. O código de lá está amarrado em BU, frente,
   responsável, participantes, dependências e eventos, e usa Tailwind 3 e outro visual (o Flow tem testes
   que barram cor escrita à mão). Podar dá quase o mesmo trabalho e deixa sobras.
3. **Um motor único de "itens"** para tarefas, hábitos e coleções — descartada. Hábito tem outra regra
   (marca por dia, sem situação) e isso complicaria tudo para pouco ganho.

## Decisões do Lucas

- Duas datas na tarefa, **quando fazer** e **prazo**, as duas opcionais. Exemplo dele: o trabalho de
  Macro vence dia 20, mas ele quer fazer dia 18; no dia 18 ele aparece em Hoje.
- Projeto leve: "Organizar a faculdade", "não tão robusto quanto no Vorne".
- Área dentro de Tarefas ("isso deveria ser dentro de tarefas já"), sem tela própria.
- Hábitos ficam no espaço Tarefas & Projetos, numa tela ao lado de Tarefas, com a mesma cara. O nome do
  espaço continua Tarefas & Projetos.
- Escrever do zero (abordagem 1).
- Tarefas de projeto **Pausado** saem de Tarefas (e do Hoje, na parte 3) e só aparecem dentro do projeto,
  até ele ser retomado. Planejado e Em andamento aparecem normalmente.
- **Concluir** um projeto com tarefas abertas avisa quantas são e, confirmando, cancela as que sobraram
  (uma tarefa repetida para de se repetir).
- Tarefas **e hábitos** em quadro (kanban) também, além da lista.

## Chamadas minhas

- Situação da tarefa: **A fazer, Fazendo, Feito** e **Cancelado** (escondido).
- Prioridade **Baixa, Média, Alta**, padrão Média; só a Alta aparece marcada na lista.
- Tarefa repetida conta a partir do dia em que foi feita (o cabeleireiro é "5 semanas depois do último
  corte"). O que repete em data fixa, como contas, já mora na Agenda de pagamentos de Finanças.
- A área do projeto vale para as tarefas dele.
- Áreas sem cor (regra do design system: cor de entidade não aparece na tela).
- Endereços: Tarefas `/tarefas`, Projetos `/tarefas/projetos`, um projeto `/tarefas/projetos/:id`,
  Hábitos `/habitos`, Métricas `/metricas` (o antigo `/habitos/metricas` deixa de existir; nada
  apontava para ele, era uma tela em breve).
- Fechar uma tarefa (feita ou cancelada) grava a hora em `completed_at`; não há coluna própria para
  cancelada.
- Progresso do projeto conta todas as tarefas dele desde sempre, menos as canceladas; cada volta de uma
  tarefa repetida conta como uma tarefa. "Ver todas as feitas" no fim das Feitas recentes busca as mais
  antigas (como o "Concluídas antigas" do Vorne).

## O banco

Migration nova em `supabase/migrations/` (o Lucas aplica no SQL Editor antes de publicar o app), numa
transação só, no molde das outras. Todas as tabelas: `user_id uuid not null default auth.uid()`
referenciando `auth.users` com `on delete cascade`, RLS ligada com as quatro políticas
`user_id = auth.uid()` (select, insert, update, delete, `to authenticated`), `created_at` e
`updated_at` com o `set_updated_at_timestamp` que já existe. Nada de `family_id`.

**`areas`**
- `name text` (1 a 40 caracteres, sem espaço nas pontas), `position int` (ordem na fileira de áreas).
- Nome único por usuário, sem diferenciar maiúscula.

**`projects`**
- `name text` (1 a 120), `description text` (opcional), `area_id` → `areas` com `on delete set null`
  (a área é obrigatória no formulário, não no banco: apagar uma área deixa o projeto sem área, e a tela
  pede para escolher outra).
- `status text`: `planejado`, `em_andamento`, `pausado`, `concluido`. Padrão `em_andamento`.
- `due_date date` (prazo, opcional), `completed_at timestamptz` (gravado pelo banco quando vai para
  `concluido`, limpo quando sai).
- `links jsonb` não nulo, padrão `[]`: lista de `{ "label": text, "url": text }`.

**`tasks`**
- `title text` (1 a 200), `description text` (opcional).
- `status text`: `a_fazer`, `fazendo`, `feito`, `cancelado`. Padrão `a_fazer`.
- `priority text`: `baixa`, `media`, `alta`. Padrão `media`.
- `do_date date` (quando fazer) e `due_date date` (prazo), ambas opcionais. Só data, sem hora.
- `area_id` → `areas` (`on delete set null`), `project_id` → `projects` (`on delete cascade`: apagar um
  projeto apaga as tarefas dele, e a tela avisa quantas antes).
- `repeat_every int` (1 a 365) e `repeat_unit text` (`dia`, `semana`, `mes`, `ano`): os dois vazios ou
  os dois preenchidos.
- `repeated_from_id` → `tasks` (`on delete set null`), com índice único quando não nulo: é o que impede
  duas "próximas" da mesma tarefa.
- `completed_at timestamptz`: gravado pelo banco quando vai para `feito` ou `cancelado` (é o "fechada
  em"), limpo quando volta a `a_fazer` ou `fazendo`.
- A área gravada numa tarefa de projeto não manda: vale a do projeto. Se a tarefa sai do projeto, fica
  com a área que estava gravada nela.

**`task_checklist_items`**
- `task_id` → `tasks` (`on delete cascade`), `content text` (1 a 300), `done boolean` padrão falso,
  `position int`.
- A política de insert e update também confere que a tarefa é do usuário.

**A repetição, no banco** (função e gatilho em `tasks`, rodando com os direitos de quem chama, para a RLS
valer):
- Quando uma tarefa com repetição vai para `feito` e ainda não tem "próxima" (nenhuma tarefa com
  `repeated_from_id` igual ao seu id), o banco cria a próxima: mesmo título, descrição, prioridade, área,
  projeto e repetição, situação `a_fazer`, o checklist copiado com tudo desmarcado, `repeated_from_id`
  apontando para a anterior.
- As datas contam do dia em que foi feita (`completed_at`, no fuso de São Paulo):
  - tinha quando fazer: a próxima faz em dia feito + intervalo; se tinha prazo também, o prazo da
    próxima mantém a mesma distância do quando fazer;
  - só tinha prazo: o próximo prazo é dia feito + intervalo;
  - não tinha data: a próxima faz em dia feito + intervalo.
- Quando a tarefa sai de `feito` (desmarcou) e a próxima ainda está em `a_fazer`, o banco apaga a
  próxima. Marcar de novo cria de novo. Se a próxima já andou (fazendo, feita), fica.
- Cancelar uma tarefa repetida não cria a próxima: encerra a série.
- A próxima leva o `user_id` da anterior (não o `auth.uid()` padrão), para funcionar igual pelo MCP.

**O que o app lê.** Em Tarefas, de uma vez (é o volume de uma pessoa): áreas, projetos, tarefas abertas,
tarefas fechadas nos últimos 14 dias e os checklists delas. O fim de "Feitas recentes" tem "Ver todas as
feitas", que busca as mais antigas. Os números de progresso (cartão e página do projeto) contam todas as
tarefas do projeto desde sempre, numa leitura própria. A página de um projeto lê todas as tarefas dele.

**Progresso de um projeto** = feitas ÷ (todas menos canceladas). Cada volta de uma tarefa repetida conta
como uma tarefa (a feita conta como feita, a próxima como aberta).

## As telas

### Menu (`navigation.ts`)

- Espaço **Tarefas & Projetos**: Tarefas (`/tarefas`, pronto), Hábitos (`/habitos`, em breve, Fase 1) e
  Projetos (`/tarefas/projetos`, pronto). A linha de Áreas sai do mapa.
- O espaço "Hábitos & Métricas" passa a se chamar **Métricas**, com uma tela só (Métricas, `/metricas`,
  em breve, Fase 1), e por isso vira link direto.
- Textos de "O que vai ter aqui" de Hábitos e Métricas atualizados com o que está no fim deste documento.
- O título do cabeçalho em `/tarefas/projetos/:id` é "Projetos" (tela-mãe, como em Cartões).

### Fileira de áreas

Nas telas Tarefas e Projetos, abaixo do topo, uma fileira de pílulas: **Todas**, uma por área (na ordem
de `position`) e **+**. A pílula da área escolhida fica ativa (o branco da interface). No celular, a
fileira rola de lado. O **+** abre um balão "Áreas": criar (campo e Enter), renomear, mudar a ordem e
apagar. Apagar confirma dizendo quantas tarefas e projetos ficam sem área. A área escolhida vale nas duas
telas e fica salva no aparelho.

A tarefa de um projeto pertence à área do projeto: o filtro de área mostra as tarefas soltas da área e as
tarefas dos projetos da área.

### Tarefas (`/tarefas`)

```
Tarefas                                [Lista | Quadro]   [+ Nova tarefa]
[Todas] [Faculdade] [Casa] [Saúde] [+]          [Projeto ▾] [Buscar…]
Atrasadas (1)
  ○ Pagar taxa da USP            Faculdade · prazo venceu há 2 dias
Hoje (2)
  ◐ Ler cap. 4 de Macro          Organizar a faculdade · prazo 20/12 · 1/3
  ○ Cabeleireiro  ↻              Casa · a cada 5 semanas
Amanhã · Próximos 7 dias · Depois · Sem data
Feitas recentes ▸
```

- **Topo**: Lista ou Quadro (`SegmentedControl`, escolha salva no aparelho) e "Nova tarefa". Abaixo, a
  fileira de áreas, o filtro de projeto (Todos, Sem projeto, cada projeto Em andamento ou Planejado) e a
  busca pelo título.
- Tarefas de projeto Pausado ou Concluído não aparecem aqui (só dentro do projeto). As canceladas na
  conclusão de um projeto também não entram em "Feitas recentes".
- **Lista**, agrupada pela data de referência (quando fazer; sem ela, o prazo), com "hoje" sendo o dia
  local do aparelho (`useToday`):
  - **Atrasadas**: prazo antes de hoje.
  - **Hoje**: quando fazer até hoje (o que ficou de ontem rola para hoje, com "desde 15/12") ou prazo hoje.
  - **Amanhã**, **Próximos 7 dias**, **Depois**, **Sem data**.
  - **Feitas recentes**, recolhida: feitas e canceladas dos últimos 14 dias, riscadas, e no fim "Ver
    todas as feitas".
  - Grupo vazio não aparece. Dentro do grupo: Fazendo primeiro, depois prioridade (Alta antes), depois a
    data, depois a mais antiga.
- **Linha da tarefa**: círculo da situação (○ a fazer, ◐ fazendo; clicar marca como feita), título e uma
  linha de detalhes: projeto ou área, prazo, ↻ se repete, checklist "1/3". Prazo vencido em vermelho
  (negativo), prazo hoje em amarelo (atenção), Alta com um "!" em amarelo. Clicar no título abre o painel.
- **Nova tarefa**: abre um campo no topo da lista ("O que fazer?"). Enter cria e deixa o campo pronto
  para a próxima; Esc fecha. A tarefa nasce com a área e o projeto do filtro em uso e sem datas.
- **Quadro**: colunas A fazer, Fazendo e Feito (feitas dos últimos 14 dias). Arrastar o cartão troca a
  situação, na hora; se o banco recusar, volta e avisa. Arrastar nativo do navegador, como no Vorne
  (`useArrastarKanban`). No celular, o Quadro vira a Lista.
- **Vazio**: `EmptyState` com "Nenhuma tarefa por aqui" e o botão de criar.

### Painel da tarefa

Painel lateral à direita (no celular, tela cheia), aberto por `?tarefa=<id>` no endereço (dá para mandar
o link). Tudo salva sozinho ao sair do campo ou ao escolher; se falhar, avisa e volta o valor.

- Título editável no lugar.
- Situação (A fazer, Fazendo, Feito), Prioridade.
- **Quando fazer** e **Prazo**, cada um com atalhos (Hoje, Amanhã, Próxima semana, Sem data) e o
  calendário. Datas em DD/MM/AAAA. Se o quando fazer cair depois do prazo, um aviso discreto.
- **Repetir**: Não repete, ou "a cada N dias/semanas/meses/anos", com a frase "a próxima nasce N … depois
  de você marcar como feita".
- Área (desligada, mostrando a do projeto, quando a tarefa tem projeto) e Projeto.
- Descrição.
- **Checklist**, como no Vorne: barra de progresso, Enter adiciona, clicar no texto edita, setas sobem e
  descem, X remove, item feito riscado.
- Rodapé: "Criada em DD/MM/AAAA", **Cancelar tarefa** e **Apagar** (com confirmação).

### Projetos (`/tarefas/projetos`)

```
Projetos                    [Ativos | Concluídos]        [+ Novo projeto]
[Todas] [Faculdade] [Casa] [Saúde] [+]
┌ Organizar a faculdade ────────────┐
│ Faculdade · Em andamento           │
│ ████████░░  8 de 12 tarefas        │
│ Próxima: Ler cap. 4 de Macro · hoje│
│ prazo 15/02 · faltam 60 dias       │
└────────────────────────────────────┘
```

- Ativos (planejado, em andamento, pausado) e Concluídos. Ordem: Em andamento, Planejado, Pausado; dentro
  de cada um, o prazo mais perto primeiro. Concluídos pelo mais recente.
- Cartão (`glass-card`): nome, área e situação, barra de tarefas feitas (cor de dado, ciano), a próxima
  tarefa aberta (a de data de referência mais perto) e o prazo com "faltam N dias" ou "atrasado N dias"
  (vermelho).
- **Novo projeto**: diálogo com Nome, Área (obrigatória, com "+ Nova área" ali mesmo), Situação (padrão
  Em andamento), Prazo e Descrição. Criar leva à página do projeto.
- Vazio: `EmptyState` com "Nenhum projeto ainda" e o botão de criar.

### Um projeto aberto (`/tarefas/projetos/:id`)

- `PageHeader` com o nome (o `title`, que vira `h2`), a linha área · situação · prazo, e as ações
  Editar, Concluir (ou Reabrir) e Apagar (a confirmação diz quantas tarefas vão junto). Um link
  "← Projetos". Concluir com tarefas abertas abre a confirmação "Ainda há N tarefas abertas. Concluir
  cancela essas tarefas." Reabrir não desfaz os cancelamentos.
- Projeto pausado mostra um aviso discreto: "Pausado: as tarefas deste projeto não aparecem em Tarefas."
- Progresso "x de y tarefas feitas".
- Descrição e **Links** (rótulo e endereço; adicionar e remover).
- **Tarefas do projeto**: as mesmas Lista e Quadro de Tarefas, já filtradas pelo projeto, com a linha
  "Nova tarefa" (Enter cria no projeto). O painel da tarefa abre aqui também.
- Projeto que não existe: o `EmptyState` com o link para Projetos.

## O código

- Módulo novo `src/modules/tarefas/`: `pages/` (Tarefas, Projetos, Projeto), `components/` (linha da
  tarefa, painel, fileira de áreas, cartão de projeto, diálogos), `lib/` (grupos por data, texto do
  prazo, ordem, área de uma tarefa, frase da repetição) e `hooks/` (leitura e gravação de áreas, projetos,
  tarefas e checklist).
- Rotas no `App.tsx`, importando de `@/modules/tarefas/pages`. Tarefas e Projetos viram `pronto` no mapa.
- Peças base novas em `src/components/base/`, sem nada de tarefa dentro, para os Hábitos usarem:
  - **lista agrupada**: seções com título, contagem e recolher;
  - **quadro**: colunas com arrastar nativo, destaque da coluna de destino e o retorno do soltar;
  - **painel lateral**: o `Sheet` do shadcn (`npx shadcn add sheet`), tela cheia no celular.
- Do Vorne (`Downloads/Trabalho/Vorne OS`), como referência de comportamento, não para copiar arquivo:
  `src/utils/projetos.ts` (`descreverPrazo`, `diasRestantes`), `src/utils/tarefas.ts` (ordem e grupos),
  `src/hooks/useArrastarKanban.ts` e o checklist de `src/components/projetos/TaskSheet.tsx`.
- Cores só pelas regras do design system: vermelho = prazo vencido, amarelo = prazo hoje e prioridade
  Alta, ciano = barra de progresso, o resto preto, branco e cinza.
- `docs/roteiro.md` atualizado: a Fase 1 com as quatro partes, a Fase 3 com Esportes e o resto das
  métricas, e a dúvida "como registrar as horas" respondida (cronômetro). O CLAUDE.md ganha o módulo
  `tarefas` e as tabelas novas.

**Testes** (no molde dos que existem):
- `lib`: grupos por data nas bordas (ontem, hoje, amanhã, 7 e 8 dias, só prazo, quando fazer passado),
  texto do prazo, ordem dentro do grupo, área de uma tarefa de projeto.
- Migration (leitura do SQL): tabelas, RLS com as quatro políticas, checagens, o índice único de
  `repeated_from_id`, o gatilho de repetição.
- Mapa: Áreas saiu, Hábitos no espaço de Tarefas, o espaço Métricas com uma tela.
- Estrutura: o módulo existe, as telas não têm `h1`, abas só pelo `SegmentedControl`.

## Como conferir

- No menu, Tarefas & Projetos mostra Tarefas, Hábitos (em breve) e Projetos; Métricas é um link direto
  para a tela Em breve.
- Criar a área Faculdade pelo +, um projeto "Organizar a faculdade" nela e três tarefas no projeto com
  Enter. O filtro Faculdade mostra as três em Tarefas.
- Uma tarefa com quando fazer hoje e prazo daqui a 3 dias aparece em Hoje; uma com só prazo ontem, em
  Atrasadas, em vermelho.
- "Cabeleireiro", a cada 5 semanas, sem data: marcar como feita cria a próxima para daqui a 35 dias.
  Desmarcar apaga a próxima; marcar de novo cria uma só.
- Arrastar uma tarefa de A fazer para Fazendo no Quadro; recarregar e ela continua lá.
- O checklist do painel funciona com Enter, edição, setas e X; a linha mostra "1/3".
- Pausar o projeto tira as tarefas dele de Tarefas; retomar traz de volta. Concluir um projeto com 2
  tarefas abertas avisa "2 tarefas abertas" e, confirmando, cancela as duas.
- No celular: a fileira de áreas rola, o Quadro vira Lista, o painel ocupa a tela.
- Finanças abre e funciona como antes.

## O que já se sabe das próximas partes

**Parte 2 — Hábitos, Métricas e cronômetro.** Hábito: os dias da semana em que se repete e a parte do dia
(manhã, tarde, noite); sem prioridade. Exemplos: meditar, ler a Bíblia, almoçar. A tela Hábitos fica ao
lado de Tarefas, com a mesma cara. Um hábito pode ter uma ação no cartão:
- **Meditar** tem uma aba própria em Hábitos: "Meditar" liga o cronômetro; ao terminar, o tempo vai para a
  métrica do dia (minutos de meditação) e o hábito fica marcado como feito.
- **Ler a Bíblia** tem um botão que abre Conhecimento > Aprendizado > Bíblia para anotar o que estudou
  (quando essa tela existir, na Fase 5).
- **Trabalho e estudo** usam o mesmo cronômetro: liga quando começa, desliga quando para, e as horas do dia
  vão para Métricas.
Métricas fica com o que se mede em número; meditação e leitura, que o roteiro punha como métricas, viram
hábitos ligados a uma métrica. Os hábitos também têm **lista e quadro** (pedido do Lucas, 17/12): o
quadro natural é por parte do dia (Manhã, Tarde, Noite), a confirmar no desenho da parte 2. Por isso o
quadro desta parte nasce como peça base sem nada de tarefa dentro.

**Parte 3 — Hoje.** Os hábitos do dia por manhã, tarde e noite, as tarefas do dia (quando fazer até hoje,
prazo hoje, atrasadas) e a % do que foi feito. Vira a tela de entrada do app.

**Parte 4 — Inbox.** Captura rápida, organizada depois em tarefa, nota ou item de coleção.

## O que fica com quem constrói

Ícones, textos exatos, animação de marcar como feita, nomes dos componentes e arquivos, o tamanho dos
cartões e do painel, o desenho do balão de áreas, e a ordem fina das colunas da migration.

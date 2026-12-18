# Hábitos, Métricas e cronômetro — desenho (Fase 1, parte 2)

18/12/2026. Decidido com o Lucas na conversa. O que é escolha minha está marcado como **chamada minha**
e listado em "Chamadas minhas"; confira na leitura.

## Por quê

Os hábitos são a base de todo dia do Lucas (meditar, ler a Bíblia, almoçar); as tarefas, publicadas na
parte 1, são "as coisas que eu coloco acima disso". Métricas são os números do dia que ele quer que se
meçam sozinhos: horas de trabalho e de estudo e minutos de meditação. A ideia que ele repetiu é "tudo
muito interligado": meditar no cronômetro já grava os minutos em Métricas e já marca o hábito como feito.

Trabalhar e estudar **não** são hábitos. Nas palavras dele, são "coisas já do dia, tipo tomar banho": não
ganham cartão de hábito, só o cronômetro, e moram em Métricas.

A parte 3 (Hoje) vai juntar os hábitos do dia e as tarefas do dia numa tela só. Esta parte deixa no banco
e no código o que ela vai ler.

## Metas

- Tela **Hábitos** (`/habitos`), ao lado de Tarefas e com a mesma cara: lista dos hábitos de hoje por
  parte do dia, quadro do dia, painel lateral do hábito, criar, editar, arquivar e apagar.
- Aba **Meditar** dentro de Hábitos: cronômetro grande, livre ou com um tempo escolhido. Ao terminar, os
  minutos vão para Métricas e o hábito de meditar fica feito.
- Tela **Métricas** (`/metricas`): cronômetros de trabalho e de estudo, minutos de meditação, totais do dia
  e da semana, gráfico da semana e as sessões do dia, que se corrigem e se lançam à mão.
- **Selo do cronômetro** no menu enquanto um cronômetro roda: mostra qual e há quanto tempo, e para de
  qualquer tela.
- O banco: hábitos, a marcação de cada hábito em cada dia e os registros de Métricas (abordagem 1).

## Não-metas

- Sequência de dias (streak), dieta, peso, % de gordura, esportes: Fase 3.
- A tela Hoje (parte 3), o Inbox (parte 4) e as ferramentas no MCP (Fase 2).
- A anotação da Bíblia em Conhecimento > Aprendizado: Fase 5. Aqui o botão só leva para a tela "Em breve"
  de Aprendizado.
- Aviso por notificação no fim da meditação com o celular bloqueado.
- Lembrete de hábito (notificação na hora de fazer).
- Hábito com quantidade (copos de água), feito várias vezes no dia ou em mais de uma parte do dia.
- "Pular" um hábito no dia (hoje não vou): o dia só fica feito ou não feito.

## Antimetas (falhou, mesmo que "funcione")

- O cronômetro perde o tempo quando o app fecha, o celular bloqueia ou ele troca de aparelho.
- Dois cronômetros rodando sem querer e as horas contadas em dobro.
- Um hábito marcado no dia errado por causa do fuso ou da virada da meia-noite.
- Trabalho e estudo aparecendo como cartão de hábito.
- Hábitos com outra cara: a tela tem que parecer irmã de Tarefas.

## Abordagens

1. **Um lugar só para os registros de Métricas** — escolhida pelo Lucas. Cada sessão de cronômetro é um
   registro com início e fim; o cronômetro rodando é um registro ainda sem fim, por isso sobrevive a fechar
   o app e aparece em qualquer aparelho. Na Fase 3, peso, % de gordura e dieta entram no mesmo lugar como
   tipos novos, sem tabela nova. Custo: um pouco mais de regra agora (registro com ou sem início e fim).
2. **Tabela própria só para as sessões do cronômetro** — mais simples hoje; na Fase 3 o resto ganha outra
   tabela e a tela de Métricas junta várias fontes. Descartada.
3. **Só o total do dia** ("trabalho: 6h10 em 18/12") — não deixa corrigir uma sessão esquecida nem saber a
   que horas trabalhou, e o cronômetro rodando precisaria de outro lugar. Descartada.

Nas três, os hábitos têm tabela própria com a marcação de cada dia: não reaproveitam as tarefas (o "motor
único de itens" já foi descartado na parte 1, a regra é outra).

## Decisões do Lucas

- Hábito tem os **dias da semana** em que se repete e a **parte do dia** (manhã, tarde ou noite). Sem
  prioridade. Exemplos: meditar, ler a Bíblia, almoçar.
- Hábitos ficam no espaço Tarefas & Projetos, numa tela ao lado de Tarefas, com a mesma cara, em **lista e
  quadro**.
- O **quadro** dos hábitos é o dia de hoje, em três colunas: A fazer, Em andamento e Feito ("B, mas deve
  ter também o Em andamento"). As cores são as do quadro de Tarefas.
- **Meditar** tem uma aba própria em Hábitos, com cronômetro **livre, com a opção de escolher um tempo**.
  Ao terminar, o tempo vai para Métricas e o hábito fica feito.
- **Ler a Bíblia** tem um botão no cartão que abre Conhecimento > Aprendizado > Bíblia para anotar o que
  estudou, quando essa tela existir (Fase 5).
- **Trabalho e estudo** não são hábitos: sem cartão, só o cronômetro, em Métricas.
- Registros de Métricas num lugar só (abordagem 1).

## Chamadas minhas

1. A coluna do meio do quadro de Hábitos se chama **"Fazendo"**, como a situação das tarefas já se chama
   em todo o módulo de Tarefas (quadro, painel), para as duas telas falarem igual. O Lucas disse "Em
   andamento"; perguntei qual nome usar nas duas e ele ainda não escolheu. "Em andamento" em Tarefas hoje é
   a situação de um **projeto**, que não muda. Trocar o nome é um texto.
2. **Um cronômetro por vez**, contando os três (trabalho, estudo e meditação). Ligar outro para o que está
   rodando no mesmo instante e avisa ("Trabalho parado: 2h15"). O banco garante: não aceita dois rodando.
3. **Selo no menu** com o cronômetro rodando, e dá para parar dali de qualquer tela.
4. **Corrigir e lançar à mão** em Métricas: mudar a hora de início e de fim de uma sessão, apagar, e lançar
   um tempo sem cronômetro ("estudei 2h hoje").
5. Uma sessão conta no **dia em que começou**, no fuso de São Paulo (estudar das 23h à 1h conta tudo no
   primeiro dia).
6. **Meditação com tempo termina sozinha** no tempo escolhido: toca um sino suave, vibra onde der, e grava
   o tempo escolhido, mesmo que o app só seja aberto depois. A tela fica acesa enquanto conta, onde o
   aparelho deixar. Livre conta até ele tocar em Terminar.
7. **Cronômetro esquecido**: depois de 12 horas rodando, o selo fica amarelo ("rodando há 13h"). Corrige
   em Métricas.
8. O hábito de meditar é o **hábito ligado à meditação** (campo no hábito), não um nome mágico: qualquer
   nome serve, e só um hábito por vez pode estar ligado.
9. O botão do cartão é um **"Anotar"** que abre uma tela do Flow escolhida no hábito (a lista vem do mapa
   do menu). O de ler a Bíblia aponta para Aprendizado, que hoje mostra "Em breve".
10. **Arquivar** tira o hábito das telas e guarda o histórico; **apagar** some com o histórico (pede
    confirmação dizendo quantos dias feitos vão junto).
11. Hábito de outro dia da semana aparece no fim da lista, em "Fora de hoje", e também pode ser marcado
    (fica feito hoje). No quadro só entram os de hoje.
12. O histórico do hábito, no painel, mostra as **últimas 4 semanas** numa grade de segunda a domingo.
13. Um **módulo só**, `src/modules/habitos/`, com as telas Hábitos e Métricas: hábito e cronômetro andam
    juntos, e a regra do projeto proíbe um módulo importar outro.
14. As peças genéricas que estão dentro do módulo de tarefas e o de hábitos também precisa saem para o
    compartilhado: `usePreferencia` e `useLista` (com `soAsChaves`) para `src/hooks/`, `enterQueConfirma`
    para `src/lib/teclado.ts`. Tarefas passa a importar de lá.
15. Sessões podem se **sobrepor** (Trabalho 9h–12h e Estudo 10h–11h): o total é a soma simples, sem regra
    no banco. Ao corrigir início ou fim, a tela avisa se a sessão passa a encostar em outra, mas deixa
    gravar. O lançado à mão não tem horário, então não entra no aviso.
16. Mudar os **dias de um hábito** vale também para o histórico: a grade e o "18 de 20" usam os dias atuais
    (não se guardam versões dos dias).
17. A grade do histórico é **clicável**: tocar num dia passado das últimas 4 semanas marca ou desmarca feito
    (o dia em que esqueceu de marcar). Só feito ou não feito; Fazendo é coisa do dia de hoje.
18. O **"hoje" do app é o do aparelho**, como em Tarefas (`useToday`); o banco usa São Paulo para o dia da
    sessão. Os dois só discordam com o aparelho fora do fuso do Brasil, o que fica aceito.
19. **Ligar um cronômetro é uma chamada só ao banco** (a função do item "Ligar e parar", abaixo): fecha o
    que está rodando e abre o novo na mesma transação, sem esbarrar no "um rodando por vez".
20. Trocar ou arquivar o hábito ligado à meditação **não mexe nos dias passados**: o gatilho age dali em
    diante, no hábito ligado no momento.

## O banco

Migration nova em `supabase/migrations/` (o Lucas aplica no SQL Editor antes de publicar o app), numa
transação só, no molde da de Tarefas: diagnóstico no cabeçalho, `user_id uuid not null default
auth.uid()` referenciando `auth.users` com `on delete cascade`, RLS com as quatro políticas
`user_id = auth.uid()` (`to authenticated`), `created_at` e `updated_at` com o `set_updated_at_timestamp`
que já existe. Nada de `family_id`. Funções e gatilhos rodam com os direitos de quem chama (sem `security
definer`), para a RLS valer.

**`habits`**
- `name text` (1 a 80 caracteres, sem espaço nas pontas).
- `weekdays smallint[]` não nulo: os dias em que se repete, de 1 (segunda) a 7 (domingo), sem repetir
  número, pelo menos um. É a numeração do `getISODay` do date-fns e do `isodow` do Postgres.
- `part_of_day text`: `manha`, `tarde` ou `noite`.
- `position int`: a ordem dentro da parte do dia.
- `metric text` opcional: a métrica cujo cronômetro marca este hábito. Por ora só `meditacao`. No máximo
  um hábito não arquivado ligado a cada métrica (índice único parcial).
- `link_path text` opcional: a tela do Flow que o botão "Anotar" abre. Começa com `/`, até 200 caracteres.
- `archived_at timestamptz` opcional: arquivado.

**`habit_days`** — a marcação de um hábito num dia.
- `habit_id` → `habits` (`on delete cascade`), `day date`, `status text`: `fazendo` ou `feito`.
- Único por (`habit_id`, `day`). **A fazer é não ter linha**: voltar para A fazer apaga a linha.
- As políticas de insert e update também conferem que o hábito é do usuário (como o checklist das tarefas).

**`metric_entries`** — um registro de Métricas.
- `metric text`: `trabalho`, `estudo` ou `meditacao` (a Fase 3 acrescenta os dela).
- `day date` não nulo: o dia do registro. Numa sessão, o banco grava o dia em que começou, no fuso de São
  Paulo (`started_at at time zone 'America/Sao_Paulo'`), por gatilho, ao inserir e ao mudar o início.
- `started_at` e `ended_at timestamptz`: a sessão de cronômetro. Com início e sem fim = **rodando**. Fim só
  com início, e depois dele.
- `planned_minutes int` opcional (1 a 180): o tempo escolhido de uma meditação com tempo.
- `value numeric` opcional: um valor lançado sem cronômetro. Para as métricas de tempo, em minutos (o "2h
  de estudo" lançado à mão vira `value = 120`, sem início nem fim). A Fase 3 usa para peso e afins.
- Todo registro tem início ou valor (check).
- **Um rodando por usuário**: índice único parcial em `user_id` onde `started_at` não é nulo e `ended_at` é
  nulo.
- Total de tempo de um dia numa métrica = soma de (`ended_at` − `started_at`) das sessões fechadas + soma
  de `value` dos lançados à mão. A sessão rodando entra na tela como "até agora", não no banco.

**A meditação marca o hábito, no banco** (gatilho em `metric_entries`, depois de inserir, mudar ou apagar,
só para `metric = 'meditacao'`; age no hábito não arquivado do usuário com `metric = 'meditacao'`, se
houver, no `day` do registro):
- Sessão começou (tem início, sem fim): o dia do hábito vai para `fazendo`, se ainda não está `feito`.
- Sessão terminou (ganhou fim) ou lançamento à mão (`value`): o dia vai para `feito`.
- Sessão apagada enquanto rodava (o "Cancelar" da aba Meditar): se o dia estava `fazendo`, a linha some.
- Não há volta automática de `feito` para A fazer: apagar uma sessão terminada deixa o hábito como está.

**Ligar e parar, no banco.** Uma função `start_metric_timer(p_metric text, p_planned_minutes int)`, com os
direitos de quem chama e `grant execute` para `authenticated`, numa transação: fecha o registro rodando do
usuário, se houver (uma meditação com tempo já vencida fecha em início + tempo; as outras, agora), e insere
o novo com `started_at = now()`. Devolve o registro novo. Parar é um update comum de `ended_at`.

**Meditação com tempo que passou da hora.** Quem primeiro vê uma meditação com `planned_minutes` cujo
início + tempo já passou (a aba Meditar, o selo ou Métricas, em qualquer aparelho) grava o fim como início
+ tempo. Assim o tempo escolhido é o que conta, mesmo com o app fechado na hora.

**O que o app lê.** Os hábitos não arquivados (e os arquivados, numa lista própria do painel de arquivados
— chamada do construtor onde mostrar), as marcações dos últimos 28 dias, o registro rodando, e os registros
da semana que está na tela de Métricas.

## As telas

### Menu (`navigation.ts`) e o selo

- Hábitos (`/habitos`) e Métricas (`/metricas`) passam a `pronto`; as rotas entram no `App.tsx`.
- O selo do cronômetro aparece no topo do menu, perto do sino, e na barra de cima do celular, só quando
  algo está rodando:

```
● Estudo  0:42:10   ■
```

  Tocar no nome leva a Métricas (ou à aba Meditar, se for meditação); ■ para. O `AppLayout` não pode
  importar módulo: ele ganha um encaixe (uma prop) e o `App.tsx` passa o selo do módulo de hábitos.

### Hábitos (`/habitos`)

```
Hábitos                       [Lista | Quadro | Meditar]   [+ Novo hábito]
2 de 4 feitos hoje

MANHÃ · 1/2
  ✓ Meditar                12 min hoje            [▶ Meditar]
  ○ Ler a Bíblia                                   [Anotar]
TARDE · 0/1
  ○ Almoçar
NOITE · 1/1
  ✓ Alongar
FORA DE HOJE
  ○ Jejum                  seg · qui
```

- Topo: a descrição "N de M feitos hoje" (só os de hoje) e, nas ações, Lista | Quadro | Meditar
  (`SegmentedControl`, escolha salva no aparelho) e "Novo hábito". No celular não há Quadro, como em
  Tarefas.
- **Lista**: os hábitos de hoje agrupados em Manhã, Tarde e Noite (com "feitos/total" no título do grupo),
  depois "Fora de hoje" com os outros e os dias deles. Cada linha: o círculo de marcar (A fazer ↔ Feito; um
  Fazendo vira Feito), o nome, uma informação curta (na meditação, os minutos de hoje) e o botão do cartão
  ("▶ Meditar" no hábito ligado à meditação, "Anotar" no que tem tela). Tocar na linha abre o painel.
- **Quadro**: só os hábitos de hoje, colunas A fazer | Fazendo | Feito (amarelo, ciano, verde, como em
  Tarefas). Arrastar muda a marcação de hoje. O cartão mostra a parte do dia; a ordem é manhã, tarde,
  noite e a `position`. Ligar a meditação leva o cartão sozinho para Fazendo; terminar, para Feito. No dia
  seguinte todos voltam para A fazer (não há linha do dia novo).
- **Meditar** (aba):

```
            Livre · 5 · 10 · 15 · 20 · 30 min
                     12:48
                 [ Terminar ]
                   Cancelar
        Hoje 12 min · Semana 1h05
```

  Antes de começar: escolher Livre ou um tempo e "Começar". Rodando: livre conta para cima; com tempo
  conta para baixo, com um anel de progresso. "Terminar" grava; "Cancelar" descarta (apaga a sessão, sem
  gravar minutos). Com tempo: a tela fica acesa (Wake Lock, onde houver) e no fim toca um sino suave
  gerado pelo navegador (sem arquivo de som) e vibra onde der. Se nenhum hábito está ligado à meditação,
  a aba funciona igual (grava em Métricas) e mostra uma linha sugerindo ligar um.
- Sem hábito nenhum: o vazio com "Novo hábito".

### Painel do hábito

O `DetailPanel` da parte 1, como o painel da tarefa:
- Nome.
- Dias: sete botões de segunda a domingo e o atalho "Todo dia".
- Parte do dia: Manhã | Tarde | Noite.
- Liga com: Nenhuma | Meditação.
- Botão "Anotar" abre: Nenhuma tela | uma das telas do mapa do menu.
- Histórico: as últimas 4 semanas, de segunda a domingo, com o dia feito em verde, o dia devido e não feito
  em cinza e o dia fora da semana do hábito vazio; embaixo, "18 de 20 nas últimas 4 semanas".
- Arquivar e Apagar (vermelho, com confirmação).
- "Novo hábito" abre o painel vazio com o nome em foco; o padrão é todo dia, de manhã.

### Métricas (`/metricas`)

```
Métricas
┌ Trabalho ──────────┐ ┌ Estudo ────────────┐ ┌ Meditação ─────────┐
│ 2h15 hoje       ▶  │ │ 0:42:10 rodando  ■ │ │ 12 min hoje  Meditar│
└────────────────────┘ └────────────────────┘ └────────────────────┘
‹  Semana 14/12 – 20/12  ›          Trabalho 18h · Estudo 6h · Meditação 1h05
[barras por dia, de segunda a domingo]
Sessões de qui 17/12                                        [+ Adicionar]
  Estudo     14:02 – 15:30   1h28      editar · apagar
  Trabalho   09:00 – 12:10   3h10      editar · apagar
```

- Três cartões: Trabalho e Estudo com o total de hoje e ▶ / ■ (rodando, o tempo corre na tela); Meditação
  com os minutos de hoje e um atalho para a aba Meditar.
- A semana (segunda a domingo), com ‹ › para as anteriores: os totais de cada métrica e um gráfico de barras
  por dia, com as cores de `src/lib/chartColors.ts`. Tocar num dia mostra as sessões dele embaixo (o padrão
  é hoje).
- Sessões do dia: métrica, início – fim e duração, ou "lançado à mão" e a duração. Editar muda início e fim
  (ou a duração do lançado); apagar pede confirmação. "Adicionar" lança um tempo sem cronômetro: métrica,
  dia e duração.
- Sem registro na semana: o vazio, com os botões de ligar o cronômetro à vista.

## O código

- Módulo novo `src/modules/habitos/` com `pages/Habitos.tsx` e `pages/Metricas.tsx`, `components/`, `lib/`
  e `hooks/`, no molde de `src/modules/tarefas/`. Telas com os componentes base (`PageHeader`,
  `EmptyState`, `SegmentedControl`, `PageSkeleton`, `GroupedList`, `KanbanBoard`, `DetailPanel`).
- Saem do módulo de tarefas para o compartilhado (chamada 14): `usePreferencia`, `useLista` e
  `soAsChaves`, `enterQueConfirma`.
- O selo do cronômetro é do módulo de hábitos; o `AppLayout` ganha o encaixe e o `App.tsx` passa o selo.
  O estado do cronômetro (o registro rodando) é um só para o selo, a aba Meditar e Métricas, e se atualiza
  quando o app volta a aparecer (como o `useToday`), para pegar o que outro aparelho fez.
- O tempo na tela é sempre calculado de `started_at` (agora − início), nunca contado em memória: é o que faz
  o cronômetro sobreviver a fechar o app.
- Atualização otimista com volta atrás, como em Tarefas (`useLista`).
- Mapa (`navigation.ts`): Hábitos e Métricas `pronto`. `CLAUDE.md`: o módulo e as três tabelas. Roteiro:
  a parte 2 da Fase 1 feita.
- Testes no molde da parte 1: a migration lida como texto (tabelas, checks, RLS, índices únicos, gatilhos,
  fuso de São Paulo, sem `security definer`, sem `family_id`), as regras puras (de hoje, grupos, quadro,
  totais do dia e da semana, meditação vencida), os componentes e as telas com os hooks no lugar do banco.

## Como conferir

- Criar "Meditar" (todo dia, manhã, ligado à meditação), "Ler a Bíblia" (todo dia, manhã, Anotar →
  Aprendizado), "Almoçar" (seg a sex, tarde).
- Meditar livre: começar → o cartão vai para Fazendo; fechar o app por 2 minutos; abrir → o tempo continua
  certo; Terminar → os minutos aparecem em Métricas e o cartão em Feito.
- Meditar 5 min: a tela fica acesa e o sino toca; outra vez, fechar o app e abrir depois de 6 minutos →
  gravou 5 minutos.
- Ligar Trabalho em Métricas, ir para Tarefas: o selo aparece; parar pelo selo. Com Trabalho rodando, ligar
  Estudo → Trabalho para sozinho.
- Ligar no computador e ver rodando no celular.
- Corrigir o fim de uma sessão; lançar 2h de estudo à mão; os totais mudam.
- Arrastar Almoçar para Fazendo e depois para Feito; no dia seguinte, ele está em A fazer.
- "Anotar" de Ler a Bíblia abre o "Em breve" de Aprendizado.
- No celular: a aba Meditar inteira na tela, o selo na barra de cima, sem Quadro.

## O que já se sabe das próximas partes

**Parte 3 — Hoje.** Lê os hábitos de hoje e as marcações (`habit_days`) e as tarefas do dia; a % feita do
dia junta os dois. **Fase 3** acrescenta métricas em `metric_entries` (peso, % de gordura, dieta sim/não)
e a sequência de dias dos hábitos a partir de `habit_days`. **Fase 2 (MCP)**: ligar e parar o cronômetro e
marcar hábito conversando com o Claude passam pelas mesmas tabelas e gatilhos.

## O que fica com quem constrói

Ícones, textos exatos, o som do sino, animações, tamanhos dos cartões e do anel, o desenho do gráfico,
onde ficam os hábitos arquivados, os nomes dos componentes e arquivos e a ordem fina das colunas da
migration.

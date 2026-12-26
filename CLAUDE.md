# Flow — sistema pessoal

## O que é
Sistema pessoal do Lucas (tarefas, notas, finanças e hábitos), nascido do app de finanças "Finance Family". O roteiro das fases está em `docs/roteiro.md`. Hoje existem os módulos Finanças, Metas (só a tela Metas do ano), Tarefas, Hábitos (com Métricas), Conhecimento (Second Brain, Notas, Aprendizado, Livros e Frases), FEA USP (Semestre e a página de cada matéria) e Vida (só a tela Logins).

É um sistema de uma pessoa só: não há família, membros nem cadastro aberto (novas contas ficam desligadas no Supabase). Os dados são isolados **por usuário** (RLS `user_id = auth.uid()`).

## Stack
- Frontend: React + TypeScript + Vite + Tailwind CSS 4 (plugin `@tailwindcss/vite`, sem PostCSS nem arquivo de config)
- Backend: Supabase (PostgreSQL + Auth + RLS)
- Charts: Recharts
- Ícones: Lucide React
- Routing: React Router

## Comandos
- `npm run dev` — rodar local
- `npm run build` — build de produção
- `npm run lint` — lint
- `npm run icons` — regera favicon e ícones do PWA a partir de `src/components/brand/flowPaths.ts`

## Supabase
- Auth: email/senha via supabase.auth
- RLS: as tabelas isolam **por usuário** (`user_id = auth.uid()`).
- Migrations: o Lucas aplica no SQL Editor do Supabase (o conector desta máquina não enxerga o projeto).
- Variáveis: VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env

## Arquitetura
O código é dividido por módulo (Finanças, Metas, Tarefas, Hábitos e Conhecimento, e depois Agenda...). Desenho: `docs/superpowers/specs/2026-12-16-flow-fundacao-codigo-design.md`. O teste `src/test/estrutura.test.ts` segura as regras abaixo.

**Pastas:**
- `src/modules/<módulo>/` — tudo o que é de um módulo só: `pages/` (as telas), `components/`, `lib/` (as regras), `hooks/`. Hoje existem `src/modules/financas/`, `src/modules/metas/` (a tela Metas do ano, em `/metas`; o Orçamento ficou em Finanças, em `/goals`), `src/modules/tarefas/` (Tarefas em `/tarefas` e Projetos em `/tarefas/projetos`; as áreas são um filtro dentro dessas telas, sem tela própria; um projeto pode ter entregáveis, opcionais, que agrupam as tarefas dele), `src/modules/habitos/` (Hábitos e Métricas, abaixo), `src/modules/conhecimento/` (Second Brain, Notas, Aprendizado, Livros e Frases, abaixo), `src/modules/faculdade/` (FEA USP, abaixo) e `src/modules/vida/` (Logins, abaixo).
- `src/modules/habitos/` — Hábitos (`/habitos`, no espaço Tarefas & Projetos, com a aba Meditar: cronômetro livre ou com tempo) e Métricas (`/metricas`: cronômetros de Trabalho e Estudo, minutos de meditação, gráfico da semana e as sessões do dia, que podem ser corrigidas ou lançadas à mão). Trabalho e estudo são só cronômetro, não hábitos. O `CronometroProvider` (`hooks/useCronometro.tsx`) é montado pelo `App.tsx` em volta do `AppLayout`: só um cronômetro roda por vez, e o tempo na tela é sempre agora menos o início.
- `src/modules/conhecimento/` — Second Brain (`/conhecimento/grafo`, "grafo" no código; os nomes que aparecem são escolhidos em `components/grafo/nomes.ts`), Notas (`/conhecimento/notas`; chamou-se Conceitos só de 25 a 26/12/2026: guarda as páginas de ideia, com a tag `ideia`, e os textos soltos; "Nota" na tela também é a das estrelas do livro e o tipo do destaque), Aprendizado (`/conhecimento/aprendizado`: cursos e assuntos, com capas e quadro), Livros (`/conhecimento/livros`: estante, quadro e tabela) e Frases (`/conhecimento/frases`: o caderno de frases, com a frase do dia), mais a página de cada item (`pages/Pagina.tsx`, a mesma para o `/:id` de Notas, Aprendizado, Livros e Frases). O editor fica em `editor/`, as regras em `lib/` e o salvamento em `hooks/usePagina.ts`. As telas carregam sob demanda (`React.lazy` no `App.tsx`), porque o editor (TipTap) e o grafo (d3-force) são pesados.
- `src/modules/faculdade/` — FEA USP, sob demanda: Semestre (`/fea`, ou `/fea?semestre=<id>` para outro que não o de hoje: a noite de hoje com o botão de falta, próximas provas e entregas, tabela de matérias e a semana), Montar o semestre (`/fea/montar`) e a matéria (`/fea/materias/:id`: notas com "e se", faltas, anotações, entregas e livros). Curso e Créditos estão em breve (entrega 2). As regras puras ficam em `lib/` (`horario`, `faltas`, `medias`, `dias`, `montar`, `tela`), o que vem pronto da USP em `lib/grade.ts`, `lib/turmas.ts` e `lib/calendario.ts` (com a fonte no topo), o banco em `lib/faculdadeBanco.ts` e o estado da tela em `hooks/useSemestre.ts`.
- `src/modules/vida/` — Logins (`/vida/logins`, sob demanda): as contas e senhas num cofre que o navegador cifra. O `CofreProvider` (`hooks/useCofre.tsx`) é montado pelo `App.tsx` em volta do `AppLayout` e guarda só a chave, em memória; tranca com 15 minutos sem uso. A criptografia é toda de `lib/cofre.ts`.
- `src/modules/financas/FinancasEmSegundoPlano.tsx` — o que Finanças faz sozinha ao entrar no app, sem tela (gerar as transações recorrentes). O `App.tsx` monta dentro da rota protegida.
- `src/components/ui/` — primitivos do shadcn, só os usados. Precisou de outro: `npx shadcn add`.
- `src/components/base/` — componentes base do Flow (abaixo).
- `src/components/layout/` — `AppLayout`: menu lateral com o sino (`NotificationsMenu`) no topo e a conta (`AccountMenu`: Perfil, Configurações, Sair) no pé. No computador não há barra de cima: o título da tela é um `h1` só para o leitor de tela. No celular a barra de cima tem o botão do menu, o título e o sino. O `AppLayout` recebe o encaixe `menuExtra` (função com `compacto`): é onde entra o selo do cronômetro (`SeloDoCronometro`), no computador numa linha abaixo da logo, no celular na barra de cima, antes do sino.
- `src/components/layout/navigation.ts` — o mapa do Flow: espaços, telas, endereços e situação (`pronto` ou `em-breve`, com a fase e o que vai ter). O menu (`SidebarNav`), o título do cabeçalho, as rotas em breve, a tela `src/pages/EmBreve.tsx` e o Ctrl+K leem daqui. Tela nova: mudar a linha dela para `pronto` e ligar a rota no `App.tsx`.
- `src/lib/`, `src/hooks/` — o que é de todos: cores e gráficos, formatação, `authGuard`, PWA, notificações. Para onde leva um aviso: `notificationLink` (`src/lib/notificationLink.ts`); os avisos de meta vão para `/metas`, também os já gravados com `/goals` (que hoje é o Orçamento). Peças que Tarefas e Hábitos dividem: `usePreferencia`, `useLista` (com `soAsChaves`), `useItemNaRota(parametro)` (`src/hooks/`) e `enterQueConfirma` (`src/lib/teclado.ts`).
- `src/pages/` — telas do app, fora dos módulos: Login, Configurações (`Settings`), Em breve, 404 e `Index`.
- `src/contexts/AuthContext.tsx` — autenticação (user, session, profile)
- `src/components/auth/ProtectedRoute.tsx` — `ProtectedRoute` (exige login) e `PublicAuthRoute` (logado vai ao Dashboard)
- `src/integrations/supabase/client.ts` — cliente Supabase
- `src/lib/authGuard.ts` — `requireUser` antes de salvar
- As rotas ficam no `App.tsx`, que importa as telas de `@/modules/<módulo>/pages`.

**Regra de dependência:** `src/components`, `src/lib`, `src/hooks`, `src/contexts` e `src/integrations` não importam de `@/modules/`. Quem junta os módulos é o `App.tsx` e as telas de `src/pages`. Um módulo importa o compartilhado e o que é dele; módulo não importa outro módulo (a ligação entre módulos passa pelo compartilhado ou pelo banco).

**Como nasce um módulo:**
1. Criar `src/modules/<módulo>/` com `pages/` (e `components/`, `lib/`, `hooks/` quando precisar).
2. Ligar as rotas no `App.tsx` e mudar as telas no mapa (`navigation.ts`) para `pronto`.
3. Trabalho sem tela ao entrar no app vai num `<Módulo>EmSegundoPlano`, montado pelo `App.tsx`.
4. Tabela nova: `user_id` com RLS `user_id = auth.uid()`, sem `family_id`. Dê a permissão na própria migration (`grant … to authenticated`, `revoke … from anon`): o Supabase está deixando de dar sozinho.
5. Telas com os componentes base; cor só pelas regras do design system.

**Componentes base (`src/components/base/`):**
- `PageHeader` — topo da tela: descrição, ações (botões) e, embaixo, abas ou filtros. O título da tela já é o `h1` do app (visível no celular, só para o leitor de tela no computador); a tela não repete. O `title` opcional é só para tela de detalhe (o nome da dívida) e vira `h2`.
- `EmptyState` — lista ou seção vazia: ícone, título, texto e ação opcionais; `compact` para seção dentro de um painel.
- `SegmentedControl` — abas em pílula (trilho e aba ativa do design system), tamanhos `sm` (dentro de painel) e `md`. Não escreva o trilho à mão.
- `PageSkeleton` — o "carregando" de uma tela.
- `GroupedList` — lista em seções com título e contagem ("ATRASADAS · 1"); seção vazia some, seção recolhível opcional.
- `KanbanBoard` — quadro em colunas com arrastar nativo; `onMove(chave, colunaDestino)`; empilha no celular.
- `DetailPanel` — painel lateral de detalhe (`Sheet` à direita, vidro), corpo rola e rodapé fixo.

## Design System
Referência visual: `docs/design/flow-referencia.html`. Tudo em `src/index.css`: os valores no `:root` (HSL sem `hsl()`, um só) e, no `@theme inline`, o nome de cada classe do Tailwind e de onde ela tira o valor (`--color-primary: hsl(var(--primary))`, a escala de cantos). Token novo: valor no `:root` e linha no `@theme inline`. As animações (`animate-in`, `fade-in-0`...) vêm do `tw-animate-css`.

**Tema:** um só, escuro, de vidro. `<html class="dark">` é fixo (não há troca de tema).
- Fundo: `--background` (#050507) com um brilho branco suave e vinheta
- Painel: classe `.glass` / `.glass-card` (vidro 55%, borda branca 9%, desfoque 22px); bloco interno `.glass-inner`
- Texto: `--foreground` (#f4f4f5), secundário `--muted-foreground`, apagado `--faint`
- Pílula ativa e botão principal: `bg-primary` (branco) com texto escuro
- Dado: `--data` (#22d3ee, ciano) — `text-data`, `bg-data`
- Positivo: `--success` (#4ade80) · Negativo: `--destructive` (#f87171) · Excluir: `--destructive-strong` (#ef4444)
- Pendente/atenção: `--warning` (amarelo âmbar, `38 92% 52%`)

**Regras de cor:**
- Cor só quando significa algo: ciano = dado, verde = positivo, vermelho = negativo, amarelo = pendente/atenção. O resto é preto, branco e cinza.
- `primary` é o branco da interface, não a cor de dado. Para destacar um número ou série, use `data`.
- Selos `warning` e `pending` são amarelos. Barras de uso (limite, orçamento) usam `usageBarClass` (`src/lib/usageBar.ts`): ciano normal, amarelo em atenção, vermelho estourando.
- `accent` é cor de superfície (cinza): nunca use `text-accent`.
- Cor de categoria, conta e meta não é usada na tela; inserts gravam `DEFAULT_ENTITY_COLOR` (`src/lib/entityColors.ts`) e edições não mandam `color`.
- Cartões são a exceção: mantêm a cor escolhida no seletor e aparecem com o degradê dela (`src/modules/financas/lib/cardColors.ts`). Cartão sem cor própria (ou com o cinza neutro) usa o degradê da bandeira.
- Gráficos: cores de `src/lib/chartColors.ts`. Séries por posição usam a rampa ciano (`rampColor`); pizzas/rosca usam `toCategorySlices` (`src/lib/categorySlices.ts`), top 5 + "Outros" cinza.
- `src/test/noHardcodedColors.test.ts` barra hex, paletas do Tailwind, cor escrita à mão em hsl()/rgb(), `primary`/`accent` como cor de dado e cor de entidade em `src/pages`, `src/components` e `src/modules` (menos as pastas `lib/`). Hex de cor fica em `src/lib` ou no `lib/` do módulo.

**Fontes:** Inter (300–700) no texto; números em JetBrains Mono (`.tabular-nums`, `.metric-value`).

**Formas:** painel 18px (`rounded-xl` / `rounded-2xl`), item interno 12px (`rounded-lg` / `rounded-md`), detalhe 9px (`rounded-sm`); pílula (`rounded-full`) em botões, abas e itens do menu. Aba ativa: `bg-white/10 text-foreground` dentro de um trilho `rounded-full bg-white/4 p-1` (use o `SegmentedControl`).

**Marca:** `FlowWordmark` e `FlowMark` em `src/components/brand/FlowLogo.tsx` (SVG em `currentColor`).

## Tabelas no Supabase
profiles, categories, accounts, cards, card_benefits, card_benefit_uses, transactions, scheduled_payments, debts, debt_payments, investments, investment_movements, investment_values, budgets, goals, goal_contributions, areas, projects, deliverables, tasks, task_checklist_items, habits, habit_days, metric_entries, knowledge_subjects, notes, note_links, vaults, logins, college_terms, college_courses, college_absences, college_assessments

Cartões: `card_benefits` guarda os benefícios de cada cartão (um bloco por tipo, campos do tipo em `dados`) e `card_benefit_uses` os usos da sala VIP. O limite usado soma tudo o que não foi pago (`computeSpentByCard`), e a fatura é chamada pelo dia do fechamento (`lib/faturas.ts`).

Investimentos: aporte, resgate e o valor de hoje só mudam pelas funções do banco (`invest_contribute`, `invest_redeem`, `invest_settle`, `invest_delete_movement`, `invest_create`, `invest_set_values`, `invest_delete_value`); o app nunca grava `unrealized_pnl` nem `current_value`. `investment_values` guarda os pontos de valor (o histórico do gráfico): o valor de hoje é o ponto mais recente mais os aportes e menos os resgates registrados depois dele (`_invest_recompute`). Na tela, "Investido" é o líquido (aportes menos resgates) e o rendimento é valor − investido (`lib/carteira.ts`).

Dívidas: pagar, desfazer um pagamento, renegociar e excluir só pelas funções do banco (`debt_pay`, `debt_undo_payment`, `debt_renegotiate`, `debt_delete`; migration `20261221120000_debt_rpcs.sql`), chamadas por `lib/dividasBanco.ts`. O gatilho `debts_recompute_from_payments` continua recalculando pago, parcelas, situação e o próximo vencimento a cada pagamento; o banco fecha sempre a parcela mais antiga em aberto, então só a próxima pode ser escolhida ao pagar. A transação de um pagamento de dívida (ligada por `debt_payments.transaction_id`) não se apaga nem muda valor, tipo, situação ou data fora dessas funções (gatilho `trg_guard_debt_tx`); conta, categoria e observação continuam livres. Renegociar deixa a dívida `renegotiated` (congelada) e cria um empréstimo novo com `renegotiated_from` apontando para ela; excluir a nova (sem pagamentos) desfaz a renegociação. As regras da tela ficam em `lib/dividas.ts`.

Agenda de pagamentos: pagar e desfazer um compromisso (`scheduled_payments`) só pelas funções do banco `schedule_pay` e `schedule_undo` (migration `20261221130000_schedule_pay.sql`), chamadas por `lib/agendaBanco.ts`. Pela conta, o pagamento vira uma transação paga ligada por `scheduled_payments.transaction_id`, que não se apaga nem muda valor, tipo, situação ou data fora delas (gatilho `trg_guard_schedule_tx`); fora do app, só marca. `paid_amount` é o valor pago (o `amount` continua o previsto) e `paid_at` guarda o dia do pagamento ao meio-dia de São Paulo. O pagamento do compromisso (`is_paid`, `paid_at`, `paid_amount`, `transaction_id`) também só muda pelas funções (gatilho `trg_guard_scheduled_payment`), que criam o próximo da repetição no dia `recurrence_day` (limitado ao fim do mês). A tabela não tem `status`; `type` é `payable` ou `receivable`. As regras da tela ficam em `lib/agenda.ts` (faturas por `lib/faturas.ts`, parcelas por `lib/dividas.ts`).

Orçamento (`/goals`): limites por categoria em `budgets` e grupos com teto (`budget_groups`, `budget_group_limits`, `budget_group_categories`), na regra que continua de `lib/budgetSticky.ts` (vale do mês gravado em diante; 0 encerra). As regras da tela ficam em `lib/orcamento.ts`: já gasto é o pago e a compra no cartão até hoje; previsto é o pendente, o cartão depois de hoje e o compromisso da Agenda não pago do mês; o compromisso pago fora do app conta como gasto no dia do pagamento; pagamento de fatura, repasse e pagamento de dívida ficam fora. Tirar o limite grava 0 no mês (não apaga). Só o mês atual e os futuros mudam: o passado é só de leitura. Gravações em `lib/orcamentoBanco.ts`, sem função no banco.

Relatórios (`/reports`): vários meses de uma vez (12 meses, o ano, o ano anterior), com a regra do "Até hoje" da Visão geral (pago ou compra no cartão até hoje; fora fatura, pagamento de dívida e repasse). O período começa no primeiro mês com lançamento; o mês atual vai até hoje e não decide melhor e pior nem entra em "o que mudou". Nos maiores gastos, as parcelas de uma compra (`installment_group_id`) são uma linha. Regras em `lib/relatorios.ts`, leitura em páginas em `hooks/useRelatorios.ts`.

Ferramentas (`/tools`): três contas de decisão (à vista ou parcelado, quitar ou investir, quanto vai render), só de leitura, sem migration. A taxa "Seu dinheiro rende" vale para as três, em % ao ano já sem imposto; ela e a aba ficam no aparelho (`flow.ferramentas.taxa`, `flow.ferramentas.aba`). A sugestão da taxa é o que a carteira rendeu, pelo Dietz modificado (`rendimentoCarteira`), e só aparece com 180 dias ou mais de histórico; ela e o aporte médio ficam em `lib/ferramentasCarteira.ts`. As contas ficam em `lib/ferramentas.ts`, a leitura em `hooks/useFerramentas.ts` e as peças em `components/ferramentas/`.

Tarefas: a função `conclude_project` conclui o projeto e cancela as tarefas que sobraram. A repetição de tarefa (criar a próxima) roda num gatilho do banco, não no app. A próxima copia também o entregável (migration `20261218110000_entregaveis_repeticao.sql`). Entregáveis (`deliverables`) são de um projeto (nome, prazo opcional, posição); `tasks.deliverable_id` tem chave composta com `project_id`, então a tarefa só aponta para entregável do mesmo projeto.

Hábitos: `habit_days` guarda só os dias em que o hábito está `fazendo` ou `feito`; a fazer é não ter linha. `metric_entries` tem uma linha por sessão de Trabalho, Estudo ou Meditação (ou um lançamento à mão, com `value`), e só um cronômetro roda por usuário (índice único). O `day` é o dia de São Paulo em que a sessão começou, preenchido por um gatilho (`metric_entries_set_day`). Para ligar um cronômetro, use a função `start_metric_timer`, que fecha o que estava rodando e abre o novo numa chamada só. A meditação marca o hábito ligado a ela num gatilho do banco (`metric_entries_mark_meditation`): fazendo enquanto roda, feito quando termina ou é lançada à mão. Migration `20261218150000_habitos_metricas.sql`.

Conhecimento: o texto de toda nota é só Markdown (coluna `notes.content`); o contrato (o que cada bloco vira em texto) está em `docs/superpowers/specs/2026-12-21-flow-conhecimento-design.md`, e o código fica em `src/modules/conhecimento/editor/`. Para abrir um texto no editor e para colar, use sempre `deMarkdown`, nunca o `contentType: 'markdown'` do TipTap. Tópicos aninham com 2 espaços e a lista numerada com 3. Os links entre notas (`[[Título]]`) viram linhas em `note_links` por um gatilho do banco, não pelo app. O título de uma nota é único por usuário, sem diferenciar maiúsculas, e não pode ter `[ ] | # ^` nem quebra de linha; renomear só pela função `rename_note`, que também corrige os `[[links]]` das outras notas. `note_unlinked_mentions` acha as notas que citam o título sem link e `search_notes` faz a busca (configuração de texto `public.portuguese_unaccent`, que ignora acento). Imagens e arquivos vão para o bucket privado `conhecimento`: o texto guarda `flow-arquivo:<caminho>` e a tela troca por um link assinado de 1 hora. A página se salva sozinha, com rascunho no aparelho e detecção de conflito pelo `updated_at` (`hooks/usePagina.ts`). Migration `20261221150000_conhecimento.sql`. O SQL é testado no PGlite (`src/test/pgliteSupabase.ts`). A lista numerada tem leitura própria em `editor/numerada.ts`: não volte à do TipTap, que perdia itens e código.

Livros e Frases: são tipos de página (`kind` `livro` e `frase`) na mesma `notes`, e o desenho é `docs/superpowers/specs/2026-12-22-flow-livros-frases-design.md`. `author` vale nos quatro tipos e é opcional em todos (autor do livro, quem disse a frase, de quem é a ideia da nota ou do conteúdo); `pages`, `rating`, `started_on` e `finished_on` são do livro; `quote`, `place` e `source_note_id` (a origem, um livro ou conteúdo) são da frase. O banco recusa coluna em tipo errado. Livro e frase não mudam de tipo, mas quem trava é só o app (`mudarTipo`, em `hooks/usePagina.ts`). O gatilho `notes_check_source` confere a origem (do mesmo usuário e não é frase) só quando ela é gravada: um conteúdo que depois vira nota continua valendo como origem. A origem conta como ligação em `montarRede` (`lib/rede.ts`), mas não vira linha em `note_links`: a lateral do Grafo a conta em "Citado em", e a página e a prévia do link, não. O `notes_set_book_dates` põe as datas do livro quando o status muda e também na criação (como Lendo, começa hoje; como Lido, fica sem datas), a data enviada junto prevalece, e por isso a tela usa as que o banco devolve. `search` e `search_notes` incluem a frase e o autor. A frase inteira é citada com `![[Nome]]` sozinho na linha: o bloco é lido em `editor/FraseCitada.ts` (a regra da linha é `LINHA_DE_CITACAO`, em `lib/links.ts`; `editor/escapes.ts`, `editor/numerada.ts` e `lib/rede.ts` usam a mesma, então mudá-la mexe em todos) e mostra o texto da lista de páginas; no meio de um texto é um "!" e o link. O texto da frase (`quote`) é gravado como campo, sem rascunho nem conflito. A frase do dia não grava nada (`fraseDoDia`, em `lib/frases.ts`). Na busca de livro, só o que a pessoa digita vai para a Open Library (`lib/openLibrary.ts`, sem cookie nem endereço de origem), e a capa é copiada para o bucket `conhecimento` (se a cópia falhar, fica o endereço de fora). Antes de excluir uma origem, o app grava o autor dela (ou o título) em "quem disse" das frases sem autor (`hooks/usePagina.ts`); apagar por fora do app pula isso. Migration `20261222100000_livros_frases.sql`.

FEA USP: o semestre (`college_terms`) é um projeto em Tarefas, a matéria (`college_courses`) é um entregável dele e a prova ou o trabalho com data é uma tarefa. Quem cria e refaz essas ligações é o banco (`college_start_term`, `college_link_term` e gatilhos). O app cria avaliação e muda a data dela por `college_save_assessment`; a nota e a edição que não mexe na data vão direto na linha, porque a função regrava a data em Tarefas, e a janela só manda o que a pessoa mudou. Apaga por `college_delete_assessment` e apaga semestre por `college_delete_term`. Nome curto, nome da avaliação e último dia de aula mudam também em Tarefas, só enquanto lá estiver igual ao valor antigo; lançar a nota conclui a tarefa. Quem manda na data é a tarefa: `college_assessments.due_date` é uma cópia, mantida por gatilho. Passa quem tem média de 5,0 sem arredondar: a que fica abaixo nunca aparece como 5,0 (`lib/medias.ts`). A avaliação cuja tarefa foi apagada ou cancelada em Tarefas ganha um aviso no Semestre. A falta (`college_absences`) é por aula (matéria, dia e hora de início), então a noite com duas aulas gasta duas; sem linha, ele conta como presente. O limite é 30% das aulas (créditos-aula × 45 ÷ 20, para baixo) ou o que ele escreveu em `absence_limit`. Horário (`slots`), dias sem aula (`days_off`) e links são `jsonb` conferidos por `college_slots_valid`, `college_days_off_valid` e `college_links_valid`. Matéria trancada (`result`) sai de Hoje, da semana, dos créditos e das próximas datas, e tudo dela fica. As anotações das aulas são páginas do Conhecimento: `notes.college_course_id` e `notes.class_day` (não valem para frase); o módulo Conhecimento lê as matérias pelo banco (`hooks/useMaterias.ts`), sem importar o da faculdade. O banco falso dos testes (`src/test/faculdadeBancoFalso.ts`) é comparado com o PGlite: mudou uma função `college_*`, mude os dois. Desenho: `docs/superpowers/specs/2026-12-26-flow-fea-usp-design.md`. Migration `20261226120000_fea_semestre.sql`.

Logins: `vaults` (um cofre por usuário) guarda a chave do cofre embrulhada duas vezes, pela senha do cofre e pelo código de recuperação; `logins` guarda nome, site, favorito e datas à vista e o resto cifrado em `content`. Só o aparelho decifra: conta, senha, notas, chave e código nunca vão em claro para o banco, log, toast, endereço, cache ou armazenamento do aparelho, nem para uma integração (o MCP não alcança). O formato é o `flow-cofre/v1`, e mudar qualquer detalhe dele (iterações, dado vinculado, enchimento) faz os logins gravados não abrirem: o teste `src/test/vidaCofre.test.ts` segura com um cofre gravado. Toda gravação que muda o conteúdo sobe `version` em 1 (gatilhos `vaults_guard` e `logins_guard`) e só vale sobre a versão lida. O service worker não guarda as duas tabelas (`src/lib/semCache.ts`), e o `vercel.json` só deixa rodar script do próprio site: nada de script embutido no `index.html`. O campo da senha de um login não é `type="password"` (o navegador ofereceria guardar no endereço do Flow): use o `CampoSecreto`. Desenho: `docs/superpowers/specs/2026-12-24-flow-vida-logins-design.md`. Migration `20261224120000_vida_logins.sql`.

`csv_imports` ficou sem uso pelo app: o Importar CSV saiu em 16/12/2026.

Restos da família, sem uso pelo app: `families`, `family_members`, as colunas `family_id` (opcionais) e `profiles.family_id`. Saem na etapa 2 (`docs/superpowers/specs/2026-12-15-flow-sem-familia-design.md`).

## Regras importantes
- Isolamento é por usuário: a RLS restringe cada query ao próprio `user_id`. Inserts gravam só `user_id = auth.uid()`.
- Tabela nova não tem `family_id`. O código não usa `family_id` (o teste `src/test/noFamily.test.ts` barra).
- RLS no banco cuida da segurança
- Formato monetário: R$ brasileiro (1.000,00)
- Formato data: DD/MM/AAAA

# Roteiro: de Finance Family a sistema pessoal

Atualizado em 26/12/2026.

## O que é

Um sistema pessoal para organizar a vida inteira em um lugar: tarefas e projetos, notas (second brain),
finanças, hábitos e métricas do dia, agenda e coleções (wishlist, receitas...). Usado no
navegador, no celular (PWA) e pelo Claude, via MCP.

## Decisões tomadas

- **Só um usuário.** O sistema é só do Lucas. A estrutura de família sai do app e do banco na Fase 0, e
  o nome e o logo deixam de falar em família. Nada é compartilhado com ninguém.
- **Stack mantida:** React + Vite + Supabase. A Fase 0 reorganiza o código por módulo e migra para o
  Tailwind 4.
- **MCP cedo:** vem na Fase 2, logo depois de Tarefas, e cada módulo novo já sai com as suas ferramentas.
  É por ele que o sistema vai ser usado no dia a dia com o Claude ("joga isso no inbox", "o que eu
  tenho hoje?", "hoje treinei jiu-jitsu e fiquei na dieta").
- **Senhas num cofre do Flow** (mudou em 24/12/2026; antes era "senhas fora", num gerenciador): o aparelho
  cifra antes de enviar, com uma senha que o Flow nunca recebe, e há um código de recuperação. Os documentos
  escaneados ficam num armazenamento privado. O MCP não acessa nada disso.
- **Cada fase passa por desenho, plano e execução**, como na integração dos investimentos
  (`docs/superpowers/specs` e `docs/superpowers/plans`).

## Peças centrais

Em vez de 15 apps dentro do app, poucas peças sobre as quais os módulos são montados:

- **Áreas:** os grandes temas da vida (Saúde, Faculdade, Casa, Finanças, Corpo...). Tudo pertence a uma área.
  As áreas ficam dentro de Tarefas, como filtro: não têm tela própria.
- **Tarefas e Projetos:** com datas, recorrência e checklist. O cabeleireiro a cada 5 semanas é uma
  tarefa recorrente; um semestre da faculdade é um projeto, com uma matéria por entregável.
- **Notas:** o lado Obsidian: texto rico, links entre notas, tags e busca.
- **Coleções:** o lado Notion: listas com campos próprios (guarda-roupa, wishlist, receitas,
  itens de casa, lazer). Um motor só para todos esses usos.
- **Links entre tudo:** uma nota cita um livro, um projeto gera um gasto, um item da wishlist vira uma meta.
- **Captura rápida (Inbox):** qualquer coisa entra em 2 segundos, por atalho, pelo celular ou pelo
  Claude, e é organizada depois.

## Fases

| # | Fase | O que entra | Tamanho |
|---|------|-------------|---------|
| 0 | Fundação | nome, logo, paleta, tipografia e design system; família removida; navegação por espaços e Ctrl+K; código por módulo; componentes base; Tailwind 4; limpeza do que sobrou do Lovable; CLAUDE.md atualizado; financeiro com a nova identidade | G |
| 1 | Tarefas, Hábitos & Hoje | quatro partes, cada uma com o seu desenho e o seu plano: (1) Tarefas, Projetos e Áreas: componentes base de lista, quadro e painel de detalhes, áreas como filtro, projetos, tarefas (lista e quadro), recorrência e checklist, feita em 18/12/2026; (2) Hábitos, Métricas e o cronômetro, feita em 18/12/2026; (3) Hoje, com a % de tarefas feitas no dia; (4) Inbox, que pode ir com o MCP | G |
| 2 | MCP v1 | captura no Inbox, tarefas e consultas ao financeiro | M |
| 3 | Esportes & o resto das métricas | hábitos com sequência de dias e métricas do dia (a base vem da Fase 1); dieta (sim/não); esportes: academia (treino e carga de cada máquina), jiu-jitsu, corpo (peso e % de gordura do dia) e performance; histórico e gráficos; ferramentas no MCP | M |
| 4 | Financeiro (ajuste) | quebrar as telas gigantes (Metas 1.672 linhas, Transações 1.508, Dashboard 1.201), polir o visual, ferramentas no MCP | M |
| 5 | Conhecimento | entrega 1, feita em 21/12/2026: Second Brain (a rede das páginas, chamada de Grafo até 24/12/2026), Notas (editor no jeito do Notion, em Markdown, com links entre notas, tags e busca) e Aprendizado (o que estuda fora da faculdade: cursos e assuntos), com a página de cada um; entrega 2, feita em 22/12/2026: Livros (estante, quadro e tabela, com busca na Open Library) e Frases (o caderno de frases marcantes, citáveis em qualquer nota), com a frase do dia no topo de Frases até a tela Hoje existir; a faculdade saiu daqui e virou o espaço FEA USP (abaixo), com as anotações das aulas em Notas; o diário fica no caderno de papel, fora do Flow (decisão do Lucas, 26/12/2026); por último: trazer o Estudos do Notion | G |
| 5b | FEA USP | a faculdade num espaço próprio (Administração noturno, a partir de março de 2027), ligada a Tarefas e ao Conhecimento; entrega 1, feita em 26/12/2026: Semestre (a noite de hoje, faltas, provas e entregas, notas), Montar o semestre e a página de cada matéria; entrega 2, antes de 14/07/2027: Curso (a grade inteira), Créditos e Fechar o semestre | G |
| 6 | Agenda | uma agenda só com tarefas, contas a pagar e compromissos; integração com o Google Agenda | M |
| 7 | Coleções | filmes e séries (quero ver, vendo, vistos); wishlist de tudo, menos carros, imóveis e investimentos, com "posso comprar?" (compara o preço com o orçamento); guarda-roupa, receitas, lazer | M |
| 8 | Vida | saúde (consultas, exames, medicamentos, vacinas), casa (mercado e manutenção), viagens, pessoas (aniversários, presentes, último contato), documentos com vencimento, logins (com as senhas num cofre cifrado no aparelho); carros (preço da tabela FIPE, ficha técnica e comparação lado a lado) e imóveis (preço, local, tamanho e comparação) | M |
| 9 | Metas & Revisões | metas do ano e pessoais (juntar X mil reais, chegar a X kg, levantar X kg) ligadas a projetos, hábitos, treinos e dinheiro; revisão semanal e mensal com as métricas, gastos, leituras e treinos | M |

**Por que essa ordem:** cada fase entrega algo que se usa no dia seguinte; o maior risco é virar um
Notion que nunca termina. Hábitos & Métricas vêm cedo porque são de uso diário e, com o MCP pronto, já
podem ser registradas conversando com o Claude. A Agenda ficou separada porque a integração com o
Google exige login no Google e sincronização. Metas & Revisões ficam por último porque dependem dos dados
de todos os outros módulos. O Second brain pode subir se a faculdade começar antes.

**Nomes que mudaram:** "Dashboard" virou "Visão geral" e a "Agenda" do financeiro virou "Agenda de
pagamentos", para não confundir com o espaço Agenda. "Metas & Orçamento" virou "Orçamento" em Finanças, e
as metas financeiras foram para "Metas do ano", no espaço Metas (16/12/2026). A agenda de pagamentos passa
a fazer parte do módulo Agenda na Fase 6; as Metas ganham o resto (metas pessoais, revisões) na Fase 9.
"Hábitos & Métricas" virou "Métricas" e os Hábitos foram para Tarefas & Projetos (17/12/2026). As horas de
trabalho e de estudo são só cronômetro em Métricas, não hábitos.

## Fase 0 em partes

A Fase 0 é grande e tem partes independentes; cada uma passa pelo seu próprio desenho:

1. **Identidade:** nome, logo, paleta e tipografia. Hoje está desencontrada: o CLAUDE.md diz ciano, o CSS
   usa verde, a barra do navegador é verde-petróleo e o logo é uma família ciano com um gráfico.
2. **Sair da família:** 9 tabelas exigem `family_id`; a entrada no app obriga a criar uma família
   (`SetupFamilyRoute`); `FamilyContext` e `useFamily` aparecem em 26 arquivos; as rotinas
   `generate-notifications` e `generate-recurrences` usam a família; há as telas Família e SetupFamily e
   as RPCs `create_family`/`join_family`.
3. **Estrutura:** código por módulo, componentes base (cabeçalho de página, estado vazio, abas),
   navegação por espaços com o Ctrl+K como jeito principal de ir a qualquer lugar, Tailwind 4, limpeza do
   Lovable, CLAUDE.md. Lista, quadro kanban e painel de detalhes nascem na Fase 1, com as telas de
   tarefas que vão usá-los. O mapa dos espaços (Hoje, Inbox, Agenda, Tarefas &
   Projetos, Conhecimento, Hábitos & Métricas, Esportes, Finanças, Coleções, Vida, Metas) está em
   `docs/superpowers/specs/2026-12-16-flow-mapa-design.md`.
4. **Financeiro com a nova identidade.**

As partes 1 e 2 não dependem uma da outra. A 3 usa as cores e fontes da 1. A 4 vem por último.

## Em aberto

- Fase 0: o nome e a identidade visual.
- Fase 6: Google Agenda só para leitura ou nos dois sentidos.

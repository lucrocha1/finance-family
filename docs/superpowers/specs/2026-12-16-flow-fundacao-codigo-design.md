# Fundação do código (Fase 0, parte 3, entrega 2)

16/12/2026. Pedido do Lucas: "organizar o código por módulo, criar os componentes base e limpar o que
sobrou do Lovable. Pode fazer isso." Ele deixou o como comigo; o que é escolha minha está marcado como
**chamada minha**.

## Intenção

O Flow vai ganhar 8 módulos novos (Tarefas, Conhecimento, Hábitos, Esportes, Coleções, Vida, Metas,
Agenda). Hoje tudo está numa pasta só: 12 telas de Finanças de 170 a 1.600 linhas em `src/pages`, a
lógica delas misturada em `src/lib` com o que é de todos, e restos do gerador (Lovable) que ninguém usa.
Cada tela resolve sozinha o que se repete (lista vazia, abas, cabeçalho), de jeitos diferentes. Antes do
primeiro módulo novo, o código precisa de lugar certo para cada coisa e de peças comuns, para que cada
tela nova saia mais rápido e com a mesma cara.

## Metas

- Cada módulo tem a sua pasta; o que é de todos fica fora dela. Finanças é o primeiro.
- Peças comuns de tela (componentes base) usadas pelas telas de Finanças, no lugar dos jeitos avulsos.
- Nada do Lovable que ninguém usa: dependências, arquivos, componentes, configurações.
- Testes que impedem a bagunça de voltar (módulo importando o que não deve, componente sem uso, resto do
  Lovable).
- CLAUDE.md explicando onde fica cada coisa e como nasce um módulo.

## Não-metas

- Mudar o que Finanças faz. As telas funcionam igual, nos mesmos endereços.
- Quebrar as telas gigantes (Metas 1.624 linhas, Transações 1.363...): é a Fase 4.
- Tailwind 4: é a entrega 3.
- Endurecer o TypeScript ou o lint (os 7 `any` da busca continuam).
- Trocar como os dados são buscados (cada tela usa o Supabase direto; fica assim).

## Antimetas (falhou, mesmo que "funcione")

- Uma tela de Finanças que abre diferente, perde um botão ou deixa de salvar.
- A publicação na Vercel quebrando por causa de dependência ou lockfile.
- Componente base que ninguém usa, criado "para o futuro".
- Código compartilhado (`src/components`, `src/lib`, `src/hooks`) dependendo de um módulo.

## Abordagens

1. **Pasta por módulo agora, componentes base que Finanças já usa (escolhida).** Finanças vai para
   `src/modules/financas`; cabeçalho de página, estado vazio, abas e carregando viram peças comuns e
   substituem os jeitos avulsos das telas. Lista, quadro (kanban) e painel de detalhes nascem na Fase 1,
   junto com Tarefas, que é quem vai usá-los.
2. **Os cinco componentes base do roteiro já agora** (cabeçalho, vazio, lista, quadro, painel). Descartada:
   nenhuma tela de hoje usa lista de tarefas, quadro ou painel lateral; o formato deles seria chute e
   seria refeito em Tarefas. O quadro ainda pede escolher uma biblioteca de arrastar, que se decide melhor
   com Tarefas na mão.
3. **Só componentes base, sem mexer nas pastas.** Descartada: o motivo de organizar agora é que os 8
   módulos novos não caiam todos em `src/pages` e `src/lib`.

**Chamada minha:** abordagem 1. Lista, quadro e painel saem da Fase 0 e entram na Fase 1 (roteiro
atualizado).

## Como fica

### Pastas

```
src/
  modules/
    financas/
      pages/       as 12 telas de Finanças
      components/  diálogos e campos que só Finanças usa
      lib/         regras de Finanças (fatura, ciclo do cartão, recorrência, investimento...)
      hooks/       hooks que só Finanças usa
      FinancasEmSegundoPlano.tsx   gera as transações recorrentes ao entrar no app
  components/
    ui/            primitivos (shadcn), só os usados
    base/          componentes base do Flow (novo)
    layout/        menu, cabeçalho, mapa
    auth/ brand/   como hoje
    GlobalSearch.tsx  InstallPushGuide.tsx
  lib/             o que é de todos: cores (chartColors, usageBar, entityColors, categorySlices),
                   formatação, authGuard, pwa, utils
  hooks/           o que é de todos: notificações, push, use-mobile
  pages/           telas do app, fora dos módulos: Login, Configurações, Em breve, 404, Index
```

**O que vai para Finanças:** as telas Visão geral (Dashboard), Transações, Cartões, Fatura do cartão,
Investimentos, Dívidas, Detalhe da dívida, Agenda de pagamentos, Metas & Orçamento, Relatórios,
Ferramentas e Importar CSV; os componentes InvestmentMovementDialog, PlannedItemDialog,
SchedulePlannedDialog e TagsInput; as libs budgetSticky, cardColors, cardCycle, cardSpent, csvExport,
debtCounterpart, generateRecurrences, invest, invoicePayment, plannedItems e projectedCash; os hooks
useEnsureRecurrencesGenerated, useEnsureRecurrencesUpTo e useUpcomingDueDates.

**Chamadas minhas:**
- **Configurações fica fora do módulo** (`src/pages/Settings.tsx`): é a tela do app (perfil,
  notificações, instalar) e vai ganhar uma seção por módulo. Contas e categorias continuam nela.
- **Cores e gráficos ficam compartilhados** (`chartColors`, `categorySlices`, `usageBar`,
  `entityColors`): são do design system e Hábitos/Esportes vão desenhar gráficos. `cardColors` vai para
  Finanças (só cartão usa).
- **As rotas continuam no `App.tsx`**, que importa as telas de `@/modules/financas/pages`. Um arquivo de
  rotas por módulo só compensa quando houver o segundo módulo.
- **A geração de recorrências sai do `AppLayout`** (que é compartilhado) e vai para
  `FinancasEmSegundoPlano`, um componente do módulo sem tela, montado pelo `App.tsx` dentro da rota
  protegida. Roda no mesmo momento de hoje: ao entrar logado.

**Regra de dependência:** `src/components`, `src/lib`, `src/hooks`, `src/contexts` e `src/integrations`
não importam de `@/modules/`. Quem junta os módulos é o `App.tsx` e as telas de `src/pages`. Um módulo
importa o compartilhado e o que é dele; módulo não importa outro módulo (quando houver ligação entre
módulos, ela passa pelo compartilhado ou pelo banco).

### Componentes base (`src/components/base/`)

Cada um com teste, e usado pelas telas de Finanças no lugar do jeito avulso:

- **`PageHeader`**: descrição da tela e ações (botões), e um título opcional. O título da tela continua no
  cabeçalho do app (o `h1` do `AppLayout`); a tela não repete. O título opcional é para telas de detalhe
  (nome da dívida) e vira `h2`. Entra em Metas & Orçamento, Ferramentas, Relatórios, Importar CSV,
  Configurações e Detalhe da dívida, que hoje repetem o `h1`.
- **`EmptyState`**: ícone, título, texto e ação opcionais; tamanho de tela (lista principal vazia) ou
  compacto (seção vazia). Entra nas listas vazias de Transações, Investimentos, Cartões, Dívidas, Metas
  (o `SectionEmpty`), e nas seções vazias que hoje são um parágrafo solto (Visão geral, Detalhe da dívida,
  Importar CSV, Configurações, Fatura do cartão, Agenda de pagamentos). Avisos dentro de formulário
  ("Nenhuma categoria" num campo) continuam como estão.
- **`SegmentedControl`**: as abas em pílula do design system (trilho `rounded-full bg-white/[0.04] p-1`,
  ativa `bg-white/10 text-foreground`), tamanhos `sm` e `md`. Entra nas 6 abas avulsas (Visão geral 3×,
  Investimentos, Transações 2×) e nas de Metas & Orçamento, que hoje fogem do padrão (fundo cinza com
  `bg-accent`) e passam a seguir o design system.
- **`PageSkeleton`**: o "carregando" que já existe, mudado para `base/`.

A tela "Em breve" passa o título do cartão para `h2`, para não repetir o `h1` do cabeçalho.

### Limpeza do Lovable

- `lovable-tagger` sai do `package.json` e do `vite.config.ts`.
- `bun.lockb` sai: o projeto usa npm (`package-lock.json`). **Chamada minha:** com ele fora, a Vercel
  instala com npm, o mesmo que se usa aqui; o build passa com o `package-lock.json` de hoje.
- Saem os arquivos sem uso: `src/App.css`, `src/components/NavLink.tsx`, `src/test/example.test.ts`,
  `src/lib/dateUtils.ts`, `src/lib/errors.ts`, `src/lib/limits.ts`.
- Saem os componentes de `ui/` que nenhuma tela usa (accordion, alert, aspect-ratio, avatar, breadcrumb,
  carousel, collapsible, command, context-menu, drawer, form, hover-card, input-otp, menubar,
  navigation-menu, pagination, radio-group, resizable, scroll-area, separator, sheet, sidebar, slider,
  tabs, toggle, toggle-group) e o segundo sistema de aviso (toast, toaster, os dois `use-toast`): o app
  avisa pelo `sonner`. Com eles saem as dependências que só eles usavam. **Chamada minha:** componente
  que um módulo novo precisar volta pelo `npx shadcn add`, já no tema; menos componentes também deixam o
  Tailwind 4 (entrega 3) menor.
- Sai o `@tanstack/react-query`: está instalado e envolvendo o app, mas nenhuma tela usa. Como buscar
  dados nos módulos novos se decide na Fase 1.
- Fica o `date-fns`: o calendário (`react-day-picker`) depende dele.
- `package.json` passa a se chamar `flow`; sai o script `build:dev`.
- `vite.config.ts`: sai o `hmr.overlay: false` (o erro de build volta a aparecer na tela, em
  desenvolvimento) e as entradas do react-query no `dedupe`.
- `tailwind.config.ts`: o `content` fica só com `./src/**/*.{ts,tsx}` (as outras pastas não existem) e
  saem as animações do accordion.
- `README.md` passa a falar do Flow.

### Testes que seguram a estrutura

- Telas de Finanças ficam em `src/modules/financas/pages`; `src/pages` só tem as telas do app.
- Nenhum arquivo compartilhado importa de `@/modules/`.
- Todo componente de `ui/` é usado por alguém fora de `ui/`.
- Toda dependência do `package.json` é importada em algum lugar (com exceção anotada para `date-fns` e
  `tailwindcss-animate`).
- Nenhum resto do Lovable (pacote, arquivos, nome).
- O teste de cores passa a olhar também `src/modules` (menos as pastas `lib`, onde fica o hex de cor).
- As telas usam os componentes base: nenhuma tela de módulo tem `h1`, nem trilho de abas ou lista vazia
  escritos à mão.

### CLAUDE.md

A seção Arquitetura passa a dizer onde fica cada coisa (módulos, compartilhado, base, ui), a regra de
dependência, como nasce um módulo e quais componentes base usar. As referências a arquivos que mudaram
de lugar (`cardColors`) são atualizadas.

## O que fica com quem constrói

Os nomes das props dos componentes base, o estilo exato do estado vazio compacto (a partir dos que
existem hoje), a ordem das tarefas e como reescrever os imports na mudança de pasta.

## Como conferir

- `npm test`, `tsc` e `npm run build` passam; o lint não ganha erro novo.
- Logado, todas as telas de Finanças abrem e funcionam como antes; as abas de Metas & Orçamento agora
  são pílulas como as outras.
- Uma lista vazia (por exemplo, Investimentos filtrado por um tipo sem nada) mostra o estado vazio novo.
- `package.json` sem `lovable-tagger` nem as dependências removidas; `src/components/ui` só com o que se usa.

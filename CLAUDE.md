# Flow — sistema pessoal

## O que é
Sistema pessoal do Lucas (tarefas, notas, finanças e hábitos), nascido do app de finanças "Finance Family". O roteiro das fases está em `docs/roteiro.md`. Hoje só o módulo de finanças existe.

É um sistema de uma pessoa só: não há família, membros nem cadastro aberto (novas contas ficam desligadas no Supabase). Os dados são isolados **por usuário** (RLS `user_id = auth.uid()`).

## Stack
- Frontend: React + TypeScript + Vite + Tailwind CSS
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
- `src/contexts/AuthContext.tsx` — autenticação (user, session, profile)
- `src/components/auth/ProtectedRoute.tsx` — `ProtectedRoute` (exige login) e `PublicAuthRoute` (logado vai ao Dashboard)
- `src/components/layout/` — AppLayout (menu, cabeçalho)
- `src/components/layout/navigation.ts` — o mapa do Flow: espaços, telas, endereços e situação (`pronto` ou `em-breve`, com a fase e o que vai ter). O menu (`SidebarNav`), o título do cabeçalho, as rotas em breve, a tela `src/pages/EmBreve.tsx` e o Ctrl+K leem daqui. Tela nova: mudar a linha dela para `pronto` e ligar a rota no `App.tsx`.
- `src/pages/` — uma página por rota
- `src/integrations/supabase/client.ts` — cliente Supabase
- `src/lib/authGuard.ts` — `requireUser` antes de salvar

## Design System
Referência visual: `docs/design/flow-referencia.html`. Tokens em `src/index.css` (um só `:root`) e `tailwind.config.ts`.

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
- Cartões são a exceção: mantêm a cor escolhida no seletor e aparecem com o degradê dela (`src/lib/cardColors.ts`). Cartão sem cor própria (ou com o cinza neutro) usa o degradê da bandeira.
- Gráficos: cores de `src/lib/chartColors.ts`. Séries por posição usam a rampa ciano (`rampColor`); pizzas/rosca usam `toCategorySlices` (`src/lib/categorySlices.ts`), top 5 + "Outros" cinza.
- `src/test/noHardcodedColors.test.ts` barra hex, paletas do Tailwind, cor escrita à mão em hsl()/rgb(), `primary`/`accent` como cor de dado e cor de entidade em `src/pages` e `src/components`. Hex de cor fica em `src/lib`.

**Fontes:** Inter (300–700) no texto; números em JetBrains Mono (`.tabular-nums`, `.metric-value`).

**Formas:** painel 18px (`rounded-xl` / `rounded-2xl`), item interno 12px (`rounded-lg` / `rounded-md`), detalhe 9px (`rounded-sm`); pílula (`rounded-full`) em botões, abas e itens do menu. Aba ativa: `bg-white/10 text-foreground` dentro de um trilho `rounded-full bg-white/[0.04] p-1`.

**Marca:** `FlowWordmark` e `FlowMark` em `src/components/brand/FlowLogo.tsx` (SVG em `currentColor`).

## Tabelas no Supabase
profiles, categories, accounts, cards, transactions, scheduled_payments, debts, debt_payments, investments, budgets, goals, goal_contributions, csv_imports

Restos da família, sem uso pelo app: `families`, `family_members`, as colunas `family_id` (opcionais) e `profiles.family_id`. Saem na etapa 2 (`docs/superpowers/specs/2026-12-15-flow-sem-familia-design.md`).

## Regras importantes
- Isolamento é por usuário: a RLS restringe cada query ao próprio `user_id`. Inserts gravam só `user_id = auth.uid()`.
- Tabela nova não tem `family_id`. O código não usa `family_id` (o teste `src/test/noFamily.test.ts` barra).
- RLS no banco cuida da segurança
- Formato monetário: R$ brasileiro (1.000,00)
- Formato data: DD/MM/AAAA

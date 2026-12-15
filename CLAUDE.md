# Flow — sistema pessoal

## O que é
Sistema pessoal do Lucas (tarefas, notas, finanças e hábitos), nascido do app de finanças "Finance Family". O roteiro das fases está em `docs/roteiro.md`. Hoje só o módulo de finanças existe.

Até a parte 2 da Fase 0, o código ainda tem o sistema de família (agrupamento organizacional). IMPORTANTE: os dados financeiros são isolados **por usuário** (RLS `user_id = auth.uid()`), NÃO compartilhados entre membros da família. A família serve pra vincular perfis (nome/e-mail visíveis entre membros), não pra compartilhar transações/contas/dívidas/etc.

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
- RLS: tabelas financeiras isolam **por usuário** (`user_id = auth.uid()`). As tabelas de família (families, family_members, profiles) usam helpers SECURITY DEFINER (`is_family_member`/`is_family_admin`).
- Entrada em família só via RPCs SECURITY DEFINER `create_family` (dono → admin) e `join_family` (valida invite_code → member). Não há INSERT direto em family_members.
- Variáveis: VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no .env

## Arquitetura
- `src/contexts/AuthProvider.tsx` — contexto de autenticação (user, session)
- `src/contexts/FamilyProvider.tsx` — contexto de família (family, members, isAdmin)
- `src/components/layout/` — Sidebar, Header, ProtectedRoute
- `src/pages/` — uma página por rota
- `src/lib/supabase.ts` — cliente Supabase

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
profiles, families, family_members, categories, accounts, cards, transactions, scheduled_payments, debts, debt_payments, investments, budgets, goals, goal_contributions, csv_imports

## Regras importantes
- Isolamento é por usuário: a RLS restringe cada query ao próprio `user_id`. Inserts gravam `user_id = auth.uid()` (e `family_id` por consistência), mas NÃO dependa de filtrar `family_id` no client pra segurança.
- RLS no banco cuida da segurança — o frontend passa user_id e family_id nos inserts
- Formato monetário: R$ brasileiro (1.000,00)
- Formato data: DD/MM/AAAA

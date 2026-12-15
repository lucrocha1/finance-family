# Fase 0 · Parte 1: identidade do Flow

Data: 15/12/2026. Roteiro geral em [docs/roteiro.md](../../roteiro.md).

## Intenção

O app deixa de ser o "Finance Family" e vira o **Flow**, um sistema pessoal do Lucas. Esta parte troca só a
cara: nome, logo, cores, fonte e o jeito de usar cor. O visual é minimalista, em preto e branco, e **a cor
aparece só quando significa alguma coisa**: ciano para dado, verde para positivo, vermelho para negativo.

## Decidido com o Lucas

- **Nome:** Flow. O logo é o wordmark "Flow" com o F de duas faixas curvas (imagem enviada em 14/12/2026).
- **Tema único, claro:** fundo cinza claro e frio (opção C dos mockups), cartões brancos com borda fina,
  texto quase preto. **Barra lateral preta**, com o logo em branco. Botão principal preto com texto branco.
- **Sem modo escuro por enquanto.** O botão de trocar tema sai.
- **Cor só em dado:** ciano para gráficos, barras de progresso e %; verde para positivo (receita, meta
  batida, dia cumprido); vermelho para negativo (gasto, atraso, dia perdido). **Sem amarelo:** atrasado é
  vermelho, e "vence em breve" é um selo neutro com contorno.
- **Gastos por categoria:** pizza em **tons de ciano** (opção B). A fatia maior fica com o tom mais escuro,
  são no máximo 5 categorias e o resto vira "Outros" em cinza, com a % na legenda.
- **A cor própria de cada categoria deixa de ser usada.** O seletor de cor sai do cadastro; a coluna
  `categories.color` continua no banco, sem uso.
- **Cores fixas de tipos** (dívida, investimento, agenda) viram cinza.
- **Fonte:** Inter, com números de largura fixa (`tnum`).
- **Ícone do app e favicon:** só o F. O logo é redesenhado em SVG a partir da imagem.

## Abordagens

1. **Trocar os valores das variáveis de cor e corrigir as cores fixas (escolhida).** O app já usa variáveis
   de tema em cerca de 1.700 lugares; mudando os valores, quase tudo ganha a cara nova de uma vez. Depois
   entram à mão os cerca de 240 pontos com cor fixa (146 hex em 12 arquivos e 96 classes de paleta em 17).
2. **Fazer junto a migração para o Tailwind 4**, com os tokens novos direto no `@theme`. Descartada:
   mistura troca de visual com troca de ferramenta, e um bug fica difícil de rastrear. O Tailwind 4 fica na
   parte 3 (Estrutura).
3. **Refazer tela por tela com componentes novos.** Descartada: semanas até o Flow aparecer.

## Tokens

Os valores abaixo vão para `src/index.css` (em HSL, como hoje). O bloco `.dark` sai.

| Papel | Token(s) | Valor |
|-------|----------|-------|
| Fundo da página | `--background` | #f0f1f3 |
| Cartão e popover | `--card`, `--popover` | #ffffff |
| Texto | `--foreground` (e os `*-foreground` de superfícies claras) | #0a0a0a |
| Texto secundário | `--muted-foreground` | #666a73 |
| Superfície secundária, trilho de barra | `--muted`, `--secondary`, `--accent` | #eceef1 |
| Borda | `--border`, `--input` | #e1e3e7 |
| Botão principal, foco | `--primary`, `--ring` | #0a0a0a (hover #262626), texto #ffffff |
| Dado (gráfico, barra, progresso) | novo `--data` | #06b6d4 |
| Dado em texto (%) | novo `--data-foreground`; `--info` | #0e7490 |
| Positivo | `--success` (texto) / gráfico | #15803d / #22c55e |
| Negativo | `--destructive` (texto e botão de apagar) / gráfico | #b91c1c / #ef4444 |
| Aviso | `--warning` | neutro: texto #0a0a0a, selo com contorno #a3a3a3 |
| Rampa de séries | novos `--data-1` … `--data-5`, `--data-other` | #164e63, #0e7490, #06b6d4, #67e8f9, #cffafe; Outros #d4d7dd |
| Barra lateral | `--sidebar-*` | fundo #0a0a0a; texto #a3a3a3; ativo: fundo #1f1f1f e texto #ffffff; borda #262626; rótulos de seção #525252 |

## Regras de uso

- Cor nunca é decoração. Ícone, título, item de menu e cabeçalho ficam em preto, cinza ou branco.
- Um gráfico de uma série usa `--data`. Com várias séries, usa a rampa, ordenada do maior valor (tom mais
  escuro) para o menor. Receita contra despesa usa verde e vermelho.
- Usos atuais de `primary` como cor de dado (gráfico, barra, número em destaque) passam para `--data`;
  `primary` fica só para botões e foco.
- Valores de dinheiro: positivo em verde, negativo em vermelho, neutro (saldo, total) em preto.

## O que muda

- `src/index.css`: tokens acima; sai o bloco `.dark`; saem o vidro (`.glass`, `.glass-card` e a
  "promoção" de `.bg-card`, `.bg-secondary`, `.bg-input` e `.bg-muted` para vidro com `!important`), o fundo
  ambiente, os brilhos e o gradiente verde da barra lateral; `.tabular-nums` e `.metric-value` passam a
  usar Inter com `tnum` (sai o JetBrains Mono); a barra de rolagem fica cinza.
- `tailwind.config.ts`: tokens novos (`data`, rampa) e raios novos.
- `ThemeContext` e `AppLayout`: tema fixo no claro, sem o botão de trocar.
- As 12 + 17 telas e componentes com cor fixa, seguindo as regras acima (inclui o seletor de cor da
  categoria e as cores de tipos em Dívidas, Investimentos e Agenda).
- Gráficos (Recharts): cores vindas dos tokens; pizza de categorias com a rampa.
- Marca: logo SVG (wordmark com `currentColor`, branco na barra lateral e preto no login) e o F;
  `favicon.png`, `apple-touch-icon.png`, `pwa-192.png`, `pwa-512.png` e `pwa-512-maskable.png` (F branco no
  preto, com margem de segurança); "Finance Family" vira "Flow" em `index.html`, no manifest do
  `vite.config.ts` (`name` e `short_name` = Flow), em `AppLayout`, `Login`, `ImportCsv`, `sw.ts`,
  `useEnsureNotificationsGenerated` e na rotina `generate-recurrences` (que precisa de novo deploy).
- `CLAUDE.md`: nome e seção de Design System atualizados.

## Fora desta parte

Navegação por espaços e itens novos da barra lateral; Tailwind 4; reorganizar o código (parte 3). Tirar a
família (parte 2): a tela SetupFamily só recebe a troca de tokens, porque ela sai na parte 2. Modo escuro.

## Chamadas minhas (para conferir)

- Raio dos cantos: 10px nos cartões e 8px em botões e campos (hoje são 16px), como nos mockups.
- Cartões sem sombra, só com borda; popovers e menus com sombra leve.
- O JetBrains Mono sai: números em Inter com largura fixa.
- `--warning` vira neutro em vez de amarelo.
- Cor da barra do navegador no celular (`theme-color`) igual à cor do topo do app no celular; a tela de
  abertura do app instalado (`background_color`) é preta, com o F branco.
- A notificação push passa a dizer "Flow", o que exige deploy de `generate-recurrences`.

## Como conferir

`npm run build` e `npm run lint` passam; cada tela aberta no navegador, sem nenhum verde, roxo, azul,
laranja, rosa ou amarelo fora das regras; o app instalado no celular mostra o nome Flow e o ícone F.

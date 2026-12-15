# Fase 0 · Parte 1: identidade e design system do Flow

Data: 15/12/2026, revisado no mesmo dia: o tema claro liso foi trocado pelo escuro de vidro da referência.
Roteiro geral em [docs/roteiro.md](../../roteiro.md).

## Intenção

O app deixa de ser o "Finance Family" e vira o **Flow**, um sistema pessoal do Lucas. Esta parte troca a
cara do app inteiro: nome, logo, cores, fontes, formas e o jeito de usar cor. O estilo é escuro, de vidro,
com painéis flutuantes, quase todo em tons de cinza; **a cor aparece quando significa alguma coisa**.

## Referência visual

**[docs/design/flow-referencia.html](../../design/flow-referencia.html)**: abrir no navegador, tema
"Escuro". É o padrão visual aprovado pelo Lucas ("de design não mudaria nada"). A tela desenhada é a Hoje
da Fase 1; nesta parte vale o **estilo** dela (painel, barra lateral, pílulas, itens, números, cores),
aplicado às telas que já existem. O logo original está em
[docs/design/flow-logo-original.png](../../design/flow-logo-original.png).

## Decidido com o Lucas

- **Nome:** Flow. Logo: o wordmark "Flow" com o F de duas faixas curvas. Ícone do app e favicon: só o F.
- **Tema escuro de vidro**, no estilo da referência. A versão clara foi testada e ficou de fora por ora
  (está no mesmo mockup, no botão "Claro").
- **Painéis de vidro flutuantes** sobre fundo quase preto; **barra lateral também de vidro e flutuante**,
  com o item ativo numa **pílula branca** com texto preto.
- **Cor:** ciano para dado (gráficos, progresso, %, destaque de gráfico); verde para positivo; vermelho
  para negativo. **Sem amarelo:** atrasado é vermelho, "vence em breve" é um selo neutro. O amarelo, o
  laranja e o azul da referência viram ciano.
- **Gastos por categoria:** pizza em **tons de ciano**: no máximo 5 categorias, o resto vira "Outros" em
  cinza, com a % na legenda.
- **A cor própria de cada categoria deixa de ser usada.** O seletor sai do cadastro; a coluna
  `categories.color` fica no banco, sem uso.
- **Cores fixas de tipos** (dívida, investimento, agenda) viram cinza.
- **Áreas** (chegam na Fase 1) têm uma bolinha colorida, como na referência. É a única cor fora de dado.
- **Fontes:** Inter no texto; números em JetBrains Mono, como na referência.

## Abordagens

1. **Trocar os valores das variáveis de cor e corrigir as cores fixas (escolhida).** O app já usa variáveis
   de tema em cerca de 1.700 lugares, e já é escuro, de vidro e com números em mono: o caminho é trocar
   verde por neutro e ciano, ajustar o vidro e as formas, e corrigir à mão os cerca de 240 pontos com cor
   fixa (146 hex em 12 arquivos e 96 classes de paleta em 17).
2. **Fazer junto a migração para o Tailwind 4.** Descartada: mistura troca de visual com troca de
   ferramenta, e um bug fica difícil de rastrear. O Tailwind 4 fica na parte 3 (Estrutura).
3. **Refazer tela por tela com componentes novos.** Descartada: semanas até o Flow aparecer.

## Tokens

Os valores vão para `src/index.css` (em HSL ou rgba, como hoje), num único tema: o bloco claro sai e o
escuro passa a ser o `:root`.

| Papel | Token(s) | Valor |
|-------|----------|-------|
| Fundo da página | `--background` | #050507, com um brilho central suave branco a 4–5% (sem cor) |
| Painel de vidro (cartão, popover, barra lateral) | `--card`, `--popover`, `--glass-*` | rgba(22,22,26,.55); borda rgba(255,255,255,.09); blur 22px, saturação 140%; sombra 0 16px 50px rgba(0,0,0,.5) + luz interna inset 0 1px 0 rgba(255,255,255,.05) |
| Item aninhado (dentro de painel) | novo `--inner` | rgba(255,255,255,.035); borda rgba(255,255,255,.07) |
| Chip de ícone, superfície secundária | `--muted`, `--secondary`, `--accent`, `--input` | rgba(255,255,255,.06); forte (aba ativa, trilho) rgba(255,255,255,.10) |
| Texto | `--foreground` | #f4f4f5; secundário #d4d4d8 |
| Texto apagado | `--muted-foreground`; novo `--faint` | #8a8a93; fraco #5a5a62 |
| Pílula ativa e botão principal | `--primary`, `--primary-foreground` | #f4f4f5, texto #0a0a0a |
| Foco | `--ring` | branco a 35% |
| Linhas e traços (conectores, barra zerada) | novo `--line`, `--dash` | rgba(255,255,255,.2) / .3 |
| Dado | novo `--data` | #22d3ee, brilho rgba(34,211,238,.35) |
| Positivo | `--success` | #4ade80 |
| Negativo | `--destructive` | #f87171 (texto); botão de apagar #ef4444 |
| Aviso | `--warning` | neutro (texto #f4f4f5, selo com contorno) |
| Rampa da pizza e de séries | novos `--data-1` … `--data-5`, `--data-other` | #22d3ee, #06b6d4, #0891b2, #0e7490, #155e75; Outros #3f3f46 |
| Status "ok" (conectado) | — | #22c55e com brilho |
| Áreas | (Fase 1) | espectro: #f59e0b, #eab308, #a3e635, #4ade80, #2dd4bf, #22d3ee, #60a5fa, #818cf8, #a78bfa, #c084fc |

## Formas e padrões

- **Raios:** painel 18px; item aninhado 12px; chip de ícone 9px (30×30); pílula (99px) em botões, abas,
  busca, itens do menu e selos; campos de formulário 12px.
- **Painel:** cabeçalho com chip de ícone, título (14px, 500), subtítulo apagado e, à direita, um meta
  ("2 itens", "9 de 10") ou ícones de ação.
- **Item aninhado:** ícone em círculo, título (12,5px, 500) e subtítulo, valor em mono à direita.
- **Abas:** grupo em pílula de vidro; a aba ativa ganha fundo branco a 10%.
- **Barra lateral:** flutuante (12px de margem), vidro, itens com ícone Lucide; ativo em pílula branca.
- **Gráficos de barra:** zero é um traço fino; as barras comuns são cinza; o destaque é ciano com brilho.
- **Números:** mono (`tabular-nums` já vira JetBrains Mono no app); o número herói de um painel ("R$ 4.210")
  é Inter 300 grande.
- **Ícones:** Lucide com traço 1,6.

## O que muda

- `src/index.css`: tokens acima num tema só; o verde sai de tudo (brilhos, gradiente do item ativo,
  `--accent-rgb`, rolagem); o fundo ambiente perde o halo verde e fica no brilho neutro; o vidro segue a
  tabela; o hover do `.glass-card` só clareia a borda, sem brilho colorido; a promoção de `tabular-nums`
  para mono continua.
- `tailwind.config.ts`: tokens novos (`data`, rampa, `inner`, `line`, `faint`) e raios.
- `ThemeContext` e `AppLayout`: tema fixo no escuro, sem o botão de trocar; a barra lateral vira painel de
  vidro flutuante com o item ativo em pílula branca (os itens do menu continuam os de hoje até a parte 3).
- As 12 + 17 telas e componentes com cor fixa, seguindo as regras (inclui o seletor de cor da categoria e as
  cores de tipos em Dívidas, Investimentos e Agenda).
- Gráficos (Recharts): cores dos tokens; pizza de categorias com a rampa.
- Marca: logo SVG (wordmark e F, a partir de `flow-logo-original.png`); `favicon.png`,
  `apple-touch-icon.png`, `pwa-192.png`, `pwa-512.png` e `pwa-512-maskable.png` (F branco no preto, com margem
  de segurança); "Finance Family" vira "Flow" em `index.html`, no manifest do `vite.config.ts` (`name` e
  `short_name` = Flow; `theme_color` e `background_color` = #050507), em `AppLayout`, `Login`, `ImportCsv`
  e `sw.ts`. Em `useEnsureNotificationsGenerated` (chave do navegador) e na rotina `generate-recurrences`
  (comentário com o nome do job), "finance-family" é interno e fica; nenhuma rotina precisa de novo deploy.
- `CLAUDE.md`: nome e seção de Design System atualizados, apontando para a referência.

## Fora desta parte

- **A tela Hoje** do mockup (esfera, saudação, barra de perguntar, painéis Agora/Feito hoje/Hábitos/Agenda/
  Saldo) é da Fase 1; as estrelas e a esfera aparecem só nela.
- **Busca e abas no topo, e os itens novos do menu:** parte 3 (Estrutura); **Áreas** na barra: Fase 1.
- **Voz** ("Gravar", "Falando", idioma da voz): aparece no mockup, mas não está no roteiro. Fica como ideia.
- Tirar a família (parte 2); Tailwind 4 (parte 3); tema claro.

## Chamadas minhas (para conferir)

- Só o tema escuro; o botão de trocar tema sai. A versão clara fica guardada no mockup.
- Estrelas e esfera só na tela Hoje; o resto do app usa o fundo quase preto com o brilho suave.
- Na pizza, a maior fatia fica com o ciano mais forte e as menores vão escurecendo: no fundo escuro, um tom
  escuro some.
- Campos de formulário com raio 12px; pílula só em botões, abas, busca, menu e selos.
- Ao passar o mouse, o painel só clareia a borda, sem brilho colorido.
- Número herói em Inter fina; números comuns em mono.
- A notificação push passa a dizer "Flow" pelo título padrão do `sw.ts`, sem deploy de rotina.
- Contas, cartões e metas seguem a mesma regra das categorias: o seletor de cor sai, criar grava uma cor
  neutra fixa e a coluna fica no banco.

## Como conferir

`npm run build` e `npm run lint` passam; cada tela aberta no navegador ao lado da referência, sem verde,
roxo, azul, laranja, rosa ou amarelo fora das regras; o app instalado no celular mostra o nome Flow e o
ícone F.

## Revisão depois da entrega (15/12/2026)

O Lucas conferiu as telas e mudou duas regras:

- **Cartões mantêm a cor própria.** O seletor de cor volta ao formulário do cartão e o cartão aparece com o
  degradê da cor escolhida (em Cartões e na fatura). Categorias, contas e metas continuam sem cor.
- **Pendente é amarelo.** O token `--warning` volta ao âmbar que o app já usava (`38 92% 52%`): selos de
  pendente e aviso, e o meio das barras de uso. A regra passa a ser ciano = dado, verde = positivo,
  vermelho = negativo, amarelo = pendente/atenção.

Na mesma rodada: escala de raio corrigida (painel 18px em `rounded-xl`, item 12px em `rounded-lg`), abas no
padrão da referência (branco 10% em pílula), número principal do Dashboard em Inter leve e os ajustes
pequenos apontados na revisão final.


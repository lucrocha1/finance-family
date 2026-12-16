# Tailwind 4 (Fase 0, parte 3, entrega 3)

## Intenção

Trocar a ferramenta de estilos do Flow do Tailwind 3 para o 4 sem mudar o que se vê. É a última peça da
fundação antes dos módulos novos: os componentes do shadcn que as telas de Tarefas vão usar já vêm
escritos para o Tailwind 4, e o tema passa a viver num lugar só (`src/index.css`).

## Metas

- O app com o Tailwind 4 (4.3.x), compilando local e na Vercel.
- Nenhuma mudança visual nas telas de hoje, conferida pelo estilo calculado de cada elemento antes e
  depois (abaixo), em tela larga e no celular, com diálogo e menu abertos.
- Tema só no CSS: sai o `tailwind.config.ts`; tokens, cantos, sombras e cores no `@theme` do
  `src/index.css`.
- CLAUDE.md e testes falando do jeito novo.

## Não-metas

- Trocar as cores para OKLCH ou mexer nos valores dos tokens (o `:root` continua em HSL).
- Atualizar os componentes do shadcn para a versão nova deles.
- Qualquer mudança de desenho.

## Antimetas (falhou, mesmo que "funcione")

- Os cantos de 9 px (`rounded-sm`) ou de 12/18 px mudarem de tamanho: o Tailwind 4 renomeia a escala
  de cantos, sombras e desfoque, e a ferramenta automática pode trocar o nome de uma classe para um
  tamanho diferente do nosso tema.
- O deploy da Vercel quebrar por falta do binário nativo do Tailwind 4 para Linux no lockfile.
- Vidro, `bg-card` promovido a vidro e números em mono (`tabular-nums`) perderem o efeito.

## Restrição

O Tailwind 4 pede Safari/iOS 16.4+, Chrome 111+ e Firefox 128+. O Lucas autorizou seguir em 16/12
("pode ir pro tailwind4") depois do aviso sobre o iOS.

## Abordagens

1. **Ferramenta oficial (`@tailwindcss/upgrade`) + revisão à mão + comparação de estilos.** Escolhida:
   a ferramenta faz o grosso (dependências, tema para CSS, nomes de classe) e a comparação pega o que ela
   errar.
2. **Tailwind 4 lendo o `tailwind.config.ts` de hoje (`@config`).** Menos mudança agora, mas o tema
   continua em dois lugares e os componentes novos do shadcn esperam o tema no CSS.
3. **Tudo à mão.** Mais lento e sem vantagem sobre a 1, que também passa pela revisão.

## Como fica (chamadas minhas)

- **Plugin do Vite** (`@tailwindcss/vite`) no lugar do PostCSS; saem `postcss.config.js` e
  `autoprefixer` (o Tailwind 4 já põe os prefixos).
- **Animações dos diálogos e menus:** `tailwindcss-animate` dá lugar ao `tw-animate-css`, que tem as
  mesmas classes (`animate-in`, `fade-in-0`, `zoom-in-95`...).
- **Tokens:** o `:root` fica como está (HSL sem `hsl()`, que os testes de tema conferem) e o `@theme
  inline` liga cada cor do Tailwind a ele (`--color-border: hsl(var(--border))`).
- **Cantos:** a escala do Flow continua com os mesmos nomes e tamanhos (`rounded-sm` 9 px, `md`/`lg` 12
  px, `xl`/`2xl` 18 px). Sombra e desfoque seguem a renomeação do 4, que mantém o tamanho.
- **Comportamentos do 4:** botão volta a ter a mãozinha do mouse (regra de base); o placeholder dos
  campos mantém a cor de antes; o efeito de passar o mouse só valeria em aparelho com mouse: recusado
  na execução (abaixo), o hover fica como no 3.
- **`@tailwindcss/typography`** sai se nada usar (`prose` não aparece no código).
- **`components.json`** do shadcn aponta para o Tailwind 4 (sem arquivo de config).

## Como conferir

- **Estilo calculado, antes e depois:** um script no navegador grava, para cada elemento, tamanho,
  margens, bordas, cantos, sombra, cores, fonte, filtros e cursor; outro compara, convertendo as cores
  para o mesmo espaço. Telas: Visão geral, Transações (e Planejadas), Cartões, fatura de um cartão,
  Investimentos, Dívidas, detalhe de uma dívida, Agenda de pagamentos, Metas & Orçamento (as duas abas),
  Relatórios, Ferramentas, Importar CSV, Configurações, uma tela Em breve; o diálogo "Nova Transação" e o
  Ctrl+K abertos; Visão geral e Transações na largura de celular. Diferença que sobrar é explicada ou
  corrigida.
- Testes, typecheck, build e lint (base de 52 erros / 7 avisos, todos de antes).
- Build de prévia da Vercel na branch antes de juntar na `main`.

## O que a execução decidiu (16/12)

A ferramenta oficial fez o grosso; a comparação do estilo calculado achou o resto.

- **A ferramenta errou em dois lugares**, desfeitos: trocou o nome da variante do botão
  (`variant="outline"` virou `"outline-solid"`, 15 vezes) e, no `chart.tsx`, transformou
  `border-[--color-border]` (variável local do elemento) em `border-border`; o certo é
  `border-(--color-border)`. Os cantos ela não mexeu.
- **Classes próprias em CSS comum, não em `@utility`.** No Tailwind 4 um `@utility` entra na ordem do
  Tailwind e perde para `absolute`, `overflow-*`, `border-*` e `shadow-*` no mesmo elemento (o
  `glass-card` deixaria de ser `relative`). `glass-card`, `bg-card`, `bg-popover`, `tabular-nums` e
  `metric-value` ficam numa `@layer utilities` escrita depois das classes do Tailwind, como no 3; o
  preço é não aceitar variante (um teste barra `hover:bg-card` e afins). `bg-secondary`, `bg-input` e
  `bg-muted` são usados com variante (`hover:`, `data-[state=...]:`), então ficam em `@utility`; nada
  no app soma `backdrop-*` a eles, a única propriedade em que a ordem nova mudaria algo.
- **Altura de linha fixa nos tamanhos de texto** (`--text-sm--line-height: 1.25rem` etc., os valores do
  3). O padrão do 4 é uma proporção, e um selo `text-[10px]` dentro de um `text-sm` passava de 20px
  para 14px de altura: as linhas da tabela de Transações encolhiam.
- **Célula de tabela com 1px de padding**, o do navegador, que o reset do 4 zera e o do 3 deixava.
- **`space-x`/`space-y` com a regra do 3** (margem no começo do item seguinte). O 4 põe no fim do
  anterior, e em elemento inline (o `<label>` em cima de um campo, em todo formulário) a margem vertical
  não ocupa espaço: o vão de 4 a 8px sumia. Um `@utility space-y-*`/`space-x-*` refaz a regra do 3
  (também com `sm:`) e uma regra de força zero, depois das do Tailwind, desliga a do 4.
- **Resultado:** nas 18 telas e estados, nenhum elemento mudou de posição ou tamanho, e nenhuma cor,
  fonte, borda, canto ou cursor mudou. Sobram só formas equivalentes: `rotate-180` e `translate-*` viram
  as propriedades `rotate` e `translate` (posição medida idêntica), sombras de tamanho zero e contorno
  transparente (`outline-hidden`). O detalhe de uma dívida não entrou (não há dívida cadastrada).

- **Revisão final** (um revisor de fora leu a branch inteira) achou cinco coisas que a comparação de
  estilo parado não pega, todas corrigidas com teste:
  - **Diálogo entrando torto.** No 4, `translate-x-[-50%]` vira a propriedade `translate`, que se
    soma à animação de entrada (que mexe em `transform`): o diálogo começava meia tela para a esquerda
    e para cima. O centro passa a ser `[transform:translate(-50%,-50%)]`, que a animação substitui como
    no 3 (medido: começa centrado, 2% abaixo e em 95% do tamanho). Um teste barra `translate-*` junto
    de `animate-in`/`slide-*`/`zoom-*` na mesma classe.
  - **Toast sem as cores do Flow.** O CSS do sonner fica fora de camada e, no 4, ganha de toda classe
    do Tailwind (no 3 as classes ganhavam por especificidade, porque o sonner usa `:where()`). As
    classes do toast ganham `!`; o `bg-muted` do botão cancelar fica sem, porque já é `!important` e
    com `!` a cor do tema, gerada depois, passaria na frente do vidro.
  - **Ações da linha de Transações sumidas no celular.** Elas só aparecem com `group-hover`, e o hover
    do 4 não vale no toque. `@custom-variant hover (&:hover)` devolve o hover do 3 (a receita do guia
    oficial); o `group-hover` segue junto.
  - **Cartão de investimento pulando no hover.** O `glass-card` animava só `transform`; o
    `hover:-translate-y-0.5` do 4 mexe em `translate`. A transição passa a incluir `translate`,
    `scale` e `rotate`.
  - **`cn()` desatualizado.** O tailwind-merge 2 não entende a escrita do 4 (`h-(--x)` não cedia a
    `h-8`; `outline-hidden` sumia diante de `outline-white`). Sobe para o 3.
  - Guarda: `space-x`/`space-y` só com número (a regra do 3 refeita não cobre `px`, `[valor]`,
    negativo nem `reverse`; nada no app usa).
- **Feixe da tela de login.** No 3 a animação `spin` apagava o `-translate-1/2` e o feixe deslizava na
  diagonal sem girar; no 4 os dois se somam e ele gira centrado, que é o que o código descreve ("feixe
  girando"). Fica como no 4. Para voltar ao de antes: `[transform:translate(-50%,-50%)]` no lugar do
  `-translate-x-1/2 -translate-y-1/2`.
- **Ficaram de fora, por ora:** a transição de botões e links passou de 150 para 200ms (o
  `duration-200` da base agora vale também para os `transition-*` das classes); o menu do `Select`
  entra 4px mais longe (o `translate-y-1` soma à animação, como no diálogo, mas em escala pequena);
  classe própria (`glass-card`, `bg-card`) ganha de uma variante responsiva no mesmo elemento (nenhum
  caso hoje); o `source("../src")` também lê `src/test` e gera algumas classes à toa.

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
  campos mantém a cor de antes; o efeito de passar o mouse só vale em aparelho com mouse (no celular
  deixa de "grudar" depois do toque): aceito, é melhor no celular.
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

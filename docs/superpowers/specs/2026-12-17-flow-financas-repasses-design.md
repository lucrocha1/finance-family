# Repasses — desenho

Data: 17/12/2026 · Fase 0 parte 4 (Finanças tela por tela) · Mockup aprovado pelo Lucas: artefato
"Flow · Finanças reorganizada", página Transações, telas "Novo repasse" e "Transações · Repasses".

## Por quê

O Lucas paga com frequência coisas para a mãe, o pai, a irmã e amigos, e eles devolvem depois, de uma
vez ou em parcelas. Hoje ele lança isso como despesa e receita nas categorias Mãe e Pai, e o gasto entra
no resultado do mês como se fosse dele. Nas palavras dele: "não é um gasto em si meu". Ele quer um botão
ao lado de "Nova transação" que lance tudo de uma vez, mais simples que despesa + receita, e um lugar para
ver quanto cada pessoa ainda deve.

## Objetivos

- Botão **Repasse** na lista de Transações abre um formulário curto: para quem, valor, o que foi, data do
  gasto, pagar com (conta ou cartão), quando devolve (de uma vez numa data, ou em N parcelas mensais a
  partir de uma data) e em que conta a devolução cai.
- Salvar cria, ligados entre si, o gasto e as devoluções (receitas pendentes).
- Gasto e devoluções ficam **fora do resultado do mês** e dos relatórios de receita e despesa; continuam
  mexendo nas contas, no cartão, no saldo previsto e na Agenda.
- Aba **Repasses** em Transações: quanto falta receber, um cartão por pessoa e a lista dos repasses, com
  "Recebi" para marcar a próxima devolução.

## Fora do escopo

- Editar o repasse inteiro de uma vez (trocar a pessoa, o número de parcelas). Edita-se cada lançamento
  pela edição normal; para mudar a estrutura, exclui e cria de novo.
- Campo "minha parte". Decisão do Lucas: numa conta dividida, a parte dele vai como despesa normal e o
  repasse leva só a parte do outro.
- Converter o histórico das categorias Mãe e Pai. Fica como está (continua contando no resultado).
- Cadastro de pessoas. O nome do amigo é texto; o formulário sugere os nomes já usados.

## O que não pode acontecer

- O repasse mudar o saldo das contas ou o limite do cartão de um jeito diferente de uma despesa e uma
  receita comuns.
- Uma devolução ficar sem o gasto (ou o gasto sem as devoluções) por um erro no meio do salvamento.
- O app quebrar antes da alteração do banco ser aplicada (a ordem de publicação está no fim).

## Jeitos considerados

1. **Duas colunas novas em `transactions`** (escolhido): `repasse_id` liga o gasto às devoluções, como o
   `transfer_group_id` liga as pernas da transferência; `repasse_pessoa` guarda para quem. O repasse
   continua sendo transação comum, então cartão, fatura, pendente, Agenda e avisos funcionam sem mudança.
2. Tabela `repasses` com as transações apontando para ela. Mais arrumado para editar o repasse inteiro,
   mas é mais código e mais um lugar para dar erro.
3. Categorias ou etiquetas ("Repasse · Mãe"). Sem mudar o banco, mas cada amigo vira categoria nova e
   uma etiqueta apagada sem querer tira o lançamento da conta.

O Lucas deixou o como comigo; fui pelo 1.

## Banco

Migration `supabase/migrations/20261217090000_transactions_repasse.sql`:

- `transactions.repasse_id uuid` (nulo fora de repasse) e `transactions.repasse_pessoa text`.
- Regra: os dois juntos — ou os dois nulos, ou `repasse_id` preenchido e `repasse_pessoa` com 1 a 60
  caracteres (sem contar espaços nas pontas).
- Índice parcial em `repasse_id` (onde não é nulo).
- A RLS de `transactions` já cobre (por usuário). Sem `family_id`.

## Como o repasse é gravado

Um insert só, com todas as linhas (um comando no banco: ou entra tudo, ou nada):

- **Gasto**: `type = expense`, sem categoria, `account_id` ou `card_id` conforme "Pagar com", situação
  pela regra do formulário normal (`statusGravado`: cartão e data futura gravam pendente).
- **Devoluções**: `type = income`, sem categoria, `status = pending`, na conta escolhida. Uma só ("de uma
  vez") ou N (2 a 48) no mesmo dia dos meses seguintes, com os centavos que sobram nas primeiras
  (`splitInstallments`). Com N > 1 a descrição leva o sufixo "(i/N)", como as parcelas.
- Todas com o mesmo `repasse_id` (novo uuid) e a mesma `repasse_pessoa`, e a mesma descrição base.
- Pessoa: "Mãe", "Pai", "Irmã" ou o nome do amigo. É amigo todo nome que não é um dos três.

## Regras dos números

- **Fora**: Resultado do mês e categorias da Visão geral (`counts()` em `lib/monthResult.ts`), resumo da
  lista de Transações, Relatórios (receitas, despesas e categorias) e o resumo mensal dos avisos
  (`generate-notifications`). O Orçamento já não conta (o repasse não tem categoria).
- **Dentro**: saldo das contas (trigger), fatura e limite do cartão, saldo previsto, Agenda.
- Na aba Repasses, por repasse: **valor** = o gasto; **devolvido** = devoluções recebidas; **falta** =
  devoluções pendentes; **quitado** = sem devolução pendente; **próxima** = a pendente de data mais cedo;
  **atrasada** = próxima com data antes de hoje.
- Por pessoa: soma do gasto, do devolvido e do que falta; nº de repasses com devolução atrasada.
- "Falta receber" no topo = soma do que falta; "Recebido em <mês>" = devoluções recebidas com data no mês
  de hoje.

## Telas (como no mockup)

**Lista de Transações.** Abas Transações · Planejadas · Repasses (com o nº de repasses em aberto). Na aba
Transações: Exportar CSV, **Repasse** (contorno, ícone de mão com moedas) e Nova transação. Linhas de
repasse: na coluna Categoria, o ícone e "Repasse · Mãe"; a devolução leva o selo "Devolução"; o valor em
cinza claro (como fatura e aporte), mas com o sinal + ou −.

**Formulário "Novo repasse".** Na ordem do mockup: Para quem (Mãe | Pai | Irmã | Amigo; em Amigo, o nome e
os nomes já usados para tocar), Valor (grande), O que foi + Data do gasto, Pagar com (Conta | Cartão, só
com cartão cadastrado; nota da fatura), Quando devolve (De uma vez + data, ou Em parcelas + nº + a partir
de; a dica "3× de R$ 200,00 · 10/01, 10/02 e 10/03"), Cai na conta, Cancelar e Salvar. Começa com: Mãe,
data de hoje, a primeira conta, de uma vez com a data daqui a um mês, e a conta da devolução = a mesma
do gasto (a primeira, se o gasto foi no cartão).

**Edição de uma linha de repasse** (pelo formulário normal): sem o campo Categoria; no lugar, a nota
"Repasse · Mãe. Fica fora do resultado do mês." Salva sem exigir categoria.

**Excluir.** O gasto de um repasse: pergunta e exclui o repasse inteiro (gasto e devoluções). Uma
devolução: só ela (serve para "ela não vai pagar essa parte").

**Aba Repasses.** Linha de explicação; resumo com "Falta receber" (ciano, é dado), "Recebido em <mês>" e
um cartão por pessoa (falta, barra devolvido/gasto, gastou e devolveu, "N atrasada(s)" em vermelho ou "em
dia" em verde quando não falta nada); lista com filtro Em aberto | Quitados | Todos e Pessoa. Colunas:
Data, O que foi, Pessoa (selo "amigo"), Valor, Devolvido (barra), Próxima devolução (data, valor e "i de
N" ou "de uma vez"; selo Atrasada), ações Recebi, Editar e Excluir. Sem repasses: estado vazio com o
botão Novo repasse.

## Decisões minhas (o Lucas pode corrigir)

- "Recebi" usa a mesma regra do "marcar como pago" da lista: devolução com data futura passa para hoje.
- Editar na aba Repasses abre o gasto na edição normal.
- Cartões por pessoa em ordem de quanto falta (maior primeiro), depois pelo nome.
- Lista da aba em ordem da data do gasto, da mais nova para a mais antiga.
- Se a consulta dos repasses falhar (por exemplo, a migration ainda não aplicada), a aba mostra um aviso
  em vez de quebrar a tela.

## Ordem de publicação

1. O Lucas aplica a migration no SQL Editor.
2. Merge no `main` (a Vercel publica o app).
3. Publicar `generate-notifications` (`--use-api`).

O app novo lê `repasse_id` na Visão geral; publicado antes da migration, a Visão geral quebraria.

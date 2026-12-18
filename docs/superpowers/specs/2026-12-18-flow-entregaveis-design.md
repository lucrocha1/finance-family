# Entregáveis nos projetos — desenho curto

18/12/2026. Pedido do Lucas e proposta aprovada por ele na conversa ("pode fazer os entregáveis assim").
Complementa `2026-12-17-flow-tarefas-projetos-design.md`.

## Por quê

Alguns projetos têm partes que juntam várias tarefas ("pra englobar tarefas de uma mesma área do
projeto"): em "Organizar a faculdade", o trabalho de Macro e a prova de Cálculo. O entregável é essa camada
entre o projeto e as tarefas. Vem do Vorne OS, mais leve: lá o entregável tem situação, aceite do cliente e
responsável; aqui não.

## O que é

- Entregável: **nome, prazo opcional e ordem**, dentro de um projeto. **Sem situação própria**: o progresso
  (feitas ÷ total menos canceladas, a mesma conta do projeto) mostra quando acabou; com 100% ele ganha um
  ✓ verde.
- **Opcional por projeto**: projeto sem entregável fica igual a hoje.
- Uma tarefa de projeto pode estar num entregável do mesmo projeto (ou em nenhum).

## As telas

- **Página do projeto, lateral**: um bloco "Entregáveis" abaixo do Progresso, com cada um (nome, "2/5",
  prazo) e "Novo entregável". Criar, renomear, mudar o prazo, subir e descer na ordem e apagar. Apagar
  pergunta antes e deixa as tarefas dele sem entregável. Projeto concluído: só leitura.
- **Página do projeto, Lista**: com pelo menos um entregável, as tarefas abertas se agrupam por entregável,
  na ordem deles ("Trabalho de Macro · 2/5 · prazo 20/12"), com "Sem entregável" no fim; as feitas
  recentes continuam no fim, como hoje. O [+] no título de um grupo cria a tarefa já dentro dele. Sem
  entregável nenhum, a lista continua agrupada por data.
- **Página do projeto, Quadro**: igual, por situação; o cartão mostra o nome do entregável.
- **Painel da tarefa**: o campo "Entregável" abaixo de Projeto, só quando o projeto da tarefa tem
  entregáveis (Nenhum ou um deles). Trocar o projeto tira o entregável.
- **Tarefas**: a tarefa de um entregável mostra "Projeto · Entregável".

## O banco

- Tabela `deliverables`: `project_id` → `projects` (`on delete cascade`), `name` (1 a 120, sem espaço nas
  pontas), `due_date date` opcional, `position int`; RLS por usuário como as outras, e insert e update
  conferem que o projeto é do usuário.
- `tasks.deliverable_id`: chave composta (`deliverable_id`, `project_id`) → `deliverables (id,
  project_id)`, `on delete set null (deliverable_id)`. É o que garante que o entregável é do mesmo projeto
  da tarefa (exige Postgres 15 ou mais; o diagnóstico da migration confere). Um check impede entregável
  em tarefa sem projeto.
- Migration nova; o Lucas aplica antes de publicar.

## Chamadas minhas

- Os grupos por entregável mostram só as abertas; as feitas ficam em "Feitas recentes", como hoje.
- A ordem dos entregáveis muda com subir e descer (sem arrastar).
- Fora do escopo: entregável no filtro de Tarefas, entregável no MCP (Fase 2), mover um entregável para
  outro projeto.

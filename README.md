# Flow

Sistema pessoal do Lucas: tarefas, notas, finanças e hábitos. Hoje só o módulo de Finanças existe; o
roteiro está em `docs/roteiro.md` e as regras do projeto no `CLAUDE.md`.

## Stack

- React + TypeScript + Vite + Tailwind CSS (shadcn/Radix nos componentes)
- Supabase (PostgreSQL + Auth + RLS)
- Recharts, Lucide React, React Router
- PWA (instala no celular, com notificações)

## Comandos

```bash
npm install
npm run dev     # http://localhost:8080 (usa o banco de produção)
npm test
npm run build
npm run lint
npm run icons   # regera favicon e ícones do PWA
```

## Variáveis de ambiente

Crie um arquivo `.env` com:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

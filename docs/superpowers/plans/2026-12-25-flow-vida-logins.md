# Vida · Logins — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A tela Logins (`/vida/logins`) com um cofre que cifra no navegador: o Lucas guarda, acha e copia as senhas dele,
e o banco só vê nome, site, favorito e datas.

**Architecture:** Migration com `vaults` e `logins` (RLS por usuário, gatilhos de versão). A criptografia é uma lib pura
(`lib/cofre.ts`, só WebCrypto). O `CofreProvider` (montado no `App.tsx`) guarda só a chave em memória e cuida de trancar;
a tela lê o banco, decifra e mostra.

**Tech Stack:** React 18 + TypeScript, Vite, Tailwind 4, shadcn/Radix, lucide-react, Supabase (cliente sem tipos), WebCrypto,
Vitest + Testing Library, PGlite. Nenhuma dependência nova.

**Spec:** `docs/superpowers/specs/2026-12-24-flow-vida-logins-design.md` (os textos da tela, os limites dos campos e as regras
saem de lá; em dúvida, vale o desenho).

**Execução:** direta, nesta sessão, com um revisor novo no ramo inteiro no fim (superpowers:executing-plans).

## Global Constraints

- Ramo `flow-vida-logins`, worktree `.claude/worktrees/flow-logins`. Nada de push no `main` sem o OK do Lucas.
- Nada do cofre em `console`, toast, endereço, `localStorage`, `sessionStorage`, IndexedDB, cache ou mensagem de erro.
- Só dados inventados em teste e exemplo (`voce@exemplo.com`).
- Formato `flow-cofre/v1`: PBKDF2-SHA256 600.000 (recusa < 600.000 e > 5.000.000) → HKDF-SHA256 → AES-GCM 256; sal 16
  bytes, IV 12 bytes, chave 32 bytes, texto completado a múltiplo de 64 até 8.192 bytes.
- Tranca em 15 minutos (`900_000` ms), conferindo a cada 15 s. Área de transferência: 30 s, desiste em 5 minutos.
- `src/components`, `src/lib`, `src/hooks` não importam de `@/modules/`; módulo não importa módulo. Cor só pelos tokens.
- pt-BR com acentos, datas DD/MM/AAAA. Comentários curtos, no estilo do repositório.
- Checagens em partes paralelas, cada uma em cerca de um minuto. Commits terminam com
  `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.

## Review Focus

1. **Voltar ao app depois de 20 minutos e o primeiro evento ser um toque:** tranca; o toque não renova o tempo. (Task 4)
2. **Dois toques em Salvar com a internet lenta:** nasce um login só. (Task 7)
3. **Trancar com uma leitura, decifra ou gravação a caminho:** o que chega depois não aparece. (Task 5)
4. **Senha de login com espaço na ponta, acento ou emoji:** guarda e copia exatamente como foi digitada; já a senha do
   cofre digitada no Windows abre no iPhone (NFC). (Tasks 2 e 3)
5. **Código de recuperação colado com quebra de linha, espaços e hifens, em minúsculas:** abre. (Task 2)

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `supabase/migrations/20261224120000_vida_logins.sql` | tabelas, checagens, gatilhos, RLS |
| `src/modules/vida/lib/cofre.ts` | criptografia, código de recuperação |
| `src/modules/vida/lib/logins.ts` | regras: site, busca, filtros, fraca, repetida |
| `src/modules/vida/lib/gerador.ts`, `lib/palavras.ts` | gerar senha |
| `src/modules/vida/lib/copiar.ts` | copiar e limpar a área de transferência |
| `src/modules/vida/lib/loginsBanco.ts` | ler e gravar no Supabase |
| `src/modules/vida/hooks/useCofre.tsx` | chave em memória, trancar |
| `src/modules/vida/hooks/useLogins.ts` | dados da tela, decifrar, gravar |
| `src/modules/vida/components/logins/*` | barra, lista, painel, formulário, janelas do cofre, cortina |
| `src/modules/vida/pages/Logins.tsx` | a tela |

---

### Task 1: O banco

**Files:** Create `supabase/migrations/20261224120000_vida_logins.sql`; Test `src/test/migrationLogins.test.ts` (PGlite, com
`bancoComSupabase()`, `create role anon nologin` e a migration nova por cima).

**Produces:** `public.vaults` (`id, user_id, kdf_iterations, password_salt, password_wrapped_key, password_iv, recovery_salt,
recovery_wrapped_key, recovery_iv, version, created_at, updated_at`) e `public.logins` (`id, user_id, vault_id, name, site,
favorite, content, content_iv, version, last_copied_at, created_at, updated_at`).

- [ ] **Step 1: Testes que falham.** Um `it` para cada linha:
  - cada usuário só vê, muda e apaga o seu cofre e os seus logins (o outro recebe 0 linhas);
  - `anon` não tem permissão em nenhuma das duas;
  - segundo cofre do mesmo usuário → erro `23505`;
  - login com `vault_id` de outro usuário, ou de cofre apagado → erro `23503`;
  - `update` do conteúdo com `version + 1` e IV novo passa e anda o `updated_at`; versão igual, pulada ou IV repetido falha;
  - mudar `name` ou `site` sem conteúdo novo falha; mudar só `favorite` ou `last_copied_at` passa, com a mesma `version` e
    o mesmo `updated_at`; mudar `version` sozinha falha;
  - trocar `id`, `user_id`, `vault_id` ou `created_at` falha;
  - `vaults`: mudar com `version + 1` passa; sem subir, falha;
  - checagens: iterações 599.999 e 5.000.001, sal de 23 caracteres, base64 com caractere inválido, `content` de 104 e de
    10.948 caracteres, `name` vazio, com espaço na ponta e com 81, `site` `javascript:alert(1)` e com 301;
  - apagar o cofre apaga os logins; apagar `auth.users` apaga os dois.
- [ ] **Step 2:** `npx vitest run src/test/migrationLogins.test.ts` → falha (arquivo não existe).
- [ ] **Step 3: Migration** no formato das outras (cabeçalho com diagnóstico, `begin; … notify pgrst, 'reload schema'; commit;`).
  Gatilhos `vaults_guard` e `logins_guard` (`before update`, `security invoker`, `set search_path = public`); erro com
  `raise exception … using errcode = 'check_violation'`. `updated_at` é do gatilho (`clock_timestamp()`), só quando o conteúdo
  muda. `revoke all … from anon`. Índice em `logins (user_id)`.
- [ ] **Step 4:** o mesmo comando → passa. **Step 5:** commit `feat(vida): banco do cofre de logins`.

### Task 2: A criptografia

**Files:** Create `src/modules/vida/lib/cofre.ts`; Test `src/test/vidaCofre.test.ts` (`@vitest-environment node`).

**Produces:**

```ts
export const ITERACOES = 600_000, ITERACOES_MAXIMAS = 5_000_000, SENHA_MINIMA = 16, DIFERENTES_MINIMOS = 8, TAMANHO_MAXIMO = 8_192;
export type JeitoDeEntrar = "senha" | "google" | "apple" | "outro";
export type ConteudoDoLogin = { nome: string; site: string | null; conta: string; entra: JeitoDeEntrar; senha: string;
  senhaTrocadaEm: string | null; senhaAnterior: string; duasEtapas: string; deQuem: string; notas: string; semAviso: boolean };
export type CamposDaSenha = { password_salt: string; password_wrapped_key: string; password_iv: string };
export type CamposDoCodigo = { recovery_salt: string; recovery_wrapped_key: string; recovery_iv: string };
export type RegistroDoCofre = CamposDaSenha & CamposDoCodigo & { id: string; kdf_iterations: number; version: number };
export type SessaoDoCofre = { cofreId: string; chave: CryptoKey }; // não exportável
export class SegredoErrado extends Error {}  export class ParametrosFora extends Error {}  export class ConteudoGrande extends Error {}
export function problemaDaSenha(senha: string): string | null;
export function lerCodigo(texto: string): { codigo: string } | { problema: string };
export function gruposDoCodigo(codigo: string): string[]; // 8 grupos de 4
export function criarCofre(senha: string): Promise<{ registro: Omit<RegistroDoCofre, "version">; codigo: string; sessao: SessaoDoCofre }>;
export function abrirComSenha(senha: string, reg: RegistroDoCofre): Promise<SessaoDoCofre>;
export function conferirCodigo(codigo: string, reg: RegistroDoCofre): Promise<void>; // lança SegredoErrado
export function trocarSenha(atual: string, nova: string, reg: RegistroDoCofre): Promise<CamposDaSenha>;
export function gerarOutroCodigo(senha: string, reg: RegistroDoCofre): Promise<{ codigo: string; campos: CamposDoCodigo }>;
export function recuperar(codigo: string, nova: string, reg: RegistroDoCofre):
  Promise<{ codigo: string; campos: CamposDaSenha & CamposDoCodigo; sessao: SessaoDoCofre }>;
export function cifrarLogin(c: ConteudoDoLogin, loginId: string, versao: number, s: SessaoDoCofre): Promise<{ content: string; content_iv: string }>;
export function decifrarLogin(l: { id: string; version: number; content: string; content_iv: string }, s: SessaoDoCofre): Promise<ConteudoDoLogin>;
```

Reembrulhar usa o `kdf_iterations` do registro (a coluna é uma só para a senha e o código).

- [ ] **Step 1: Testes que falham:**
  - `criarCofre` → `abrirComSenha` abre um login cifrado; `conferirCodigo` aceita o código; os tamanhos em base64 são 24, 16 e
    64 (os da migration);
  - senha errada → `SegredoErrado`; código errado → `SegredoErrado`; registro com `id` trocado → `SegredoErrado`;
  - senha criada com `é` em NFD abre com `é` em NFC; espaço na ponta conta como parte da senha;
  - 599.999 e 5.000.001 iterações → `ParametrosFora`, sem derivar;
  - `trocarSenha`: a nova abre, a antiga não, o código continua; `gerarOutroCodigo`: o antigo não abre mais; `recuperar`:
    abre com a nova, o código usado não vale mais, o novo vale, e um login cifrado antes ainda abre;
  - `decifrarLogin` falha com outro id, outra versão e outro cofre;
  - duas cifras do mesmo conteúdo diferem; senhas de 8 e de 12 caracteres dão `content` do mesmo tamanho; conteúdo vazio dá
    pelo menos 108 caracteres; o maior aceito dá 10.944; acima disso → `ConteudoGrande`;
  - conta, senha e notas com acento, emoji e espaço na ponta voltam idênticas;
  - `lerCodigo("7qkm-2xrb w9td\nh4vn …")` devolve os 32 em maiúsculas; com 30 → `"Faltam 2 caracteres."`; com 33 →
    `"Sobram 1 caracteres."` no singular correto (`"Sobra 1 caractere."`); com `0` → `"O código não tem 0."`;
  - `problemaDaSenha`: 15 → `"Faltam 1…"` no singular (`"Falta 1 caractere."`); 16 iguais → `"Use pelo menos 8 caracteres
    diferentes."`; 22 com 8 diferentes → `null`;
  - **formato fixo:** registro, código e login gravados no teste (gerados uma vez, com senha inventada) continuam abrindo;
  - a `chave` da sessão tem `extractable === false`.
- [ ] **Step 2:** `npx vitest run src/test/vidaCofre.test.ts` → falha. **Step 3:** implementar. **Step 4:** passa.
- [ ] **Step 5:** commit `feat(vida): cofre cifrado no navegador`.

### Task 3: Regras e gerador

**Files:** Create `lib/logins.ts`, `lib/gerador.ts`, `lib/palavras.ts` em `src/modules/vida/`; Test `src/test/vidaLogins.test.ts`.

**Produces:**

```ts
// logins.ts
export type LoginNaTela = { id: string; version: number; favorito: boolean; ultimaCopia: string | null; mudadoEm: string;
  nome: string; site: string | null; conteudo: ConteudoDoLogin | null; falhou: boolean; mexido: boolean };
export type Filtro = "todos" | "favoritos" | "revisar";
export type Aviso = { tipo: "fraca" | "repetida"; texto: string };
export function lerSite(texto: string): { site: string | null } | { problema: string };
export function siteCurto(site: string): string;                       // "www.netflix.com/x" → "netflix.com"
export function motivoFraca(senha: string, nome: string, conta: string): string | null;
export function avisos(logins: LoginNaTela[]): Map<string, Aviso>;
export function filtrar(logins: LoginNaTela[], busca: string, filtro: Filtro, avisos: Map<string, Aviso>): LoginNaTela[]; // já em ordem
export function situacaoDaSenha(senha: string, nome: string, conta: string, outros: LoginNaTela[]): { ok: boolean; texto: string } | null;
export const ENTRA_LABEL: Record<JeitoDeEntrar, string>;               // Senha, Com o Google, Com a Apple, Outro jeito
// gerador.ts
export function sortear(n: number): number;                            // 0..n-1 sem viés
export function gerarPalavras(): string;  export function gerarCaracteres(): string;
```

O nome do serviço ou da conta só torna a senha fraca se, tirando ele, sobram menos de 12 caracteres (uma senha gerada longa
não vira fraca por acaso).

- [ ] **Step 1: Testes que falham:**
  - `lerSite`: `netflix.com` → `https://netflix.com`; `http://192.168.0.1` fica; vazio → `null`; `javascript:alert(1)`,
    `data:text/html,x`, `ftp://a.b`, `net flix`, `netflix` e `https://u:s@a.com` → problema; mais de 300 → problema;
  - `motivoFraca`: 11 caracteres, só números, `senha123456789`, `Netflix2026!!` e `voce-exemplo1` (conta `voce@…` com 4 letras)
    dão motivo; `varanda-Pinho-83-sereno-lagoa` não;
  - `avisos`: duas iguais → repetida nas duas, com o nome da outra; três iguais → "e em mais 1"; fraca vence repetida;
    `semAviso`, quem não entra com senha e `senhaAnterior` ficam fora; ignorar uma não esconde o aviso da outra;
  - `filtrar`: `amazonia` acha "Amazônia"; acha por conta só com conteúdo aberto; ordem pt-BR sem diferenciar maiúscula e
    acento; `revisar` só os com aviso;
  - gerador: 200 sorteios de cada, todos no formato (`/^([a-z]+-){…}/` com uma inicial maiúscula e um número de 2 dígitos;
    20 caracteres com as 4 classes e sem `IlO01`) e nenhum fraco; `sortear(3)` descarta o resto (com `getRandomValues`
    falso devolvendo `0xffffffff` primeiro); lista com 2.048 palavras únicas, `/^[a-z]{4,8}$/`.
- [ ] **Step 2–4:** falha, implementar, passa. **Step 5:** commit `feat(vida): regras e gerador de senha dos logins`.

### Task 4: Trancar e copiar

**Files:** Create `hooks/useCofre.tsx`, `lib/copiar.ts` em `src/modules/vida/`; Modify `src/App.tsx` (o provider em volta do
`AppLayout`, dentro do `CronometroProvider`); Test `src/test/vidaTrancar.test.tsx`, `src/test/vidaCopiar.test.ts`.

**Produces:**

```ts
export const TRANCA_EM_MS = 900_000;
export function CofreProvider(props: { children: ReactNode }): JSX.Element;
export function useCofre(): { sessao: SessaoDoCofre | null; abrir(s: SessaoDoCofre): void;
  trancar(): void;                       // tranca aqui e nas outras abas
  trancarAqui(aviso?: string): void;     // só esta aba, com aviso opcional
  trancarOutras(): void };
export function copiarSegredo(texto: string, aviso: string): Promise<boolean>; // limpa depois
export function copiarComum(texto: string, aviso: string): Promise<boolean>;   // cancela a limpeza pendente
```

- [ ] **Step 1: Testes que falham** (relógio falso, `BroadcastChannel` falso com duas "abas"):
  - tranca em 15 min sem uso, com o aviso; uma tecla aos 14 min renova; tranca com o relógio andando para trás mais de 15 min;
  - 20 minutos depois (sem o intervalo rodar), `pointerdown` tranca em vez de renovar; `visibilitychange` visível também tranca;
  - `trancar()` numa aba tranca a outra; o tempo de uma não; trocar de usuário tranca; `trancarOutras` não tranca a própria;
  - `copiarSegredo` chama `writeText` no mesmo tick; limpa aos 30 s com foco; sem foco, limpa no `focus`; se o navegador recusa,
    limpa no próximo `click` ou `touchend` fora de `[data-copiar]`; aos 5 min desiste; outra senha recomeça; `copiarComum` e o
    evento `copy` cancelam; falha ao copiar → `false` e o toast "Não deu para copiar. Toque em Ver e copie à mão.".
- [ ] **Step 2–4:** falha, implementar, passa; `npx vitest run src/test/appLayout.test.tsx src/test/estrutura.test.ts` passa.
- [ ] **Step 5:** commit `feat(vida): trancar o cofre e limpar a área de transferência`.

### Task 5: Ler e gravar

**Files:** Create `lib/loginsBanco.ts`, `hooks/useLogins.ts` em `src/modules/vida/`; Test `src/test/vidaUseLogins.test.tsx`
(supabase falso em memória, criptografia de verdade com o registro fixo da Task 2).

**Produces:**

```ts
export type Gravou = "ok" | "conflito" | "erro";
export function useLogins(): {
  carregando: boolean; erro: boolean; recarregar(): Promise<void>;
  cofre: RegistroDoCofre | null; logins: LoginNaTela[]; aberto: boolean; // aberto = já decifrou com a sessão atual
  criarCofre(r: Omit<RegistroDoCofre, "version">, s: SessaoDoCofre): Promise<"ok" | "existe" | "erro">;
  mudarCofre(campos: Partial<CamposDaSenha & CamposDoCodigo>): Promise<Gravou>;
  apagarCofre(): Promise<boolean>;
  criar(c: ConteudoDoLogin, favorito: boolean): Promise<string | null>;
  salvar(id: string, versao: number, c: ConteudoDoLogin, favorito: boolean): Promise<Gravou>;
  favoritar(id: string, favorito: boolean): Promise<void>;
  marcarCopia(id: string): void;
  excluir(id: string): Promise<boolean>;
};
```

- [ ] **Step 1: Testes que falham:**
  - trancado: `conteudo` nulo em todos, nome e site de fora; destravado: conteúdo aberto e nome e site de dentro;
  - um login com `content` estragado vem com `falhou: true` e os outros abrem; nome de fora diferente do de dentro → `mexido`;
  - trancar com a decifra a caminho: o resultado não entra;
  - cofre lido com outro `id` tranca só aqui;
  - o que vai no `insert` e no `update` não contém a conta, a senha, a anterior nem as notas (procura no JSON inteiro);
  - `salvar` manda `version + 1` com `.eq("version", versao)`; 0 linhas → `"conflito"` e relê; `criar` com erro `23503` tranca;
  - `favoritar` desfaz se falhar; `marcarCopia` que falha não avisa;
  - `mudarCofre` usa a versão lida e devolve `"conflito"` com 0 linhas; `criarCofre` com `23505` → `"existe"` e relê.
- [ ] **Step 2–4:** falha, implementar, passa. **Step 5:** commit `feat(vida): leitura e gravação dos logins`.

### Task 6: As janelas do cofre

**Files:** Create em `src/modules/vida/components/logins/`: `CampoDaSenhaDoCofre.tsx`, `CodigoDeRecuperacao.tsx`,
`JanelaCriarCofre.tsx`, `JanelaRecuperar.tsx`, `JanelaTrocarSenha.tsx`, `JanelaOutroCodigo.tsx`, `JanelaApagarCofre.tsx`;
Modify `src/index.css` (impressão); Test `src/test/vidaJanelasDoCofre.test.tsx`.

**Produces:** cada janela recebe `aberta`, `onFechar` e as funções de gravar do `useLogins` de que precisa; ao terminar, chama
`useCofre().abrir(sessao)` quando houver sessão nova. `CodigoDeRecuperacao` recebe `codigo`, `onConfirmado`, `gravando`.

- [ ] **Step 1: Testes que falham:**
  - criar: senha curta e repetição diferente não avançam; o código aparece e `criarCofre` **não** foi chamado; último grupo
    errado não grava; certo grava e abre; fechar no passo do código pergunta antes e não grava;
  - recuperar: código errado → "Este código não abre o cofre."; certo → senha nova → código novo → só então `mudarCofre` com os
    seis campos de uma vez; conflito → "O cofre mudou em outro aparelho. Tente de novo.";
  - trocar senha: atual errada → "Senha do cofre errada."; certa manda só os três campos da senha e chama `trancarOutras`;
  - outro código: grava só depois de confirmar, só os três campos do código;
  - apagar: o botão só liga com `APAGAR`; diz "Isto apaga o cofre e 3 logins.";
  - o campo da senha do cofre tem `type="password"`, `autocomplete` certo e o usuário escondido `cofre:voce@exemplo.com`;
  - Imprimir some com `isStandalonePwa()` + `isIosDevice()`.
- [ ] **Step 2–4:** falha, implementar, passa. **Step 5:** commit `feat(vida): criar, recuperar e trocar a senha do cofre`.

### Task 7: A tela

**Files:** Create em `components/logins/`: `BarraDoCofre.tsx`, `ListaDeLogins.tsx`, `PainelDoLogin.tsx`, `JanelaLogin.tsx`,
`CampoSecreto.tsx`, `Cortina.tsx`; `pages/Logins.tsx`; Modify `src/App.tsx` (rota com `lazy`), `navigation.ts` (Logins `pronto`);
Test `src/test/vidaLoginsTela.test.tsx`, `navigation.test.ts`, `estrutura.test.ts`.

**Consumes:** tudo das Tasks 2 a 6. **Produces:** a rota `/vida/logins`.

- [ ] **Step 1: Testes que falham:**
  - sem cofre → "Crie o cofre para guardar os seus logins"; erro → "Tentar de novo";
  - trancado: sem conta nem senha no HTML; tocar na linha foca a senha do cofre e, ao destravar, abre aquele login; "Novo login"
    igual; três erros mostram o lembrete do código;
  - destravado: copiar senha chama `writeText` no mesmo clique e marca a cópia; Google mostra "Com o Google" sem copiar;
  - painel: Ver mostra, Esconder esconde, trocar de login esconde; senha anterior com Ver, copiar e Apagar; "Não avisar mais"
    salva `semAviso`; excluir pede confirmação com o nome; `mexido` mostra o aviso;
  - formulário: nome obrigatório; site inválido não salva; dois cliques em Salvar criam um só; mudar a senha preenche
    `senhaAnterior` e `senhaTrocadaEm` e zera `semAviso`; mudar só as notas não mexe em nenhum dos três; passar para Google
    guarda a senha em `senhaAnterior`; conflito oferece "Salvar por cima" e "Descartar e ver o atual"; fechar com mudança
    pergunta; o campo da senha **não** é `type="password"` e tem `autocomplete="off"`;
  - trancar fecha o painel e o formulário e limpa o `?login=`;
  - `visibilitychange` escondido cobre com a cortina; ao voltar ela sai e a senha revelada volta escondida.
- [ ] **Step 2–4:** falha, implementar, passa. **Step 5:** commit `feat(vida): tela Logins`.

### Task 8: O que fica em volta

**Files:** Modify `src/sw.ts`, `vercel.json`, `docs/roteiro.md`, `CLAUDE.md`, o desenho (a regra da Task 3); Test
`src/test/vidaProtecao.test.ts`.

- [ ] **Step 1: Teste que falha:** o `sw.ts` exclui `vaults` e `logins` da rota "supabase-api" (testa a expressão exportada em
  `src/lib/semCache.ts`: `foraDoCache(url: URL): boolean`, verdadeira para `/rest/v1/vaults` e `/rest/v1/logins`, falsa para
  `/rest/v1/tasks` e `/rest/v1/logins_x`); `vercel.json` tem as cinco diretivas para `/(.*)`; nenhum arquivo de
  `src/modules/vida` usa `console.`, `localStorage`, `sessionStorage` ou `indexedDB`.
- [ ] **Step 2–4:** falha, implementar, passa. **Step 5:** commit `feat(vida): cofre fora do cache e scripts só do próprio site`.
- [ ] **Step 6: Conferência inteira**, em partes paralelas: `npx vitest run` em 3 fatias (`--shard`), `npx tsc -p tsconfig.app.json
  --noEmit`, `npx eslint` nos arquivos do ramo, `npm run build`. Tudo passa.
- [ ] **Step 7: Olhar a tela** no computador e no celular (390 px) com dados inventados e comparar com o mockup; servir o `dist`
  com o cabeçalho do `vercel.json` e passar pelas telas sem erro de CSP no console.
- [ ] **Step 8: Revisor novo** no ramo inteiro (código e segurança); corrigir; push do ramo; entregar o SQL ao Lucas.

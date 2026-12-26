# Vida · Documentos — plano de construção

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a tela Documentos (`/vida/documentos`): o que vence, onde está o original, e número, notas e arquivos cifrados no cofre dos Logins, com avisos de vencimento.

**Architecture:** as peças do cofre e a leitura/gravação de linhas cifradas saem dos Logins para uma base usada pelas duas telas. Documentos soma a ela os arquivos (cifrados inteiros no aparelho, num bucket privado), com a ordem enviar → gravar → só confirmado apagar, garantida por um gatilho que registra o que saiu. Os avisos são uma função pura importada pela rotina diária.

**Tech Stack:** React 18, TypeScript, Vite 5, Tailwind 4, Supabase (Postgres, Storage, Edge Functions), WebCrypto, `pdfjs-dist` 6.5.438 (compilação `legacy`), Vitest, PGlite.

**Spec:** `docs/superpowers/specs/2026-12-25-flow-vida-documentos-design.md` (aprovado em 26/12/2026). Em dúvida, vale o desenho.

## Global Constraints

- Nada muda em `vaults`, em `logins` nem no formato `flow-cofre/v1` dos logins. `src/test/vidaCofre.test.ts` e `vidaCofreFixo.ts` não mudam.
- Número, nota, nome e conteúdo de arquivo nunca saem sem cifra: banco, armazenamento, toast, `console`, endereço, cache ou armazenamento do aparelho. `src/test/vidaProtecao.test.ts` barra log e armazenamento em `src/modules/vida`.
- Um arquivo só é apagado do armazenamento se está em `document_trash`, ou nas duas exceções do desenho (desistiu antes de gravar; pasta de um cofre comprovadamente apagado).
- Só dados inventados em teste, exemplo e commit. Tabela nova sem `family_id`, com RLS `user_id = auth.uid()` e permissão dita na migration.
- Cores só pelas regras do design system (`noHardcodedColors.test.ts`); hex só em `lib/`. Compartilhado não importa de `@/modules/`; módulo não importa módulo.
- Textos em pt-BR, como no desenho. Datas DD/MM/AAAA na tela, AAAA-MM-DD no código.
- Caminhos com aspas; nada de `rm -r`. Testes em partes paralelas: `npx vitest run --shard=N/3 --maxWorkers=2`, as três na mesma chamada.
- Commits terminam com `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`; push do ramo a cada tarefa. Merge no `main` só com o OK do Lucas.

## Review Focus

1. Nome de arquivo estranho (`../`, `:`, emoji, 300 letras, vazio): baixa com nome válido, cabe em 60 no formulário. → Tarefa 5
2. Foto panorâmica ou minúscula: nunca fica com lado zero nem é ampliada. → Tarefa 5
3. A tela aberta passa da meia-noite, e datas perto da virada do dia no fuso do Brasil: "17/01" nunca aparece como 16/01. → Tarefas 4 e 9
4. Dois toques em Salvar, e o mesmo arquivo escolhido duas vezes: uma gravação só; dois arquivos distintos, e escolher de novo o que foi tirado funciona. → Tarefa 10
5. PDF digitalizado com imagem JPEG 2000 ou JBIG2 (comum em scanner) debaixo da CSP: aparece, não fica em branco. → Tarefa 11

## Decisões que o desenho deixou para cá

- "Frente" e "Verso" valem para as duas primeiras **fotos** de CNH e Identidade; um PDF fica com o nome dele (a CNH digital é um arquivo só).
- Com mais de 90 dias, o texto nunca diz menos que "em 3 meses": 91 ou 92 dias às vezes não completam três meses, e "em 2 meses" logo abaixo de "em 90 dias" pareceria fora de ordem.
- O cofre trancou durante o envio: para antes de gravar o documento, e avisa que não foi salvo.
- Código do banco para arquivo já apagado: `DOC01`.
- Em Já renovei, emissão em branco mantém a antiga ("O resto continua como estava").

## Arquivos

| Caminho | Papel |
|---|---|
| `src/modules/vida/components/cofre/*` | peças do cofre, das duas telas: as de hoje em `components/logins/` menos `JanelaLogin`, `ListaDeLogins` e `PainelDoLogin`; mais `Campo.tsx`, `Blocos.tsx`, `FormularioDaSenha.tsx`, `JanelasDoCofre.tsx` |
| `src/modules/vida/lib/cofreBanco.ts` | `vaults`, `Falha` e códigos (sai de `loginsBanco.ts`) |
| `src/modules/vida/hooks/useLinhasDoCofre.ts` | a base: ler, decifrar por versão, gravar, conferir depois de queda, criar/mudar/apagar o cofre |
| `src/modules/vida/lib/{documentos,documentosBanco,arquivos}.ts` | regras; tabelas e bucket; preparar, nomear, baixar e compartilhar |
| `src/modules/vida/hooks/{useDocumentos,useArquivosDoDocumento}.ts` | dados e gravação; arquivos abertos em memória |
| `src/modules/vida/components/documentos/*` | `ListaDeDocumentos`, `PainelDoDocumento`, `JanelaDocumento`, `JanelaRenovar`, `CampoDeArquivos`, `ArquivoEmTelaCheia`, `LeitorDePdf` |
| `src/modules/vida/pages/Documentos.tsx` | a tela |
| `supabase/migrations/20261226120000_vida_documentos.sql` | tabelas, gatilhos, bucket, preferência |
| `supabase/functions/_shared/avisosDeDocumento.ts` | regra dos avisos |

---

### Task 1: a base comum do cofre (sem mudar nada na tela Logins)

**Files:** mover para `components/cofre/` (com `git mv`): `BarraDoCofre`, `CampoDaSenhaDoCofre`, `CampoSecreto`, `CamposDaSenhaNova`, `CodigoDeRecuperacao`, `Cortina`, `Janela`, `JanelaApagarCofre`, `JanelaCriarCofre`, `JanelaOutroCodigo`, `JanelaRecuperar`, `JanelaTrocarSenha`, `avisoDoCofre`. Criar `components/cofre/{Campo,Blocos,JanelasDoCofre}.tsx`, `lib/cofreBanco.ts`, `hooks/useLinhasDoCofre.ts`. Mudar `useLogins.ts`, `loginsBanco.ts`, `pages/Logins.tsx`, `JanelaLogin.tsx`, `PainelDoLogin.tsx` e os imports de `vidaJanelasDoCofre.test.tsx`. Teste novo: `src/test/vidaLinhasDoCofre.test.tsx`.

**Interfaces — Produces:**
```ts
// lib/cofreBanco.ts
export type Falha = { erro: string };
export const JA_EXISTE = "23505", SEM_COFRE = "23503", SEM_RESPOSTA = "";
export const falha(error): Falha;
export lerCofre(): Promise<{ cofre: RegistroDoCofre | null } | Falha>;
export inserirCofre, atualizarCofre, apagarCofre   // como hoje

// hooks/useLinhasDoCofre.ts
export type LinhaCifrada = { id: string; version: number; content: string; content_iv: string };
export type Cifrado = Pick<LinhaCifrada, "content" | "content_iv">;
/** Constante de módulo: o que muda de uma tela para a outra. `E`: as colunas à vista. */
export type TabelaDoCofre<L extends LinhaCifrada, C, E> = {
  ler(): Promise<L[] | Falha>;
  inserir(l: E & Cifrado & { id: string; vault_id: string }): Promise<L | Falha>;
  atualizar(id: string, versao: number, campos: E & Cifrado): Promise<L | null | Falha>;
  decifrar(l: L, s: SessaoDoCofre): Promise<C>;
  cifrar(c: C, id: string, versao: number, s: SessaoDoCofre): Promise<Cifrado>;
};
export type Montar<C, E> = (atual: C | null) => { conteudo: C; campos: E } | { parar: string };
export type Gravou<L> =
  | { estado: "ok"; linha: L } | { estado: "conflito" } | { estado: "incerto" }
  | { estado: "erro"; texto: string | null; codigo?: string }   // texto nulo: já foi dito
  | { estado: "parou"; motivo: string };
export function useLinhasDoCofre<L, C, E>(t: TabelaDoCofre<L, C, E>): {
  carregando; erro; recarregar; cofre; linhas: L[]; conteudos: Map<string, C | null> | null; aberto: boolean;
  gravar(id: string, sobre: { versao: number; conteudo: C | null } | null, montar: Montar<C, E>): Promise<Gravou<L>>;
  tirarLinha(id): void; trocarLinha(id, campos: Partial<L>): void;
  refSessao; usarCofre; criarCofre; mudarCofre; apagarCofre;
}
export const chaveDaLinha = (l) => `${l.id}:${l.version}`;
export type UseCofreDaTela = Pick<…, "usarCofre" | "criarCofre" | "mudarCofre" | "apagarCofre" | "cofre">;
```
`gravar` cifra, manda, e sem confirmação relê: mesma cifra → ok; cifra de uma tentativa daqui (`mandadas`) → decifra a linha do banco e chama `montar` de novo sobre ela; não leu → `incerto`; versão diferente ou linha sumida → `conflito`; igual a antes → `erro`. `SEM_COFRE` tranca, relê e devolve `texto: null`. `useLogins` fica fino: mesma API de hoje, `incerto` vira toast ERRO e `"erro"`.

`Campo` (rótulo, erro, dica, filho com `id` e `texto`), `ROTULO` e `SEM_NAVEGADOR` saem de `JanelaLogin`; `Bloco`, `Copiar`, `Segredo` e `Par` saem de `PainelDoLogin`. `JanelasDoCofre({ janela, onJanela, api, quantos })` desenha criar, recuperar, apagar, trocar e outro.

- [ ] Teste novo em `vidaLinhasDoCofre.test.tsx`, com uma tabela mínima sobre o banco falso: "não dá para saber" devolve `incerto` sem toast; tentativa daqui reconhecida chama `montar` de novo com o conteúdo do banco; `montar` com `parar` não manda nada; linha excluída em outro lugar devolve `conflito`. Rodar: falha por não existir o módulo.
- [ ] Extrair. Rodar `vidaLinhasDoCofre`, `vidaUseLogins`, `vidaLoginsTela`, `vidaJanelasDoCofre`, `vidaTrancar`, `vidaCofre`, `vidaProtecao`: tudo passa, e o `git diff` dos testes dos Logins só tem linhas de `import`.
- [ ] Tipos, lint, suíte inteira. Commit `refactor(vida): base comum do cofre para Logins e Documentos`.

### Task 2: o banco

**Files:** `supabase/migrations/20261226120000_vida_documentos.sql`, `src/test/migrationDocumentos.test.ts`, `src/test/pgliteSupabase.ts` (papel `service_role`, se preciso, só no teste novo).

**Produces:** tabelas `documents` e `document_trash`, gatilhos `documents_guard` (antes de inserir ou mudar) e `documents_trash` (depois de mudar ou apagar, `security definer`), bucket `documentos`, coluna `cat_documentos`. Erro `DOC01`: "Este arquivo já foi apagado."

Colunas e checagens como na tabela do desenho; `content` e `content_iv` com as mesmas checagens dos logins. `documents_guard` confere também repetição e nulo em `files` e `remind_before`. `document_trash`: o app tem `select` e `update (erased_at)`; a política de `update` só alcança linha com `erased_at` nulo e exige preencher. Bucket com `on conflict (id) do update` de `public`, limite (11.534.336) e tipo. Três políticas em `storage.objects` (ver, criar, apagar), nenhuma de `update`.

- [ ] Testes: isolamento nas duas tabelas e no bucket; `anon` sem nada; `service_role` lê `documents`; versão e cifra novas em toda mudança; `id`, dono, cofre e `created_at` não mudam; cada checagem (nome com espaço na ponta, tipo fora da lista, 11 arquivos, repetido, nulo, aviso repetido, aviso sem vencimento, `45d`, lugar vazio); lixo ao trocar, ao excluir e na cascata do cofre; excluir o usuário com documentos passa; `DOC01` antes e depois de `erased_at`; o app não insere no lixo, não muda outra coluna e não desfaz `erased_at`; funciona sem a permissão automática; uma transação só, sem `family`.
- [ ] Ver falhar (arquivo não existe), escrever a migration, ver passar. Commit `feat(vida): tabelas e armazenamento dos documentos`.

### Task 3: a cifra

**Files:** `src/modules/vida/lib/cofre.ts`, `src/test/vidaCofreDocumentos.test.ts`, `src/test/vidaDocumentoFixo.ts`.

**Produces:**
```ts
export type TipoDeArquivo = "image/jpeg" | "application/pdf";
export type ArquivoGuardado = { id: string; nome: string; tipo: TipoDeArquivo; tamanho: number };
export type ConteudoDoDocumento = { numero: string; emissao: string | null; notas: string; arquivos: ArquivoGuardado[] };
export cifrarDocumento(c, documentoId, versao, s): Promise<{ content; content_iv }>;
export decifrarDocumento(l, s): Promise<ConteudoDoDocumento>;
export cifrarArquivo(b: Bytes, documentoId, arquivoId, s): Promise<Bytes>;   // 0x01 | IV 12 | cifrado
export decifrarArquivo(b: Bytes, documentoId, arquivoId, s): Promise<Bytes>;
```
- [ ] Testes: ida e volta; não abre com outro cofre, documento, arquivo ou versão; login não abre como documento nem o contrário, com o mesmo id; primeiro byte diferente de 1 é recusado; arquivo mexido em um byte não abre; o texto cifrado de documentos de tamanhos próximos tem o mesmo comprimento; documento e arquivo fixos (gerados uma vez com o cofre fixo) abrem.
- [ ] Falhar, implementar sobre `empacotar` já existente (generalizado por JSON), passar, com `vidaCofre.test.ts` intocado. Commit `feat(vida): cifra dos documentos e dos arquivos`.

### Task 4: as regras

**Files:** `src/modules/vida/lib/documentos.ts`, `src/test/vidaDocumentos.test.ts`. `semAcento` sai de `logins.ts` para `lib/texto.ts`.

**Produces:**
```ts
export type TipoDeDocumento = "identidade" | "cnh" | "passaporte" | "seguro" | "contrato" | "certidao" | "outro";
export const TIPOS: { value: TipoDeDocumento; label: string }[];
export type Antecedencia = "30d" | "60d" | "90d" | "8m";
export const ANTECEDENCIAS: { value: Antecedencia; label: string }[];
export const SUGESTAO: Record<TipoDeDocumento, { avisos: Antecedencia[]; naoVence: boolean }>;
export type DocumentoNaTela = { id; version; tipo; nome; vencimento: string | null; avisos: Antecedencia[]; onde: string | null;
  quantosArquivos: number; conteudo: ConteudoDoDocumento | null; falhou: boolean };
export dataDoAviso(vencimento: string, a: Antecedencia): string;
export quandoVence(vencimento: string, hoje: Date): { curto: string; frase: string };  // "em 23 dias" / "Vence em 23 dias"
export situacao(d, hoje): "vencido" | "breve" | "emDia" | "naoVence";
export secoes(docs, hoje): { id; titulo; itens }[];
export filtrar(docs, busca, soVencendo, hoje): DocumentoNaTela[];
export textoDosAvisos(a: Antecedencia[]): string;      // "8 meses, 60 dias antes e no dia" | "Só no dia"
export montarDocumento(f: CamposDoDocumento, hoje): { dados: DadosDoDocumento } | { problemas };
export montarRenovacao(f: CamposDaRenovacao, atual: DocumentoNaTela, hoje): { dados: DadosDoDocumento } | { problemas };
export type DadosDoDocumento = { tipo; nome; vencimento; avisos; onde; numero; emissao; notas };
```
- [ ] Testes: as viradas (ontem, hoje, amanhã, 90, 91, 92 dias, 24 e 25 meses, 29/02, 31/10 menos 8 meses = 28/02); ordem de cada seção; passaporte em breve com 8 meses; hoje não é vencido; busca sem acento por nome, lugar e tipo; sugestões do desenho; problemas ("Dê um nome ao documento.", "Diga a data, ou marque que não vence.", "Complete a data.", "A emissão não pode ser depois de hoje.", "Cabem 80 caracteres, e aqui há 81.", "Precisa ser depois de 17/01/2027."); datas lidas como dia local.
- [ ] Falhar, implementar com `date-fns`, passar. Commit `feat(vida): regras dos documentos`.

### Task 5: preparar, baixar e compartilhar arquivos

**Files:** `src/modules/vida/lib/arquivos.ts`, `src/test/vidaArquivos.test.ts`.

**Produces:**
```ts
export class ArquivoRecusado extends Error {}
export const MAXIMO_DE_ARQUIVOS = 10, PDF_MAXIMO = 10 * 1024 * 1024, LADO_MAXIMO = 2_400;
export type ArquivoPronto = { id: string; nome: string; tipo: TipoDeArquivo; bytes: Uint8Array<ArrayBuffer> };
export medidas(l: number, a: number): { largura: number; altura: number };  // nunca amplia, nunca zero
export prepararArquivo(f: File): Promise<{ tipo; bytes }>;     // lança ArquivoRecusado com o texto da tela
export nomeInicial(f: File, tipo: TipoDeDocumento, fotosAntes: number, daCamera: boolean, usados: string[]): string;
export nomeParaBaixar(documento: string, a: { nome; tipo }): string;     // "CNH - Frente.jpg"
export tamanhoLegivel(bytes: number): string;                             // "1,2 MB"
export entregar(files: File[]): Promise<"feito" | "cancelou" | "toque" | "erro">; // toque: precisa de outro toque
```
Foto: `<img>` com `decode()`, canvas com fundo branco, `toBlob("image/jpeg", 0.9)`; em branco = todos os pixels iguais, lidos em faixas e parando no primeiro diferente. PDF: começa com `%PDF-`. `entregar` compartilha com `navigator.share` se o aparelho é de toque e `canShare` aceita; senão baixa.

- [ ] Testes (canvas e imagem simulados): cada recusa com o texto do desenho; HEIC que não abre; panorâmica 12000×800 e 1×5000; foto uniforme recusada; nomes do Review Focus 1; "Frente"/"Verso"/"Foto 1"; compartilhar cancelado, sem toque, sem suporte.
- [ ] Falhar, implementar, passar. Commit `feat(vida): preparo e entrega dos arquivos`.

### Task 6: gravar, trocar e apagar

**Files:** `lib/documentosBanco.ts`, `hooks/useDocumentos.ts`, `src/lib/semCache.ts`, `src/test/vidaBancoFalso.ts` (tabelas `documents` e `document_trash` com o gatilho imitado, `storage` em memória com falhas), `src/test/vidaUseDocumentos.test.tsx`, `src/test/vidaProtecao.test.ts`.

**Produces:**
```ts
export type Gravacao = { id: string; sobre: DocumentoNaTela | null; dados: DadosDoDocumento;
  nomes: Record<string, string>; tirados: string[]; postos: ArquivoPronto[] };
export type Resultado = { estado: "ok" | "conflito" | "incerto" | "trancou" } | { estado: "erro"; texto: string | null }
  | { estado: "demais"; tirar: number } | { estado: "apagados"; ids: string[] };
export function useDocumentos(): UseCofreDaTela & { carregando; erro; recarregar; aberto; documentos: DocumentoNaTela[];
  salvar(g: Gravacao, aoEnviar: (n: number, total: number) => void): Promise<Resultado>;
  desistir(postos: string[]): Promise<void>; excluir(id: string): Promise<boolean>;
  baixarArquivo(documentoId: string, a: ArquivoGuardado): Promise<Uint8Array<ArrayBuffer>> };
export caminho(usuario, cofre, arquivo): string;
```
Lista gravada = (arquivos de dentro da cifra que estão em `files` no banco agora − `tirados`, com `nomes`) + `postos`. Upload que responde "já existe" conta como enviado. Download com `cache: "no-store"`. A limpeza roda ao confirmar, ao excluir e quando a tela abre.

- [ ] Testes, um por caminho do desenho: envio falha e nada é gravado; resposta perdida; releitura que também falha (`incerto`) seguida de `desistir` com o arquivo gravado no banco (fica) e com a releitura provando que não está (apaga); `desistir` antes de gravar apaga; segunda tentativa com a lista mudada no outro aparelho não traz de volta o que saiu lá; documento excluído lá e salvo de novo com o mesmo id; posto que já foi para o lixo → `apagados`; passa de 10 → `demais` sem enviar; trancou no envio → `trancou`; o lixo só é marcado depois de o armazenamento confirmar, e a próxima abertura tenta de novo; em toda a suíte, nenhum caminho apaga um arquivo que esteja em `documents.files`; nada secreto em `enviados` nem nos nomes do armazenamento; arquivo que não confere não sobe.
- [ ] Falhar, implementar, passar. Commit `feat(vida): gravação dos documentos e dos arquivos`.

### Task 7: apagar o cofre leva os dois, e os textos

**Files:** `useLinhasDoCofre.ts`, `cofreBanco.ts`, `JanelaApagarCofre.tsx`, `JanelasDoCofre.tsx`, `CodigoDeRecuperacao.tsx`, `JanelaCriarCofre.tsx`, `JanelaTrocarSenha.tsx`, testes do cofre.

`apagarCofre(): Promise<"ok" | "erro" | "incerto">`: apaga com `.select("id")`; sem linha devolvida ou sem resposta, relê para provar. Só com `ok` esvazia a pasta `<usuário>/<cofre>` (`list` de 100 em 100, repetindo do começo até vir vazia ou falhar) e roda a limpeza. `contar(tabela): Promise<number | null>`. `quantos: { logins: number | null; documentos: number | null }`.

- [ ] Testes: "Isto apaga o cofre, 12 logins e 8 documentos com os arquivos deles."; um lado zero; lado desconhecido ("os documentos"); resposta perdida com e sem releitura; a pasta de outro cofre fica; pasta com 250 arquivos; falha ao listar não quebra. Textos novos do código, de criar e de trocar.
- [ ] Falhar, implementar, passar. Commit `feat(vida): apagar o cofre leva os documentos`.

### Task 8: os avisos

**Files:** `supabase/functions/_shared/avisosDeDocumento.ts`, `supabase/functions/generate-notifications/index.ts`, `src/hooks/useNotificationPreferences.ts`, `src/pages/Settings.tsx`, `src/test/avisosDeDocumento.test.ts`.

**Produces:**
```ts
export type DocumentoParaAviso = { id: string; name: string; expires_on: string | null; remind_before: string[]; place: string | null };
export avisosDeDocumento(docs: DocumentoParaAviso[], hoje: string): { kind: "document_expiry"; severity; title; body; link_to; dedup_key }[];
export emSilencio(p: { quiet_start: number | null; quiet_end: number | null }, hora: number): boolean;
export esperaOSilencio(p, hora): boolean;   // em silêncio agora, mas não às 7h
```
`index.ts` passa a usar `emSilencio` no lugar de `inQuietHours` e pula os documentos quando `esperaOSilencio`.

- [ ] Testes: cada antecedência; dia pulado; cadastro a 23 dias gera um; renovado muda a chave; vencido há 7 e há 8 dias; textos e severidades da tabela; o texto igual ao de `quandoVence` por 3 anos para trás e para a frente, dia a dia; silêncio 22–7, 6–8 e nenhum; o link acha a tela; `index.ts` lê só as cinco colunas.
- [ ] Falhar, implementar, passar. Commit `feat(vida): avisos de vencimento`.

### Task 9: a tela

**Files:** `pages/Documentos.tsx`, `components/documentos/{ListaDeDocumentos,PainelDoDocumento}.tsx`, `components/cofre/{BarraDoCofre,FormularioDaSenha}.tsx`, `App.tsx`, `navigation.ts`, `src/test/{vidaDocumentosTela,navigation,estrutura}.test.*`.

`BarraDoCofre` ganha `textos?: { trancado: string; destravado: string }` e `compacta?: boolean` (abaixo de 1024 px, trancada: uma linha com Destravar). A referência que a tela usa passa a ser `{ focus(): void }` (`useImperativeHandle`, mostra o campo com `flushSync` e foca). `PainelDoDocumento` abre trancado; no celular traz o `FormularioDaSenha`.

- [ ] Testes: seções e contagens; trancado, nem número, nota ou nome de arquivo no HTML; painel abre trancado pelo endereço; destravar completa o painel; trancar com ele aberto mantém o painel e tira o secreto; Vencendo some com zero; busca; Editar trancado leva à senha e depois segue; vazios e erros do desenho; id que não existe sai do endereço; virada da meia-noite muda a seção; "Apagar o cofre" conta os dois nas duas telas; rota e mapa.
- [ ] Falhar, implementar, passar. Commit `feat(vida): tela Documentos`.

### Task 10: Novo, Editar e Já renovei

**Files:** `components/documentos/{JanelaDocumento,JanelaRenovar,CampoDeArquivos}.tsx`, `src/test/vidaDocumentosJanelas.test.tsx`.

`CampoDeArquivos({ guardados, nomes, postos, onMudar, tipo, ocupado })`: arrastar, Escolher (vários), Tirar foto (só `pointer: coarse`), nome editável, X. Tirar sempre põe o `id` em `tirados`. Uma peça comum, `useGravacaoDeDocumento`, dona do estado de envio, conflito, dúvida, aviso ao sumir e `desistir`, para as duas janelas.

- [ ] Testes: ordem dos campos; sugestões que param quando ele mexe; "Este documento já venceu."; Salvar com dois toques manda um; mesmo arquivo duas vezes; escolher de novo o tirado; progresso "Enviando 1 de 2…"; conflito com "Salvar por cima" sem trazer de volta o que saiu; excluído em outro aparelho, com Salvar de novo e Descartar; `incerto` deixa o formulário aberto; `demais` e `apagados` dizem o quê; fechar com mudança pergunta e chama `desistir`; trancar avisa e não chama; Já renovei com "Apagar os antigos" marcado e desmarcado; excluir pelo nome, com a conta dos arquivos.
- [ ] Falhar, implementar, passar. Commit `feat(vida): novo, editar e renovar documento`.

### Task 11: ver os arquivos

**Files:** `hooks/useArquivosDoDocumento.ts`, `components/documentos/{ArquivoEmTelaCheia,LeitorDePdf}.tsx`, `PainelDoDocumento.tsx`, `vite.config.ts`, `src/test/{vidaArquivosNaTela,vidaProtecao}.test.*`.

**Produces:** `useArquivosDoDocumento(d: DocumentoNaTela, baixar): { estado(id): "parado" | "buscando" | "pronto" | "falhou"; url(id): string | null; bytes(id); buscar(id): Promise<boolean> }`: fotos ao abrir, PDF no toque; libera os `blob:` ao trocar, fechar ou trancar.

`LeitorDePdf` (`React.lazy`) importa `pdfjs-dist/legacy/build/pdf.mjs` e o worker com `?worker` (`worker.format: "es"`), `useWasm: false` e `wasmUrl` = `/pdfjs/` (no dev, `/node_modules/pdfjs-dist/wasm/`): os dois leitores de imagem sem WebAssembly, emitidos por um plugin curto no `vite.config.ts`, porque a CSP não deixa compilar WebAssembly. `globIgnores`: `pdfjs/**`, `assets/LeitorDePdf-*`, `assets/pdf.worker*`. Uma tela de desenho por página, só perto da vista, com no máximo 2 pontos por pixel.

- [ ] Testes: foto aparece e PDF não é buscado sem toque; "Não abriu" e Tentar de novo só no que falhou; trancar com foto em tela cheia tira tudo e libera os endereços; "Preparando…" → "Compartilhar agora"; PDF com senha e PDF estragado com os textos do desenho.
- [ ] Falhar, implementar, passar. `npm run build`; conferir que o leitor não está na lista do `sw.js`. Commit `feat(vida): ver fotos e PDF dentro do Flow`.

### Task 12: conferência e documentos

**Files:** `CLAUDE.md`, `docs/roteiro.md`.

- [ ] `CLAUDE.md`: módulo, tabelas, bucket, regra de apagar arquivo, formato, leitor de PDF. `docs/roteiro.md`: Documentos.
- [ ] À mão, com o site compilado, a CSP do `vercel.json` e um Supabase de mentira local: lista, painel, foto, PDF comum, PDF com JPEG 2000 e JBIG2, baixar, trancar, no computador e em 390 px, sem erro no console; Logins de novo.
- [ ] Suíte inteira, tipos, lint, build. Commit. Revisão independente do ramo, uma rodada de consertos, e só então pedir ao Lucas: SQL, função, OK do merge, ensaio no iPhone.

import { vi } from "vitest";

// O Supabase de mentira dos testes do cofre: as tabelas e o armazenamento em memória, com o que as telas usam e o
// que os gatilhos fazem. Guarda tudo o que foi mandado, para conferir que nada sai sem cifra.
type Linha = Record<string, unknown>;
type Erro = { code?: string; statusCode?: string; message: string };
type Resposta = { data: unknown; error: Erro | null; count?: number | null };
type Tabela = "vaults" | "logins" | "documents" | "document_trash";

export const banco = {
  vaults: [] as Linha[],
  logins: [] as Linha[],
  documents: [] as Linha[],
  document_trash: [] as Linha[],
  /** O bucket `documentos`: caminho → bytes. */
  arquivos: new Map<string, Uint8Array>(),
  /** Arquivo apagado enquanto estava num documento. Tem que ficar vazio em todo teste. */
  violacoes: [] as string[],
  /** "documents.update" ou "storage.upload" → roda antes de cada pedido desses. */
  antesDe: {} as Record<string, (() => void) | undefined>,
  /** "logins.insert" → código do erro que a próxima e as seguintes devolvem. */
  falhar: {} as Record<string, string | undefined>,
  /** "logins.insert" → quantas vezes o banco grava, mas a resposta se perde no caminho. */
  perder: {} as Record<string, number | undefined>,
  /** O mesmo, mas o pedido nem chega no banco. */
  naoChegar: {} as Record<string, number | undefined>,
  /** Segura as respostas até a promessa resolver (internet lenta). */
  espera: null as Promise<void> | null,
  enviados: [] as { tabela: string; op: string; corpo: Linha }[],
  zerar() {
    this.vaults = [];
    this.logins = [];
    this.documents = [];
    this.document_trash = [];
    this.arquivos = new Map();
    this.violacoes = [];
    this.antesDe = {};
    this.falhar = {};
    this.perder = {};
    this.naoChegar = {};
    this.espera = null;
    this.enviados = [];
  },
};

// Como o supabase-js devolve a queda da rede: sem código.
const CAIU: Resposta = { data: null, error: { code: "", message: "TypeError: Load failed" } };
const gastar = (quantas: Record<string, number | undefined>, chave: string) => {
  const n = quantas[chave] ?? 0;
  if (n > 0) quantas[chave] = n - 1;
  return n > 0;
};

const PADRAO: Record<string, Linha> = {
  vaults: { version: 1 },
  logins: { version: 1, favorite: false, last_copied_at: null, site: null, updated_at: "2026-12-25T12:00:00Z" },
  documents: { version: 1, expires_on: null, remind_before: [], place: null, files: [], user_id: "eu" },
  document_trash: {},
};

// ── O que os gatilhos fazem ──────────────────────────────────────────
const arquivosDe = (l: Linha) => (l.files ?? []) as string[];
const noLixo = (id: string) => banco.document_trash.some((t) => t.file_id === id);
export function paraOLixo(doc: Linha, ficaram: string[] = []) {
  const saiu = arquivosDe(doc).filter((f) => !ficaram.includes(f) && !noLixo(f));
  banco.document_trash = [
    ...banco.document_trash,
    ...saiu.map((file_id) => ({ file_id, user_id: doc.user_id ?? "eu", vault_id: doc.vault_id, erased_at: null })),
  ];
}
const JA_APAGADO: Resposta = { data: null, error: { code: "DOC01", message: "Este arquivo já foi apagado." } };

function consulta(tabela: Tabela) {
  let op = "select";
  let corpo: Linha = {};
  let unico = false;
  let soContar = false;
  const filtros: ((l: Linha) => boolean)[] = [];
  const bate = (l: Linha) => filtros.every((f) => f(l));

  const executar = async (): Promise<Resposta> => {
    if (op === "insert" || op === "update") banco.enviados.push({ tabela, op, corpo });
    if (banco.espera) await banco.espera;
    banco.antesDe[`${tabela}.${op}`]?.();
    if (gastar(banco.naoChegar, `${tabela}.${op}`)) return CAIU;
    const codigo = banco.falhar[`${tabela}.${op}`];
    if (codigo) return { data: null, error: { code: codigo, message: "erro do banco" } };
    let linhas: Linha[];
    if (tabela === "documents" && corpo.files && arquivosDe(corpo).some(noLixo)) return JA_APAGADO;
    if (op === "insert") {
      // Um cofre por usuário, e nenhum id repetido.
      const repetido = banco[tabela].some((l) => tabela === "vaults" || l.id === corpo.id);
      if (repetido) return { data: null, error: { code: "23505", message: "duplicate key" } };
      linhas = [{ ...PADRAO[tabela], ...corpo }];
      banco[tabela] = [...banco[tabela], ...linhas];
    } else if (op === "update") {
      const antes = banco[tabela].filter(bate);
      if (tabela === "documents") for (const l of antes) paraOLixo(l, arquivosDe({ ...l, ...corpo }));
      linhas = antes.map((l) => ({ ...l, ...corpo }));
      banco[tabela] = banco[tabela].map((l) => linhas[antes.indexOf(l)] ?? l);
    } else {
      linhas = banco[tabela].filter(bate);
      if (op === "delete") {
        banco[tabela] = banco[tabela].filter((l) => !bate(l));
        const documentos = tabela === "vaults" && linhas.length ? banco.documents : tabela === "documents" ? linhas : [];
        for (const d of documentos) paraOLixo(d);
        if (tabela === "vaults" && linhas.length) banco.logins = banco.documents = [];
      }
    }
    if (gastar(banco.perder, `${tabela}.${op}`)) return CAIU;
    if (soContar) return { data: null, error: null, count: linhas.length };
    return { data: unico ? (linhas[0] ?? null) : linhas, error: null };
  };

  const api = {
    select: (_colunas?: string, opcoes?: { head?: boolean }) => ((soContar = !!opcoes?.head), api),
    insert: (c: Linha) => ((op = "insert"), (corpo = c), api),
    update: (c: Linha) => ((op = "update"), (corpo = c), api),
    delete: () => ((op = "delete"), api),
    eq: (k: string, v: unknown) => (filtros.push((l) => l[k] === v), api),
    is: (k: string, v: unknown) => (filtros.push((l) => l[k] === v), api),
    in: (k: string, v: unknown[]) => (filtros.push((l) => v.includes(l[k])), api),
    single: () => ((unico = true), api),
    maybeSingle: () => ((unico = true), api),
    then: (ok: (r: Resposta) => unknown, no?: (e: unknown) => unknown) => executar().then(ok, no),
  };
  return api;
}

// ── O armazenamento ──────────────────────────────────────────────────
const SEM_REDE = { data: null, error: { message: "Failed to fetch" } };
async function pedido(op: string, fazer: () => Resposta): Promise<Resposta> {
  if (banco.espera) await banco.espera;
  banco.antesDe[`storage.${op}`]?.();
  if (gastar(banco.naoChegar, `storage.${op}`) || banco.falhar[`storage.${op}`]) return SEM_REDE;
  const r = fazer();
  return gastar(banco.perder, `storage.${op}`) ? SEM_REDE : r;
}
/** Quantos por página, no list. */
export const POR_PAGINA = 100;
const armazenamento = {
  upload: vi.fn((caminho: string, corpo: Uint8Array, _opcoes?: { contentType?: string; upsert?: boolean }) => {
    banco.enviados.push({ tabela: "storage", op: "upload", corpo: { caminho } });
    return pedido("upload", () => {
      if (banco.arquivos.has(caminho)) return { data: null, error: { statusCode: "409", message: "The resource already exists" } };
      banco.arquivos.set(caminho, corpo.slice());
      return { data: { path: caminho }, error: null };
    });
  }),
  download: vi.fn((caminho: string, _opcoes?: unknown, _parametros?: { cache?: string }) =>
    pedido("download", () => {
      const b = banco.arquivos.get(caminho);
      if (!b) return { data: null, error: { statusCode: "404", message: "Object not found" } };
      return { data: { arrayBuffer: () => Promise.resolve(b.slice().buffer) }, error: null };
    }),
  ),
  remove: vi.fn((caminhos: string[]) =>
    pedido("remove", () => {
      const sairam = caminhos.filter((c) => banco.arquivos.has(c));
      for (const c of sairam) {
        const id = c.split("/").pop()!;
        if (banco.documents.some((d) => arquivosDe(d).includes(id))) banco.violacoes.push(c);
        banco.arquivos.delete(c);
      }
      return { data: sairam.map((name) => ({ name })), error: null };
    }),
  ),
  list: vi.fn((pasta: string, _opcoes?: { limit?: number }) =>
    pedido("list", () => {
      const nomes = [...banco.arquivos.keys()].filter((c) => c.startsWith(`${pasta}/`)).map((c) => ({ name: c.slice(pasta.length + 1) }));
      return { data: nomes.slice(0, POR_PAGINA), error: null };
    }),
  ),
};

export const supabaseFalso = { from: vi.fn(consulta), storage: { from: vi.fn((_bucket: string) => armazenamento) } };

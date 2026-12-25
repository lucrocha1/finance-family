import { vi } from "vitest";

// O Supabase de mentira dos testes do cofre: duas tabelas em memória, com o que as telas usam (select, insert,
// update e delete com eq). Guarda tudo o que foi mandado, para conferir que nada sai sem cifra.
type Linha = Record<string, unknown>;
type Resposta = { data: unknown; error: { code: string; message: string } | null };

export const banco = {
  vaults: [] as Linha[],
  logins: [] as Linha[],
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
};

function consulta(tabela: "vaults" | "logins") {
  let op = "select";
  let corpo: Linha = {};
  let unico = false;
  const filtros: [string, unknown][] = [];
  const bate = (l: Linha) => filtros.every(([k, v]) => l[k] === v);

  const executar = async (): Promise<Resposta> => {
    if (op === "insert" || op === "update") banco.enviados.push({ tabela, op, corpo });
    if (banco.espera) await banco.espera;
    if (gastar(banco.naoChegar, `${tabela}.${op}`)) return CAIU;
    const codigo = banco.falhar[`${tabela}.${op}`];
    if (codigo) return { data: null, error: { code: codigo, message: "erro do banco" } };
    let linhas: Linha[];
    if (op === "insert") {
      // Um cofre por usuário, e nenhum id repetido.
      const repetido = banco[tabela].some((l) => tabela === "vaults" || l.id === corpo.id);
      if (repetido) return { data: null, error: { code: "23505", message: "duplicate key" } };
      linhas = [{ ...PADRAO[tabela], ...corpo }];
      banco[tabela] = [...banco[tabela], ...linhas];
    } else if (op === "update") {
      linhas = banco[tabela].filter(bate).map((l) => ({ ...l, ...corpo }));
      banco[tabela] = banco[tabela].map((l) => linhas.find((n) => n.id === l.id) ?? l);
    } else {
      linhas = banco[tabela].filter(bate);
      if (op === "delete") {
        banco[tabela] = banco[tabela].filter((l) => !bate(l));
        if (tabela === "vaults" && linhas.length) banco.logins = [];
      }
    }
    if (gastar(banco.perder, `${tabela}.${op}`)) return CAIU;
    return { data: unico ? (linhas[0] ?? null) : linhas, error: null };
  };

  const api = {
    select: () => api,
    insert: (c: Linha) => ((op = "insert"), (corpo = c), api),
    update: (c: Linha) => ((op = "update"), (corpo = c), api),
    delete: () => ((op = "delete"), api),
    eq: (k: string, v: unknown) => (filtros.push([k, v]), api),
    single: () => ((unico = true), api),
    maybeSingle: () => ((unico = true), api),
    then: (ok: (r: Resposta) => unknown, no?: (e: unknown) => unknown) => executar().then(ok, no),
  };
  return api;
}

export const supabaseFalso = { from: vi.fn(consulta) };

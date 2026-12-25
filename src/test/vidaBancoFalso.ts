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
  /** Segura as respostas até a promessa resolver (internet lenta). */
  espera: null as Promise<void> | null,
  enviados: [] as { tabela: string; op: string; corpo: Linha }[],
  zerar() {
    this.vaults = [];
    this.logins = [];
    this.falhar = {};
    this.espera = null;
    this.enviados = [];
  },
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
    const codigo = banco.falhar[`${tabela}.${op}`];
    if (codigo) return { data: null, error: { code: codigo, message: "erro do banco" } };
    let linhas: Linha[];
    if (op === "insert") {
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

// O texto de uma página que ainda não chegou ao banco fica guardado no aparelho, com o `updated_at` em que
// se baseou (chamada 28). Sem armazenamento (cheio, bloqueado), segue sem rascunho: a gravação no banco
// continua igual.
export type Rascunho = { content: string; base: string };

const chave = (id: string) => `flow.conhecimento.rascunho.${id}`;

export function guardarRascunho(id: string, r: Rascunho): void {
  try {
    localStorage.setItem(chave(id), JSON.stringify({ content: r.content, base: r.base }));
  } catch {
    // sem armazenamento: fica só a gravação no banco
  }
}

export function lerRascunho(id: string): Rascunho | null {
  try {
    const bruto = localStorage.getItem(chave(id));
    if (bruto === null) return null;
    const r = JSON.parse(bruto) as Partial<Rascunho> | null;
    if (!r || typeof r.content !== "string" || typeof r.base !== "string") return null;
    return { content: r.content, base: r.base };
  } catch {
    return null;
  }
}

export function apagarRascunho(id: string): void {
  try {
    localStorage.removeItem(chave(id));
  } catch {
    // sem armazenamento: não havia o que apagar
  }
}

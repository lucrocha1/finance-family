// O Supabase (PostgREST) devolve no máximo 1000 linhas por consulta e corta o resto sem erro.
// Para uma consulta que pode passar disso, leia em páginas: `page(from, to)` monta a consulta
// com `.range(from, to)` e uma ordem estável (por exemplo data e id), senão as páginas se misturam.
type Page<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

export const fetchAllRows = async <T>(page: (from: number, to: number) => Page<T>, pageSize = 1000): Promise<{ data: T[]; error: unknown }> => {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    if (error) return { data: rows, error };
    const chunk = data ?? [];
    rows.push(...chunk);
    if (chunk.length < pageSize) return { data: rows, error: null };
  }
};

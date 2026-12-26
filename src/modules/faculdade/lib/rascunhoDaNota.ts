/** O que ele digitou num campo de nota e ainda não está gravado; `texto` nulo mostra a nota gravada. */
export type Rascunho = { texto: string | null; problema: string | null };
export const SEM_RASCUNHO: Rascunho = { texto: null, problema: null };
/** Os envios de um campo: quantos já saíram e o que está a caminho. */
export type Envios = { ultimo: number; aCaminho: string | null };

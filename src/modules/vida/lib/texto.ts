/** Para buscar e comparar sem diferenciar maiúscula nem acento. */
export const semAcento = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** "Cabem 80 caracteres, e aqui há 81.", ou nulo se cabe. */
export const naoCabe = (texto: string, cabem: number): string | null =>
  texto.length > cabem ? `Cabem ${cabem.toLocaleString("pt-BR")} caracteres, e aqui há ${texto.length.toLocaleString("pt-BR")}.` : null;

export const PREFIXO_ARQUIVO = "flow-arquivo:";

export const TIPOS_DE_IMAGEM = ["image/png", "image/jpeg", "image/webp", "image/gif"];
/** O que o armazenamento guarda. Vale para a imagem já encolhida. */
export const LIMITE_DE_IMAGEM = 5 * 1024 * 1024;
/** Antes de encolher: uma foto copiada chega em PNG, bem maior do que vai ficar. */
const LIMITE_ANTES_DE_ENCOLHER = 30 * 1024 * 1024;

export const ehArquivo = (src: string): boolean => src.startsWith(PREFIXO_ARQUIVO);
export const caminhoDoArquivo = (src: string): string => src.slice(PREFIXO_ARQUIVO.length);
export const srcDoArquivo = (caminho: string): string => PREFIXO_ARQUIVO + caminho;

export function erroNaImagem(f: { type: string; size: number }): string | null {
  if (!TIPOS_DE_IMAGEM.includes(f.type)) return "Só imagens PNG, JPG, WebP ou GIF.";
  if (f.size > LIMITE_ANTES_DE_ENCOLHER) return "A imagem passa de 30 MB.";
  return null;
}

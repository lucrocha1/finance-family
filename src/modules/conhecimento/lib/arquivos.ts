export const PREFIXO_ARQUIVO = "flow-arquivo:";

export const TIPOS_DE_IMAGEM = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const LIMITE_DE_IMAGEM = 5 * 1024 * 1024;

export const ehArquivo = (src: string): boolean => src.startsWith(PREFIXO_ARQUIVO);
export const caminhoDoArquivo = (src: string): string => src.slice(PREFIXO_ARQUIVO.length);
export const srcDoArquivo = (caminho: string): string => PREFIXO_ARQUIVO + caminho;

export function erroNaImagem(f: { type: string; size: number }): string | null {
  if (!TIPOS_DE_IMAGEM.includes(f.type)) return "Só imagens PNG, JPG, WebP ou GIF.";
  if (f.size > LIMITE_DE_IMAGEM) return "A imagem passa de 5 MB.";
  return null;
}

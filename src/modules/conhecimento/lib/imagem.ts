import { LIMITE_DE_IMAGEM } from "./arquivos";

// Tamanho novo de uma imagem, ou null quando ela fica como está (GIF, ou já dentro do lado e do que o
// armazenamento guarda). Pesada demais, é regravada mesmo sem encolher.
export function decidirReducao(
  largura: number,
  altura: number,
  tipo: string,
  lado: number,
  bytes = 0,
): { largura: number; altura: number } | null {
  if (tipo === "image/gif") return null;
  const maior = Math.max(largura, altura);
  if (maior <= lado) return bytes > LIMITE_DE_IMAGEM ? { largura, altura } : null;
  const escala = lado / maior;
  return { largura: Math.round(largura * escala), altura: Math.round(altura * escala) };
}

/** O que fica atrás de uma imagem transparente gravada em JPEG: o fundo do app. */
const FUNDO = "#050507";

// Encolhe para no máximo `lado` px e grava em WebP. O Safari (todo iPhone) não grava WebP: lá vai em JPEG.
// Qualquer falha devolve o arquivo original.
export async function reduzirImagem(f: File, lado = 1600): Promise<Blob> {
  if (f.type === "image/gif") return f;
  try {
    // A foto do celular vem deitada, com a marca de como girar.
    const bitmap = await createImageBitmap(f, { imageOrientation: "from-image" });
    const novo = decidirReducao(bitmap.width, bitmap.height, f.type, lado, f.size);
    if (!novo) {
      bitmap.close();
      return f;
    }
    const canvas = document.createElement("canvas");
    canvas.width = novo.largura;
    canvas.height = novo.altura;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return f;
    }
    ctx.drawImage(bitmap, 0, 0, novo.largura, novo.altura);
    bitmap.close();
    const gravar = async (tipo: string) => {
      const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, tipo, 0.85));
      return blob?.type === tipo ? blob : null; // o tipo que o navegador não grava volta em PNG
    };
    const webp = await gravar("image/webp");
    if (webp) return webp;
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = FUNDO;
    ctx.fillRect(0, 0, novo.largura, novo.altura);
    return (await gravar("image/jpeg")) ?? f;
  } catch {
    return f;
  }
}

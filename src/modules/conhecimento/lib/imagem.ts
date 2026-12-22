// Tamanho novo de uma imagem, ou null quando ela fica como está (GIF, ou já dentro do lado).
export function decidirReducao(
  largura: number,
  altura: number,
  tipo: string,
  lado: number,
): { largura: number; altura: number } | null {
  if (tipo === "image/gif") return null;
  const maior = Math.max(largura, altura);
  if (maior <= lado) return null;
  const escala = lado / maior;
  return { largura: Math.round(largura * escala), altura: Math.round(altura * escala) };
}

// Encolhe para no máximo `lado` px e grava em WebP. Qualquer falha devolve o arquivo original.
export async function reduzirImagem(f: File, lado = 1600): Promise<Blob> {
  if (f.type === "image/gif") return f;
  try {
    const bitmap = await createImageBitmap(f);
    const novo = decidirReducao(bitmap.width, bitmap.height, f.type, lado);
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
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/webp", 0.85));
    return blob && blob.type === "image/webp" ? blob : f;
  } catch {
    return f;
  }
}

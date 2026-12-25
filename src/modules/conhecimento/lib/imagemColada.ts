// A imagem que a pessoa copiou: a própria imagem, ou o link dela.

/** O que chegou ao colar: a imagem ou, sem ela, o texto. Um arquivo de outro tipo volta também, para o aviso. */
export function oQueFoiColado(dados: DataTransfer): File | string | null {
  const arquivos = [
    ...Array.from(dados.files ?? []),
    ...Array.from(dados.items ?? [])
      .filter((i) => i.kind === "file")
      .map((i) => i.getAsFile())
      .filter((f): f is File => f !== null),
  ];
  const imagem = arquivos.find((f) => f.type.startsWith("image/"));
  return imagem ?? (dados.getData("text/plain").trim() || (arquivos[0] ?? null));
}

/**
 * O que foi copiado, lido por um botão: no celular não há Ctrl+V, e um campo de texto não aceita imagem.
 * Falha quando a pessoa não deixa o navegador ler.
 */
export async function lerCopiado(): Promise<File | string | null> {
  const itens = await navigator.clipboard.read();
  for (const item of itens) {
    const tipo = item.types.find((t) => t.startsWith("image/"));
    if (tipo) return new File([await item.getType(tipo)], "imagem", { type: tipo });
  }
  for (const item of itens) {
    if (!item.types.includes("text/plain")) continue;
    const texto = (await (await item.getType("text/plain")).text()).trim();
    if (texto) return texto;
  }
  return null;
}

/** O link de uma imagem, ou a imagem escrita no próprio endereço (o Google Imagens copia assim). */
export function imagemDoTexto(texto: string): File | string | null {
  const t = texto.trim();
  const escrita = /^data:(image\/[a-z+.-]+);base64,(.+)$/is.exec(t);
  if (escrita) {
    try {
      const bytes = Uint8Array.from(atob(escrita[2]), (c) => c.charCodeAt(0));
      return new File([bytes], "imagem", { type: escrita[1].toLowerCase() });
    } catch {
      return null;
    }
  }
  return /^https?:\/\/\S+$/i.test(t) ? t.replace(/^https?:/i, "https:") : null;
}

/** O link abre como imagem? O site de lá não fica sabendo de onde veio o pedido. */
export function imagemAbre(url: string, prazo = 10_000): Promise<boolean> {
  return new Promise((responder) => {
    const imagem = new Image();
    const relogio = setTimeout(() => responder(false), prazo);
    const fim = (abriu: boolean) => () => {
      clearTimeout(relogio);
      responder(abriu);
    };
    imagem.onload = fim(true);
    imagem.onerror = fim(false);
    imagem.referrerPolicy = "no-referrer";
    imagem.src = url;
  });
}

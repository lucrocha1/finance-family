import type { ArquivoGuardado, Bytes, TipoDeArquivo } from "./cofre";
import type { TipoDeDocumento } from "./documentos";

// Os arquivos de um documento, antes de cifrar e depois de abrir: preparar a foto e o PDF, dar nome, baixar e
// compartilhar. Nada daqui vai para a rede.

/** Com o texto para a tela. */
export class ArquivoRecusado extends Error {}

export const MAXIMO_DE_ARQUIVOS = 10;
export const PDF_MAXIMO = 10 * 1024 * 1024;
export const LADO_MAXIMO = 2_400;
export const NOME_MAXIMO = 60;
const QUALIDADE = 0.9;

export type ArquivoPronto = { id: string; nome: string; tipo: TipoDeArquivo; bytes: Bytes };

const EM_BRANCO = "A foto saiu em branco. Tente de novo.";

// ── Preparar ─────────────────────────────────────────────────────────
type Achado = "foto" | "heic" | "pdf" | null;

/** Pelo conteúdo: o nome e o tipo que o aparelho diz podem estar errados. */
function oQueE(comeco: Bytes): Achado {
  const texto = Array.from(comeco, (b) => String.fromCharCode(b)).join("");
  if (texto.startsWith("\xff\xd8\xff") || texto.startsWith("\x89PNG") || /^RIFF[^]{4}WEBP/.test(texto)) return "foto";
  if (/^[^]{4}ftyp(hei|hev|mif1|msf1)/.test(texto)) return "heic";
  // A marca costuma ser o começo do arquivo, mas pode vir depois de um pouco de lixo.
  return texto.includes("%PDF-") ? "pdf" : null;
}

/** Até 2.400 px no lado maior. Nunca amplia, nunca dá zero. */
export function medidas(l: number, a: number): { largura: number; altura: number } {
  const escala = Math.min(1, LADO_MAXIMO / Math.max(l, a));
  return { largura: Math.max(1, Math.round(l * escala)), altura: Math.max(1, Math.round(a * escala)) };
}

/** Todos os pixels iguais: é o que o iPhone devolve quando falta memória. Lê em faixas e para no primeiro diferente. */
function deUmaCorSo(ctx: CanvasRenderingContext2D, largura: number, altura: number): boolean {
  const FAIXA = 128;
  let primeiro: number | null = null;
  for (let y = 0; y < altura; y += FAIXA) {
    const pixels = new Uint32Array(ctx.getImageData(0, y, largura, Math.min(FAIXA, altura - y)).data.buffer);
    primeiro ??= pixels[0];
    for (const p of pixels) if (p !== primeiro) return false;
  }
  return true;
}

// Regravar a foto tira dela o lugar onde foi tirada e os outros dados escondidos, e já a deixa na posição certa.
async function regravar(f: File, heic: boolean): Promise<Bytes> {
  const endereco = URL.createObjectURL(f);
  const canvas = document.createElement("canvas");
  try {
    const img = new Image();
    img.src = endereco;
    try {
      await img.decode();
    } catch {
      throw new ArquivoRecusado(
        heic ? "Este navegador não abre foto HEIC. Mande pelo iPhone ou converta para JPG." : "Não deu para abrir esta foto. Tente outra.",
      );
    }
    const { largura, altura } = medidas(img.naturalWidth, img.naturalHeight);
    canvas.width = largura;
    canvas.height = altura;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new ArquivoRecusado(EM_BRANCO);
    ctx.imageSmoothingQuality = "high";
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, largura, altura);
    ctx.drawImage(img, 0, 0, largura, altura);
    if (deUmaCorSo(ctx, largura, altura)) throw new ArquivoRecusado(EM_BRANCO);
    const jpeg = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", QUALIDADE));
    if (!jpeg) throw new ArquivoRecusado(EM_BRANCO);
    return new Uint8Array(await jpeg.arrayBuffer());
  } finally {
    URL.revokeObjectURL(endereco);
    // Solta a memória do desenho na hora: no iPhone ela é pouca.
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Lança ArquivoRecusado com o motivo. */
export async function prepararArquivo(f: File): Promise<{ tipo: TipoDeArquivo; bytes: Bytes }> {
  if (f.size === 0) throw new ArquivoRecusado("O arquivo está vazio.");
  const achado = oQueE(new Uint8Array(await f.slice(0, 1024).arrayBuffer()));
  if (!achado) throw new ArquivoRecusado("Só foto ou PDF.");
  if (achado !== "pdf") return { tipo: "image/jpeg", bytes: await regravar(f, achado === "heic") };
  if (f.size > PDF_MAXIMO) {
    const tem = tamanhoLegivel(f.size);
    throw new ArquivoRecusado(tem === "10 MB" ? "O PDF passa de 10 MB." : `O PDF tem ${tem}, e cabem 10 MB.`);
  }
  return { tipo: "application/pdf", bytes: new Uint8Array(await f.arrayBuffer()) };
}

// ── Nomes ────────────────────────────────────────────────────────────
/** Corta sem partir um emoji no meio. O tamanho é o do campo, em que um emoji conta dois. */
function cortar(t: string, cabem: number): string {
  let s = "";
  for (const c of t) {
    if (s.length + c.length > cabem) break;
    s += c;
  }
  return s.trim();
}

function semRepetir(nome: string, usados: string[]): string {
  if (!usados.includes(nome)) return nome;
  for (let n = 2; ; n++) {
    const outro = `${cortar(nome, NOME_MAXIMO - ` ${n}`.length)} ${n}`;
    if (!usados.includes(outro)) return outro;
  }
}
const numerado = (nome: string, usados: string[]) => {
  let n = 1;
  while (usados.includes(`${nome} ${n}`)) n++;
  return `${nome} ${n}`;
};

export function nomeInicial(
  arquivo: string,
  { foto, tipo, fotosAntes, daCamera, usados }: { foto: boolean; tipo: TipoDeDocumento; fotosAntes: number; daCamera: boolean; usados: string[] },
): string {
  if (foto && (tipo === "cnh" || tipo === "identidade")) {
    // A da vez; se já existe, a outra: ele tirou a Frente e fotografou de novo.
    const lados = [["Frente", "Verso"], ["Verso", "Frente"]][fotosAntes] ?? [];
    const livre = lados.find((l) => !usados.includes(l));
    if (livre) return livre;
  }
  if (foto && daCamera) return numerado("Foto", usados);
  const nome = cortar(arquivo.replace(/\.[^.]*$/, "").replace(/\p{Cc}/gu, " ").trim(), NOME_MAXIMO);
  return nome ? semRepetir(nome, usados) : numerado(foto ? "Foto" : "Arquivo", usados);
}

// O que o Windows, o Mac ou o iPhone recusam num nome de arquivo, e os caracteres que invertem a escrita.
const paraNome = (t: string) =>
  t
    .replace(/[\p{Cc}\u200e\u200f\u202a-\u202e\u2066-\u2069]/gu, " ")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .replace(/^[\s.-]+|[\s.-]+$/g, "");

/** "CNH - Frente.jpg". */
export function nomeParaBaixar(documento: string, a: Pick<ArquivoGuardado, "nome" | "tipo">): string {
  const nome = [documento, a.nome].map(paraNome).filter(Boolean).join(" - ") || "Documento";
  return `${cortar(nome, 145)}.${a.tipo === "application/pdf" ? "pdf" : "jpg"}`;
}

export function tamanhoLegivel(bytes: number): string {
  const kb = bytes / 1024;
  if (kb < 1000) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
}

// ── Baixar e compartilhar ────────────────────────────────────────────
export const paraEntregar = (documento: string, a: Pick<ArquivoGuardado, "nome" | "tipo">, bytes: Bytes): File =>
  new File([bytes], nomeParaBaixar(documento, a), { type: a.tipo });

// "CNH - Frente.jpg" e "CNH - Frente 2.jpg": guardados na mesma pasta, dois iguais virariam um. O Windows e o iPhone
// não diferenciam maiúsculas.
function semNomesIguais(files: File[]): File[] {
  const usados = new Set<string>();
  return files.map((f) => {
    const [, nome, fim] = f.name.match(/^(.*)(\.[^.]*)$/) ?? [f.name, f.name, ""];
    let novo = f.name;
    for (let n = 2; usados.has(novo.toLowerCase()); n++) novo = `${nome} ${n}${fim}`;
    usados.add(novo.toLowerCase());
    return novo === f.name ? f : new File([f], novo, { type: f.type });
  });
}

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function baixar(files: File[]) {
  for (const [i, f] of files.entries()) {
    // Vários de uma vez, o navegador engole os últimos.
    if (i > 0) await esperar(300);
    const endereco = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = endereco;
    a.download = f.name;
    a.click();
    // Dá tempo de o navegador começar a gravar.
    setTimeout(() => URL.revokeObjectURL(endereco), 30_000);
  }
}

/**
 * No celular, a folha de compartilhar do sistema; no computador, ou onde ela não existe, baixa.
 * "toque": o sistema só abre a folha dentro de um toque, e o de antes já passou. "cancelou" não é erro.
 */
export async function entregar(todos: File[]): Promise<"feito" | "cancelou" | "toque" | "erro"> {
  const files = semNomesIguais(todos);
  if (window.matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files });
      return "feito";
    } catch (e) {
      const nome = (e as Error).name;
      return nome === "AbortError" ? "cancelou" : nome === "NotAllowedError" ? "toque" : "erro";
    }
  }
  await baixar(files);
  return "feito";
}

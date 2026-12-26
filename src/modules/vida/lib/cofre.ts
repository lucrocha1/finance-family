// O cofre dos logins e dos documentos: a criptografia, toda no navegador e só com WebCrypto. O banco recebe só o
// que não consegue ler (migrations 20261224120000_vida_logins.sql e 20261226120000_vida_documentos.sql). Nasceu do
// cofre do Vorne OS; aqui é uma pessoa só, então basta uma chave, embrulhada duas vezes: pela senha do cofre e pelo
// código de recuperação.
// Desenho: docs/superpowers/specs/2026-12-24-flow-vida-logins-design.md ("A criptografia") e
// 2026-12-25-flow-vida-documentos-design.md ("A cifra").
//
// Mudar qualquer coisa daqui que altere o texto cifrado pede uma versão nova do formato: o que está guardado só
// abre com a mesma conta (os testes do formato fixo seguram).

const VERSAO = "flow-cofre/v1";
/** Iterações do PBKDF2. O app recusa menos que isso, venha de onde vier. */
export const ITERACOES = 600_000;
/** Acima disso o aparelho travaria. */
export const ITERACOES_MAXIMAS = 5_000_000;
export const SENHA_MINIMA = 16;
export const DIFERENTES_MINIMOS = 8;
/** Bytes do login ou do documento inteiro (o JSON), para caber na coluna do banco. */
export const TAMANHO_MAXIMO = 8_192;
const BLOCO = 64;

export type JeitoDeEntrar = "senha" | "google" | "apple" | "outro";
/** O que só o aparelho lê. Nome e site vão aqui também: se os do banco forem trocados, dá para perceber. */
export type ConteudoDoLogin = {
  nome: string;
  site: string | null;
  conta: string;
  entra: JeitoDeEntrar;
  senha: string;
  /** AAAA-MM-DD, ou nulo sem senha. */
  senhaTrocadaEm: string | null;
  senhaAnterior: string;
  duasEtapas: string;
  deQuem: string;
  notas: string;
  /** "Não avisar mais" que esta senha é fraca ou repetida. */
  semAviso: boolean;
};

export type TipoDeArquivo = "image/jpeg" | "application/pdf";
/** `tamanho`: os bytes antes de cifrar. */
export type ArquivoGuardado = { id: string; nome: string; tipo: TipoDeArquivo; tamanho: number };
/** O que só o aparelho lê de um documento. O resto (nome, vencimento, lugar) fica à vista do banco. */
export type ConteudoDoDocumento = {
  numero: string;
  /** AAAA-MM-DD, ou nulo. */
  emissao: string | null;
  notas: string;
  arquivos: ArquivoGuardado[];
};

export type CamposDaSenha = { password_salt: string; password_wrapped_key: string; password_iv: string };
export type CamposDoCodigo = { recovery_salt: string; recovery_wrapped_key: string; recovery_iv: string };
/** A linha de `vaults`. */
export type RegistroDoCofre = CamposDaSenha & CamposDoCodigo & { id: string; kdf_iterations: number; version: number };
/** O cofre destravado: só em memória. A chave não é exportável. */
export type SessaoDoCofre = { cofreId: string; chave: CryptoKey };

export class SegredoErrado extends Error {}
export class ParametrosFora extends Error {}
export class ConteudoGrande extends Error {}

/** O texto para a tela: os erros que a pessoa entende aparecem como são; o resto não conta nada de dentro. */
export const mensagemDoErro = (e: unknown): string =>
  e instanceof SegredoErrado || e instanceof ParametrosFora ? e.message : "Não deu para abrir o cofre. Tente de novo.";

export type Bytes = Uint8Array<ArrayBuffer>;
type Uso = "senha" | "codigo";
type Embrulho = { sal: string; chave: string; iv: string };

const emBytes = (t: string): Bytes => new Uint8Array(new TextEncoder().encode(t));
const aleatorio = (n: number): Bytes => crypto.getRandomValues(new Uint8Array(n));
const vinculo = (...partes: string[]) => emBytes([VERSAO, ...partes].join("|"));

function paraBase64(b: ArrayBuffer | Bytes): string {
  let s = "";
  for (const x of new Uint8Array(b)) s += String.fromCharCode(x);
  return btoa(s);
}
const deBase64 = (t: string): Bytes => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

// ── A senha do cofre ─────────────────────────────────────────────────
const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

/** O que falta para a senha do cofre servir, ou null. */
export function problemaDaSenha(senha: string): string | null {
  const letras = [...senha.normalize("NFC")];
  const faltam = SENHA_MINIMA - letras.length;
  if (faltam > 0) return `${plural(faltam, "Falta", "Faltam")} ${faltam} ${plural(faltam, "caractere", "caracteres")}.`;
  if (new Set(letras).size < DIFERENTES_MINIMOS) return `Use pelo menos ${DIFERENTES_MINIMOS} caracteres diferentes.`;
  return null;
}

// ── O código de recuperação ──────────────────────────────────────────
/** 32 símbolos (5 bits cada), sem os que se confundem no papel: I, O, 0 e 1. */
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const TAMANHO_DO_CODIGO = 32;

// 256 é múltiplo de 32: os 5 bits de baixo de cada byte já saem sem viés.
const sortearCodigo = () => Array.from(aleatorio(TAMANHO_DO_CODIGO), (b) => ALFABETO[b & 31]).join("");

export const gruposDoCodigo = (codigo: string): string[] => codigo.match(/.{4}/g) ?? [];

/** Lê o que foi digitado ou colado: maiúscula ou minúscula, com espaços, quebras de linha e hifens. */
export function lerCodigo(texto: string): { codigo: string } | { problema: string } {
  const codigo = texto.replace(/[\s\p{Pd}]/gu, "").toUpperCase();
  if (!codigo) return { problema: "Digite o código." };
  const estranho = [...codigo].find((c) => !ALFABETO.includes(c));
  if (estranho) return { problema: `O código não tem ${estranho}.` };
  const sobram = codigo.length - TAMANHO_DO_CODIGO;
  const n = Math.abs(sobram);
  const caracteres = `${n} ${plural(n, "caractere", "caracteres")}.`;
  if (sobram < 0) return { problema: `${plural(n, "Falta", "Faltam")} ${caracteres}` };
  if (sobram > 0) return { problema: `${plural(n, "Sobra", "Sobram")} ${caracteres}` };
  return { codigo };
}

// ── Embrulhar a chave do cofre ───────────────────────────────────────
async function derivar(segredo: string, sal: Bytes, iteracoes: number, uso: Uso): Promise<CryptoKey> {
  if (!(iteracoes >= ITERACOES && iteracoes <= ITERACOES_MAXIMAS)) {
    throw new ParametrosFora("O cofre voltou do servidor com uma proteção diferente da do app. Não digite a senha de novo e me avise.");
  }
  const base = await crypto.subtle.importKey("raw", emBytes(segredo.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: sal, iterations: iteracoes }, base, 256);
  const hkdf = await crypto.subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: vinculo(uso) },
    hkdf,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function embrulhar(crua: Bytes, segredo: string, uso: Uso, cofreId: string, iteracoes: number): Promise<Embrulho> {
  const sal = aleatorio(16);
  const iv = aleatorio(12);
  const chave = await derivar(segredo, sal, iteracoes, uso);
  const cifrada = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: vinculo("chave", uso, cofreId) }, chave, crua);
  return { sal: paraBase64(sal), chave: paraBase64(cifrada), iv: paraBase64(iv) };
}

/** Entrega a chave crua a `usar` e a zera na saída. */
async function comAChave<T>(segredo: string, uso: Uso, reg: RegistroDoCofre, usar: (crua: Bytes) => Promise<T>): Promise<T> {
  const e: Embrulho =
    uso === "senha"
      ? { sal: reg.password_salt, chave: reg.password_wrapped_key, iv: reg.password_iv }
      : { sal: reg.recovery_salt, chave: reg.recovery_wrapped_key, iv: reg.recovery_iv };
  const chave = await derivar(segredo, deBase64(e.sal), reg.kdf_iterations, uso);
  let crua: Bytes;
  try {
    crua = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: deBase64(e.iv), additionalData: vinculo("chave", uso, reg.id) },
        chave,
        deBase64(e.chave),
      ),
    );
  } catch {
    throw new SegredoErrado(uso === "senha" ? "Senha do cofre errada." : "Este código não abre o cofre.");
  }
  try {
    return await usar(crua);
  } finally {
    crua.fill(0);
  }
}

const daSenha = (e: Embrulho): CamposDaSenha => ({ password_salt: e.sal, password_wrapped_key: e.chave, password_iv: e.iv });
const doCodigo = (e: Embrulho): CamposDoCodigo => ({ recovery_salt: e.sal, recovery_wrapped_key: e.chave, recovery_iv: e.iv });

const abrirSessao = async (crua: Bytes, cofreId: string): Promise<SessaoDoCofre> => ({
  cofreId,
  chave: await crypto.subtle.importKey("raw", crua, "AES-GCM", false, ["encrypt", "decrypt"]),
});

const exigirSenhaBoa = (senha: string) => {
  const problema = problemaDaSenha(senha);
  if (problema) throw new Error(problema);
};

export async function criarCofre(senha: string): Promise<{ registro: Omit<RegistroDoCofre, "version">; codigo: string; sessao: SessaoDoCofre }> {
  exigirSenhaBoa(senha);
  const id = crypto.randomUUID();
  const codigo = sortearCodigo();
  const crua = aleatorio(32);
  try {
    const [senhaE, codigoE, sessao] = await Promise.all([
      embrulhar(crua, senha, "senha", id, ITERACOES),
      embrulhar(crua, codigo, "codigo", id, ITERACOES),
      abrirSessao(crua, id),
    ]);
    return { registro: { id, kdf_iterations: ITERACOES, ...daSenha(senhaE), ...doCodigo(codigoE) }, codigo, sessao };
  } finally {
    crua.fill(0);
  }
}

export const abrirComSenha = (senha: string, reg: RegistroDoCofre): Promise<SessaoDoCofre> =>
  comAChave(senha, "senha", reg, (crua) => abrirSessao(crua, reg.id));

/** Lança SegredoErrado se o código não abre este cofre. */
export const conferirCodigo = (codigo: string, reg: RegistroDoCofre): Promise<void> => comAChave(codigo, "codigo", reg, async () => undefined);

// Trocar a senha ou o código embrulha a mesma chave de novo: os logins não mudam. As iterações são as do
// registro, porque a coluna vale para os dois embrulhos.
export function trocarSenha(atual: string, nova: string, reg: RegistroDoCofre): Promise<CamposDaSenha> {
  return comAChave(atual, "senha", reg, async (crua) => {
    exigirSenhaBoa(nova);
    return daSenha(await embrulhar(crua, nova, "senha", reg.id, reg.kdf_iterations));
  });
}

export function gerarOutroCodigo(senha: string, reg: RegistroDoCofre): Promise<{ codigo: string; campos: CamposDoCodigo }> {
  return comAChave(senha, "senha", reg, async (crua) => {
    const codigo = sortearCodigo();
    return { codigo, campos: doCodigo(await embrulhar(crua, codigo, "codigo", reg.id, reg.kdf_iterations)) };
  });
}

/** Esqueceu a senha: o código abre, entra uma senha nova e nasce outro código (o antigo foi usado). */
export function recuperar(
  codigo: string,
  nova: string,
  reg: RegistroDoCofre,
): Promise<{ codigo: string; campos: CamposDaSenha & CamposDoCodigo; sessao: SessaoDoCofre }> {
  return comAChave(codigo, "codigo", reg, async (crua) => {
    exigirSenhaBoa(nova);
    const outro = sortearCodigo();
    const [senhaE, codigoE, sessao] = await Promise.all([
      embrulhar(crua, nova, "senha", reg.id, reg.kdf_iterations),
      embrulhar(crua, outro, "codigo", reg.id, reg.kdf_iterations),
      abrirSessao(crua, reg.id),
    ]);
    return { codigo: outro, campos: { ...daSenha(senhaE), ...doCodigo(codigoE) }, sessao };
  });
}

// ── O que vai dentro do cofre ────────────────────────────────────────
type Cifrado = { content: string; content_iv: string };
type LinhaCifrada = Cifrado & { id: string; version: number };

// O dado vinculado leva o uso, o cofre, o id e a versão: o texto de outro login ou documento, ou de outra versão,
// não abre aqui.
const vinculoDaLinha = (uso: "login" | "documento", s: SessaoDoCofre, id: string, versao: number) => vinculo(uso, s.cofreId, id, String(versao));

/** O JSON completado com espaços até múltiplo de 64: o tamanho cifrado não entrega o da senha. */
function empacotar(conteudo: object): Bytes {
  const json = emBytes(JSON.stringify({ v: 1, ...conteudo }));
  if (json.length > TAMANHO_MAXIMO) throw new ConteudoGrande("As notas estão grandes demais.");
  const pacote = new Uint8Array(Math.ceil(json.length / BLOCO) * BLOCO).fill(0x20);
  pacote.set(json);
  return pacote;
}

async function cifrarLinha(conteudo: object, vinculado: Bytes, s: SessaoDoCofre): Promise<Cifrado> {
  const iv = aleatorio(12);
  const cifrado = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: vinculado }, s.chave, empacotar(conteudo));
  return { content: paraBase64(cifrado), content_iv: paraBase64(iv) };
}

async function decifrarLinha<C>(l: Cifrado, vinculado: Bytes, s: SessaoDoCofre): Promise<C> {
  const aberto = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deBase64(l.content_iv), additionalData: vinculado }, s.chave, deBase64(l.content));
  const { v, ...c } = JSON.parse(new TextDecoder().decode(aberto)) as C & { v: number };
  if (v !== 1) throw new Error("Fora do formato.");
  return c as C;
}

/** `versao` é a que a linha vai ter depois de gravada. */
export function cifrarLogin(c: ConteudoDoLogin, loginId: string, versao: number, s: SessaoDoCofre): Promise<Cifrado> {
  const { nome, site, conta, entra, senha, senhaTrocadaEm, senhaAnterior, duasEtapas, deQuem, notas, semAviso } = c;
  const conteudo = { nome, site, conta, entra, senha, senhaTrocadaEm, senhaAnterior, duasEtapas, deQuem, notas, semAviso };
  return cifrarLinha(conteudo, vinculoDaLinha("login", s, loginId, versao), s);
}

export async function decifrarLogin(l: LinhaCifrada, s: SessaoDoCofre): Promise<ConteudoDoLogin> {
  const c = await decifrarLinha<ConteudoDoLogin>(l, vinculoDaLinha("login", s, l.id, l.version), s);
  if (typeof c.nome !== "string" || typeof c.senha !== "string") throw new Error("Login fora do formato.");
  return c;
}

/** `versao` é a que a linha vai ter depois de gravada. */
export function cifrarDocumento(c: ConteudoDoDocumento, documentoId: string, versao: number, s: SessaoDoCofre): Promise<Cifrado> {
  const { numero, emissao, notas } = c;
  const arquivos = c.arquivos.map(({ id, nome, tipo, tamanho }) => ({ id, nome, tipo, tamanho }));
  return cifrarLinha({ numero, emissao, notas, arquivos }, vinculoDaLinha("documento", s, documentoId, versao), s);
}

export async function decifrarDocumento(l: LinhaCifrada, s: SessaoDoCofre): Promise<ConteudoDoDocumento> {
  const c = await decifrarLinha<ConteudoDoDocumento>(l, vinculoDaLinha("documento", s, l.id, l.version), s);
  if (typeof c.numero !== "string" || !Array.isArray(c.arquivos)) throw new Error("Documento fora do formato.");
  return c;
}

// ── Cada arquivo ─────────────────────────────────────────────────────
// Um arquivo nunca muda (trocar é outro id), então o vínculo não leva versão. O que sobe para o armazenamento: um
// byte do formato, o IV e o texto cifrado.
const FORMATO_DO_ARQUIVO = 1;
const INICIO_DO_CIFRADO = 13;
const vinculoDoArquivo = (s: SessaoDoCofre, documentoId: string, arquivoId: string) => vinculo("arquivo", s.cofreId, documentoId, arquivoId);

export async function cifrarArquivo(b: Bytes, documentoId: string, arquivoId: string, s: SessaoDoCofre): Promise<Bytes> {
  const iv = aleatorio(12);
  const cifrado = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: vinculoDoArquivo(s, documentoId, arquivoId) }, s.chave, b);
  const inteiro = new Uint8Array(INICIO_DO_CIFRADO + cifrado.byteLength);
  inteiro[0] = FORMATO_DO_ARQUIVO;
  inteiro.set(iv, 1);
  inteiro.set(new Uint8Array(cifrado), INICIO_DO_CIFRADO);
  return inteiro;
}

export async function decifrarArquivo(b: Bytes, documentoId: string, arquivoId: string, s: SessaoDoCofre): Promise<Bytes> {
  if (b[0] !== FORMATO_DO_ARQUIVO) throw new Error("Arquivo fora do formato.");
  const aberto = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b.subarray(1, INICIO_DO_CIFRADO), additionalData: vinculoDoArquivo(s, documentoId, arquivoId) },
    s.chave,
    b.subarray(INICIO_DO_CIFRADO),
  );
  return new Uint8Array(aberto);
}

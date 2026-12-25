import type { ConteudoDoLogin, JeitoDeEntrar } from "./cofre";

// As regras da tela Logins: site, busca, filtros e as senhas para revisar. Tudo roda no aparelho.
// Desenho: docs/superpowers/specs/2026-12-24-flow-vida-logins-design.md.

export type LoginNaTela = {
  id: string;
  version: number;
  favorito: boolean;
  ultimaCopia: string | null;
  mudadoEm: string;
  /** Com o cofre aberto, o nome e o site de dentro do texto cifrado; trancado, os do banco. */
  nome: string;
  site: string | null;
  /** Nulo com o cofre trancado ou se não abriu. */
  conteudo: ConteudoDoLogin | null;
  /** O texto cifrado não abriu com a chave certa. */
  falhou: boolean;
  /** O nome ou o site do banco não é o de dentro: alguém mexeu fora do Flow. */
  mexido: boolean;
};
export type Filtro = "todos" | "favoritos" | "revisar";
export type Aviso = { tipo: "fraca" | "repetida"; texto: string };

export const ENTRA_LABEL: Record<JeitoDeEntrar, string> = {
  senha: "Senha",
  google: "Com o Google",
  apple: "Com a Apple",
  outro: "Outro jeito",
};

const SITE_MAXIMO = 300;
const FRACA_ABAIXO_DE = 12;

const semAcento = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

// ── Site ─────────────────────────────────────────────────────────────
const SITE_RUIM = { problema: "Digite um endereço como netflix.com." };

/** Só http e https (o resto, como javascript:, rodaria ao abrir), sem usuário e senha no endereço. */
export function lerSite(texto: string): { site: string | null } | { problema: string } {
  const t = texto.trim();
  if (!t) return { site: null };
  if (/\s/.test(t)) return SITE_RUIM;
  const site = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  let url: URL;
  try {
    url = new URL(site);
  } catch {
    return SITE_RUIM;
  }
  if (url.username || url.password || !url.hostname.includes(".")) return SITE_RUIM;
  if (site.length > SITE_MAXIMO) return { problema: "O endereço é longo demais. Use só o começo, como netflix.com." };
  // A coluna do banco pede o esquema em minúsculas.
  return { site: site.replace(/^https?/i, (e) => e.toLowerCase()) };
}

export function siteCurto(site: string): string {
  try {
    return new URL(site).hostname.replace(/^www\./, "");
  } catch {
    return site;
  }
}

// ── Do formulário para o login ───────────────────────────────────────
export type CamposDoLogin = Pick<ConteudoDoLogin, "nome" | "conta" | "entra" | "senha" | "duasEtapas" | "deQuem" | "notas"> & { site: string };
type CampoDeTexto = Exclude<keyof CamposDoLogin, "entra">;
export type ProblemasDoLogin = Partial<Record<CampoDeTexto, string>>;
/** Quanto cabe em cada um. Passou: a tela diz, e nada é cortado (o fim pode ser um código de reserva). O site tem a regra dele. */
const CABEM = { nome: 80, conta: 200, senha: 500, duasEtapas: 200, deQuem: 80, notas: 4_000 } satisfies Partial<Record<CampoDeTexto, number>>;

/** O login a gravar, ou o que falta. `antes` é o que estava guardado: a senha velha não se perde no meio de uma troca. */
export function montarConteudo(
  c: CamposDoLogin,
  antes: ConteudoDoLogin | null,
  hoje: string,
): { conteudo: ConteudoDoLogin } | { problemas: ProblemasDoLogin } {
  const problemas: ProblemasDoLogin = {};
  const textos = {
    nome: c.nome.trim(),
    conta: c.conta.trim(),
    // A senha e as notas vão como foram digitadas: um espaço na ponta pode fazer parte.
    senha: c.entra === "senha" ? c.senha : "",
    duasEtapas: c.duasEtapas.trim(),
    deQuem: c.deQuem.trim(),
    notas: c.notas,
  };
  for (const campo of Object.keys(CABEM) as (keyof typeof CABEM)[]) {
    const [ha, cabem] = [textos[campo].length, CABEM[campo]];
    if (ha > cabem) problemas[campo] = `Cabem ${cabem.toLocaleString("pt-BR")} caracteres, e aqui há ${ha.toLocaleString("pt-BR")}.`;
  }
  const { senha } = textos;
  if (!textos.nome) problemas.nome = "Dê um nome ao login.";
  const lido = lerSite(c.site);
  if ("problema" in lido) problemas.site = lido.problema;
  if (c.entra === "senha" && !senha) problemas.senha = "Digite ou gere uma senha.";
  if ("problema" in lido || Object.keys(problemas).length > 0) return { problemas };

  const velha = antes?.senha ?? "";
  const mudou = senha !== velha;
  return {
    conteudo: {
      ...textos,
      site: lido.site,
      entra: c.entra,
      senhaTrocadaEm: mudou ? (senha ? hoje : null) : (antes?.senhaTrocadaEm ?? null),
      senhaAnterior: mudou && velha ? velha : (antes?.senhaAnterior ?? ""),
      semAviso: mudou ? false : (antes?.semAviso ?? false),
    },
  };
}

// ── Senha fraca e repetida ───────────────────────────────────────────
// Só as de 12 caracteres ou mais: as menores já são fracas pelo tamanho.
const COMUNS = new Set([
  "senha1234567", "senha12345678", "senha123456789", "senha1234567890", "minhasenha123", "minhasenha12", "mudarsenha123", "password1234",
  "password12345", "password123456", "passwordpassword", "qwertyuiop12", "qwertyuiop123", "qwertyuiop1234", "qwerty123456", "qwerty1234567",
  "qwertyuiopasdf", "asdfghjklzxc", "asdfghjkl123", "1q2w3e4r5t6y", "1q2w3e4r5t6y7u8i", "1qaz2wsx3edc", "1qaz2wsx3edc4rfv", "abcdefghijkl",
  "abcdefghijklm", "abc123456789", "abcd12345678", "administrador", "administrador1", "admin12345678", "brasil123456", "iloveyou1234",
  "teamomuito123", "flamengo1234", "corinthians1", "corinthians123", "palmeiras123", "deusefiel123", "jesuscristo1", "jesuscristo123",
]);

/** Por que a senha é fraca, ou null. */
export function motivoFraca(senha: string, nome: string, conta: string): string | null {
  if ([...senha].length < FRACA_ABAIXO_DE) return `Tem menos de ${FRACA_ABAIXO_DE} caracteres.`;
  if (/^\d+$/.test(senha)) return "Só tem números.";
  const limpa = semAcento(senha);
  if (COMUNS.has(limpa)) return "É uma das senhas mais usadas.";
  if (new Set(limpa).size < 5) return "Repete poucos caracteres.";
  // Só conta como apoio se, sem ele, sobra pouco: uma senha longa não vira fraca por ter "pinho" no meio.
  const apoiada = (palavra: string) => {
    const p = semAcento(palavra).trim();
    return p.length >= 4 && limpa.includes(p) && limpa.split(p).join("").length < FRACA_ABAIXO_DE;
  };
  if (apoiada(nome)) return "Quase toda ela é o nome do serviço.";
  if (apoiada(conta.split("@")[0])) return "Quase toda ela é o nome da conta.";
  return null;
}

const comSenha = (l: LoginNaTela) => (l.conteudo?.entra === "senha" && l.conteudo.senha ? l.conteudo.senha : null);

/** Os logins com senha fraca ou repetida, e o que dizer de cada um. */
export function avisos(logins: LoginNaTela[]): Map<string, Aviso> {
  const porSenha = new Map<string, LoginNaTela[]>();
  for (const l of logins) {
    const senha = comSenha(l);
    if (senha) porSenha.set(senha, [...(porSenha.get(senha) ?? []), l]);
  }
  const saida = new Map<string, Aviso>();
  for (const [senha, donos] of porSenha) {
    for (const l of donos) {
      if (l.conteudo?.semAviso) continue;
      const motivo = motivoFraca(senha, l.nome, l.conteudo?.conta ?? "");
      const [outro, ...resto] = donos.filter((d) => d.id !== l.id);
      if (motivo) {
        saida.set(l.id, { tipo: "fraca", texto: `Senha fraca. ${motivo} Troque no site e grave a nova aqui.` });
      } else if (outro) {
        const fim = resto.length ? ` e em mais ${resto.length}. Use uma para cada.` : ". Troque uma das duas.";
        saida.set(l.id, { tipo: "repetida", texto: `Esta senha é igual à de ${outro.nome}${fim}` });
      }
    }
  }
  return saida;
}

/** O que dizer da senha enquanto ela é digitada. `outros` não inclui o login que está sendo editado. */
export function situacaoDaSenha(senha: string, nome: string, conta: string, outros: LoginNaTela[]): { ok: boolean; texto: string } | null {
  if (!senha) return null;
  const motivo = motivoFraca(senha, nome, conta);
  if (motivo) return { ok: false, texto: `Fraca: ${motivo[0].toLowerCase()}${motivo.slice(1)}` };
  const igual = outros.find((l) => comSenha(l) === senha);
  if (igual) return { ok: false, texto: `Igual à de ${igual.nome}.` };
  return { ok: true, texto: "Forte, e não é usada em outro login" };
}

// ── Lista ────────────────────────────────────────────────────────────
export function filtrar(logins: LoginNaTela[], busca: string, filtro: Filtro, paraRevisar: Map<string, Aviso>): LoginNaTela[] {
  const termo = semAcento(busca.trim());
  return logins
    .filter((l) => filtro === "todos" || (filtro === "favoritos" ? l.favorito : paraRevisar.has(l.id)))
    .filter((l) => !termo || [l.nome, l.site ?? "", l.conteudo?.conta ?? ""].some((t) => semAcento(t).includes(termo)))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }) || a.id.localeCompare(b.id));
}

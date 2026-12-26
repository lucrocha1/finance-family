import { differenceInCalendarDays, format, isValid, parseISO, subDays, subMonths } from "date-fns";

import type { ConteudoDoDocumento } from "./cofre";
import { naoCabe, semAcento } from "./texto";

// As regras da tela Documentos: em quanto tempo vence, as seções, a busca e o que o formulário aceita.
// Desenho: docs/superpowers/specs/2026-12-25-flow-vida-documentos-design.md. As datas são dias (AAAA-MM-DD), lidos
// sempre como o dia do aparelho. As palavras do vencimento existem também na rotina dos avisos
// (supabase/functions/_shared/avisosDeDocumento.ts); src/test/avisosDeDocumento.test.ts compara as duas.

export type TipoDeDocumento = "identidade" | "cnh" | "passaporte" | "seguro" | "contrato" | "certidao" | "outro";
export type Antecedencia = "30d" | "60d" | "90d" | "8m";

export const TIPOS: { value: TipoDeDocumento; label: string }[] = [
  { value: "identidade", label: "Identidade" },
  { value: "cnh", label: "CNH" },
  { value: "passaporte", label: "Passaporte" },
  { value: "seguro", label: "Seguro" },
  { value: "contrato", label: "Contrato" },
  { value: "certidao", label: "Certidão" },
  { value: "outro", label: "Outro" },
];
export const nomeDoTipo = (tipo: TipoDeDocumento) => TIPOS.find((t) => t.value === tipo)?.label ?? "Outro";

/** Da mais curta para a mais longa. */
export const ANTECEDENCIAS: { value: Antecedencia; label: string }[] = [
  { value: "30d", label: "30 dias" },
  { value: "60d", label: "60 dias" },
  { value: "90d", label: "90 dias" },
  { value: "8m", label: "8 meses" },
];
const emOrdem = (avisos: Antecedencia[]) => ANTECEDENCIAS.map((a) => a.value).filter((a) => avisos.includes(a));

/** O que já vem marcado ao escolher o tipo. */
export const SUGESTAO: Record<TipoDeDocumento, { avisos: Antecedencia[]; naoVence: boolean }> = {
  identidade: { avisos: ["30d", "60d"], naoVence: false },
  cnh: { avisos: ["30d", "60d"], naoVence: false },
  passaporte: { avisos: ["60d", "8m"], naoVence: false },
  seguro: { avisos: ["30d"], naoVence: false },
  contrato: { avisos: ["30d", "90d"], naoVence: false },
  certidao: { avisos: ["30d"], naoVence: true },
  outro: { avisos: ["30d"], naoVence: false },
};

export type DocumentoNaTela = {
  id: string;
  version: number;
  tipo: TipoDeDocumento;
  nome: string;
  /** AAAA-MM-DD; nulo: não vence. */
  vencimento: string | null;
  avisos: Antecedencia[];
  onde: string | null;
  quantosArquivos: number;
  /** Nulo com o cofre trancado ou se não abriu. */
  conteudo: ConteudoDoDocumento | null;
  /** O texto cifrado não abriu com a chave certa. */
  falhou: boolean;
};

// ── Datas ────────────────────────────────────────────────────────────
const isoDe = (d: Date) => format(d, "yyyy-MM-dd");
export const dataBr = (iso: string) => format(parseISO(iso), "dd/MM/yyyy");

/** O dia em que o aviso começa a valer. */
export function dataDoAviso(vencimento: string, a: Antecedencia): string {
  const d = parseISO(vencimento);
  return isoDe(a === "8m" ? subMonths(d, 8) : subDays(d, parseInt(a, 10)));
}

/** Meses de calendário completos. O fim do mês completa: de 31/08 a 29/02 são seis. */
function mesesInteiros(de: Date, ate: Date): number {
  const meses = (ate.getFullYear() - de.getFullYear()) * 12 + ate.getMonth() - de.getMonth();
  const fimDoMes = new Date(ate.getFullYear(), ate.getMonth() + 1, 0).getDate();
  return ate.getDate() < de.getDate() && ate.getDate() < fimDoMes ? meses - 1 : meses;
}

/** "em 23 dias" e "Vence em 23 dias"; "há 7 dias" e "Venceu há 7 dias". Sempre arredonda para baixo. */
export function quandoVence(vencimento: string, hoje: Date): { curto: string; frase: string } {
  const data = parseISO(vencimento);
  const dias = differenceInCalendarDays(data, hoje);
  if (dias === 0) return { curto: "hoje", frase: "Vence hoje" };
  if (dias === 1) return { curto: "amanhã", frase: "Vence amanhã" };
  if (dias === -1) return { curto: "ontem", frase: "Venceu ontem" };
  const passou = dias < 0;
  const quanto = () => {
    if (Math.abs(dias) <= 90) return `${Math.abs(dias)} dias`;
    // 91 ou 92 dias às vezes não completam três meses, e "2 meses" logo depois de "90 dias" pareceria menos.
    const meses = Math.max(3, passou ? mesesInteiros(data, hoje) : mesesInteiros(hoje, data));
    return meses <= 24 ? `${meses} meses` : `${Math.floor(meses / 12)} anos`;
  };
  const curto = `${passou ? "há" : "em"} ${quanto()}`;
  return { curto, frase: `${passou ? "Venceu" : "Vence"} ${curto}` };
}

/** "8 meses, 60 dias antes e no dia". */
export function textoDosAvisos(avisos: Antecedencia[]): string {
  const nomes = ANTECEDENCIAS.filter((a) => avisos.includes(a.value)).map((a) => a.label).reverse();
  return nomes.length ? `${nomes.join(", ")} antes e no dia` : "Só no dia";
}

// ── Lista ────────────────────────────────────────────────────────────
export type Situacao = "vencido" | "breve" | "emDia" | "naoVence";
const EM_BREVE = 90;

export function situacao(d: Pick<DocumentoNaTela, "vencimento" | "avisos">, hoje: Date): Situacao {
  if (!d.vencimento) return "naoVence";
  const dias = differenceInCalendarDays(parseISO(d.vencimento), hoje);
  if (dias < 0) return "vencido";
  const { vencimento } = d;
  const jaAvisou = d.avisos.some((a) => dataDoAviso(vencimento, a) <= isoDe(hoje));
  return dias <= EM_BREVE || jaAvisou ? "breve" : "emDia";
}
export const estaVencendo = (d: DocumentoNaTela, hoje: Date) => ["vencido", "breve"].includes(situacao(d, hoje));

const porNome = (a: DocumentoNaTela, b: DocumentoNaTela) =>
  a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }) || a.id.localeCompare(b.id);
const porData = (a: DocumentoNaTela, b: DocumentoNaTela) => (a.vencimento ?? "").localeCompare(b.vencimento ?? "") || porNome(a, b);
const SECOES: { id: Situacao; titulo: string; ordem: typeof porNome }[] = [
  { id: "vencido", titulo: "Vencido", ordem: (a, b) => porData(b, a) },
  { id: "breve", titulo: "Vence em breve", ordem: porData },
  { id: "emDia", titulo: "Em dia", ordem: porData },
  { id: "naoVence", titulo: "Não vence", ordem: porNome },
];

export const secoes = (docs: DocumentoNaTela[], hoje: Date): { id: Situacao; titulo: string; itens: DocumentoNaTela[] }[] =>
  SECOES.map(({ id, titulo, ordem }) => ({ id, titulo, itens: docs.filter((d) => situacao(d, hoje) === id).sort(ordem) }));

export function filtrar(docs: DocumentoNaTela[], busca: string, soVencendo: boolean, hoje: Date): DocumentoNaTela[] {
  const termo = semAcento(busca.trim());
  return docs
    .filter((d) => !soVencendo || estaVencendo(d, hoje))
    .filter((d) => !termo || [d.nome, d.onde ?? "", nomeDoTipo(d.tipo)].some((t) => semAcento(t).includes(termo)));
}

// ── Do formulário para o documento ───────────────────────────────────
/** O que se grava, fora os arquivos. */
export type DadosDoDocumento = Pick<DocumentoNaTela, "tipo" | "nome" | "vencimento" | "avisos" | "onde"> & Omit<ConteudoDoDocumento, "arquivos">;
/** As datas como estão no campo: vazia, AAAA-MM-DD, ou qualquer outro texto se ficou pela metade. */
export type CamposDoDocumento = {
  tipo: TipoDeDocumento;
  nome: string;
  vencimento: string;
  naoVence: boolean;
  avisos: Antecedencia[];
  onde: string;
  numero: string;
  emissao: string;
  notas: string;
};
/** O valor de um campo de data. Pela metade, o navegador diz que ele está vazio: aqui vira um texto que não é data. */
export const dataDoCampo = (campo: HTMLInputElement | null) => (campo?.validity.badInput ? "incompleta" : (campo?.value ?? ""));
export type ProblemasDoDocumento = Partial<Record<"nome" | "vencimento" | "onde" | "numero" | "emissao" | "notas", string>>;
/** Quanto cabe em cada um. Passou: a tela diz, e nada é cortado. */
const CABEM = { nome: 80, onde: 120, numero: 80, notas: 2_000 };

/** O ano que começa com zero é um campo ainda sendo digitado: "0027". */
const dataInteira = (t: string) => /^[1-9]\d{3}-\d{2}-\d{2}$/.test(t) && isValid(parseISO(t));
/** Para avisar no formulário, sem piscar enquanto o ano ainda é digitado. */
export const jaVenceu = (vencimento: string, hoje: Date) => dataInteira(vencimento) && vencimento < isoDe(hoje);
function problemaDaEmissao(emissao: string, hoje: Date): string | null {
  if (!emissao) return null;
  if (!dataInteira(emissao)) return "Complete a data.";
  return emissao > isoDe(hoje) ? "A emissão não pode ser depois de hoje." : null;
}
const semNulos = (p: Record<string, string | null>) => Object.fromEntries(Object.entries(p).filter(([, v]) => v)) as ProblemasDoDocumento;

export function montarDocumento(f: CamposDoDocumento, hoje: Date): { dados: DadosDoDocumento } | { problemas: ProblemasDoDocumento } {
  const [nome, onde, numero] = [f.nome.trim(), f.onde.trim(), f.numero.trim()];
  const problemas = semNulos({
    nome: nome ? naoCabe(nome, CABEM.nome) : "Dê um nome ao documento.",
    vencimento: f.naoVence ? null : !f.vencimento ? "Diga a data, ou marque que não vence." : dataInteira(f.vencimento) ? null : "Complete a data.",
    onde: naoCabe(onde, CABEM.onde),
    numero: naoCabe(numero, CABEM.numero),
    emissao: problemaDaEmissao(f.emissao, hoje),
    notas: naoCabe(f.notas, CABEM.notas),
  });
  if (Object.keys(problemas).length > 0) return { problemas };
  return {
    dados: {
      tipo: f.tipo,
      nome,
      vencimento: f.naoVence ? null : f.vencimento,
      avisos: f.naoVence ? [] : emOrdem(f.avisos),
      onde: onde || null,
      numero,
      emissao: f.emissao || null,
      notas: f.notas,
    },
  };
}

export type CamposDaRenovacao = Pick<CamposDoDocumento, "vencimento" | "emissao" | "numero">;

/** Já renovei: a data nova, e o que mais mudou. Emissão em branco mantém a que estava. */
export function montarRenovacao(
  f: CamposDaRenovacao,
  atual: DocumentoNaTela,
  hoje: Date,
): { dados: DadosDoDocumento } | { problemas: ProblemasDoDocumento } {
  const numero = f.numero.trim();
  const vencimento = !f.vencimento
    ? "Diga a data nova."
    : !dataInteira(f.vencimento)
      ? "Complete a data."
      : atual.vencimento && f.vencimento <= atual.vencimento
        ? `Precisa ser depois de ${dataBr(atual.vencimento)}.`
        : null;
  const problemas = semNulos({ vencimento, emissao: problemaDaEmissao(f.emissao, hoje), numero: naoCabe(numero, CABEM.numero) });
  if (Object.keys(problemas).length > 0) return { problemas };
  const { tipo, nome, avisos, onde, conteudo } = atual;
  return {
    dados: { tipo, nome, avisos, onde, vencimento: f.vencimento, numero, emissao: f.emissao || (conteudo?.emissao ?? null), notas: conteudo?.notas ?? "" },
  };
}

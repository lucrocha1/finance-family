// Os avisos de vencimento dos documentos (Vida), usados por generate-notifications. Só contas: nada de Deno nem de
// banco, porque os testes do app rodam este arquivo direto. As palavras são as da tela
// (src/modules/vida/lib/documentos.ts); src/test/avisosDeDocumento.test.ts compara as duas dia a dia.

export type DocumentoParaAviso = {
  id: string;
  name: string;
  /** AAAA-MM-DD; nulo: não vence. */
  expires_on: string | null;
  /** 30d, 60d, 90d, 8m. */
  remind_before: string[];
  place: string | null;
};
export type AvisoDeDocumento = {
  kind: "document_expiry";
  severity: "info" | "warning" | "danger";
  title: string;
  body: string;
  link_to: string;
  dedup_key: string;
};

const DIA = 86_400_000;
/** Vencido há mais que isto não avisa: quem cadastra um documento vencido já sabe. */
const AINDA_AVISA = 7;
/** Um aviso por antecedência; esta é a do próprio dia. */
const NO_DIA = "0d";

type Dia = [ano: number, mes: number, dia: number];
const partes = (iso: string) => iso.split("-").map(Number) as Dia;
const emDias = (iso: string) => {
  const [a, m, d] = partes(iso);
  return Date.UTC(a, m - 1, d) / DIA;
};
const ultimoDia = (ano: number, mes: number) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();

/** O dia em que a antecedência começa a valer, contado em dias. */
function comeca(vencimento: string, antecedencia: string): number {
  const quanto = parseInt(antecedencia, 10);
  if (!antecedencia.endsWith("m")) return emDias(vencimento) - quanto;
  const [a, m, d] = partes(vencimento);
  const mes = a * 12 + m - 1 - quanto;
  const [ano, doAno] = [Math.floor(mes / 12), (mes % 12) + 1];
  return Date.UTC(ano, doAno - 1, Math.min(d, ultimoDia(ano, doAno))) / DIA;
}

/** Meses de calendário completos. O fim do mês completa. */
function mesesInteiros(de: string, ate: string): number {
  const [a1, m1, d1] = partes(de);
  const [a2, m2, d2] = partes(ate);
  const meses = (a2 - a1) * 12 + m2 - m1;
  return d2 < d1 && d2 < ultimoDia(a2, m2) ? meses - 1 : meses;
}

function quandoVence(vencimento: string, hoje: string): string {
  const dias = emDias(vencimento) - emDias(hoje);
  if (dias === 0) return "vence hoje";
  if (dias === 1) return "vence amanhã";
  if (dias === -1) return "venceu ontem";
  if (dias < 0) return `venceu há ${-dias} dias`;
  return dias <= 90 ? `vence em ${dias} dias` : `vence em ${Math.max(3, mesesInteiros(hoje, vencimento))} meses`;
}

/** No máximo um por documento: o da data mais recente que já chegou. `hoje` é o dia de São Paulo. */
export function avisosDeDocumento(docs: DocumentoParaAviso[], hoje: string): AvisoDeDocumento[] {
  const agora = emDias(hoje);
  return docs.flatMap((d): AvisoDeDocumento[] => {
    const vencimento = d.expires_on;
    if (!vencimento) return [];
    const dias = emDias(vencimento) - agora;
    const [vale] = [...d.remind_before, NO_DIA]
      .map((antecedencia) => ({ antecedencia, desde: comeca(vencimento, antecedencia) }))
      .filter((x) => x.desde <= agora)
      .sort((a, b) => b.desde - a.desde);
    if (!vale || dias < -AINDA_AVISA) return [];
    return [
      {
        kind: "document_expiry",
        severity: dias <= 0 ? "danger" : dias <= 30 ? "warning" : "info",
        title: `${d.name} ${quandoVence(vencimento, hoje)}`,
        body: `Vencimento: ${vencimento.split("-").reverse().join("/")}.${d.place ? ` Original: ${d.place}.` : ""}`,
        link_to: `/vida/documentos?documento=${d.id}`,
        dedup_key: `documento:${d.id}:${vencimento}:${vale.antecedencia}`,
      },
    ];
  });
}

// ── Horário de silêncio ──────────────────────────────────────────────
type Silencio = { quiet_start: number | null; quiet_end: number | null };
/** A rotina diária: 10:00 UTC, 7h em São Paulo. */
const HORA_DA_ROTINA = 7;

/** A hora está em [início, fim)? A janela pode atravessar a meia-noite. */
export function emSilencio({ quiet_start: s, quiet_end: e }: Silencio, hora: number): boolean {
  if (s === null || e === null || s === e) return false;
  return s < e ? hora >= s && hora < e : hora >= s || hora < e;
}

/**
 * Em silêncio agora, mas não às 7h: o aviso fica para lá. Ele sai uma vez só, e gravado em silêncio nunca tocaria no
 * celular. Se o silêncio cobre também as 7h, não adianta esperar: vai só para o sino.
 */
export const esperaOSilencio = (p: Silencio, hora: number): boolean => emSilencio(p, hora) && !emSilencio(p, HORA_DA_ROTINA);

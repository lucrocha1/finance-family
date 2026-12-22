import { somarDias } from "@/modules/financas/lib/agenda";
import { custoAte, valorNaData, type FotoValor, type Investimento, type Movimento, type PontoValor } from "@/modules/financas/lib/carteira";
import { diasEntre, somarMeses } from "@/modules/financas/lib/dividas";

// O que as Ferramentas tiram da carteira: quanto ela rendeu (a sugestão da taxa) e o aporte médio.
// Desenho: docs/superpowers/specs/2026-12-22-flow-financas-ferramentas-design.md ("Quanto a carteira rendeu" e
// "O aporte médio").

export type RendimentoCarteira = {
  /** Fração ao ano (0,114 = 11,4%). */
  taxaAno: number;
  /** O tamanho do período, em meses arredondados. */
  meses: number;
  /** O período tem 12 meses (a taxa é a do período, sem anualizar). */
  doze: boolean;
};

const cents = (n: number) => Math.round(Number(n || 0) * 100);
const MEIO_CENTAVO = 0.005;
const DIAS_POR_MES = 30.4375;
const sinal = (m: Movimento) => (m.kind === "resgate" ? -1 : 1);

// A foto do dia sai às 10:00 UTC (7:00 em São Paulo; migration 20260501130000_notifications_cron.sql).
const HORA_DA_FOTO = "T10:00:00Z";

/** O valor do investimento no fim do dia. A foto é da manhã: o que entrou ou saiu depois dela é somado aqui (o ponto já
 * sai do `valorNaData` com os movimentos). A abertura do dia da foto já está nela: só há foto de quem já existia. */
const valorNoFimDoDia = (i: Investimento, movs: Movimento[], pontos: PontoValor[], fotos: FotoValor[], dia: string, hojeIso: string): number => {
  const { valor, base } = valorNaData(i, movs, pontos, fotos, dia, hojeIso);
  if (base !== "foto") return valor;
  const daFoto = fotos
    .filter((f) => f.investment_id === i.id && f.snapshot_date <= dia)
    .map((f) => f.snapshot_date)
    .sort()
    .slice(-1)[0];
  const depois = (m: Movimento) => {
    const data = m.date.slice(0, 10);
    if (data !== daFoto) return data > daFoto && data <= dia;
    return m.kind !== "abertura" && (!m.consolidado_em || Date.parse(m.consolidado_em) > Date.parse(`${daFoto}${HORA_DA_FOTO}`));
  };
  const soma = movs.filter((m) => m.consolidated && m.investment_id === i.id && depois(m)).reduce((s, m) => s + sinal(m) * cents(m.amount), 0);
  return (cents(valor) + soma) / 100;
};

/** Quanto a carteira rendeu ao ano pelo Dietz modificado, desde um começo com valor de ponto ou foto. */
export const rendimentoCarteira = (
  invs: Investimento[],
  movs: Movimento[],
  pontos: PontoValor[],
  fotos: FotoValor[],
  hojeIso: string,
): RendimentoCarteira | null => {
  const ids = new Set(invs.map((i) => i.id));
  const consolidados = movs.filter((m) => m.consolidated && ids.has(m.investment_id));
  if (consolidados.length === 0) return null;

  const primeiro = consolidados.map((m) => m.date.slice(0, 10)).sort()[0];
  const umAnoAtras = somarMeses(hojeIso, -12);
  const candidato = primeiro > umAnoAtras ? primeiro : umAnoAtras;
  const limite = somarDias(hojeIso, -180);
  const datas = [candidato, ...pontos.map((p) => p.valor_em.slice(0, 10)), ...fotos.map((f) => f.snapshot_date.slice(0, 10))];
  const candidatos = [...new Set(datas.filter((d) => d >= candidato && d <= limite))].sort();

  const presentesEm = (dia: string) => invs.filter((i) => consolidados.some((m) => m.investment_id === i.id && m.date.slice(0, 10) <= dia));
  const confiavel = (dia: string) =>
    presentesEm(dia).every((i) => {
      const { valor, base } = valorNaData(i, movs, pontos, fotos, dia, hojeIso);
      if (base !== "estimado") return true;
      const meus = movs.filter((m) => m.investment_id === i.id);
      return Math.abs(custoAte(meus, dia)) < MEIO_CENTAVO && Math.abs(valor) < MEIO_CENTAVO;
    });

  const inicio = candidatos.find(confiavel);
  if (!inicio) return null;
  const dias = diasEntre(inicio, hojeIso);

  const valorInicio = presentesEm(inicio).reduce((s, i) => s + cents(valorNoFimDoDia(i, movs, pontos, fotos, inicio, hojeIso)), 0) / 100;
  const valorHoje = invs.reduce((s, i) => s + cents(i.current_value), 0) / 100;
  const noPeriodo = consolidados.filter((m) => m.date.slice(0, 10) > inicio && m.date.slice(0, 10) <= hojeIso);
  const fluxo = noPeriodo.reduce((s, m) => s + sinal(m) * Number(m.amount || 0), 0);
  const fluxoPesado = noPeriodo.reduce((s, m) => s + sinal(m) * Number(m.amount || 0) * (diasEntre(m.date.slice(0, 10), hojeIso) / dias), 0);

  const divisor = valorInicio + fluxoPesado;
  if (divisor < 100) return null;
  const r = (valorHoje - valorInicio - fluxo) / divisor;
  if (dias < 365 && r <= -1) return null;
  const taxaAno = dias >= 365 ? r : Math.pow(1 + r, 365 / dias) - 1;
  if (!Number.isFinite(taxaAno) || taxaAno < -0.5 || taxaAno > 1) return null;
  return { taxaAno, meses: Math.round(dias / DIAS_POR_MES), doze: dias >= 365 };
};

/** A média por mês do que entrou na carteira (aportes menos resgates, sem aberturas) nos 6 meses fechados antes do
 * mês atual, contando só os meses desde o primeiro movimento. Nunca negativa. */
export const aporteMedio = (movs: Movimento[], hojeIso: string): number => {
  const consolidados = movs.filter((m) => m.consolidated);
  if (consolidados.length === 0) return 0;
  const mesAtual = hojeIso.slice(0, 7);
  const mesDoPrimeiro = consolidados.map((m) => m.date.slice(0, 7)).sort()[0];
  const janela = Array.from({ length: 6 }, (_, i) => somarMeses(`${mesAtual}-01`, i - 6).slice(0, 7)).filter((m) => m >= mesDoPrimeiro);
  if (janela.length === 0) return 0;
  const naJanela = new Set(janela);
  const soma = consolidados
    .filter((m) => m.kind !== "abertura" && naJanela.has(m.date.slice(0, 7)))
    .reduce((s, m) => s + sinal(m) * cents(m.amount), 0);
  return Math.max(0, Math.round(soma / janela.length)) / 100;
};

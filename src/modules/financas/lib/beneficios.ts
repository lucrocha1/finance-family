import { z } from "zod";

// Benefícios do cartão (aba Benefícios da tela do cartão). São anotações do Lucas: um bloco por tipo, com
// linhas livres "nome → detalhe" e, na sala VIP e na anuidade, uma conta feita pelo app.
// Desenho: docs/superpowers/specs/2026-12-18-flow-financas-cartoes-design.md ("Aba Benefícios").

export const TIPOS_BENEFICIO = ["sala_vip", "anuidade", "pontos", "seguros", "outros"] as const;
export type TipoBeneficio = (typeof TIPOS_BENEFICIO)[number];

export const ROTULO_BENEFICIO: Record<TipoBeneficio, string> = {
  sala_vip: "Sala VIP",
  anuidade: "Anuidade",
  pontos: "Pontos",
  seguros: "Seguros e assistências",
  outros: "Outros",
};

export type LinhaBeneficio = { nome: string; detalhe: string };
export type DadosSalaVip = { programa?: string; acessosPorAno: number; convidadosPorAno?: number; convidadoGastaAcesso: boolean };
export type DadosAnuidade = { valor?: string; isencaoMinimo?: number };
export type DadosPontos = { programa?: string; acumulo?: string; validade?: string; saldo?: number; saldoEm?: string };
export type Beneficio = {
  id: string;
  card_id: string;
  tipo: TipoBeneficio;
  dados: Record<string, unknown>;
  linhas: LinhaBeneficio[];
  observacao: string | null;
};
export type UsoSalaVip = { id: string; benefit_id: string; usado_em: string; lugar: string | null; convidados: number };

const textoOpcional = (max: number) => z.string().trim().max(max, `Texto com até ${max} caracteres`).optional();

export const linhasSchema = z
  .array(
    z.object({
      nome: z.string().trim().min(1, "Dê um nome a cada linha").max(60, "Nome com até 60 caracteres"),
      detalhe: z.string().trim().max(120, "Detalhe com até 120 caracteres"),
    }),
  )
  .max(20, "Até 20 linhas");

const salaVipSchema = z.object({
  programa: textoOpcional(40),
  acessosPorAno: z.number({ required_error: "Informe os acessos grátis por ano", invalid_type_error: "Informe os acessos grátis por ano" })
    .int("Acessos de 0 a 99")
    .min(0, "Acessos de 0 a 99")
    .max(99, "Acessos de 0 a 99"),
  convidadosPorAno: z.number().int("Convidados de 0 a 99").min(0, "Convidados de 0 a 99").max(99, "Convidados de 0 a 99").optional(),
  convidadoGastaAcesso: z.boolean(),
});
const anuidadeSchema = z.object({
  valor: textoOpcional(60),
  isencaoMinimo: z.number().min(0, "Isenção até R$ 1.000.000,00").max(1_000_000, "Isenção até R$ 1.000.000,00").optional(),
});
const pontosSchema = z.object({
  programa: textoOpcional(40),
  acumulo: textoOpcional(60),
  validade: textoOpcional(60),
  saldo: z
    .number()
    .int("Saldo até 1.000.000.000 de pontos")
    .min(0, "Saldo até 1.000.000.000 de pontos")
    .max(1_000_000_000, "Saldo até 1.000.000.000 de pontos")
    .optional(),
  saldoEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida").optional(),
});
const semDados = z.object({}).strip();

export const dadosSchema = (tipo: TipoBeneficio): z.ZodTypeAny => {
  if (tipo === "sala_vip") return salaVipSchema;
  if (tipo === "anuidade") return anuidadeSchema;
  if (tipo === "pontos") return pontosSchema;
  return semDados;
};

export const usoSchema = z.object({
  usado_em: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida"),
  lugar: z.string().trim().max(60, "Lugar com até 60 caracteres").nullable(),
  convidados: z.number().int("Convidados de 0 a 20").min(0, "Convidados de 0 a 20").max(20, "Convidados de 0 a 20"),
});

// Lê o `dados` do banco; o que não passa na validação vira o padrão (a tela nunca quebra por um jsonb ruim).
export const lerSalaVip = (dados: unknown): DadosSalaVip => {
  const parsed = salaVipSchema.safeParse(dados);
  // O tsconfig não é strict: o zod infere todo campo como opcional, mas o schema exige os dois.
  return parsed.success ? (parsed.data as DadosSalaVip) : { acessosPorAno: 0, convidadoGastaAcesso: false };
};
export const lerAnuidade = (dados: unknown): DadosAnuidade => {
  const parsed = anuidadeSchema.safeParse(dados);
  return parsed.success ? parsed.data : {};
};
export const lerPontos = (dados: unknown): DadosPontos => {
  const parsed = pontosSchema.safeParse(dados);
  return parsed.success ? parsed.data : {};
};

// Contagem no ano civil: renova em 1º de janeiro (minha chamada no desenho).
export const contagemSalaVip = (d: DadosSalaVip, usos: UsoSalaVip[], ano: number) => {
  const doAno = usos.filter((u) => u.usado_em.startsWith(`${ano}-`));
  const usados = doAno.length;
  const convidadosLevados = doAno.reduce((sum, u) => sum + Number(u.convidados || 0), 0);
  const gastos = usados + (d.convidadoGastaAcesso ? convidadosLevados : 0);
  const ultimoUso = [...doAno].sort((a, b) => b.usado_em.localeCompare(a.usado_em))[0] ?? null;
  return {
    usados,
    restantes: Math.max(d.acessosPorAno - gastos, 0),
    acimaDoGratis: Math.max(gastos - d.acessosPorAno, 0),
    convidadosLevados,
    convidadosRestantes: d.convidadoGastaAcesso || d.convidadosPorAno == null ? null : Math.max(d.convidadosPorAno - convidadosLevados, 0),
    ultimoUso,
    renovaEm: `${ano + 1}-01-01`,
  };
};

// Isenção comparada com a fatura aberta (minha chamada no desenho).
export const progressoAnuidade = (minimo: number | undefined, totalFaturaAberta: number) => {
  if (!minimo || minimo <= 0) return null;
  const totalCents = Math.round(totalFaturaAberta * 100);
  const minimoCents = Math.round(minimo * 100);
  const isenta = totalCents >= minimoCents;
  return {
    pct: Math.min((totalFaturaAberta / minimo) * 100, 100),
    falta: isenta ? 0 : (minimoCents - totalCents) / 100,
    isenta,
  };
};

export const ordenarBeneficios = (b: Beneficio[]): Beneficio[] =>
  [...b].sort((x, y) => TIPOS_BENEFICIO.indexOf(x.tipo) - TIPOS_BENEFICIO.indexOf(y.tipo));

export const tiposLivres = (b: Beneficio[]): TipoBeneficio[] => TIPOS_BENEFICIO.filter((t) => !b.some((x) => x.tipo === t));

// O saldo de pontos guarda quando foi anotado: muda o saldo, a data vira hoje.
export const saldoEmAoSalvar = (novo: DadosPontos, anterior: DadosPontos | null, hojeIso: string): DadosPontos => {
  if (novo.saldo == null) return { ...novo, saldoEm: undefined };
  if (anterior?.saldo === novo.saldo) return { ...novo, saldoEm: anterior.saldoEm ?? hojeIso };
  return { ...novo, saldoEm: hojeIso };
};

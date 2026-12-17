// Repasse: um gasto que o Lucas paga por alguém (mãe, pai, irmã, um amigo) e que essa pessoa devolve
// depois, de uma vez ou em parcelas. O gasto e as devoluções são linhas comuns de `transactions`,
// ligadas pelo `repasse_id`, e ficam fora do resultado do mês.
// Desenho: docs/superpowers/specs/2026-12-17-flow-financas-repasses-design.md.

import { splitInstallments, splitInstallmentSuffix, statusGravado, type TransactionRow } from "./transacoes";

const brl = (cents: number) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
const cents = (amount: number | string) => Math.round(Number(amount) * 100);
const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const diaMesAno = (iso: string) => `${diaMes(iso)}/${iso.slice(0, 4)}`;

export const PESSOAS_FAMILIA = ["Mãe", "Pai", "Irmã"];

/** Quem não é Mãe, Pai ou Irmã entra como amigo, pelo nome. */
export const ehAmigo = (pessoa: string) => !PESSOAS_FAMILIA.includes(pessoa);

export const isRepasse = (tx: { repasse_id?: string | null }) => Boolean(tx.repasse_id);

export type Devolve = { modo: "uma"; data: string } | { modo: "parcelas"; quantidade: number; primeira: string };

export type NovoRepasse = {
  userId: string;
  repasseId: string;
  todayIso: string;
  pessoa: string;
  descricao: string;
  amountCents: number;
  dataGasto: string;
  pagarCom: { tipo: "account"; accountId: string } | { tipo: "card"; cardId: string };
  devolve: Devolve;
  contaVolta: string;
};

export type RepasseInsert = {
  user_id: string;
  type: "expense" | "income";
  description: string;
  amount: number;
  date: string;
  status: "paid" | "pending";
  category_id: null;
  account_id: string | null;
  card_id: string | null;
  notes: null;
  tags: string[];
  is_recurring: false;
  recurrence_type: null;
  recurrence_day: null;
  is_installment: false;
  repasse_id: string;
  repasse_pessoa: string;
};

/** O mesmo dia no mês seguinte (o último dia, quando o mês é menor): a data padrão da devolução. */
export const mesSeguinte = (iso: string) => splitInstallments(2, 2, iso)[1].date;

const partes = (amountCents: number, devolve: Devolve) =>
  devolve.modo === "uma"
    ? [{ amountCents, date: devolve.data }]
    : splitInstallments(amountCents, devolve.quantidade, devolve.primeira);

/**
 * As linhas que um repasse grava, numa inserção só: primeiro o gasto (na conta, ou na fatura do cartão),
 * depois as devoluções, sempre pendentes, na conta onde o dinheiro volta.
 */
export const montarRepasse = (input: NovoRepasse): RepasseInsert[] => {
  const pessoa = input.pessoa.trim();
  const descricao = input.descricao.trim();
  const cardId = input.pagarCom.tipo === "card" ? input.pagarCom.cardId : null;
  const comum = {
    user_id: input.userId,
    category_id: null,
    notes: null,
    is_recurring: false,
    recurrence_type: null,
    recurrence_day: null,
    is_installment: false,
    repasse_id: input.repasseId,
    repasse_pessoa: pessoa,
  } as const;

  const gasto: RepasseInsert = {
    ...comum,
    tags: [],
    type: "expense",
    description: descricao,
    amount: input.amountCents / 100,
    date: input.dataGasto,
    status: statusGravado({ type: "expense", cardId, date: input.dataGasto, status: "paid", todayIso: input.todayIso }),
    account_id: input.pagarCom.tipo === "account" ? input.pagarCom.accountId : null,
    card_id: cardId,
  };

  const lista = partes(input.amountCents, input.devolve);
  const devolucoes = lista.map((parte, index): RepasseInsert => ({
    ...comum,
    tags: [],
    type: "income",
    description: lista.length > 1 ? `${descricao} (${index + 1}/${lista.length})` : descricao,
    amount: parte.amountCents / 100,
    date: parte.date,
    status: "pending",
    account_id: input.contaVolta,
    card_id: null,
  }));

  return [gasto, ...devolucoes];
};

const juntarDatas = (datas: string[]) =>
  datas.length === 1 ? datas[0] : `${datas.slice(0, -1).join(", ")} e ${datas[datas.length - 1]}`;

/** A frase embaixo do "Quando devolve": quanto volta e quando. */
export const dicaDevolucoes = (amountCents: number, devolve: Devolve) => {
  if (devolve.modo === "uma") return `Volta ${brl(amountCents)} de uma vez em ${diaMesAno(devolve.data)}`;
  const lista = partes(amountCents, devolve);
  const exato = amountCents % devolve.quantidade === 0;
  const cada = `${exato ? "" : "cerca de "}${brl(Math.floor(amountCents / devolve.quantidade))}`;
  const quando =
    lista.length <= 4
      ? juntarDatas(lista.map((parte) => diaMes(parte.date)))
      : `de ${diaMesAno(lista[0].date)} a ${diaMesAno(lista[lista.length - 1].date)}`;
  return `${devolve.quantidade}× de ${cada} · ${quando}`;
};

export type RepasseTx = TransactionRow & { repasse_id: string; repasse_pessoa: string };

export type Repasse = {
  id: string;
  pessoa: string;
  amigo: boolean;
  descricao: string;
  /** A data do gasto (ou da primeira devolução, quando o gasto foi apagado). */
  data: string;
  gasto: RepasseTx | null;
  valorCents: number;
  devolvidoCents: number;
  faltaCents: number;
  /** Em ordem de data. */
  devolucoes: RepasseTx[];
  proxima: { tx: RepasseTx; indice: number; total: number } | null;
  atrasada: boolean;
  quitado: boolean;
};

const porData = (a: RepasseTx, b: RepasseTx) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id);

/** Junta as linhas pelo `repasse_id`: um repasse por gasto, da data mais nova para a mais antiga. */
export const agruparRepasses = (rows: RepasseTx[], todayIso: string): Repasse[] => {
  const grupos = new Map<string, RepasseTx[]>();
  for (const row of rows) {
    const grupo = grupos.get(row.repasse_id);
    if (grupo) grupo.push(row);
    else grupos.set(row.repasse_id, [row]);
  }

  const repasses = [...grupos.entries()].map(([id, linhas]): Repasse => {
    const gasto = linhas.find((tx) => tx.type === "expense") ?? null;
    const devolucoes = linhas.filter((tx) => tx.type === "income").sort(porData);
    const pendentes = devolucoes.filter((tx) => tx.status !== "paid");
    const devolvidoCents = devolucoes.filter((tx) => tx.status === "paid").reduce((sum, tx) => sum + cents(tx.amount), 0);
    const faltaCents = pendentes.reduce((sum, tx) => sum + cents(tx.amount), 0);
    const primeiraPendente = pendentes[0] ?? null;
    const referencia = gasto ?? devolucoes[0] ?? linhas[0];
    return {
      id,
      pessoa: referencia.repasse_pessoa,
      amigo: ehAmigo(referencia.repasse_pessoa),
      descricao: gasto ? (gasto.description ?? "") : splitInstallmentSuffix(referencia.description ?? "").name,
      data: referencia.date,
      gasto,
      valorCents: gasto ? cents(gasto.amount) : 0,
      devolvidoCents,
      faltaCents,
      devolucoes,
      proxima: primeiraPendente
        ? { tx: primeiraPendente, indice: devolucoes.indexOf(primeiraPendente) + 1, total: devolucoes.length }
        : null,
      atrasada: pendentes.some((tx) => tx.date < todayIso),
      quitado: pendentes.length === 0,
    };
  });

  return repasses.sort((a, b) => b.data.localeCompare(a.data) || a.id.localeCompare(b.id));
};

export type PessoaResumo = {
  pessoa: string;
  amigo: boolean;
  gastouCents: number;
  devolvidoCents: number;
  faltaCents: number;
  /** Quantos repasses dessa pessoa têm devolução atrasada. */
  atrasados: number;
};

/** Um cartão por pessoa: quem ainda deve mais vem primeiro; empate, pelo nome. */
export const resumoPorPessoa = (repasses: Repasse[]): PessoaResumo[] => {
  const porPessoa = new Map<string, PessoaResumo>();
  for (const repasse of repasses) {
    const atual = porPessoa.get(repasse.pessoa) ?? {
      pessoa: repasse.pessoa,
      amigo: repasse.amigo,
      gastouCents: 0,
      devolvidoCents: 0,
      faltaCents: 0,
      atrasados: 0,
    };
    atual.gastouCents += repasse.valorCents;
    atual.devolvidoCents += repasse.devolvidoCents;
    atual.faltaCents += repasse.faltaCents;
    if (repasse.atrasada) atual.atrasados += 1;
    porPessoa.set(repasse.pessoa, atual);
  }
  return [...porPessoa.values()].sort((a, b) => b.faltaCents - a.faltaCents || a.pessoa.localeCompare(b.pessoa, "pt-BR"));
};

/** Quanto voltou no mês ("2026-12"): as devoluções recebidas com data nele. */
export const recebidoNoMes = (repasses: Repasse[], mes: string) =>
  repasses
    .flatMap((repasse) => repasse.devolucoes)
    .filter((tx) => tx.status === "paid" && tx.date.startsWith(mes))
    .reduce((sum, tx) => sum + cents(tx.amount), 0);

/** Os amigos já usados, do repasse mais recente para o mais antigo, sem repetir. */
export const nomesDeAmigos = (repasses: Repasse[]) => [
  ...new Set(repasses.filter((repasse) => repasse.amigo).map((repasse) => repasse.pessoa)),
];

export type SituacaoRepasse = "aberto" | "quitados" | "todos";

/** O filtro da lista da aba Repasses: situação e pessoa ("all" = todas). */
export const filtrarRepasses = (repasses: Repasse[], situacao: SituacaoRepasse, pessoa: string) =>
  repasses.filter(
    (repasse) =>
      (situacao === "todos" || (situacao === "quitados") === repasse.quitado) && (pessoa === "all" || repasse.pessoa === pessoa),
  );

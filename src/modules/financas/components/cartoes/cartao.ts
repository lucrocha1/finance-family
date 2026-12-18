// O cartão como as telas de Cartões o usam, e os formatos delas (R$ brasileiro, datas DD/MM).

export type CardBrand = "visa" | "mastercard" | "elo" | "amex" | "hipercard" | "outro";

export type CartaoBase = {
  id: string;
  name: string;
  brand: string | null;
  color: string | null;
  last4: string | null;
  credit_limit: number | null;
  closing_day: number | null;
  due_day: number | null;
};

export const BANDEIRAS: { value: CardBrand; label: string; icon: string }[] = [
  { value: "visa", label: "Visa", icon: "V" },
  { value: "mastercard", label: "Mastercard", icon: "MC" },
  { value: "elo", label: "Elo", icon: "E" },
  { value: "amex", label: "Amex", icon: "AX" },
  { value: "hipercard", label: "Hipercard", icon: "H" },
  { value: "outro", label: "Outro", icon: "•" },
];

export const rotuloBandeira = (brand: string | null) => BANDEIRAS.find((b) => b.value === brand)?.label ?? "Outro";

/** Uma linha de `cards` do banco (o final pode estar em `last4` ou, nos antigos, em `last_digits`). */
export const normalizarCartao = (row: Record<string, unknown>): CartaoBase => ({
  id: String(row.id ?? ""),
  name: String(row.name ?? "Cartão"),
  brand: (row.brand as string | null) ?? "outro",
  color: (row.color as string | null) ?? null,
  last4: (row.last4 as string | null) ?? (row.last_digits as string | null) ?? null,
  credit_limit: Number(row.credit_limit ?? 0),
  closing_day: Number(row.closing_day ?? 0),
  due_day: Number(row.due_day ?? 0),
});

export const ptCurrency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const brl = (value: number) => ptCurrency.format(value);

/** "2026-12-20" → "20/12". */
export const diaMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** "2026-12-20" → "20/12/2026". */
export const dataCompleta = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Hoje no fuso do aparelho, como texto ISO. */
export const hojeLocalIso = (base: Date = new Date()) => {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
};

/** "em 2 dias", "amanhã", "hoje", "há 6 dias" (dias = do hoje até a data). */
export const quandoEm = (dias: number) => {
  if (dias === 0) return "hoje";
  if (dias === 1) return "amanhã";
  if (dias > 1) return `em ${dias} dias`;
  if (dias === -1) return "há 1 dia";
  return `há ${-dias} dias`;
};

/** Uma compra da fatura, como a aba Faturas lê do banco. */
export type CompraLinha = {
  id: string;
  description: string | null;
  amount: number;
  date: string;
  status: string | null;
  category_id: string | null;
  notes: string | null;
  repasse_id: string | null;
  repasse_pessoa: string | null;
  categories: { id: string; name: string } | { id: string; name: string }[] | null;
};

/** O nome da categoria da compra; repasse aparece como "Repasse · Pessoa". */
export const categoriaDaCompra = (compra: CompraLinha) => {
  if (compra.repasse_id) return `Repasse · ${compra.repasse_pessoa ?? ""}`;
  const categoria = Array.isArray(compra.categories) ? (compra.categories[0] ?? null) : compra.categories;
  return categoria?.name ?? "Sem categoria";
};

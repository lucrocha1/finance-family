import { DEFAULT_ENTITY_COLOR } from "@/lib/entityColors";

// Cartões mantêm a cor própria (decisão do Lucas, 15/12): é a única entidade pintada com a cor que ele escolhe.
export const CARD_COLORS = ["#7c3aed", "#1e40af", "#dc2626", "#ca8a04", "#059669", "#0891b2", "#374151", "#000000"];

const BRAND_START: Record<string, string> = {
  visa: "#1e40af",
  mastercard: "#dc2626",
  elo: "#ca8a04",
  amex: "#0891b2",
  hipercard: "#7c3aed",
  outro: "#374151",
};

const BRAND_END: Record<string, string> = {
  visa: "#1e3a5f",
  mastercard: "#991b1b",
  elo: "#854d0e",
  amex: "#155e75",
  hipercard: "#4c1d95",
  outro: "#1f2937",
};

const brandKey = (brand?: string | null) => (brand && brand in BRAND_START ? brand : "outro");

export const cardDefaultColor = (brand?: string | null) => BRAND_START[brandKey(brand)];

/** Cor própria do cartão, ou null se ele não tem (vazio, inválido ou o cinza neutro gravado enquanto a cor esteve desligada). */
export const cardOwnColor = (color?: string | null) =>
  color && /^#[0-9a-fA-F]{6}$/.test(color) && color.toLowerCase() !== DEFAULT_ENTITY_COLOR ? color : null;

export const darkenHex = (hex: string, factor = 0.64) => {
  const safe = hex.replace("#", "");
  const channel = (i: number) =>
    Math.max(0, Math.round(parseInt(safe.slice(i, i + 2), 16) * factor)).toString(16).padStart(2, "0");
  return `#${channel(0)}${channel(2)}${channel(4)}`;
};

/** Fundo do cartão: degradê da cor dele; sem cor própria, o degradê da bandeira. */
export const cardGradient = (color?: string | null, brand?: string | null) => {
  const own = cardOwnColor(color);
  if (own) return `linear-gradient(145deg, ${own}, ${darkenHex(own)})`;
  const key = brandKey(brand);
  return `linear-gradient(145deg, ${BRAND_START[key]}, ${BRAND_END[key]})`;
};

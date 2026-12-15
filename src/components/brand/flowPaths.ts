// Logo do Flow em vetor, redesenhado a partir de docs/design/flow-logo-original.png
// (recorte do wordmark: 587x200 a partir de x=334, y=512 do original).
// F: duas faixas curvas (a de baixo desce como haste); curvas ajustadas ao contorno
// do original. l, o e w são geométricos: haste com pé curvo, anel, dois "v" de
// topo reto com fundo arredondado.

export type LogoDef = {
  width: number;
  height: number;
  /** Sem `stroke`: caminho preenchido. Com `stroke`: traço dessa largura, pontas e junções arredondadas. */
  paths: { d: string; stroke?: number }[];
};

const F_TOP = "M150 0V34.2H112C74.7 34.2 60.5 52.5 46.6 70L0 128.8V112C0 71.5 28.8 0 118 0Z";
const F_BOTTOM = "M150 77.9V111.6H88C54.7 111.6 33.5 144.5 33.5 168V198.3H0V152.2L19.9 128C39.1 104.6 40.9 77.9 118 77.9Z";
const L = "M174.9 0H207.6V148A20 20 0 0 0 227.6 168H230.9V198.3H222.9A48 48 0 0 1 174.9 150.3Z";
// anel: círculo externo no sentido horário e interno no anti-horário (o miolo fica vazado)
const O =
  "M232.2 124.5A75.5 75.5 0 1 1 383.2 124.5A75.5 75.5 0 1 1 232.2 124.5Z" +
  "M263.2 124.5A44.5 44.5 0 1 0 352.2 124.5A44.5 44.5 0 1 0 263.2 124.5Z";
const W =
  "M384.7 53.7H419L445.7 149.2L473.9 69.6H496.4L523.9 149.6L553.7 53.7H587.7L545.7 182.7" +
  "A22.6 22.6 0 0 1 502.8 182.5L484.3 124.9L464.5 183.1A22.4 22.4 0 0 1 421.7 182.1Z";

/** O wordmark inteiro: "Flow". */
export const WORDMARK: LogoDef = {
  width: 587,
  height: 200,
  paths: [{ d: F_TOP }, { d: F_BOTTOM }, { d: L }, { d: O }, { d: W }],
};

/** Só o F: ícone do app e marca compacta. */
export const MARK: LogoDef = { width: 150, height: 200, paths: [{ d: F_TOP }, { d: F_BOTTOM }] };

function pathMarkup(def: LogoDef, color: string): string {
  return def.paths
    .map((p) =>
      p.stroke
        ? `<path d="${p.d}" fill="none" stroke="${color}" stroke-width="${p.stroke}" stroke-linecap="round" stroke-linejoin="round"/>`
        : `<path d="${p.d}" fill="${color}"/>`,
    )
    .join("");
}

/**
 * SVG do logo como texto (para gerar ícones).
 * `raw`: o desenho no tamanho natural, sem quadrado.
 * Senão: quadrado `size`x`size` com o desenho centralizado, ocupando `scale` da altura.
 * Sem `background`, o fundo é transparente.
 */
export function svgMarkup(
  def: LogoDef,
  opts: { color: string; background?: string; size?: number; scale?: number; raw?: boolean },
): string {
  const { color, background, size = 512, scale = 1, raw = false } = opts;
  const ns = 'xmlns="http://www.w3.org/2000/svg"';
  if (raw) {
    const bg = background ? `<rect width="${def.width}" height="${def.height}" fill="${background}"/>` : "";
    return `<svg ${ns} width="${def.width}" height="${def.height}" viewBox="0 0 ${def.width} ${def.height}">${bg}${pathMarkup(def, color)}</svg>`;
  }
  const s = (size * scale) / def.height;
  const tx = (size - def.width * s) / 2;
  const ty = (size - def.height * s) / 2;
  const bg = background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : "";
  return (
    `<svg ${ns} width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${bg}` +
    `<g transform="translate(${tx} ${ty}) scale(${s})">${pathMarkup(def, color)}</g></svg>`
  );
}

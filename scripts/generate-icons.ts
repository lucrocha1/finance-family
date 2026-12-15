// Gera os ícones do app a partir do F do logo: `npm run icons`.
// F branco (#f4f4f5) sobre o fundo do app (#050507).
import sharp from "sharp";
import { MARK, svgMarkup } from "../src/components/brand/flowPaths";

const ICONS: { file: string; size: number; scale: number }[] = [
  { file: "favicon.png", size: 48, scale: 0.8 },
  { file: "apple-touch-icon.png", size: 180, scale: 0.6 },
  { file: "pwa-192.png", size: 192, scale: 0.6 },
  { file: "pwa-512.png", size: 512, scale: 0.6 },
  // maskable: o desenho fica dentro da zona segura (círculo de 80% do lado)
  { file: "pwa-512-maskable.png", size: 512, scale: 0.45 },
];

for (const { file, size, scale } of ICONS) {
  const svg = svgMarkup(MARK, { color: "#f4f4f5", background: "#050507", size, scale });
  await sharp(Buffer.from(svg)).png().toFile(`public/${file}`);
  console.log(`public/${file} (${size}px)`);
}

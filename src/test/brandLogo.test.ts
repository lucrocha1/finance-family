// @vitest-environment node
import sharp from "sharp";
import { MARK, WORDMARK, svgMarkup, type LogoDef } from "@/components/brand/flowPaths";

const ORIGINAL = "docs/design/flow-logo-original.png";
const mask = async (img: sharp.Sharp, w: number, h: number) => {
  const buf = await img.resize(w, h, { fit: "fill" }).greyscale().raw().toBuffer();
  return Array.from(buf, (v) => v > 128);
};
const iou = (a: boolean[], b: boolean[]) => {
  let inter = 0, union = 0;
  a.forEach((v, i) => { if (v && b[i]) inter++; if (v || b[i]) union++; });
  return inter / union;
};
const similarity = async (def: LogoDef, width: number) => {
  const original = await mask(sharp(ORIGINAL).extract({ left: 334, top: 512, width, height: 200 }), width, 200);
  const drawn = await mask(
    sharp(Buffer.from(svgMarkup(def, { color: "#fff", background: "#000", size: 0, raw: true }))), width, 200);
  return iou(original, drawn);
};

describe("logo do Flow", () => {
  it("o wordmark bate com o original", async () => { expect(await similarity(WORDMARK, 587)).toBeGreaterThan(0.85); });
  it("o F bate com o original", async () => { expect(await similarity(MARK, 150)).toBeGreaterThan(0.85); });
  it.each([["favicon.png", 48], ["apple-touch-icon.png", 180], ["pwa-192.png", 192], ["pwa-512.png", 512], ["pwa-512-maskable.png", 512]])(
    "%s tem %ipx", async (file, px) => {
      const { width, height } = await sharp(`public/${file}`).metadata();
      expect([width, height]).toEqual([px, px]);
    });
});

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import { readFileSync } from "node:fs";
import { VitePWA } from "vite-plugin-pwa";

// O leitor de PDF não pode usar WebAssembly (a proteção de scripts do vercel.json não deixa compilar): estes dois
// scripts leem no lugar dele as imagens JPEG 2000, JBIG2 e de fax, comuns em documento escaneado.
const leitoresDeImagemDoPdf = () => ({
  name: "leitores-de-imagem-do-pdf",
  apply: "build" as const,
  generateBundle(this: { emitFile: (f: { type: "asset"; fileName: string; source: Uint8Array }) => string }) {
    for (const nome of ["openjpeg_nowasm_fallback.js", "jbig2_nowasm_fallback.js"]) {
      this.emitFile({ type: "asset", fileName: `pdfjs/${nome}`, source: readFileSync(path.resolve(__dirname, "node_modules/pdfjs-dist/wasm", nome)) });
    }
  },
});

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    tailwindcss(),
    leitoresDeImagemDoPdf(),
    VitePWA({
      registerType: "autoUpdate",
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      includeAssets: ["favicon.png", "apple-touch-icon.png", "robots.txt"],
      injectManifest: {
        globPatterns: ["**/*.{js,css,html,ico,png,svg,webmanifest}"],
        // O leitor de PDF é pesado e só vem quando um PDF abre.
        globIgnores: ["pdfjs/**", "assets/LeitorDePdf-*", "assets/pdf.worker*"],
      },
      manifest: {
        name: "Flow",
        short_name: "Flow",
        description: "Sistema pessoal: tarefas, notas, finanças e hábitos",
        lang: "pt-BR",
        theme_color: "#050507",
        background_color: "#050507",
        display: "standalone",
        start_url: "/",
        scope: "/",
        orientation: "portrait",
        icons: [
          { src: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
          { src: "/pwa-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/pwa-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/pwa-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      devOptions: { enabled: false },
    }),
  ].filter(Boolean),
  worker: { format: "es" },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime"],
  },
}));

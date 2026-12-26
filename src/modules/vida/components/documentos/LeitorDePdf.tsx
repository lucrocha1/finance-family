import { useEffect, useRef, useState } from "react";
import { PDFWorker, getDocument, type PDFDocumentProxy } from "pdfjs-dist/legacy/build/pdf.mjs";
import Trabalhador from "pdfjs-dist/legacy/build/pdf.worker.mjs?worker";

import { cn } from "@/lib/utils";
import type { Bytes } from "../../lib/cofre";
import { RecadoDoLeitor } from "./RecadoDoLeitor";

// O leitor de PDF do Flow, carregado só quando um PDF abre e fora do pacote do app instalado. Usa a compilação
// `legacy`, para iPhones mais antigos, e nada de WebAssembly: a proteção do site (vercel.json) não o deixa compilar.
// Sem ele, as imagens em JPEG 2000 e JBIG2 são lidas por dois scripts que o vite.config.ts põe em /pdfjs/.
const LEITORES_DE_IMAGEM = import.meta.env.DEV ? "/node_modules/pdfjs-dist/wasm/" : "/pdfjs/";
/** O iPhone não desenha uma tela com mais de 16,7 milhões de pontos. */
const PONTOS_MAXIMOS = 16_000_000;
const LARGURA_CONFORTAVEL = 900;
const NAO_MOSTROU = "Não deu para mostrar este PDF.";

type Medida = { largura: number; altura: number };

const Pagina = ({ pdf, numero, largura, padrao }: { pdf: PDFDocumentProxy; numero: number; largura: number; padrao: Medida }) => {
  const caixa = useRef<HTMLDivElement>(null);
  const tela = useRef<HTMLCanvasElement>(null);
  const [perto, setPerto] = useState(false);
  const [medida, setMedida] = useState(padrao);
  const [desenho, setDesenho] = useState<"indo" | "pronto" | "falhou">("indo");

  // Uma tela de folga para cada lado, contada na área que rola.
  useEffect(() => {
    const alvo = caixa.current;
    if (!alvo) return;
    const o = new IntersectionObserver((e) => setPerto(e[e.length - 1].isIntersecting), {
      root: alvo.closest("[data-rolagem]"),
      rootMargin: "100% 0px",
    });
    o.observe(alvo);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    const canvas = tela.current;
    if (!perto || !canvas || largura === 0) return;
    let vivo = true;
    let soltar = () => {};
    const desenhar = async () => {
      const pagina = await pdf.getPage(numero);
      if (!vivo) return;
      const inteira = pagina.getViewport({ scale: 1 });
      setMedida({ largura: inteira.width, altura: inteira.height });
      const escala = Math.min(
        (largura * Math.min(2, window.devicePixelRatio || 1)) / inteira.width,
        Math.sqrt(PONTOS_MAXIMOS / (inteira.width * inteira.height)),
      );
      const viewport = pagina.getViewport({ scale: escala });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const tarefa = pagina.render({ canvas, viewport });
      soltar = () => {
        tarefa.cancel();
        pagina.cleanup();
      };
      await tarefa.promise;
    };
    setDesenho("indo");
    desenhar().then(
      () => vivo && setDesenho("pronto"),
      () => vivo && setDesenho("falhou"),
    );
    return () => {
      vivo = false;
      soltar();
      // Longe da vista, a memória do desenho volta: no iPhone ela é pouca.
      canvas.width = 0;
      canvas.height = 0;
    };
  }, [pdf, numero, largura, perto]);

  return (
    <div
      ref={caixa}
      className="relative mx-auto bg-white/8"
      style={{ width: `${largura}px`, aspectRatio: `${medida.largura} / ${medida.altura}` }}
    >
      <canvas ref={tela} role="img" aria-label={`Página ${numero} de ${pdf.numPages}`} className={cn("block h-full w-full", desenho !== "pronto" && "opacity-0")} />
      {/* Uma página escaneada pode levar segundos: até lá ela seria só um papel em branco. */}
      {perto && desenho !== "pronto" && (
        <div className="absolute inset-0">
          <RecadoDoLeitor>{desenho === "indo" ? "Abrindo…" : "Não deu para mostrar esta página."}</RecadoDoLeitor>
        </div>
      )}
    </div>
  );
};

/** Mostra as páginas em rolagem e desenha só as que estão perto da vista. Quem usa põe a área que rola. */
const LeitorDePdf = ({ bytes, grande }: { bytes: Bytes; grande: boolean }) => {
  const caixa = useRef<HTMLDivElement>(null);
  const [cabe, setCabe] = useState(0);
  const [aberto, setAberto] = useState<{ pdf: PDFDocumentProxy; padrao: Medida } | null>(null);
  const [problema, setProblema] = useState<string | null>(null);

  useEffect(() => {
    if (!caixa.current) return;
    const o = new ResizeObserver(([e]) => setCabe(Math.min(LARGURA_CONFORTAVEL, Math.floor(e.contentRect.width))));
    o.observe(caixa.current);
    return () => o.disconnect();
  }, []);

  useEffect(() => {
    let vivo = true;
    const trabalhador = new Trabalhador();
    // Sem internet ele não chega, e o pedido abaixo esperaria para sempre.
    trabalhador.addEventListener("error", () => vivo && setProblema(NAO_MOSTROU));
    const worker = PDFWorker.create({ port: trabalhador });
    // Uma cópia: o leitor leva os bytes embora, e baixar depois sairia vazio.
    const pedido = getDocument({ data: bytes.slice(), worker, useWasm: false, wasmUrl: LEITORES_DE_IMAGEM });
    pedido.promise
      .then(async (pdf) => {
        const { width, height } = (await pdf.getPage(1)).getViewport({ scale: 1 });
        if (vivo) setAberto({ pdf, padrao: { largura: width, altura: height } });
      })
      .catch((e: Error) => {
        if (vivo) setProblema(e.name === "PasswordException" ? "Este PDF tem senha. Baixe para abrir." : NAO_MOSTROU);
      });
    return () => {
      vivo = false;
      const parar = () => {
        worker.destroy();
        trabalhador.terminate();
      };
      // Fechar direito solta também as fontes do PDF; se ele estiver preso numa página pesada, para à força.
      const aForca = window.setTimeout(parar, 2_000);
      void pedido
        .destroy()
        .catch(() => {})
        .then(() => {
          window.clearTimeout(aForca);
          parar();
        });
    };
  }, [bytes]);

  const largura = cabe * (grande ? 2 : 1);
  return (
    <div ref={caixa} className="w-full">
      {problema ? (
        <RecadoDoLeitor>{problema}</RecadoDoLeitor>
      ) : !aberto ? (
        <RecadoDoLeitor>Abrindo…</RecadoDoLeitor>
      ) : (
        <div className="space-y-3 py-3">
          {Array.from({ length: aberto.pdf.numPages }, (_, i) => (
            <Pagina key={i} pdf={aberto.pdf} numero={i + 1} largura={largura} padrao={aberto.padrao} />
          ))}
        </div>
      )}
    </div>
  );
};

export default LeitorDePdf;

import { useEffect, useLayoutEffect, type RefObject } from "react";

// Com a altura solta para medir, o campo encolhe por um instante: a tela fica mais curta, o navegador corta a
// rolagem e a página pula. Quem estava rolado em volta dele (seja quem for: a tela ou a janela) volta ao lugar.
function ajustarAltura(el: HTMLTextAreaElement) {
  const rolados: [Element, number][] = [];
  for (let pai = el.parentElement; pai; pai = pai.parentElement) {
    if (pai.scrollTop > 0) rolados.push([pai, pai.scrollTop]);
  }
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
  for (const [pai, topo] of rolados) {
    if (pai.scrollTop !== topo) pai.scrollTop = topo;
  }
}

// A caixa cresce com o texto (quebra em mais linhas, sem barra de rolagem). Como a altura é fixada à mão, ela
// é medida de novo ao escrever e sempre que as linhas podem quebrar em outro lugar: a largura mudou (a janela,
// o menu recolhido, a barra de rolagem) ou a fonte chegou depois do texto. Sem isso, a última linha some.
export function useAlturaDoTexto(campo: RefObject<HTMLTextAreaElement>, valor: string) {
  useLayoutEffect(() => {
    if (campo.current) ajustarAltura(campo.current);
  }, [campo, valor]);

  useEffect(() => {
    const el = campo.current;
    if (!el) return;
    const ajustar = () => ajustarAltura(el);
    window.addEventListener("resize", ajustar);
    // O jsdom não tem as fontes nem o ResizeObserver.
    document.fonts?.addEventListener("loadingdone", ajustar);
    void document.fonts?.ready.then(ajustar); // o Safari não avisa pelo evento
    let largura = el.clientWidth;
    let quadro = 0;
    const observador =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            // Só a largura interessa: a altura muda por causa do próprio ajuste.
            if (el.clientWidth === largura) return;
            largura = el.clientWidth;
            // No quadro seguinte: mudar o tamanho dentro do aviso faz o navegador acusar um laço.
            cancelAnimationFrame(quadro);
            quadro = requestAnimationFrame(ajustar);
          });
    observador?.observe(el);
    return () => {
      window.removeEventListener("resize", ajustar);
      document.fonts?.removeEventListener("loadingdone", ajustar);
      observador?.disconnect();
      cancelAnimationFrame(quadro);
    };
  }, [campo]);
}

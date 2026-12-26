import "@testing-library/jest-dom";

// Testes com `@vitest-environment node` (leem arquivos, geram imagens) não têm window.
if (typeof window !== "undefined") {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => {},
    }),
  });
}

// O jsdom não cria endereços `blob:`. Quem confere se foram soltos põe os seus.
URL.createObjectURL ??= () => "blob:teste";
URL.revokeObjectURL ??= () => {};

// No Node o BroadcastChannel atravessa threads: com os testes em paralelo, trancar o cofre num arquivo trancava o de
// outro. Cada arquivo fica com o seu canal, como cada navegador tem o dele.
if (typeof BroadcastChannel !== "undefined") {
  const deste = crypto.randomUUID();
  const Canal = BroadcastChannel;
  globalThis.BroadcastChannel = class extends Canal {
    constructor(nome: string) {
      super(`${nome}:${deste}`);
    }
  };
}

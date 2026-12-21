import type { SuggestionKeyDownProps, SuggestionOptions, SuggestionProps } from "@tiptap/suggestion";

// A ponte entre uma sugestão do TipTap (o `/` dos blocos, o `[[` dos links) e a lista em React. A sugestão
// avisa quando abre, muda e fecha; a lista lê o estado daqui e responde às teclas enquanto está aberta.

export type EstadoDaSugestao<I> = {
  itens: I[];
  consulta: string;
  escolher: (item: I) => void;
  /** Onde a lista é desenhada: posicionado pela sugestão, junto do texto digitado. */
  elemento: HTMLElement;
};

export class PonteDaSugestao<I> {
  private estado: EstadoDaSugestao<I> | null = null;
  private readonly ouvintes = new Set<() => void>();
  /** A lista aberta responde às setas e ao Enter; sem lista, as teclas seguem para o editor. */
  tecla: ((evento: KeyboardEvent) => boolean) | null = null;

  inscrever = (ouvinte: () => void) => {
    this.ouvintes.add(ouvinte);
    return () => {
      this.ouvintes.delete(ouvinte);
    };
  };

  ler = () => this.estado;

  private mudar(estado: EstadoDaSugestao<I> | null) {
    this.estado = estado;
    this.ouvintes.forEach((ouvinte) => ouvinte());
  }

  render: NonNullable<SuggestionOptions<I, I>["render"]> = () => {
    let elemento: HTMLElement | null = null;
    let desmontar: (() => void) | null = null;
    const mostrar = (p: SuggestionProps<I, I>) => {
      if (elemento) this.mudar({ itens: p.items, consulta: p.query, escolher: (item) => p.command(item), elemento });
    };
    return {
      onStart: (p) => {
        elemento = document.createElement("div");
        elemento.className = "z-50";
        desmontar = p.mount(elemento);
        mostrar(p);
      },
      onUpdate: mostrar,
      onExit: () => {
        desmontar?.();
        desmontar = null;
        elemento = null;
        this.mudar(null);
      },
      onKeyDown: ({ event }: SuggestionKeyDownProps) => this.tecla?.(event) ?? false,
    };
  };
}

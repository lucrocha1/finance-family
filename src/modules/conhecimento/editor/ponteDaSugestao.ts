import type { Transaction } from "@tiptap/pm/state";
import type { SuggestionKeyDownProps, SuggestionOptions, SuggestionProps } from "@tiptap/suggestion";

// A ponte entre uma sugestão do TipTap (o `/` dos blocos, o `[[` dos links) e a lista em React. A sugestão
// avisa quando abre, muda e fecha; a lista lê o estado daqui e responde às teclas enquanto está aberta.

export type EstadoDaSugestao<I> = {
  itens: I[];
  consulta: string;
  escolher: (item: I) => void;
  /** Onde a lista é desenhada: posicionado pela sugestão, junto do texto digitado. */
  elemento: HTMLElement;
  /**
   * A pessoa está usando a lista: acabou de digitar o gatilho (`/`, `[[`) ou andou nela com as setas. Só
   * então a lista nasce com o primeiro item escolhido e toma o Enter e o Tab. A lista que voltou porque o
   * cursor chegou depois de um `[[` antigo fica sem escolha: Enter e Tab seguem para o texto.
   */
  engajada: boolean;
};

export class PonteDaSugestao<I> {
  private estado: EstadoDaSugestao<I> | null = null;
  private readonly ouvintes = new Set<() => void>();
  private aberta = false;
  private digitouOGatilho = false;
  private decisao = false;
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

  /**
   * O `shouldShow` da sugestão (`permitido`: a consulta passa nas regras dela). Fechada, ela só abre quando
   * a pessoa muda o texto (digitar, colar), nunca só porque o cursor andou até depois de um gatilho antigo;
   * e lembra se abriu no gatilho recém-digitado (consulta vazia). As transações acrescentadas por outras
   * extensões seguem a decisão da transação de origem.
   */
  podeMostrar = (consulta: string, tr: Transaction, permitido = true): boolean => {
    if (tr.getMeta("appendedTransaction")) return this.decisao && permitido;
    if (!permitido) this.decisao = false;
    else if (this.aberta) this.decisao = true;
    else if (!tr.docChanged) this.decisao = false;
    else {
      this.digitouOGatilho = consulta === "";
      this.decisao = true;
    }
    return this.decisao;
  };

  /** A pessoa andou na lista (setas): daqui em diante ela toma o Enter e o Tab. */
  engajar = () => {
    if (this.estado && !this.estado.engajada) this.mudar({ ...this.estado, engajada: true });
  };

  render: NonNullable<SuggestionOptions<I, I>["render"]> = () => {
    let elemento: HTMLElement | null = null;
    let desmontar: (() => void) | null = null;
    const mostrar = (p: SuggestionProps<I, I>) => {
      if (!elemento) return;
      // Enquanto busca, a lista de antes fica (sem piscar nem perder a escolha).
      if (p.loading && this.estado) return;
      this.mudar({
        itens: p.items,
        consulta: p.query,
        escolher: (item) => p.command(item),
        elemento,
        engajada: this.estado?.engajada ?? this.digitouOGatilho,
      });
    };
    return {
      onStart: (p) => {
        this.aberta = true;
        elemento = document.createElement("div");
        elemento.className = "z-50";
        desmontar = p.mount(elemento);
        mostrar(p);
      },
      onUpdate: mostrar,
      onExit: () => {
        this.aberta = false;
        desmontar?.();
        desmontar = null;
        elemento = null;
        this.mudar(null);
      },
      onKeyDown: ({ event }: SuggestionKeyDownProps) => this.tecla?.(event) ?? false,
    };
  };
}

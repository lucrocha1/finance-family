import type { contadorDosLivros } from "../lib/livros";

type Props = {
  contagem: ReturnType<typeof contadorDosLivros>;
  ano: number;
};

// Os cinco números do topo de Livros. Contam a estante inteira: busca e assunto não mexem neles.
export const ContadorDeLivros = ({ contagem, ano }: Props) => {
  const numeros: [string, number][] = [
    [`Lidos em ${ano}`, contagem.lidosNoAno],
    ["Lendo agora", contagem.lendo],
    ["Quero ler", contagem.queroLer],
    [`Páginas lidas em ${ano}`, contagem.paginasNoAno],
    ["Frases guardadas", contagem.frases],
  ];
  return (
    <div role="group" aria-label="Resumo" className="glass flex flex-wrap rounded-xl px-1.5 py-1">
      {numeros.map(([rotulo, valor]) => (
        <p key={rotulo} className="flex min-w-32 flex-col gap-1 px-4 py-3">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-faint">{rotulo}</span>
          <span className="tabular-nums text-xl font-medium text-foreground">{valor.toLocaleString("pt-BR")}</span>
        </p>
      ))}
    </div>
  );
};

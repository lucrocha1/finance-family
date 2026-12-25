import { cn } from "@/lib/utils";
import { ErroDoCampo } from "./ErroDoCampo";
import { CAMPO } from "./estilos";
import { useEdicaoNoLugar } from "./useEdicaoNoLugar";

type Props = {
  /** No feminino plural ("Páginas"): entra na mensagem de erro. */
  rotulo: string;
  valor: number | null;
  min: number;
  max: number;
  onGravar(valor: number | null): Promise<boolean>;
};

/** Um número inteiro, com ou sem o ponto dos milhares. */
const INTEIRO = /^(\d+|\d{1,3}(\.\d{3})+)$/;

export function CampoNumero({ rotulo, valor, min, max, onGravar }: Props) {
  const { campo, erro, idDoErro } = useEdicaoNoLugar<number>({
    valor,
    ler: (el) => {
      const texto = el.value.trim();
      if (texto === "") return { valor: null };
      const n = INTEIRO.test(texto) ? Number(texto.replace(/\./g, "")) : NaN;
      if (n >= min && n <= max) return { valor: n };
      return { erro: `As ${rotulo.toLowerCase()} vão de ${min.toLocaleString("pt-BR")} a ${max.toLocaleString("pt-BR")}.` };
    },
    onGravar,
  });
  return (
    <>
      <input type="text" inputMode="numeric" aria-label={rotulo} placeholder="Vazio" {...campo} className={cn(CAMPO, "w-24", campo.value && "tabular-nums")} />
      <ErroDoCampo id={idDoErro} erro={erro} />
    </>
  );
}

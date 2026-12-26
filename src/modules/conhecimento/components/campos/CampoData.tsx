import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { ErroDoCampo } from "./ErroDoCampo";
import { CAMPO } from "./estilos";
import { useEdicaoNoLugar, type OutroCampo } from "./useEdicaoNoLugar";

type Props = {
  rotulo: string;
  /** "AAAA-MM-DD", como no banco. */
  valor: string | null;
  max?: string;
  className?: string;
  /** Por que a data não vale, ou nulo. */
  validar(dia: string): string | null;
  onGravar(valor: string | null): Promise<boolean>;
  /** A outra data que `validar` lê. */
  outro?: OutroCampo;
};

// Digitar o ano passa por 0002, 0020 e 0202, que o navegador já entrega como datas inteiras.
const ANO_PELA_METADE = /^0/;

export function CampoData({ rotulo, valor, max, className, validar, onGravar, outro }: Props) {
  const { campo, erro, idDoErro } = useEdicaoNoLugar<string>({
    valor,
    ler: (el) => {
      if (el.validity.badInput || ANO_PELA_METADE.test(el.value)) return { erro: "Complete a data." };
      if (el.value === "") return { valor: null };
      const motivo = validar(el.value);
      return motivo ? { erro: motivo } : { valor: el.value };
    },
    onGravar,
    outro,
  });
  return (
    <>
      <Input
        type="date"
        aria-label={rotulo}
        max={max}
        {...campo}
        className={cn(CAMPO, "w-auto border-0 py-0 tabular-nums focus-visible:ring-offset-0 md:text-[13px]", !campo.value && "text-faint", className)}
      />
      <ErroDoCampo id={idDoErro} erro={erro} />
    </>
  );
}

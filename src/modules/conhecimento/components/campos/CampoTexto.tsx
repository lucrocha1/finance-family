import { cn } from "@/lib/utils";
import { CAMPO } from "./estilos";
import { useEdicaoNoLugar } from "./useEdicaoNoLugar";

type Props = {
  rotulo: string;
  valor: string | null;
  max: number;
  placeholder?: string;
  className?: string;
  onGravar(valor: string | null): Promise<boolean>;
};

export function CampoTexto({ rotulo, valor, max, placeholder = "Vazio", className, onGravar }: Props) {
  const { campo } = useEdicaoNoLugar({ valor, ler: (el) => ({ valor: el.value.trim() || null }), onGravar });
  return <input type="text" aria-label={rotulo} maxLength={max} placeholder={placeholder} {...campo} className={cn(CAMPO, "truncate", className)} />;
}

import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";

type Props = {
  rotulo: string;
  placeholder: string;
  valor: string;
  onMudar: (valor: string) => void;
};

// A busca em pílula do topo de uma tela.
export const CampoDeBusca = ({ rotulo, placeholder, valor, onMudar }: Props) => (
  <label className="relative inline-flex items-center">
    <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 size-4 text-muted-foreground" />
    <Input
      type="search"
      aria-label={rotulo}
      placeholder={placeholder}
      value={valor}
      onChange={(e) => onMudar(e.target.value)}
      className="h-10 w-56 rounded-full border-white/9 bg-white/4 pl-9 pr-4 text-sm"
    />
  </label>
);

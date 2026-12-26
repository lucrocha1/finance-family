import { Input } from "@/components/ui/input";
import { SEM_RASCUNHO, type Envios, type Rascunho } from "../../lib/rascunhoDaNota";
import { lerNota, notaComVirgula } from "../../lib/tela";

type Props = {
  nome: string;
  nota: number | null;
  // Os dois ficam com quem desenha a lista: girar o aparelho troca a tabela por cartões e remonta o campo.
  rascunho: Rascunho;
  envios: Envios;
  onRascunho(mudar: (r: Rascunho) => Rascunho): void;
  onLancar(nota: number | null): Promise<boolean>;
};

// Grava ao sair do campo ou no Enter. O que não gravou (torto ou recusado) continua escrito.
export const CampoDaNota = ({ nome, nota, rascunho: { texto, problema }, envios, onRascunho, onLancar }: Props) => {
  const avisar = (aviso: string | null) => onRascunho((r) => ({ ...r, problema: aviso }));

  const confirmar = async () => {
    if (texto === null || texto === envios.aCaminho) return;
    const lido = lerNota(texto);
    if ("problema" in lido) return avisar(lido.problema);
    // Com um envio a caminho, a nota da tela ainda pode voltar atrás.
    if (lido.nota === nota && envios.aCaminho === null) return onRascunho(() => SEM_RASCUNHO);
    const meu = ++envios.ultimo;
    envios.aCaminho = texto;
    avisar(null);
    const salvou = await onLancar(lido.nota);
    // A falha de um envio que outro já substituiu não diz nada sobre o que está no campo.
    const eOUltimo = meu === envios.ultimo;
    if (eOUltimo) envios.aCaminho = null;
    if (salvou) onRascunho((r) => (r.texto === texto ? SEM_RASCUNHO : r));
    else if (eOUltimo) avisar("Não salvou.");
  };

  return (
    <div className="space-y-1">
      <Input
        aria-label={`Nota de ${nome}`}
        aria-invalid={!!problema}
        inputMode="decimal"
        placeholder="—"
        value={texto ?? (nota === null ? "" : notaComVirgula(nota))}
        onChange={(e) => onRascunho(() => ({ texto: e.target.value, problema: null }))}
        onBlur={() => void confirmar()}
        onKeyDown={(e) => e.key === "Enter" && void confirmar()}
        className="h-11 w-20 text-sm tabular-nums text-foreground"
      />
      {problema && <p className="text-xs text-destructive">{problema}</p>}
    </div>
  );
};

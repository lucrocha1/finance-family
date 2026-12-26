import { BookUser, File, FileText, IdCard, ScrollText, Shield, type LucideIcon } from "lucide-react";

import type { TipoDeDocumento } from "../../lib/documentos";

const ICONES: Record<TipoDeDocumento, LucideIcon> = {
  identidade: IdCard,
  cnh: IdCard,
  passaporte: BookUser,
  seguro: Shield,
  contrato: FileText,
  certidao: ScrollText,
  outro: File,
};

export const IconeDoTipo = ({ tipo }: { tipo: TipoDeDocumento }) => {
  const Icone = ICONES[tipo] ?? File;
  return (
    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-white/6">
      <Icone className="h-[18px] w-[18px]" />
    </span>
  );
};

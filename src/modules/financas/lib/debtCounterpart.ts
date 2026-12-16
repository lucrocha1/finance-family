// Contraparte de uma dívida. O formulário só oferece "Pessoa" e "Empresa";
// dívidas antigas de "Membro da família" (do tempo da família) seguem no
// banco com o nome gravado em counterpart_name.
export type EditableCounterpartType = "person" | "company";

export const counterpartLabel = (debt: {
  counterpart_type: string | null;
  counterpart_name: string | null;
}): string => {
  const name = debt.counterpart_name?.trim();
  if (debt.counterpart_type === "family_member") return name || "Membro";
  return name || "Sem nome";
};

export const editableCounterpartType = (type: string | null): EditableCounterpartType =>
  type === "company" ? "company" : "person";

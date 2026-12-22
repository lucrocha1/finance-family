/** O erro embaixo do valor, na largura da linha. */
export function ErroDoCampo({ id, erro }: { id: string; erro: string | null }) {
  if (!erro) return null;
  return (
    <p id={id} role="alert" className="w-full px-1.5 text-xs text-destructive">
      {erro}
    </p>
  );
}

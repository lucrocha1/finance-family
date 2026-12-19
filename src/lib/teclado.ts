// Enter que confirma o campo. O Enter que fecha uma composição (acento por tecla morta, teclado japonês…)
// chega com `isComposing` e não pode criar nem salvar com o texto pela metade.
export function enterQueConfirma(e: { key: string; nativeEvent: { isComposing?: boolean } }): boolean {
  return e.key === "Enter" && !e.nativeEvent.isComposing;
}

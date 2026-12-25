const SAO_PAULO = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

/** "AAAA-MM-DD" no fuso de São Paulo. Recebe um instante (com hora), não um dia solto. */
export function diaDeSaoPaulo(quando: Date | string = new Date()): string {
  return SAO_PAULO.format(new Date(quando));
}

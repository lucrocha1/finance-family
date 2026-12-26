import type { Bloco } from "./tipos";

// A conta do limite de faltas supõe aulas de até 2 horas: nenhum bloco passa disso (o banco também recusa).
export const BLOCO_MAXIMO = 120; // minutos

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const NOMES_DOS_DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

export function minutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

const hora = (total: number) => `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;

// Sem a divisão, uma noite inteira contaria uma falta em vez de duas. Bloco com problema volta como veio.
export function dividirBloco(b: Bloco): Bloco[] {
  if (problemaDoBloco(b)) return [b];
  const inicio = minutos(b.start);
  const duracao = minutos(b.end) - inicio;
  const partes = Math.ceil(duracao / BLOCO_MAXIMO);
  const corte = (i: number) => hora(inicio + Math.round((i * duracao) / partes));
  return Array.from({ length: partes }, (_, i) => ({ weekday: b.weekday, start: corte(i), end: corte(i + 1) }));
}

export function problemaDoBloco(b: Bloco): string | null {
  if (!HORA.test(b.start) || !HORA.test(b.end)) return "Preencha o começo e o fim da aula.";
  if (minutos(b.end) <= minutos(b.start)) return "O fim precisa ser depois do começo.";
  return null;
}

// Encostar (um acaba quando o outro começa) não é choque.
const batem = (a: Bloco, b: Bloco) =>
  a.weekday === b.weekday && minutos(a.start) < minutos(b.end) && minutos(b.start) < minutos(a.end);

// Cada par de matérias que bate aparece uma vez, pelo nome curto.
export function choques(materias: { short_name: string; slots: Bloco[] }[]): [string, string][] {
  return materias.flatMap((a, i) =>
    materias
      .slice(i + 1)
      .filter((b) => a.slots.some((x) => b.slots.some((y) => batem(x, y))))
      .map((b): [string, string] => [a.short_name, b.short_name]),
  );
}

export function horarioDoDia(blocos: Pick<Bloco, "start" | "end">[]): string {
  if (blocos.length === 0) return "";
  const comeco = blocos.map((b) => b.start).sort()[0];
  const fim = blocos.map((b) => b.end).sort()[blocos.length - 1];
  return `${comeco} às ${fim}`;
}

// Um dia só: "quarta, 19:30 às 23:00". Vários: "terça 19:30 · quinta 21:20" (dia com 2 blocos leva o fim).
export function textoDoHorario(slots: Bloco[]): string {
  if (slots.length === 0) return "sem horário";
  const dias = [...new Set(slots.map((b) => b.weekday))].sort((a, b) => a - b);
  const doDia = (dia: number) => slots.filter((b) => b.weekday === dia);
  if (dias.length === 1) return `${NOMES_DOS_DIAS[dias[0] - 1]}, ${horarioDoDia(doDia(dias[0]))}`;
  return dias
    .map((dia) => {
      const blocos = doDia(dia);
      return `${NOMES_DOS_DIAS[dia - 1]} ${blocos.length === 1 ? blocos[0].start : horarioDoDia(blocos)}`;
    })
    .join(" · ");
}

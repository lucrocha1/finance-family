import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { addDays, format, parseISO } from "date-fns";
import { describe, expect, it } from "vitest";

import { findNavItem } from "@/components/layout/navigation";
import { ANTECEDENCIAS, dataDoAviso, quandoVence, type Antecedencia } from "@/modules/vida/lib/documentos";
import {
  avisosDeDocumento,
  emSilencio,
  esperaOSilencio,
  type DocumentoParaAviso,
} from "../../supabase/functions/_shared/avisosDeDocumento.ts";
import { loteInteiro } from "../../supabase/functions/_shared/loteDeAvisos.ts";

const ID = "30000000-0000-4000-8000-000000000001";
const doc = (extra: Partial<DocumentoParaAviso> = {}): DocumentoParaAviso => ({
  id: ID, name: "CNH", expires_on: "2027-01-17", remind_before: ["30d", "60d"], place: null, ...extra,
});
const iso = (d: Date) => format(d, "yyyy-MM-dd");
/** O aviso daquele dia: título, severidade e o fim da chave. */
const no = (hoje: string, d = doc()) => avisosDeDocumento([d], hoje).map((a) => [a.title, a.severity, a.dedup_key.split(":").pop()]);

describe("que dia avisa, e com que palavras", () => {
  it("antes, no dia e depois", () => {
    expect(no("2026-11-17")).toEqual([]);
    expect(no("2026-11-18")).toEqual([["CNH vence em 60 dias", "info", "60d"]]);
    expect(no("2026-12-17")).toEqual([["CNH vence em 31 dias", "info", "60d"]]);
    expect(no("2026-12-18")).toEqual([["CNH vence em 30 dias", "warning", "30d"]]);
    expect(no("2027-01-16")).toEqual([["CNH vence amanhã", "warning", "30d"]]);
    expect(no("2027-01-17")).toEqual([["CNH vence hoje", "danger", "0d"]]);
    expect(no("2027-01-18")).toEqual([["CNH venceu ontem", "danger", "0d"]]);
    expect(no("2027-01-19")).toEqual([["CNH venceu há 2 dias", "danger", "0d"]]);
  });

  it("venceu há mais de 7 dias: quem cadastra um vencido já sabe", () => {
    expect(no("2027-01-24")).toEqual([["CNH venceu há 7 dias", "danger", "0d"]]);
    expect(no("2027-01-25")).toEqual([]);
  });

  it("a rotina não rodou no dia: avisa no seguinte, com a mesma chave", () => {
    const chave = (hoje: string) => avisosDeDocumento([doc()], hoje)[0].dedup_key;
    expect(chave("2026-12-18")).toBe(`documento:${ID}:2027-01-17:30d`);
    expect(chave("2026-12-20")).toBe(chave("2026-12-18"));
  });

  it("cadastrada a 23 dias de vencer: um aviso só, o da antecedência mais curta", () => {
    expect(no("2026-12-25")).toEqual([["CNH vence em 23 dias", "warning", "30d"]]);
  });

  it("renovada: a chave é outra, e os avisos recomeçam", () => {
    const antes = avisosDeDocumento([doc()], "2026-12-25")[0].dedup_key;
    const depois = avisosDeDocumento([doc({ expires_on: "2037-01-17" })], "2036-12-25")[0].dedup_key;
    expect(depois).not.toBe(antes);
    expect(no("2026-12-25", doc({ expires_on: "2037-01-17" }))).toEqual([]);
  });

  it("passaporte, 8 meses antes; sem antecedência, só no dia; sem vencimento, nunca", () => {
    const passaporte = doc({ name: "Passaporte", expires_on: "2027-08-26", remind_before: ["60d", "8m"] });
    expect(no("2026-12-25", passaporte)).toEqual([]);
    expect(no("2026-12-26", passaporte)).toEqual([["Passaporte vence em 8 meses", "info", "8m"]]);
    expect(no("2027-01-16", doc({ remind_before: [] }))).toEqual([]);
    expect(no("2027-01-17", doc({ remind_before: [] }))).toEqual([["CNH vence hoje", "danger", "0d"]]);
    expect(no("2027-01-17", doc({ expires_on: null }))).toEqual([]);
  });

  it("o texto diz a data e o lugar, e o toque abre o documento", () => {
    const [semLugar, comLugar] = avisosDeDocumento([doc(), doc({ place: "na carteira" })], "2026-12-25");
    expect(semLugar.body).toBe("Vencimento: 17/01/2027.");
    expect(comLugar.body).toBe("Vencimento: 17/01/2027. Original: na carteira.");
    expect(comLugar).toMatchObject({ kind: "document_expiry", link_to: `/vida/documentos?documento=${ID}` });
    expect(findNavItem(comLugar.link_to.split("?")[0])?.item.path).toBe("/vida/documentos");
  });
});

it("as mesmas palavras e os mesmos dias da tela, em um ano de vencimentos", () => {
  const todas: Antecedencia[] = ANTECEDENCIAS.map((a) => a.value);
  // De meados de 2027 a meados de 2028, com 29 de fevereiro no meio.
  const dias = Array.from({ length: 623 }, (_, i) => addDays(parseISO("2026-10-20"), i)).map((data) => ({ data, iso: iso(data) }));
  const erros: string[] = [];
  for (let v = 250; v < dias.length - 7; v++) {
    const expires_on = dias[v].iso;
    const comeca = new Map<string, string>(todas.map((a) => [dataDoAviso(expires_on, a), a]));
    comeca.set(expires_on, "0d");
    const documento = [doc({ expires_on, remind_before: todas })];
    let vale: string | undefined;
    for (const hoje of dias.slice(v - 250, v + 8)) {
      vale = comeca.get(hoje.iso) ?? vale;
      const [a] = avisosDeDocumento(documento, hoje.iso);
      const veio = a && `${a.title} ${a.dedup_key.split(":").pop()}`;
      const esperado = vale && `CNH v${quandoVence(expires_on, hoje.data).frase.slice(1)} ${vale}`;
      if (veio !== esperado) erros.push(`${expires_on} em ${hoje.iso}: ${veio} ≠ ${esperado}`);
    }
  }
  expect(erros.slice(0, 5)).toEqual([]);
}, 60_000);

describe("horário de silêncio", () => {
  const p = (quiet_start: number | null, quiet_end: number | null) => ({ quiet_start, quiet_end });
  it("atravessa a meia-noite, e sem horário não há silêncio", () => {
    expect([21, 22, 3, 6, 7].map((h) => emSilencio(p(22, 7), h))).toEqual([false, true, true, true, false]);
    expect([5, 6, 7, 8].map((h) => emSilencio(p(6, 8), h))).toEqual([false, true, true, false]);
    for (const nenhum of [p(null, null), p(22, null), p(8, 8)]) expect(emSilencio(nenhum, 8)).toBe(false);
  });

  it("espera a rodada das 7h, a não ser que o silêncio também a cubra", () => {
    expect([22, 3].map((h) => esperaOSilencio(p(22, 7), h))).toEqual([true, true]);
    expect([7, 12].map((h) => esperaOSilencio(p(22, 7), h))).toEqual([false, false]);
    expect([6, 7].map((h) => esperaOSilencio(p(6, 8), h))).toEqual([false, false]);
    expect(esperaOSilencio(p(null, null), 3)).toBe(false);
  });
});

it("um lote com avisos diferentes não deixa coluna obrigatória vazia: o banco recusaria todos", async () => {
  const documento = { user_id: "eu", ...avisosDeDocumento([doc()], "2026-12-18")[0] };
  const fatura = { user_id: "eu", kind: "card_due", severity: "warning" as const, title: "Fatura", metadata: { card_id: "c" }, dedup_key: "x" };
  // O cliente de verdade: numa lista, ele pede ao banco todas as colunas que aparecem em alguma linha, e o que
  // falta numa delas entra como nulo, não como o padrão da coluna.
  let pedido = { colunas: [] as string[], linhas: [] as Record<string, unknown>[] };
  const cliente = createClient("http://localhost", "x", {
    global: {
      fetch: async (url, init) => {
        const colunas = new URL(String(url)).searchParams.get("columns") ?? "";
        pedido = { colunas: colunas.split(",").map((c) => c.replace(/"/g, "")), linhas: JSON.parse(String(init?.body)) };
        return new Response("[]", { status: 201 });
      },
    },
  });
  await cliente.from("notifications").upsert(loteInteiro([documento, fatura]), { onConflict: "user_id,dedup_key", ignoreDuplicates: true });
  expect(pedido.colunas).toContain("metadata");
  expect(pedido.linhas.map((l) => l.metadata)).toEqual([{}, { card_id: "c" }]);
  expect(readFileSync("supabase/functions/generate-notifications/index.ts", "utf8")).toContain(".upsert(loteInteiro(items), {");
});

it("a rotina lê só o que fica à vista, e só do dono", () => {
  const rotina = readFileSync("supabase/functions/generate-notifications/index.ts", "utf8");
  const leituras = [...rotina.matchAll(/\.from\("documents"\)([^;]*);/g)].map((m) => m[1].replace(/\s+/g, ""));
  expect(leituras).toEqual(['.select("id,name,expires_on,remind_before,place").eq("user_id",userId)']);
  expect(rotina).toContain("prefs.cat_documentos && !esperaOSilencio(prefs, hour) ? checkDocuments(sb, uid) : []");
  expect(rotina).not.toMatch(/document_trash|vaults|logins/);
});

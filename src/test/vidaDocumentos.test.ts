import { addDays, format, parseISO } from "date-fns";
import { describe, expect, it } from "vitest";

import {
  ANTECEDENCIAS,
  SUGESTAO,
  TIPOS,
  dataBr,
  dataDoAviso,
  filtrar,
  montarDocumento,
  montarRenovacao,
  quandoVence,
  secoes,
  situacao,
  textoDosAvisos,
  type CamposDoDocumento,
  type DocumentoNaTela,
} from "@/modules/vida/lib/documentos";

// As regras da tela Documentos. Todo dado aqui é inventado.
const HOJE = parseISO("2026-12-26");
const daqui = (n: number) => format(addDays(HOJE, n), "yyyy-MM-dd");
let n = 0;
const doc = (extra: Partial<DocumentoNaTela> = {}): DocumentoNaTela => ({
  id: `d${++n}`, version: 1, tipo: "outro", nome: `Documento ${n}`, vencimento: null, avisos: [], onde: null, quantosArquivos: 0, conteudo: null, falhou: false, ...extra,
});
const campos = (extra: Partial<CamposDoDocumento> = {}): CamposDoDocumento => ({
  tipo: "cnh", nome: "CNH", vencimento: "2027-01-18", naoVence: false, avisos: ["60d", "30d"], onde: "Carteira", numero: "", emissao: "", notas: "", ...extra,
});
const problemas = (extra: Partial<CamposDoDocumento>) => {
  const r = montarDocumento(campos(extra), HOJE);
  return "problemas" in r ? r.problemas : {};
};

describe("em quanto tempo vence", () => {
  it.each([
    [-1, "ontem", "Venceu ontem"], [0, "hoje", "Vence hoje"], [1, "amanhã", "Vence amanhã"], [2, "em 2 dias", "Vence em 2 dias"],
    [23, "em 23 dias", "Vence em 23 dias"], [90, "em 90 dias", "Vence em 90 dias"], [-7, "há 7 dias", "Venceu há 7 dias"], [-90, "há 90 dias", "Venceu há 90 dias"],
  ])("%i dias", (dias, curto, frase) => {
    expect(quandoVence(daqui(dias), HOJE)).toEqual({ curto, frase });
  });

  it("depois de 90 dias fala em meses, nunca menos que três", () => {
    expect(quandoVence(daqui(91), HOJE).curto).toBe("em 3 meses");
    // 91 e 92 dias que não completam três meses.
    expect(quandoVence("2027-10-30", parseISO("2027-07-31")).curto).toBe("em 3 meses");
    expect(quandoVence("2027-08-31", parseISO("2027-12-01")).curto).toBe("há 3 meses");
    expect(quandoVence("2027-09-25", HOJE).curto).toBe("em 8 meses");
    expect(quandoVence("2027-09-26", HOJE).curto).toBe("em 9 meses");
  });

  it("até 24 meses em meses, depois em anos, arredondando para baixo", () => {
    expect(quandoVence("2028-12-26", HOJE).curto).toBe("em 24 meses");
    expect(quandoVence("2029-01-25", HOJE).curto).toBe("em 24 meses");
    expect(quandoVence("2029-01-26", HOJE).curto).toBe("em 2 anos");
    expect(quandoVence("2030-12-25", HOJE).curto).toBe("em 3 anos");
    expect(quandoVence("2030-12-26", HOJE).curto).toBe("em 4 anos");
    expect(quandoVence("2022-12-26", HOJE)).toEqual({ curto: "há 4 anos", frase: "Venceu há 4 anos" });
  });

  it("fim de mês e ano bissexto", () => {
    expect(quandoVence("2028-02-29", parseISO("2027-08-31")).curto).toBe("em 6 meses");
    expect(quandoVence("2032-02-29", parseISO("2028-02-29")).curto).toBe("em 4 anos");
    expect(quandoVence("2031-02-28", parseISO("2028-02-29")).curto).toBe("em 3 anos");
  });

  it("vale o dia do aparelho, a qualquer hora", () => {
    expect(quandoVence("2027-01-17", new Date(2027, 0, 17, 23, 59)).curto).toBe("hoje");
    expect(quandoVence("2027-01-17", new Date(2027, 0, 16, 0, 0)).curto).toBe("amanhã");
    expect(dataBr("2027-01-17")).toBe("17/01/2027");
  });
});

describe("a data de cada aviso", () => {
  it("conta dias, e os 8 meses pelo calendário", () => {
    expect(dataDoAviso("2027-01-18", "30d")).toBe("2026-12-19");
    expect(dataDoAviso("2027-01-18", "90d")).toBe("2026-10-20");
    expect(dataDoAviso("2027-10-31", "8m")).toBe("2027-02-28");
    expect(dataDoAviso("2028-10-31", "8m")).toBe("2028-02-29");
    expect(dataDoAviso("2027-06-15", "8m")).toBe("2026-10-15");
  });

  it("em palavras, da mais longa para a mais curta", () => {
    expect(textoDosAvisos(["60d", "8m"])).toBe("8 meses, 60 dias antes e no dia");
    expect(textoDosAvisos(["30d", "60d"])).toBe("60 dias, 30 dias antes e no dia");
    expect(textoDosAvisos(["30d"])).toBe("30 dias antes e no dia");
    expect(textoDosAvisos([])).toBe("Só no dia");
  });
});

describe("as seções da lista", () => {
  it("hoje ainda não venceu; 90 dias é em breve e 91 não", () => {
    const de = (dias: number) => situacao(doc({ vencimento: daqui(dias) }), HOJE);
    expect([-1, 0, 90, 91].map(de)).toEqual(["vencido", "breve", "breve", "emDia"]);
    expect(situacao(doc(), HOJE)).toBe("naoVence");
  });

  it("o passaporte entra em breve quando chega o primeiro aviso dele", () => {
    const passaporte = (vencimento: string) => situacao(doc({ vencimento, avisos: ["60d", "8m"] }), HOJE);
    expect(passaporte("2027-08-26")).toBe("breve");
    expect(passaporte("2027-08-27")).toBe("emDia");
  });

  it("cada seção na sua ordem", () => {
    const docs = [
      doc({ nome: "B", vencimento: daqui(-40) }), doc({ nome: "A", vencimento: daqui(-2) }),
      doc({ nome: "D", vencimento: daqui(50) }), doc({ nome: "C", vencimento: daqui(3) }),
      doc({ nome: "F", vencimento: daqui(900) }), doc({ nome: "E", vencimento: daqui(200) }),
      doc({ nome: "Óbito" }), doc({ nome: "nascimento" }), doc({ nome: "Zebra" }),
      doc({ nome: "C2", vencimento: daqui(3) }),
    ];
    expect(secoes(docs, HOJE).map((s) => [s.id, s.titulo, s.itens.map((d) => d.nome)])).toEqual([
      ["vencido", "Vencido", ["A", "B"]],
      ["breve", "Vence em breve", ["C", "C2", "D"]],
      ["emDia", "Em dia", ["E", "F"]],
      ["naoVence", "Não vence", ["nascimento", "Óbito", "Zebra"]],
    ]);
  });

  it("busca por nome, lugar e tipo, sem acento nem maiúscula; e só os que estão vencendo", () => {
    const docs = [
      doc({ nome: "Certidão de nascimento", tipo: "certidao", onde: "Pasta azul" }),
      doc({ nome: "Apólice", tipo: "seguro", vencimento: daqui(5) }),
      doc({ nome: "RG", tipo: "identidade", vencimento: daqui(-5) }),
      doc({ nome: "CNH", tipo: "cnh", vencimento: daqui(500) }),
    ];
    const nomes = (busca: string, so = false) => filtrar(docs, busca, so, HOJE).map((d) => d.nome);
    expect(nomes("certidao")).toEqual(["Certidão de nascimento"]);
    expect(nomes(" AZUL ")).toEqual(["Certidão de nascimento"]);
    expect(nomes("seguro")).toEqual(["Apólice"]);
    expect(nomes("")).toHaveLength(4);
    expect(nomes("", true)).toEqual(["Apólice", "RG"]);
    expect(nomes("rg", true)).toEqual(["RG"]);
  });
});

it("as sugestões de cada tipo", () => {
  expect(TIPOS.map((t) => t.label)).toEqual(["Identidade", "CNH", "Passaporte", "Seguro", "Contrato", "Certidão", "Outro"]);
  expect(ANTECEDENCIAS.map((a) => a.label)).toEqual(["30 dias", "60 dias", "90 dias", "8 meses"]);
  expect(SUGESTAO.passaporte).toEqual({ avisos: ["60d", "8m"], naoVence: false });
  expect(SUGESTAO.cnh).toEqual({ avisos: ["30d", "60d"], naoVence: false });
  expect(SUGESTAO.identidade).toEqual(SUGESTAO.cnh);
  expect(SUGESTAO.contrato).toEqual({ avisos: ["30d", "90d"], naoVence: false });
  expect(SUGESTAO.seguro).toEqual({ avisos: ["30d"], naoVence: false });
  expect(SUGESTAO.outro).toEqual(SUGESTAO.seguro);
  expect(SUGESTAO.certidao.naoVence).toBe(true);
});

describe("do formulário para o documento", () => {
  it("apara as pontas, ordena os avisos e troca vazio por nulo", () => {
    expect(montarDocumento(campos({ nome: " CNH ", onde: "  ", numero: " 123 ", notas: " fica " }), HOJE)).toEqual({
      dados: { tipo: "cnh", nome: "CNH", vencimento: "2027-01-18", avisos: ["30d", "60d"], onde: null, numero: "123", emissao: null, notas: " fica " },
    });
  });

  it("não vence: sem data e sem aviso, mesmo que tivessem ficado no formulário", () => {
    expect(montarDocumento(campos({ naoVence: true, vencimento: "20" }), HOJE)).toMatchObject({ dados: { vencimento: null, avisos: [] } });
  });

  it("aceita vencimento que já passou", () => {
    expect(montarDocumento(campos({ vencimento: "2020-01-01" }), HOJE)).toMatchObject({ dados: { vencimento: "2020-01-01" } });
  });

  it("diz o que falta", () => {
    expect(problemas({ nome: "  " })).toEqual({ nome: "Dê um nome ao documento." });
    expect(problemas({ vencimento: "" })).toEqual({ vencimento: "Diga a data, ou marque que não vence." });
    for (const vencimento of ["incompleta", "0027-01-18", "2027-02-30"]) expect(problemas({ vencimento }), vencimento).toEqual({ vencimento: "Complete a data." });
    expect(problemas({ emissao: "2026-12-27" })).toEqual({ emissao: "A emissão não pode ser depois de hoje." });
    expect(problemas({ emissao: "2026-12-26" })).toEqual({});
    expect(problemas({ emissao: "0202-12-26" })).toEqual({ emissao: "Complete a data." });
  });

  it("passou do tamanho: diz quanto cabe, sem cortar", () => {
    expect(problemas({ nome: "N".repeat(81), onde: "o".repeat(121), numero: "1".repeat(81), notas: "n".repeat(2001) })).toEqual({
      nome: "Cabem 80 caracteres, e aqui há 81.",
      onde: "Cabem 120 caracteres, e aqui há 121.",
      numero: "Cabem 80 caracteres, e aqui há 81.",
      notas: "Cabem 2.000 caracteres, e aqui há 2.001.",
    });
    expect(problemas({ nome: "N".repeat(80), onde: "o".repeat(120), numero: "1".repeat(80), notas: "n".repeat(2000) })).toEqual({});
  });
});

describe("já renovei", () => {
  const atual = doc({
    tipo: "cnh", nome: "CNH", vencimento: "2027-01-17", avisos: ["30d"], onde: "Carteira",
    conteudo: { numero: "111", emissao: "2017-01-17", notas: "nota", arquivos: [] },
  });

  it("só a data nova é obrigatória, e o resto continua como estava", () => {
    expect(montarRenovacao({ vencimento: "2037-01-17", emissao: "", numero: "111" }, atual, HOJE)).toEqual({
      dados: { tipo: "cnh", nome: "CNH", vencimento: "2037-01-17", avisos: ["30d"], onde: "Carteira", numero: "111", emissao: "2017-01-17", notas: "nota" },
    });
    expect(montarRenovacao({ vencimento: "2037-01-17", emissao: "2026-12-20", numero: " 222 " }, atual, HOJE)).toMatchObject({
      dados: { emissao: "2026-12-20", numero: "222" },
    });
  });

  it("a data nova vem depois da atual", () => {
    const erro = (vencimento: string) => {
      const r = montarRenovacao({ vencimento, emissao: "", numero: "" }, atual, HOJE);
      return "problemas" in r ? r.problemas.vencimento : null;
    };
    expect(erro("2027-01-17")).toBe("Precisa ser depois de 17/01/2027.");
    expect(erro("2020-01-17")).toBe("Precisa ser depois de 17/01/2027.");
    expect(erro("")).toBe("Diga a data nova.");
    expect(erro("0037-01-17")).toBe("Complete a data.");
    expect(erro("2027-01-18")).toBeNull();
  });
});

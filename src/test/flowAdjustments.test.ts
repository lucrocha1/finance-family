// @vitest-environment node
import { readFileSync } from "node:fs";

const read = (f: string) => readFileSync(f, "utf8");

describe("ajustes do Flow depois da revisão", () => {
  it("next-themes saiu das dependências", () => expect(read("package.json")).not.toContain("next-themes"));
  it("Ajustes não oferece mais troca de tema", () => expect(read("src/pages/Settings.tsx")).not.toMatch(/Light \(Em breve\)|<Label>Tema<\/Label>/));
  it("o menu lateral rola em tela baixa", () => expect(read("src/components/layout/AppLayout.tsx")).toMatch(/<nav className="[^"]*overflow-y-auto/));
  it("o número principal da Visão geral (Saldo atual) é Inter leve, como na referência", () => {
    const hero = read("src/modules/financas/components/visao-geral/CaixaPanel.tsx").match(/<p className=\{cn\("([^"]*)", totalBankBalance < 0/)?.[1] ?? "";
    expect(hero).toMatch(/font-light/);
    expect(hero).not.toMatch(/font-bold|tabular-nums/);
  });
  it.each(["src/modules/financas/components/cartoes/MiniCartao.tsx"])("%s pinta o cartão com a cor dele", (f) =>
    expect(read(f)).toMatch(/backgroundImage:\s*cardGradient\(/));
  it.each(["src/modules/financas/components/cartoes/CompraEditDialog.tsx", "src/modules/financas/components/transacoes/TransacoesTabela.tsx"])(
    "%s mostra Pendente em amarelo", (f) => {
      const lines = read(f).split("\n").filter((l) => /<span[^\n]*[>"]Pendente[<"]/.test(l) && !l.includes("SelectItem"));
      expect(lines.length).toBeGreaterThan(0);
      for (const l of lines) expect(l).toMatch(/text-warning/);
    });
  it("painéis de vidro criados no Flow usam o raio de painel (rounded-xl)", () => {
    for (const f of ["src/modules/financas/pages/Cards.tsx", "src/modules/financas/pages/Debts.tsx", "src/modules/financas/pages/DebtDetail.tsx", "src/modules/financas/pages/Investments.tsx", "src/modules/financas/pages/Transactions.tsx", "src/components/layout/AppLayout.tsx", "src/modules/financas/components/agenda/AgendaLinha.tsx", "src/modules/financas/components/agenda/AgendaPainel.tsx", "src/modules/financas/components/agenda/AgendaCalendario.tsx", "src/modules/financas/components/agenda/AgendaResumo.tsx", "src/modules/financas/components/orcamento/OrcamentoResumo.tsx", "src/modules/financas/components/orcamento/OrcamentoLista.tsx", "src/modules/financas/components/relatorios/RelatoriosResumo.tsx", "src/modules/financas/components/relatorios/SobrouPorMes.tsx", "src/modules/financas/components/relatorios/OQueMudou.tsx", "src/modules/financas/components/relatorios/ParaOndeFoi.tsx", "src/modules/financas/components/relatorios/MaioresGastos.tsx", "src/modules/financas/pages/Tools.tsx", "src/modules/financas/components/ferramentas/Painel.tsx", "src/modules/financas/components/ferramentas/FaixaTaxa.tsx"]) {
      expect(read(f), f).not.toMatch(/\bglass(?:-card)?\b[^"]*\brounded-lg\b/);
    }
  });
});

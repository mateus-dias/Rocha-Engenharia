import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import {
  readWorkbook,
  identifySheet,
  parseCSV,
  decimal,
  type SourceBook,
  type SourceCell,
} from "./workbook";
import { previewBudget, importBudget, allocateCents } from "./budget";
import { seed } from "../domain/seed";
import { sum } from "../domain/models";
import { parseBackup } from "../repositories/local";
const cells = (rows: (string | number | null)[][]): SourceCell[][] =>
  rows.map((r) => r.map((value) => ({ value })));
function simple(): SourceBook {
  const rows = cells([
    ["Objeto", "Obra de teste"],
    [
      "Código",
      "Descrição",
      "Unidade",
      "Quantidade",
      "Preço unitário",
      "Valor total",
    ],
    ["1", "Fundação", "m³", 2, 50, 100],
    ["2", "Estrutura", "kg", 3, 20, 60],
    ["", "SUBTOTAL", null, null, null, 160],
    ["", "BDI", null, null, 0.2, 32],
    ["", "TOTAL", null, null, null, 192],
  ]);
  return {
    name: "teste.xlsx",
    fingerprint: "fixture",
    warnings: [],
    bytes: 100,
    sheets: [
      {
        name: "Orçamento",
        rows,
        merges: [],
        ...identifySheet("Orçamento", rows),
      },
    ],
  };
}
const options = {
  name: "Obra importada",
  client: "Cliente teste",
  start: "2026-10-17",
  months: 2,
  createWork: true,
};
describe("Importação automática de orçamentos", () => {
  it("identifica cabeçalhos e preços por aliases", () => {
    const p = previewBudget(simple());
    expect(p.lines).toHaveLength(2);
    expect(p.total).toBe(19200);
    expect(p.bdi).toBe(0.2);
    expect(p.errors).toEqual([]);
  });
  it("distingue catálogo de preços de orçamento com quantidades", () => {
    expect(
      identifySheet(
        "Tabela",
        cells([
          ["Código", "Descrição", "Unidade", "Custo unit R$"],
          [1, "Cimento", "kg", 5],
        ]),
      ).role,
    ).toBe("Referência");
  });
  it("mantém centavos exatos no rateio e resolve empates", () => {
    expect(allocateCents(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(
      allocateCents(55740570, [2651.863752, 2233.580832]).reduce(
        (a, b) => a + b,
        0,
      ),
    ).toBe(55740570);
  });
  it("importa obra e serviços, sem fingir recebimento ou execução", () => {
    const s = seed(true),
      b = simple();
    const next = importBudget(s, b, previewBudget(b), options, s.users[0]);
    expect(next.works).toHaveLength(1);
    expect(next.services).toHaveLength(2);
    expect(next.works[0].amount).toBe(19200);
    expect(sum(next.services)).toBe(19200);
    expect(next.services.every((r) => r.progress === 0)).toBe(true);
    expect(next.entries).toHaveLength(0);
    expect(next.measurements).toHaveLength(0);
    expect(next.budgets[0].sourceSnapshot).toContain("fixture");
  });
  it("não duplica o mesmo arquivo e aba na obra", () => {
    const s = seed(true),
      b = simple(),
      p = previewBudget(b);
    const next = importBudget(s, b, p, options, s.users[0]);
    expect(() =>
      importBudget(
        next,
        b,
        p,
        { ...options, createWork: false, workId: next.works[0].id },
        next.users[0],
      ),
    ).toThrow("já foram importados");
  });
  it("não grava parcialmente quando a conferência falha", () => {
    const s = seed(true),
      b = simple(),
      p = previewBudget(b);
    p.errors.push("Erro");
    expect(() => importBudget(s, b, p, options, s.users[0])).toThrow();
    expect(s.services).toHaveLength(0);
    expect(s.works).toHaveLength(0);
  });
  it("recusa subtotal divergente", () => {
    const b = simple();
    b.sheets[0].rows[2][5].value = 1000;
    expect(previewBudget(b).errors.join(" ")).toContain("difere");
  });
  it("recusa quantidade inválida e descrição sem cálculo", () => {
    const b = simple();
    b.sheets[0].rows[2][3].value = null;
    b.sheets[0].rows[3][1] = {
      value: null,
      formula: "VLOOKUP(...)",
      unresolved: true,
    };
    expect(previewBudget(b).errors.length).toBeGreaterThan(1);
  });
  it("CSV reconhece vírgula decimal, aspas e quebra de linha", () => {
    const r = parseCSV(
      'Descrição;Quantidade;Valor total\r\n"Texto; com aspas ""duplas""\ne linha";2;"1.234,56"',
    );
    expect(r[1][0].value).toContain("duplas");
    expect(decimal(r[1][2].value)).toBe(1234.56);
  });
  it("bloqueia importação por perfil visualizador", () => {
    const s = seed(true),
      b = simple();
    expect(() =>
      importBudget(s, b, previewBudget(b), options, s.users[6]),
    ).toThrow("perfil");
  });
  it("o backup da importação é recuperável", () => {
    const s = seed(true),
      b = simple();
    const next = importBudget(s, b, previewBudget(b), options, s.users[0]);
    expect(parseBackup(JSON.stringify(next)).budgets).toHaveLength(1);
  });
  it.skipIf(!process.env.ROCHA_TEST_XLSX)(
    "lê a planilha real do cliente com 36 serviços e fecha R$ 669.500,00",
    async () => {
      const file = readFileSync(process.env.ROCHA_TEST_XLSX!);
      const buffer = file.buffer.slice(
        file.byteOffset,
        file.byteOffset + file.byteLength,
      ) as ArrayBuffer;
      const book = await readWorkbook(buffer, "cliente.xlsx"),
        p = previewBudget(book);
      expect(book.sheets).toHaveLength(5);
      expect(book.sheets.filter((s) => s.role === "Referência")).toHaveLength(
        2,
      );
      expect(p.errors).toEqual([]);
      expect(p.lines).toHaveLength(36);
      expect(p.sheet).toBe("ORÇAMENTO");
      expect(p.total).toBe(66950000);
      expect(p.subtotal).toBe(55740570);
      expect(p.bdi).toBe(0.2011);
      expect(p.lines[0].unitPrice).toBe("1325.931876");
      expect(p.lines.filter((l) => l.stage === "COBERTURA")).toHaveLength(18);
      expect(
        p.lines.find((l) => l.stage === "SERVIÇOS PRELIMINARES")?.plan,
      ).toEqual([1, 0]);
      const s = seed(true),
        next = importBudget(s, book, p, options, s.users[0]);
      expect(sum(next.services)).toBe(66950000);
      expect(sum(next.services, "baseAmount")).toBe(55740570);
      expect(parseBackup(JSON.stringify(next)).services).toHaveLength(36);
    },
    30000,
  );
});

describe("Integridade complementar da importação", () => {
  it("não infere custo real de uma planilha de licitação", () => {
    const s = seed(true),
      b = simple(),
      next = importBudget(s, b, previewBudget(b), options, s.users[0]);
    expect(next.works[0].budgetDefined).toBe(false);
  });
  it("evita duplicação de serviços por arquivos diferentes na mesma obra", () => {
    const s = seed(true),
      b = simple(),
      next = importBudget(s, b, previewBudget(b), options, s.users[0]);
    const changed = { ...b, fingerprint: "arquivo-modificado" };
    expect(() =>
      importBudget(
        next,
        changed,
        previewBudget(changed),
        { ...options, createWork: false, workId: next.works[0].id },
        next.users[0],
      ),
    ).toThrow("mesmo código");
  });
});

import { it, expect } from "vitest";
import ExcelJS from "exceljs";
import { readFileSync } from "node:fs";
import { readWorkbook } from "./workbook";
import { previewBudget, importBudget } from "./budget";
import { parseBackup } from "../repositories/backup";
import { validate } from "../domain/rules";
import { seed } from "../domain/seed";
it("ignora cauda de zeros e formatação, reconhece preço com BDI e cronograma de nomes genéricos", async () => {
  const w = new ExcelJS.Workbook(),
    s = w.addWorksheet("Sheet1");
  s.addRow([
    "Item",
    "Descrição",
    "Unidade",
    "Quantidade",
    "Preço Unitário (com BDI) (R$)",
    "Preço Total (R$)",
  ]);
  s.addRow(["1", "Fundação"]);
  s.addRow(["1.1", "Serviço teste", "m2", "4,50", 10, 45]);
  s.getCell("E1048576").value = 0;
  const p = w.addWorksheet("Planilha1");
  p.addRow(["CRONOGRAMA FÍSICO-FINANCEIRO"]);
  p.addRow(["ITEM", "DESCRIÇÃO", 1, 2]);
  p.addRow(["1", "Fundação", "-", 1]);
  const buf = await w.xlsx.writeBuffer();
  const bytes = new Uint8Array(buf as ArrayBuffer);
  const book = await readWorkbook(
    bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer,
    "teste.xlsx",
  );
  const preview = previewBudget(book);
  expect(book.sheets[0].rows).toHaveLength(3);
  expect(preview.errors).toEqual([]);
  expect(preview.total).toBe(4500);
  expect(preview.lines[0].plan).toEqual([0, 1]);
  const state = seed(),
    u = state.users.find((u) => u.role === "Administrador")!;
  const next = importBudget(
    state,
    book,
    preview,
    {
      name: "Teste",
      client: "Teste",
      start: "2026-12-01",
      months: 2,
      createWork: true,
    },
    u,
  );
  expect(next.services.at(-1)?.start).toBe("2027-01-01");
  expect(() => validate("services", next.services.at(-1)!, next)).not.toThrow();
  expect(() => parseBackup(JSON.stringify(next))).not.toThrow();
  preview.lines[0].plan = [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0];
  const late = importBudget(
    state,
    book,
    preview,
    {
      name: "Etapa tardia",
      client: "Teste",
      start: "2026-12-10",
      months: 12,
      createWork: false,
      workId: state.works[0].id,
    },
    u,
  );
  expect(late.services.at(-1)?.start).toBe("2027-05-10");
  expect(() => parseBackup(JSON.stringify(late))).not.toThrow();
});
it.skipIf(!process.env.TEST_ITABERAI)(
  "valida arquivo original privado sem incorporá-lo ao repositório",
  async () => {
    const b = readFileSync(process.env.TEST_ITABERAI!);
    const book = await readWorkbook(
      b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
      "privado.xlsx",
    );
    const p = previewBudget(book);
    expect(p.errors).toEqual([]);
    expect(p.lines).toHaveLength(307);
    expect(p.total).toBe(248500000);
    expect(p.months).toBe(12);
    expect(p.lines.every((l) => l.plan.length === 12)).toBe(true);
    const s = seed(),
      u = s.users.find((u) => u.role === "Administrador")!;
    const next = importBudget(
      s,
      book,
      p,
      {
        name: "Teste privado",
        client: "Teste",
        start: "2026-12-01",
        months: 12,
        createWork: true,
      },
      u,
    );
    expect(() => parseBackup(JSON.stringify(next))).not.toThrow();
    expect(new TextEncoder().encode(JSON.stringify(next)).length).toBeLessThan(
      4_000_000,
    );
  },
  60000,
);

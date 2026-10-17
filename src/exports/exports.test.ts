import { describe, it, expect } from "vitest";
import { seed } from "../domain/seed";
import { saveRecord, duplicateRecord, deleteRecord } from "../domain/actions";
import { parseBackup } from "../repositories/local";
import { supplierOffers } from "../domain/suppliers";
import { buildReport } from "./model";
import { layoutReport } from "./layout";
import { csvText } from "./files";
describe("Novos módulos e documentos", () => {
  it("diário exige atividades e data e mantém as fotos em JSON", () => {
    const s = seed();
    expect(() =>
      saveRecord(
        s,
        "diaries",
        { id: "", name: "Diário", workId: "w1", date: "2026-10-17" },
        s.users[0],
      ),
    ).toThrow("atividades");
    const next = saveRecord(
      s,
      "diaries",
      {
        id: "",
        name: "Diário",
        workId: "w1",
        date: "2026-10-17",
        activities: "Execução",
        workforce: 3,
        photos: "[]",
      },
      s.users[0],
    );
    expect(next.diaries).toHaveLength(2);
  });
  it("recusa foto não confiável em backup ou gravação", () => {
    const s = seed();
    expect(() =>
      saveRecord(
        s,
        "diaries",
        {
          id: "",
          name: "X",
          workId: "w1",
          date: "2026-10-17",
          activities: "Teste",
          photos: '[{"data":"javascript:alert(1)","width":1,"height":1}]',
        },
        s.users[0],
      ),
    ).toThrow("fotos");
  });
  it("comparação considera frete e não compara unidades diferentes", () => {
    const s = seed(true);
    s.contacts = [
      { id: "a", name: "A", type: "Fornecedor" },
      { id: "b", name: "B", type: "Fornecedor" },
    ];
    s.quotations = [
      {
        id: "qa",
        name: "Cimento",
        supplierId: "a",
        unit: "saco",
        quantity: 10,
        unitPrice: 1000,
        freight: 5000,
        status: "Disponível",
      },
      {
        id: "qb",
        name: "Cimento",
        supplierId: "b",
        unit: "saco",
        quantity: 10,
        unitPrice: 1200,
        freight: 0,
        status: "Disponível",
      },
      {
        id: "qc",
        name: "Cimento",
        supplierId: "a",
        unit: "kg",
        quantity: 10,
        unitPrice: 100,
        freight: 0,
        status: "Disponível",
      },
    ];
    const list = supplierOffers(s);
    expect(list.find((o) => o.id === "qa")?.best).toBe(false);
    expect(list.find((o) => o.id === "qb")?.best).toBe(true);
    expect(list.find((o) => o.id === "qc")?.best).toBe(true);
  });
  it("cotações vencidas não vencem o comparativo", () => {
    const s = seed();
    s.quotations[0].validUntil = "2020-01-01";
    expect(
      supplierOffers(s).filter((o) => o.source === "Cotação"),
    ).toHaveLength(0);
    expect(
      supplierOffers(s, "", undefined, true).find((o) => o.source === "Cotação")
        ?.best,
    ).toBe(false);
  });
  it("exclusão de obra remove diário vinculado", () => {
    const s = seed();
    const next = deleteRecord(s, "works", s.works[0], s.users[0]);
    expect(next.diaries).toHaveLength(0);
  });
  it("backup antigo migra coleções sem descartar obras", () => {
    const s = seed();
    const legacy = { ...s } as Record<string, unknown>;
    delete legacy.budgets;
    delete legacy.diaries;
    delete legacy.quotations;
    delete legacy.revision;
    const next = parseBackup(JSON.stringify(legacy));
    expect(next.works).toHaveLength(4);
    expect(next.diaries).toEqual([]);
  });
  it("CSV escapa fórmulas e separadores", () => {
    const r = buildReport(seed(), "Resumo geral das obras");
    r.rows[0].name = '=1+1;"ataque"';
    const csv = csvText(r);
    expect(csv).toContain('"\'=1+1;""ataque"""');
    expect(csv).toContain("Rocha Engenharia");
  });
  it("paginação respeita A4 e não depende de viewport", () => {
    const r = buildReport(seed(), "Resumo geral das obras"),
      layout = layoutReport(r);
    expect(layout.width).toBeCloseTo(210, 0);
    expect(layout.height).toBeCloseTo(297, 0);
    expect(layout.pages).toHaveLength(1);
    const again = layoutReport(r);
    expect(again).toEqual(layout);
  });
  it("relatório extenso é paginado sem truncar a descrição", () => {
    const r = buildReport(seed(), "Serviços e etapas");
    r.rows = Array.from({ length: 100 }, (_, i) => ({
      ...r.rows[0],
      name: "Descrição longa ".repeat(15) + i,
    }));
    const layout = layoutReport(r);
    expect(layout.pages.length).toBeGreaterThan(1);
    expect(
      layout.pages.flatMap((p) => p.rows).filter((r) => r.kind === "data"),
    ).toHaveLength(100);
    for (const p of layout.pages)
      expect(p.rows.reduce((n, r) => n + r.height, 0)).toBeLessThanOrEqual(
        layout.height - 43 - 18 - layout.headerHeight + 0.001,
      );
  });
  it("documentos de diário levam campos e fotos disponíveis", () => {
    const s = seed(),
      r = buildReport(s, "Diário de obras");
    expect(r.rows.some((r) => r.field === "Atividades")).toBe(true);
    expect(r.columns).toHaveLength(2);
    expect(r.orientation).toBe("portrait");
  });
});

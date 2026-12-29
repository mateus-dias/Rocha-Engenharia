import { it, expect } from "vitest";
import { seed } from "./seed";
import { num } from "./models";
import { split, reprice } from "./reprice";
it("fecha o rateio em centavos mesmo com empate", () => {
  const parts = split(
    ["a", "b", "c"].map((id) => ({ id, name: id, amount: 100 })),
    100,
  );
  expect(parts.map((p) => p.amount)).toEqual([34, 33, 33]);
});
it("recusa alteração parcial de etapa com medição, revisão antiga ou sem acesso", () => {
  const db = seed(),
    w = db.works[0],
    u = db.users[0];
  const [a, b] = db.services.filter((s) => s.workId === w.id);
  db.measurements = [
    {
      id: "m",
      name: "01",
      workId: w.id,
      serviceId: b.id,
      status: "Aprovada",
      amount: 1,
    },
  ];
  const base = num(w, "amount"),
    items = [a, b].map((r) => ({
      id: r.id,
      before: num(r, "amount"),
      amount: num(r, "amount") + 100,
    }));
  const change = { workId: w.id, items, contract: base + 200, base };
  const copy = structuredClone(db);
  expect(() => reprice(db, change, u)).toThrow(/medição/);
  expect(db).toEqual(copy);
  db.measurements[0].status = "Rascunho";
  expect(() => reprice(db, change, u)).toThrow(/medição/);
  db.measurements = [];
  expect(() => reprice(db, { ...change, base: base - 1 }, u)).toThrow();
  expect(() =>
    reprice(db, change, {
      ...u,
      role: "Cliente",
      permissions: "",
      workIds: "outra",
    }),
  ).toThrow();
  const saved = reprice(db, change, u);
  expect(saved.works.find(x => x.id === w.id)?.amount).toBe(base + 200);
  expect(saved.history.length).toBe(db.history.length + 3);
});

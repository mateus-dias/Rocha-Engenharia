import { it, expect } from "vitest";
import { seed } from "../domain/seed";
import { queryRecords } from "./query";
it("busca além dos primeiros 120 registros e calcula total antes de paginar", () => {
  const s = seed(),
    u = s.users.find((u) => u.role === "Administrador")!;
  s.entries = Array.from({ length: 160 }, (_, i) => ({
    id: String(i),
    name: `Registro ${i}`,
    workId: s.works[0].id,
    amount: 100,
  }));
  expect(
    queryRecords(s, u, { kind: "entries", search: "Registro 159" }).records[0]
      .id,
  ).toBe("159");
  const r = queryRecords(s, u, { kind: "entries", offset: 100, limit: 50 });
  expect(r.count).toBe(160);
  expect(r.totals.amount).toBe(16000);
  expect(r.records.length).toBe(50);
  expect(r.hasMore).toBe(true);
});
it("não revela obras fora do perfil nem arquivos e contatos privados", () => {
  const s = seed(),
    u = { ...s.users[0], role: "Cliente", workIds: s.works[0].id };
  s.works[0].originalBase64 = "private";
  s.works[0].password = "private";
  s.works[0].email = "private";
  expect(
    queryRecords(s, u, { kind: "works", workId: s.works[1].id }).count,
  ).toBe(0);
  const r = queryRecords(s, u, { kind: "works" });
  expect(r.count).toBe(1);
  expect(JSON.stringify(r)).not.toContain("private");
  expect(queryRecords(s, u, { kind: "contacts" }).count).toBe(0);
});
it("rejeita consultas fora do esquema e limites abusivos", () => {
  const s = seed(),
    u = s.users[0];
  expect(() => queryRecords(s, u, { kind: "users" })).toThrow();
  expect(() => queryRecords(s, u, { kind: "works", limit: 100000 })).toThrow();
  expect(() =>
    queryRecords(s, u, { kind: "works", sql: "select *" }),
  ).toThrow();
});

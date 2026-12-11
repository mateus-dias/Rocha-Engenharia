import { it, expect } from "vitest";
import { seed } from "../domain/seed";
import { previewSchedule, applySchedule } from "./schedule";
import { readWorkbook } from "./workbook";
it("applies a separate monthly CSV by stage code while preserving amounts and execution", async () => {
  const state = seed();
  const user = state.users.find((u) => u.role === "Administrador")!;
  const work = state.works[0];
  state.services = [
    {
      id: "s1",
      workId: work.id,
      name: "Aço",
      stage: "Estrutura",
      code: "2.1",
      amount: 10000,
      quantity: 5,
      progress: 30,
      start: "2026-12-01",
      end: "2027-02-01",
    },
  ];
  const csv =
    "Cronograma físico financeiro;;;;\nCódigo;Descrição;Mês 1;Mês 2;Mês 3\n2;Estrutura;0;40;60";
  const book = await readWorkbook(
    new TextEncoder().encode(csv).buffer,
    "cronograma.csv",
  );
  const p = previewSchedule(state, book, work.id, "2026-12-01", 3);
  expect(p.changes).toHaveLength(1);
  const next = applySchedule(state, p.changes, work.id, book.name, user);
  expect(next.services[0]).toMatchObject({
    amount: 10000,
    quantity: 5,
    progress: 30,
    start: "2027-01-01",
    end: "2027-03-01",
  });
  expect(state.services[0].start).toBe("2026-12-01");
  expect(() => applySchedule(state, [], work.id, book.name, user)).toThrow(
    "Nenhum serviço",
  );
  expect(() => previewSchedule(state, book, work.id, "2026-12-01", 0)).toThrow(
    "Informe início",
  );
});

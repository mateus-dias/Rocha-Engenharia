import { it, expect } from "vitest";
import { seed } from "../domain/seed";
import { insights } from "./insights";
import { localAnswer } from "./engine";
it("avisa sobre atraso e vencimento usando dados gravados", () => {
  const s = seed();
  const u = s.users.find((u) => u.role === "Administrador")!;
  s.works[0].status = "Em andamento";
  s.works[0].end = "2000-01-01";
  s.entries = [
    {
      id: "test",
      name: "Conta vencida",
      workId: s.works[0].id,
      due: "2000-01-01",
      amount: 10000,
      settled: 2000,
      status: "Pendente",
    },
  ];
  const a = insights(s, u);
  expect(a.some((a) => a.id === `late:${s.works[0].id}`)).toBe(true);
  expect(a.find((a) => a.id === "due:test")?.text).toContain("80,00");
});
it("não revela avisos de obras não autorizadas", () => {
  const s = seed();
  s.works[1].status = "Em andamento";
  s.works[1].end = "2000-01-01";
  const u = { ...s.users[0], role: "Cliente", workIds: s.works[0].id };
  expect(insights(s, u).some((a) => a.id === `late:${s.works[1].id}`)).toBe(
    false,
  );
});
it("pergunta sobre obras cadastradas não propõe um cadastro", () => {
  const s = seed();
  expect(
    localAnswer("Quantas obras estão cadastradas?", s, s.users[0]).action,
  ).toBeUndefined();
});

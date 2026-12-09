import { it, expect } from "vitest";
import { seed } from "../domain/seed";
import { procurement, procurementText } from "./procurement";
it("calcula demanda futura, estoque e prazo sem tratar compra pendente como estoque", () => {
  const s = seed(),
    u = s.users.find((u) => u.role === "Administrador")!;
  s.services = [
    {
      id: "s",
      name: "Serviço teste",
      workId: s.works[0].id,
      start: "2026-12-10",
      end: "2026-12-20",
      quantity: 10,
      progress: 0,
      materialPlan: "Cimento | 100 | saco | 5 | 20",
    },
  ];
  s.purchases = [
    {
      id: "p",
      name: "Cimento",
      workId: s.works[0].id,
      serviceId: "s",
      quantity: 80,
      status: "Comprada",
      delivery: "2026-12-20",
    },
  ];
  const p = procurement(s, u, 15, "2026-12-09");
  expect(p.items[0].materials[0]).toMatchObject({
    demand: 100,
    toBuy: 80,
    orderBy: "2026-12-05",
  });
  expect(p.items[0].purchases).toHaveLength(1);
});
it("não inventa insumos nem acessa outras obras", () => {
  const s = seed(),
    u = { ...s.users[0], role: "Cliente", workIds: "inexistente" };
  expect(procurement(s, u, 10, "2026-12-09").items).toEqual([]);
  const admin = s.users.find((u) => u.role === "Administrador")!;
  s.services = [
    {
      id: "s",
      name: "Concretagem",
      workId: s.works[0].id,
      start: "2026-12-10",
      end: "2026-12-20",
      quantity: 10,
      progress: 0,
    },
  ];
  expect(procurementText(s, admin, 15, "2026-12-09")).toContain(
    "Composição de materiais não informada",
  );
});
it("aloca saldo compartilhado uma só vez e cruza prazo do almoxarifado", () => {
  const s = seed(),
    u = s.users.find((u) => u.role === "Administrador")!;
  s.stock = [
    {
      id: "stk",
      name: "Aço",
      workId: s.works[0].id,
      quantity: 200,
      reserved: 0,
      unit: "kg",
      leadDays: 6,
    },
  ];
  s.services = ["a", "b"].map((id) => ({
    id,
    name: id,
    workId: s.works[0].id,
    start: "2026-12-10",
    end: "2026-12-11",
    progress: 0,
    materialPlan: "Aço | 4200 | kg",
  }));
  const p = procurement(s, u, 20, "2026-12-09");
  expect(p.items[0].materials[0]).toMatchObject({
    stock: 200,
    toBuy: 4000,
    orderBy: "2026-12-04",
  });
  expect(p.items[1].materials[0]).toMatchObject({ stock: 0, toBuy: 4200 });
});

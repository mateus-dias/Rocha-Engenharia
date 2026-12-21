import { it, expect } from "vitest";
import { seed } from "./seed";
import { stats } from "./rules";
import { commitSheet, decimal, type Sheet, type Line } from "./bulletin";
import { buildReport } from "../exports/model";
import { parseBackup } from "../repositories/backup";
const db = seed(),
  user = db.users[0];
db.works = [{ ...db.works[0], amount: 248500000 }];
db.services = [
  {
    id: "a",
    workId: "w1",
    name: "A",
    quantity: 200,
    amount: 2000000,
    progress: 0,
    start: "2026-01-01",
    end: "2026-12-31",
  },
  {
    id: "b",
    workId: "w1",
    name: "B",
    quantity: 4.5,
    amount: 216532,
    progress: 0,
    start: "2026-01-01",
    end: "2026-12-31",
  },
];
db.entries = [];
db.invoices = [];
db.purchases = [];
db.measurements = [];
db.diaries = [];
db.budgets = [];
const sheet = (
  input: string,
  mode: Line["mode"] = "period",
  name = "1",
): Sheet => ({
  id: "",
  workId: "w1",
  name,
  from: "2026-01-01",
  to: "2026-01-02",
  date: "2026-01-02",
  status: "Aprovada",
  release: "Liberado",
  releasedOn: "2026-01-02",
  expected: "",
  notes: "",
  lines: [{ serviceId: "a", mode, input }],
});
for (const n of [25, 50, 75, 100, 0.006])
  it("percentual " + n, () => {
    const x = commitSheet(db, sheet(String(n).replace(".", ",")), user);
    expect(stats(x).measured).toBe(Math.round(20000 * n));
    expect(x.services[0].progress).toBe(n);
    expect(x.entries).toHaveLength(0);
  });
it("acumula sem duplicar e fecha saldo", () => {
  const x = commitSheet(db, sheet("30"), user);
  const y = commitSheet(x, sheet("70", "total", "2"), user);
  const z = commitSheet(y, sheet("100", "total", "3"), user);
  expect(z.measurements.map((x) => x.amount)).toEqual([600000, 800000, 600000]);
  expect(z.services[0].progress).toBe(100);
  expect(() => commitSheet(z, sheet("1", "period", "4"), user)).toThrow();
  expect(() => commitSheet(x, sheet("80", "period", "2"), user)).toThrow();
  expect(() => commitSheet(x, sheet("40", "period", "01"), user)).toThrow();
});
it("distingue dinheiro e quantidade", () => {
  expect(decimal("179.529,99", 2)).toBe(179529.99);
  for (const mode of ["qty", "cash", "linear"] as const) {
    const x = commitSheet(
      db,
      sheet(mode === "qty" ? "50" : "5.000,00", mode),
      user,
    );
    expect(x.measurements[0].amount).toBe(500000);
    expect(x.services[0].progress).toBe(mode === "cash" ? 0 : 25);
  }
});
it("reproduz excesso da placa e arredonda frações", () => {
  const b = sheet("179529,99", "cash");
  b.lines[0].serviceId = "b";
  expect(() => commitSheet(db, b, user)).toThrow(/177.364,67/);
  const x = commitSheet(
    db,
    { ...b, lines: [{ serviceId: "b", mode: "qty", input: "1,0" }] },
    user,
  );
  expect(x.measurements[0].amount).toBe(48118);
  const y = commitSheet(
    x,
    {
      ...b,
      name: "2",
      lines: [{ serviceId: "b", mode: "total", input: "100" }],
    },
    user,
  );
  expect(stats(y).measured).toBe(216532);
  expect(y.measurements[1].quantity).toBe(3.5);
});
it("boletim, edição, relatório e cancelamento", () => {
  const b = sheet("25");
  b.lines.push({ serviceId: "b", mode: "total", input: "100" });
  b.expected = "7165,32";
  const x = commitSheet(db, b, user);
  expect(stats(x).measured).toBe(716532);
  expect(buildReport(x, "Medições").rows.length).toBe(2);
  b.id = String(x.measurements[0].sheetId);
  const y = commitSheet(x, b, user);
  expect(y.measurements.map((x) => x.id)).toEqual(
    x.measurements.map((x) => x.id),
  );
  expect(parseBackup(JSON.stringify(y)).measurements.length).toBe(2);
  const z = commitSheet(
    y,
    { ...b, status: "Cancelada", release: "Pendente", notes: "retificar" },
    user,
  );
  expect(stats(z).measured).toBe(0);
  expect(z.services[0].progress).toBe(0);
});
it("rascunhos, concorrência sequencial e permissões", () => {
  const b = sheet("100");
  const d = commitSheet(
    db,
    { ...b, status: "Rascunho", release: "Pendente" },
    user,
  );
  const x = commitSheet(d, sheet("100", "period", "2"), user);
  expect(() =>
    commitSheet(x, { ...b, id: d.measurements[0].sheetId }, user),
  ).toThrow();
  expect(() =>
    commitSheet(db, b, { ...user, role: "Cliente", permissions: "" }),
  ).toThrow();
  expect(() => commitSheet(db, { ...b, expected: "1" }, user)).toThrow();
  expect(() =>
    commitSheet(db, { ...b, releasedOn: "2026-01-01" }, user),
  ).toThrow();
  expect(
    commitSheet(
      d,
      {
        ...b,
        id: d.measurements[0].sheetId,
        status: "Rejeitada",
        release: "Pendente",
        notes: "revisar",
      },
      user,
    ).measurements[0].status,
  ).toBe("Rejeitada");
});
it("quantidade 1, contrato atualizado e histórico legado", () => {
  const w = {
    ...db,
    services: [{ ...db.services[0], amount: 2100000, quantity: 1 }],
  };
  expect(commitSheet(w, sheet("1", "qty"), user).measurements[0].amount).toBe(
    2100000,
  );
  const old = {
    ...db,
    measurements: [
      {
        id: "old",
        serviceId: "a",
        name: "0",
        workId: "w1",
        amount: 5000,
        status: "Aprovada",
        date: "2025-12-01",
      },
    ],
  };
  expect(() => commitSheet(old, sheet("100"), user)).toThrow(/conciliada/);
  expect(commitSheet(old, sheet("100", "cash"), user).measurements[0]).toEqual(
    old.measurements[0],
  );
});

it("três unidades fecham a divisão em terços sem perder saldo", () => {
  let x = {
    ...db,
    services: [{ ...db.services[0], quantity: 3 }],
  } as typeof db;
  for (let i = 1; i <= 3; i++)
    x = commitSheet(x, sheet("1", "qty", String(i)), user);
  expect(x.services[0].progress).toBe(100);
  expect(x.measurements.map((m) => m.amount)).toEqual([666667, 666666, 666667]);
});

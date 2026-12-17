import "fake-indexeddb/auto";
import { describe, it, expect } from "vitest";
import { seed } from "./seed";
import {
  planned,
  serviceStatus,
  serviceBalance,
  validate,
  stats,
  can,
  workStatus,
} from "./rules";
import { saveRecord, deleteRecord, duplicateRecord } from "./actions";
import { parseBackup, repository } from "../repositories/local";
import { type Row, today, sum } from "./models";
const admin = () => seed().users[0];
describe("Saldos e regras de obras", () => {
  it("separa contratado, medido e recebido no exemplo obrigatório", () => {
    const s = seed();
    const b = serviceBalance(
      s.services.find((s) => s.id === "example")!,
      s,
    );
    expect(b).toMatchObject({
      contracted: 100000,
      measured: 20000,
      received: 15000,
      unmeasured: 80000,
      measuredUnreceived: 5000,
      contractedUnreceived: 85000,
    });
  });
  it("identifica serviço vencido incompleto", () =>
    expect(
      serviceStatus(
        {
          id: "x",
          name: "Teste",
          start: "2026-10-01",
          end: "2026-10-14",
          progress: 70,
        },
        "2026-10-15",
      ),
    ).toBe("Atrasado"));
  it("identifica conclusão antecipada", () =>
    expect(
      serviceStatus(
        {
          id: "x",
          name: "Teste",
          start: "2026-10-01",
          end: "2026-10-20",
          realEnd: "2026-10-14",
          progress: 100,
        },
        "2026-10-15",
      ),
    ).toBe("Concluído no prazo"));
  it("não atrasa um serviço que ainda não começou", () =>
    expect(
      serviceStatus(
        {
          id: "x",
          name: "Teste",
          start: "2026-11-01",
          end: "2026-12-01",
          progress: 0,
        },
        "2026-10-15",
      ),
    ).toBe("No prazo"));
  it("planeja linearmente com limites", () => {
    const r = {
      id: "x",
      name: "Teste",
      start: "2026-10-01",
      end: "2026-10-11",
    };
    expect(planned(r, "2026-10-06")).toBe(50);
    expect(planned(r, "2026-09-01")).toBe(0);
    expect(planned(r, "2026-12-01")).toBe(100);
  });
  it("utiliza distribuição personalizada acumulada", () =>
    expect(
      planned(
        {
          id: "x",
          name: "Teste",
          start: "2026-10-01",
          end: "2026-10-11",
          plan: "2026-10-06:20;2026-10-11:100",
        },
        "2026-10-06",
      ),
    ).toBe(20));
  it("impede medição acima do contratado", () => {
    const s = seed();
    expect(() =>
      validate(
        "measurements",
        {
          id: "new",
          name: "MED-NOVA",
          workId: "w1",
          serviceId: "example",
          amount: 90000,
        },
        s,
      ),
    ).toThrow("ultrapassa");
  });
  it("impede duplicidade de número por serviço", () => {
    const s = seed();
    expect(() =>
      validate(
        "measurements",
        {
          id: "new",
          name: "MED-001",
          workId: "w1",
          serviceId: "example",
          amount: 100,
        },
        s,
      ),
    ).toThrow("Já existe");
  });
  it("impede recebimentos previstos superiores à medição", () => {
    const s = seed();
    expect(() =>
      validate(
        "entries",
        {
          id: "new",
          name: "Teste",
          type: "Entrada",
          workId: "w1",
          measurementId: "m-example",
          amount: 1,
          settled: 0,
        },
        s,
      ),
    ).toThrow("ultrapassam");
  });
  it("mantém faturamento separado de recebimentos", () => {
    const s = seed();
    const before = stats(s).received;
    s.invoices = [];
    expect(stats(s).received).toBe(before);
    expect(stats(s).invoiced).toBe(0);
  });
  it("recusa datas e progresso inválidos", () => {
    const s = seed();
    expect(() =>
      validate(
        "works",
        { id: "x", name: "Teste", start: "2026-12-01", end: "2026-11-01" },
        s,
      ),
    ).toThrow("final");
    expect(() =>
      validate(
        "services",
        { id: "x", name: "Teste", workId: "w1", progress: 101 },
        s,
      ),
    ).toThrow("100%");
  });
  it("permite cadastro e edição de obra", () => {
    let s = seed(true);
    s = saveRecord(
      s,
      "works",
      { id: "", name: "Nova", amount: 500000, start: today(), end: today() },
      admin(),
    );
    const w = s.works[0];
    s = saveRecord(s, "works", { ...w, name: "Editada" }, admin());
    expect(s.works).toHaveLength(1);
    expect(s.works[0].name).toBe("Editada");
  });
  it("registra progresso e histórico", () => {
    const s = seed();
    const next = saveRecord(
      s,
      "services",
      { ...s.services[0], progress: 91 },
      admin(),
    );
    expect(next.history.at(-1)?.progress).toBe(91);
    expect(next.services.find((r) => r.id === s.services[0].id)?.progress).toBe(
      91,
    );
  });
  it("compra gera obrigação financeira sem duplicar em edições", () => {
    let s = seed();
    const p: Row = {
      id: "p-new",
      name: "Areia",
      workId: "w1",
      quantity: 3,
      unitPrice: 15000,
      amount: 0,
      status: "Comprada",
      date: today(),
      due: today(),
    };
    s = saveRecord(s, "purchases", p, admin());
    s = saveRecord(s, "purchases", { ...p, quantity: 4 }, admin());
    const es = s.entries.filter((e) => e.purchaseId === p.id);
    expect(es).toHaveLength(1);
    expect(es[0].amount).toBe(60000);
    expect(s.purchases.find((r) => r.id === p.id)?.amount).toBe(60000);
  });
  it("parcelas preservam centavos exatos e ajustam final do mês", () => {
    const s = saveRecord(
      seed(),
      "entries",
      {
        id: "",
        name: "Parcelado",
        workId: "w1",
        type: "Saída",
        amount: 10001,
        settled: 0,
        due: "2026-01-31",
        installments: 3,
      },
      admin(),
    );
    const rows = s.entries.filter((r) => r.name.startsWith("Parcelado"));
    expect(rows).toHaveLength(3);
    expect(sum(rows)).toBe(10001);
    expect(rows[1].due).toBe("2026-02-28");
  });
  it("exclusão de obra remove dependentes", () => {
    const s = seed();
    const next = deleteRecord(s, "works", s.works[0], admin());
    for (const k of [
      "services",
      "measurements",
      "entries",
      "purchases",
      "invoices",
    ] as const)
      expect(next[k].some((r) => r.workId === "w1")).toBe(false);
  });
  it("bloqueia exclusão de medição com recebimento", () => {
    const s = seed();
    expect(() =>
      deleteRecord(s, "measurements", s.measurements[0], admin()),
    ).toThrow("vinculados");
  });
  it("duplica obra como modelo sem movimentações", () => {
    const s = seed();
    const next = duplicateRecord(s, "works", s.works[0], admin());
    const w = next.works.at(-1)!;
    expect(next.services.filter((r) => r.workId === w.id).length).toBe(5);
    expect(next.measurements.some((r) => r.workId === w.id)).toBe(false);
  });
  it("visualizador não pode alterar dados", () => {
    const s = seed(),
      u = s.users.find((u) => u.role === "Visualizador")!;
    expect(can(u, "works.create")).toBe(false);
    expect(() => saveRecord(s, "works", { id: "", name: "Teste" }, u)).toThrow(
      "perfil",
    );
  });
  it("cliente possui somente obra atribuída na demonstração", () => {
    const u = seed().users.find((u) => u.role === "Cliente")!;
    expect(u.workIds).toBe("w1");
    expect(can(u, "entries.create")).toBe(false);
  });
  it("restauração vazia mantém os perfis de acesso", () => {
    const s = seed(true);
    expect(s.works).toHaveLength(0);
    expect(s.users).toHaveLength(7);
  });
  it("backup aceita versão válida e recusa estrutura e referências inválidas", () => {
    const s = seed();
    expect(parseBackup(JSON.stringify(s)).works).toHaveLength(4);
    expect(() => parseBackup('{"version":2}')).toThrow();
    s.services[0].workId = "ausente";
    expect(() => parseBackup(JSON.stringify(s))).toThrow("sem obra");
  });
  it("persiste e recupera estado em IndexedDB", async () => {
    const s = seed();
    s.works[0].name = "Persistida";
    await repository.save(s);
    expect((await repository.load()).works[0].name).toBe("Persistida");
  });
  it("os serviços demonstrativos fecham o contrato de cada obra", () => {
    const s = seed();
    for (const w of s.works)
      expect(sum(s.services.filter((r) => r.workId === w.id))).toBe(w.amount);
  });
  it("os exemplos incluem obra no prazo e concluída", () => {
    const s = seed();
    expect(workStatus(s.works[2], s)).toBe("No prazo");
    expect(workStatus(s.works[3], s)).toBe("Concluída");
  });
});

it("libera medição aprovada sem alterar o caixa e impede liberação de rascunho", () => {
  const state = seed();
  const m = state.measurements.find((x) => x.status === "Aprovada")!;
  const released = { ...m, release: "Liberado" };
  expect(() =>
    validate("measurements", { ...released, status: "Rascunho" }, state),
  ).toThrow(/aprove/);
  const next = saveRecord(state, "measurements", released, admin());
  expect(next.entries).toEqual(state.entries);
  expect(
    parseBackup(JSON.stringify(next)).measurements.find((x) => x.id === m.id)
      ?.release,
  ).toBe("Liberado");
});

it("isola cópia do contrato no avanço sem apagar registros nem ocultar serviço com execução", () => {
  const state = seed(),
    w = state.works[0],
    before = stats(state, [w]);
  state.budgets.push({
    id: "ref",
    name: "Base",
    workId: w.id,
    amount: w.amount,
  });
  before.services.forEach((s) => (s.budgetId = "ref"));
  const extra = {
    id: "repeat",
    workId: w.id,
    name: "CRONOGRAMA",
    amount: w.amount,
    progress: 0,
    start: "2020-01-01",
    end: "2020-01-01",
  };
  state.services.push(extra);
  expect(stats(state, [w]).planned).toBe(before.planned);
  expect(state.services).toContain(extra);
  extra.progress = 1;
  expect(stats(state, [w]).services).toContain(extra);
});

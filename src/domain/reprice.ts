import { z } from "zod";
import { type Row, type State, num, sum, money } from "./models";
import { saveRecord } from "./actions";
import { activeServices } from "./rules";
import { accessibleState } from "./access";

const cents = z.number().int().nonnegative().max(999999999999);
const schema = z.object({
  workId: z.string(),
  base: cents,
  contract: cents,
  items: z.array(
    z.object({
      id: z.string(),
      before: cents,
      amount: cents.optional(),
      stage: z.string().trim().min(1).max(200).optional(),
    }),
  ),
});
export type Adjustment = z.infer<typeof schema>;
export function split(rows: Row[], target: number) {
  const total = sum(rows);
  if (!total || !Number.isSafeInteger(target) || target < 0) return [];
  const d = BigInt(total);
  const parts = rows.map((r) => {
    const n = BigInt(num(r, "amount")) * BigInt(target);
    return { id: r.id, amount: Number(n / d), rest: n % d };
  });
  let extra = target - parts.reduce((a, x) => a + x.amount, 0);
  for (const x of parts.sort((a, b) => Number(b.rest - a.rest)))
    if (extra-- > 0) x.amount++;
  return parts;
}
export function blocked(s: Row, ms: Row[]) {
  return ms.some(
    (m) =>
      m.serviceId === s.id &&
      !["Cancelada", "Rejeitada", "Cancelado", "Rejeitado"].includes(
        String(m.status),
      ),
  );
}
export function reprice(state: State, input: unknown, user: Row) {
  const a = schema.parse(input),
    visible = accessibleState(state, user);
  const w = visible.works.find((x) => x.id === a.workId);
  if (!w || num(w, "amount") !== a.base)
    throw Error("Contrato indisponível ou alterado. Atualize a página.");
  const rows = activeServices(visible).filter((s) => s.workId === w.id);
  const ids = new Set<string>();
  let delta = 0,
    next = state;
  for (const x of a.items) {
    const s = rows.find((r) => r.id === x.id);
    if (!s || ids.has(x.id) || num(s, "amount") !== x.before)
      throw Error(
        "Serviço indisponível, repetido ou alterado. Atualize a página.",
      );
    ids.add(x.id);
    const r = { ...s };
    if (x.stage) {
      r.stage = r.stageOverride = x.stage;
    }
    if (x.amount !== undefined) {
      if (!x.amount || blocked(s, state.measurements))
        throw Error("Valor inválido ou serviço vinculado a medição: " + s.name);
      if (s.budgetId) r.originalScheduleAmount ??= x.before;
      r.amount = x.amount;
      if (num(s, "quantity") > 0) {
        r.unitPrice = Math.round(x.amount / num(s, "quantity"));
        r.unitPriceDecimal = String(x.amount / 100 / num(s, "quantity"));
      }
      delta += x.amount - x.before;
    }
    next = saveRecord(next, "services", r, user);
    next.history.at(-1)!.name +=
      " · " +
      (x.stage
        ? "Etapa: " + (s.stageOverride || s.stage || s.code) + " → " + x.stage
        : money(x.before) + " → " + money(x.amount!));
  }
  if (a.contract !== a.base) {
    if (a.items.length && a.contract !== a.base + delta)
      throw Error("Impacto inconsistente.");
    const approved = state.measurements.filter(
      (m) => m.workId === w.id && m.status === "Aprovada",
    );
    if (!a.contract || a.contract < sum(approved))
      throw Error("Confira o contrato e o valor já aprovado.");
    next = saveRecord(
      next,
      "works",
      { ...state.works.find((r) => r.id === w.id)!, amount: a.contract },
      user,
    );
    next.history.at(-1)!.name +=
      " · " + money(a.base) + " → " + money(a.contract);
  }
  return next;
}

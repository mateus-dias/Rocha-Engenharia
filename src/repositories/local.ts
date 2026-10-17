import Dexie, { type Table } from "dexie";
import { z } from "zod";
import { type State, type Row, kinds } from "../domain/models";
import { defaults, validate } from "../domain/rules";
import { seed } from "../domain/seed";
class LocalDB extends Dexie {
  snapshots!: Table<{ id: string; data: State }, string>;
  constructor() {
    super("rocha-engenharia-demo-v1");
    this.version(1).stores({ snapshots: "id" });
  }
}
const db = new LocalDB();
export interface Repository {
  load(): Promise<State>;
  save(state: State): Promise<void>;
}
export const repository: Repository = {
  async load() {
    const stored = (await db.snapshots.get("current"))?.data;
    if (!stored) return seed();
    const next = {
      ...stored,
      budgets: stored.budgets || [],
      diaries: stored.diaries || [],
      quotations: stored.quotations || [],
    };
    if (next.revision !== 2) {
      next.users = next.users.map((u) => ({
        ...u,
        permissions: [
          ...new Set([
            ...String(u.permissions || "").split(","),
            ...defaults(String(u.role)).filter(
              (p) =>
                p.startsWith("budgets.") ||
                p.startsWith("diaries.") ||
                p.startsWith("quotations."),
            ),
          ]),
        ].join(","),
      }));
      next.revision = 2;
    }
    return next;
  },
  async save(data) {
    await db.snapshots.put({ id: "current", data });
  },
};
const row = z
  .object({ id: z.string().min(1), name: z.string() })
  .catchall(z.union([z.string(), z.number().finite(), z.boolean()]));
export function parseBackup(text: string): State {
  const shape = Object.fromEntries(
    [...kinds, "history"].map((k) => [
      k,
      ["budgets", "diaries", "quotations"].includes(k)
        ? z.array(row).max(50000).default([])
        : z.array(row).max(50000),
    ]),
  );
  const state = z
    .object({
      version: z.literal(1),
      revision: z.literal(2).optional(),
      ...shape,
    })
    .parse(JSON.parse(text)) as unknown as State;
  for (const k of kinds)
    if (new Set(state[k].map((r) => r.id)).size !== state[k].length)
      throw Error("IDs duplicados no arquivo.");
  const has = (k: keyof State, id: unknown) =>
    (state[k] as Row[]).some((r) => r.id === id);
  for (const k of ["budgets", "diaries"] as const)
    for (const r of state[k])
      if (!has("works", r.workId)) throw Error("Registro sem obra.");
  for (const s of state.services)
    if (
      s.budgetId &&
      !state.budgets.some((b) => b.id === s.budgetId && b.workId === s.workId)
    )
      throw Error("Orçamento incompatível com o serviço.");
  for (const s of state.services)
    if (!has("works", s.workId)) throw Error("Serviço sem obra.");
  for (const k of ["measurements", "entries", "purchases", "invoices"] as const)
    for (const r of state[k]) {
      if (!has("works", r.workId)) throw Error("Registro sem obra.");
      if (
        r.serviceId &&
        !state.services.some(
          (s) => s.id === r.serviceId && s.workId === r.workId,
        )
      )
        throw Error("Serviço incompatível.");
      if (
        r.measurementId &&
        !state.measurements.some(
          (m) => m.id === r.measurementId && m.workId === r.workId,
        )
      )
        throw Error("Medição incompatível.");
    }
  if (
    !state.users.some((u) => u.role === "Administrador" && u.status === "Ativo")
  )
    throw Error("O backup precisa ter um administrador ativo.");
  for (const k of kinds) for (const r of state[k]) validate(k, r, state);
  return state;
}

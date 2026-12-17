import { activeServices } from "../domain/rules";
import { z } from "zod";
import { accessibleState } from "../domain/access";
import { type State, type Row } from "../domain/models";
const querySchema = z
  .object({
    kind: z.enum([
      "stock",
      "works",
      "services",
      "measurements",
      "invoices",
      "entries",
      "purchases",
      "contacts",
      "budgets",
      "diaries",
      "quotations",
    ]),
    search: z.string().max(200).default(""),
    workId: z.string().max(100).optional(),
    offset: z.number().int().min(0).max(100000).default(0),
    limit: z.number().int().min(1).max(100).default(50),
  })
  .strict();
const hidden = new Set([
  "password",
  "photos",
  "source",
  "originalBase64",
  "sourceBook",
  "sourceJson",
  "email",
  "phone",
  "address",
]);
const normal = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
export function queryRecords(state: State, user: Row, input: unknown) {
  const query = querySchema.parse(input);
  const visible = accessibleState(state, user);
  const rows = (
    query.kind === "services" ? activeServices(visible) : visible[query.kind]
  )
    .map(
      (r) =>
        Object.fromEntries(
          Object.entries(r)
            .filter(([k]) => !hidden.has(k))
            .map(([k, v]) => [k, typeof v === "string" ? v.slice(0, 4000) : v]),
        ) as Row,
    )
    .filter(
      (r) =>
        (!query.workId ||
          r.workId === query.workId ||
          (query.kind === "works" && r.id === query.workId)) &&
        (!query.search ||
          normal(Object.values(r).join(" ")).includes(normal(query.search))),
    );
  const totals: Record<string, number> = {};
  for (const row of rows)
    for (const [k, value] of Object.entries(row))
      if (typeof value === "number" && Number.isFinite(value))
        totals[k] = (totals[k] || 0) + value;
  return {
    query,
    count: rows.length,
    totals,
    records: rows.slice(query.offset, query.offset + query.limit),
    hasMore: query.offset + query.limit < rows.length,
  };
}

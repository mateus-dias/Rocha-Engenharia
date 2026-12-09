import Dexie, { type Table } from "dexie";
import { type State } from "../domain/models";
import { defaults } from "../domain/rules";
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
    next.stock ||= [];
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
export { parseBackup } from "./backup";

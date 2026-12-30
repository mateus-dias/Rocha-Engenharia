import { allowedDocs } from "./documents";
import { kinds, type State, type Row } from "./models";
export function accessibleState(state: State, user: Row): State {
  const next = structuredClone(state);
  const assigned = String(user.workIds || "")
    .split(",")
    .filter(Boolean);
  const permitted = (id: unknown) =>
    user.role === "Administrador" ||
    (!assigned.length && user.role !== "Cliente") ||
    assigned.includes(String(id));
  next.works = next.works.filter((w) => permitted(w.id));
  const ids = new Set(next.works.map((w) => w.id));
  for (const k of kinds) {
    if (["works", "users", "contacts", "quotations"].includes(k)) continue;
    next[k] = (next[k] || []).filter((r) => ids.has(String(r.workId)));
  }
  next.documents = allowedDocs(user)
    ? (state.documents || []).filter((d) => ids.has(String(d.workId)))
    : [];
  next.history = next.history.filter((r) => ids.has(String(r.workId)));
  if (user.role === "Cliente") {
    next.contacts = [];
    next.quotations = [];
  }
  if (user.role !== "Administrador")
    next.users = next.users.filter((u) => u.id === user.id);
  next.users = next.users.map(
    ({ password: _password, pushSubscriptions: _push, ...u }) => u as Row,
  );
  return next;
}

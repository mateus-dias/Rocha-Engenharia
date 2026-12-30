export type Kind =
  | "stock"
  | "works"
  | "services"
  | "measurements"
  | "invoices"
  | "entries"
  | "purchases"
  | "users"
  | "contacts"
  | "budgets"
  | "diaries"
  | "quotations";
export interface Row {
  id: string;
  name: string;
  [key: string]: string | number | boolean | undefined;
}
export interface State {
  documents?: Row[];
  version: 1;
  revision?: 2;
  stock: Row[];
  budgets: Row[];
  diaries: Row[];
  quotations: Row[];
  works: Row[];
  services: Row[];
  measurements: Row[];
  invoices: Row[];
  entries: Row[];
  purchases: Row[];
  users: Row[];
  contacts: Row[];
  history: Row[];
}
export const kinds: Kind[] = [
  "stock",
  "works",
  "services",
  "measurements",
  "invoices",
  "entries",
  "purchases",
  "users",
  "contacts",
  "budgets",
  "diaries",
  "quotations",
];
export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const money = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    n / 100,
  );
export const date = (v: unknown) =>
  v ? String(v).split("-").reverse().join("/") : "—";
export const cents = (n: unknown) => Math.round(Number(n || 0) * 100);
export const num = (r: Row, key: string) => Number(r[key] || 0);
export const uid = () => crypto.randomUUID();
export const day = (s: string) =>
  new Date(s + "T12:00:00").getTime() / 86400000;
export const sum = (rows: Row[], key = "amount") =>
  rows.reduce((a, r) => a + num(r, key), 0);

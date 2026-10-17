import { type State, type Row, num, today } from "./models";
const key = (v: unknown) =>
  String(v ?? "")
    .replaceAll("²", "2")
    .replaceAll("³", "3")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export interface Offer {
  id: string;
  product: string;
  supplier: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  freight: number;
  landed: number;
  date: string;
  validUntil: string;
  source: string;
  eligible: boolean;
  best: boolean;
  group: string;
  row: Row;
}
export function supplierOffers(
  state: State,
  query = "",
  quantity?: number,
  includeExpired = false,
  at = today(),
): Offer[] {
  const list: Offer[] = state.quotations.map((q) => {
    const qty = num(q, "quantity");
    return {
      id: q.id,
      product: q.name,
      supplier:
        state.contacts.find((c) => c.id === q.supplierId)?.name ||
        "Fornecedor não encontrado",
      unit: String(q.unit || "un"),
      quantity: qty,
      unitPrice: num(q, "unitPrice"),
      freight: num(q, "freight"),
      landed: num(q, "unitPrice") + num(q, "freight") / Math.max(1, qty),
      date: String(q.date || ""),
      validUntil: String(q.validUntil || ""),
      source: "Cotação",
      eligible:
        q.status !== "Indisponível" &&
        (!q.validUntil || String(q.validUntil) >= at),
      best: false,
      group: "",
      row: q,
    };
  });
  for (const p of state.purchases.filter((p) => p.status !== "Cancelada")) {
    const qty = num(p, "quantity");
    if (qty > 0)
      list.push({
        id: p.id,
        product: p.name,
        supplier: String(p.party || "Fornecedor não informado"),
        unit: String(p.unit || "un"),
        quantity: qty,
        unitPrice: num(p, "unitPrice"),
        freight: 0,
        landed: num(p, "unitPrice"),
        date: String(p.date || ""),
        validUntil: "",
        source: "Compra realizada",
        eligible: false,
        best: false,
        group: "",
        row: p,
      });
  }
  for (const o of list)
    o.group = [key(o.product), key(o.unit), o.quantity].join("|");
  const filtered = list.filter(
    (o) =>
      key(o.product + " " + o.supplier).includes(key(query)) &&
      (!quantity || o.quantity === quantity) &&
      (includeExpired || o.eligible || o.source === "Compra realizada"),
  );
  const minimum = new Map<string, number>();
  for (const o of filtered.filter((o) => o.eligible))
    minimum.set(o.group, Math.min(minimum.get(o.group) ?? Infinity, o.landed));
  for (const o of filtered)
    o.best =
      o.eligible &&
      Math.abs(o.landed - (minimum.get(o.group) ?? Infinity)) < 0.005;
  return filtered.sort(
    (a, b) =>
      a.product.localeCompare(b.product) ||
      a.unit.localeCompare(b.unit) ||
      a.quantity - b.quantity ||
      a.landed - b.landed,
  );
}

import { type State, type Row, today, num, date } from "../domain/models";
const normalize = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
import { accessibleState } from "../domain/access";
import { planned, activeServices } from "../domain/rules";
export const procurementIntent = (message: string) =>
  /materia|comprar|planej.*compra|antecedencia|antecedência/i.test(message) &&
  !/(cadastr|cri[ae]|criar|registr|lan[cç]|adicion|edit|alter|atualiz|exclu|apag|remov)/i.test(
    message,
  );
const shift = (s: string, n: number) => {
  const d = new Date(s + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export function procurement(
  state: State,
  user: Row,
  days = 15,
  at = today(),
  workId = "",
) {
  const v = accessibleState(state, user),
    end = shift(at, days);
  const remaining = new Map(
    (v.stock || []).map((r) => [
      r.id,
      Math.max(0, num(r, "quantity") - num(r, "reserved")),
    ]),
  );
  const remainingPurchases = new Map(
    v.purchases.map((p) => [
      p.id,
      Math.max(0, num(p, "quantity") - num(p, "receivedQuantity")),
    ]),
  );
  const services = activeServices(v)
    .filter(
      (s) =>
        (!workId || s.workId === workId) &&
        num(s, "progress") < 100 &&
        String(s.start || "") <= end &&
        String(s.end || "") >= at,
    )
    .sort(
      (a, b) =>
        String(a.start).localeCompare(String(b.start)) ||
        a.id.localeCompare(b.id),
    );
  return {
    at,
    end,
    days,
    items: services.map((s) => {
      const fraction = Math.max(
        0,
        (planned(s, end) - num(s, "progress")) / 100,
      );
      const purchases = v.purchases.filter(
        (p) =>
          (p.serviceId === s.id || !p.serviceId) &&
          p.workId === s.workId &&
          p.status !== "Cancelada",
      );
      const materials = String(s.materialPlan || "")
        .split("\n")
        .filter(Boolean)
        .flatMap((line) => {
          const [name, q, unit, lead, stock] = line
            .split("|")
            .map((x) => x.trim());
          if (!q) return [];
          const inventory = (v.stock || []).find(
            (r) =>
              r.workId === s.workId &&
              normalize(r.name) === normalize(name) &&
              normalize(r.unit) === normalize(unit),
          );
          const supplier = v.contacts.find(
            (c) => c.id === inventory?.supplierId,
          );
          const quantity = Number(q.replace(",", ".")),
            leadDays = Number(
              lead || inventory?.leadDays || supplier?.leadDays || 0,
            ),
            available = inventory
              ? remaining.get(inventory.id) || 0
              : Number((stock || "0").replace(",", "."));
          if (
            !name ||
            !Number.isFinite(quantity) ||
            quantity <= 0 ||
            !Number.isFinite(leadDays) ||
            leadDays < 0 ||
            !Number.isFinite(available) ||
            available < 0
          )
            return [];
          const demand = quantity * fraction;
          if (inventory)
            remaining.set(inventory.id, Math.max(0, available - demand));
          const needDate = String(s.start) > at ? String(s.start) : at;
          let incoming = 0;
          for (const p of purchases.filter(
            (p) =>
              normalize(p.name) === normalize(name) &&
              normalize(p.unit) === normalize(unit) &&
              p.status === "Comprada" &&
              String(p.delivery || "") >= at &&
              String(p.delivery) <= needDate,
          )) {
            const allocate = Math.min(
              Math.max(0, demand - available - incoming),
              remainingPurchases.get(p.id) || 0,
            );
            incoming += allocate;
            remainingPurchases.set(
              p.id,
              (remainingPurchases.get(p.id) || 0) - allocate,
            );
          }
          const toBuy = Math.max(0, demand - available - incoming);
          const riskDays =
            toBuy > 0
              ? Math.max(
                  0,
                  Math.ceil(
                    (Date.parse(shift(at, leadDays)) - Date.parse(needDate)) /
                      86400000,
                  ),
                )
              : 0;
          return [
            {
              name,
              unit,
              demand: Math.round(demand * 1000) / 1000,
              stock: available,
              incoming,
              toBuy: Math.round(toBuy * 1000) / 1000,
              riskDays,
              riskCost: riskDays * num(s, "dailyRiskCost"),
              orderBy: shift(
                String(s.start) > at ? String(s.start) : at,
                -leadDays,
              ),
            },
          ];
        });
      return {
        serviceId: s.id,
        workId: s.workId,
        work: v.works.find((w) => w.id === s.workId)?.name,
        service: s.name,
        start: s.start,
        end: s.end,
        scheduleSource: s.scheduleSource || "Datas cadastradas",
        remainingServiceQuantity:
          num(s, "quantity") * (1 - num(s, "progress") / 100),
        unit: s.unit,
        materials,
        purchases: purchases.map((p) => ({
          name: p.name,
          quantity: p.quantity,
          unit: p.unit,
          status: p.status,
          delivery: p.delivery,
          realDelivery: p.realDelivery,
        })),
      };
    }),
  };
}
export function procurementText(
  state: State,
  user: Row,
  days = 15,
  at = today(),
  workId = "",
) {
  const plan = procurement(state, user, days, at, workId);
  return (
    `Planejamento de compras: ${date(at)} a ${date(plan.end)} (${days} dias).\n` +
    (plan.items.length
      ? plan.items
          .map(
            (i) =>
              `${i.work} - ${i.service}: ${date(i.start)} a ${date(i.end)}. ${i.scheduleSource}.\n` +
              (i.materials.length
                ? i.materials
                    .map(
                      (m) =>
                        `${m.name}: demanda estimada ${m.demand} ${m.unit || ""}; estoque livre alocado ${m.stock}; compras confirmadas a chegar no prazo ${m.incoming}; necessidade estimada de compra ${m.toBuy}. Pedir até ${date(m.orderBy)}.${m.riskDays ? ` Risco estimado: ${m.riskDays} dia(s) de atraso se pedir hoje.${m.riskCost ? ` Impacto estimado: R$ ${(m.riskCost / 100).toFixed(2)}, usando o custo diário cadastrado.` : " Custo diário não informado; prejuízo não calculado."}` : ""}`,
                    )
                    .join("\n")
                : "Composição de materiais não informada: não é possível calcular insumos a partir do valor ou da quantidade do serviço.") +
              `\nCompras vinculadas: ${i.purchases.length ? i.purchases.map((p) => `${p.name}: ${p.quantity} ${p.unit || ""}, ${p.status}, entrega ${date(p.realDelivery || p.delivery)}`).join("; ") : "nenhuma"}.`,
          )
          .join("\n\n")
      : "Nenhum serviço com datas válidas e execução pendente encontrado neste período.") +
    "\n\nEstimativa pela distribuição do cronograma, não uma lista de compra confirmada. Confira datas e composição. Estoque compartilhado é alocado por ordem de início, sem duplicar saldo entre etapas. Somente compras com situação Comprada e entrega no prazo abatem a necessidade. Entradas já recebidas precisam estar conciliadas no saldo físico. Estimativas de atraso não incluem dependências e reprogramações. Nenhuma compra foi realizada."
  );
}

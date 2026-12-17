import { procurement } from "./procurement";
import { type State, type Row, num, today, money } from "../domain/models";
import { accessibleState } from "../domain/access";
import {
  reviewServices,
  matchesSchedule,
  stats,
  workStatus,
} from "../domain/rules";
export function insights(state: State, user: Row) {
  const view = accessibleState(state, user),
    alerts: { id: string; text: string }[] = [];
  for (const w of view.works) {
    const s = stats(view, [w]);
    if (reviewServices(view).some((x) => x.workId === w.id))
      alerts.push({
        id: "duplicate:" + w.id,
        text:
          w.name +
          ": revisar serviço CRONOGRAMA que repete o orçamento e está fora do avanço.",
      });
    for (const f of ["A medir", "A aprovar", "A liberar", "Em atenção"]) {
      const n = s.services.filter((x) => matchesSchedule(view, x, f)).length;
      if (n)
        alerts.push({
          id: f + ":" + w.id,
          text:
            w.name +
            ": " +
            f +
            " · " +
            n +
            " serviço(s). Confira o cronograma.",
        });
    }
    const elapsed = Math.floor(
      (Date.parse(today()) - Date.parse(String(w.start))) / 86400000,
    );
    if (
      s.progress > 0 &&
      s.progress < 100 &&
      elapsed > 0 &&
      !["Concluída", "Cancelada", "Paralisada"].includes(String(w.status))
    ) {
      const projected = new Date(
        Date.parse(today()) +
          Math.ceil((elapsed * (100 - s.progress)) / s.progress) * 86400000,
      )
        .toISOString()
        .slice(0, 10);
      if (w.end && projected > String(w.end))
        alerts.push({
          id: `forecast:${w.id}`,
          text: `${w.name}: estimativa de conclusão ${projected}, além do prazo. Hipótese: manter o avanço médio registrado desde o início; não considera mudanças de equipe ou dependências.`,
        });
    }
    if (workStatus(w, view) === "Atrasada")
      alerts.push({
        id: `late:${w.id}`,
        text: `${w.name}: prazo em atraso. Confira serviços e cronograma.`,
      });
    if (s.budgetKnown && s.budget > 0 && s.committed > s.budget)
      alerts.push({
        id: `budget:${w.id}`,
        text: `${w.name}: despesas comprometidas superam o custo orçado em ${money(s.committed - s.budget)}.`,
      });
    if (s.measured > s.contracted)
      alerts.push({
        id: `measurement:${w.id}`,
        text: `${w.name}: medições aprovadas superam o contratado. Confira aditivos e valores.`,
      });
  }
  for (const e of view.entries)
    if (
      e.status !== "Cancelado" &&
      e.due &&
      String(e.due) < today() &&
      num(e, "amount") > num(e, "settled")
    )
      alerts.push({
        id: `due:${e.id}`,
        text: `${e.name}: vencimento em atraso, saldo ${money(num(e, "amount") - num(e, "settled"))}.`,
      });
  for (const item of procurement(state, user).items)
    for (const material of item.materials)
      if (material.toBuy > 0 && material.orderBy <= today())
        alerts.push({
          id: `procurement:${item.serviceId}:${material.name}`,
          text: `${item.work}: revisar compra de ${material.name} para ${item.service}; necessidade estimada ${material.toBuy} ${material.unit || ""}. Data limite de pedido ${material.orderBy}. Conciliar estoque e compras antes de pedir.`,
        });
  return alerts;
}

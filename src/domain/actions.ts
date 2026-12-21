import { type State, type Row, type Kind, today, uid, num } from "./models";
import { validate, can } from "./rules";
export function saveRecord(
  state: State,
  kind: Kind,
  row: Row,
  user: Row,
): State {
  const old = state[kind].find((r) => r.id === row.id);
  if (kind === "measurements" && (old?.sheetId || row.sheetId))
    throw Error("Edite o boletim completo em Medições.");
  if (
    kind === "measurements" &&
    old &&
    ["serviceId", "workId", "amount", "quantity", "percent"].some(
      (k) => String(row[k] ?? "") !== String(old[k] ?? ""),
    )
  )
    throw Error(
      "Medição anterior aos boletins: preserve o serviço e os quantitativos originais. Faça a conciliação antes de retificar.",
    );
  if (
    kind === "services" &&
    old &&
    state.measurements.some(
      (m) => m.sheetId && m.serviceId === old.id && m.status === "Aprovada",
    )
  ) {
    if (
      Number(row.amount) !== Number(old.amount) ||
      Number(row.quantity) !== Number(old.quantity) ||
      row.unit !== old.unit
    )
      throw Error("Serviço com boletim aprovado: preserve a base contratual.");
    if (num(row, "progress") !== num(old, "progress"))
      throw Error("Ajuste a execução pelo boletim de medição.");
  }
  if (!can(user, kind + (old ? ".edit" : ".create")))
    throw Error("Seu perfil não permite esta ação.");
  const next = structuredClone(state),
    r: Row = { ...row, id: row.id || uid() };
  const restricted = String(user.workIds || "")
    .split(",")
    .filter(Boolean);
  if (
    kind !== "users" &&
    kind !== "contacts" &&
    kind !== "quotations" &&
    (restricted.length || user.role === "Cliente") &&
    !restricted.includes(String(kind === "works" ? r.id : r.workId))
  )
    throw Error("Obra fora do seu acesso.");
  if (
    kind === "services" &&
    old &&
    old.workId !== r.workId &&
    (next.measurements.some((m) => m.serviceId === r.id) ||
      next.entries.some((e) => e.serviceId === r.id) ||
      next.purchases.some((p) => p.serviceId === r.id))
  )
    throw Error(
      "Não é possível mudar a obra de um serviço com registros vinculados.",
    );
  if (
    kind === "measurements" &&
    old &&
    (old.serviceId !== r.serviceId || old.workId !== r.workId) &&
    (next.entries.some((e) => e.measurementId === r.id) ||
      next.invoices.some((e) => e.measurementId === r.id))
  )
    throw Error(
      "Não é possível mudar a obra ou serviço de uma medição já vinculada.",
    );
  if (kind === "purchases")
    r.amount = Math.round(num(r, "quantity") * num(r, "unitPrice"));
  if (kind === "services" && num(r, "progress") === 100 && !r.realEnd)
    r.realEnd = today();
  if (
    kind === "users" &&
    old?.role === "Administrador" &&
    (r.role !== "Administrador" || r.status !== "Ativo") &&
    next.users.filter((u) => u.role === "Administrador" && u.status === "Ativo")
      .length === 1
  )
    throw Error("Mantenha pelo menos um administrador ativo.");
  if (
    kind === "entries" &&
    old?.purchaseId &&
    (r.purchaseId !== old.purchaseId ||
      r.amount !== old.amount ||
      r.workId !== old.workId)
  )
    throw Error("Altere o total e a obra pela compra vinculada.");
  if (kind === "measurements") {
    if (r.release !== "Liberado") delete r.releasedOn;
    else {
      if (!r.releasedOn && old?.release !== "Liberado") r.releasedOn = today();
      if (
        r.releasedOn &&
        (String(r.releasedOn) < String(r.date) ||
          String(r.releasedOn) > today() ||
          !/^\d{4}-\d{2}-\d{2}$/.test(String(r.releasedOn)) ||
          !Number.isFinite(Date.parse(String(r.releasedOn))) ||
          new Date(String(r.releasedOn)).toISOString().slice(0, 10) !==
            r.releasedOn)
      )
        throw Error("A data de autorização deve estar entre a medição e hoje.");
    }
  }
  validate(kind, r, next);
  if (
    kind === "services" &&
    old &&
    num(r, "amount") <
      next.measurements
        .filter((m) => m.serviceId === r.id && m.status === "Aprovada")
        .reduce((a, m) => a + num(m, "amount"), 0)
  )
    throw Error("O contrato do serviço não pode ficar abaixo do já medido.");
  if (kind === "purchases") {
    const linked = next.entries.find((e) => e.purchaseId === r.id);
    if (linked && num(linked, "settled") > num(r, "amount"))
      throw Error("A compra não pode ficar abaixo do valor já pago.");
    if (r.status === "Cancelada" && linked && num(linked, "settled") > 0)
      throw Error("Estorne o pagamento antes de cancelar a compra.");
    if (linked) {
      Object.assign(linked, {
        name: r.name,
        workId: r.workId,
        serviceId: r.serviceId,
        amount: r.amount,
        due: r.due,
        party: r.party,
        status: r.status === "Cancelada" ? "Cancelado" : "Pendente",
      });
    } else if (r.status !== "Cancelada")
      next.entries.push({
        id: uid(),
        name: r.name,
        workId: r.workId,
        serviceId: r.serviceId,
        purchaseId: r.id,
        type: "Saída",
        amount: r.amount,
        settled: 0,
        date: r.date,
        due: r.due,
        party: r.party,
        category: "Materiais",
        status: "Pendente",
      });
  }
  const installments = kind === "entries" && !old ? num(r, "installments") : 1;
  if (installments > 1) {
    if (
      !Number.isInteger(installments) ||
      installments > 60 ||
      num(r, "settled") > 0
    )
      throw Error(
        "Parcelamento: informe de 1 a 60 parcelas e deixe a quitação em zero.",
      );
    if (r.purchaseId || r.measurementId)
      throw Error(
        "Cadastre parcelas vinculadas individualmente para preservar seus saldos.",
      );
    let rest = num(r, "amount");
    const part = Math.floor(rest / installments);
    for (let i = 0; i < installments; i++) {
      const d = new Date(String(r.due) + "T12:00:00");
      d.setDate(1);
      d.setMonth(d.getMonth() + i);
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      d.setDate(Math.min(last, Number(String(r.due).slice(8, 10))));
      const due = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      next.entries.push({
        ...r,
        id: uid(),
        name: `${r.name} (${i + 1}/${installments})`,
        amount: i === installments - 1 ? rest : part,
        due,
        installments: 1,
      });
      rest -= part;
    }
  } else {
    next[kind] = next[kind].filter((x) => x.id !== r.id);
    next[kind].push(r);
  }
  next.history.push({
    id: uid(),
    name:
      old &&
      kind === "services" &&
      (old.start !== r.start || old.end !== r.end || old.plan !== r.plan)
        ? "Reprogramação: " +
          r.name +
          " · " +
          old.start +
          " a " +
          old.end +
          " → " +
          r.start +
          " a " +
          r.end
        : `${old ? "Atualização" : "Cadastro"}: ${r.name}`,
    workId: kind === "works" ? r.id : r.workId,
    date: today(),
    author: user.name,
    previousPlan:
      old && kind === "services" && old.plan !== r.plan ? old.plan : undefined,
    type: kind === "services" ? "progress" : "change",
    serviceId: kind === "services" ? r.id : undefined,
    progress: kind === "services" ? r.progress : undefined,
  });
  return next;
}
export function deleteRecord(
  state: State,
  kind: Kind,
  row: Row,
  user: Row,
): State {
  if (
    (kind === "measurements" && row.sheetId) ||
    (kind === "works" &&
      state.measurements.some((x) => x.workId === row.id && x.sheetId))
  )
    throw Error(
      "Preserve o histórico dos boletins. Use cancelamento justificado.",
    );
  if (!can(user, kind + ".delete"))
    throw Error("Seu perfil não permite excluir.");
  const next = structuredClone(state);
  if (kind === "users" && row.id === user.id)
    throw Error("Não é possível excluir o perfil em uso.");
  if (
    kind === "users" &&
    row.role === "Administrador" &&
    next.users.filter((u) => u.role === "Administrador" && u.status === "Ativo")
      .length <= 1
  )
    throw Error("Mantenha um administrador ativo.");
  if (
    kind === "contacts" &&
    next.quotations.some((q) => q.supplierId === row.id)
  )
    throw Error("Este fornecedor possui cotações vinculadas.");
  if (kind === "budgets" && next.services.some((s) => s.budgetId === row.id))
    throw Error(
      "Este orçamento possui serviços vinculados. Seus dados de origem devem ser preservados.",
    );
  if (kind === "entries" && row.purchaseId)
    throw Error(
      "Este lançamento pertence a uma compra. Exclua pela área de compras.",
    );
  if (
    kind === "services" &&
    (next.measurements.some((m) => m.serviceId === row.id) ||
      next.entries.some((m) => m.serviceId === row.id) ||
      next.purchases.some((m) => m.serviceId === row.id) ||
      next.services.some((s) => s.dependencyId === row.id))
  )
    throw Error(
      "Remova ou desvincule os registros e dependências deste serviço antes de excluir.",
    );
  if (
    kind === "measurements" &&
    (next.entries.some((e) => e.measurementId === row.id) ||
      next.invoices.some((i) => i.measurementId === row.id))
  )
    throw Error(
      "Exclua os recebimentos e faturamentos vinculados antes da medição.",
    );
  if (kind === "purchases")
    next.entries = next.entries.filter((e) => e.purchaseId !== row.id);
  if (kind === "works") {
    for (const k of [
      "stock",
      "services",
      "measurements",
      "entries",
      "invoices",
      "purchases",
      "history",
      "budgets",
      "diaries",
    ] as const)
      next[k] = next[k].filter((r) => r.workId !== row.id);
    next.users = next.users.map((u) => ({
      ...u,
      workIds: String(u.workIds || "")
        .split(",")
        .filter((id) => id !== row.id)
        .join(","),
    }));
  }
  next[kind] = next[kind].filter((r) => r.id !== row.id);
  next.history.push({
    id: uid(),
    name: `Exclusão: ${row.name}`,
    workId: row.workId,
    date: today(),
    author: user.name,
  });
  return next;
}
export function duplicateRecord(
  state: State,
  kind: Kind,
  row: Row,
  user: Row,
): State {
  if (!["works", "services"].includes(kind))
    throw Error("Duplicação indisponível.");
  const copy = {
    ...row,
    id: "",
    name: row.name + " (cópia)",
    progress: 0,
    budgetId: "",
    realEnd: "",
    realStart: "",
  };
  let next = saveRecord(state, kind, copy, user);
  if (kind === "works") {
    const w = next.works[next.works.length - 1];
    const original = state.services.filter((s) => s.workId === row.id);
    const ids = Object.fromEntries(original.map((s) => [s.id, uid()]));
    next.services.push(
      ...original.map((s) => ({
        ...s,
        id: ids[s.id],
        workId: w.id,
        budgetId: "",
        progress: 0,
        realStart: "",
        realEnd: "",
        dependencyId: s.dependencyId ? ids[String(s.dependencyId)] || "" : "",
      })),
    );
    w.status = "Planejada";
  }
  return next;
}

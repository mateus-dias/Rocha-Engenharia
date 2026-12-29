import { money, type Row, type State, day, today, num, sum } from "./models";
export function planned(s: Row, at = today()): number {
  const points = String(s.plan || "")
    .split(";")
    .filter(Boolean)
    .map((p) => p.split(":"))
    .map(([date, value]) => ({ date, value: Number(value) }))
    .sort((a, b) => a.date.localeCompare(b.date));
  if (points.length) {
    let prev = { date: String(s.start), value: 0 };
    for (const p of points) {
      if (at < p.date) {
        const width = day(p.date) - day(prev.date);
        return Math.max(
          0,
          Math.min(
            100,
            prev.value +
              ((p.value - prev.value) * Math.max(0, day(at) - day(prev.date))) /
                Math.max(width, 1),
          ),
        );
      }
      prev = p;
    }
    return prev.value;
  }
  const start = day(String(s.start)),
    end = day(String(s.end));
  return Math.max(
    0,
    Math.min(100, ((day(at) - start) / Math.max(1, end - start)) * 100),
  );
}
export function serviceStatus(s: Row, at = today()) {
  if (num(s, "progress") >= 100)
    return s.realEnd && s.realEnd > s.end!
      ? "Concluído com atraso"
      : "Concluído no prazo";
  if (String(s.end) < at) return "Atrasado";
  if (num(s, "progress") + 10 < planned(s, at)) return "Atenção";
  return "No prazo";
}
export function serviceBalance(s: Row, state: State) {
  const measurements = state.measurements.filter(
    (m) => m.serviceId === s.id && m.status === "Aprovada",
  );
  const ids = new Set(measurements.map((m) => m.id));
  const measured = sum(measurements),
    received = sum(
      state.entries.filter(
        (e) =>
          e.type === "Entrada" &&
          e.status !== "Cancelado" &&
          ids.has(String(e.measurementId)),
      ),
      "settled",
    );
  return {
    contracted: num(s, "amount"),
    measured,
    received,
    invoiced: sum(
      state.invoices.filter((i) => ids.has(String(i.measurementId))),
    ),
    unmeasured: num(s, "amount") - measured,
    measuredUnreceived: Math.max(0, measured - received),
    contractedUnreceived: Math.max(0, num(s, "amount") - received),
  };
}
export function reviewServices(allowed: State) {
  return allowed.services.filter(
    (s) =>
      !s.budgetId &&
      s.name.trim().toUpperCase() === "CRONOGRAMA" &&
      !num(s, "progress") &&
      num(s, "amount") > 0 &&
      allowed.budgets.some(
        (b) =>
          b.workId === s.workId &&
          num(b, "amount") === num(s, "amount") &&
          allowed.services
            .filter((x) => x.workId === s.workId && x.budgetId === b.id)
            .reduce(
              (a, x) => a + Number(x.originalScheduleAmount ?? x.amount ?? 0),
              0,
            ) === num(s, "amount"),
      ) &&
      !allowed.purchases.some((x) => x.serviceId === s.id) &&
      !allowed.entries.some((x) => x.serviceId === s.id) &&
      !allowed.services.some((x) => x.dependencyId === s.id) &&
      !allowed.measurements.some((m) => m.serviceId === s.id),
  );
}
export function activeServices(state: State) {
  const skip = new Set(reviewServices(state));
  return state.services.filter((s) => !skip.has(s));
}
export function stats(state: State, works = state.works, at = today()) {
  const ids = new Set(works.map((w) => w.id)),
    services = activeServices(state).filter((s) => ids.has(String(s.workId))),
    measurements = state.measurements.filter(
      (m) => ids.has(String(m.workId)) && m.status === "Aprovada",
    ),
    entries = state.entries.filter(
      (e) => ids.has(String(e.workId)) && e.status !== "Cancelado",
    ),
    incoming = entries.filter((e) => e.type === "Entrada"),
    outgoing = entries.filter((e) => e.type === "Saída"),
    contracted = sum(works, "amount"),
    received = sum(incoming, "settled"),
    paid = sum(outgoing, "settled"),
    cost = sum(works, "budget"),
    weight = sum(services);
  const physical = (key: string) =>
    weight
      ? services.reduce(
          (a, s) =>
            a +
            num(s, "amount") *
              (key === "planned" ? planned(s, at) : num(s, "progress")),
          0,
        ) / weight
      : 0;
  return {
    contracted,
    measured: sum(measurements),
    released: sum(measurements.filter((x) => x.release === "Liberado")),
    contractBalance: contracted - sum(measurements),
    measuredPercent: contracted ? (100 * sum(measurements)) / contracted : 0,
    invoiced: sum(state.invoices.filter((i) => ids.has(String(i.workId)))),
    received,
    paid,
    pending: Math.max(0, contracted - received),
    payable: sum(outgoing) - paid,
    cash: received - paid,
    budget: cost,
    budgetKnown: works.every((w) => w.budgetDefined !== false),
    committed: sum(outgoing),
    forecast: contracted - cost,
    result: received - paid,
    planned: physical("planned"),
    progress: physical("progress"),
    services,
    entries,
    incoming,
    outgoing,
  };
}
export function workStatus(w: Row, state: State, at = today()) {
  if (
    ["Concluída", "Cancelada", "Paralisada", "Planejada"].includes(
      String(w.status),
    )
  )
    return String(w.status);
  const ss = activeServices(state).filter((s) => s.workId === w.id);
  if (String(w.end) < at || ss.some((s) => serviceStatus(s, at) === "Atrasado"))
    return "Atrasada";
  if (ss.some((s) => serviceStatus(s, at) === "Atenção")) return "Em atenção";
  return "No prazo";
}
export const permissionKeys = [
  "works.create",
  "works.edit",
  "works.delete",
  "stock.create",
  "stock.edit",
  "stock.delete",
  "services.create",
  "services.edit",
  "services.delete",
  "measurements.create",
  "measurements.edit",
  "measurements.delete",
  "invoices.create",
  "invoices.edit",
  "invoices.delete",
  "entries.create",
  "entries.edit",
  "entries.delete",
  "purchases.create",
  "purchases.edit",
  "purchases.delete",
  "users.create",
  "users.edit",
  "users.delete",
  "contacts.create",
  "contacts.edit",
  "contacts.delete",
  "export",
  "settings",
  "budgets.create",
  "budgets.edit",
  "budgets.delete",
  "diaries.create",
  "diaries.edit",
  "diaries.delete",
  "quotations.create",
  "quotations.edit",
  "quotations.delete",
];
export function defaults(role: string) {
  if (role === "Administrador") return permissionKeys;
  const modules =
    role === "Gestor"
      ? [
          "works",
          "services",
          "measurements",
          "contacts",
          "budgets",
          "diaries",
          "quotations",
        ]
      : role === "Engenheiro"
        ? ["services", "measurements", "diaries"]
        : role === "Financeiro"
          ? ["entries", "invoices", "measurements"]
          : role === "Compras"
            ? ["purchases", "contacts", "quotations"]
            : [];
  return permissionKeys.filter(
    (p) =>
      modules.some((m) => p.startsWith(m + ".")) ||
      (p === "export" && role !== "Cliente"),
  );
}
export function can(user: Row, action: string) {
  return (
    user.role === "Administrador" ||
    String(user.permissions || "")
      .split(",")
      .includes(action)
  );
}
export function validate(kind: string, r: Row, state: State) {
  if (!r.name.trim()) throw Error("Informe a descrição ou nome.");
  for (const key of ["amount", "budget", "unitPrice", "settled"])
    if (r[key] !== undefined && !Number.isSafeInteger(Number(r[key])))
      throw Error(
        "Informe valores monetários válidos com até duas casas decimais.",
      );
  for (const key of [
    "start",
    "end",
    "date",
    "due",
    "paidDate",
    "realStart",
    "realEnd",
    "delivery",
    "realDelivery",
  ])
    if (r[key]) {
      const v = String(r[key]);
      const d = new Date(v + "T12:00:00");
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(v) ||
        Number.isNaN(d.getTime()) ||
        d.getFullYear() !== Number(v.slice(0, 4)) ||
        d.getMonth() + 1 !== Number(v.slice(5, 7)) ||
        d.getDate() !== Number(v.slice(8, 10))
      )
        throw Error("Confira as datas informadas.");
    }

  for (const key of ["amount", "budget", "quantity", "unitPrice", "settled"])
    if (
      r[key] !== undefined &&
      (!Number.isFinite(Number(r[key])) || Number(r[key]) < 0)
    )
      throw Error("Valores e quantidades devem ser positivos.");
  if (r.start && r.end && r.end < r.start)
    throw Error("A data final deve ser igual ou posterior à inicial.");
  if (
    r.progress !== undefined &&
    (num(r, "progress") < 0 || num(r, "progress") > 100)
  )
    throw Error("O andamento deve estar entre 0 e 100%.");
  if (kind === "stock") {
    if (
      (state.stock || []).some(
        (x) =>
          x.id !== r.id &&
          x.workId === r.workId &&
          x.name.trim().toLowerCase() === r.name.trim().toLowerCase() &&
          String(x.unit).trim().toLowerCase() ===
            String(r.unit).trim().toLowerCase(),
      )
    )
      throw Error(
        "Este material/unidade já possui saldo nesta obra. Atualize o registro existente.",
      );
    if (!state.works.some((w) => w.id === r.workId))
      throw Error("Selecione a obra do almoxarifado.");
    for (const key of ["quantity", "reserved", "leadDays"])
      if (
        r[key] !== undefined &&
        (!Number.isFinite(Number(r[key])) || Number(r[key]) < 0)
      )
        throw Error("Saldo, reserva e prazo devem ser positivos.");
    if (num(r, "reserved") > num(r, "quantity"))
      throw Error("A reserva não pode superar o saldo físico.");
    if (!r.unit) throw Error("Informe a unidade do material.");
  }
  if (kind === "quotations") {
    if (
      !state.contacts.some(
        (c) => c.id === r.supplierId && c.type === "Fornecedor",
      )
    )
      throw Error("Selecione um fornecedor cadastrado.");
    if (num(r, "quantity") <= 0 || num(r, "unitPrice") <= 0)
      throw Error("Informe quantidade e preço maiores que zero.");
    if (!Number.isSafeInteger(num(r, "freight")) || num(r, "freight") < 0)
      throw Error("Confira o frete informado.");
    if (r.validUntil && r.date && r.validUntil < r.date)
      throw Error("A validade não pode ser anterior à cotação.");
  }
  if (
    ["budgets", "diaries"].includes(kind) &&
    !state.works.some((w) => w.id === r.workId)
  )
    throw Error("Selecione uma obra válida.");
  if (kind === "diaries") {
    try {
      const photos = JSON.parse(String(r.photos || "[]"));
      if (
        !Array.isArray(photos) ||
        photos.length > 8 ||
        photos.some(
          (p) =>
            typeof p.data !== "string" ||
            !/^data:image\/(png|jpeg);base64,[a-zA-Z0-9+/=]+$/.test(p.data) ||
            p.data.length > 2500000 ||
            !(p.width > 0 && p.height > 0) ||
            typeof p.caption !== "string" ||
            p.caption.length > 1000,
        )
      )
        throw Error();
    } catch {
      throw Error("As fotos do diário são inválidas ou excedem o limite.");
    }

    if (!r.date) throw Error("Informe a data do diário.");
    if (!String(r.activities || "").trim())
      throw Error("Descreva as atividades realizadas.");
    if (num(r, "workforce") < 0 || !Number.isInteger(num(r, "workforce")))
      throw Error("Informe uma quantidade inteira de pessoas.");
  }
  if (kind === "services") {
    if (!state.works.some((w) => w.id === r.workId))
      throw Error("Selecione uma obra válida.");
    if (r.dependencyId === r.id)
      throw Error("Um serviço não pode depender dele mesmo.");
    let dep = state.services.find((s) => s.id === r.dependencyId);
    const seen = new Set([r.id]);
    while (dep) {
      if (seen.has(dep.id)) throw Error("As dependências formam um ciclo.");
      seen.add(dep.id);
      if (String(r.start) < String(dep.end))
        throw Error("Inicie o serviço após o término da dependência.");
      dep = state.services.find((s) => s.id === dep!.dependencyId);
    }
    const points = String(r.plan || "")
      .split(";")
      .filter(Boolean);
    let prev = -1;
    let prevDate = "";
    for (const p of points) {
      const [d, n] = p.split(":");
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(d) ||
        !Number.isFinite(Number(n)) ||
        Number(n) < prev ||
        Number(n) > 100 ||
        d < prevDate ||
        d < String(r.start) ||
        d > String(r.end)
      )
        throw Error(
          "Curva planejada inválida. Use datas crescentes dentro do serviço e percentuais acumulados de 0 a 100.",
        );
      prev = Number(n);
      prevDate = d;
    }
  }
  if (
    ["measurements", "invoices", "entries", "purchases"].includes(kind) &&
    !state.works.some((w) => w.id === r.workId)
  )
    throw Error("Selecione uma obra válida.");
  if (
    r.serviceId &&
    !state.services.some((s) => s.id === r.serviceId && s.workId === r.workId)
  )
    throw Error("O serviço deve pertencer à obra selecionada.");
  if (
    ["measurements", "invoices", "entries", "purchases"].includes(kind) &&
    num(r, kind === "purchases" ? "quantity" : "amount") <= 0
  )
    throw Error("Informe um valor ou quantidade maior que zero.");
  if (kind === "measurements") {
    if (
      r.release === "Liberado" &&
      (r.status !== "Aprovada" || num(r, "amount") <= 0)
    )
      throw Error(
        "Para liberar, aprove a medição e informe um valor positivo.",
      );
    const s = state.services.find((s) => s.id === r.serviceId);
    if (!s) throw Error("Selecione um serviço.");
    const used = sum(
      state.measurements.filter(
        (m) => m.serviceId === s.id && m.id !== r.id && m.status === "Aprovada",
      ),
    );
    const available = num(s, "amount") - used;
    if (
      !["Rascunho", "Rejeitada", "Cancelada"].includes(String(r.status)) &&
      num(r, "amount") > available
    )
      throw Error(
        "A medição ultrapassa o contratado de " +
          money(num(s, "amount")) +
          ". Aprovado: " +
          money(used) +
          ". Saldo: " +
          money(available) +
          ". Pedido: " +
          money(num(r, "amount")) +
          ". Excesso: " +
          money(num(r, "amount") - available) +
          ". Use Total esperado para um boletim com vários serviços.",
      );
    if (
      state.measurements.some(
        (m) =>
          m.id !== r.id && m.serviceId === r.serviceId && m.name === r.name,
      )
    )
      throw Error("Já existe uma medição com esse número neste serviço.");
    if (
      r.status !== "Aprovada" &&
      (state.entries.some((e) => e.measurementId === r.id) ||
        state.invoices.some((e) => e.measurementId === r.id))
    )
      throw Error(
        "Mantenha aprovada a medição vinculada a faturamentos ou recebimentos.",
      );
    const paid = sum(
      state.entries.filter(
        (e) => e.measurementId === r.id && e.status !== "Cancelado",
      ),
    );
    if (num(r, "amount") < paid)
      throw Error(
        "A medição não pode ficar abaixo dos recebimentos vinculados.",
      );
    if (
      sum(state.invoices.filter((i) => i.measurementId === r.id)) >
      num(r, "amount")
    )
      throw Error("A medição não pode ficar abaixo do valor faturado.");
  }
  if (kind === "entries") {
    if (r.status === "Cancelado" && num(r, "settled") > 0)
      throw Error("Estorne a quitação antes de cancelar o lançamento.");
    if (num(r, "settled") > num(r, "amount"))
      throw Error("O valor quitado não pode superar o total.");
    if (num(r, "settled") > 0 && !r.paidDate)
      throw Error("Informe a data do pagamento ou recebimento.");
    if (r.type !== "Entrada" && r.type !== "Saída")
      throw Error("Selecione entrada ou saída.");
    if (r.measurementId) {
      const m = state.measurements.find(
        (m) => m.id === r.measurementId && m.workId === r.workId,
      );
      if (
        !m ||
        m.status !== "Aprovada" ||
        r.type !== "Entrada" ||
        (r.serviceId && r.serviceId !== m.serviceId)
      )
        throw Error("Vincule uma medição válida a uma entrada.");
      if (
        sum(
          state.entries.filter(
            (e) =>
              e.measurementId === m.id &&
              e.id !== r.id &&
              e.status !== "Cancelado",
          ),
        ) +
          num(r, "amount") >
        num(m, "amount")
      )
        throw Error("Os recebimentos previstos ultrapassam o valor medido.");
    }
  }
  if (kind === "invoices") {
    const m = state.measurements.find(
      (m) => m.id === r.measurementId && m.workId === r.workId,
    );
    if (!m || m.status !== "Aprovada")
      throw Error("Selecione uma medição aprovada da obra.");
    if (
      sum(
        state.invoices.filter((i) => i.id !== r.id && i.measurementId === m.id),
      ) +
        num(r, "amount") >
      num(m, "amount")
    )
      throw Error("O faturamento ultrapassa a medição.");
  }
  if (
    kind === "users" &&
    state.users.some(
      (u) =>
        u.id !== r.id &&
        String(u.email).toLowerCase() === String(r.email).toLowerCase(),
    )
  )
    throw Error("Este e-mail já está cadastrado.");
}

export function matchesSchedule(
  state: State,
  s: Row,
  filter: string,
  at = today(),
) {
  const progress = num(s, "progress"),
    ms = state.measurements.filter((m) => m.serviceId === s.id),
    approved = ms.filter((m) => m.status === "Aprovada");
  switch (filter) {
    case "Atrasados":
      return serviceStatus(s, at) === "Atrasado";
    case "Em atenção":
      return serviceStatus(s, at) === "Atenção";
    case "Próximos 7 dias":
    case "Próximos 15 dias":
      return (
        progress < 100 &&
        String(s.end) >= at &&
        day(String(s.start)) - day(at) <= (filter.includes("7") ? 7 : 15)
      );
    case "A medir":
      return Math.round((num(s, "amount") * progress) / 100) > sum(approved);
    case "A aprovar":
      return ms.some((m) => m.status === "Rascunho");
    case "A liberar":
      return approved.some((m) => m.release !== "Liberado");
    case "Liberados":
      return approved.some((m) => m.release === "Liberado");
    case "Concluídos":
      return progress >= 100;
    default:
      return true;
  }
}

import { z } from "zod";
import { type State, type Row, num, sum, money, uid, today } from "./models";
import { activeServices, can, validate } from "./rules";
import { accessibleState } from "./access";
const iso = z.string().date();
const schema = z.object({
  id: z.string(),
  workId: z.string().min(1),
  name: z.string().trim().min(1).max(80),
  from: iso,
  to: iso,
  date: iso,
  status: z.enum(["Rascunho", "Aprovada", "Cancelada", "Rejeitada"]),
  release: z.enum(["Pendente", "Liberado"]),
  releasedOn: z.string(),
  notes: z.string().max(2000),
  expected: z.string(),
  lines: z
    .array(
      z.object({
        serviceId: z.string(),
        mode: z.enum(["period", "total", "qty", "cash", "linear"]),
        input: z.string().max(40),
      }),
    )
    .min(1)
    .max(1000),
});
export type Sheet = z.infer<typeof schema>;
export type Line = Sheet["lines"][number];
export function decimal(v: string, digits = 6) {
  let t = v.trim();
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replaceAll(".", "");
  if (
    !/^\d+([.,]\d+)?$/.test(t) ||
    (t.split(/[.,]/)[1] || "").length > digits ||
    !Number.isSafeInteger(
      Math.round(Number(t.replace(",", ".")) * 10 ** digits),
    )
  )
    throw Error(
      "Informe um número positivo com até " +
        digits +
        " casas decimais, sem separador de milhar.",
    );
  return Number(t.replace(",", "."));
}
const round = (v: number) => Math.round(v * 1e6) / 1e6;
export function balance(s: Row, ms: Row[]) {
  const approved = ms.filter(
    (x) => x.serviceId === s.id && x.status === "Aprovada",
  );
  const used = sum(approved),
    cap = num(s, "amount"),
    left = cap - used;
  const prior = round(sum(approved, "percent")),
    units = round(sum(approved, "quantity"));
  return {
    used,
    cap,
    left,
    prior,
    units,
    unknown: approved.some((x) => !x.sheetId || x.mode === "cash"),
  };
}
export function compute(s: Row, ms: Row[], l: Line) {
  const { used, cap, left, prior, units, unknown } = balance(s, ms);
  const cash = l.mode === "cash" || l.mode === "linear",
    q = num(s, "quantity"),
    v = decimal(l.input, cash ? 2 : 6);
  if (!cap || left <= 0) throw Error("Serviço sem saldo financeiro.");
  if (!cash && unknown)
    throw Error(
      "Há medições financeiras ou antigas sem base física conciliada. Confira o histórico e use apenas valor financeiro.",
    );
  if (l.mode === "qty" && !q)
    throw Error("Quantidade contratada não disponível.");
  const pct =
    l.mode === "cash"
      ? 0
      : l.mode === "linear"
        ? ((v * 100) / cap) * 100
        : l.mode === "qty"
          ? (v / q) * 100
          : l.mode === "total"
            ? v - prior
            : v;
  const acc =
    l.mode === "qty"
      ? round((round(units + v) / q) * 100)
      : l.mode === "linear"
        ? round(((used + Math.round(v * 100)) / cap) * 100)
        : round(prior + pct);
  const percent = round(acc - prior);
  if (l.mode === "qty" && acc === 100 && round(units + v) !== q)
    throw Error("Confira a precisão da quantidade restante.");
  const quantity =
    l.mode === "qty"
      ? v
      : acc === 100
        ? round(q - units)
        : round((q * acc) / 100 - units);
  if (!cash && (percent <= 0 || acc > 100 || round(quantity + units) > q))
    throw Error(
      "Executado anterior: " +
        prior +
        "%. Restam " +
        round(100 - prior) +
        "% deste serviço.",
    );
  const amount = cash
    ? Math.round(v * 100)
    : acc === 100
      ? left
      : (l.mode === "qty"
          ? Math.round((cap * round(units + v)) / q)
          : Math.round((cap * acc) / 100)) - used;
  if (amount > left)
    throw Error(
      "Contrato " +
        money(cap) +
        " · aprovado " +
        money(used) +
        " · saldo " +
        money(left) +
        " · pedido " +
        money(amount) +
        " · excesso " +
        money(amount - left) +
        ". Se for o total do boletim, use Total esperado e inclua os demais serviços.",
    );
  if (
    l.mode !== "cash" &&
    ((amount === left) !== (acc === 100) || percent <= 0 || quantity < 0)
  )
    throw Error(
      "Precisão insuficiente para conciliar saldo físico e financeiro. Revise a quantidade ou o valor.",
    );
  if (amount <= 0)
    throw Error("O valor do período deve ser de pelo menos um centavo.");
  if (
    l.mode === "linear" &&
    (unknown || acc > 100 || round(quantity + units) > q)
  )
    throw Error(
      "Base física incompatível. Use valor financeiro sem equivalência.",
    );
  return { amount, percent, quantity, acc, remaining: left - amount };
}
const key = (v: string) =>
  v
    .trim()
    .toUpperCase()
    .replace(/^0+(?=\d)/, "");
export function commitSheet(state: State, input: unknown, user: Row) {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw Error("Confira número, datas, situação e itens do boletim.");
  const b = parsed.data,
    view = accessibleState(state, user),
    w = view.works.find((x) => x.id === b.workId);
  if (!w || !can(user, b.id ? "measurements.edit" : "measurements.create"))
    throw Error("Sem permissão para esta obra ou medição.");
  const old = b.id ? state.measurements.filter((x) => x.sheetId === b.id) : [],
    first = old[0];
  if (
    b.id &&
    (!first ||
      old.some(
        (x) =>
          x.workId !== b.workId ||
          x.status === "Cancelada" ||
          x.status === "Rejeitada",
      ))
  )
    throw Error("Boletim indisponível ou encerrado.");
  const previous = state.measurements.filter((x) => !old.includes(x));
  if (
    previous.some((x) => x.workId === b.workId && key(x.name) === key(b.name))
  )
    throw Error(
      "Número já usado nesta obra. Abra o boletim existente ou escolha outro número.",
    );
  if (b.from > b.to || b.to > b.date || b.date > today())
    throw Error("Início ≤ fim do período ≤ data de medição ≤ hoje.");
  const stop = b.status === "Cancelada" || b.status === "Rejeitada";
  if (
    stop &&
    (!first ||
      !b.notes.trim() ||
      !can(user, "measurements.delete") ||
      (b.status === "Rejeitada" && first.status !== "Rascunho"))
  )
    throw Error(
      "Para encerrar, informe o motivo e confira as permissões. Rejeite somente rascunhos.",
    );
  const release = b.release === "Liberado";
  if (
    release &&
    (b.status !== "Aprovada" ||
      !iso.safeParse(b.releasedOn).success ||
      b.releasedOn < b.date ||
      b.releasedOn > today())
  )
    throw Error("Aprove antes de liberar. Autorização entre a medição e hoje.");
  const locked = first?.status === "Aprovada";
  if (
    locked &&
    (b.status === "Rascunho" ||
      b.name !== first.name ||
      b.date !== first.date ||
      b.from !== first.from ||
      b.to !== first.to)
  )
    throw Error("Boletim aprovado: cancele com justificativa para retificar.");
  if ((locked || stop) && old.length !== b.lines.length)
    throw Error("Itens protegidos.");
  const linked = [...state.entries, ...state.invoices].some((e) =>
    old.some((x) => x.id === e.measurementId),
  );
  if (linked && (stop || (!release && first.release === "Liberado")))
    throw Error(
      "Existem vínculos financeiros. Concilie os documentos antes de estornar.",
    );
  if (
    locked &&
    !stop &&
    first.release === "Liberado" &&
    release &&
    first.releasedOn !== b.releasedOn &&
    !b.notes.trim()
  )
    throw Error("Justifique a alteração da autorização.");
  const next = {
    ...state,
    measurements: [...previous],
    services: [...state.services],
    history: [...state.history],
  };
  const sheetId = b.id || uid(),
    items: Row[] = [],
    seen = new Set<string>(),
    services = activeServices(state);
  for (const line of b.lines) {
    const s = services.find(
      (x) => x.id === line.serviceId && x.workId === w.id,
    );
    if (!s || seen.has(s.id))
      throw Error("Serviço repetido, em revisão ou fora da obra.");
    seen.add(s.id);
    const prior = old.find((x) => x.serviceId === s.id);
    if (
      (locked || stop) &&
      (!prior || prior.input !== line.input || prior.mode !== line.mode)
    )
      throw Error("Não altere itens já aprovados ou em encerramento.");
    const others = previous.filter(
      (x) => x.serviceId === s.id && x.status === "Aprovada",
    );
    if (!locked && !stop && others.some((x) => String(x.to || x.date) > b.to))
      throw Error(s.name + ": existe aprovação posterior. Confira o período.");
    if (
      stop &&
      locked &&
      others.some(
        (x) =>
          String(x.to || x.date) > b.to ||
          (String(x.to || x.date) === b.to &&
            num(x, "sequence") > num(prior!, "sequence")),
      )
    )
      throw Error("Revise primeiro as medições posteriores deste serviço.");
    const calc = locked || stop ? prior! : compute(s, others, line);
    const r: Row = {
      sequence: locked
        ? prior?.sequence
        : others.reduce((a, x) => Math.max(a, num(x, "sequence")), 0) + 1,
      id: prior?.id || uid(),
      sheetId,
      name: b.name,
      workId: w.id,
      from: b.from,
      to: b.to,
      date: b.date,
      status: b.status,
      release: b.release,
      releasedOn: release ? b.releasedOn : "",
      notes: b.notes,
      expected: b.expected,
      ...line,
      quantity: calc.quantity,
      percent: calc.percent,
      amount: calc.amount,
    };
    validate("measurements", r, next);
    items.push(r);
    next.measurements.push(r);
    if (
      ((!locked && b.status === "Aprovada") || (locked && stop)) &&
      line.mode !== "cash"
    ) {
      const target = round(
        sum(others, "percent") + (stop ? 0 : num(r, "percent")),
      );
      const base = s.beforeMeasured ?? s.progress ?? 0;
      const progress = Math.max(Number(base), target);
      const service = {
        ...s,
        beforeMeasured: base,
        progress,
        realEnd:
          progress === 100 ? s.realEnd || b.to : s.realEndBeforeMeasure || "",
        realEndBeforeMeasure: s.realEndBeforeMeasure ?? s.realEnd ?? "",
      };
      next.services[next.services.indexOf(s)] = service;
      next.history.push({
        id: uid(),
        workId: w.id,
        serviceId: s.id,
        type: "progress",
        progress,
        date: stop ? today() : b.to,
        name: "Execução medida: " + s.name + " · " + progress + "%",
        author: user.name,
      });
    }
  }
  const total = sum(items);
  if (
    b.status === "Aprovada" &&
    b.expected.trim() &&
    Math.round(decimal(b.expected, 2) * 100) !== total
  )
    throw Error(
      "Total esperado diferente da soma dos itens. Confira antes de aprovar.",
    );
  if (
    b.status === "Aprovada" &&
    !locked &&
    sum(
      next.measurements.filter(
        (x) => x.workId === w.id && x.status === "Aprovada",
      ),
    ) > num(w, "amount")
  )
    throw Error("Total acima do contrato da obra. Confira saldos e aditivos.");
  next.history.push({
    id: uid(),
    workId: w.id,
    name:
      "Boletim " +
      b.name +
      " · " +
      b.status +
      " · " +
      b.release +
      " · " +
      money(total),
    sheetId,
    date: today(),
    author: user.name,
    previousItems: JSON.stringify(
      old.map((x) => [
        x.id,
        x.serviceId,
        x.amount,
        x.percent,
        x.quantity,
        x.status,
        x.release,
        x.releasedOn,
        x.mode,
        x.input,
      ]),
    ),
    previousNotes: first?.notes,
  });
  return next;
}

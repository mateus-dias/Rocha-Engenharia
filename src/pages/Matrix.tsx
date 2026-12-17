import { addMonths } from "../imports/budget";
import { useState } from "react";
import { useApp } from "../app-context";
import { type Row, num, money, sum, date } from "../domain/models";
import { planned, reviewServices, serviceStatus } from "../domain/rules";
export function spread(s: Row, dates: string[]) {
  let prev = 0;
  return dates.map((d, i) => {
    const end =
      i === dates.length - 1 && d >= String(s.end)
        ? num(s, "amount")
        : Math.round((num(s, "amount") * planned(s, d)) / 100);
    const part = end - prev;
    prev = end;
    return part;
  });
}
export default function Matrix({ rows }: { rows: Row[] }) {
  const { allowed, open, can } = useApp(),
    [preferExcel, toggle] = useState(true),
    [expanded, set] = useState<string[]>([]);
  if (!rows.length) return <p>Nenhum serviço neste filtro.</p>;
  const review = reviewServices(allowed);
  rows = rows.filter((s) => !review.includes(s));
  const timeline = allowed.services
    .filter((s) => !review.includes(s))
    .filter((s) => s.start && s.end);
  if (!timeline.length) return <p>Informe datas nos serviços.</p>;
  let first = timeline.map((r) => String(r.start)).sort()[0],
    last = timeline
      .map((r) => String(r.end))
      .sort()
      .at(-1)!;
  const start = new Date(first + "T00:00:00Z");
  const dates: string[] = [];
  for (let i = 1; i <= 600; i++) {
    const d = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1),
    );
    d.setUTCDate(
      Math.min(
        start.getUTCDate(),
        new Date(
          Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
        ).getUTCDate(),
      ),
    );
    dates.push(d.toISOString().slice(0, 10));
    if (dates.at(-1)! >= last) break;
  }
  const source = new Map<string, number[]>();
  const headers = new Map<string, string>();
  for (const b of allowed.budgets) {
    try {
      const book = JSON.parse(String(b.sourceSnapshot));
      const finance = book.sheets.find(
        (x: any) =>
          x.rows?.[4]?.[5]?.value == 1 && x.rows?.[5]?.[5]?.value === "R$",
      );
      if (finance)
        for (const r of finance.rows.slice(5)) {
          const key = String(r[0]?.value ?? "").trim();
          if (!/^\d+(\.\d+)?$/.test(key) || typeof r[4]?.value !== "number")
            continue;
          const vals = [
            r[4].value,
            ...Array.from({ length: 12 }, (_, i) => r[6 + i * 2]?.value),
          ];
          if (vals.every((n) => typeof n === "number" || n === "-"))
            source.set(
              b.id + ":" + key,
              vals.map((n) => Math.round((n === "-" ? 0 : n) * 100)),
            );
        }
      const sheet = book.sheets.find((x: any) => x.name === b.sourceSheet);
      for (const r of sheet.rows) {
        const key = String(r[0]?.value);
        if (/^\d+(\.\d+)?$/.test(key) && r[3]?.value && !r[4]?.value)
          headers.set(b.id + ":" + key, String(r[3].value));
      }
    } catch {
      /* Orçamento manual */
    }
  }
  const compatible =
    source.size > 0 &&
    allowed.budgets.length === 1 &&
    Number(allowed.budgets[0].months) === 12 &&
    !!allowed.budgets[0].start &&
    rows.length === timeline.length &&
    rows.length === allowed.services.length - review.length &&
    rows.every((r) => r.budgetId === allowed.budgets[0].id) &&
    rows.length === Number(allowed.budgets[0].itemCount);
  const original = compatible && preferExcel;
  if (original) {
    first = String(allowed.budgets[0].start);
    dates.splice(
      0,
      dates.length,
      ...Array.from({ length: 12 }, (_, i) => addMonths(first, i + 1)),
    );
  }
  const releases = allowed.measurements.filter(
    (m) =>
      m.release === "Liberado" &&
      m.status === "Aprovada" &&
      rows.some((s) => s.id === m.serviceId),
  );
  const month = (m: Row) =>
    !m.releasedOn || String(m.releasedOn) < first
      ? -1
      : dates.findIndex(
          (d, i) =>
            String(m.releasedOn) < d ||
            (i === dates.length - 1 && m.releasedOn === d),
        );
  const outside = sum(releases.filter((m) => month(m) < 0));
  const groups = new Map<string, Map<string, Row[]>>();
  const values = new Map<string, number[]>(),
    released = new Map<string, number>();
  for (const m of allowed.measurements)
    if (m.release === "Liberado" && m.status === "Aprovada")
      released.set(
        String(m.serviceId),
        (released.get(String(m.serviceId)) || 0) + num(m, "amount"),
      );
  for (const s of [...rows].sort((a, b) =>
    String(a.code || "").localeCompare(String(b.code || ""), "pt", {
      numeric: true,
    }),
  )) {
    const code = String(s.code || ""),
      parts = code.split("."),
      a = parts[0],
      b = parts.slice(0, 2).join("."),
      head = headers.get(s.budgetId + ":" + a);
    const parent = head
        ? a + " · " + head
        : parts.length > 2
          ? "Grupo " + a
          : "Serviços",
      child =
        (parts.length > 2 ? b + " · " : "") +
        (headers.get(s.budgetId + ":" + b) || s.stage || "Sem etapa");
    if (!groups.has(parent)) groups.set(parent, new Map());
    const map = groups.get(parent)!;
    if (!map.has(child)) map.set(child, []);
    map.get(child)!.push(s);
    values.set(s.id, spread(s, dates));
  }
  function line(key: string, label: string, items: Row[], level: number) {
    const src =
      allowed.budgets.length === 1 &&
      dates.length === 12 &&
      rows.length === allowed.services.length - review.length &&
      original &&
      !(level === 2)
        ? source.get(items[0].budgetId + ":" + label.split(" ")[0])
        : undefined;
    const total = sum(items),
      paid = items.reduce((v, s) => v + (released.get(s.id) || 0), 0),
      leaf = level === 2,
      s = items[0];
    const ids = new Set(items.map((x) => x.id));
    const monthly = dates.map(() => 0);
    for (const m of releases)
      if (ids.has(String(m.serviceId)) && month(m) >= 0)
        monthly[month(m)] += num(m, "amount");
    const weight = (fn: (x: Row) => number) =>
      total
        ? items.reduce((v, x) => v + fn(x) * num(x, "amount"), 0) / total
        : items.reduce((v, x) => v + fn(x), 0) / items.length;
    const goal = weight((x) => planned(x)),
      done = weight((x) => num(x, "progress"));
    const late = items.filter((x) => serviceStatus(x) === "Atrasado").length;
    const status = late
      ? late + " em atraso"
      : done >= 100
        ? "Concluído"
        : items.some((x) => serviceStatus(x) === "Atenção")
          ? "Atenção"
          : done > goal
            ? "Adiantado"
            : done < goal
              ? "Abaixo do plano"
              : "No prazo";
    return (
      <tr key={key} className={"lvl" + level}>
        <td style={{ paddingLeft: 8 + level * 12 }}>
          {leaf ? (
            <>
              <b>{label}</b>
              <small style={{ display: "block" }}>
                {date(s.start)} – {date(s.end)} · {s.progress || 0}% executado
              </small>
              {can("services.edit") && (
                <button onClick={() => open("services", s)}>Editar</button>
              )}
              {can("measurements.create") && (
                <button
                  onClick={() =>
                    open("measurements", {
                      id: "",
                      name: "",
                      serviceId: s.id,
                      workId: s.workId,
                      status: "Rascunho",
                    })
                  }
                >
                  Medir
                </button>
              )}
            </>
          ) : (
            <button
              aria-expanded={expanded.includes(key)}
              onClick={() =>
                set(
                  expanded.includes(key)
                    ? expanded.filter((x) => x !== key)
                    : [...expanded, key],
                )
              }
            >
              {expanded.includes(key) ? "−" : "+"} {label} ({items.length})
            </button>
          )}
        </td>
        <td>
          {money(src?.[0] ?? total)}
          <small style={{ display: "block" }}>
            {src ? "Excel" : "Calculado"}
            {src && src[0] !== total ? " · atual " + money(total) : ""}
          </small>
        </td>
        <td
          style={{
            color: late ? "#ad211e" : done < goal ? "#955600" : "#086653",
          }}
        >
          {status}
          <small style={{ display: "block" }}>
            {goal.toFixed(1)}% → {done.toFixed(1)}%
          </small>
        </td>
        <td style={paid ? { background: "#d7f6e5", color: "#06583d" } : {}}>
          {paid
            ? "✓ " + (paid < total ? "Parcial " : "Liberado ") + money(paid)
            : "—"}
        </td>
        {dates.map((d, i) => {
          const n =
            src?.[i + 1] ?? items.reduce((v, x) => v + values.get(x.id)![i], 0);
          const delta = src
            ? n - items.reduce((a, x) => a + values.get(x.id)![i], 0)
            : 0;
          return (
            <td key={d} style={monthly[i] ? { background: "#d7f6e5" } : {}}>
              {n ? money(n) : "—"}
              {monthly[i] > 0 && (
                <small style={{ display: "block", color: "#06583d" }}>
                  ✓ Liberado {money(monthly[i])}
                </small>
              )}
              {delta !== 0 && (
                <small style={{ display: "block", color: "#805400" }}>
                  Cálculo: {money(n - delta)}
                </small>
              )}
            </td>
          );
        })}
      </tr>
    );
  }
  return (
    <section className="panel">
      {review.map((s) => (
        <details key={s.id}>
          <summary style={{ color: "#985008" }}>
            Revisar: {s.name} · {money(num(s, "amount"))} fora do total mensal
          </summary>
          <p>
            Este serviço avulso repete o valor integral do orçamento. O cadastro
            está preservado, fora dos indicadores de avanço e compras previstas.
            Confira a origem antes de alterar.
          </p>
          {can("services.edit") && (
            <button onClick={() => open("services", s)}>Revisar serviço</button>
          )}
        </details>
      ))}
      <style>
        {
          ".ro-matrix{max-height:59vh;overflow:auto}.ro-matrix table{width:max-content;min-width:100%;border-collapse:separate;border-spacing:0}.ro-matrix :is(td,th){padding:9px;text-align:right;white-space:nowrap;background:white}.ro-matrix .lvl0 td{background:#e8edf4;font-weight:700}.ro-matrix .lvl1 td{background:#f6f8fb}.ro-matrix :is(td,th):first-child{position:sticky;left:0;max-width:min(330px,44vw);white-space:normal;text-align:left;z-index:1;overflow-wrap:anywhere}.ro-matrix th{position:sticky;top:0;z-index:2}.ro-matrix th:first-child{z-index:3}.ro-matrix button{white-space:normal;text-align:left;padding:5px;font-size:12px;height:auto}"
        }
      </style>
      <p>
        {rows.length} serviços · {money(sum(rows))} · Clique em + para abrir.
        Verde indica liberação, não recebimento.
      </p>
      {compatible && (
        <div className="segmented">
          <button
            aria-pressed={original}
            className={original ? "active" : ""}
            onClick={() => toggle(true)}
          >
            Original do Excel
          </button>
          <button
            aria-pressed={!original}
            className={!original ? "active" : ""}
            onClick={() => toggle(false)}
          >
            Planejamento atual
          </button>
        </div>
      )}
      <p>
        {original
          ? "Grupos e etapas: valores da planilha. Abaixo de cada diferença aparece o cálculo atual no mesmo período. Reprogramações fora do período: consulte Planejamento atual. Serviços individuais são estimativas."
          : "Distribuição calculada pelo planejamento atual. A referência original requer um orçamento completo de 12 meses, sem filtros."}
      </p>
      {outside > 0 && (
        <p>
          Liberações sem data ou fora do período: {money(outside)}. Confira em
          Medições.
        </p>
      )}
      <div className="ro-matrix">
        <table>
          <thead>
            <tr>
              <th>Etapa / serviço</th>
              <th>Total</th>
              <th>Previsto → executado</th>
              <th>Liberação</th>
              {dates.map((d, i) => (
                <th key={d}>
                  Mês {i + 1}
                  <br />
                  desde {date(i ? dates[i - 1] : first)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...groups].flatMap(([g, map]) => [
              line(g, g, [...map.values()].flat(), 0),
              ...(expanded.includes(g)
                ? [...map].flatMap(([t, list]) => [
                    line(g + t, t, list, 1),
                    ...(expanded.includes(g + t)
                      ? list.map((s) =>
                          line(s.id, (s.code || "") + " " + s.name, [s], 2),
                        )
                      : []),
                  ])
                : []),
            ])}
          </tbody>
        </table>
      </div>
      <small>
        Avanço pelo plano vigente. Valores verdes pela data de autorização, não
        pela data de recebimento. Último período até {date(dates.at(-1))}.
      </small>
    </section>
  );
}

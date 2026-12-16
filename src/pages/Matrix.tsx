import { useState } from "react";
import { useApp } from "../app-context";
import { type Row, num, money, sum, date } from "../domain/models";
import { planned } from "../domain/rules";
export function spread(s: Row, dates: string[]) {
  let prev = 0;
  return dates.map((d, i) => {
    const end =
      i === dates.length - 1
        ? num(s, "amount")
        : Math.round((num(s, "amount") * planned(s, d)) / 100);
    const part = end - prev;
    prev = end;
    return part;
  });
}
export default function Matrix({ rows }: { rows: Row[] }) {
  const { allowed, open, can } = useApp(),
    [original, toggle] = useState(false),
    [expanded, set] = useState<string[]>([]);
  if (!rows.length) return <p>Nenhum serviço neste filtro.</p>;
  const review = allowed.services.filter(
    (s) =>
      !s.budgetId &&
      s.name.trim().toUpperCase() === "CRONOGRAMA" &&
      !num(s, "progress") &&
      num(s, "amount") > 0 &&
      allowed.budgets.some(
        (b) =>
          b.workId === s.workId &&
          num(b, "amount") === num(s, "amount") &&
          sum(allowed.services.filter((x) => x.budgetId === b.id)) ===
            num(s, "amount"),
      ) &&
      !allowed.measurements.some((m) => m.serviceId === s.id),
  );
  rows = rows.filter((s) => !review.includes(s));
  const timeline = allowed.services
    .filter((s) => !review.includes(s))
    .filter((s) => s.start && s.end);
  if (!timeline.length) return <p>Informe datas nos serviços.</p>;
  const first = timeline.map((r) => String(r.start)).sort()[0],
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
        <td>{money(src?.[0] ?? total)}</td>
        <td style={paid ? { background: "#d7f6e5", color: "#06583d" } : {}}>
          {paid
            ? "✓ " + (paid < total ? "Parcial " : "Liberado ") + money(paid)
            : "—"}
        </td>
        {dates.map((d, i) => {
          const n =
            src?.[i + 1] ?? items.reduce((v, x) => v + values.get(x.id)![i], 0);
          return <td key={d}>{n ? money(n) : "—"}</td>;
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
            está preservado e ainda pode afetar outros indicadores.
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
      {source.size > 0 &&
        allowed.budgets.length === 1 &&
        dates.length === 12 &&
        rows.length === allowed.services.length - review.length && (
          <label className="check-inline">
            <input
              type="checkbox"
              checked={original}
              onChange={(e) => toggle(e.target.checked)}
            />
            Comparar com Excel: valores originais dos grupos e etapas (12 meses)
          </label>
        )}
      {original && (
        <p>
          Referência da planilha financeira original nos grupos compatíveis.
          Serviços individuais e linhas sem referência seguem a curva do
          sistema; podem divergir por arredondamentos ou reprogramações.
        </p>
      )}
      <div className="ro-matrix">
        <table>
          <thead>
            <tr>
              <th>Etapa / serviço</th>
              <th>Total</th>
              <th>Liberação</th>
              {dates.map((d, i) => (
                <th key={d}>
                  Mês {i + 1}
                  <br />
                  até {date(d)}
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
        Distribuição calculada pela curva planejada ou estimativa linear desde{" "}
        {date(first)}. As liberações correspondem às medições, sem atribuição
        automática a um mês.
      </small>
    </section>
  );
}

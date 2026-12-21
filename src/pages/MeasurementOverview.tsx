import { useApp } from "../app-context";
import { type Row, num, sum, day, today, money, date } from "../domain/models";
import { stats, planned } from "../domain/rules";
import { addMonths } from "../imports/budget";
const pct = (v: number) => v.toFixed(2).replace(".", ",") + "%";
const closeDate = (r: Row) => String(r.to || r.date);
export default function MeasurementOverview() {
  const { allowed: db, open, can } = useApp();
  if (db.works.length !== 1) return null;
  const w = db.works[0],
    s = stats(db),
    now = today(),
    start = String(w.start),
    end = String(w.end);
  const approved = db.measurements.filter((x) => x.status === "Aprovada"),
    base = sum(s.services);
  const groups = new Map<string, Row[]>();
  for (const x of db.measurements) {
    const id = String(x.sheetId || x.id);
    groups.set(id, [...(groups.get(id) || []), x]);
  }
  const elapsed = day(now) - day(start),
    duration = day(end) - day(start);
  const months =
    [start, ...approved.map(closeDate)].sort()[0].slice(0, 7) + "-01";
  const last = [end, ...approved.map(closeDate)].sort().at(-1)!;
  const data: {
    a: string;
    b: string;
    goal: number;
    actual: number;
    paid: number;
    physical: number;
    target: number;
  }[] = [];
  let before = 0,
    paid = 0,
    physical = 0;
  const weight = new Map(s.services.map((x) => [x.id, num(x, "amount")]));
  for (let i = 0; i < 600 && months <= last; i++) {
    const a = addMonths(months, i);
    if (a > last) break;
    const b = addMonths(months, i + 1);
    const measured = approved.filter(
      (x) => closeDate(x) >= a && closeDate(x) < b,
    );
    const acc = s.services.reduce(
      (t, x) => t + Math.round((num(x, "amount") * planned(x, b)) / 100),
      0,
    );
    const actual = sum(measured);
    paid += actual;
    physical +=
      measured.reduce(
        (t, x) =>
          t +
          (x.sheetId && x.mode !== "cash"
            ? num(x, "percent") * (weight.get(String(x.serviceId)) || 0)
            : 0),
        0,
      ) / (base || 1);
    const target = (100 * acc) / (base || 1);
    data.push({ a, b, goal: acc - before, actual, paid, physical, target });
    before = acc;
  }
  const dates = [...new Set(approved.map(closeDate))].sort();
  const span = dates.length ? day(dates.at(-1)!) - day(start) : 0;
  const forecastDays =
    physical > 0 &&
    physical < 100 &&
    dates.length >= 2 &&
    span >= 7 &&
    approved.every((x) => x.sheetId && x.mode !== "cash")
      ? Math.ceil((span * 100) / physical)
      : 0;
  const forecast =
    forecastDays > elapsed && forecastDays < 36500
      ? new Date(Date.parse(start) + forecastDays * 86400000)
          .toISOString()
          .slice(0, 10)
      : "";
  return (
    <section className="panel">
      <h3>Boletins · {groups.size}</h3>
      <p>
        Contrato {money(s.contracted)} · aprovado {money(s.measured)} · saldo a
        medir {money(s.contracted - s.measured)} · avanço financeiro{" "}
        {pct((100 * s.measured) / (s.contracted || 1))}
      </p>
      <p>
        Liberado {money(sum(approved.filter((x) => x.release === "Liberado")))}{" "}
        · faturado {money(s.invoiced)} · recebido {money(s.received)}
      </p>
      <p>
        Tempo decorrido{" "}
        {duration > 0
          ? pct(Math.max(0, Math.min(100, (100 * elapsed) / duration)))
          : "—"}{" "}
        · prazo {date(w.end)} · {Math.max(0, Math.ceil(duration - elapsed))}{" "}
        dias até o prazo · execução informada {pct(s.progress)} · previsto hoje{" "}
        {pct(s.planned)}
      </p>
      <p>
        Projeção pelo ritmo médio físico aprovado:{" "}
        {forecast ? date(forecast) : "sem estimativa confiável"}. Não considera
        novas paralisações.
      </p>
      <details>
        <summary>Comparativo mensal e Curva S</summary>
        <p>
          Plano vigente por serviço em azul · físico aprovado acumulado em
          verde. Valores lançados no mês de encerramento do período, sem
          repartir por dias. A linha física exclui registros antigos e valores
          sem equivalência física.
        </p>
        <svg
          viewBox="0 0 620 156"
          style={{ width: "100%", maxHeight: 220 }}
          aria-label="Curva S de execução física medida"
        >
          {[0, 50, 100].map((n) => (
            <g key={n}>
              <text x={0} y={145 - n * 1.3} fontSize={12}>
                {n}%
              </text>
              <path d={"M38 " + (140 - n * 1.3) + " H615"} stroke="#ddd" />
            </g>
          ))}
          {(["target", "physical"] as const).map((k, i) => (
            <polyline
              key={k}
              fill="none"
              stroke={i ? "#008253" : "#275ba8"}
              strokeWidth={3}
              points={
                "38,140 " +
                data
                  .map((r, j) =>
                    k === "physical" && r.a > now
                      ? ""
                      : 38 +
                        ((j + 1) * 575) / data.length +
                        "," +
                        (140 - r[k] * 1.3),
                  )
                  .join(" ")
              }
            />
          ))}
        </svg>
        <div style={{ overflow: "auto", maxHeight: 350 }}>
          <table style={{ whiteSpace: "nowrap" }}>
            <thead>
              <tr>
                {[
                  "Mês",
                  "Previsto",
                  "Aprovado",
                  "Acumulado",
                  "Desvio R$",
                  "Prev. acum.",
                  "Físico medido",
                  "Desvio p.p.",
                  "Situação",
                ].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.a}>
                  <td>{date(r.a).slice(3)}</td>
                  <td>{money(r.goal)}</td>
                  <td>{money(r.actual)}</td>
                  <td>{money(r.paid)}</td>
                  <td>{r.b > now ? "—" : money(r.actual - r.goal)}</td>
                  <td>{pct(r.target)}</td>
                  <td>{r.a > now ? "—" : pct(r.physical)}</td>
                  <td>
                    {r.b > now ? "—" : (r.physical - r.target).toFixed(2)}
                  </td>
                  <td>
                    {r.a > now
                      ? "Futuro"
                      : r.b > now
                        ? "Em curso"
                        : r.physical + 0.005 < r.target
                          ? "Abaixo do plano"
                          : r.physical > r.target + 0.005
                            ? "Adiantado"
                            : "Em linha"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <small>
          Referência: plano atual ponderado pelos valores dos serviços. Confira
          o Excel original no Cronograma. Medição não é recebimento.
        </small>
      </details>
      <div style={{ maxHeight: 300, overflow: "auto" }}>
        {[...groups]
          .sort((a, b) => closeDate(b[1][0]).localeCompare(closeDate(a[1][0])))
          .map(([id, items]) => {
            const r = items[0];
            return (
              <details key={id}>
                <summary>
                  Nº {r.name} · {date(r.from || r.date)} a{" "}
                  {date(r.to || r.date)} · {items.length} itens ·{" "}
                  {money(sum(items))} · {r.status}
                </summary>
                {items.map((x) => (
                  <p key={x.id}>
                    {db.services.find((y) => y.id === x.serviceId)?.name} ·{" "}
                    {money(num(x, "amount"))}
                  </p>
                ))}
                {can("measurements.edit") &&
                  !["Rejeitada", "Cancelada"].includes(String(r.status)) && (
                    <button onClick={() => open("measurements", r)}>
                      Abrir boletim
                    </button>
                  )}
              </details>
            );
          })}
      </div>
      <h3>Itens por serviço</h3>
    </section>
  );
}

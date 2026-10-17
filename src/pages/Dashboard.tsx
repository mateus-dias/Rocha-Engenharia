import { useApp } from "../app-context";
import { stats, workStatus, serviceStatus, planned } from "../domain/rules";
import { today, day, sum, num, money, date, type Row } from "../domain/models";
import { Metric, Badge, Progress, Empty } from "../components/ui-elements";
import Chart from "../components/chart-panel";
import { Link } from "react-router-dom";
import { ArrowUpRight, Clock3, TriangleAlert } from "lucide-react";
import { useState } from "react";
export default function Dashboard() {
  const { allowed: state, open, can } = useApp(),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [group, setGroup] = useState("Mês");
  const s = stats(state),
    at = today(),
    period = (r: Row, k = "date") =>
      (!from || String(r[k]) >= from) && (!to || String(r[k]) <= to);
  const works = state.works.map((w) => {
    const x = stats(state, [w]);
    return {
      name: String(w.name)
        .replace("Construção ", "")
        .replace("Residencial ", "Res. ")
        .replace("Reforma ", "")
        .replace("Industrial ", "Ind. "),
      Planejado: +x.planned.toFixed(1),
      Executado: +x.progress.toFixed(1),
      Contratado: x.contracted / 100,
      Medido: x.measured / 100,
      Recebido: x.received / 100,
      Pendente: x.pending / 100,
      Pago: x.paid / 100,
      status: workStatus(w, state),
      id: w.id,
    };
  });
  const services = s.services.filter((x) => serviceStatus(x) === "Atrasado");
  const flows = new Map<
    string,
    {
      name: string;
      Entradas: number;
      Saídas: number;
      Previstas: number;
      Pagamentos: number;
    }
  >();
  for (const e of s.entries) {
    for (const [key, incoming, outgoing] of [
      ["paidDate", "Entradas", "Saídas"],
      ["due", "Previstas", "Pagamentos"],
    ] as const) {
      if (!e[key] || !period(e, key)) continue;
      let name = String(e[key]);
      if (group === "Mês") name = name.slice(0, 7);
      if (group === "Semana") {
        const d = new Date(name + "T12:00:00");
        d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
        name = d.toISOString().slice(0, 10);
      }
      const bucket = flows.get(name) || {
        name,
        Entradas: 0,
        Saídas: 0,
        Previstas: 0,
        Pagamentos: 0,
      };
      const k = e.type === "Entrada" ? incoming : outgoing;
      bucket[k] +=
        (key === "paidDate"
          ? num(e, "settled")
          : num(e, "amount") - num(e, "settled")) / 100;
      flows.set(name, bucket);
    }
  }
  const dates = [
    ...new Set([
      ...s.services.flatMap((x) => [String(x.start), String(x.end)]),
      at,
    ]),
  ]
    .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
    .sort();
  const min = dates[0] || at,
    max = dates[dates.length - 1] || at;
  const curveDates = [
    ...new Set([
      ...Array.from({ length: 13 }, (_, i) =>
        new Date((day(min) + ((day(max) - day(min)) * i) / 12) * 86400000)
          .toISOString()
          .slice(0, 10),
      ),
      at,
      ...state.history
        .filter((h) => h.type === "progress")
        .map((h) => String(h.date)),
      ...s.incoming.filter((e) => e.paidDate).map((e) => String(e.paidDate)),
    ]),
  ].sort();
  const curve = curveDates
    .map((when) => {
      const p = stats(state, state.works, when);
      const history = state.history.filter(
        (h) => h.type === "progress" && String(h.date) <= when,
      );
      const weight = sum(s.services);
      const physical = weight
        ? s.services.reduce((a, sv) => {
            const hs = history
              .filter((h) => h.serviceId === sv.id)
              .sort((a, b) => String(a.date).localeCompare(String(b.date)));
            return (
              a +
              num(sv, "amount") *
                (hs.length ? num(hs[hs.length - 1], "progress") : 0)
            );
          }, 0) / weight
        : 0;
      const received = sum(
        s.incoming.filter((e) => String(e.paidDate || "9999") <= when),
        "settled",
      );
      return {
        name: date(when).slice(0, 5),
        date: when,
        "Físico planejado": +p.planned.toFixed(1),
        "Físico realizado": when <= at ? +physical.toFixed(1) : null,
        "Financeiro planejado": s.contracted
          ? +(
              (s.services.reduce(
                (a, sv) => a + (num(sv, "amount") * planned(sv, when)) / 100,
                0,
              ) /
                s.contracted) *
              100
            ).toFixed(1)
          : 0,
        "Financeiro recebido":
          when > at
            ? null
            : s.contracted
              ? +((received / s.contracted) * 100).toFixed(1)
              : 0,
      };
    })
    .filter((d) => (!from || d.date >= from) && (!to || d.date <= to));
  const expense = [
    ...new Set(s.outgoing.map((e) => String(e.category || "Outros"))),
  ].map((c) => ({
    name: c,
    Valor:
      sum(
        s.outgoing.filter(
          (e) => (e.category || "Outros") === c && period(e, "paidDate"),
        ),
        "settled",
      ) / 100,
  }));
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">CONTROLE QUE TRAZ CLAREZA</div>
          <h1>Sua operação, em perspectiva.</h1>
          <p>Obras, prazos e resultados reunidos em um só lugar.</p>
        </div>
        {can("works.create") && (
          <button className="primary" onClick={() => open("works")}>
            + Nova obra
          </button>
        )}
      </div>
      <section className="insight">
        <div className="insight-icon">
          <TriangleAlert />
        </div>
        <div>
          <strong>
            {services.length
              ? `${services.length} serviços precisam de atenção ao prazo`
              : "Seus prazos estão sob controle"}
          </strong>
          <p>
            {services.length
              ? "Confira os desvios e reorganize as próximas atividades."
              : "Continue registrando o andamento para acompanhar a evolução."}
          </p>
        </div>
        <Link to="/cronograma">
          Ver cronograma <ArrowUpRight size={16} />
        </Link>
      </section>
      <div className="quick-actions no-print">
        {(
          [
            ["measurements", "Nova medição"],
            ["entries", "Novo recebimento"],
            ["entries", "Nova despesa"],
            ["purchases", "Nova compra"],
            ["services", "Novo serviço"],
          ] as const
        ).map(
          ([k, label]) =>
            can(k + ".create") && (
              <button
                key={label}
                onClick={() =>
                  open(
                    k,
                    label === "Nova despesa"
                      ? { id: "", name: "", type: "Saída" }
                      : undefined,
                  )
                }
              >
                + {label}
              </button>
            ),
        )}
      </div>
      <div className="metrics">
        <Metric
          label="Obras em andamento"
          value={
            state.works.filter(
              (w) =>
                !["Concluída", "Cancelada", "Planejada"].includes(
                  String(w.status),
                ),
            ).length
          }
          detail={`${works.filter((w) => w.status === "Atrasada").length} atrasadas • ${works.filter((w) => w.status === "Em atenção").length} em atenção`}
        />
        <Metric
          label="Falta receber do contratado"
          value={money(s.pending)}
          detail={`Recebido: ${money(s.received)}`}
        />
        <Metric
          label="Contas a pagar"
          value={money(s.payable)}
          detail={`Pago: ${money(s.paid)}`}
        />
        <Metric
          label="Saldo realizado"
          value={money(s.cash)}
          detail="Entradas quitadas − saídas quitadas"
        />
      </div>
      <div className="section-label">
        <h2>Acompanhamento das obras</h2>
        <Link to="/obras">
          Todas as obras <ArrowUpRight size={15} />
        </Link>
      </div>
      <div className="work-grid">
        {state.works.map((w) => {
          const x = stats(state, [w]);
          return (
            <Link to={"/obras/" + w.id} className="work-card" key={w.id}>
              <div className="work-card-top">
                <span>{w.code}</span>
                <Badge>{workStatus(w, state)}</Badge>
              </div>
              <h3>{w.name}</h3>
              <p>{w.client}</p>
              <div className="progress-caption">
                <span>Avanço físico</span>
                <span>Planejado {x.planned.toFixed(0)}%</span>
              </div>
              <Progress value={x.progress} planned={x.planned} />
              <div className="work-footer">
                <span>
                  <Clock3 size={13} />
                  {date(w.end)}
                </span>
                <strong>{money(x.contracted)}</strong>
              </div>
            </Link>
          );
        })}
        {!state.works.length && <Empty />}
      </div>
      <div className="section-label">
        <h2>Indicadores e tendências</h2>
        <div className="inline">
          <label>
            Agrupar{" "}
            <select
              aria-label="Agrupar fluxo de caixa"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
            >
              {["Dia", "Semana", "Mês"].map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          </label>
          <label>
            De{" "}
            <input
              aria-label="Início dos gráficos"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            Até{" "}
            <input
              aria-label="Fim dos gráficos"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
      </div>
      <div className="chart-grid">
        <Chart
          title="Evolução física por obra"
          data={works}
          series={["Planejado", "Executado"]}
          percent
        />
        <Chart
          title="Evolução financeira por obra"
          data={works}
          series={["Contratado", "Medido", "Recebido", "Pago"]}
        />
        <Chart
          title={"Fluxo de caixa realizado • " + group.toLowerCase()}
          data={[...flows.values()].sort((a, b) =>
            a.name.localeCompare(b.name),
          )}
          series={["Entradas", "Saídas"]}
          type="line"
        />
        <Chart
          title="Situação das obras (quantidade)"
          data={[
            "No prazo",
            "Em atenção",
            "Atrasada",
            "Concluída",
            "Planejada",
            "Paralisada",
            "Cancelada",
          ]
            .map((name) => ({
              name,
              Obras: works.filter((w) => w.status === name).length,
            }))
            .filter((x) => x.Obras > 0)}
          series={["Obras"]}
          type="pie"
        />
        <Chart
          title="Recebimentos por obra"
          data={works}
          series={["Contratado", "Medido", "Recebido", "Pendente"]}
        />
        <Chart
          title="Despesas quitadas por categoria"
          data={expense}
          series={["Valor"]}
        />
        <Chart
          title="Curva S • evolução acumulada"
          data={curve}
          series={[
            "Físico planejado",
            "Físico realizado",
            "Financeiro planejado",
            "Financeiro recebido",
          ]}
          type="line"
          percent
        />
        <Chart
          title={"Caixa previsto • " + group.toLowerCase()}
          data={[...flows.values()].sort((a, b) =>
            a.name.localeCompare(b.name),
          )}
          series={["Previstas", "Pagamentos"]}
          type="line"
        />
      </div>
      <p className="muted">
        Planejamento linear quando não há distribuição cadastrada. Curva
        realizada física usa histórico de atualizações; datas anteriores ao
        primeiro registro não comprovam execução. Financeiro realizado usa
        quitações e sua data atual. O período acima filtra fluxo de caixa,
        despesas e Curva S; comparativos mostram a posição atual.
      </p>
      <div className="metrics compact">
        <Metric label="Total contratado" value={money(s.contracted)} />
        <Metric label="Total medido" value={money(s.measured)} />
        <Metric label="Total faturado" value={money(s.invoiced)} />
        <Metric
          label="Obras concluídas"
          value={state.works.filter((w) => w.status === "Concluída").length}
        />
        <Metric
          label="Resultado previsto"
          value={s.budgetKnown ? money(s.forecast) : "A definir"}
          detail="Contratado − custo orçado"
        />
        <Metric
          label="Resultado realizado de caixa"
          value={money(s.result)}
          detail="Recebido − pago; não é lucro contábil"
        />
        <Metric
          label="Saldo projetado"
          value={money(s.cash + sum(s.incoming) - s.received - s.payable)}
          detail="Saldo + entradas pendentes − saídas pendentes"
        />
        <Metric label="Custo comprometido" value={money(s.committed)} />
      </div>
      <div className="chart-grid">
        <section className="panel">
          <h3>Prioridades de hoje</h3>
          {services.slice(0, 6).map((sv) => (
            <div className="list-row" key={sv.id}>
              <div>
                <strong>{sv.name}</strong>
                <small>
                  {state.works.find((w) => w.id === sv.workId)?.name} •{" "}
                  {Math.floor(day(at) - day(String(sv.end)))} dias de atraso
                </small>
              </div>
              <Badge>Atrasado</Badge>
            </div>
          ))}
          {!services.length && <p>Nenhum serviço atrasado.</p>}
          {s.entries
            .filter(
              (e) =>
                String(e.due) <= at && num(e, "settled") < num(e, "amount"),
            )
            .slice(0, 5)
            .map((e) => (
              <div className="list-row" key={e.id}>
                <div>
                  <strong>{e.name}</strong>
                  <small>
                    Vencimento {date(e.due)} • {e.type}
                  </small>
                </div>
                <b>{money(num(e, "amount") - num(e, "settled"))}</b>
              </div>
            ))}
        </section>
        <section className="panel">
          <h3>Ranking • maior saldo a receber</h3>
          {[...works]
            .sort((a, b) => b.Pendente - a.Pendente)
            .map((w, i) => (
              <Link className="list-row" to={"/obras/" + w.id} key={w.id}>
                <span className="rank">0{i + 1}</span>
                <strong>{w.name}</strong>
                <span>{money(w.Pendente * 100)}</span>
              </Link>
            ))}
          <h3 className="space-top">Próximas atividades</h3>
          {s.services
            .filter((s) => String(s.start) >= at && num(s, "progress") < 100)
            .sort((a, b) => String(a.start).localeCompare(String(b.start)))
            .slice(0, 4)
            .map((s) => (
              <div key={s.id} className="list-row">
                <span>{s.name}</span>
                <span>{date(s.start)}</span>
              </div>
            ))}
        </section>
      </div>
    </>
  );
}

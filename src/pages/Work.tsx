import Documents from "./Documents";
import { ProjectHeader } from "./ProjectHeader";
import Agenda from "./Agenda";
import { insights } from "../assistant/insights";
import { useParams, Link, useSearchParams } from "react-router-dom";

import { useApp, AppContext } from "../app-context";
import { procurement } from "../assistant/procurement";
import {
  matchesSchedule,
  reviewServices,
  stats,
  workStatus,
} from "../domain/rules";
import { day, today, sum, num, money, date, type Kind } from "../domain/models";
import { Badge, Metric, Progress } from "../components/ui-elements";
import Suppliers from "./Suppliers";
import Records from "./Records";
import Schedule from "./work-schedule";
import Reports from "./Reports";
import Diary from "./Diary";
import Budgets from "./Budgets";
export default function Work() {
  const ctx = useApp(),
    { id } = useParams(),
    [params, change] = useSearchParams(),
    tab = params.get("tab") || "Resumo",
    setTab = (tab: string) => change({ tab });
  const w = ctx.allowed.works.find((w) => w.id === id);
  if (!w)
    return (
      <>
        <h1>Obra não disponível</h1>
        <Link to="/obras">Voltar às obras</Link>
      </>
    );
  const scoped = {
    ...ctx.allowed,
    works: [w],
    quotations: ctx.allowed.quotations.filter(
      (q) => !q.workId || q.workId === id,
    ),
    stock: (ctx.allowed.stock || []).filter((r) => r.workId === id),
    budgets: ctx.allowed.budgets.filter((r) => r.workId === id),
    diaries: ctx.allowed.diaries.filter((r) => r.workId === id),
    services: ctx.allowed.services.filter((s) => s.workId === id),
    measurements: ctx.allowed.measurements.filter((s) => s.workId === id),
    invoices: ctx.allowed.invoices.filter((s) => s.workId === id),
    entries: ctx.allowed.entries.filter((s) => s.workId === id),
    purchases: ctx.allowed.purchases.filter((s) => s.workId === id),
    history: ctx.allowed.history.filter((s) => s.workId === id),
  };
  const s = stats(scoped);
  const go = (filter: string) => change({ tab: "Cronograma", filter });
  const plan =
    tab === "Resumo"
      ? procurement(scoped, ctx.user, Number(w.planningDays || 15))
      : null;
  const forecast = plan
    ? insights(scoped, ctx.user).find((a) => a.id === "forecast:" + w.id)
    : null;
  const buys = (plan?.items || [])
    .flatMap((i) =>
      i.materials
        .filter((m) => m.toBuy > 0)
        .map((m) => ({ ...m, service: i.service })),
    )
    .sort((a, b) => a.orderBy.localeCompare(b.orderBy));
  const gap = s.progress - s.planned,
    remaining = day(String(w.end)) - day(today());
  const upcoming = s.services
    .filter((x) => num(x, "progress") < 100 && String(x.start) >= today())
    .sort((a, b) => String(a.start).localeCompare(String(b.start)));
  const overdue = s.services
    .filter((x) => matchesSchedule(scoped, x, "Atrasados"))
    .sort((a, b) => String(a.end).localeCompare(String(b.end)));
  const types: Record<string, Kind> = {
    Serviços: "services",
    Medições: "measurements",
    Financeiro: "entries",
    Almoxarifado: "stock",
    Faturamentos: "invoices",
    Contatos: "contacts",
    Compras: "purchases",
  };
  return (
    <AppContext.Provider
      value={{
        ...ctx,
        allowed: scoped,
        workId: id!,
        open: (kind, row) =>
          ctx.open(kind, { id: "", name: "", workId: id!, ...row }),
      }}
    >
      <div className="rp">
        <ProjectHeader w={w} tab={tab} />
        <div className="rp-wrap">
          {tab === "Resumo" && (
            <div className="rp-line">
              <Link className="button-link" to={"/importar?workId=" + id}>
                Importar orçamento e cronograma nesta obra
              </Link>
              <Badge>{workStatus(w, ctx.allowed)}</Badge>
            </div>
          )}
          {tab === "Compras" && (
            <div className="rp-line">
              {["Almoxarifado", "Fornecedores e preços"].map((t) => (
                <button key={t} onClick={() => setTab(t)}>
                  {t}
                </button>
              ))}
            </div>
          )}
          {tab === "Resumo" ? (
            <>
              <section className="panel">
                <h3>
                  {s.services.length
                    ? "Previsto " +
                      s.planned.toFixed(1) +
                      "% · Executado " +
                      s.progress.toFixed(1) +
                      "% · " +
                      (gap > 0 ? "+" : "") +
                      gap.toFixed(1) +
                      " p.p."
                    : "Sem serviços no planejamento"}
                </h3>
                <Progress value={s.progress} planned={s.planned} />
                <p>
                  {date(w.start)} a {date(w.end)} ·{" "}
                  {w.status === "Concluída"
                    ? "Concluída"
                    : remaining >= 0
                      ? remaining + " dias até o prazo"
                      : -remaining + " dias após o prazo"}
                </p>
                {!!reviewServices(scoped).length && (
                  <p className="error">
                    Possível duplicidade fora dos indicadores. Revise o serviço
                    CRONOGRAMA na matriz mensal.
                  </p>
                )}
                {forecast && <p className="error">{forecast.text}</p>}
                <h3>Prioridades de hoje</h3>
                <div className="toolbar">
                  {[
                    "Atrasados",
                    "Em atenção",
                    "A medir",
                    "A aprovar",
                    "A liberar",
                    "Próximos 15 dias",
                    "Concluídos",
                  ].map((f) => {
                    const count = s.services.filter((x) =>
                      matchesSchedule(scoped, x, f),
                    ).length;
                    return (
                      <button
                        key={f}
                        onClick={() => go(f)}
                        style={
                          count && f === "Atrasados"
                            ? { color: "#ac2019", background: "#fff1ef" }
                            : {}
                        }
                      >
                        {f} · {count}
                      </button>
                    );
                  })}
                </div>
                <small>
                  Contagem de serviços. A medir compara avanço físico
                  proporcional com medições já lançadas.
                </small>
                {overdue.length > 0 && (
                  <p>
                    <b>Revisar equipe e prazo:</b> {overdue[0].name} · vencido
                    há {day(today()) - day(String(overdue[0].end))} dias.{" "}
                    {
                      s.services.filter(
                        (x) =>
                          x.dependencyId === overdue[0].id &&
                          num(x, "progress") < 100,
                      ).length
                    }{" "}
                    dependentes diretos pendentes.
                  </p>
                )}
                {buys.slice(0, 3).map((m, i) => (
                  <p key={i}>
                    <b>Pedir até {date(m.orderBy)}:</b> {m.toBuy} {m.unit} de{" "}
                    {m.name} · {m.service} · risco estimado de {m.riskDays}{" "}
                    dias.
                  </p>
                ))}
                <p>
                  Próximos {plan?.days} dias: {buys.length} necessidades
                  estimadas de compra ·{" "}
                  {plan?.items.filter((i) => !i.materials.length).length}{" "}
                  serviços sem composição. Confira os insumos antes de comprar.
                </p>
                <div className="toolbar">
                  <button onClick={() => setTab("Cronograma")}>
                    Ver cronograma e compras previstas
                  </button>
                  <button onClick={() => setTab("Compras")}>Compras</button>
                  <button onClick={() => setTab("Medições")}>
                    Ver medições
                  </button>
                </div>
                <p>
                  <b>Próximos inícios</b>
                </p>
                {upcoming.slice(0, 3).map((x) => (
                  <p key={x.id}>
                    {date(x.start)} · {x.name}
                    {s.services.some(
                      (a) =>
                        a.id === x.dependencyId && num(a, "progress") < 100,
                    )
                      ? " · conferir etapa anterior"
                      : ""}
                  </p>
                ))}
                {!upcoming.length && (
                  <small>Nenhum novo início previsto.</small>
                )}
                <details>
                  <summary>Últimas alterações</summary>
                  {scoped.history
                    .slice(-5)
                    .reverse()
                    .map((h) => (
                      <p key={h.id}>
                        {date(String(h.date).slice(0, 10))} · {h.name}
                      </p>
                    ))}
                </details>
              </section>
              <div className="metrics">
                <Metric label="Contratado" value={money(s.contracted)} />
                <Metric label="Medições aprovadas" value={money(s.measured)} />
                <Metric
                  label="Liberado (não indica recebimento)"
                  value={money(
                    sum(
                      scoped.measurements.filter(
                        (m) =>
                          m.status === "Aprovada" && m.release === "Liberado",
                      ),
                    ),
                  )}
                />
                <Metric label="Recebido" value={money(s.received)} />
                <Metric label="Falta receber" value={money(s.pending)} />
              </div>
              <section className="panel">
                <p>{w.description}</p>
                {ctx.can("works.edit") && (
                  <button onClick={() => ctx.open("works", w)}>
                    Editar obra
                  </button>
                )}
              </section>
              <div className="metrics compact">
                <Metric
                  label="Custo orçado"
                  value={s.budgetKnown ? money(s.budget) : "A definir"}
                />
                <Metric label="Custo comprometido" value={money(s.committed)} />
                <Metric label="Custo realizado" value={money(s.paid)} />
                <Metric
                  label="Resultado previsto"
                  value={s.budgetKnown ? money(s.forecast) : "A definir"}
                  detail="Contratado − custo orçado"
                />
                <Metric
                  label="Resultado realizado de caixa"
                  value={money(s.result)}
                  detail="Recebido − pago"
                />
                <Metric
                  label="Margem prevista"
                  value={
                    s.contracted && s.budgetKnown
                      ? ((s.forecast / s.contracted) * 100).toFixed(1) + "%"
                      : "—"
                  }
                  detail="Resultado previsto ÷ contratado"
                />
              </div>
              {s.budgetKnown && s.committed > s.budget && (
                <p className="error">
                  Os custos comprometidos ultrapassam o orçamento em{" "}
                  {money(s.committed - s.budget)}.
                </p>
              )}
            </>
          ) : types[tab] ? (
            <Records key={tab} kind={types[tab]} embedded />
          ) : tab === "Fornecedores e preços" ? (
            <Suppliers embedded />
          ) : tab === "Cronograma" ? (
            params.get("filter") || params.get("view") === "excel" ? (
              <>
                <button onClick={() => setTab("Cronograma")}>
                  ← Voltar ao cronograma
                </button>
                <Schedule
                  key={params.get("filter")}
                  initial={params.get("filter") || "Todos"}
                />
              </>
            ) : (
              <Agenda
                key={id}
                excel={() => change({ tab: "Cronograma", view: "excel" })}
              />
            )
          ) : tab === "Documentos" ? (
            <Documents key={id + location.search} />
          ) : tab === "Diário" ? (
            <Diary />
          ) : tab === "Orçamentos" ? (
            <Budgets embedded />
          ) : tab === "Relatórios" ? (
            <Reports
              initialReport={
                params.get("tipo") === "fornecedores"
                  ? "Comparativo de fornecedores"
                  : undefined
              }
            />
          ) : (
            <section className="panel">
              <h3>Histórico de alterações</h3>
              {scoped.history.length ? (
                scoped.history
                  .slice()
                  .reverse()
                  .map((h) => (
                    <div className="list-row" key={h.id}>
                      <div>
                        <strong>{h.name}</strong>
                        <small>
                          {date(h.date)} • {h.author || "Dados demonstrativos"}
                        </small>
                      </div>
                    </div>
                  ))
              ) : (
                <p>As próximas alterações nesta obra aparecerão aqui.</p>
              )}
            </section>
          )}
        </div>
      </div>
    </AppContext.Provider>
  );
}

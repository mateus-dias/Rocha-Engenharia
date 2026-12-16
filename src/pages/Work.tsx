import { useParams, Link, useSearchParams } from "react-router-dom";

import { useApp, AppContext } from "../app-context";
import { stats, workStatus } from "../domain/rules";
import { money, date, type Kind } from "../domain/models";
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
      <Link to="/obras" className="back-link">
        ← Todas as obras
      </Link>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            {w.code} / {w.client}
          </div>
          <h1>{w.name}</h1>
          <p>
            {w.address} • {w.owner}
          </p>
        </div>
        <div>
          <Link
            className="button-link primary"
            to={"/importar?workId=" + encodeURIComponent(id!)}
          >
            Importar orçamento e cronograma nesta obra
          </Link>
          <Badge>{workStatus(w, ctx.allowed)}</Badge>
        </div>
      </div>
      <div className="module-tabs">
        {[
          "Resumo",
          "Serviços",
          "Cronograma",
          "Medições",
          "Orçamentos",
          "Diário",
          "Financeiro",
          "Compras",
          "Almoxarifado",
          "Fornecedores e preços",
          "Faturamentos",
          "Contatos",
          "Relatórios",
          "Histórico",
        ].map((t) => (
          <button
            className={t === tab ? "active" : ""}
            onClick={() => setTab(t)}
            key={t}
          >
            {(
              {
                Serviços: "Serviços e etapas",
                Orçamentos: "Orçamentos Excel",
                Diário: "Diário de obras",
              } as Record<string, string>
            )[t] || t}
          </button>
        ))}
      </div>
      {tab === "Resumo" ? (
        <>
          <div className="metrics">
            <Metric label="Contratado" value={money(s.contracted)} />
            <Metric label="Medido" value={money(s.measured)} />
            <Metric label="Recebido" value={money(s.received)} />
            <Metric label="Falta receber" value={money(s.pending)} />
          </div>
          <section className="panel">
            <h3>Execução física</h3>
            <Progress value={s.progress} planned={s.planned} />
            <p>
              Planejado {s.planned.toFixed(1)}% • Início {date(w.start)} •
              Conclusão {date(w.end)}
            </p>
            <p>{w.description}</p>
            {ctx.can("works.edit") && (
              <button onClick={() => ctx.open("works", w)}>Editar obra</button>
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
        <Schedule />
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
    </AppContext.Provider>
  );
}

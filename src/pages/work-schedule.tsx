import { Link } from "react-router-dom";
import Matrix from "./Matrix";
import { procurement } from "../assistant/procurement";
import { useState } from "react";
import { useApp } from "../app-context";
import { money, num, date, today, day } from "../domain/models";
import {
  activeServices,
  matchesSchedule,
  planned,
  serviceStatus,
} from "../domain/rules";
import { Badge, Progress, Empty } from "../components/ui-elements";
export default function Schedule({ initial = "Todos" }: { initial?: string }) {
  const { allowed: state, user, can, open, workId } = useApp(),
    [horizon, setHorizon] = useState(
      Number((state.works.length === 1 && state.works[0].planningDays) || 15),
    ),
    [filter, setFilter] = useState(initial),
    [view, setView] = useState("Mensal"),
    [q, search] = useState(""),
    [scale, setScale] = useState("Todo o período"),
    [offset, setOffset] = useState(0);
  const plan = procurement(state, user, horizon);
  const rows = activeServices(state)
    .filter((s) => matchesSchedule(state, s, filter))
    .filter((s) =>
      [s.name, s.code, s.stage]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
    )
    .sort(
      (a, b) =>
        String(a.workId).localeCompare(String(b.workId)) ||
        num(a, "order") - num(b, "order"),
    );
  const range = scale === "Dia" ? 14 : scale === "Semana" ? 84 : 365;
  const min =
      scale === "Todo o período"
        ? Math.min(day(today()) - 10, ...rows.map((s) => day(String(s.start))))
        : day(today()) - 7 + offset,
    max =
      scale === "Todo o período"
        ? Math.max(min + 1, ...rows.map((s) => day(String(s.end))))
        : min + range;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">PLANEJAMENTO E EXECUÇÃO</div>
          <h1>Cronograma das obras</h1>
          <p>Identifique desvios e acompanhe a execução de cada serviço.</p>
        </div>
        <Link
          className="button-link"
          to={
            "/importar?type=schedule" +
            (workId ? "&workId=" + encodeURIComponent(workId) : "")
          }
        >
          Importar cronograma
        </Link>
        {can("services.create") && (
          <button className="primary" onClick={() => open("services")}>
            + Novo serviço
          </button>
        )}
      </div>
      <details className="panel">
        <summary>
          Compras antecipadas · {horizon} dias ·{" "}
          {
            plan.items.filter((i) => i.materials.some((m) => m.toBuy > 0))
              .length
          }{" "}
          serviços com compras previstas ·{" "}
          {plan.items.filter((i) => !i.materials.length).length} sem composição
        </summary>{" "}
        <label>
          Antecedência{" "}
          <select
            value={horizon}
            onChange={(e) => setHorizon(Number(e.target.value))}
          >
            <option value={10}>10 dias</option>
            <option value={15}>15 dias</option>
            <option value={20}>20 dias</option>
            <option value={30}>30 dias</option>
          </select>
        </label>
        <p>
          Simulação deste período. Para salvar a antecedência dos avisos, use
          Resumo → Editar obra.
        </p>
        <div style={{ maxHeight: "32vh", overflow: "auto" }}>
          {plan.items.map((i) => (
            <details key={i.serviceId}>
              <summary>
                {i.service} ·{" "}
                {i.materials.length
                  ? i.materials.length + " insumos"
                  : "Sem composição"}
              </summary>
              {i.materials.map((m, j) => (
                <p key={j}>
                  {m.name}: demanda {m.demand}, estoque livre {m.stock}, a
                  chegar {m.incoming}, necessidade estimada de compra {m.toBuy}{" "}
                  {m.unit}. Pedir até {date(m.orderBy)}. Risco de atraso:{" "}
                  {m.riskDays} dias.
                </p>
              ))}
              {i.purchases.map((p, j) => (
                <p key={j}>
                  {p.name} · {p.status} · {date(p.delivery)}
                </p>
              ))}
            </details>
          ))}
        </div>
      </details>
      <input
        aria-label="Buscar serviço"
        placeholder="Buscar código, etapa ou serviço…"
        value={q}
        onChange={(e) => search(e.target.value)}
      />{" "}
      <div className="toolbar">
        <label>
          Exibir{" "}
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            {[
              "Todos",
              "Atrasados",
              "Em atenção",
              "Próximos 7 dias",
              "Próximos 15 dias",
              "A medir",
              "A aprovar",
              "A liberar",
              "Liberados",
              "Concluídos",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <div className="segmented">
          {["Mensal", "Gantt", "Simplificado", "Reprogramação"].map((v) => (
            <button
              className={v === view ? "active" : ""}
              onClick={() => setView(v)}
              key={v}
            >
              {v}
            </button>
          ))}
        </div>
        {view !== "Mensal" && view !== "Reprogramação" && (
          <label>
            Escala{" "}
            <select
              value={scale}
              onChange={(e) => {
                setScale(e.target.value);
                setOffset(0);
              }}
            >
              {["Todo o período", "Dia", "Semana", "Mês"].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
        )}
        {view !== "Mensal" &&
          view !== "Reprogramação" &&
          scale !== "Todo o período" && (
            <>
              <button onClick={() => setOffset((n) => n - range)}>
                ← Período anterior
              </button>
              <button onClick={() => setOffset(0)}>Hoje</button>
              <button onClick={() => setOffset((n) => n + range)}>
                Próximo período →
              </button>
            </>
          )}
      </div>
      <p className="muted">
        Planejamento por pontos cadastrados ou estimativa linear. Edite os
        serviços para alterar datas, dependências e andamento.
      </p>
      {view === "Reprogramação" ? (
        <section
          className="panel"
          style={{ maxHeight: "55vh", overflow: "auto" }}
        >
          <p>
            Revise datas, dependências e curva acumulada. Se mudar o período,
            atualize os pontos ou limpe a curva para usar distribuição linear. A
            planilha de origem permanece preservada.
          </p>
          {rows.length === 0 && <Empty />}
          {rows.map((s) => (
            <div key={s.id} className="list-row">
              <div>
                <b>
                  {s.code} {s.name}
                </b>
                <p>
                  {date(s.start)} – {date(s.end)} · {serviceStatus(s)} ·{" "}
                  {s.progress || 0}% executado
                </p>
                {s.dependencyId && (
                  <small>
                    Depende de{" "}
                    {state.services.find((x) => x.id === s.dependencyId)?.name}
                  </small>
                )}
              </div>
              {can("services.edit") && (
                <button onClick={() => open("services", s)}>Reprogramar</button>
              )}
            </div>
          ))}
        </section>
      ) : view === "Mensal" ? (
        <Matrix rows={rows} />
      ) : !rows.length ? (
        <Empty />
      ) : (
        <section
          className="panel"
          style={{ maxHeight: "60vh", overflow: "auto" }}
        >
          {view === "Gantt" && (
            <div className="gantt-legend">
              <span>■ Prazo planejado</span>
              <span className="red">■ Execução atual</span>
              <span>│ Hoje</span>
              <span>
                {date(new Date(min * 86400000).toISOString().slice(0, 10))} —{" "}
                {date(new Date(max * 86400000).toISOString().slice(0, 10))}
              </span>
            </div>
          )}
          {rows.map((s) => {
            const p = planned(s),
              remaining = 100 - num(s, "progress"),
              width = max - min;
            const left = Math.max(
                0,
                ((day(String(s.start)) - min) / width) * 100,
              ),
              right = Math.min(100, ((day(String(s.end)) - min) / width) * 100);
            return (
              <article className="schedule-row" key={s.id}>
                <div>
                  <small>
                    {state.works.find((w) => w.id === s.workId)?.name} •{" "}
                    {s.stage || "Serviço"}
                  </small>
                  <h3>{s.name}</h3>
                  <Badge>{serviceStatus(s)}</Badge>
                  {state.measurements
                    .filter(
                      (m) =>
                        m.serviceId === s.id &&
                        m.release === "Liberado" &&
                        m.status === "Aprovada",
                    )
                    .map((m) => (
                      <p style={{ color: "#007651" }} key={m.id}>
                        ✓ Liberado: {money(num(m, "amount"))}
                      </p>
                    ))}
                </div>
                <div>
                  <div className="progress-caption">
                    <span>
                      {date(s.start)} → {date(s.end)}
                    </span>
                    <span>
                      {Math.max(
                        1,
                        Math.round(day(String(s.end)) - day(String(s.start))),
                      )}{" "}
                      dias
                    </span>
                  </div>
                  {view === "Gantt" ? (
                    <div
                      className="gantt-track"
                      style={{
                        backgroundSize: `${scale === "Dia" ? 2 : scale === "Semana" ? 10 : 30}% 100%`,
                      }}
                    >
                      <div
                        className="gantt-bar"
                        style={{
                          left: `${left}%`,
                          width: `${Math.max(0, right - left)}%`,
                        }}
                      >
                        <i style={{ width: `${num(s, "progress")}%` }} />
                      </div>
                      {day(today()) >= min && day(today()) <= max && (
                        <b
                          className="today-line"
                          style={{
                            left: `${((day(today()) - min) / width) * 100}%`,
                          }}
                        />
                      )}
                    </div>
                  ) : (
                    <Progress value={num(s, "progress")} planned={p} />
                  )}
                  <small>
                    Planejado {p.toFixed(1)}% • Executado {num(s, "progress")}%
                    • Faltam {remaining}%
                  </small>
                  <small>
                    Responsável: {s.owner || "Não informado"}
                    {s.dependencyId
                      ? ` • Depende de: ${state.services.find((d) => d.id === s.dependencyId)?.name}`
                      : ""}
                  </small>
                  {serviceStatus(s) === "Atrasado" && (
                    <small className="danger-text">
                      {Math.floor(day(today()) - day(String(s.end)))} dias após
                      o prazo. Revise as atividades dependentes.
                    </small>
                  )}
                </div>
                {can("services.edit") && (
                  <button onClick={() => open("services", s)}>Editar</button>
                )}
              </article>
            );
          })}
        </section>
      )}
    </>
  );
}

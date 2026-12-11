import { Link } from "react-router-dom";
import Notifications from "../components/Notifications";
import { procurementText } from "../assistant/procurement";
import { useState } from "react";
import { useApp } from "../app-context";
import { num, date, today, day } from "../domain/models";
import { planned, serviceStatus } from "../domain/rules";
import { Badge, Progress, Empty } from "../components/ui-elements";
export default function Schedule() {
  const { allowed: state, user, can, open, workId } = useApp(),
    [horizon, setHorizon] = useState(15),
    [view, setView] = useState("Gantt"),
    [scale, setScale] = useState("Todo o período"),
    [offset, setOffset] = useState(0);
  const rows = [...state.services].sort(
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
      <section className="panel">
        <h2>Compras antecipadas</h2>
        <p className="muted">
          Este quadro mostra apenas o horizonte escolhido. Para visualizar todas
          as etapas, use o cronograma Gantt ou Simplificado mais abaixo.
        </p>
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
        <p style={{ whiteSpace: "pre-wrap" }}>
          {procurementText(state, user, horizon)}
        </p>
      </section>
      <Notifications />
      <section className="panel">
        <h2>Histórico do agente</h2>
        {state.history
          .filter((h) => h.agentReport)
          .slice(-30)
          .reverse()
          .map((h) => (
            <details key={h.id}>
              <summary>
                {h.date} - {h.name}
              </summary>
              <p style={{ whiteSpace: "pre-wrap" }}>{h.notes}</p>
            </details>
          ))}
        {!state.history.some((h) => h.agentReport) && (
          <p>
            A primeira análise automática será registrada na próxima execução
            diária.
          </p>
        )}
      </section>
      <div className="toolbar">
        <div className="segmented">
          {["Gantt", "Simplificado"].map((v) => (
            <button
              className={v === view ? "active" : ""}
              onClick={() => setView(v)}
              key={v}
            >
              {v}
            </button>
          ))}
        </div>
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
        {scale !== "Todo o período" && (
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
      {!rows.length ? (
        <Empty />
      ) : (
        <section className="panel">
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

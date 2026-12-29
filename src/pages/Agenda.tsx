import { QuickEdit } from "./QuickEdit";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { useApp } from "../app-context";
import { day, today, num, money, sum, type Row } from "../domain/models";
import { activeServices, serviceStatus } from "../domain/rules";
import { balance } from "../domain/bulletin";
import { shortName, titleOf } from "./ProjectHeader";
export function stages(budgets: Row[]) {
  const map = new Map<string, string>();
  for (const b of budgets) {
    try {
      const sheet = JSON.parse(String(b.sourceSnapshot)).sheets.find(
        (x: { name: string }) => x.name === b.sourceSheet,
      );
      for (const r of sheet.rows) {
        const code = String(r[0]?.value).trim();
        if (/^\d+(\.\d+)?$/.test(code) && r[3]?.value && !r[4]?.value)
          map.set(b.id + ":" + code, String(r[3].value));
      }
    } catch {
      continue;
    }
  }
  return (s: Row) => {
    const c = String(s.code || "").split("."),
      id = c.slice(0, 2).join(".");
    const label =
      s.stageOverride ||
      map.get(s.budgetId + ":" + id) ||
      s.stage ||
      "Sem etapa";
    return (c.length > 2 ? id + " · " : "") + titleOf(label);
  };
}
const fmt = (v: string) =>
  new Date(v + "T12:00:00")
    .toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })
    .replace(" de ", " ")
    .replace(".", "");
export default function Agenda({ excel }: { excel: () => void }) {
  const { allowed: db, workId, can, open } = useApp();
  const now = today(),
    [offset, move] = useState(0),
    [range, setRange] = useState(0),
    [whole, showAll] = useState(false),
    [chosen, choose] = useState(""),
    [all, list] = useState(false),
    [values, toggle] = useState(false),
    [edit, editing] = useState(false),
    [search, query] = useState("");
  const month = new Date(now.slice(0, 7) + "-01T12:00Z");
  month.setUTCMonth(month.getUTCMonth() + offset);
  const start = range ? now : month.toISOString().slice(0, 10),
    last = new Date(start + "T12:00Z");
  if (range) last.setUTCDate(last.getUTCDate() + range - 1);
  else last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const end = last.toISOString().slice(0, 10);
  const stage = useMemo(() => stages(db.budgets), [db.budgets]);
  const groups = new Map<string, Row[]>();
  const services = activeServices(db).sort((a, b) =>
    String(a.code || "").localeCompare(String(b.code || ""), "pt", {
      numeric: true,
    }),
  );
  for (const s of services) {
    const key = stage(s);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(s);
  }
  const fits = (s: Row) =>
    !s.start ||
    !s.end ||
    (String(s.start) <= end && String(s.end) >= start) ||
    (!!range && String(s.end) < now && num(s, "progress") < 100);
  const key = groups.has(chosen)
    ? chosen
    : [...groups].find(([, ss]) => ss.some(fits))?.[0] ||
      [...groups.keys()][0] ||
      "";
  const items = groups.get(key) || [],
    visible = whole ? items : items.filter(fits);
  function reset(n: number) {
    move(n);
    setRange(0);
    showAll(false);
    list(false);
    editing(false);
  }
  function pick(k: string) {
    choose(k);
    showAll(true);
    list(false);
    editing(false);
    query("");
  }
  return (
    <>
      <div className="rp-line">
        <div className="rp-month">
          <button aria-label="Mês anterior" onClick={() => reset(offset - 1)}>
            ‹
          </button>
          {range
            ? fmt(now) + " – " + fmt(end)
            : month
                .toLocaleString("pt-BR", { month: "long", year: "numeric" })
                .replace(" de ", " ")}
          <button aria-label="Próximo mês" onClick={() => reset(offset + 1)}>
            ›
          </button>
        </div>
        <div className="rp-seg">
          {[0, 30, 60].map((n) => (
            <button
              key={n}
              className={!whole && range === n ? "on" : ""}
              onClick={() => {
                reset(0);
                setRange(n);
              }}
            >
              {n ? n + " dias" : offset ? "Hoje" : "Este mês"}
            </button>
          ))}
        </div>
        <Link className="rp-btn rp-right" to={"/importar?workId=" + workId}>
          Importar Excel
        </Link>
        {can("services.create") && (
          <button className="primary" onClick={() => open("services")}>
            ＋ Novo serviço
          </button>
        )}
      </div>
      <div className="rp-box">
        <div className="rp-bar">
          <button className="rp-link rp-title" onClick={() => list(!all)}>
            {all
              ? "Todas as etapas"
              : key.replace(/^.*? · /, "") || "Cronograma"}{" "}
            <small>{all ? services.length : visible.length} serviços　⌄</small>
          </button>
          {!all && (
            <QuickEdit
              key={key + "name"}
              rows={items}
              mode="grupo"
              label={key.replace(/^.*? · /, "")}
              renamed={(n) =>
                choose(
                  (key.includes(" · ") ? key.split(" · ")[0] + " · " : "") +
                    titleOf(n),
                )
              }
            />
          )}
          <button className="rp-link rp-right" onClick={() => toggle(!values)}>
            {values ? "Ocultar valores" : "Ver valores"}
          </button>
          {!all && can("services.edit") && (
            <button className="rp-link" onClick={() => editing(!edit)}>
              {edit ? "Concluir edição" : "Editar etapa"}
            </button>
          )}
        </div>
        {all ? (
          <>
            <div className="rp-bar">
              <input
                placeholder="Buscar etapa, código ou serviço"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
            </div>
            {[...groups]
              .filter(([k, ss]) =>
                (k + " " + ss.map((x) => x.code + " " + x.name).join(" "))
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map(([k, ss]) => (
                <button key={k} className="rp-group" onClick={() => pick(k)}>
                  {k}
                  <small>
                    {ss.filter(fits).length} no período · {ss.length} no total
                  </small>
                  <b className="rp-right">{values ? money(sum(ss)) : ""} ›</b>
                </button>
              ))}
          </>
        ) : (
          <>
            {whole && (
              <div className="rp-bar">
                {key} · todas as datas
                <button
                  className="rp-link rp-right"
                  onClick={() => showAll(false)}
                >
                  Filtrar por período
                </button>
              </div>
            )}
            {edit && (
              <div className="rp-bar">
                Escolha um serviço da etapa para editar nome, datas, valores ou
                grupo.
              </div>
            )}
            {values && (
              <div className="rp-bar">
                <div>
                  Contrato da obra: <b>{money(num(db.works[0], "amount"))}</b>
                  <QuickEdit rows={db.works} mode="obra" />
                </div>
                <div>
                  Etapa completa: <b>{money(sum(items))}</b>
                  <QuickEdit key={key} rows={items} mode="etapa" />
                </div>
              </div>
            )}
            <div className="rp-row rp-head">
              <span>Serviço</span>
              <span>Datas previstas</span>
              <span>Executado</span>
              <span>Situação</span>
              <span />
            </div>
            {!visible.length && (
              <div className="rp-bar">
                Nenhum serviço neste período.{" "}
                <button className="rp-link" onClick={() => showAll(true)}>
                  Mostrar todas as datas
                </button>
              </div>
            )}
            {visible.map((s) => {
              const p = num(s, "progress"),
                no = !s.start || !s.end,
                late = Math.round(day(now) - day(String(s.end))),
                a = balance(s, db.measurements);
              const status =
                p >= 100
                  ? "Concluído"
                  : no
                    ? "Sem data"
                    : late > 0
                      ? late + " dia" + (late > 1 ? "s" : "") + " de atraso"
                      : String(s.start) > now
                        ? "Programado"
                        : serviceStatus(s) === "Atenção"
                          ? "Abaixo do plano"
                          : "Em dia";
              const color = status.includes("atraso")
                ? "late"
                : status === "Abaixo do plano"
                  ? "warn"
                  : no || status === "Programado"
                    ? "neutral"
                    : "good";
              const dates = no
                ? "Definir datas"
                : String(s.start).slice(0, 7) === String(s.end).slice(0, 7)
                  ? String(s.start).slice(8) + " a " + fmt(String(s.end))
                  : fmt(String(s.start)) + " – " + fmt(String(s.end));
              const change = () => open("services", s);
              return (
                <div className="rp-row" key={s.id}>
                  <div>
                    <details>
                      <summary title={s.name}>{shortName(s)}</summary>
                      <small>
                        {s.code} · {s.name}
                        <br />
                        {s.start} – {s.end} · {s.scheduleSource}
                      </small>
                    </details>
                    <QuickEdit rows={[s]} mode="nome" label={s.name} />
                    {values && (
                      <small>
                        Contrato {money(a.cap)}
                        <QuickEdit rows={[s]} mode="serviço" /> · medido{" "}
                        {money(a.used)} · saldo {money(a.left)}
                      </small>
                    )}
                  </div>
                  <div>
                    <span className="rp-link">{dates}</span>
                    <QuickEdit rows={[s]} mode="datas" />
                  </div>
                  <div>
                    {+p.toFixed(2)}%
                    <div className={"rp-track " + color}>
                      <div style={{ width: p + "%" }} />
                    </div>
                  </div>
                  <span className={"rp-tag " + color}>{status}</span>
                  {edit || no ? (
                    <button disabled={!can("services.edit")} onClick={change}>
                      {edit ? "Editar" : "Planejar"}
                    </button>
                  ) : (
                    <button
                      disabled={!can("measurements.create") || a.left <= 0}
                      onClick={() =>
                        open("measurements", {
                          id: "",
                          name: "",
                          serviceId: s.id,
                          workId,
                          status: "Rascunho",
                        })
                      }
                    >
                      {a.left <= 0 ? "Medido" : "Medir"}
                    </button>
                  )}
                </div>
              );
            })}
          </>
        )}
        <div className="rp-bar">
          <button className="rp-link" onClick={() => list(!all)}>
            {all ? "Voltar" : "Ver todas as etapas　→"}
          </button>
          <small className="rp-right">Plano atual　·</small>
          <button className="rp-link" onClick={excel}>
            Consultar Excel original
          </button>
        </div>
      </div>
    </>
  );
}

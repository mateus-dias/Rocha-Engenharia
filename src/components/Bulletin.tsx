import { ProjectHeader, shortName } from "../pages/ProjectHeader";
import { stages } from "../pages/Agenda";
import { useMemo } from "react";
import { date } from "../domain/models";
import { useState, useRef, useCallback, useEffect } from "react";
import { useApp } from "../app-context";
import { type Row, money, today, num, sum } from "../domain/models";
import {
  balance,
  compute,
  decimal,
  type Sheet,
  type Line,
} from "../domain/bulletin";
import { activeServices } from "../domain/rules";
import Modal from "./dialog-window";
const options = {
  period: "% do serviço neste período",
  total: "% total acumulado do serviço",
  qty: "Quantidade neste período",
  cash: "Valor (R$) · só financeiro",
  linear: "Valor (R$) · confirmo preço uniforme e equivalência física",
};
const fmt = (v: number) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: 6 });
export default function Bulletin({
  row,
  save,
  close,
}: {
  row: Row;
  save: (s: Sheet) => Promise<void>;
  close: () => void;
}) {
  const { allowed: db, can } = useApp();
  const stage = useMemo(() => stages(db.budgets), [db.budgets]);
  const nextName = (id: unknown) =>
    String(
      1 +
        db.measurements
          .filter((m) => m.workId === id && /^\d{1,8}$/.test(m.name))
          .reduce((n, m) => Math.max(n, Number(m.name)), 0),
    ).padStart(2, "0");
  const old = row.sheetId
      ? db.measurements.filter((x) => x.sheetId === row.sheetId)
      : [],
    locked = old[0]?.status === "Aprovada";
  const [b, set] = useState<Sheet>(() => ({
    id: String(row.sheetId || ""),
    workId: String(row.workId || ""),
    name: row.name || nextName(row.workId),
    from: String(row.from || row.date),
    to: String(row.to || row.date),
    date: String(row.date),
    status:
      row.status === "Aprovada" && (row.id || row.release === "Liberado")
        ? "Aprovada"
        : "Rascunho",
    release: row.release === "Liberado" ? "Liberado" : "Pendente",
    releasedOn: String(row.releasedOn || today()),
    notes: String(row.notes || ""),
    expected: String(row.expected || ""),
    lines: old.length
      ? old.map((x) => ({
          serviceId: String(x.serviceId),
          mode: x.mode as Line["mode"],
          input: String(x.input),
        }))
      : row.serviceId
        ? [
            {
              serviceId: String(row.serviceId),
              mode: row.percent ? "period" : row.amount ? "cash" : "total",
              input: row.percent
                ? String(row.percent)
                : row.amount
                  ? String(num(row, "amount") / 100)
                  : "",
            },
          ]
        : [],
  }));
  const [q, search] = useState(""),
    [group, filter] = useState(""),
    [pending, limit] = useState(true),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [page, show] = useState(0);
  const [dates, setDates] = useState(!b.workId),
    [adding, add] = useState(!b.lines.length),
    [review, check] = useState(locked || b.status === "Aprovada"),
    [notes, note] = useState(!!b.notes);
  const dirty = useRef(false),
    saving = useRef(false);
  const exit = useCallback(() => {
    if (
      !saving.current &&
      (!dirty.current || confirm("Descartar alterações não salvas?"))
    )
      close();
  }, [close]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (dirty.current) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  function patch(change: Partial<Sheet>) {
    dirty.current = true;
    fail("");
    set({ ...b, ...change });
  }
  const work = db.works.find((x) => x.id === b.workId);
  const services = activeServices(db).filter((x) => x.workId === b.workId);
  const ms = db.measurements.filter(
    (x) =>
      x.workId === b.workId &&
      !old.includes(x) &&
      (!locked ||
        !x.sheetId ||
        num(x, "sequence") <
          num(old.find((o) => o.serviceId === x.serviceId) || x, "sequence") ||
        !old.some((o) => o.serviceId === x.serviceId)),
  );
  const free = services.filter(
    (x) =>
      !b.lines.some((l) => l.serviceId === x.id) &&
      (!group || stage(x) === group) &&
      (!pending || balance(x, ms).left > 0) &&
      [x.code, x.name, x.stage]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const rows = b.lines.map((l) => {
    const s = services.find((x) => x.id === l.serviceId)!;
    const prior = old.find((x) => x.serviceId === l.serviceId);
    try {
      const c =
        locked && prior
          ? {
              amount: num(prior, "amount"),
              quantity: num(prior, "quantity"),
              percent: num(prior, "percent"),
              remaining: balance(s, ms).left - num(prior, "amount"),
              acc: balance(s, ms).prior + num(prior, "percent"),
            }
          : compute(s, ms, l);
      return { s, l, c, error: "" };
    } catch (e) {
      return { s, l, c: null, error: (e as Error).message };
    }
  });
  const total = rows.reduce((a, r) => a + (r.c?.amount || 0), 0),
    approved = sum(ms.filter((x) => x.status === "Aprovada"));
  let diff = "";
  if (b.expected.trim())
    try {
      diff = money(Math.round(decimal(b.expected, 2) * 100) - total);
    } catch {
      diff = "Confira o valor esperado";
    }
  const stopped = ["Cancelada", "Rejeitada"].includes(b.status);
  function update(l: Line, o: Partial<Line>) {
    patch({ lines: b.lines.map((x) => (x === l ? { ...x, ...o } : x)) });
  }
  function period(days: number) {
    const d = new Date(b.to + "T12:00Z");
    if (!Number.isFinite(+d)) return;
    d.setUTCDate(days ? d.getUTCDate() - days + 1 : 1);
    patch({ from: d.toISOString().slice(0, 10) });
  }
  function fill() {
    const list = free.filter((s) => {
      const a = balance(s, ms);
      return a.left > 0 && !a.unknown;
    });
    if (
      list.length &&
      confirm(
        "Incluir " +
          list.length +
          " serviços filtrados com 100% acumulado? Saldo: " +
          money(list.reduce((a, s) => a + balance(s, ms).left, 0)) +
          ". Confirme somente o que foi executado.",
      )
    )
      patch({
        lines: b.lines.concat(
          list.map((s) => ({
            serviceId: s.id,
            mode: "total" as const,
            input: "100",
          })),
        ),
      });
  }
  async function submit(b: Sheet) {
    if (saving.current) return;
    if (
      !stopped &&
      (!b.name.trim() ||
        !b.workId ||
        !b.date ||
        !b.from ||
        !b.to ||
        b.from > b.to ||
        b.to > b.date ||
        b.date > today())
    ) {
      setDates(true);
      fail("Confira número, obra e datas do período.");
      return;
    }
    if (!stopped && rows.some((r) => r.error)) {
      fail("Confira os itens indicados antes de gravar.");
      return;
    }
    if (!b.lines.length) {
      fail("Adicione pelo menos um serviço.");
      return;
    }
    if (
      b.status !== "Rascunho" &&
      !confirm(
        b.status +
          " · " +
          b.name +
          " · " +
          b.lines.length +
          " serviços · " +
          money(total) +
          " · " +
          b.release +
          ". Confirmar?",
      )
    )
      return;
    saving.current = true;
    wait(true);
    fail("");
    try {
      await save(b);
      dirty.current = false;
      close();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
      saving.current = false;
    }
  }

  const leave = () => {
    if (
      saving.current ||
      (dirty.current && !confirm("Descartar alterações não salvas?"))
    )
      return false;
    close();
    return true;
  };
  return (
    <Modal title="Boletim de medição" close={exit}>
      <div className="rp rp-sheet">
        <ProjectHeader tab="Medições" w={work} leave={leave} />
        <div className="rp-wrap">
          <div className="rp-line">
            <h2>Medição {b.name}</h2>
            <button onClick={() => setDates(!dates)}>
              {date(b.from)} a {date(b.to)}　⌄
            </button>
            <button
              className="rp-link rp-right"
              onClick={() => setDates(!dates)}
            >
              Editar período e datas
            </button>
            <button aria-label="Fechar boletim" onClick={exit}>
              ×
            </button>
          </div>
          {dates && (
            <div className="rp-box rp-pad">
              {" "}
              <div className="cells">
                <label>
                  Obra
                  <select
                    disabled={!!b.id}
                    value={b.workId}
                    onChange={(e) => {
                      if (
                        !b.lines.length ||
                        confirm(
                          "Trocar a obra e retirar os itens desta prévia?",
                        )
                      ) {
                        patch({
                          workId: e.target.value,
                          name: nextName(e.target.value),
                          lines: [],
                        });
                        add(true);
                        show(0);
                        filter("");
                        search("");
                      }
                    }}
                  >
                    <option value="" disabled>
                      Selecione a obra
                    </option>
                    {db.works.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Número da medição
                  <input
                    disabled={locked}
                    value={b.name}
                    onChange={(e) => patch({ name: e.target.value })}
                  />
                </label>
                {(["from", "to", "date"] as const).map((k, i) => (
                  <label key={k}>
                    {
                      [
                        "Início do período",
                        "Fim do período",
                        "Data da medição",
                      ][i]
                    }
                    <input
                      disabled={locked}
                      type="date"
                      value={b[k]}
                      onChange={(e) => patch({ [k]: e.target.value })}
                    />
                  </label>
                ))}
                <label>
                  Total esperado (R$) · opcional
                  <input
                    disabled={locked}
                    inputMode="decimal"
                    value={b.expected}
                    onChange={(e) => patch({ expected: e.target.value })}
                  />
                </label>
              </div>
              {!locked && (
                <>
                  <div className="bar">
                    Até a data final:{" "}
                    {[1, 7, 15, 0].map((n, i) => (
                      <button key={n} onClick={() => period(n)}>
                        {["Dia", "7 dias", "15 dias", "Desde o dia 1"][i]}
                      </button>
                    ))}
                    <button
                      onClick={() =>
                        patch({
                          from: String(work?.start || b.from),
                          to: today(),
                          date: today(),
                        })
                      }
                    >
                      Final · desde o início da obra
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
          <div className="rp-box">
            <div className="rp-bar">
              <b>Quanto de cada serviço está pronto até hoje?</b>
              {!locked && (
                <button
                  className="rp-link rp-right chosen"
                  onClick={() => add(!adding)}
                >
                  {adding ? "Fechar lista" : "＋ Adicionar serviço"}
                </button>
              )}
            </div>
            {adding && !locked && (
              <>
                <div className="rp-pad">
                  {" "}
                  <div className="cells">
                    <label>
                      Buscar serviço
                      <input
                        value={q}
                        placeholder="Código ou nome"
                        onChange={(e) => {
                          search(e.target.value);
                          show(0);
                        }}
                      />
                    </label>
                    <label>
                      Etapa
                      <select
                        value={group}
                        onChange={(e) => {
                          filter(e.target.value);
                          show(0);
                        }}
                      >
                        <option value="">Todas</option>
                        {[...new Set(services.map(stage))].map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="bar">
                    <label>
                      <input
                        type="checkbox"
                        checked={pending}
                        onChange={(e) => {
                          limit(e.target.checked);
                          show(0);
                        }}
                      />{" "}
                      Só com saldo
                    </label>
                    <b>{free.length} disponíveis</b>
                    {group && (
                      <button onClick={fill}>
                        Medir saldos elegíveis da etapa filtrada
                      </button>
                    )}
                  </div>
                  <details open>
                    <summary>Adicionar serviços</summary>
                    <div style={{ maxHeight: "24vh", overflow: "auto" }}>
                      {free.slice(page * 15, page * 15 + 15).map((s) => {
                        const a = balance(s, ms);
                        return (
                          <div key={s.id} className="bar">
                            <button
                              disabled={a.left <= 0}
                              onClick={() => {
                                patch({
                                  lines: [
                                    ...b.lines,
                                    {
                                      serviceId: s.id,
                                      mode: a.unknown ? "cash" : "total",
                                      input: "",
                                    },
                                  ],
                                });
                                show(0);
                                add(false);
                              }}
                            >
                              + {s.code} {s.name} ·{" "}
                              {a.left > 0 ? money(a.left) : "Sem saldo"}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <button disabled={!page} onClick={() => show(page - 1)}>
                      Anterior
                    </button>
                    <button
                      disabled={(page + 1) * 15 >= free.length}
                      onClick={() => show(page + 1)}
                    >
                      Próxima
                    </button>
                  </details>
                </div>
              </>
            )}

            {rows.map(({ s, l, c, error }, i) => {
              if (!s)
                return (
                  <button
                    key={l.serviceId}
                    onClick={() =>
                      patch({ lines: b.lines.filter((x) => x !== l) })
                    }
                  >
                    Retirar serviço indisponível
                  </button>
                );
              const a = balance(s, ms);
              return (
                <div key={s.id}>
                  {(!i ||
                    !rows[i - 1].s ||
                    stage(rows[i - 1].s) !== stage(s)) && (
                    <div className="rp-row measure rp-head">
                      <span>{stage(s).replace(/^.*? · /, "")}</span>
                      <span>Contratado</span>
                      <span>Já medido</span>
                      <span>
                        {l.mode === "total" ? "Pronto até hoje" : "Entrada"}
                      </span>
                      <span>Nesta medição</span>
                    </div>
                  )}
                  <div className="rp-row measure">
                    <div>
                      <b title={s.name}>{shortName(s)}</b>
                      {!locked && (
                        <div>
                          <button
                            className="rp-link"
                            onClick={() =>
                              update(l, {
                                mode: a.unknown
                                  ? "cash"
                                  : l.mode === "total"
                                    ? "qty"
                                    : "total",
                                input: "",
                              })
                            }
                          >
                            {a.unknown
                              ? "Medir por valor"
                              : l.mode === "total"
                                ? "Medir por quantidade"
                                : "Medir por percentual acumulado"}
                          </button>
                          <details>
                            <summary>Opções</summary>
                            <small>
                              {s.code} · {s.name} · {s.quantity} {s.unit}
                            </small>
                            <select
                              aria-label="Forma de lançamento"
                              value={l.mode}
                              onChange={(e) =>
                                update(l, {
                                  mode: e.target.value as Line["mode"],
                                  input: "",
                                })
                              }
                            >
                              {Object.entries(options).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v}
                                </option>
                              ))}
                            </select>
                            {!a.unknown && (
                              <button
                                onClick={() =>
                                  update(l, { mode: "total", input: "100" })
                                }
                              >
                                Medir saldo
                              </button>
                            )}
                            <button
                              onClick={() =>
                                patch({ lines: b.lines.filter((x) => x !== l) })
                              }
                            >
                              Retirar item
                            </button>
                          </details>
                        </div>
                      )}
                    </div>
                    <span>
                      <small className="rp-mobile">Contratado</small>
                      {money(a.cap)}
                    </span>
                    <span>
                      <small className="rp-mobile">Já medido</small>
                      {a.unknown ? money(a.used) : fmt(a.prior) + "%"}
                    </span>
                    <label>
                      <small className={l.mode === "total" ? "rp-mobile" : ""}>
                        {l.mode === "total"
                          ? "Pronto até hoje"
                          : options[l.mode]}
                      </small>
                      <span className="rp-input">
                        <input
                          aria-label={options[l.mode]}
                          disabled={locked}
                          inputMode="decimal"
                          value={l.input}
                          onChange={(e) => update(l, { input: e.target.value })}
                        />
                        {l.mode === "qty"
                          ? s.unit
                          : l.mode === "period" || l.mode === "total"
                            ? "%"
                            : "R$"}
                      </span>
                    </label>
                    <b>
                      <small className="rp-mobile">Nesta medição</small>
                      {c ? money(c.amount) : "—"}
                    </b>
                  </div>
                  {error && l.input && <div className="error">{error}</div>}
                </div>
              );
            })}
            <div className="rp-bar">
              <small>100% significa que o serviço inteiro foi concluído.</small>
              <b className="rp-right">Total da medição</b>
              <h2>{money(total)}</h2>
            </div>
          </div>
          {diff && <p>Diferença para o esperado: {diff}</p>}
          {review && (
            <div className="rp-box rp-pad">
              <h2>
                Revisão · {b.lines.length} serviços · {money(total)}
              </h2>
              <p>
                {work?.name} · Data da medição: {date(b.date)}
              </p>
              <p>
                Saldo da obra após aprovação:{" "}
                {money(num(work || row, "amount") - approved - total)}. Aprovar
                não registra recebimento.
              </p>{" "}
              <div className="cells">
                <label>
                  Situação
                  <select
                    value={b.status}
                    onChange={(e) =>
                      patch({
                        status: e.target.value as Sheet["status"],
                        release:
                          e.target.value === "Aprovada"
                            ? b.release
                            : "Pendente",
                      })
                    }
                  >
                    {!locked && <option>Rascunho</option>}
                    <option>Aprovada</option>
                    {b.id && can("measurements.delete") && (
                      <option>Cancelada</option>
                    )}
                    {b.id && !locked && can("measurements.delete") && (
                      <option>Rejeitada</option>
                    )}
                  </select>
                </label>
                <label>
                  Liberação
                  <select
                    disabled={b.status !== "Aprovada"}
                    value={b.release}
                    onChange={(e) =>
                      patch({ release: e.target.value as Sheet["release"] })
                    }
                  >
                    <option>Pendente</option>
                    <option>Liberado</option>
                  </select>
                </label>
                {b.release === "Liberado" && (
                  <label>
                    Data de autorização
                    <input
                      type="date"
                      value={b.releasedOn}
                      onChange={(e) => patch({ releasedOn: e.target.value })}
                    />
                  </label>
                )}
              </div>
            </div>
          )}
          {(notes || stopped) && (
            <label>
              {stopped ? "Motivo obrigatório" : "Observações"}
              <textarea
                value={b.notes}
                onChange={(e) => patch({ notes: e.target.value })}
              />
            </label>
          )}
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <div className="rp-line">
            <button className="rp-link" onClick={() => note(!notes)}>
              ＋ Observações
            </button>
            {!locked && !review && (
              <button
                className="rp-right"
                disabled={busy}
                onClick={() =>
                  submit({ ...b, status: "Rascunho", release: "Pendente" })
                }
              >
                Salvar rascunho
              </button>
            )}
            {review ? (
              <button
                className="primary rp-right"
                disabled={busy}
                onClick={() => submit(b)}
              >
                {stopped
                  ? "Confirmar encerramento"
                  : b.status === "Rascunho"
                    ? "Salvar rascunho"
                    : "Confirmar boletim"}
              </button>
            ) : (
              <button
                className="primary"
                disabled={busy}
                onClick={() => {
                  if (!b.lines.length || rows.some((r) => r.error)) {
                    fail("Selecione e preencha os serviços antes de revisar.");
                    return;
                  }
                  patch({ status: "Aprovada" });
                  check(true);
                  add(false);
                  requestAnimationFrame(() =>
                    document
                      .querySelector(".rp-sheet .rp-line:last-child")
                      ?.scrollIntoView({ block: "end" }),
                  );
                }}
              >
                Revisar medição　→
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}

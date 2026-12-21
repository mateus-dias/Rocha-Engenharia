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
const stage = (s: Row) =>
  String(s.code || "")
    .split(".")
    .slice(0, 2)
    .join(".") +
  " " +
  (s.stage || "Sem etapa");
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
  const old = row.sheetId
      ? db.measurements.filter((x) => x.sheetId === row.sheetId)
      : [],
    locked = old[0]?.status === "Aprovada";
  const [b, set] = useState<Sheet>(() => ({
    id: String(row.sheetId || ""),
    workId: String(row.workId || ""),
    name: row.name,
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
              mode: row.percent ? "period" : row.amount ? "cash" : "period",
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
  async function submit() {
    if (saving.current) return;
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
  return (
    <Modal
      title={b.id ? "Editar boletim de medição" : "Novo boletim de medição"}
      close={exit}
    >
      <style>
        {
          "dialog:has(.bm){width:1140px;padding:16px}.bm section{padding:12px 0;border-top:1px solid #ddd}.bm .bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}.bm button{height:auto;white-space:normal;padding:7px}.bm label,.bm select,.bm input{min-width:0;max-width:100%}.bm .cells{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(185px,100%),1fr));gap:9px}.bm .bar button{text-align:left}.bm .foot{position:sticky;bottom:-16px;background:white;padding:9px 0;border-top:1px solid #ccc;z-index:3}.bm small{display:block;overflow-wrap:anywhere}.bm progress{accent-color:#087650;max-width:100%}.bm{overflow-wrap:anywhere}.bm .error{max-height:16vh;overflow:auto}"
        }
      </style>
      <div className="bm">
        <div className="cells">
          <label>
            Obra
            <select
              disabled={!!b.id}
              value={b.workId}
              onChange={(e) => {
                if (
                  !b.lines.length ||
                  confirm("Trocar a obra e retirar os itens desta prévia?")
                ) {
                  patch({ workId: e.target.value, lines: [] });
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
              {["Início do período", "Fim do período", "Data da medição"][i]}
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
            <p>
              Escolha os serviços executados. Use 100% acumulado para medir só o
              saldo restante. Percentuais e quantidades usam o valor
              proporcional contratado, já com BDI quando incluído.
            </p>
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
            <details open={!b.lines.length || !!q || !!group}>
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
                                mode: a.unknown ? "cash" : "period",
                                input: "",
                              },
                            ],
                          });
                          show(0);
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
          </>
        )}
        {rows.map(({ s, l, c, error }) => {
          if (!s)
            return (
              <p key={l.serviceId}>
                Serviço indisponível{" "}
                {!locked && (
                  <button
                    onClick={() =>
                      patch({ lines: b.lines.filter((x) => x !== l) })
                    }
                  >
                    Retirar
                  </button>
                )}
              </p>
            );
          const a = balance(s, ms);
          return (
            <section key={s.id}>
              <b>
                {s.code} · {s.name}
              </b>
              <small>
                Contrato {money(a.cap)} · {s.quantity} {s.unit} · unitário{" "}
                {s.unitPriceDecimal || money(num(s, "unitPrice"))} · aprovado{" "}
                {money(a.used)} · saldo {money(a.left)}
              </small>
              <small>
                {a.unknown
                  ? "Histórico físico não conciliado"
                  : "Anterior " +
                    fmt(a.prior) +
                    "% · " +
                    fmt(a.units) +
                    " " +
                    (s.unit || "") +
                    " · restam " +
                    fmt(100 - a.prior) +
                    "%"}
              </small>
              <div className="cells">
                <label>
                  Entrada
                  <select
                    disabled={locked}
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
                </label>
                <label>
                  {options[l.mode]}
                  <input
                    inputMode="decimal"
                    disabled={locked}
                    value={l.input}
                    onChange={(e) => update(l, { input: e.target.value })}
                  />
                </label>
                <div>
                  <b>{c ? money(c.amount) : "—"}</b>
                  {c && (
                    <>
                      <small>
                        Saldo após {money(c.remaining)} ·{" "}
                        {fmt((c.amount * 100) / a.cap)}% financeiro do item
                      </small>
                      {l.mode !== "cash" && (
                        <>
                          <progress value={c.acc} max={100} />
                          <small>
                            Período {fmt(c.percent)}% · {fmt(c.quantity)}{" "}
                            {s.unit} · acumulado {fmt(c.acc)}% · restam{" "}
                            {fmt(num(s, "quantity") - a.units - c.quantity)}{" "}
                            {s.unit}
                          </small>
                        </>
                      )}
                    </>
                  )}
                </div>
              </div>
              {!locked && (
                <div className="bar">
                  {!a.unknown &&
                    [25, 50, 75, 100].map((n) => (
                      <button
                        key={n}
                        onClick={() =>
                          update(l, { mode: "total", input: String(n) })
                        }
                      >
                        {n === 100 ? "Medir saldo" : n + "% acumulado"}
                      </button>
                    ))}
                  <button
                    onClick={() =>
                      patch({ lines: b.lines.filter((x) => x !== l) })
                    }
                  >
                    Retirar item
                  </button>
                </div>
              )}
              {error && l.input && <p className="error">{error}</p>}
            </section>
          );
        })}
        <div className="cells">
          <label>
            Situação
            <select
              value={b.status}
              onChange={(e) =>
                patch({
                  status: e.target.value as Sheet["status"],
                  release:
                    e.target.value === "Aprovada" ? b.release : "Pendente",
                })
              }
            >
              {!locked && <option>Rascunho</option>}
              <option>Aprovada</option>
              {b.id && can("measurements.delete") && <option>Cancelada</option>}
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
          <label>
            {stopped ? "Motivo obrigatório" : "Observações"}
            <textarea
              value={b.notes}
              onChange={(e) => patch({ notes: e.target.value })}
            />
          </label>
        </div>
        <div className="foot">
          <b>
            {rows.length} itens · {money(total)}
          </b>{" "}
          · diferença: {diff || "—"}
          <small>
            Impacto financeiro na obra{" "}
            {work?.amount
              ? fmt((total * 100) / num(work, "amount")) + "%"
              : "—"}{" "}
            · saldo da obra após aprovação{" "}
            {money(num(work || row, "amount") - approved - total)}
          </small>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy} onClick={submit}>
            {busy
              ? "Salvando…"
              : b.status === "Rascunho"
                ? "Salvar rascunho"
                : b.status === "Aprovada"
                  ? "Confirmar boletim"
                  : "Confirmar encerramento"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

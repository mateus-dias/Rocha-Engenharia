import { useState } from "react";
import { Pencil } from "lucide-react";
import { useApp } from "../app-context";
import { type Row, money, num, sum } from "../domain/models";
import { blocked, split } from "../domain/reprice";
import { activeServices } from "../domain/rules";
const fmt = (n: number) => (n / 100).toFixed(2).replace(".", ",");
function cents(v: string) {
  const t = v.trim();
  if (
    !/^(?:\d+|\d{1,3}(?:\.\d{3})+)(,\d{1,2})?$/.test(t) &&
    !/^\d+\.\d{1,2}$/.test(t)
  )
    return NaN;
  const n = Number(
    (/\.\d{3}(,|$)/.test(t) ? t.replaceAll(".", "") : t).replace(",", "."),
  );
  return n <= 9999999999.99 ? Math.round(n * 100) : NaN;
}
type Props = {
  mode: "obra" | "etapa" | "serviço" | "nome" | "grupo" | "datas";
  rows: Row[];
  label?: string;
  renamed?: (value: string) => void;
};
export function QuickEdit(p: Props) {
  const { can, allowed } = useApp();
  const [active, set] = useState(false);
  if (
    !p.rows.length ||
    !can(p.mode === "obra" ? "works.edit" : "services.edit")
  )
    return null;
  if (p.mode === "serviço" && blocked(p.rows[0], allowed.measurements))
    return <small>Valor protegido por medição</small>;
  const title =
    "Editar " +
    {
      obra: "valor da obra",
      etapa: "valor da etapa",
      serviço: "valor do serviço",
      nome: "nome do serviço",
      grupo: "nome da etapa",
      datas: "datas previstas",
    }[p.mode];
  return active ? (
    <Form {...p} close={() => set(false)} />
  ) : (
    <button
      className="rp-link quick-pencil"
      aria-label={title}
      title={title}
      onClick={() => set(true)}
    >
      <Pencil size={15} />
    </button>
  );
}
function Form({
  mode,
  rows,
  label,
  renamed,
  close,
}: Props & { close: () => void }) {
  const { allowed: db, save, adjust, can } = useApp();
  const w = db.works[0],
    s = rows[0],
    base = num(w, "amount"),
    original = mode === "obra" ? base : sum(rows);
  const [value, set] = useState(label ?? fmt(original)),
    [start, from] = useState(String(s.start || "")),
    [end, to] = useState(String(s.end || ""));
  const [manual, choose] = useState(false),
    [fields, fill] = useState<Record<string, string>>({}),
    [both, include] = useState(false),
    [busy, wait] = useState(false),
    [error, fail] = useState("");
  const name = mode === "nome" || mode === "grupo",
    dates = mode === "datas",
    group = mode === "etapa",
    direct = mode === "obra";
  const eligible = rows.filter((r) => !blocked(r, db.measurements)),
    fixed = original - sum(eligible),
    target = cents(value);
  const amounts = new Map(
    split(eligible, target - fixed).map((r) => [r.id, r.amount]),
  );
  const changes = eligible.map((r) => ({
    id: r.id,
    before: num(r, "amount"),
    amount: manual
      ? cents(fields[r.id] ?? fmt(num(r, "amount")))
      : (amounts.get(r.id) ?? 0),
  }));
  const delta = target - original,
    total = changes.reduce((a, x) => a + x.amount, fixed);
  const contract = direct ? target : both ? base + delta : base;
  const budget = sum(activeServices(db)) + (direct ? 0 : delta);
  const valid = name
    ? !!value.trim() && value.trim() !== label
    : dates
      ? start && end && end >= start
      : target > 0 &&
        !!delta &&
        contract > 0 &&
        (direct || (total === target && changes.every((x) => x.amount > 0)));
  async function commit() {
    if (!valid || busy) return;
    wait(true);
    fail("");
    try {
      if (mode === "nome") await save("services", { ...s, name: value.trim() });
      else if (dates) {
        const changed = start !== s.start || end !== s.end;
        if (
          changed &&
          s.plan &&
          !confirm(
            "Substituir a curva deste serviço por planejamento linear nas novas datas?",
          )
        )
          return;
        await save("services", {
          ...s,
          start,
          end,
          ...(changed && s.plan
            ? { plan: "", scheduleSource: "Reprogramado manualmente" }
            : {}),
        });
      } else {
        await adjust({
          workId: w.id,
          base,
          contract: name ? base : contract,
          items: direct
            ? []
            : name
              ? rows.map((r) => ({
                  id: r.id,
                  before: num(r, "amount"),
                  stage: value.trim(),
                }))
              : changes.filter((x) => x.before !== x.amount),
        });
        if (name) renamed?.(value.trim());
      }
      close();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <fieldset className="quick-form" disabled={busy}>
      {dates ? (
        <>
          <label>
            Início
            <input
              type="date"
              value={start}
              onChange={(e) => from(e.target.value)}
            />
          </label>
          <label>
            Fim
            <input
              type="date"
              value={end}
              onChange={(e) => to(e.target.value)}
            />
          </label>
        </>
      ) : (
        <label>
          {name
            ? mode === "grupo"
              ? "Nome da etapa"
              : "Nome do serviço"
            : "Novo valor (R$)"}
          <input
            autoFocus
            maxLength={name ? 200 : 20}
            inputMode={name ? "text" : "decimal"}
            value={value}
            onChange={(e) => set(e.target.value)}
          />
        </label>
      )}
      {group && (
        <>
          <span>
            Etapa inteira · {rows.length} serviços ·{" "}
            {rows.length - eligible.length} protegidos por medição
          </span>
          <div className="rp-seg">
            <button
              aria-pressed={!manual}
              className={!manual ? "on" : ""}
              onClick={() => choose(false)}
            >
              Distribuir proporcionalmente
            </button>
            <button
              aria-pressed={manual}
              className={manual ? "on" : ""}
              onClick={() => choose(true)}
            >
              Escolher manualmente
            </button>
          </div>
          <div className="quick-list">
            {rows.map((r) => (
              <label key={r.id}>
                {r.code} {r.name} · {money(num(r, "amount"))}
                {!amounts.has(r.id) && !eligible.includes(r) ? (
                  " · Protegido"
                ) : manual ? (
                  <input
                    inputMode="decimal"
                    value={fields[r.id] ?? fmt(num(r, "amount"))}
                    onChange={(e) =>
                      fill({ ...fields, [r.id]: e.target.value })
                    }
                  />
                ) : amounts.has(r.id) ? (
                  " → " + money(amounts.get(r.id)!)
                ) : (
                  ""
                )}
              </label>
            ))}
          </div>
          {Number.isFinite(target - total) && target !== total && (
            <b>Diferença a distribuir: {money(target - total)}</b>
          )}
        </>
      )}
      {!name &&
        !dates &&
        (target > 0 ? (
          <>
            <span>
              Atual: {money(original)} · Variação: {money(delta)}
            </span>
            {!direct && can("works.edit") && (
              <label>
                <input
                  type="checkbox"
                  checked={both}
                  onChange={(e) => include(e.target.checked)}
                />{" "}
                Aplicar a diferença também ao contrato da obra
              </label>
            )}
            <b>
              Contrato: {money(base)} → {money(contract)}
            </b>
            <span>
              Serviços da obra: {money(budget)} · Contrato menos serviços:{" "}
              {money(contract - budget)}
            </span>
            {direct ? (
              <span>Os serviços não serão redistribuídos.</span>
            ) : (
              <span>
                O preço unitário será recalculado. O Excel original será
                preservado.
              </span>
            )}
          </>
        ) : (
          <span>Informe um valor positivo, como 16.000,00.</span>
        ))}
      {error && <span role="alert">{error}</span>}
      <div>
        <button className="primary" disabled={!valid} onClick={commit}>
          Confirmar alteração
        </button>{" "}
        <button onClick={close}>Cancelar</button>
      </div>
    </fieldset>
  );
}

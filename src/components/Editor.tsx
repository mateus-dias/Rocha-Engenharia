import { useState } from "react";
import { type Kind, type Row, type State, num } from "../domain/models";
import { defaults, permissionKeys } from "../domain/rules";
import { fields, titles } from "./Fields";
import Modal from "./dialog-window";
import Photos from "./Photos";
import { demoMode } from "../cloud/client";
export default function Editor({
  kind,
  row,
  state,
  save,
  close,
}: {
  kind: Kind;
  row: Row;
  state: State;
  save: (r: Row) => Promise<void>;
  close: () => void;
}) {
  const [value, set] = useState<Row>({ ...row });
  const [error, fail] = useState(""),
    [busy, setBusy] = useState(false);
  function update(key: string, v: string | number) {
    set((prev) => {
      const next = { ...prev, [key]: v };
      if (key === "workId") {
        next.serviceId = "";
        next.measurementId = "";
        next.dependencyId = "";
      }
      if (key === "budget") next.budgetDefined = true;
      if (key === "role") next.permissions = defaults(String(v)).join(",");
      if (
        (key === "quantity" || key === "unitPrice") &&
        ["services", "purchases"].includes(kind)
      )
        next.amount = Math.round(
          Number(next.quantity || 0) * Number(next.unitPrice || 0),
        );
      return next;
    });
  }
  return (
    <Modal
      title={`${row.id ? "Editar" : "Cadastrar"} ${titles[kind]}`}
      close={close}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          fail("");
          setBusy(true);
          try {
            const next = { ...value };
            if (kind === "services" && row.id) {
              if (value.stage !== row.stage)
                next.stageOverride = String(value.stage || "Sem etapa");
              if (
                (value.start !== row.start || value.end !== row.end) &&
                value.plan &&
                value.plan === row.plan
              ) {
                if (
                  !confirm(
                    "As datas mudaram. Substituir a curva planejada deste serviço por distribuição linear nas novas datas? Para editar a curva manualmente, cancele.",
                  )
                )
                  return;
                next.plan = "";
                next.scheduleSource = "Reprogramado manualmente";
              }
            }
            await save(next);
            close();
          } catch (e) {
            fail((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="form-grid">
          {fields[kind]
            .filter(
              (f) =>
                !(f.key === "installments" && row.id) &&
                f.key !== "workIds" &&
                (demoMode || f.key !== "password"),
            )
            .map((f) => (
              <label
                key={f.key}
                className={f.type === "textarea" ? "span2" : ""}
              >
                {f.label}
                {f.required ? " *" : ""}
                {f.type === "select" ? (
                  <select
                    required={f.required}
                    value={String(value[f.key] || "")}
                    onChange={(e) => update(f.key, e.target.value)}
                  >
                    <option value="">Selecione</option>
                    {f.options?.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                    {f.ref &&
                      state[f.ref]
                        .filter(
                          (r) =>
                            !(
                              f.ref === "services" || f.ref === "measurements"
                            ) || r.workId === value.workId,
                        )
                        .filter((r) => r.id !== row.id)
                        .filter(
                          (r) =>
                            f.key !== "supplierId" || r.type === "Fornecedor",
                        )
                        .map((r) => (
                          <option value={r.id} key={r.id}>
                            {r.name}
                            {f.ref === "measurements"
                              ? " · " +
                                state.services.find((x) => x.id === r.serviceId)
                                  ?.name
                              : ""}
                          </option>
                        ))}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea
                    value={String(value[f.key] || "")}
                    onChange={(e) => update(f.key, e.target.value)}
                  />
                ) : (
                  <input
                    required={f.required}
                    type={f.type === "money" ? "number" : f.type}
                    min={
                      ["money", "number"].includes(f.type || "") ? 0 : undefined
                    }
                    max={
                      ["progress", "percent"].includes(f.key) ? 100 : undefined
                    }
                    step={
                      f.type === "money"
                        ? "0.01"
                        : f.type === "number"
                          ? "0.001"
                          : undefined
                    }
                    value={
                      f.type === "money"
                        ? num(value, f.key) / 100
                        : String(value[f.key] ?? "")
                    }
                    onChange={(e) =>
                      update(
                        f.key,
                        f.type === "money"
                          ? Math.round(Number(e.target.value) * 100)
                          : f.type === "number"
                            ? Number(e.target.value)
                            : e.target.value,
                      )
                    }
                  />
                )}
                {f.hint && <small>{f.hint}</small>}
              </label>
            ))}
        </div>
        {kind === "diaries" && (
          <Photos value={value.photos} onChange={(v) => update("photos", v)} />
        )}
        {kind === "users" && (
          <>
            <h3>Obras permitidas</h3>
            <div className="checks">
              {state.works.map((w) => (
                <label key={w.id}>
                  <input
                    type="checkbox"
                    checked={String(value.workIds || "")
                      .split(",")
                      .includes(w.id)}
                    onChange={(e) => {
                      const selected = String(value.workIds || "")
                        .split(",")
                        .filter(Boolean);
                      update(
                        "workIds",
                        (e.target.checked
                          ? [...selected, w.id]
                          : selected.filter((id) => id !== w.id)
                        ).join(","),
                      );
                    }}
                  />
                  {w.name}
                </label>
              ))}
            </div>
            <h3>Permissões demonstrativas</h3>
            <div className="checks">
              {permissionKeys.map((p) => (
                <label key={p}>
                  <input
                    type="checkbox"
                    checked={String(value.permissions || "")
                      .split(",")
                      .includes(p)}
                    onChange={(e) => {
                      const ps = String(value.permissions || "")
                        .split(",")
                        .filter(Boolean);
                      update(
                        "permissions",
                        (e.target.checked
                          ? [...ps, p]
                          : ps.filter((x) => x !== p)
                        ).join(","),
                      );
                    }}
                  />
                  {p
                    .replace(
                      /works|services|measurements|invoices|entries|purchases|users|contacts|export|settings|budgets|diaries|quotations/g,
                      (m) =>
                        ({
                          budgets: "Orçamentos",
                          diaries: "Diário de obras",
                          quotations: "Cotações",
                          works: "Obras",
                          services: "Serviços",
                          measurements: "Medições",
                          invoices: "Faturamentos",
                          entries: "Financeiro",
                          purchases: "Compras",
                          users: "Usuários",
                          contacts: "Contatos",
                          export: "Exportar",
                          settings: "Configurações",
                        })[m]!,
                    )
                    .replace(".create", " • criar")
                    .replace(".edit", " • editar")
                    .replace(".delete", " • excluir")}
                </label>
              ))}
            </div>
            <p className="muted">
              Permissões locais apenas para demonstração. Não oferecem segurança
              de produção.
            </p>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <footer className="modal-footer">
          <button type="button" onClick={close}>
            Cancelar
          </button>
          <button className="primary" disabled={busy}>
            {busy ? "Salvando…" : "Salvar alterações"}
          </button>
        </footer>
      </form>
    </Modal>
  );
}

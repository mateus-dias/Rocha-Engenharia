import MeasurementOverview from "./MeasurementOverview";
import { useState } from "react";
import { useApp } from "../app-context";
import { type Kind, type Row, num, money, date, today } from "../domain/models";
import {
  stats,
  workStatus,
  serviceStatus,
  serviceBalance,
} from "../domain/rules";
import { Badge, Progress, Empty, Metric } from "../components/ui-elements";
import { Link } from "react-router-dom";
import { Pencil, Trash2, Copy, Plus } from "lucide-react";
export const names: Record<Kind, string> = {
  stock: "Almoxarifado",
  quotations: "Cotações",
  budgets: "Orçamentos",
  diaries: "Diário de obras",
  works: "Obras",
  services: "Serviços e etapas",
  measurements: "Medições",
  invoices: "Faturamentos",
  entries: "Financeiro",
  purchases: "Compras",
  users: "Usuários e permissões",
  contacts: "Clientes e fornecedores",
};
const descriptions: Record<Kind, string> = {
  stock:
    "Saldo físico, reservas e prazo de entrega por material e obra. Atualize após entradas e consumo.",
  quotations: "Consulte preços por produto e fornecedor.",
  budgets: "Orçamentos importados com memória de cálculo e origem rastreável.",
  diaries: "Registre a rotina, equipe, materiais e ocorrências da obra.",
  works: "Cada obra com seus prazos, serviços e resultados.",
  services: "Organize as etapas e registre a execução real.",
  measurements: "Meça o serviço executado e acompanhe o que falta receber.",
  invoices: "Registre o faturamento sem confundir com dinheiro recebido.",
  entries: "Entradas, saídas e vencimentos com clareza.",
  purchases: "Materiais, entregas e compromissos financeiros.",
  users: "Experimente os perfis de acesso desta demonstração local.",
  contacts: "Mantenha seus contatos organizados.",
};
export default function Records({
  kind,
  embedded = false,
}: {
  kind: Kind;
  embedded?: boolean;
}) {
  const { allowed: state, open, remove, duplicate, can, save } = useApp();
  const [search, setSearch] = useState(""),
    [type, setType] = useState(""),
    [page, setPage] = useState(0),
    [sort, setSort] = useState("name");
  const rows = [...state[kind]]
    .filter((r) =>
      JSON.stringify(r)
        .toLocaleLowerCase()
        .includes(search.toLocaleLowerCase()),
    )
    .filter((r) => !type || r.type === type || r.status === type)
    .sort((a, b) =>
      sort === "amount"
        ? num(b, "amount") - num(a, "amount")
        : String(a[sort] || "").localeCompare(String(b[sort] || "")),
    );
  const visible = rows.slice(page * 12, (page + 1) * 12),
    s = stats(state);
  const status = (r: Row) =>
    kind === "works"
      ? workStatus(r, state)
      : kind === "services"
        ? serviceStatus(r)
        : kind === "entries"
          ? r.status === "Cancelado"
            ? "Cancelado"
            : num(r, "settled") >= num(r, "amount")
              ? "Quitado"
              : num(r, "settled") > 0
                ? "Parcialmente quitado"
                : String(r.due) < today()
                  ? "Vencido"
                  : String(r.status || "Pendente")
          : String(r.status || r.type || "");
  return (
    <>
      {!embedded && (
        <div className="page-heading">
          <div>
            <div className="eyebrow">GESTÃO / {names[kind].toUpperCase()}</div>
            <h1>{names[kind]}</h1>
            <p>{descriptions[kind]}</p>
          </div>
          {can(kind + ".create") && (
            <button className="primary" onClick={() => open(kind)}>
              <Plus size={17} /> Cadastrar
            </button>
          )}
        </div>
      )}
      {kind === "entries" && (
        <>
          <div className="metrics">
            <Metric label="Entradas realizadas" value={money(s.received)} />
            <Metric label="Saídas realizadas" value={money(s.paid)} />
            <Metric label="Saldo realizado" value={money(s.cash)} />
            <Metric
              label="Saldo projetado"
              value={money(
                s.cash +
                  s.incoming.reduce(
                    (a, e) => a + num(e, "amount") - num(e, "settled"),
                    0,
                  ) -
                  s.payable,
              )}
            />
          </div>
          <div className="inline module-tabs">
            <Link to={embedded ? "?tab=Faturamentos" : "/faturamentos"}>
              Faturamentos
            </Link>
            <Link to={embedded ? "?tab=Contatos" : "/contatos"}>
              Clientes e fornecedores
            </Link>
            <span className="muted">
              Compras geram despesas automaticamente, sem duplicar custos.
            </span>
          </div>
        </>
      )}
      {embedded && can(kind + ".create") && (
        <button className="primary" onClick={() => open(kind)}>
          + {kind === "measurements" ? "Novo boletim" : "Cadastrar"}
        </button>
      )}
      {kind === "measurements" && <MeasurementOverview />}
      <section className="panel records">
        <div className="toolbar">
          <input
            placeholder="Pesquisar nesta lista…"
            aria-label="Pesquisar nesta lista"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
          />
          <select
            aria-label="Filtrar por situação ou tipo"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(0);
            }}
          >
            <option value="">Todas as situações / tipos</option>
            {[
              ...new Set(
                state[kind]
                  .flatMap((r) => [
                    String(r.type || ""),
                    String(r.status || ""),
                  ])
                  .filter(Boolean),
              ),
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="Ordenação"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="name">Nome A–Z</option>
            <option value="amount">Maior valor</option>
            <option value="end">Prazo</option>
            <option value="order">Ordem da etapa</option>
          </select>
        </div>
        {!visible.length ? (
          <Empty />
        ) : (
          <div className="record-list">
            {visible.map((r) => {
              const balance =
                kind === "services" ? serviceBalance(r, state) : null;
              const w = state.works.find((w) => w.id === r.workId);
              return (
                <article key={r.id} className="record">
                  <div className="record-main">
                    <div className="inline">
                      <small className="overline">
                        {kind === "works"
                          ? String(r.code || "OBRA")
                          : w?.name ||
                            String(r.stage || r.role || r.type || "REGISTRO")}
                      </small>
                      <Badge>{status(r)}</Badge>
                      {kind === "measurements" && (
                        <>
                          <span
                            style={{
                              color:
                                r.release === "Liberado"
                                  ? "#007651"
                                  : "#616978",
                              fontWeight: 700,
                            }}
                          >
                            {r.release === "Liberado"
                              ? "✓ Liberado " + money(num(r, "amount"))
                              : "Liberação pendente"}
                          </span>
                          <small>
                            {
                              state.services.find((s) => s.id === r.serviceId)
                                ?.name
                            }
                          </small>
                        </>
                      )}
                    </div>
                    <h3>
                      {kind === "works" ? (
                        <Link to={"/obras/" + r.id}>{r.name}</Link>
                      ) : (
                        r.name
                      )}
                    </h3>
                    {state.documents?.some(
                      (d) => !d.removing && d.kind === kind && d.ref === r.id,
                    ) && (
                      <Link
                        to={
                          "/obras/" +
                          r.workId +
                          "?tab=Documentos&ref=" +
                          encodeURIComponent(r.id)
                        }
                      >
                        Ver documentos vinculados
                      </Link>
                    )}
                    {r.sheetId && (
                      <p>
                        {date(r.from)} – {date(r.to)} ·{" "}
                        {state.services.find((x) => x.id === r.serviceId)?.name}{" "}
                        ·{" "}
                        {r.mode === "cash"
                          ? "Só financeiro"
                          : String(r.percent) + "% do serviço"}
                      </p>
                    )}
                    <p>
                      {kind === "works"
                        ? r.client
                        : kind === "users"
                          ? r.email
                          : kind === "services"
                            ? `${r.stage || "Sem etapa"} • ${r.owner || "Responsável não informado"}`
                            : r.party ||
                              r.notes ||
                              state.services.find((s) => s.id === r.serviceId)
                                ?.name ||
                              "—"}
                    </p>
                    {kind === "stock" && (
                      <p>
                        Saldo: {num(r, "quantity")} {r.unit} · Reservado:{" "}
                        {num(r, "reserved")} · Livre:{" "}
                        {Math.max(0, num(r, "quantity") - num(r, "reserved"))} ·
                        Prazo: {num(r, "leadDays")} dias
                      </p>
                    )}
                    {kind === "services" && (
                      <Progress value={num(r, "progress")} />
                    )}
                    <div className="record-values">
                      {!["stock", "contacts", "users"].includes(kind) && (
                        <span>
                          <small>
                            {kind === "purchases"
                              ? "Total da compra"
                              : kind === "works" || kind === "services"
                                ? "Contratado"
                                : "Valor"}
                          </small>
                          <b>{money(num(r, "amount"))}</b>
                        </span>
                      )}
                      {kind === "entries" && (
                        <>
                          <span>
                            <small>Quitado</small>
                            <b>{money(num(r, "settled"))}</b>
                          </span>
                          <span>
                            <small>Falta quitar</small>
                            <b>{money(num(r, "amount") - num(r, "settled"))}</b>
                          </span>
                          <span>
                            <small>Vencimento</small>
                            {date(r.due)}
                          </span>
                        </>
                      )}
                      {["works", "services"].includes(kind) && (
                        <span>
                          <small>Conclusão prevista</small>
                          {date(r.end)}
                        </span>
                      )}
                      {balance && (
                        <>
                          <span>
                            <small>Medido / Faturado</small>
                            <b>
                              {money(balance.measured)} /{" "}
                              {money(balance.invoiced)}
                            </b>
                          </span>
                          <span>
                            <small>Recebido</small>
                            <b>{money(balance.received)}</b>
                          </span>
                          <span>
                            <small>Não medido</small>
                            <b>{money(balance.unmeasured)}</b>
                          </span>
                          <span>
                            <small>Medido não recebido</small>
                            <b>{money(balance.measuredUnreceived)}</b>
                          </span>
                          <span>
                            <small>Contratado não recebido</small>
                            <b>{money(balance.contractedUnreceived)}</b>
                          </span>
                        </>
                      )}
                      {kind === "purchases" && (
                        <>
                          <span>
                            <small>Entrega prevista</small>
                            {date(r.delivery)}
                          </span>
                          <span>
                            <small>Pago pela compra</small>
                            {money(
                              state.entries
                                .filter((e) => e.purchaseId === r.id)
                                .reduce((a, e) => a + num(e, "settled"), 0),
                            )}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="record-actions">
                    {kind === "measurements" &&
                      !["Cancelada", "Rejeitada"].includes(String(r.status)) &&
                      can("measurements.edit") && (
                        <button
                          onClick={() =>
                            open("measurements", {
                              ...r,
                              status: "Aprovada",
                              release:
                                r.release === "Liberado"
                                  ? "Pendente"
                                  : "Liberado",
                            })
                          }
                        >
                          {r.release === "Liberado"
                            ? r.sheetId
                              ? "Rever liberação do boletim"
                              : "Rever liberação"
                            : r.sheetId
                              ? "Aprovar e liberar boletim inteiro"
                              : "Aprovar e liberar"}
                        </button>
                      )}
                    {!(
                      r.sheetId &&
                      ["Cancelada", "Rejeitada"].includes(String(r.status))
                    ) &&
                      can(kind + ".edit") && (
                        <button
                          aria-label={`Editar ${r.name}`}
                          onClick={() => open(kind, r)}
                        >
                          <Pencil size={15} />
                          <span>Editar</span>
                        </button>
                      )}
                    {can(kind + ".create") &&
                      ["works", "services"].includes(kind) && (
                        <button
                          aria-label={`Duplicar ${r.name}`}
                          onClick={() => duplicate(kind, r)}
                        >
                          <Copy size={15} />
                          <span>Duplicar</span>
                        </button>
                      )}
                    {kind === "services" &&
                      can("services.edit") &&
                      num(r, "progress") < 100 && (
                        <button
                          onClick={() =>
                            save(kind, {
                              ...r,
                              progress: 100,
                              realEnd: today(),
                            }).catch((e) => alert(e.message))
                          }
                        >
                          Concluir
                        </button>
                      )}
                    {kind === "measurements" &&
                      r.status === "Aprovada" &&
                      can("entries.create") && (
                        <button
                          onClick={() =>
                            open("entries", {
                              id: "",
                              name: `Recebimento ${r.name}`,
                              workId: r.workId,
                              serviceId: r.serviceId,
                              measurementId: r.id,
                              type: "Entrada",
                              amount: Math.max(
                                0,
                                num(r, "amount") -
                                  state.entries
                                    .filter((e) => e.measurementId === r.id)
                                    .reduce((a, e) => a + num(e, "amount"), 0),
                              ),
                              settled: 0,
                              date: today(),
                              due: today(),
                              category: "Serviços",
                            })
                          }
                        >
                          Receber
                        </button>
                      )}
                    {!r.sheetId && can(kind + ".delete") && (
                      <button
                        className="danger-text"
                        aria-label={`Excluir ${r.name}`}
                        onClick={() => remove(kind, r)}
                      >
                        <Trash2 size={15} />
                        <span>Excluir</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <div className="pagination">
          <span>{rows.length} registros</span>
          <button disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Anterior
          </button>
          <span>{page + 1}</span>
          <button
            disabled={(page + 1) * 12 >= rows.length}
            onClick={() => setPage((p) => p + 1)}
          >
            Próxima
          </button>
        </div>
      </section>
    </>
  );
}

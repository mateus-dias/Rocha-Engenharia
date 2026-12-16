import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useApp, AppContext } from "../app-context";
import { money, num, date, type Row } from "../domain/models";
import { Badge, Metric, Empty } from "../components/ui-elements";
import Reports from "./Reports";
import { saveBlob } from "../exports/files";
import { type SourceBook } from "../imports/workbook";
export default function Budgets({ embedded = false }: { embedded?: boolean }) {
  const ctx = useApp(),
    params = useParams(),
    [chosen, choose] = useState(""),
    id = embedded ? chosen : params.id,
    [limit, setLimit] = useState(20),
    [query, setQuery] = useState(""),
    [tab, setTab] = useState("Serviços"),
    [sheet, setSheet] = useState("");
  const budget = ctx.allowed.budgets.find((b) => b.id === id);
  if (id && !budget)
    return (
      <section className="panel">
        <h1>Orçamento não disponível</h1>
        <Link to="/orcamentos">Voltar</Link>
      </section>
    );
  if (!id)
    return (
      <>
        <div className="page-heading">
          <div>
            <div className="eyebrow">PLANILHAS GANHAS NA LICITAÇÃO</div>
            <h1>Orçamentos importados</h1>
            <p>Leve os serviços da planilha para o acompanhamento da obra.</p>
          </div>
          {ctx.can("budgets.create") && (
            <Link
              className="button-link primary"
              to={
                "/importar" +
                (ctx.workId ? "?workId=" + encodeURIComponent(ctx.workId) : "")
              }
            >
              Importar Excel
            </Link>
          )}
        </div>
        <section className="panel">
          <input
            aria-label="Buscar orçamento"
            placeholder="Buscar orçamento, processo ou arquivo…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {ctx.allowed.budgets
            .filter((b) =>
              JSON.stringify(b).toLowerCase().includes(query.toLowerCase()),
            )
            .map((b) => (
              <Link
                className="list-row"
                key={b.id}
                onClick={(e) => {
                  if (embedded) {
                    e.preventDefault();
                    choose(b.id);
                    setQuery("");
                    setTab("Serviços");
                    setSheet("");
                  }
                }}
                to={"/orcamentos/" + b.id}
              >
                <div>
                  <strong>{b.name}</strong>
                  <small>
                    {b.sourceFile} • {b.itemCount} serviços • {date(b.date)}
                  </small>
                </div>
                <Badge>{b.status}</Badge>
                <b>{money(num(b, "amount"))}</b>
              </Link>
            ))}
          {!ctx.allowed.budgets.length && (
            <>
              <Empty />
              <p>
                Nenhum orçamento gravado neste filtro. Selecionar um arquivo
                abre apenas a prévia: conclua em “Importar serviços e concluir”
                e aguarde a confirmação de gravação. Um serviço chamado
                CRONOGRAMA não é um orçamento importado.
              </p>
            </>
          )}
        </section>
      </>
    );
  let book: SourceBook | null = null;
  try {
    book = JSON.parse(String(budget!.sourceSnapshot || "null"));
  } catch {
    /* origem inválida não interpretada */
  }
  const b = budget!,
    services = ctx.allowed.services.filter((s) => s.budgetId === b.id),
    selectedSheet =
      book?.sheets.find((s) => s.name === (sheet || b.sourceSheet)) ||
      book?.sheets[0];
  function original() {
    if (!b.originalBase64) return;
    const data = Uint8Array.from(atob(String(b.originalBase64)), (c) =>
      c.charCodeAt(0),
    );
    saveBlob(new Blob([data]), String(b.sourceFile));
  }
  const filtered = services.filter((s) =>
    `${s.name} ${s.code} ${s.stage}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <>
      <Link
        className="back-link"
        onClick={(e) => {
          if (embedded) {
            e.preventDefault();
            choose("");
            setQuery("");
          }
        }}
        to="/orcamentos"
      >
        ← Orçamentos importados
      </Link>
      <div className="page-heading">
        <div>
          <div className="eyebrow">{b.process || "ORÇAMENTO IMPORTADO"}</div>
          <h1>{b.name}</h1>
          <p>
            {b.sourceFile} • {b.sourceSheet} • {b.itemCount} serviços
          </p>
        </div>
        {!embedded && (
          <Link className="button-link" to={"/obras/" + b.workId}>
            Abrir obra
          </Link>
        )}
      </div>
      <div className="metrics">
        <Metric label="Subtotal sem BDI" value={money(num(b, "subtotal"))} />
        <Metric
          label="BDI e ajustes"
          value={money(num(b, "bdiAmount"))}
          detail={`${num(b, "bdiPercent").toFixed(2)}%`}
        />
        <Metric label="Total contratado" value={money(num(b, "amount"))} />
        <Metric
          label="Redução sobre a referência"
          value={num(b, "discount").toFixed(2) + "%"}
          detail={`Referência: ${money(num(b, "referenceTotal"))}`}
        />
      </div>
      <div className="module-tabs">
        {[
          "Serviços",
          "Memória de cálculo",
          "Abas preservadas",
          "Exportar documentos",
        ].map((t) => (
          <button
            className={tab === t ? "active" : ""}
            onClick={() => {
              setTab(t);
              setQuery("");
            }}
            key={t}
          >
            {t}
          </button>
        ))}
        {ctx.can("budgets.edit") && (
          <button onClick={() => ctx.open("budgets", b)}>
            Editar identificação
          </button>
        )}
        {ctx.can("export") && b.originalBase64 && (
          <button onClick={original}>Baixar planilha original</button>
        )}
      </div>
      {tab === "Exportar documentos" ? (
        <Reports initialReport="Orçamento importado" initialRecordId={b.id} />
      ) : (
        <section className="panel">
          <input
            aria-label="Pesquisar origem importada"
            placeholder="Buscar serviço, código ou texto…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {tab === "Abas preservadas" && selectedSheet ? (
            <>
              <label className="space-top">
                Aba
                <select
                  aria-label="Aba preservada"
                  value={selectedSheet.name}
                  onChange={(e) => setSheet(e.target.value)}
                >
                  {book!.sheets.map((s) => (
                    <option key={s.name}>{s.name}</option>
                  ))}
                </select>
              </label>
              <p className="muted">
                Valores e fórmulas de todas as abas foram preservados. As
                fórmulas não são executadas pelo sistema. Exibindo até 200
                linhas por busca; baixe o original para o arquivo completo com
                formatação.
              </p>
              <div className="table-scroll source-grid">
                <table>
                  <tbody>
                    {selectedSheet.rows
                      .map((r, i) => ({ r, i }))
                      .filter(({ r }) =>
                        r.some(
                          (c) =>
                            c.value !== null &&
                            String(c.value).trim() !== "" &&
                            String(c.value)
                              .toLowerCase()
                              .includes(query.toLowerCase()),
                        ),
                      )
                      .slice(0, 200)
                      .map(({ r, i }) => (
                        <tr key={i}>
                          <th>{i + 1}</th>
                          {r.map((c, j) => (
                            <td
                              key={j}
                              title={c.formula ? "=" + c.formula : undefined}
                            >
                              {c.value === null ? "" : String(c.value)}
                            </td>
                          ))}
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="table-scroll import-preview">
              <table>
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Etapa / serviço</th>
                    <th>Qtd. / un.</th>
                    <th>
                      {tab === "Memória de cálculo"
                        ? "Memória / observações"
                        : "Valor com BDI rateado"}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.slice(0, limit).map((s) => (
                    <tr key={s.id}>
                      <td>{s.code}</td>
                      <td>
                        <small>{s.stage}</small>
                        <br />
                        {s.name}
                      </td>
                      <td>
                        {num(s, "quantity").toLocaleString("pt-BR")} {s.unit}
                      </td>
                      <td>
                        {tab === "Memória de cálculo"
                          ? s.notes
                          : money(num(s, "amount"))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filtered.length > limit && (
                <button onClick={() => setLimit(limit + 20)}>
                  Mostrar mais 20 de {filtered.length}
                </button>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}

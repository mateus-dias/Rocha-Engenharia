import { useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../app-context";
import { supplierOffers } from "../domain/suppliers";
import { money, date } from "../domain/models";
import { Badge, Empty } from "../components/ui-elements";
export default function Suppliers({
  embedded = false,
}: { embedded?: boolean } = {}) {
  const { allowed: state, user, can, open, remove } = useApp(),
    [query, setQuery] = useState(""),
    [quantity, setQuantity] = useState(""),
    [expired, setExpired] = useState(false);
  if (user.role === "Cliente")
    return (
      <section className="panel">
        <h1>Fornecedores</h1>
        <p>Comparação interna disponível aos perfis de gestão.</p>
      </section>
    );
  const offers = supplierOffers(
    state,
    query,
    Number(quantity) || undefined,
    expired,
  );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">COMPRAS COM REFERÊNCIA DE PREÇO</div>
          <h1>Fornecedores e preços</h1>
          <p>Encontre quem forneceu um produto e compare cotações válidas.</p>
        </div>
        {can("quotations.create") && (
          <button
            className="primary"
            onClick={() =>
              open("quotations", {
                id: "",
                name: "",
                status: "Disponível",
                unit: "un",
                quantity: 1,
                freight: 0,
              })
            }
          >
            + Registrar cotação
          </button>
        )}
      </div>
      <div className="module-tabs">
        <Link to={embedded ? "?tab=Contatos" : "/contatos"}>
          Cadastro de fornecedores
        </Link>
        <Link to={embedded ? "?tab=Compras" : "/compras"}>
          Histórico de compras
        </Link>
        <Link
          to={
            embedded
              ? "?tab=Relatórios&tipo=fornecedores"
              : "/relatorios?tipo=fornecedores"
          }
        >
          Exportar comparativo
        </Link>
        {can("contacts.create") && (
          <button
            onClick={() =>
              open("contacts", { id: "", name: "", type: "Fornecedor" })
            }
          >
            + Novo fornecedor
          </button>
        )}
      </div>
      <section className="panel">
        <div className="toolbar">
          <input
            aria-label="Buscar produto ou fornecedor"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar produto ou fornecedor…"
          />
          <input
            aria-label="Quantidade para comparação"
            type="number"
            min={0}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="Quantidade cotada"
          />
          <label className="check-inline">
            <input
              type="checkbox"
              checked={expired}
              onChange={(e) => setExpired(e.target.checked)}
            />
            Incluir cotações vencidas / indisponíveis
          </label>
        </div>
        <p className="muted">
          O menor preço é calculado entre cotações válidas do mesmo produto,
          unidade e quantidade, incluindo o frete por unidade. Compras
          anteriores aparecem como histórico e não garantem o preço atual.
          Produtos com descrições diferentes não são agrupados automaticamente.
        </p>
        {!offers.length ? (
          <Empty />
        ) : (
          <div className="record-list">
            {offers.map((o) => (
              <article className="record" key={o.source + o.id}>
                <div className="record-main">
                  <div className="inline">
                    <Badge>
                      {o.best
                        ? "Menor preço comparável"
                        : o.source === "Compra realizada"
                          ? "Histórico de compra"
                          : o.eligible
                            ? "Cotação válida"
                            : "Vencida / indisponível"}
                    </Badge>
                    <small>{date(o.date)}</small>
                  </div>
                  <h3>{o.product}</h3>
                  <p>{o.supplier}</p>
                  <div className="record-values">
                    <span>
                      <small>Quantidade / unidade</small>
                      <strong>
                        {o.quantity.toLocaleString("pt-BR")} {o.unit}
                      </strong>
                    </span>
                    <span>
                      <small>Preço unitário</small>
                      <strong>{money(o.unitPrice)}</strong>
                    </span>
                    <span>
                      <small>Frete total</small>
                      <strong>{money(o.freight)}</strong>
                    </span>
                    <span>
                      <small>Unitário com frete</small>
                      <strong>{money(Math.round(o.landed))}</strong>
                    </span>
                    <span>
                      <small>Validade</small>
                      {date(o.validUntil)}
                    </span>
                  </div>
                </div>
                {o.source === "Cotação" && (
                  <div className="record-actions">
                    {can("quotations.edit") && (
                      <button onClick={() => open("quotations", o.row)}>
                        Editar cotação
                      </button>
                    )}
                    {can("quotations.delete") && (
                      <button onClick={() => remove("quotations", o.row)}>
                        Excluir
                      </button>
                    )}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

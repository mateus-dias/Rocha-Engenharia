import { allowedDocs } from "../domain/documents";
import { Link, useNavigate } from "react-router-dom";
import { useApp } from "../app-context";
import type { Row } from "../domain/models";
import "./project.css";
export function titleOf(v: unknown) {
  const t = String(v || "").trim();
  return t === t.toUpperCase()
    ? t
        .toLowerCase()
        .replace(
          /(^|\s)(\p{L}+)/gu,
          (_, space, w) =>
            space +
            (["da", "das", "do", "dos", "de", "e", "em"].includes(w)
              ? w
              : w[0].toUpperCase() + w.slice(1)),
        )
    : t;
}
export function shortName(s: Row) {
  const n = s.name;
  if (/^PLACA DE OBRA PLOTADA/i.test(n)) return "Placa de obra";
  if (/^LOCAÇÃO DE PRAÇA, QUADRA/i.test(n)) return "Locação da praça";
  if (/^LIGAÇÃO PROVISÓRIA DE ÁGUA/i.test(n)) return "Ligação de água";
  if (/^LIGAÇÃO PROVISÓRIA (DE )?(LUZ|ENERGIA)/i.test(n))
    return "Ligação de energia";
  return n === n.toUpperCase() ? n[0] + n.slice(1).toLowerCase() : n;
}
export function ProjectHeader({
  w,
  tab,
  leave,
}: {
  w?: Row;
  tab: string;
  leave?: () => boolean;
}) {
  const { user } = useApp(),
    nav = useNavigate();
  const root = "/obras/" + w?.id;
  function go(path: string) {
    if (!leave || leave()) nav(path);
  }
  const links = [
    ["Início", "/visao-geral"],
    ["Minhas obras", "/obras"],
    ["Assistente", "/"],
    ["Relatórios", "/relatorios"],
  ];
  const tabs = [
    "Resumo",
    "Cronograma",
    "Medições",
    "Financeiro",
    "Compras",
    "Diário",
    ...(allowedDocs(user) ? ["Documentos"] : []),
  ];
  return (
    <>
      <div className="rp-top">
        <img src="/logo.png" alt="Rocha Engenharia" />
        {links.map(([t, path]) => (
          <Link
            key={t}
            to={path}
            className={path === "/obras" ? "chosen" : ""}
            onClick={(e) => {
              if (leave && !leave()) e.preventDefault();
            }}
          >
            {t}
          </Link>
        ))}
        <span className="rp-right">{user.name}</span>
        <b>
          {user.name
            .split(" ")
            .slice(0, 2)
            .map((v) => v[0])
            .join("")}
        </b>
      </div>
      <div className="rp-wrap">
        <div className="rp-trail">
          <button onClick={() => go("/obras")}>Minhas obras</button>　 /　{" "}
          {titleOf(w?.city || w?.client || w?.address || "Obra")}
        </div>
        <h1>
          {titleOf(w?.name || "Selecione a obra").replace(
            / - Etapa /i,
            " · Etapa ",
          )}
        </h1>
        <div className="module-tabs rp-tabs">
          {tabs.map((t) => (
            <button
              key={t}
              className={t === tab ? "selected" : ""}
              onClick={() => go(root + "?tab=" + encodeURIComponent(t))}
            >
              {t === "Compras" ? "Materiais" : t}
            </button>
          ))}
          <select
            aria-label="Mais áreas da obra"
            value={tabs.includes(tab) ? "" : tab}
            onChange={(e) =>
              go(root + "?tab=" + encodeURIComponent(e.target.value))
            }
          >
            <option disabled value="">
              Mais
            </option>
            {[
              "Serviços",
              "Orçamentos",
              "Almoxarifado",
              "Fornecedores e preços",
              "Faturamentos",
              "Contatos",
              "Relatórios",
              "Histórico",
            ].map((t) => (
              <option key={t} value={t}>
                {t === "Orçamentos" ? "Orçamentos Excel" : t}
              </option>
            ))}
          </select>
        </div>
      </div>
    </>
  );
}

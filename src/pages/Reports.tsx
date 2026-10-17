import { useState } from "react";
import { useLocation } from "react-router-dom";
import { useApp } from "../app-context";
import { buildReport, reportNames, formatted } from "../exports/model";
import { exportReport } from "../exports/files";
export function download(text: string, name: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export default function Reports({
  initialReport,
  initialRecordId = "",
}: {
  initialReport?: string;
  initialRecordId?: string;
}) {
  const { allowed: state, can, notify } = useApp(),
    location = useLocation();
  const [name, setName] = useState(
      initialReport ||
        (location.search.includes("fornecedores")
          ? "Comparativo de fornecedores"
          : "Resumo geral das obras"),
    ),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [recordId, setRecordId] = useState(initialRecordId),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const report = buildReport(state, name, from, to, recordId);
  async function output(format: "pdf" | "docx" | "xlsx" | "csv") {
    setBusy(format);
    setError("");
    try {
      await exportReport(report, format);
      notify(`Arquivo ${format.toUpperCase()} gerado para download.`);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }
  return (
    <>
      <div className="page-heading no-print">
        <div>
          <div className="eyebrow">
            DOCUMENTOS PARA CONSULTAR E COMPARTILHAR
          </div>
          <h1>Relatórios</h1>
          <p>
            PDF, Word e Excel com logotipo e página A4, gerados sem depender da
            largura da tela.
          </p>
        </div>
      </div>
      <div className="panel no-print">
        <div className="toolbar">
          <label>
            Tipo de relatório
            <select
              aria-label="Tipo de relatório"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setRecordId("");
              }}
            >
              {reportNames.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            De
            <input
              aria-label="Início do relatório"
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            Até
            <input
              aria-label="Fim do relatório"
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          {[
            "Orçamento importado",
            "Memória de cálculo",
            "Diário de obras",
          ].includes(name) && (
            <label>
              {name === "Diário de obras" ? "Diário" : "Orçamento"}
              <select
                aria-label="Registro do relatório"
                value={recordId}
                onChange={(e) => setRecordId(e.target.value)}
              >
                <option value="">Todos os registros selecionados</option>
                {(name === "Diário de obras"
                  ? state.diaries
                  : state.budgets
                ).map((r) => (
                  <option value={r.id} key={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="inline export-buttons">
          {can("export") &&
            (["pdf", "docx", "xlsx", "csv"] as const).map((format) => (
              <button
                className={format === "pdf" ? "primary" : ""}
                key={format}
                disabled={!!busy || !!(from && to && from > to)}
                onClick={() => output(format)}
              >
                {busy === format
                  ? "Gerando…"
                  : "Exportar " + format.toUpperCase()}
              </button>
            ))}
          <span className="muted">
            A4 {report.orientation === "landscape" ? "paisagem" : "retrato"} •{" "}
            {report.rows.length} registros
          </span>
        </div>
        <p className="muted">
          PDF preserva a paginação em qualquer dispositivo. DOCX e XLSX têm
          tamanho A4 e configuração de impressão. CSV contém os dados e a
          identificação da empresa; esse formato de texto não suporta imagem,
          margens ou papel A4.
        </p>
        {from && to && from > to && (
          <p className="error">
            A data final deve ser igual ou posterior à inicial.
          </p>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </div>
      <section className="panel report">
        <div className="report-heading">
          <img src="/logo.png" alt="Rocha Engenharia" />
          <div>
            <h2>{report.title}</h2>
            <p>{report.subtitle}</p>
            <small>
              {report.period} • Emissão {report.issued}
            </small>
          </div>
        </div>
        <div className="table-scroll report-data">
          <table>
            <thead>
              <tr>
                {report.columns.map((c) => (
                  <th key={c.key}>{c.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {report.rows.map((row, i) => (
                <tr key={i}>
                  {report.columns.map((c) => (
                    <td key={c.key} style={{ textAlign: c.align || "left" }}>
                      {formatted(row[c.key], c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!report.rows.length && (
            <p>Nenhum registro nos filtros selecionados.</p>
          )}
        </div>
        <div className="report-totals">
          {report.summaries.map((s) => (
            <div key={s.label}>
              <span>{s.label}</span>
              <strong>{s.value}</strong>
            </div>
          ))}
        </div>
        {report.notes.map((n, i) => (
          <p className="muted" key={i}>
            {n}
          </p>
        ))}
        {report.images.length > 0 && (
          <div className="photo-grid">
            {report.images.map((p, i) => (
              <figure key={i}>
                <img src={p.data} alt={p.caption} />
                <figcaption>{p.caption}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

import { useState } from "react";
import { useApp } from "../context";
import { money, num, date, today, type Row, sum } from "../domain/models";
import { stats, serviceStatus, planned, workStatus } from "../domain/rules";
import { Metric } from "../components/UI";
export function download(text: string, name: string, type = "text/plain") {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export default function Reports() {
  const { allowed: state, can } = useApp(),
    [report, setReport] = useState("Resumo geral das obras"),
    [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const list = [
    "Resumo geral das obras",
    "Relatório individual da obra",
    "Cronograma físico",
    "Cronograma financeiro",
    "Cronograma físico-financeiro",
    "Serviços e etapas",
    "Medições",
    "Recebimentos",
    "Pagamentos",
    "Fluxo de caixa",
    "Compras",
    "Despesas por categoria",
    "Serviços atrasados",
    "Evolução físico-financeira",
    "Resultado financeiro",
    "Comparativo entre obras",
  ];
  const s = stats(state);
  let rows: Record<string, string | number>[] = [];
  const inPeriod = (r: Row) =>
    (!from || String(r.date || r.start || "") >= from) &&
    (!to || String(r.date || r.start || "") <= to);
  if (
    [
      "Resumo geral das obras",
      "Relatório individual da obra",
      "Resultado financeiro",
      "Comparativo entre obras",
    ].includes(report)
  )
    rows = state.works.filter(inPeriod).map((w) => {
      const x = stats(state, [w]);
      return {
        Obra: w.name,
        Cliente: String(w.client || ""),
        Situação: workStatus(w, state),
        Contratado: money(x.contracted),
        Medido: money(x.measured),
        Faturado: money(x.invoiced),
        Recebido: money(x.received),
        "Falta receber": money(x.pending),
        "Custo orçado": money(x.budget),
        "Custo comprometido": money(x.committed),
        Pago: money(x.paid),
        "Resultado previsto": money(x.forecast),
        "Resultado de caixa": money(x.result),
      };
    });
  else if (
    [
      "Cronograma físico",
      "Cronograma físico-financeiro",
      "Serviços e etapas",
      "Serviços atrasados",
      "Evolução físico-financeira",
    ].includes(report)
  )
    rows = state.services
      .filter(inPeriod)
      .filter(
        (r) =>
          report !== "Serviços atrasados" || serviceStatus(r) === "Atrasado",
      )
      .map((r) => ({
        Obra: state.works.find((w) => w.id === r.workId)?.name || "",
        Serviço: r.name,
        Início: date(r.start),
        Fim: date(r.end),
        Planejado: planned(r).toFixed(1) + "%",
        Executado: num(r, "progress") + "%",
        Situação: serviceStatus(r),
        Contratado: money(num(r, "amount")),
      }));
  else if (report === "Medições")
    rows = state.measurements.filter(inPeriod).map((r) => ({
      Obra: state.works.find((w) => w.id === r.workId)?.name || "",
      Medição: r.name,
      Serviço: state.services.find((s) => s.id === r.serviceId)?.name || "",
      Data: date(r.date),
      Valor: money(num(r, "amount")),
      Situação: String(r.status || ""),
    }));
  else if (report === "Compras")
    rows = state.purchases.filter(inPeriod).map((r) => ({
      Obra: state.works.find((w) => w.id === r.workId)?.name || "",
      Material: r.name,
      Fornecedor: String(r.party),
      Quantidade: num(r, "quantity"),
      Total: money(num(r, "amount")),
      Entrega: date(r.delivery),
      Situação: String(r.status),
    }));
  else if (report === "Despesas por categoria")
    rows = [
      ...new Set(s.outgoing.map((r) => String(r.category || "Outros"))),
    ].map((category) => {
      const selected = s.outgoing.filter(
        (e) => String(e.category || "Outros") === category && inPeriod(e),
      );
      return {
        Categoria: category,
        Comprometido: money(sum(selected)),
        Pago: money(sum(selected, "settled")),
      };
    });
  else
    rows = s.entries
      .filter(inPeriod)
      .filter((r) => report !== "Recebimentos" || r.type === "Entrada")
      .filter((r) => report !== "Pagamentos" || r.type === "Saída")
      .map((r) => ({
        Obra: state.works.find((w) => w.id === r.workId)?.name || "",
        Descrição: r.name,
        Tipo: String(r.type),
        Competência: date(r.date),
        Vencimento: date(r.due),
        Valor: money(num(r, "amount")),
        Quitado: money(num(r, "settled")),
        Pendente: money(num(r, "amount") - num(r, "settled")),
      }));
  const keys = Object.keys(rows[0] || {});
  function csv() {
    const esc = (v: unknown) =>
      '"' + String(v ?? "").replaceAll('"', '""') + '"';
    download(
      "\uFEFF" +
        [keys, ...rows.map((r) => keys.map((k) => r[k]))]
          .map((row) => row.map(esc).join(";"))
          .join("\r\n"),
      "rocha-relatorio.csv",
      "text/csv;charset=utf-8",
    );
  }
  return (
    <>
      <div className="page-heading no-print">
        <div>
          <div className="eyebrow">INFORMAÇÃO PARA DECIDIR</div>
          <h1>Relatórios</h1>
          <p>Consulte, exporte e apresente os resultados das obras.</p>
        </div>
      </div>
      <div className="toolbar no-print">
        <select
          aria-label="Tipo de relatório"
          value={report}
          onChange={(e) => setReport(e.target.value)}
        >
          {list.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
        <label>
          De{" "}
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label>
          Até{" "}
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
        {can("export") && (
          <>
            <button onClick={csv}>Exportar CSV</button>
            <button className="primary" onClick={() => window.print()}>
              Imprimir / Salvar PDF
            </button>
          </>
        )}
      </div>
      <section className="panel report">
        <div className="report-heading">
          <img src="/logo.png" alt="Rocha Engenharia" />
          <div>
            <h2>{report}</h2>
            <p>
              {state.works.length === 1
                ? state.works[0].name
                : "Todas as obras selecionadas"}{" "}
              • Emissão {date(today())}
            </p>
            <small>
              Período: {date(from)} a {date(to)} • filtro por competência /
              início
            </small>
          </div>
        </div>
        <div className="metrics compact">
          <Metric
            label="Contratado • seleção de obras"
            value={money(s.contracted)}
          />
          <Metric label="Recebido • posição atual" value={money(s.received)} />
          <Metric label="Pago • posição atual" value={money(s.paid)} />
          <Metric label="Registros no período" value={rows.length} />
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                {keys.map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {keys.map((k) => (
                    <td key={k}>{r[k]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p>Nenhum registro no período selecionado.</p>}
        </div>
        <p className="muted">
          Resultado previsto = contratado − custo orçado. Resultado de caixa =
          recebido − pago. Valores previstos não representam dinheiro
          disponível. Documento demonstrativo.
        </p>
      </section>
    </>
  );
}

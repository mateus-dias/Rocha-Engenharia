import {
  type State,
  type Row,
  money,
  num,
  date,
  today,
  sum,
} from "../domain/models";
import {
  activeServices,
  stats,
  planned,
  serviceStatus,
  workStatus,
} from "../domain/rules";
export interface ReportColumn {
  key: string;
  label: string;
  width: number;
  format?: "money" | "quantity" | "percent" | "unitPrice";
  align?: "left" | "right" | "center";
}
export interface ReportImage {
  data: string;
  caption: string;
  width: number;
  height: number;
}
export interface ReportDocument {
  title: string;
  subtitle: string;
  period: string;
  issued: string;
  columns: ReportColumn[];
  rows: Record<string, string | number>[];
  summaries: { label: string; value: string }[];
  notes: string[];
  images: ReportImage[];
  orientation: "portrait" | "landscape";
}
export const reportNames = [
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
  "Orçamento importado",
  "Memória de cálculo",
  "Diário de obras",
  "Comparativo de fornecedores",
];
const c = (
  key: string,
  label: string,
  width: number,
  format?: ReportColumn["format"],
): ReportColumn => ({
  key,
  label,
  width,
  format,
  align: format ? "right" : "left",
});
export function formatted(v: string | number | undefined, col: ReportColumn) {
  if (v === undefined) return "";
  if (
    col.format &&
    typeof v === "string" &&
    v !== "" &&
    !Number.isFinite(Number(v))
  )
    return v;
  if (col.format === "money") return money(Number(v));
  if (col.format === "quantity")
    return Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 6 });
  if (col.format === "percent")
    return (
      Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + "%"
    );
  if (col.format === "unitPrice")
    return Number(v).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
      minimumFractionDigits: 2,
      maximumFractionDigits: 6,
    });
  return String(v);
}
export function buildReport(
  state: State,
  title: string,
  from = "",
  to = "",
  recordId = "",
): ReportDocument {
  const result: ReportDocument = {
    title,
    subtitle:
      state.works.length === 1 ? state.works[0].name : "Obras selecionadas",
    period: from || to ? `${date(from)} a ${date(to)}` : "Todo o período",
    issued: date(today()),
    columns: [],
    rows: [],
    summaries: [],
    notes: [],
    images: [],
    orientation: "portrait",
  };
  const within = (r: Row) =>
    (!from || String(r.date || r.start || "") >= from) &&
    (!to || String(r.date || r.start || "") <= to);
  const work = (r: Row) =>
    state.works.find((w) => w.id === r.workId)?.name || "";
  if (
    [
      "Resumo geral das obras",
      "Relatório individual da obra",
      "Comparativo entre obras",
    ].includes(title)
  ) {
    result.columns = [
      c("name", "Obra", 43),
      c("status", "Situação", 23),
      c("contracted", "Contratado", 30, "money"),
      c("measured", "Medido", 30, "money"),
      c("received", "Recebido", 30, "money"),
      c("pending", "Falta receber", 30, "money"),
    ];
    result.rows = state.works.map((w) => {
      const s = stats(state, [w]);
      return {
        name: w.name,
        status: workStatus(w, state),
        contracted: s.contracted,
        measured: s.measured,
        received: s.received,
        pending: s.pending,
      };
    });
    const s = stats(state);
    result.summaries = [
      { label: "Contratado", value: money(s.contracted) },
      { label: "Recebido", value: money(s.received) },
      { label: "Falta receber do contrato", value: money(s.pending) },
    ];
    result.notes.push(
      "Posição atual das obras selecionadas. O período não restringe o saldo acumulado do contrato.",
    );
  } else if (title === "Resultado financeiro") {
    result.columns = [
      c("name", "Obra", 48),
      c("contracted", "Contratado", 30, "money"),
      c("budget", "Custo orçado", 30, "money"),
      c("committed", "Comprometido", 30, "money"),
      c("paid", "Pago", 30, "money"),
      c("forecast", "Resultado previsto", 32, "money"),
      c("cash", "Resultado de caixa", 32, "money"),
    ];
    result.orientation = "landscape";
    result.rows = state.works.map((w) => {
      const s = stats(state, [w]);
      return {
        name: w.name,
        contracted: s.contracted,
        budget: s.budgetKnown ? s.budget : "A definir",
        committed: s.committed,
        paid: s.paid,
        forecast: s.budgetKnown ? s.forecast : "A definir",
        cash: s.cash,
      };
    });
    result.notes.push(
      "Previsto = contratado − custo orçado. Resultado de caixa = recebido − pago; não representa lucro contábil. Custos reais não são inferidos dos preços de referência de uma licitação.",
    );
  } else if (
    [
      "Cronograma físico",
      "Cronograma físico-financeiro",
      "Serviços e etapas",
      "Serviços atrasados",
      "Evolução físico-financeira",
    ].includes(title)
  ) {
    result.columns = [
      c("work", "Obra / etapa", 32),
      c("name", "Serviço", 66),
      c("dates", "Início / término", 29),
      c("planned", "Planejado", 18, "percent"),
      c("progress", "Executado", 18, "percent"),
      c("status", "Situação", 23),
    ];
    if (
      title === "Cronograma físico-financeiro" ||
      title === "Evolução físico-financeira"
    ) {
      result.columns.push(c("amount", "Contratado", 28, "money"));
      result.orientation = "landscape";
    }
    result.rows = activeServices(state)
      .filter(within)
      .filter(
        (s) =>
          title !== "Serviços atrasados" || serviceStatus(s) === "Atrasado",
      )
      .map((s) => ({
        work: `${work(s)}\n${s.stage || ""}`,
        name: s.name,
        dates: `${date(s.start)}\n${date(s.end)}`,
        planned: planned(s),
        progress: num(s, "progress"),
        status: serviceStatus(s),
        amount: num(s, "amount"),
      }));
    result.notes.push(
      "Avanço planejado por distribuição cadastrada ou estimativa linear. Percentuais físicos e recebimentos financeiros são independentes.",
    );
  } else if (
    title === "Orçamento importado" ||
    title === "Memória de cálculo"
  ) {
    const budgets = state.budgets.filter(
      (b) => (!recordId || b.id === recordId) && within(b),
    );
    const ids = new Set(budgets.map((b) => b.id));
    const services = state.services.filter((s) => ids.has(String(s.budgetId)));
    result.subtitle =
      budgets.length === 1
        ? `${budgets[0].name} • ${String(budgets[0].process || "")}`
        : result.subtitle;
    if (title === "Memória de cálculo") {
      result.columns = [
        c("code", "Código", 21),
        c("name", "Serviço", 72),
        c("quantity", "Quantidade", 23, "quantity"),
        c("unit", "Un.", 13),
        c("notes", "Memória / observações", 85),
      ];
      result.orientation = "landscape";
      result.rows = services.map((s) => ({
        code: String(s.code || ""),
        name: s.name,
        quantity: num(s, "quantity"),
        unit: String(s.unit || ""),
        notes: String(s.notes || "Não informado"),
      }));
    } else {
      result.columns = [
        c("code", "Código", 20),
        c("name", "Serviço / etapa", 72),
        c("unit", "Un.", 12),
        c("quantity", "Qtd.", 21, "quantity"),
        c("unitPrice", "Preço ofertado", 31, "unitPrice"),
        c("base", "Total sem BDI", 30, "money"),
      ];
      result.rows = services.map((s) => ({
        code: String(s.code || ""),
        name: `${s.stage || ""}\n${s.name}`,
        unit: String(s.unit || ""),
        quantity: num(s, "quantity"),
        unitPrice: Number(s.unitPriceDecimal || num(s, "unitPrice") / 100),
        base: num(s, "baseAmount"),
      }));
      result.summaries = [
        { label: "Subtotal sem BDI", value: money(sum(budgets, "subtotal")) },
        {
          label: "BDI e ajustes de fechamento",
          value: money(sum(budgets, "bdiAmount")),
        },
        { label: "Total contratado importado", value: money(sum(budgets)) },
      ];
    }
    result.notes.push(
      "Preços unitários preservam a precisão da planilha. Centavos residuais são distribuídos para fechar os totais. Os serviços de acompanhamento incluem BDI rateado. O custo da licitação não prova a despesa real da empresa.",
    );
  } else if (title === "Medições") {
    result.orientation = "landscape";
    result.notes.push(
      "Competência pelo fim do período. Totais somente de aprovações. Liberação não é recebimento.",
    );
    result.columns = [
      c("work", "Obra", 30),
      c("name", "Boletim", 21),
      c("interval", "Período", 42),
      c("physical", "Execução", 22),
      c("authorization", "Liberação", 28),
      c("service", "Serviço", 58),
      c("date", "Data", 22),
      c("status", "Situação", 22),
      c("amount", "Valor", 33, "money"),
    ];
    const rows = state.measurements.filter((r) =>
      within({ ...r, date: r.to || r.date }),
    );
    result.rows = rows.map((r) => ({
      work: work(r),
      name: r.name,
      interval: r.from ? date(r.from) + " a " + date(r.to) : date(r.date),
      physical:
        r.sheetId && r.mode !== "cash"
          ? String(r.percent) + "% · " + r.quantity
          : "—",
      authorization: r.release === "Liberado" ? date(r.releasedOn) : "Pendente",
      service: state.services.find((s) => s.id === r.serviceId)?.name || "",
      date: date(r.date),
      status: String(r.status || ""),
      amount: num(r, "amount"),
    }));
    result.summaries = [
      {
        label: "Medições aprovadas no período",
        value: money(sum(rows.filter((r) => r.status === "Aprovada"))),
      },
    ];
  } else if (title === "Compras") {
    result.columns = [
      c("work", "Obra", 29),
      c("name", "Material", 48),
      c("supplier", "Fornecedor", 28),
      c("quantity", "Qtd.", 16, "quantity"),
      c("amount", "Total", 28, "money"),
      c("delivery", "Entrega", 20),
      c("status", "Situação", 25),
    ];
    result.orientation = "landscape";
    const rows = state.purchases.filter(within);
    result.rows = rows.map((r) => ({
      work: work(r),
      name: r.name,
      supplier: String(r.party || ""),
      quantity: num(r, "quantity"),
      amount: num(r, "amount"),
      delivery: date(r.delivery),
      status: String(r.status || ""),
    }));
    result.summaries = [
      {
        label: "Compras não canceladas no período",
        value: money(sum(rows.filter((r) => r.status !== "Cancelada"))),
      },
    ];
  } else if (title === "Despesas por categoria") {
    const es = state.entries.filter(
      (r) => r.type === "Saída" && r.status !== "Cancelado" && within(r),
    );
    result.columns = [
      c("category", "Categoria", 84),
      c("amount", "Comprometido", 34, "money"),
      c("paid", "Pago", 34, "money"),
      c("pending", "Pendente", 34, "money"),
    ];
    result.rows = [
      ...new Set(es.map((r) => String(r.category || "Outros"))),
    ].map((category) => {
      const rows = es.filter(
        (r) => String(r.category || "Outros") === category,
      );
      return {
        category,
        amount: sum(rows),
        paid: sum(rows, "settled"),
        pending: sum(rows) - sum(rows, "settled"),
      };
    });
    result.summaries = [
      { label: "Despesas no período de competência", value: money(sum(es)) },
    ];
  } else if (title === "Diário de obras") {
    const diaries = state.diaries
      .filter(within)
      .filter((r) => !recordId || r.id === recordId);
    result.columns = [
      c("field", "Registro", 38),
      c("content", "Descrição", 148),
    ];
    for (const r of diaries) {
      const summary = [
        ["Diário", `${r.name} • ${date(r.date)}`],
        ["Obra", work(r)],
        ["Responsável", String(r.owner || "")],
        [
          "Tempo / equipe",
          `${r.weather || "Não informado"} • ${num(r, "workforce")} pessoas • ${r.shift || ""}`,
        ],
        ["Atividades", String(r.activities || "")],
        ["Materiais", String(r.materials || "")],
        ["Equipamentos", String(r.equipment || "")],
        ["Segurança / DDS", String(r.safety || "")],
        ["Ocorrências", String(r.issues || "")],
        ["Visitas", String(r.visitors || "")],
        ["Próximas atividades", String(r.nextSteps || "")],
        ["Conferência / notas", `${r.status || "Rascunho"} • ${r.notes || ""}`],
      ];
      for (const [field, content] of summary)
        if (content.trim()) result.rows.push({ field, content });
      try {
        const photos = JSON.parse(String(r.photos || "[]")) as ReportImage[];
        for (const p of photos)
          if (/^data:image\/(png|jpeg);base64,/.test(p.data))
            result.images.push({
              ...p,
              caption: `${date(r.date)} • ${p.caption || "Registro fotográfico"}`,
            });
      } catch {
        /* inválido não incorporado */
      }
    }
    result.notes.push(
      "Registro de acompanhamento. O estado “Conferido” é demonstrativo e não substitui assinatura digital.",
    );
  } else if (title === "Comparativo de fornecedores") {
    result.columns = [
      c("name", "Produto / unidade", 62),
      c("supplier", "Fornecedor", 37),
      c("price", "Preço unitário", 28, "money"),
      c("freight", "Frete por unidade", 28, "money"),
      c("cost", "Unitário com frete", 31, "money"),
      c("date", "Cotação / validade", 30),
    ];
    result.orientation = "landscape";
    result.rows = state.quotations.filter(within).map((q) => ({
      name: `${q.name}\n${q.unit || ""}`,
      supplier:
        state.contacts.find((c) => c.id === q.supplierId)?.name ||
        "Não informado",
      price: num(q, "unitPrice"),
      freight: Math.round(num(q, "freight") / Math.max(1, num(q, "quantity"))),
      cost:
        num(q, "unitPrice") +
        Math.round(num(q, "freight") / Math.max(1, num(q, "quantity"))),
      date: `${date(q.date)}\n${date(q.validUntil)}`,
    }));
    result.notes.push(
      "Compare somente o mesmo produto e unidade. Frete unitário calculado na quantidade de cada cotação. Confira validade e disponibilidade antes da compra.",
    );
  } else {
    const rows = state.entries
      .filter(within)
      .filter((r) => r.status !== "Cancelado")
      .filter((r) => title !== "Recebimentos" || r.type === "Entrada")
      .filter((r) => title !== "Pagamentos" || r.type === "Saída");
    result.columns = [
      c("work", "Obra", 28),
      c("name", "Descrição", 47),
      c("type", "Tipo", 16),
      c("due", "Vencimento", 23),
      c("amount", "Previsto", 27, "money"),
      c("settled", "Quitado", 27, "money"),
      c("pending", "Pendente", 27, "money"),
    ];
    result.orientation = "landscape";
    result.rows = rows.map((r) => ({
      work: work(r),
      name: r.name,
      type: String(r.type),
      due: date(r.due),
      amount: num(r, "amount"),
      settled: num(r, "settled"),
      pending: num(r, "amount") - num(r, "settled"),
    }));
    const incoming = rows.filter((r) => r.type === "Entrada"),
      outgoing = rows.filter((r) => r.type === "Saída");
    result.summaries = [
      { label: "Entradas quitadas", value: money(sum(incoming, "settled")) },
      { label: "Saídas quitadas", value: money(sum(outgoing, "settled")) },
      {
        label: "Saldo realizado dos lançamentos",
        value: money(sum(incoming, "settled") - sum(outgoing, "settled")),
      },
    ];
    result.notes.push(
      "Período aplicado à competência dos lançamentos. Quitação parcial é o valor acumulado registrado em cada lançamento; não representa extrato bancário individual de pagamentos.",
    );
  }
  if (!result.rows.length)
    result.notes.unshift(
      "Nenhum registro encontrado nos filtros selecionados.",
    );
  return result;
}

import { procurement, procurementIntent, procurementText } from "./procurement";
import { insights } from "./insights";
import { z } from "zod";
import {
  type Kind,
  type State,
  type Row,
  money,
  num,
  today,
} from "../domain/models";
import { activeServices, stats, workStatus, can } from "../domain/rules";
import { saveRecord, deleteRecord } from "../domain/actions";
import { fields, blanks, titles } from "../components/Fields";
import { accessibleState } from "../domain/access";
export const normal = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
export const actionSchema = z
  .object({
    operation: z.enum(["save", "delete"]),
    kind: z.enum([
      "stock",
      "works",
      "services",
      "measurements",
      "invoices",
      "entries",
      "purchases",
      "contacts",
      "diaries",
      "quotations",
    ]),
    row: z
      .object({ id: z.string().default(""), name: z.string() })
      .catchall(
        z.union([z.string().max(2000), z.number().finite(), z.boolean()]),
      ),
  })
  .strict();
export type AgentAction = z.infer<typeof actionSchema>;
export interface Answer {
  text: string;
  source: string;
  action?: AgentAction;
  missing?: string[];
  chart?: { name: string; previsto: number; realizado: number }[];
  links?: { label: string; to: string }[];
}
const modules: [string, Kind][] = [
  ["estoque", "stock"],
  ["almoxarifado", "stock"],
  ["fornecedor", "contacts"],
  ["cliente", "contacts"],
  ["cotacao", "quotations"],
  ["diario", "diaries"],
  ["despesa", "entries"],
  ["receita", "entries"],
  ["entrada", "entries"],
  ["saida", "entries"],
  ["pagamento", "entries"],
  ["compra", "purchases"],
  ["medicao", "measurements"],
  ["faturamento", "invoices"],
  ["servico", "services"],
  ["etapa", "services"],
  ["obra", "works"],
];
const aliases: Record<string, string> = {
  nome: "name",
  descricao: "name",
  titulo: "name",
  obra: "workId",
  servico: "serviceId",
  fornecedor: "supplierId",
  cliente: "client",
  valor: "amount",
  valorcontratado: "amount",
  custo: "budget",
  orcamento: "budget",
  inicio: "start",
  fim: "end",
  termino: "end",
  conclusao: "end",
  vencimento: "due",
  data: "date",
  pago: "settled",
  recebido: "settled",
  quantidade: "quantity",
  saldo: "quantity",
  reserva: "reserved",
  prazoentrega: "leadDays",
  unidade: "unit",
  precounitario: "unitPrice",
  frete: "freight",
  andamento: "progress",
  progresso: "progress",
  responsavel: "owner",
  atividades: "activities",
  ocorrencias: "issues",
  liberacao: "release",
  situacao: "status",
  status: "status",
  email: "email",
  telefone: "phone",
  tipo: "type",
  validade: "validUntil",
  endereco: "address",
  observacoes: "notes",
};
export function brNumber(s: string) {
  let v = s.replace(/R\$|%|\s/g, "");
  if (v.includes(",")) v = v.replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(v)) throw Error("Número inválido: " + s);
  return Number(v);
}
function match(rows: Row[], value: string) {
  const n = normal(value);
  const exact = rows.filter((r) => r.id === value || normal(r.name) === n);
  const rs = exact.length
    ? exact
    : rows.filter((r) => normal(r.name).includes(n));
  if (rs.length !== 1)
    throw Error(
      rs.length
        ? "Há mais de um registro com esse nome. Informe o nome completo ou ID."
        : "Registro não encontrado: " + value,
    );
  return rs[0];
}
export function prepareAction(
  input: unknown,
  state: State,
  user: Row,
): { action: AgentAction; missing: string[] } {
  const action = actionSchema.parse(input),
    view = accessibleState(state, user);
  if (
    !can(
      user,
      action.kind +
        (action.operation === "delete"
          ? ".delete"
          : action.row.id
            ? ".edit"
            : ".create"),
    )
  )
    throw Error("Seu perfil não permite esta ação.");
  const original = action.row.id
    ? view[action.kind].find((r) => r.id === action.row.id)
    : undefined;
  if (action.row.id && !original)
    throw Error("Registro não encontrado no seu acesso.");
  if (action.operation === "delete") {
    if (!original) throw Error("Escolha exatamente o registro a excluir.");
    deleteRecord(state, action.kind, original, user);
    return {
      action: { ...action, row: original as AgentAction["row"] },
      missing: [],
    };
  }
  const base = original || blanks(action.kind, view, "");
  if (!original) {
    base.workId = "";
    base.start = "";
    base.end = "";
    for (const f of fields[action.kind])
      if (f.options && !f.options.includes(String(base[f.key])))
        base[f.key] = f.options[0];
  }
  const row = { ...base, ...action.row };
  if (action.kind === "works" && !original && !("budget" in action.row))
    row.budgetDefined = false;
  for (const f of fields[action.kind]) {
    if (f.ref && row[f.key] && !view[f.ref].some((r) => r.id === row[f.key]))
      row[f.key] = match(view[f.ref], String(row[f.key])).id;
    if (f.options && row[f.key]) {
      const option = f.options.find(
        (o) => normal(o) === normal(String(row[f.key])),
      );
      if (!option) throw Error(`Confira ${f.label}: ${f.options.join(", ")}.`);
      row[f.key] = option;
    }
  }
  for (const key of ["amount", "budget", "unitPrice", "settled", "freight"])
    if (
      row[key] !== undefined &&
      (!Number.isSafeInteger(Number(row[key])) || Number(row[key]) < 0)
    )
      throw Error("Confira os valores monetários informados.");
  const missing = fields[action.kind]
    .filter(
      (f) =>
        f.required &&
        (!row[f.key] ||
          (["money", "number"].includes(f.type || "") &&
            Number(row[f.key]) <= 0)),
    )
    .map((f) => f.key);
  const next = { ...action, row: row as AgentAction["row"] };
  if (!missing.length) saveRecord(state, next.kind, next.row, user);
  return { action: next, missing };
}
export function localAnswer(
  message: string,
  state: State,
  user: Row,
  previous?: AgentAction,
  workId = "",
): Answer {
  const t = normal(message),
    view = accessibleState(state, user);
  const scoped = workId
    ? view.works.filter((w) => w.id === workId)
    : view.works;
  if (
    !previous &&
    /^(prioridades|resumo do dia|o que (devo |preciso )?fazer hoje|o que (esta )?pendente)/.test(
      t,
    )
  ) {
    const local = { ...view, works: scoped };
    const alerts = insights(local, user);
    return {
      source: "Planejamento calculado",
      text:
        [
          ...alerts.slice(0, 8).map((a) => a.text),
          ...scoped.slice(0, 5).map((w) => {
            const r = stats(local, [w]);
            return (
              w.name +
              ": previsto " +
              r.planned.toFixed(1) +
              "%, executado " +
              r.progress.toFixed(1) +
              "%. Revise os próximos serviços e confirme os materiais."
            );
          }),
        ].join("\n") || "Sem obras no filtro.",
      links: scoped
        .slice(0, 5)
        .map((w) => ({ label: w.name, to: "/obras/" + w.id })),
    };
  }
  if (!previous && procurementIntent(message))
    return {
      source: "Planejamento calculado",
      text: procurementText(
        state,
        user,
        Number(message.match(/\b(10|15|20|30)\b/)?.[1] || 15),
        today(),
        workId,
      ),
      links: [{ label: "Ver cronograma", to: "/cronograma" }],
    };
  if (/^(ajuda|oi|ola|bom dia|boa tarde|boa noite)$/.test(t))
    return {
      source: "Motor próprio",
      text: "Posso analisar as obras, mostrar atrasos e o financeiro, comparar fornecedores e preparar cadastros, edições e exclusões. Exemplos: “Como estão as obras?”, “Quais estão atrasadas?”, “Cadastre uma despesa; nome=Cimento; obra=Nome da obra; valor=250; vencimento=20/12/2026”. Confira e confirme cada alteração antes de gravar.",
      links: [
        { label: "Importar planilha Excel", to: "/importar" },
        { label: "Relatórios A4", to: "/relatorios" },
      ],
    };
  if (/import|planilha|excel/.test(t) && !previous)
    return {
      source: "Motor próprio",
      text: "Envie a planilha pela importação. O sistema mostrará os serviços e o cronograma reconhecidos para conferência, antes de gravar. Não transforma preços de referência em custos reais.",
      links: [{ label: "Importar Excel", to: "/importar" }],
    };
  if (/relatorio|export|\bpdf\b|\bcsv\b|\bxlsx\b|\bdocx\b/.test(t) && !previous)
    return {
      source: "Motor próprio",
      text: "Os relatórios usam os dados autorizados e os filtros de obra e período. Escolha o tipo e o formato na área de relatórios. PDF, Word e Excel possuem impressão A4; CSV contém somente dados.",
      links: [{ label: "Abrir relatórios", to: "/relatorios" }],
    };
  const writing =
    /^(?:por favor[, ]*)?(cadastr|cri[ae]|criar|registr|lanc|adicion|edit|alter|atualiz|exclu|apag|remov)/.test(
      t,
    ) || !!previous;
  if (writing) {
    try {
      const kind =
        previous?.kind ||
        modules.find(([label]) => t.split(/[;\n]/)[0].includes(label))?.[1];
      if (!kind)
        throw Error(
          "Informe o módulo: obra, serviço, despesa, receita, compra, medição, faturamento, diário, cliente, fornecedor ou cotação. Usuários são gerenciados pela tela de acessos.",
        );
      const operation = /exclu|apag|remov/.test(t) ? "delete" : "save";
      const pairs = [
        ...message.matchAll(/(?:^|[;\n])\s*([^=;\n:]+)\s*[=:]\s*([^;\n]+)/g),
      ];
      const data: Row = {
        id: previous?.row.id || "",
        name: previous?.row.name || "",
      };
      for (const [, label, value] of pairs) {
        const key = aliases[normal(label).replace(/[^a-z]/g, "")];
        if (!key) continue;
        const f = fields[kind].find((f) => f.key === key);
        if (!f) continue;
        let v: string | number = value.trim();
        if (f.type === "money") v = Math.round(brNumber(v) * 100);
        else if (f.type === "number") v = brNumber(v);
        else if (f.type === "date" && /^\d{2}\/\d{2}\/\d{4}$/.test(v))
          v = v.split("/").reverse().join("-");
        data[key] = v;
      }
      const quoted = message.match(/[“"]([^”"]+)[”"]/);
      if (!data.name && quoted) data.name = quoted[1];
      const editing =
        /edit|alter|atualiz|exclu|apag|remov/.test(t) && !previous;
      if (editing) {
        const target = match(view[kind], data.name || "");
        data.id = target.id;
        data.name = target.name;
      }
      if (kind === "entries" && !previous) {
        data.type = /receita|entrada|receb/.test(t) ? "Entrada" : "Saída";
      }
      if (kind === "contacts" && !previous)
        data.type = t.includes("fornecedor") ? "Fornecedor" : "Cliente";
      const row = { ...previous?.row, ...data };
      if (workId && kind !== "works" && !row.workId) row.workId = workId;
      const prepared = prepareAction(
        { operation: previous?.operation || operation, kind, row },
        state,
        user,
      );
      return {
        source: "Motor próprio",
        text: prepared.missing.length
          ? "Preciso de mais alguns dados. Complete os campos abaixo ou responda usando “campo=valor”, separados por ponto e vírgula."
          : "Preparei a alteração. Revise todos os campos e confirme para gravar. Nenhum dado foi alterado ainda.",
        ...prepared,
      };
    } catch (e) {
      return {
        source: "Motor próprio",
        text:
          (e as Error).message +
          " Use nome e campos separados por ponto e vírgula, ou abra o formulário.",
        links: [{ label: "Abrir cadastros de obras", to: "/obras" }],
      };
    }
  }
  const s = stats(view, scoped);
  const chart = scoped.map((w) => {
    const r = stats(view, [w]);
    return {
      name: w.name,
      previsto: Math.round(r.planned * 10) / 10,
      realizado: Math.round(r.progress * 10) / 10,
    };
  });
  if (/atras|prazo|cronograma/.test(t)) {
    const late = scoped.filter((w) => workStatus(w, view) === "Atrasada");
    return {
      source: "Motor próprio · dados calculados",
      text: late.length
        ? `${late.length} obra(s) atrasada(s): ${late.map((w) => w.name).join(", ")}. Compare as atividades no cronograma, atualize o andamento real e reorganize recursos e dependências. O sistema identifica desvios a partir das datas e percentuais registrados; não observa a obra automaticamente.`
        : "Não há obra em atraso no conjunto consultado, conforme as datas e o andamento registrados.",
      chart,
      links: [{ label: "Ver cronograma", to: "/cronograma" }],
    };
  }
  if (/fornecedor|cotac|menor preco/.test(t)) {
    const qs = view.quotations.filter(
      (q) =>
        q.status === "Disponível" &&
        (!q.validUntil || String(q.validUntil) >= today()),
    );
    return {
      source: "Motor próprio · dados calculados",
      text: qs.length
        ? qs
            .slice(0, 20)
            .map(
              (q) =>
                `${q.name} · ${view.contacts.find((c) => c.id === q.supplierId)?.name || "Fornecedor"} · ${num(q, "quantity")} ${q.unit}: ${money(Math.round(num(q, "quantity") * num(q, "unitPrice")) + num(q, "freight"))} com frete`,
            )
            .join("\n")
        : "Não há cotações válidas disponíveis. Cadastre ofertas equivalentes para comparar.",
      links: [{ label: "Comparar fornecedores", to: "/fornecedores" }],
    };
  }
  if (
    /finance|saldo|receb|pagar|caixa|lucro|resumo|obra|grafico|resultado|como est/.test(
      t,
    )
  )
    return {
      source: "Motor próprio · dados calculados",
      text: `Resumo de ${scoped.length} obra(s):\nContratado: ${money(s.contracted)}\nMedido: ${money(s.measured)}\nFaturado: ${money(s.invoiced)}\nRecebido: ${money(s.received)}\nPago: ${money(s.paid)}\nSaldo realizado: ${money(s.cash)}\nContas a pagar: ${money(s.payable)}\nAvanço físico: ${s.progress.toFixed(1)}% · Previsto: ${s.planned.toFixed(1)}%\nResultado considera valores efetivamente recebidos e pagos, não o lucro final garantido.`,
      chart,
      links: [
        { label: "Visão geral", to: "/visao-geral" },
        { label: "Financeiro", to: "/financeiro" },
      ],
    };
  return {
    source: "Motor próprio",
    text: "Não consegui interpretar esse pedido com segurança. Posso resumir as obras, mostrar atrasos, calcular o financeiro e preparar alterações com campos explícitos. A IA é selecionada automaticamente quando disponível. Digite “ajuda” para ver exemplos.",
  };
}
export function modelContext(state: State, user: Row) {
  const v = accessibleState(state, user),
    purchasePlan = procurement(state, user);
  v.services = activeServices(v);
  return {
    date: today(),
    alerts: insights(state, user),
    procurement: {
      ...purchasePlan,
      totalServices: purchasePlan.items.length,
      items: purchasePlan.items.slice(0, 20),
    },
    workMetrics: v.works.slice(0, 40).map((w) => ({
      id: w.id,
      name: w.name,
      status: workStatus(w, v),
      ...Object.fromEntries(
        Object.entries(stats(v, [w])).filter(
          ([, value]) =>
            typeof value === "number" || typeof value === "boolean",
        ),
      ),
    })),
    userRole: user.role,
    summary: Object.fromEntries(
      Object.entries(stats(v)).filter(
        ([, value]) => typeof value === "number" || typeof value === "boolean",
      ),
    ),
    records: Object.fromEntries(
      [
        "stock",
        "works",
        "services",
        "entries",
        "purchases",
        "contacts",
        "quotations",
        "diaries",
        "measurements",
        "invoices",
      ].map((k) => [
        k,
        (v[k as Kind] || [])
          .slice(0, 40)
          .map((r) =>
            Object.fromEntries(
              Object.entries(r).filter(
                ([key]) =>
                  ![
                    "password",
                    "photos",
                    "source",
                    "originalBase64",
                    "sourceBook",
                    "sourceJson",
                    "notes",
                    "activities",
                    "issues",
                  ].includes(key) &&
                  key !== "email" &&
                  key !== "phone" &&
                  key !== "address",
              ),
            ),
          ),
      ]),
    ),
    fields: Object.fromEntries(
      Object.entries(fields)
        .filter(([k]) => k !== "users" && k !== "budgets")
        .map(([k, fs]) => [
          k,
          fs.map((f) => ({
            key: f.key,
            label: f.label,
            type: f.type,
            required: f.required,
            options: f.options,
            ref: f.ref,
          })),
        ]),
    ),
  };
}

import { type Kind, type Row, type State, today } from "../domain/models";
export interface Field {
  key: string;
  label: string;
  type?: string;
  options?: string[];
  ref?: Kind;
  required?: boolean;
  hint?: string;
}
const f = (
  key: string,
  label: string,
  type = "text",
  extra: Partial<Field> = {},
): Field => ({ key, label, type, ...extra });
const work = f("workId", "Obra", "select", { ref: "works", required: true }),
  service = f("serviceId", "Serviço", "select", { ref: "services" }),
  amount = f("amount", "Valor (R$)", "money", { required: true }),
  notes = f("notes", "Observações", "textarea"),
  start = f("start", "Início previsto", "date", { required: true }),
  end = f("end", "Conclusão prevista", "date", { required: true });
export const fields: Record<Kind, Field[]> = {
  quotations: [
    f("name", "Produto ou material", "text", { required: true }),
    f("supplierId", "Fornecedor", "select", {
      ref: "contacts",
      required: true,
    }),
    f("unit", "Unidade", "text", { required: true }),
    f("quantity", "Quantidade cotada", "number", { required: true }),
    f("unitPrice", "Preço unitário (R$)", "money", { required: true }),
    f("freight", "Frete total (R$)", "money"),
    f("date", "Data da cotação", "date", { required: true }),
    f("validUntil", "Válida até", "date"),
    f("deliveryDays", "Prazo de entrega em dias", "number"),
    f("status", "Situação", "select", {
      options: ["Disponível", "Indisponível"],
    }),
    notes,
  ],
  budgets: [
    work,
    f("name", "Nome do orçamento", "text", { required: true }),
    f("status", "Situação", "select", {
      options: ["Em análise", "Aprovado", "Revisão", "Cancelado"],
    }),
    notes,
  ],
  diaries: [
    work,
    f("name", "Título do diário", "text", { required: true }),
    f("date", "Data do diário", "date", { required: true }),
    f("owner", "Responsável"),
    f("weather", "Condição do tempo", "select", {
      options: ["Ensolarado", "Nublado", "Chuvoso", "Instável"],
    }),
    f("workforce", "Pessoas na equipe", "number"),
    f("shift", "Jornada / horário"),
    f("activities", "Atividades realizadas", "textarea", { required: true }),
    f("materials", "Materiais recebidos e utilizados", "textarea"),
    f("equipment", "Equipamentos", "textarea"),
    f("safety", "Segurança e DDS", "textarea"),
    f("issues", "Ocorrências e impedimentos", "textarea"),
    f("visitors", "Visitas e orientações", "textarea"),
    f("nextSteps", "Próximas atividades", "textarea"),
    f("status", "Situação", "select", { options: ["Rascunho", "Conferido"] }),
    notes,
  ],
  works: [
    f("planningDays", "Antecedência dos alertas (dias)", "select", {
      options: ["10", "15", "20", "30"],
    }),
    f("name", "Nome da obra", "text", { required: true }),
    f("code", "Código"),
    f("client", "Cliente", "text", { required: true }),
    f("description", "Descrição", "textarea"),
    f("address", "Endereço"),
    f("owner", "Responsável"),
    start,
    end,
    f("realEnd", "Conclusão real", "date"),
    amount,
    f("budget", "Custo orçado (R$)", "money"),
    f("status", "Situação", "select", {
      options: [
        "Planejada",
        "Em andamento",
        "Em atenção",
        "Paralisada",
        "Concluída",
        "Cancelada",
      ],
    }),
    notes,
  ],
  services: [
    work,
    f("name", "Nome do serviço", "text", { required: true }),
    f("stage", "Etapa / grupo"),
    f("description", "Descrição", "textarea"),
    f("unit", "Unidade", "select", {
      options: ["global", "m²", "m³", "m", "un", "hora"],
    }),
    f("quantity", "Quantidade prevista", "number"),
    f("unitPrice", "Preço unitário (R$)", "money", {
      hint: "Quantidade × preço define o valor do serviço.",
    }),
    amount,
    start,
    end,
    f("realStart", "Início real", "date"),
    f("realEnd", "Término real", "date"),
    f("progress", "Executado (%)", "number", { required: true }),
    f("owner", "Responsável"),
    f("dailyRiskCost", "Custo estimado por dia de paralisação (R$)", "money"),
    f("dependencyId", "Depende do serviço", "select", { ref: "services" }),
    f("order", "Ordem", "number"),
    f("materialPlan", "Composição de materiais para planejamento", "textarea", {
      hint: "Uma linha por material: nome | quantidade total do serviço | unidade | prazo de entrega em dias | estoque disponível. Ex.: Cimento | 100 | saco | 5 | 20. Informe saldo atual e revise compras vinculadas.",
    }),
    f("plan", "Planejamento acumulado por data", "textarea", {
      hint: "Opcional: 2026-11-01:25;2026-12-01:100. Sem pontos, estimativa linear.",
    }),
    notes,
  ],
  measurements: [
    work,
    { ...service, required: true },
    f("release", "Liberação da nota / valor", "select", {
      options: ["Pendente", "Liberado"],
    }),
    f("releasedOn", "Data de autorização do valor", "date", {
      hint: "Ao liberar, deixe em branco para usar hoje. Para liberações antigas, informe a data real.",
    }),
    f("name", "Número da medição", "text", { required: true }),
    f("date", "Data da medição", "date", { required: true }),
    f("quantity", "Quantidade medida", "number"),
    f("percent", "Percentual medido (%)", "number"),
    amount,
    f("status", "Situação", "select", { options: ["Rascunho", "Aprovada"] }),
    notes,
  ],
  invoices: [
    work,
    f("measurementId", "Medição", "select", {
      ref: "measurements",
      required: true,
    }),
    f("name", "Número do faturamento", "text", { required: true }),
    f("date", "Data de emissão", "date", { required: true }),
    amount,
    notes,
  ],
  entries: [
    work,
    service,
    f("type", "Movimentação", "select", { options: ["Entrada", "Saída"] }),
    f("name", "Descrição", "text", { required: true }),
    f("measurementId", "Medição relacionada (entrada)", "select", {
      ref: "measurements",
    }),
    amount,
    f("settled", "Valor já quitado (R$)", "money"),
    f("date", "Data de competência", "date", { required: true }),
    f("due", "Vencimento", "date", { required: true }),
    f("paidDate", "Data da quitação", "date"),
    f("category", "Categoria", "select", {
      options: [
        "Serviços",
        "Materiais",
        "Mão de obra",
        "Equipamentos",
        "Transporte",
        "Terceirizados",
        "Outros",
      ],
    }),
    f("party", "Cliente / fornecedor"),
    f("status", "Situação", "select", {
      options: ["Pendente", "Previsto", "Cancelado"],
    }),
    f("installments", "Parcelas ao criar", "number", {
      hint: "O total é dividido em parcelas mensais; disponível em novos lançamentos sem quitação.",
    }),
    notes,
  ],
  purchases: [
    work,
    service,
    f("name", "Material / descrição", "text", { required: true }),
    f("party", "Fornecedor", "text", { required: true }),
    f("quantity", "Quantidade", "number", { required: true }),
    f("unit", "Unidade"),
    f("unitPrice", "Valor unitário (R$)", "money", { required: true }),
    f("date", "Data da compra", "date", { required: true }),
    f("due", "Vencimento do pagamento", "date", { required: true }),
    f("delivery", "Entrega prevista", "date", { required: true }),
    f("realDelivery", "Entrega real", "date"),
    f("receivedQuantity", "Quantidade já recebida", "number"),
    f("status", "Situação", "select", {
      options: [
        "Solicitada",
        "Aprovada",
        "Comprada",
        "Entregue parcialmente",
        "Entregue",
        "Cancelada",
      ],
    }),
    notes,
  ],
  users: [
    f("name", "Nome", "text", { required: true }),
    f("email", "E-mail", "email", { required: true }),
    f("password", "Senha demonstrativa", "text", { required: true }),
    f("role", "Perfil", "select", {
      options: [
        "Administrador",
        "Gestor",
        "Engenheiro",
        "Financeiro",
        "Compras",
        "Cliente",
        "Visualizador",
      ],
    }),
    f("status", "Situação", "select", { options: ["Ativo", "Inativo"] }),
    f("workIds", "IDs das obras permitidas", "text", {
      hint: "Selecione as obras abaixo. Vazio: todas, exceto para Cliente.",
    }),
  ],
  stock: [
    work,
    f("name", "Material", "text", { required: true }),
    f("quantity", "Saldo físico atual", "number", { required: true }),
    f("reserved", "Quantidade reservada", "number"),
    f("unit", "Unidade", "text", { required: true }),
    f("supplierId", "Fornecedor", "select", { ref: "contacts" }),
    f("leadDays", "Prazo de entrega (dias)", "number"),
    f("date", "Data da conferência", "date"),
    notes,
  ],
  contacts: [
    f("name", "Nome", "text", { required: true }),
    f("type", "Tipo", "select", { options: ["Cliente", "Fornecedor"] }),
    f("email", "E-mail", "email"),
    f("phone", "Telefone"),
    f("leadDays", "Prazo habitual de entrega (dias)", "number"),
    f("address", "Endereço"),
    notes,
  ],
};
export const titles: Record<Kind, string> = {
  stock: "material no almoxarifado",
  quotations: "cotação",
  budgets: "orçamento",
  diaries: "diário",
  works: "obra",
  services: "serviço",
  measurements: "medição",
  invoices: "faturamento",
  entries: "lançamento",
  purchases: "compra",
  users: "usuário",
  contacts: "contato",
};
export const blanks = (kind: Kind, state: State, workId = ""): Row => ({
  id: "",
  name: "",
  date: today(),
  due: today(),
  start: today(),
  end: today(),
  workId: workId || state.works[0]?.id || "",
  status:
    kind === "works"
      ? "Em andamento"
      : kind === "users"
        ? "Ativo"
        : kind === "measurements"
          ? "Aprovada"
          : kind === "purchases"
            ? "Solicitada"
            : "Pendente",
  role: "Visualizador",
  type: "Entrada",
  quantity: 1,
  progress: 0,
  unit: "global",
  amount: 0,
  settled: 0,
  installments: 1,
});

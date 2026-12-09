import { type State, type Row, today, day } from "./models";
import { defaults } from "./rules";
export function seed(empty = false): State {
  const offset = (n: number) => {
    const d = new Date((day(today()) + n) * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const works: Row[] = [
    [
      "w1",
      "Residencial Oliveira",
      "Família Oliveira",
      35000000,
      28000000,
      -70,
      65,
      "Em andamento",
    ],
    [
      "w2",
      "Reforma Comercial Centro",
      "Centro Comercial",
      18000000,
      14000000,
      -65,
      -8,
      "Em andamento",
    ],
    [
      "w3",
      "Construção Residencial Jardim",
      "Mariana Jardim",
      42000000,
      33000000,
      -18,
      130,
      "Em andamento",
    ],
    [
      "w4",
      "Galpão Industrial Norte",
      "Norte Logística",
      62000000,
      48500000,
      -220,
      -15,
      "Concluída",
    ],
  ].map(([id, name, client, amount, budget, start, end, status], i) => ({
    id: String(id),
    name: String(name),
    client: String(client),
    amount: Number(amount),
    budget: Number(budget),
    start: offset(Number(start)),
    end: offset(Number(end)),
    status: String(status),
    code: `RE-00${i + 1}`,
    owner: "Carlos Rocha",
    address: "Jaboticabal • SP",
    description: "Dados fictícios para apresentação comercial",
  }));
  const services: Row[] = works.flatMap((w, i) =>
    [
      "Fundação",
      "Estrutura e alvenaria",
      "Instalações",
      "Cobertura e acabamento",
    ].map((name, j) => ({
      id: `s${i}${j}`,
      name,
      workId: w.id,
      stage: j < 2 ? "Estrutura" : "Acabamento",
      unit: "global",
      quantity: 1,
      unitPrice: Number(w.amount) / 4,
      amount: Number(w.amount) / 4,
      start: offset(i === 3 ? -220 + j * 40 : -70 + j * 25),
      end: offset(i === 3 ? -180 + j * 40 : -42 + j * 30 + (i === 2 ? 90 : 0)),
      progress:
        i === 3
          ? 100
          : i === 0
            ? [100, 85, 30, 0][j]
            : i === 1
              ? [100, 80, 50, 20][j]
              : [60, 20, 0, 0][j],
      owner: "Carlos Rocha",
      order: j,
      realEnd: i === 3 ? offset(-180 + j * 40) : "",
      plan: "",
    })),
  );
  services.push({
    id: "example",
    workId: "w1",
    name: "Fundação — exemplo do Carlos",
    stage: "Demonstração",
    amount: 100000,
    quantity: 1,
    unitPrice: 100000,
    start: offset(-15),
    end: offset(1),
    progress: 70,
    owner: "Carlos Rocha",
    order: 4,
  });
  services[0].amount = Number(services[0].amount) - 100000;
  services[0].unitPrice = services[0].amount;
  services
    .filter((s) => s.workId === "w1" && s.id !== "example")
    .forEach((s, j) => {
      s.start = offset([-70, -40, 0, 35][j]);
      s.end = offset([-40, 0, 35, 65][j]);
    });
  services
    .filter((s) => s.workId === "w3")
    .forEach((s, j) => {
      s.start = offset(-18 + j * 35);
      s.end = offset(15 + j * 35);
    });
  const measurements: Row[] = [
    {
      id: "m-example",
      name: "MED-001",
      workId: "w1",
      serviceId: "example",
      amount: 20000,
      date: offset(-4),
      status: "Aprovada",
    },
  ];
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 3; j++)
      measurements.push({
        id: `m${i}${j}`,
        name: `MED-${i + 1}${j + 1}`,
        workId: `w${i + 1}`,
        serviceId: `s${i}${j}`,
        amount: Math.round(
          (Number(services.find((s) => s.id === `s${i}${j}`)!.amount) *
            Number(services.find((s) => s.id === `s${i}${j}`)!.progress)) /
            100,
        ),
        date: offset(-20 + j * 5),
        status: "Aprovada",
      });
  const entries: Row[] = measurements
    .filter((m) => Number(m.amount) > 0)
    .map((m, i) => ({
      id: `e${i}`,
      name: `Recebimento ${m.name}`,
      workId: m.workId,
      serviceId: m.serviceId,
      measurementId: m.id,
      amount: m.amount,
      settled:
        m.id === "m-example" ? 15000 : Math.round(Number(m.amount) * 0.8),
      type: "Entrada",
      category: "Serviços",
      date: m.date,
      due: offset(i - 5),
      paidDate: offset(-2),
      status: "Parcial",
      party: "Cliente",
    }));
  works.forEach((w, i) =>
    entries.push({
      id: `out${i}`,
      name: "Equipe de execução",
      workId: w.id,
      type: "Saída",
      category: "Mão de obra",
      amount: Math.round(Number(w.budget) * 0.45),
      settled: Math.round(Number(w.budget) * 0.35),
      date: offset(-10),
      due: offset(i + 1),
      paidDate: offset(-2),
      party: "Equipe Rocha",
    }),
  );
  const purchases: Row[] = works.slice(0, 3).map((w, i) => ({
    id: `p${i}`,
    name: "Cimento e materiais estruturais",
    workId: w.id,
    quantity: 100,
    unit: "saco",
    unitPrice: 3800,
    amount: 380000,
    date: offset(-5),
    due: offset(i + 1),
    delivery: offset(i - 1),
    party: "Construmais",
    status: i === 0 ? "Entregue parcialmente" : "Comprada",
  }));
  purchases.forEach((p) =>
    entries.push({
      id: `purchase-${p.id}`,
      name: p.name,
      workId: p.workId,
      purchaseId: p.id,
      type: "Saída",
      category: "Materiais",
      amount: p.amount,
      settled: 0,
      date: p.date,
      due: p.due,
      party: p.party,
    }),
  );
  for (let i = measurements.length - 1; i >= 0; i--)
    if (Number(measurements[i].amount) === 0) measurements.splice(i, 1);
  const users: Row[] = [
    "Administrador",
    "Gestor",
    "Engenheiro",
    "Financeiro",
    "Compras",
    "Cliente",
    "Visualizador",
  ].map((role, i) => ({
    id: `u${i}`,
    name: i === 0 ? "Carlos Rocha" : `Demo ${role}`,
    email:
      i === 0
        ? "admin@rochaengenharia.demo"
        : `${role.toLowerCase()}@rocha.demo`,
    role,
    status: "Ativo",
    permissions: defaults(role).join(","),
    workIds: role === "Cliente" ? "w1" : "",
    password: "Rocha@2026",
  }));
  return {
    version: 1,
    revision: 2,
    budgets: [],
    stock: [],
    quotations: empty
      ? []
      : [
          {
            id: "q-demo-1",
            name: "Cimento CP II 50 kg",
            supplierId: "c1",
            unit: "saco",
            quantity: 100,
            unitPrice: 3800,
            freight: 8000,
            date: today(),
            validUntil: offset(15),
            notes: "Cotação fictícia para demonstração",
            status: "Disponível",
          },
        ],
    diaries: empty
      ? []
      : [
          {
            id: "demo-diary",
            name: "Diário de acompanhamento",
            workId: "w1",
            date: today(),
            weather: "Ensolarado",
            owner: "Carlos Rocha",
            workforce: 8,
            activities:
              "Preparação da frente de serviço e conferência do alinhamento da estrutura.",
            materials: "Conferência de materiais recebidos.",
            safety: "DDS realizado antes do início da jornada.",
            issues: "Sem intercorrências registradas.",
            status: "Rascunho",
            photos: "[]",
          },
        ],
    works: empty ? [] : works,
    services: empty ? [] : services,
    measurements: empty ? [] : measurements,
    invoices: empty
      ? []
      : measurements
          .filter((m) => Number(m.amount) > 0)
          .map((m) => ({
            ...m,
            id: "i-" + m.id,
            measurementId: m.id,
            name: "NF-" + m.name,
          })),
    entries: empty ? [] : entries,
    purchases: empty ? [] : purchases,
    users,
    contacts: empty
      ? []
      : [
          {
            id: "c1",
            name: "Construmais",
            type: "Fornecedor",
            email: "contato@exemplo.test",
            phone: "(16) 3333-0000",
          },
          { id: "c2", name: "Família Oliveira", type: "Cliente" },
        ],
    history: empty
      ? []
      : services.map((s) => ({
          id: `h-${s.id}`,
          name: `Andamento inicial: ${s.name}`,
          workId: s.workId,
          serviceId: s.id,
          type: "progress",
          date: today(),
          progress: s.progress,
          author: "Demonstração",
        })),
  };
}

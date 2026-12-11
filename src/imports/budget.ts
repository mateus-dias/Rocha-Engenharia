import { type Row, type State, uid, today, day, num } from "../domain/models";
import { can } from "../domain/rules";
import {
  type SourceBook,
  type SourceSheet,
  type ColumnMapping,
  normalize,
  decimal,
  value,
} from "./workbook";
export interface BudgetLine {
  sourceRow: number;
  code: string;
  description: string;
  stage: string;
  unit: string;
  quantity: number;
  unitPrice: string;
  baseExact: number;
  costExact?: number;
  referenceUnitPrice: string;
  referenceAmount: number;
  notes: string;
  plan: number[];
  sourceCells: string;
}
export interface ImportPreview {
  lines: BudgetLine[];
  warnings: string[];
  errors: string[];
  object: string;
  address: string;
  process: string;
  name: string;
  bdi: number;
  discount: number;
  subtotal: number;
  bdiAmount: number;
  total: number;
  referenceTotal: number;
  months: number;
  skipped: number;
  mapping: ColumnMapping;
  sheet: string;
  header: number;
}
const text = (v: unknown) => String(v ?? "").trim();
function meta(sheet: SourceSheet, key: string) {
  for (const r of sheet.rows.slice(0, 15)) {
    const i = r.findIndex((c) => normalize(c.value) === key);
    if (i >= 0)
      return text(r.slice(i + 1).find((c) => c.value !== null)?.value);
  }
  return "";
}
function detectTotal(
  sheet: SourceSheet,
  mapping: ColumnMapping,
  label: string,
) {
  for (const r of sheet.rows) {
    if (r.some((c) => normalize(c.value) === label)) {
      const n = decimal(value(r, mapping.amount));
      if (n !== null) return n;
    }
  }
  return null;
}
export const schedule = (book: SourceBook) => {
  const result = new Map<string, number[]>();
  for (const sheet of book.sheets.filter((s) => s.role === "Cronograma")) {
    const header = sheet.rows.findIndex(
      (r) =>
        r.some((c) => /mes\d/.test(normalize(c.value))) ||
        (r.some((c) => normalize(c.value) === "descricao") &&
          r.filter((c) => /^[1-9]\d?$/.test(String(c.value))).length >= 2),
    );
    if (header < 0) continue;
    const cols = sheet.rows[header]
      .map((c, i) => ({ i, text: normalize(c.value) }))
      .filter((c) => /^mes\d+$/.test(c.text) || /^[1-9]\d?$/.test(c.text));
    for (const r of sheet.rows.slice(header + 1)) {
      if (!cols.length) continue;
      const label = text(value(r, 1));
      if (!label || /total|taxa/.test(normalize(label))) continue;
      const values = cols.map((c) => {
        const v = value(r, c.i);
        if (v === "-" || v === null || v === "") return 0;
        return (
          decimal(v) ??
          (String(v).includes("R$") ? (decimal(value(r, c.i + 1)) ?? 0) : null)
        );
      });
      if (values.some((v) => v === null)) continue;
      const ns = values as number[];
      const total = ns.reduce((a, b) => a + b, 0);
      const numbers =
        total > 100.01
          ? ns.map((n) => n / total)
          : ns.some((n) => n > 1)
            ? ns.map((n) => n / 100)
            : ns;
      if (
        numbers.every((n) => n >= 0 && n <= 1) &&
        Math.abs(numbers.reduce((a, b) => a + b, 0) - 1) < 0.001
      ) {
        const normalized = numbers.map(
          (n) => n / numbers.reduce((a, b) => a + b, 0),
        );
        if (!result.has(normalize(label)))
          result.set(normalize(label), normalized);
        const code = text(value(r, 0));
        if (code && !result.has("code:" + code))
          result.set("code:" + code, normalized);
      }
    }
  }
  return result;
};
export function previewBudget(
  book: SourceBook,
  sheetName?: string,
  customMapping?: ColumnMapping,
  customHeader?: number,
): ImportPreview {
  const sheet =
    book.sheets.find((s) => s.name === sheetName) ||
    book.sheets.find((s) => s.role === "Orçamento") ||
    book.sheets[0];
  const mapping = customMapping || sheet.mapping,
    header = customHeader ?? sheet.header;
  const warnings = [...book.warnings],
    errors: string[] = [];
  if (
    mapping.description < 0 ||
    mapping.quantity < 0 ||
    (mapping.amount < 0 && mapping.unitPrice < 0)
  )
    errors.push(
      "Identifique as colunas de descrição, quantidade e preço/total antes de importar.",
    );
  const includedBDI = normalize(
    value(sheet.rows[header] || [], mapping.unitPrice),
  ).includes("combdi");
  const lines: BudgetLine[] = [],
    plans = schedule(book);
  let stage = "Serviços",
    skipped = 0;
  const memory = new Map<string, string>();
  for (const s of book.sheets.filter((s) => s.role === "Memória"))
    for (const r of s.rows.slice(s.header + 1)) {
      const code = text(value(r, s.mapping.code));
      const note = text(value(r, s.mapping.notes));
      if (code && note) memory.set(normalize(code), note);
    }
  for (let ri = Math.max(0, header + 1); ri < sheet.rows.length; ri++) {
    const r = sheet.rows[ri],
      descriptionOriginal = text(value(r, mapping.description)),
      code = text(value(r, mapping.code));
    const quantity = decimal(value(r, mapping.quantity)),
      amount = decimal(value(r, mapping.amount)),
      unitPrice = decimal(value(r, mapping.unitPrice));
    const shiftedDescription =
      !descriptionOriginal && quantity !== null && quantity > 0
        ? r
            .slice(0, mapping.description)
            .map((c) => text(c.value))
            .find((v) => v.length > 45 && /[a-zA-ZÀ-ÿ]/.test(v))
        : undefined;
    const description = descriptionOriginal || shiftedDescription || "";
    if (shiftedDescription)
      warnings.push(
        `Linha ${ri + 1}: descrição recuperada da coluna anterior; confira o texto na revisão.`,
      );
    if (
      !description &&
      (r[mapping.description]?.unresolved ||
        (quantity !== null && quantity > 0 && code))
    ) {
      errors.push(
        `Linha ${ri + 1}: descrição ausente ou fórmula sem resultado salvo.`,
      );
      continue;
    }
    if (!description) {
      const standalone =
        code ||
        text(
          r.find((c) => typeof c.value === "string" && String(c.value).trim())
            ?.value,
        );
      if (
        standalone &&
        !/servicostabela|total|bdi|observ|__|rocha|engenheiro|carlos/i.test(
          normalize(standalone),
        ) &&
        !/^[\d.,]+$/.test(standalone) &&
        standalone.length < 150
      )
        stage = standalone;
      skipped++;
      continue;
    }
    if (
      /^(subtotal|total|taxabdi|bdi|desconto|valortotal)$/.test(
        normalize(description),
      )
    ) {
      skipped++;
      continue;
    }
    if (quantity === null || quantity <= 0) {
      if (
        quantity === null &&
        decimal(value(r, mapping.unit)) === null &&
        !text(value(r, mapping.unit))
      ) {
        stage = description;
        skipped++;
      } else if ((amount !== null || unitPrice !== null) && code)
        errors.push(`Linha ${ri + 1}: quantidade ausente ou inválida.`);
      else skipped++;
      continue;
    }
    if (amount === null && unitPrice === null) {
      errors.push(
        `Linha ${ri + 1}: valor sem resultado calculado. Salve a planilha no Excel ou remapeie a coluna.`,
      );
      continue;
    }
    if (
      (amount !== null && amount < 0) ||
      (unitPrice !== null && unitPrice < 0)
    ) {
      errors.push(`Linha ${ri + 1}: valor negativo não importado.`);
      continue;
    }
    const rawUnit = unitPrice ?? amount! / quantity;
    const base = amount ?? quantity * rawUnit;
    if (base === 0) warnings.push(`Linha ${ri + 1}: item com valor zero.`);
    const ownStage = text(value(r, mapping.stage)) || stage;
    const notes = [text(value(r, mapping.notes)), memory.get(normalize(code))]
      .filter(Boolean)
      .filter((x, i, a) => a.indexOf(x) === i)
      .join("\n");
    lines.push({
      sourceRow: ri + 1,
      code: code || String(lines.length + 1),
      description,
      stage: ownStage,
      unit: text(value(r, mapping.unit)) || "un",
      quantity,
      unitPrice: String(rawUnit),
      baseExact: base,
      ...(includedBDI && mapping.referenceUnitPrice >= 0
        ? {
            costExact:
              (decimal(value(r, mapping.referenceUnitPrice)) ?? rawUnit) *
              quantity,
          }
        : {}),
      referenceUnitPrice: String(
        decimal(value(r, mapping.referenceUnitPrice)) ?? rawUnit,
      ),
      referenceAmount: decimal(value(r, mapping.referenceAmount)) ?? base,
      notes,
      plan:
        plans.get(normalize(ownStage)) ||
        (() => {
          const parts = code.split(".");
          while (parts.length) {
            const found = plans.get("code:" + parts.join("."));
            if (found) return found;
            parts.pop();
          }
          return [];
        })(),
      sourceCells: JSON.stringify(r),
    });
  }
  if (!lines.length)
    errors.push("Nenhum item de orçamento válido foi reconhecido nesta aba.");
  if (lines.length > 3000)
    errors.push("O orçamento excede 3 mil itens. Divida a importação.");
  const exact = lines.reduce((a, l) => a + l.baseExact, 0),
    st = detectTotal(sheet, mapping, "subtotal");
  if (st !== null && Math.abs(st - exact) > 0.05)
    errors.push(
      `O subtotal dos itens (${exact.toFixed(2)}) difere do subtotal da planilha (${st.toFixed(2)}). Confira o mapeamento.`,
    );
  let bdi = 0;
  for (const r of sheet.rows) {
    if (r.some((c) => ["taxabdi", "bdi"].includes(normalize(c.value)))) {
      const before = r
        .slice(0, Math.max(mapping.amount, 0))
        .map((c) => decimal(c.value))
        .filter((v): v is number => v !== null && v > 0 && v < 100);
      bdi = before.find((n) => n < 1) ?? before.at(-1) ?? 0;
      if (bdi > 1) bdi /= 100;
      break;
    }
  }
  const sourceTotal = detectTotal(sheet, mapping, "total"),
    bdiExact = detectTotal(sheet, mapping, "taxabdi") ?? exact * bdi,
    total = sourceTotal ?? exact + bdiExact;
  const roundedTotal = Math.round(total * 100),
    subtotal = Math.round(
      lines.reduce((a, l) => a + (l.costExact ?? l.baseExact), 0) * 100,
    );
  if (includedBDI && subtotal > 0) bdi = roundedTotal / subtotal - 1;
  let referenceTotal = 0;
  if (mapping.referenceAmount >= 0)
    referenceTotal = Math.round(
      (detectTotal(
        sheet,
        { ...mapping, amount: mapping.referenceAmount },
        "total",
      ) ?? lines.reduce((a, l) => a + l.referenceAmount, 0) * (1 + bdi)) * 100,
    );
  const groups = new Set(lines.map((l) => l.stage));
  const missing = [...groups].filter((g) =>
    lines.some((l) => l.stage === g && !l.plan.length),
  );
  if (plans.size && missing.length)
    warnings.push(
      "Etapas sem distribuição reconhecida no cronograma: " +
        missing.join(", "),
    );
  warnings.push(
    "As datas do cronograma serão ancoradas na data de início escolhida. Não há execução ou recebimento comprovados na planilha.",
  );
  if (mapping.referenceAmount >= 0)
    warnings.push(
      "Duas faixas de preço reconhecidas: referência e ofertado. A seleção atual utiliza as colunas mais à direita; confira os totais antes de confirmar.",
    );
  const name = meta(sheet, "objeto") || book.name.replace(/\.[^.]+$/, "");
  const discount =
    referenceTotal > 0
      ? Math.max(0, (1 - roundedTotal / referenceTotal) * 100)
      : 0;
  return {
    lines,
    warnings: [...new Set(warnings)],
    errors,
    object: name,
    address: meta(sheet, "local"),
    process: meta(sheet, "processo"),
    name,
    bdi,
    discount,
    subtotal,
    bdiAmount: roundedTotal - subtotal,
    total: roundedTotal,
    referenceTotal,
    months: Math.max(1, ...[...plans.values()].map((p) => p.length)),
    skipped,
    mapping,
    sheet: sheet.name,
    header,
  };
}
export function allocateCents(total: number, weights: number[]): number[] {
  if (!Number.isSafeInteger(total) || total < 0)
    throw Error("Total monetário inválido.");
  const base = weights.reduce((a, b) => a + b, 0);
  if (base <= 0) {
    if (!weights.length) return [];
    return weights.map((_, i) => (i === 0 ? total : 0));
  }
  const parts = weights.map((w, i) => {
    const raw = (total * w) / base;
    return { i, n: Math.floor(raw), fraction: raw - Math.floor(raw) };
  });
  let remaining = total - parts.reduce((a, p) => a + p.n, 0);
  [...parts]
    .sort((a, b) => b.fraction - a.fraction || a.i - b.i)
    .forEach((p) => {
      if (remaining > 0) {
        p.n++;
        remaining--;
      }
    });
  return parts.sort((a, b) => a.i - b.i).map((p) => p.n);
}
export const addMonths = (date: string, count: number) => {
  const d = new Date(date + "T12:00:00Z"),
    originalDay = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + count);
  const last = new Date(
    Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
  ).getUTCDate();
  d.setUTCDate(Math.min(originalDay, last));
  return d.toISOString().slice(0, 10);
};
export interface ImportOptions {
  workId?: string;
  name: string;
  client: string;
  start: string;
  months: number;
  originalBase64?: string;
  createWork: boolean;
  confirmContractUpdate?: boolean;
}
export function importBudget(
  state: State,
  book: SourceBook,
  preview: ImportPreview,
  options: ImportOptions,
  user: Row,
): State {
  if (
    !can(user, "budgets.create") ||
    !can(user, "services.create") ||
    (options.createWork && !can(user, "works.create"))
  )
    throw Error("Seu perfil não permite importar este orçamento.");
  if (preview.errors.length)
    throw Error("Corrija os erros de leitura antes de importar.");
  if (
    !options.name.trim() ||
    !options.start ||
    !Number.isFinite(day(options.start)) ||
    options.months < 1 ||
    options.months > 120 ||
    !Number.isInteger(options.months)
  )
    throw Error("Informe nome, início válido e prazo de 1 a 120 meses.");
  const next = structuredClone(state);
  const workId = options.createWork ? uid() : String(options.workId || "");
  const permitted = String(user.workIds || "")
    .split(",")
    .filter(Boolean);
  if (
    (permitted.length || user.role === "Cliente") &&
    !permitted.includes(workId)
  )
    throw Error("Obra fora do acesso do perfil.");
  if (!options.createWork && !next.works.some((w) => w.id === workId))
    throw Error("Selecione a obra de destino.");
  if (
    next.budgets.some(
      (b) =>
        b.fingerprint === book.fingerprint &&
        b.workId === workId &&
        b.sourceSheet === preview.sheet,
    )
  )
    throw Error(
      "Este arquivo e aba já foram importados nesta obra. Nenhum dado foi duplicado.",
    );
  if (
    !options.createWork &&
    preview.lines.some((l) =>
      next.services.some(
        (s) =>
          s.workId === workId &&
          ((s.code && normalize(s.code) === normalize(l.code)) ||
            normalize(s.name) === normalize(l.description)),
      ),
    )
  )
    throw Error(
      "Há serviços com o mesmo código ou descrição nesta obra. Revise o arquivo ou importe em outra obra para não duplicar o contrato.",
    );
  const budgetId = uid(),
    end = addMonths(options.start, options.months),
    allocated = allocateCents(
      preview.total,
      preview.lines.map((l) => l.baseExact),
    ),
    bases = allocateCents(
      preview.subtotal,
      preview.lines.map((l) => l.costExact ?? l.baseExact),
    );
  if (options.createWork)
    next.works.push({
      id: workId,
      name: options.name,
      client: options.client || "Cliente a definir",
      description: preview.object,
      address: preview.address,
      process: preview.process,
      code: "IMP-" + String(next.works.length + 1).padStart(3, "0"),
      amount: preview.total,
      budget: 0,
      budgetDefined: false,
      start: options.start,
      end,
      status: "Planejada",
      owner: user.name,
    });
  else if (options.confirmContractUpdate) {
    const w = next.works.find((w) => w.id === workId)!;
    w.amount = num(w, "amount") + preview.total;
  }
  const imported = preview.lines.map((line, i): Row => {
    const parts = line.plan.length
      ? line.plan
      : Array.from({ length: options.months }, () => 1 / options.months);
    let cumulative = 0;
    const points = parts.map((fraction, index) => {
      cumulative += fraction * 100;
      return `${addMonths(options.start, Math.round((options.months * (index + 1)) / parts.length))}:${Math.min(100, Math.round(cumulative * 1000) / 1000)}`;
    });
    const last = parts.reduce((a, v, i) => (v > 0 ? i : a), 0);
    const first = Math.max(
      0,
      parts.findIndex((v) => v > 0),
    );
    return {
      id: uid(),
      name: line.description,
      workId,
      budgetId,
      code: line.code,
      stage: line.stage,
      unit: line.unit,
      quantity: line.quantity,
      unitPrice: Math.round(Number(line.unitPrice) * 100),
      unitPriceDecimal: line.unitPrice,
      baseAmount: bases[i],
      referenceAmount: Math.round(line.referenceAmount * 100),
      referenceUnitPriceDecimal: line.referenceUnitPrice,
      amount: allocated[i],
      bdiAllocated: allocated[i] - bases[i],
      sourceAmountDecimal: String(line.baseExact),
      sourceRow: line.sourceRow,
      sourceSheet: preview.sheet,
      sourceCells: line.sourceCells,
      notes: line.notes,
      progress: 0,
      start: addMonths(
        options.start,
        Math.round((options.months * first) / parts.length),
      ),
      scheduleSource: line.plan.length
        ? "Cronograma da planilha"
        : "Distribuição uniforme estimada - revisar datas",
      end: addMonths(
        options.start,
        Math.round((options.months * (last + 1)) / parts.length),
      ),
      plan: points
        .filter(
          (p) =>
            p.split(":")[0] >=
              addMonths(
                options.start,
                Math.round((options.months * first) / parts.length),
              ) &&
            p.split(":")[0] <=
              addMonths(
                options.start,
                Math.round((options.months * (last + 1)) / parts.length),
              ),
        )
        .join(";"),
      owner: user.name,
      order: i,
    };
  });
  next.services.push(...imported);
  next.budgets.push({
    id: budgetId,
    name: options.name,
    workId,
    date: today(),
    status: "Em análise",
    sourceFile: book.name,
    sourceSheet: preview.sheet,
    fingerprint: book.fingerprint,
    subtotal: preview.subtotal,
    bdiAmount: preview.bdiAmount,
    bdiPercent: preview.bdi * 100,
    amount: preview.total,
    referenceTotal: preview.referenceTotal,
    discount: preview.discount,
    process: preview.process,
    months: options.months,
    start: options.start,
    sourceSnapshot: JSON.stringify(book),
    originalBase64: options.originalBase64 || "",
    itemCount: imported.length,
    notes:
      "Importado sem criar medições, faturamentos ou recebimentos. Valores dos serviços incluem rateio do BDI, com fechamento exato em centavos.",
  });
  next.history.push({
    id: uid(),
    name: `Importação de orçamento: ${book.name} • ${imported.length} serviços`,
    workId,
    date: today(),
    author: user.name,
  });
  return next;
}

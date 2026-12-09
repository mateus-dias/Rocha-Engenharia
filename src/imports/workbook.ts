import JSZip from "jszip";
import ExcelJS from "exceljs";
export type Primitive = string | number | boolean | null;
export interface SourceCell {
  value: Primitive;
  formula?: string;
  format?: string;
  unresolved?: boolean;
}
export interface SourceSheet {
  name: string;
  rows: SourceCell[][];
  merges: string[];
  role: "Orçamento" | "Referência" | "Memória" | "Cronograma" | "Outros";
  header: number;
  mapping: ColumnMapping;
}
export interface ColumnMapping {
  code: number;
  description: number;
  unit: number;
  quantity: number;
  unitPrice: number;
  amount: number;
  referenceUnitPrice: number;
  referenceAmount: number;
  notes: number;
  stage: number;
}
export interface SourceBook {
  name: string;
  fingerprint: string;
  sheets: SourceSheet[];
  warnings: string[];
  bytes: number;
}
export const normalize = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
export function decimal(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v === null || v === undefined || v === "") return null;
  let s = String(v)
    .replace(/R\$|\s|%/g, "")
    .trim();
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
export const value = (r: SourceCell[], i: number) =>
  i < 0 ? null : (r[i]?.value ?? null);
const blankMapping = (): ColumnMapping => ({
  code: -1,
  description: -1,
  unit: -1,
  quantity: -1,
  unitPrice: -1,
  amount: -1,
  referenceUnitPrice: -1,
  referenceAmount: -1,
  notes: -1,
  stage: -1,
});
const headerType = (v: Primitive) => {
  const x = normalize(v).replace(/r$/, "");
  if (
    [
      "descricao",
      "discriminacao",
      "especificacao",
      "descricaodoservico",
      "descricaodoitem",
      "itemdescricao",
    ].includes(x)
  )
    return "description";
  if (
    [
      "codigo",
      "cod",
      "codigoservico",
      "codigodocomponente",
      "item",
      "servico",
      "referencia",
    ].includes(x)
  )
    return "code";
  if (["un", "und", "unid", "unidade", "unidadedemedida"].includes(x))
    return "unit";
  if (
    [
      "quant",
      "quantidade",
      "qtd",
      "qtde",
      "quantprevista",
      "quantidadeprevista",
    ].includes(x)
  )
    return "quantity";
  if (["etapa", "grupo", "fase"].includes(x)) return "stage";
  if (
    [
      "observacoes",
      "observacao",
      "obs",
      "memoria",
      "memoriadecalculo",
    ].includes(x)
  )
    return "notes";
  if (
    (/unit/.test(x) && /preco|valor|custo|r/.test(x)) ||
    ["runit", "punit", "unitario"].includes(x)
  )
    return "unitPrice";
  if (
    [
      "valorr",
      "valortotal",
      "total",
      "custototal",
      "precototal",
      "valorglobal",
      "rsubtotal",
    ].includes(x)
  )
    return "amount";
  return null;
};
export function identifySheet(
  name: string,
  rows: SourceCell[][],
): Pick<SourceSheet, "role" | "header" | "mapping"> {
  let best = { score: 0, header: -1, mapping: blankMapping() };
  for (let ri = 0; ri < Math.min(50, rows.length); ri++) {
    const mapping = blankMapping(),
      prices: number[] = [],
      amounts: number[] = [];
    rows[ri].forEach((c, i) => {
      const k = headerType(c.value);
      if (k === "unitPrice") prices.push(i);
      else if (k === "amount") amounts.push(i);
      else if (k && mapping[k] < 0) mapping[k] = i;
    });
    mapping.unitPrice = prices.at(-1) ?? -1;
    mapping.amount = amounts.at(-1) ?? -1;
    if (prices.length > 1) mapping.referenceUnitPrice = prices[0];
    if (amounts.length > 1) mapping.referenceAmount = amounts[0];
    const score =
      (mapping.description >= 0 ? 6 : 0) +
      (mapping.quantity >= 0 ? 5 : 0) +
      (mapping.unitPrice >= 0 ? 3 : 0) +
      (mapping.amount >= 0 ? 3 : 0) +
      (mapping.unit >= 0 ? 1 : 0);
    if (score > best.score) best = { score, header: ri, mapping };
  }
  let role: SourceSheet["role"] = "Outros";
  const n = normalize(name);
  if (
    /cronograma|planejamento/.test(n) ||
    rows
      .slice(0, 5)
      .some((r) => r.some((c) => /cronogramafisico/.test(normalize(c.value))))
  )
    role = "Cronograma";
  else if (/memoria/.test(n)) role = "Memória";
  else if (
    best.mapping.description >= 0 &&
    best.mapping.quantity >= 0 &&
    (best.mapping.unitPrice >= 0 || best.mapping.amount >= 0)
  )
    role = "Orçamento";
  else if (best.mapping.description >= 0 && best.mapping.unitPrice >= 0)
    role = "Referência";
  return { role, header: best.header, mapping: best.mapping };
}
function scalar(v: unknown): Primitive {
  if (v === null || v === undefined) return null;
  if (["string", "number", "boolean"].includes(typeof v)) return v as Primitive;
  if (v instanceof Date)
    return `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, "0")}-${String(v.getDate()).padStart(2, "0")}`;
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("error" in o) return null;
    if (o.richText)
      return (o.richText as { text: string }[]).map((t) => t.text).join("");
    if (o.text) return String(o.text);
    if ("result" in o) return scalar(o.result);
  }
  return null;
}
function inspectZip(bytes: ArrayBuffer) {
  const v = new DataView(bytes);
  let end = -1;
  for (
    let p = bytes.byteLength - 22;
    p >= Math.max(0, bytes.byteLength - 65557);
    p--
  )
    if (v.getUint32(p, true) === 0x06054b50) {
      end = p;
      break;
    }
  if (end < 0) throw Error("O arquivo não é um Excel .xlsx válido.");
  const entries = v.getUint16(end + 10, true);
  let at = v.getUint32(end + 16, true),
    expanded = 0;
  if (entries > 5000) throw Error("Este arquivo contém componentes demais.");
  for (let i = 0; i < entries; i++) {
    if (at + 46 > bytes.byteLength || v.getUint32(at, true) !== 0x02014b50)
      throw Error("Estrutura de arquivo inválida.");
    expanded += v.getUint32(at + 24, true);
    if (expanded > 100 * 1024 * 1024)
      throw Error("A planilha descompactada excede 100 MB. Divida o arquivo.");
    at +=
      46 +
      v.getUint16(at + 28, true) +
      v.getUint16(at + 30, true) +
      v.getUint16(at + 32, true);
  }
}
export function parseCSV(text: string): SourceCell[][] {
  const delimiter =
    (text.split(/\r?\n/)[0].match(/;/g) || []).length >=
    (text.split(/\r?\n/)[0].match(/,/g) || []).length
      ? ";"
      : ",";
  const rows: SourceCell[][] = [];
  let row: SourceCell[] = [],
    cell = "",
    quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (c === delimiter && !quoted) {
      row.push({ value: cell });
      cell = "";
    } else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push({ value: cell });
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (quoted) throw Error("CSV com aspas não fechadas.");
  if (cell || row.length) {
    row.push({ value: cell });
    rows.push(row);
  }
  return rows;
}
export async function readWorkbook(
  bytes: ArrayBuffer,
  name: string,
): Promise<SourceBook> {
  if (bytes.byteLength > 20 * 1024 * 1024)
    throw Error("O arquivo deve ter até 20 MB.");
  if (/\.xls$/i.test(name))
    throw Error(
      "Salve o arquivo antigo .xls como .xlsx no Excel antes de importar.",
    );
  if (!/\.(xlsx|xlsm|csv)$/i.test(name))
    throw Error("Selecione um arquivo .xlsx, .xlsm ou .csv.");
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const fingerprint = Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const book: SourceBook = {
    name,
    fingerprint,
    sheets: [],
    warnings: [],
    bytes: bytes.byteLength,
  };
  if (/\.csv$/i.test(name)) {
    const rows = parseCSV(
      new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, ""),
    );
    book.sheets.push({
      name: "Orçamento",
      rows,
      merges: [],
      ...identifySheet("Orçamento", rows),
    });
    return book;
  }
  inspectZip(bytes);
  // Remove empty/zero-only XML rows before ExcelJS allocates a million row objects.
  // Original bytes/fingerprint are unchanged. String cells and all formulas are retained.
  const zip = await JSZip.loadAsync(bytes);
  let trimmed = 0;
  for (const entry of Object.values(zip.files)) {
    if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(entry.name)) continue;
    const xml = await entry.async("string");
    let changed = false;
    const clean = xml.replace(/<row\b[^>]*>[\s\S]*?<\/row>/g, (row) => {
      if (/<f\b|<is\b|\bt=["'](?:s|str|inlineStr)["']/.test(row)) return row;
      const values = [...row.matchAll(/<v(?:\s[^>]*)?>([^<]*)<\/v>/g)].map(
        (m) => m[1],
      );
      if (values.every((v) => v.trim() === "" || Number(v) === 0)) {
        trimmed++;
        changed = true;
        return "";
      }
      return row;
    });
    if (changed) zip.file(entry.name, clean);
  }
  if (trimmed)
    book.warnings.push(
      "Linhas vazias ou preenchidas somente com zeros foram ignoradas; os dados úteis e as fórmulas foram preservados.",
    );
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(
    trimmed ? await zip.generateAsync({ type: "arraybuffer" }) : bytes,
  );
  if (workbook.worksheets.length > 30)
    throw Error("Selecione um arquivo com até 30 abas.");
  let cells = 0;
  for (const sheet of workbook.worksheets) {
    // Excel often retains formatting down to row 1,048,576. Only data defines bounds.
    let lastRow = 0,
      lastCol = 0;
    sheet.eachRow((row, ri) =>
      row.eachCell((cell, ci) => {
        if (cell.isMerged && cell.master.address !== cell.address) return;
        const v = scalar(cell.value);
        if (
          (v !== null && v !== 0 && String(v).trim() !== "") ||
          cell.formula
        ) {
          lastRow = Math.max(lastRow, ri);
          lastCol = Math.max(lastCol, ci);
        }
      }),
    );
    if (lastRow > 20000 || lastCol > 150)
      throw Error(
        `A aba ${sheet.name} contém dados além de 20 mil linhas ou 150 colunas.`,
      );
    const rows: SourceCell[][] = [];
    for (let ri = 1; ri <= lastRow; ri++) {
      const row = sheet.getRow(ri),
        items: SourceCell[] = [];
      for (let ci = 1; ci <= lastCol; ci++) {
        const cell = row.getCell(ci);
        if (cell.isMerged && cell.master.address !== cell.address) {
          items.push({ value: null });
          continue;
        }
        const v = cell.value;
        const formula =
          v && typeof v === "object" && ("formula" in v || "sharedFormula" in v)
            ? cell.formula
            : undefined;
        items.push({
          value: scalar(v),
          ...(formula
            ? {
                formula,
                unresolved:
                  !("result" in (v as object)) ||
                  (v as { result?: unknown }).result === undefined,
              }
            : {}),
          ...(cell.numFmt ? { format: cell.numFmt } : {}),
        });
        cells++;
      }
      rows.push(items);
    }
    if (cells > 500000)
      throw Error("O arquivo excede 500 mil células. Divida a planilha.");
    book.sheets.push({
      name: sheet.name,
      rows,
      merges: sheet.model.merges || [],
      ...identifySheet(sheet.name, rows),
    });
  }
  if (!book.sheets.length) throw Error("Nenhuma aba encontrada.");
  if (book.sheets.some((s) => s.rows.some((r) => r.some((c) => c.unresolved))))
    book.warnings.push(
      "Há fórmulas sem resultado salvo. Dados críticos não resolvidos serão sinalizados. Abra e salve no Excel se necessário.",
    );
  return book;
}

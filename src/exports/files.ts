import { type ReportDocument, formatted } from "./model";
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function csvText(report: ReportDocument) {
  const esc = (v: unknown) => {
    let text = String(v ?? "");
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const rows: (string | number)[][] = [
    ["Rocha Engenharia"],
    [report.title],
    [report.subtitle],
    ["Período", report.period],
    ["Emissão", report.issued],
    [],
    report.columns.map((c) => c.label),
    ...report.rows.map((r) =>
      report.columns.map((c) => formatted(r[c.key], c)),
    ),
    [],
    ...report.summaries.map((s) => [s.label, s.value]),
    ...report.notes.map((n) => ["Observação", n]),
  ];
  return "\uFEFF" + rows.map((r) => r.map(esc).join(";")).join("\r\n");
}
export async function logoData() {
  const response = await fetch("/logo.png");
  if (!response.ok)
    throw Error(
      "Não foi possível carregar o logotipo. Atualize o sistema antes de exportar.",
    );
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return {
    bytes,
    base64: btoa(binary),
    data: "data:image/png;base64," + btoa(binary),
  };
}
export async function exportReport(
  report: ReportDocument,
  format: "pdf" | "docx" | "xlsx" | "csv",
) {
  const name =
    "rocha-" +
    report.title
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
  let blob: Blob;
  if (format === "csv")
    blob = new Blob([csvText(report)], { type: "text/csv;charset=utf-8" });
  else {
    const logo = await logoData();
    if (format === "pdf") {
      const { pdfFile } = await import("./pdf");
      blob = await pdfFile(report, logo.data);
    } else if (format === "docx") {
      const { docxFile } = await import("./word");
      blob = await docxFile(report, logo.bytes);
    } else {
      const { xlsxFile } = await import("./excel");
      blob = await xlsxFile(report, logo.base64);
    }
  }
  saveBlob(blob, name + "." + format);
}

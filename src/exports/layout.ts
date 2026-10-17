import { jsPDF } from "jspdf";
import { type ReportDocument, formatted } from "./model";
export interface LayoutRow {
  cells: string[][];
  height: number;
  kind: "data" | "summary" | "note";
  values: (string | number)[];
  index: number;
}
export interface LayoutPhoto {
  data: string;
  caption: string;
  width: number;
  height: number;
}
export interface LayoutPage {
  rows: LayoutRow[];
  photos: LayoutPhoto[];
}
export interface ReportLayout {
  width: number;
  height: number;
  usable: number;
  widths: number[];
  header: string[][];
  headerHeight: number;
  pages: LayoutPage[];
  font: number;
  line: number;
}
export function layoutReport(report: ReportDocument): ReportLayout {
  const pdf = new jsPDF({
      orientation: report.orientation,
      format: "a4",
      unit: "mm",
    }),
    width = pdf.internal.pageSize.getWidth(),
    height = pdf.internal.pageSize.getHeight(),
    usable = width - 24,
    weight = report.columns.reduce((a, c) => a + c.width, 0),
    widths = report.columns.map((c) => (usable * c.width) / weight),
    font = 9,
    line = 3.7;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(font);
  const wrap = (s: string, w: number) =>
    String(s)
      .split("\n")
      .flatMap(
        (p) => pdf.splitTextToSize(p || " ", Math.max(8, w - 4)) as string[],
      );
  const header = report.columns.map((c, i) => wrap(c.label, widths[i])),
    headerHeight = Math.max(
      8,
      Math.max(...header.map((r) => r.length)) * line + 3,
    );
  const pages: LayoutPage[] = [{ rows: [], photos: [] }];
  const capacity = height - 43 - 18 - headerHeight;
  let used = 0;
  const push = (row: LayoutRow) => {
    if (used + row.height > capacity && pages.at(-1)!.rows.length) {
      pages.push({ rows: [], photos: [] });
      used = 0;
    }
    pages.at(-1)!.rows.push(row);
    used += row.height;
  };
  for (let index = 0; index < report.rows.length; index++) {
    const data = report.rows[index],
      values = report.columns.map((c) => data[c.key] ?? ""),
      cells = report.columns.map((c, i) =>
        wrap(formatted(data[c.key], c), widths[i]),
      );
    const maxLines = Math.max(1, ...cells.map((c) => c.length)),
      maxPerRow = Math.max(1, Math.floor((capacity - 4) / line));
    for (let start = 0; start < maxLines; start += maxPerRow) {
      const part = cells.map((c) => c.slice(start, start + maxPerRow));
      push({
        cells: part,
        height: Math.max(
          7.5,
          Math.min(maxLines - start, maxPerRow) * line + 3.2,
        ),
        kind: "data",
        values,
        index,
      });
    }
  }
  for (const s of report.summaries) {
    const left = wrap(s.label, usable - widths.at(-1)!);
    const right = wrap(s.value, widths.at(-1)!);
    push({
      cells: [left, right],
      height: Math.max(8, Math.max(left.length, right.length) * line + 3.2),
      kind: "summary",
      values: [s.label, s.value],
      index: -1,
    });
  }
  for (const note of report.notes) {
    const cells = wrap(note, usable);
    const maxLines = Math.max(1, Math.floor((capacity - 4) / line));
    for (let i = 0; i < cells.length; i += maxLines)
      push({
        cells: [cells.slice(i, i + maxLines)],
        height: Math.min(cells.length - i, maxLines) * line + 4,
        kind: "note",
        values: [note],
        index: -1,
      });
  }
  for (const p of report.images) {
    const factor = Math.min(
      (usable - 4) / Math.max(1, p.width),
      82 / Math.max(1, p.height),
    );
    const image = { ...p, width: p.width * factor, height: p.height * factor };
    const h = image.height + 10;
    if (used + h > capacity) {
      pages.push({ rows: [], photos: [] });
      used = 0;
    }
    pages.at(-1)!.photos.push(image);
    used += h;
  }
  return {
    width,
    height,
    usable,
    widths,
    header,
    headerHeight,
    pages,
    font,
    line,
  };
}

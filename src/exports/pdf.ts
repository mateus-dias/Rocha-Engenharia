import { jsPDF } from "jspdf";
import { type ReportDocument } from "./model";
import { layoutReport } from "./layout";
export async function pdfFile(
  report: ReportDocument,
  logo: string,
): Promise<Blob> {
  const layout = layoutReport(report),
    doc = new jsPDF({
      format: "a4",
      unit: "mm",
      orientation: report.orientation,
      compress: true,
    });
  doc.setProperties({
    title: report.title,
    author: "Rocha Engenharia",
    subject: report.subtitle,
    creator: "Rocha Obras",
  });
  for (let pageIndex = 0; pageIndex < layout.pages.length; pageIndex++) {
    if (pageIndex) doc.addPage("a4", report.orientation);
    const page = layout.pages[pageIndex];
    doc.addImage(logo, "PNG", 12, 12, 34, 16.5);
    doc.setTextColor(23, 25, 31);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(report.title, 52, 16, { maxWidth: layout.width - 65 });
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.2);
    const subtitle = doc.splitTextToSize(
      report.subtitle,
      layout.width - 65,
    ) as string[];
    doc.text(subtitle.slice(0, 3), 52, 23);
    doc.setFontSize(7.5);
    doc.setTextColor(90);
    doc.text(`Período: ${report.period}  •  Emissão: ${report.issued}`, 12, 37);
    let y = 43;
    const draw = (
      cells: string[][],
      widths: number[],
      height: number,
      kind: string,
      index = -1,
    ) => {
      let x = 12;
      doc.setLineWidth(0.15);
      doc.setDrawColor(217);
      for (let ci = 0; ci < widths.length; ci++) {
        doc.setFillColor(
          kind === "header"
            ? 48
            : kind === "summary"
              ? 242
              : kind === "note"
                ? 255
                : index % 2
                  ? 248
                  : 255,
          kind === "header"
            ? 52
            : kind === "summary"
              ? 244
              : kind === "note"
                ? 255
                : index % 2
                  ? 249
                  : 255,
          kind === "header"
            ? 59
            : kind === "summary"
              ? 246
              : kind === "note"
                ? 255
                : index % 2
                  ? 251
                  : 255,
        );
        doc.rect(x, y, widths[ci], height, "FD");
        doc.setFont(
          "helvetica",
          kind === "header" || kind === "summary" ? "bold" : "normal",
        );
        doc.setFontSize(kind === "note" ? 8 : layout.font);
        doc.setTextColor(kind === "header" ? 255 : kind === "note" ? 95 : 33);
        const align =
          kind === "summary" && ci === widths.length - 1
            ? "right"
            : kind === "data"
              ? report.columns[ci].align || "left"
              : "left";
        const tx =
          align === "right"
            ? x + widths[ci] - 2
            : align === "center"
              ? x + widths[ci] / 2
              : x + 2;
        doc.text(cells[ci]?.length ? cells[ci] : [""], tx, y + 4, {
          align,
          lineHeightFactor:
            (layout.line * 72) / 25.4 / (kind === "note" ? 8 : layout.font),
        });
        x += widths[ci];
      }
      y += height;
    };
    if (page.rows.length)
      draw(layout.header, layout.widths, layout.headerHeight, "header");
    for (const row of page.rows) {
      const widths =
        row.kind === "summary"
          ? [layout.usable - layout.widths.at(-1)!, layout.widths.at(-1)!]
          : row.kind === "note"
            ? [layout.usable]
            : layout.widths;
      draw(row.cells, widths, row.height, row.kind, row.index);
    }
    for (const photo of page.photos) {
      doc.addImage(
        photo.data,
        photo.data.startsWith("data:image/png") ? "PNG" : "JPEG",
        12,
        y + 2,
        photo.width,
        photo.height,
      );
      doc.setFontSize(8);
      doc.setTextColor(80);
      doc.text(photo.caption, 12, y + photo.height + 6, {
        maxWidth: layout.usable,
      });
      y += photo.height + 10;
    }
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(110);
    doc.text(
      "Rocha Engenharia • Documento gerado no sistema",
      12,
      layout.height - 9,
    );
    doc.text(
      `Página ${pageIndex + 1} de ${layout.pages.length}`,
      layout.width - 12,
      layout.height - 9,
      { align: "right" },
    );
  }
  return doc.output("blob");
}

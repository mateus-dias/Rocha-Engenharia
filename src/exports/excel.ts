import ExcelJS from "exceljs";
import { type ReportDocument, formatted } from "./model";
import { layoutReport } from "./layout";
export async function xlsxFile(
  report: ReportDocument,
  logo: string,
): Promise<Blob> {
  const layout = layoutReport(report),
    wb = new ExcelJS.Workbook();
  wb.creator = "Rocha Engenharia";
  wb.title = report.title;
  const ws = wb.addWorksheet("Relatório", {
    views: [{ showGridLines: false }],
    pageSetup: {
      paperSize: 9,
      orientation: report.orientation,
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: false,
      verticalCentered: false,
      margins: {
        left: 12 / 25.4,
        right: 12 / 25.4,
        top: 12 / 25.4,
        bottom: 12 / 25.4,
        header: 0,
        footer: 5 / 25.4,
      },
    },
    headerFooter: { oddFooter: "&L Rocha Engenharia &R Página &P de &N" },
  });
  ws.columns = layout.widths.map((w) => ({
    width: Math.max(3, (w * 96) / 25.4 / 7 - 0.7),
  }));
  const logoId = wb.addImage({ base64: logo, extension: "png" }),
    columns = report.columns.length;
  let rowNumber = 1;
  for (let pi = 0; pi < layout.pages.length; pi++) {
    const page = layout.pages[pi],
      top = rowNumber;
    const first = ws.getRow(rowNumber++);
    first.height = 29;
    ws.mergeCells(top, 1, top, columns);
    ws.getCell(top, 1).value = "";
    ws.addImage(logoId, {
      tl: { col: 0, row: top - 1 },
      ext: { width: 90, height: 43 },
    });
    const titleRow = ws.getRow(rowNumber++);
    ws.mergeCells(titleRow.number, 1, titleRow.number, columns);
    titleRow.getCell(1).value = report.title;
    titleRow.getCell(1).font = { name: "Arial", size: 14, bold: true };
    titleRow.height = 21;
    const subtitle = ws.getRow(rowNumber++);
    ws.mergeCells(subtitle.number, 1, subtitle.number, columns);
    subtitle.getCell(1).value = report.subtitle;
    subtitle.getCell(1).font = { name: "Arial", size: 8.5 };
    subtitle.getCell(1).alignment = { wrapText: true, vertical: "middle" };
    subtitle.height = 22;
    const meta = ws.getRow(rowNumber++);
    ws.mergeCells(meta.number, 1, meta.number, columns);
    meta.getCell(1).value =
      `Período: ${report.period} • Emissão: ${report.issued}`;
    meta.getCell(1).font = { name: "Arial", size: 8 };
    meta.height = 16;
    if (page.rows.length) {
      const header = ws.getRow(rowNumber++);
      header.height = (layout.headerHeight * 72) / 25.4;
      layout.header.forEach((lines, i) => {
        const cell = header.getCell(i + 1);
        cell.value = lines.join("\n");
        cell.font = {
          name: "Arial",
          size: 9,
          bold: true,
          color: { argb: "FFFFFFFF" },
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF30343B" },
        };
        cell.alignment = { wrapText: true, vertical: "middle" };
        cell.border = {
          top: { style: "thin", color: { argb: "FFD9D9D9" } },
          bottom: { style: "thin", color: { argb: "FFD9D9D9" } },
          left: { style: "thin", color: { argb: "FFD9D9D9" } },
          right: { style: "thin", color: { argb: "FFD9D9D9" } },
        };
      });
    }
    for (const r of page.rows) {
      const row = ws.getRow(rowNumber++);
      row.height = (r.height * 72) / 25.4;
      if (r.kind === "summary" && columns > 2)
        ws.mergeCells(row.number, 1, row.number, columns - 1);
      if (r.kind === "note") ws.mergeCells(row.number, 1, row.number, columns);
      r.cells.forEach((lines, i) => {
        const ci = r.kind === "summary" && i === 1 ? columns : i + 1,
          cell = row.getCell(ci);
        const col = report.columns[i];
        const original = r.values[i];
        cell.value = lines.join("\n");
        cell.font = {
          name: "Arial",
          size: r.kind === "note" ? 8 : 9,
          bold: r.kind === "summary",
        };
        cell.alignment = {
          wrapText: true,
          vertical: "middle",
          horizontal:
            r.kind === "summary" && i === 1
              ? "right"
              : r.kind === "data"
                ? col.align || "left"
                : "left",
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: {
            argb:
              r.kind === "summary"
                ? "FFF0F2F5"
                : r.index % 2 === 1
                  ? "FFF8F9FB"
                  : "FFFFFFFF",
          },
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FFD9D9D9" } },
          bottom: { style: "thin", color: { argb: "FFD9D9D9" } },
          left: { style: "thin", color: { argb: "FFD9D9D9" } },
          right: { style: "thin", color: { argb: "FFD9D9D9" } },
        };
      });
    }
    for (const photo of page.photos) {
      const image = wb.addImage({
        base64: photo.data.split(",")[1],
        extension: photo.data.startsWith("data:image/png") ? "png" : "jpeg",
      });
      ws.addImage(image, {
        tl: { col: 0, row: rowNumber - 1 },
        ext: {
          width: (photo.width * 96) / 25.4,
          height: (photo.height * 96) / 25.4,
        },
      });
      ws.getRow(rowNumber++).height = ((photo.height + 2) * 72) / 25.4;
      const caption = ws.getRow(rowNumber++);
      ws.mergeCells(caption.number, 1, caption.number, columns);
      caption.getCell(1).value = photo.caption;
      caption.getCell(1).font = { name: "Arial", size: 8 };
      caption.height = 16;
    }
    if (pi < layout.pages.length - 1) ws.getRow(rowNumber - 1).addPageBreak();
  }
  ws.pageSetup.printArea = `A1:${ws.getColumn(columns).letter}${rowNumber - 1}`;
  ws.views = [{ state: "frozen", ySplit: 5, showGridLines: false }];
  const data = wb.addWorksheet("Dados", { state: "hidden" });
  data.addRow(report.columns.map((c) => c.label));
  for (const record of report.rows)
    data.addRow(
      report.columns.map((c) =>
        typeof record[c.key] === "number" && c.format === "money"
          ? Number(record[c.key]) / 100
          : (record[c.key] ?? ""),
      ),
    );
  data.getRow(1).font = { bold: true };
  data.autoFilter = {
    from: { row: 1, column: 1 },
    to: {
      row: Math.max(1, report.rows.length + 1),
      column: report.columns.length,
    },
  };
  report.columns.forEach((c, i) => {
    data.getColumn(i + 1).width = c.format ? 22 : 48;
    if (c.format === "money") data.getColumn(i + 1).numFmt = '"R$" #,##0.00';
  });
  const buffer = await wb.xlsx.writeBuffer();
  return new Blob([buffer as BlobPart], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}

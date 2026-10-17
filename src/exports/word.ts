import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  WidthType,
  HeightRule,
  AlignmentType,
  VerticalAlign,
  ImageRun,
  PageOrientation,
  BorderStyle,
  Header,
  Footer,
  PageNumber,
  LineRuleType,
  TableLayoutType,
} from "docx";
import { type ReportDocument } from "./model";
import { layoutReport } from "./layout";
const tw = (mm: number) => Math.round((mm * 1440) / 25.4),
  points = (mm: number) => (mm * 72) / 25.4;
export async function docxFile(
  report: ReportDocument,
  logo: Uint8Array,
): Promise<Blob> {
  const layout = layoutReport(report);
  const text = (
    lines: string[],
    bold = false,
    size = 18,
    align: string = "left",
  ) =>
    new Paragraph({
      alignment:
        align === "right"
          ? AlignmentType.RIGHT
          : align === "center"
            ? AlignmentType.CENTER
            : AlignmentType.LEFT,
      spacing: { before: 0, after: 0, line: 210, lineRule: LineRuleType.EXACT },
      children: lines.flatMap((line, i) => [
        ...(i ? [new TextRun({ break: 1 })] : []),
        new TextRun({ text: line, font: "Arial", size, bold, color: "000000" }),
      ]),
    });
  const borders = Object.fromEntries(
    [
      "top",
      "bottom",
      "left",
      "right",
      "insideHorizontal",
      "insideVertical",
    ].map((k) => [k, { style: BorderStyle.SINGLE, size: 4, color: "D9D9D9" }]),
  );
  const rowsFor = (
    cells: string[][],
    widths: number[],
    height: number,
    kind: string,
    index = -1,
  ) =>
    new TableRow({
      height: {
        value: Math.max(tw(4), tw(height) - 160),
        rule: HeightRule.ATLEAST,
      },
      cantSplit: true,
      tableHeader: kind === "header",
      children: cells.map(
        (lines, i) =>
          new TableCell({
            width: { size: tw(widths[i]), type: WidthType.DXA },
            verticalAlign: VerticalAlign.CENTER,
            margins: { top: 75, bottom: 75, left: tw(2), right: tw(2) },
            shading: {
              fill:
                kind === "header"
                  ? "E9EBEF"
                  : kind === "summary"
                    ? "F0F2F5"
                    : index % 2 === 1
                      ? "F8F9FB"
                      : "FFFFFF",
            },
            columnSpan:
              kind === "note"
                ? report.columns.length
                : kind === "summary" && i === 0
                  ? report.columns.length - 1
                  : 1,
            children: [
              text(
                lines,
                kind === "header" || kind === "summary",
                kind === "note" ? 16 : 18,
                kind === "summary" && i === 1
                  ? "right"
                  : kind === "data"
                    ? report.columns[i].align
                    : "left",
              ),
            ],
          }),
      ),
    });
  const header = new Header({
    children: [
      new Table({
        width: { size: tw(layout.usable), type: WidthType.DXA },
        columnWidths: [tw(40), tw(layout.usable - 40)],
        borders: Object.fromEntries(
          [
            "top",
            "bottom",
            "left",
            "right",
            "insideHorizontal",
            "insideVertical",
          ].map((k) => [k, { style: BorderStyle.NIL }]),
        ),
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: tw(40), type: WidthType.DXA },
                margins: { top: 0, bottom: 0, left: 0, right: 0 },
                children: [
                  new Paragraph({
                    spacing: { before: 0, after: 0 },
                    children: [
                      new ImageRun({
                        type: "png",
                        data: logo,
                        transformation: { width: 128, height: 62 },
                        altText: {
                          title: "Rocha Engenharia",
                          description: "Logotipo da Rocha Engenharia",
                          name: "Logotipo",
                        },
                      }),
                    ],
                  }),
                ],
              }),
              new TableCell({
                width: { size: tw(layout.usable - 40), type: WidthType.DXA },
                margins: { top: 0, bottom: 0, left: 0, right: 0 },
                children: [
                  new Paragraph({
                    style: "Title",
                    spacing: { before: 0, after: 40 },
                    children: [
                      new TextRun({
                        text: report.title,
                        bold: true,
                        font: "Arial",
                        size: 28,
                        color: "000000",
                      }),
                    ],
                  }),
                  text([report.subtitle], false, 16),
                  text(
                    [`Período: ${report.period} • Emissão: ${report.issued}`],
                    false,
                    15,
                  ),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
  const footer = new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.RIGHT,
        children: [
          new TextRun({
            text: "Rocha Engenharia • Página ",
            font: "Arial",
            size: 14,
          }),
          new TextRun({ children: [PageNumber.CURRENT], size: 14 }),
          new TextRun({ text: " de ", size: 14 }),
          new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 14 }),
        ],
      }),
    ],
  });
  const children: (Paragraph | Table)[] = [];
  for (let pi = 0; pi < layout.pages.length; pi++) {
    if (pi)
      children.push(
        new Paragraph({
          pageBreakBefore: true,
          spacing: {
            before: 0,
            after: 0,
            line: 1,
            lineRule: LineRuleType.EXACT,
          },
          children: [],
        }),
      );
    const page = layout.pages[pi];
    if (page.rows.length) {
      const rows = [
        rowsFor(layout.header, layout.widths, layout.headerHeight, "header"),
      ];
      for (const row of page.rows) {
        const widths =
          row.kind === "summary"
            ? [layout.usable - layout.widths.at(-1)!, layout.widths.at(-1)!]
            : row.kind === "note"
              ? [layout.usable]
              : layout.widths;
        rows.push(rowsFor(row.cells, widths, row.height, row.kind, row.index));
      }
      children.push(
        new Table({
          width: { size: tw(layout.usable), type: WidthType.DXA },
          columnWidths: layout.widths.map(tw),
          layout: TableLayoutType.FIXED,
          borders,
          rows,
        }),
      );
    }
    for (const photo of page.photos) {
      const data = Uint8Array.from(atob(photo.data.split(",")[1]), (c) =>
        c.charCodeAt(0),
      );
      children.push(
        new Paragraph({
          spacing: { before: tw(1), after: 0 },
          children: [
            new ImageRun({
              type: photo.data.startsWith("data:image/png") ? "png" : "jpg",
              data,
              transformation: {
                width: (photo.width * 96) / 25.4,
                height: (photo.height * 96) / 25.4,
              },
            }),
          ],
        }),
        text([photo.caption], false, 16),
      );
    }
  }
  const doc = new Document({
    creator: "Rocha Engenharia",
    title: report.title,
    description: report.subtitle,
    styles: {
      default: {
        document: {
          run: { font: "Arial", size: 18, color: "000000" },
          paragraph: { spacing: { before: 0, after: 0 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: tw(Math.min(layout.width, layout.height)),
              height: tw(Math.max(layout.width, layout.height)),
              orientation:
                report.orientation === "landscape"
                  ? PageOrientation.LANDSCAPE
                  : PageOrientation.PORTRAIT,
            },
            margin: {
              top: tw(43),
              bottom: tw(17),
              left: tw(12),
              right: tw(12),
              header: tw(11),
              footer: tw(7),
            },
          },
        },
        headers: { default: header },
        footers: { default: footer },
        children,
      },
    ],
  });
  return Packer.toBlob(doc);
}

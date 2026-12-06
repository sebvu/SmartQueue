import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import type { Report } from "./reportService";

// Turns a report into a PDF (landscape US Letter) so it can be printed or shared.
// Same data as the CSV export: the report's columns and rows.

const PAGE_WIDTH = 792;
const PAGE_HEIGHT = 612;
const MARGIN = 40;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const TEXT_SIZES = [9, 8, 7]; // the largest size whose table fits the page is used
const CELL_PADDING = 5;
const MIN_COLUMN_WIDTH = 40;
const MAX_COLUMN_WIDTH = 260;
const FOOTER_Y = 22;

const INK = rgb(0.1, 0.11, 0.15);
const MUTED = rgb(0.4, 0.42, 0.5);
const HEADER_FILL = rgb(0.9, 0.92, 0.96);
const STRIPE_FILL = rgb(0.965, 0.97, 0.985);
const LINE = rgb(0.8, 0.82, 0.88);

// The built-in PDF fonts only draw Latin-1 characters, so anything else becomes "?".
// Common punctuation is swapped for a plain look-alike first.
export function pdfSafe(value: string): string {
  return value
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/gu, "?");
}

// "2026-09-28T14:15:00.000Z" -> "2026-09-28 14:15"; everything else is shown as is.
export function pdfCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) return pdfSafe(text.slice(0, 16).replace("T", " "));
  return pdfSafe(text);
}

function fit(text: string, width: number, font: PDFFont, size: number): string {
  if (font.widthOfTextAtSize(text, size) <= width) return text;
  let cut = text;
  while (cut.length > 1 && font.widthOfTextAtSize(`${cut}...`, size) > width) cut = cut.slice(0, -1);
  return `${cut}...`;
}

function wrap(text: string, width: number, font: PDFFont, size: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && font.widthOfTextAtSize(next, size) > width) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function filterLine(report: Report): string {
  const organization = report.filters.orgId
    ? (report.organizations.find((o) => o.orgId === report.filters.orgId)?.name ?? report.filters.orgId)
    : null;
  const queue = report.filters.queueId
    ? (report.queues.find((q) => q.queueId === report.filters.queueId)?.name ?? report.filters.queueId)
    : (organization ?? "All queues");
  const from = report.filters.from ?? "any date";
  const to = report.filters.to ?? "any date";
  const organizationPart = organization ? `Organization: ${organization}   ` : "";
  return pdfSafe(`${organizationPart}Queue: ${queue}   Joined from: ${from}   Joined to: ${to}`);
}

export async function reportToPdf(report: Report): Promise<{ filename: string; bytes: Uint8Array }> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  doc.setTitle(pdfSafe(`QueueSmart - ${report.title}`));
  doc.setCreator("QueueSmart");
  doc.setProducer("QueueSmart");
  doc.setCreationDate(new Date(report.generatedAt));

  // Column widths: as wide as the longest text in the column. If the table is too wide for the page,
  // try a smaller text size, and only then cut the longest columns down to a shared limit.
  const headers = report.columns.map((c) => pdfSafe(c.label));
  const cells = report.rows.map((row) => report.columns.map((c) => pdfCell(row[c.key])));
  const naturalWidths = (size: number, wrapHeaders: boolean) =>
    report.columns.map((_, i) => {
      let widest = wrapHeaders
        ? Math.max(...headers[i].split(" ").map((word) => bold.widthOfTextAtSize(word, size)))
        : bold.widthOfTextAtSize(headers[i], size);
      for (const row of cells) widest = Math.max(widest, regular.widthOfTextAtSize(row[i], size));
      return Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, widest + CELL_PADDING * 2));
    });
  const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
  let bodySize = TEXT_SIZES[TEXT_SIZES.length - 1];
  let widths = naturalWidths(bodySize, true);
  for (const size of TEXT_SIZES) {
    const candidate = naturalWidths(size, false);
    if (sum(candidate) <= CONTENT_WIDTH) {
      bodySize = size;
      widths = candidate;
      break;
    }
  }
  if (sum(widths) > CONTENT_WIDTH) {
    let low = 0;
    let high = MAX_COLUMN_WIDTH;
    for (let step = 0; step < 30; step += 1) {
      const mid = (low + high) / 2;
      if (sum(widths.map((w) => Math.min(w, mid))) > CONTENT_WIDTH) high = mid;
      else low = mid;
    }
    widths = widths.map((w) => Math.min(w, low));
  }
  const tableWidth = sum(widths);
  const rowHeight = bodySize + 9;
  // Headers wrap onto up to three lines when the column is narrow.
  const headerLines = headers.map((text, i) => {
    const lines = wrap(text, widths[i] - CELL_PADDING * 2, bold, bodySize);
    const kept = lines.slice(0, 3);
    if (lines.length > 3) kept[2] = fit(lines.slice(2).join(" "), widths[i] - CELL_PADDING * 2, bold, bodySize);
    return kept.map((line) => fit(line, widths[i] - CELL_PADDING * 2, bold, bodySize));
  });
  const headerHeight = Math.max(...headerLines.map((l) => l.length), 1) * (bodySize + 2) + 7;

  let page: PDFPage = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - MARGIN;

  page.drawText(pdfSafe(report.title), { x: MARGIN, y: y - 16, size: 18, font: bold, color: INK });
  y -= 34;
  for (const line of wrap(pdfSafe(report.description), CONTENT_WIDTH, regular, 10)) {
    page.drawText(line, { x: MARGIN, y: y - 10, size: 10, font: regular, color: MUTED });
    y -= 14;
  }
  page.drawText(filterLine(report), { x: MARGIN, y: y - 10, size: 9, font: regular, color: MUTED });
  y -= 14;
  page.drawText(pdfSafe(`Generated ${report.generatedAt.slice(0, 16).replace("T", " ")} UTC   Rows: ${report.rows.length}`), {
    x: MARGIN,
    y: y - 10,
    size: 9,
    font: regular,
    color: MUTED,
  });
  y -= 26;

  function drawHeader() {
    page.drawRectangle({ x: MARGIN, y: y - headerHeight, width: tableWidth, height: headerHeight, color: HEADER_FILL });
    let x = MARGIN;
    headerLines.forEach((lines, i) => {
      lines.forEach((line, k) => {
        page.drawText(line, {
          x: x + CELL_PADDING,
          y: y - 4 - bodySize - k * (bodySize + 2) + 1,
          size: bodySize,
          font: bold,
          color: INK,
        });
      });
      x += widths[i];
    });
    y -= headerHeight;
  }

  if (report.rows.length === 0) {
    page.drawText("No data matches these filters.", { x: MARGIN, y: y - 10, size: 11, font: regular, color: INK });
  } else {
    drawHeader();
    cells.forEach((row, rowIndex) => {
      if (y - rowHeight < MARGIN + 16) {
        page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
        y = PAGE_HEIGHT - MARGIN;
        drawHeader();
      }
      if (rowIndex % 2 === 1) {
        page.drawRectangle({ x: MARGIN, y: y - rowHeight, width: tableWidth, height: rowHeight, color: STRIPE_FILL });
      }
      let x = MARGIN;
      row.forEach((text, i) => {
        page.drawText(fit(text, widths[i] - CELL_PADDING * 2, regular, bodySize), {
          x: x + CELL_PADDING,
          y: y - (rowHeight + bodySize) / 2 + 1.5,
          size: bodySize,
          font: regular,
          color: INK,
        });
        x += widths[i];
      });
      page.drawLine({
        start: { x: MARGIN, y: y - rowHeight },
        end: { x: MARGIN + tableWidth, y: y - rowHeight },
        thickness: 0.4,
        color: LINE,
      });
      y -= rowHeight;
    });
  }

  // Footer on every page, once the page count is known.
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawText(`QueueSmart ${pdfSafe(report.title)}`, { x: MARGIN, y: FOOTER_Y, size: 8, font: regular, color: MUTED });
    const label = `Page ${i + 1} of ${pages.length}`;
    p.drawText(label, {
      x: PAGE_WIDTH - MARGIN - regular.widthOfTextAtSize(label, 8),
      y: FOOTER_Y,
      size: 8,
      font: regular,
      color: MUTED,
    });
  });

  return {
    filename: `queuesmart-${report.type}-${report.generatedAt.slice(0, 10)}.pdf`,
    bytes: await doc.save(),
  };
}

// Turns report rows into CSV text that Excel and Google Sheets open correctly.

export type CsvColumn = { key: string; label: string };
export type CsvCell = string | number | null | undefined;

// Quotes a value when it needs it (comma, quote, or line break inside).
// Text that starts with = + - @ (or a tab or return) is prefixed with an apostrophe, because
// spreadsheets treat it as a formula. A user could put that in their name, so we defuse it.
// Real numbers are written as they are, so negative numbers stay numbers.
export function csvCell(value: CsvCell): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return String(value);
  let text = value;
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Header row of labels, then one line per row, in the order of `columns`.
// Starts with a byte order mark so Excel reads names with accents correctly. Lines end with CRLF.
export function toCsv(columns: CsvColumn[], rows: Record<string, CsvCell>[]): string {
  const lines = [columns.map((c) => csvCell(c.label)).join(",")];
  for (const row of rows) lines.push(columns.map((c) => csvCell(row[c.key])).join(","));
  return "﻿" + lines.join("\r\n") + "\r\n";
}

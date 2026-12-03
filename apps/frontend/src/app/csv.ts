export type CsvCell = string | number | null | undefined;

// Spreadsheet apps run text starting with = + - @ as a formula. Host and trigger names come
// from Zabbix and can be edited by others, so neutralise them with a leading apostrophe.
// Numbers are written as-is: a negative number is a number, not a formula.
const csvCell = (value: CsvCell): string => {
  if (value === null || value === undefined) {
    return "";
  }
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

export const toCsv = (header: string[], rows: CsvCell[][]): string =>
  [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");

// The BOM makes Excel read the file as UTF-8, so non-English host names stay intact.
export const downloadCsv = (filename: string, header: string[], rows: CsvCell[][]) => {
  const blob = new Blob([`﻿${toCsv(header, rows)}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};

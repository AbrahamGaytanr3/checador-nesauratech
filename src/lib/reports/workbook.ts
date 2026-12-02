import "server-only";

import ExcelJS from "exceljs";
import type { ReportTable } from "./tables";

export type WorkbookMeta = {
  company: string;
  filtersLine: string;
  generatedAt: string;
  truncated: boolean;
};

/** Libro de Excel con una hoja por reporte: título, filtros, fecha de generación y tabla con encabezado fijo. */
export async function buildWorkbook(tables: ReportTable[], meta: WorkbookMeta): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Checador de Entrada Digital · NesAura Tech";
  wb.created = new Date();

  for (const t of tables) {
    const ws = wb.addWorksheet(t.name.slice(0, 31), { views: [{ state: "frozen", ySplit: 6 }] });
    ws.columns = t.columns.map((c) => ({ width: c.width }));

    ws.addRow([`${meta.company} — ${t.name}`]).font = { bold: true, size: 14, color: { argb: "FF0D3B66" } };
    ws.addRow([`Filtros aplicados: ${meta.filtersLine}`]);
    ws.addRow([`Generado: ${meta.generatedAt}`]);
    ws.addRow([meta.truncated ? "AVISO: el reporte superó el límite de filas y está incompleto." : ""]);
    ws.addRow([]);

    const header = ws.addRow(t.columns.map((c) => c.header));
    header.font = { bold: true, color: { argb: "FFFFFFFF" } };
    header.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1565C0" } };
      cell.alignment = { vertical: "middle", wrapText: true };
    });

    for (const r of t.rows) {
      const row = ws.addRow(r);
      row.eachCell((cell, n) => {
        if (t.columns[n - 1]?.align === "right") cell.alignment = { horizontal: "right" };
      });
    }
    if (t.rows.length === 0) ws.addRow(["Sin registros en el periodo."]);
    ws.autoFilter = { from: { row: 6, column: 1 }, to: { row: 6, column: t.columns.length } };
  }

  return Buffer.from(await wb.xlsx.writeBuffer());
}

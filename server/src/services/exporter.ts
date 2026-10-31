import ExcelJS from 'exceljs';

export function sanitizeCsvField(val: any): string {
  if (val === null || val === undefined) return '';
  let str = String(val);
  // Protect against formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  // Escape quotes
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsv(columns: Array<{ header: string; key: string }>, data: any[]): string {
  const headerLine = columns.map(c => sanitizeCsvField(c.header)).join(',');
  const dataLines = data.map(row => {
    return columns.map(c => sanitizeCsvField(row[c.key])).join(',');
  });
  return [headerLine, ...dataLines].join('\r\n');
}

export async function generateXlsx(
  sheetName: string,
  columns: Array<{ header: string; key: string; width?: number }>,
  data: any[],
  totals?: Record<string, any>
): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Rupandehi Smart Management (RSM)';
  workbook.created = new Date();

  const worksheet = workbook.addWorksheet(sheetName);

  worksheet.columns = columns.map(c => ({
    header: c.header,
    key: c.key,
    width: c.width || Math.max(c.header.length + 4, 15)
  }));

  // Style header row
  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E40AF' } // RSM Blue
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };

  // Add data rows
  data.forEach(item => {
    const row = worksheet.addRow(item);
    row.alignment = { vertical: 'middle' };
  });

  // Add totals row if provided
  if (totals) {
    const totalRow = worksheet.addRow(totals);
    totalRow.font = { bold: true };
    totalRow.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFF1F5F9' }
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

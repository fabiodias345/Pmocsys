import fs from 'node:fs/promises';
import path from 'node:path';
import { SpreadsheetFile, Workbook } from '@oai/artifact-tool';

const root = process.env.FROTA_ROOT || process.cwd();
const outputDir = path.join(root, 'outputs', 'maquinas-revisao-qrcode-2026-09-23');
const outputPath = path.join(outputDir, 'lista-maquinas-revisao-qrcode.xlsx');
const sources = [
  { file: 'docs/frota/originais/maquinas.csv', establishment: 'HU' },
  { file: 'docs/frota/originais/maquinas_he_hu_antigo_hc.csv', establishment: 'AEHU' },
];

function parseCsv(text) {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim());
  const headers = lines.shift().split(';');
  return lines.map((line) => {
    const values = line.split(';');
    return Object.fromEntries(headers.map((header, index) => [header, (values[index] ?? '').trim()]));
  });
}

function splitLocation(raw) {
  const parts = String(raw || '').split('/').map((part) => part.trim()).filter(Boolean);
  const prefixes = new Set(['HU', 'HE', 'AEHU', 'AHE']);
  if (parts.length >= 2 && prefixes.has(parts[0].toUpperCase())) {
    return {
      location: parts[1] || '',
      sector: parts.slice(2).join(' / '),
    };
  }
  return { location: parts.join(' / '), sector: '' };
}

const rows = [];
for (const source of sources) {
  const text = await fs.readFile(path.join(root, source.file), 'utf8');
  for (const row of parseCsv(text)) {
    const place = splitLocation(row.Localizacao);
    rows.push([
      row.Fuel,
      source.establishment,
      place.location,
      place.sector,
      row.Capacidade,
      row.Criticidade,
      row.QRCODE,
      row.Localizacao,
    ]);
  }
}

const workbook = Workbook.create();
const sheet = workbook.worksheets.add('Máquinas para conferência');
sheet.showGridLines = false;
sheet.tabColor = '#1F4E78';

sheet.getRange('A1:H1').merge();
sheet.getRange('A1').values = [['Lista de máquinas para conferência e QR Code']];
sheet.getRange('A2:H2').merge();
sheet.getRange('A2').values = [['Confira os dados de cada máquina e preencha ou corrija a coluna QR Code. A localização original foi mantida na última coluna para rastreabilidade.']];
sheet.getRange('A4:H4').values = [[
  'Número FUEL', 'Estabelecimento', 'Local', 'Setor', 'Capacidade', 'Criticidade', 'QR Code correto', 'Localização original',
]];
if (rows.length) sheet.getRange(`A5:H${rows.length + 4}`).values = rows;

sheet.getRange(`A1:H${rows.length + 4}`).format.font = { name: 'Arial', size: 10, color: '#1F2937' };
sheet.getRange('A1:H1').format = { font: { name: 'Arial', size: 14, bold: true, color: '#0F172A' } };
sheet.getRange('A2:H2').format = { font: { name: 'Arial', size: 10, italic: true, color: '#475569' }, wrapText: false };
sheet.getRange('A4:H4').format = { fill: '#1F4E78', font: { name: 'Arial', size: 10, bold: true, color: '#FFFFFF' }, horizontalAlignment: 'center', verticalAlignment: 'center' };
sheet.getRange(`A5:H${rows.length + 4}`).format.verticalAlignment = 'center';
sheet.getRange(`G5:G${rows.length + 4}`).format = { fill: '#FFF2CC', font: { name: 'Arial', size: 10, color: '#7F6000' } };
sheet.getRange(`A4:H${rows.length + 4}`).format.borders = { insideHorizontal: { style: 'thin', color: '#D9E2F3' }, bottom: { style: 'thin', color: '#B8C7D9' } };
sheet.getRange(`A5:A${rows.length + 4}`).format.numberFormat = '@';
sheet.getRange(`A5:A${rows.length + 4}`).format.horizontalAlignment = 'left';
sheet.getRange(`A5:H${rows.length + 4}`).format.wrapText = false;
sheet.getRange(`A5:A${rows.length + 4}`).conditionalFormats.add('duplicateValues', { format: { fill: '#FCE4D6', font: { color: '#9C0006' } } });
sheet.getRange(`G5:G${rows.length + 4}`).conditionalFormats.add('containsBlanks', { format: { fill: '#FFF2CC', font: { color: '#7F6000' } } });
sheet.getRange(`F5:F${rows.length + 4}`).conditionalFormats.add('containsText', { text: 'ALTA', format: { fill: '#F4CCCC', font: { color: '#9C0006', bold: true } } });
sheet.getRange(`F5:F${rows.length + 4}`).conditionalFormats.add('containsText', { text: 'MEDIA', format: { fill: '#D9EAF7', font: { color: '#1F4E78', bold: true } } });
sheet.getRange(`F5:F${rows.length + 4}`).conditionalFormats.add('containsText', { text: 'BAIXA', format: { fill: '#E2F0D9', font: { color: '#38761D', bold: true } } });
sheet.getRange('A1:H2').format.rowHeight = 22;
sheet.getRange('A4:H4').format.rowHeight = 30;
sheet.getRange('A:H').format.autofitColumns();
sheet.getRange('A:A').format.columnWidth = 15;
sheet.getRange('B:B').format.columnWidth = 16;
sheet.getRange('C:C').format.columnWidth = 24;
sheet.getRange('D:D').format.columnWidth = 24;
sheet.getRange('E:E').format.columnWidth = 15;
sheet.getRange('F:F').format.columnWidth = 14;
sheet.getRange('G:G').format.columnWidth = 22;
sheet.getRange('H:H').format.columnWidth = 30;
sheet.freezePanes.freezeRows(4);
sheet.freezePanes.freezeColumns(2);
const table = sheet.tables.add(`A4:H${rows.length + 4}`, true, 'MaquinasConferencia');
table.style = 'TableStyleMedium2';
table.showFilterButton = true;

workbook.recalculate();
const inspect = await workbook.inspect({ kind: 'table', range: `Máquinas para conferência!A1:H10`, include: 'values,formulas', tableMaxRows: 10, tableMaxCols: 8 });
console.log(inspect.ndjson);
const errors = await workbook.inspect({ kind: 'match', searchTerm: '#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A|#NUM!|#NULL!|#SPILL!|#CALC!', options: { useRegex: true, maxResults: 50 }, summary: 'formula error scan' });
console.log(errors.ndjson);
await fs.mkdir(outputDir, { recursive: true });
const previewWorkbook = Workbook.create();
const previewSheet = previewWorkbook.worksheets.add('Preview');
previewSheet.showGridLines = false;
previewSheet.getRange('A1:H1').merge();
previewSheet.getRange('A1').values = [['Lista de máquinas para conferência e QR Code']];
previewSheet.getRange('A2:H2').merge();
previewSheet.getRange('A2').values = [['Confira os dados e preencha a coluna QR Code.']];
previewSheet.getRange('A4:H18').values = [
  ['Número FUEL', 'Estabelecimento', 'Local', 'Setor', 'Capacidade', 'Criticidade', 'QR Code correto', 'Localização original'],
  ...rows.slice(0, 14),
];
previewSheet.getRange('A1:H18').format.font = { name: 'Arial', size: 10, color: '#1F2937' };
previewSheet.getRange('A1:H1').format.font = { name: 'Arial', size: 14, bold: true, color: '#0F172A' };
previewSheet.getRange('A4:H4').format = { fill: '#1F4E78', font: { name: 'Arial', size: 10, bold: true, color: '#FFFFFF' }, horizontalAlignment: 'center' };
previewSheet.getRange('A1:H18').format.borders = { insideHorizontal: { style: 'thin', color: '#D9E2F3' }, bottom: { style: 'thin', color: '#B8C7D9' } };
previewSheet.getRange('A:H').format.columnWidth = 18;
previewSheet.getRange('C:D').format.columnWidth = 24;
previewSheet.getRange('H:H').format.columnWidth = 30;
const preview = await previewWorkbook.render({ sheetName: 'Preview', autoCrop: 'all', scale: 1, format: 'png' });
await fs.writeFile(path.join(outputDir, 'preview.png'), new Uint8Array(await preview.arrayBuffer()));
const xlsx = await SpreadsheetFile.exportXlsx(workbook);
await xlsx.save(outputPath);
console.log(JSON.stringify({ outputPath, rows: rows.length }));

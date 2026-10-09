const PDFDocument = require('pdfkit');
const { pool } = require('./db');
const { financialAdmin } = require('./access');

const SERVICE_ORDER_TYPES = ['corrective', 'duct', 'exhaust', 'air_curtain', 'pressure', 'air_quality', 'movement'];
const SERVICE_TYPES = ['filter_cleaning', 'hygienization', 'condenser_cleaning', ...SERVICE_ORDER_TYPES];
const SERVICE_LABELS = {
  filter_cleaning: 'Limpeza de filtros',
  hygienization: 'Higienização',
  condenser_cleaning: 'Preventiva - evaporadora e condensadora',
  corrective: 'Corretiva',
  duct: 'Duto',
  exhaust: 'Exaustão',
  air_curtain: 'Cortina de ar',
  pressure: 'Pressão',
  air_quality: 'Qualidade do ar',
  movement: 'Movimentação',
};

const json = (response, status, body, request) => {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': ['http://localhost:4173', 'http://127.0.0.1:4173'].includes(request?.headers?.origin) ? request.headers.origin : 'http://localhost:4173',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-allow-methods': 'GET, OPTIONS',
  });
  response.end(JSON.stringify(body));
};

function monthRange(month) {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('invalid_month');
  const [year, monthNumber] = month.split('-').map(Number);
  if (monthNumber < 1 || monthNumber > 12) throw new Error('invalid_month');
  const start = `${month}-01`;
  const next = new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 10);
  return { start, next };
}

function money(value) { return Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }); }
function monthLabel(month) {
  const date = new Date(`${month}-01T12:00:00Z`);
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(date).replace(/^./, (char) => char.toUpperCase());
}

async function loadMonthlySummary(user, month) {
  const { start, next } = monthRange(month);
  const [agendaResult, ordersResult, recordsResult] = await Promise.all([
    pool.query(
      `SELECT ag.service_type, COALESCE(ag.completed_at, ag.scheduled_for::timestamptz) AS performed_at,
              ag.billing_unit_price, ag.billing_price_source,
              ag.billing_price_id, sp.unit_price AS fallback_price,
              sp.id AS fallback_price_id, sp.provider_name
       FROM agenda_services ag
       JOIN equipment eq ON eq.id = ag.equipment_id
       JOIN units u ON u.id = eq.unit_id
       JOIN clients c ON c.id = u.client_id
       LEFT JOIN service_prices sp ON sp.company_id = c.company_id AND sp.service_type = ag.service_type AND sp.active = true
       WHERE c.company_id = $1 AND ag.status = 'completed'
         AND COALESCE(ag.completed_at, ag.scheduled_for::timestamptz) >= $2::date
         AND COALESCE(ag.completed_at, ag.scheduled_for::timestamptz) < $3::date`,
      [user.companyId, start, next],
    ),
    pool.query(
      `SELECT o.service_type, COALESCE(o.completed_at, o.scheduled_for::timestamptz,
                                      o.request_date::timestamptz, o.created_at) AS performed_at,
              o.unit_price AS billing_unit_price, o.price_id AS billing_price_id,
              sp.unit_price AS fallback_price,
              sp.id AS fallback_price_id, sp.provider_name
       FROM service_orders o
       LEFT JOIN units u ON u.id = o.unit_id
       LEFT JOIN clients c ON c.id = u.client_id
       LEFT JOIN establishments e ON e.id = o.establishment_id
       LEFT JOIN service_prices sp ON sp.company_id = $1 AND sp.service_type = o.service_type AND sp.active = true
       WHERE o.status = 'completed' AND o.service_type = ANY($4::text[])
         AND (c.company_id = $1 OR e.company_id = $1)
         AND COALESCE(o.completed_at, o.scheduled_for::timestamptz,
                      o.request_date::timestamptz, o.created_at) >= $2::date
         AND COALESCE(o.completed_at, o.scheduled_for::timestamptz,
                      o.request_date::timestamptz, o.created_at) < $3::date`,
      [user.companyId, start, next, SERVICE_ORDER_TYPES],
    ),
    pool.query(
      `SELECT r.record_type AS service_type, r.performed_at,
              sp.unit_price AS fallback_price, sp.id AS fallback_price_id,
              sp.provider_name
       FROM pmoc_records r
       JOIN equipment eq ON eq.id = r.equipment_id
       JOIN units u ON u.id = eq.unit_id
       JOIN clients c ON c.id = u.client_id
       LEFT JOIN service_prices sp ON sp.company_id = r.company_id
         AND sp.service_type = r.record_type AND sp.active = true
       WHERE r.company_id = $1
         AND r.record_type = ANY($4::text[])
         AND r.performed_at >= $2::date
         AND r.performed_at < $3::date
         AND NOT EXISTS (
           SELECT 1
           FROM agenda_services ag
           WHERE r.source_type IN ('agenda', 'app')
             AND ag.id = r.source_id
             AND ag.status = 'completed'
         )`,
      [user.companyId, start, next, ['filter_cleaning', 'hygienization', 'condenser_cleaning']],
    ),
  ]);

  const groups = new Map(SERVICE_TYPES.map((type) => [type, { serviceType: type, label: SERVICE_LABELS[type], quantity: 0, subtotal: 0, prices: new Set(), legacyPriceCount: 0, missingPriceCount: 0 }]));
  const providers = new Set();
  for (const item of [...agendaResult.rows, ...ordersResult.rows, ...recordsResult.rows]) {
    if (!groups.has(item.service_type)) continue;
    const group = groups.get(item.service_type);
    const historical = item.billing_unit_price == null ? null : Number(item.billing_unit_price);
    const fallback = item.fallback_price == null ? null : Number(item.fallback_price);
    const sameContractPrice = item.billing_price_id != null
      && String(item.billing_price_id) === String(item.fallback_price_id);
    const price = (sameContractPrice ? fallback : null) ?? historical ?? fallback;
    group.quantity += 1;
    group.subtotal += price ?? 0;
    if (price != null) group.prices.add(price.toFixed(2));
    if (historical == null && fallback != null) group.legacyPriceCount += 1;
    if (price == null) group.missingPriceCount += 1;
    if (item.provider_name) providers.add(item.provider_name);
  }

  const services = SERVICE_TYPES.map((type) => {
    const group = groups.get(type);
    const prices = [...group.prices].map(Number);
    return {
      serviceType: group.serviceType,
      label: group.label,
      quantity: group.quantity,
      unitPrice: prices.length === 1 ? prices[0] : null,
      unitPriceLabel: prices.length > 1 ? 'Valores históricos variados' : null,
      subtotal: Number(group.subtotal.toFixed(2)),
      legacyPriceCount: group.legacyPriceCount,
      missingPriceCount: group.missingPriceCount,
    };
  });
  const totalQuantity = services.reduce((sum, item) => sum + item.quantity, 0);
  const totalValue = Number(services.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2));
  return {
    month,
    monthLabel: monthLabel(month),
    providerName: [...providers][0] || 'Empresa prestadora',
    services,
    totalQuantity,
    totalValue,
    warnings: {
      legacyPriceCount: services.reduce((sum, item) => sum + item.legacyPriceCount, 0),
      missingPriceCount: services.reduce((sum, item) => sum + item.missingPriceCount, 0),
    },
    generatedAt: new Date().toISOString(),
  };
}

function writePdf(summary, user) {
  const document = new PDFDocument({ size: 'A4', margin: 42, bufferPages: true });
  const chunks = [];
  document.on('data', (chunk) => chunks.push(chunk));
  const completed = new Promise((resolve) => document.on('end', () => resolve(Buffer.concat(chunks))));
  const lineWidth = 510;
  const drawTableHeader = () => {
    const y = document.y;
    document.rect(42, y, lineWidth, 22).fill('#0b555a');
    document.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9);
    document.text('Serviço', 48, y + 7, { width: 245 });
    document.text('Quantidade', 293, y + 7, { width: 60, align: 'right' });
    document.text('Valor unitário', 360, y + 7, { width: 85, align: 'right' });
    document.text('Subtotal', 450, y + 7, { width: 96, align: 'right' });
    document.fillColor('#123b40').font('Helvetica').fontSize(9);
    document.y = y + 30;
  };

  document.fillColor('#0b555a').font('Helvetica-Bold').fontSize(16).text('HOSPITAL UNIVERSITÁRIO DE LONDRINA');
  document.moveDown(0.4).fontSize(13).text('FECHAMENTO DE SERVIÇOS EXECUTADOS');
  document.font('Helvetica').fontSize(10).text(`Competência: ${summary.monthLabel}`);
  document.moveDown(1).text('Bom dia,');
  document.moveDown(0.6).text('Aqui é do Hospital Universitário de Londrina.');
  document.moveDown(0.6).text(`Para seu conhecimento e preparação da documentação necessária para efetuar o pagamento referente ao mês de ${summary.monthLabel.toLowerCase()}, informamos que, conforme os registros do PMOCSYS, sua empresa executou as seguintes atividades em nosso sistema:`);
  document.moveDown(0.8).font('Helvetica-Bold').text(`Empresa prestadora: ${summary.providerName}`);
  document.moveDown(0.8);
  drawTableHeader();
  for (const item of summary.services.filter((service) => service.quantity > 0)) {
    if (document.y > 730) { document.addPage(); drawTableHeader(); }
    const y = document.y;
    document.fillColor('#123b40').font('Helvetica').fontSize(9);
    document.text(item.label, 48, y, { width: 240 });
    document.text(String(item.quantity), 293, y, { width: 60, align: 'right' });
    document.text(item.unitPrice == null ? (item.unitPriceLabel || '-') : money(item.unitPrice), 360, y, { width: 85, align: 'right' });
    document.text(money(item.subtotal), 450, y, { width: 96, align: 'right' });
    document.moveTo(42, y + 18).lineTo(552, y + 18).strokeColor('#d9e6e4').stroke();
    document.y = y + 28;
  }
  document.x = 42;
  document.moveDown(0.5).font('Helvetica-Bold').fontSize(11).text(`Total geral dos serviços executados: ${money(summary.totalValue)}`, { width: lineWidth });
  document.moveDown(1).font('Helvetica').fontSize(9).fillColor('#36595d').text('Este documento é um demonstrativo dos serviços registrados como concluídos no sistema. A documentação fiscal e demais documentos exigidos devem seguir o fluxo administrativo vigente.', { width: lineWidth });
  document.moveDown(1).text(`Gerado em: ${new Date(summary.generatedAt).toLocaleString('pt-BR')} | Responsável: ${user.fullName || user.email || 'Administrador'}`, { width: lineWidth });
  document.moveDown(1.5).text('Conferência administrativa: ______________________________________________', { width: lineWidth });
  document.flushPages();
  const pages = document.bufferedPageRange();
  for (let index = 0; index < pages.count; index += 1) {
    document.switchToPage(index);
    document.fontSize(8).fillColor('#617b7d').text(`PMOCSYS | Página ${index + 1} de ${pages.count}`, 42, 805, { width: lineWidth, align: 'center' });
  }
  document.end();
  return completed;
}

async function handleFinancialReports(request, response, user, url) {
  if (!financialAdmin(user)) return json(response, 403, { error: 'forbidden' }, request);
  if (request.method !== 'GET') return false;
  try {
    const summary = await loadMonthlySummary(user, url.searchParams.get('month') || '');
    if (url.pathname.endsWith('/pdf')) {
      const pdf = await writePdf(summary, user);
      response.writeHead(200, { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="fechamento-${summary.month}.pdf"`, 'access-control-allow-origin': 'http://localhost:4173' });
      return response.end(pdf);
    }
    return json(response, 200, summary, request);
  } catch (error) {
    if (error.message === 'invalid_month') return json(response, 400, { error: 'invalid_month' }, request);
    console.error('financial monthly summary failed', error);
    return json(response, 500, { error: 'financial_summary_failed' }, request);
  }
}

module.exports = { handleFinancialReports, loadMonthlySummary };

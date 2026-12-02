const test = require('node:test');
const assert = require('node:assert/strict');
const { Readable } = require('node:stream');
const { mock } = require('node:test');
const { classifyUelServiceType, uelEstablishmentCode, matchesUelTeamName, isValidUelDate } = require('../src/uel-service-orders');
const { prompt } = require('../src/service-order-ai');
const { handleServiceOrders } = require('../src/service-orders');
const { pool } = require('../src/db');

async function callImport(body, user) {
  const request = Readable.from([JSON.stringify(body)]);
  request.method = 'POST'; request.headers = {};
  const response = { writeHead(status) { this.status = status; }, end(data) { this.body = JSON.parse(data); } };
  await handleServiceOrders(request, response, user, new URL('http://localhost/service-orders/uel-import'));
  return response;
}

test('somente os tipos UEL 22 e 223 seguem para importacao automatica', () => {
  assert.deepEqual(classifyUelServiceType('22'), { action: 'review', reason: 'service_type_label_unreadable' });
  assert.deepEqual(classifyUelServiceType('22 - INSTALACAO DE CONDICIONADORES DE AR', 'INSTALACAO DE CONDICIONADORES DE AR'), { action: 'import', serviceType: 'movement', requiresEquipment: false });
  assert.deepEqual(classifyUelServiceType('22', '22 - INSTALACAO DE CONDICIONADORES DE AR'), { action: 'import', serviceType: 'movement', requiresEquipment: false });
  assert.deepEqual(classifyUelServiceType('22', 'INSTALACAO DE LUMINARIAS'), { action: 'review', reason: 'service_type_label_unreadable' });
  assert.deepEqual(classifyUelServiceType('223'), { action: 'review', reason: 'service_type_label_unreadable' });
  assert.deepEqual(classifyUelServiceType('223 - CONSERTO DE CONDICIONADOR DE AR', 'CONSERTO DE CONDICIONADOR DE AR'), { action: 'import', serviceType: 'corrective', requiresEquipment: true });
  assert.deepEqual(classifyUelServiceType('223', '223 - CONSERTO DE CONDICIONADOR DE AR'), { action: 'import', serviceType: 'corrective', requiresEquipment: true });
  assert.deepEqual(classifyUelServiceType('223', 'MANUTENCAO DE EQUIPAMENTO MEDICO'), { action: 'review', reason: 'service_type_label_unreadable' });
  assert.deepEqual(classifyUelServiceType('339 - MANUTENCAO DE EQUIPAMENTO MEDICO'), { action: 'exception', serviceCode: '339' });
  assert.deepEqual(classifyUelServiceType(null), { action: 'review', reason: 'service_type_unreadable' });
  assert.deepEqual(classifyUelServiceType('2230'), { action: 'exception', serviceCode: '2230' });
});

test('orgao da UEL direciona somente HU para equipe 03 e AEHU para equipe 04', () => {
  assert.equal(uelEstablishmentCode('80 HU'), 'HU');
  assert.equal(uelEstablishmentCode('AEHU'), 'AEHU');
  assert.equal(uelEstablishmentCode('80'), null);
  assert.equal(matchesUelTeamName('Equipe HU 3 - Charlie', 3), true);
  assert.equal(matchesUelTeamName('Equipe 04 AEHU', 4), true);
  assert.equal(matchesUelTeamName('Equipe 4', 3), false);
  assert.equal(isValidUelDate('2026-10-30'), true);
  assert.equal(isValidUelDate('2026-02-31'), false);
});

test('leitura de detalhe exige codigo Tipo separado e identifica relevancia de ar-condicionado', () => {
  assert.match(prompt(), /serviceCode \(numeric code in the Tipo field\)/);
  assert.match(prompt(), /serviceTypeName/);
  assert.match(prompt(), /only the digits in Bem Patrimonial -> Plaqueta/);
  assert.match(prompt(), /never from FUEL text in the description/);
  assert.match(prompt('verify-uel-filter'), /dateStart and dateEnd/);
  assert.match(prompt('verify-uel-filter'), /totalResults/);
  assert.match(prompt('verify-uel-type'), /serviceCode and serviceTypeName only from Tipo/);
  assert.match(prompt('verify-uel-type'), /airConditioningStatus/);
  assert.match(prompt(), /airConditioningStatus must be yes only/);
  for (const mode of [undefined, 'verify-uel-type']) {
    assert.match(prompt(mode), /no if the work is only on.*freezer.*geladeira.*Indrel.*bebedouro/i);
  }
  assert.match(prompt(), /Codes 22 .* and 223/);
  assert.match(prompt('verify-uel-type'), /requestNumber.*requestDate.*requestYear/);
});

test('C.Custo preenche orgao solicitante e Orgao HU/AEHU permanece separado', () => {
  assert.match(prompt(), /requestingOrg must copy only the descriptive text in C.Custo/);
  assert.match(prompt(), /uelRequestingOrg must copy the separate .* field/);
  assert.equal(uelEstablishmentCode('DIVISÃƒO DE FARMÃCIA'), null);
  assert.equal(uelEstablishmentCode('80 HU'), 'HU');
});

test('importacao UEL permite instalar como movimentacao sem FUEL ou unidade', async (t) => {
  const user = { userId: 1, companyId: 2, role: 'admin_technical', establishmentId: 10 };
  let insertedValues;
  const queryMock = mock.method(pool, 'query', async (sql, params = []) => {
    if (sql.includes('FROM service_prices')) return { rows: [{ id: 5, unit_price: '1.00' }] };
    if (sql.includes('SELECT id FROM establishments WHERE company_id=$1 AND code=$2')) return { rows: [{ id: 10 }] };
    if (sql.includes('code=ANY($2::text[])')) return { rows: [{ id: 10, code: 'HU' }] };
    if (sql.includes('SELECT id, name, role FROM teams')) return { rows: [{ id: 30, name: 'Equipe HU 03', role: 'corrective' }] };
    if (sql.includes('SELECT CURRENT_DATE')) return { rows: [{ date: '2026-11-05' }] };
    return { rows: [] };
  });
  const client = { query: async (sql, params = []) => {
    if (sql.startsWith('INSERT INTO service_orders')) { insertedValues = params; return { rows: [{ id: 77, request_number: params[4] }] }; }
    return { rows: [] };
  }, release() {} };
  const connectMock = mock.method(pool, 'connect', async () => client);
  t.after(() => mock.restoreAll());
  const response = await callImport({ requestNumber: '030001/2026', requestDate: '2026-11-04', priority: 'normal',
    serviceCode: '22', serviceTypeName: 'INSTALACAO DE CONDICIONADORES DE AR', serviceType: 'corrective',
    requestingOrg: 'FARMÃCIA', uelRequestingOrg: '80 HU', executionLocation: 'FARMÃCIA',
    serviceDescription: 'INSTALAR AR CONDICIONADO NA FARMÃCIA', equipmentIdentifier: null,
    quantity: 1, status: 'planned', dispatchStatus: 'pending' }, user);
  assert.equal(response.status, 201);
  assert.equal(response.body.serviceOrder.request_number, '030001/2026');
  assert.equal(insertedValues[0], null);
  assert.equal(insertedValues[2], null);
  assert.equal(insertedValues[27], 'movement');
  assert.ok(queryMock.mock.callCount() > 0);
  assert.ok(connectMock.mock.callCount() >= 1);
});

test('importacao UEL recusa corretiva sem identificador do equipamento', async () => {
  const response = await callImport({ requestNumber: '030002/2026', requestDate: '2026-11-04', priority: 'normal',
    serviceCode: '223', serviceTypeName: 'CONSERTO DE CONDICIONADOR DE AR', serviceType: 'corrective',
    executionLocation: 'FARMÃCIA', serviceDescription: 'AR NÃƒO ESTÃ GELANDO', equipmentIdentifier: '',
    quantity: 1, status: 'planned', dispatchStatus: 'pending' }, { userId: 1, companyId: 2, role: 'admin_technical' });
  assert.equal(response.status, 400);
  assert.equal(response.body.error, 'equipment_identifier_required');
});

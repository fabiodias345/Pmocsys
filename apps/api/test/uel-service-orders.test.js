const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyUelServiceType, uelEstablishmentCode, matchesUelTeamName, isValidUelDate } = require('../src/uel-service-orders');
const { prompt } = require('../src/service-order-ai');

test('somente o tipo UEL 223 segue para importacao automatica', () => {
  assert.deepEqual(classifyUelServiceType('223'), { action: 'review', reason: 'service_type_label_unreadable' });
  assert.deepEqual(classifyUelServiceType('223 - CONSERTO DE CONDICIONADOR DE AR', 'CONSERTO DE CONDICIONADOR DE AR'), { action: 'import', serviceType: 'corrective' });
  assert.deepEqual(classifyUelServiceType('223', '223 - CONSERTO DE CONDICIONADOR DE AR'), { action: 'import', serviceType: 'corrective' });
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

test('leitura de detalhe exige codigo Tipo separado e nunca infere patrimonio da descricao', () => {
  assert.match(prompt(), /serviceCode \(numeric code in the Tipo field\)/);
  assert.match(prompt(), /serviceTypeName/);
  assert.match(prompt(), /only the digits in Bem Patrimonial -> Plaqueta/);
  assert.match(prompt(), /never from FUEL text in the description/);
  assert.match(prompt('verify-uel-filter'), /requestFilter and requestYear/);
  assert.match(prompt('verify-uel-filter'), /totalResults/);
  assert.match(prompt('verify-uel-type'), /serviceCode and serviceTypeName only from Tipo/);
  assert.match(prompt('verify-uel-type'), /requestNumber.*requestDate.*requestYear/);
});

test('C.Custo preenche orgao solicitante e Orgao HU/AEHU permanece separado', () => {
  assert.match(prompt(), /requestingOrg must copy only the descriptive text in C.Custo/);
  assert.match(prompt(), /uelRequestingOrg must copy the separate Órgão field/);
  assert.equal(uelEstablishmentCode('DIVISÃO DE FARMÁCIA'), null);
  assert.equal(uelEstablishmentCode('80 HU'), 'HU');
});

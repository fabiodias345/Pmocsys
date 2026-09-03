const test = require('node:test');
const assert = require('node:assert/strict');
const { collectDue, compareDue, buildVisits, assignVisits } = require('../src/scheduler');

const equipment = (id, establishmentId = 1, criticality = 'ALTA', sector = 'UTI') => ({ id, unitId: 10, establishmentId, sector, criticality, tag: `TAG-${id}`, location: null });

test('coleta vencidos considerando último serviço e ordens abertas', () => {
  const last = new Map([['1:filter_cleaning', '2026-08-01']]);
  const open = new Set(['2:filter_cleaning']);
  const due = collectDue([equipment(1), equipment(2), equipment(3)], last, open, '2026-09-04');
  const keys = due.map((item) => `${item.equipmentId}:${item.serviceType}`);
  assert.ok(keys.includes('1:filter_cleaning')); // venceu (01/08 + 30 = 31/08 < 04/09)
  assert.ok(keys.includes('1:hygienization')); // nunca executado
  assert.ok(!keys.includes('2:filter_cleaning')); // ordem aberta → ignorado
  assert.ok(keys.includes('2:hygienization')); // sem ordem aberta → entra
  assert.ok(keys.includes('3:filter_cleaning'));
});

test('máquina sem criticidade entra com higienização como BAIXA', () => {
  const due = collectDue([equipment(1, 1, null)], new Map(), new Set(), '2026-09-04');
  const types = due.map((item) => item.serviceType);
  assert.deepEqual(types, ['filter_cleaning', 'hygienization']);
  const hygienization = due.find((item) => item.serviceType === 'hygienization');
  assert.equal(hygienization.overdue, 9999); // nunca executada → prioridade máxima
});

test('ordena por atraso e criticidade', () => {
  const due = collectDue(
    [equipment(1, 1, 'BAIXA', 'Setor B'), equipment(2, 1, 'ALTA', 'Setor A'), equipment(3, 1, 'MEDIA', 'Setor A')],
    new Map(),
    new Set(),
    '2026-09-04'
  );
  // Todas nunca executadas: desempate por criticidade ALTA > MEDIA > BAIXA e setor.
  // Cada equipamento gera 2 itens (filtro + higienização); avalia só o filtro.
  const ordered = due.filter((item) => item.serviceType === 'filter_cleaning').sort(compareDue);
  assert.deepEqual(ordered.map((item) => item.equipmentId), [2, 3, 1]);
});

test('agrupa filtro + higienização da mesma máquina em uma visita', () => {
  const due = collectDue([equipment(1)], new Map(), new Set(), '2026-09-04');
  const visits = buildVisits(due);
  assert.equal(visits.length, 1);
  assert.equal(visits[0].services.length, 2);
  assert.equal(visits[0].minutes, 20 + 90);
});

test('distribui visitas respeitando capacidade e prioriza máquina nunca feita', () => {
  const due = collectDue([equipment(1), equipment(2), equipment(3)], new Map(), new Set(), '2026-09-04');
  const visits = buildVisits(due);
  const teams = [{ id: 1, establishmentId: 1, capacityMinutes: 250, active: true }];
  const { assigned, unassigned, teamLoad } = assignVisits(visits, teams);
  // Cada visita tem 110 min; capacidade 250 → 2 visitas completas (220 min) e
  // a 3ª entra pelo fallback com o filtro (20 min) quando a combinada não cabe.
  assert.equal(assigned.length, 3);
  assert.equal(unassigned.length, 1);
  assert.equal(unassigned[0].services[0].serviceType, 'hygienization');
  assert.equal(teamLoad.get(1), 240);
});

test('separa serviços de uma visita quando a combinada não cabe', () => {
  const due = collectDue([equipment(1)], new Map(), new Set(), '2026-09-04');
  const visits = buildVisits(due);
  const teams = [{ id: 1, establishmentId: 1, capacityMinutes: 100, active: true }];
  const { assigned, unassigned } = assignVisits(visits, teams);
  // 110 min combinados não cabem em 100; o filtro (20 min) cabe sozinho.
  assert.equal(assigned.length, 1);
  assert.equal(assigned[0].visit.services[0].serviceType, 'filter_cleaning');
  assert.equal(unassigned.length, 1);
  assert.equal(unassigned[0].services[0].serviceType, 'hygienization');
});

test('ignora equipes de outro estabelecimento', () => {
  const due = collectDue([equipment(1, 1)], new Map(), new Set(), '2026-09-04');
  const visits = buildVisits(due);
  const teams = [{ id: 5, establishmentId: 99, capacityMinutes: 480, active: true }];
  const { assigned, unassigned } = assignVisits(visits, teams);
  assert.equal(assigned.length, 0);
  assert.equal(unassigned.length, 1);
});
const test = require('node:test');
const assert = require('node:assert/strict');
const planner = require('../src/planner');
const { allowedServiceTypes, TEAM_ROLE_LABELS, automaticDailyAssignments, manualDailyAssignments, preventivePairEquipmentIds, condenserIgnoredEquipmentIds, manualPreventiveServices, condenserTeamForPair } = require('../src/scheduler');

// Helper: máquina base. O histórico é passado via map "last" no formato do
// banco: `${id}:${serviceType}` → data da última conclusão.
const equipment = (id, establishmentId = 1, criticality = 'ALTA', sector = 'UTI', tag = `TAG-${id}`) => ({ id, unitId: 10, establishmentId, sector, criticality, tag, location: null });

test('criticidade MÉDIA mantém prioridade acima de BAIXA', () => {
  const media = { criticality: 'MÉDIA', sector: 'A', tag: 'B' };
  const baixa = { criticality: 'BAIXA', sector: 'A', tag: 'A' };
  assert.ok(planner.comparePriority(media, baixa) < 0);
});

test('automaticDailyAssignments: HU mantém 30 filtros, 5 higienizações e libera a equipe 3 só sem corretiva', () => {
  const teams = [
    { id: 1, establishmentId: 10, role: 'filter' },
    { id: 2, establishmentId: 10, role: 'hygienization' },
    { id: 3, establishmentId: 10, role: 'corrective' },
    { id: 4, establishmentId: 20, role: 'general' },
  ];
  const free = automaticDailyAssignments(teams, new Set(), 10);
  assert.deepEqual(free, [
    { teamId: 1, serviceType: 'filter_cleaning', quantity: 30 },
    { teamId: 2, serviceType: 'hygienization', quantity: 5 },
    { teamId: 3, serviceType: 'hygienization', quantity: 5 },
    { teamId: 4, serviceType: 'hygienization', quantity: 5 },
  ]);

  const busy = automaticDailyAssignments(teams, new Set(['10']), 10);
  assert.deepEqual(busy, [
    { teamId: 1, serviceType: 'filter_cleaning', quantity: 30 },
    { teamId: 2, serviceType: 'hygienization', quantity: 5 },
    { teamId: 4, serviceType: 'hygienization', quantity: 5 },
  ]);
});

test('manualDailyAssignments: corretiva sem O.S. aberta vira higienização para a Equipe HU 3', () => {
  const teams = [
    { id: 1, active: true, role: 'filter', establishmentId: 10 },
    { id: 2, active: true, role: 'hygienization', establishmentId: 10 },
    { id: 3, active: true, role: 'corrective', establishmentId: 10 },
    { id: 4, active: true, role: 'general', establishmentId: 20 },
  ];
  const assignments = manualDailyAssignments(teams, [
    { teamId: 1, mode: 'filter' },
    { teamId: 2, mode: 'hygienization' },
    { teamId: 3, mode: 'corrective' },
    { teamId: 4, mode: 'hygienization' },
  ], new Set(), 10);
  assert.deepEqual(assignments, [
    { teamId: 1, serviceType: 'filter_cleaning', quantity: 30 },
    { teamId: 2, serviceType: 'hygienization', quantity: 5 },
    { teamId: 3, serviceType: 'hygienization', quantity: 5 },
    { teamId: 4, serviceType: 'hygienization', quantity: 5 },
  ]);

  assert.deepEqual(manualDailyAssignments(teams, [
    { teamId: 3, mode: 'corrective' },
  ], new Set(['10']), 10), []);
});

test('workingDaysFrom: só dias úteis até o fim do mês', () => {
  // Setembro/2026: dia 04 é sexta; 05/06 fim de semana.
  const days = planner.workingDaysFrom('2026-09-04');
  assert.ok(days.includes('2026-09-04'));
  assert.ok(days.includes('2026-09-07'));
  assert.ok(!days.includes('2026-09-05'));
  assert.ok(!days.includes('2026-09-06'));
  assert.equal(days[days.length - 1], '2026-09-30');
});

test('workingDaysFrom: feriados e bloqueios são pulados quando informados', () => {
  const excluded = new Set(['2026-09-07', '2026-09-11']);
  const days = planner.workingDaysFrom('2026-09-04', excluded);
  assert.ok(days.includes('2026-09-04'));
  assert.ok(!days.includes('2026-09-07'), '07/09 é feriado (Independência)');
  assert.ok(!days.includes('2026-09-11'), 'dia bloqueado também sai');
  assert.ok(days.includes('2026-09-08'));
});

test('monthHygieneCandidates: nunca executada entra com prioridade máxima', () => {
  const candidates = planner.monthHygieneCandidates([equipment(1)], new Map(), '2026-09-04', new Set());
  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].serviceType, 'hygienization');
  assert.equal(candidates[0].overdueDays, 9999);
});

test('monthHygieneCandidates: higienização que vence no mês entra mesmo sem estar vencida na data', () => {
  const last = new Map([['hygienization:1', '2026-06-15']]); // ALTA → vence 2026-09-13
  const candidates = planner.monthHygieneCandidates([equipment(1)], last, '2026-09-04', new Set());
  assert.equal(candidates.length, 1, 'vence dentro do mês → reservada');
  assert.ok(candidates[0].overdueDays >= 0);
});

test('monthHygieneCandidates: próxima data após o fim do mês fica de fora', () => {
  const last = new Map([['hygienization:1', '2026-08-01']]); // BAIXA? ALTA → 2026-10-30 (fora de setembro)
  const candidates = planner.monthHygieneCandidates([equipment(1)], last, '2026-09-04', new Set());
  assert.equal(candidates.length, 0);
});

test('monthHygieneCandidates: máquina sem criticidade é BAIXA (anual)', () => {
  const last = new Map([['hygienization:1', '2026-08-01']]); // BAIXA → vence 2027-08-01 (fora)
  const candidates = planner.monthHygieneCandidates([equipment(1, 1, null)], last, '2026-09-04', new Set());
  assert.equal(candidates.length, 0);
  const never = planner.monthHygieneCandidates([equipment(1, 1, null)], new Map(), '2026-09-04', new Set());
  assert.equal(never.length, 1);
});

test('monthHygieneCandidates: máquina já servida no mês (ignored) não é reservada de novo', () => {
  const ignored = new Set([1]);
  const candidates = planner.monthHygieneCandidates([equipment(1), equipment(2)], new Map(), '2026-09-04', ignored);
  assert.deepEqual(candidates.map((item) => item.equipmentId), [2]);
});

test('dayFilterCandidates: nunca filtrada entra; com filtro vencido também; futuro não', () => {
  const last = new Map([
    ['filter_cleaning:1', '2026-08-01'], // vence 08-31 ≤ 09-04
    ['filter_cleaning:2', '2026-08-20'], // vence 09-19 > 09-04
  ]);
  const candidates = planner.dayFilterCandidates([equipment(1), equipment(2), equipment(3)], last, '2026-09-04', new Set(), new Set());
  const ids = candidates.map((item) => item.equipmentId).sort();
  assert.deepEqual(ids, [1, 3]);
  assert.equal(candidates.find((item) => item.equipmentId === 3).overdueDays, 9999);
});

test('dayFilterCandidates: regra anti-2x — máquina com higienização no mês não recebe filtro', () => {
  const last = new Map([
    ['filter_cleaning:1', '2026-08-01'], // filtro vencido
    ['filter_cleaning:2', '2026-08-01'],
  ]);
  const skip = new Set([1]); // 1 reservada para higienização no mês
  const candidates = planner.dayFilterCandidates([equipment(1), equipment(2)], last, '2026-09-04', new Set(), skip);
  assert.deepEqual(candidates.map((item) => item.equipmentId), [2]);
});

test('dayFilterCandidates: máquina com filtro aberto fica de fora', () => {
  const last = new Map([['filter_cleaning:1', '2026-08-01']]);
  const candidates = planner.dayFilterCandidates([equipment(1)], last, '2026-09-04', new Set([1]), new Set());
  assert.equal(candidates.length, 0);
});

test('buildMonthReservations: espalha pelos dias úteis respeitando capacidade diária', () => {
  const candidates = [1, 2, 3, 4, 5, 6].map((id) => ({ equipmentId: id, establishmentId: 1, sector: 'A', criticality: 'ALTA', tag: `T-${id}`, serviceType: 'hygienization', minutes: 90, overdueDays: 9999 }));
  const workingDays = ['2026-09-07', '2026-09-08', '2026-09-09'];
  const teams = [{ id: 10, perDay: 2 }];
  const { assigned, overflowByEstablishment } = planner.buildMonthReservations({ candidatesByEstablishment: new Map([[1, candidates]]), workingDays, teamsByEstablishment: new Map([[1, teams]]), existingByEstablishment: new Map() });
  assert.equal(assigned.length, 6);
  const byDay = new Map();
  for (const order of assigned) {
    byDay.set(order.scheduledFor, (byDay.get(order.scheduledFor) || 0) + 1);
  }
  assert.deepEqual([...byDay.values()].sort(), [2, 2, 2]);
  assert.equal(overflowByEstablishment.get(1).length, 0);
});

test('buildMonthReservations: o que não couber no mês vira overflow por estabelecimento', () => {
  const candidates = [1, 2, 3, 4].map((id) => ({ equipmentId: id, establishmentId: 1, sector: 'A', criticality: 'ALTA', tag: `T-${id}`, serviceType: 'hygienization', minutes: 90, overdueDays: 9999 }));
  const workingDays = ['2026-09-07']; // 1 dia útil disponível
  const teams = [{ id: 10, perDay: 2 }];
  const { assigned, overflowByEstablishment } = planner.buildMonthReservations({ candidatesByEstablishment: new Map([[1, candidates]]), workingDays, teamsByEstablishment: new Map([[1, teams]]), existingByEstablishment: new Map() });
  assert.equal(assigned.length, 2);
  assert.equal(overflowByEstablishment.get(1).length, 2);
});

test('buildMonthReservations: reservas existentes não são contadas de novo (idempotência)', () => {
  const candidates = [1, 2, 3, 4].map((id) => ({ equipmentId: id, establishmentId: 1, sector: 'A', criticality: 'ALTA', tag: `T-${id}`, serviceType: 'hygienization', minutes: 90, overdueDays: 9999 }));
  const workingDays = ['2026-09-07', '2026-09-08'];
  const teams = [{ id: 10, perDay: 2 }];
  const first = planner.buildMonthReservations({ candidatesByEstablishment: new Map([[1, candidates]]), workingDays, teamsByEstablishment: new Map([[1, teams]]), existingByEstablishment: new Map() });
  // O mesmo dia/equipe que já recebeu 2 reservas não recebe mais (perDay = 2).
  const used = new Map([['2026-09-07|10', 2], ['2026-09-08|10', 2]]);
  const second = planner.buildMonthReservations({ candidatesByEstablishment: new Map([[1, candidates]]), workingDays, teamsByEstablishment: new Map([[1, teams]]), existingByEstablishment: new Map([[1, used]]) });
  assert.equal(second.assigned.length, 0, 'capacidade do mês já preenchida → nada novo');
  assert.equal(second.overflowByEstablishment.get(1).length, 4);
  assert.equal(first.assigned.length, 4);
});

test('assignDayServices: aloca por capacidade em minutos e devolve o que não couber', () => {
  const services = [
    { equipmentId: 1, serviceType: 'hygienization', minutes: 90, overdueDays: 9999, criticality: 'ALTA', sector: 'A', tag: 'T-1' },
    { equipmentId: 2, serviceType: 'hygienization', minutes: 90, overdueDays: 9999, criticality: 'ALTA', sector: 'A', tag: 'T-2' },
    { equipmentId: 3, serviceType: 'hygienization', minutes: 90, overdueDays: 9999, criticality: 'ALTA', sector: 'A', tag: 'T-3' },
  ];
  const teams = [{ id: 1, capacityMinutes: 250, usedMinutes: 0 }];
  const { assigned, unassigned, load } = planner.assignDayServices(services, teams);
  assert.equal(assigned.length, 2); // 90 + 90 = 180 ≤ 250
  assert.equal(unassigned.length, 1);
  assert.equal(unassigned[0].equipmentId, 3);
  assert.equal(load.get(1), 180);
});

test('dailyServiceCapacity: número de serviços por dia conforme duração', () => {
  const team480 = { capacityMinutes: 480 };
  assert.equal(planner.dailyServiceCapacity(team480, 'hygienization'), 5); // 480/90
  assert.equal(planner.dailyServiceCapacity(team480, 'filter_cleaning'), 50); // 480/9.6 → 50 filtros/dia por equipe
  const team120 = { capacityMinutes: 120 };
  assert.equal(planner.dailyServiceCapacity(team120, 'hygienization'), 1); // mínimo 1
});

test('papéis: allowedServiceTypes respeita a regra de cada equipe', () => {
  assert.deepEqual(allowedServiceTypes('filter'), ['filter_cleaning']);
  assert.deepEqual(allowedServiceTypes('hygienization'), ['hygienization', 'condenser_cleaning']);
  assert.deepEqual(allowedServiceTypes('corrective'), ['hygienization']);
  assert.deepEqual(allowedServiceTypes('general'), ['filter_cleaning', 'hygienization', 'condenser_cleaning']);
  assert.ok(TEAM_ROLE_LABELS.general);
});

test('dayServiceTypes: automático segue o papel; override restringe ou desativa o dia', () => {
  const general = { id: 1, role: 'general', establishmentId: 1 };
  const filterTeam = { id: 2, role: 'filter', establishmentId: 1 };
  const hygieneTeam = { id: 3, role: 'hygienization', establishmentId: 1 };
  const correctiveTeam = { id: 4, role: 'corrective', establishmentId: 1 };
  assert.deepEqual(planner.dayServiceTypes(general, 'auto', new Set()), ['filter_cleaning', 'hygienization']);
  assert.deepEqual(planner.dayServiceTypes(filterTeam, 'auto', new Set()), ['filter_cleaning', 'hygienization']);
  assert.deepEqual(planner.dayServiceTypes(hygieneTeam, 'auto', new Set()), ['hygienization', 'condenser_cleaning']);
  assert.deepEqual(planner.dayServiceTypes(correctiveTeam, 'auto', new Set(['1'])), [], 'corretiva aberta no hospital → nada');
  assert.deepEqual(planner.dayServiceTypes(correctiveTeam, 'auto', new Set()), ['hygienization', 'condenser_cleaning'], 'sem corretiva → higienização e condensadora');
  assert.deepEqual(planner.dayServiceTypes(filterTeam, 'hygienization', new Set()), ['hygienization'], 'override: equipe de filtro higieniza no dia');
  assert.deepEqual(planner.dayServiceTypes(hygieneTeam, 'filter', new Set()), ['filter_cleaning'], 'override: equipe de higienização filtra no dia');
  assert.deepEqual(planner.dayServiceTypes(general, 'disabled', new Set()), [], 'desativada → nada no dia');
});

test('nextWorkingDayKey: pula fim de semana (rolagem natural)', () => {
  assert.equal(planner.nextWorkingDayKey('2026-09-04'), '2026-09-07'); // sex → seg
  assert.equal(planner.nextWorkingDayKey('2026-09-07'), '2026-09-08');
});

test('nextWorkingDayKey: pula feriados/bloqueios na rolagem', () => {
  const excluded = new Set(['2026-09-07']); // 07/09 feriado nacional
  assert.equal(planner.nextWorkingDayKey('2026-09-04', excluded), '2026-09-08', 'sex → pula 07/09 (feriado) → 08/09');
  assert.equal(planner.nextWorkingDayKey('2026-09-08', excluded), '2026-09-09');
});

test('buildMonthReservations: equipe bloqueada em uma data não recebe reserva nela', () => {
  const candidates = [1, 2, 3].map((id) => ({ equipmentId: id, establishmentId: 1, sector: 'A', criticality: 'ALTA', tag: `T-${id}`, serviceType: 'hygienization', minutes: 90, overdueDays: 9999 }));
  const workingDays = ['2026-09-07', '2026-09-08'];
  const teams = [{ id: 10, perDay: 2, blockedDays: new Set(['2026-09-07']) }];
  const { assigned, overflowByEstablishment } = planner.buildMonthReservations({ candidatesByEstablishment: new Map([[1, candidates]]), workingDays, teamsByEstablishment: new Map([[1, teams]]), existingByEstablishment: new Map() });
  const dates = assigned.map((order) => order.scheduledFor);
  assert.ok(!dates.includes('2026-09-07'), 'dia bloqueado não recebe reserva');
  assert.equal(assigned.length, 2, 'dia livre comporta 2 (capacidade diária)');
  assert.equal(overflowByEstablishment.get(1).length, 1, 'o que não couber vira overflow');
});

test('buildMonthReservations: excedente da reserva vai para o backup (equipe de filtro) nos últimos dias úteis', () => {
  // 6 candidatas, primary comporta 2/dia × 2 dias = 4; as 2 restantes vão para
  // a equipe de filtro (backup) apenas no último dia útil disponível.
  const candidates = [1, 2, 3, 4, 5, 6].map((id) => ({ equipmentId: id, establishmentId: 1, sector: 'A', criticality: 'ALTA', tag: `T-${id}`, serviceType: 'hygienization', minutes: 90, overdueDays: 9999 }));
  const workingDays = ['2026-09-07', '2026-09-08'];
  const { assigned, overflowByEstablishment } = planner.buildMonthReservations({
    candidatesByEstablishment: new Map([[1, candidates]]),
    workingDays,
    teamsByEstablishment: new Map([[1, { primary: [{ id: 10, perDay: 2 }], backup: [{ id: 11, perDay: 5 }] }]]),
    existingByEstablishment: new Map(),
  });
  assert.equal(assigned.length, 6, 'tudo alocado: 4 na primary + 2 no backup');
  const backupOrders = assigned.filter((order) => order.teamId === 11);
  assert.equal(backupOrders.length, 2);
  assert.ok(backupOrders.every((order) => order.scheduledFor === '2026-09-08'), 'backup só nos últimos dias úteis');
  assert.equal(overflowByEstablishment.get(1).length, 0);
});

test('buildMonthReservations: backup respeita bloqueio e devolve overflow do que nem ele comporta', () => {
  // 6 candidatas, primary comporta 2/dia × 1 dia = 2; backup comporta 2/dia × 1
  // dia = 2; sobram 2 em overflow.
  const candidates = [1, 2, 3, 4, 5, 6].map((id) => ({ equipmentId: id, establishmentId: 1, sector: 'A', criticality: 'ALTA', tag: `T-${id}`, serviceType: 'hygienization', minutes: 90, overdueDays: 9999 }));
  const workingDays = ['2026-09-07'];
  const { assigned, overflowByEstablishment } = planner.buildMonthReservations({
    candidatesByEstablishment: new Map([[1, candidates]]),
    workingDays,
    teamsByEstablishment: new Map([[1, { primary: [{ id: 10, perDay: 2 }], backup: [{ id: 11, perDay: 2, blockedDays: new Set(['2026-09-07']) }] }]]),
    existingByEstablishment: new Map(),
  });
  assert.equal(assigned.length, 2, 'backup bloqueado no único dia → nada alocado nele');
  assert.equal(overflowByEstablishment.get(1).length, 4);
});

test('preventiva cria condensadora para os mesmos equipamentos da evaporadora', () => {
  assert.deepEqual(
    [...preventivePairEquipmentIds([
      { equipmentId: 207491, serviceType: 'hygienization' },
      { equipmentId: 207492, serviceType: 'filter_cleaning' },
    ])],
    ['207491'],
  );
});

test('preventiva pareada permite condensadora no mesmo dia da evaporadora', () => {
  const ignored = condenserIgnoredEquipmentIds([
    { equipmentId: 207491, serviceType: 'hygienization', scheduledFor: '2026-09-17' },
    { equipmentId: 207492, serviceType: 'filter_cleaning', scheduledFor: '2026-09-17' },
  ], '2026-09-17', new Set(['207491']));

  assert.deepEqual([...ignored], ['207492']);
});

test('manualPreventiveServices respeita a etapa selecionada pela administração', () => {
  assert.deepEqual(manualPreventiveServices('evaporator'), ['hygienization']);
  assert.deepEqual(manualPreventiveServices('condenser'), ['condenser_cleaning']);
  assert.deepEqual(manualPreventiveServices('both'), ['hygienization', 'condenser_cleaning']);
});

test('condensadora de preventiva herda a equipe da evaporadora', () => {
  assert.equal(condenserTeamForPair({ teamId: 1910 }, null), 1910);
  assert.equal(condenserTeamForPair({ teamId: 1910 }, 1911), 1911);
});

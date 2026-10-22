const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { manualDailyAssignments } = require('../src/scheduler');
const { assignDayServices, compareFilterRoute } = require('../src/planner');

test('manual respeita padroes salvos e mantem zero como limite valido', () => {
  const teams = [{ id: 1, active: true, filterCleaning: 100 }, { id: 2, active: true, hygienization: 6 }, { id: 3, active: true, filterCleaning: 0 }];
  const entries = [{ teamId: 1, mode: 'filter' }, { teamId: 2, mode: 'hygienization' }, { teamId: 3, mode: 'filter' }];
  assert.deepEqual(manualDailyAssignments(teams, entries).map((a) => a.quantity), [100, 6, 0]);
  assert.deepEqual(manualDailyAssignments([{ id: 4, active: true }], [{ teamId: 4, mode: 'filter' }]).map((a) => a.quantity), [30]);
});

test('manual agenda 100 filtros sem reduzir ao teto antigo de minutos', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../src/scheduler.js'), 'utf8');
  const fn = source.slice(source.indexOf('async function scheduleTeamAssignments('), source.indexOf('async function reserveMonthHygiene('));
  const candidates = Array.from({ length: 120 }, (_, id) => ({ equipmentId: id + 1, serviceType: 'filter_cleaning', minutes: 9.6 }));
  const buildContext = () => ({ openFilterIds: new Set(), hygieneCoveredThisMonth: new Set(), openHygieneIds: new Set() });
  const schedule = new Function('buildContext', 'teamEstablishmentId', 'dayFilterCandidates', 'assignDayServices', 'compareFilterRoute', 'MANUAL_AGENDA_NOTE', `${fn}; return scheduleTeamAssignments;`)(buildContext, (t) => t.establishmentId, () => candidates, assignDayServices, compareFilterRoute, 'manual');
  const state = { companyId: 1, teams: [{ id: 1, active: true, establishmentId: 1, capacityMinutes: 480 }], equipment: [], open: [] };
  let inserted = 0;
  const result = await schedule({ query: async () => { inserted++; } }, { state, date: '2026-10-22', assignments: [{ teamId: 1, serviceType: 'filter_cleaning', quantity: 100 }], manual: true });
  assert.equal(result.created.length, 100);
  assert.equal(inserted, 100);
  assert.equal(result.unassigned.length, 0);
});

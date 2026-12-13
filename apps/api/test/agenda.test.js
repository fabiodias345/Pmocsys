const test = require('node:test');
const assert = require('node:assert/strict');
const { createServer } = require('../src/server');
const { pool } = require('../src/db');
const { hashPassword } = require('../src/security');

const DATE = '2026-09-14'; // segunda-feira (07/09 é feriado nacional — Independência)

async function seed() {
  const suffix = Date.now();
  const company = await pool.query(`INSERT INTO companies (legal_name, document) VALUES ($1, $2) RETURNING id`, [`Empresa Teste ${suffix}`, `TEST-${suffix}`]);
  const companyId = company.rows[0].id;
  const client = await pool.query(`INSERT INTO clients (company_id, name, document) VALUES ($1, 'Cliente Teste', $2) RETURNING id`, [companyId, `TEST-CLIENT-${suffix}`]);
  const clientId = client.rows[0].id;
  const hu = await pool.query(`INSERT INTO establishments (company_id, code, name) VALUES ($1, 'HU', 'Hospital Universitário') RETURNING id`, [companyId]);
  const he = await pool.query(`INSERT INTO establishments (company_id, code, name) VALUES ($1, 'HE', 'Hospital de Especialidade') RETURNING id`, [companyId]);
  const huId = hu.rows[0].id;
  const heId = he.rows[0].id;
  const unitHu = await pool.query(`INSERT INTO units (client_id, establishment_id, name, address_line, city, state) VALUES ($1, $2, 'HU Teste', 'Rua A', 'Londrina', 'PR') RETURNING id`, [clientId, huId]);
  const unitHe = await pool.query(`INSERT INTO units (client_id, establishment_id, name, address_line, city, state) VALUES ($1, $2, 'HE Teste', 'Rua B', 'Londrina', 'PR') RETURNING id`, [clientId, heId]);
  const unitHuId = unitHu.rows[0].id;
  const unitHeId = unitHe.rows[0].id;
  const eq = [];
  for (let i = 1; i <= 4; i++) {
    const result = await pool.query(`INSERT INTO equipment (unit_id, establishment_id, tag, model, criticality, sector) VALUES ($1, $2, $3, 'Split', $4, 'UTI') RETURNING id`, [unitHuId, huId, `F-TEST-${suffix}-${i}`, i === 1 ? 'ALTA' : i === 2 ? 'MEDIA' : 'BAIXA']);
    eq.push({ id: result.rows[0].id, establishment: 'HU' });
  }
  for (let i = 1; i <= 3; i++) {
    const result = await pool.query(`INSERT INTO equipment (unit_id, establishment_id, tag, model, criticality, sector) VALUES ($1, $2, $3, 'Split', 'MEDIA', 'Enfermaria') RETURNING id`, [unitHeId, heId, `E-TEST-${suffix}-${i}`]);
    eq.push({ id: result.rows[0].id, establishment: 'HE' });
  }
  // Papéis espelham a configuração real: HU tem equipe de higienização e HE a general.
  const teamHu = await pool.query(`INSERT INTO teams (company_id, establishment_id, name, capacity_minutes, role) VALUES ($1, $2, 'Equipe 1', 480, 'hygienization') RETURNING id`, [companyId, huId]);
  const teamHe = await pool.query(`INSERT INTO teams (company_id, establishment_id, name, capacity_minutes, role) VALUES ($1, $2, 'Equipe 4', 120, 'general') RETURNING id`, [companyId, heId]);
  const teamHuId = teamHu.rows[0].id;
  const teamHeId = teamHe.rows[0].id;
  await pool.query(`INSERT INTO users (company_id, full_name, email, role, password_hash, email_verified_at) VALUES ($1, 'Admin Teste', $2, 'admin', $3, now())`, [companyId, `admin-${suffix}@test.local`, hashPassword('SenhaTeste123')]);
  await pool.query(`INSERT INTO users (company_id, full_name, email, role, password_hash, email_verified_at, establishment_id, team_id) VALUES ($1, 'Administrador AEHU', $2, 'admin_financial', $3, now(), $4, $5)`, [companyId, `tech-${suffix}@test.local`, hashPassword('SenhaTeste123'), heId, teamHeId]);
  return { companyId, suffix, unitHuId, unitHeId, eq, teamHuId, teamHeId, adminEmail: `admin-${suffix}@test.local`, aehuEmail: `tech-${suffix}@test.local`, huId, heId };
}

async function cleanup(fixture) {
  await pool.query(`DELETE FROM agenda_services WHERE equipment_id IN (SELECT id FROM equipment WHERE unit_id IN ($1, $2))`, [fixture.unitHuId, fixture.unitHeId]);
  await pool.query(`DELETE FROM agenda_alerts WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM preventive_cycles WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM team_agenda_standards_history WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM team_agenda_standards WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM service_orders WHERE COALESCE(establishment_id, (SELECT u.establishment_id FROM units u WHERE u.id = unit_id)) IN ($1, $2)`, [fixture.huId, fixture.heId]);
  await pool.query(`DELETE FROM service_prices WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM users WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM teams WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM equipment WHERE unit_id IN ($1, $2)`, [fixture.unitHuId, fixture.unitHeId]);
  await pool.query(`DELETE FROM units WHERE id IN ($1, $2)`, [fixture.unitHuId, fixture.unitHeId]);
  await pool.query(`DELETE FROM clients WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM establishments WHERE company_id = $1`, [fixture.companyId]);
  await pool.query(`DELETE FROM companies WHERE id = $1`, [fixture.companyId]);
}

async function login(server, email, password) {
  const address = server.address();
  const response = await fetch(`http://127.0.0.1:${address.port}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const body = await response.json();
  return body.token;
}

async function start(t, fixture) {
  const server = createServer();
  t.after(async () => {
    await cleanup(fixture);
    await new Promise((resolve) => server.close(resolve));
  });
  await new Promise((resolve) => server.listen(0, resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const adminToken = await login(server, fixture.adminEmail, 'SenhaTeste123');
  const aehuToken = await login(server, fixture.aehuEmail, 'SenhaTeste123');
  return { base, adminToken, aehuToken };
}

const headers = (token) => ({ 'content-type': 'application/json', authorization: `Bearer ${token}` });

async function api(base, token, path, method = 'GET', body = null) {
  const response = await fetch(`${base}${path}`, { method, headers: headers(token), body: body ? JSON.stringify(body) : undefined });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, ...data };
}

test('plano mensal: 1ª geração do mês reserva as higienizações do mês e não duplica', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);

  // 1. Estado frio (nada executado): 4 máquinas HU + 3 HE são candidatas à
  //    higienização do mês. HU (5/dia) comporta as 4 no dia; HE (1/dia) espalha
  //    pelos dias 14, 15 e 16. No dia 14 a fatia é 4 HU + 1 HE, só higienização
  //    (filtro suprimido no mês da 1ª higienização — anti-2x).
  const generated = await api(base, adminToken, '/agenda/generate', 'POST', { date: DATE });
  assert.equal(generated.status, 200);
  assert.ok(generated.teams.length >= 2);
  const dayOrders = generated.orders.filter((order) => order.status !== 'completed');
  assert.equal(dayOrders.length, 5, `fatia do dia 14 = 4 HU + 1 HE, veio ${dayOrders.length}`);
  assert.ok(dayOrders.every((order) => order.serviceType === 'hygienization'), 'frio: só higienização no mês da 1ª');
  const huTeamOrders = dayOrders.filter((order) => String(order.teamId) === String(fixture.teamHuId));
  const heTeamOrders = dayOrders.filter((order) => String(order.teamId) === String(fixture.teamHeId));
  assert.equal(huTeamOrders.length, 4);
  assert.equal(heTeamOrders.length, 1);

  // 2. Regenerar a mesma data não duplica: reservas existentes não entram de novo.
  const second = await api(base, adminToken, '/agenda/generate', 'POST', { date: DATE });
  assert.equal(second.status, 200);
  const secondDay = second.orders.filter((order) => order.status !== 'completed');
  assert.equal(secondDay.length, 5, 'regerar não pode duplicar a fatia do dia');
  const keys = (orders) => new Set(orders.map((order) => `${order.equipmentId}:${order.serviceType}`));
  const allKeys = keys(dayOrders);
  assert.equal(keys(secondDay).size, allKeys.size, 'sem novas combinações máquina/serviço');

  // 3. Higienizações do restante do mês ficaram reservadas nos dias úteis seguintes.
  const allOpen = await pool.query(`SELECT COUNT(*)::int AS total FROM agenda_services ag JOIN equipment eq ON eq.id = ag.equipment_id JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id WHERE c.company_id = $1 AND ag.status IN ('planned', 'scheduled', 'in_progress')`, [fixture.companyId]);
  assert.equal(allOpen.rows[0].total, 7, 'mês inteiro reservado: 4 HU + 3 HE');
});

test('fluxo diário: concluir da própria equipe, escopo do administrador AEHU e anti-repetição', async (t) => {
  const fixture = await seed();
  const { base, adminToken, aehuToken } = await start(t, fixture);

  await api(base, adminToken, '/agenda/generate', 'POST', { date: DATE });
  const agenda = await api(base, adminToken, `/agenda?date=${DATE}`);
  const orders = agenda.orders.filter((order) => order.status !== 'completed');
  const heOrder = orders.find((order) => String(order.teamId) === String(fixture.teamHeId));
  const huOrder = orders.find((order) => String(order.teamId) === String(fixture.teamHuId));
  assert.ok(heOrder && huOrder);

  // 1. Administrador AEHU conclui ordem do seu estabelecimento.
  const done = await api(base, aehuToken, `/agenda/services/${heOrder.id}/complete?source=agenda`, 'POST');
  assert.equal(done.completed, true);

  // 2. Administrador AEHU não conclui ordem do HU.
  const forbidden = await api(base, aehuToken, `/agenda/services/${huOrder.id}/complete?source=agenda`, 'POST');
  assert.equal(forbidden.error, 'order_not_found_or_not_yours');

  // 3. Escopo: Administrador AEHU só vê ordens do AEHU.
  const aehuAgenda = await api(base, aehuToken, `/agenda?date=${DATE}`);
  const aehuTeamIds = [...new Set(aehuAgenda.orders.map((order) => order.teamId))];
  assert.ok(aehuTeamIds.every((id) => String(id) === String(fixture.teamHeId)), 'Administrador AEHU só vê sua unidade');

  // 4. Dia seguinte: a máquina HE concluída não volta a vencer.
  const nextDay = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-15' });
  const redone = nextDay.orders.filter((order) => String(order.equipmentId) === String(heOrder.equipmentId) && order.status !== 'completed');
  assert.equal(redone.length, 0, 'máquina concluída não volta no dia seguinte');
});

test('alerta de apoio HE dispara quando a reserva mensal não comporta e a aprovação transfere', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);

  // Capacidade do AEHU: equipe 4 com 120 min → 1 higienização/dia. Setembro/2026
  // tem folga para as 3 máquinas HE. Para forçar o alerta, geramos o mês numa
  // data com menos dias úteis restantes (30/09): só o dia 30 está disponível →
  // 2 das 3 HE não cabem na reserva → overflow + alerta.
  const generated = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-30' });
  assert.equal(generated.status, 200);
  assert.ok(generated.alert, 'esperava alerta de apoio HE (overflow na reserva mensal)');
  assert.equal(generated.alert.surplus.length, 2, '2 máquinas HE ficaram sem reserva no mês');

  // 1. Alerta aberto listado para o admin.
  const alerts = await api(base, adminToken, '/agenda/alerts');
  const targetAlert = alerts.alerts.find((alert) => String(alert.targetDate).slice(0, 10) === '2026-09-30');
  assert.ok(targetAlert, 'alerta do dia alvo presente');

  // 2. Aprovar transfere o surplus para a equipe do HU (papel cobre higienização).
  const approved = await api(base, adminToken, `/agenda/alerts/${targetAlert.id}/approve`, 'POST', { teamId: fixture.teamHuId });
  assert.equal(approved.approved, true);

  // 3. Alerta some da lista de abertos e as ordens transferidas aparecem no dia.
  const afterApprove = await api(base, adminToken, '/agenda/alerts');
  assert.ok(!afterApprove.alerts.some((alert) => String(alert.targetDate).slice(0, 10) === '2026-09-30'), 'alerta aprovado some da lista');
  const agenda = await api(base, adminToken, '/agenda?date=2026-09-30');
  const transferred = agenda.orders.filter((order) => String(order.teamId) === String(fixture.teamHuId) && String(order.equipmentId) !== String(fixture.eq[0].id) && String(order.equipmentId) !== String(fixture.eq[1].id) && String(order.equipmentId) !== String(fixture.eq[2].id) && String(order.equipmentId) !== String(fixture.eq[3].id));
  assert.ok(transferred.length >= 2, 'ordens das máquinas HE transferidas para a equipe do HU');
});

test('admin remove uma ordem e limpa a agenda (dia e tudo)', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);

  const day1 = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-09' });
  const orders1 = day1.orders.filter((order) => order.status !== 'completed');
  assert.ok(orders1.length > 0, 'geração criou ordens');

  // 1. Remove uma única ordem.
  const target = orders1[0];
  const removed = await api(base, adminToken, `/agenda/services/${target.id}?source=agenda`, 'DELETE');
  assert.equal(removed.removed, true);
  const afterRemove = await api(base, adminToken, '/agenda?date=2026-09-09');
  assert.ok(!afterRemove.orders.some((order) => String(order.id) === String(target.id)), 'ordem removida some da lista');

  // 2. Limpa o dia 09/09 inteiro (ordens abertas daquele dia).
  const clearDay = await api(base, adminToken, '/agenda?date=2026-09-09', 'DELETE');
  assert.ok(clearDay.removed >= 4, `limpeza do dia removeu ${clearDay.removed} ordens abertas do dia 09`);
  const dayAfter = await api(base, adminToken, '/agenda?date=2026-09-09');
  assert.equal(dayAfter.orders.filter((order) => order.status !== 'completed').length, 0, 'dia 09 sem ordens abertas');

  // 3. Limpa a agenda inteira (sobras dos dias seguintes).
  const clearAll = await api(base, adminToken, '/agenda', 'DELETE');
  assert.ok(clearAll.removed > 0, `limpeza total removeu ${clearAll.removed}`);
  const allAfter = await api(base, adminToken, '/agenda?date=2026-09-30');
  assert.equal(allAfter.orders.filter((order) => order.status !== 'completed').length, 0, 'agenda inteira limpa');
});

test('Administrador AEHU limpa apenas a própria agenda e não remove ordem do HU', async (t) => {
  const fixture = await seed();
  const { base, adminToken, aehuToken } = await start(t, fixture);

  const generated = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-11' });
  const huOrder = generated.orders.find((order) => String(order.teamId) === String(fixture.teamHuId));
  assert.ok(huOrder, 'há ordem da equipe HU para tentar remover');

  const forbidden = await api(base, aehuToken, `/agenda/services/${huOrder.id}?source=agenda`, 'DELETE');
  assert.equal(forbidden.error, 'order_not_found_or_not_yours');
  await api(base, aehuToken, '/agenda', 'DELETE');
  const remaining = await api(base, adminToken, '/agenda?date=2026-09-11');
  assert.ok(remaining.orders.some((order) => String(order.id) === String(huOrder.id)));
  assert.ok(!remaining.orders.some((order) => order.establishmentCode === 'AEHU' || order.establishmentCode === 'HE'));
});

test('modo desativado: ordens do dia saem da equipe e rolam sem duplicar', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);

  // 1. Geração normal em 08/09 (terça): HU agenda as 4 higienizações no dia.
  const first = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-08' });
  const huFirst = first.orders.filter((order) => String(order.teamId) === String(fixture.teamHuId) && order.status !== 'completed' && order.scheduledFor === '2026-09-08');
  assert.equal(huFirst.length, 4, 'HU com as 4 higienizações do dia 08');

  // 2. Regenera o mesmo dia com a equipe do HU desativada: as 4 ordens dela
  //    saem do dia e rolam para 09/09 (próximo dia útil), mantendo a equipe.
  const second = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-08', modes: { [fixture.teamHuId]: 'disabled' } });
  assert.equal(second.status, 200);
  const huOnDay = second.orders.filter((order) => String(order.teamId) === String(fixture.teamHuId) && order.status !== 'completed');
  assert.equal(huOnDay.length, 0, 'equipe desativada não aparece com ordens no dia 08');

  // 3. As ordens roladas aparecem na visão do dia 09 (scheduled_for <= 09).
  const agenda09 = await api(base, adminToken, '/agenda?date=2026-09-09');
  const huRolled = agenda09.orders.filter((order) => String(order.teamId) === String(fixture.teamHuId) && order.scheduledFor === '2026-09-09' && order.status !== 'completed');
  assert.equal(huRolled.length, 4, '4 higienizações do HU roladas para 09/09');

  // 4. Sem duplicação: continua 1 única higienização aberta por máquina (4 HU + 3 HE).
  const allOpen = await pool.query(`SELECT COUNT(*)::int AS total FROM agenda_services ag JOIN equipment eq ON eq.id = ag.equipment_id JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id WHERE c.company_id = $1 AND ag.service_type = 'hygienization' AND ag.status IN ('planned', 'scheduled', 'in_progress')`, [fixture.companyId]);
  assert.equal(allOpen.rows[0].total, 7, 'uma ordem por máquina, sem duplicar');

  // 5. Regenerar 08 sem desativar mantém as ordens já roladas (idempotência).
  const third = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-08' });
  const huThird = third.orders.filter((order) => String(order.teamId) === String(fixture.teamHuId) && order.status !== 'completed');
  assert.equal(huThird.length, 0, 'ordens roladas não voltam ao dia 08 nem duplicam');
});

test('backup: excedente de higienização vai para a equipe de filtro nos últimos dias úteis', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);

  // 2 máquinas HU extras (total 6 no HU) e uma equipe de filtro no HU
  // (espelhando o real: equipes 1-2 = filter). Gerando em 30/09 (último dia
  // útil do mês), a primary (higienização, 5/dia) comporta 5 das 6 → o
  // excedente vai para a equipe de filtro no dia 30.
  for (let i = 1; i <= 2; i++) {
    await pool.query(`INSERT INTO equipment (unit_id, establishment_id, tag, model, criticality, sector) VALUES ($1, $2, $3, 'Split', 'MEDIA', 'UTI') RETURNING id`, [fixture.unitHuId, fixture.huId, `F-EXTRA-${fixture.suffix}-${i}`]);
  }
  const filterTeam = await pool.query(`INSERT INTO teams (company_id, establishment_id, name, capacity_minutes, role) VALUES ($1, $2, 'Equipe Filtro', 480, 'filter') RETURNING id`, [fixture.companyId, fixture.huId]);
  const filterTeamId = filterTeam.rows[0].id;

  const generated = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-30' });
  assert.equal(generated.status, 200);
  const huHygieneOrders = generated.orders.filter((order) => String(order.teamId) === String(fixture.teamHuId) && order.status !== 'completed');
  const filterOrders = generated.orders.filter((order) => String(order.teamId) === String(filterTeamId) && order.status !== 'completed');
  assert.equal(huHygieneOrders.length, 5, 'primary (higienização) recebe a capacidade do dia 30');
  assert.equal(filterOrders.length, 1, 'excedente vai para a equipe de filtro no último dia útil');
  assert.ok(filterOrders.every((order) => order.scheduledFor === '2026-09-30'));

  // Regenerar não duplica: continua 1 ordem por máquina no mês (6 HU + 1 HE
  // que coube no dia 30 com a equipe general de 120 min = 7).
  const second = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-30' });
  const openHygiene = await pool.query(`SELECT COUNT(*)::int AS total FROM agenda_services ag JOIN equipment eq ON eq.id = ag.equipment_id JOIN units u ON u.id = eq.unit_id JOIN clients c ON c.id = u.client_id WHERE c.company_id = $1 AND ag.service_type = 'hygienization' AND ag.status IN ('planned', 'scheduled', 'in_progress')`, [fixture.companyId]);
  assert.equal(openHygiene.rows[0].total, 7, '7 higienizações abertas (6 HU + 1 HE), uma por máquina (sem duplicar)');
  assert.equal(second.orders.filter((order) => String(order.teamId) === String(filterTeamId) && order.status !== 'completed').length, 1);
});

test('gera agenda rejeita fim de semana', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);
  const response = await fetch(`${base}/agenda/generate`, { method: 'POST', headers: headers(adminToken), body: JSON.stringify({ date: '2026-09-06' }) });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.error, 'weekend_not_allowed');
});

test('feriado nacional: geração é recusada e a data aparece como não útil', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);

  // 07/09/2026 é feriado nacional (Independência) — o motor não gera nele.
  const response = await fetch(`${base}/agenda/generate`, { method: 'POST', headers: headers(adminToken), body: JSON.stringify({ date: '2026-09-07' }) });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.error, 'date_not_available');

  // O GET da data devolve o motivo (feriado nacional) para a tela avisar.
  const agenda = await api(base, adminToken, '/agenda?date=2026-09-07');
  assert.ok(agenda.blocked, 'data do feriado sinaliza dia não útil');
  assert.equal(agenda.blocked.source, 'holiday');
  assert.equal(agenda.orders.length, 0, 'sem ordens agendadas no feriado');
});

test('bloqueio manual: admin bloqueia uma data, o motor recusa e a liberação volta ao normal', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);

  // 1. Bloqueia 16/09 (quarta-feira útil) com motivo.
  const blocked = await api(base, adminToken, '/agenda/non-working', 'POST', { date: '2026-09-16', reason: 'Bloqueio de teste' });
  assert.equal(blocked.status, 201);
  assert.ok(blocked.day && blocked.day.id);

  // 2. A data aparece na lista de dias não úteis e o GET sinaliza o bloqueio.
  const list = await api(base, adminToken, '/agenda/non-working?from=2026-09-01&to=2026-09-30');
  assert.ok(list.days.some((day) => day.date === '2026-09-16' && day.source === 'manual'), 'bloqueio manual listado');
  const agenda = await api(base, adminToken, '/agenda?date=2026-09-16');
  assert.equal(agenda.blocked.source, 'manual');
  assert.equal(agenda.blocked.reason, 'Bloqueio de teste');

  // 3. Gerar nessa data é recusado.
  const denied = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-16' });
  assert.equal(denied.status, 400);
  assert.equal(denied.error, 'date_not_available');

  // 4. Remove o bloqueio e a data volta a ser gerável.
  const removed = await api(base, adminToken, `/agenda/non-working/${blocked.day.id}`, 'DELETE');
  assert.equal(removed.removed, true);
  const freed = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-16' });
  assert.equal(freed.status, 200, 'data liberada volta a ser gerada');
});

test('rolagem e reserva pulam feriado nacional no meio da semana', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);

  // Gera na quarta 09/09 com a equipe HU desativada: as ordens dela rolam para
  // o próximo dia útil sem cair no fim de semana seguinte (12/09 e 13/09).
  const generated = await api(base, adminToken, '/agenda/generate', 'POST', { date: '2026-09-09', modes: { [fixture.teamHuId]: 'disabled' } });
  assert.equal(generated.status, 200);
  const huOrders = generated.orders.filter((order) => String(order.teamId) === String(fixture.teamHuId) && order.status !== 'completed');
  assert.equal(huOrders.length, 0, 'equipe desativada não recebe ordens no dia');

  // As ordens HU do mês seguem reservadas nos dias úteis restantes de setembro
  // (o motor pula 12/09 e 13/09 por serem fim de semana).
  const agenda = await api(base, adminToken, '/agenda?date=2026-09-30');
  const huMonth = agenda.orders.filter((order) => String(order.teamId) === String(fixture.teamHuId) && order.status !== 'completed');
  assert.equal(huMonth.length, 4, '4 higienizações HU reservadas no mês');
  const onWeekend = huMonth.filter((order) => ['2026-09-12', '2026-09-13'].includes(order.scheduledFor));
  assert.equal(onWeekend.length, 0, 'nenhuma reserva cai no fim de semana');
});

test('gatilho corretivo: O.S. nova vai para a equipe corrective e cancela as higienizações dela na hora', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);

  // Preço ativo é pré-requisito do cadastro de O.S.
  await pool.query(`INSERT INTO service_prices (company_id, service_type, unit_price, active) VALUES ($1, 'corrective', 100, true)`, [fixture.companyId]);

  // Equipe 4 (corretiva) existe no HU, espelhando o cenário real.
  const teamCorrective = await pool.query(`INSERT INTO teams (company_id, establishment_id, name, capacity_minutes, role) VALUES ($1, $2, 'Equipe 4', 480, 'corrective') RETURNING id`, [fixture.companyId, fixture.huId]);

  // 1. Gera a agenda do dia e, em seguida, simula que a Equipe 4 já estava
  // com higienizações preventivas agendadas (cenário: agenda gerada antes de
  // existir corretiva — exatamente o caso do centro cirúrgico parar).
  const generated = await api(base, adminToken, '/agenda/generate', 'POST', { date: DATE });
  assert.equal(generated.status, 200);
  await pool.query(`UPDATE agenda_services SET team_id = $2, status = 'scheduled', scheduled_for = $3 WHERE equipment_id IN ($1, $4) AND service_type = 'hygienization' AND status IN ('planned', 'scheduled', 'in_progress')`, [fixture.eq[0].id, teamCorrective.rows[0].id, DATE, fixture.eq[1].id]);
  const before = await pool.query(`SELECT COUNT(*)::int AS total FROM agenda_services WHERE team_id = $1 AND service_type = 'hygienization' AND status IN ('planned', 'scheduled', 'in_progress')`, [teamCorrective.rows[0].id]);
  assert.equal(before.rows[0].total, 2, 'equipe corrective com 2 higienizações abertas antes da O.S.');

  // 2. Entra a O.S. corretiva do centro cirúrgico (cenário do usuário).
  const created = await api(base, adminToken, '/service-orders', 'POST', { requestNumber: `OS-${fixture.suffix}`, requestDate: DATE, priority: 'urgent', executionLocation: 'Centro Cirúrgico', serviceDescription: 'Ar-condicionado parou', serviceType: 'corrective', quantity: 1, establishmentId: fixture.huId, status: 'scheduled' });
  assert.equal(created.status, 201);
  assert.ok(created.correctiveTrigger, 'gatilho corretivo disparou');
  assert.equal(created.correctiveTrigger.assigned, true, 'O.S. atribuída à equipe corrective');
  assert.ok(created.correctiveTrigger.rolledOrders > 0, 'higienizações da equipe corrective roladas');

  // 3. A O.S. ficou vinculada à equipe corrective (team_name preenchido).
  const os = await pool.query(`SELECT team_name FROM service_orders WHERE id = $1`, [created.serviceOrder.id]);
  assert.ok(os.rows[0].team_name, 'O.S. com equipe executante atribuída');

  // 4. Regenerar a agenda: sem corretiva concluída, a equipe corrective NÃO
  // recebe novas higienizações (prioridade corretiva), e nada duplica.
  const after = await api(base, adminToken, '/agenda/generate', 'POST', { date: DATE });
  assert.equal(after.status, 200);
  const stillOpen = await pool.query(`SELECT COUNT(*)::int AS total FROM agenda_services ag JOIN teams tm ON tm.id = ag.team_id WHERE tm.company_id = $1 AND tm.role = 'corrective' AND ag.status IN ('planned', 'scheduled', 'in_progress')`, [fixture.companyId]);
  assert.equal(stillOpen.rows[0].total, 0, 'equipe corrective sem preventiva aberta enquanto há corretiva');
});

test('padrões da agenda persistem por equipe e alimentam a geração automática', async (t) => {
  const fixture = await seed();
  const { base, adminToken } = await start(t, fixture);

  const initial = await api(base, adminToken, '/agenda/standards');
  assert.equal(initial.status, 200);
  const huStandard = initial.standards.find((standard) => String(standard.teamId) === String(fixture.teamHuId));
  assert.deepEqual(
    { filterCleaning: huStandard.filterCleaning, hygienization: huStandard.hygienization },
    { filterCleaning: 30, hygienization: 5 },
  );

  const saved = await api(base, adminToken, `/agenda/standards/${fixture.teamHuId}`, 'PUT', {
    filterCleaning: 12,
    hygienization: 2,
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.standard.filterCleaning, 12);
  assert.equal(saved.standard.hygienization, 2);

  const reloaded = await api(base, adminToken, '/agenda/standards');
  const persisted = reloaded.standards.find((standard) => String(standard.teamId) === String(fixture.teamHuId));
  assert.deepEqual(
    { filterCleaning: persisted.filterCleaning, hygienization: persisted.hygienization },
    { filterCleaning: 12, hygienization: 2 },
  );

  const generated = await api(base, adminToken, '/agenda/generate', 'POST', { date: DATE, scheduleMode: 'automatic' });
  const huOrders = generated.orders.filter((order) => String(order.teamId) === String(fixture.teamHuId) && order.serviceType === 'hygienization');
  assert.ok(huOrders.length <= 2, 'a preventina automática respeita o novo padrão da equipe');
});

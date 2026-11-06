(() => {
  const requestModal = document.querySelector('#modal');
  if (requestModal) requestModal.onclick = null;

  const equipmentInput = document.querySelector('input[name="equipmentIdentifier"]');
  const serviceType = document.querySelector('select[name="serviceType"]');
  const description = document.querySelector('textarea[name="serviceDescription"]');
  const form = document.querySelector('#order-form');
  if (!equipmentInput || !serviceType || !form) return;
  for (const [value, label] of [['air_curtain', 'Cortina de ar']]) {
    if (!serviceType.querySelector(`option[value="${value}"]`)) {
      serviceType.append(new Option(label, value));
    }
  }

  let equipmentCache = null;
  let currentHistory = [];
  const historyPanel = document.createElement('section');
  historyPanel.className = 'service-order-history';
  historyPanel.hidden = true;
  equipmentInput.closest('.field').after(historyPanel);

  const dateLabel = (value) => value ? new Date(value).toLocaleDateString('pt-BR') : '-';
  const detailsText = (row) => {
    const details = row.details || {};
    const answers = Array.isArray(details.checklistAnswers) ? details.checklistAnswers : [];
    const checklist = answers.map((answer) => `${answer.label || 'Item'}: ${answer.value ?? '-'}`).join(' · ');
    return [row.service_description || details.notes, checklist].filter(Boolean).join(' · ') || 'Sem descrição registrada.';
  };
  const render = () => {
    if (serviceType.value !== 'corrective' || !currentHistory.length) {
      historyPanel.hidden = true;
      return;
    }
    const latest = currentHistory[0];
    const from = new Date();
    from.setFullYear(from.getFullYear() - 1);
    const params = new URLSearchParams({ reportType: 'corrective', from: from.toISOString().slice(0, 10), to: new Date().toISOString().slice(0, 10), equipmentId: String(latest.equipment_id) });
    historyPanel.hidden = false;
    historyPanel.innerHTML = `<div class="service-order-history-head"><div><strong>Ficha da última corretiva</strong><small>Consulte antes de abrir uma nova solicitação.</small></div><a href="./relatorios.html?${params}" target="_blank" rel="noopener">Abrir ficha completa</a></div><div class="service-order-history-card"><p><b>O.S. ${esc(latest.request_number || latest.source_id || '-')}</b> · ${dateLabel(latest.performed_at)} · ${esc(statusLabel(latest.status || '-'))}</p><p>${esc(detailsText(latest))}</p><p><b>Equipe:</b> ${esc(latest.resolved_team_name || latest.team_name || '-')} · <b>Local:</b> ${esc(latest.location || latest.unit_name || '-')}</p><div class="service-order-history-actions"><button type="button" class="secondary" data-copy-description>Usar descrição anterior</button><span>Verifique a ficha completa antes de decidir.</span></div></div>`;
    historyPanel.querySelector('[data-copy-description]').onclick = () => { description.value = detailsText(latest); description.focus(); };
  };
  async function loadHistory() {
    if (serviceType.value !== 'corrective' || !equipmentInput.value.trim()) { currentHistory = []; render(); return; }
    try {
      equipmentCache ||= (await request('/equipment')).equipment || [];
      const identifier = equipmentInput.value.trim().toLocaleLowerCase('pt-BR');
      const equipment = equipmentCache.find((item) => [item.fuel, item.qr_code].some((value) => String(value || '').trim().toLocaleLowerCase('pt-BR') === identifier));
      if (!equipment) { currentHistory = []; render(); return; }
      const from = new Date();
      from.setFullYear(from.getFullYear() - 1);
      const params = new URLSearchParams({ reportType: 'corrective', from: from.toISOString().slice(0, 10), to: new Date().toISOString().slice(0, 10), equipmentId: String(equipment.id) });
      currentHistory = (await request(`/reports?${params}`)).rows || [];
      render();
    } catch { currentHistory = []; render(); }
  }
  equipmentInput.addEventListener('blur', loadHistory);
  serviceType.addEventListener('change', loadHistory);
  document.querySelector('#new-request')?.addEventListener('click', () => { currentHistory = []; historyPanel.hidden = true; });
})();

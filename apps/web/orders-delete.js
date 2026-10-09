const ordersList = document.querySelector('#list');

function addDeleteButtons() {
  if (!ordersList || typeof orders === 'undefined') return;
  ordersList.querySelectorAll('tr').forEach((row) => {
    const number = row.querySelector('td strong')?.textContent.trim();
    const order = orders.find((item) => String(item.request_number || '') === number);
    const actionCell = row.lastElementChild;
    if (!order || !actionCell || actionCell.querySelector('[data-delete]')) return;
    const editButton = actionCell.querySelector('[data-open]');
    if (editButton) { editButton.dataset.edit = order.id; editButton.textContent = 'Editar'; }
    const button = document.createElement('button');
    button.className = 'delete-order';
    button.type = 'button';
    button.dataset.delete = order.id;
    button.title = 'Apagar solicitação';
    button.textContent = 'Apagar';
    actionCell.append(button);
  });
}

new MutationObserver(addDeleteButtons).observe(ordersList, { childList: true, subtree: true });

const orderForm = document.querySelector('#order-form');
orderForm?.querySelector('[name="teamName"]')?.closest('.field')?.remove();
const originalSubmit = orderForm?.onsubmit;
const fieldNames = ['requestNumber', 'requestDate', 'equipmentIdentifier', 'priority', 'serviceCode', 'serviceType', 'quantity', 'requestingOrg', 'requesterName', 'requesterContact', 'requesterEmail', 'situation', 'executionLocation', 'serviceDescription', 'teamName', 'teamId', 'technicianName', 'technicianPhone', 'dispatchStatus', 'status', 'assignedTo'];

function editOrder(order) {
  if (!orderForm || typeof openModal !== 'function') return;
  openModal();
  orderForm.dataset.editId = order.id;
  document.querySelector('#modal-title').textContent = 'Editar solicitação';
  fieldNames.forEach((name) => {
    const field = orderForm.elements[name];
    if (!field) return;
    const value = order[name.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)] ?? '';
    if (name === 'teamId' && value && !field.querySelector(`option[value="${value}"]`)) field.add(new Option(order.team_name || `Equipe ${value}`, value));
    field.value = name === 'requestDate' ? String(value).slice(0, 10) : name === 'teamId' && order.team_assignment_source !== 'manual' ? '' : value;
  });
  orderForm.elements.serviceType.dispatchEvent(new Event('change'));
  if (typeof updatePricePreview === 'function') updatePricePreview();
}

if (orderForm && originalSubmit) orderForm.onsubmit = async (event) => {
  event.preventDefault();
  const message = document.querySelector('#message');
  try {
    if (!orderForm.dataset.editId) {
      const data = await request('/service-orders', { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(orderForm))) });
      await load();
      if (!data.assignedTeam) {
        orderForm.dataset.editId = data.serviceOrder.id;
        document.querySelector('#modal-title').textContent = 'Editar solicitação';
        message.hidden = false;
        message.textContent = 'Solicitação salva, mas nenhuma equipe compatível foi encontrada. Selecione uma equipe para enviar ao APK.';
        return;
      }
      closeModal();
      orderForm.reset();
      return;
    }
    await request('/service-orders', { method: 'PUT', body: JSON.stringify({ id: Number(orderForm.dataset.editId), ...Object.fromEntries(new FormData(orderForm)) }) });
    delete orderForm.dataset.editId;
    closeModal();
    await load();
  } catch (error) {
    message.hidden = false;
    message.textContent = error.message;
  }
};

document.querySelector('#new-request')?.addEventListener('click', () => {
  if (orderForm) delete orderForm.dataset.editId;
  const title = document.querySelector('#modal-title');
  if (title) title.textContent = 'Nova solicitação';
});

ordersList?.addEventListener('click', async (event) => {
  const editButton = event.target.closest('[data-edit]');
  if (editButton) {
    const order = orders.find((item) => String(item.id) === editButton.dataset.edit);
    if (order) editOrder(order);
    return;
  }
  const deleteButton = event.target.closest('[data-delete]');
  if (!deleteButton || typeof request !== 'function' || typeof load !== 'function') return;
  const order = orders.find((item) => String(item.id) === deleteButton.dataset.delete);
  if (!order || !confirm(`Apagar a O.S. ${order.request_number || ''}? Essa ação não pode ser desfeita.`)) return;
  try { await request(`/service-orders/${deleteButton.dataset.delete}`, { method: 'DELETE' }); await load(); } catch (error) { alert(error.message); }
});

const updatedLabel = document.querySelector('#updated');
if (updatedLabel && typeof request === 'function' && typeof render === 'function' && token) {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, options = {}) => {
    const method = (options.method || input?.method || 'GET').toUpperCase();
    return nativeFetch(input, {
      ...options,
      ...(method === 'GET' ? { cache: 'no-store' } : {}),
    });
  };

  let refreshing = false;
  async function refreshOrders() {
    if (refreshing || document.visibilityState !== 'visible') return;
    refreshing = true;
    try {
      const data = await request('/service-orders');
      const latestOrders = data.serviceOrders || [];
      if (JSON.stringify(latestOrders) !== JSON.stringify(orders)) {
        orders = latestOrders;
        render();
        updatedLabel.textContent = 'Atualizado agora';
      }
      if (Number.isFinite(data.completedThisMonth)) {
        document.querySelector('#done-count').textContent = data.completedThisMonth;
      }
    } catch {
      // Mantém os dados atuais e tenta novamente na próxima atualização.
    } finally {
      refreshing = false;
    }
  }

  window.setInterval(refreshOrders, 15000);
  window.addEventListener('focus', refreshOrders);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshOrders();
  });
}

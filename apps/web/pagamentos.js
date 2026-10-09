const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
const labels = { filter_cleaning: 'Limpeza de filtros', hygienization: 'Higienização', condenser_cleaning: 'Preventiva - evaporadora e condensadora', corrective: 'Corretiva', duct: 'Duto', exhaust: 'Exaustão', pressure: 'Pressão', air_quality: 'Qualidade do ar', air_curtain: 'Cortina de ar', movement: 'Movimentação' };
const serviceCatalog = Object.entries(labels);
const api = async (path, options = {}) => { const response = await fetch(apiUrl + path, { ...options, headers: { authorization: `Bearer ${token}`, ...(options.body ? { 'content-type': 'application/json' } : {}) } }); const data = await response.json().catch(() => ({})); if (!response.ok) throw Error(data.error || 'Não foi possível concluir.'); return data; };
const money = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const monthNow = () => new Date().toISOString().slice(0, 7);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));
let prices = []; let closingSummary = null;
function injectClosingPanel() { if (document.querySelector('.finance-closing')) return; const panel = document.querySelector('.equipment-panel'); if (!panel) return; panel.insertAdjacentHTML('afterend', `<section class="finance-closing"><div class="finance-closing__head"><div><h2>Fechamento mensal</h2><p>Confira os serviços concluídos e prepare o demonstrativo para pagamento.</p></div><div class="finance-closing__actions"><label>Competência<input id="closing-month" type="month" value="${monthNow()}"></label><button id="calculate-closing" class="primary">Calcular fechamento</button><button id="download-closing-pdf" class="secondary" disabled>Gerar PDF</button></div></div><div class="finance-closing__cards"><div><span>Serviços concluídos</span><strong id="closing-count">0</strong></div><div><span>Valor total do mês</span><strong id="closing-total">R$ 0,00</strong></div><div><span>Registros para conferência</span><strong id="closing-warnings">0</strong></div></div><div class="finance-closing__preview"><div class="finance-closing__title"><div><h3 id="closing-title">Serviços por tipo</h3></div><span id="closing-message"></span></div><div class="table-scroll"><table><thead><tr><th>Serviço</th><th>Quantidade</th><th>Valor unitário</th><th>Subtotal</th></tr></thead><tbody id="closing-services"><tr><td colspan="4" class="empty">Calcule o fechamento para visualizar os serviços.</td></tr></tbody><tfoot><tr><th>Total geral</th><th id="closing-footer-count">0</th><th></th><th id="closing-footer-total">R$ 0,00</th></tr></tfoot></table></div></div></section>`); document.querySelector('#calculate-closing').addEventListener('click', calculateClosing); document.querySelector('#download-closing-pdf').addEventListener('click', downloadClosingPdf); }
function renderClosing(summary) { closingSummary = summary; document.querySelector('#closing-title').textContent = `Fechamento de ${summary.monthLabel}`; document.querySelector('#closing-count').textContent = summary.totalQuantity; document.querySelector('#closing-total').textContent = money(summary.totalValue); document.querySelector('#closing-warnings').textContent = summary.warnings.legacyPriceCount + summary.warnings.missingPriceCount; document.querySelector('#closing-footer-count').textContent = summary.totalQuantity; document.querySelector('#closing-footer-total').textContent = money(summary.totalValue); document.querySelector('#closing-services').innerHTML = summary.services.map((service) => `<tr class="${service.quantity ? '' : 'is-zero'}"><td><strong>${escapeHtml(service.label)}</strong>${service.legacyPriceCount ? '<small>Preço recuperado da tabela atual</small>' : ''}</td><td>${service.quantity}</td><td>${service.unitPrice == null ? (service.unitPriceLabel || '-') : money(service.unitPrice)}</td><td>${money(service.subtotal)}</td></tr>`).join(''); document.querySelector('#closing-message').textContent = summary.warnings.missingPriceCount ? 'Existem registros sem preço para conferência.' : 'Valores históricos aplicados.'; document.querySelector('#download-closing-pdf').disabled = false; }
async function calculateClosing() { const button = document.querySelector('#calculate-closing'); const month = document.querySelector('#closing-month').value; if (!month) return; button.disabled = true; try { renderClosing(await api(`/financial/monthly-summary?month=${encodeURIComponent(month)}`)); } catch (error) { document.querySelector('#closing-message').textContent = error.message; } finally { button.disabled = false; } }
async function downloadClosingPdf() { if (!closingSummary) return; const response = await fetch(`${apiUrl}/financial/monthly-summary/pdf?month=${encodeURIComponent(closingSummary.month)}`, { headers: { authorization: `Bearer ${token}` } }); if (!response.ok) throw Error('Não foi possível gerar o PDF.'); const blob = await response.blob(); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `fechamento-${closingSummary.month}.pdf`; link.click(); URL.revokeObjectURL(link.href); }
const isDemoPrice = (price) => String(price?.provider_name || '').toUpperCase().startsWith('VALOR FICTÍCIO');
function renderPrices() {
  const byType = new Map(prices.map((price) => [price.service_type, price]));
  document.querySelector('#prices').innerHTML = serviceCatalog.map(([serviceType, label]) => {
    const price = byType.get(serviceType);
    const hasPrice = price && !isDemoPrice(price) && price.unit_price != null;
    const amount = hasPrice ? Number(price.unit_price).toFixed(2) : '';
    const provider = hasPrice ? price.provider_name || '' : '';
    const active = price?.active !== false;
    return `<tr data-service-row="${serviceType}">
      <td data-label="Serviço"><strong>${escapeHtml(label)}</strong></td>
      <td data-label="Valor unitário"><label class="price-input"><span aria-hidden="true">R$</span><input name="unitPrice" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0,00" value="${amount}" aria-label="Valor unitário para ${escapeHtml(label)}" required></label></td>
      <td data-label="Empresa responsável"><input class="provider-input" name="providerName" type="text" value="${escapeHtml(provider)}" placeholder="Empresa responsável" aria-label="Empresa responsável por ${escapeHtml(label)}"></td>
      <td data-label="Status"><label class="status-select-label"><span class="sr-only">Status de ${escapeHtml(label)}</span><select name="active" aria-label="Status de ${escapeHtml(label)}"><option value="true" ${active ? 'selected' : ''}>Ativo</option><option value="false" ${!active ? 'selected' : ''}>Inativo</option></select></label>${!hasPrice ? '<span class="price-status is-pending">Definir valor</span>' : ''}</td>
      <td data-label="Ação"><div class="price-row-action"><button class="primary" type="button" data-save-price="${serviceType}">Salvar</button><span class="price-row-feedback" data-price-feedback="${serviceType}" aria-live="polite"></span></div></td>
    </tr>`;
  }).join('');
}
async function load() {
  const feedback = document.querySelector('#prices-feedback');
  feedback.hidden = false;
  feedback.classList.add('is-loading');
  feedback.textContent = 'Carregando valores salvos…';
  try {
    const data = await api('/service-prices');
    prices = Array.isArray(data.prices) ? data.prices : [];
    feedback.hidden = true;
  } catch (error) {
    feedback.classList.remove('is-loading');
    feedback.classList.add('is-error');
    feedback.textContent = error.message === 'forbidden'
      ? 'Seu perfil não pode consultar os preços. Entre com uma conta financeira.'
      : 'Não foi possível carregar os valores salvos. Verifique a conexão e tente novamente.';
  }
  renderPrices();
}
document.querySelector('#prices').addEventListener('click', async (event) => {
  const button = event.target.closest('[data-save-price]');
  if (!button) return;
  const serviceType = button.dataset.savePrice;
  const row = button.closest('[data-service-row]');
  const feedback = row.querySelector('[data-price-feedback]');
  const rawPrice = row.querySelector('[name="unitPrice"]').value.trim();
  const unitPrice = Number(rawPrice);
  if (!rawPrice || !Number.isFinite(unitPrice) || unitPrice < 0) {
    feedback.classList.add('is-error');
    feedback.textContent = 'Informe um valor igual ou maior que zero.';
    row.querySelector('[name="unitPrice"]').focus();
    return;
  }
  button.disabled = true;
  button.textContent = 'Salvando…';
  feedback.classList.remove('is-error');
  feedback.textContent = '';
  try {
    const data = await api('/service-prices', {
      method: 'PUT',
      body: JSON.stringify({
        serviceType,
        unitPrice,
        providerName: row.querySelector('[name="providerName"]').value,
        active: row.querySelector('[name="active"]').value === 'true',
      }),
    });
    prices = [...prices.filter((price) => price.service_type !== serviceType), data.price];
    row.querySelector('[name="unitPrice"]').value = Number(data.price.unit_price).toFixed(2);
    row.querySelector('[name="providerName"]').value = data.price.provider_name || '';
    row.querySelector('[name="active"]').value = data.price.active === false ? 'false' : 'true';
    button.disabled = false;
    button.textContent = 'Salvar';
    feedback.classList.remove('is-error');
    feedback.textContent = 'Valor salvo.';
  } catch (error) {
    button.disabled = false;
    button.textContent = 'Salvar';
    feedback.classList.add('is-error');
    feedback.textContent = error.message === 'forbidden'
      ? 'Seu perfil não pode alterar preços. Entre com uma conta financeira.'
      : 'Não foi possível salvar. Verifique a conexão e tente novamente.';
  }
});
injectClosingPanel();
renderPrices();
load();

const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
const labels = { filter_cleaning: 'Limpeza de filtros', hygienization: 'Higienização', condenser_cleaning: 'Preventiva - evaporadora e condensadora', corrective: 'Corretiva', duct: 'Duto', exhaust: 'Exaustão', pressure: 'Pressão', air_quality: 'Qualidade do ar', air_curtain: 'Cortina de ar', movement: 'Movimentação' };
const serviceCatalog = Object.entries(labels);
const api = async (path, options = {}) => { const response = await fetch(apiUrl + path, { ...options, headers: { authorization: `Bearer ${token}`, ...(options.body ? { 'content-type': 'application/json' } : {}) } }); const data = await response.json().catch(() => ({})); if (!response.ok) throw Error(data.error || 'Não foi possível concluir.'); return data; };
const money = (value) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const monthNow = () => new Date().toISOString().slice(0, 7);
const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' }[char]));
let prices = []; let closingSummary = null; let companyTradeName = '';
function injectClosingPanel() { if (document.querySelector('.finance-closing')) return; const anchor = document.querySelector('.finance-closing-anchor'); if (!anchor) return; anchor.outerHTML = `<section class="finance-closing"><div class="finance-closing__head"><div><h2>Fechamento mensal</h2><p>Confira os serviços concluídos e prepare o demonstrativo para pagamento.</p></div><div class="finance-closing__actions"><label>Competência<input id="closing-month" type="month" value="${monthNow()}"></label><button id="calculate-closing" class="primary">Calcular fechamento</button><button id="download-closing-pdf" class="secondary" disabled>Gerar PDF</button></div></div><div class="finance-closing__cards"><div><span>Serviços concluídos</span><strong id="closing-count">0</strong></div><div><span>Valor total do mês</span><strong id="closing-total">R$ 0,00</strong></div><div><span>Registros para conferência</span><strong id="closing-warnings">0</strong></div></div><div class="finance-closing__preview"><div class="finance-closing__title"><div><h3 id="closing-title">Serviços por tipo</h3></div><span id="closing-message"></span></div><div class="table-scroll"><table><thead><tr><th>Serviço</th><th>Quantidade</th><th>Valor unitário</th><th>Subtotal</th></tr></thead><tbody id="closing-services"><tr><td colspan="4" class="empty">Calcule o fechamento para visualizar os serviços.</td></tr></tbody><tfoot><tr><th>Total geral</th><th id="closing-footer-count">0</th><th></th><th id="closing-footer-total">R$ 0,00</th></tr></tfoot></table></div></div></section>`; document.querySelector('#calculate-closing').addEventListener('click', calculateClosing); document.querySelector('#download-closing-pdf').addEventListener('click', downloadClosingPdf); }
function renderClosing(summary) { closingSummary = summary; document.querySelector('#closing-title').textContent = `Fechamento de ${summary.monthLabel}`; document.querySelector('#closing-count').textContent = summary.totalQuantity; document.querySelector('#closing-total').textContent = money(summary.totalValue); document.querySelector('#closing-warnings').textContent = summary.warnings.legacyPriceCount + summary.warnings.missingPriceCount; document.querySelector('#closing-footer-count').textContent = summary.totalQuantity; document.querySelector('#closing-footer-total').textContent = money(summary.totalValue); document.querySelector('#closing-services').innerHTML = summary.services.map((service) => `<tr class="${service.quantity ? '' : 'is-zero'}"><td><strong>${escapeHtml(service.label)}</strong>${service.legacyPriceCount ? '<small>Preço recuperado da tabela atual</small>' : ''}</td><td>${service.quantity}</td><td>${service.unitPrice == null ? (service.unitPriceLabel || '-') : money(service.unitPrice)}</td><td>${money(service.subtotal)}</td></tr>`).join(''); document.querySelector('#closing-message').textContent = summary.warnings.missingPriceCount ? 'Existem registros sem preço para conferência.' : 'Valores aplicados ao fechamento.'; document.querySelector('#download-closing-pdf').disabled = false; }
async function calculateClosing() { const button = document.querySelector('#calculate-closing'); const month = document.querySelector('#closing-month').value; if (!month) return; button.disabled = true; try { renderClosing(await api(`/financial/monthly-summary?month=${encodeURIComponent(month)}`)); } catch (error) { document.querySelector('#closing-message').textContent = error.message; } finally { button.disabled = false; } }
async function downloadClosingPdf() { if (!closingSummary) return; const response = await fetch(`${apiUrl}/financial/monthly-summary/pdf?month=${encodeURIComponent(closingSummary.month)}`, { headers: { authorization: `Bearer ${token}` } }); if (!response.ok) throw Error('Não foi possível gerar o PDF.'); const blob = await response.blob(); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = `fechamento-${closingSummary.month}.pdf`; link.click(); URL.revokeObjectURL(link.href); }
const isDemoPrice = (price) => String(price?.provider_name || '').toUpperCase().startsWith('VALOR FICTÍCIO');
function renderPrices() {
  const byType = new Map(prices.map((price) => [price.service_type, price]));
  document.querySelector('#prices').innerHTML = serviceCatalog.map(([serviceType, label]) => {
    const price = byType.get(serviceType);
    const hasPrice = price && !isDemoPrice(price) && price.unit_price != null;
    const amount = hasPrice ? Number(price.unit_price).toFixed(2) : '';
    const active = price?.active !== false;
    return `<tr data-service-row="${serviceType}">
      <td data-label="Serviço"><strong>${escapeHtml(label)}</strong></td>
      <td data-label="Valor unitário"><label class="price-input"><span aria-hidden="true">R$</span><input name="unitPrice" type="number" min="0" step="0.01" inputmode="decimal" placeholder="0,00" value="${amount}" aria-label="Valor unitário para ${escapeHtml(label)}" required></label></td>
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
async function loadCompanyProfile() {
  const name = document.querySelector('#company-trade-name');
  const message = document.querySelector('#company-profile-message');
  try {
    const profile = await api('/company-profile');
    companyTradeName = String(profile.company?.trade_name || '').trim();
    name.textContent = companyTradeName || 'Nome fantasia não cadastrado';
    if (!companyTradeName) message.innerHTML = 'Cadastre a empresa vencedora em <a href="./empresas.html">Documentos</a>.';
  } catch (_) {
    name.textContent = 'Não foi possível carregar';
    message.innerHTML = 'Confira o cadastro em <a href="./empresas.html">Documentos</a>.';
  }
}
let lastFocusedElement = null;
function openPricePanel() { const panel = document.querySelector('#price-drawer'); lastFocusedElement = document.activeElement; panel.hidden = false; document.body.classList.add('price-panel-open'); document.querySelector('.price-drawer__close').focus(); }
function closePricePanel() { const panel = document.querySelector('#price-drawer'); if (panel.hidden) return; panel.hidden = true; document.body.classList.remove('price-panel-open'); lastFocusedElement?.focus(); }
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
  if (!companyTradeName) {
    feedback.classList.add('is-error');
    feedback.textContent = 'Cadastre o Nome fantasia da contratada em Documentos antes de salvar.';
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
        providerName: companyTradeName,
        active: row.querySelector('[name="active"]').value === 'true',
      }),
    });
    prices = [...prices.filter((price) => price.service_type !== serviceType), data.price];
    row.querySelector('[name="unitPrice"]').value = Number(data.price.unit_price).toFixed(2);
    row.querySelector('[name="active"]').value = data.price.active === false ? 'false' : 'true';
    row.querySelector('.price-status')?.remove();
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
document.querySelector('#open-prices').addEventListener('click', openPricePanel);
document.querySelectorAll('[data-close-prices]').forEach((button) => button.addEventListener('click', closePricePanel));
document.addEventListener('keydown', (event) => {
  const panel = document.querySelector('#price-drawer');
  if (panel.hidden) return;
  if (event.key === 'Escape') { closePricePanel(); return; }
  if (event.key !== 'Tab') return;
  const focusable = [...panel.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href]')];
  if (!focusable.length) return;
  if (event.shiftKey && document.activeElement === focusable[0]) { event.preventDefault(); focusable.at(-1).focus(); }
  else if (!event.shiftKey && document.activeElement === focusable.at(-1)) { event.preventDefault(); focusable[0].focus(); }
});
injectClosingPanel();
renderPrices();
load();
loadCompanyProfile();


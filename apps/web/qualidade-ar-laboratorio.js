const API = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const token = new URLSearchParams(location.search).get('token') || '';
const card = document.querySelector('#sample-card');
const message = document.querySelector('#lab-message');
const esc = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

async function load() {
  if (!token) throw new Error('O endereço de envio está incompleto. Solicite um novo link à equipe.');
  const response = await fetch(`${API}/qai-lab/${encodeURIComponent(token)}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Este link não foi encontrado.');
  const unit = data.establishmentCode ? ` · ${data.establishmentCode}` : '';
  const local = data.roomName ? `${data.roomName}${unit}` : 'Amostra de qualidade do ar';
  card.innerHTML = `<dl><dt>Laboratório</dt><dd>${esc(data.laboratoryName || 'Laboratório cadastrado')}</dd><dt>Local</dt><dd>${esc(local)}</dd><dt>Identificação da amostra</dt><dd>${esc(data.sampleId || 'Não informada')}</dd></dl>${data.status === 'report_received'
    ? `<div class="qai-lab-received">Laudo recebido${data.reportName ? `: ${esc(data.reportName)}` : ''}. Obrigado.</div>`
    : '<form id="report-form"><label for="report-file">Laudo em PDF (máximo 8 MB)</label><input id="report-file" name="report" type="file" accept="application/pdf,.pdf" required><button type="submit">Enviar laudo</button></form>'}`;
  const form = document.querySelector('#report-form');
  if (form) form.addEventListener('submit', upload);
}

async function upload(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const file = form.report.files[0];
  if (!file || file.size > 8 * 1024 * 1024 || file.type !== 'application/pdf') {
    message.textContent = 'Selecione um arquivo PDF de até 8 MB.';
    message.className = 'qai-lab-message error';
    return;
  }
  const button = form.querySelector('button');
  button.disabled = true;
  message.textContent = 'Enviando…';
  try {
    const response = await fetch(`${API}/qai-lab/${encodeURIComponent(token)}`, { method: 'POST', body: new FormData(form) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Não foi possível enviar o PDF.');
    message.textContent = 'Laudo enviado com sucesso.';
    message.className = 'qai-lab-message';
    await load();
  } catch (error) {
    message.textContent = error.message;
    message.className = 'qai-lab-message error';
    button.disabled = false;
  }
}

load().catch((error) => {
  card.textContent = error.message;
  message.className = 'qai-lab-message error';
});

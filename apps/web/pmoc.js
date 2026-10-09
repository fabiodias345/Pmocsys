const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const token = localStorage.getItem('pmocsys_token');
const form = document.querySelector('#pmoc-form');
const message = document.querySelector('#pmoc-message');
const preview = document.querySelector('#pmoc-preview');
const summary = document.querySelector('#pmoc-summary');
let currentUrl = null;

const now = new Date();
const previousMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
document.querySelector('#pmoc-period').value = `${previousMonth.getFullYear()}-${String(previousMonth.getMonth() + 1).padStart(2, '0')}`;

function setMessage(text, error = false) {
  message.textContent = text;
  message.classList.toggle('error', error);
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#generate-pmoc');
  button.disabled = true;
  setMessage('Gerando o documento. Isso pode levar alguns instantes...');
  preview.hidden = true;
  summary.hidden = true;
  try {
    const params = new URLSearchParams(new FormData(form));
    const response = await fetch(`${apiUrl}/pmoc/preview?${params}`, { headers: { authorization: `Bearer ${token || ''}` } });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      throw new Error(body.error === 'forbidden' ? 'Seu perfil não tem acesso à geração do PMOC.' : 'Não foi possível gerar o PDF. Verifique o estabelecimento e tente novamente.');
    }
    const file = await response.blob();
    if (currentUrl) URL.revokeObjectURL(currentUrl);
    currentUrl = URL.createObjectURL(file);
    const code = form.elements.establishment.value;
    const period = form.elements.period.value;
    const filename = `PMOC_${code}_${period}_completo.pdf`;
    document.querySelector('#pmoc-pdf').src = currentUrl;
    const download = document.querySelector('#download-pmoc');
    download.href = currentUrl;
    download.download = filename;
    const totals = ['expected', 'executed', 'pending', 'incomplete'];
    const labels = ['Concluídas', 'Com execução', 'Pendentes', 'Com evidência incompleta'];
    summary.innerHTML = totals.map((key, index) => `<span>${labels[index]}<strong>${Number(response.headers.get(`x-pmoc-${key}`) || 0)}</strong></span>`).join('');
    summary.hidden = false;
    preview.hidden = false;
    setMessage(`${filename} pronto. Máquinas agrupadas por local e setor, com página própria para cada uma.`);
  } catch (error) {
    setMessage(error.message || 'Não foi possível gerar o PDF.', true);
  } finally {
    button.disabled = false;
  }
});

window.addEventListener('beforeunload', () => { if (currentUrl) URL.revokeObjectURL(currentUrl); });

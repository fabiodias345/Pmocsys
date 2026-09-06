(() => {
  const attachment = document.querySelector('.attachment');
  const form = document.querySelector('#order-form');
  const apiUrl = 'http://localhost:3003';
  const token = localStorage.getItem('pmocsys_token');
  if (!attachment || !form) return;

  const fields = ['requestNumber', 'requestDate', 'priority', 'requestingOrg', 'requesterName', 'requesterContact', 'requesterEmail', 'executionLocation', 'serviceCode', 'serviceDescription', 'situation', 'paymentMode', 'budgetClassification', 'standardUnit', 'quantity', 'estimatedValue', 'teamName', 'technicianName', 'technicianPhone'];
  const fileInput = document.createElement('input');
  const button = document.createElement('button');
  const status = document.createElement('span');
  const box = document.createElement('div');
  const style = document.createElement('style');

  style.textContent = '.ai-import{display:flex;align-items:center;gap:10px;width:100%;margin:17px 0 0;padding:12px;border:1px solid #b8d8c7;border-radius:7px;background:#f2faf5;color:#17634d;font-size:12px}.ai-import button{border:1px solid #17634d;border-radius:5px;background:#17634d;color:#fff;padding:8px 12px;font-weight:700;cursor:pointer}.ai-import button:disabled{opacity:.6;cursor:wait}.ai-import span{color:#607c70}';
  document.head.appendChild(style);
  fileInput.type = 'file'; fileInput.accept = 'image/jpeg,image/png,image/webp'; fileInput.hidden = true;
  button.type = 'button'; button.textContent = 'Importar com IA';
  status.textContent = 'Envie uma foto ou imagem da solicitação; os campos serão preenchidos para revisão.';
  box.className = 'ai-import'; box.append(button, status, fileInput); attachment.after(box);

  const message = (text, error = false) => { const node = document.querySelector('#message'); node.hidden = !text; node.textContent = text || ''; node.style.borderLeftColor = error ? '#c65a31' : '#e6ad54'; };
  const readFile = file => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('Não foi possível ler o arquivo.')); reader.readAsDataURL(file); });
  const clearForm = () => fields.forEach(name => { const control = form.elements[name]; if (control && control.tagName !== 'SELECT') control.value = ''; });
  const fillForm = data => fields.forEach(name => { const control = form.elements[name]; if (control && data[name] !== null && data[name] !== undefined && data[name] !== '') control.value = data[name]; });

  button.onclick = () => fileInput.click();
  fileInput.onchange = async () => {
    const file = fileInput.files[0]; if (!file) return; clearForm();
    button.disabled = true; status.textContent = 'Lendo a solicitação com a IA...'; message('');
    try {
      const imageData = await readFile(file);
      const response = await fetch(`${apiUrl}/service-orders/parse`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ imageData, mediaType: file.type, fileName: file.name }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(({ ai_not_configured: 'A IA não está configurada no servidor.', ai_provider_error: 'A DeepSeek recusou a solicitação.', ai_invalid_result: 'A IA retornou um resultado inválido.', invalid_image: 'Envie uma imagem JPG, PNG ou WebP.' })[result.error] || result.error || 'Não foi possível processar a solicitação.');
      fillForm(result.fields || {}); attachment.querySelector('strong').textContent = file.name; status.textContent = 'Campos preenchidos. Revise os dados antes de salvar.'; message('Importação concluída; confira os campos obrigatórios antes de salvar.');
    } catch (error) { status.textContent = 'Falha na importação.'; message(error.message, true); }
    finally { button.disabled = false; fileInput.value = ''; }
  };
})();

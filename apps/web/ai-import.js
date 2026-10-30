(() => {
  const attachment = document.querySelector('.attachment');
  const form = document.querySelector('#order-form');
  const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
  const token = localStorage.getItem('pmocsys_token');
  if (!attachment || !form) return;

  const fields = ['equipmentIdentifier', 'requestNumber', 'requestDate', 'serviceType', 'requestingOrg', 'uelRequestingOrg', 'requesterName', 'requesterContact', 'requesterEmail', 'executionLocation', 'serviceDescription'];
  const uelOrg = document.createElement('input');
  uelOrg.type = 'hidden'; uelOrg.name = 'uelRequestingOrg'; form.append(uelOrg);
  const fileInput = document.createElement('input');
  const button = document.createElement('button');
  const status = document.createElement('span');
  const pasteHint = document.createElement('span');
  const box = document.createElement('div');
  const style = document.createElement('style');

  style.textContent = '.ai-import{display:flex;align-items:center;gap:10px;flex-wrap:wrap;width:100%;margin:17px 0 0;padding:12px;border:1px dashed #b8d8c7;border-radius:7px;background:#f2faf5;color:#17634d;font-size:12px}.ai-import:focus-within{border-color:#17634d;box-shadow:0 0 0 3px #17634d1f}.ai-import button{border:1px solid #17634d;border-radius:5px;background:#17634d;color:#fff;padding:8px 12px;font-weight:700;cursor:pointer}.ai-import button:disabled{opacity:.6;cursor:wait}.ai-import span{color:#607c70}.ai-import .paste-hint{flex-basis:100%;font-size:11px;color:#17634d}';
  document.head.appendChild(style);
  fileInput.type = 'file'; fileInput.accept = 'image/jpeg,image/png,image/webp'; fileInput.hidden = true;
  button.type = 'button'; button.textContent = 'Importar com IA';
  status.textContent = 'Envie uma foto ou imagem da solicita\u00e7\u00e3o; os campos ser\u00e3o preenchidos para revis\u00e3o.';
  pasteHint.className = 'paste-hint'; pasteHint.textContent = 'Voc\u00ea tamb\u00e9m pode copiar um print e colar aqui com Ctrl+V.';
  box.className = 'ai-import'; box.tabIndex = 0; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Importar solicita\u00e7\u00e3o com IA'); box.append(button, status, pasteHint, fileInput); attachment.after(box);

  ['priority', 'serviceCode', 'quantity', 'unitPricePreview', 'estimatedPricePreview', 'situation', 'teamName', 'technicianName', 'technicianPhone', 'dispatchStatus', 'status', 'assignedTo'].forEach(name => { const control = form.elements[name]; if (control) { control.required = false; control.disabled = true; } });
  const contactLabel = form.elements.requesterContact?.closest('.field')?.querySelector('label');
  if (contactLabel) contactLabel.textContent = 'Telefone';
  const message = (text, error = false) => { const node = document.querySelector('#message'); node.hidden = !text; node.textContent = text || ''; node.style.borderLeftColor = error ? '#c65a31' : '#e6ad54'; };
  const readFile = file => new Promise((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => reject(new Error('N\u00e3o foi poss\u00edvel ler o arquivo.')); reader.readAsDataURL(file); });
  const prepareImage = async file => {
    const reader = new FileReader();
    const original = await new Promise((resolve, reject) => { reader.onload = () => resolve(reader.result); reader.onerror = reject; reader.readAsDataURL(file); });
    if (file.size <= 1800000 && file.type === 'image/jpeg') return { imageData: original, mediaType: file.type, fileName: file.name || 'print-clipboard.jpg' };
    const image = new Image();
    const url = URL.createObjectURL(file);
    try {
      await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; image.src = url; });
      const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement('canvas'); canvas.width = Math.round(image.naturalWidth * scale); canvas.height = Math.round(image.naturalHeight * scale);
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
      return { imageData: canvas.toDataURL('image/jpeg', 0.86), mediaType: 'image/jpeg', fileName: 'print-clipboard.jpg' };
    } finally { URL.revokeObjectURL(url); }
  };
  window.prepareServiceOrderImage = prepareImage;
  const clearForm = () => fields.forEach(name => { const control = form.elements[name]; if (control && control.tagName !== 'SELECT') control.value = ''; });
  const fillForm = data => { fields.forEach(name => { const control = form.elements[name]; if (control && data[name] !== null && data[name] !== undefined && data[name] !== '') { control.value = data[name]; control.dispatchEvent(new Event('input', { bubbles: true })); } }); const equipment = form.elements.equipmentIdentifier; const source = String(data.serviceDescription || form.elements.serviceDescription?.value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); const match = source.match(/\b(?:FUEL|PATRIMONIO)\s*:?\s*(\d+)/i); if (equipment && !equipment.value.trim() && match) equipment.value = match[1]; };

  const processFile = async file => {
    if (!file || !file.type.startsWith('image/')) { message('Copie uma imagem ou um print para colar aqui.', true); return; }
    clearForm();
    button.disabled = true; status.textContent = 'Lendo a solicita\u00e7\u00e3o com a IA...'; message('');
    try {
      const prepared = await prepareImage(file);
      const response = await fetch(`${apiUrl}/service-orders/parse`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(prepared) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(({ ai_not_configured: 'A IA n\u00e3o est\u00e1 configurada no servidor.', ai_provider_error: 'A DeepSeek recusou a solicita\u00e7\u00e3o.', ai_invalid_result: 'A IA retornou um resultado inv\u00e1lido.', invalid_image: 'Envie uma imagem JPG, PNG ou WebP.' })[result.error] || result.error || 'N\u00e3o foi poss\u00edvel processar a solicita\u00e7\u00e3o.');
      fillForm(result.fields || {}); attachment.querySelector('strong').textContent = file.name || 'Imagem colada da \u00e1rea de transfer\u00eancia'; status.textContent = 'Campos preenchidos. Revise os dados antes de salvar.'; message('Importa\u00e7\u00e3o conclu\u00edda; confira os campos obrigat\u00f3rios antes de salvar.');
    } catch (error) { status.textContent = 'Falha na importa\u00e7\u00e3o.'; message(error.message, true); }
    finally { button.disabled = false; fileInput.value = ''; }
  };

  button.onclick = () => fileInput.click();
  fileInput.onchange = () => processFile(fileInput.files[0]);
  box.addEventListener('paste', event => {
    const item = [...(event.clipboardData?.items || [])].find(entry => entry.type.startsWith('image/'));
    if (!item) return;
    event.preventDefault();
    processFile(item.getAsFile());
  });
})();

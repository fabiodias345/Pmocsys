(() => {
  const trigger = document.querySelector('#new-request');
  if (!trigger) return;

  const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
  const agentUrl = 'http://127.0.0.1:8765';
  const token = localStorage.getItem('pmocsys_token');
  const style = document.createElement('style');
  style.textContent = '.uel-auto-button{margin-left:10px;background:#17634d!important}.uel-modal[hidden]{display:none}.uel-modal{position:fixed;z-index:8;inset:0;display:grid;place-items:center;padding:24px;background:#123f348c}.uel-card{width:min(1000px,100%);max-height:calc(100vh - 48px);overflow:auto;border-radius:10px;background:#fff;box-shadow:0 24px 70px #123f3440}.uel-card header,.uel-card footer{padding:16px 22px;border-bottom:1px solid #dce7e1}.uel-card footer{display:flex;justify-content:flex-end;gap:10px;border-top:1px solid #dce7e1;border-bottom:0}.uel-card h2{margin:0;font-size:19px}.uel-card p{margin:8px 0;color:#607c70}.uel-card main{padding:18px 22px}.uel-state{padding:11px;border-left:4px solid #168e93;background:#f2faf5;color:#174e45;white-space:pre-wrap}.uel-state[data-error=true]{border-color:#c65a31;color:#914228}.uel-exceptions{width:100%;border-collapse:collapse;margin-top:14px;font-size:12px}.uel-exceptions th,.uel-exceptions td{padding:8px;border:1px solid #dce7e1;text-align:left}.uel-exceptions th{background:#07545b;color:white}.uel-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.uel-actions button{padding:9px 13px;border:1px solid #17634d;border-radius:6px;background:#17634d;color:white;font-weight:700;cursor:pointer}.uel-actions button.secondary{background:white;color:#17634d}.uel-actions button:disabled{opacity:.6;cursor:wait}.uel-warning{font-size:12px;color:#914228}.uel-dates{display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin:12px 0}.uel-dates label{display:flex;gap:6px;align-items:center}.uel-status{white-space:nowrap}.uel-exceptions button{padding:6px 8px;border:1px solid #17634d;border-radius:5px;background:#fff;color:#17634d;cursor:pointer}.uel-exceptions button:disabled{opacity:.6;cursor:wait}';
  document.head.append(style);

  const button = document.createElement('button');
  button.type = 'button'; button.className = 'primary uel-auto-button'; button.textContent = 'Solicitação automática';
  trigger.after(button);
  const dialog = document.createElement('section');
  dialog.className = 'uel-modal'; dialog.hidden = true; dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-labelledby', 'uel-title');
  dialog.innerHTML = '<div class="uel-card"><header><h2 id="uel-title">Importação automática da UEL</h2><p>A IA revisa todas as solicitações no período. Só importa ar-condicionado Tipo 22 (instalação) ou 223 (corretiva).</p><p><strong>Antes de iniciar o robô:</strong> abra o SistemasHU na Consulta de Solicitação de Serviço.</p></header><main><div class="uel-dates"><label for="uel-date-start">Data inicial <input id="uel-date-start" type="date" required></label><label for="uel-date-end">Data final <input id="uel-date-end" type="date" required></label></div><div class="uel-state" id="uel-state" aria-live="polite">Informe o período. O robô deixará Serviço Sol. em branco e abrirá todos os resultados.</div><div class="uel-actions" style="margin-top:12px"><button type="button" id="uel-start-robot" class="secondary">Iniciar robô</button><a class="secondary" href="https://github.com/fabiodias345/Pmocsys/releases/download/uel-agent-20261105.2/PMOCSYS-Robo-Instalar.exe" style="padding:9px 13px">Baixar instalador</a><button type="button" id="uel-batch" class="secondary">Processar período</button><button type="button" class="secondary" id="uel-stop" disabled>Parar</button><button type="button" class="secondary" id="uel-export" hidden>Baixar lista de exceções</button><button type="button" class="secondary" id="uel-clear" hidden>Limpar exceções</button></div><p class="uel-warning">Tipo 22 vira Movimentação sem FUEL. Tipo 223 vira Corretiva e exige FUEL/QR Code. Outros serviços de ar-condicionado e leituras incertas entram em exceções.</p><table class="uel-exceptions"><thead><tr><th>Nº / ano</th><th>Solicitante</th><th>Telefone</th><th>Motivo</th><th>Status / ação</th></tr></thead><tbody id="uel-exceptions"></tbody></table></main><footer><button type="button" class="secondary" id="uel-close">Fechar</button></footer></div>';
  document.body.append(dialog);

  const state = dialog.querySelector('#uel-state');
  const startRobot = dialog.querySelector('#uel-start-robot');
  const batch = dialog.querySelector('#uel-batch');
  const stop = dialog.querySelector('#uel-stop');
  const exportButton = dialog.querySelector('#uel-export');
  const clearButton = dialog.querySelector('#uel-clear');
  const table = dialog.querySelector('#uel-exceptions');
  const dateStartInput = dialog.querySelector('#uel-date-start');
  const dateEndInput = dialog.querySelector('#uel-date-end');
  const checkpointKey = 'uel-auto-import-checkpoint';
  let running = false;
  let launching = false;
  let stopRequested = false;
  let agentToken = null;
  let exceptions = [];

  function status(text, error = false) { state.textContent = text; state.dataset.error = String(error); }
  function normalize(value) { return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function normalizeRequestNumber(value) { return String(value ?? '').split('/')[0].trim().replace(/^0+(?=\d)/, ''); }
  function yearOf(date) { return /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date).slice(0, 4) : null; }
  function readCheckpoint() { try { return JSON.parse(localStorage.getItem(checkpointKey) || 'null'); } catch { return null; } }
  function saveCheckpoint(value) { localStorage.setItem(checkpointKey, JSON.stringify(value)); updateBatchLabel(); }
  function clearCheckpoint() { localStorage.removeItem(checkpointKey); updateBatchLabel(); }
  function updateBatchLabel() {
    const checkpoint = readCheckpoint();
    batch.textContent = checkpoint?.dateStart === dateStartInput.value && checkpoint?.dateEnd === dateEndInput.value && checkpoint?.lastKey ? 'Retomar período' : 'Processar período';
  }
  function identityKey(fields, fallbackYear) {
    const match = String(fields?.requestNumber ?? '').trim().match(/^(\d{1,8})(?:\s*\/\s*(\d{4}))?$/);
    if (!match) return '';
    return `${match[1]}/${match[2] || fields.requestYear || yearOf(fields.requestDate) || fallbackYear}`;
  }
  function dateInRange(value, start, end) { return /^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) && value >= start && value <= end; }
  async function jsonFetch(url, options = {}) {
    const response = await fetch(url, options);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
    return body;
  }
  function apiOptions(method = 'GET', body) {
    return { method, headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) };
  }
  async function refreshExceptions() {
    if (!token) return;
    const result = await jsonFetch(`${apiUrl}/uel-import/exceptions`, apiOptions());
    exceptions = result.exceptions || [];
    renderExceptions();
  }
  function renderExceptions() {
    table.replaceChildren();
    for (const item of exceptions) {
      const row = document.createElement('tr');
      [item.requestNumber && item.year ? `${item.requestNumber} / ${item.year}` : item.requestNumber || '-', item.requesterName || '-', item.requesterContact || '-', item.reason || '-'].forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); });
      const action = document.createElement('td');
      const statusText = { pending: 'Pendente', cancelled: 'Cancelada', sent: 'E-mail enviado', failed: 'Falha no e-mail', no_recipient: 'Sem e-mail do solicitante', sending: 'Enviando e-mail', not_sent: 'Não enviado' }[item.emailStatus] || item.status || 'Pendente';
      action.className = 'uel-status'; action.append(document.createTextNode(`${item.status === 'cancelled' ? 'Cancelada · ' : ''}${statusText}`));
      if (item.status !== 'cancelled' && item.requestNumber && item.year) {
        const mark = document.createElement('button'); mark.type = 'button'; mark.textContent = 'Marcar cancelada e enviar aviso'; mark.disabled = running;
        mark.addEventListener('click', async () => {
          mark.disabled = true;
          try {
            const result = await jsonFetch(`${apiUrl}/uel-import/exceptions/${item.id}/cancelled`, apiOptions('POST', {}));
            await refreshExceptions();
            status(result.message === 'requester_email_unavailable' ? 'Solicitação marcada como cancelada, mas não há e-mail válido do solicitante.' : result.message ? 'Solicitação marcada como cancelada. Falha no envio do e-mail; confira a integração Gmail.' : 'Solicitação marcada como cancelada e aviso processado.');
          } catch (error) { status(`Não foi possível marcar a solicitação: ${error.message}`, true); mark.disabled = false; }
        });
        action.append(document.createElement('br'), mark);
      } else if (item.emailError) {
        action.append(document.createElement('br'), document.createTextNode(`Falha: ${item.emailError}`));
      }
      row.append(action); table.append(row);
    }
    exportButton.hidden = exceptions.length === 0;
    clearButton.hidden = exceptions.length === 0;
    clearButton.disabled = running;
  }
  async function rememberException(item) {
    const result = await jsonFetch(`${apiUrl}/uel-import/exceptions`, apiOptions('POST', item));
    const saved = result.exception;
    const index = exceptions.findIndex(other => saved.id === other.id);
    if (index < 0) exceptions.unshift(saved); else exceptions[index] = saved;
    renderExceptions();
  }
  async function agent(path, payload = {}) {
    const response = await fetch(`${agentUrl}${path}`, { ...(path === '/health' ? { signal: AbortSignal.timeout(2000) } : {}), method: path === '/health' ? 'GET' : 'POST', headers: path === '/health' ? {} : { 'content-type': 'application/json', 'x-agent-token': agentToken }, body: path === '/health' ? undefined : JSON.stringify(payload) });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.message || body.error || `Agente local HTTP ${response.status}`);
    return body;
  }
  async function parseImage(image, mode = '') {
    const prepared = { imageData: `data:${image.mediaType};base64,${image.imageData}`, mediaType: image.mediaType };
    const body = { ...prepared, fileName: 'captura-sistemahu.png', ...(mode ? { mode } : {}) };
    const parse = async payload => {
      const response = await fetch(`${apiUrl}/service-orders/parse`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      return { response, result: await response.json().catch(() => ({})) };
    };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { response, result } = await parse(body);
      if (response.ok) {
        let fields = result.fields || {};
        if (!mode && (!fields.requestNumber || !fields.serviceCode)) {
          const fallback = await parse({ ...body, mode: 'verify-uel-type' });
          if (!fallback.response.ok) throw new Error(fallback.result.error || 'ai_invalid_result');
          const retry = fallback.result.fields || {};
          if (fields.requestNumber && retry.requestNumber && normalizeRequestNumber(fields.requestNumber) !== normalizeRequestNumber(retry.requestNumber)) {
            throw new Error('uel_identity_mismatch', { cause: { issue: 'Número diferente na leitura complementar da ficha.' } });
          }
          fields = { ...fields, ...Object.fromEntries(Object.entries(retry).filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== '')) };
        }
        if (!mode) {
          const bytes = Uint8Array.from(atob(image.imageData), character => character.charCodeAt(0));
          const bitmap = await createImageBitmap(new Blob([bytes], { type: image.mediaType }));
          const canvas = document.createElement('canvas'); canvas.width = 2100; canvas.height = 255;
          // shortcut: cabeçalho do agente em 1020x690; recalibrar junto com WINDOW_SIZE.
          canvas.getContext('2d').drawImage(bitmap, 20, 175, 700, 85, 0, 0, canvas.width, canvas.height);
          bitmap.close();
          const verified = await parse({ imageData: canvas.toDataURL('image/png'), mediaType: 'image/png', fileName: 'cabecalho-sistemahu.png', mode: 'verify-uel-identity' });
          if (!verified.response.ok) throw new Error(verified.result.error || 'ai_invalid_result');
          const header = verified.result.fields || {};
          const date = String(header.requestDateText || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
          const isoDate = date ? `${date[3]}-${date[2]}-${date[1]}` : '';
          const unreadable = [];
          const different = [];
          if (!/^\d{1,8}$/.test(String(header.requestNumber || ''))) unreadable.push('número');
          else if (fields.requestNumber && normalizeRequestNumber(fields.requestNumber) !== normalizeRequestNumber(header.requestNumber)) different.push('número');
          if (!/^\d{4}$/.test(String(header.requestYear || ''))) unreadable.push('ano');
          else if (fields.requestYear && String(fields.requestYear) !== String(header.requestYear)) different.push('ano');
          if (!isoDate) unreadable.push('data');
          else if (fields.requestDate && fields.requestDate !== isoDate) different.push('data');
          if (unreadable.length || different.length) {
            const issue = [
              unreadable.length && `Campos ausentes ou inválidos no recorte do cabeçalho: ${unreadable.join(', ')}.`,
              different.length && `Campos diferentes entre a ficha e o cabeçalho: ${different.join(', ')}.`
            ].filter(Boolean).join(' ');
            const { serviceCode, relevance } = classifyService(fields);
            const outsideType = relevance === 'no' && normalize(fields.serviceTypeName) && String(fields.serviceDescription ?? '').trim() ? serviceCode : '';
            throw new Error('uel_identity_mismatch', { cause: { issue, outsideType } });
          }
          fields = { ...fields, requestNumber: String(header.requestNumber), requestYear: String(header.requestYear), requestDate: isoDate };
        }
        return fields;
      }
      if (result.error === 'ai_invalid_result' && attempt === 0) continue;
      if (result.error === 'ai_invalid_result' && mode !== 'verify-uel-filter') return { airConditioningStatus: 'uncertain' };
      throw new Error(result.error || `HTTP ${response.status}`);
    }
    throw new Error('ai_invalid_result');
  }
  async function readDetail(image) {
    const failures = [];
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        return { fields: await parseImage(image) };
      } catch (error) {
        if (error.message !== 'uel_identity_mismatch' || stopRequested) throw error;
        failures.push(error.cause);
      }
    }
    const [first, second] = failures;
    const outsideScope = Boolean(first.outsideType && first.outsideType === second.outsideType);
    return { outsideScope, issue: [...new Set(failures.map(failure => failure.issue))].join(' ') };
  }
  function displayDate(value) { const [year, month, day] = value.split('-'); return `${day}/${month}/${year}`; }
  function verifyFilters(fields, start, end) {
    return normalize(fields.situation) === 'DIRAOSETOR'
      && normalize(fields.executionOrgCode) === '80'
      && normalize(fields.executionOrgNumber) === '040700'
      && normalize(fields.serviceFilter) === ''
      && normalize(fields.requestFilter) === ''
      && normalize(fields.requestYear) === yearOf(start)
      && fields.dateStart === displayDate(start)
      && fields.dateEnd === displayDate(end)
      && fields.totalResults !== null && fields.totalResults !== ''
      && Number.isInteger(Number(fields.totalResults)) && Number(fields.totalResults) >= 0;
  }
  function knownUelType(code, label) {
    const name = normalize(label).replace(new RegExp(`^${code}`), '');
    if (code === '22' && name.startsWith('INSTALACAODECONDICIONADORESDEAR')) return 'movement';
    if (code === '223' && name.startsWith('CONSERTODECONDICIONADORDEAR')) return 'corrective';
    return null;
  }
  function classifyService(fields) {
    const serviceLabel = normalize(fields.serviceTypeName);
    const serviceCode = String(fields.serviceCode ?? '').trim().match(/^(\d+)\b/)?.[1] || serviceLabel.match(/^(\d+)/)?.[1] || '';
    const serviceType = knownUelType(serviceCode, fields.serviceTypeName);
    const labelIndicatesAirConditioning = /INSTALACAODECONDICIONADORESDEAR|CONDICIONADORDEAR|EQUIPAMENTODEREFRIGERACAO/.test(serviceLabel);
    const relevance = !serviceCode && !serviceLabel ? 'uncertain' : (serviceType || ['22', '223'].includes(serviceCode) || labelIndicatesAirConditioning) ? 'yes' : ['yes', 'no'].includes(fields.airConditioningStatus) ? fields.airConditioningStatus : 'uncertain';
    return { serviceCode, serviceType, relevance };
  }
  function requiredMissing(fields, serviceType) {
    const required = { requestNumber: 'número da solicitação', requestDate: 'data da solicitação', priority: 'prioridade', requestingOrg: 'órgão solicitante', executionLocation: 'local de execução', serviceDescription: 'descrição do serviço' };
    const missing = Object.entries(required).filter(([name]) => !String(fields[name] ?? '').trim()).map(([, label]) => label);
    if (serviceType === 'corrective' && !String(fields.equipmentIdentifier ?? '').trim()) missing.push('FUEL/QR Code');
    return missing;
  }
  function friendlyError(error) {
    return ({
      uel_identity_mismatch: 'As leituras do número, ano ou data da solicitação não conferem. Nenhuma O.S. ou exceção foi salva para esta leitura. Confira a solicitação aberta na UEL.',
      uel_service_type_not_supported: 'Código de serviço diferente de 22 ou 223.',
      service_type_unreadable: 'Não foi possível ler o tipo do serviço.',
      service_type_label_unreadable: 'O código não foi confirmado junto com o nome do serviço.',
      equipment_identifier_required: 'Falta o FUEL ou QR Code obrigatório para corretiva.',
      equipment_not_found: 'O FUEL/QR Code não foi encontrado no PMOCSYS.',
      uel_equipment_establishment_mismatch: 'O patrimônio pertence a outro estabelecimento.',
      uel_target_team_not_unique: 'Não encontrei uma única equipe 03 (HU) ou 04 (AEHU) ativa.',
      active_service_price_required: 'Não há preço ativo para este tipo de serviço.',
      uel_request_date_required: 'A data da solicitação está ausente ou ilegível.',
      uel_requesting_org_required: 'Não foi possível identificar HU ou AEHU no órgão solicitante.'
    })[error.message] || error.message;
  }
  function csvEscape(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }
  function exportExceptions() {
    const rows = [['Nº / ano', 'Solicitante', 'Telefone', 'Motivo'], ...exceptions.map(item => [item.requestNumber && item.year ? `${item.requestNumber} / ${item.year}` : item.requestNumber || '', item.requesterName, item.requesterContact, item.reason])];
    const blob = new Blob(['\ufeff', rows.map(row => row.map(csvEscape).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'solicitacoes-uel-para-revisao.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  async function stopAgent() { try { await agent('/stop'); } catch {} }
  async function closeAgentDetail() { try { await agent('/finish'); } catch {} }
  async function pause(text, close = false) { await stopAgent(); if (close) await closeAgentDetail(); running = false; startRobot.disabled = false; batch.disabled = false; stop.disabled = true; status(text, true); }

  async function run() {
    if (!token) { status('Entre no PMOCSYS antes de iniciar.', true); return; }
    const dateStart = dateStartInput.value;
    const dateEnd = dateEndInput.value;
    if (!dateStart || !dateEnd || dateStart > dateEnd || yearOf(dateStart) !== yearOf(dateEnd)) { status('Informe duas datas válidas no mesmo ano, em ordem crescente.', true); return; }
    if (running || launching) return;
    startRobot.disabled = true; running = true; stopRequested = false; batch.disabled = true; stop.disabled = false;
    let processed = 0; let saved = 0; let duplicates = 0; let rejected = 0; let ignored = 0;
    let total = 0;
    const seen = new Set();
    const checkpoint = readCheckpoint();
    try {
      await refreshExceptions();
      const health = await agent('/health');
      if (health.version !== '20261105.2') return pause(`O agente instalado é da versão ${health.version || 'desconhecida'}. Feche o agente, baixe e execute a versão 20261105.2 e clique em Iniciar robô.`);
      agentToken = (await agent('/session')).token;
      if (stopRequested) return pause('Lote interrompido pelo administrador.');
      status(`Buscando todas as solicitações de ${displayDate(dateStart)} a ${displayDate(dateEnd)}. Serviço Sol. ficará vazio.`);
      const listing = await agent('/start', { dateStart, dateEnd });
      if (stopRequested) return pause('Lote interrompido pelo administrador.');
      const filter = await parseImage(listing, 'verify-uel-filter');
      if (!verifyFilters(filter, dateStart, dateEnd)) return pause(`Os filtros da consulta não foram confirmados pela IA. Revise as datas, situação e órgão no SistemasHU. Total lido: ${filter.totalResults ?? 'ilegível'}.`, true);
      total = Number(filter.totalResults);
      if (total === 0) { clearCheckpoint(); await closeAgentDetail(); running = false; startRobot.disabled = false; batch.disabled = false; stop.disabled = true; status('Consulta concluída: nenhuma solicitação no período.'); return; }
      const canResume = checkpoint?.dateStart === dateStart && checkpoint?.dateEnd === dateEnd && checkpoint?.total === total && checkpoint?.processed > 0 && checkpoint?.lastKey;
      if (canResume) {
        processed = checkpoint.processed; saved = checkpoint.saved || 0; duplicates = checkpoint.duplicates || 0; rejected = checkpoint.rejected || 0; ignored = checkpoint.ignored || 0;
        status(`Retomando após ${processed} de ${total} solicitações...`);
      } else status(`Vou revisar ${total} solicitações, uma por uma...`);
      let detail = await agent('/open-first');
      if (canResume) {
        let previous = detail;
        for (let index = 1; index < processed; index += 1) {
          if (stopRequested) return pause(`Retomada interrompida ao localizar a solicitação ${index + 1} de ${processed}.`, true);
          if (index % 10 === 0) status(`Localizando o ponto de retomada: ${index + 1} de ${processed}...`);
          previous = await agent('/next');
        }
        if (identityKey((await readDetail(previous)).fields, yearOf(dateStart)) === checkpoint.lastKey) {
          detail = processed < total ? await agent('/next') : previous;
          status(`Retomando após a solicitação ${checkpoint.lastKey}; ${processed} de ${total} já revisadas.`);
        } else {
          processed = 0; saved = 0; duplicates = 0; rejected = 0; ignored = 0; seen.clear();
          await closeAgentDetail();
          detail = await agent('/open-first');
          status('A lista da UEL mudou desde a interrupção. Vou recomeçar; ordens já importadas serão ignoradas como duplicadas.');
        }
      }
      while (processed < total) {
        if (stopRequested) return pause(`Interrompido. Revisadas ${processed} solicitações.`, true);
        const { fields: detailFields, issue, outsideScope } = await readDetail(detail);
        if (stopRequested) return pause(`Interrompido. Revisadas ${processed} solicitações.`, true);
        const fields = detailFields || {};
        const identity = String(fields.requestNumber ?? '').trim().match(/^(\d{1,8})(?:\s*\/\s*(\d{4}))?$/);
        const requestNumber = identity?.[1] || '';
        const year = identity?.[2] || fields.requestYear || yearOf(fields.requestDate) || yearOf(dateStart);
        const key = requestNumber ? `${requestNumber}/${year}` : '';
        const normalizedKey = requestNumber ? `${normalizeRequestNumber(requestNumber)}/${year}` : '';
        const { serviceCode, serviceType, relevance } = classifyService(fields);
        const duplicate = normalizedKey && seen.has(normalizedKey);
        if (normalizedKey) seen.add(normalizedKey);
        if (outsideScope) ignored += 1;
        else if (!detailFields) {
          await rememberException({ reason: `Identidade não confirmada após duas leituras. ${issue} Confira a posição ${processed + 1} de ${total} na consulta UEL de ${displayDate(dateStart)} a ${displayDate(dateEnd)}.` });
          rejected += 1;
        } else if (duplicate) duplicates += 1;
        else if (relevance === 'no') ignored += 1;
        else if (relevance === 'uncertain') {
          await rememberException({ requestNumber, year, serviceCode, serviceTypeName: fields.serviceTypeName, requesterName: fields.requesterName, requesterContact: fields.requesterContact, requesterEmail: fields.requesterEmail, executionLocation: fields.executionLocation, serviceDescription: fields.serviceDescription, reason: 'A IA não conseguiu confirmar se a solicitação é de ar-condicionado.' });
          rejected += 1;
        } else if (!serviceType) {
          await rememberException({ requestNumber, year, serviceCode, serviceTypeName: fields.serviceTypeName, requesterName: fields.requesterName, requesterContact: fields.requesterContact, requesterEmail: fields.requesterEmail, executionLocation: fields.executionLocation, serviceDescription: fields.serviceDescription, reason: serviceCode ? `Solicitação de ar-condicionado usa o código UEL ${serviceCode}; somente 22 e 223 são aceitos.` : 'Solicitação de ar-condicionado com código UEL ausente ou ilegível.' });
          rejected += 1;
        } else {
          const missing = requiredMissing({ ...fields, requestNumber }, serviceType);
          const dateMatches = dateInRange(fields.requestDate, dateStart, dateEnd);
          if (!requestNumber) missing.push('número da solicitação');
          if (year !== yearOf(dateStart)) missing.push('ano da solicitação');
          if (!dateMatches) missing.push('data da solicitação dentro do período');
          if (!['low', 'normal', 'high', 'urgent'].includes(fields.priority)) missing.push('prioridade');
          if (missing.length) {
            await rememberException({ requestNumber, year, serviceCode, serviceTypeName: fields.serviceTypeName, requesterName: fields.requesterName, requesterContact: fields.requesterContact, requesterEmail: fields.requesterEmail, executionLocation: fields.executionLocation, serviceDescription: fields.serviceDescription, reason: `Dados ausentes, inválidos ou fora do período: ${[...new Set(missing)].join(', ')}` });
            rejected += 1;
          } else {
            try {
              const result = await jsonFetch(`${apiUrl}/service-orders/uel-import`, apiOptions('POST', { ...fields, serviceCode, requestNumber: key, requestYear: year, serviceType, quantity: 1, status: 'planned', dispatchStatus: 'pending' }));
              if (result.duplicate) duplicates += 1; else saved += 1;
            } catch (error) {
              const exceptionCodes = ['equipment_identifier_required', 'equipment_not_found', 'uel_equipment_establishment_mismatch', 'uel_target_team_not_unique', 'active_service_price_required', 'uel_request_date_required', 'uel_requesting_org_required', 'service_type_label_unreadable', 'uel_service_type_not_supported'];
              if (!exceptionCodes.includes(error.message)) return pause(`Não salvei a solicitação ${key}. ${friendlyError(error)} O lote foi pausado para revisão.`, false);
              await rememberException({ requestNumber, year, serviceCode, serviceTypeName: fields.serviceTypeName, requesterName: fields.requesterName, requesterContact: fields.requesterContact, requesterEmail: fields.requesterEmail, executionLocation: fields.executionLocation, serviceDescription: fields.serviceDescription, reason: friendlyError(error) });
              rejected += 1;
            }
          }
        }
        processed += 1;
        if (detailFields) saveCheckpoint({ dateStart, dateEnd, total, processed, lastKey: key, saved, duplicates, rejected, ignored });
        status(`Revisadas ${processed} de ${total}; salvas: ${saved}; duplicadas: ${duplicates}; fora do escopo: ${ignored}; exceções: ${rejected}.`);
        if (processed < total) {
          if (stopRequested) return pause(`Interrompido. Revisadas ${processed} solicitações.`, true);
          detail = await agent('/next');
        }
      }
      await closeAgentDetail();
      clearCheckpoint();
      running = false; startRobot.disabled = false; batch.disabled = false; stop.disabled = true;
      status(`Período concluído. Revisadas: ${processed}; salvas: ${saved}; duplicadas: ${duplicates}; fora do escopo: ${ignored}; exceções: ${rejected}.`);
    } catch (error) {
      await stopAgent();
      running = false; startRobot.disabled = false; batch.disabled = false; stop.disabled = true;
      if (stopRequested) { await closeAgentDetail(); status('Lote interrompido pelo administrador.'); return; }
      const saved = readCheckpoint();
      const action = saved?.dateStart === dateStart && saved?.dateEnd === dateEnd && saved?.lastKey ? 'Clique em Retomar período para continuar.' : 'Execute novamente o mesmo período; ordens já importadas serão ignoradas como duplicadas.';
      status(`${friendlyError(error)} O lote parou após ${processed} de ${total || '?'} solicitações. ${action}`, true);
    }
  }

  async function checkRobot(launch = false) {
    if (running || launching) return;
    launching = true; startRobot.disabled = true; batch.disabled = true;
    status(launch ? 'Autorize a abertura do Robô PMOCSYS no navegador. Aguardando o programa iniciar...' : 'Verificando o robô nesta máquina...');
    try {
      if (!window.UelAgentLauncher) throw new Error('Recarregue a página para carregar o iniciador do robô.');
      const health = await window.UelAgentLauncher[launch ? 'start' : 'probe']();
      status(`Robô conectado — versão ${health.version}. Abra o SistemasHU na Consulta de Solicitação de Serviço.`);
      batch.disabled = false;
    } catch (error) {
      status(launch ? error.message : 'Robô indisponível ou desatualizado. Clique em Iniciar robô. No primeiro uso, baixe e execute o instalador.', true);
    } finally { launching = false; startRobot.disabled = false; }
  }

  button.addEventListener('click', () => { dialog.hidden = false; startRobot.focus(); checkRobot(); return refreshExceptions().catch(error => status(`Não carreguei as exceções: ${error.message}`, true)); });
  startRobot.addEventListener('click', () => { if (window.confirm('Antes de iniciar o robô, abra o SistemasHU e deixe na tela Consulta de Solicitação de Serviço. A consulta já está aberta?')) checkRobot(true); });
  batch.addEventListener('click', () => window.confirm('Ler todas as solicitações entre as datas informadas? O campo Serviço Sol. ficará vazio.') ? run() : undefined);
  stop.addEventListener('click', () => { stopRequested = true; stopAgent(); status('Parada solicitada. O agente vai parar após encerrar a etapa atual.'); });
  dialog.querySelector('#uel-close').addEventListener('click', () => { if (!running) dialog.hidden = true; });
  dialog.addEventListener('click', event => { if (event.target === dialog && !running) dialog.hidden = true; });
  exportButton.addEventListener('click', exportExceptions);
  clearButton.addEventListener('click', async () => {
    if (!exceptions.length || !window.confirm('Apagar todas as exceções desta empresa? Esta ação não remove ordens de serviço já importadas.')) return;
    clearButton.disabled = true;
    try {
      const result = await jsonFetch(`${apiUrl}/uel-import/exceptions`, apiOptions('DELETE'));
      await refreshExceptions();
      status(`${result.deleted} exceções removidas.`);
    } catch (error) { status(`Não foi possível limpar as exceções: ${error.message}`, true); }
    finally { clearButton.disabled = false; }
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !running) dialog.hidden = true; });
  const savedCheckpoint = readCheckpoint();
  if (!dateStartInput.value && savedCheckpoint?.dateStart) dateStartInput.value = savedCheckpoint.dateStart;
  if (!dateEndInput.value && savedCheckpoint?.dateEnd) dateEndInput.value = savedCheckpoint.dateEnd;
  dateStartInput.addEventListener('change', updateBatchLabel);
  dateEndInput.addEventListener('change', updateBatchLabel);
  updateBatchLabel();
  window.addEventListener('beforeunload', event => { if (running) { event.preventDefault(); event.returnValue = ''; } });
  renderExceptions();
})();

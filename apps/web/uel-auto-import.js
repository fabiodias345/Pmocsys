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
  button.type = 'button'; button.className = 'primary uel-auto-button'; button.textContent = 'SolicitaÃ§Ã£o automÃ¡tica';
  trigger.after(button);
  const dialog = document.createElement('section');
  dialog.className = 'uel-modal'; dialog.hidden = true; dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-labelledby', 'uel-title');
  dialog.innerHTML = '<div class="uel-card"><header><h2 id="uel-title">ImportaÃ§Ã£o automÃ¡tica da UEL</h2><p>A IA revisa todas as solicitaÃ§Ãµes no perÃ­odo. SÃ³ importa ar-condicionado Tipo 22 (instalaÃ§Ã£o) ou 223 (corretiva).</p><p><strong>Antes de iniciar o robÃ´:</strong> abra o SistemasHU na Consulta de SolicitaÃ§Ã£o de ServiÃ§o.</p></header><main><div class="uel-dates"><label for="uel-date-start">Data inicial <input id="uel-date-start" type="date" required></label><label for="uel-date-end">Data final <input id="uel-date-end" type="date" required></label></div><div class="uel-state" id="uel-state" aria-live="polite">Informe o perÃ­odo. O robÃ´ deixarÃ¡ ServiÃ§o Sol. em branco e abrirÃ¡ todos os resultados.</div><div class="uel-actions" style="margin-top:12px"><button type="button" id="uel-start-robot" class="secondary">Iniciar robÃ´</button><a class="secondary" href="./downloads/PMOCSYS-Robo-Instalar.exe?v=20261105.2" download style="padding:9px 13px">Baixar instalador</a><button type="button" id="uel-batch" class="secondary">Processar perÃ­odo</button><button type="button" class="secondary" id="uel-stop" disabled>Parar</button><button type="button" class="secondary" id="uel-export" hidden>Baixar lista de exceÃ§Ãµes</button></div><p class="uel-warning">Tipo 22 vira MovimentaÃ§Ã£o sem FUEL. Tipo 223 vira Corretiva e exige FUEL/QR Code. Outros serviÃ§os de ar-condicionado e leituras incertas entram em exceÃ§Ãµes.</p><table class="uel-exceptions"><thead><tr><th>NÂº / ano</th><th>Solicitante</th><th>Telefone</th><th>Motivo</th><th>Status / aÃ§Ã£o</th></tr></thead><tbody id="uel-exceptions"></tbody></table></main><footer><button type="button" class="secondary" id="uel-close">Fechar</button></footer></div>';
  document.body.append(dialog);

  const state = dialog.querySelector('#uel-state');
  const startRobot = dialog.querySelector('#uel-start-robot');
  const batch = dialog.querySelector('#uel-batch');
  const stop = dialog.querySelector('#uel-stop');
  const exportButton = dialog.querySelector('#uel-export');
  const table = dialog.querySelector('#uel-exceptions');
  const dateStartInput = dialog.querySelector('#uel-date-start');
  const dateEndInput = dialog.querySelector('#uel-date-end');
  let running = false;
  let launching = false;
  let stopRequested = false;
  let agentToken = null;
  let exceptions = [];

  function status(text, error = false) { state.textContent = text; state.dataset.error = String(error); }
  function normalize(value) { return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function normalizeRequestNumber(value) { return String(value ?? '').split('/')[0].trim().replace(/^0+(?=\d)/, ''); }
  function yearOf(date) { return /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date).slice(0, 4) : null; }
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
      const statusText = { pending: 'Pendente', cancelled: 'Cancelada', sent: 'E-mail enviado', failed: 'Falha no e-mail', no_recipient: 'Sem e-mail do solicitante', sending: 'Enviando e-mail', not_sent: 'NÃ£o enviado' }[item.emailStatus] || item.status || 'Pendente';
      action.className = 'uel-status'; action.append(document.createTextNode(`${item.status === 'cancelled' ? 'Cancelada Â· ' : ''}${statusText}`));
      if (item.status !== 'cancelled') {
        const mark = document.createElement('button'); mark.type = 'button'; mark.textContent = 'Marcar cancelada e enviar aviso'; mark.disabled = running;
        mark.addEventListener('click', async () => {
          mark.disabled = true;
          try {
            const result = await jsonFetch(`${apiUrl}/uel-import/exceptions/${item.id}/cancelled`, apiOptions('POST', {}));
            await refreshExceptions();
            status(result.message === 'requester_email_unavailable' ? 'SolicitaÃ§Ã£o marcada como cancelada, mas nÃ£o hÃ¡ e-mail vÃ¡lido do solicitante.' : result.message ? 'SolicitaÃ§Ã£o marcada como cancelada. Falha no envio do e-mail; confira a integraÃ§Ã£o Gmail.' : 'SolicitaÃ§Ã£o marcada como cancelada e aviso processado.');
          } catch (error) { status(`NÃ£o foi possÃ­vel marcar a solicitaÃ§Ã£o: ${error.message}`, true); mark.disabled = false; }
        });
        action.append(document.createElement('br'), mark);
      } else if (item.emailError) {
        action.append(document.createElement('br'), document.createTextNode(`Falha: ${item.emailError}`));
      }
      row.append(action); table.append(row);
    }
    exportButton.hidden = exceptions.length === 0;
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
    const file = new File([Uint8Array.from(atob(image.imageData), character => character.charCodeAt(0))], 'captura-sistemahu.png', { type: image.mediaType });
    const prepared = window.prepareServiceOrderImage ? await window.prepareServiceOrderImage(file) : { imageData: `data:${image.mediaType};base64,${image.imageData}`, mediaType: image.mediaType };
    const body = { ...prepared, fileName: 'captura-sistemahu.png', ...(mode ? { mode } : {}) };
    const parse = async payload => {
      const response = await fetch(`${apiUrl}/service-orders/parse`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(payload) });
      return { response, result: await response.json().catch(() => ({})) };
    };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const { response, result } = await parse(body);
      if (response.ok) {
        const fields = result.fields || {};
        if (mode !== 'verify-uel-filter' && (!fields.requestNumber || !fields.serviceCode)) {
          const fallback = await parse({ ...body, mode: 'verify-uel-type' });
          return { ...fields, ...Object.fromEntries(Object.entries(fallback.result.fields || {}).filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== '')) };
        }
        return fields;
      }
      if (result.error === 'ai_invalid_result' && attempt === 0) continue;
      if (result.error === 'ai_invalid_result' && mode !== 'verify-uel-filter') return { airConditioningStatus: 'uncertain' };
      throw new Error(result.error || `HTTP ${response.status}`);
    }
    throw new Error('ai_invalid_result');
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
  function requiredMissing(fields, serviceType) {
    const required = ['requestNumber', 'requestDate', 'priority', 'requestingOrg', 'executionLocation', 'serviceDescription'];
    const missing = required.filter(name => !String(fields[name] ?? '').trim());
    if (serviceType === 'corrective' && !String(fields.equipmentIdentifier ?? '').trim()) missing.push('FUEL/QR Code');
    return missing;
  }
  function friendlyError(error) {
    return ({
      uel_service_type_not_supported: 'CÃ³digo de serviÃ§o diferente de 22 ou 223.',
      service_type_unreadable: 'NÃ£o foi possÃ­vel ler o tipo do serviÃ§o.',
      service_type_label_unreadable: 'O cÃ³digo nÃ£o foi confirmado junto com o nome do serviÃ§o.',
      equipment_identifier_required: 'Falta o FUEL ou QR Code obrigatÃ³rio para corretiva.',
      equipment_not_found: 'O FUEL/QR Code nÃ£o foi encontrado no PMOCSYS.',
      uel_equipment_establishment_mismatch: 'O patrimÃ´nio pertence a outro estabelecimento.',
      uel_target_team_not_unique: 'NÃ£o encontrei uma Ãºnica equipe 03 (HU) ou 04 (AEHU) ativa.',
      active_service_price_required: 'NÃ£o hÃ¡ preÃ§o ativo para este tipo de serviÃ§o.',
      uel_request_date_required: 'A data da solicitaÃ§Ã£o estÃ¡ ausente ou ilegÃ­vel.',
      uel_requesting_org_required: 'NÃ£o foi possÃ­vel identificar HU ou AEHU no Ã³rgÃ£o solicitante.'
    })[error.message] || error.message;
  }
  function csvEscape(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }
  function exportExceptions() {
    const rows = [['Nº / ano', 'Solicitante', 'Telefone', 'Motivo'], ...exceptions.map(item => [item.requestNumber && item.year ? `${item.requestNumber} / ${item.year}` : item.requestNumber || '', item.requesterName, item.requesterContact, item.reason])];
    const blob = new Blob([rows.map(row => row.map(csvEscape).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'solicitacoes-uel-para-revisao.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  async function stopAgent() { try { await agent('/stop'); } catch {} }
  async function closeAgentDetail() { try { await agent('/finish'); } catch {} }
  async function pause(text, close = false) { await stopAgent(); if (close) await closeAgentDetail(); running = false; startRobot.disabled = false; batch.disabled = false; stop.disabled = true; status(text, true); }

  async function run() {
    if (!token) { status('Entre no PMOCSYS antes de iniciar.', true); return; }
    const dateStart = dateStartInput.value;
    const dateEnd = dateEndInput.value;
    if (!dateStart || !dateEnd || dateStart > dateEnd || yearOf(dateStart) !== yearOf(dateEnd)) { status('Informe duas datas vÃ¡lidas no mesmo ano, em ordem crescente.', true); return; }
    if (running || launching) return;
    startRobot.disabled = true; running = true; stopRequested = false; batch.disabled = true; stop.disabled = false;
    let processed = 0; let saved = 0; let duplicates = 0; let rejected = 0; let ignored = 0;
    const seen = new Set();
    try {
      await refreshExceptions();
      const health = await agent('/health');
      if (health.version !== '20261105.2') return pause('O agente local estÃ¡ desatualizado. Feche o agente antigo, execute o instalador atual e clique em Iniciar robÃ´.');
      agentToken = (await agent('/session')).token;
      if (stopRequested) return pause('Lote interrompido pelo administrador.');
      status(`Buscando todas as solicitaÃ§Ãµes de ${displayDate(dateStart)} a ${displayDate(dateEnd)}. ServiÃ§o Sol. ficarÃ¡ vazio.`);
      const listing = await agent('/start', { dateStart, dateEnd });
      if (stopRequested) return pause('Lote interrompido pelo administrador.');
      const filter = await parseImage(listing, 'verify-uel-filter');
      if (!verifyFilters(filter, dateStart, dateEnd)) return pause(`Os filtros da consulta nÃ£o foram confirmados pela IA. Revise as datas, situaÃ§Ã£o e Ã³rgÃ£o no SistemasHU. Total lido: ${filter.totalResults ?? 'ilegÃ­vel'}.`, true);
      const total = Number(filter.totalResults);
      if (total === 0) { await closeAgentDetail(); running = false; startRobot.disabled = false; batch.disabled = false; stop.disabled = true; status('Consulta concluÃ­da: nenhuma solicitaÃ§Ã£o no perÃ­odo.'); return; }
      status(`Vou revisar ${total} solicitaÃ§Ãµes, uma por uma...`);
      let detail = await agent('/open-first');
      while (processed < total) {
        if (stopRequested) return pause(`Interrompido. Revisadas ${processed} solicitaÃ§Ãµes.`, true);
        const fields = await parseImage(detail);
        if (stopRequested) return pause(`Interrompido. Revisadas ${processed} solicitaÃ§Ãµes.`, true);
        const identity = String(fields.requestNumber ?? '').trim().match(/^(\d{1,8})(?:\s*\/\s*(\d{4}))?$/);
        const requestNumber = identity?.[1] || '';
        const year = identity?.[2] || fields.requestYear || yearOf(fields.requestDate) || yearOf(dateStart);
        const key = requestNumber ? `${requestNumber}/${year}` : '';
        const normalizedKey = requestNumber ? `${normalizeRequestNumber(requestNumber)}/${year}` : '';
        const serviceCode = String(fields.serviceCode ?? '').trim().match(/^(\d+)\b/)?.[1] || '';
        const serviceType = knownUelType(serviceCode, fields.serviceTypeName);
        const relevance = fields.airConditioningStatus === 'uncertain' ? 'uncertain' : serviceType ? 'yes' : ['yes', 'no'].includes(fields.airConditioningStatus) ? fields.airConditioningStatus : 'uncertain';
        const duplicate = normalizedKey && seen.has(normalizedKey);
        if (normalizedKey) seen.add(normalizedKey);
        if (duplicate) duplicates += 1;
        else if (relevance === 'no') ignored += 1;
        else if (relevance === 'uncertain') {
          await rememberException({ requestNumber, year, serviceCode, serviceTypeName: fields.serviceTypeName, requesterName: fields.requesterName, requesterContact: fields.requesterContact, requesterEmail: fields.requesterEmail, executionLocation: fields.executionLocation, serviceDescription: fields.serviceDescription, reason: 'A IA nÃ£o conseguiu confirmar se a solicitaÃ§Ã£o Ã© de ar-condicionado.' });
          rejected += 1;
        } else if (!serviceType) {
          await rememberException({ requestNumber, year, serviceCode, serviceTypeName: fields.serviceTypeName, requesterName: fields.requesterName, requesterContact: fields.requesterContact, requesterEmail: fields.requesterEmail, executionLocation: fields.executionLocation, serviceDescription: fields.serviceDescription, reason: serviceCode ? `SolicitaÃ§Ã£o de ar-condicionado usa o cÃ³digo UEL ${serviceCode}; somente 22 e 223 sÃ£o aceitos.` : 'SolicitaÃ§Ã£o de ar-condicionado com cÃ³digo UEL ausente ou ilegÃ­vel.' });
          rejected += 1;
        } else {
          const missing = requiredMissing({ ...fields, requestNumber }, serviceType);
          const dateMatches = dateInRange(fields.requestDate, dateStart, dateEnd);
          if (!requestNumber) missing.push('requestNumber');
          if (year !== yearOf(dateStart)) missing.push('requestYear');
          if (!dateMatches) missing.push('requestDate dentro do perÃ­odo');
          if (!['low', 'normal', 'high', 'urgent'].includes(fields.priority)) missing.push('priority');
          if (missing.length) {
            await rememberException({ requestNumber, year, serviceCode, serviceTypeName: fields.serviceTypeName, requesterName: fields.requesterName, requesterContact: fields.requesterContact, requesterEmail: fields.requesterEmail, executionLocation: fields.executionLocation, serviceDescription: fields.serviceDescription, reason: `Dados ausentes, invÃ¡lidos ou fora do perÃ­odo: ${[...new Set(missing)].join(', ')}` });
            rejected += 1;
          } else {
            try {
              const result = await jsonFetch(`${apiUrl}/service-orders/uel-import`, apiOptions('POST', { ...fields, requestNumber: key, requestYear: year, serviceType, quantity: 1, status: 'planned', dispatchStatus: 'pending' }));
              if (result.duplicate) duplicates += 1; else saved += 1;
            } catch (error) {
              const exceptionCodes = ['equipment_identifier_required', 'equipment_not_found', 'uel_equipment_establishment_mismatch', 'uel_target_team_not_unique', 'active_service_price_required', 'uel_request_date_required', 'uel_requesting_org_required', 'service_type_label_unreadable', 'uel_service_type_not_supported'];
              if (!exceptionCodes.includes(error.message)) return pause(`NÃ£o salvei a solicitaÃ§Ã£o ${key}. ${friendlyError(error)} O lote foi pausado para revisÃ£o.`, false);
              await rememberException({ requestNumber, year, serviceCode, serviceTypeName: fields.serviceTypeName, requesterName: fields.requesterName, requesterContact: fields.requesterContact, requesterEmail: fields.requesterEmail, executionLocation: fields.executionLocation, serviceDescription: fields.serviceDescription, reason: friendlyError(error) });
              rejected += 1;
            }
          }
        }
        processed += 1;
        status(`Revisadas ${processed} de ${total}; salvas: ${saved}; duplicadas: ${duplicates}; fora do escopo: ${ignored}; exceÃ§Ãµes: ${rejected}.`);
        if (processed < total) {
          if (stopRequested) return pause(`Interrompido. Revisadas ${processed} solicitaÃ§Ãµes.`, true);
          detail = await agent('/next');
        }
      }
      await closeAgentDetail();
      running = false; startRobot.disabled = false; batch.disabled = false; stop.disabled = true;
      status(`PerÃ­odo concluÃ­do. Revisadas: ${processed}; salvas: ${saved}; duplicadas: ${duplicates}; fora do escopo: ${ignored}; exceÃ§Ãµes: ${rejected}.`);
    } catch (error) {
      await stopAgent();
      running = false; startRobot.disabled = false; batch.disabled = false; stop.disabled = true;
      if (stopRequested) { await closeAgentDetail(); status('Lote interrompido pelo administrador.'); return; }
      status(`${friendlyError(error)} Nenhuma solicitaÃ§Ã£o posterior serÃ¡ processada.`, true);
    }
  }

  async function checkRobot(launch = false) {
    if (running || launching) return;
    launching = true; startRobot.disabled = true; batch.disabled = true;
    status(launch ? 'Autorize a abertura do RobÃ´ PMOCSYS no navegador. Aguardando o programa iniciar...' : 'Verificando o robÃ´ nesta mÃ¡quina...');
    try {
      if (!window.UelAgentLauncher) throw new Error('Recarregue a pÃ¡gina para carregar o iniciador do robÃ´.');
      const health = await window.UelAgentLauncher[launch ? 'start' : 'probe']();
      status(`RobÃ´ conectado â€” versÃ£o ${health.version}. Abra o SistemasHU na Consulta de SolicitaÃ§Ã£o de ServiÃ§o.`);
      batch.disabled = false;
    } catch (error) {
      status(launch ? error.message : 'RobÃ´ indisponÃ­vel ou desatualizado. Clique em Iniciar robÃ´. No primeiro uso, baixe e execute o instalador.', true);
    } finally { launching = false; startRobot.disabled = false; }
  }

  button.addEventListener('click', () => { dialog.hidden = false; startRobot.focus(); checkRobot(); refreshExceptions().catch(error => status(`NÃ£o carreguei as exceÃ§Ãµes: ${error.message}`, true)); });
  startRobot.addEventListener('click', () => { if (window.confirm('Antes de iniciar o robÃ´, abra o SistemasHU e deixe na tela Consulta de SolicitaÃ§Ã£o de ServiÃ§o. A consulta jÃ¡ estÃ¡ aberta?')) checkRobot(true); });
  batch.addEventListener('click', () => window.confirm('Ler todas as solicitaÃ§Ãµes entre as datas informadas? O campo ServiÃ§o Sol. ficarÃ¡ vazio.') ? run() : undefined);
  stop.addEventListener('click', () => { stopRequested = true; stopAgent(); status('Parada solicitada. O agente vai parar apÃ³s encerrar a etapa atual.'); });
  dialog.querySelector('#uel-close').addEventListener('click', () => { if (!running) dialog.hidden = true; });
  dialog.addEventListener('click', event => { if (event.target === dialog && !running) dialog.hidden = true; });
  exportButton.addEventListener('click', exportExceptions);
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !running) dialog.hidden = true; });
  renderExceptions();
})();

(() => {
  const trigger = document.querySelector('#new-request');
  if (!trigger) return;

  const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
  const agentUrl = 'http://127.0.0.1:8765';
  const token = localStorage.getItem('pmocsys_token');
  const storageKey = 'uel-auto-import-exceptions';
  const style = document.createElement('style');
  style.textContent = '.uel-auto-button{margin-left:10px;background:#17634d!important}.uel-modal[hidden]{display:none}.uel-modal{position:fixed;z-index:8;inset:0;display:grid;place-items:center;padding:24px;background:#123f348c}.uel-card{width:min(900px,100%);max-height:calc(100vh - 48px);overflow:auto;border-radius:10px;background:#fff;box-shadow:0 24px 70px #123f3440}.uel-card header,.uel-card footer{padding:16px 22px;border-bottom:1px solid #dce7e1}.uel-card footer{display:flex;justify-content:flex-end;gap:10px;border-top:1px solid #dce7e1;border-bottom:0}.uel-card h2{margin:0;font-size:19px}.uel-card p{margin:8px 0;color:#607c70}.uel-card main{padding:18px 22px}.uel-state{padding:11px;border-left:4px solid #168e93;background:#f2faf5;color:#174e45;white-space:pre-wrap}.uel-state[data-error=true]{border-color:#c65a31;color:#914228}.uel-exceptions{width:100%;border-collapse:collapse;margin-top:14px;font-size:12px}.uel-exceptions th,.uel-exceptions td{padding:8px;border:1px solid #dce7e1;text-align:left}.uel-exceptions th{background:#07545b;color:white}.uel-actions{display:flex;gap:8px;flex-wrap:wrap}.uel-actions button{padding:9px 13px;border:1px solid #17634d;border-radius:6px;background:#17634d;color:white;font-weight:700;cursor:pointer}.uel-actions button.secondary{background:white;color:#17634d}.uel-actions button:disabled{opacity:.6;cursor:wait}.uel-warning{font-size:12px;color:#914228}';
  document.head.append(style);

  const button = document.createElement('button');
  button.type = 'button'; button.className = 'primary uel-auto-button'; button.textContent = 'Solicitação automática';
  trigger.after(button);
  const dialog = document.createElement('section');
  dialog.className = 'uel-modal'; dialog.hidden = true; dialog.setAttribute('role', 'dialog'); dialog.setAttribute('aria-modal', 'true'); dialog.setAttribute('aria-labelledby', 'uel-title');
  dialog.innerHTML = '<div class="uel-card"><header><h2 id="uel-title">Importação automática da UEL</h2><p>O agente importa somente Tipo 223.</p><p><strong>Antes de iniciar o robô:</strong> abra o SistemasHU e deixe na tela Consulta de Solicitação de Serviço.</p></header><main><label>Número e ano para teste individual <input id="uel-test-number" inputmode="numeric" value="029501" aria-label="Número da solicitação UEL para teste"><input id="uel-test-year" inputmode="numeric" value="2026" aria-label="Ano da solicitação para teste"></label><div class="uel-state" id="uel-state" aria-live="polite" style="margin-top:12px">Abra o SistemasHU na Consulta de Solicitação de Serviço. Escolha um teste limitado ou o lote completo.</div><div class="uel-actions" style="margin-top:12px"><button type="button" id="uel-start-robot" class="secondary">Iniciar robô</button><a class="secondary" href="./downloads/PMOCSYS-Robo-Instalar.exe?v=20261103.1" download style="padding:9px 13px">Baixar instalador</a><button type="button" id="uel-ready">Testar uma solicitação</button><button type="button" id="uel-three" class="secondary">Testar até 3 solicitações</button><button type="button" id="uel-batch" class="secondary">Processar lista completa</button><button type="button" class="secondary" id="uel-stop" disabled>Parar</button><button type="button" class="secondary" id="uel-export" hidden>Baixar lista de exceções</button><button type="button" class="secondary" id="uel-clear" hidden>Limpar lista de exceções</button></div><p class="uel-warning">O teste individual exige exatamente o número e ano informados. O teste de até 3 processa no máximo três itens da lista. Tipos diferentes de 223 não serão importados; o administrador deve ligar para o setor e solicitar o cancelamento manual na UEL.</p><table class="uel-exceptions"><thead><tr><th>Nº / ano</th><th>Tipo UEL</th><th>Solicitante</th><th>Contato</th><th>Local</th><th>Motivo</th></tr></thead><tbody id="uel-exceptions"></tbody></table></main><footer><button type="button" class="secondary" id="uel-close">Fechar</button></footer></div>';
  document.body.append(dialog);

  const state = dialog.querySelector('#uel-state');
  const ready = dialog.querySelector('#uel-ready');
  const startRobot = dialog.querySelector('#uel-start-robot');
  const testThree = dialog.querySelector('#uel-three');
  const batch = dialog.querySelector('#uel-batch');
  const stop = dialog.querySelector('#uel-stop');
  const exportButton = dialog.querySelector('#uel-export');
  const clearButton = dialog.querySelector('#uel-clear');
  const table = dialog.querySelector('#uel-exceptions');
  let running = false;
  let launching = false;
  let stopRequested = false;
  let agentToken = null;
  let exceptions = JSON.parse(sessionStorage.getItem(storageKey) || '[]').map(item => ({ ...item, requestNumber: String(item.requestNumber || '').split('/')[0].trim() }));
  exceptions = exceptions.filter((item, index, items) => items.findIndex(other => normalizeRequestNumber(other.requestNumber) === normalizeRequestNumber(item.requestNumber) && other.year === item.year) === index);
  sessionStorage.setItem(storageKey, JSON.stringify(exceptions));

  function status(text, error = false) { state.textContent = text; state.dataset.error = String(error); }
  function normalize(value) { return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function normalizeRequestNumber(value) { return String(value ?? '').split('/')[0].trim().replace(/^0+(?=\d)/, ''); }
  function renderExceptions() {
    table.replaceChildren();
    for (const item of exceptions) {
      const row = document.createElement('tr');
      [item.requestNumber && item.year ? `${item.requestNumber} / ${item.year}` : item.requestNumber || '-', [item.serviceCode, item.serviceTypeName].filter(Boolean).join(' — ') || 'Tipo ilegível', item.requesterName || '-', item.requesterContact || '-', item.executionLocation || '-'].forEach(value => { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); });
      table.append(row);
    }
    exportButton.hidden = exceptions.length === 0;
    clearButton.hidden = exceptions.length === 0;
    clearButton.disabled = running;
  }
  function rememberException(item) { const same = existing => item.requestNumber ? existing.requestNumber === item.requestNumber && existing.year === item.year : existing.reason === item.reason && existing.requesterName === item.requesterName && existing.executionLocation === item.executionLocation && existing.serviceDescription === item.serviceDescription; if (!exceptions.some(same)) exceptions.push(item); sessionStorage.setItem(storageKey, JSON.stringify(exceptions)); renderExceptions(); }
  async function jsonFetch(url, options = {}) {
    const response = await fetch(url, options);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `HTTP ${response.status}`);
    return body;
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
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const response = await fetch(`${apiUrl}/service-orders/parse`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json().catch(() => ({}));
      if (response.ok) {
        const fields = result.fields || {};
        if (mode !== 'verify-uel-filter' && (!fields.requestNumber || !fields.serviceCode)) {
          const fallback = await fetch(`${apiUrl}/service-orders/parse`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ ...body, mode: 'verify-uel-type' }) });
          const fallbackResult = await fallback.json().catch(() => ({}));
          if (fallback.ok) return { ...fields, ...Object.fromEntries(Object.entries(fallbackResult.fields || {}).filter(([, value]) => value !== null && value !== undefined && String(value).trim() !== '')) };
        }
        return fields;
      }
      if (result.error === 'ai_invalid_result' && attempt === 0) continue;
      if (result.error === 'ai_invalid_result' && mode !== 'verify-uel-filter') {
        const fallback = await fetch(`${apiUrl}/service-orders/parse`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ ...body, mode: 'verify-uel-type' }) });
        const fallbackResult = await fallback.json().catch(() => ({}));
        if (fallback.ok) return fallbackResult.fields || {};
      }
      throw new Error(result.error || `HTTP ${response.status}`);
    }
    throw new Error('ai_invalid_result');
  }
  function verifyFilters(fields, target) {
    return normalize(fields.situation) === 'DIRAOSETOR'
      && normalize(fields.executionOrgCode) === '80'
      && normalize(fields.executionOrgNumber) === '040700'
      && normalize(fields.serviceFilter) === 'ARCONDICIONADO'
      && fields.totalResults !== null && fields.totalResults !== ''
      && Number.isInteger(Number(fields.totalResults))
      && Number(fields.totalResults) >= 0
      && Number(fields.totalResults) <= 500
      && (target ? normalizeRequestNumber(fields.requestFilter) === normalizeRequestNumber(target.number) : normalize(fields.requestFilter) === '')
      && normalize(fields.requestYear) === '2026'
      && (!target || Number(fields.totalResults) === 1);
  }
  function yearOf(date) { return /^\d{4}-\d{2}-\d{2}$/.test(String(date || '')) ? String(date).slice(0, 4) : null; }
  function requiredMissing(fields) {
    return ['requestNumber', 'equipmentIdentifier', 'requestDate', 'priority', 'requestingOrg', 'executionLocation', 'serviceDescription'].filter(name => !String(fields[name] ?? '').trim());
  }
  function friendlyError(error) {
    return ({
      uel_service_type_not_supported: 'Tipo diferente de 223. A solicitação deve entrar na lista de exceções.',
      service_type_unreadable: 'Não foi possível ler o tipo do serviço. O lote foi pausado para revisão.',
      service_type_label_unreadable: 'O código 223 não foi confirmado junto com o nome do serviço. O lote foi pausado para revisão.',
      equipment_not_found: 'O patrimônio não foi encontrado no PMOCSYS.',
      uel_equipment_establishment_mismatch: 'O patrimônio pertence a outro estabelecimento.',
      uel_target_team_not_unique: 'Não encontrei uma única equipe 03 (HU) ou 04 (AEHU) ativa.',
      active_service_price_required: 'Não há preço ativo para corretiva.',
      uel_request_date_required: 'A data da solicitação está ausente ou ilegível.',
      uel_requesting_org_required: 'Não foi possível identificar HU ou AEHU no órgão solicitante.'
    })[error.message] || error.message;
  }
  function csvEscape(value) { return `"${String(value ?? '').replace(/"/g, '""')}"`; }
  function exportExceptions() {
    const rows = [['Número', 'Ano', 'Código do tipo', 'Nome do tipo', 'Solicitante', 'Telefone', 'E-mail', 'Local', 'Motivo'], ...exceptions.map(item => [item.requestNumber, item.year, item.serviceCode, item.serviceTypeName, item.requesterName, item.requesterContact, item.requesterEmail, item.executionLocation, item.reason])];
    const blob = new Blob([rows.map(row => row.map(csvEscape).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'solicitacoes-uel-para-revisao.csv'; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  async function stopAgent() { try { await agent('/stop'); } catch {} }
  async function closeAgentDetail() { try { await agent('/finish'); } catch {} }
  async function pause(text, close = false) { await stopAgent(); if (close) await closeAgentDetail(); running = false; startRobot.disabled = false; clearButton.disabled = false; ready.disabled = false; testThree.disabled = false; batch.disabled = false; stop.disabled = true; status(text, true); }

  async function run(target = null, limit = null) {
    if (!token) { status('Entre no PMOCSYS antes de iniciar.', true); return; }
    if (running || launching) return;
    startRobot.disabled = true;
    running = true; clearButton.disabled = true; stopRequested = false; ready.disabled = true; testThree.disabled = true; batch.disabled = true; stop.disabled = false;
    let processed = 0; let saved = 0; let duplicates = 0; let rejected = 0;
    const seen = new Set();
    try {
      const health = await agent('/health');
      if (health.version !== '20261103.1') return pause('O agente local está desatualizado. Feche o agente antigo, execute o instalador atual e clique em Iniciar robô.');
      agentToken = (await agent('/session')).token;
      if (stopRequested) return pause('Lote interrompido pelo administrador.');
      status('Aplicando os filtros. Se o Windows não trouxer o SistemasHU para frente, clique na janela dele em até 30 segundos; depois o robô seguirá assim que a lista carregar (até 10 segundos).');
      const listing = await agent('/start', target || {});
      if (stopRequested) return pause('Lote interrompido pelo administrador.');
      const filter = await parseImage(listing, 'verify-uel-filter');
      if (!verifyFilters(filter, target)) return pause(`Os filtros não foram confirmados pela IA. Revise a consulta no SistemasHU e tente novamente. Total lido: ${filter.totalResults ?? 'ilegível'}.`, true);
      const total = Number(filter.totalResults);
      if (total === 0) return pause('A busca correta retornou zero solicitações.', true);
      const processCount = limit ? Math.min(total, limit) : total;
      status(`Filtros confirmados. Vou processar ${processCount} de ${total} solicitações...`);
      let detail = await agent('/open-first');
      while (processed < processCount) {
        if (stopRequested) return pause(`Interrompido. Processadas ${processed} de ${total}.`, true);
        const fields = await parseImage(detail);
        const identity = String(fields.requestNumber ?? '').trim().match(/^(\d{1,8})(?:\s*\/\s*(\d{4}))?$/);
        const requestNumber = identity?.[1] || '';
        const years = [identity?.[2], fields.requestYear, yearOf(fields.requestDate)].filter(value => value !== null && value !== undefined && String(value).trim() !== '').map(String);
        const year = years[0] || String(filter.requestYear || '');
        if (years.some(value => value !== year)) return pause('O ano lido no número e na data não confere. Revise esta solicitação.', false);
        if (!year || year !== '2026') return pause('A IA não confirmou o ano 2026 nesta captura. A leitura foi pausada para evitar importar uma SS errada.', true);
        if (!requestNumber) {
          if (target) return pause('A IA não confirmou o número da solicitação de teste. Nenhum cadastro foi feito.', true);
          rememberException({ year, reason: 'Número da solicitação ausente ou ilegível', requesterName: fields.requesterName, executionLocation: fields.executionLocation, serviceDescription: fields.serviceDescription });
          rejected += 1; processed += 1;
          status(`Solicitação sem número registrada como exceção. Lidas ${processed} de ${total}.`);
          if (processed < processCount) detail = await agent('/next');
          continue;
        }
        if (year !== '2026') return pause('A consulta abriu uma solicitação fora de 2026. Lote pausado para revisar o filtro; nenhum cadastro foi feito para este item.', true);
        const key = `${requestNumber}/${year}`;
        if (target && (normalizeRequestNumber(requestNumber) !== normalizeRequestNumber(target.number) || year !== target.year)) return pause(`A tela abriu ${key}, mas o teste solicita ${target.number}/${target.year}. Não salvei o item.`, false);
        if (seen.has(key)) return pause(`A solicitação ${key} se repetiu antes do total previsto. Lote pausado para conferir a navegação.`, false);
        seen.add(key);
        const serviceCode = String(fields.serviceCode ?? '').trim();
        const match = serviceCode.match(/^(\d+)\b/);
        const supportedAirRepair = match?.[1] === '223' && normalize(fields.serviceTypeName).replace(/^223/, '').startsWith('CONSERTODECONDICIONADORDEAR');
        if (!supportedAirRepair) {
          rememberException({ requestNumber, year, serviceCode: match?.[1] || '', serviceTypeName: fields.serviceTypeName, requesterName: fields.requesterName, requesterContact: fields.requesterContact, requesterEmail: fields.requesterEmail, executionLocation: fields.executionLocation });
          rejected += 1; processed += 1;
        } else {
          const missing = requiredMissing(fields);
          if (missing.length || !['low', 'normal', 'high', 'urgent'].includes(fields.priority)) {
            const invalid = [...missing, ...(!['low', 'normal', 'high', 'urgent'].includes(fields.priority) ? ['priority'] : [])];
            rememberException({ requestNumber, year, serviceCode: match?.[1] || '', serviceTypeName: fields.serviceTypeName, requesterName: fields.requesterName, requesterContact: fields.requesterContact, requesterEmail: fields.requesterEmail, executionLocation: fields.executionLocation, serviceDescription: fields.serviceDescription, reason: `Dados ausentes ou inválidos: ${invalid.join(', ')}` });
            rejected += 1; processed += 1;
          } else {
            try {
            const result = await jsonFetch(`${apiUrl}/service-orders/uel-import`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ ...fields, requestNumber: key, requestYear: year, serviceType: 'corrective', quantity: 1, status: 'planned', dispatchStatus: 'pending' }) });
              if (result.duplicate) duplicates += 1; else saved += 1;
              processed += 1;
            } catch (error) {
              const exceptionCodes = ['equipment_not_found', 'uel_equipment_establishment_mismatch', 'uel_target_team_not_unique', 'active_service_price_required', 'uel_request_date_required', 'uel_requesting_org_required'];
              if (!exceptionCodes.includes(error.message)) return pause(`Não salvei a solicitação ${key}. ${friendlyError(error)} O lote foi pausado para evitar perda de dados.`, false);
              rememberException({ requestNumber, year, serviceCode: match?.[1] || '', serviceTypeName: fields.serviceTypeName, requesterName: fields.requesterName, requesterContact: fields.requesterContact, requesterEmail: fields.requesterEmail, executionLocation: fields.executionLocation, serviceDescription: fields.serviceDescription, reason: friendlyError(error) });
              rejected += 1; processed += 1;
            }
          }
        }
        status(`Lidas ${processed} de ${total}. Salvas: ${saved}; duplicadas: ${duplicates}; tipo diferente de 223: ${rejected}.`);
        if (processed < processCount) {
          if (stopRequested) return pause(`Interrompido. Processadas ${processed} de ${total}.`, true);
          detail = await agent('/next');
        }
      }
      await closeAgentDetail();
      running = false; startRobot.disabled = false; clearButton.disabled = false; ready.disabled = false; testThree.disabled = false; batch.disabled = false; stop.disabled = true;
      status(`${limit ? 'Teste limitado' : 'Lote'} concluído. Lidas: ${processed} de ${processCount}; salvas: ${saved}; duplicadas: ${duplicates}; para contato com o setor: ${rejected}.`);
    } catch (error) {
      await stopAgent();
      running = false; startRobot.disabled = false; clearButton.disabled = false; ready.disabled = false; testThree.disabled = false; batch.disabled = false; stop.disabled = true;
      if (stopRequested) { await closeAgentDetail(); status('Lote interrompido pelo administrador.'); return; }
      status(`${friendlyError(error)} Nenhuma solicitação posterior será processada.`, true);
    }
  }

  async function checkRobot(launch = false) {
    if (running || launching) return;
    launching = true;
    startRobot.disabled = true; ready.disabled = true; testThree.disabled = true; batch.disabled = true;
    status(launch ? 'Autorize a abertura do Robô PMOCSYS no navegador. Aguardando o programa iniciar...' : 'Verificando o robô nesta máquina...');
    try {
      if (!window.UelAgentLauncher) throw new Error('Recarregue a página para carregar o iniciador do robô.');
      const health = await window.UelAgentLauncher[launch ? 'start' : 'probe']();
      status(`Robô conectado — versão ${health.version}. Abra o SistemasHU na Consulta de Solicitação de Serviço e escolha o teste ou lote.`);
      ready.disabled = false; testThree.disabled = false; batch.disabled = false;
    } catch (error) {
      status(launch ? error.message : 'Robô indisponível ou desatualizado. Clique em Iniciar robô. No primeiro uso, baixe e execute o instalador.', true);
    } finally {
      launching = false; startRobot.disabled = false;
    }
  }
  button.addEventListener('click', () => { dialog.hidden = false; startRobot.focus(); checkRobot(); });
  startRobot.addEventListener('click', () => {
    if (window.confirm('Antes de iniciar o robô, abra o SistemasHU e deixe na tela Consulta de Solicitação de Serviço. A consulta já está aberta?')) checkRobot(true);
  });
  ready.addEventListener('click', () => {
    const number = dialog.querySelector('#uel-test-number').value.trim();
    const year = dialog.querySelector('#uel-test-year').value.trim();
    if (!/^\d{1,8}$/.test(number) || year !== '2026') return status('Informe um número válido. A importação automática permite somente o ano 2026.', true);
    run({ number, year });
  });
  testThree.addEventListener('click', () => run(null, 3));
  batch.addEventListener('click', () => { if (window.confirm('A consulta pode conter muitas solicitações. Iniciar o processamento da lista completa?')) run(); });
  stop.addEventListener('click', () => { stopRequested = true; stopAgent(); status('Parada solicitada. O agente vai parar após encerrar a etapa atual.'); });
  dialog.querySelector('#uel-close').addEventListener('click', () => { if (!running) dialog.hidden = true; });
  dialog.addEventListener('click', event => { if (event.target === dialog && !running) dialog.hidden = true; });
  exportButton.addEventListener('click', exportExceptions);
  clearButton.addEventListener('click', () => {
    if (running || !exceptions.length) return;
    if (!window.confirm('Limpar a lista de exceções desta sessão? Baixe a lista antes se precisar guardar os contatos.')) return;
    exceptions = [];
    sessionStorage.removeItem(storageKey);
    renderExceptions();
    status('Lista de exceções limpa.');
  });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !running) dialog.hidden = true; });
  renderExceptions();
})();

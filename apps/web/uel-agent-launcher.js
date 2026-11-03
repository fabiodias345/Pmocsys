(() => {
  const version = '20261103.1';
  async function probe() {
    const response = await fetch('http://127.0.0.1:8765/health', { signal: AbortSignal.timeout(2000), cache: 'no-store' });
    if (!response.ok) throw new Error('Não foi possível verificar o robô nesta máquina.');
    const health = await response.json();
    if (health.version !== version) throw new Error('O robô está desatualizado. Feche a versão antiga e execute o instalador atual.');
    if (health.ready !== true) throw new Error('O robô ainda não está pronto.');
    return health;
  }
  async function start() {
    // A abertura ocorre no clique do operador, antes de aguardar qualquer chamada de rede.
    const link = document.createElement('a');
    link.href = 'pmocsys-robot://start';
    document.body.append(link);
    link.click();
    link.remove();
    let lastError;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      try { return await probe(); } catch (error) { lastError = error; }
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    if (lastError?.message.includes('desatualizado')) throw lastError;
    throw new Error('O robô não respondeu. Baixe e execute o instalador, depois clique em Iniciar robô e autorize a abertura no navegador. Se já instalou, verifique a permissão do navegador para acessar a rede local.');
  }
  window.UelAgentLauncher = { probe, start };
})();
